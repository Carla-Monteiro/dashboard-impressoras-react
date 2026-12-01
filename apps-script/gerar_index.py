"""Gera apps-script/index.html (um arquivo só, com JS e CSS embutidos) a partir do build do React.
Uso: npm run build && python3 apps-script/gerar_index.py"""
import pathlib, re
raiz = pathlib.Path(__file__).resolve().parent.parent
build = raiz / "build"
html = (build / "index.html").read_text(encoding="utf-8")

def css(m):
    return "<style>" + (build / m.group(1).lstrip("/")).read_text(encoding="utf-8") + "</style>"

def js(m):
    codigo = (build / m.group(1).lstrip("/")).read_text(encoding="utf-8")
    codigo = re.sub(r"//# sourceMappingURL=.*$", "", codigo, flags=re.M).replace("</script", "<\\/script")
    return "<script>" + codigo + "</script>"

html = re.sub(r'<link href="([^"]+\.css)" rel="stylesheet">', css, html)
# o script vai para o fim do <body> (o #root precisa existir antes de rodar)
scripts = []
def tira_js(m):
    scripts.append(js(m)); return ""
html = re.sub(r'<script defer="defer" src="([^"]+\.js)"></script>', tira_js, html)
html = re.sub(r'<link rel="(icon|apple-touch-icon|manifest)"[^>]*>', "", html)
html = html.replace("</body>", "".join(scripts) + "</body>")
saida = raiz / "apps-script" / "index.html"
saida.write_text(html, encoding="utf-8")
print(saida, len(html.encode("utf-8")), "bytes")
