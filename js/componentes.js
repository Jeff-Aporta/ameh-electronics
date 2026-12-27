// Componentes de dominio de la tienda (prefijo ame-*).
// Cada uno traduce datos del catálogo a etiquetas del kit ISWC; no inventan UI.

import { crear, pesos } from './dom.js';
import { fallbackSrc, srcsetOf } from './imagenes.js';
import { porTrozos } from './reposo.js';
import { hrefDe, ir, reescribir, estadoActual } from './ruta.js';

const LOTE = 20;
const LOTES_AUTO = 5;
const RELACIONADOS_CARRIL = 12;
const FILAS_FICHA = 8;
const SITIO = (document.querySelector('link[rel="canonical"]')?.href ?? 'https://jeff-aporta.github.io/ameh-electronics/').replace(/[^/]*$/, '');

/** Quita tildes y pasa a minúsculas: base de la búsqueda. */
const normal = (texto) => String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const categoriaDe = (datos, id) => datos.categorias.find((c) => c.id === id) ?? { id, nombre: id, icono: 'mdi:shape-outline' };

const mapas = new WeakMap();
/** Producto por id (índice armado una sola vez por catálogo). */
export function productoPorId(datos, id) {
  if (!mapas.has(datos)) mapas.set(datos, new Map(datos.productos.map((p) => [p.id, p])));
  return mapas.get(datos).get(id) ?? null;
}

/** URL absoluta de la página estática de un producto (la que lleva los metadatos al compartir). */
export const urlProducto = (id) => `${SITIO}p/${id}/`;

/** Enlace interno: `av-link` (plugin frontend-avatar) envuelve un `<a>` con `href` real y navega por `?s=` sin recargar. */
function enlace(estado, props = {}, ...hijos) {
  return crear('av-link', { estado: JSON.stringify(estado) }, crear('a', { ...props, href: hrefDe(estado) }, ...hijos));
}

/** Texto de WhatsApp de un producto: la referencia aparece una sola vez y la URL va en su propia línea. */
export function textoWhatsapp(datos, producto) {
  const saludo = `Hola ${datos.contacto.asesora.split(' ')[0]}`;
  if (!producto) return `${saludo}, quiero asesoría sobre el catálogo de AMEH Electronics.`;
  const ref = producto.referencia && !normal(producto.nombre).includes(normal(producto.referencia)) ? ` (ref. ${producto.referencia})` : '';
  const valor = Number.isFinite(producto.precio) ? ` de ${pesos(producto.precio)}` : '';
  return `${saludo}, me interesa ${producto.nombre}${ref}${valor}, que vi en el catálogo de AMEH Electronics.\n${urlProducto(producto.id)}`;
}

/** Enlace de WhatsApp (producto o general). */
export function enlaceWhatsapp(datos, producto) {
  return `${datos.contacto.whatsapp}?text=${encodeURIComponent(textoWhatsapp(datos, producto))}`;
}

/** Botón de compartir del kit: comparte la página estática del producto (la que lleva los metadatos), nunca el `?s=`. */
export function botonCompartir(datos, producto, clase = '') {
  const precioTxt = Number.isFinite(producto.precio) ? ` · ${pesos(producto.precio)}` : '';
  const boton = crear('iswc-share-button', {
    clase: `compartir ${clase}`.trim(), 'share-title': producto.nombre, url: urlProducto(producto.id),
    text: `${producto.nombre}${precioTxt} · AMEH Electronics (asesora ${datos.contacto.asesora})`, 'aria-label': `Compartir ${producto.nombre}`,
  }, crear('iswc-icon', { icon: 'mdi:share-variant-outline' }));
  boton.addEventListener('iswc-share', (e) => {
    if (e.detail?.how !== 'copied') return;
    const toast = document.querySelector('iswc-toast');
    if (toast?.create) toast.create('Enlace copiado', { type: 'success' });
  });
  return boton;
}

const textoWa = (datos) => `${datos.contacto.asesora} · ${datos.contacto.telefonoVisible}`;

/** Botón de WhatsApp en su verde de marca (`--ame-whatsapp`). */
const botonWa = (href, etiqueta, clase = '', icono = true) => crear('a', { clase: `wa ${clase}`, href, target: '_blank', rel: 'noopener', 'aria-label': etiqueta.length ? null : 'WhatsApp' },
  icono ? crear('iswc-icon', { icon: 'mdi:whatsapp' }) : null, etiqueta ? crear('span', {}, etiqueta) : null);

/** CTA del catálogo PDF: abre en una pestaña nueva, sin `download`. */
const botonPdf = (datos, variante = 'outlined') => crear('iswc-button', { variant: variante, href: datos.pdf, target: '_blank', rel: 'noopener', clase: 'boton-pdf' },
  crear('iswc-icon', { slot: 'start', icon: 'mdi:file-pdf-box' }), 'Catálogo en PDF');

/** Enlace secundario para quien prefiere descargar el PDF. */
const descargarPdf = (datos) => crear('iswc-button', { variant: 'text', href: datos.pdf, download: 'catalogo-ameh.pdf', clase: 'descargar-pdf' },
  crear('iswc-icon', { slot: 'start', icon: 'mdi:download' }), 'Descargar PDF');

/** Precio o «Consultar precio» cuando el producto no trae precio de lista. */
function precio(producto, clase = '') {
  return Number.isFinite(producto.precio)
    ? crear('span', { clase: `precio-actual ${clase}` }, pesos(producto.precio))
    : crear('span', { clase: `precio-consultar ${clase}` }, 'Consultar precio');
}

/** Foto del producto o, si no hay, el ícono de su categoría sobre la vitrina. */
function foto(datos, producto, { clase = '', indice = 0, perezosa = true, sizes = '100vw' } = {}) {
  const src = producto.imagenes?.[indice];
  if (src) {
    const props = {
      // El src es la variante de 640 px: la original pesa 4 veces más y el feed largo se come la memoria.
      clase, src: fallbackSrc(src), alt: producto.nombre, fit: 'contain', variant: 'plain',
      loading: perezosa ? 'lazy' : 'eager', decoding: 'async', srcset: srcsetOf(src), sizes,
    };
    if (!perezosa) props.fetchpriority = 'high';
    return crear('iswc-figure', props);
  }
  return crear('div', { clase: `${clase} foto-vacia`, role: 'img', 'aria-label': producto.nombre },
    crear('iswc-icon', { icon: categoriaDe(datos, producto.categoria).icono }),
  );
}

/** Base: un componente que se pinta cuando tiene `datos`. */
class AmeBase extends HTMLElement {
  set datos(valor) {
    this._datos = valor;
    this.render();
  }

  get datos() {
    return this._datos;
  }

  connectedCallback() {
    this.render();
  }
}

// Ame-producto-card: tarjeta de un producto; toda ella es un enlace a la ficha.
export class AmeProductoCard extends AmeBase {
  render() {
    const { producto, tienda } = this._datos ?? {};
    if (!producto || !tienda) return;
    this.replaceChildren(
      crear('article', { clase: 'tarjeta', 'data-iswc-surface': 'paper' },
        enlace({ v: 'producto', id: producto.id }, {
          clase: 'tarjeta-enlace',
          'aria-label': `${producto.nombre}, ${Number.isFinite(producto.precio) ? pesos(producto.precio) : 'consultar precio'}`,
        },
          crear('div', { clase: 'tarjeta-media' },
            foto(tienda, producto, { clase: 'tarjeta-foto', sizes: '(max-width: 600px) 45vw, 200px' }),
            producto.obsequio ? crear('span', { clase: 'chip-obsequio' }, crear('iswc-icon', { icon: 'mdi:gift-outline' }), 'Obsequio') : null,
          ),
          crear('div', { clase: 'tarjeta-cuerpo' },
            crear('div', { clase: 'tarjeta-meta' }, producto.marca, producto.referencia ? ` · ${producto.referencia}` : ''),
            crear('h3', { clase: 'tarjeta-nombre' }, producto.nombre),
            precio(producto),
            producto.obsequio ? crear('div', { clase: 'tarjeta-obsequio' }, 'Incluye obsequio') : null,
          ),
        ),
        botonCompartir(tienda, producto, 'compartir-tarjeta'),
        botonWa(enlaceWhatsapp(tienda, producto), '', 'wa-redondo'),
      ),
    );
    this.querySelector('.wa').setAttribute('aria-label', `Preguntar por ${producto.nombre} en WhatsApp`);
  }
}

// Ame-feed: rejilla de tarjetas con carga continua (lotes de 20, centinela, esqueletos y «Ver más» de respaldo).
export class AmeFeed extends HTMLElement {
  /** `{ datos, ids, restaurar, clave }`: la lista de ids ya viene ordenada. */
  set config(valor) {
    this._config = valor;
    this.iniciar();
  }

  disconnectedCallback() {
    this._io?.disconnect();
  }

  clave() {
    return `ame:feed:${new URLSearchParams(location.search).get('s') ?? ''}:${this._config?.clave ?? ''}`;
  }

  iniciar() {
    const { datos, ids = [], restaurar = false } = this._config ?? {};
    if (!datos) return;
    this._io?.disconnect();
    this._n = 0;
    this._auto = 0;
    this._rejilla = crear('div', { clase: 'rejilla-productos' });
    this._estado = crear('div', { clase: 'feed-estado', role: 'status', 'aria-live': 'polite' });
    this._pie = crear('div', { clase: 'feed-pie' });
    this._centinela = crear('div', { clase: 'feed-centinela', 'aria-hidden': 'true' });
    this.replaceChildren(this._rejilla, this._centinela, this._pie, this._estado);
    if (!this._escucha) { this._escucha = true; this.addEventListener('av-antes-de-ir', () => this.guardar()); }
    if (!ids.length) {
      this._rejilla.replaceChildren(crear('iswc-empty-state', { icono: 'mdi:magnify', titulo: 'Sin productos con esos filtros', texto: 'Prueba otra búsqueda, otra marca o amplía el rango de precio.' }));
      return;
    }
    let inicial = LOTE;
    let posicion = 0;
    if (restaurar) {
      try {
        const guardado = JSON.parse(sessionStorage.getItem(this.clave()) ?? 'null');
        if (guardado) { inicial = Math.max(LOTE, guardado.n); posicion = guardado.y; }
      } catch { /* sin estado guardado */ }
    }
    this.cargar(inicial, false).then(() => this.pintarPie());
    this._scrollTarget = posicion;
  }

  guardar() {
    try { sessionStorage.setItem(this.clave(), JSON.stringify({ n: this._n, y: window.scrollY })); } catch { /* sin almacenamiento */ }
  }

  /** Lote siguiente; el automático se detiene cada `LOTES_AUTO` lotes y deja el botón «Ver más». */
  siguiente(automatico) {
    const { ids } = this._config;
    if (this._n >= ids.length) return;
    if (automatico && this._auto >= LOTES_AUTO) return;
    this._auto = automatico ? this._auto + 1 : 0;
    this.cargar(LOTE, true).then(() => this.pintarPie());
    // El observador solo avisa cuando cambia la intersección: se re-observa para encadenar lotes si aún cabe.
    if (this._io) { this._io.unobserve(this._centinela); this._io.observe(this._centinela); }
  }

  /** Encola el pintado de un lote: los lotes nunca se pisan (el orden del feed se respeta). */
  cargar(cantidad, anunciar) {
    this._chain = (this._chain ?? Promise.resolve()).then(() => this.paintBatch(cantidad, anunciar));
    return this._chain;
  }

  /** Pinta un lote en trozos cortos (porTrozos): sin tareas largas que peguen el hilo. */
  async paintBatch(cantidad, anunciar) {
    const { datos, ids } = this._config;
    const lote = ids.slice(this._n, this._n + cantidad);
    if (!lote.length) return;
    this._n += lote.length;
    const esqueletos = Array.from({ length: 4 }, () => crear('iswc-skeleton', { clase: 'esqueleto-tarjeta' }));
    this._rejilla.append(...esqueletos);
    const filas = Math.max(1, Math.round(this._rejilla.clientWidth / 200));
    const cards = [];
    await porTrozos(lote, (id, i) => {
      const producto = productoPorId(datos, id);
      if (!producto) return;
      const tarjeta = crear('ame-producto-card', { 'data-id': id, datos: { producto, tienda: datos }, style: `--ame-retraso:${Math.floor(i / filas) * 40}ms` });
      this._rejilla.append(tarjeta);
      cards.push(tarjeta);
    }, { budget: 8 });
    esqueletos.forEach((e) => e.remove());
    if (anunciar && lote.length) this._estado.textContent = `Se cargaron ${lote.length} productos más`;
    // La posición guardada se recupera ya: el bucle la reintenta mientras las fotos dan su alto.
    if (this._scrollTarget) this.restoreScroll();
    await this.waitForImages(cards);
    await this.waitForStableHeight();
    this.observeSentinel();
  }

  /** Espera a que las fotos visibles estén cargadas: sin ellas las tarjetas no tienen alto, el feed salta y el centinela ya está a la vista. */
  async waitForImages(cards) {
    const deadline = performance.now() + 2500;
    while (performance.now() < deadline) {
      const pending = cards
        .map((card) => card.querySelector('iswc-figure')?.shadowRoot?.querySelector('img'))
        .filter((img) => img && !img.complete && img.getBoundingClientRect().top < innerHeight * 2);
      if (!pending.length) return;
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  /** Espera a que las tarjetas pintadas tengan su alto (lo dan las fotos): si no, el centinela ya está a la vista y se carga todo de golpe. */
  async waitForStableHeight() {
    let prevHeight = -1;
    let stable = 0;
    for (let i = 0; i < 120; i += 1) {
      const alto = this._rejilla.offsetHeight;
      if (alto > 0 && alto === prevHeight) {
        stable += 1;
        if (stable >= 10) return;
      } else {
        stable = 0;
      }
      prevHeight = alto;
      await new Promise((r) => requestAnimationFrame(r));
    }
  }

  /** Arma el observador del centinela (una vez): avisa cuando el final del feed está cerca. */
  observeSentinel() {
    if (this._io || !('IntersectionObserver' in window)) return;
    this._io = new IntersectionObserver((entradas) => {
      if (entradas.some((e) => e.isIntersecting)) this.siguiente(true);
    }, { rootMargin: '600px 0px' });
    this._io.observe(this._centinela);
  }

  /** Vuelve a la posición guardada: la altura final tarda (fotos y esqueletos), así que se reintenta unos cuadros. */
  restoreScroll() {
    const posicion = this._scrollTarget;
    if (!posicion) return;
    let attempts = 0;
    const ir = () => {
      window.scrollTo({ top: posicion, behavior: 'instant' });
      if (Math.abs(window.scrollY - posicion) > 2 && attempts++ < 180) requestAnimationFrame(ir);
      else this._scrollTarget = 0;
    };
    requestAnimationFrame(ir);
  }

  pintarPie() {
    const { ids } = this._config;
    if (this._n >= ids.length) {
      this._io?.disconnect();
      this._pie.replaceChildren(
        crear('p', { clase: 'feed-fin' }, `Viste los ${ids.length} productos`),
        crear('iswc-button', { variant: 'outlined', clase: 'volver-arriba', on: { click: () => window.scrollTo({ top: 0 }) } },
          crear('iswc-icon', { slot: 'start', icon: 'mdi:arrow-up' }), 'Volver arriba'),
      );
      return;
    }
    const manual = !this._io || this._auto >= LOTES_AUTO;
    this._pie.replaceChildren(...(manual
      ? [crear('iswc-button', { variant: 'outlined', clase: 'ver-mas', on: { click: () => { this._auto = 0; this.siguiente(false); } } },
        `Ver más (${ids.length - this._n} productos)`)]
      : []));
  }
}

// Ame-galeria: tira deslizable con contador «1/3» y miniaturas verticales en escritorio.
export class AmeGaleria extends AmeBase {
  render() {
    const { producto, tienda } = this._datos ?? {};
    if (!producto) return;
    const imagenes = producto.imagenes ?? [];
    if (imagenes.length < 2) {
      this.replaceChildren(crear('div', { clase: 'galeria-una', 'data-iswc-surface': 'paper' }, foto(tienda, producto, { clase: 'foto-galeria', perezosa: false, sizes: '(max-width: 900px) 100vw, 600px' })));
      return;
    }
    const contador = crear('span', { clase: 'galeria-contador', 'aria-live': 'polite' }, `1/${imagenes.length}`);
    const tira = crear('div', { clase: 'galeria-tira', tabindex: '0', 'aria-label': 'Fotos del producto' },
      ...imagenes.map((src, i) => crear('div', { clase: 'galeria-lamina' },
        crear('iswc-figure', { clase: 'foto-galeria', src, alt: `${producto.nombre}, vista ${i + 1}`, fit: 'contain', variant: 'plain', loading: i ? 'lazy' : 'eager', decoding: 'async', srcset: srcsetOf(src), sizes: '(max-width: 900px) 100vw, 600px' }))));
    const ir = (i) => tira.scrollTo({ left: i * tira.clientWidth, behavior: 'smooth' });
    tira.addEventListener('scroll', () => {
      const i = Math.round(tira.scrollLeft / Math.max(1, tira.clientWidth));
      contador.textContent = `${i + 1}/${imagenes.length}`;
    }, { passive: true });
    this.replaceChildren(crear('div', { clase: 'galeria', 'data-iswc-surface': 'paper' },
      crear('div', { clase: 'galeria-miniaturas' }, ...imagenes.map((src, i) => crear('button', { type: 'button', clase: 'miniatura', 'aria-label': `Ver foto ${i + 1}`, on: { click: () => ir(i) } },
        crear('iswc-figure', { src, alt: '', fit: 'contain', variant: 'plain', loading: 'lazy', decoding: 'async', srcset: srcsetOf(src), sizes: '80px' })))),
      crear('div', { clase: 'galeria-principal' }, tira, contador)));
  }
}

/** Carrusel horizontal de tarjetas. */
const carril = (datos, productos) => crear('div', { clase: 'carril' }, ...productos.map((p) => crear('ame-producto-card', { datos: { producto: p, tienda: datos } })));

/** Cabecera de sección: título y acción a la derecha («Ver todos ›»). */
const seccionCabeza = (titulo, accion) => crear('div', { clase: 'seccion-cabeza' },
  crear('h2', { clase: 'seccion-titulo' }, titulo), accion);

// Ame-inicio: banners, accesos rápidos, obsequios, catálogo PDF y el feed «Para ti».
export class AmeInicio extends AmeBase {
  render() {
    const datos = this._datos;
    if (!datos) return;
    const conFoto = datos.productos.filter((p) => p.imagenes?.length && Number.isFinite(p.precio));
    const destacados = datos.categorias
      .map((c) => conFoto.filter((p) => p.categoria === c.id).sort((a, b) => b.precio - a.precio)[0])
      .filter(Boolean).slice(0, 3);
    const conObsequio = datos.productos.filter((p) => p.obsequio);
    const banner = (p) => crear('iswc-carousel-item', { label: p.nombre },
      crear('div', { clase: 'banner', 'data-iswc-surface': 'paper' },
        crear('div', { clase: 'banner-texto' },
          crear('span', { clase: 'banner-pill' }, categoriaDe(datos, p.categoria).nombre),
          crear('h2', { clase: 'banner-titulo' }, p.nombre),
          precio(p, 'precio-grande'),
          enlace({ v: 'producto', id: p.id }, { clase: 'banner-cta' }, 'Ver producto')),
        crear('div', { clase: 'banner-foto' }, foto(datos, p, { clase: 'banner-img', perezosa: false, sizes: '14rem' }))));
    const bannerPdf = crear('iswc-carousel-item', { label: 'Catálogo en PDF' },
      crear('div', { clase: 'banner', 'data-iswc-surface': 'paper' },
        crear('div', { clase: 'banner-texto' },
          crear('span', { clase: 'banner-pill' }, 'Catálogo'),
          crear('h2', { clase: 'banner-titulo' }, `Todo el catálogo en PDF · precios de lista de ${datos.vigencia}`),
          botonPdf(datos, 'filled')),
        crear('div', { clase: 'banner-foto' }, crear('iswc-icon', { icon: 'mdi:file-pdf-box', clase: 'banner-icono' }))));
    this.replaceChildren(
      crear('section', { clase: 'banners' }, crear('iswc-carousel', { loop: '', autoplay: '6000', clase: 'banners-carrusel' }, ...destacados.map(banner), bannerPdf)),
      crear('nav', { clase: 'accesos', 'aria-label': 'Categorías' },
        ...datos.categorias.map((c) => enlace({ v: 'catalogo', cat: c.id }, { clase: 'acceso' },
          crear('span', { clase: 'acceso-circulo' }, crear('iswc-icon', { icon: c.icono })),
          crear('span', { clase: 'acceso-nombre' }, c.nombre)))),
      conObsequio.length ? crear('section', { clase: 'seccion', 'data-iswc-surface': 'paper' },
        seccionCabeza('Productos con obsequio', enlace({ v: 'catalogo', obsequio: true }, { clase: 'ver-todos' }, 'Ver todos ›')),
        carril(datos, conObsequio.slice(0, RELACIONADOS_CARRIL))) : null,
      crear('section', { clase: 'seccion pdf-tarjeta', 'data-iswc-surface': 'paper' },
        crear('div', {}, crear('h2', { clase: 'seccion-titulo' }, 'Catálogo en PDF'), crear('p', { clase: 'texto-suave' }, `Precios de lista vigentes en ${datos.vigencia}.`)),
        crear('div', { clase: 'pdf-acciones' }, botonPdf(datos, 'filled'), descargarPdf(datos))),
      crear('section', { clase: 'seccion-feed' },
        seccionCabeza('Para ti', enlace({ v: 'catalogo' }, { clase: 'ver-todos' }, 'Ver catálogo ›')),
        crear('ame-feed', { prop: { config: { datos, ids: datos.ordenInicio, restaurar: this.restaurar === true, clave: 'inicio' } } })),
    );
  }
}

// Ame-catalogo: buscador, filtros (categoría, marca, precio, orden) y feed infinito.
export class AmeCatalogo extends AmeBase {
  connectedCallback() {
    this._medio = window.matchMedia('(min-width: 60em)');
    this._alCambiarAncho = () => this.colocarPanel();
    this._medio.addEventListener('change', this._alCambiarAncho);
    this.render();
  }

  disconnectedCallback() {
    this._medio?.removeEventListener('change', this._alCambiarAncho);
  }

  render() {
    if (!this._datos || !this.isConnected) return;
    if (!this._armado) this.armar();
    this.pintar(this.restaurar === true);
  }

  armar() {
    this._armado = true;
    const e = this.estado ?? {};
    const precios = this._datos.productos.map((x) => x.precio).filter(Number.isFinite);
    this._rango = { min: Math.floor(Math.min(...precios) / 100000) * 100000, max: Math.ceil(Math.max(...precios) / 100000) * 100000 };
    this._filtros = {
      q: e.q ?? '', categoria: e.cat ?? 'todas', marca: e.marca ?? 'todas',
      min: e.min ?? this._rango.min, max: e.max ?? this._rango.max, orden: e.orden ?? 'relevancia', obsequio: e.obsequio === true,
    };
    this._panel = this.crearPanel();
    this._feed = crear('ame-feed');
    this._titulo = crear('h1', { clase: 'seccion-titulo titulo-pagina' }, '');
    this._cuenta = crear('p', { id: 'cuenta-catalogo', clase: 'cuenta-catalogo' }, '');
    this._contenedorEscritorio = crear('div', { clase: 'filtros-escritorio' });
    this._contenedorMovil = crear('div', { clase: 'filtros-movil' });
    this._drawer = crear('iswc-drawer', { label: 'Filtros', clase: 'drawer-filtros' }, this._contenedorMovil);
    this.replaceChildren(
      crear('div', { clase: 'catalogo-cabeza' }, this._titulo, botonPdf(this._datos, 'text')),
      crear('div', { clase: 'catalogo' },
        this._contenedorEscritorio,
        crear('div', { clase: 'catalogo-resultados' },
          crear('div', { clase: 'barra-catalogo' }, this._buscador,
            crear('iswc-button', { clase: 'boton-filtros', variant: 'outlined', on: { click: () => this._drawer.show() } }, crear('iswc-icon', { slot: 'start', icon: 'mdi:tune-variant' }), 'Filtros')),
          this._cuenta, this._feed),
      ),
      this._drawer,
    );
    this.colocarPanel();
  }

  crearPanel() {
    const f = this._filtros;
    const datos = this._datos;
    this._buscador = crear('iswc-input', { id: 'filtro-busqueda', clase: 'buscador', label: 'Buscar', placeholder: 'Nombre, marca o referencia', type: 'search', value: f.q },
      crear('iswc-icon', { slot: 'start', icon: 'mdi:magnify' }));
    let espera;
    this._buscador.addEventListener('input', () => {
      clearTimeout(espera);
      espera = setTimeout(() => { f.q = String(this._buscador.value ?? ''); this.reiniciar(); }, 180);
    });
    const opcion = (v, t, actual) => crear('iswc-option', { value: v, selected: v === actual }, t);
    const selector = (label, id, opciones, actual, clave) => {
      const s = crear('iswc-select', { label, id }, ...opciones.map(([v, t]) => opcion(v, t, actual)));
      s.addEventListener('iswc-change', (e) => { f[clave] = e.detail.value; this.reiniciar(); });
      return s;
    };
    const marcas = [...new Set(datos.productos.map((x) => x.marca))].sort((a, b) => a.localeCompare(b, 'es'));
    const categoria = selector('Categoría', 'filtro-categoria', [['todas', 'Todas'], ...datos.categorias.map((c) => [c.id, c.nombre])], f.categoria, 'categoria');
    const marca = selector('Marca', 'filtro-marca', [['todas', 'Todas'], ...marcas.map((m) => [m, m])], f.marca, 'marca');
    const orden = selector('Orden', 'filtro-orden', [['relevancia', 'Destacados'], ['precio-asc', 'Precio: menor a mayor'], ['precio-desc', 'Precio: mayor a menor'], ['nombre', 'Nombre (A-Z)']], f.orden, 'orden');
    const deslizador = (label, id, valor, clave) => {
      const s = crear('iswc-slider', { label, id, min: String(this._rango.min), max: String(this._rango.max), step: '100000', prop: { value: valor } });
      s.addEventListener('iswc-change', (e) => { f[clave] = Number(e.detail.value); this.reiniciar(); });
      return s;
    };
    const obsequio = crear('iswc-switch', { id: 'filtro-obsequio', ...(f.obsequio ? { checked: '' } : {}) }, 'Solo con obsequio');
    obsequio.addEventListener('iswc-change', () => { f.obsequio = Boolean(obsequio.checked); this.reiniciar(); });
    return crear('div', { clase: 'panel-filtros', 'data-iswc-surface': 'paper' },
      categoria, marca, deslizador('Precio mínimo', 'filtro-precio-min', f.min, 'min'), deslizador('Precio máximo', 'filtro-precio-max', f.max, 'max'), obsequio, orden);
  }

  colocarPanel() {
    if (!this._panel) return;
    const destino = this._medio?.matches ? this._contenedorEscritorio : this._contenedorMovil;
    if (this._panel.parentElement !== destino) destino.replaceChildren(this._panel);
  }

  /** Cada cambio de filtro reescribe `?s=` (sin ensuciar el historial) y reinicia el feed. */
  reiniciar() {
    const f = this._filtros;
    const e = { v: 'catalogo' };
    if (f.categoria !== 'todas') e.cat = f.categoria;
    if (f.marca !== 'todas') e.marca = f.marca;
    if (f.q.trim()) e.q = f.q.trim();
    if (f.orden !== 'relevancia') e.orden = f.orden;
    if (f.min > this._rango.min) e.min = f.min;
    if (f.max < this._rango.max) e.max = f.max;
    if (f.obsequio) e.obsequio = true;
    reescribir(e);
    this.pintar(false);
  }

  filtrados() {
    const f = this._filtros;
    const palabras = normal(f.q).split(/\s+/).filter(Boolean);
    const sinFiltroPrecio = f.min <= this._rango.min && f.max >= this._rango.max;
    const lista = this._datos.productos.filter((x) => {
      if (f.categoria !== 'todas' && x.categoria !== f.categoria) return false;
      if (f.marca !== 'todas' && x.marca !== f.marca) return false;
      if (f.obsequio && !x.obsequio) return false;
      if (Number.isFinite(x.precio)) { if (x.precio < f.min || x.precio > f.max) return false; } else if (!sinFiltroPrecio) return false;
      if (palabras.length) {
        const texto = normal(`${x.nombre} ${x.marca} ${x.referencia ?? ''} ${x.linea ?? ''} ${x.codigo ?? ''}`);
        if (!palabras.every((w) => texto.includes(w))) return false;
      }
      return true;
    });
    const valor = (x) => (Number.isFinite(x.precio) ? x.precio : Infinity);
    if (f.orden === 'precio-asc') lista.sort((a, b) => valor(a) - valor(b));
    else if (f.orden === 'precio-desc') lista.sort((a, b) => (Number.isFinite(b.precio) ? b.precio : -1) - (Number.isFinite(a.precio) ? a.precio : -1));
    else if (f.orden === 'nombre') lista.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    else {
      const posicion = new Map(this._datos.ordenInicio.map((id, i) => [id, i]));
      lista.sort((a, b) => posicion.get(a.id) - posicion.get(b.id));
    }
    return lista;
  }

  pintar(restaurar) {
    const lista = this.filtrados();
    const cat = this._filtros.categoria !== 'todas' ? categoriaDe(this._datos, this._filtros.categoria) : null;
    this._titulo.textContent = cat ? cat.nombre : 'Catálogo';
    this._cuenta.textContent = `${lista.length} ${lista.length === 1 ? 'producto' : 'productos'}`;
    this._feed.config = { datos: this._datos, ids: lista.map((x) => x.id), restaurar, clave: 'catalogo' };
  }
}

/** Relacionados de un producto: `data/rel/<id>.json`; si no existe, la misma categoría por cercanía de precio. */
async function relacionadosDe(datos, p) {
  try {
    const r = await fetch(new URL(`../data/rel/${p.id}.json`, import.meta.url));
    if (r.ok) {
      const { rel } = await r.json();
      if (Array.isArray(rel)) return rel.filter((id) => id !== p.id);
    }
  } catch { /* se usa el respaldo */ }
  return datos.productos.filter((x) => x.id !== p.id)
    .sort((a, b) => Number(b.categoria === p.categoria) - Number(a.categoria === p.categoria) || Math.abs((a.precio ?? 0) - (p.precio ?? 0)) - Math.abs((b.precio ?? 0) - (p.precio ?? 0)))
    .map((x) => x.id);
}

// Ame-producto: ficha con caja de compra, barra fija en móvil, relacionados y feed «También te puede interesar».
export class AmeProducto extends AmeBase {
  set idProducto(valor) {
    this._id = valor;
    this.render();
  }

  render() {
    const datos = this._datos;
    if (!datos || !this._id) return;
    const llave = `${this._id}`;
    if (this._pintado === llave) return;
    this._pintado = llave;
    const p = productoPorId(datos, this._id);
    if (!p) {
      this.replaceChildren(crear('iswc-empty-state', { icono: 'mdi:help-circle-outline', titulo: 'No encontramos ese producto', texto: 'Vuelve al catálogo para ver los productos disponibles.' }));
      return;
    }
    const cat = categoriaDe(datos, p.categoria);
    const filas = [['Marca', p.marca], p.linea ? ['Línea', p.linea] : null, p.referencia ? ['Referencia', p.referencia] : null, p.codigo ? ['Código', p.codigo] : null, ...(p.especificaciones ?? [])].filter(Boolean);
    const tabla = crear('dl', { clase: 'ficha' });
    const pintarTabla = (todas) => tabla.replaceChildren(...filas.slice(0, todas ? filas.length : FILAS_FICHA).flatMap(([k, v]) => [crear('dt', {}, k), crear('dd', {}, v)]));
    pintarTabla(false);
    const carrilRel = crear('div', { hidden: '' });
    const feedRel = crear('div', { clase: 'seccion-feed', hidden: '' });
    const wa = enlaceWhatsapp(datos, p);
    this.replaceChildren(
      crear('nav', { clase: 'ruta-miga', 'aria-label': 'Ruta de navegación' },
        enlace({ v: 'inicio' }, {}, 'Inicio'), ' › ', enlace({ v: 'catalogo', cat: cat.id }, {}, cat.nombre), p.linea ? ` › ${p.linea}` : ''),
      crear('div', { clase: 'detalle' },
        crear('h1', { clase: 'detalle-nombre' }, p.nombre),
        crear('div', { clase: 'detalle-galeria' }, crear('ame-galeria', { datos: { producto: p, tienda: datos } })),
        crear('div', { clase: 'caja-compra', 'data-iswc-surface': 'paper' },
          precio(p, 'precio-grande'),
          Number.isFinite(p.precio) ? crear('div', { clase: 'caja-nota' }, `Precio de lista vigente en ${datos.vigencia}`) : null,
          p.obsequio ? crear('div', { clase: 'caja-obsequio' }, crear('iswc-icon', { icon: 'mdi:gift-outline' }), p.obsequio) : null,
          crear('div', { clase: 'acciones-producto' }, botonWa(wa, 'Comprar por WhatsApp', 'wa-grande'), botonCompartir(datos, p, 'compartir-caja'),
            crear('a', { clase: 'llamar', href: datos.contacto.tel }, crear('iswc-icon', { icon: 'mdi:phone' }), 'Llamar')),
          crear('ul', { clase: 'beneficios' },
            crear('li', {}, crear('iswc-icon', { icon: 'mdi:headset' }), `Te asesora ${datos.contacto.asesora}`),
            crear('li', {}, crear('iswc-icon', { icon: 'mdi:check-circle-outline' }), 'Te confirma disponibilidad y formas de pago'))),
      ),
      crear('section', { clase: 'seccion', 'data-iswc-surface': 'paper' },
        crear('h2', { clase: 'seccion-titulo' }, 'Características principales'), tabla,
        filas.length > FILAS_FICHA ? crear('iswc-button', { variant: 'text', clase: 'ver-todas', on: { click: (e) => { pintarTabla(true); e.currentTarget.remove(); } } }, `Ver todas (${filas.length})`) : null),
      p.resumen ? crear('section', { clase: 'seccion', 'data-iswc-surface': 'paper' }, crear('h2', { clase: 'seccion-titulo' }, 'Descripción'), crear('p', { clase: 'descripcion' }, p.resumen)) : null,
      carrilRel, feedRel,
      crear('div', { clase: 'barra-compra', 'data-iswc-surface': 'paper' },
        botonWa(wa, 'Comprar por WhatsApp', 'wa-barra'), botonCompartir(datos, p, 'compartir-barra'), crear('a', { clase: 'llamar', href: datos.contacto.tel, 'aria-label': 'Llamar' }, crear('iswc-icon', { icon: 'mdi:phone' }))),
    );
    relacionadosDe(datos, p).then((ids) => {
      if (this._pintado !== llave) return;
      const lista = ids.map((id) => productoPorId(datos, id)).filter(Boolean);
      carrilRel.hidden = false;
      carrilRel.className = 'seccion seccion-rel';
      carrilRel.dataset.iswcSurface = 'paper';
      carrilRel.replaceChildren(crear('h2', { clase: 'seccion-titulo' }, 'Productos relacionados'), carril(datos, lista.slice(0, RELACIONADOS_CARRIL)));
      feedRel.hidden = false;
      feedRel.replaceChildren(crear('h2', { clase: 'seccion-titulo' }, 'También te puede interesar'),
        crear('ame-feed', { prop: { config: { datos, ids: lista.map((x) => x.id), restaurar: false, clave: `rel-${p.id}` } } }));
    });
  }
}

// Ame-contacto: datos de contacto (WhatsApp y llamada) y el PDF.
export class AmeContacto extends AmeBase {
  render() {
    const datos = this._datos;
    if (!datos) return;
    this.replaceChildren(
      crear('h1', { clase: 'seccion-titulo titulo-pagina' }, 'Hablemos por WhatsApp'),
      crear('section', { clase: 'seccion llamado', 'data-iswc-surface': 'paper' },
        crear('p', {}, `Te atiende ${datos.contacto.asesora}, tu asesora. Cuéntale qué producto buscas y te responde con precio, disponibilidad y obsequios vigentes.`),
        crear('div', { clase: 'pdf-acciones' },
          botonWa(enlaceWhatsapp(datos), textoWa(datos), 'wa-grande'),
          crear('a', { clase: 'llamar', href: datos.contacto.tel }, crear('iswc-icon', { icon: 'mdi:phone' }), 'Llamar'),
          botonPdf(datos), descargarPdf(datos)),
      ),
    );
  }
}

// Ame-cabecera: logo, buscador y chips de categorías (se oculta al bajar y reaparece al subir).
export class AmeCabecera extends AmeBase {
  render() {
    const datos = this._datos;
    if (!datos || this._pintado) return;
    this._pintado = true;
    const buscador = crear('iswc-input', { clase: 'cab-buscador', placeholder: 'Buscar en AMEH', type: 'search', 'aria-label': 'Buscar en AMEH' },
      crear('iswc-icon', { slot: 'start', icon: 'mdi:magnify' }));
    const buscar = () => {
      const q = String(buscador.value ?? '').trim();
      ir(q ? { v: 'catalogo', q } : { v: 'catalogo' });
    };
    buscador.addEventListener('keydown', (e) => { if (e.key === 'Enter') buscar(); });
    this.replaceChildren(
      crear('div', { clase: 'cab-fila', 'data-iswc-surface': 'bar' },
        enlace({ v: 'inicio' }, { clase: 'marca', 'aria-label': 'AMEH Electronics, inicio' },
          crear('iswc-icon', { clase: 'marca-icono', icon: 'mdi:lightning-bolt-circle' }), crear('span', { clase: 'marca-nombre' }, 'AMEH')),
        buscador,
        crear('iswc-theme-toggle', { slot: 'actions', scope: 'root', dark: '', clase: 'cab-tema' }),
        botonWa(datos.contacto.whatsapp, '', 'wa-redondo wa-cab'),
      ),
      crear('iswc-adaptive-menu', { clase: 'cab-chips', 'data-iswc-surface': 'bar', label: 'Categorías', 'more-label': 'Más' },
        enlace({ v: 'catalogo' }, { clase: 'chip-cat' }, 'Todas'),
        ...datos.categorias.map((c) => enlace({ v: 'catalogo', cat: c.id }, { clase: 'chip-cat', 'data-cat': c.id }, crear('iswc-icon', { icon: c.icono }), c.nombre)),
        crear('a', { clase: 'chip-cat solo-escritorio', href: datos.pdf, target: '_blank', rel: 'noopener' }, 'Catálogo PDF'),
        enlace({ v: 'contacto' }, { clase: 'chip-cat solo-escritorio' }, 'Contacto')),
    );
    this.buscador = buscador;
    let anterior = window.scrollY;
    window.addEventListener('scroll', () => {
      const y = window.scrollY;
      if (Math.abs(y - anterior) < 8) return;
      this.classList.toggle('chips-ocultos', y > anterior && y > 120);
      anterior = y;
    }, { passive: true });
  }

  /** Marca la categoría activa y refleja la búsqueda en el campo. */
  marcar(estado) {
    this.querySelectorAll('.chip-cat').forEach((a) => {
      const activa = estado.v === 'catalogo' && (a.dataset.cat ? a.dataset.cat === estado.cat : !a.dataset.cat && !a.classList.contains('solo-escritorio') && !estado.cat);
      a.toggleAttribute('data-activo', activa);
      if (activa) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    this.querySelector('iswc-adaptive-menu')?.redistribuir?.();
    if (this.buscador) this.buscador.value = estado.v === 'catalogo' ? (estado.q ?? '') : '';
  }
}

// Ame-nav-inferior (solo móvil): Inicio, Categorías (drawer), Catálogo PDF y WhatsApp.
export class AmeNavInferior extends AmeBase {
  render() {
    const datos = this._datos;
    if (!datos || this._pintado) return;
    this._pintado = true;
    const drawer = crear('iswc-drawer', { label: 'Categorías', placement: 'bottom' },
      crear('div', { clase: 'lista-categorias' }, ...datos.categorias.map((c) => enlace({ v: 'catalogo', cat: c.id }, { clase: 'lista-cat', on: { click: () => drawer.hide?.() } },
        crear('iswc-icon', { icon: c.icono }), c.nombre))));
    const pestana = (icono, texto, props, hijo) => crear(props.href ? 'a' : 'button', { type: props.href ? null : 'button', clase: 'pestana', ...props }, crear('iswc-icon', { icon: icono }), crear('span', {}, texto), hijo);
    this.replaceChildren(
      crear('nav', { clase: 'nav-fila', 'data-iswc-surface': 'bar', 'aria-label': 'Navegación principal' },
        enlace({ v: 'inicio' }, { clase: 'pestana', 'data-pestana': 'inicio' }, crear('iswc-icon', { icon: 'mdi:home-outline' }), crear('span', {}, 'Inicio')),
        pestana('mdi:view-grid-outline', 'Categorías', { on: { click: () => drawer.show() } }),
        pestana('mdi:file-pdf-box', 'Catálogo PDF', { href: datos.pdf, target: '_blank', rel: 'noopener' }),
        pestana('mdi:whatsapp', 'WhatsApp', { href: enlaceWhatsapp(datos), target: '_blank', rel: 'noopener', clase: 'pestana pestana-wa' })),
      drawer,
    );
  }

  marcar(estado) {
    this.toggleAttribute('hidden', estado.v === 'producto');
    this.querySelector('[data-pestana="inicio"]')?.toggleAttribute('data-activo', estado.v === 'inicio');
  }
}

// Ame-pie: marca, categorías y contacto, con tema, paleta y animaciones.
export class AmePie extends AmeBase {
  render() {
    const datos = this._datos;
    if (!datos || this._pintado) return;
    this._pintado = true;
    this.replaceChildren(crear('div', { clase: 'pie', 'data-iswc-surface': 'bar' }, crear('div', { clase: 'pie-rejilla' },
      crear('div', { clase: 'pie-col' },
        crear('span', { clase: 'marca marca-pie' }, crear('iswc-icon', { clase: 'marca-icono', icon: 'mdi:lightning-bolt-circle' }), crear('span', { clase: 'marca-nombre' }, 'AMEH'), crear('span', { clase: 'marca-sub' }, 'ELECTRONICS')),
        crear('p', { clase: 'pie-eslogan' }, 'Tecnología y hogar en un solo lugar.'),
        crear('div', { clase: 'pie-modo' },
          crear('iswc-palette-selector', { scope: 'root', 'aria-label': 'Paleta de color' }), crear('iswc-theme-toggle', { scope: 'root', dark: '' }), crear('ame-animaciones'))),
      crear('div', { clase: 'pie-col' }, crear('strong', { clase: 'pie-titulo' }, 'Catálogo'),
        ...datos.categorias.slice(0, 4).map((c) => enlace({ v: 'catalogo', cat: c.id }, { clase: 'pie-enlace' }, c.nombre))),
      crear('div', { clase: 'pie-col' }, crear('strong', { clase: 'pie-titulo' }, 'Contacto'),
        crear('a', { clase: 'pie-enlace', href: datos.contacto.whatsapp, target: '_blank', rel: 'noopener' }, crear('iswc-icon', { icon: 'mdi:whatsapp' }), textoWa(datos)),
        enlace({ v: 'contacto' }, { clase: 'pie-enlace' }, crear('iswc-icon', { icon: 'mdi:email-outline' }), 'Escríbenos'),
        crear('a', { clase: 'pie-enlace', href: datos.pdf, target: '_blank', rel: 'noopener' }, crear('iswc-icon', { icon: 'mdi:file-pdf-box' }), 'Catálogo en PDF'),
        descargarPdf(datos))),
    ), botonWa(enlaceWhatsapp(datos), '', 'wa-redondo wa-flotante'));
  }
}

const definiciones = [
  ['ame-producto-card', AmeProductoCard],
  ['ame-feed', AmeFeed],
  ['ame-galeria', AmeGaleria],
  ['ame-inicio', AmeInicio],
  ['ame-catalogo', AmeCatalogo],
  ['ame-producto', AmeProducto],
  ['ame-contacto', AmeContacto],
  ['ame-cabecera', AmeCabecera],
  ['ame-nav-inferior', AmeNavInferior],
  ['ame-pie', AmePie],
];
for (const [tag, clase] of definiciones) {
  if (!customElements.get(tag)) customElements.define(tag, clase);
}

export { estadoActual };
