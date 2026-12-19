import json
import os
import re
import sys
from datetime import date

RUTA_EVENTOS = "data/eventos.json"
ESTADOS_VALIDOS = {"CONFIRMADO", "POR_CONFIRMAR", "CANCELADO"}
CATEGORIAS_VALIDAS = {"comic", "manga", "gaming", "cultura"}
CAMPOS_OBLIGATORIOS = (
    "id",
    "nombre",
    "fechaInicioISO",
    "fechaFinISO",
    "comunidad",
    "ciudad",
    "recinto",
    "categoria",
    "estado",
    "enlaceExterno",
)


def es_fecha_iso(valor: str) -> bool:
    if not isinstance(valor, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", valor):
        return False
    try:
        date.fromisoformat(valor)
        return True
    except ValueError:
        return False


def es_url_https(valor: str) -> bool:
    return isinstance(valor, str) and valor.startswith("https://")


def main() -> int:
    if not os.path.exists(RUTA_EVENTOS):
        print(f"[ERROR] No existe {RUTA_EVENTOS}")
        return 1

    try:
        with open(RUTA_EVENTOS, "r", encoding="utf-8") as f:
            eventos = json.load(f)
    except json.JSONDecodeError as e:
        print(f"[ERROR] JSON inválido en {RUTA_EVENTOS}: {e}")
        return 1

    if not isinstance(eventos, list) or len(eventos) == 0:
        print(f"[ERROR] {RUTA_EVENTOS} debe ser una lista no vacía.")
        return 1

    errores = []
    ids_vistos = set()

    for i, ev in enumerate(eventos):
        etiqueta = ev.get("id") or f"índice {i}"
        if not isinstance(ev, dict):
            errores.append(f"[{etiqueta}] No es un objeto JSON.")
            continue

        for campo in CAMPOS_OBLIGATORIOS:
            if not str(ev.get(campo) or "").strip():
                errores.append(f"[{etiqueta}] Falta campo obligatorio: '{campo}'.")

        ev_id = ev.get("id", "")
        if ev_id in ids_vistos:
            errores.append(f"[{etiqueta}] ID duplicado.")
        ids_vistos.add(ev_id)

        ini = ev.get("fechaInicioISO", "")
        fin = ev.get("fechaFinISO", "")
        if not es_fecha_iso(ini):
            errores.append(f"[{etiqueta}] fechaInicioISO inválida (usa YYYY-MM-DD): {ini}")
        if not es_fecha_iso(fin):
            errores.append(f"[{etiqueta}] fechaFinISO inválida (usa YYYY-MM-DD): {fin}")
        if es_fecha_iso(ini) and es_fecha_iso(fin) and fin < ini:
            errores.append(f"[{etiqueta}] fechaFinISO ({fin}) anterior a fechaInicioISO ({ini}).")

        if ev.get("estado") not in ESTADOS_VALIDOS:
            errores.append(f"[{etiqueta}] estado inválido: {ev.get('estado')}.")

        if ev.get("categoria") not in CATEGORIAS_VALIDAS:
            errores.append(f"[{etiqueta}] categoria inválida: {ev.get('categoria')}.")

        if not es_url_https(ev.get("enlaceExterno", "")):
            errores.append(f"[{etiqueta}] enlaceExterno debe empezar por https://.")

        if ev.get("fuenteUrl") and not es_url_https(ev.get("fuenteUrl", "")):
            errores.append(f"[{etiqueta}] fuenteUrl debe empezar por https://.")

        if ev.get("cartelOrigenUrl") and not es_url_https(ev.get("cartelOrigenUrl", "")):
            errores.append(f"[{etiqueta}] cartelOrigenUrl debe empezar por https://.")

        invitados = ev.get("invitados", [])
        if not isinstance(invitados, list):
            errores.append(f"[{etiqueta}] 'invitados' debe ser una lista.")

    if errores:
        print(f"[FALLO] {len(errores)} error(es) en {RUTA_EVENTOS}:")
        for err in errores:
            print("  -", err)
        return 1

    print(f"[OK] {RUTA_EVENTOS} validado correctamente ({len(eventos)} eventos).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
