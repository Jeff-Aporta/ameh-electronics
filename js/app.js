// Arranque y ruteo de la tienda (rutas por hash, relativas y sin barra inicial).

import { obtenerDatos } from './datos.js';
import { iniciarEfectos, rebotar } from './efectos.js';
import { alCambiarCarrito, cargarCarrito, totalLineas } from './carrito.js';

const TAGS = [
  'iswc-details',
  'iswc-app-shell',
  'iswc-button',
  'iswc-card',
  'iswc-carousel',
  'iswc-carousel-item',
  'iswc-icon',
  'iswc-select',
  'iswc-option',
  'iswc-slider',
  'iswc-checkbox',
  'iswc-input',
  'iswc-textarea',
  'iswc-badge',
  'iswc-tag',
  'iswc-toast',
  'iswc-stepper',
  'iswc-stepper-step',
  'iswc-breadcrumb',
  'iswc-breadcrumb-item',
  'iswc-lightbox',
  'iswc-divider',
  'iswc-empty-state',
  'iswc-format-number',
  'iswc-figure',
  'iswc-drawer',
  'iswc-theme-toggle',
  'iswc-palette-selector',
];

/** Partes de la ruta actual (sin el "#/" inicial). */
function partesRuta() {
  const bruto = location.hash.replace(/^#\/?/, '');
  return bruto.split('/').filter(Boolean);
}

/** Refresca el contador del carrito del encabezado. */
function refrescarContador() {
  const contador = document.getElementById('contador-carrito');
  if (!contador) return;
  const nuevo = String(totalLineas());
  if (contador.textContent !== nuevo) rebotar(contador.closest('iswc-button'));
  contador.textContent = nuevo;
}

/** Construye el nodo de la vista que corresponde a la ruta. */
function nodoVista(partes) {
  if (!partes.length) return document.createElement('fra-inicio');
  if (partes[0] === 'catalogo') {
    const nodo = document.createElement('fra-catalogo');
    if (partes[1]) nodo.categoriaInicial = partes[1];
    return nodo;
  }
  if (partes[0] === 'moto') {
    const nodo = document.createElement('fra-moto');
    nodo.idMoto = partes[1] ?? '';
    return nodo;
  }
  if (partes[0] === 'carrito') return document.createElement('fra-carrito');
  if (partes[0] === 'checkout') return document.createElement('fra-checkout');
  if (partes[0] === 'contacto') return document.createElement('fra-contacto');
  const nodo = document.createElement('iswc-empty-state');
  nodo.setAttribute('icono', 'mdi:map-marker');
  nodo.setAttribute('titulo', 'Página no encontrada');
  nodo.setAttribute('texto', 'La ruta que buscas no existe en la tienda.');
  return nodo;
}

/** Pinta la vista de la ruta actual. */
async function pintar() {
  const vista = document.getElementById('vista');
  if (!vista) return;
  try {
    const datos = await obtenerDatos();
    // Precarga de las fotos: iswc-theme-img solo las pide al hacerse visible; así salen del caché al instante.
    if (!arrancar.precargadas) {
      arrancar.precargadas = true;
      for (const moto of datos.productos ?? []) if (moto.imagenes?.[0]) new Image().src = moto.imagenes[0];
    }
    document.documentElement.dataset.carrito = datos.tienda?.carrito === false ? 'no' : 'si';
    if (document.documentElement.dataset.carrito === 'no' && ['carrito', 'checkout'].includes(partesRuta()[0])) {
      location.replace('#/');
      return;
    }
    const nodo = nodoVista(partesRuta());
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
  cargarCarrito();
  alCambiarCarrito(refrescarContador);
  refrescarContador();
  window.addEventListener('hashchange', pintar);
  await pintar();
  document.documentElement.setAttribute('data-listo', '');
}

arrancar().catch((error) => {
  document.documentElement.setAttribute('data-listo', '');
  console.error(error);
});
