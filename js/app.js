// Arranque y ruteo de la tienda: la vista sale de la URL (ver ruta.js) y se cambia con el evento `ame:ruta`.
// La vista nueva se arma escondida y entra completa en un solo cuadro: nunca se ve a medias ni en blanco.

import { obtenerDatos } from './datos.js';
import { iniciarEfectos } from './efectos.js';
import { enReposo, trasPrimerPintado } from './reposo.js';
import { estadoActual, iniciarRuta } from './ruta.js';

const TAGS = [
  'iswc-details', 'iswc-button', 'iswc-heading', 'iswc-carousel', 'iswc-carousel-item', 'iswc-select', 'iswc-option',
  'iswc-slider', 'iswc-input', 'iswc-badge', 'iswc-tag', 'iswc-divider', 'iswc-empty-state', 'iswc-figure', 'iswc-drawer',
  'iswc-theme-toggle', 'iswc-palette-selector', 'iswc-switch', 'iswc-share-button', 'iswc-toast', 'iswc-adaptive-menu',
];

const TITULO = 'AMEH Electronics · Catálogo de electrodomésticos';
/** Navegación fija: se pinta una sola vez y en cada ruta solo marca lo activo. */
const NAVEGACION = ['ame-cabecera', 'ame-categorias', 'ame-nav-inferior'];
/** Espera máxima (ms) a que la vista nueva esté lista antes de mostrarla. */
const ESPERA_VISTA = 400;
let datosGlobales = null;
let turno = 0;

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

/** Quita las vistas que se estaban armando y ya no se van a mostrar. */
const descartar = () => document.querySelectorAll('.vista-previa').forEach((n) => n.remove());

/** Cambia a la vista de la ruta actual. Al entrar el scroll queda en 0; solo `popstate` lo restaura. */
async function pintar(detalle = {}) {
  const vista = document.getElementById('vista');
  if (!vista) return;
  const popstate = detalle.popstate === true;
  const mio = ++turno;
  try {
    const datos = datosGlobales ?? (datosGlobales = await obtenerDatos());
    const estado = estadoActual();
    const nodo = nodoVista(estado, popstate);
    descartar();
    nodo.classList.add('vista-previa');
    nodo.inert = true;
    vista.append(nodo);
    nodo.datos = datos;
    await Promise.race([Promise.resolve(nodo.lista), new Promise((r) => { setTimeout(r, ESPERA_VISTA); })]);
    if (mio !== turno) return;
    // Todo en la misma tarea: sale la vista anterior, entra la nueva y se fija el scroll. El navegador pinta una sola vez.
    for (const viejo of [...vista.childNodes]) if (viejo !== nodo) viejo.remove();
    nodo.classList.remove('vista-previa');
    nodo.inert = false;
    for (const tag of NAVEGACION) document.querySelector(tag)?.marcar(estado);
    const producto = estado.v === 'producto' ? datos.productos.find((p) => p.id === estado.id || p.slug === estado.id) : null;
    document.title = estado.v === 'producto' ? `${producto?.nombre ?? 'Producto'} | AMEH Electronics` : TITULO;
    window.scrollTo({ top: popstate ? (nodo.posicion ?? 0) : 0, behavior: 'instant' });
  } catch (error) {
    if (mio !== turno) return;
    const aviso = document.createElement('iswc-empty-state');
    aviso.setAttribute('icono', 'mdi:help-circle-outline');
    aviso.setAttribute('titulo', 'No pudimos cargar el catálogo');
    aviso.setAttribute('texto', 'Revisa la conexión y vuelve a intentarlo.');
    vista.replaceChildren(aviso);
    console.error(error);
  }
}

async function arrancar() {
  history.scrollRestoration = 'manual';
  const loader = globalThis.iswcLoader;
  await loader.cargarDeclarativos();
  await loader.load('iswc-icon', ...TAGS);
  await import('./componentes.js');
  const datos = (datosGlobales = await obtenerDatos());
  iniciarRuta(datos);
  for (const tag of NAVEGACION) {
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
