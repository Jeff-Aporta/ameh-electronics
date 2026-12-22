// Componentes de dominio de la tienda (prefijo ame-*).
// Cada uno traduce datos del catálogo a etiquetas del kit ISWC; no inventan UI.

import { crear, pesos } from './dom.js';
import { buscarProducto } from './datos.js';

const POR_PAGINA = 24;

/** Quita tildes y pasa a minúsculas: base de la búsqueda. */
const normal = (texto) => String(texto ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Categoría por id. */
const categoriaDe = (datos, id) => datos.categorias.find((c) => c.id === id) ?? { id, nombre: id, icono: 'mdi:shape-outline' };

/** Enlace de WhatsApp con el mensaje armado para un producto. */
function enlaceWhatsapp(datos, producto) {
  const saludo = `Hola ${datos.contacto.asesora.split(' ')[0]}`;
  const texto = producto
    ? `${saludo}, me interesa ${producto.nombre}${producto.referencia ? ` (ref. ${producto.referencia})` : ''} que vi en el catálogo de AMEH Electronics.`
    : `${saludo}, quiero asesoría sobre el catálogo de AMEH Electronics.`;
  return `${datos.contacto.whatsapp}?text=${encodeURIComponent(texto)}`;
}

/** Texto del botón de WhatsApp: asesora y número. */
const textoWa = (datos) => `${datos.contacto.asesora} · ${datos.contacto.telefonoVisible}`;

/** Botón de descarga del catálogo en PDF (lo genera scripts/generar.py). */
const botonPdf = (datos, variante = 'outlined') => crear('iswc-button', { variant: variante, href: datos.pdf, target: '_blank', download: '', clase: 'boton-pdf' },
  crear('iswc-icon', { slot: 'start', icon: 'mdi:file-pdf-box' }), 'Catálogo en PDF');

/** Precio o «Consultar precio» cuando el producto no trae precio de lista. */
function precio(producto, clase = '') {
  return Number.isFinite(producto.precio)
    ? crear('span', { clase: `precio-actual ${clase}` }, pesos(producto.precio))
    : crear('span', { clase: `precio-consultar ${clase}` }, 'Consultar precio');
}

/** Foto del producto o, si no hay, el ícono de su categoría sobre el papel. */
function foto(datos, producto, { clase = '', indice = 0, perezosa = true } = {}) {
  const src = producto.imagenes?.[indice];
  if (src) {
    return crear('iswc-figure', { clase, src, alt: producto.nombre, fit: 'contain', variant: 'plain', loading: perezosa ? 'lazy' : null });
  }
  return crear('div', { clase: `${clase} foto-vacia`, role: 'img', 'aria-label': producto.nombre },
    crear('iswc-icon', { icon: categoriaDe(datos, producto.categoria).icono }),
  );
}

// Ame-producto-card: tarjeta de un producto del catálogo.
export class AmeProductoCard extends HTMLElement {
  set datos(valor) {
    this._datos = valor;
    this.render();
  }

  connectedCallback() {
    this.render();
  }

  render() {
    const { producto, tienda } = this._datos ?? {};
    if (!producto || !tienda) return;
    const ir = () => { location.hash = `#/producto/${producto.id}`; };
    this.replaceChildren(
      crear('article', {
        clase: 'tarjeta', 'data-iswc-surface': 'paper', tabindex: '0',
        'aria-label': `${producto.nombre}, ${Number.isFinite(producto.precio) ? pesos(producto.precio) : 'consultar precio'}`,
        on: {
          click: (evento) => { if (!evento.target.closest('iswc-button')) ir(); },
          keydown: (evento) => { if (evento.key === 'Enter') ir(); },
        },
      },
        crear('div', { clase: 'tarjeta-media' },
          foto(tienda, producto, { clase: 'tarjeta-foto' }),
          producto.obsequio ? crear('span', { clase: 'chip-obsequio' }, crear('iswc-icon', { icon: 'mdi:gift-outline' }), 'Con obsequio') : null,
        ),
        crear('div', { clase: 'tarjeta-cuerpo' },
          crear('div', { clase: 'tarjeta-meta' }, producto.marca, producto.referencia ? ` · ${producto.referencia}` : ''),
          crear('iswc-heading', { level: '3', clase: 'tarjeta-nombre' }, producto.nombre),
          precio(producto),
          crear('div', { clase: 'tarjeta-acciones' },
            crear('iswc-button', { variant: 'filled', href: `#/producto/${producto.id}`, clase: 'boton-ver' }, 'Ver detalle'),
            crear('iswc-button', {
              variant: 'outlined', clase: 'boton-rapido', href: enlaceWhatsapp(tienda, producto), target: '_blank',
              'aria-label': `Preguntar por ${producto.nombre} en WhatsApp`,
            }, crear('iswc-icon', { icon: 'mdi:whatsapp' })),
          ),
        ),
      ),
    );
  }
}

// Ame-galeria: galería de imágenes de un producto.
export class AmeGaleria extends HTMLElement {
  set datos(valor) {
    this._datos = valor;
    this.render();
  }

  connectedCallback() {
    this.render();
  }

  render() {
    const { producto, tienda } = this._datos ?? {};
    if (!producto) return;
    const imagenes = producto.imagenes ?? [];
    if (imagenes.length < 2) {
      this.replaceChildren(crear('div', { clase: 'galeria-una', 'data-iswc-surface': 'paper' }, foto(tienda, producto, { clase: 'foto-galeria', perezosa: false })));
      return;
    }
    this.replaceChildren(
      crear('iswc-carousel', { loop: '', clase: 'galeria', 'aspect-ratio': '1/1' },
        ...imagenes.map((src, indice) => crear('iswc-carousel-item', { label: `Vista ${indice + 1}` },
          crear('iswc-figure', { clase: 'foto-galeria', src, alt: `${producto.nombre}, vista ${indice + 1}`, fit: 'contain', variant: 'plain' }),
        )),
      ),
    );
  }
}

// Ame-inicio: portada con buscador, categorías, destacados y llamado a WhatsApp.
export class AmeInicio extends HTMLElement {
  set datos(valor) {
    this._datos = valor;
    this.render();
  }

  connectedCallback() {
    this.render();
  }

  render() {
    const datos = this._datos;
    if (!datos) return;
    const productos = datos.productos;
    const conFoto = productos.filter((p) => p.imagenes?.length && Number.isFinite(p.precio));
    // Destacados: el producto con foto de mayor precio en cada categoría.
    const destacados = datos.categorias
      .map((c) => conFoto.filter((p) => p.categoria === c.id).sort((a, b) => b.precio - a.precio)[0])
      .filter(Boolean)
      .slice(0, 8);
    const conObsequio = conFoto.filter((p) => p.obsequio).slice(0, 8);
    const marcas = [...new Set(productos.map((p) => p.marca))].sort((a, b) => a.localeCompare(b, 'es'));
    const cuenta = (id) => productos.filter((p) => p.categoria === id).length;
    const movil = window.matchMedia('(max-width: 47.99em)').matches;

    const buscar = crear('iswc-input', {
      clase: 'buscador-portada', label: 'Busca un producto', placeholder: 'Nevera, televisor 55", licuadora…', type: 'search',
    }, crear('iswc-icon', { slot: 'start', icon: 'mdi:magnify' }));
    const irBuscar = () => {
      const q = String(buscar.value ?? '').trim();
      location.hash = q ? `#/catalogo?q=${encodeURIComponent(q)}` : '#/catalogo';
    };
    buscar.addEventListener('keydown', (evento) => { if (evento.key === 'Enter') irBuscar(); });

    const slide = (p) => crear('iswc-carousel-item', { label: p.nombre },
      crear('div', { clase: 'hero-slide', 'data-iswc-surface': 'paper' },
        crear('div', { clase: 'hero-texto' },
          crear('span', { clase: 'hero-pill' }, crear('iswc-icon', { icon: categoriaDe(datos, p.categoria).icono }), categoriaDe(datos, p.categoria).nombre),
          crear('iswc-heading', { level: '2', clase: 'hero-nombre' }, p.nombre),
          crear('div', { clase: 'hero-marca' }, p.marca, p.referencia ? ` · Ref. ${p.referencia}` : ''),
          precio(p, 'precio-grande'),
          p.obsequio ? crear('div', { clase: 'hero-obsequio' }, crear('iswc-icon', { icon: 'mdi:gift-outline' }), p.obsequio) : null,
          crear('div', { clase: 'hero-acciones' },
            crear('iswc-button', { variant: 'filled', href: `#/producto/${p.id}`, clase: 'boton-brillo' }, 'Ver producto', crear('iswc-icon', { slot: 'end', icon: 'mdi:arrow-right' })),
            crear('iswc-button', { variant: 'outlined', href: enlaceWhatsapp(datos, p), target: '_blank' }, crear('iswc-icon', { slot: 'start', icon: 'mdi:whatsapp' }), 'Asesoría'),
          ),
        ),
        crear('div', { clase: 'hero-foto' },
          crear('span', { clase: 'hero-halo' }),
          foto(datos, p, { clase: 'hero-img', perezosa: false }),
        ),
      ),
    );

    const beneficio = (icono, titulo, texto) => crear('div', { clase: 'beneficio revelar', 'data-iswc-surface': 'paper' },
      crear('span', { clase: 'beneficio-icono' }, crear('iswc-icon', { icon: icono })),
      crear('div', {}, crear('strong', {}, titulo), crear('span', {}, texto)),
    );

    this.replaceChildren(
      crear('section', { clase: 'portada revelar' },
        crear('span', { clase: 'sobretitulo' }, datos.eslogan),
        crear('iswc-heading', { level: '1', clase: 'portada-titulo' }, 'Todo para tu hogar, en un solo catálogo'),
        crear('p', { clase: 'portada-texto' }, `${productos.length} productos de ${marcas.length} marcas: neveras, lavadoras, televisores, cocina, audio, tecnología y más.`),
        crear('div', { clase: 'portada-busqueda' },
          buscar,
          crear('iswc-button', { variant: 'filled', on: { click: irBuscar } }, 'Buscar'),
        ),
        botonPdf(datos, 'text'),
      ),
      crear('section', { clase: 'hero' },
        crear('iswc-carousel', { loop: '', autoplay: '6000', 'without-controls': movil, clase: 'hero-carrusel' }, ...destacados.map(slide)),
      ),
      crear('section', { clase: 'beneficios' },
        beneficio('mdi:shape-outline', `${datos.categorias.length} categorías`, 'Del electromenor al nevecón'),
        beneficio('mdi:whatsapp', 'Asesoría por WhatsApp', 'Te respondemos al instante'),
        beneficio('mdi:gift-outline', 'Obsequios', 'En productos seleccionados'),
        beneficio('mdi:tag-outline', 'Precios de lista', `Vigentes en ${datos.vigencia}`),
      ),
      crear('section', { clase: 'bloque' },
        crear('div', { clase: 'bloque-cabeza revelar' },
          crear('span', { clase: 'sobretitulo' }, 'Explora'),
          crear('iswc-heading', { level: '2', clase: 'bloque-titulo' }, 'Categorías'),
        ),
        crear('div', { clase: 'categorias' },
          ...datos.categorias.map((c) => crear('a', { clase: 'categoria revelar', 'data-iswc-surface': 'paper', href: `#/catalogo/${c.id}` },
            crear('span', { clase: 'categoria-icono' }, crear('iswc-icon', { icon: c.icono })),
            crear('span', { clase: 'categoria-nombre' }, c.nombre),
            crear('span', { clase: 'categoria-cuenta' }, `${cuenta(c.id)} productos`),
          )),
        ),
      ),
      conObsequio.length ? crear('section', { clase: 'bloque' },
        crear('div', { clase: 'bloque-cabeza revelar' },
          crear('span', { clase: 'sobretitulo' }, 'Llévate más'),
          crear('iswc-heading', { level: '2', clase: 'bloque-titulo' }, 'Productos con obsequio'),
        ),
        crear('div', { clase: 'rejilla-productos' }, ...conObsequio.map((p) => crear('ame-producto-card', { datos: { producto: p, tienda: datos } }))),
      ) : null,
      crear('section', { clase: 'bloque' },
        crear('div', { clase: 'bloque-cabeza revelar' },
          crear('span', { clase: 'sobretitulo' }, 'Marcas'),
          crear('iswc-heading', { level: '2', clase: 'bloque-titulo' }, 'Trabajamos con las mejores'),
        ),
        crear('div', { clase: 'marcas' },
          ...marcas.map((m) => crear('a', { clase: 'marca-chip', href: `#/catalogo?marca=${encodeURIComponent(m)}` }, m)),
        ),
        crear('div', { clase: 'bloque-pie' },
          crear('iswc-button', { variant: 'outlined', href: '#/catalogo' }, 'Ver todo el catálogo', crear('iswc-icon', { slot: 'end', icon: 'mdi:arrow-right' })),
        ),
      ),
      crear('section', { clase: 'llamado revelar', 'data-iswc-surface': 'paper' },
        crear('iswc-heading', { level: '2', clase: 'llamado-titulo' }, '¿Buscas algo que no ves? Pregúntanos'),
        crear('p', {}, 'Escríbenos por WhatsApp: te confirmamos disponibilidad, obsequios y formas de pago.'),
        crear('div', { clase: 'hero-acciones' },
          crear('iswc-button', { variant: 'filled', href: enlaceWhatsapp(datos), target: '_blank', clase: 'boton-wa' }, crear('iswc-icon', { slot: 'start', icon: 'mdi:whatsapp' }), textoWa(datos)),
          botonPdf(datos),
        ),
      ),
    );
  }
}

// Ame-catalogo: buscador, filtros (categoría, marca, precio, orden) y rejilla paginada.
export class AmeCatalogo extends HTMLElement {
  set datos(valor) {
    this._datos = valor;
    this.render();
  }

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
    this.pintarRejilla();
  }

  armar() {
    this._armado = true;
    const p = this.parametros ?? {};
    const precios = this._datos.productos.map((x) => x.precio).filter(Number.isFinite);
    this._rango = { min: Math.floor(Math.min(...precios) / 100000) * 100000, max: Math.ceil(Math.max(...precios) / 100000) * 100000 };
    this._filtros = {
      q: p.q ?? '', categoria: this.categoriaInicial ?? 'todas', marca: p.marca ?? 'todas',
      min: this._rango.min, max: this._rango.max, orden: 'relevancia', obsequio: false,
    };
    this._mostrar = POR_PAGINA;
    this._panel = this.crearPanel();
    this._rejilla = crear('div', { clase: 'rejilla-productos' });
    this._mas = crear('div', { clase: 'bloque-pie' });
    this._cuenta = crear('iswc-heading', { level: '6', id: 'cuenta-catalogo', clase: 'cuenta-catalogo' }, '');
    this._contenedorEscritorio = crear('div', { clase: 'filtros-escritorio' });
    this._contenedorMovil = crear('div', { clase: 'filtros-movil' });
    this._drawer = crear('iswc-drawer', { label: 'Filtros', clase: 'drawer-filtros' }, this._contenedorMovil);
    const cat = this._filtros.categoria !== 'todas' ? categoriaDe(this._datos, this._filtros.categoria) : null;
    this.replaceChildren(
      crear('div', { clase: 'bloque-cabeza' },
        crear('span', { clase: 'sobretitulo' }, 'Catálogo'),
        crear('iswc-heading', { level: '1', clase: 'bloque-titulo' }, cat ? cat.nombre : 'Todos los productos'),
        botonPdf(this._datos, 'text'),
      ),
      crear('div', { clase: 'catalogo' },
        this._contenedorEscritorio,
        crear('div', { clase: 'catalogo-resultados' },
          crear('div', { clase: 'barra-catalogo' },
            this._buscador,
            crear('iswc-button', { clase: 'boton-filtros', variant: 'outlined', on: { click: () => this._drawer.show() } },
              crear('iswc-icon', { slot: 'start', icon: 'mdi:tune-variant' }), 'Filtros'),
          ),
          this._cuenta,
          this._rejilla,
          this._mas,
        ),
      ),
      this._drawer,
    );
    this.colocarPanel();
  }

  /** Panel de filtros: en escritorio va al lado; en móvil, dentro del drawer. */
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
    const categoria = crear('iswc-select', { label: 'Categoría', id: 'filtro-categoria' },
      opcion('todas', 'Todas', f.categoria), ...datos.categorias.map((c) => opcion(c.id, c.nombre, f.categoria)));
    categoria.addEventListener('iswc-change', (e) => { f.categoria = e.detail.value; this.reiniciar(); });
    const marcas = [...new Set(datos.productos.map((x) => x.marca))].sort((a, b) => a.localeCompare(b, 'es'));
    const marca = crear('iswc-select', { label: 'Marca', id: 'filtro-marca' },
      opcion('todas', 'Todas', f.marca), ...marcas.map((m) => opcion(m, m, f.marca)));
    marca.addEventListener('iswc-change', (e) => { f.marca = e.detail.value; this.reiniciar(); });
    const orden = crear('iswc-select', { label: 'Orden', id: 'filtro-orden' },
      opcion('relevancia', 'Destacados', f.orden), opcion('precio-asc', 'Precio: menor a mayor', f.orden),
      opcion('precio-desc', 'Precio: mayor a menor', f.orden), opcion('nombre', 'Nombre (A-Z)', f.orden));
    orden.addEventListener('iswc-change', (e) => { f.orden = e.detail.value; this.reiniciar(); });
    const deslizador = (label, id, valor, clave) => {
      const s = crear('iswc-slider', { label, id, min: String(this._rango.min), max: String(this._rango.max), step: '100000', prop: { value: valor } });
      s.addEventListener('iswc-change', (e) => { f[clave] = Number(e.detail.value); this.reiniciar(); });
      return s;
    };
    const obsequio = crear('iswc-switch', { id: 'filtro-obsequio' }, 'Solo con obsequio');
    obsequio.addEventListener('iswc-change', () => { f.obsequio = Boolean(obsequio.checked); this.reiniciar(); });
    return crear('div', { clase: 'panel-filtros', 'data-iswc-surface': 'paper' },
      categoria, marca,
      deslizador('Precio mínimo', 'filtro-precio-min', f.min, 'min'),
      deslizador('Precio máximo', 'filtro-precio-max', f.max, 'max'),
      obsequio, orden,
    );
  }

  colocarPanel() {
    if (!this._panel) return;
    const destino = this._medio?.matches ? this._contenedorEscritorio : this._contenedorMovil;
    if (this._panel.parentElement !== destino) destino.replaceChildren(this._panel);
  }

  reiniciar() {
    this._mostrar = POR_PAGINA;
    this.pintarRejilla();
  }

  /** Productos que pasan los filtros, en el orden elegido. */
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
    else lista.sort((a, b) => Number(Boolean(b.imagenes?.length)) - Number(Boolean(a.imagenes?.length)) || Number(Boolean(b.obsequio)) - Number(Boolean(a.obsequio)));
    return lista;
  }

  pintarRejilla() {
    if (!this._rejilla) return;
    const lista = this.filtrados();
    this._cuenta.textContent = `${lista.length} ${lista.length === 1 ? 'producto' : 'productos'}`;
    if (!lista.length) {
      this._rejilla.replaceChildren(crear('iswc-empty-state', {
        icono: 'mdi:magnify', titulo: 'Sin productos con esos filtros', texto: 'Prueba otra búsqueda, otra marca o amplía el rango de precio.',
      }));
      this._mas.replaceChildren();
      return;
    }
    this._rejilla.replaceChildren(...lista.slice(0, this._mostrar).map((x) => crear('ame-producto-card', { datos: { producto: x, tienda: this._datos } })));
    const faltan = lista.length - this._mostrar;
    this._mas.replaceChildren(...(faltan > 0
      ? [crear('iswc-button', { variant: 'outlined', id: 'ver-mas', on: { click: () => { this._mostrar += POR_PAGINA; this.pintarRejilla(); } } },
        `Ver ${Math.min(faltan, POR_PAGINA)} más (quedan ${faltan})`)]
      : []));
  }
}

// Ame-producto: ficha de un producto.
export class AmeProducto extends HTMLElement {
  set datos(valor) {
    this._datos = valor;
    this.render();
  }

  set idProducto(valor) {
    this._id = valor;
    this.render();
  }

  connectedCallback() {
    this.render();
  }

  render() {
    const datos = this._datos;
    if (!datos || !this._id) return;
    const p = buscarProducto(datos, this._id);
    if (!p) {
      this.replaceChildren(crear('iswc-empty-state', {
        icono: 'mdi:help-circle-outline', titulo: 'No encontramos ese producto', texto: 'Vuelve al catálogo para ver los productos disponibles.',
      }));
      return;
    }
    const cat = categoriaDe(datos, p.categoria);
    const relacionados = datos.productos
      .filter((x) => x.id !== p.id && x.categoria === p.categoria && x.imagenes?.length)
      .sort((a, b) => Math.abs((a.precio ?? 0) - (p.precio ?? 0)) - Math.abs((b.precio ?? 0) - (p.precio ?? 0)))
      .slice(0, 4);
    const ficha = [
      ['Marca', p.marca],
      p.linea ? ['Línea', p.linea] : null,
      p.referencia ? ['Referencia', p.referencia] : null,
      p.codigo ? ['Código', p.codigo] : null,
      ...(p.especificaciones ?? []),
    ].filter(Boolean);
    this.replaceChildren(
      crear('iswc-breadcrumb', { label: 'Ruta de navegación' },
        crear('iswc-breadcrumb-item', { href: '#/' }, 'Inicio'),
        crear('iswc-breadcrumb-item', { href: `#/catalogo/${cat.id}` }, cat.nombre),
        crear('iswc-breadcrumb-item', { href: '' }, p.nombre),
      ),
      crear('div', { clase: 'detalle' },
        crear('div', { clase: 'detalle-galeria' }, crear('ame-galeria', { datos: { producto: p, tienda: datos } })),
        crear('div', { clase: 'detalle-info' },
          crear('div', { clase: 'chips' },
            crear('span', { clase: 'chip' }, crear('iswc-icon', { icon: cat.icono }), cat.nombre),
            crear('span', { clase: 'chip' }, crear('iswc-icon', { icon: 'mdi:tag-outline' }), p.marca),
          ),
          crear('iswc-heading', { level: '1', clase: 'detalle-nombre' }, p.nombre),
          p.resumen ? crear('p', { clase: 'detalle-resumen' }, p.resumen) : null,
          crear('div', { clase: 'caja-precio', 'data-iswc-surface': 'paper' },
            precio(p, 'precio-grande'),
            Number.isFinite(p.precio) ? crear('div', { clase: 'caja-nota' }, `Precio de lista vigente en ${datos.vigencia}.`) : null,
            p.obsequio ? crear('div', { clase: 'caja-obsequio' }, crear('iswc-icon', { icon: 'mdi:gift-outline' }), p.obsequio) : null,
            crear('div', { clase: 'acciones-producto' },
              crear('iswc-button', { variant: 'filled', href: enlaceWhatsapp(datos, p), target: '_blank', clase: 'boton-wa boton-brillo' },
                crear('iswc-icon', { slot: 'start', icon: 'mdi:whatsapp' }), `Lo quiero · ${textoWa(datos)}`),
            ),
            crear('div', { clase: 'caja-nota' }, crear('iswc-icon', { icon: 'mdi:check-circle-outline' }), `${datos.contacto.asesora}, tu asesora, te confirma disponibilidad, obsequios y formas de pago.`),
          ),
          crear('iswc-heading', { level: '3', clase: 'sub-titulo' }, 'Características'),
          crear('dl', { clase: 'ficha' },
            ...ficha.flatMap(([k, v]) => [crear('dt', {}, k), crear('dd', {}, v)]),
          ),
        ),
      ),
      relacionados.length ? crear('section', { clase: 'bloque' },
        crear('div', { clase: 'bloque-cabeza' },
          crear('span', { clase: 'sobretitulo' }, 'También te puede interesar'),
          crear('iswc-heading', { level: '2', clase: 'bloque-titulo' }, `Más en ${cat.nombre.toLowerCase()}`),
        ),
        crear('div', { clase: 'rejilla-productos' }, ...relacionados.map((x) => crear('ame-producto-card', { datos: { producto: x, tienda: datos } }))),
      ) : null,
    );
  }
}

// Ame-contacto: datos de contacto (WhatsApp y llamada).
export class AmeContacto extends HTMLElement {
  set datos(valor) {
    this._datos = valor;
    this.render();
  }

  connectedCallback() {
    this.render();
  }

  render() {
    const datos = this._datos;
    if (!datos) return;
    this.replaceChildren(
      crear('div', { clase: 'bloque-cabeza' },
        crear('span', { clase: 'sobretitulo' }, 'Contacto'),
        crear('iswc-heading', { level: '1', clase: 'bloque-titulo' }, 'Hablemos por WhatsApp'),
      ),
      crear('section', { clase: 'llamado', 'data-iswc-surface': 'paper' },
        crear('p', {}, `Te atiende ${datos.contacto.asesora}, tu asesora. Cuéntale qué producto buscas y te responde con precio, disponibilidad y obsequios vigentes.`),
        crear('div', { clase: 'hero-acciones' },
          crear('iswc-button', { variant: 'filled', href: enlaceWhatsapp(datos), target: '_blank', clase: 'boton-wa' },
            crear('iswc-icon', { slot: 'start', icon: 'mdi:whatsapp' }), textoWa(datos)),
          crear('iswc-button', { variant: 'outlined', href: datos.contacto.tel }, crear('iswc-icon', { slot: 'start', icon: 'mdi:phone' }), 'Llamar'),
          botonPdf(datos),
        ),
      ),
    );
  }
}

const definiciones = [
  ['ame-producto-card', AmeProductoCard],
  ['ame-galeria', AmeGaleria],
  ['ame-inicio', AmeInicio],
  ['ame-catalogo', AmeCatalogo],
  ['ame-producto', AmeProducto],
  ['ame-contacto', AmeContacto],
];
for (const [tag, clase] of definiciones) {
  if (!customElements.get(tag)) customElements.define(tag, clase);
}
