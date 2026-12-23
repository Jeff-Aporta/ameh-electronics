# AMEH Electronics · catálogo

Catálogo de electrodomésticos en GitHub Pages: SPA solo front con el kit ISWC por CDN, rutas por `?s=` (JSON en base64url, helpers del kit) y contacto por WhatsApp con la asesora (Ana Hernández, 300 483 2643).

- Publicado: https://jeff-aporta.github.io/ameh-electronics/
- Demo de componentes (playground de cada componente propio): https://jeff-aporta.github.io/ameh-electronics/view/demo/
- Local: `python -m http.server 8766` y abrir http://localhost:8766

## Datos: un SQLite editable genera todo lo estático

`datos/catalogo.sqlite` es la fuente de verdad (esquema en `datos/esquema.sql`): tienda, categorías, productos, especificaciones e imágenes. Se edita con cualquier cliente SQLite y luego:

```
python scripts/generar.py
```

regenera `data/productos.json` (lo que lee la app, con `ordenInicio` del feed), `catalogo-ameh.pdf` (catálogo en 3 columnas), `img/og-ameh.jpg` (vista previa), los íconos (`favicon.ico`, 192/512 y maskable) con `manifest.webmanifest`, y al final `scripts/paginas.py`: `p/<id>.html` por producto con metadatos y JSON-LD, `img/og/<id>.jpg`, `sitemap.xml`, `robots.txt` y el bloque SEO del home (`--sin-paginas` lo omite). Sin APIs ni workers: Pages solo sirve archivos.

- Relacionados: `data/rel/<id>.json` lo genera `scripts/relacionados.py` (embeddings multilingües, venv `/root/.venvs/ameh`, versiones en `requirements-relacionados.txt`). Después de editar productos se corre `python scripts/relacionados.py` y luego `python scripts/generar.py`.
- Requisitos: Python 3 con Pillow y PyMuPDF, y Chromium (variable `AMEH_CHROME` o el de Playwright).
- `python scripts/generar.py --sin-pdf` solo rehace el JSON.
- `python scripts/importar.py <catalogo.json>` rehace la base desde un catálogo unido (solo para reimportar una lista de precios completa).
- Fotos: `img/p/<id>-<n>.webp` (900 px); el PDF usa miniaturas JPEG que se cachean en `.cache/`.
- `scripts/fotos.py`: busca fotos faltantes desde fuentes oficiales (marca y tiendas), valida coincidencia y calidad, y escribe `manifiesto.json`, `faltantes.json` e `img/`.

Tienda: feed infinito de los 544 productos en el home (lotes de 20), ficha con relacionados (carrusel y feed), catálogo con filtros, barra de compra fija en móvil y caja sticky en escritorio, navegación inferior en móvil, todo a ancho completo. El PDF abre en pestaña nueva.

Pruebas: `python -m unittest discover tests` y, con el servidor local en el puerto 8766, `NODE_PATH=<node_modules con playwright> node tests/verificar.cjs` (también contra Pages con `AMEH_BASE`).

Diseño: reglas obligatorias en [DISENO.md](DISENO.md); índice de documentos en [AGENTS.md](AGENTS.md).
