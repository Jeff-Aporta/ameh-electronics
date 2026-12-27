"""Ids cortos de los productos: un consecutivo en base 36 (0-9, a-z). Son la URL: `p/<id>/`.

Un id nunca cambia ni se reutiliza, aunque el producto se desactive. Al agregar un producto a mano
en el SQLite se usa el que dice `python scripts/ids.py`.
"""
import sqlite3
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent / 'datos' / 'catalogo.sqlite'
DIGITOS = '0123456789abcdefghijklmnopqrstuvwxyz'


def a_b36(numero):
    """Entero positivo a base 36: 1 → «1», 36 → «10», 544 → «f4»."""
    if numero < 1:
        raise ValueError('el consecutivo empieza en 1')
    texto = ''
    while numero:
        numero, resto = divmod(numero, 36)
        texto = DIGITOS[resto] + texto
    return texto


def siguiente(ids):
    """El id que sigue al mayor de los que ya existen."""
    return a_b36(max((int(i, 36) for i in ids), default=0) + 1)


if __name__ == '__main__':
    with sqlite3.connect(BASE) as db:
        print(siguiente([r[0] for r in db.execute('SELECT id FROM productos')]))
