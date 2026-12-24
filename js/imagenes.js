// Utilidades de imagen responsiva: los `srcset` con las variantes que genera el kit
// (iswc-ui-kit@7f1a0d406477a53ffd3b407290038e9d86921b23, src/js/rendimiento/imagen-perezosa.ts).
// El kit lo publica solo en TypeScript (el navegador no lo puede importar), así que esta app
// lleva el mismo cálculo en JavaScript plano mientras el autor lo sube a dist/ESM.

/** Anchos de las variantes (px): los mismos que genera scripts/thumbs.sh. */
export const ANCHOS = [160, 320, 640];

/** Nombre de la variante de `src` con ancho `ancho`: `a/b.webp` → `a/b-320.webp`. */
export function variantName(src, ancho) {
  const [ruta = '', query] = src.split(/(?=[?#])/);
  const punto = ruta.lastIndexOf('.');
  const base = punto > ruta.lastIndexOf('/') ? ruta.slice(0, punto) : ruta;
  return `${base}-${ancho}.webp${query ?? ''}`;
}

/** Ancho de la variante que se usa como `src` mientras el kit no acepte el `srcset` (la foto grande pesa 4×). */
export const ANCHO_FALLBACK = 640;

/** `src` de reserva: la variante de 640 px (si el kit acepta el `srcset`, el navegador elige la mejor). */
export function fallbackSrc(src, ancho = ANCHO_FALLBACK) {
  if (!src) return '';
  return variantName(src, ancho);
}

/** `srcset` con las variantes de `src` (`a-160.webp 160w, a-320.webp 320w, …`). */
export function srcsetOf(src, anchos = ANCHOS) {
  if (!src) return '';
  return anchos.map((ancho) => `${variantName(src, ancho)} ${ancho}w`).join(', ');
}
