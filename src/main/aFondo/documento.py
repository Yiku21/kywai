# Lee un documento con MinerU (github.com/opendatalab/MinerU) para «Investigación». Lo lanza mineru.ts; no se usa a mano.
#   documento.py ENTRADA SALIDA.json MODO MAX_PAGINAS MAX_ESCANEADAS
# MODO: «basic» (con todos los modelos, unos 2 GB de memoria) o «flash» (lo ligero, para equipos y espacios pequeños), para
# las páginas escaneadas. Las que ya traen su texto no necesitan modelos y van siempre por la vía rápida.
# Va contando en la salida, una línea por aviso: KYWAI {"fase": "leer" | "escaneo", "hecho": n, "total": n}
import json
import re
import sys
from html.parser import HTMLParser

LOTE = 20
LOTE_ESCANEO = 4
# Con menos letras que estas, la página es una foto (o está vacía).
POCAS_LETRAS = 30


def avisar(**x):
    print("KYWAI " + json.dumps(x), flush=True)


class Tabla(HTMLParser):
    """Una tabla HTML como tabla de Markdown: una fila por línea, y lo que ocupa varias celdas, repetido en cada una."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.filas = []
        self.celda = None
        self.pendientes = {}

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.filas.append({})
        elif tag in ("td", "th"):
            a = dict(attrs)

            def n(k):
                v = a.get(k) or ""
                return min(max(int(v), 1), 200) if v.isdigit() else 1

            self.celda = ([], n("rowspan"), n("colspan"))
        elif tag == "br" and self.celda:
            self.celda[0].append(" ")

    def handle_data(self, data):
        if self.celda:
            self.celda[0].append(data)

    def handle_endtag(self, tag):
        if tag not in ("td", "th") or not self.celda:
            return
        if not self.filas:
            self.filas.append({})
        textos, alto, ancho = self.celda
        self.celda = None
        texto = re.sub(r"\s+", " ", "".join(textos)).strip().replace("|", "\\|")
        fila = len(self.filas) - 1
        aqui = self.filas[fila]
        col = 0
        while col in aqui or (fila, col) in self.pendientes:
            col += 1
        for f in range(alto):
            for c in range(ancho):
                if f == 0:
                    aqui[col + c] = texto
                else:
                    self.pendientes[(fila + f, col + c)] = texto

    def markdown(self):
        for (f, c), texto in self.pendientes.items():
            if f < len(self.filas):
                self.filas[f].setdefault(c, texto)
        filas = [f for f in self.filas if f]
        if not filas:
            return ""
        ancho = max(max(f) for f in filas) + 1
        lineas = ["| " + " | ".join(f.get(c, "") for c in range(ancho)) + " |" for f in filas]
        lineas.insert(1, "|" + " --- |" * ancho)
        return "\n".join(lineas)


def tabla(m):
    t = Tabla()
    try:
        t.feed(m.group(0))
        t.close()
        return "\n\n" + t.markdown() + "\n\n"
    except Exception:  # una tabla rara se queda como vino
        return m.group(0)


def limpio(texto):
    texto = re.sub(r"<table\b.*?</table>", tabla, texto, flags=re.S | re.I)
    # Lo que solo sirve para pintar (anclas, letra pequeña, colores). Lo de dentro se queda.
    texto = re.sub(r"</?(?:a|span|small|div|p|u|font)\b[^>]*>", "", texto, flags=re.I)
    texto = re.sub(r"<br\s*/?>", "\n", texto, flags=re.I)
    texto = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", texto)
    return re.sub(r"\n{3,}", "\n\n", texto).strip()


def leer(ruta, paginas=None, **opciones):
    from mineru import ParseResult, parse

    r = parse(ruta, page_range=",".join(str(p + 1) for p in paginas) if paginas else "", **opciones)
    out = []
    for i, p in enumerate(r.middle_json.pages):
        una = ParseResult(middle_json=r.middle_json.model_copy(update={"pages": [p]}))
        n = paginas[i] if paginas and i < len(paginas) else i
        out.append((n, limpio(una.markdown(image_renderer=lambda _b: ""))))
    return out


def clasificar(ruta, max_paginas):
    """Qué páginas de un PDF traen su texto y cuáles son una foto. Las que no llevan nada se saltan."""
    import pypdfium2 as pdfium

    pdf = pdfium.PdfDocument(ruta)
    try:
        total = len(pdf)
        con_texto, fotos = [], []
        for i in range(min(total, max_paginas)):
            pagina = pdf[i]
            texto = pagina.get_textpage()
            letras = len(re.sub(r"\s", "", texto.get_text_range()))
            if letras >= POCAS_LETRAS:
                con_texto.append(i)
            elif next(iter(pagina.get_objects(max_depth=1)), None) is not None:
                fotos.append(i)
            texto.close()
            pagina.close()
        return total, con_texto, fotos
    finally:
        pdf.close()


def leer_pdf(ruta, modo, max_paginas, max_fotos):
    total, con_texto, fotos = clasificar(ruta, max_paginas)
    leidas, sin_leer, motivo = {}, [], ""
    hecho, van = 0, len(con_texto) + min(len(fotos), max_fotos)
    avisar(fase="leer", hecho=0, total=van)

    def lote(paginas, fase, **opciones):
        nonlocal hecho, motivo
        try:
            leidas.update(leer(ruta, paginas, **opciones))
            return True
        except Exception as e:  # un trozo que falla no estropea los demás
            motivo = str(e) or e.__class__.__name__
            return False
        finally:
            hecho += len(paginas)
            avisar(fase=fase, hecho=hecho, total=van)

    for i in range(0, len(con_texto), LOTE):
        trozo = con_texto[i : i + LOTE]
        if not lote(trozo, "leer", tier="flash", ocr_mode="txt"):
            sin_leer += trozo
    if fotos:
        avisar(fase="escaneo", hecho=hecho, total=van)
    for i in range(0, min(len(fotos), max_fotos), LOTE_ESCANEO):
        trozo = fotos[: max_fotos][i : i + LOTE_ESCANEO]
        if not lote(trozo, "escaneo", tier=modo, ocr_mode="ocr"):
            sin_leer += trozo
            # Sin los modelos (sin internet, por ejemplo) fallarían todas igual.
            if not any(f in leidas for f in fotos):
                sin_leer += fotos[i + LOTE_ESCANEO : max_fotos]
                break
    return leidas, total, sorted(set(sin_leer)), motivo


def main():
    ruta, salida, modo, max_paginas, max_fotos = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5])
    ext = ruta.rsplit(".", 1)[-1].lower()
    sin_leer, motivo = [], ""
    if ext == "pdf":
        leidas, total, sin_leer, motivo = leer_pdf(ruta, modo, max_paginas, max_fotos)
    elif ext in ("png", "jpg", "jpeg", "webp", "gif", "bmp", "tif", "tiff"):
        avisar(fase="escaneo", hecho=0, total=1)
        leidas = dict(leer(ruta, tier=modo, ocr_mode="ocr"))
        total = len(leidas)
    else:
        avisar(fase="leer", hecho=0, total=1)
        leidas = dict(leer(ruta, tier="flash"))
        total = len(leidas)
    paginas = [{"n": n + 1, "texto": t} for n, t in sorted(leidas.items()) if t]
    with open(salida, "w", encoding="utf-8") as f:
        json.dump({"paginas": paginas, "total": total, "sinLeer": [n + 1 for n in sin_leer], "motivo": motivo[:300]}, f, ensure_ascii=False)


if __name__ == "__main__":
    main()
