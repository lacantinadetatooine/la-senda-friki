"""Genera el índice de texto local. Solo datos públicos, sin imágenes ni reglas."""
import json
from pathlib import Path
import re
import sys
import tarfile

SETS = "sor shd twi jtl lof sec ibh law ash ic27".split()


def filas(ruta):
    op = {}
    for c in json.loads((ruta / "op.json").read_text(encoding="utf-8")):
        codigo = c["card_set_id"]
        if not re.fullmatch(r"(?:(?:OP|ST|EB)\d{2}|PRB\d{2}|P)-\d{3}", codigo):
            continue
        nombre = c["card_name"].split(" (")[0].strip().replace(".D.", " D. ")
        if codigo not in op or c["card_image_id"] == codigo:
            op[codigo] = nombre
    for codigo, nombre in op.items():
        yield ["OP", codigo, nombre, "", "", ""]
    for codigo in SETS:
        datos = json.loads((ruta / (codigo + ".json")).read_text(encoding="utf-8"))
        for c in datos["data"]:
            yield [codigo.upper(), c["Number"], c["Name"], c.get("Artist") or "",
                   c.get("Subtitle") or "", ""]
    with tarfile.open(ruta / "pk.tar.gz") as archivo:
        def leer(f):
            return json.load(archivo.extractfile(f))
        sets = leer(next(f for f in archivo if f.name.endswith("/sets/en.json")))
        for s in sets:
            sufijo = "/cards/en/" + s["id"] + ".json"
            fichero = next((f for f in archivo.getmembers() if f.name.endswith(sufijo)), None)
            if not fichero:
                continue
            for c in leer(fichero):
                if c["supertype"] != "Pokémon":
                    continue
                claves = [a["name"] for k in ("abilities", "attacks") for a in c.get(k, [])]
                yield ["/" + str(s.get("printedTotal", 0)), c["number"], c["name"],
                       c.get("artist", ""), "|".join(claves), c.get("hp", "")]


if __name__ == "__main__":
    datos = sorted(set(map(tuple, filas(Path(sys.argv[1])))))
    salida = Path(__file__).resolve().parents[1] / "pasaporte" / "cartas.json"
    with salida.open("w", encoding="utf-8") as f:
        f.write("[\n" + ",\n".join(json.dumps(c, ensure_ascii=False, separators=(",", ":"))
                                   for c in datos) + "\n]\n")
    print(len(datos), "referencias,", salida.stat().st_size, "bytes")
