/**
 * Dashboard de Impressoras — versão Google Apps Script.
 * Fica ligado à planilha "Gestão de Estoque TI" (Extensões → Apps Script) e
 * serve o dashboard como app da web. Substitui a função da Vercel (api/sheets.js),
 * que estourava o limite do plano gratuito.
 *
 * Implantação: Implantar → Nova implantação → App da Web
 *   Executar como: Eu  ·  Quem pode acessar: qualquer pessoa da UNIFEB
 * Para publicar uma versão nova do dashboard, substitua o arquivo "index" e
 * use Implantar → Gerenciar implantações → editar → Nova versão.
 */

var ABAS = {
  impressoras: 'Mapeamento Impressoras',
  estoque: 'Estoque Atual',
  contadores: 'Contadores Diários',
  movimentacoes: 'Respostas ao formulário 2',
  coleta: 'Status Coleta',   // gravada pelo leitor.py (hora da última coleta)
  niveis: 'Nível Diário'     // gravada pelo leitor.py (nível de toner por dia)
};
var SEG_CACHE = 60; // a coleta roda a cada 5 min; 1 min de cache basta

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('Dashboard de Impressoras · UNIFEB TI')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function chave_(texto) {
  return String(texto == null ? '' : texto).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .trim().toLowerCase().replace(/\s+/g, '_');
}

/** Valores da aba; datas viram o texto exibido (igual à API do Sheets com FORMATTED_STRING). */
function lerLinhas_(nome) {
  var aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nome);
  if (!aba) return null;
  var faixa = aba.getDataRange();
  var valores = faixa.getValues();
  var textos = faixa.getDisplayValues();
  for (var i = 0; i < valores.length; i++) {
    for (var j = 0; j < valores[i].length; j++) {
      if (valores[i][j] instanceof Date) valores[i][j] = textos[i][j];
    }
  }
  return valores;
}

function montar_(aba) {
  var nome = ABAS[aba];
  if (!nome) throw new Error('Aba inválida: ' + aba);
  var linhas = lerLinhas_(nome);
  if (!linhas) {
    if (aba === 'coleta' || aba === 'niveis') return [];
    throw new Error('Aba não encontrada na planilha: ' + nome);
  }
  if (linhas.length < 2) return [];

  var cab = linhas[0].map(chave_);
  var dados = linhas.slice(1).map(function (linha, i) {
    var o = { _row: i + 2 };
    cab.forEach(function (c, j) { o[c] = linha[j] == null ? '' : linha[j]; });
    return o;
  }).filter(function (o) {
    return cab.some(function (c) { return o[c] !== ''; });
  });

  if (aba === 'estoque') {
    dados = dados.filter(function (o) { return String(o.modelo_toner).trim().toUpperCase() !== 'TOTAL'; });
  }

  // Contadores Diários e Nível Diário: A=Setor, B=Nome, C=IP, D=Marca, E=Modelo, F+=datas
  if (aba === 'contadores' || aba === 'niveis') {
    var datas = linhas[0].slice(5).map(function (d) { return String(d == null ? '' : d).trim(); })
      .filter(function (d) { return d !== ''; });
    dados = dados.map(function (o) {
      var valores = datas.map(function (d) {
        var v = o[chave_(d)];
        return typeof v === 'number' ? v : null;
      });
      var ultimo = valores.length ? valores[valores.length - 1] : null;
      return {
        _row: o._row, setor: o.setor || '', nome: o.nome || '', ip: o.ip || '',
        marca: o.marca || '', modelo: o.modelo || '',
        datas: datas, contadores: valores,
        data_leitura: datas.length ? datas[datas.length - 1] : '',
        contador: ultimo, online: ultimo !== null,
        falha: ultimo === null ? 'Erro: tempo esgotado (offline?)' : null
      };
    });
  }
  return dados;
}

/** Chamado pelo dashboard via google.script.run. Devolve JSON (texto). */
function lerAba(aba) {
  var cache = CacheService.getScriptCache();
  var k = 'aba:' + aba;
  var guardado = cache.get(k);
  if (guardado) return guardado;
  var json = JSON.stringify(montar_(aba));
  if (json.length < 95000) cache.put(k, json, SEG_CACHE); // limite do cache: 100 KB por item
  return json;
}
