# Lineamientos de diseño

Reglas para cualquier cambio visual de esta tienda (y de cualquier app sobre el kit ISWC). La versión canónica vive en el kit: `is-webcomponents/agents/specs/diseno.md`.

## 1. Color: todo sale de la paleta
- Ningún color quemado (`#hex`, `rgb()`, `hsl()` fijos). Excepciones: `#000` dentro de una máscara (`mask-image`) y el PDF (`scripts/pdf.css`), que se imprime fuera del kit con los valores de delfín.
- Base: los tokens de la paleta activa (`--iswc-color-brand`, `--iswc-color-contrast`, `--iswc-color-danger`, `--iswc-bg`, `--iswc-paper-bg`…).
- Variaciones con color relativo o mezcla, nunca con un valor nuevo:
  - tono: `oklch(from var(--ame-marca) l c calc(h + 150))`
  - croma / brillo: `oklch(from X calc(l + 0.1) calc(c * 0.6) h)`
  - alpha: `oklch(from X l c h / 0.25)` o `color-mix(in srgb, X 25%, transparent)`
- Los tokens propios (`--ame-*`, en `css/ameh.css` `:root`) solo derivan de la paleta.

## 2. Texto sobre fondo: contraste automático por superficie
- Nunca un color de letra fijo sobre un fondo de color: el texto sale de `bg2font` (blanco o negro según la luminosidad y el croma del fondo).
- Cada superficie tiene su propio contexto de color de letra: `data-iswc-surface="page" | "paper" | "bar" | "custom"`.
  - Dentro se usan `--iswc-surface-bg`, `--iswc-surface-text` y `--iswc-brand-text` (marca legible sobre esa superficie).
  - `custom`: la app fija `--iswc-surface-bg` y el kit calcula el texto.
- Card, dialog, drawer, dropdown, tooltip, carrusel, details y barras del app-shell ya son papel en el kit; un contenedor propio con fondo propio lleva `data-iswc-surface`.
- La letra es del **contexto**, no del componente: lo que no pinta fondo propio (botón `plain`/`outlined`, etiqueta de un switch, texto suelto) hereda la letra de la superficie de debajo y no calcula `bg2font`. El texto de color (`--iswc-brand-text`, `--iswc-danger-text`…) también se deriva de esa superficie.
- Lo que sí pinta su fondo (botón relleno, chip, burbuja) usa el mixin `relleno()` del kit: letra con `bg2font` y, si va blanca, el tono se oscurece lo justo para quedar AA.
- Ninguna `transition` sobre color, fondo o borde (ni `all`): con colores relativos Chrome deja pintado el color del modo anterior.

## 3. Tema y Panda
- Claro y oscuro tienen que verse igual de bien.
- Panda invierte el juego de la página (fondo y su letra); el papel (cards, paneles) restaura el tema: en oscuro + panda, la página es clara y las cards son oscuras.
- Comprobar siempre: oscuro, claro, oscuro + panda, claro + panda, y paletas con luminosidad cerca del umbral (delfín).

## 4. Movimiento: respetar `prefers-reduced-motion`
- Con reducción de movimiento activa, los efectos decorativos se apagan o quedan estáticos: nieve y partículas (`ame-nieve` no crea el lienzo), entradas al hacer scroll, flotar, auroras, marquesinas, zoom de fondos.
- Nada esencial depende de una animación: el contenido queda visible y usable sin ella (`.revelar` pasa a opacidad 1).
- En CSS, el bloque `@media (prefers-reduced-motion: reduce)` al final de `css/ameh.css`; en JS, `quieto()` de `js/efectos.js`.
- La optimización viene encendida: el interruptor «Reducir animaciones» del pie (`ame-animaciones`) solo la apaga (`html[data-animaciones=todas]`, guardado en localStorage) para revisar las animaciones.

## 5. Imágenes y carga
- Toda imagen reserva su espacio antes de cargar: `ratio` en `iswc-figure` / `iswc-theme-img`. Nada se encoge ni salta mientras carga.
- Carruseles: el kit precarga las láminas vecinas; no se añade precarga a mano.

## 6. Kit, plugins y reuso
- Kit solo por CDN, fijado por SHA de 40. Ningún componente propio para lo que el kit ya resuelve.
- La paleta es delfín, del kit; no hay paletas propias.
- Lo que se repita en otra app sube al kit (UI) o a DER (datos), con su `.md` y el SHA verificado.

## 7. Responsive y compartir
- Móvil desde 375 px sin scroll horizontal.
- Metadatos OG y Twitter completos con imagen de 1200×630; la genera `scripts/generar.py` junto con el JSON y el PDF.

## 8. Disposición, feed y navegación
- Todo a ancho completo de la ventana: sin `max-width` centrado; rejilla fluida con tamaños de texto de tarjeta ≤ 15 px (título) y ≤ 17 px (precio).
- Estética de app móvil de marketplace: cabecera fija con buscador, navegación por categorías arriba del cuerpo de la página, tarjetas con el radio de `iswc-card`, navegación inferior en móvil, barra de compra fija en móvil y caja sticky en escritorio.
- Feed infinito (`ame-feed`): lotes de 20, centinela con `IntersectionObserver` y «Ver más» de respaldo; al volver atrás se restaura la cantidad y el scroll. Al entrar a una ficha el scroll queda en 0.
- Sin parpadeo: la cabecera mide siempre lo mismo y nada cambia de alto con el scroll; una vista nueva se arma escondida y entra completa, sin fundidos ni esqueletos (`tests/parpadeo.cjs`).
- Rutas por `?s=` (nunca `#/`); los enlaces viejos con hash se traducen una vez.
- Botones de WhatsApp en `#25D366` con texto elegido por contraste (≥ 4.5).
- Compartir: `iswc-share-button` comparte siempre `p/<id>/` (la misma app, con los metadatos del producto), nunca el `?s=`.
