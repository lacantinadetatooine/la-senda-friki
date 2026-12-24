import json
import os
import re
import time
from datetime import date
from urllib.parse import urljoin, urlparse
import requests
from bs4 import BeautifulSoup

RUTA_EVENTOS = "data/eventos.json"
RUTA_FALLOS = "logs/fallos_verificacion.json"
FALLOS_PARA_AVISAR = 2

ESTADOS_PROTEGIDOS = {"CANCELADO", "APLAZADO"}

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


def cargar_fallos() -> dict[str, int]:
    if not os.path.exists(RUTA_FALLOS):
        return {}
    try:
        with open(RUTA_FALLOS, "r", encoding="utf-8") as f:
            data = json.load(f)
            return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def guardar_fallos(fallos: dict[str, int]) -> None:
    os.makedirs(os.path.dirname(RUTA_FALLOS), exist_ok=True)
    with open(RUTA_FALLOS, "w", encoding="utf-8") as f:
        json.dump(fallos, f, ensure_ascii=False, indent=2)
        f.write("\n")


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


def objetos_evento(obj):
    if isinstance(obj, list):
        for item in obj:
            yield from objetos_evento(item)
    elif isinstance(obj, dict):
        tipos = obj.get("@type", [])
        if isinstance(tipos, str):
            tipos = [tipos]
        if isinstance(tipos, list) and any(str(t).endswith("Event") for t in tipos):
            yield obj
        for valor in obj.values():
            yield from objetos_evento(valor)


def fechas_en_jsonld(soup, ini_iso, fin_iso):
    for script in soup.find_all("script", type="application/ld+json"):
        try:
            datos = json.loads(script.string or "")
        except ValueError:
            continue
        for evento in objetos_evento(datos):
            inicio = str(evento.get("startDate"))[:10]
            fin = str(evento.get("endDate") or inicio)[:10]
            if (inicio, fin) == (ini_iso, fin_iso):
                estado = str(evento.get("eventStatus", "")).split("/")[-1]
                if estado in {"EventCancelled", "EventPostponed", "EventRescheduled"}:
                    raise CambioDetectado(estado)
                return True
    return False


class CambioDetectado(Exception):
    pass


def confirmar_fecha_en_texto(texto: str, d_ini: date, d_fin: date) -> tuple[bool, str]:
    anio = str(d_ini.year)
    m_ini = d_ini.month
    d1, d2 = d_ini.day, d_fin.day
    meses_pat = "|".join(MESES[m_ini])

    if d_ini == d_fin and d_ini.isoformat() in texto:
        return True, f"ISO {d_ini.isoformat()}"

    num_pat = rf"\b0?{d1}\s*[/\-\.]\s*0?{m_ini}\s*[/\-\.]\s*{anio}\b"
    if d_ini == d_fin and re.search(num_pat, texto):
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

    if d_ini == d_fin:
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


def rango_en_cabecera(soup, inicio, fin):
    """Solo se admite un rango sin año si la edición se puede corroborar."""
    if inicio >= fin or (inicio.year, inicio.month) != (fin.year, fin.month):
        return False
    meses = "|".join(MESES[inicio.month])
    patron = (rf"^(?:del?\s+)?0?{inicio.day}\s*(?:al|a|[-–—])\s*0?{fin.day}"
              rf"\s+(?:de\s+)?(?:{meses})\.?\s*(?:$|[·|•])")
    cabeceras = [h.get_text(" ", strip=True).casefold() for h in soup.select("h1,h2,h3,h4,h5,h6")]
    ediciones = set()
    rango = False
    for texto in cabeceras:
        if re.search(r"\b(?:cancelad[oa]|aplazad[oa]|pospuest[oa])\b", texto):
            return False
        ediciones.update(re.findall(r"\b(?:carteles?|edición|edicio|edició|cartel oficial)\s+(20\d{2})\b", texto))
        if re.match(patron, texto) and not re.search(r"\b20\d{2}\b", texto):
            rango = True
    return rango and ediciones == {str(inicio.year)}


def es_pagina_visita(ruta):
    return bool(re.search(r"/(?:visitar|visitantes|entradas|horarios|fechas|tickets)(?:/|$)", ruta.lower()))


def corrobora_fin(soup, fin):
    texto = soup.get_text(" ", strip=True)
    fechas = set(re.findall(rf"\b0?{fin.day}/0?{fin.month}/(20\d{{2}})\b", texto))
    return fechas == {str(fin.year)} and not re.search(
        r"\b(?:cancelad[oa]|aplazad[oa]|pospuest[oa])\b", texto, re.I)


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
        puntuacion = 10 if es_pagina_visita(parsed.path) else 0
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
    """Devuelve (confirmado, motivo). Lanza excepción si hay fallo de red/HTTP en la portada."""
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

    rango = rango_en_cabecera(soup, d_ini, d_fin)
    subpaginas = buscar_subpaginas_relevantes(soup, r.url, str(d_ini.year), limite=3)
    for sub_url in subpaginas:
        time.sleep(0.8)
        try:
            rs = requests.get(sub_url, headers=HEADERS, timeout=15, allow_redirects=True)
            rs.raise_for_status()
            soup_sub = BeautifulSoup(rs.text, "html.parser")
            if fechas_en_jsonld(soup_sub, ini_iso, fin_iso):
                return True, f"JSON-LD en {sub_url}"
            if (rango and es_pagina_visita(urlparse(rs.url).path)
                    and urlparse(rs.url).netloc == urlparse(r.url).netloc
                    and corrobora_fin(soup_sub, d_fin)):
                return True, f"rango en portada, edición {d_ini.year} y fecha final en {rs.url}"
            texto_sub = extraer_texto_completo(soup_sub)
            ok_sub, motivo_sub = confirmar_fecha_en_texto(texto_sub, d_ini, d_fin)
            if ok_sub:
                return True, f"{motivo_sub} en {sub_url}"
        except CambioDetectado:
            raise
        except Exception:
            continue

    return False, "no encontrada en portada ni en subpáginas relevantes"


def main():
    with open(RUTA_EVENTOS, "r", encoding="utf-8") as f:
        eventos = json.load(f)

    fallos = cargar_fallos()
    cambios = 0

    for ev in eventos:
        ev_id = str(ev.get("id") or "").strip()
        nombre = ev.get("nombre", ev_id or "evento")
        estado_actual = str(ev.get("estado") or "").strip().upper()

        if ev.get("estadoBloqueado") is True:
            print(f"[Bloqueado] {nombre}: estado fijado manualmente ({estado_actual}).")
            continue

        if estado_actual in ESTADOS_PROTEGIDOS:
            print(f"[Protegido] {nombre}: se mantiene en {estado_actual}.")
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
        except CambioDetectado as e:
            print(f"::warning::Revisar {ev_id} en {url} por {e}")
            continue
        except Exception as e:
            print(f"::warning::[ERROR RED] Se mantiene {estado_actual or 'SIN ESTADO'} ({e})")
            continue

        if confirmado:
            if ev_id in fallos:
                fallos.pop(ev_id, None)
            if estado_actual != "CONFIRMADO":
                ev["estado"] = "CONFIRMADO"
                cambios += 1
                print(f"  [CAMBIO] {estado_actual or 'VACÍO'} -> CONFIRMADO ({motivo})")
            else:
                print(f"  [OK] CONFIRMADO ({motivo})")
        else:
            if estado_actual == "CONFIRMADO":
                cuenta = fallos.get(ev_id, 0) + 1
                fallos[ev_id] = cuenta
                if cuenta >= FALLOS_PARA_AVISAR:
                    print(f"::warning::{ev_id} conserva CONFIRMADO. Revisar {url} tras {cuenta} comprobaciones sin fecha")
                else:
                    print(f"  [AVISO] Se mantiene CONFIRMADO ({motivo})")
            else:
                if estado_actual != "ORIENTATIVO":
                    ev["estado"] = "ORIENTATIVO"
                    cambios += 1
                    print(f"  [CAMBIO] {estado_actual or 'VACÍO'} -> ORIENTATIVO ({motivo})")
                else:
                    print(f"  [SIN CAMBIOS] ORIENTATIVO ({motivo})")

    guardar_fallos(fallos)

    if cambios > 0:
        with open(RUTA_EVENTOS, "w", encoding="utf-8") as f:
            json.dump(eventos, f, ensure_ascii=False, indent=2)
            f.write("\n")
        print(f"Actualizado {RUTA_EVENTOS} con {cambios} cambio(s) de estado.")
    else:
        print("No hubo cambios de estado en las fechas.")


if __name__ == "__main__":
    main()
