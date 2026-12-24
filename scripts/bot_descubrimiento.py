import html as html_lib
import time
import urllib.error
from email.utils import parsedate_to_datetime

if __package__:
    from . import invitados, radar, validar_eventos
else:
    import invitados
    import radar
    import validar_eventos
import hashlib
import json
import os
import re
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FUENTES_PATH = os.path.join(BASE_DIR, "data", "fuentes.json")
EVENTOS_PATH = os.path.join(BASE_DIR, "data", "eventos.json")
PENDIENTES_PATH = os.path.join(BASE_DIR, "data", "pendientes.json")
LOG_PATH = os.path.join(BASE_DIR, "logs", "ultimo_barrido.json")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
}


def cargar_json(ruta, defecto):
    if not os.path.exists(ruta):
        return defecto
    with open(ruta, "r", encoding="utf-8") as f:
        contenido = f.read().strip()
        return json.loads(contenido) if contenido else defecto


def guardar_json(ruta, datos):
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    with open(ruta, "w", encoding="utf-8") as f:
        json.dump(datos, f, indent=2, ensure_ascii=False)


def generar_id(texto):
    return hashlib.sha1(texto.encode("utf-8")).hexdigest()[:10]


def fetch_url(url, timeout=12):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="replace"), resp.status


class LimiteRSS(Exception):
    pass


def descargar_rss(url):
    # Una sola repetición. Si el servidor pide esperar más, posponer todo Google News.
    for intento in range(2):
        try:
            return fetch_url(url)[0]
        except urllib.error.HTTPError as error:
            if error.code != 429:
                raise
            valor = (error.headers or {}).get("Retry-After", "15")
            try:
                espera = (
                    int(valor)
                    if valor.isdigit()
                    else (
                        parsedate_to_datetime(valor) - datetime.now(timezone.utc)
                    ).total_seconds()
                )
            except (TypeError, ValueError, OverflowError):
                espera = 15
            if intento or espera > 45:
                raise LimiteRSS(
                    "Google News devuelve 429. Se posponen las consultas restantes."
                ) from error
            time.sleep(max(5, espera + 1))


def buscar_google_news_rss(consulta):
    query = urllib.parse.quote(consulta)
    url = f"https://news.google.com/rss/search?q={query}&hl=es&gl=ES&ceid=ES:es"
    xml_data = descargar_rss(url)
    root = ET.fromstring(xml_data)
    items = []
    for item in root.findall("./channel/item")[:5]:
        titulo = (item.findtext("title") or "").strip()
        enlace = (item.findtext("link") or "").strip()
        fecha_pub = (item.findtext("pubDate") or "").strip()
        if titulo and enlace:
            items.append({"titulo": titulo, "enlace": enlace, "fecha_pub": fecha_pub})
    return items


def extraer_titulo_html(html):
    match = re.search(r"<title[^>]*>(.*?)</title>", html, re.IGNORECASE | re.DOTALL)
    if not match:
        return ""
    return re.sub(r"\s+", " ", html_lib.unescape(match.group(1))).strip()


def busquedas_extra(semana):
    # Dos consultas adicionales por semana. Cambiamos de temática y territorio.
    temas = [
        '"juegos de mesa" (festival OR feria OR jornadas) España',
        "(convención OR festival) (gaming OR videojuegos OR retro) España",
        '("card show" OR coleccionismo OR TCG) (feria OR convención) España',
        '("ciencia ficción" OR cosplay OR "cultura japonesa") (salón OR festival OR convención) España',
    ]
    regiones = sorted(
        {c["comunidad"] for c in radar.leer(radar.BASE / "data/candidatas.json")}
    )
    return [
        temas[semana % len(temas)],
        f'"{regiones[semana % len(regiones)]}" (manga OR cómic OR friki OR cosplay) (festival OR salón OR feria)',
    ]


def relevante(titulo, anio):
    titulo = titulo.casefold()
    fechas = re.findall(r"\b20\d{2}\b", titulo)
    if fechas and max(map(int, fechas)) < anio:
        return False
    if re.search(
        r"país invitado|a una hora de|monterrey|mé[jx]ico|argentina|chile|colombia|san diego comic.con internacional",
        titulo,
    ):
        return False
    if "merkachusta" in titulo:
        return True
    if "barcelona" in titulo and re.search(r"brujas|bruixes", titulo):
        return bool(re.search(r"festival|fira|feria", titulo))
    if radar.tema_de(titulo) and re.search(
        r"jornadas|convenci[oó]n|festival|feria|fira|card ?show|encuentro|sal[oóò]n",
        titulo,
    ):
        return True
    return bool(
        re.search(
            r"sal[oóò]|convenci[oó]n|festival|feria|fira|comic con|japan weekend|expo|freakcon|ficzone",
            titulo,
        )
        and re.search(
            r"c[oóò]mic|manga|anime|cosplay|japan weekend|freakcon|ficzone", titulo
        )
    )


def mostrar_incidencias_radar(resultado):
    """Mostrar los fallos en Actions aunque la rama no conserve logs/radar.json."""
    fallos = resultado["errores"]
    if not fallos:
        return

    def texto(valor):
        return " ".join(str(valor).split()).replace("`", "'")[:350]

    informe = [f"### Incidencias del radar ({len(fallos)})", ""]
    for i, fallo in enumerate(fallos, 1):
        url = texto(fallo["url"])
        error = texto(fallo["error"])
        if radar.ficha_segura(url):
            tipo = "Ficha de evento"
        elif url == radar.AGENDA + "feed/":
            tipo = "Canal de novedades"
        elif url.startswith(radar.AGENDA):
            tipo = "Agenda"
        elif url == radar.CIRCUITO:
            tipo = "Circuito de sedes"
        else:
            tipo = "Web en seguimiento"

        causa = error
        for clave, etiqueta in (
            ("404", "Página no encontrada"),
            ("429", "Límite de consultas"),
            ("403", "Acceso denegado"),
            ("502", "Respuesta incorrecta del servidor"),
            ("503", "Servicio no disponible"),
            ("504", "Tiempo de espera agotado"),
        ):
            if re.search(rf"^(?:HTTP(?: Error)? )?{clave}\b", error):
                causa = f"HTTP {clave} · {etiqueta}"
                break
        if "timed out" in error.lower():
            causa = "Tiempo de espera agotado"
        print(f"[Radar {i}/{len(fallos)}] {tipo} · {url} · {causa}")
        if causa != error:
            print(f"  Detalle técnico · {error}")
        informe.append(f"{i}. **{tipo}** · `{url}` · `{causa}`")
    destino = os.getenv("GITHUB_STEP_SUMMARY")
    if destino:
        with open(destino, "a", encoding="utf-8") as salida:
            salida.write("\n".join(informe) + "\n\n")


def ejecutar_barrido():
    ahora = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    fuentes = cargar_json(
        FUENTES_PATH, {"busquedas_rss": [], "eventos_anuales_fijos": []}
    )
    incorporadas = radar.incorporar()
    invitados.actualizar()
    validar_eventos.main()
    resultado = radar.rastrear()
    mostrar_incidencias_radar(resultado)
    eventos = cargar_json(EVENTOS_PATH, [])
    pendientes = cargar_json(PENDIENTES_PATH, [])

    ids_existentes = {p.get("id_temporal") for p in pendientes}
    anio_actual = datetime.now(timezone.utc).year
    ediciones = {
        (e.get("enlaceExterno", "").rstrip("/").lower(), e["fechaInicioISO"][:4])
        for e in eventos
    }
    enlaces_rss = {
        p.get("fuente") for p in pendientes if p.get("tipo_alerta") == "noticia_rss"
    }
    rss_ok = 0
    nuevos = []
    errores = []
    revisados_fijos = 0

    print(f"=== Iniciando barrido semanal La Senda Friki ({ahora}) ===\n")

    # 1. Vigilancia de eventos anuales fijos
    for ev in fuentes.get("eventos_anuales_fijos", []):
        if not ev.get("automatizar"):
            continue
        revisados_fijos += 1
        url = ev.get("url_oficial", "").strip()
        if not url:
            continue
        try:
            html, status = fetch_url(url)
            titulo_web = extraer_titulo_html(html)
            print(f"[OK {status}] {ev['nombre']} -> {titulo_web[:70]}")

            for anio in sorted(set(re.findall(r"\b20[0-9]{2}\b", titulo_web))):
                if not anio_actual <= int(anio) <= anio_actual + 2:
                    continue
                if (
                    int(anio) == anio_actual
                    and ev["mes_habitual"] < datetime.now(timezone.utc).month
                ):
                    continue
                id_temp = f"fijo-{ev['id_base']}-{anio}"
                if (
                    id_temp not in ids_existentes
                    and (url.rstrip("/").lower(), anio) not in ediciones
                ):
                    alerta = {
                        "id_temporal": id_temp,
                        "tipo_alerta": "edicion_detectada",
                        "detectado_en": ahora,
                        "fuente": url,
                        "titulo_detectado": titulo_web,
                        "datos_propuestos": {
                            "nombre": f"{ev['nombre']} {anio}",
                            "comunidad": ev["comunidad"],
                            "ciudad": ev["ciudad"],
                            "mesIdx": ev["mes_habitual"] - 1,
                            "enlaceExterno": url,
                            "invitados": [],
                        },
                    }
                    pendientes.append(alerta)
                    nuevos.append(alerta)
                    ids_existentes.add(id_temp)
        except Exception as e:
            msg = f"{ev['nombre']} ({url}): {e}"
            print(f"[ERROR] {msg}")
            errores.append(msg)

    # 2. Descubrimiento por RSS de noticias
    print("\n--- Buscando novedades en RSS ---")
    consultas = fuentes.get("busquedas_rss", []) + busquedas_extra(
        datetime.now(timezone.utc).date().toordinal() // 7
    )
    for i, consulta in enumerate(consultas):
        if i:
            time.sleep(2)
        try:
            consulta = consulta.format(anio=anio_actual, siguiente=anio_actual + 1)
            resultados = buscar_google_news_rss(consulta)
            rss_ok += 1
            for item in resultados:
                titulo = item["titulo"].casefold()
                if item["enlace"] in enlaces_rss or re.search(
                    r"\b(gana|ganador|palmarés|reseña|crónica)\b", titulo
                ):
                    continue
                if not relevante(titulo, anio_actual):
                    continue
                enlaces_rss.add(item["enlace"])
                id_temp = f"rss-{generar_id(item['titulo'])}"
                if id_temp not in ids_existentes:
                    alerta = {
                        "id_temporal": id_temp,
                        "tipo_alerta": "noticia_rss",
                        "detectado_en": ahora,
                        "consulta": consulta,
                        "fuente": item["enlace"],
                        "titulo_detectado": item["titulo"],
                        "fecha_publicacion": item["fecha_pub"],
                    }
                    pendientes.append(alerta)
                    nuevos.append(alerta)
                    ids_existentes.add(id_temp)
            print(f"[RSS OK] '{consulta}' -> {len(resultados)} titulares")
        except LimiteRSS as e:
            errores.append(str(e) + f" ({len(consultas) - i} sin completar)")
            break
        except Exception as e:
            msg = f"RSS '{consulta}': {e}"
            print(f"[RSS ERROR] {msg}")
            errores.append(msg)

    guardar_json(PENDIENTES_PATH, pendientes)

    resumen = {
        "fecha_ejecucion": ahora,
        "salones_fijos_revisados": revisados_fijos,
        "rss_ok": rss_ok,
        "altas_aprobadas": incorporadas,
        "nuevas_alertas": len(nuevos),
        "total_pendientes": len(pendientes),
        "errores": errores,
    }
    guardar_json(LOG_PATH, resumen)
    if not rss_ok and not resultado["fuentes_ok"]:
        raise SystemExit("No respondió ninguna fuente de descubrimiento ni RSS")
    if errores:
        print(f"::warning::{len(errores)} errores en el descubrimiento")

    print(
        f"\n[Radar] {len(resultado['altas'])} pistas nuevas | "
        f"{len(resultado['cambios'])} actualizadas | {len(resultado['errores'])} incidencias"
    )
    print(f"[Webs fijas y RSS] {len(nuevos)} alertas nuevas | {len(errores)} errores")
    print(f"=== Incidencias totales del paso 6 — {len(resultado['errores']) + len(errores)} ===")


if __name__ == "__main__":
    ejecutar_barrido()
