"""Pruebas de scripts/relacionados.py con un codificador falso (sin red ni torch)."""
import json
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / 'scripts'))

import relacionados as rel  # noqa: E402


def prod(pid, vec_texto, categoria='cocina', marca='x', precio=100):
    return {'id': pid, 'texto': vec_texto, 'categoria': categoria, 'marca': marca, 'precio': precio}


def codificador_falso(vectores):
    """Devuelve el vector asignado a cada texto y cuenta las llamadas recibidas."""
    llamadas = []

    def codificar(textos):
        llamadas.append(list(textos))
        return np.array([vectores[t] for t in textos], dtype=np.float32)
    codificar.llamadas = llamadas
    return codificar


class OrdenYCobertura(unittest.TestCase):
    def setUp(self):
        self.vectores = {
            'p0': [1.0, 0.0],
            'a': [0.9, 0.436],   # coseno ~0.90
            'b': [0.8, 0.6],     # coseno 0.80, misma categoría: 0.88
            'c': [0.0, 1.0],     # coseno 0.0
        }
        self.productos = [
            prod('p0', 'p0', categoria='cocina'),
            prod('a', 'a', categoria='hogar'),
            prod('b', 'b', categoria='cocina'),
            prod('c', 'c', categoria='hogar'),
        ]

    def test_orden_descendente_sin_el_propio_producto(self):
        r = rel.calcular(self.productos, codificador_falso(self.vectores))
        self.assertEqual(r['p0'], ['a', 'b', 'c'])
        self.assertNotIn('p0', r['p0'])

    def test_cobertura_completa_sin_repetidos(self):
        r = rel.calcular(self.productos, codificador_falso(self.vectores))
        ids = [p['id'] for p in self.productos]
        for pid in ids:
            self.assertEqual(sorted(r[pid]), sorted(i for i in ids if i != pid))
            self.assertEqual(len(r[pid]), len(set(r[pid])))

    def test_bono_de_marca(self):
        vectores = {'p': [1.0, 0.0], 'x': [0.9, 0.436], 'y': [0.9, 0.436]}
        productos = [prod('p', 'p', marca='ameh'), prod('x', 'x', marca='otra'), prod('y', 'y', marca='ameh')]
        r = rel.calcular(productos, codificador_falso(vectores))
        self.assertEqual(r['p'][0], 'y')

    def test_desempate_por_diferencia_de_precio(self):
        vectores = {'p': [1.0, 0.0], 'x': [0.5, 0.866], 'y': [0.5, 0.866]}
        productos = [prod('p', 'p', precio=100), prod('x', 'x', precio=50), prod('y', 'y', precio=95)]
        r = rel.calcular(productos, codificador_falso(vectores))
        self.assertEqual(r['p'], ['y', 'x'])

    def test_estable_entre_corridas(self):
        r1 = rel.calcular(self.productos, codificador_falso(self.vectores))
        r2 = rel.calcular(self.productos, codificador_falso(self.vectores))
        self.assertEqual(r1, r2)

    def test_cache_evita_recalcular(self):
        with tempfile.TemporaryDirectory() as tmp:
            cache = Path(tmp)
            f1 = codificador_falso(self.vectores)
            r1 = rel.calcular(self.productos, f1, cache)
            self.assertEqual(len(f1.llamadas[0]), 4)
            f2 = codificador_falso(self.vectores)
            r2 = rel.calcular(self.productos, f2, cache)
            self.assertEqual(f2.llamadas, [])
            self.assertEqual(r1, r2)


class Escritura(unittest.TestCase):
    def test_escribe_y_poda_archivos_sobrantes(self):
        with tempfile.TemporaryDirectory() as tmp:
            salida = Path(tmp)
            (salida / 'viejo.json').write_text('{}', encoding='utf-8')
            rel.escribir({'a': ['b'], 'b': ['a']}, salida)
            self.assertFalse((salida / 'viejo.json').exists())
            contenido = json.loads((salida / 'a.json').read_text(encoding='utf-8'))
            self.assertEqual(contenido, {'id': 'a', 'rel': ['b']})
            self.assertEqual(sorted(p.name for p in salida.glob('*.json')), ['a.json', 'b.json'])


class LecturaSqlite(unittest.TestCase):
    def test_lee_solo_activos_con_especificaciones(self):
        with tempfile.TemporaryDirectory() as tmp:
            ruta = Path(tmp) / 'c.sqlite'
            db = sqlite3.connect(ruta)
            db.executescript('''
                CREATE TABLE categorias (id TEXT PRIMARY KEY, nombre TEXT, icono TEXT, orden INTEGER);
                CREATE TABLE productos (id TEXT PRIMARY KEY, nombre TEXT, marca TEXT, categoria TEXT,
                  linea TEXT, referencia TEXT, codigo TEXT, precio INTEGER, obsequio TEXT, resumen TEXT,
                  fuente TEXT, activo INTEGER);
                CREATE TABLE especificaciones (producto TEXT, orden INTEGER, clave TEXT, valor TEXT);
                INSERT INTO categorias VALUES ('refrigeracion', 'Refrigeración', 'i', 1);
                INSERT INTO productos VALUES ('n1', 'Nevera  No Frost', 'Haceb', 'refrigeracion',
                  'Línea', NULL, NULL, 999, NULL, 'Resumen', 'lista', 1);
                INSERT INTO productos VALUES ('n2', 'Oculta', 'Haceb', 'refrigeracion',
                  NULL, NULL, NULL, NULL, NULL, NULL, 'lista', 0);
                INSERT INTO especificaciones VALUES ('n1', 1, 'Capacidad', '300 L');
                INSERT INTO especificaciones VALUES ('n1', 2, 'Color', 'Blanco');
            ''')
            db.commit()
            db.close()
            productos = rel.cargar_productos(ruta)
            self.assertEqual([p['id'] for p in productos], ['n1'])
            self.assertEqual(
                productos[0]['texto'],
                'nevera no frost · haceb · refrigeración · línea · resumen · capacidad: 300 l; color: blanco',
            )
            self.assertIn('capacidad: 300 l; color: blanco', productos[0]['texto'])
            self.assertIn('refrigeración', productos[0]['texto'])
            self.assertEqual(productos[0]['precio'], 999)


if __name__ == '__main__':
    unittest.main()
