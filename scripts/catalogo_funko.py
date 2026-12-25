"""Regenerar sugerencias locales a partir de las referencias de Funko."""
from collections import defaultdict
from pathlib import Path
from urllib.parse import unquote
from xml.etree import ElementTree
import json
import re
import requests

FUENTES = ["https://funko.com/csitemap_product.xml",
           "https://funko.com/csitemap_product_en_ES.xml"]
DESTINO = Path(__file__).resolve().parents[1] / "pasaporte" / "funko.json"


def extraer(documentos):
    nombres = defaultdict(set)
    variantes = defaultdict(set)
    for xml in documentos:
        for nodo in ElementTree.fromstring(xml).iterfind(".//{*}loc"):
            match = re.fullmatch(r"https://funko\.com/(?:es/)?([^/]+)/(\d{4,5})([A-Za-z-][\w-]*)?\.html", nodo.text or "")
            if not match:
                continue
            slug, referencia, sufijo = match.groups()
            referencia = referencia.zfill(5)
            texto = unquote(slug).replace("star-warsclonewars", "star-wars-clone-wars")
            texto = re.sub(r"^(?:pop-|amb-|n4s-|rm-|gsb-)", "", texto)
            texto = re.sub(r"-{2,}", " · ", texto).replace("-", " ").strip()
            texto = " ".join(p.upper() if p in {"dc","dbz","nba","nfl","wwe","r2","d2","3po","nycc","sdcc","tmnt","iv","ii","iii","vi","mt"} else p.capitalize() for p in texto.split())
            if texto and len(texto) <= 100 and not re.search(r"[<>\x00-\x1f]", texto):
                (variantes if sufijo else nombres)[referencia].add(texto)
    resultado = {}
    for clave in sorted(nombres.keys() | variantes.keys()):
        opciones = nombres[clave] or variantes[clave]
        if len(opciones) == 1:
            resultado[clave] = next(iter(opciones))
    return resultado


if __name__ == "__main__":
    def descargar(url):
        r = requests.get(url, timeout=30)
        r.raise_for_status()
        return r.content
    catalogo = extraer(map(descargar, FUENTES))
    if len(catalogo) < 10000:
        raise ValueError("Catálogo incompleto")
    DESTINO.write_text(json.dumps(catalogo, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(len(catalogo), "referencias")
