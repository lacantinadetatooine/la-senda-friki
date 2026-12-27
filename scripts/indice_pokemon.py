"""Índice local de nombres e imágenes. El detalle se pide por ID a TCGdex."""
import json
from pathlib import Path
import re
import requests


def cartas():
    resultado = []
    for c in requests.get('https://api.tcgdex.net/v2/en/cards', timeout=45).json():
        ruta = c.get('image', '').removeprefix('https://assets.tcgdex.net/en/')
        if (re.fullmatch(r'[\w.\-]+-[\w.\-]+', c['id'])
                and re.fullmatch(r'[\w./-]+', ruta)):
            resultado.append([c['id'], c['name'], ruta])
    if len(resultado) < 15000:
        raise ValueError('Índice incompleto')
    return resultado


if __name__ == '__main__':
    dest = Path(__file__).resolve().parents[1] / 'pasaporte' / 'pokemon.json'
    dest.write_text(json.dumps(cartas(), ensure_ascii=False, separators=(',', ':'))+'\n')
