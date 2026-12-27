"""Pruebas WHAT de scripts/paginas.py (sin red): GTIN-13, recortes, JSON-LD, sitemap y fichas estáticas.

La ficha se publica en DOS rutas con la MISMA ficha y los mismos metadatos: /p/<id>/ (URL canónica)
y /p/<id>.html (la vieja). Sin JavaScript la ficha está completa; `av-spa-redirect` pasa a las personas a la tienda.
"""
import json
import re
import sys
import unittest
from pathlib import Path

from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / 'scripts'))
import paginas  # noqa: E402

TIENDA = {'tienda': {'nombre': 'AMEH Electronics', 'url': 'https://ejemplo.test/ameh/'}, 'contacto': {'asesora': 'Ana Hernández'}}
CAT = {'id': 'audio', 'nombre': 'Audio'}


class Gtin(unittest.TestCase):
    def test_validos_e_invalidos(self):
        self.assertTrue(paginas.gtin13_valido('4711474461698'))
        self.assertFalse(paginas.gtin13_valido('4711474461699'))   # dígito de control malo
        self.assertFalse(paginas.gtin13_valido('471147446169'))    # 12 dígitos
        self.assertFalse(paginas.gtin13_valido('47114744616AB'))
        self.assertFalse(paginas.gtin13_valido(None))


class Recortes(unittest.TestCase):
    def test_titulo_a_60(self):
        p = {'nombre': 'Refrigerador no frost con dispensador de agua y tecnología inverter de ahorro', 'marca': 'Haceb'}
        t = paginas.titulo_producto(p)
        self.assertLessEqual(len(t), 60)
        self.assertTrue(t.endswith('— Haceb | AMEH Electronics'))

    def test_titulo_corto_no_se_toca(self):
        self.assertEqual(paginas.titulo_producto({'nombre': 'Licuadora', 'marca': 'Oster'}), 'Licuadora — Oster | AMEH Electronics')

    def test_descripcion_a_155(self):
        p = {'nombre': 'X', 'marca': 'M', 'resumen': 'palabra ' * 60, 'precio': 1500000, 'obsequio': 'Licuadora'}
        self.assertLessEqual(len(paginas.descripcion_producto(p, TIENDA)), 155)


class JsonLd(unittest.TestCase):
    def producto(self, **extra):
        p = {'id': 'a-1', 'nombre': 'Parlante', 'marca': 'Sony', 'categoria': 'audio', 'referencia': 'S1', 'codigo': '4711474461698', 'precio': 100000}
        p.update(extra)
        return paginas.json_ld_producto(p, TIENDA, CAT, TIENDA['tienda']['url'], 'https://ejemplo.test/ameh/img/og/a-1.jpg')

    def test_estructura_y_oferta(self):
        prod, migas = self.producto()
        self.assertEqual(prod['@type'], 'Product')
        self.assertEqual(prod['gtin13'], '4711474461698')
        self.assertEqual(prod['brand']['name'], 'Sony')
        self.assertEqual(prod['sku'], 'S1')
        self.assertEqual(prod['offers']['price'], '100000')
        self.assertEqual(prod['offers']['priceCurrency'], 'COP')
        self.assertEqual(prod['offers']['availability'], 'https://schema.org/InStock')
        self.assertEqual(prod['offers']['url'], 'https://ejemplo.test/ameh/p/a-1/')
        texto = json.dumps(prod)
        self.assertNotIn('aggregateRating', texto)
        self.assertNotIn('review', texto.lower())
        self.assertEqual([i['position'] for i in migas['itemListElement']], [1, 2, 3])

    def test_sin_precio_no_hay_oferta_y_gtin_invalido_se_omite(self):
        prod, _ = self.producto(precio=None, codigo='4711474461699')
        self.assertNotIn('offers', prod)
        self.assertNotIn('gtin13', prod)


class Whatsapp(unittest.TestCase):
    def test_el_texto_termina_en_la_url_canonica(self):
        p = {'id': 'a-1', 'nombre': 'Parlante', 'marca': 'Sony', 'referencia': 'S1', 'precio': 100000}
        texto = paginas.texto_whatsapp(p, TIENDA)
        self.assertTrue(texto.endswith('https://ejemplo.test/ameh/p/a-1/'))
        self.assertIn('Hola Ana', texto)
        self.assertIn('(ref. S1)', texto)
        self.assertIn('$100.000', texto)

    def test_la_referencia_no_se_repite(self):
        p = {'id': 'a-1', 'nombre': 'Parlante S1', 'marca': 'Sony', 'referencia': 'S1', 'precio': 100000}
        self.assertNotIn('(ref.', paginas.texto_whatsapp(p, TIENDA))


class Sitemap(unittest.TestCase):
    def test_estable_entre_corridas(self):
        entradas = [('https://ejemplo.test/ameh/', '2026-12-22'), ('https://ejemplo.test/ameh/p/a/', '2026-12-20')]
        self.assertEqual(paginas.sitemap_xml('x', entradas), paginas.sitemap_xml('x', list(entradas)))
        self.assertEqual(paginas.sitemap_xml('x', entradas).count('<loc>'), 2)

    def test_lastmod_solo_cambia_si_cambia_el_producto(self):
        tmp = Path(__file__).parent / '_lastmod_tmp.json'
        original = paginas.LASTMOD
        paginas.LASTMOD = tmp
        try:
            ps = [{'id': 'a', 'nombre': 'A'}, {'id': 'b', 'nombre': 'B'}]
            uno = paginas.actualizar_lastmod(ps, '2026-01-01')
            dos = paginas.actualizar_lastmod(ps, '2026-02-02')
            self.assertEqual(uno, dos)
            ps[0]['nombre'] = 'A2'
            tres = paginas.actualizar_lastmod(ps, '2026-03-03')
            self.assertEqual(tres['a']['fecha'], '2026-03-03')
            self.assertEqual(tres['b']['fecha'], '2026-01-01')
        finally:
            paginas.LASTMOD = original
            tmp.unlink(missing_ok=True)


class Publicado(unittest.TestCase):
    """Las páginas ya generadas cumplen los criterios del plan."""

    @classmethod
    def setUpClass(cls):
        cls.datos = json.loads((RAIZ / 'data' / 'productos.json').read_text(encoding='utf-8'))
        cls.productos = cls.datos['productos']

    def meta(self, html, atributo, valor):
        return (re.search(rf'<meta {atributo}="{valor}" content="([^"]*)"', html) or [None, None])[1]

    def test_cada_producto_tiene_sus_dos_fichas(self):
        for p in self.productos:
            self.assertTrue((RAIZ / 'p' / p['id'] / 'index.html').exists(), p['id'])
            self.assertTrue((RAIZ / 'p' / f"{p['id']}.html").exists(), p['id'])

    def test_la_ficha_tiene_todos_los_metadatos(self):
        sitio = self.datos['tienda']['url']
        for p in self.productos:
            html = (RAIZ / 'p' / p['id'] / 'index.html').read_text(encoding='utf-8')
            titulo = (re.search(r'<title>([^<]*)</title>', html) or [None, ''])[1]
            self.assertTrue(titulo, p['id'])
            legible = titulo.replace('&quot;', '"').replace('&amp;', '&').replace('&lt;', '<').replace('&gt;', '>')
            self.assertLessEqual(len(legible), 60, p['id'])
            self.assertIsNotNone(self.meta(html, 'name', 'description'), p['id'])
            canonical = (re.search(r'<link rel="canonical" href="([^"]*)"', html) or [None, None])[1]
            self.assertEqual(canonical, f'{sitio}p/{p["id"]}/', p['id'])
            self.assertEqual(self.meta(html, 'property', 'og:url'), canonical, p['id'])
            self.assertEqual(self.meta(html, 'property', 'og:type'), 'product', p['id'])
            self.assertIsNotNone(self.meta(html, 'property', 'og:title'), p['id'])
            self.assertIsNotNone(self.meta(html, 'property', 'og:description'), p['id'])
            self.assertTrue(self.meta(html, 'property', 'og:image').startswith(sitio), p['id'])
            self.assertEqual(self.meta(html, 'property', 'og:image:secure_url'), self.meta(html, 'property', 'og:image'), p['id'])
            self.assertEqual(self.meta(html, 'property', 'og:image:width'), '1200', p['id'])
            self.assertEqual(self.meta(html, 'property', 'og:image:height'), '630', p['id'])
            self.assertEqual(self.meta(html, 'property', 'og:image:type'), 'image/jpeg', p['id'])
            self.assertIsNotNone(self.meta(html, 'property', 'og:image:alt'), p['id'])
            self.assertEqual(self.meta(html, 'name', 'twitter:card'), 'summary_large_image', p['id'])
            self.assertIsNotNone(self.meta(html, 'name', 'twitter:title'), p['id'])
            self.assertIsNotNone(self.meta(html, 'name', 'twitter:description'), p['id'])
            self.assertIsNotNone(self.meta(html, 'name', 'twitter:image'), p['id'])

    def test_el_json_ld_es_valido_y_describe_el_producto(self):
        for p in self.productos[:40]:
            html = (RAIZ / 'p' / p['id'] / 'index.html').read_text(encoding='utf-8')
            crudo = (re.search(r'<script type="application/ld\+json">([\s\S]*?)</script>', html) or [None, None])[1]
            self.assertIsNotNone(crudo, p['id'])
            datos = json.loads(crudo.replace('<\\/', '</'))
            producto = next(x for x in datos if x['@type'] == 'Product')
            self.assertEqual(producto['name'], p['nombre'], p['id'])
            self.assertEqual(producto['url'], f'{self.datos["tienda"]["url"]}p/{p["id"]}/', p['id'])
            self.assertTrue(producto['image'][0].startswith('http'), p['id'])
            if p.get('precio') is not None:
                self.assertEqual(producto['offers']['price'], str(int(p['precio'])), p['id'])
                self.assertEqual(producto['offers']['priceCurrency'], 'COP', p['id'])
                self.assertIn('availability', producto['offers'], p['id'])

    def test_la_ficha_no_navega_sola(self):
        for p in self.productos[:40]:
            for ruta in (RAIZ / 'p' / p['id'] / 'index.html', RAIZ / 'p' / f"{p['id']}.html"):
                html = ruta.read_text(encoding='utf-8')
                self.assertNotIn('location.replace', html, ruta.name)
                self.assertEqual(html.count('</av-spa-redirect>'), 1, ruta.name)
                self.assertNotIn('http-equiv="refresh"', html, ruta.name)

    def test_la_ficha_marca_que_la_app_ya_listo(self):
        """`data-listo`: sin él, la pantalla de carga del CSS tapa la ficha y bloquea los clics."""
        for p in self.productos[:40]:
            html = (RAIZ / 'p' / p['id'] / 'index.html').read_text(encoding='utf-8')
            self.assertIn('data-listo', html, p['id'])

    def test_la_ficha_tiene_el_contenido_completo(self):
        for p in self.productos[:40]:
            html = (RAIZ / 'p' / p['id'] / 'index.html').read_text(encoding='utf-8')
            self.assertIn('class="ficha-nombre"', html, p['id'])
            self.assertIn('class="ficha-precio', html, p['id'])
            self.assertIn('class="ficha-tecnica"', html, p['id'])
            self.assertIn('class="ficha-wa"', html, p['id'])
            self.assertIn('class="ficha-tienda"', html, p['id'])
            self.assertIn('class="ficha-categoria"', html, p['id'])
            self.assertIn(f'{p["nombre"]}', html, p['id'])

    def test_el_html_viejo_es_la_misma_ficha(self):
        """p/<id>.html y p/<id>/index.html: la misma ficha; solo cambia el prefijo relativo."""
        for p in self.productos[:40]:
            carpeta = (RAIZ / 'p' / p['id'] / 'index.html').read_text(encoding='utf-8')
            plano = (RAIZ / 'p' / f"{p['id']}.html").read_text(encoding='utf-8')
            self.assertEqual(carpeta.replace('../../', '../'), plano, p['id'])

    def test_el_sitemap_lista_las_fichas_nuevas(self):
        mapa = (RAIZ / 'sitemap.xml').read_text(encoding='utf-8')
        self.assertEqual(mapa.count('<loc>'), len(self.productos) + 1)
        for p in self.productos[:40]:
            self.assertIn(f'<loc>{self.datos["tienda"]["url"]}p/{p["id"]}/</loc>', mapa, p['id'])

    def test_las_og_son_jpg_de_1200x630_y_pesan_menos_de_300_kb(self):
        for p in self.productos:
            if not (p.get('imagenes') or [None])[0]:
                continue
            ruta = RAIZ / 'img' / 'og' / f"{p['id']}.jpg"
            self.assertTrue(ruta.exists(), p['id'])
            with Image.open(ruta) as imagen:
                self.assertEqual(imagen.size, (1200, 630), p['id'])
                self.assertEqual(imagen.format, 'JPEG', p['id'])
            self.assertLess(ruta.stat().st_size, 300 * 1024, p['id'])


if __name__ == '__main__':
    unittest.main()
