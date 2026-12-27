"""Actualiza enlaces de producto e imágenes públicas de la tienda Funko."""
from pathlib import Path
import html
import json
import re
import time
import requests

destino = Path(__file__).resolve().parents[1] / 'pasaporte' / 'figuras.json'
series = {'star-wars': 'Star Wars', 'one-piece': 'One Piece', 'pokemon': 'Pokémon',
          'harry-potter': 'Harry Potter', 'disney': 'Disney', 'pixar': 'Pixar', '': ''}
cajas = {'86450': '801', '86452': '803'}
base = 'https://funko.com/dw/image/v2/BGTS_PRD/on/demandware.static/-/Sites-funko-master-catalog/default/'


def productos(texto):
    for linea in texto.splitlines():
        if '"ItemList"' not in linea or '"itemListElement"' not in linea:
            continue
        for elemento in json.loads(linea.strip())['itemListElement']:
            item = elemento['item']
            ref = item['sku']
            url = item['@id']
            imagen = item['image'][0].split('?')[0]
            if not (re.fullmatch(r'\d{5}', ref) and imagen.startswith(base)
                    and url.startswith('https://funko.com/') and url.endswith('/'+ref+'.html')):
                continue
            yield ref, [html.unescape(item['name']), imagen[len(base):], url.split('/')[-2]]


if __name__ == '__main__':
    datos = json.loads(destino.read_text()) if destino.exists() else {}
    sesion = requests.Session()
    for slug, serie in series.items():
        inicio, total = 0, 1
        while inicio < total:
            time.sleep(.65)
            pagina = 'https://funko.com/fandoms/' + (slug+'/' if slug else '')
            r = sesion.get(pagina, params={'start': inicio, 'sz': 20}, timeout=35)
            r.raise_for_status()
            limite = re.search(r' of ([\d,]+) Items', r.text)
            if limite:
                total = int(limite[1].replace(',', ''))
            for ref, ficha in productos(r.text):
                saga = serie or datos.get(ref, ['', '', '', ''])[3]
                datos[ref] = ficha + [saga, cajas.get(ref, '')]
            inicio += 20
            if inicio % 100 == 0 or inicio >= total:
                print(slug, inicio, total, len(datos), flush=True)
                destino.write_text(json.dumps(datos, ensure_ascii=False, sort_keys=True, indent=1)+'\n')
