import json
import sys
from datetime import date

RUTA_EVENTOS = "data/eventos.json"

CATEGORIAS_VALIDAS = {"comic", "manga", "gaming", "cultura"}
ESTADOS_VALIDOS = {
    "CONFIRMADO",
    "ORIENTATIVO",
    "POR CONFIRMAR",
    "PENDIENTE",
    "ESTIMADO",
    "APROXIMADO",
    "APLAZADO",
    "CANCELADO",
}


def validar_fecha_iso(valor: object) -> bool:
    if not isinstance(valor, str) or len(valor) < 10:
        return False
    try:
        date.fromisoformat(valor[:10])
        return True
    except ValueError:
        return False


def avance_valido(avance, edicion):
    nombres = avance.get("nombres")
    return (
        avance.keys() <= {"edicion", "nombres", "pendiente"}
        and avance.get("edicion") == edicion
        and isinstance(avance.get("pendiente", False), bool)
        and isinstance(nombres, list)
        and 1 <= len(nombres) <= 3
        and all(isinstance(n, str) and 2 <= len(n.strip()) <= 80 for n in nombres)
        and len({n.casefold() for n in nombres}) == len(nombres)
    )


def main() -> None:
    try:
        with open(RUTA_EVENTOS, "r", encoding="utf-8") as f:
            eventos = json.load(f)
    except Exception as e:
        print(f"[FALLO] No se pudo leer {RUTA_EVENTOS}: {e}")
        sys.exit(1)

    if not isinstance(eventos, list):
        print(f"[FALLO] {RUTA_EVENTOS} debe contener una lista de eventos.")
        sys.exit(1)

    errores: list[str] = []
    ids_vistos: set[str] = set()

    for idx, ev in enumerate(eventos):
        if not isinstance(ev, dict):
            errores.append(f"[índice {idx}] cada evento debe ser un objeto JSON.")
            continue

        ev_id = str(ev.get("id") or "").strip()
        etiqueta = ev_id or f"índice {idx}"

        if not ev_id:
            errores.append(f"[{etiqueta}] falta 'id'.")
        elif ev_id in ids_vistos:
            errores.append(f"[{etiqueta}] 'id' duplicado.")
        else:
            ids_vistos.add(ev_id)

        if not str(ev.get("nombre") or "").strip():
            errores.append(f"[{etiqueta}] falta 'nombre'.")

        ini = ev.get("fechaInicioISO")
        fin = ev.get("fechaFinISO") or ini
        if not validar_fecha_iso(ini):
            errores.append(f"[{etiqueta}] fechaInicioISO inválida: {ini}.")
        if not validar_fecha_iso(fin):
            errores.append(f"[{etiqueta}] fechaFinISO inválida: {fin}.")
        if validar_fecha_iso(ini) and validar_fecha_iso(fin) and fin[:10] < ini[:10]:
            errores.append(f"[{etiqueta}] fechaFinISO ({fin}) es anterior a fechaInicioISO ({ini}).")

        if any(campo in ev for campo in ("cartel", "cartelOrigenUrl", "cartelProvisional")):
            errores.append(f"[{etiqueta}] usa la ilustración local de la categoría y retira los campos de cartel.")

        cat = ev.get("categoria")
        if not isinstance(cat, str) or cat not in CATEGORIAS_VALIDAS:
            errores.append(f"[{etiqueta}] categoría inválida: {cat}.")

        estado = str(ev.get("estado") or "").strip().upper()
        if estado and estado not in ESTADOS_VALIDOS:
            errores.append(f"[{etiqueta}] estado inválido: {estado}.")

        if ev.get("invitados") or "revisionInvitados" in ev:
            errores.append(f"[{etiqueta}] hay datos de invitados fuera del avance.")
        if "avanceInvitados" in ev:
            a = ev["avanceInvitados"]
            if not isinstance(a, dict) or not avance_valido(a, ev_id):
                errores.append(f"[{etiqueta}] el avance debe contener hasta tres nombres de esta edición.")

        enlace = str(ev.get("enlaceExterno") or "").strip()
        if enlace and not enlace.startswith("https://"):
            errores.append(f"[{etiqueta}] enlaceExterno debe empezar por https:// ({enlace}).")

    if errores:
        print(f"[FALLO] {len(errores)} error(es) en {RUTA_EVENTOS}:")
        for err in errores:
            print(f"  - {err}")
        sys.exit(1)

    print(f"[OK] {len(eventos)} evento(s) validados correctamente en {RUTA_EVENTOS}.")


if __name__ == "__main__":
    main()
