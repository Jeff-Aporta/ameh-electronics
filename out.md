# Informe · encargo ameh-perf (AMEH Electronics)

Fecha: 2026-12 · Rama: `dsh/ameh-perf` · Repo: `Jeff-Aporta/ameh-electronics`

## Parte 1 · Páginas para compartir (`/p/<slug>/`)

| Punto | Qué se hizo |
|---|---|
| 1. Ficha estática sin redirección | `scripts/paginas.py` escribe `p/<id>/index.html` (URL canónica) y `p/<id>.html` (la MISMA ficha, prefijo relativo propio). Ninguna tiene `location.replace` ni meta refresh: el paso a la SPA es solo por clic. |
| 2. Ficha completa sin JS | Cabecera con logo (enlace a la SPA), foto (`srcset` de las variantes `-160/-320/-640.webp`, `width`/`height`, `eager` + `fetchpriority=high`), `h1` del nombre, marca, categoría (enlace), precio o «Consultar precio», obsequio, ficha técnica (`dl`), botón de WhatsApp (texto de `textoWhatsapp` con la URL `/p/<id>/`), «Ver en la tienda» y enlace a la categoría. Clases `ficha-*` (las estila el autor). CSS: `css/ameh.css` + `is-base`/`palettes` del kit con el MISMO pin del index. |
| 3. Paso a la SPA por clic | `<a href="../../index.html?s=<estado de js/ruta.js>">`, ruta relativa correcta para las dos rutas; el script mínimo añade los `utm_*` de `location.search` al href. `av-link` sigue sin publicarse: no se puede usar. |
| 4. Metadatos | `title`, `description`, `canonical` = `/p/<id>/`, `og:type=product`, `og:title/description/url` (= canonical), `og:image` absoluta (JPG 1200×630 < 300 KB, `img/og/<id>.jpg`), `og:image:secure_url`, `og:image:width/height/type/alt`, `twitter:card=summary_large_image` y `twitter:title/description/image`, JSON-LD `Product` (name, image, brand, sku/gtin13, offers con price, priceCurrency COP, availability y url). |
| 5. Sitemap y enlaces | `sitemap.xml` lista `/p/<id>/` (545 URLs) y los enlaces de la app (WhatsApp, `iswc-share-button`, bloque `noscript` del home) apuntan a `/p/<id>/`. |
| 6. Pruebas | `tests/test_paginas.py` (metadatos, `og:url` = canonical, JPG 1200×630 < 300 KB con PIL, JSON-LD válido, sin `location.replace` ni refresh, las dos fichas equivalentes), `tests/p-compartir.cjs` (e2e Playwright, enganchado en `tests/verificar.cjs`) y `tests/rastreador.sh` (WhatsApp y Facebook: 200 sin redirección y con los `og:*`). |
| 7. Rastreador | `tests/rastreador.sh <base-url>`: 3 fichas nuevas + 1 vieja, dos agentes, `-w '%{http_code} %{redirect_url}'` sin `-L`. |

## Parte 2 · Rendimiento

| Punto | Qué se hizo |
|---|---|
| 1. Miniaturas | `scripts/thumbs.sh` (SHA del kit en UNA constante: `SHA_KIT_THUMBS`) genera `img/p/<foto>-{160,320,640}.webp` con el generador del kit; `scripts/generar.py` lo llama como paso del build (`--sin-thumbs` lo omite). `tests/test_rendimiento.py` falla si falta alguna variante. |
| 2. `srcset` y `sizes` | `js/imagenes.js` (mismo cálculo que el kit) y `js/componentes.js` `foto()`: `srcset` de las variantes y `sizes` por uso (tarjeta `(max-width: 600px) 45vw, 200px`, banner `14rem`, galería `(max-width: 900px) 100vw, 600px`), lazy + decoding async salvo el LCP (banner: `eager` + `fetchpriority=high`). |
| 3. Banner sin JS | `scripts/prerender.py` escribe en `index.html` (entre `<!-- pre:inicio -->`) el HTML estático del PRIMER banner del inicio (mismo criterio que `AmeInicio`), con las mismas clases; la SPA lo reemplaza al arrancar. |
| 4. Precargas | Fuentes de Google sin bloquear (preload `as=style` + onload + `noscript`), `preconnect` a `cdn.jsdelivr.net`, `<link rel="preload" href="data/productos.json" as="fetch" crossorigin>` y `modulepreload` de los módulos de la app; `js/datos.js` ya no fuerza `cache: 'no-cache'`. |
| 5. TBT | `js/reposo.js` (port del `carga-diferida.ts` del kit) y `js/componentes.js`: el feed pinta los lotes con `porTrozos` (trotezos de 8 ms) y en `js/app.js` los efectos, el pie y la navegación inferior esperan al primer pintado y a un rato libre del hilo. Traza: `tests/medir-hilo.cjs`. |
| 6. Medición | `tests/medir.mjs`: Lighthouse 12 en un tmp, móvil y escritorio, 3 corridas, mediana de LCP/FCP/TBT/peso (tabla markdown). |
| 7. Pruebas | `python -m unittest discover tests`, `node tests/verificar.cjs`, `test_gobernanza` y el audit de `AGENTS.md`, todo en verde. |

## Mediciones

_(pendiente de la corrida final con el candado `gate.lock` contra el servidor local)_

## Pruebas y SHA

_(se completan al final)_

## Lo que queda para el autor (Claude)

1. **Estilo de la ficha**: las clases `ficha-*` de `p/<id>/` están sin CSS (por encargo: lo estético lo hace Claude). Las de la ficha: `ficha-cabecera`, `ficha-logo`, `ficha-volver`, `ficha-main`, `ficha-media`, `ficha-foto`, `ficha-info`, `ficha-meta`, `ficha-categoria`, `ficha-marca`, `ficha-nombre`, `ficha-precio`, `ficha-obsequio`, `ficha-tecnica`, `ficha-acciones`, `ficha-wa`, `ficha-tienda`, `ficha-pie`, `ficha-categoria-enlace`.
2. **Repin del kit**: `iswc-figure` del pin actual (`6e5dd189…`) ignora `srcset`/`sizes`/`fetchpriority`; el `srcset` de la SPA solo surte efecto cuando el kit publique esos atributos (rama `dsh/ameh-perf-kit`, commit `7f1a0d40…`). La ficha estática (`<img>` nativo) sí los usa hoy.
3. **Kit**: `carga-diferida.ts` e `imagen-perezosa.ts` del kit se publican solo en TypeScript (el navegador no puede importarlos de jsDelivr). Esta app lleva el mismo código en `js/reposo.js` y `js/imagenes.js`; conviene subir esos módulos a `dist/` (ESM) en el kit y borrarlos de la app.
4. **`av-link`**: sin publicar (`avatar-link-spa`); la ficha usa `<a>` normal + el script de los `utm_*`.
5. **Repetir la medición**: `nice -n 19 flock -w 3600 /root/relevo-claude/gate.lock timeout 1800 node tests/medir.mjs` contra el servidor local del worktree.
