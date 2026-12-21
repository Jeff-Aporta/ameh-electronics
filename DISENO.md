# Lineamientos de diseño

Reglas para cualquier cambio visual de esta tienda (y de cualquier app sobre el kit ISWC). La versión canónica vive en el kit: `is-webcomponents/specs/diseno.md`.

## 1. Color: todo sale de la paleta
- Ningún color quemado (`#hex`, `rgb()`, `hsl()` fijos). Única excepción: `#000` dentro de una máscara (`mask-image`).
- Base: los tokens de la paleta activa (`--iswc-color-brand`, `--iswc-color-contrast`, `--iswc-color-danger`, `--iswc-bg`, `--iswc-paper-bg`…).
- Variaciones con color relativo o mezcla, nunca con un valor nuevo:
  - tono: `oklch(from var(--fra-marca) l c calc(h + 150))`
  - croma / brillo: `oklch(from X calc(l + 0.1) calc(c * 0.6) h)`
  - alpha: `oklch(from X l c h / 0.25)` o `color-mix(in srgb, X 25%, transparent)`
- Los tokens propios (`--fra-*`, en `css/fratelli.css` `:root`) solo derivan de la paleta.

## 2. Texto sobre fondo: contraste automático por superficie
- Nunca un color de letra fijo sobre un fondo de color: el texto sale de `bg2font` (blanco o negro según la luminosidad y el croma del fondo).
- Cada superficie tiene su propio contexto de color de letra: `data-iswc-surface="page" | "paper" | "bar" | "custom"`.
  - Dentro se usan `--iswc-surface-bg`, `--iswc-surface-text` y `--iswc-brand-text` (marca legible sobre esa superficie).
  - `custom`: la app fija `--iswc-surface-bg` y el kit calcula el texto.
- Card, dialog, drawer, dropdown, tooltip, carrusel, details y barras del app-shell ya son papel en el kit; un contenedor propio con fondo propio lleva `data-iswc-surface`.

## 3. Tema y Panda
- Claro y oscuro tienen que verse igual de bien.
- Panda invierte solo el fondo de la página. Cards, contenedores, bordes y textos siguen el tema: en oscuro + panda, la página es clara y las cards son oscuras.
- Comprobar siempre: oscuro, claro, oscuro + panda, claro + panda, y paletas con luminosidad cerca del umbral (delfín).

## 4. Movimiento: respetar `prefers-reduced-motion`
- Con reducción de movimiento activa, los efectos decorativos se apagan o quedan estáticos: nieve y partículas (`fra-nieve` no crea el lienzo), entradas al hacer scroll, flotar, auroras, marquesinas, zoom de fondos.
- Nada esencial depende de una animación: el contenido queda visible y usable sin ella (`.revelar` pasa a opacidad 1).
- En CSS, el bloque `@media (prefers-reduced-motion: reduce)` al final de `css/fratelli.css`; en JS, `quieto()` de `js/efectos.js`.

## 5. Imágenes y carga
- Toda imagen reserva su espacio antes de cargar: `ratio` en `iswc-figure` / `iswc-theme-img`. Nada se encoge ni salta mientras carga.
- Carruseles: el kit precarga las láminas vecinas; no se añade precarga a mano.

## 6. Kit, plugins y reuso
- Kit solo por CDN, fijado por SHA de 40. Ningún componente propio para lo que el kit ya resuelve.
- Paletas propias publicadas como plugin (`dist/cdn/plugin.json` + `dist/cdn/palettes/*.json`) para que salgan en `<iswc-palette-selector>` de cualquier app.
- Lo que se repita en otra app sube al kit (UI) o a DER (datos), con su `.md` y el SHA verificado.

## 7. Responsive y compartir
- Móvil desde 375 px sin scroll horizontal.
- Metadatos OG y Twitter completos con imagen de 1200×630; si cambia un dato visible en la imagen (teléfono, bono), se regenera.
