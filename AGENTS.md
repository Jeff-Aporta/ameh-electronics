# AMEH Electronics · índice para agentes

Índice de todos los `.md` del repo y catálogo de componentes. Todo `.md` nuevo se enlaza aquí: `tests/test_gobernanza.py` falla si falta alguno, o si un `ame-*` registrado no tiene su ficha y su demo.

## Documentos

| Archivo | Para qué |
|---|---|
| [README.md](README.md) | Qué es el catálogo, cómo correrlo y cómo regenerar JSON, PDF, páginas, imágenes y sitemap desde el SQLite. Enlaza la demo. |
| [DISENO.md](DISENO.md) | Lineamientos de diseño obligatorios: color derivado de la paleta, contraste, panda, movimiento, imágenes, disposición y feed. |
| [PLAN.md](PLAN.md) | Estructura funcional: datos, rutas, vistas y avance del rediseño UX. |
| [out.md](out.md) | Informe del encargo de rendimiento y páginas para compartir: qué se hizo, mediciones antes/después y lo que queda para el autor. |
| [view/demo/components/ame-producto-card.md](view/demo/components/ame-producto-card.md) | Ficha de `ame-producto-card`: propósito, atributos, eventos y ejemplo. |
| [view/demo/components/ame-feed.md](view/demo/components/ame-feed.md) | Ficha de `ame-feed`: propósito, atributos, eventos y ejemplo. |
| [view/demo/components/ame-galeria.md](view/demo/components/ame-galeria.md) | Ficha de `ame-galeria`: propósito, atributos, eventos y ejemplo. |
| [view/demo/components/ame-inicio.md](view/demo/components/ame-inicio.md) | Ficha de `ame-inicio`: propósito, atributos, eventos y ejemplo. |
| [view/demo/components/ame-catalogo.md](view/demo/components/ame-catalogo.md) | Ficha de `ame-catalogo`: propósito, atributos, eventos y ejemplo. |
| [view/demo/components/ame-producto.md](view/demo/components/ame-producto.md) | Ficha de `ame-producto`: propósito, atributos, eventos y ejemplo. |
| [view/demo/components/ame-contacto.md](view/demo/components/ame-contacto.md) | Ficha de `ame-contacto`: propósito, atributos, eventos y ejemplo. |
| [view/demo/components/ame-cabecera.md](view/demo/components/ame-cabecera.md) | Ficha de `ame-cabecera`: propósito, atributos, eventos y ejemplo. |
| [view/demo/components/ame-nav-inferior.md](view/demo/components/ame-nav-inferior.md) | Ficha de `ame-nav-inferior`: propósito, atributos, eventos y ejemplo. |
| [view/demo/components/ame-pie.md](view/demo/components/ame-pie.md) | Ficha de `ame-pie`: propósito, atributos, eventos y ejemplo. |
| [view/demo/components/ame-nieve.md](view/demo/components/ame-nieve.md) | Ficha de `ame-nieve`: propósito, atributos, eventos y ejemplo. |
| [view/demo/components/ame-cuenta-regresiva.md](view/demo/components/ame-cuenta-regresiva.md) | Ficha de `ame-cuenta-regresiva`: propósito, atributos, eventos y ejemplo. |
| [view/demo/components/ame-animaciones.md](view/demo/components/ame-animaciones.md) | Ficha de `ame-animaciones`: propósito, atributos, eventos y ejemplo. |

## Catálogo de componentes

La demo con playground de cada componente propio está en `view/demo/` (publicada en https://jeff-aporta.github.io/ameh-electronics/view/demo/). Es la galería compartida del kit; el catálogo es `view/demo/manifest.json`.

### Propios (`js/componentes.js`, `js/efectos.js`)

| Tag | Ficha | Demo | Qué hace |
|---|---|---|---|
| `ame-producto-card` | [ame-producto-card.md](view/demo/components/ame-producto-card.md) | [ame-producto-card.json](view/demo/components/ame-producto-card.json) | Tarjeta de producto con enlace a la ficha y botones de compartir y WhatsApp. |
| `ame-feed` | [ame-feed.md](view/demo/components/ame-feed.md) | [ame-feed.json](view/demo/components/ame-feed.json) | Feed infinito en lotes de 20. |
| `ame-galeria` | [ame-galeria.md](view/demo/components/ame-galeria.md) | [ame-galeria.json](view/demo/components/ame-galeria.json) | Fotos del producto. |
| `ame-inicio` | [ame-inicio.md](view/demo/components/ame-inicio.md) | [ame-inicio.json](view/demo/components/ame-inicio.json) | Vista de inicio. |
| `ame-catalogo` | [ame-catalogo.md](view/demo/components/ame-catalogo.md) | [ame-catalogo.json](view/demo/components/ame-catalogo.json) | Catálogo con filtros. |
| `ame-producto` | [ame-producto.md](view/demo/components/ame-producto.md) | [ame-producto.json](view/demo/components/ame-producto.json) | Ficha con relacionados. |
| `ame-contacto` | [ame-contacto.md](view/demo/components/ame-contacto.md) | [ame-contacto.json](view/demo/components/ame-contacto.json) | Contacto y PDF. |
| `ame-cabecera` | [ame-cabecera.md](view/demo/components/ame-cabecera.md) | [ame-cabecera.json](view/demo/components/ame-cabecera.json) | Cabecera con buscador y chips. |
| `ame-nav-inferior` | [ame-nav-inferior.md](view/demo/components/ame-nav-inferior.md) | [ame-nav-inferior.json](view/demo/components/ame-nav-inferior.json) | Navegación inferior móvil. |
| `ame-pie` | [ame-pie.md](view/demo/components/ame-pie.md) | [ame-pie.json](view/demo/components/ame-pie.json) | Pie de la tienda. |
| `ame-nieve` | [ame-nieve.md](view/demo/components/ame-nieve.md) | [ame-nieve.json](view/demo/components/ame-nieve.json) | Nieve decorativa (candidato a iswc-base). |
| `ame-cuenta-regresiva` | [ame-cuenta-regresiva.md](view/demo/components/ame-cuenta-regresiva.md) | [ame-cuenta-regresiva.json](view/demo/components/ame-cuenta-regresiva.json) | Cuenta regresiva del bono (candidato a iswc-base). |
| `ame-animaciones` | [ame-animaciones.md](view/demo/components/ame-animaciones.md) | [ame-animaciones.json](view/demo/components/ame-animaciones.json) | Interruptor de animaciones. |

### De plugins

| Tag | Plugin | SHA (40) | Estado |
|---|---|---|---|
| `iswc-details`, `iswc-button`, `iswc-heading`, `iswc-carousel`, `iswc-carousel-item`, `iswc-select`, `iswc-option`, `iswc-slider`, `iswc-input`, `iswc-badge`, `iswc-tag`, `iswc-divider`, `iswc-empty-state`, `iswc-figure`, `iswc-drawer`, `iswc-theme-toggle`, `iswc-palette-selector`, `iswc-switch`, `iswc-skeleton`, `iswc-share-button`, `iswc-toast` | `Jeff-Aporta/iswc-ui-kit` | `6e5dd1896c618376b2a30b41a396719d3cd29178` | En uso por el bloque `data-iswc-plugin` de `index.html`, con `paletas` explícitas (las 25 del kit). Trae el selector sin autofocus en táctil y con flechas con el selector cerrado (fase 4 del plan de paletas). |
| `av-link`, `av-spa-redirect` | `Jeff-Aporta/frontend-avatar` | sin publicar | Aparcado: dependen del encargo `avatar-link-spa`. Mientras tanto, la ficha estática `p/<id>/` no redirige sola (el paso a la SPA es por clic y conserva los `utm_*`) y los enlaces internos son `<a data-ruta>` con `?s=` (`js/ruta.js`). |

### Del kit (`is-webcomponents`, SHA `6fa802527b7c7e9a6d056df8e4ffea9c58b0064a`)

`iswc-icon` (el resto de `iswc-*` sale del plugin iswc-ui-kit, de la fila anterior). La lista viva es el bloque `data-iswc-plugin` de `index.html` y `TAGS` en `js/app.js`.

## Regla de reuso por plugin

Antes de crear un `ame-*` se revisa el catálogo del ecosistema (skill `iswc-base` y este índice). Si algo equivalente existe, se consume por plugin con el bloque `data-iswc-plugin` y su SHA de 40 caracteres; si casi sirve, se adapta en su repo y se vuelve genérico. AMEH no crea `ame-link` ni `ame-redireccion-spa`. Un `ame-*` que sirve a otras apps lleva `reuso` en su `.json`.

## Pipeline (`scripts/`)

| Script | Qué hace |
|---|---|
| `importar.py` | Rehace `datos/catalogo.sqlite` desde un catálogo unido (reimportar una lista de precios completa). |
| `fotos.py` | Fotos de los productos en `img/p/` (lo ejecuta el encargo de fotos; no existe aún en este repo). |
| `relacionados.py` | Relacionados por embeddings en `data/rel/<id>.json`. |
| `generar.py` | JSON, PDF, OG del sitio, íconos, manifest y, al final, `paginas.py` (`--sin-paginas` lo omite; `--sin-pdf` omite PDF e imágenes con Chromium). |
| `paginas.py` | La ficha estática de cada producto en `p/<id>/index.html` (URL canónica) y `p/<id>.html` (la misma ficha): metadatos, `og:*`, JSON-LD Product, `img/og/<id>.jpg`, `sitemap.xml`, `robots.txt` y el bloque SEO del home. Ninguna redirige sola: el paso a la SPA es por clic. |
| `prerender.py` | Escribe en `index.html` (entre `<!-- pre:inicio -->`) el HTML estático del primer banner del inicio: el elemento LCP se pinta sin esperar al JavaScript. |
| `thumbs.sh` | Variantes `-160/-320/-640.webp` de cada foto de `img/p` con el generador del kit pineado por SHA (`SHA_KIT_THUMBS`). |

Kit (contexto externo): [is-webcomponents/AGENTS.md](https://github.com/Jeff-Aporta/is-webcomponents/blob/main/AGENTS.md) · lineamientos canónicos: `agents/specs/diseno.md` del kit.
