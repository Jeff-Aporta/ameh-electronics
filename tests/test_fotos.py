"""Pruebas de scripts/fotos.py: normalización, coincidencia, calidad y formato.

No usan red: los fixtures HTML/JSON viven en tests/fixtures/fotos/ y el
cliente HTTP se sustituye por uno falso que devuelve el fixture pedido.
"""
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / 'scripts'))

import fotos  # noqa: E402

FIXTURES = Path(__file__).resolve().parent / 'fixtures' / 'fotos'


class ClienteFalso:
    """Cliente HTTP falso: sirve fixtures por URL y no toca la red."""

    def __init__(self, respuestas):
        self.respuestas = respuestas
        self.pedidas = []
        self.vetados = set()

    def get(self, url):
        self.pedidas.append(url)
        if url in self.respuestas:
            return 200, self.respuestas[url]
        return 404, b''


def fixture(nombre):
    return (FIXTURES / nombre).read_bytes()


def imagen_bytes(ancho, alto, color=(255, 255, 255)):
    buffer = io.BytesIO()
    Image.new('RGB', (ancho, alto), color).save(buffer, format='JPEG')
    return buffer.getvalue()


class Normalizacion(unittest.TestCase):
    def test_referencia_solo_alfanumericos_en_mayusculas(self):
        self.assertEqual(fotos.normaliza_ref('43lb6500psb.awc'), '43LB6500PSBAWC')
        self.assertEqual(fotos.normaliza_ref('UN50U8500'), 'UN50U8500')
        self.assertEqual(fotos.normaliza_ref(None), '')

    def test_ean_solo_digitos_y_trece(self):
        self.assertEqual(fotos.normaliza_ean('8806097661498'), '8806097661498')
        self.assertEqual(fotos.normaliza_ean('880-6097-661-498'), '8806097661498')
        self.assertEqual(fotos.normaliza_ean('08806097661498'), '8806097661498')
        self.assertEqual(fotos.normaliza_ean(''), '')

    def test_variantes_de_referencia(self):
        self.assertIn('43LB6500PSB', fotos.variantes_referencia('43LB6500PSB.AWC'))
        self.assertIn('UN58U8500HKX', fotos.variantes_referencia('F-UN58U8500HKX + BARRA'))


class Coincidencia(unittest.TestCase):
    def producto(self, referencia='UN43U8500', codigo='8806097661498'):
        return {
            'id': 'tv-1',
            'referencia': referencia,
            'codigo': codigo,
            'marca': 'Samsung',
            'nombre': 'Televisor LED Samsung 43" 4K UN43U8500',
        }

    def candidato(self, titulo='', sku='', ean=''):
        return fotos.Candidato(pagina='https://tienda.example/p/1', url_imagen='https://tienda.example/i.jpg',
                               titulo=titulo, sku=sku, ean=ean)

    def test_acepta_el_modelo_correcto(self):
        ok, modo = fotos.valida_coincidencia(
            self.producto(), self.candidato(titulo='Smart TV Crystal UHD 4K 43" UN43U8500'))
        self.assertTrue(ok)
        self.assertEqual(modo, 'referencia')

    def test_rechaza_el_modelo_vecino(self):
        ok, modo = fotos.valida_coincidencia(
            self.producto(), self.candidato(titulo='Smart TV Crystal UHD 4K 50" UN50U8500'))
        self.assertFalse(ok)
        self.assertEqual(modo, '')

    def test_rechaza_el_modelo_vecino_por_ean(self):
        ok, _ = fotos.valida_coincidencia(
            self.producto(), self.candidato(titulo='Smart TV 50" UN50U8500', ean='8806097954743'))
        self.assertFalse(ok)

    def test_coincide_por_ean(self):
        ok, modo = fotos.valida_coincidencia(
            self.producto(referencia=None, codigo='8806097661498'),
            self.candidato(titulo='Celular Galaxy A07 128GB', ean='8806097661498'))
        self.assertTrue(ok)
        self.assertEqual(modo, 'ean')

    def test_no_confunde_vecinos_por_nombre_generico(self):
        producto = {
            'id': 'silla-1', 'referencia': None, 'codigo': '111', 'marca': 'Rimax',
            'nombre': 'Silla Rimax oficina ergonomica 60x60',
        }
        ok, _ = fotos.valida_coincidencia(
            producto, fotos.Candidato(pagina='https://x.example/p', url_imagen='i.jpg',
                                      titulo='Silla Rimax oficina ergonomica 60x60'))
        self.assertTrue(ok)


class Calidad(unittest.TestCase):
    def test_rechaza_300x300(self):
        ok, motivo = fotos.valida_calidad(300, 300)
        self.assertFalse(ok)
        self.assertEqual(motivo, 'imagen_baja_calidad')

    def test_acepta_800x800(self):
        ok, motivo = fotos.valida_calidad(800, 800)
        self.assertTrue(ok)
        self.assertEqual(motivo, 'ok')

    def test_rechaza_banner(self):
        ok, motivo = fotos.valida_calidad(1600, 300)
        self.assertFalse(ok)
        self.assertEqual(motivo, 'imagen_banner')

    def test_conversion_a_webp_900_y_fondo_blanco(self):
        buffer = io.BytesIO()
        Image.new('RGBA', (1200, 800), (255, 0, 0, 0)).save(buffer, format='PNG')
        with tempfile.TemporaryDirectory() as tmp:
            destino = Path(tmp) / 'img' / 'x-1.webp'
            original = fotos.convierte_webp(buffer.getvalue(), str(destino))
            self.assertEqual(original, (1200, 800))
            with Image.open(destino) as convertida:
                self.assertEqual(convertida.format, 'WEBP')
                self.assertEqual(convertida.mode, 'RGB')
                self.assertEqual(convertida.size, (900, 600))
                self.assertEqual(convertida.getpixel((5, 5)), (255, 255, 255))


class AdaptadoresSinRed(unittest.TestCase):
    def test_jsonld_de_producto_samsung(self):
        html = fixture('samsung-producto.html').decode('utf-8')
        producto = fotos.jsonld_producto(html)
        self.assertIsNotNone(producto)
        self.assertEqual(producto['sku'], 'UN50U8500HKXZL')
        self.assertIn('un50u8500hkxzl', fotos.imagen_samsung_grande(producto['image']))

    def test_samsung_elige_la_imagen_grande_y_no_la_miniatura(self):
        html = fixture('samsung-producto.html').decode('utf-8')
        fuente = fotos.FuenteSamsung()
        imagen = fuente._imagen_principal(html, fotos.jsonld_producto(html))
        self.assertIn('551448364', imagen)
        self.assertNotIn('-thumb-', imagen)

    def test_adapter_vtex_devuelve_imagen_grande_y_ean(self):
        cliente = ClienteFalso({
            'https://www.olimpica.com/api/catalog_system/pub/products/search?ft=UN50U8500HKXZL&_from=0&_to=19':
                fixture('vtex-productos.json'),
        })
        fuente = fotos.FuenteVtex()
        fuente.nombre = 'vtex-olimpica.com'
        fuente.dominios = ('olimpica.com',)
        fuente.BASE = 'https://www.olimpica.com'
        producto = {'id': 'tv-1', 'referencia': 'UN50U8500HKXZL', 'codigo': '8806097954743',
                    'marca': 'Samsung', 'nombre': 'Televisor Samsung 50 UN50U8500HKXZL'}
        candidatos = fuente.buscar(producto, cliente)
        self.assertTrue(candidatos)
        self.assertIn('-1000-1000', candidatos[0].url_imagen)
        ok, modo = fotos.valida_coincidencia(producto, candidatos[0])
        self.assertTrue(ok)
        self.assertEqual(modo, 'referencia')

    def test_cada_marca_prueba_primero_su_fuente_oficial(self):
        for marca, oficial in (('LG', 'lg'), ('Samsung', 'samsung'), ('Rimax', 'rimax'), ('Haceb', 'vtex-haceb.com')):
            self.assertEqual(fotos.fuentes_para_marca(marca)[0], oficial, marca)

    def test_adapter_lg_trae_la_foto_del_modelo_y_no_la_de_un_vecino_ni_un_banner(self):
        base = 'https://www.lg.com/co/televisores/4k-uhd/'
        cliente = ClienteFalso({
            'https://www.lg.com/co/sitemap.xml': fixture('lg-sitemap.xml'),
            base + '50nu855bpsa/': fixture('lg-producto.html'),
        })
        producto = {'id': 'lg-1', 'referencia': '50NU855BPSA.AWC', 'codigo': None, 'marca': 'LG', 'nombre': 'Televisor 50'}
        candidatos = fotos.FuenteLg().buscar(producto, cliente)
        self.assertNotIn(base + '43nu855bpsa/', cliente.pedidas)
        dam = 'https://www.lg.com/content/dam/channel/wcms/co/tv/50nu855bpsa/'
        self.assertEqual([c.url_imagen for c in candidatos], [
            dam + 'gallery/50NU855BPSA-DZ-01%20frente-2010x1334.jpg',
            dam + 'feature/50NU855BPSA-mando-1000x800.jpg',
        ])
        self.assertEqual(fotos.valida_coincidencia(producto, candidatos[0]), (True, 'referencia'))

    def test_adapter_sitemap_tienda_encuentra_por_ean(self):
        cliente = ClienteFalso({
            'https://www.alkosto.com/sitemap-productos.xml': fixture('alkosto-sitemap.xml'),
        })
        fuente = fotos.FuenteSitemapTienda()
        fuente.nombre = 'alkosto'
        fuente.dominios = ('alkosto.com',)
        fuente.URL_SITEMAP = 'https://www.alkosto.com/sitemap-productos.xml'
        producto = {'id': 'cel-1', 'referencia': 'GALAXY A07 128GB NG', 'codigo': '8806097661498',
                    'marca': 'Samsung', 'nombre': 'Galaxy A07 128GB negro'}
        candidatos = fuente.buscar(producto, cliente)
        self.assertTrue(candidatos)
        ok, modo = fotos.valida_coincidencia(producto, candidatos[0])
        self.assertTrue(ok)
        self.assertEqual(modo, 'ean')

    def test_adapter_jlc_lee_el_fixture_woo(self):
        cliente = ClienteFalso({
            'https://jlc-electronics.com/wp-json/wc/store/v1/products?search=C25804':
                fixture('jlc-productos.json'),
        })
        fuente = fotos.FuenteJlc()
        producto = {'id': 'jlc-1', 'referencia': 'C25804', 'codigo': None,
                    'marca': 'JLC', 'nombre': 'Resistor SMD 0805 10kΩ'}
        candidatos = fuente.buscar(producto, cliente)
        self.assertTrue(candidatos)
        ok, modo = fotos.valida_coincidencia(producto, candidatos[0])
        self.assertTrue(ok)
        self.assertEqual(modo, 'referencia')


class FormatoDeSalida(unittest.TestCase):
    IMAGEN_VTEX = fotos.imagen_vtex_grande(
        json.loads(fixture('vtex-productos.json').decode('utf-8'))[0]['items'][0]['images'][0]['imageUrl'])

    def prueba(self, salida):
        """Corre el proceso completo con un cliente falso y escribe los JSON."""
        cliente = ClienteFalso({
            'https://www.olimpica.com/api/catalog_system/pub/products/search?ft=UN50U8500HKXZL&_from=0&_to=19':
                fixture('vtex-productos.json'),
            self.IMAGEN_VTEX: imagen_bytes(1400, 1400),
        })
        fuente = fotos.FuenteVtex()
        fuente.nombre = 'vtex-olimpica.com'
        fuente.dominios = ('olimpica.com',)
        fuente.BASE = 'https://www.olimpica.com'
        productos = [
            {'id': 'tv-1', 'referencia': 'UN50U8500HKXZL', 'codigo': '8806097954743',
             'marca': 'Samsung', 'nombre': 'Televisor Samsung 50 UN50U8500HKXZL'},
            {'id': 'sin-foto-1', 'referencia': 'ZZZ9999', 'codigo': '0000000000000',
             'marca': 'Marca Desconocida', 'nombre': 'Producto sin foto ZZZ9999'},
        ]
        manifiesto = []
        faltantes = []
        for producto in productos:
            entrada, falta = fotos.procesa_producto(producto, [fuente], cliente, salida)
            if entrada:
                manifiesto.append(entrada)
            else:
                faltantes.append(falta)
        fotos.escribe_json(str(Path(salida) / 'manifiesto.json'), manifiesto)
        fotos.escribe_json(str(Path(salida) / 'faltantes.json'), faltantes)
        return manifiesto, faltantes

    def test_manifiesto_y_faltantes(self):
        with tempfile.TemporaryDirectory() as tmp:
            manifiesto, faltantes = self.prueba(tmp)
            leido_manifiesto = json.loads((Path(tmp) / 'manifiesto.json').read_text(encoding='utf-8'))
            leido_faltantes = json.loads((Path(tmp) / 'faltantes.json').read_text(encoding='utf-8'))

        self.assertEqual(len(leido_manifiesto), 1)
        entrada = leido_manifiesto[0]
        self.assertEqual(entrada['id'], 'tv-1')
        self.assertEqual(entrada['coincidencia'], 'referencia')
        self.assertEqual(entrada['fuente'], 'olimpica.com')
        self.assertEqual(len(entrada['imagenes']), 1)
        imagen = entrada['imagenes'][0]
        self.assertEqual(sorted(imagen), ['alto_original', 'ancho_original', 'archivo', 'pagina', 'url_imagen'])
        self.assertEqual(imagen['archivo'], 'img/tv-1-1.webp')
        self.assertEqual(imagen['ancho_original'], 1400)

        self.assertEqual(len(leido_faltantes), 1)
        falta = leido_faltantes[0]
        self.assertEqual(falta['id'], 'sin-foto-1')
        self.assertEqual(sorted(falta), ['id', 'motivo', 'probadas'])
        self.assertIsInstance(falta['probadas'], list)

    def test_el_webp_generado_es_valido(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.prueba(tmp)
            destino = Path(tmp) / 'img' / 'tv-1-1.webp'
            self.assertTrue(destino.exists())
            with Image.open(destino) as imagen:
                self.assertEqual(imagen.format, 'WEBP')
                self.assertEqual(imagen.size, (900, 900))


class Reanudable(unittest.TestCase):
    def test_el_manifiesto_existente_se_respeta(self):
        with tempfile.TemporaryDirectory() as tmp:
            salida = Path(tmp)
            manifiesto = [{'id': 'tv-1', 'coincidencia': 'ean', 'fuente': 'olimpica.com', 'imagenes': []}]
            (salida / 'manifiesto.json').write_text(json.dumps(manifiesto), encoding='utf-8')
            productos = [
                {'id': 'tv-1', 'referencia': 'UN50U8500HKXZL', 'codigo': '8806097954743', 'marca': 'Samsung'},
                {'id': 'otro-1', 'referencia': 'ZZZ9999', 'codigo': '0000000000000', 'marca': 'Marca'},
            ]
            cliente = ClienteFalso({
                'https://www.olimpica.com/api/catalog_system/pub/products/search?ft=UN50U8500HKXZL&_from=0&_to=19':
                    fixture('vtex-productos.json'),
            })
            manifiesto, faltantes = fotos.procesa_lote(
                productos, str(salida), cliente, manifiesto, [], {'olimpica.com'})
            leido = json.loads((salida / 'manifiesto.json').read_text(encoding='utf-8'))
        ids = [entrada['id'] for entrada in leido]
        self.assertIn('tv-1', ids)
        self.assertNotIn('otro-1', ids)
        self.assertEqual([f['id'] for f in faltantes], ['otro-1'])


if __name__ == '__main__':
    unittest.main()
