"""Pruebas WHAT de scripts/paginas.py (sin red): GTIN-13, recortes, JSON-LD y sitemap estable."""
import json
import sys
import unittest
from pathlib import Path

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

    def test_estructura_y_sin_inventos(self):
        prod, migas = self.producto()
        self.assertEqual(prod['@type'], 'Product')
        self.assertEqual(prod['gtin13'], '4711474461698')
        self.assertEqual(prod['offers']['price'], '100000')
        self.assertEqual(prod['offers']['priceCurrency'], 'COP')
        texto = json.dumps(prod)
        self.assertNotIn('availability', texto)
        self.assertNotIn('aggregateRating', texto)
        self.assertNotIn('review', texto.lower())
        self.assertEqual([i['position'] for i in migas['itemListElement']], [1, 2, 3])

    def test_sin_precio_no_hay_oferta_y_gtin_invalido_se_omite(self):
        prod, _ = self.producto(precio=None, codigo='4711474461699')
        self.assertNotIn('offers', prod)
        self.assertNotIn('gtin13', prod)


class Sitemap(unittest.TestCase):
    def test_estable_entre_corridas(self):
        entradas = [('https://ejemplo.test/ameh/', '2026-12-22'), ('https://ejemplo.test/ameh/p/a.html', '2026-12-20')]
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

    def test_544_paginas_y_545_urls(self):
        datos = json.loads((RAIZ / 'data' / 'productos.json').read_text(encoding='utf-8'))
        self.assertEqual(len(list((RAIZ / 'p').glob('*.html'))), len(datos['productos']))
        self.assertEqual((RAIZ / 'sitemap.xml').read_text(encoding='utf-8').count('<loc>'), len(datos['productos']) + 1)
        for f in (RAIZ / 'p').glob('*.html'):
            self.assertLess(f.stat().st_size, 6 * 1024, f.name)
        for f in (RAIZ / 'img' / 'og').glob('*.jpg'):
            self.assertLessEqual(f.stat().st_size, 70 * 1024, f.name)


if __name__ == '__main__':
    unittest.main()
