"""Crea (o rehace) datos/catalogo.sqlite a partir de un catálogo unido en JSON.

Solo se usa para sembrar la base la primera vez o para reimportar una lista de precios completa.
El día a día se edita directo en el SQLite (DB Browser for SQLite, sqlite3, etc.) y luego se corre
`python scripts/generar.py`.

Uso: python scripts/importar.py <catalogo.json>
"""
import json
import sqlite3
import sys
from pathlib import Path

from ids import siguiente

RAIZ = Path(__file__).resolve().parent.parent
BASE = RAIZ / 'datos' / 'catalogo.sqlite'
ESQUEMA = RAIZ / 'datos' / 'esquema.sql'

TIENDA = {
    'nombre': 'AMEH Electronics',
    'eslogan': 'Tecnología y hogar en un solo lugar',
    'vigencia': 'diciembre de 2026',
    'telefono': '3004832643',
    'telefono_visible': '300 483 2643',
    'whatsapp': 'https://wa.me/573004832643',
    'tel': 'tel:+573004832643',
    'asesora': 'Ana Hernández',
    'url': 'https://jeff-aporta.github.io/ameh-electronics/',
    'color': '#1e90ff',
}

CATEGORIAS = [
    ('refrigeracion', 'Refrigeración', 'mdi:fridge-outline'),
    ('lavado', 'Lavado y planchado', 'mdi:washing-machine'),
    ('cocina', 'Cocina', 'mdi:stove'),
    ('electromenores', 'Electromenores', 'mdi:blender-outline'),
    ('tv-video', 'TV y video', 'mdi:television'),
    ('audio', 'Audio', 'mdi:speaker'),
    ('climatizacion', 'Climatización', 'mdi:air-conditioner'),
    ('tecnologia', 'Tecnología', 'mdi:laptop'),
    ('cuidado-personal', 'Cuidado personal', 'mdi:hair-dryer-outline'),
    ('descanso', 'Descanso', 'mdi:bed-outline'),
    ('hogar', 'Hogar y muebles', 'mdi:sofa-outline'),
    ('movilidad', 'Movilidad eléctrica', 'mdi:scooter-electric'),
]


def main(origen: str) -> None:
    productos = json.loads(Path(origen).read_text(encoding='utf-8'))
    BASE.parent.mkdir(parents=True, exist_ok=True)
    # Los productos que ya tenían id corto lo conservan (por su `slug`): su URL no cambia al reimportar.
    ids = {}
    if BASE.exists():
        with sqlite3.connect(BASE) as anterior:
            ids = dict(anterior.execute('SELECT slug, id FROM productos WHERE slug IS NOT NULL'))
    for p in productos:
        p['slug'] = p['id']
        p['id'] = ids.setdefault(p['slug'], None) or siguiente([i for i in ids.values() if i])
        ids[p['slug']] = p['id']
    if BASE.exists():
        BASE.unlink()
    db = sqlite3.connect(BASE)
    db.executescript(ESQUEMA.read_text(encoding='utf-8'))
    db.executemany('INSERT INTO tienda (clave, valor) VALUES (?, ?)', TIENDA.items())
    db.executemany('INSERT INTO categorias (id, nombre, icono, orden) VALUES (?, ?, ?, ?)',
                   [(c, n, i, k) for k, (c, n, i) in enumerate(CATEGORIAS)])
    for p in productos:
        db.execute(
            'INSERT INTO productos (id, slug, nombre, marca, categoria, linea, referencia, codigo, precio, obsequio, resumen, fuente)'
            ' VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            (p['id'], p['slug'], p['nombre'], p['marca'], p['categoria'], p.get('linea') or None, p.get('referencia'), p.get('codigo'),
             p.get('precio'), p.get('obsequio'), p.get('resumen'), p.get('fuente')),
        )
        db.executemany('INSERT INTO especificaciones (producto, orden, clave, valor) VALUES (?, ?, ?, ?)',
                       [(p['id'], k, c, v) for k, (c, v) in enumerate(p.get('especificaciones') or [])])
        db.executemany('INSERT INTO imagenes (producto, orden, ruta, origen) VALUES (?, ?, ?, ?)',
                       [(p['id'], k, r, p.get('fuente_imagen')) for k, r in enumerate(p.get('imagenes') or [])])
    db.commit()
    total = db.execute('SELECT count(*) FROM productos').fetchone()[0]
    print(f'{BASE.relative_to(RAIZ)}: {total} productos')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
