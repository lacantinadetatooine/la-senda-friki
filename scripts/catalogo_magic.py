"""Genera un índice local de cartas físicas de MTGJSON AllPrintings (ES/EN).

Uso desde la raíz con ijson instalado
    python scripts/catalogo_magic.py AllPrintings.json.gz
"""
import gzip
import json
import sys
from collections import defaultdict
from pathlib import Path


def generar(origen, destino):
    import ijson

    cartas = defaultdict(set)
    colecciones = {}
    with gzip.open(origen, "rb") as archivo:
        for codigo, expansion in ijson.kvitems(archivo, "data"):
            for c in expansion["cards"]:
                if "paper" not in c["availability"] or c.get("language") != "English":
                    continue
                nombre = c.get("faceName") or c["name"]
                traduccion = next((f.get("faceName") or f.get("name")
                                    for f in c.get("foreignData", [])
                                    if f["language"] == "Spanish"), None)
                if traduccion and " // " in traduccion and c.get("side") in ("a", "b"):
                    traduccion = traduccion.split(" // ")[int(c["side"] == "b")]
                artista = " ".join((c.get("artist") or "").split())
                cartas[nombre].add((traduccion or "", codigo, c["number"], artista))
                colecciones[codigo] = expansion["name"]
    # Una sola copia de cada nombre. No combinar variantes por ilustrador.
    filas = [[n, sorted(cartas[n])] for n in sorted(cartas)]
    salida = json.dumps({"sets": colecciones, "cartas": filas},
                        ensure_ascii=False, separators=(",", ":"))
    destino.write_text(salida.replace(']],["', ']],\n["') + "\n", encoding="utf-8")
    print(len(filas), "nombres,", sum(map(len, cartas.values())), "impresiones")


if __name__ == "__main__":
    generar(sys.argv[1], Path("pasaporte/magic.json"))
