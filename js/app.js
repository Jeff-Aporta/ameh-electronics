// Arranque y ruteo de la tienda: la vista sale de `?s=` (ver ruta.js) y se repinta con el evento `ame:ruta`.

import { obtenerDatos } from './datos.js';
import { iniciarEfectos } from './efectos.js';
import { enReposo, trasPrimerPintado } from './reposo.js';
import { estadoActual, iniciarRuta } from './ruta.js';

const TAGS = [
  'iswc-details', 'iswc-button', 'iswc-heading', 'iswc-carousel', 'iswc-carousel-item', 'iswc-select', 'iswc-option',
  'iswc-slider', 'iswc-input', 'iswc-badge', 'iswc-tag', 'iswc-divider', 'iswc-empty-state', 'iswc-figure', 'iswc-drawer',
  'iswc-theme-toggle', 'iswc-palette-selector', 'iswc-switch', 'iswc-skeleton', 'iswc-share-button', 'iswc-toast', 'iswc-adaptive-menu',
];

const TITULO = 'AMEH Electronics · Catálogo de electrodomésticos';
let datosGlobales = null;

/** Construye el nodo de la vista que corresponde al estado. */
function nodoVista(estado, popstate) {
  let nodo;
  if (estado.v === 'catalogo') {
    nodo = document.createElement('ame-catalogo');
    nodo.estado = estado;
  } else if (estado.v === 'producto') {
    nodo = document.createElement('ame-producto');
    nodo.idProducto = estado.id ?? '';
  } else if (estado.v === 'contacto') {
    nodo = document.createElement('ame-contacto');
  } else {
    nodo = document.createElement('ame-inicio');
  }
  nodo.restaurar = popstate;
  return nodo;
}

/** Pinta la vista de la ruta actual. Al entrar a una vista el scroll queda en 0; solo `popstate` restaura el feed. */
async function pintar(detalle = {}) {
  const vista = document.getElementById('vista');
  if (!vista) return;
  const popstate = detalle.popstate === true;
  try {
    const datos = datosGlobales ?? (datosGlobales = await obtenerDatos());
    const estado = estadoActual();
    const nodo = nodoVista(estado, popstate);
    nodo.datos = datos;
    vista.replaceChildren(nodo);
    for (const tag of ['ame-cabecera', 'ame-nav-inferior']) document.querySelector(tag)?.marcar(estado);
    document.title = estado.v === 'producto' && nodo.datos ? `${datos.productos.find((p) => p.id === estado.id)?.nombre ?? 'Producto'} | AMEH Electronics` : TITULO;
    if (!(popstate && (estado.v === 'inicio' || estado.v === 'catalogo'))) window.scrollTo({ top: 0, behavior: 'instant' });
  } catch (error) {
    vista.replaceChildren();
    const aviso = document.createElement('iswc-empty-state');
    aviso.setAttribute('icono', 'mdi:help-circle-outline');
    aviso.setAttribute('titulo', 'No pudimos cargar el catálogo');
    aviso.setAttribute('texto', 'Revisa la conexión y vuelve a intentarlo.');
    vista.appendChild(aviso);
    console.error(error);
  }
}

async function arrancar() {
  history.scrollRestoration = 'manual';
  const loader = globalThis.iswcLoader;
  await loader.cargarDeclarativos();
  await loader.load('iswc-icon', ...TAGS);
  await import('./componentes.js');
  iniciarRuta();
  const datos = (datosGlobales = await obtenerDatos());
  // La navegación (cabecera y barra inferior) sale con la primera vista: `pintar` marca en ella la ruta actual.
  for (const tag of ['ame-cabecera', 'ame-nav-inferior']) {
    const barra = document.querySelector(tag);
    if (barra) barra.datos = datos;
  }
  window.addEventListener('ame:ruta', (e) => pintar(e.detail));
  await pintar();
  document.documentElement.setAttribute('data-listo', '');
  // Lo que NO es crítico (pie y efectos) espera al primer pintado y a un rato
  // libre del hilo: menos tareas largas y menos TBT.
  trasPrimerPintado().then(() => enReposo(() => {
    const pie = document.querySelector('ame-pie');
    if (pie) pie.datos = datos;
    iniciarEfectos(document.getElementById('vista'));
  }));
}

arrancar().catch((error) => {
  document.documentElement.setAttribute('data-listo', '');
  console.error(error);
});
