#!/usr/bin/env python3
"""Pre-render del primer banner del inicio: HTML estático dentro de <main id="vista">.

El banner es el elemento LCP de la portada (h2.banner-titulo). Si el HTML inicial ya lo trae, el
navegador lo pinta sin esperar al JavaScript. Cuando arranca la SPA, la vista se repinta igual.

Uso:  python scripts/prerender.py          (lo llama generar.py al final)
"""
import html
import json
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
JSON_DATOS = RAIZ / 'data' / 'productos.json'
INDEX = RAIZ / 'index.html'
PRE_INI = '<!-- pre:inicio -->'
# El banner pre-renderizado es HTML plano: sin JavaScript los componentes del kit no funcionan.
ISWC_OK = '<!-- @iswc-ok: banner pre-renderizado: sin JS los componentes del kit no funcionan -->'
PRE_FIN = '<!-- /pre:inicio -->'

sys.path.insert(0, str(RAIZ / 'scripts'))
from paginas import estado_s, pesos, srcset_de  # noqa: E402


def primer_banner(datos):
    """El primer banner del inicio, con el mismo criterio que AmeInicio: por categoría, el más caro con foto y precio."""
    con_foto = [p for p in datos['productos'] if p.get('imagenes') and p.get('precio') is not None]
    for categoria in datos['categorias']:
        candidatos = [p for p in con_foto if p['categoria'] == categoria['id']]
        if candidatos:
            return max(candidatos, key=lambda p: p['precio']), categoria
    return None, None


def banner_html(producto, categoria, datos):
    """El HTML estático del banner: mismas clases que pinta AmeInicio."""
    e = html.escape
    foto = (producto.get('imagenes') or [None])[0]
    precio = pesos(producto['precio']) if producto.get('precio') is not None else 'Consultar precio'
    estado = estado_s({'v': 'producto', 'id': producto['id']})
    imagen = (f'<img class="banner-img" src="{e(foto)}" srcset="{e(srcset_de(foto))}" sizes="14rem" '
              f'width="900" height="900" alt="{e(producto["nombre"])}" loading="eager" decoding="async" fetchpriority="high"> {ISWC_OK}')
    return (f'<section class="banners">\n'
            f'<div class="banner" data-iswc-surface="paper">\n'
            f'<div class="banner-texto">\n'
            f'<span class="banner-pill">{e(categoria["nombre"])}</span> {ISWC_OK}\n'
            f'<h2 class="banner-titulo">{e(producto["nombre"])}</h2> {ISWC_OK}\n'
            f'<span class="precio-actual precio-grande">{e(precio)}</span> {ISWC_OK}\n'
            f'<a class="banner-cta" href="?s={estado}">Ver producto</a> {ISWC_OK}\n'
            f'</div>\n'
            f'<div class="banner-foto">{imagen}</div>\n'
            f'</div>\n</section>')


def main():
    datos = json.loads(JSON_DATOS.read_text(encoding='utf-8'))
    producto, categoria = primer_banner(datos)
    if not producto:
        print('prerender: sin productos con foto y precio, no se escribe banner')
        return
    texto = INDEX.read_text(encoding='utf-8')
    if PRE_INI not in texto or PRE_FIN not in texto:
        raise SystemExit('prerender: falta el bloque <!-- pre:inicio --> en index.html')
    bloque = f'{PRE_INI}\n{banner_html(producto, categoria, datos)}\n{PRE_FIN}'
    inicio = texto.index(PRE_INI)
    fin = texto.index(PRE_FIN) + len(PRE_FIN)
    nuevo = texto[:inicio] + bloque + texto[fin:]
    if nuevo != texto:
        INDEX.write_text(nuevo, encoding='utf-8')
    print(f'prerender: banner de «{producto["nombre"]}» escrito en index.html')


if __name__ == '__main__':
    main()
