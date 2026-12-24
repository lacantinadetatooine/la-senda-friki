import io
import json
import os
import re
import time
from datetime import date
from urllib.parse import urljoin, quote, urlsplit
import requests
from bs4 import BeautifulSoup

try:
    from PIL import Image
    TIENE_PILLOW = True
except ImportError:
    TIENE_PILLOW = False

RUTA_EVENTOS = "data/eventos.json"
CARPETA_CARTELES = "carteles"
MAX_ANCHO_PX = 720
CALIDAD_WEBP = 80

HEADERS = {
    "User-Agent": "LaSendaFrikiBot/1.0 (+https://github.com/lacantinadetatooine/la-senda-friki)",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
}

PALABRAS_DESCARTAR = ("logo", "/logos/", "favicon", "sprite", "icon", "badge", "pixel", "avatar")


def limpiar_nombre(texto: str) -> str:
    return re.sub(r"[^a-zA-Z0-9_-]", "-", texto).strip("-")


def obtener_anio_evento(ev: dict) -> int | None:
    for campo in ("fechaInicioISO", "nombre", "id"):
        valor = str(ev.get(campo) or "")
        m = re.search(r"\b(20\d{2})\b", valor)
        if m:
            return int(m.group(1))
    return None


def es_url_descartable(url_img: str) -> bool:
    u = (url_img or "").lower()
    if not u.startswith("https://") and not u.startswith("http://"):
        return True
    if u.split("?")[0].endswith(".svg"):
        return True
    return any(p in u for p in PALABRAS_DESCARTAR)


def anios_cartel(url, contexto=""):
    # Solo el nombre del archivo y su descripción. Las carpetas suelen ser la fecha de subida.
    nombre = urlsplit(url).path.rsplit("/", 1)[-1].lower()
    anios = {int(a) for a in re.findall(r"(?<!\d)20\d{2}(?!\d)", nombre + " " + contexto)}
    # Formatos editoriales Cartel-Comic-27-scaled y CartelFeriaComic26_a4.
    corto = re.fullmatch(r"(?:cartel|poster)[-_]?(?:feria[-_]?)?c[oó]mic[-_]?(\d{2})"
                         r"(?:-scaled|_a[0-5](?:[_-].*)?)?\.(?:png|webp|jpe?g)", nombre)
    if corto:
        anios.add(2000 + int(corto[1]))
    return anios


def es_cartel_no_confirmado(ev: dict, url_img: str, texto_extra: str, anio_evento: int | None) -> tuple[bool, str]:
    if not anio_evento:
        return False, ""

    # 1. Si el estado del evento no es CONFIRMADO, el cartel tampoco se da por oficial
    estado = str(ev.get("estado") or "").strip().upper()
    if estado and estado != "CONFIRMADO":
        return True, f"estado del evento='{estado}'"

    if anios_cartel(url_img, texto_extra) == {anio_evento}:
        return False, ""
    return True, f"El cartel no identifica claramente la edición {anio_evento}"


def buscar_url_imagen_en_html(url_web: str) -> tuple[str | None, str]:
    try:
        r = requests.get(url_web, headers=HEADERS, timeout=20, allow_redirects=True)
        r.raise_for_status()
        soup = BeautifulSoup(r.text, "html.parser")
        base_url = r.url

        # 1. Priorizar imágenes marcadas como cartel o poster (descartando logos)
        for img in soup.find_all("img"):
            src = img.get("src") or img.get("data-src")
            if not src or src.startswith("data:"):
                continue
            url_cand = urljoin(base_url, src.strip())
            if es_url_descartable(url_cand):
                continue
            alt = img.get("alt", "")
            texto_img = f"{src} {alt}".lower()
            if "cartel" in texto_img or "poster" in texto_img:
                return url_cand, alt

        # 2. Meta og:image o twitter:image (descartando logos)
        for selector in [
            ("meta", {"property": "og:image"}),
            ("meta", {"name": "og:image"}),
            ("meta", {"name": "twitter:image"}),
            ("meta", {"property": "twitter:image"}),
        ]:
            tag = soup.find(selector[0], attrs=selector[1])
            if tag and tag.get("content"):
                url_cand = urljoin(base_url, tag["content"].strip())
                if not es_url_descartable(url_cand):
                    return url_cand, ""

        # 3. Imagen con palabras clave de portada/hero (sin logos)
        claves = ("portada", "banner", "hero", "salon", "comic", "manga")
        for img in soup.find_all("img"):
            src = img.get("src") or img.get("data-src")
            if not src or src.startswith("data:"):
                continue
            url_cand = urljoin(base_url, src.strip())
            if es_url_descartable(url_cand):
                continue
            alt = img.get("alt", "")
            texto_img = f"{src} {alt}".lower()
            if any(c in texto_img for c in claves):
                return url_cand, alt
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
            if img_url and not es_url_descartable(img_url):
                return img_url
    except Exception as e:
        print(f"  [Aviso] Microlink falló para {url_web}: {e}")
    return None


def descargar_y_guardar_imagen(url_img: str, ruta_base: str) -> str | None:
    try:
        r = requests.get(url_img, headers=HEADERS, timeout=25)
        r.raise_for_status()
        if len(r.content) < 5000:
            print(f"  [Descartada] Imagen demasiado pequeña ({len(r.content)} bytes): {url_img}")
            return None

        if TIENE_PILLOW:
            img = Image.open(io.BytesIO(r.content))
            w, h = img.size
            if w < 200 or h < 200:
                print(f"  [Descartada] Dimensiones insuficientes ({w}x{h}): {url_img}")
                return None
            if w / h > 2.2:
                print(f"  [Descartada] Proporción demasiado apaisada ({w}x{h}): {url_img}")
                return None
            if img.mode in ("RGBA", "P"):
                img = img.convert("RGB")
            if w > MAX_ANCHO_PX:
                nuevo_h = int(h * (MAX_ANCHO_PX / w))
                img = img.resize((MAX_ANCHO_PX, nuevo_h), Image.Resampling.LANCZOS)
            ruta_final = f"{ruta_base}.webp"
            img.save(ruta_final, format="WEBP", quality=CALIDAD_WEBP, method=6)
            return ruta_final

        ruta_final = f"{ruta_base}.jpg"
        with open(ruta_final, "wb") as f:
            f.write(r.content)
        return ruta_final
    except Exception as e:
        print(f"  [Aviso] Error descargando {url_img}: {e}")
        return None


def comprimir_existentes_si_pesan(eventos: list) -> int:
    if not TIENE_PILLOW:
        return 0
    cambios = 0
    for ev in eventos:
        ruta = (ev.get("cartel") or "").strip()
        if not ruta or not os.path.exists(ruta):
            continue
        peso_kb = os.path.getsize(ruta) / 1024
        if ruta.lower().endswith(".webp") and peso_kb <= 200:
            continue
        if peso_kb > 200 or not ruta.lower().endswith(".webp"):
            try:
                img = Image.open(ruta)
                if img.mode in ("RGBA", "P"):
                    img = img.convert("RGB")
                w, h = img.size
                if w > MAX_ANCHO_PX:
                    img = img.resize((MAX_ANCHO_PX, int(h * (MAX_ANCHO_PX / w))), Image.Resampling.LANCZOS)
                nueva_ruta = os.path.splitext(ruta)[0] + ".webp"
                img.save(nueva_ruta, format="WEBP", quality=CALIDAD_WEBP, method=6)
                if nueva_ruta != ruta and os.path.exists(nueva_ruta):
                    os.remove(ruta)
                ev["cartel"] = nueva_ruta.replace("\\", "/")
                cambios += 1
                print(f"  [Optimizado] {ruta} ({peso_kb:.0f} KB) -> {nueva_ruta} ({os.path.getsize(nueva_ruta)/1024:.0f} KB)")
            except Exception as e:
                print(f"  [Aviso] No se pudo optimizar {ruta}: {e}")
    return cambios


def main():
    os.makedirs(CARPETA_CARTELES, exist_ok=True)

    with open(RUTA_EVENTOS, "r", encoding="utf-8") as f:
        eventos = json.load(f)

    cambios = comprimir_existentes_si_pesan(eventos)

    for ev in eventos:
        ev_id = limpiar_nombre(ev.get("id", "evento"))
        cartel_actual = (ev.get("cartel") or "").strip()
        es_provisional_actual = bool(ev.get("cartelProvisional", False))
        url_origen_anterior = (ev.get("cartelOrigenUrl") or "").strip()
        url_web = (ev.get("enlaceExterno") or "").strip()
        anio_evento = obtener_anio_evento(ev)

        if not url_web.startswith("https://"):
            print(f"[Saltar] {ev.get('nombre')}: enlaceExterno no es https://.")
            continue

        # Si ya tiene cartel y su estado es no confirmado, lo marca provisional sin necesidad de re-descargar
        estado = str(ev.get("estado") or "").strip().upper()
        if cartel_actual and os.path.exists(cartel_actual) and estado and estado != "CONFIRMADO":
            if not es_provisional_actual:
                ev["cartelProvisional"] = True
                cambios += 1
                print(f"[Provisional] {ev.get('nombre')}: marcado como pendiente porque estado='{estado}'.")
            else:
                print(f"[Pendiente] {ev.get('nombre')}: mantiene cartel provisional (estado='{estado}').")
            continue

        # Revisar también imágenes antiguas ya guardadas como definitivas.
        anios = anios_cartel(url_origen_anterior)
        if (cartel_actual and os.path.isfile(cartel_actual) and not es_provisional_actual
                and anios and anios != {anio_evento}):
            ev["cartelProvisional"] = es_provisional_actual = True
            cambios += 1
            print(f"[Revisión] {ev_id}: la imagen guardada corresponde a otra edición o es ambigua.")

        if cartel_actual and not es_provisional_actual and os.path.exists(cartel_actual):
            # Re-verifica si falta >9 meses y el origen no menciona el año
            ini = str(ev.get("fechaInicioISO") or "")[:10]
            recheck_lejano = False
            try:
                d_ini = date.fromisoformat(ini)
                if (d_ini - date.today()).days > 270 and anio_evento and str(anio_evento) not in url_origen_anterior:
                    recheck_lejano = True
            except ValueError:
                pass
            if not recheck_lejano:
                print(f"[OK] {ev.get('nombre')}: cartel definitivo ({cartel_actual}).")
                continue

        print(f"[Buscando] {ev.get('nombre')} (año {anio_evento}) -> {url_web}")
        time.sleep(1.5)
        url_img, texto_contexto = buscar_url_imagen_en_html(url_web)
        if not url_img:
            url_img = buscar_url_imagen_microlink(url_web)
            texto_contexto = ""

        if not url_img:
            print(f"  [Sin cartel válido] Se mantiene sin logo/imagen genérica para {ev.get('nombre')}.")
            continue

        provisional_detectado, motivo = es_cartel_no_confirmado(ev, url_img, texto_contexto, anio_evento)

        if provisional_detectado and url_img != url_origen_anterior:
            print(f"  [Revisión] {ev_id}: imagen sin confirmar. Se conserva la ficha actual. {url_img}")
            continue

        if cartel_actual and os.path.exists(cartel_actual) and url_img == url_origen_anterior:
            if es_provisional_actual != provisional_detectado:
                ev["cartelProvisional"] = provisional_detectado
                cambios += 1
                print(f"  [Estado actualizado] Misma imagen -> provisional={provisional_detectado} ({motivo})")
            else:
                print(f"  [Sin cambios] Misma imagen (provisional={provisional_detectado}) {motivo}")
            continue

        print(f"  [Encontrada] {url_img} (provisional={provisional_detectado}) {motivo}")
        ruta_guardada = descargar_y_guardar_imagen(url_img, os.path.join(CARPETA_CARTELES, ev_id))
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
