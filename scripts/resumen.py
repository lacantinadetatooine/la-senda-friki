import html
import json
from pathlib import Path

parser = json.loads(Path("logs/ultimo_parser.json").read_text(encoding="utf-8"))
bot = json.loads(Path("logs/ultimo_barrido.json").read_text(encoding="utf-8"))
print("## La Senda Friki")
print(f"- Fuentes consultadas por el parser — {parser['fuentes_revisadas']}")
print(f"- Sin fechas futuras detectables — {len(parser['sin_fechas_futuras'])}")
print(f"- Fechas para revisar en logs/ultimo_parser.json — {len(parser['propuestas'])}")
print(f"- Consultas RSS completadas — {bot['rss_ok']}")
print(f"- Alertas nuevas en data/pendientes.json — {bot['nuevas_alertas']}")
print(
    f"- Errores del analizador, webs fijas y RSS — {len(parser['errores']) + len(bot['errores'])}"
)

ruta_radar = Path("logs/radar.json")
if not ruta_radar.is_file():
    print("Sin barrido del radar todavía.")
    raise SystemExit(0)
radar = json.loads(Path("logs/radar.json").read_text(encoding="utf-8"))
base = json.loads(Path("data/candidatas.json").read_text(encoding="utf-8"))
print("### Descubrimiento de convenciones")
print(
    f"- {len(base)} candidatas de partida y {len(radar['hallazgos'])} pistas automáticas en seguimiento"
)
print(
    f"- {radar['fuentes_ok']} consultas de agenda y circuito completadas. Incidencias del radar (incluidas las fichas) — {len(radar['errores'])}"
)
print(
    f"- {len(radar['altas'])} pistas nuevas, {len(radar['cambios'])} actualizadas y {len(bot.get('altas_aprobadas', []))} altas aprobadas aplicadas"
)
print(
    "Ver el [radar de producción](https://lacantinadetatooine.github.io/la-senda-friki/radar.html) tras la publicación. Las pruebas solo muestran resultados aquí."
)
pendientes = [x for x in radar["hallazgos"] if x.get("ficha_original")]
if pendientes:
    print("### Fichas sin acceso directo")
    print(
        "La agenda sigue anunciando estos eventos, pero sus fichas devuelven un error 404. Quedan pendientes de comprobar."
    )
    for x in pendientes:
        nombre = html.escape(" ".join(x["nombre"].split())).replace(chr(96), "'")
        print(f"- `{nombre}` · [Ver agenda del mes]({x['fuente']})")
print("### Fechas contrastadas en las webs de los eventos")
for x in sorted(base, key=lambda c: c["inicio"] or "Z"):
    if x["nivel"] == "Contraste oficial":
        print(f"- Fecha contrastada · {x['nombre']} · {x['inicio']} · {x['ciudad']}")
print("### Pistas nuevas o actualizadas")
if not radar["altas"] and not radar["cambios"]:
    print("Sin cambios en las pistas.")
for x in radar["hallazgos"]:
    if x["id"] in radar["altas"] + radar["cambios"]:
        nombre = html.escape(x["nombre"]).translate(str.maketrans("[]()", "    "))
        print(f"- {x['nivel']} · {nombre} · {x['inicio'] or 'sin fecha'}")
print(f"- {radar['revisadas']} webs de ediciones anteriores revisadas por rotación")
