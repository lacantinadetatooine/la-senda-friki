import json
import os
import re
import sys
import time
from datetime import date, datetime, timezone
import requests
from bs4 import BeautifulSoup

RUTA_FUENTES = "data/fuentes.json"
RUTA_EVENTOS = "data/eventos.json"
RUTA_LOG = "logs/ultimo_parser.json"

HEADERS = {
    "User-Agent": "LaSendaFrikiBot/1.0 (+https://github.com/lacantinadetatooine/la-senda-friki)",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
}

MESES_ES = {
    "enero": 1, "febrero": 2, "marzo": 3, "abril": 4,
    "mayo": 5, "junio": 6, "julio": 7, "agosto": 8,
    "septiembre": 9, "setiembre": 9, "octubre": 10,
    "noviembre": 11, "diciembre": 12,
}


def extraer_fechas_json_ld(soup: BeautifulSoup) -> tuple[date, date] | None:
    hoy = date.today()
    for script in soup.find_all("script", type="application/ld+json"):
        raw = (script.string or script.get_text() or "").strip()
        if not raw:
            continue
        try:
            data = json.loads(raw)
        except json.JSONDecodeError:
            continue

        nodos = data if isinstance(data, list) else [data]
        while nodos:
            nodo = nodos.pop(0)
            if not isinstance(nodo, dict):
                continue
            if "@graph" in nodo and isinstance(nodo["@graph"], list):
                nodos.extend(nodo["@graph"])
            tipo = nodo.get("@type", "")
            es_evento = tipo == "Event" or (isinstance(tipo, list) and "Event" in tipo)
            if not es_evento:
                continue
            ini_raw = str(nodo.get("startDate") or "")[:10]
            fin_raw = str(nodo.get("endDate") or ini_raw)[:10]
            try:
                d_ini = date.fromisoformat(ini_raw)
                d_fin = date.fromisoformat(fin_raw)
                if d_fin >= hoy and d_fin >= d_ini:
                    return d_ini, d_fin
            except ValueError:
                continue
    return None


def extraer_fechas_html_es(texto: str) -> tuple[date, date] | None:
    hoy = date.today()
    patron_mismo_mes = re.compile(
        r"\b(?:del\s+)?(\d{1,2})\s*(?:al|-|–|—)\s*(\d{1,2})\s+de\s+("
        + "|".join(MESES_ES.keys())
        + r")\s+(?:de\s+)?(20\d{2})\b",
        re.IGNORECASE,
    )
    candidatos = []
    for m in patron_mismo_mes.finditer(texto):
        d1, d2, mes_txt, anio = int(m.group(1)), int(m.group(2)), m.group(3).lower(), int(m.group(4))
        mes = MESES_ES[mes_txt]
        try:
            ini = date(anio, mes, d1)
            fin = date(anio, mes, d2)
            if fin >= hoy and fin >= ini:
                candidatos.append((ini, fin))
        except ValueError:
            continue

    if not candidatos:
        return None
    candidatos.sort(key=lambda par: par[0])
    return candidatos[0]


def main() -> int:
    os.makedirs("logs", exist_ok=True)
    ahora_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    with open(RUTA_FUENTES, "r", encoding="utf-8") as f:
        fuentes = json.load(f)
    with open(RUTA_EVENTOS, "r", encoding="utf-8") as f:
        eventos = json.load(f)

    por_id = {ev["id"]: ev for ev in eventos}
    activos = [s for s in fuentes.get("eventos_anuales_fijos", []) if s.get("automatizar") is True]

    reporte = {
        "fecha_ejecucion": ahora_iso,
        "salones_revisados": len(activos),
        "actualizados": [],
        "sin_fechas_futuras": [],
        "errores": [],
    }
    cambios = 0

    for salon in activos:
        url = (salon.get("url_oficial") or "").strip()
        if not url.startswith("https://"):
            reporte["errores"].append(f"{salon.get('id_base')}: url_oficial inválida ({url})")
            continue

        print(f"[Parser] Revisando {salon['nombre']} -> {url}")
        time.sleep(1.5)
        try:
            r = requests.get(url, headers=HEADERS, timeout=20, allow_redirects=True)
            r.raise_for_status()
        except Exception as e:
            msg = f"{salon['nombre']} ({url}): error de conexión -> {e}"
            print(f"  [ERROR] {msg}")
            reporte["errores"].append(msg)
            continue

        soup = BeautifulSoup(r.text, "html.parser")
        fechas = extraer_fechas_json_ld(soup)
        metodo = "json-ld"
        if not fechas:
            texto = soup.get_text(" ", strip=True)
            fechas = extraer_fechas_html_es(texto)
            metodo = "html-texto"

        if not fechas:
            print(f"  [En espera] {salon['nombre']}: no hay fechas futuras publicadas todavía.")
            reporte["sin_fechas_futuras"].append(salon["id_base"])
            continue

        d_ini, d_fin = fechas
        ev_id = f"{salon['id_base']}-{d_ini.year}"
        print(f"  [Detectado por {metodo}] {ev_id}: {d_ini.isoformat()} -> {d_fin.isoformat()}")

        existente = por_id.get(ev_id)
        if existente:
            if (
                existente["fechaInicioISO"] != d_ini.isoformat()
                or existente["fechaFinISO"] != d_fin.isoformat()
            ):
                existente["fechaInicioISO"] = d_ini.isoformat()
                existente["fechaFinISO"] = d_fin.isoformat()
                existente["ultimaActualizacion"] = ahora_iso
                existente["fuenteUrl"] = url
                cambios += 1
                reporte["actualizados"].append(ev_id)
        else:
            nuevo = {
                "id": ev_id,
                "nombre": f"{salon['nombre']} {d_ini.year}",
                "fechaInicioISO": d_ini.isoformat(),
                "fechaFinISO": d_fin.isoformat(),
                "comunidad": salon["comunidad"],
                "ciudad": salon["ciudad"],
                "recinto": salon.get("recinto", salon["ciudad"]),
                "direccion": "",
                "lat": None,
                "lng": None,
                "categoria": salon.get("categoria", "comic"),
                "estado": "CONFIRMADO",
                "badges": salon.get("badges", ["Cómic"]),
                "descripcion": salon.get("descripcion", f"Edición {d_ini.year} de {salon['nombre']}."),
                "cartel": "",
                "cartelOrigenUrl": "",
                "cartelProvisional": False,
                "enlaceExterno": url,
                "fuenteUrl": url,
                "ultimaActualizacion": ahora_iso,
                "invitados": [],
            }
            eventos.append(nuevo)
            por_id[ev_id] = nuevo
            cambios += 1
            reporte["actualizados"].append(ev_id)

    if cambios > 0:
        with open(RUTA_EVENTOS, "w", encoding="utf-8") as f:
            json.dump(eventos, f, ensure_ascii=False, indent=2)
            f.write("\n")
        print(f"[Guardado] {cambios} cambio(s) aplicados en {RUTA_EVENTOS}.")
    else:
        print("[Sin cambios] Ningún evento nuevo o modificado.")

    with open(RUTA_LOG, "w", encoding="utf-8") as f:
        json.dump(reporte, f, ensure_ascii=False, indent=2)
        f.write("\n")

    return 1 if reporte["errores"] else 0


if __name__ == "__main__":
    sys.exit(main())
