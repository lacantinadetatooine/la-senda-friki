"""Actualización diaria de las referencias de mercado. No descarga imágenes."""
import json
import re
import time
from collections import defaultdict
from datetime import datetime
from pathlib import Path
from xml.etree import ElementTree

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

ROOT = Path(__file__).resolve().parents[1] / "pasaporte"
ARCHIVO = ROOT / "precios.json"
TCG = "https://tcgcsv.com/"
BCE = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml"
SETS = {"SOR", "SHD", "TWI", "JTL", "LOF", "SEC", "LAW", "ASH", "HMW",
        "IC27", "TS26", "IBH", "SKY"}
sesion = requests.Session()
sesion.headers["User-Agent"] = "LaSendaFriki/1.0.0 (https://lacantinadetatooine.github.io/la-senda-friki/)"
sesion.mount("https://", HTTPAdapter(max_retries=Retry(
    total=3, backoff_factor=2, status_forcelist=(429, 500, 502, 503, 504))))


def descargar(url):
    time.sleep(0.15)
    r = sesion.get(url, timeout=40)
    r.raise_for_status()
    return r.content


def datos(ruta):
    d = json.loads(descargar(TCG + "tcgplayer/" + ruta))
    if not d["success"] or d.get("errors"):
        raise ValueError(ruta)
    return d["results"]


def cambio():
    for dia in ElementTree.fromstring(descargar(BCE)).iter():
        if "time" in dia.attrib:
            for moneda in dia:
                if moneda.get("currency") == "USD":
                    return [dia.get("time"), float(moneda.get("rate"))]
    raise ValueError("Tipo de cambio no disponible")


def catalogo():
    op, sw, series = defaultdict(list), defaultdict(list), {}
    for juego in [79, 68]:
        for g in datos(f"{juego}/groups"):
            grupo, sigla = g["groupId"], g["abbreviation"]
            if juego == 79 and sigla not in SETS:
                continue
            if juego == 68:
                series[grupo] = g["name"]
            ruta = f"{juego}/{grupo}/"
            precios = defaultdict(dict)
            for x in datos(ruta + "prices"):
                precios[x["productId"]][x["subTypeName"]] = x["marketPrice"]
            for x in datos(ruta + "products"):
                pid, nombre = x["productId"], x["name"]
                rareza = next((v["value"] for v in x["extendedData"] if v["name"] == "Rarity"), "")
                num = next((v["value"].strip() for v in x["extendedData"]
                            if v["name"] == "Number" and v["value"]), "")
                if juego == 79 and re.fullmatch(r"\d+(?:/\d+)?", num):
                    sw[sigla, int(num.split("/")[0])].append((pid, nombre, precios[pid], rareza))
                elif juego == 68 and re.fullmatch(r"(?:(?:OP|ST|EB|PRB)\d{2}|P)-\d{3}", num):
                    for acabado, valor in (precios[pid] or {"": None}).items():
                        op[num].append([pid, nombre, grupo, acabado, valor, rareza])
    return op, sw, series


def vincular(cartas, sw):
    resultado = {}
    for _, ref, expansion, numero, _, _, variante, *_ in cartas:
        if not numero.isdigit() or variante not in {
            "standard", "standard-foil", "hyperspace", "hyperspace-foil",
            "showcase", "standard-prestige", "foil-prestige"
        }:
            continue
        opciones = sw.get((expansion, int(numero)), [])
        if len(opciones) != 1:
            continue
        pid, nombre, precios, rareza = opciones[0]
        if any((v in variante) != (v in nombre.lower())
               for v in ("showcase", "hyperspace", "prestige")):
            continue
        acabado = "Foil" if "foil" in variante or variante == "showcase" else "Normal"
        if precios and acabado not in precios:
            continue
        resultado[ref] = [pid, acabado, precios.get(acabado), rareza]
    return resultado


def actualizar():
    fecha = datetime.fromisoformat(descargar(TCG + "last-updated.txt").decode().strip())
    if ARCHIVO.exists() and fecha <= datetime.fromisoformat(json.loads(ARCHIVO.read_text())["fecha"]):
        return
    op, sw, series = catalogo()
    referencias = vincular(json.loads((ROOT / "swu.json").read_text())["cartas"], sw)
    if len(referencias) < 8000 or len(op) < 2500:
        raise ValueError("Descarga incompleta. Se mantiene la última referencia.")
    d = dict(fecha=fecha.isoformat(), cambio=cambio(), swu=referencias, op=op, series=series)
    ARCHIVO.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(fecha, len(referencias), "impresiones SWU y", len(op), "códigos de One Piece")


if __name__ == "__main__":
    actualizar()
