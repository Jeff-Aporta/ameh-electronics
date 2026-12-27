"""Genera todo lo que publica GitHub Pages a partir de datos/catalogo.sqlite.

  data/productos.json   lo que lee la app (tienda, categorías y productos activos)
  catalogo-ameh.pdf     catálogo imprimible en 3 columnas, liviano
  img/og-ameh.jpg       vista previa para compartir el enlace (1200×630)

Uso: python scripts/generar.py [--sin-pdf]
El PDF y la imagen se imprimen con Chromium sin cabeceras (variable AMEH_CHROME o el Chromium de Playwright).
"""
import html
import io
import json
import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import urllib.request
from datetime import date
from pathlib import Path

from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
BASE = RAIZ / 'datos' / 'catalogo.sqlite'
ICONOS = RAIZ / 'scripts' / 'iconos'
CACHE = RAIZ / '.cache' / 'pdf'
SALIDA_JSON = RAIZ / 'data' / 'productos.json'
SALIDA_PDF = RAIZ / 'catalogo-ameh.pdf'
SALIDA_OG = RAIZ / 'img' / 'og-ameh.jpg'
SALIDA_ICONOS = RAIZ / 'iconos'
# Íconos que pinta la app (además de los de cada categoría) y los que usan por dentro los componentes del kit.
# La app los sirve desde iconos/ (<html data-icons>), así Pages no depende de la API de Iconify.
ICONOS_APP = [
    'mdi:arrow-right', 'mdi:check-circle-outline', 'mdi:email-outline', 'mdi:file-pdf-box', 'mdi:gift-outline',
    'mdi:help-circle-outline', 'mdi:lightning-bolt-circle', 'mdi:magnify', 'mdi:map-marker', 'mdi:phone',
    'mdi:shape-outline', 'mdi:tag-outline', 'mdi:tune-variant', 'mdi:whatsapp',
    'mdi:home-outline', 'mdi:view-grid-outline', 'mdi:arrow-up', 'mdi:download', 'mdi:close-circle', 'mdi:headset',
]
ICONOS_KIT = [
    'mdi:chevron-left', 'mdi:chevron-right', 'mdi:chevron-down', 'mdi:chevron-up', 'mdi:close', 'mdi:check',
    'mdi:menu', 'mdi:weather-night', 'mdi:white-balance-sunny', 'mdi:weather-sunny', 'mdi:palette', 'mdi:palette-outline',
    'mdi:close-circle', 'mdi:close-circle-outline', 'mdi:eye-outline', 'mdi:eye-off-outline', 'mdi:menu-down', 'mdi:minus',
    'mdi:plus', 'mdi:share-variant-outline', 'mdi:information',
    # los usa la galería compartida de la demo (view/demo)
    'mdi:arrow-collapse-horizontal', 'mdi:open-in-new', 'mdi:format-list-bulleted', 'mdi:code-tags-check', 'mdi:code-tags', 'mdi:content-copy', 'mdi:alert-circle-outline', 'mdi:information-outline', 'mdi:check-circle', 'mdi:arrow-left', 'mdi:home',
]
LADO_MINIATURA = 360   # px: ~150 ppp en una columna de 60 mm, nítido impreso y liviano
CALIDAD_MINIATURA = 66


# ---------------------------------------------------------------- datos

def leer():
    db = sqlite3.connect(BASE)
    db.row_factory = sqlite3.Row
    tienda = {r['clave']: r['valor'] for r in db.execute('SELECT clave, valor FROM tienda')}
    categorias = [dict(r) for r in db.execute('SELECT id, nombre, icono FROM categorias ORDER BY orden')]
    especs, imgs = {}, {}
    for r in db.execute('SELECT producto, clave, valor FROM especificaciones ORDER BY producto, orden'):
        especs.setdefault(r['producto'], []).append([r['clave'], r['valor']])
    for r in db.execute('SELECT producto, ruta FROM imagenes ORDER BY producto, orden'):
        imgs.setdefault(r['producto'], []).append(r['ruta'])
    productos = []
    for r in db.execute('SELECT * FROM productos WHERE activo = 1 ORDER BY categoria, marca, precio IS NULL, precio'):
        p = {k: r[k] for k in ('id', 'slug', 'nombre', 'marca', 'categoria', 'linea', 'referencia', 'codigo', 'precio', 'obsequio', 'resumen')}
        p = {k: v for k, v in p.items() if v not in (None, '')}
        p['especificaciones'] = especs.get(r['id'], [])
        p['imagenes'] = imgs.get(r['id'], [])
        productos.append(p)
    return tienda, categorias, productos


def orden_inicio(categorias, productos):
    """Orden del home («Para ti»): con foto y precio, intercalando categorías por turnos (en cada una, de mayor a menor precio);
    luego con foto y sin precio; al final sin foto."""
    con_foto = lambda p: bool(p.get('imagenes'))
    con_precio = lambda p: p.get('precio') is not None
    por_cat = {c['id']: sorted([p for p in productos if con_foto(p) and con_precio(p) and p['categoria'] == c['id']], key=lambda p: -p['precio']) for c in categorias}
    turnos, i = [], 0
    while any(len(v) > i for v in por_cat.values()):
        turnos += [v[i]['id'] for v in por_cat.values() if len(v) > i]
        i += 1
    resto_foto = [p['id'] for p in productos if con_foto(p) and not con_precio(p)]
    sin_foto = [p['id'] for p in productos if not con_foto(p)]
    return turnos + resto_foto + sin_foto


def escribir_json(tienda, categorias, productos):
    datos = {
        'tienda': {'nombre': tienda['nombre'], 'url': tienda['url']},
        'eslogan': tienda['eslogan'],
        'vigencia': tienda['vigencia'],
        'contacto': {
            'telefono': tienda['telefono'],
            'telefonoVisible': tienda['telefono_visible'],
            'whatsapp': tienda['whatsapp'],
            'tel': tienda['tel'],
            'asesora': tienda['asesora'],
        },
        'pdf': SALIDA_PDF.name,
        'generado': date.today().isoformat(),
        'categorias': categorias,
        'ordenInicio': orden_inicio(categorias, productos),
        'productos': productos,
    }
    SALIDA_JSON.write_text(json.dumps(datos, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'{SALIDA_JSON.relative_to(RAIZ)}: {len(productos)} productos, {SALIDA_JSON.stat().st_size // 1024} KB')


# ---------------------------------------------------------------- recursos del PDF

def icono(nombre):
    """SVG de Iconify, guardado en scripts/iconos para no depender de la red en cada corrida."""
    familia, clave = nombre.split(':')
    ruta = ICONOS / f'{familia}-{clave}.svg'
    if not ruta.exists():
        ICONOS.mkdir(parents=True, exist_ok=True)
        pedido = urllib.request.Request(f'https://api.iconify.design/{familia}/{clave}.svg', headers={'User-Agent': 'Mozilla/5.0 (generador de catalogo)'})
        svg = urllib.request.urlopen(pedido, timeout=30).read()
        ruta.write_bytes(svg)
    return ruta.read_text(encoding='utf-8').replace('width="1em" height="1em"', 'width="100%" height="100%"')


def publicar_iconos(categorias):
    """Copia a iconos/<familia>/<nombre>.svg los íconos de la app, del kit y de las categorías."""
    nombres = sorted(set(ICONOS_APP + ICONOS_KIT + [c['icono'] for c in categorias]))
    for nombre in nombres:
        icono(nombre)
        familia, clave = nombre.split(':')
        destino = SALIDA_ICONOS / familia / f'{clave}.svg'
        destino.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ICONOS / f'{familia}-{clave}.svg', destino)
    # Índice que lee el kit: pide a esta carpeta solo los íconos que lista.
    (SALIDA_ICONOS / 'icons.json').write_text(json.dumps(nombres, ensure_ascii=False), encoding='utf-8')
    print(f'iconos/: {len(nombres)} íconos')


def miniatura(ruta_web):
    """JPEG chico sobre blanco para el PDF (el WebP de la web pesa más y Chromium lo recomprime)."""
    origen = RAIZ / ruta_web
    destino = CACHE / (origen.stem + '.jpg')
    if not destino.exists() or destino.stat().st_mtime < origen.stat().st_mtime:
        CACHE.mkdir(parents=True, exist_ok=True)
        im = Image.open(origen)
        if im.mode in ('RGBA', 'LA', 'P'):
            im = im.convert('RGBA')
            fondo = Image.new('RGB', im.size, (255, 255, 255))
            fondo.paste(im, mask=im.split()[-1])
            im = fondo
        else:
            im = im.convert('RGB')
        im.thumbnail((LADO_MINIATURA, LADO_MINIATURA), Image.LANCZOS)
        im.save(destino, 'JPEG', quality=CALIDAD_MINIATURA, optimize=True, progressive=True)
    return destino.as_uri()


def pesos(valor):
    return '$' + f'{valor:,}'.replace(',', '.')


def e(texto):
    return html.escape(str(texto or ''))


def chrome():
    candidatos = [os.environ.get('AMEH_CHROME')]
    pw = Path.home() / 'AppData' / 'Local' / 'ms-playwright'
    candidatos += sorted((str(p) for p in pw.glob('chromium-*/chrome-win64/chrome.exe')), reverse=True)
    candidatos += [r'C:\Program Files\Google\Chrome\Application\chrome.exe', shutil.which('chromium'), shutil.which('google-chrome')]
    for c in candidatos:
        if c and Path(c).exists():
            return c
    sys.exit('No encontré Chromium: define AMEH_CHROME con la ruta del ejecutable.')


def imprimir(html_texto, *argumentos):
    with tempfile.TemporaryDirectory() as tmp:
        pagina = Path(tmp) / 'pagina.html'
        pagina.write_text(html_texto, encoding='utf-8')
        subprocess.run([
            chrome(), '--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
            '--virtual-time-budget=20000', f'--user-data-dir={Path(tmp) / "perfil"}', *argumentos, pagina.as_uri(),
        ], check=True, capture_output=True, timeout=600)


# ---------------------------------------------------------------- PDF

def tarjeta(p, cat_icono):
    foto = (f'<img src="{miniatura(p["imagenes"][0])}" alt="">' if p['imagenes']
            else f'<span class="sin-foto">{cat_icono}</span>')
    precio = (f'<span class="precio">{pesos(p["precio"])}</span>' if p.get('precio')
              else '<span class="precio consultar">Consultar precio</span>')
    ref = f' · {e(p["referencia"])}' if p.get('referencia') else ''
    regalo = (f'<span class="regalo"><i>{icono("mdi:gift")}</i>{e(p["obsequio"].replace("Obsequio: ", ""))}</span>'
              if p.get('obsequio') else '')
    return (f'<article class="producto"><div class="foto">{foto}</div>'
            f'<div class="texto"><span class="meta">{e(p["marca"])}{ref}</span>'
            f'<h3>{e(p["nombre"])}</h3>{precio}{regalo}</div></article>')


def html_pdf(tienda, categorias, productos):
    css = (RAIZ / 'scripts' / 'pdf.css').read_text(encoding='utf-8')
    wa = e(tienda['whatsapp'] + '?text=' + urllib.request.quote(f'Hola {tienda["asesora"].split()[0]}, vi el catálogo de {tienda["nombre"]} y quiero información.'))
    por_cat = {c['id']: [p for p in productos if p['categoria'] == c['id']] for c in categorias}
    cats = [c for c in categorias if por_cat[c['id']]]
    marcas = sorted({p['marca'] for p in productos})
    iconos = {c['id']: icono(c['icono']) for c in cats}
    wa_svg = icono('mdi:whatsapp')
    regalo_total = sum(1 for p in productos if p.get('obsequio'))

    # Portada: un collage con el producto más caro (con foto) de cada categoría.
    estrellas = []
    for c in cats:
        con_foto = [p for p in por_cat[c['id']] if p['imagenes'] and p.get('precio')]
        if con_foto:
            estrellas.append(max(con_foto, key=lambda p: p['precio']))
    collage = ''.join(f'<span class="burbuja b{i}"><img src="{miniatura(p["imagenes"][0])}" alt=""></span>' for i, p in enumerate(estrellas[:7]))

    indice = ''.join(
        f'<a class="indice-cat" href="#cat-{c["id"]}"><span class="indice-icono">{iconos[c["id"]]}</span>'
        f'<span class="indice-nombre">{e(c["nombre"])}</span><span class="indice-cuenta">{len(por_cat[c["id"]])} productos</span>'
        f'<span class="indice-marcas">{e(", ".join(sorted({p["marca"] for p in por_cat[c["id"]]})[:5]))}</span></a>'
        for c in cats)

    secciones = []
    for c in cats:
        lista = por_cat[c['id']]
        marcas_cat = sorted({p['marca'] for p in lista})
        desde = min((p['precio'] for p in lista if p.get('precio')), default=None)
        secciones.append(
            f'<section class="categoria" id="cat-{c["id"]}">'
            f'<header class="banda"><span class="banda-icono">{iconos[c["id"]]}</span>'
            f'<div><span class="banda-sobre">Categoría</span><h2>{e(c["nombre"])}</h2>'
            f'<span class="banda-datos">{len(lista)} productos · {len(marcas_cat)} marcas'
            f'{" · desde " + pesos(desde) if desde else ""}</span></div></header>'
            f'<div class="rejilla">{"".join(tarjeta(p, iconos[c["id"]]) for p in lista)}</div></section>')

    margen = (f'@page {{ @bottom-left {{ content: "AMEH ELECTRONICS"; }}'
              f' @bottom-center {{ content: "WhatsApp {tienda["telefono_visible"]} · {tienda["asesora"]}, asesora · precios de lista {tienda["vigencia"]}"; }} }}'
              f' @page portada {{ @bottom-left {{ content: none; }} @bottom-center {{ content: none; }} }}')
    destacados = ''.join(
        f'<div class="destacado"><img src="{miniatura(p["imagenes"][0])}" alt=""><div><span class="meta">{e(p["marca"])}</span>'
        f'<h3>{e(p["nombre"])}</h3><span class="precio">{pesos(p["precio"])}</span></div></div>' for p in estrellas[:6])

    return f'''<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Catálogo {e(tienda["nombre"])}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Outfit:wght@500;700;800;900&family=Poppins:wght@400;500;600;700&display=block">
<style>{css}{margen}</style></head><body>
<section class="portada">
  <div class="portada-fondo"></div>
  <div class="portada-collage">{collage}</div>
  <div class="portada-texto">
    <span class="logo"><span class="logo-rayo">{icono("mdi:lightning-bolt-circle")}</span>AMEH <b>ELECTRONICS</b></span>
    <h1>Catálogo de<br><em>electrodomésticos</em></h1>
    <p class="portada-sub">{e(tienda["eslogan"])}. Precios de lista vigentes en {e(tienda["vigencia"])}.</p>
    <div class="cifras"><span><b>{len(productos)}</b>productos</span><span><b>{len(marcas)}</b>marcas</span><span><b>{len(cats)}</b>categorías</span><span><b>{regalo_total}</b>con obsequio</span></div>
    <a class="portada-wa" href="{wa}"><span class="wa-icono">{wa_svg}</span><span><small>Tu asesora · {e(tienda["asesora"])}</small>{e(tienda["telefono_visible"])}</span></a>
  </div>
</section>
<section class="indice">
  <span class="sobre">Contenido</span><h2>Encuentra lo que buscas</h2>
  <div class="indice-rejilla">{indice}</div>
  <div class="pasos">
    <div><b>1</b><strong>Elige</strong><span>Anota la referencia del producto que te gustó.</span></div>
    <div><b>2</b><strong>Escríbenos</strong><span>{e(tienda["asesora"])} te atiende por WhatsApp al {e(tienda["telefono_visible"])}.</span></div>
    <div><b>3</b><strong>Recibe</strong><span>Te confirmamos disponibilidad, obsequios y formas de pago.</span></div>
  </div>
  <p class="marcas-lista"><b>Marcas:</b> {e(" · ".join(marcas))}</p>
  <span class="sobre">Destacados</span>
  <div class="destacados">{destacados}</div>
</section>
{"".join(secciones)}
<section class="contra">
  <div class="portada-fondo"></div>
  <div class="contra-texto">
    <span class="logo"><span class="logo-rayo">{icono("mdi:lightning-bolt-circle")}</span>AMEH <b>ELECTRONICS</b></span>
    <h2>¿Te gustó algo?<br>Hablemos.</h2>
    <a class="portada-wa grande" href="{wa}"><span class="wa-icono">{wa_svg}</span><span><small>{e(tienda["asesora"])} · asesora</small>{e(tienda["telefono_visible"])}</span></a>
    <p>Catálogo completo y actualizado en<br><a href="{e(tienda["url"])}">{e(tienda["url"].replace("https://", ""))}</a></p>
    <p class="legal">Precios de lista en pesos colombianos vigentes en {e(tienda["vigencia"])}, sujetos a cambio sin previo aviso y a disponibilidad. Imágenes de referencia.</p>
  </div>
</section>
</body></html>'''


def html_og(tienda, productos):
    css = (RAIZ / 'scripts' / 'pdf.css').read_text(encoding='utf-8')
    con_foto = sorted((p for p in productos if p['imagenes'] and p.get('precio')), key=lambda p: -p['precio'])
    vistos, fotos = set(), []
    for p in con_foto:
        if p['categoria'] not in vistos:
            vistos.add(p['categoria'])
            fotos.append(p)
    collage = ''.join(f'<span class="burbuja b{i}"><img src="{miniatura(p["imagenes"][0])}" alt=""></span>' for i, p in enumerate(fotos[:7]))
    return f'''<!doctype html><html lang="es"><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Outfit:wght@500;700;800;900&family=Poppins:wght@400;500;600;700&display=block">
<style>{css}</style></head><body class="og">
<section class="portada og-portada"><div class="portada-fondo"></div><div class="portada-collage">{collage}</div>
<div class="portada-texto"><span class="logo"><span class="logo-rayo">{icono("mdi:lightning-bolt-circle")}</span>AMEH <b>ELECTRONICS</b></span>
<h1>Catálogo de<br><em>electrodomésticos</em></h1>
<div class="cifras"><span><b>{len(productos)}</b>productos</span><span><b>{len({p["marca"] for p in productos})}</b>marcas</span></div>
<span class="portada-wa"><span class="wa-icono">{icono("mdi:whatsapp")}</span><span><small>{e(tienda["asesora"])}</small>{e(tienda["telefono_visible"])}</span></span></div></section></body></html>'''


def escribir_pdf(tienda, categorias, productos):
    import fitz  # PyMuPDF: compacta el PDF que imprime Chromium
    crudo = CACHE / 'crudo.pdf'
    CACHE.mkdir(parents=True, exist_ok=True)
    imprimir(html_pdf(tienda, categorias, productos), f'--print-to-pdf={crudo}', '--no-pdf-header-footer')
    doc = fitz.open(crudo)
    doc.set_metadata({'title': f'Catálogo {tienda["nombre"]} · {tienda["vigencia"]}', 'author': tienda['nombre'],
                      'subject': 'Catálogo de electrodomésticos', 'keywords': 'electrodomésticos, catálogo, precios'})
    doc.save(SALIDA_PDF, garbage=4, deflate=True, deflate_fonts=True, clean=True)
    print(f'{SALIDA_PDF.name}: {doc.page_count} páginas, {SALIDA_PDF.stat().st_size // 1024} KB (crudo {crudo.stat().st_size // 1024} KB)')


def escribir_og(tienda, productos):
    png = CACHE / 'og.png'
    imprimir(html_og(tienda, productos), f'--screenshot={png}', '--window-size=1200,630')
    Image.open(png).convert('RGB').save(SALIDA_OG, 'JPEG', quality=84, optimize=True, progressive=True)
    print(f'{SALIDA_OG.relative_to(RAIZ)}: {SALIDA_OG.stat().st_size // 1024} KB')


def escribir_favicons(tienda):
    """Ícono de la app (rayo de la marca sobre círculo delfín) en 512, 180 y 32 px."""
    rayo = icono('mdi:lightning-bolt')
    pagina = (f'<!doctype html><html><body style="margin:0;background:transparent"><div style="width:512px;height:512px;border-radius:50%;'
              f'background:radial-gradient(circle at 30% 25%, hsl(205 100% 64%), {tienda["color"]} 45%, hsl(214 80% 30%));display:grid;place-items:center">'
              f'<div style="width:300px;height:300px;color:#fff">{rayo}</div></div></body></html>')
    png = CACHE / 'icono.png'
    imprimir(pagina, f'--screenshot={png}', '--window-size=512,512', '--default-background-color=00000000')
    base = Image.open(png).convert('RGBA')
    for nombre, lado in (('icono-512.png', 512), ('apple-touch-icon.png', 180), ('favicon-32.png', 32)):
        base.resize((lado, lado), Image.LANCZOS).save(RAIZ / 'img' / nombre, optimize=True)
    print('img/: favicons')


def escribir_manifest(tienda):
    """favicon.ico (16/32/48), icono-192 y los maskable, derivados de img/icono-512.png, y manifest.webmanifest desde `tienda`."""
    base = Image.open(RAIZ / 'img' / 'icono-512.png').convert('RGBA')
    base.save(RAIZ / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
    base.resize((192, 192), Image.LANCZOS).save(RAIZ / 'img' / 'icono-192.png', optimize=True)
    for lado in (192, 512):
        # maskable: el ícono ocupa el 70 % central (zona segura) sobre el color de marca a sangre
        lienzo = Image.new('RGBA', (lado, lado), tienda['color'])
        interior = base.resize((int(lado * 0.7), int(lado * 0.7)), Image.LANCZOS)
        lienzo.alpha_composite(interior, ((lado - interior.width) // 2, (lado - interior.height) // 2))
        lienzo.convert('RGB').save(RAIZ / 'img' / f'icono-maskable-{lado}.png', optimize=True)
    manifiesto = {
        'name': f'{tienda["nombre"]} · {tienda["eslogan"]}', 'short_name': 'AMEH', 'lang': 'es-CO', 'start_url': './', 'scope': './',
        'display': 'standalone', 'theme_color': tienda['color'], 'background_color': '#0f1b2d',
        'icons': [
            {'src': 'img/icono-192.png', 'sizes': '192x192', 'type': 'image/png', 'purpose': 'any'},
            {'src': 'img/icono-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'any'},
            {'src': 'img/icono-maskable-192.png', 'sizes': '192x192', 'type': 'image/png', 'purpose': 'maskable'},
            {'src': 'img/icono-maskable-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'},
        ],
    }
    (RAIZ / 'manifest.webmanifest').write_text(json.dumps(manifiesto, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print('favicon.ico, íconos 192/maskable y manifest.webmanifest')


def miniaturas():
    """Variantes -160/-320/-640.webp de cada foto: las genera el kit (scripts/thumbs.sh, SHA pineado)."""
    subprocess.run(['bash', str(RAIZ / 'scripts' / 'thumbs.sh')], check=True)


def main():
    tienda, categorias, productos = leer()
    escribir_json(tienda, categorias, productos)
    publicar_iconos(categorias)
    if '--sin-pdf' not in sys.argv:
        escribir_pdf(tienda, categorias, productos)
        escribir_og(tienda, productos)
        escribir_favicons(tienda)
    escribir_manifest(tienda)
    if '--sin-thumbs' not in sys.argv:
        miniaturas()
    if '--sin-paginas' not in sys.argv:
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import paginas
        paginas.main(tienda['color'])
    if '--sin-prerender' not in sys.argv:
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import prerender
        prerender.main()


if __name__ == '__main__':
    main()
