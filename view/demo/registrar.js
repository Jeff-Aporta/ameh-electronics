// Registrador de la demo: registra los ame-* y les da datos de muestra tomados de data/productos.json,
// para que cada componente se vea solo en el playground de la galería compartida del kit.
import { obtenerDatos } from '../../js/datos.js';
import { AmeProductoCard, AmeFeed, AmeGaleria, AmeInicio, AmeCatalogo, AmeProducto, AmeContacto, AmeCabecera, AmeCategorias, AmeNavInferior, AmePie } from '../../js/componentes.js';
import '../../js/efectos.js';

// Los tags de la app fuera del catálogo del kit: el loader los conoce y no avisa de «sin precargar».
const componentes = new URL('../../js/componentes.js', import.meta.url).href;
const efectos = new URL('../../js/efectos.js', import.meta.url).href;
const tagsApp = ['ame-producto-card', 'ame-feed', 'ame-galeria', 'ame-inicio', 'ame-catalogo', 'ame-producto', 'ame-contacto', 'ame-cabecera', 'ame-categorias', 'ame-nav-inferior', 'ame-pie'];
globalThis.iswcLoader?.registerApp?.({
  ...Object.fromEntries(tagsApp.map((t) => [t, { href: componentes, type: "module" }])),
  ...Object.fromEntries(['ame-nieve', 'ame-cuenta-regresiva', 'ame-animaciones'].map((t) => [t, { href: efectos, type: "module" }])),
}, { installSheets: false });

const datos = await obtenerDatos();
// Las fotos del catálogo son relativas a la raíz de la tienda; la demo vive dos carpetas más abajo.
for (const p of datos.productos) p.imagenes = p.imagenes?.map((src) => new URL(`../../${src}`, import.meta.url).href);
const primero = datos.productos.find((p) => p.imagenes?.length && Number.isFinite(p.precio));
const porId = (id) => datos.productos.find((p) => p.id === id) ?? primero;

// Los callbacks de ciclo de vida se leen al definir el elemento: por eso los datos de muestra se dan al aparecer en el DOM.
const iniciales = new Map();
const conMuestra = (clase, iniciar) => iniciales.set(clase, iniciar);
const claseDe = (tag) => customElements.get(tag);

for (const clase of [AmeInicio, AmeContacto, AmeCabecera, AmeCategorias, AmeNavInferior, AmePie]) conMuestra(clase, (el) => { el.datos = datos; });
for (const clase of [AmeCabecera, AmeCategorias, AmeNavInferior]) {
  Object.defineProperty(clase.prototype, 'vistaMuestra', { set(v) { this.marcar?.({ v }); } });
}
for (const clase of [AmeProductoCard, AmeGaleria]) {
  conMuestra(clase, (el) => { el.datos = { producto: primero, tienda: datos }; });
  Object.defineProperty(clase.prototype, 'idMuestra', { set(id) { this.datos = { producto: porId(id), tienda: datos }; } });
}
conMuestra(AmeProducto, (el) => { el.idProducto = primero.id; el.datos = datos; });
conMuestra(AmeCatalogo, (el) => { el.estado = { v: 'catalogo' }; el.datos = datos; });
Object.defineProperty(AmeCatalogo.prototype, 'categoriaMuestra', { set(cat) { this.estado = cat === 'todas' ? { v: 'catalogo' } : { v: 'catalogo', cat }; this._pintado = false; this.render?.(); } });
const alimentar = (el, cat) => {
  const ids = datos.ordenInicio.filter((id) => !cat || cat === 'todas' || porId(id).categoria === cat);
  el.config = { datos, ids, restaurar: false, clave: `demo-${cat ?? 'todas'}` };
};
conMuestra(AmeFeed, (el) => alimentar(el));
Object.defineProperty(AmeFeed.prototype, 'categoriaMuestra', { set(cat) { alimentar(this, cat); } });

for (const tag of ['ame-nieve', 'ame-cuenta-regresiva', 'ame-animaciones']) conMuestra(claseDe(tag), () => {});

function preparar(nodo) {
  if (nodo.nodeType !== 1) return;
  for (const el of [nodo, ...nodo.querySelectorAll('*')]) {
    const iniciar = iniciales.get(claseDe(el.localName));
    if (iniciar && !el._muestra) {
      el._muestra = true;
      iniciar(el);
      // El control «content» del playground vacía el elemento al arrancar: si se queda sin hijos, se vuelve a pintar.
      new MutationObserver(() => {
        if (!el.isConnected || el.childNodes.length) return;
        el._pintado = false;
        el._armado = false;
        if (typeof el.render === 'function') el.render(); else if (typeof el.iniciar === 'function') el.iniciar(); else el.connectedCallback?.();
      }).observe(el, { childList: true });
    }
  }
}
new MutationObserver((cambios) => cambios.forEach((c) => c.addedNodes.forEach(preparar))).observe(document.documentElement, { childList: true, subtree: true });
preparar(document.documentElement);
