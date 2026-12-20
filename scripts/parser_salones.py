import json
import os
import re
import time
from datetime import date
import requests
from bs4 import BeautifulSoup

RUTA_FUENTES = "data/fuentes.json"
RUTA_EVENTOS = "data/eventos.json"
RUTA_LOG = "logs/ultimo_parser.json"

HEADERS = {
    "User-Agent": "LaSendaFrikiBot/1.0 (+https://github.com/lacantinadetatooine/la-senda-friki)",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "es-ES,es;q=0.9,ca;q=0.8,en;q=0.7",
}

MESES_NOMBRES = {
    "enero": 1, "ene": 1, "gener": 1, "gen": 1, "january": 1, "jan": 1,
    "febrero": 2, "feb": 2, "febrer": 2, "february": 2,
    "marzo": 3, "mar": 3, "març": 3, "marc": 3, "march": 3,
    "abril": 4, "abr": 4, "april": 4, "apr": 4,
    "mayo": 5, "may": 5, "maig": 5,
    "junio": 6, "jun": 6, "juny": 6, "june": 6,
    "julio": 7, "jul": 7, "juliol": 7, "july": 7,
    "agosto": 8, "ago": 8, "agost": 8, "august": 8, "aug": 8,
    "septiembre": 9, "setiembre": 9, "sep": 9, "sept": 9, "setembre": 9, "set": 9, "september": 9,
    "octubre": 10, "oct": 10, "october": 10,
    "noviembre": 11, "nov": 11, "novembre": 11, "november": 11,
    "diciembre": 12, "dic": 12, "desembre": 12, "des": 12, "december": 12, "dec": 12,
}

PAT_MES = "|".join(sorted(MESES_NOMBRES.keys(), key=len, reverse=True))
ESTADOS_PROTEGIDOS = {"CANCELADO", "APLAZADO"}


def limpiar_html(soup: BeautifulSoup) -> str:
    partes = []
    if soup.title and soup.title.string:
        partes.append(soup.title.string)
    for meta in soup.find_all("meta"):
        c = meta.get("content")
        if c:
            partes.append(c)
    for img in soup.find_all("img"):
        alt = img.get("alt")
        if alt:
            partes.append(alt)
    for tag in soup(["script", "style", "noscript"]):
        if tag.name == "script" and (tag.get("type") or "").lower() == "application/ld+json":
            partes.append(tag.string or "")
        tag.decompose()
    partes.append(soup.get_text(" ", strip=True))
    return re.sub(r"\s+", " ", " ".join(partes).lower())


def construir_fecha(anio: int, mes: int, dia: int) -> date | None:
    try:
        return date(anio, mes, dia)
    except ValueError:
        return None


def extraer_fechas_candidatas(texto: str, hoy: date) -> list[tuple[date, date]]:
    resultados: set[tuple[date, date]] = set()
    anios_validos = {hoy.year, hoy.year + 1, hoy.year + 2}

    # 1. Rangos entre dos meses distintos: "28 de febrero al 2 de marzo de 2027"
    pat_cruce = re.compile(
        rf"\b(\d{{1,2}})\s*(?:de|d'|del|of)?\s*({PAT_MES})\b\s*(?:al|a|y|i|and|\-|–|—)\s*(\d{{1,2}})\s*(?:de|d'|del|of)?\s*({PAT_MES})\b[^\d]{{0,15}}(20\d{{2}})\b"
    )
    for d1, m1, d2, m2, anio in pat_cruce.findall(texto):
        a = int(anio)
        if a not in anios_validos:
            continue
        f1 = construir_fecha(a, MESES_NOMBRES[m1], int(d1))
        f2 = construir_fecha(a, MESES_NOMBRES[m2], int(d2))
        if f1 and f2 and f2 >= f1 and f2 >= hoy:
            resultados.add((f1, f2))

    # 2. Rangos en el mismo mes: "13 y 14 de febrero de 2027", "26-28 feb 2027"
    pat_rango = re.compile(
        rf"\b(\d{{1,2}})\s*(?:al|a|y|i|and|\-|–|—|,)\s*(\d{{1,2}})\s*(?:de|d'|del|of)?\s*({PAT_MES})\b[^\d]{{0,15}}(20\d{{2}})\b"
    )
    for d1, d2, m, anio in pat_rango.findall(texto):
        a = int(anio)
        if a not in anios_validos:
            continue
        f1 = construir_fecha(a, MESES_NOMBRES[m], int(d1))
        f2 = construir_fecha(a, MESES_NOMBRES[m], int(d2))
        if f1 and f2 and f2 >= f1 and f2 >= hoy:
            resultados.add((f1, f2))

    # 3. Día único textual: "20 de marzo de 2027", "20 març 2027"
    pat_unico = re.compile(
        rf"\b(\d{{1,2}})\s*(?:de|d'|del|of)?\s*({PAT_MES})\b[^\d]{{0,15}}(20\d{{2}})\b"
    )
    for d1, m, anio in pat_unico.findall(texto):
        a = int(anio)
        if a not in anios_validos:
            continue
        f1 = construir_fecha(a, MESES_NOMBRES[m], int(d1))
        if f1 and f1 >= hoy:
            resultados.add((f1, f1))

    # 4. Formato ISO: 2027-02-26
    for y, m, d in re.findall(r"\b(20\d{2})-(\d{2})-(\d{2})\b", texto):
        a = int(y)
        if a not in anios_validos:
            continue
        f1 = construir_fecha(a, int(m), int(d))
        if f1 and f1 >= hoy:
            resultados.add((f1, f1))

    return sorted(resultados, key=lambda x: (x[0], -(x[1] - x[0]).days))


def distancia_mes(m1: int, m2: int) -> int:
    diff = abs(m1 - m2)
    return min(diff, 12 - diff)


def filtrar_por_mes_habitual(candidatas: list[tuple[date, date]], mes_habitual) -> list[tuple[date, date]]:
    if not mes_habitual or not candidatas:
        return candidatas

    # Admite un solo mes (3) o varios ([2, 3])
    meses = mes_habitual if isinstance(mes_habitual, list) else [mes_habitual]
    meses = [int(m) for m in meses if m]

    cercanas = [
        c for c in candidatas
        if any(distancia_mes(c[0].month, m) <= 1 for m in meses)
    ]

    # Si hay fechas en la ventana habitual, se priorizan esas.
    # Si el evento cambió de mes y solo hay otras fechas futuras, no se bloquea.
    return cercanas if cercanas else candidatas


def buscar_evento_existente(eventos: list[dict], fuente_id: str, url_fuente: str, d_ini: date) -> dict | None:
    url_norm = url_fuente.rstrip("/").lower()

    # 1. Por fuenteId o coincidencia de id_base en el id existente
    candidatos = []
    for ev in eventos:
        ev_fuente = str(ev.get("fuenteId") or "").strip()
        ev_id = str(ev.get("id") or "").strip()
        ev_url = str(ev.get("enlaceExterno") or "").rstrip("/").lower()
        if ev_fuente == fuente_id or ev_id.startswith(fuente_id) or (ev_url and ev_url == url_norm):
            candidatos.append(ev)

    if not candidatos:
        return None

    # 2. Emparejar por proximidad de fecha (evita pisar ediciones de sep/oct con la de feb)
    mejor = None
    menor_dist = 99999
    for ev in candidatos:
        ini_str = str(ev.get("fechaInicioISO") or "")[:10]
        try:
            ev_d = date.fromisoformat(ini_str)
            dist = abs((ev_d - d_ini).days)
            if dist < menor_dist:
                menor_dist = dist
                mejor = ev
        except ValueError:
            continue

    # Solo consideramos que es la misma edición si está a <= 60 días
    if mejor is not None and menor_dist <= 60:
        return mejor
    return None


def main() -> None:
    if not os.path.exists(RUTA_FUENTES):
        print(f"[AVISO] No existe {RUTA_FUENTES}. Se omite parser.")
        return

    with open(RUTA_FUENTES, "r", encoding="utf-8") as f:
        fuentes_raw = json.load(f)

    if isinstance(fuentes_raw, dict):
        fuentes = next(
            (v for v in fuentes_raw.values() if isinstance(v, list)),
            [],
        )
    elif isinstance(fuentes_raw, list):
        fuentes = fuentes_raw
    else:
        fuentes = []

    with open(RUTA_EVENTOS, "r", encoding="utf-8") as f:
        eventos = json.load(f)

    hoy = date.today()
    log = {
        "fecha_ejecucion": hoy.isoformat(),
        "fuentes_revisadas": 0,
        "actualizados": [],
        "sin_fechas_futuras": [],
        "errores": [],
    }
    cambios = 0

    for fuente in fuentes:
        if not isinstance(fuente, dict):
            continue
        if not fuente.get("automatizar", False):
            continue

        fuente_id = str(fuente.get("id_base") or fuente.get("id") or "").strip()
        url = str(fuente.get("url") or fuente.get("enlaceExterno") or "").strip()
        mes_habitual = fuente.get("mes_habitual")

        if not fuente_id or not url.startswith("https://"):
            continue

        log["fuentes_revisadas"] += 1
        print(f"[Parser] {fuente_id} -> {url}")
        time.sleep(1.0)

        try:
            r = requests.get(url, headers=HEADERS, timeout=20, allow_redirects=True)
            r.raise_for_status()
            soup = BeautifulSoup(r.text, "html.parser")
            texto = limpiar_html(soup)
            candidatas = extraer_fechas_candidatas(texto, hoy)
            candidatas = filtrar_por_mes_habitual(candidatas, mes_habitual)
        except Exception as e:
            log["errores"].append({"fuente": fuente_id, "error": str(e)})
            print(f"  [ERROR] {e}")
            continue

        if not candidatas:
            log["sin_fechas_futuras"].append(fuente_id)
            print("  [SIN FECHAS] No se encontraron fechas futuras.")
            continue

        # Elegimos el rango más completo de la fecha más próxima
        d_ini, d_fin = candidatas[0]
        ev = buscar_evento_existente(eventos, fuente_id, url, d_ini)

        if ev is not None:
            estado_actual = str(ev.get("estado") or "").upper()
            if not ev.get("fuenteId"):
                ev["fuenteId"] = fuente_id
                cambios += 1
            if ev.get("estadoBloqueado") is True or estado_actual in ESTADOS_PROTEGIDOS:
                print(f"  [PROTEGIDO] {ev.get('id')} no se modifica.")
                continue
            ini_nuevo = d_ini.isoformat()
            fin_nuevo = d_fin.isoformat()
            if ev.get("fechaInicioISO") != ini_nuevo or ev.get("fechaFinISO") != fin_nuevo:
                ev["fechaInicioISO"] = ini_nuevo
                ev["fechaFinISO"] = fin_nuevo
                ev["estado"] = "ORIENTATIVO"
                ev["ultimaActualizacion"] = hoy.isoformat()
                cambios += 1
                log["actualizados"].append({"id": ev.get("id"), "inicio": ini_nuevo, "fin": fin_nuevo})
                print(f"  [ACTUALIZADO] {ev.get('id')} -> {ini_nuevo}..{fin_nuevo} (ORIENTATIVO)")
            else:
                print(f"  [OK] {ev.get('id')} ya coincide ({ini_nuevo}..{fin_nuevo}).")
        else:
            log["sin_fechas_futuras"].append(f"{fuente_id} (fecha detectada {d_ini.isoformat()} sin evento emparejado)")
            print(f"  [NUEVA DETECTADA] {fuente_id}: {d_ini.isoformat()}..{d_fin.isoformat()} (no se duplica automáticamente).")

    os.makedirs(os.path.dirname(RUTA_LOG), exist_ok=True)
    with open(RUTA_LOG, "w", encoding="utf-8") as f:
        json.dump(log, f, ensure_ascii=False, indent=2)
        f.write("\n")

    if cambios > 0:
        with open(RUTA_EVENTOS, "w", encoding="utf-8") as f:
            json.dump(eventos, f, ensure_ascii=False, indent=2)
            f.write("\n")
        print(f"Guardado {RUTA_EVENTOS} con {cambios} actualización(es).")
    else:
        print("Parser finalizado sin cambios en eventos.json.")


if __name__ == "__main__":
    main()
