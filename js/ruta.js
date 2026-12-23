// Navegación SPA por `?s=` (estándar ISWC de webs estáticas): el estado de la vista es un JSON en base64url.
// Los helpers `leerEstado` y `codificarEstado` NO se copian: salen del kit por CDN, con el mismo SHA del core que fija index.html.

const SHA_CORE = '6fa802527b7c7e9a6d056df8e4ffea9c58b0064a';
const KIT_ESTADO = `https://cdn.jsdelivr.net/gh/Jeff-Aporta/is-webcomponents@${SHA_CORE}/dist/cdn/core/doc-demo-estado.min.mjs`;
const { codificarEstado, leerEstado } = await import(KIT_ESTADO);

const VISTAS = ['inicio', 'catalogo', 'producto', 'contacto'];
const TEXTO = ['id', 'cat', 'q', 'marca', 'orden'];

/** Estado válido a partir de cualquier cosa: nunca lanza; sin `v` válido, la vista es `inicio`. */
export function validar(bruto) {
  const e = bruto && typeof bruto === 'object' && !Array.isArray(bruto) ? bruto : {};
  const salida = { v: VISTAS.includes(e.v) ? e.v : 'inicio' };
  for (const k of TEXTO) if (typeof e[k] === 'string' && e[k] !== '') salida[k] = e[k];
  for (const k of ['min', 'max']) if (Number.isFinite(e[k])) salida[k] = e[k];
  if (e.obsequio === true) salida.obsequio = true;
  return salida;
}

/** Estado de la URL actual (`?s=`). */
export const estadoActual = () => validar(leerEstado());

/** `href` relativo al documento para un estado. */
export function hrefDe(estado) {
  const e = validar(estado);
  if (e.v === 'inicio' && Object.keys(e).length === 1) return new URL('./', document.baseURI).href;
  return `${new URL('./', document.baseURI).href}?s=${codificarEstado(e)}`;
}

const avisar = (detalle) => window.dispatchEvent(new CustomEvent('ame:ruta', { detail: detalle }));

/** Navega a un estado sin recargar. */
export function ir(estado) {
  history.pushState({}, '', hrefDe(estado));
  avisar({ estado: validar(estado), popstate: false });
}

/** Reescribe la URL (filtros del catálogo) sin ensuciar el historial ni repintar la vista. */
export function reescribir(estado) {
  history.replaceState({}, '', hrefDe(estado));
}

/** Enlace del hash viejo (`#/producto/x`, `#/catalogo/cat?q=…`) a su estado. */
function desdeHash(hash) {
  const [camino, consulta = ''] = hash.replace(/^#\/?/, '').split('?');
  const partes = camino.split('/').filter(Boolean);
  const p = Object.fromEntries(new URLSearchParams(consulta));
  if (!partes.length) return { v: 'inicio' };
  if (partes[0] === 'catalogo') return { v: 'catalogo', ...(partes[1] ? { cat: decodeURIComponent(partes[1]) } : {}), ...(p.q ? { q: p.q } : {}), ...(p.marca ? { marca: p.marca } : {}) };
  if (partes[0] === 'producto') return { v: 'producto', id: partes[1] ?? '' };
  if (partes[0] === 'contacto') return { v: 'contacto' };
  return { v: 'inicio' };
}

/** Un clic en cualquier `[data-ruta]` (también dentro de shadow roots) navega por pushState. */
function alHacerClic(evento) {
  // No se mira defaultPrevented: el <a> interno de iswc-figure lo previene siempre y taparía el clic de la tarjeta.
  if (evento.button !== 0 || evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;
  const nodo = evento.composedPath().find((n) => n instanceof Element && n.hasAttribute?.('data-ruta'));
  if (!nodo) return;
  const destino = nodo.getAttribute('href');
  if (!destino || nodo.getAttribute('target') === '_blank') return;
  evento.preventDefault();
  nodo.dispatchEvent(new CustomEvent('ame:antes-de-ir', { bubbles: true, composed: true }));
  history.pushState({}, '', destino);
  avisar({ estado: estadoActual(), popstate: false });
}

/** Arranca el ruteo: traduce un `#/…` viejo (una sola vez) y engancha clic y popstate. */
export function iniciarRuta() {
  if (location.hash.startsWith('#/') || location.hash === '#') {
    history.replaceState({}, '', hrefDe(desdeHash(location.hash)));
  }
  window.addEventListener('click', alHacerClic);
  window.addEventListener('popstate', () => avisar({ estado: estadoActual(), popstate: true }));
  window.addEventListener('hashchange', () => {
    if (location.hash.startsWith('#/')) {
      history.replaceState({}, '', hrefDe(desdeHash(location.hash)));
      avisar({ estado: estadoActual(), popstate: false });
    }
  });
}
