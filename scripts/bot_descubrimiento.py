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


def buscar_google_news_rss(consulta):
    query = urllib.parse.quote(consulta)
    url = f"https://news.google.com/rss/search?q={query}&hl=es&gl=ES&ceid=ES:es"
    xml_data, _ = fetch_url(url)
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
    return re.sub(r"\s+", " ", match.group(1)).strip()


def ejecutar_barrido():
    ahora = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    fuentes = cargar_json(FUENTES_PATH, {"busquedas_rss": [], "eventos_anuales_fijos": []})
    eventos = cargar_json(EVENTOS_PATH, [])
    pendientes = cargar_json(PENDIENTES_PATH, [])

    ids_existentes = {p.get("id_temporal") for p in pendientes}
    enlaces_oficiales = {e.get("enlaceExterno", "").rstrip("/").lower() for e in eventos if e.get("enlaceExterno")}

    nuevos = []
    errores = []
    revisados_fijos = 0

    print(f"=== Iniciando barrido semanal La Senda Friki ({ahora}) ===\n")

    # 1. Vigilancia de eventos anuales fijos
    for ev in fuentes.get("eventos_anuales_fijos", []):
        revisados_fijos += 1
        url = ev.get("url_oficial", "").strip()
        if not url:
            continue
        try:
            html, status = fetch_url(url)
            titulo_web = extraer_titulo_html(html)
            print(f"[OK {status}] {ev['nombre']} -> {titulo_web[:70]}")

            # Si menciona un año nuevo (2027 o 2028) lo metemos en pendientes para revisar fechas
            anio_match = re.search(r"\b(2027|2028)\b", titulo_web)
            if anio_match:
                anio = anio_match.group(1)
                id_temp = f"fijo-{ev['id_base']}-{anio}"
                if id_temp not in ids_existentes and url.rstrip("/").lower() not in enlaces_oficiales:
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
                            "invitados_confirmados": []
                        }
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
    for consulta in fuentes.get("busquedas_rss", []):
        try:
            resultados = buscar_google_news_rss(consulta)
            for item in resultados:
                id_temp = f"rss-{generar_id(item['titulo'])}"
                if id_temp not in ids_existentes:
                    alerta = {
                        "id_temporal": id_temp,
                        "tipo_alerta": "noticia_rss",
                        "detectado_en": ahora,
                        "consulta": consulta,
                        "fuente": item["enlace"],
                        "titulo_detectado": item["titulo"],
                        "fecha_publicacion": item["fecha_pub"]
                    }
                    pendientes.append(alerta)
                    nuevos.append(alerta)
                    ids_existentes.add(id_temp)
            print(f"[RSS OK] '{consulta}' -> {len(resultados)} titulares")
        except Exception as e:
            msg = f"RSS '{consulta}': {e}"
            print(f"[RSS ERROR] {msg}")
            errores.append(msg)

    guardar_json(PENDIENTES_PATH, pendientes)

    resumen = {
        "fecha_ejecucion": ahora,
        "salones_fijos_revisados": revisados_fijos,
        "nuevas_alertas": len(nuevos),
        "total_pendientes": len(pendientes),
        "errores": errores
    }
    guardar_json(LOG_PATH, resumen)

    print(f"\n=== Fin del barrido: {len(nuevos)} alertas nuevas | {len(errores)} errores ===")


if __name__ == "__main__":
    ejecutar_barrido()