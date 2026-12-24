"""Invitados por edición. Las páginas de archivo nunca alimentan el calendario."""

import hashlib
import re
import time
from datetime import date
from urllib.parse import urljoin, urlsplit

import requests
from bs4 import BeautifulSoup

if __package__:
    from .radar import BASE, MESES, clave, guardar, leer, normal
else:
    from radar import BASE, MESES, clave, guardar, leer, normal

# Las sedes pueden reutilizar la misma URL en meses distintos.
JW = "https://www.japanweekend.com/"
FUENTES = {
    "cifimad-2027-02-26": ("cifi", "https://cifimad.es/invitados/"),
    "japan-weekend-madrid-feb-2027": ("jw", JW + "madrid/invitados/"),
    "japan-weekend-bilbao-feb-2027": ("jw", JW + "bilbao/invitados/"),
    "japan-weekend-barcelona-2027": ("jw", JW + "barcelona/invitados/"),
    "japan-weekend-alicante-2027": ("jw", JW + "alicante/invitados/"),
    "japan-weekend-valencia-may-2027": ("jw", JW + "valencia/invitados/"),
    "ficzone-granada-2027": ("ficzone", "https://www.ficzone.com/invitados"),
    "salon-comic-valencia-2027": (
        "salon",
        "https://www.saloncomicvalencia.com/invitados/",
    ),
    "comic-barcelona-2027": (
        "comic",
        "https://www.comic-barcelona.com/es/invitados.cfm",
    ),
    "valencia-card-show-2027-04-03": (
        "cartas",
        "https://valencia-cardshow.com/#invitados",
    ),
}

# En Japan Weekend algunas cabeceras se actualizan antes que los perfiles.
# Las coincidencias nuevas pasan al informe hasta verificar su edición.
REVISADOS = {
    "japan-weekend-madrid-feb-2027": {
        "yoshitaka-amano": "yoshitaka-amano",
        "masafumi-takada": "masafumi-takada",
    }
}


def texto(nodo):
    return " ".join(nodo.get_text(" ", strip=True).split()) if nodo else ""


def persona(nombre, fuente, funcion="", firma=None):
    if (
        not 2 <= len(nombre) <= 80
        or not clave(nombre)
        or normal(nombre)
        in {"proximamente", "por confirmar", "invitados", "invitados anteriores"}
    ):
        raise ValueError("Nombre sin identificar")
    ident = clave(nombre)
    return dict(
        id=ident,
        nombre=nombre,
        alias=[],
        funcion=funcion,
        fuente=fuente,
        firma=firma,
    )


def cifi(s, ev, url):
    main = s.select_one("main")
    anio = ev["fechaInicioISO"][:4]
    if not main or normal(texto(main.select_one("h1"))) != "invitados estrella " + anio:
        raise ValueError("CifiMad muestra otra edición o ha cambiado el título")
    lista = []
    for h in main.select("h2"):
        nombre = texto(h)
        if normal(nombre).startswith("invitados anteriores"):
            break
        bloque = h.find_parent(class_="elementor-inner-column")
        if not bloque or len(bloque.select("h2")) != 1:
            raise ValueError("Sección de CifiMad no reconocida")
        desc = texto(bloque)
        if re.search(r"cancelad|no (?:podrá|asistirá)|baja de", desc, re.I):
            continue
        precio = re.search(r"\bFirma\s*·\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*€", desc, re.I)
        firma = None
        if precio and not re.search(
            r"sin firmas|no (?:hará |habrá )?firmas|suspendid|agotad", desc, re.I
        ):
            firma = "Firma anunciada · " + precio[1] + " €"
        lista.append(persona(nombre, url, firma=firma))
    else:
        raise ValueError("Falta el límite con el archivo de CifiMad")
    return lista, []


def fecha_jw(ev):
    ini = date.fromisoformat(ev["fechaInicioISO"])
    fin = date.fromisoformat(ev["fechaFinISO"])
    if (ini.year, ini.month) != (fin.year, fin.month):
        raise ValueError("Rango de meses no reconocido")
    dias = str(ini.day) if ini == fin else f"{ini.day} y {fin.day}"
    return f"{dias} de {MESES[ini.month - 1]} de {ini.year}"


def coincide_jw(s, ev, url):
    cab = s.select_one("header .header-edition")
    return bool(
        cab
        and normal(texto(cab.select_one(".header-city-name")))
        == urlsplit(url).path.split("/")[1]
        and normal(texto(cab.select_one("strong"))) == fecha_jw(ev)
    )


def japan(s, ev, url, obtener):
    if not coincide_jw(s, ev, url):
        raise ValueError("La sede o las fechas de Japan Weekend han cambiado")
    cards = s.select("main .guest-grid a.guest-card[href]")
    if not cards and "invitados proximamente" not in normal(
        texto(s.select_one("main"))
    ):
        raise ValueError("No se reconoce la lista de Japan Weekend")
    lista, pendientes = [], []
    for a in cards:
        nombre = texto(a.select_one("strong"))
        perfil = urljoin(url, a["href"])
        slug = REVISADOS.get(ev["id"], {}).get(clave(nombre))
        if not slug or perfil != url + slug + "/":
            pendientes.append(nombre[:80])
            continue
        ficha = obtener(perfil)
        if not coincide_jw(ficha, ev, url) or normal(
            texto(ficha.select_one("main h1"))
        ) != normal(nombre):
            pendientes.append(nombre)
            continue
        desc = normal(texto(ficha.select_one("main")))
        if re.search(r"cancelad|no podra|no asistira|suspendid|baja de", desc):
            pendientes.append(nombre)
            continue
        firma = None
        if re.search(
            r"\bsesion(?:es)? de firmas (?:ambos dias|cada dia)\b", desc
        ) and not re.search(r"\b(?:no|sin|pendiente|agotad\w*)\b.{0,60}firmas", desc):
            firma = "Firmas anunciadas ambos días"
        lista.append(persona(nombre, perfil, texto(a.select_one("span")), firma))
    return lista, pendientes


def ficzone(s, ev, url):
    anio = ev["fechaInicioISO"][:4]
    if normal(texto(s.select_one("main h1"))) != "invitados " + anio:
        raise ValueError("FicZone no identifica la edición")
    lista = []
    if not s.select_one("main > section#ya-estuvieron"):
        raise ValueError("No se reconoce la separación del archivo de FicZone")
    for sec in s.select("main > section"):
        if sec.get("id") == "ya-estuvieron" or "ediciones anteriores" in normal(
            texto(sec)
        ):
            break
        for card in sec.select("article.fz-guest"):
            enlace = card.select_one('a[href^="/guests/"]')
            if not enlace or not re.fullmatch(r"/guests/[a-z0-9-]+/?", enlace["href"]):
                raise ValueError("Perfil de FicZone sin identificar")
            if re.search(r"cancelad|no asistira", normal(texto(card))):
                continue
            lista.append(
                persona(texto(card.select_one("h3")), urljoin(url, enlace["href"]))
            )
    return lista, []


def vigilar(s, ev, tipo):
    # Estas fuentes solo avisan al cambiar la edición. El año en el pie no sirve.
    if tipo == "cartas":
        zona = texto(s.select_one("#invitados"))
        if zona.count("Próximamente") >= 2:
            return [], []
        return [], ["Comprobar novedades en invitados de Valencia Card Show"]
    titulos = s.select(
        "h2" if tipo == "salon" else ".nav-link.active, a.font-body-bold, h1"
    )
    years = {
        int(m[1])
        for h in titulos
        if (m := re.fullmatch(r"invitados (20\d\d)", normal(texto(h))))
    }
    if not years:
        raise ValueError("No hay año en el listado de invitados")
    if int(ev["fechaInicioISO"][:4]) in years:
        return [], ["Nueva lista de invitados disponible para revisar"]
    return [], []


def descargar(url):
    # Solo se consultan URLs de la configuración o perfiles revisados del mismo origen.
    respuesta = requests.get(
        url,
        timeout=(4, 12),
        allow_redirects=False,
        headers={
            "User-Agent": "LaSendaFrikiBot/2 (+https://github.com/lacantinadetatooine/la-senda-friki)"
        },
    )
    if respuesta.status_code == 429:
        raise requests.HTTPError("HTTP 429", response=respuesta)
    if respuesta.status_code != 200:
        raise ValueError(f"HTTP {respuesta.status_code}")
    return respuesta.content


def recopilar(eventos, hoy=None, fetch=None):
    """Procesa las fichas completas en memoria sin escribirlas en la web."""
    hoy = hoy or date.today()
    informe = {"fecha": hoy.isoformat(), "ediciones": []}
    ultimos = {}
    pausados = set()

    def obtener(url):
        host = urlsplit(url).hostname
        if host in pausados:
            raise ValueError("Consultas aplazadas por límite del servidor")
        if not fetch and host in ultimos:
            time.sleep(max(0, 1.5 - (time.monotonic() - ultimos[host])))
        try:
            return BeautifulSoup((fetch or descargar)(url), "html.parser")
        except requests.HTTPError as error:
            if getattr(error.response, "status_code", None) == 429:
                pausados.add(host)
            raise
        finally:
            ultimos[host] = time.monotonic()

    for ev in eventos:
        eid = ev["id"]
        if (
            eid not in FUENTES
            or ev["fechaFinISO"] < hoy.isoformat()
            or ev.get("invitadosBloqueados")
        ):
            continue
        tipo, url = FUENTES[eid]
        if ev.get("estado") != "CONFIRMADO":
            continue
        if ev.get("invitados") and not ev.get("revisionInvitados"):
            continue  # conservar listas manuales
        reg = {"id": eid, "fuente": url, "pendientes": []}
        informe["ediciones"].append(reg)
        try:
            s = obtener(url)
            if tipo == "cifi":
                lista, pendientes = cifi(s, ev, url)
            elif tipo == "jw":
                lista, pendientes = japan(s, ev, url, obtener)
            elif tipo == "ficzone":
                lista, pendientes = ficzone(s, ev, url)
            else:
                lista, pendientes = vigilar(s, ev, tipo)
            nuevos = {p["id"]: p for p in lista}
            anteriores = {p["id"]: p for p in ev.get("invitados", [])}
            prev = set(anteriores)
            for ident in prev.intersection(nuevos):
                nuevos[ident]["alias"] = anteriores[ident].get("alias", [])
            reg.update(
                altas=sorted(nuevos.keys() - prev),
                retirados=sorted(prev - nuevos.keys()),
                pendientes=pendientes,
                total=len(nuevos),
            )
            if nuevos or prev or ev.get("revisionInvitados"):
                ev["invitados"] = list(nuevos.values())
                ev["revisionInvitados"] = {
                    "fuente": url,
                    "fecha": hoy.isoformat(),
                    "edicion": eid,
                }
            print(f"[Invitados] {eid} · consulta terminada")
        except (requests.RequestException, ValueError) as exc:
            reg["error"] = str(exc)[:180]
            if ev.get("revisionInvitados"):
                ev["revisionInvitados"]["pendiente"] = True
            print(f"::warning::Invitados de {eid} pendientes de comprobar")
    return informe


def elegir_avance(eid, personas, anterior):
    """Sorteo reproducible por edición. Mantiene los nombres al recibir nuevas altas."""
    por_id = {clave(p["nombre"]): p["nombre"] for p in personas if p.get("nombre")}
    por_id.pop("", None)
    elegidos = []
    if anterior and anterior.get("edicion") == eid:
        for nombre in anterior["nombres"]:
            ident = clave(nombre)
            if ident in por_id:
                elegidos.append(por_id.pop(ident))

    def prioridad(ident):
        return hashlib.sha256(f"{eid}|{ident}".encode()).digest()

    elegidos.extend(por_id[k] for k in sorted(por_id, key=prioridad))
    return elegidos[:3]


def publicar(eventos, informe, base):
    """Solo persiste los nombres del avance y contadores de revisión."""
    por_edicion = {r["id"]: r for r in informe["ediciones"]}
    for ev in eventos:
        eid = ev["id"]
        reg = por_edicion.get(eid)
        personas = ev.pop("invitados", [])
        ev.pop("revisionInvitados", None)
        anterior = ev.pop("avanceInvitados", None)
        if ev.get("estado") != "CONFIRMADO":
            continue
        if reg is None or "error" in reg:
            if anterior and anterior["edicion"] == eid:
                ev["avanceInvitados"] = anterior
                if reg:
                    anterior["pendiente"] = True
            continue
        nombres = elegir_avance(eid, personas, anterior)
        if nombres:
            ev["avanceInvitados"] = {"edicion": eid, "nombres": nombres}
    publico = {
        "fecha": informe["fecha"],
        "ediciones": [
            {"id": r["id"], "pendientes": len(r["pendientes"]), "error": "error" in r}
            for r in informe["ediciones"]
        ],
    }
    ruta = base / "data/eventos.json"
    if eventos != leer(ruta):
        guardar(ruta, eventos)
    guardar(base / "logs/invitados.json", publico)
    return publico


def actualizar(base=BASE, hoy=None, fetch=None):
    eventos = leer(base / "data/eventos.json")
    informe = recopilar(eventos, hoy, fetch)
    return publicar(eventos, informe, base)


if __name__ == "__main__":
    actualizar()
