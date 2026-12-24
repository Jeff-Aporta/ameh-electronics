"""Pruebas WHAT del rendimiento: miniaturas del kit, precargas del index y el banner pre-renderizado."""
import json
import re
import unittest
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
ANCHOS = (160, 320, 640)


class Miniaturas(unittest.TestCase):
    """Cada foto tiene sus variantes -160/-320/-640.webp (las genera scripts/thumbs.sh)."""

    @classmethod
    def setUpClass(cls):
        cls.datos = json.loads((RAIZ / 'data' / 'productos.json').read_text(encoding='utf-8'))
        cls.fotos = sorted({f for p in cls.datos['productos'] for f in (p.get('imagenes') or [])})

    def test_hay_fotos_que_cubrir(self):
        self.assertGreater(len(self.fotos), 100)

    def test_toda_foto_tiene_sus_variantes(self):
        faltan = []
        for foto in self.fotos:
            base = Path(foto)
            for ancho in ANCHOS:
                variante = base.with_name(f'{base.stem}-{ancho}.webp')
                if not (RAIZ / variante).exists():
                    faltan.append(str(variante))
        self.assertEqual(faltan[:10], [], f'faltan {len(faltan)} miniaturas')

    def test_el_script_pinea_el_kit_por_sha(self):
        script = (RAIZ / 'scripts' / 'thumbs.sh').read_text(encoding='utf-8')
        self.assertRegex(script, r"SHA_KIT_THUMBS='[0-9a-f]{40}'")
        self.assertIn('agents/scripts/rendimiento/thumbs.ts', script)


class Index(unittest.TestCase):
    """El index precarga lo crítico y no bloquea el pintado con las fuentes."""

    @classmethod
    def setUpClass(cls):
        cls.html = (RAIZ / 'index.html').read_text(encoding='utf-8')

    def test_las_fuentes_no_bloquean(self):
        self.assertIn('rel="preload"', self.html)
        self.assertIn('as="style"', self.html)
        self.assertIn("this.rel='stylesheet'", self.html)
        self.assertIn('<noscript><link rel="stylesheet" href="https://fonts.googleapis.com', self.html)

    def test_preconnect_al_cdn_del_kit(self):
        self.assertIn('<link rel="preconnect" href="https://cdn.jsdelivr.net"', self.html)

    def test_el_catalogo_se_precarga(self):
        self.assertIn('<link rel="preload" href="data/productos.json" as="fetch" crossorigin />', self.html)

    def test_los_modulos_de_la_app_se_precargan(self):
        for modulo in ('js/app.js', 'js/componentes.js', 'js/dom.js', 'js/ruta.js', 'js/datos.js'):
            self.assertIn(f'<link rel="modulepreload" href="{modulo}" />', self.html, modulo)

    def test_el_banner_esta_prerenderizado(self):
        bloque = self.html.split('<!-- pre:inicio -->')[1].split('<!-- /pre:inicio -->')[0]
        self.assertIn('class="banners"', bloque)
        self.assertIn('class="banner-titulo"', bloque)
        self.assertIn('class="banner-cta"', bloque)
        self.assertIn('fetchpriority="high"', bloque)
        self.assertIn('srcset=', bloque)


class Codigo(unittest.TestCase):
    """El código de la app: srcset por uso, carga diferida y sin `no-cache` en los datos."""

    def test_las_fotos_llevan_srcset_y_sizes(self):
        codigo = (RAIZ / 'js' / 'componentes.js').read_text(encoding='utf-8')
        self.assertIn('srcset: srcsetOf(src)', codigo)
        self.assertIn("(max-width: 600px) 45vw, 200px", codigo)
        self.assertIn("(max-width: 900px) 100vw, 600px", codigo)
        self.assertIn("sizes: '14rem'", codigo)

    def test_el_feed_pinta_por_trozos(self):
        codigo = (RAIZ / 'js' / 'componentes.js').read_text(encoding='utf-8')
        self.assertIn('porTrozos(', codigo)

    def test_los_datos_no_forzan_revalidacion(self):
        codigo = (RAIZ / 'js' / 'datos.js').read_text(encoding='utf-8')
        sin_comentarios = '\n'.join(line for line in codigo.splitlines() if not line.strip().startswith('//'))
        self.assertNotIn("cache: 'no-cache'", sin_comentarios)
        self.assertIn('fetch(url)', sin_comentarios)

    def test_los_efectos_se_difieren(self):
        codigo = (RAIZ / 'js' / 'app.js').read_text(encoding='utf-8')
        self.assertIn('enReposo(', codigo)
        self.assertIn('trasPrimerPintado()', codigo)


if __name__ == '__main__':
    unittest.main()
