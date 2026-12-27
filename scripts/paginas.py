#!/usr/bin/env python3
"""SEO y compartir de AMEH: p/<id>/ por producto (la misma app, con sus metadatos), imágenes OG, sitemap, robots, manifest y bloque SEO del home.

Todo sale de datos/catalogo.sqlite (a través de data/productos.json que escribe generar.py) y de index.html, que es el armazón de cada página.
Es determinista: dos corridas sin cambios dejan los archivos idénticos (las OG se regeneran solo si cambia el hash de sus entradas).

Uso:  python scripts/paginas.py          (lo llama generar.py al final; generar.py --sin-paginas lo omite)
"""
import base64
import hashlib
import html
import json
import shutil
import sys
import urllib.parse
from datetime import date
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

RAIZ = Path(__file__).resolve().parent.parent
JSON_DATOS = RAIZ / 'data' / 'productos.json'
PAGINAS = RAIZ / 'p'
OG = RAIZ / 'img' / 'og'
CACHE_OG = RAIZ / '.cache' / 'og'
LASTMOD = RAIZ / 'data' / 'lastmod.json'
INDEX = RAIZ / 'index.html'
OG_GENERAL = 'img/og-ameh.jpg'
MAX_TITULO = 60
MAX_DESCRIPCION = 155
OG_MAX_BYTES = 70 * 1024
FUENTE_NEGRITA = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
FUENTE = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
# Anchos de las miniaturas que genera el kit (agents/scripts/rendimiento/thumbs.ts).
ANCHOS_THUMBS = (160, 320, 640)
# El contenido estático es HTML plano a propósito (se ve sin JavaScript): el kit no funciona sin JS.
ISWC_OK = '<!-- @iswc-ok: contenido estático: sin JS los componentes del kit no funcionan -->'
MARCA_INI, MARCA_FIN = '<!-- seo:inicio -->', '<!-- /seo:inicio -->'
RUIDO_INI, RUIDO_FIN = '<!-- seo:noscript · @iswc-ok: el bloque sin JavaScript va en HTML plano: sin JS los componentes del kit no funcionan -->', '<!-- /seo:noscript -->'


# ---------------------------------------------------------------- utilidades puras (las prueba tests/test_paginas.py)

def gtin13_valido(codigo):
    """GTIN-13: 13 dígitos y dígito de control correcto."""
    if not isinstance(codigo, str) or len(codigo) != 13 or not codigo.isdigit():
        return False
    suma = sum(int(c) * (3 if i % 2 else 1) for i, c in enumerate(codigo[:12]))
    return (10 - suma % 10) % 10 == int(codigo[12])


def recortar(texto, limite):
    """Recorta en el último espacio antes del límite y agrega «…» (el resultado mide ≤ limite)."""
    texto = ' '.join(str(texto).split())
    if len(texto) <= limite:
        return texto
    corte = texto[:limite - 1].rsplit(' ', 1)[0].rstrip(' ,;:-–—')
    return (corte or texto[:limite - 1]) + '…'


def pesos(valor):
    return '$' + f'{int(valor):,}'.replace(',', '.')


def titulo_producto(p, sitio='AMEH Electronics'):
    """«<nombre> — <marca> | AMEH Electronics» de ≤ 60 caracteres; se recorta el nombre."""
    cola = f' — {p["marca"]} | {sitio}' if p.get('marca') else f' | {sitio}'
    return recortar(p['nombre'], MAX_TITULO - len(cola)) + cola


def descripcion_producto(p, tienda):
    partes = [p.get('resumen') or f'{p["nombre"]} {p.get("marca", "")}'.strip()]
    if p.get('precio') is not None:
        partes.append(f'{pesos(p["precio"])} (precio de lista)')
    if p.get('obsequio'):
        partes.append(f'Incluye obsequio: {p["obsequio"]}')
    partes.append(f'Asesoría por WhatsApp con {tienda["contacto"]["asesora"]}.')
    return recortar('. '.join(x.rstrip('.') for x in partes if x), MAX_DESCRIPCION)


def estado_s(estado):
    """Mismo formato que `codificarEstado` del kit: JSON compacto en base64url sin relleno."""
    bruto = json.dumps(estado, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    return base64.urlsafe_b64encode(bruto).decode('ascii').rstrip('=')


def url_pagina(sitio, id_):
    """URL canónica de un producto: `p/<id>/`, con el id corto en base 36."""
    return f'{sitio}p/{id_}/'


def srcset_de(foto, anchos=ANCHOS_THUMBS):
    """`srcset` de las miniaturas del kit: `img/p/x-160.webp 160w, …` (vacío si no hay foto)."""
    if not foto:
        return ''
    base = foto.rsplit('.', 1)[0]
    return ', '.join(f'{base}-{ancho}.webp {ancho}w' for ancho in anchos)


def texto_whatsapp(p, datos):
    """El mismo texto que `textoWhatsapp` de js/componentes.js (con la URL /p/<id>/)."""
    saludo = f'Hola {datos["contacto"]["asesora"].split(" ")[0]}'
    nombre = str(p.get('nombre', '')).lower()
    referencia = p.get('referencia') or ''
    ref = f' (ref. {referencia})' if referencia and referencia.lower() not in nombre else ''
    valor = f' de {pesos(p["precio"])}' if p.get('precio') is not None else ''
    url = url_pagina(datos['tienda']['url'], p['id'])
    return f'{saludo}, me interesa {p["nombre"]}{ref}{valor}, que vi en el catálogo de AMEH Electronics.\n{url}'


def json_ld_producto(p, tienda, categoria, sitio, imagen_abs):
    """JSON-LD Product + BreadcrumbList. La oferta lleva precio, moneda COP y disponibilidad."""
    url = url_pagina(sitio, p['id'])
    org = {'@type': 'Organization', 'name': tienda['tienda']['nombre'], 'url': sitio}
    producto = {
        '@context': 'https://schema.org', '@type': 'Product', 'name': p['nombre'],
        'description': descripcion_producto(p, tienda), 'url': url, 'image': [imagen_abs],
        'category': categoria['nombre'],
    }
    if p.get('marca'):
        producto['brand'] = {'@type': 'Brand', 'name': p['marca']}
    if p.get('referencia'):
        producto['sku'] = p['referencia']
    if gtin13_valido(p.get('codigo')):
        producto['gtin13'] = p['codigo']
    if p.get('precio') is not None:
        producto['offers'] = {'@type': 'Offer', 'price': str(int(p['precio'])), 'priceCurrency': 'COP',
                              'availability': 'https://schema.org/InStock', 'url': url, 'seller': org}
    migas = {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'Inicio', 'item': sitio},
            {'@type': 'ListItem', 'position': 2, 'name': categoria['nombre'], 'item': f'{sitio}?s={estado_s({"v": "catalogo", "cat": categoria["id"]})}'},
            {'@type': 'ListItem', 'position': 3, 'name': p['nombre'], 'item': url},
        ]}
    return [producto, migas]


def sitemap_xml(sitio, entradas):
    """`entradas`: [(url, lastmod ISO)] en orden estable."""
    filas = ''.join(f'<url><loc>{html.escape(u)}</loc><lastmod>{m}</lastmod></url>\n' for u, m in entradas)
    return f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{filas}</urlset>\n'


# ---------------------------------------------------------------- página de cada producto

# `p/<id>/` es la MISMA app que index.html (mismos componentes, pines y navegación) con los metadatos del producto:
# se arma a partir de index.html, así que nunca se quedan distintas. `<base>` la hace resolver todo desde la raíz.
# Lo que trae `#vista` es la ficha en HTML plano: la leen WhatsApp, Facebook y Google, y es lo primero que ve la persona.
METADATOS = """<title>{{titulo}}</title>
    <meta name="description" content="{{descripcion}}" />
    <link rel="canonical" href="{{url}}" />
    <meta name="robots" content="index, follow" />
    <link rel="icon" type="image/png" sizes="32x32" href="img/favicon-32.png" />
    <link rel="icon" type="image/png" sizes="512x512" href="img/icono-512.png" />
    <link rel="apple-touch-icon" href="img/apple-touch-icon.png" />
    <meta property="og:type" content="product">
    <meta property="og:site_name" content="{{sitio_nombre}}">
    <meta property="og:locale" content="es_CO">
    <meta property="og:title" content="{{titulo}}">
    <meta property="og:description" content="{{descripcion}}">
    <meta property="og:url" content="{{url}}">
    <meta property="og:image" content="{{imagen}}">
    <meta property="og:image:secure_url" content="{{imagen}}">
    <meta property="og:image:type" content="image/jpeg">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="{{alt}}">{{precio_og}}
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="{{titulo}}">
    <meta name="twitter:description" content="{{descripcion}}">
    <meta name="twitter:image" content="{{imagen}}">
    <meta name="twitter:image:alt" content="{{alt}}">
    <script type="application/ld+json">{{json_ld}}</script>
    <link rel="icon" href="favicon.ico" sizes="any" />
    <link rel="manifest" href="manifest.webmanifest" />
    <meta name="theme-color" content="{{color}}" media="(prefers-color-scheme: light)" />
    <meta name="theme-color" content="#0f1b2d" media="(prefers-color-scheme: dark)" />
    """

# Mismas clases que pinta `ame-producto`: al arrancar la app entra el componente en el mismo sitio.
CONTENIDO = """<div class="previa-producto">
<nav class="ruta-miga" aria-label="Ruta de navegación"><a href="./">Inicio</a> › <a href="./?s={{estado_categoria}}">{{categoria}}</a>{{linea}}</nav>
<div class="detalle">
<h1 class="detalle-nombre">{{nombre}}</h1> {{ok}}
<div class="detalle-galeria">{{media}}</div>
<div class="caja-compra" data-iswc-surface="paper">
<span class="{{clase_precio}} precio-grande">{{precio}}</span> {{ok}}
{{nota}}{{obsequio}}<div class="acciones-producto"><a class="wa wa-grande" href="{{wa}}" target="_blank" rel="noopener" title="{{asesora}}">Comprar por WhatsApp</a></div> {{ok}}
</div>
</div>
<section class="seccion" data-iswc-surface="paper"><h2 class="seccion-titulo">Características principales</h2><dl class="ficha">{{tecnica}}</dl></section> {{ok}}{{resumen}}
</div>"""


def rellenar(texto, valores):
    """Sustituye los tokens `{{clave}}` de la plantilla."""
    for clave, valor in valores.items():
        texto = texto.replace('{{' + clave + '}}', valor)
    return texto


def _entre(texto, ini, fin, nuevo):
    """Cambia todo lo que va desde `ini` hasta el final de `fin` (los dos incluidos)."""
    a = texto.index(ini)
    b = texto.index(fin, a) + len(fin)
    return texto[:a] + nuevo + texto[b:]


def armazon(index):
    """index.html listo para una página de `p/<id>/`: sin su SEO ni su banner, con `{{metadatos}}` y `{{contenido}}`."""
    texto = _entre(index, '<title>', MARCA_FIN, '{{metadatos}}')
    texto = texto.replace('<head>', '<head>\n    <base href="../../" />', 1)
    texto = _entre(texto, RUIDO_INI, RUIDO_FIN, '')
    return _entre(texto, '<!-- pre:inicio -->', '<!-- /pre:inicio -->', '{{contenido}}')


def pagina_producto(p, datos, categoria, plantilla):
    """La página completa de un producto: la app con sus metadatos y su ficha en HTML."""
    e = html.escape
    sitio = datos['tienda']['url']
    titulo = titulo_producto(p, datos['tienda']['nombre'])
    imagen = f'{sitio}img/og/{p["id"]}.jpg' if tiene_og(p) else f'{sitio}{OG_GENERAL}'
    con_precio = p.get('precio') is not None
    precio_og = ''
    if con_precio:
        precio_og = f'\n    <meta property="product:price:amount" content="{int(p["precio"])}">\n    <meta property="product:price:currency" content="COP">'
    ld = json.dumps(json_ld_producto(p, datos, categoria, sitio, imagen), ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    fotos = p.get('imagenes') or []
    if fotos:
        img = (f'<img class="foto-galeria foto-previa" src="{e(fotos[0])}" srcset="{e(srcset_de(fotos[0]))}" sizes="(max-width: 900px) 100vw, 600px" '
               f'alt="{e(p["nombre"])}" loading="eager" decoding="async" fetchpriority="high"> {ISWC_OK}')
    else:
        # Sin foto: la inicial de la marca sobre la vitrina (nunca un <img> con src vacío).
        img = f'<span class="foto-galeria foto-vacia" role="img" aria-label="{e(p["nombre"])}">{e((p.get("marca") or p["nombre"])[:1].upper())}</span> {ISWC_OK}'
    if len(fotos) > 1:
        media = f'<div class="galeria"><div class="galeria-miniaturas"></div><div class="galeria-principal"><div class="galeria-tira"><div class="galeria-lamina">{img}</div></div></div></div>'
    else:
        media = f'<div class="galeria-una">{img}</div>'
    filas = [('Marca', p.get('marca')), ('Línea', p.get('linea')), ('Referencia', p.get('referencia')), ('Código', p.get('codigo'))]
    filas = [(k, str(v)) for k, v in filas + [tuple(x) for x in (p.get('especificaciones') or [])] if v not in (None, '')]
    contenido = rellenar(CONTENIDO, {
        'ok': ISWC_OK, 'nombre': e(p['nombre']), 'categoria': e(categoria['nombre']), 'media': media,
        'linea': f' › {e(p["linea"])}' if p.get('linea') else '', 'asesora': e(datos['contacto']['asesora']),
        'estado_categoria': estado_s({'v': 'catalogo', 'cat': categoria['id']}),
        'precio': e(pesos(p['precio'])) if con_precio else 'Consultar precio',
        'clase_precio': 'precio-actual' if con_precio else 'precio-consultar',
        'nota': f'<div class="caja-nota">Precio de lista vigente en {e(datos["vigencia"])}</div>\n' if con_precio and datos.get('vigencia') else '',
        'obsequio': f'<div class="caja-obsequio">Incluye obsequio: {e(p["obsequio"])}</div>\n' if p.get('obsequio') else '',
        'tecnica': ''.join(f'<dt>{e(str(k))}</dt><dd>{e(v)}</dd>' for k, v in filas),
        'resumen': f'\n<section class="seccion" data-iswc-surface="paper"><h2 class="seccion-titulo">Descripción</h2><p class="descripcion">{e(p["resumen"])}</p></section> {ISWC_OK}' if p.get('resumen') else '',
        'wa': e(f'{datos["contacto"]["whatsapp"]}?text={urllib.parse.quote(texto_whatsapp(p, datos))}'),
    })
    metadatos = rellenar(METADATOS, {
        'titulo': e(titulo), 'descripcion': e(descripcion_producto(p, datos)), 'url': e(url_pagina(sitio, p['id'])),
        'color': e(datos.get('color', '#1e90ff')), 'sitio_nombre': e(datos['tienda']['nombre']), 'imagen': e(imagen),
        'alt': e(p['nombre']), 'precio_og': precio_og, 'json_ld': ld,
    })
    return plantilla.replace('{{metadatos}}', metadatos).replace('{{contenido}}', contenido)


# ---------------------------------------------------------------- imagen OG por producto

def _fuente(ruta, tam):
    try:
        return ImageFont.truetype(ruta, tam)
    except OSError:
        return ImageFont.load_default()


def _ajustar(dibujo, texto, fuente, ancho, max_lineas):
    lineas, actual = [], ''
    for palabra in texto.split():
        prueba = f'{actual} {palabra}'.strip()
        if dibujo.textlength(prueba, font=fuente) <= ancho:
            actual = prueba
        else:
            lineas.append(actual)
            actual = palabra
    lineas.append(actual)
    if len(lineas) > max_lineas:
        lineas = lineas[:max_lineas]
        lineas[-1] = recortar(lineas[-1] + ' …', max(4, len(lineas[-1]) - 1))
    return lineas


def _hash_og(p, foto, color):
    base = json.dumps([p['id'], p['nombre'], p.get('marca'), p.get('precio'), foto, color, 'v2'], ensure_ascii=False)
    if foto and (RAIZ / foto).exists():
        base += hashlib.sha1((RAIZ / foto).read_bytes()).hexdigest()
    return hashlib.sha1(base.encode('utf-8')).hexdigest()[:16]


def tiene_og(p):
    """Solo los productos con foto tienen OG propia; el resto usa la general del sitio."""
    foto = (p.get('imagenes') or [None])[0]
    return bool(foto and (RAIZ / foto).exists())


def imagen_og(p, color):
    """1200×630: foto sobre la vitrina clara a la izquierda; nombre, precio y marca AMEH a la derecha. JPEG ≤ 70 KB."""
    foto = (p.get('imagenes') or [None])[0]
    destino = OG / f'{p["id"]}.jpg'
    if not tiene_og(p):
        destino.unlink(missing_ok=True)
        return False
    huella = _hash_og(p, foto, color)
    cache = CACHE_OG / f'{p["id"]}.{huella}.jpg'
    if destino.exists() and cache.exists() and destino.read_bytes() == cache.read_bytes():
        return False
    if not cache.exists():
        lienzo = Image.new('RGB', (1200, 630), '#0f1b2d')
        d = ImageDraw.Draw(lienzo)
        d.rectangle((0, 0, 600, 630), fill='#f4f7fb')
        im = Image.open(RAIZ / foto).convert('RGBA')
        im.thumbnail((520, 520), Image.LANCZOS)
        fondo = Image.new('RGBA', im.size, '#f4f7fb')
        fondo.alpha_composite(im)
        lienzo.paste(fondo.convert('RGB'), (300 - im.width // 2, 315 - im.height // 2))
        d.rectangle((600, 0, 612, 630), fill=color)
        x = 650
        d.text((x, 70), 'AMEH Electronics', font=_fuente(FUENTE_NEGRITA, 34), fill=color)
        if p.get('marca'):
            d.text((x, 130), p['marca'].upper(), font=_fuente(FUENTE_NEGRITA, 28), fill='#9fb3cc')
        f_nombre = _fuente(FUENTE_NEGRITA, 46)
        y = 190
        for linea in _ajustar(d, p['nombre'], f_nombre, 500, 4):
            d.text((x, y), linea, font=f_nombre, fill='white')
            y += 60
        if p.get('precio') is not None:
            d.text((x, 540), pesos(p['precio']), font=_fuente(FUENTE_NEGRITA, 54), fill='#5fd0ff')
        else:
            d.text((x, 550), 'Consulta el precio', font=_fuente(FUENTE, 34), fill='#9fb3cc')
        CACHE_OG.mkdir(parents=True, exist_ok=True)
        for antiguo in CACHE_OG.glob(f'{p["id"]}.*.jpg'):
            antiguo.unlink()
        for calidad in (72, 62, 52, 42):
            lienzo.save(cache, 'JPEG', quality=calidad, optimize=True, progressive=True)
            if cache.stat().st_size <= OG_MAX_BYTES:
                break
    OG.mkdir(parents=True, exist_ok=True)
    destino.write_bytes(cache.read_bytes())
    return True


# ---------------------------------------------------------------- sitemap, robots, home

def cargar_lastmod():
    return json.loads(LASTMOD.read_text(encoding='utf-8')) if LASTMOD.exists() else {}


def actualizar_lastmod(productos, hoy=None):
    """`data/lastmod.json`: por producto, el hash de sus datos y la fecha en que cambió (estable entre corridas)."""
    hoy = hoy or date.today().isoformat()
    previo = cargar_lastmod()
    nuevo = {}
    for p in productos:
        h = hashlib.sha1(json.dumps(p, ensure_ascii=False, sort_keys=True).encode('utf-8')).hexdigest()[:12]
        anterior = previo.get(p['id'])
        nuevo[p['id']] = anterior if anterior and anterior['hash'] == h else {'hash': h, 'fecha': hoy}
    if nuevo != previo:
        LASTMOD.write_text(json.dumps(nuevo, ensure_ascii=False, indent=0, sort_keys=True) + '\n', encoding='utf-8')
    return nuevo


def bloque_inicio(datos, tienda_color):
    sitio = datos['tienda']['url']
    org = {'@context': 'https://schema.org', '@type': 'Organization', 'name': datos['tienda']['nombre'], 'url': sitio,
           'logo': f'{sitio}img/icono-512.png',
           'contactPoint': {'@type': 'ContactPoint', 'telephone': '+57' + datos['contacto']['telefono'], 'contactType': 'sales', 'areaServed': 'CO', 'availableLanguage': 'es', 'name': datos['contacto']['asesora']}}
    web = {'@context': 'https://schema.org', '@type': 'WebSite', 'name': datos['tienda']['nombre'], 'url': sitio, 'inLanguage': 'es-CO'}
    ld = lambda o: '<script type="application/ld+json">' + json.dumps(o, ensure_ascii=False, separators=(',', ':')) + '</script>'
    return (f'{MARCA_INI}\n    <link rel="icon" href="favicon.ico" sizes="any" />\n    <link rel="manifest" href="manifest.webmanifest" />\n'
            f'    <meta name="theme-color" content="{tienda_color}" media="(prefers-color-scheme: light)" />\n'
            f'    <meta name="theme-color" content="#0f1b2d" media="(prefers-color-scheme: dark)" />\n'
            f'    {ld(org)}\n    {ld(web)}\n    {MARCA_FIN}')


def bloque_noscript(datos):
    e = html.escape
    cats = ''.join(f'<li><a href="{e(f"?s={estado_s({"v": "catalogo", "cat": c["id"]})}")}">{e(c["nombre"])}</a></li>' for c in datos['categorias'])
    prods = ''.join(f'<li><a href="p/{e(p["id"])}/">{e(p["nombre"])}</a></li>' for p in datos['productos'])
    return (f'{RUIDO_INI}\n    <noscript><h1>{e(datos["tienda"]["nombre"])} · Catálogo de electrodomésticos</h1>'
            f'<ul>{cats}</ul><ul>{prods}</ul></noscript>\n    {RUIDO_FIN}')


def _reemplazar(texto, ini, fin, bloque, ancla):
    if ini in texto:
        a, b = texto.index(ini), texto.index(fin) + len(fin)
        return texto[:a] + bloque + texto[b:]
    return texto.replace(ancla, f'{bloque}\n{ancla}', 1)


def actualizar_index(datos):
    texto = INDEX.read_text(encoding='utf-8')
    texto = _reemplazar(texto, MARCA_INI, MARCA_FIN, bloque_inicio(datos, datos.get('color', '#1e90ff')), '    <link rel="preconnect" href="https://fonts.googleapis.com" />')
    texto = _reemplazar(texto, RUIDO_INI, RUIDO_FIN, bloque_noscript(datos), '    <ame-nieve class="nieve"></ame-nieve>')
    if texto != INDEX.read_text(encoding='utf-8'):
        INDEX.write_text(texto, encoding='utf-8')


def escribir_paginas(productos, datos):
    """`p/<id>/` de cada producto y, si tuvo nombre largo, `p/<slug>/` y `p/<slug>.html`: la misma página, para no romper enlaces."""
    cats = {c['id']: c for c in datos['categorias']}
    plantilla = armazon(INDEX.read_text(encoding='utf-8'))
    vigentes = {}
    for p in productos:
        categoria = cats.get(p['categoria'], {'id': p['categoria'], 'nombre': p['categoria']})
        contenido = pagina_producto(p, datos, categoria, plantilla)
        vigentes[PAGINAS / p['id'] / 'index.html'] = contenido
        if p.get('slug'):
            vigentes[PAGINAS / p['slug'] / 'index.html'] = contenido
            vigentes[PAGINAS / f'{p["slug"]}.html'] = contenido.replace('<base href="../../" />', '<base href="../" />')
    cambiadas = 0
    for destino, contenido in vigentes.items():
        if not destino.exists() or destino.read_text(encoding='utf-8') != contenido:
            destino.parent.mkdir(parents=True, exist_ok=True)
            destino.write_text(contenido, encoding='utf-8')
            cambiadas += 1
    for viejo in PAGINAS.iterdir():
        if viejo.is_dir() and viejo / 'index.html' not in vigentes:
            shutil.rmtree(viejo, ignore_errors=True)
        elif viejo.is_file() and viejo not in vigentes:
            viejo.unlink()
    return cambiadas


def main(color='#1e90ff'):
    datos = json.loads(JSON_DATOS.read_text(encoding='utf-8'))
    datos['color'] = color
    sitio = datos['tienda']['url']
    productos = datos['productos']
    lm = actualizar_lastmod(productos)
    PAGINAS.mkdir(exist_ok=True)
    regeneradas = sum(1 for p in productos if imagen_og(p, color))
    ids = {p['id'] for p in productos}
    for viejo in OG.glob('*.jpg'):
        if viejo.stem not in ids:
            viejo.unlink()
    actualizar_index(datos)
    cambiadas = escribir_paginas(productos, datos)
    maximo = max(v['fecha'] for v in lm.values())
    entradas = [(sitio, maximo)] + [(url_pagina(sitio, p['id']), lm[p['id']]['fecha']) for p in productos]
    (RAIZ / 'sitemap.xml').write_text(sitemap_xml(sitio, entradas), encoding='utf-8')
    (RAIZ / 'robots.txt').write_text(f'User-agent: *\nAllow: /\n\nSitemap: {sitio}sitemap.xml\n', encoding='utf-8')
    print(f'p/: {len(productos)} productos ({cambiadas} archivos cambiados), img/og/: {regeneradas} regeneradas, sitemap.xml: {len(entradas)} URLs')


if __name__ == '__main__':
    main(*(sys.argv[1:2]))
