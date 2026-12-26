"""Actualiza el índice de referencias de Star Wars Unlimited desde el catálogo público.
Uso: python scripts/catalogo_swu.py --cache /tmp/swu
No descarga las imágenes. El catálogo conserva solo metadatos de las cartas.
"""
import argparse
import json
import re
import time
from pathlib import Path
from urllib.request import urlopen
from urllib.parse import urlencode, unquote
from collections import defaultdict

API = 'https://back.starwarsunlimited.com/api/card-database/cards'
MEDIA = 'https://cdn.svc.asmodee.net/production-payload-swu/card_medias/'
BASE = Path(__file__).resolve().parents[1] / 'pasaporte'


def pagina(n, cache):
    path = cache / str(n)
    if path.exists():
        return json.loads(path.read_text(encoding='utf-8'))
    params = urlencode(dict(locale='es',cardLocale='es',limit=100,page=n,**{'filters[printingType]':'all'}))
    with urlopen(API+'?'+params,timeout=60) as r:
        datos = json.load(r)
    out = []
    for bloque in datos.values():
        if bloque['page'] != n:
            continue
        for v in bloque['docs']:
            c = v['card']
            a = v.get('reverse') or {}
            b = c.get('reverse') or {}
            out.append([c['id'],v['id'],v['set']['code'],str(v['cardNumber']).zfill(3),
                        c.get('title'),c.get('subtitle'),v['set']['name'],
                        (v.get('variantType') or {}).get('slug'),(v.get('artist') or {}).get('name'),
                        (v.get('cardImage') or {}).get('url'),(a.get('artist') or {}).get('name'),
                        (a.get('cardImage') or {}).get('url'),b.get('title'),b.get('subtitle'),
                        v.get('isDefault'),v['locale']])
    path.write_text(json.dumps(out,ensure_ascii=False),encoding='utf-8')
    time.sleep(.5)
    return out


def generar(filas):
    referencias = json.loads((BASE/'artistas.json').read_text(encoding='utf-8'))
    creditos = defaultdict(set)
    for s,n,t,a,sub in referencias['sw']:
        if a:
            creditos[s,n].add(a)
    for s,n,t,a,*otros in json.loads((BASE/'cartas.json').read_text(encoding='utf-8')):
        if a and not creditos[s,n]:
            creditos[s,n].add(a)
    sets = {}
    datos = []
    ids = set()
    for grupo,ref,s,n,t,sub,set_nombre,var,autor,front,art,back,rt,rs,principal,lang in filas:
        if ref in ids or not all(re.fullmatch('[a-f0-9]{24}',i) for i in [grupo,ref]):
            raise ValueError(f'Identificador repetido o inválido {ref}')
        ids.add(ref)
        sets[s] = set_nombre
        # En los líderes interesa la cara de unidad. Algunas variantes reutilizan
        # el crédito del original en la API, aunque la impresión diga otra cosa.
        imagen = back or front or ''
        archivo = unquote(imagen[len(MEDIA):]) if imagen.startswith(MEDIA) else ''
        autores = creditos[s,n]
        firma = next(iter(autores)) if len(autores)==1 else ''
        if not autores and var=='standard':
            firma = (art if back else autor) or ''
        if s=='HMW' and n in ['004','276','786']:
            t,sub = 'La Estrella de la Muerte','Símbolo de la tiranía'
        datos.append([grupo,ref,s,n,t,sub or '',var or '',firma,archivo])
    datos.sort(key=lambda f:(f[2],f[3],f[6],f[1]))
    destino = BASE/'swu.json'
    contenido = json.dumps(dict(sets=sets,cartas=datos),ensure_ascii=False,separators=(',',':'))
    destino.write_text(contenido.replace('],[','],\n[')+'\n',encoding='utf-8')
    print(len(datos),'impresiones,',len(sets),'colecciones')


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache',type=Path,required=True)
    args = parser.parse_args()
    args.cache.mkdir(exist_ok=True,parents=True)
    registros = []
    n = 1
    while True:
        parte = pagina(n,args.cache)
        registros.extend(parte)
        if len(parte)<100:
            break
        n+=1
    if len(registros)<10000:
        raise ValueError('Catálogo incompleto')
    generar(registros)
