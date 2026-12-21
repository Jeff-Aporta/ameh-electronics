// Componentes de dominio de la tienda (prefijo fra-*).
// Cada uno traduce datos del catálogo a etiquetas del kit ISWC; no inventan UI.

import { crear, pesos } from './dom.js';
import {
  agregarLinea,
  cambiarCantidad,
  guardarPedido,
  leerPedido,
  lineasCarrito,
  quitarLinea,
  totalLineas,
  vaciarCarrito,
} from './carrito.js';
import { buscarProducto } from './datos.js';

/** Avisa con un aviso flotante del kit. */
function avisar(mensaje, color = 'success') {
  const shell = document.getElementById('shell');
  if (shell && typeof shell.toast === 'function') shell.toast(mensaje, { color });
}

/** Texto del bono de un producto (modelo y valor o texto). */
function textoBono(bono) {
  if (!bono) return null;
  const valor = bono.valor ? pesos(bono.valor) : bono.texto;
  return `BONO MODELO ${bono.modelo} ${valor}`;
}

// Fra-precio: precio anterior tachado, precio actual en grande y ahorro.
export class FraPrecio extends HTMLElement {
  connectedCallback() {
    this.render();
  }

  set datos(valor) {
    this._datos = valor ?? {};
    this.render();
  }

  render() {
    const { antes, ahora, grande } = this._datos ?? {};
    this.classList.toggle('grande', Boolean(grande));
    const partes = [];
    if (Number.isFinite(antes)) {
      partes.push(crear('span', { clase: 'precio-antes' }, pesos(antes)));
    }
    if (Number.isFinite(ahora)) {
      partes.push(crear('span', { clase: 'precio-actual', 'data-contar': grande ? String(ahora) : null }, pesos(ahora)));
    }
    this.replaceChildren(...partes);
  }
}

/** ¿Está activo el carrito? Se apaga desde data/productos.json → tienda.carrito. */
const conCarrito = () => document.documentElement.dataset.carrito === 'si';

/** Ahorro y porcentaje de descuento de una moto. */
function ahorro(moto) {
  if (!Number.isFinite(moto.antes)) return null;
  const valor = moto.antes - moto.ahora;
  return { valor, pct: Math.round((valor / moto.antes) * 100) };
}

const CATEGORIAS = { calle: 'Calle', 'doble-proposito': 'Doble propósito' };

/** Enlace de WhatsApp con el mensaje armado para una moto. */
function enlaceWhatsapp(moto) {
  const texto = moto ? `Hola, me interesa la ${moto.nombre} que vi en la tienda Fratelli.` : 'Hola, quiero asesoría sobre las motos Fratelli.';
  return `https://wa.me/573004832643?text=${encodeURIComponent(texto)}`;
}

/** Cinta verde de bono con destello. */
function cinta(moto, clase = '') {
  const bono = textoBono(moto.bono);
  if (moto.preventa) return crear('span', { clase: `cinta cinta-preventa ${clase}` }, 'PRECIO PREVENTA');
  return bono ? crear('span', { clase: `cinta ${clase}` }, bono) : null;
}

// Fra-moto-card: tarjeta de un producto del catálogo.
export class FraMotoCard extends HTMLElement {
  connectedCallback() {
    this.render();
  }

  set datos(valor) {
    this._datos = valor;
    this.render();
  }

  render() {
    const moto = this._datos;
    if (!moto) {
      this.replaceChildren();
      return;
    }
    const descuento = ahorro(moto);
    const ir = () => { location.hash = `#/moto/${moto.id}`; };
    this.classList.add('revelar');
    this.replaceChildren(
      crear('article', {
        clase: 'tarjeta', 'data-iswc-surface': 'paper',
        tabindex: '0',
        'aria-label': `${moto.nombre}, ${pesos(moto.ahora)}`,
        on: {
          click: (evento) => { if (!evento.target.closest('iswc-button')) ir(); },
          keydown: (evento) => { if (evento.key === 'Enter') ir(); },
        },
      },
        crear('div', { clase: 'tarjeta-media' },
          crear('iswc-figure', {
            clase: 'tarjeta-foto',
            src: moto.imagenes[0],
            alt: `Moto ${moto.nombre}`,
            fit: 'cover',
            variant: 'plain',
            loading: 'lazy',
          }),
          descuento ? crear('span', { clase: 'chip-descuento' }, `-${descuento.pct}%`) : null,
          moto.preventa ? crear('span', { clase: 'chip-descuento chip-nuevo' }, 'NUEVA') : null,
          crear('span', { clase: 'chip-categoria' }, CATEGORIAS[moto.categoria] ?? moto.categoria),
        ),
        crear('div', { clase: 'tarjeta-cuerpo' },
          crear('div', { clase: 'tarjeta-meta' }, `${moto.cc} cc · ${moto.color}`),
          crear('iswc-heading', { level: '3', clase: 'tarjeta-nombre' }, moto.nombre),
          cinta(moto, 'cinta-mini'),
          crear('fra-precio', { datos: { antes: moto.antes, ahora: moto.ahora } }),
          descuento
            ? crear('div', { clase: 'tarjeta-ahorro' }, crear('iswc-icon', { icon: 'mdi:tag-heart' }), `Ahorras ${pesos(descuento.valor)}`)
            : crear('div', { clase: 'tarjeta-ahorro' }, crear('iswc-icon', { icon: moto.preventa ? 'mdi:rocket-launch' : 'mdi:file-document-check' }), moto.preventa ? 'Reserva la tuya antes que nadie' : (moto.bono?.texto ?? 'Precio especial')),
          crear('div', { clase: 'tarjeta-acciones' },
            crear('iswc-button', { variant: 'filled', href: `#/moto/${moto.id}`, clase: 'boton-ver' }, 'Ver moto'),
            conCarrito() ? crear('iswc-button', {
              variant: 'outlined',
              clase: 'boton-rapido',
              'aria-label': `Agregar ${moto.nombre} al carrito`,
              on: { click: () => { agregarLinea(moto.id, 1); avisar(`${moto.nombre} agregada al carrito`); } },
            }, crear('iswc-icon', { icon: 'mdi:cart-plus' })) : crear('iswc-button', {
              variant: 'outlined',
              clase: 'boton-rapido boton-wa-icono',
              href: enlaceWhatsapp(moto),
              target: '_blank',
              'aria-label': `Preguntar por ${moto.nombre} en WhatsApp`,
            }, crear('iswc-icon', { icon: 'mdi:whatsapp' })),
          ),
        ),
      ),
    );
  }
}

// Fra-galeria: galería de imágenes de un producto.
export class FraGaleria extends HTMLElement {
  connectedCallback() {
    this.render();
  }

  set datos(valor) {
    this._datos = valor;
    this.render();
  }

  render() {
    const imagenes = this._datos?.imagenes ?? [];
    const nombre = this._datos?.nombre ?? 'moto';
    this.replaceChildren(
      crear('iswc-carousel', { loop: '', clase: 'galeria', 'aspect-ratio': '4/3' },
        ...imagenes.map((src, indice) => crear('iswc-carousel-item', { label: `Vista ${indice + 1}` },
          crear('iswc-figure', {
            clase: 'foto-galeria',
            src,
            alt: `${nombre}, vista ${indice + 1}`,
            fit: 'contain',
            variant: 'plain',
          }),
        )),
      ),
    );
  }
}

// Fra-inicio: hero animado, beneficios, categorías, ofertas y llamado a WhatsApp.
export class FraInicio extends HTMLElement {
  connectedCallback() {
    this.render();
  }

  set datos(valor) {
    this._datos = valor;
    this.render();
  }

  render() {
    const datos = this._datos;
    if (!datos) return;
    const productos = datos.productos;
    const promos = [...productos].sort((a, b) => (ahorro(b)?.valor ?? 0) - (ahorro(a)?.valor ?? 0));
    const mayorBono = Math.max(...productos.map((m) => m.bono?.valor ?? 0));
    const ofertas = promos.filter((m) => ahorro(m)).slice(0, 4);
    const preventa = productos.find((m) => m.preventa);
    const fotoCategoria = (cat) => productos.find((m) => m.categoria === cat)?.imagenes[0];
    const movil = window.matchMedia('(max-width: 47.99em)').matches;

    const slide = (moto) => {
      const d = ahorro(moto);
      return crear('iswc-carousel-item', { label: `Promoción ${moto.nombre}` },
        crear('div', { clase: 'hero-slide', 'data-iswc-surface': 'paper' },
          // Versión de fondo: la misma foto cubre toda la lámina, difuminada y velada con el papel.
          crear('div', { clase: 'hero-fondo', 'aria-hidden': 'true' },
            crear('iswc-figure', { src: moto.imagenes[0], alt: '', fit: 'cover', variant: 'plain', clase: 'hero-fondo-img' }),
          ),
          crear('div', { clase: 'hero-texto' },
            crear('span', { clase: 'hero-pill' }, crear('iswc-icon', { icon: 'mdi:snowflake' }), 'Temporada navideña'),
            crear('iswc-heading', { level: '2', clase: 'hero-nombre' }, moto.nombre),
            crear('div', { clase: 'hero-eslogan' }, datos.eslogan),
            cinta(moto, 'cinta-hero'),
            crear('fra-precio', { datos: { antes: moto.antes, ahora: moto.ahora, grande: true } }),
            d ? crear('div', { clase: 'hero-ahorro' }, `Ahorras ${pesos(d.valor)} · ${d.pct}% menos`) : null,
            crear('div', { clase: 'hero-acciones' },
              crear('iswc-button', { variant: 'filled', href: `#/moto/${moto.id}`, clase: 'boton-brillo' }, 'La quiero', crear('iswc-icon', { slot: 'end', icon: 'mdi:arrow-right' })),
              crear('iswc-button', { variant: 'outlined', href: enlaceWhatsapp(moto), target: '_blank' }, crear('iswc-icon', { slot: 'start', icon: 'mdi:whatsapp' }), 'Asesoría'),
            ),
          ),
          crear('div', { clase: 'hero-foto' },
            crear('span', { clase: 'hero-halo' }),
            crear('iswc-figure', { src: moto.imagenes[0], alt: `Moto ${moto.nombre}`, fit: 'cover', variant: 'plain', ratio: '16/10', clase: 'hero-img' }),
          ),
        ),
      );
    };

    const beneficio = (icono, titulo, texto) => crear('div', { clase: 'beneficio revelar', 'data-iswc-surface': 'paper' },
      crear('span', { clase: 'beneficio-icono' }, crear('iswc-icon', { icon: icono })),
      crear('div', {}, crear('strong', {}, titulo), crear('span', {}, texto)),
    );

    const categoria = (cat, titulo, texto) => crear('a', { clase: 'categoria revelar', 'data-iswc-surface': 'custom', href: `#/catalogo/${cat}` },
      crear('iswc-figure', { src: fotoCategoria(cat), alt: titulo, fit: 'cover', variant: 'plain', clase: 'categoria-foto' }),
      crear('div', { clase: 'categoria-texto' },
        crear('iswc-heading', { level: '3', clase: 'categoria-titulo' }, titulo),
        crear('span', {}, texto),
        crear('span', { clase: 'categoria-ir' }, 'Ver motos', crear('iswc-icon', { icon: 'mdi:arrow-right' })),
      ),
    );

    const avisos = [
      `Bonos de diciembre hasta ${pesos(mayorBono)}`,
      'Escríbenos por WhatsApp al 300 483 2643',
      'XE 200 en preventa',
      'La moto que va contigo',
    ];

    this.replaceChildren(
      crear('div', { clase: 'marquesina', 'aria-hidden': 'true' },
        crear('div', { clase: 'marquesina-pista' },
          ...[...avisos, ...avisos].map((t) => crear('span', {}, crear('iswc-icon', { icon: 'mdi:star' }), t)),
        ),
      ),
      crear('section', { clase: 'hero' },
        crear('iswc-carousel', { loop: '', autoplay: '6000', 'aspect-ratio': movil ? '3/5.6' : '16/7', 'without-controls': movil, clase: 'hero-carrusel' },
          ...promos.map(slide),
        ),
      ),
      crear('section', { clase: 'beneficios' },
        beneficio('mdi:gift-outline', 'Bonos de temporada', `Hasta ${pesos(mayorBono)} de descuento`),
        beneficio('mdi:whatsapp', 'Asesoría por WhatsApp', 'Te respondemos al instante'),
        beneficio('mdi:storefront-outline', 'Recoge o recibe', 'En tienda o en tu casa'),
        beneficio('mdi:check-circle-outline', 'Compra segura', 'Separa tu moto sin pagar en línea'),
      ),
      crear('section', { clase: 'bloque' },
        crear('div', { clase: 'bloque-cabeza revelar' },
          crear('span', { clase: 'sobretitulo' }, 'Encuentra tu estilo'),
          crear('iswc-heading', { level: '2', clase: 'bloque-titulo' }, '¿Ciudad o aventura?'),
        ),
        crear('div', { clase: 'categorias' },
          categoria('calle', 'Calle', 'Ágiles, económicas y listas para el día a día.'),
          categoria('doble-proposito', 'Doble propósito', 'Para la ciudad, la trocha y el paseo del fin de semana.'),
        ),
      ),
      crear('section', { clase: 'bloque' },
        crear('div', { clase: 'bloque-cabeza revelar' },
          crear('span', { clase: 'sobretitulo' }, 'Ofertas de diciembre'),
          crear('iswc-heading', { level: '2', clase: 'bloque-titulo' }, 'El mayor ahorro del año'),
          crear('fra-cuenta-regresiva', {}),
        ),
        crear('div', { clase: 'rejilla-motos' }, ...ofertas.map((moto) => crear('fra-moto-card', { datos: moto }))),
        crear('div', { clase: 'bloque-pie' },
          crear('iswc-button', { variant: 'outlined', href: '#/catalogo' }, 'Ver todo el catálogo', crear('iswc-icon', { slot: 'end', icon: 'mdi:arrow-right' })),
        ),
      ),
      preventa ? crear('section', { clase: 'destacada revelar', 'data-iswc-surface': 'paper' },
        crear('div', { clase: 'destacada-texto' },
          crear('span', { clase: 'sobretitulo' }, 'Lanzamiento'),
          crear('iswc-heading', { level: '2', clase: 'destacada-titulo' }, preventa.nombre),
          crear('p', {}, 'Doble propósito de 200 cc con freno combinado CBS, luces DRL y tacómetro digital. Sé de los primeros en tenerla.'),
          crear('fra-precio', { datos: { ahora: preventa.ahora, grande: true } }),
          crear('div', { clase: 'hero-acciones' },
            crear('iswc-button', { variant: 'filled', href: `#/moto/${preventa.id}`, clase: 'boton-brillo' }, 'Reservar en preventa'),
          ),
        ),
        crear('iswc-figure', { src: preventa.imagenes[0], alt: preventa.nombre, fit: 'cover', variant: 'plain', ratio: '16/10', clase: 'destacada-foto' }),
      ) : null,
      crear('section', { clase: 'llamado revelar', 'data-iswc-surface': 'paper' },
        crear('iswc-heading', { level: '2', clase: 'llamado-titulo' }, '¿Tienes dudas? Un asesor te ayuda ya'),
        crear('p', {}, 'Escríbenos por WhatsApp y te contamos bonos, colores disponibles y formas de pago.'),
        crear('div', { clase: 'hero-acciones' },
          crear('iswc-button', { variant: 'filled', href: enlaceWhatsapp(), target: '_blank', clase: 'boton-wa' }, crear('iswc-icon', { slot: 'start', icon: 'mdi:whatsapp' }), 'Escribir al 300 483 2643'),
        ),
      ),
    );
  }
}

// Fra-catalogo: filtros (categoría, precio, cilindraje, orden) y rejilla.
export class FraCatalogo extends HTMLElement {
  connectedCallback() {
    this._medio = window.matchMedia('(min-width: 60em)');
    this._alCambiarAncho = () => this.colocarPanel();
    this._medio.addEventListener('change', this._alCambiarAncho);
    this.render();
    this.colocarPanel();
  }

  disconnectedCallback() {
    if (this._medio && this._alCambiarAncho) this._medio.removeEventListener('change', this._alCambiarAncho);
  }

  set datos(valor) {
    this._datos = valor;
    this.render();
  }

  render() {
    if (!this._datos) return;
    if (!this._armado) this.armar();
    this.pintarRejilla();
  }

  armar() {
    this._armado = true;
    const precios = this.rangoPrecios();
    this._filtros = {
      categoria: this.categoriaInicial ?? 'todas',
      cc: 'todos',
      min: precios.min,
      max: precios.max,
      orden: 'precio-asc',
    };
    this._panel = this.crearPanel();
    this._rejilla = crear('div', { clase: 'rejilla-motos' });
    this._contenedorEscritorio = crear('div', { clase: 'filtros-escritorio' });
    this._contenedorMovil = crear('div', { clase: 'filtros-movil' });
    this._drawer = crear('iswc-drawer', { label: 'Filtros', clase: 'drawer-filtros' }, this._contenedorMovil);
    this.replaceChildren(
      crear('div', { clase: 'bloque-cabeza' },
        crear('span', { clase: 'sobretitulo' }, 'Bonos de diciembre'),
        crear('iswc-heading', { level: '1', clase: 'bloque-titulo' }, 'Catálogo de motos'),
      ),
      crear('div', { clase: 'barra-catalogo' },
        crear('iswc-button', {
          clase: 'boton-filtros',
          variant: 'outlined',
          on: { click: () => this._drawer.show() },
        }, 'Filtros'),
        this._contenedorEscritorio,
      ),
      this._drawer,
      crear('iswc-heading', { level: '6', id: 'cuenta-catalogo', clase: 'cuenta-catalogo' }, ''),
      this._rejilla,
    );
    this.colocarPanel();
  }

  /** Rango de precios del catálogo redondeado a pasos de 100.000. */
  rangoPrecios() {
    const precios = this._datos.productos.map((moto) => moto.ahora);
    const min = Math.floor(Math.min(...precios) / 100000) * 100000;
    const max = Math.ceil(Math.max(...precios) / 100000) * 100000;
    return { min, max };
  }

  /** Panel de filtros: en escritorio va en línea; en móvil, dentro del drawer. */
  crearPanel() {
    const precios = this.rangoPrecios();
    const categoria = crear('iswc-select', { label: 'Categoría', id: 'filtro-categoria' },
      ...[['todas', 'Todas'], ['calle', 'Calle'], ['doble-proposito', 'Doble propósito']].map(([v, t]) =>
        crear('iswc-option', { value: v, selected: v === this._filtros.categoria }, t)),
    );
    categoria.addEventListener('iswc-change', (evento) => {
      this._filtros.categoria = evento.detail.value;
      this.pintarRejilla();
    });
    const cilindraje = crear('iswc-select', { label: 'Cilindraje', id: 'filtro-cilindraje' },
      crear('iswc-option', { value: 'todos', selected: '' }, 'Todos'),
      crear('iswc-option', { value: '100' }, '100 cc'),
      crear('iswc-option', { value: '125' }, '125 cc'),
      crear('iswc-option', { value: '200' }, '200 cc'),
    );
    cilindraje.addEventListener('iswc-change', (evento) => {
      this._filtros.cc = evento.detail.value;
      this.pintarRejilla();
    });
    const orden = crear('iswc-select', { label: 'Orden', id: 'filtro-orden' },
      crear('iswc-option', { value: 'precio-asc', selected: '' }, 'Precio: menor a mayor'),
      crear('iswc-option', { value: 'precio-desc' }, 'Precio: mayor a menor'),
      crear('iswc-option', { value: 'bono' }, 'Mayor bono'),
      crear('iswc-option', { value: 'nombre' }, 'Nombre (A-Z)'),
    );
    orden.addEventListener('iswc-change', (evento) => {
      this._filtros.orden = evento.detail.value;
      this.pintarRejilla();
    });
    const precioMin = crear('iswc-slider', {
      label: 'Precio mínimo',
      id: 'filtro-precio-min',
      min: String(precios.min),
      max: String(precios.max),
      step: '100000',
      prop: { value: precios.min },
    });
    precioMin.addEventListener('iswc-change', (evento) => {
      this._filtros.min = Number(evento.detail.value);
      this.pintarRejilla();
    });
    const precioMax = crear('iswc-slider', {
      label: 'Precio máximo',
      id: 'filtro-precio-max',
      min: String(precios.min),
      max: String(precios.max),
      step: '100000',
      prop: { value: precios.max },
    });
    precioMax.addEventListener('iswc-change', (evento) => {
      this._filtros.max = Number(evento.detail.value);
      this.pintarRejilla();
    });
    return crear('div', { clase: 'panel-filtros', 'data-iswc-surface': 'paper' },
      categoria,
      cilindraje,
      precioMin,
      precioMax,
      orden,
    );
  }

  /** Mueve el panel de filtros al escritorio o al drawer según el ancho. */
  colocarPanel() {
    if (!this._panel) return;
    const destino = this._medio?.matches ? this._contenedorEscritorio : this._contenedorMovil;
    destino.replaceChildren(this._panel);
  }

  /** Productos que pasan los filtros, en el orden elegido. */
  filtrados() {
    const filtros = this._filtros;
    const lista = this._datos.productos.filter((moto) => {
      if (filtros.categoria !== 'todas' && moto.categoria !== filtros.categoria) return false;
      if (filtros.cc !== 'todos' && String(moto.cc) !== filtros.cc) return false;
      if (moto.ahora < filtros.min || moto.ahora > filtros.max) return false;
      return true;
    });
    if (filtros.orden === 'precio-desc') lista.sort((a, b) => b.ahora - a.ahora);
    else if (filtros.orden === 'bono') lista.sort((a, b) => (b.bono?.valor ?? -1) - (a.bono?.valor ?? -1));
    else if (filtros.orden === 'nombre') lista.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    else lista.sort((a, b) => a.ahora - b.ahora);
    return lista;
  }

  /** Repinta la rejilla con los productos filtrados. */
  pintarRejilla() {
    if (!this._rejilla) return;
    const lista = this.filtrados();
    const cuenta = this.querySelector('#cuenta-catalogo');
    if (cuenta) cuenta.textContent = `${lista.length} motos`;
    this._rejilla.replaceChildren(
      ...lista.map((moto) => crear('fra-moto-card', { datos: moto })),
    );
    if (!lista.length) {
      this._rejilla.replaceChildren(
        crear('iswc-empty-state', {
          icono: 'mdi:magnify',
          titulo: 'Sin motos con esos filtros',
          texto: 'Cambia la categoría o el rango de precio para ver más opciones.',
        }),
      );
    }
  }
}

// Fra-moto: ficha de un producto.
export class FraMoto extends HTMLElement {
  connectedCallback() {
    this.render();
  }

  set datos(valor) {
    this._datos = valor;
    this.render();
  }

  set idMoto(valor) {
    this._idMoto = valor;
    this.render();
  }

  render() {
    const datos = this._datos;
    if (!datos || !this._idMoto) return;
    const moto = buscarProducto(datos, this._idMoto);
    if (!moto) {
      this.replaceChildren(
        crear('iswc-empty-state', {
          icono: 'mdi:help-circle-outline',
          titulo: 'No encontramos esa moto',
          texto: 'Vuelve al catálogo para ver las motos disponibles.',
        }),
      );
      return;
    }
    const d = ahorro(moto);
    const icono = (texto) => {
      const t = texto.toLowerCase();
      if (t.includes('abs')) return 'mdi:car-brake-abs';
      if (t.includes('cbs') || t.includes('freno')) return 'mdi:car-brake-alert';
      if (t.includes('tacómetro')) return 'mdi:speedometer';
      if (t.includes('diurna')) return 'mdi:car-light-dimmed';
      if (t.includes('luces')) return 'mdi:car-light-high';
      return 'mdi:check-decagram';
    };
    const relacionadas = datos.productos.filter((m) => m.id !== moto.id && m.categoria === moto.categoria).slice(0, 3);
    const agregar = () => { agregarLinea(moto.id, 1); avisar(`${moto.nombre} agregada al carrito`); };
    this.replaceChildren(
      crear('iswc-breadcrumb', { label: 'Ruta de navegación' },
        crear('iswc-breadcrumb-item', { href: '#/' }, 'Inicio'),
        crear('iswc-breadcrumb-item', { href: `#/catalogo/${moto.categoria}` }, CATEGORIAS[moto.categoria]),
        crear('iswc-breadcrumb-item', { href: '' }, moto.nombre),
      ),
      crear('div', { clase: 'detalle' },
        crear('div', { clase: 'detalle-galeria' },
          crear('fra-galeria', { datos: { imagenes: moto.imagenes, nombre: moto.nombre } }),
        ),
        crear('div', { clase: 'detalle-info' },
          crear('div', { clase: 'chips' },
            crear('span', { clase: 'chip' }, crear('iswc-icon', { icon: 'mdi:road-variant' }), CATEGORIAS[moto.categoria]),
            crear('span', { clase: 'chip' }, crear('iswc-icon', { icon: 'mdi:engine' }), `${moto.cc} cc`),
            crear('span', { clase: 'chip' }, crear('iswc-icon', { icon: 'mdi:palette' }), moto.color),
          ),
          crear('iswc-heading', { level: '1', clase: 'detalle-nombre' }, moto.nombre),
          crear('div', { clase: 'hero-eslogan' }, datos.eslogan),
          crear('div', { clase: 'caja-precio', 'data-iswc-surface': 'paper' },
            cinta(moto, 'cinta-hero'),
            crear('fra-precio', { datos: { antes: moto.antes, ahora: moto.ahora, grande: true } }),
            d ? crear('div', { clase: 'hero-ahorro' }, crear('iswc-icon', { icon: 'mdi:tag-heart' }), `Ahorras ${pesos(d.valor)} (${d.pct}% menos)`) : null,
            moto.bono ? crear('div', { clase: 'caja-vence' }, crear('iswc-icon', { icon: 'mdi:timer-sand' }), 'El bono termina en', crear('fra-cuenta-regresiva', { compacta: '' })) : null,
            conCarrito() ? crear('div', { clase: 'acciones-moto' },
              crear('iswc-button', { variant: 'filled', clase: 'boton-agregar boton-brillo', on: { click: agregar } }, crear('iswc-icon', { slot: 'start', icon: 'mdi:cart-plus' }), 'Agregar al carrito'),
              crear('iswc-button', { variant: 'outlined', clase: 'boton-comprar', on: { click: () => { agregar(); location.hash = '#/checkout'; } } }, 'Comprar ahora'),
            ) : null,
            crear('div', { clase: 'acciones-moto acciones-wa' },
              crear('iswc-button', { variant: 'filled', href: enlaceWhatsapp(moto), target: '_blank', clase: 'boton-wa boton-brillo' }, crear('iswc-icon', { slot: 'start', icon: 'mdi:whatsapp' }), `¡La quiero! Escribir al 300 483 2643`),
            ),
            crear('div', { clase: 'caja-nota' }, crear('iswc-icon', { icon: 'mdi:check-circle-outline' }), 'Un asesor te confirma colores, disponibilidad y formas de pago.'),
          ),
          crear('iswc-heading', { level: '3', clase: 'sub-titulo' }, 'Lo que trae'),
          crear('div', { clase: 'caracteristicas' },
            ...moto.caracteristicas.map((c) => crear('div', { clase: `caracteristica ${c.startsWith('Sin') ? 'no' : ''}` },
              crear('span', { clase: 'beneficio-icono' }, crear('iswc-icon', { icon: icono(c) })),
              crear('span', {}, c),
            )),
          ),
          crear('iswc-details', { summary: 'Términos y condiciones', appearance: 'outlined', clase: 'terminos' }, moto.terminos),
        ),
      ),
      relacionadas.length ? crear('section', { clase: 'bloque' },
        crear('div', { clase: 'bloque-cabeza' },
          crear('span', { clase: 'sobretitulo' }, 'También te puede gustar'),
          crear('iswc-heading', { level: '2', clase: 'bloque-titulo' }, `Más motos de ${CATEGORIAS[moto.categoria].toLowerCase()}`),
        ),
        crear('div', { clase: 'rejilla-motos' }, ...relacionadas.map((m) => crear('fra-moto-card', { datos: m }))),
      ) : null,
    );
  }
}

// Fra-carrito: líneas del carrito y total.
export class FraCarrito extends HTMLElement {
  connectedCallback() {
    this.render();
  }

  set datos(valor) {
    this._datos = valor;
    this.render();
  }

  render() {
    const datos = this._datos;
    if (!datos) return;
    const lineas = lineasCarrito();
    if (!lineas.length) {
      this.replaceChildren(
        crear('iswc-heading', { level: '1', clase: 'seccion-titulo' }, 'Carrito'),
        crear('iswc-empty-state', {
          icono: 'mdi:inbox-outline',
          titulo: 'Tu carrito está vacío',
          texto: 'Elige tu moto en el catálogo y empieza el pedido.',
        }),
        crear('iswc-button', { variant: 'filled', href: '#/catalogo' }, 'Ver catálogo'),
      );
      return;
    }
    const filas = lineas.map((linea) => {
      const moto = buscarProducto(datos, linea.id);
      if (!moto) return null;
      const cantidad = crear('iswc-input', {
        type: 'number',
        label: 'Cantidad',
        min: '1',
        max: '10',
        value: String(linea.cantidad),
        density: 'compact',
        on: {
          'iswc-change': (evento) => cambiarCantidad(moto.id, Number(evento.detail.value)),
        },
      });
      return crear('div', { clase: 'linea-carrito', 'data-iswc-surface': 'paper', 'data-moto': moto.id },
        crear('iswc-figure', {
          clase: 'foto-linea',
          src: moto.imagenes[0],
          alt: `Moto ${moto.nombre}`,
          fit: 'cover',
          variant: 'plain',
        }),
        crear('div', { clase: 'linea-detalle' },
          crear('iswc-heading', { level: '3', clase: 'moto-nombre' }, moto.nombre),
          crear('iswc-heading', { level: '6', clase: 'linea-precio' }, pesos(moto.ahora)),
          cantidad,
        ),
        crear('iswc-button', {
          variant: 'text',
          clase: 'boton-quitar',
          on: { click: () => quitarLinea(moto.id) },
        }, 'Quitar'),
      );
    });
    let total = 0;
    let lista = 0;
    for (const linea of lineas) {
      const moto = buscarProducto(datos, linea.id);
      if (!moto) continue;
      total += moto.ahora * linea.cantidad;
      lista += (moto.antes ?? moto.ahora) * linea.cantidad;
    }
    const fila = (rotulo, valor, clase = '') => crear('div', { clase: `resumen-fila ${clase}` }, crear('span', {}, rotulo), crear('span', {}, valor));
    this.replaceChildren(
      crear('div', { clase: 'bloque-cabeza' },
        crear('span', { clase: 'sobretitulo' }, 'Tu pedido'),
        crear('iswc-heading', { level: '1', clase: 'bloque-titulo' }, 'Carrito'),
      ),
      crear('div', { clase: 'carrito-rejilla' },
        crear('div', { clase: 'lineas-carrito' }, ...filas.filter(Boolean)),
        crear('aside', { clase: 'caja-precio resumen', 'data-iswc-surface': 'paper' },
          crear('iswc-heading', { level: '3', clase: 'sub-titulo' }, 'Resumen'),
          fila('Precio de lista', pesos(lista)),
          lista > total ? fila('Bonos de diciembre', `− ${pesos(lista - total)}`, 'resumen-ahorro') : null,
          fila('Total', pesos(total), 'resumen-total'),
          crear('iswc-button', { variant: 'filled', href: '#/checkout', clase: 'boton-brillo boton-pleno' }, 'Continuar al checkout', crear('iswc-icon', { slot: 'end', icon: 'mdi:arrow-right' })),
          crear('div', { clase: 'resumen-nota' }, crear('iswc-icon', { icon: 'mdi:check-circle-outline' }), 'No se cobra nada en línea: separas tu moto y un asesor te contacta.'),
        ),
      ),
    );
  }
}

// Fra-checkout: tres pasos (datos, entrega, confirmar) sin pago real.
export class FraCheckout extends HTMLElement {
  connectedCallback() {
    this.dataset.iswcSurface = 'paper';
    this.render();
  }

  set datos(valor) {
    this._datos = valor;
    this.render();
  }

  render() {
    const datos = this._datos;
    if (!datos) return;
    if (this._confirmado) {
      this.pintarConfirmacion();
      return;
    }
    const campos = this.crearCampos();
    this._stepper = crear('iswc-stepper', { prop: { active: 0 }, clase: 'checkout-pasos' },
      crear('iswc-stepper-step', { label: 'Datos', description: 'Tus datos', icon: 'mdi:account-circle' }),
      crear('iswc-stepper-step', { label: 'Entrega', description: 'Dirección y entrega', icon: 'mdi:package-variant-closed' }),
      crear('iswc-stepper-step', { label: 'Confirmar', description: 'Revisa y confirma', icon: 'mdi:check-circle-outline' }),
    );
    this._paneles = [
      crear('div', { clase: 'panel-paso' }, campos.datos),
      crear('div', { clase: 'panel-paso' }, campos.entrega),
      crear('div', { clase: 'panel-paso' }, campos.resumen),
    ];
    this._stepper.addEventListener('iswc-stepper-change', (evento) => {
      this.pintarPaneles(evento.detail.to);
    });
    this.replaceChildren(
      crear('iswc-heading', { level: '1', clase: 'seccion-titulo' }, 'Checkout'),
      this._stepper,
      ...this._paneles,
    );
    this.pintarPaneles(0);
  }

  /** Campos de los tres pasos. */
  crearCampos() {
    const nombre = crear('iswc-input', { label: 'Nombre completo', id: 'checkout-nombre', required: '' });
    const telefono = crear('iswc-input', { label: 'Teléfono', id: 'checkout-telefono', type: 'tel', required: '' });
    const correo = crear('iswc-input', { label: 'Correo electrónico', id: 'checkout-correo', type: 'email' });
    const direccion = crear('iswc-input', { label: 'Dirección de entrega', id: 'checkout-direccion', required: '' });
    const ciudad = crear('iswc-input', { label: 'Ciudad', id: 'checkout-ciudad', required: '' });
    const entrega = crear('iswc-select', { label: 'Método de entrega', id: 'checkout-entrega' },
      crear('iswc-option', { value: 'tienda', selected: '' }, 'Recoger en tienda'),
      crear('iswc-option', { value: 'domicilio' }, 'Domicilio'),
    );
    const datos = crear('div', { clase: 'formulario' },
      nombre,
      telefono,
      correo,
      crear('iswc-button', { variant: 'filled', on: { click: () => this.avanzar(1, [nombre, telefono]) } }, 'Continuar'),
    );
    const envio = crear('div', { clase: 'formulario' },
      direccion,
      ciudad,
      entrega,
      crear('iswc-button', { variant: 'filled', on: { click: () => this.avanzar(2, [direccion, ciudad]) } }, 'Continuar'),
    );
    const resumen = crear('div', { clase: 'formulario' },
      crear('div', { clase: 'resumen-carrito', id: 'resumen-checkout' }, this.lineasResumen()),
      crear('iswc-button', { variant: 'filled', on: { click: () => this.confirmar() } }, 'Confirmar pedido'),
    );
    return { datos, entrega: envio, resumen };
  }

  /** Líneas del carrito en texto plano para el resumen. */
  lineasResumen() {
    const datos = this._datos;
    const partes = lineasCarrito().map((linea) => {
      const moto = buscarProducto(datos, linea.id);
      return moto ? `${moto.nombre} × ${linea.cantidad} — ${pesos(moto.ahora * linea.cantidad)}` : '';
    }).filter(Boolean);
    return partes.join('\n');
  }

  /** Pasa al paso pedido si los campos obligatorios están llenos. */
  avanzar(destino, campos) {
    const faltan = campos.filter((campo) => !String(campo.value ?? '').trim());
    if (faltan.length) {
      for (const campo of faltan) campo.setAttribute('error', '');
      avisar('Completa los datos marcados para continuar', 'warning');
      return;
    }
    this._stepper.active = destino;
    this.pintarPaneles(destino);
  }

  /** Muestra el panel del paso activo. */
  pintarPaneles(indice) {
    if (!this._paneles) return;
    this._paneles.forEach((panel, posicion) => {
      panel.hidden = posicion !== indice;
    });
  }

  /** Confirma el pedido: vacía el carrito y muestra el número simulado. */
  confirmar() {
    if (!totalLineas()) {
      avisar('El carrito está vacío', 'warning');
      return;
    }
    const numero = `FRA-${Math.floor(10000 + Math.random() * 89999)}`;
    guardarPedido(numero);
    vaciarCarrito();
    this._confirmado = numero;
    this.pintarConfirmacion();
    avisar(`Pedido ${numero} confirmado`, 'success');
  }

  /** Pantalla final con el número de pedido. */
  pintarConfirmacion() {
    const numero = this._confirmado ?? leerPedido() ?? '';
    this.classList.add('confirmado');
    this.replaceChildren(
      crear('iswc-heading', { level: '1', clase: 'seccion-titulo' }, 'Pedido confirmado'),
      crear('iswc-badge', { color: 'success', variant: 'filled', id: 'pedido-confirmado' }, `Pedido ${numero}`),
      crear('iswc-heading', { level: '3', clase: 'seccion-titulo' }, 'Gracias por tu compra'),
      crear('iswc-heading', { level: '6', clase: 'terminos' },
        'Recibirás la confirmación por WhatsApp al 300 483 2643. Este es un pedido simulado: no se realiza ningún pago.'),
      crear('iswc-button', { variant: 'filled', href: '#/catalogo' }, 'Volver al catálogo'),
    );
  }
}

// Fra-contacto: datos de contacto y formulario simulado.
export class FraContacto extends HTMLElement {
  connectedCallback() {
    this.dataset.iswcSurface = 'paper';
    this.render();
  }

  set datos(valor) {
    this._datos = valor;
    this.render();
  }

  render() {
    const datos = this._datos;
    if (!datos) return;
    const contacto = datos.contacto ?? {};
    const nombre = crear('iswc-input', { label: 'Nombre', id: 'contacto-nombre', required: '' });
    const telefono = crear('iswc-input', { label: 'Teléfono', id: 'contacto-telefono', type: 'tel', required: '' });
    const mensaje = crear('iswc-textarea', { label: 'Mensaje', id: 'contacto-mensaje', rows: '4' });
    const enviar = crear('iswc-button', {
      variant: 'filled',
      id: 'boton-contacto',
      on: {
        click: () => {
          if (!String(nombre.value ?? '').trim() || !String(telefono.value ?? '').trim()) {
            nombre.setAttribute('error', '');
            telefono.setAttribute('error', '');
            avisar('Escribe tu nombre y tu teléfono', 'warning');
            return;
          }
          avisar('Mensaje enviado. Te respondemos por WhatsApp.', 'success');
        },
      },
    }, 'Enviar mensaje');
    this.replaceChildren(
      crear('iswc-heading', { level: '1', clase: 'seccion-titulo' }, 'Contacto'),
      crear('div', { clase: 'contacto' },
        crear('div', { clase: 'contacto-datos' },
          crear('iswc-heading', { level: '3', clase: 'seccion-titulo' }, 'Habla con nosotros'),
          crear('iswc-button', { variant: 'outlined', href: contacto.whatsapp ?? 'https://wa.me/573004832643' },
            crear('iswc-icon', { slot: 'start', icon: 'mdi:message-text' }), 'WhatsApp'),
        ),
        crear('div', { clase: 'contacto-formulario' },
          crear('iswc-heading', { level: '3', clase: 'seccion-titulo' }, 'Escríbenos'),
          nombre,
          telefono,
          mensaje,
          enviar,
        ),
      ),
    );
  }
}

const definiciones = [
  ['fra-precio', FraPrecio],
  ['fra-moto-card', FraMotoCard],
  ['fra-galeria', FraGaleria],
  ['fra-inicio', FraInicio],
  ['fra-catalogo', FraCatalogo],
  ['fra-moto', FraMoto],
  ['fra-carrito', FraCarrito],
  ['fra-checkout', FraCheckout],
  ['fra-contacto', FraContacto],
];

for (const [tag, clase] of definiciones) {
  if (!customElements.get(tag)) customElements.define(tag, clase);
}
