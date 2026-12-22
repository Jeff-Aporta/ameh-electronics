#!/usr/bin/env python3
"""Genera data/rel/<id>.json: para cada producto activo, TODOS los demás ordenados por similitud.

Paso aparte de generar.py (que no depende de torch). Después de editar productos:
  /root/.venvs/ameh/bin/python scripts/relacionados.py && python scripts/generar.py

Puntaje: coseno de embeddings multilingües normalizados, +0.08 si la categoría coincide,
+0.03 si la marca coincide. Desempate: diferencia de precio relativa, luego id.
"""
import hashlib
import json
import sqlite3
from pathlib import Path

import numpy as np

RAIZ = Path(__file__).resolve().parent.parent
BASE = RAIZ / 'datos' / 'catalogo.sqlite'
SALIDA = RAIZ / 'data' / 'rel'
CACHE = RAIZ / '.cache' / 'emb'
MODELO = 'sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2'
BONO_CATEGORIA = 0.08
BONO_MARCA = 0.03
DECIMALES = 6


def normalizar(texto):
    """Minúsculas y espacios colapsados."""
    return ' '.join(str(texto or '').lower().split())


def cargar_productos(ruta=BASE):
    """Lee los productos activos directamente del SQLite (sin pasar por generar.py)."""
    db = sqlite3.connect(ruta)
    db.row_factory = sqlite3.Row
    try:
        specs = {}
        for r in db.execute('SELECT producto, clave, valor FROM especificaciones ORDER BY producto, orden'):
            specs.setdefault(r['producto'], []).append(f"{r['clave']}: {r['valor']}")
        productos = []
        consulta = (
            'SELECT p.id, p.nombre, p.marca, p.categoria, c.nombre AS categoria_nombre, p.linea, '
            'p.resumen, p.precio FROM productos p LEFT JOIN categorias c ON c.id = p.categoria '
            'WHERE p.activo = 1 ORDER BY p.id'
        )
        for r in db.execute(consulta):
            partes = [r['nombre'], r['marca'], r['categoria_nombre'] or r['categoria'],
                      r['linea'], r['resumen'], '; '.join(specs.get(r['id'], []))]
            productos.append({
                'id': r['id'],
                'marca': normalizar(r['marca']),
                'categoria': r['categoria'],
                'precio': r['precio'],
                'texto': normalizar(' · '.join(str(x) for x in partes if x)),
            })
        return productos
    finally:
        db.close()


def diferencia_precio(a, b):
    """Diferencia relativa; sin precio en alguno de los dos, la máxima (1.0)."""
    if a is None or b is None or a <= 0 or b <= 0:
        return 1.0
    return abs(a - b) / max(a, b)


def embeber(textos, codificar, cache_dir=None):
    """Embeddings normalizados por fila; reutiliza .cache/emb/<sha1 del texto>.npy."""
    filas = [None] * len(textos)
    pendientes = []
    for i, texto in enumerate(textos):
        if cache_dir is not None:
            ruta = cache_dir / (hashlib.sha1(texto.encode('utf-8')).hexdigest() + '.npy')
            if ruta.exists():
                filas[i] = np.load(ruta)
                continue
        pendientes.append(i)
    if pendientes:
        nuevos = np.asarray(codificar([textos[i] for i in pendientes]), dtype=np.float32)
        for k, i in enumerate(pendientes):
            filas[i] = nuevos[k]
            if cache_dir is not None:
                cache_dir.mkdir(parents=True, exist_ok=True)
                ruta = cache_dir / (hashlib.sha1(textos[i].encode('utf-8')).hexdigest() + '.npy')
                np.save(ruta, nuevos[k])
    E = np.vstack(filas).astype(np.float32)
    norma = np.linalg.norm(E, axis=1, keepdims=True)
    norma[norma == 0] = 1.0
    return E / norma


def calcular(productos, codificar, cache_dir=None):
    """Devuelve {id: [ids de todos los demás, del más relacionado al menos]}."""
    E = embeber([p['texto'] for p in productos], codificar, cache_dir)
    sims = E @ E.T
    resultado = {}
    for i, p in enumerate(productos):
        candidatos = []
        for j, q in enumerate(productos):
            if i == j:
                continue
            s = float(sims[i, j])
            if q['categoria'] == p['categoria']:
                s += BONO_CATEGORIA
            if p['marca'] and q['marca'] == p['marca']:
                s += BONO_MARCA
            candidatos.append((-round(s, DECIMALES), diferencia_precio(p['precio'], q['precio']), q['id']))
        candidatos.sort()
        resultado[p['id']] = [c[2] for c in candidatos]
    return resultado


def escribir(resultado, salida=SALIDA):
    """Escribe un archivo por producto y poda los que ya no existen."""
    salida.mkdir(parents=True, exist_ok=True)
    vigentes = set(resultado)
    for ruta in salida.glob('*.json'):
        if ruta.stem not in vigentes:
            ruta.unlink()
    for pid, rel in resultado.items():
        contenido = json.dumps({'id': pid, 'rel': rel}, ensure_ascii=False, separators=(',', ':'))
        (salida / f'{pid}.json').write_text(contenido + '\n', encoding='utf-8')


def codificador_real():
    """Modelo multilingüe en CPU (importa torch solo aquí)."""
    from sentence_transformers import SentenceTransformer
    modelo = SentenceTransformer(MODELO, device='cpu')

    def codificar(textos):
        return modelo.encode(textos, batch_size=32, normalize_embeddings=True, convert_to_numpy=True)
    return codificar


def main():
    productos = cargar_productos()
    resultado = calcular(productos, codificador_real(), CACHE)
    escribir(resultado)
    print(f'{len(resultado)} productos -> {SALIDA}')


if __name__ == '__main__':
    main()
