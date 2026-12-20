import json
import re
import time
from datetime import date
from urllib.parse import urljoin, urlparse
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

PALABRAS_SUBPAGINA = (
    "fecha", "fechas", "date", "dates", "edicion", "edición",
    "cartel", "entradas", "ticket", "noticia", "news", "programa",
    "info", "horario", "proxima", "próxima", "cuando", "cuándo",
)


def extraer_texto_completo(soup: BeautifulSoup) -> str:
    partes = []

    if soup.title and soup.title.string:
        partes.append(soup.title.string)

    for meta in soup.find_all("meta"):
        contenido = meta.get("content")
        if contenido:
            partes.append(contenido)

    for img in soup.find_all("img"):
        alt = img.get("alt")
        if alt:
            partes.append(alt)

    for tag in soup(["script", "style", "noscript"]):
        if tag.name == "script" and (tag.get("type") or "").lower() == "application/ld+json":
            continue
        tag.decompose()

    partes.append(soup.get_text(" ", strip=True))
    texto = " ".join(partes).lower()
    return re.sub(r"\s+", " ", texto)


def fechas_en_jsonld(soup: BeautifulSoup, ini_iso: str, fin_iso: str) -> bool:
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

    if d_ini.isoformat() in texto:
        return True, f"ISO {d_ini.isoformat()}"

    num_pat = rf"\b0?{d1}\s*[/\-\.]\s*0?{m_ini}\s*[/\-\.]\s*{anio}\b"
    if re.search(num_pat, texto):
        return True, f"numérico {d1}/{m_ini}/{anio}"

    if d1 != d2 and d_ini.month == d_fin.month:
        rango_pat = (
            rf"\b0?{d1}\b"
            rf"(?:\s*(?:al|a|y|i|and|\-|–|—|,)\s*\d{{1,2}})*"
            rf"\s*(?:al|a|y|i|and|\-|–|—|,)\s*0?{d2}\b"
            rf"(?:\s*(?:de|d'|del|of))?\s*(?:{meses_pat})\b"
            rf".{{0,25}}\b{anio}\b"
        )
        if re.search(rango_pat, texto):
            return True, f"rango textual {d1}-{d2} ({m_ini}/{anio})"

    if d1 == d2:
        unico_pat = (
            rf"\b0?{d1}\b(?:\s*(?:de|d'|del|of))?\s*(?:{meses_pat})\b.{{0,25}}\b{anio}\b"
        )
        if re.search(unico_pat, texto):
            return True, f"fecha única {d1} ({m_ini}/{anio})"

    if d_ini.month != d_fin.month:
        meses_fin_pat = "|".join(MESES[d_fin.month])
        cruce_pat = (
            rf"\b0?{d1}\b.{{0,12}}(?:{meses_pat}).{{0,18}}\b0?{d2}\b.{{0,12}}(?:{meses_fin_pat}).{{0,25}}\b{anio}\b"
        )
        if re.search(cruce_pat, texto):
            return True, f"rango entre meses ({d1}/{m_ini} - {d2}/{d_fin.month}/{anio})"

    return False, "no encontrada en la web oficial"


def buscar_subpaginas_relevantes(soup: BeautifulSoup, base_url: str, anio: str, limite: int = 3) -> list[str]:
    dominio = urlparse(base_url).netloc.lower()
    candidatas = []
    vistas = {base_url.rstrip("/")}

    for a in soup.find_all("a", href=True):
        href = a["href"].strip()
        if href.startswith(("#", "mailto:", "tel:", "javascript:")):
            continue
        url_abs = urljoin(base_url, href).split("#")[0]
        parsed = urlparse(url_abs)
        if parsed.scheme not in ("http", "https") or parsed.netloc.lower() != dominio:
            continue
        url_norm = url_abs.rstrip("/")
        if url_norm in vistas:
            continue

        texto_enlace = (a.get_text(" ", strip=True) + " " + parsed.path).lower()
        puntuacion = 0
        if anio in texto_enlace:
            puntuacion += 3
        for kw in PALABRAS_SUBPAGINA:
            if kw in texto_enlace:
                puntuacion += 1

        if puntuacion > 0:
            vistas.add(url_norm)
            candidatas.append((puntuacion, url_abs))

    candidatas.sort(key=lambda x: x[0], reverse=True)
    return [u for _, u in candidatas[:limite]]


def verificar_url(url: str, d_ini: date, d_fin: date) -> tuple[bool, str]:
    ini_iso = d_ini.isoformat()
    fin_iso = d_fin.isoformat()

    r = requests.get(url, headers=HEADERS, timeout=20, allow_redirects=True)
    r.raise_for_status()
    soup = BeautifulSoup(r.text, "html.parser")

    if fechas_en_jsonld(soup, ini_iso, fin_iso):
        return True, f"JSON-LD en {url}"

    texto = extraer_texto_completo(soup)
    ok, motivo = confirmar_fecha_en_texto(texto, d_ini, d_fin)
    if ok:
        return True, f"{motivo} en {url}"

    # Si no apareció en portada, probamos hasta 3 subpáginas relevantes
    subpaginas = buscar_subpaginas_relevantes(soup, r.url, str(d_ini.year), limite=3)
    for sub_url in subpaginas:
        time.sleep(0.8)
        try:
            rs = requests.get(sub_url, headers=HEADERS, timeout=15, allow_redirects=True)
            rs.raise_for_status()
            soup_sub = BeautifulSoup(rs.text, "html.parser")
            if fechas_en_jsonld(soup_sub, ini_iso, fin_iso):
                return True, f"JSON-LD en {sub_url}"
            texto_sub = extraer_texto_completo(soup_sub)
            ok_sub, motivo_sub = confirmar_fecha_en_texto(texto_sub, d_ini, d_fin)
            if ok_sub:
                return True, f"{motivo_sub} en {sub_url}"
        except Exception:
            continue

    return False, "no encontrada en portada ni en subpáginas relevantes"


def main():
    with open(RUTA_EVENTOS, "r", encoding="utf-8") as f:
        eventos = json.load(f)

    cambios = 0

    for ev in eventos:
        nombre = ev.get("nombre", ev.get("id", "evento"))
        if ev.get("estadoBloqueado") is True:
            print(f"[Bloqueado] {nombre}: estado fijado manualmente ({ev.get('estado')}).")
            continue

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
        time.sleep(1.0)

        try:
            confirmado, motivo = verificar_url(url, d_ini, d_fin)
        except Exception as e:
            confirmado = False
            motivo = f"error al acceder a la web ({e})"

        nuevo_estado = "CONFIRMADO" if confirmado else "ORIENTATIVO"
        estado_actual = str(ev.get("estado") or "").strip().upper()

        if estado_actual != nuevo_estado:
            ev["estado"] = nuevo_estado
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
