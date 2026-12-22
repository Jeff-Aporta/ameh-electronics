// Arranque y ruteo de la tienda (rutas por hash, relativas y sin barra inicial).

import { obtenerDatos } from './datos.js';
import { iniciarEfectos } from './efectos.js';

const TAGS = [
  'iswc-details',
  'iswc-app-shell',
  'iswc-button',
  'iswc-heading',
  'iswc-carousel',
  'iswc-carousel-item',
  'iswc-icon',
  'iswc-select',
  'iswc-option',
  'iswc-slider',
  'iswc-input',
  'iswc-badge',
  'iswc-tag',
  'iswc-breadcrumb',
  'iswc-breadcrumb-item',
  'iswc-divider',
  'iswc-empty-state',
  'iswc-figure',
  'iswc-drawer',
  'iswc-theme-toggle',
  'iswc-palette-selector',
  'iswc-switch',
];

/** Ruta actual (sin el "#/" inicial) y sus parámetros (?q=…&marca=…). */
function ruta() {
  const [camino, consulta = ''] = location.hash.replace(/^#\/?/, '').split('?');
  return { partes: camino.split('/').filter(Boolean), parametros: Object.fromEntries(new URLSearchParams(consulta)) };
}

/** Construye el nodo de la vista que corresponde a la ruta. */
function nodoVista({ partes, parametros }) {
  if (!partes.length) return document.createElement('ame-inicio');
  if (partes[0] === 'catalogo') {
    const nodo = document.createElement('ame-catalogo');
    if (partes[1]) nodo.categoriaInicial = decodeURIComponent(partes[1]);
    nodo.parametros = parametros;
    return nodo;
  }
  if (partes[0] === 'producto') {
    const nodo = document.createElement('ame-producto');
    nodo.idProducto = partes[1] ?? '';
    return nodo;
  }
  if (partes[0] === 'contacto') return document.createElement('ame-contacto');
  const nodo = document.createElement('iswc-empty-state');
  nodo.setAttribute('icono', 'mdi:map-marker');
  nodo.setAttribute('titulo', 'Página no encontrada');
  nodo.setAttribute('texto', 'La ruta que buscas no existe en el catálogo.');
  return nodo;
}

/** Pinta la vista de la ruta actual. */
async function pintar() {
  const vista = document.getElementById('vista');
  if (!vista) return;
  try {
    const datos = await obtenerDatos();
    const nodo = nodoVista(ruta());
    if ('datos' in nodo) nodo.datos = datos;
    vista.replaceChildren(nodo);
    window.scrollTo({ top: 0 });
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
  const loader = globalThis.iswcLoader;
  await loader.load(...TAGS);
  await import('./componentes.js');
  iniciarEfectos(document.getElementById('vista'));
  window.addEventListener('hashchange', pintar);
  await pintar();
  document.documentElement.setAttribute('data-listo', '');
}

arrancar().catch((error) => {
  document.documentElement.setAttribute('data-listo', '');
  console.error(error);
});
