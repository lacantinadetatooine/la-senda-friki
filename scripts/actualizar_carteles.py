import json
import os
import re
from urllib.parse import urljoin, quote
import requests
from bs4 import BeautifulSoup

RUTA_EVENTOS = "data/eventos.json"
CARPETA_CARTELES = "carteles"

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/122.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
}


def limpiar_nombre(texto: str) -> str:
    return re.sub(r"[^a-zA-Z0-9_-]", "-", texto).strip("-")


def obtener_anio_evento(ev: dict) -> int | None:
    for campo in ("fechaInicioISO", "fechas", "nombre", "id"):
        valor = str(ev.get(campo) or "")
        m = re.search(r"\b(20\d{2})\b", valor)
        if m:
            return int(m.group(1))
    return None


def es_imagen_de_anio_anterior(url_img: str, texto_extra: str, anio_evento: int | None) -> bool:
    if not anio_evento:
        return False
    muestra = f"{url_img} {texto_extra}"
    anios_encontrados = [int(a) for a in re.findall(r"(20\d{2})", muestra)]
    if not anios_encontrados:
        return False
    # Si aparece el año del evento, no es provisional
    if anio_evento in anios_encontrados:
        return False
    # Si solo aparecen años anteriores al del evento, lo marcamos como provisional
    return any(a < anio_evento for a in anios_encontrados)


def obtener_extension(content_type: str, url: str) -> str:
    ct = (content_type or "").lower()
    if "png" in ct:
        return ".png"
    if "webp" in ct:
        return ".webp"
    if "jpeg" in ct or "jpg" in ct:
        return ".jpg"
    url_low = url.lower().split("?")[0]
    for ext in (".png", ".webp", ".jpeg", ".jpg"):
        if url_low.endswith(ext):
            return ".jpg" if ext == ".jpeg" else ext
    return ".jpg"


def buscar_url_imagen_en_html(url_web: str) -> tuple[str | None, str]:
    try:
        r = requests.get(url_web, headers=HEADERS, timeout=20, allow_redirects=True)
        r.raise_for_status()
        soup = BeautifulSoup(r.text, "html.parser")
        base_url = r.url

        # 1. Meta og:image o twitter:image
        for selector in [
            ("meta", {"property": "og:image"}),
            ("meta", {"name": "og:image"}),
            ("meta", {"name": "twitter:image"}),
            ("meta", {"property": "twitter:image"}),
        ]:
            tag = soup.find(selector[0], attrs=selector[1])
            if tag and tag.get("content"):
                return urljoin(base_url, tag["content"].strip()), ""

        # 2. Primera imagen con palabra clave típica de cartel/banner
        claves = ("cartel", "poster", "portada", "banner", "hero", "salon", "comic", "manga")
        for img in soup.find_all("img"):
            src = img.get("src") or img.get("data-src")
            if not src or src.startswith("data:") or src.lower().endswith(".svg"):
                continue
            alt = img.get("alt", "")
            texto_img = f"{src} {alt} {img.get('class', '')}".lower()
            if any(c in texto_img for c in claves):
                return urljoin(base_url, src.strip()), alt

        # 3. Respaldo: primera imagen normal no-icono
        for img in soup.find_all("img"):
            src = img.get("src") or img.get("data-src")
            if not src or src.startswith("data:") or src.lower().endswith(".svg"):
                continue
            if "logo" in src.lower() or "icon" in src.lower() or "favicon" in src.lower():
                continue
            return urljoin(base_url, src.strip()), img.get("alt", "")
    except Exception as e:
        print(f"  [Aviso] No se pudo leer HTML de {url_web}: {e}")
    return None, ""


def buscar_url_imagen_microlink(url_web: str) -> str | None:
    try:
        api_url = f"https://api.microlink.io?url={quote(url_web, safe='')}"
        r = requests.get(api_url, timeout=20)
        if r.status_code == 200:
            data = r.json()
            img_url = data.get("data", {}).get("image", {}).get("url")
            if img_url:
                return img_url
    except Exception as e:
        print(f"  [Aviso] Microlink falló para {url_web}: {e}")
    return None


def descargar_imagen(url_img: str, ruta_base: str) -> str | None:
    try:
        r = requests.get(url_img, headers=HEADERS, timeout=25)
        r.raise_for_status()
        if len(r.content) < 2000:
            print(f"  [Aviso] Imagen demasiado pequeña ({len(r.content)} bytes): {url_img}")
            return None
        ext = obtener_extension(r.headers.get("Content-Type", ""), url_img)
        ruta_final = f"{ruta_base}{ext}"
        with open(ruta_final, "wb") as f:
            f.write(r.content)
        return ruta_final
    except Exception as e:
        print(f"  [Aviso] Error descargando {url_img}: {e}")
        return None


def main():
    os.makedirs(CARPETA_CARTELES, exist_ok=True)

    with open(RUTA_EVENTOS, "r", encoding="utf-8") as f:
        eventos = json.load(f)

    cambios = 0
    for ev in eventos:
        ev_id = limpiar_nombre(ev.get("id", "evento"))
        cartel_actual = (ev.get("cartel") or "").strip()
        es_provisional_actual = bool(ev.get("cartelProvisional", False))
        url_origen_anterior = (ev.get("cartelOrigenUrl") or "").strip()
        url_web = (ev.get("enlaceExterno") or "").strip()
        anio_evento = obtener_anio_evento(ev)

        if not url_web.startswith("http"):
            print(f"[Saltar] {ev.get('nombre')}: sin enlaceExterno válido.")
            continue

        # Si ya tiene cartel definitivo y el archivo existe, no hace falta volver a consultarlo
        if cartel_actual and not es_provisional_actual and os.path.exists(cartel_actual):
            print(f"[OK] {ev.get('nombre')}: cartel definitivo ({cartel_actual}).")
            continue

        print(f"[Buscando] {ev.get('nombre')} (año {anio_evento}) -> {url_web}")
        url_img, alt_img = buscar_url_imagen_en_html(url_web)
        if not url_img:
            url_img = buscar_url_imagen_microlink(url_web)
            alt_img = ""

        if not url_img:
            print(f"  [Sin imagen] No se encontró portada para {ev.get('nombre')}.")
            continue

        provisional_detectado = es_imagen_de_anio_anterior(url_img, alt_img, anio_evento)

        # Si es la misma URL que ya teníamos descargada y el estado no cambia, saltamos
        if cartel_actual and os.path.exists(cartel_actual) and url_img == url_origen_anterior:
            if es_provisional_actual != provisional_detectado:
                ev["cartelProvisional"] = provisional_detectado
                cambios += 1
            print(f"  [Sin cambios] {ev.get('nombre')}: misma portada (provisional={provisional_detectado}).")
            continue

        print(f"  [Encontrada] {url_img} (provisional={provisional_detectado})")
        ruta_guardada = descargar_imagen(url_img, os.path.join(CARPETA_CARTELES, ev_id))
        if ruta_guardada:
            ev["cartel"] = ruta_guardada.replace("\\", "/")
            ev["cartelOrigenUrl"] = url_img
            ev["cartelProvisional"] = provisional_detectado
            cambios += 1
            print(f"  [Guardada] {ev['cartel']}")

    if cambios > 0:
        with open(RUTA_EVENTOS, "w", encoding="utf-8") as f:
            json.dump(eventos, f, ensure_ascii=False, indent=2)
            f.write("\n")
        print(f"Actualizado {RUTA_EVENTOS} con {cambios} cambio(s).")
    else:
        print("No hubo cambios en los carteles.")


if __name__ == "__main__":
    main()
