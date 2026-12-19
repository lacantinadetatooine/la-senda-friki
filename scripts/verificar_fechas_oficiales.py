import json
import re
import time
from datetime import date
import requests
from bs4 import BeautifulSoup

RUTA_EVENTOS = "data/eventos.json"

HEADERS = {
    "User-Agent": "LaSendaFrikiBot/1.0 (+https://github.com/lacantinadetatooine/la-senda-friki)",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "es-ES,es;q=0.9,ca;q=0.8,en;q=0.7",
}

MESES = {
    1: ("enero", "ene", "gener", "gen", "january", "jan"),
    2: ("febrero", "feb", "febrer", "february"),
    3: ("marzo", "mar", "març", "marc", "march"),
    4: ("abril", "abr", "april", "apr"),
    5: ("mayo", "may", "maig"),
    6: ("junio", "jun", "juny", "june"),
    7: ("julio", "jul", "juliol", "july"),
    8: ("agosto", "ago", "agost", "august", "aug"),
    9: ("septiembre", "setiembre", "sep", "sept", "setembre", "set", "september"),
    10: ("octubre", "oct", "october"),
    11: ("noviembre", "nov", "novembre", "november"),
    12: ("diciembre", "dic", "desembre", "des", "december", "dec"),
}


def limpiar_texto(html: str) -> str:
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup(["script", "style", "noscript"]):
        # Conservamos el JSON-LD antes de borrar scripts
        if tag.name == "script" and (tag.get("type") or "").lower() == "application/ld+json":
            continue
        tag.decompose()
    texto = soup.get_text(" ", strip=True).lower()
    return re.sub(r"\s+", " ", texto)


def fechas_en_jsonld(html: str, ini_iso: str, fin_iso: str) -> bool:
    soup = BeautifulSoup(html, "html.parser")
    for script in soup.find_all("script", attrs={"type": "application/ld+json"}):
        raw = script.string or ""
        if ini_iso in raw:
            if not fin_iso or fin_iso == ini_iso or fin_iso in raw:
                return True
    return False


def confirmar_fecha_en_texto(texto: str, d_ini: date, d_fin: date) -> tuple[bool, str]:
    anio = str(d_ini.year)
    m_ini = d_ini.month
    d1, d2 = d_ini.day, d_fin.day
    meses_pat = "|".join(MESES[m_ini])

    # 1. Formato ISO exacto: 2027-12-03
    if d_ini.isoformat() in texto:
        return True, f"ISO {d_ini.isoformat()}"

    # 2. Formato numérico: 03/12/2027, 3-12-2027, 3.12.2027
    num_pat = rf"\b0?{d1}\s*[/\-\.]\s*0?{m_ini}\s*[/\-\.]\s*{anio}\b"
    if re.search(num_pat, texto):
        return True, f"numérico {d1}/{m_ini}/{anio}"

    # 3. Rango textual en español / catalán / inglés (mismo mes):
    # "3 al 6 de diciembre de 2027", "3 - 6 desembre 2027", "3 y 4 de abril 2027", "3, 4, 5 y 6 de diciembre de 2027"
    if d1 != d2 and d_ini.month == d_fin.month:
        rango_pat = (
            rf"\b0?{d1}\b"
            rf"(?:\s*(?:al|a|y|i|and|\-|–|—|,)\s*\d{{1,2}})*"
            rf"\s*(?:al|a|y|i|and|\-|–|—|,)\s*0?{d2}\b"
            rf"(?:\s*(?:de|d'|del|of))?\s*(?:{meses_pat})\b"
            rf".{{0,20}}\b{anio}\b"
        )
        if re.search(rango_pat, texto):
            return True, f"rango textual {d1}-{d2} ({m_ini}/{anio})"

    # 4. Día único textual: "20 de marzo de 2027", "20 març 2027"
    if d1 == d2:
        unico_pat = (
            rf"\b0?{d1}\b(?:\s*(?:de|d'|del|of))?\s*(?:{meses_pat})\b.{{0,20}}\b{anio}\b"
        )
        if re.search(unico_pat, texto):
            return True, f"fecha única {d1} ({m_ini}/{anio})"

    # 5. Rango entre dos meses distintos: "28 de febrero al 2 de marzo de 2027"
    if d_ini.month != d_fin.month:
        meses_fin_pat = "|".join(MESES[d_fin.month])
        cruce_pat = (
            rf"\b0?{d1}\b.{{0,12}}(?:{meses_pat}).{{0,18}}\b0?{d2}\b.{{0,12}}(?:{meses_fin_pat}).{{0,20}}\b{anio}\b"
        )
        if re.search(cruce_pat, texto):
            return True, f"rango entre meses ({d1}/{m_ini} - {d2}/{d_fin.month}/{anio})"

    return False, "no encontrada en la web oficial"


def main():
    with open(RUTA_EVENTOS, "r", encoding="utf-8") as f:
        eventos = json.load(f)

    cambios = 0

    for ev in eventos:
        nombre = ev.get("nombre", ev.get("id", "evento"))
        url = (ev.get("enlaceExterno") or "").strip()
        ini_iso = str(ev.get("fechaInicioISO") or "")[:10]
        fin_iso = str(ev.get("fechaFinISO") or ini_iso)[:10]

        if not url.startswith("https://") or not ini_iso:
            print(f"[Saltar] {nombre}: falta enlace https:// o fechaInicioISO.")
            continue

        try:
            d_ini = date.fromisoformat(ini_iso)
            d_fin = date.fromisoformat(fin_iso)
        except ValueError:
            print(f"[Saltar] {nombre}: fecha inválida ({ini_iso} - {fin_iso}).")
            continue

        print(f"[Verificando] {nombre} ({ini_iso}..{fin_iso}) -> {url}")
        time.sleep(1.2)

        confirmado = False
        motivo = ""

        try:
            r = requests.get(url, headers=HEADERS, timeout=20, allow_redirects=True)
            r.raise_for_status()
            html = r.text
            if fechas_en_jsonld(html, ini_iso, fin_iso):
                confirmado = True
                motivo = "JSON-LD schema.org/Event"
            else:
                texto = limpiar_texto(html)
                confirmado, motivo = confirmar_fecha_en_texto(texto, d_ini, d_fin)
        except Exception as e:
            confirmado = False
            motivo = f"error al acceder a la web ({e})"

        nuevo_estado = "CONFIRMADO" if confirmado else "ORIENTATIVO"
        estado_actual = str(ev.get("estado") or "").strip().upper()

        if estado_actual != nuevo_estado:
            ev["estado"] = nuevo_estado
            if not confirmado:
                ev["cartelProvisional"] = True
            cambios += 1
            print(f"  [CAMBIO] {estado_actual or 'VACÍO'} -> {nuevo_estado} ({motivo})")
        else:
            print(f"  [SIN CAMBIOS] {nuevo_estado} ({motivo})")

    if cambios > 0:
        with open(RUTA_EVENTOS, "w", encoding="utf-8") as f:
            json.dump(eventos, f, ensure_ascii=False, indent=2)
            f.write("\n")
        print(f"Actualizado {RUTA_EVENTOS} con {cambios} cambio(s) de estado.")
    else:
        print("No hubo cambios de estado en las fechas.")


if __name__ == "__main__":
    main()
