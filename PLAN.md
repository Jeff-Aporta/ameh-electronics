# PLAN — Catálogo AMEH Electronics (SPA estática con kit ISWC por CDN)

1. Fuente: `datos/catalogo.sqlite`; `scripts/generar.py` escribe `data/productos.json`, `catalogo-ameh.pdf` e `img/og-ameh.jpg`. La app lee el JSON con `fetch`; ninguna copia de datos en JS.
2. Origen de los datos: lista de precios de diciembre de 2026 (PDF del proveedor; sin las columnas de códigos internos) unida por código de barras con las fichas de jlc-electronics.com. Fotos de JLC y de las tiendas oficiales de cada marca.
3. Kit: solo CDN, pin por SHA de 40 en `index.html`; bootstrap con `loader.min.mjs` y `globalThis.iswcLoader`.
4. Tema: `<html lang="es" data-theme="dark" data-palette="delfin">`. `css/ameh.css` solo deriva tokens `--ame-*` de la paleta; reglas en [DISENO.md](DISENO.md).
5. Rutas por hash: `#/`, `#/catalogo[/<categoría>][?q=…&marca=…]`, `#/producto/<id>`, `#/contacto`.
6. Inicio: buscador, carrusel de destacados (uno por categoría), productos con obsequio, marcas y llamado a WhatsApp.
7. Catálogo: búsqueda por nombre, marca o referencia; filtros de categoría, marca, precio, obsequio y orden; 24 por página con «Ver más». En móvil los filtros van en `iswc-drawer`.
8. Producto: galería, precio de lista (o «Consultar precio»), obsequio, ficha técnica y CTA de WhatsApp con la referencia.
9. Sin carrito ni pagos: todo pedido va por WhatsApp a la asesora. El PDF se descarga desde inicio, catálogo, contacto y pie.

## Avance UX
- U2 ameh-ux-front: en main (bfe4e56, 3bc82ec). Feed infinito, ficha con relacionados, `?s=`, nav inferior, PDF en pestana nueva.
- U2b ameh-seo-paginas: en main (36bfc2b, ce795d2). `p/<id>.html` x544, OG por producto, sitemap (545 URLs), robots, manifest, favicon e `iswc-share-button`.
- U2c ameh-demo-agents: en main (bbb524d). `view/demo/` con los 13 `ame-*`, fichas `.md`, AGENTS.md y `tests/test_gobernanza.py`.
- U3 ameh-ux-auditoria: veredicto OK sobre Pages (104 casos), informe en `ameh-fotos/auditoria/ux/`.
- Navegación arriba del cuerpo (`ame-categorias`), un solo WhatsApp (el flotante), ids en base 36 y `p/<id>/` como la misma app, sin redirección. Pruebas de parpadeo y de enlaces en `tests/`.
