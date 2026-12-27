"""Añade imágenes y números de caja a partir de las fichas individuales de Funko."""
from pathlib import Path
import html
import re
import sys
import time
import json
import requests


def actualizar(datos, nombres):
    sesion = requests.Session()
    mapa = sesion.get('https://funko.com/csitemap_product.xml', timeout=35)
    mapa.raise_for_status()
    for slug, ref in re.findall(r'<loc>https://funko.com/(pop-[^/]+)/([0-9]{5})\.html', mapa.text):
        if not any(n in slug for n in nombres):
            continue
        time.sleep(1)
        r = sesion.get(f'https://funko.com/{slug}/{ref}.html', timeout=25)
        if r.status_code == 404:
            continue
        r.raise_for_status()
        img = re.search(r'property="og:image" content="https://funko.com/on/demandware.static/-/Sites-funko-master-catalog/default/([^"?]+)', r.text)
        titulo = re.search(r'<title>([^<]+)</title>', r.text)
        numero = re.search(r'Box Number:\s*</span>\s*(\d+)', r.text)
        if img and titulo:
            obra = datos.get(ref, ['', '', '', ''])[3]
            if not obra:
                if re.search('sandtrooper|jabba-the-hutt|darth-vader|grogu|ahsoka-tano', slug):
                    obra = 'Star Wars'
                elif re.search('roronoa-zoro|monkey-d-luffy', slug):
                    obra = 'One Piece'
            datos[ref] = [html.unescape(titulo[1]).split(' | ')[0], img[1], slug, obra, numero[1] if numero else '']
            yield ref


if __name__ == '__main__':
    dest = Path(__file__).resolve().parents[1] / 'pasaporte' / 'figuras.json'
    data = json.loads(dest.read_text())
    for clave in actualizar(data, sys.argv[1:]):
        print(clave, data[clave][0], flush=True)
        dest.write_text(json.dumps(data, ensure_ascii=False, sort_keys=True, indent=1)+'\n')
