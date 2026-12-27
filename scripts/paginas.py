#!/usr/bin/env python3
"""SEO y compartir de AMEH (plan UX §7): p/<id>.html por producto, imágenes OG, sitemap, robots, manifest y bloque SEO del home.

Todo sale de datos/catalogo.sqlite (a través de data/productos.json que escribe generar.py) y de data/rel/<id>.json.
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
REL = RAIZ / 'data' / 'rel'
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
# Kit base (is-base + paletas) con el MISMO pin que el index (regla: una sola versión).
SHA_CORE = 'bb82895435a48247daf557a27c32bb9011ca08be'
# Plugin con `av-link` y `av-spa-redirect` (el MISMO pin que el bloque data-iswc-plugin del index).
SHA_AVATAR = '0a6f5ce461b0d7ceea08bca8c74e2ccf9caf227d'
KIT_CSS = f'https://cdn.jsdelivr.net/gh/Jeff-Aporta/is-webcomponents@{SHA_CORE}/dist/cdn'
# Anchos de las miniaturas que genera el kit (agents/scripts/rendimiento/thumbs.ts).
ANCHOS_THUMBS = (160, 320, 640)
# La ficha es HTML plano a propósito (se ve sin JavaScript): el kit no funciona sin JS.
ISWC_OK = '<!-- @iswc-ok: ficha estática sin JavaScript: sin JS los componentes del kit no funcionan -->'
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
    """URL canónica de la ficha estática: la carpeta /p/<id>/ (las personas pasan solas a la tienda; los rastreadores la leen entera)."""
    return f'{sitio}p/{id_}/'


def url_html_pagina(sitio, id_):
    """URL del HTML plano equivalente (misma ficha y metadatos)."""
    return f'{sitio}p/{id_}.html'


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


# ---------------------------------------------------------------- plantilla de la página estática

# La ficha es HTML estático COMPLETO (sin JS): WhatsApp y los rastreadores la ven entera.
# `{{r}}` es el prefijo relativo a la raíz: `../` en p/<id>.html y `../../` en p/<id>/index.html.
FICHA = '''<!doctype html>
<html lang="es" data-theme="dark" data-palette="delfin" data-listo>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{titulo}}</title>
<meta name="description" content="{{descripcion}}">
<link rel="canonical" href="{{url}}">
<meta name="robots" content="index, follow">
<meta name="theme-color" content="{{color}}">
<link rel="icon" href="{{r}}favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="{{r}}img/favicon-32.png">
<link rel="apple-touch-icon" href="{{r}}img/apple-touch-icon.png">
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
<link rel="stylesheet" href="{{kit}}is-base.min.css">
<link rel="stylesheet" href="{{kit}}palettes.min.css">
<link rel="stylesheet" href="{{r}}css/ameh.css">
</head>
<body class="ficha">
<header class="ficha-cabecera">
<a class="ficha-logo" href="{{r}}index.html" aria-label="AMEH Electronics, inicio">AMEH <b>ELECTRONICS</b></a> <!-- @iswc-ok: ficha estática sin JavaScript: sin JS los componentes del kit no funcionan -->
<a class="ficha-volver" href="{{r}}index.html">Volver a la tienda</a> <!-- @iswc-ok: ficha estática sin JavaScript: sin JS los componentes del kit no funcionan -->
</header>
<main class="ficha-main">
<figure class="ficha-media">
{{media}}
</figure>
<div class="ficha-info">
<p class="ficha-meta"><a class="ficha-categoria" href="{{r}}index.html?s={{estado_categoria}}">{{categoria}}</a><span class="ficha-marca">{{marca}}</span></p> <!-- @iswc-ok: ficha estática sin JavaScript: sin JS los componentes del kit no funcionan -->
<h1 class="ficha-nombre">{{nombre}}</h1> <!-- @iswc-ok: ficha estática sin JavaScript: sin JS los componentes del kit no funcionan -->
<p class="ficha-precio {{clase_precio}}">{{precio}}</p> <!-- @iswc-ok: ficha estática sin JavaScript: sin JS los componentes del kit no funcionan -->
{{obsequio}}
<dl class="ficha-tecnica">{{tecnica}}</dl>
<div class="ficha-acciones">
<a class="ficha-wa" href="{{wa}}" target="_blank" rel="noopener">Consultar por WhatsApp</a> <!-- @iswc-ok: ficha estática sin JavaScript: sin JS los componentes del kit no funcionan -->
<a class="ficha-tienda" href="{{r}}index.html?s={{estado}}">Ver en la tienda</a> <!-- @iswc-ok: ficha estática sin JavaScript: sin JS los componentes del kit no funcionan -->
</div>
</div>
</main>
<footer class="ficha-pie">
<a class="ficha-categoria-enlace" href="{{r}}index.html?s={{estado_categoria}}">Ver más productos de {{categoria}}</a> <!-- @iswc-ok: ficha estática sin JavaScript: sin JS los componentes del kit no funcionan -->
</footer>
<av-spa-redirect estado='{{estado_json}}' raiz="{{r}}"></av-spa-redirect>
<script>document.documentElement.dataset.icons = new URL('{{r}}iconos/', location.href).href;</script>
<script type="importmap">{"imports":{"zod":"{{kit}}lib/zod.min.mjs"}}</script>
<script type="application/json" data-iswc-plugin>{"usuario":"Jeff-Aporta","repo":"frontend-avatar","sha":"{{sha_avatar}}","tipo":"componentes","tags":["av-spa-redirect"]}</script>
<script type="module">
// Las personas pasan solas a la tienda; WhatsApp, Facebook y Google leen esta ficha (av-spa-redirect no los mueve).
await import('{{kit}}core/loader.min.mjs');
await globalThis.iswcLoader.cargarDeclarativos();
</script>
</body>
</html>
'''


def rellenar(texto, valores):
    """Sustituye los tokens `{{clave}}` de la plantilla."""
    for clave, valor in valores.items():
        texto = texto.replace('{{' + clave + '}}', valor)
    return texto


def ficha_producto(p, datos, categoria, prefijo):
    """La ficha estática de un producto (HTML completo sin JS; `av-spa-redirect` lleva a las personas a la tienda)."""
    e = html.escape
    sitio = datos['tienda']['url']
    tienda_nombre = datos['tienda']['nombre']
    titulo = titulo_producto(p, tienda_nombre)
    descripcion = descripcion_producto(p, datos)
    imagen = f'{sitio}img/og/{p["id"]}.jpg' if tiene_og(p) else f'{sitio}{OG_GENERAL}'
    precio_og = ''
    if p.get('precio') is not None:
        precio_og = f'\n<meta property="product:price:amount" content="{int(p["precio"])}">\n<meta property="product:price:currency" content="COP">'
    ld = json_ld_producto(p, datos, categoria, sitio, imagen)
    ld_texto = json.dumps(ld, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    foto = (p.get('imagenes') or [None])[0]
    foto_url = f'{prefijo}{foto}' if foto else ''
    ancho = alto = 0
    if foto and (RAIZ / foto).exists():
        try:
            with Image.open(RAIZ / foto) as imagen_foto:
                ancho, alto = imagen_foto.size
        except OSError:
            ancho = alto = 0
    if p.get('precio') is not None:
        precio = pesos(p['precio'])
        clase_precio = 'precio-actual'
    else:
        precio = 'Consultar precio'
        clase_precio = 'precio-consultar'
    obsequio = ''
    if p.get('obsequio'):
        obsequio = f'\n<p class="ficha-obsequio">Incluye obsequio: {e(p["obsequio"])}</p> ' + ISWC_OK
    filas = [(str(k), str(v)) for k, v in (p.get('especificaciones') or [])]
    if p.get('referencia'):
        filas.insert(0, ('Referencia', str(p['referencia'])))
    tecnica = ''.join(f'<dt>{e(k)}</dt><dd>{e(v)}</dd>' for k, v in filas)
    if not tecnica:
        tecnica = '<dt>Marca</dt><dd>%s</dd>' % e(p.get('marca', ''))
    if foto_url:
        media = (f'<img class="ficha-foto" src="{e(foto_url)}" srcset="{e(srcset_de(foto_url))}" sizes="(max-width: 48em) 90vw, 32rem" '
                 f'width="{ancho}" height="{alto}" alt="{e(p["nombre"])}" loading="eager" decoding="async" fetchpriority="high"> ' + ISWC_OK)
    else:
        # Sin foto: la inicial de la marca sobre la vitrina (nunca un <img> con src vacío).
        media = f'<span class="ficha-media-vacia" role="img" aria-label="{e(p["nombre"])}">{e((p.get("marca") or p["nombre"])[:1].upper())}</span> ' + ISWC_OK
    wa = f'{datos["contacto"]["whatsapp"]}?text={urllib.parse.quote(texto_whatsapp(p, datos))}'
    estado_categoria = estado_s({'v': 'catalogo', 'cat': categoria['id']})
    return rellenar(FICHA, {
        'titulo': e(titulo), 'descripcion': e(descripcion), 'url': e(url_pagina(sitio, p['id'])),
        'color': e(datos.get('color', '#1e90ff')), 'sitio_nombre': e(tienda_nombre), 'imagen': e(imagen),
        'alt': e(p['nombre']), 'precio_og': precio_og, 'json_ld': ld_texto, 'r': prefijo,
        'kit': f'{KIT_CSS}/', 'foto': e(foto_url), 'srcset': e(srcset_de(foto_url)),
        'ancho': str(ancho), 'alto': str(alto), 'nombre': e(p['nombre']), 'marca': e(p.get('marca', '')),
        'categoria': e(categoria['nombre']), 'estado_categoria': estado_categoria,
        'estado_json': e(json.dumps({'v': 'producto', 'id': p['id']}, separators=(',', ':'))), 'sha_avatar': SHA_AVATAR,
        'estado': estado_s({'v': 'producto', 'id': p['id']}), 'precio': e(precio), 'clase_precio': clase_precio,
        'obsequio': obsequio, 'tecnica': tecnica, 'wa': e(wa), 'media': media,
    })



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


def main(color='#1e90ff'):
    datos = json.loads(JSON_DATOS.read_text(encoding='utf-8'))
    datos['color'] = color
    sitio = datos['tienda']['url']
    cats = {c['id']: c for c in datos['categorias']}
    productos = datos['productos']
    nombres = {p['id']: p['nombre'] for p in productos}
    lm = actualizar_lastmod(productos)
    PAGINAS.mkdir(exist_ok=True)
    written = regeneradas = 0
    for p in productos:
        if imagen_og(p, color):
            regeneradas += 1
        rel = []
        ruta_rel = REL / f'{p["id"]}.json'
        if ruta_rel.exists():
            rel = [(r, nombres[r]) for r in json.loads(ruta_rel.read_text(encoding='utf-8')).get('rel', [])[:12] if r in nombres]
    for p in productos:
        if imagen_og(p, color):
            regeneradas += 1
        categoria = cats.get(p['categoria'], {'id': p['categoria'], 'nombre': p['categoria']})
        # La ficha vive en p/<id>/index.html (URL canónica) y en p/<id>.html (misma ficha, prefijo relativo propio).
        destino_dir = PAGINAS / p['id'] / 'index.html'
        destino_plano = PAGINAS / f'{p["id"]}.html'
        for destino, prefijo in ((destino_dir, '../../'), (destino_plano, '../')):
            contenido = ficha_producto(p, datos, categoria, prefijo)
            if not destino.exists() or destino.read_text(encoding='utf-8') != contenido:
                destino.parent.mkdir(parents=True, exist_ok=True)
                destino.write_text(contenido, encoding='utf-8')
                written += 1
    ids = {p['id'] for p in productos}
    for viejo in PAGINAS.glob('*.html'):
        if viejo.stem not in ids:
            viejo.unlink()
    for viejo in PAGINAS.iterdir():
        if viejo.is_dir() and viejo.name not in ids:
            shutil.rmtree(viejo, ignore_errors=True)
    for viejo in OG.glob('*.jpg'):
        if viejo.stem not in ids:
            viejo.unlink()
    maximo = max(v['fecha'] for v in lm.values())
    entradas = [(sitio, maximo)] + [(url_pagina(sitio, p['id']), lm[p['id']]['fecha']) for p in productos]
    (RAIZ / 'sitemap.xml').write_text(sitemap_xml(sitio, entradas), encoding='utf-8')
    (RAIZ / 'robots.txt').write_text(f'User-agent: *\nAllow: /\n\nSitemap: {sitio}sitemap.xml\n', encoding='utf-8')
    actualizar_index(datos)
    print(f'p/: {len(productos)} fichas ({written} cambiadas), img/og/: {regeneradas} regeneradas, sitemap.xml: {len(entradas)} URLs')


if __name__ == '__main__':
    main(*(sys.argv[1:2]))
