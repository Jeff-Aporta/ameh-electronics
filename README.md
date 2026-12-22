# AMEH Electronics · catálogo

Catálogo de electrodomésticos en GitHub Pages: SPA solo front con el kit ISWC por CDN, rutas por hash y contacto por WhatsApp con la asesora (Ana Hernández, 300 483 2643).

- Publicado: https://jeff-aporta.github.io/ameh-electronics/
- Local: `python -m http.server 8766` y abrir http://localhost:8766

## Datos: un SQLite editable genera todo lo estático

`datos/catalogo.sqlite` es la fuente de verdad (esquema en `datos/esquema.sql`): tienda, categorías, productos, especificaciones e imágenes. Se edita con cualquier cliente SQLite y luego:

```
python scripts/generar.py
```

regenera `data/productos.json` (lo que lee la app), `catalogo-ameh.pdf` (catálogo en 3 columnas) e `img/og-ameh.jpg` (vista previa al compartir). Sin APIs ni workers: Pages solo sirve archivos.

- Relacionados: `data/rel/<id>.json` lo genera `scripts/relacionados.py` (embeddings multilingües, venv `/root/.venvs/ameh`, versiones en `requirements-relacionados.txt`). Después de editar productos se corre `python scripts/relacionados.py` y luego `python scripts/generar.py`.
- Requisitos: Python 3 con Pillow y PyMuPDF, y Chromium (variable `AMEH_CHROME` o el de Playwright).
- `python scripts/generar.py --sin-pdf` solo rehace el JSON.
- `python scripts/importar.py <catalogo.json>` rehace la base desde un catálogo unido (solo para reimportar una lista de precios completa).
- Fotos: `img/p/<id>-<n>.webp` (900 px); el PDF usa miniaturas JPEG que se cachean en `.cache/`.

Diseño: reglas obligatorias en [DISENO.md](DISENO.md); índice de documentos en [AGENTS.md](AGENTS.md).
