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
print(f"- Errores de extracción y descubrimiento — {len(parser['errores']) + len(bot['errores'])}")
