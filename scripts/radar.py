"""Descubrimiento semanal. Las pistas y las altas aprobadas viajan por rutas distintas."""

import json
import re
import time
import unicodedata
from datetime import date, datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from xml.etree import ElementTree as ET

import requests
from bs4 import BeautifulSoup

if __package__:
    from .parser_salones import extraer_fechas_candidatas
else:
    from parser_salones import extraer_fechas_candidatas

BASE = Path(__file__).resolve().parents[1]
MESES = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split()
AGENDA = "https://eventosfrikis.com/"
CIRCUITO = "https://mangafest.es/"
TEMAS = [
    (
        "Cartas y coleccionismo",
        r"card ?show|coleccionis|\btcg\b|merkachusta|warhammer|mercajuguete",
    ),
    ("Cómic", r"comic|fanzine|fanzimad|tebeo|vinyet"),
    (
        "Manga y Japón",
        r"manga|anime|otaku|matsuri|cosplay|japan weekend|salon japones|cultura japonesa|nika pon",
    ),
    (
        "Videojuegos",
        r"gaming|videojueg|game fest|gamer|retro(pixel|barcelona|con|play)|lan party|dreamhack|games week|esports",
    ),
    (
        "Juegos de mesa y rol",
        r"juegos de mesa|wargame|\brol\b|ludicon|festival del joc|interocio",
    ),
    (
        "Fantasía y cultura pop",
        r"friki|freak|cultura (pop|alternativa)|fantas[iy]|ciencia ficcion|ficzone|geek|cifimad|fancon|fandom|star wars|salon del ocio|ocio alternativo|comiccon",
    ),
]


def leer(path, defecto=None):
    if not path.exists() and defecto is not None:
        return defecto
    return json.loads(path.read_text(encoding="utf-8"))


def guardar(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporal = path.with_suffix(".tmp")
    temporal.write_text(
        json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    temporal.replace(path)


def normal(texto):
    texto = (
        unicodedata.normalize("NFKD", texto.casefold())
        .encode("ascii", "ignore")
        .decode()
    )
    return re.sub(r"[^a-z0-9]+", " ", texto).strip()


def clave(nombre):
    n = re.sub(r"\b20\d\d\b", "", normal(nombre))
    n = re.sub(r"^(?:[ivxl]+|\d+[aoe]?) +", "", n)
    return (
        re.sub(
            r"\b(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b",
            "",
            n,
        )
        .strip()
        .replace(" ", "-")
    )


def tema_de(texto):
    n = normal(texto)
    if "barcelona" in n and re.search(r"bruixes|brujas", n):
        return "Fantasía y cultura pop"
    return next((t for t, pat in TEMAS if re.search(pat, n)), "")


def ficha_segura(enlace):
    return bool(
        re.fullmatch(
            r"https://eventosfrikis(?:\.wordpress)?\.com/20\d\d/\d\d/\d\d/[^/?#]+/?",
            enlace,
        )
    )


def sin_ruido(nombre):
    return not re.search(
        r"^(?:sesion|taller|tarde de|quedada|clase|juegos para|torneo semanal|jornadas de navidad|dia navideno|juernes|karaoke|afterparty|atomic pixel party|survival zombie|zombiezone)\b",
        normal(nombre),
    )


def rango(texto, hoy):
    opciones = extraer_fechas_candidatas(texto.lower(), hoy)
    if not opciones:
        return None
    ini, fin = opciones[0]
    if (fin - ini).days > 31 or any(a < ini or b > fin for a, b in opciones):
        return None
    return ini.isoformat(), fin.isoformat()


def mensual(html, anio, mes, hoy):
    area = BeautifulSoup(html, "html.parser").select_one(".entry-content")
    if not area:
        raise ValueError("Sin calendario reconocible")
    for a in area.select("li a[href]"):
        nombre = a.get_text(" ", strip=True)
        if not ficha_segura(a["href"]) or not nombre or not sin_ruido(nombre):
            continue
        li = a.find_parent("li").get_text(" ", strip=True)
        prefijo = li.split(nombre)[0].strip(" –—-")
        if MESES[mes - 1] not in normal(prefijo):
            continue
        # Un rango entre dos meses se resuelve en la ficha para evitar asignar mal el año.
        if len(set(normal(prefijo).split()) & set(MESES)) > 1:
            continue
        fechas = rango(prefijo + " de " + str(anio), hoy)
        if fechas and (
            tema_de(nombre)
            or fechas[0] != fechas[1]
            or re.search(r"fest|con\b|sal[oó]n", nombre, re.I)
        ):
            yield nombre, a["href"], fechas, ""


def feed(xml, hoy):
    for item in ET.fromstring(xml).findall("./channel/item"):
        nombre = (item.findtext("title") or "").strip()
        url = item.findtext("link") or ""
        texto = BeautifulSoup(
            item.findtext("description") or "", "html.parser"
        ).get_text(" ", strip=True)
        campo = re.search(r"\bFecha\s+(.+?)(?:Horario|Entrada|$)", texto, re.I)
        fechas = rango(campo[1], hoy) if campo else None
        if (
            fechas
            and ficha_segura(url)
            and nombre
            and sin_ruido(nombre)
            and (tema_de(texto.split("Lugar")[0]) or fechas[0] != fechas[1])
        ):
            yield nombre, url, fechas, texto.split("Lugar")[0]


def detalle(html):
    s = BeautifulSoup(html, "html.parser")
    area = s.select_one(".entry-content")
    if not area:
        raise ValueError("Ficha sin contenido")
    campos = {}
    for p in area.select("p"):
        k = p.get_text(strip=True)
        sig = p.find_next_sibling("p")
        if k in ("Lugar", "Fecha", "Nombre") and sig:
            campos[k] = sig.get_text(" ", strip=True)[:320]
    campos["zona"] = " · ".join(
        a.get_text(strip=True)
        for a in s.select("a[rel~=tag]")
        if a.get_text(strip=True) != "Eventos"
    )[:120]
    campos["web"] = next(
        (
            a["href"]
            for a in area.select("p a[href]")
            if a["href"].startswith("https://") and "eventosfrikis" not in a["href"]
        ),
        "",
    )
    return campos


def circuito(html):
    for a in BeautifulSoup(html, "html.parser").select("a[href]"):
        u = urljoin(CIRCUITO, a["href"])
        m = re.fullmatch(r"https://(?:www\.)?mangafest\.es/([a-z-]+)/?", u)
        if m and m[1] not in {
            "contacto",
            "aviso-legal",
            "formulario-comercial",
            "politica-de-privacidad",
            "cookies",
            "politica-de-cookies",
            "entradas",
        }:
            if a.select_one("img") or "entradea" in str(a.parent):
                yield "Mangafest " + m[1].replace("-", " ").title(), u


def coincide(nombre, fechas, ev):
    k, otra = clave(nombre), clave(ev["nombre"])
    if k != otra and not (
        k.startswith("ficzone-granada-") and otra == "ficzone-granada"
    ):
        return False
    return (
        not fechas or not ev.get("fechaInicioISO") or ev["fechaInicioISO"] == fechas[0]
    )


def incorporar(base=BASE, hoy=None):
    """Solo aplicar IDs aprobados por quien mantiene el repositorio. Nunca sustituir una ficha."""
    hoy = hoy or date.today()
    seleccion = leer(base / "data/seleccion.json", [])
    if not isinstance(seleccion, list):
        raise ValueError("seleccion.json debe contener una lista")
    if not seleccion:
        return []
    candidatas = {
        x["id"] + "@" + x["inicio"]: x
        for x in leer(base / "data/candidatas.json")
        if x["nivel"] == "Contraste oficial"
    }
    ruta = base / "data/eventos.json"
    eventos = leer(ruta)
    altas = []
    for ref in seleccion:
        if ref not in candidatas:
            raise ValueError(f"No hay contraste oficial para {ref}")
        c = candidatas[ref]
        inicio, fin = c["inicio"], c["fin"]
        if date.fromisoformat(fin) < hoy:
            continue
        if date.fromisoformat(inicio) > date.fromisoformat(fin) or not c[
            "web"
        ].startswith("https://"):
            raise ValueError(f"Comprobar fechas y enlace de {ref}")
        eid = c["id"] + "-" + inicio
        if any(
            ev["id"] == eid
            or (
                ev["fechaInicioISO"] == inicio
                and (
                    clave(ev["nombre"]) == clave(c["nombre"])
                    or ev.get("enlaceExterno", "").rstrip("/") == c["web"].rstrip("/")
                )
            )
            for ev in eventos
        ):
            continue
        categoria = {
            "Cómic": "comic",
            "Manga y Japón": "manga",
            "Videojuegos": "gaming",
        }.get(c["tema"], "cultura")
        eventos.append(
            dict(
                id=eid,
                nombre=c["nombre"] + " " + inicio[:4],
                fechaInicioISO=inicio,
                fechaFinISO=fin,
                comunidad=c["comunidad"],
                pais=c["pais"],
                ciudad=c["ciudad"],
                recinto=c["recinto"] or c["ciudad"],
                direccion="",
                lat=None,
                lng=None,
                categoria=categoria,
                estado="CONFIRMADO",
                badges=[c["tema"]],
                descripcion=f"{c['tema']} en {c['ciudad']}. Consulta el programa y el acceso en la web oficial.",
                cartel="",
                cartelOrigenUrl="",
                cartelProvisional=True,
                enlaceExterno=c["web"],
                fuenteUrl=c["web"],
                ultimaActualizacion=hoy.isoformat(),
                invitados=[],
            )
        )
        altas.append(eid)
    if altas:
        guardar(ruta, sorted(eventos, key=lambda ev: ev["fechaInicioISO"]))
    return altas


def pausa_servidor(valor):
    """Usar los segundos o la fecha HTTP indicada. Sin cabecera, esperar 15 s."""
    if not valor:
        return 15
    try:
        if valor.strip().isdigit():
            return max(2, int(valor) + 1)
        fecha = parsedate_to_datetime(valor)
        return max(2, (fecha - datetime.now(timezone.utc)).total_seconds() + 1)
    except (TypeError, ValueError, OverflowError):
        return 15


def url_ficha(x):
    return x.get("ficha_original", x["fuente"])


def rastrear(base=BASE, hoy=None, descargar=None):
    hoy = hoy or date.today()
    iniciales = leer(base / "data/candidatas.json")
    publicos = leer(base / "data/eventos.json")
    ruta = base / "logs/radar.json"
    previo = leer(ruta, {})
    anteriores = previo.get("hallazgos", [])
    pistas = {
        x["id"]: x
        for x in anteriores
        if not x.get("fin") or x["fin"] >= hoy.isoformat()
    }
    conocidas = {x["fuente"]: x for x in iniciales}
    # Una pista revisada ya aparece en el catálogo, incluso si aún no se publicó.
    for k, x in list(pistas.items()):
        if any(
            (x["inicio"] == c["inicio"] or not x["inicio"])
            and (
                clave(x["nombre"]) == clave(c["nombre"])
                or (url_ficha(x) != CIRCUITO and url_ficha(x) == c["fuente"])
            )
            for c in iniciales
        ):
            del pistas[k]
    errores, nuevas, cambios = [], [], []
    ok = 0
    pendientes = {}
    agendas = {}
    bloqueados = set()
    ultimo = {}

    def obtener(u):
        if descargar:
            return descargar(u)
        host = urlsplit(u).hostname
        if host in bloqueados:
            raise ValueError("Consultas en pausa por límite del servidor")
        for intento in range(2):
            time.sleep(max(0, 1.3 - (time.monotonic() - ultimo.get(host, 0))))
            r = requests.get(
                u,
                headers={
                    "User-Agent": "LaSendaFrikiBot/2 (+https://github.com/lacantinadetatooine/la-senda-friki)"
                },
                timeout=(4, 10),
            )
            ultimo[host] = time.monotonic()
            if r.status_code != 429:
                r.raise_for_status()
                if urlsplit(r.url).scheme != "https":
                    raise ValueError("La redirección no mantiene HTTPS.")
                if urlsplit(r.url).path in ("/login_up.php", "/blocked"):
                    raise ValueError(
                        "La dirección lleva a un panel de acceso o una página bloqueada."
                    )
                return r.content
            espera = pausa_servidor(r.headers.get("Retry-After"))
            if intento or espera > 45:
                bloqueados.add(host)
                raise ValueError(
                    "Límite de consultas (HTTP 429). Se aplaza esta fuente y se continúa con las demás."
                )
            print(
                f"[Radar] {host} pide una pausa. Nuevo intento en {espera:.0f} segundos."
            )
            time.sleep(espera)

    def fallo(u, e):
        if isinstance(e, requests.exceptions.SSLError):
            mensaje = "No se pudo validar la conexión segura. Se omite la página y se mantiene la verificación HTTPS."
        else:
            mensaje = str(e)[:180]
        if urlsplit(u).hostname in bloqueados and any(
            urlsplit(x["url"]).hostname == urlsplit(u).hostname for x in errores
        ):
            return
        errores.append({"url": u, "error": mensaje})

    def registrar(x):
        anterior = pistas.get(x["id"])
        if anterior:
            x["detectado"] = anterior["detectado"]
            if anterior != x:
                cambios.append(x["id"])
        else:
            x["detectado"] = hoy.isoformat()
            nuevas.append(x["id"])
        pistas[x["id"]] = x

    def publicado(n, fechas):
        return any(coincide(n, fechas, x) for x in publicos)

    def pista(nombre, u, fechas, contexto):
        if publicado(nombre, fechas):
            return
        semilla = conocidas.get(u)
        if semilla and (semilla["inicio"], semilla["fin"]) == fechas:
            return
        if any(
            c["inicio"] == fechas[0]
            and c["fin"] == fechas[1]
            and clave(c["nombre"]) == clave(nombre)
            for c in iniciales
        ):
            return
        pendientes[u] = (nombre, fechas, contexto)

    # Un feed, el mes actual y los seis siguientes. Los meses se desplazan solos.
    for i in range(-1, 7):
        y, m = divmod(hoy.year * 12 + hoy.month - 1 + i, 12)
        u = AGENDA + ("feed/" if i < 0 else f"{MESES[m]}-{y}/")
        try:
            raw = obtener(u)
            registros = feed(raw, hoy) if i < 0 else mensual(raw, y, m + 1, hoy)
            for x in registros:
                if i >= 0:
                    agendas[x[1]] = u
                pista(*x)
            ok += 1
        except (requests.RequestException, ValueError, ET.ParseError) as e:
            fallo(u, e)
    # La gira anuncia nuevas sedes incluso antes de concretar fechas.
    try:
        for nombre, u in circuito(obtener(CIRCUITO)):
            if publicado(nombre, None) or any(
                clave(nombre) == clave(c["nombre"])
                for c in iniciales + list(pistas.values())
                if c.get("inicio") or c in iniciales
            ):
                continue
            nombre = nombre.replace("Almeria", "Almería")
            registrar(
                dict(
                    id="sede-" + clave(nombre),
                    nombre=nombre,
                    tema="Manga y Japón",
                    ciudad=nombre.split(" ", 1)[1],
                    comunidad="",
                    pais="ES",
                    fuente=CIRCUITO,
                    web=u,
                    inicio="",
                    fin="",
                    recinto="",
                    nivel="Sede",
                    motivo="Sede encontrada en la gira. Comprobar edición, localidad y fechas.",
                )
            )
        ok += 1
    except (requests.RequestException, ValueError) as e:
        fallo(CIRCUITO, e)
    # Buscar indicios de futuras ediciones en las webs que se han revisado.
    # No se visitan URLs extraídas de noticias o de fichas de terceros.
    seguimiento = [
        c for c in iniciales if c.get("vigilar") and not publicado(c["nombre"], None)
    ]
    revision = previo.get("revision", {})
    revisadas = 0
    if seguimiento:
        inicio = int(previo.get("cursor", 0)) % len(seguimiento)
        lote = (seguimiento[inicio:] + seguimiento[:inicio])[:6]
        for c in lote:
            try:
                pagina = BeautifulSoup(obtener(c["web"]), "html.parser")
                for nodo in pagina.select("script,style,footer,nav"):
                    nodo.decompose()
                texto = pagina.get_text(" ", strip=True).lower()
                opciones = extraer_fechas_candidatas(texto, hoy)
                futuras = sorted(
                    {
                        y
                        for y in re.findall(r"\b20[0-9]{2}\b", texto)
                        if hoy.year < int(y) <= hoy.year + 2
                    }
                )
                revision[c["id"]] = {
                    "consulta": hoy.isoformat(),
                    "anios": futuras,
                    "posibles": [
                        [a.isoformat(), b.isoformat()] for a, b in opciones[:4]
                    ],
                }
                revisadas += 1
            except (requests.RequestException, ValueError) as e:
                fallo(c["web"], e)
    detalles = 0
    # Priorizar convenciones sobre talleres o reuniones locales.
    urls_previas = {url_ficha(x) for x in anteriores}

    def prioridad(url):
        titulo, fechas, _ = pendientes[url]
        return (
            url in urls_previas,
            not bool(
                re.search(
                    r"salon|expotaku|festival|conven|freak|card ?show|comic|manga|otaku|frikiing|merkachusta",
                    normal(titulo),
                )
            ),
            fechas[0] == fechas[1],
            fechas[0],
        )

    for u in sorted(pendientes, key=prioridad):
        n, fechas, contexto = pendientes[u]
        key = "agenda-" + clave(n) + "-" + fechas[0]
        if not clave(n):
            continue
        previa = pistas.get(key, {})
        if (
            previa.get("fin") == fechas[1]
            and previa.get("fuente") == u
            and previa.get("detalle")
            and previa.get("nivel") != "Conflicto"
        ):
            continue
        info = {}
        respaldo = None
        if detalles < 15:
            detalles += 1
            try:
                info = detalle(obtener(u))
            except (requests.RequestException, ValueError) as e:
                # Solo enlazar la agenda si contiene esta misma ficha en este barrido.
                if (
                    getattr(getattr(e, "response", None), "status_code", None) == 404
                    and u in agendas
                ):
                    respaldo = agendas[u]
                    print(
                        f"[Radar] Ficha no encontrada (404) · {u} · Se conserva la agenda {respaldo}"
                    )
                else:
                    fallo(u, e)
        if not info and not respaldo and previa and previa.get("fin") == fechas[1]:
            continue
        tema = tema_de(n) or tema_de(info.get("Nombre", contexto))
        if (
            not tema
            and fechas[0] == fechas[1]
            and not re.search(r"fest|con\b|sal[oó]n", n, re.I)
        ):
            continue
        literal = info.get("Fecha", "")
        discordante = bool(
            (literal and rango(literal, hoy) != fechas)
            or any(y != fechas[0][:4] for y in re.findall(r"\b20\d\d\b", n))
        )
        categoria = "Conflicto" if discordante else "Descubrimiento"
        razon = (
            "Las fechas discrepan o son ambiguas. Ficha: " + literal
            if discordante
            else "Coincidencia temática. Verificar tamaño, localidad y edición."
            if tema
            else "Varios días o formato de festival. Verificar temática y tamaño."
        )
        if not info:
            razon = "Solo listado en agenda. Falta leer la ficha individual."
        if respaldo:
            categoria = "Conflicto" if discordante else "Solo agenda"
            razon = "La ficha individual no existe (404). La fuente enlaza al listado mensual. Revisar la fecha y comprobar que el evento sigue en pie."
        # Si una ficha cambia de fecha no conservar el registro con la fecha antigua.
        for antiguo in [x for x, t in pistas.items() if url_ficha(t) == u and x != key]:
            del pistas[antiguo]
        registrar(
            dict(
                id=key,
                nombre=n[:160],
                tema=tema or "Por clasificar",
                ciudad="",
                comunidad="",
                zona=info.get("zona", ""),
                pais="",
                fuente=respaldo or u,
                **({"ficha_original": u} if respaldo else {}),
                web=info.get("web", ""),
                inicio=fechas[0],
                fin=fechas[1],
                recinto=info.get("Lugar", ""),
                nivel=categoria,
                motivo=razon,
                detalle=bool(literal),
            )
        )
    # Si hay fecha para una sede, no mostrar además la pista sin fecha.
    con_fecha = {clave(x["nombre"]) for x in pistas.values() if x["inicio"]}
    hallazgos = [
        x
        for x in pistas.values()
        if (x["inicio"] or clave(x["nombre"]) not in con_fecha)
        and not publicado(x["nombre"], (x["inicio"], x["fin"]) if x["inicio"] else None)
    ]
    activos = {x["id"] for x in hallazgos}
    nuevas = [k for k in nuevas if k in activos]
    resultado = dict(
        fecha=hoy.isoformat(),
        revision=revision,
        revisadas=revisadas,
        cursor=(inicio + len(lote)) % len(seguimiento) if seguimiento else 0,
        fuentes_ok=ok,
        errores=errores,
        altas=nuevas,
        cambios=cambios,
        hallazgos=hallazgos,
    )
    guardar(ruta, resultado)
    print(
        f"[Radar] Nuevas: {len(nuevas)}. Actualizadas: {len(cambios)}. Incidencias: {len(errores)}."
    )
    if errores:
        print("::warning::Consulta los fallos parciales en logs/radar.json")
    return resultado


if __name__ == "__main__":
    if not rastrear()["fuentes_ok"]:
        raise SystemExit("No respondió ninguna fuente del radar")
