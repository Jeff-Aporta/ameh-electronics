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

// Fra-precio: precio anterior tachado y precio actual en grande.
export class FraPrecio extends HTMLElement {
  connectedCallback() {
    this.render();
  }

  set datos(valor) {
    this._datos = valor ?? {};
    this.render();
  }

  render() {
    const { antes, ahora } = this._datos ?? {};
    const partes = [];
    if (Number.isFinite(antes)) {
      partes.push(crear('iswc-heading', { level: '6', clase: 'precio-antes' }, pesos(antes)));
    }
    if (Number.isFinite(ahora)) {
      partes.push(crear('iswc-heading', { level: '2', clase: 'precio-actual' }, pesos(ahora)));
    }
    this.replaceChildren(...partes);
  }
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
    this.replaceChildren(
      crear('iswc-card', { clase: 'tarjeta-moto' },
        crear('iswc-figure', {
          slot: 'media',
          clase: 'foto-moto',
          src: moto.imagenes[0],
          alt: `Moto ${moto.nombre}`,
          fit: 'cover',
          variant: 'plain',
          loading: 'lazy',
        }),
        crear('iswc-heading', { slot: 'header', level: '3', clase: 'moto-nombre' }, moto.nombre),
        crear('fra-precio', { datos: { antes: moto.antes, ahora: moto.ahora } }),
        crear('iswc-divider', {}),
        crear('iswc-button', { slot: 'actions', variant: 'outlined', href: `#/moto/${moto.id}` }, 'Ver moto'),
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
      crear('iswc-carousel', { loop: '', clase: 'galeria' },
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

// Fra-inicio: portada con carrusel de promos y destacados.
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
    const promos = datos.productos.filter((moto) => moto.bono);
    const destacados = [...datos.productos]
      .sort((a, b) => (b.bono?.valor ?? -1) - (a.bono?.valor ?? -1))
      .slice(0, 3);
    this.replaceChildren(
      crear('section', { clase: 'portada' },
        crear('iswc-heading', { level: '1', clase: 'eslogan' }, datos.eslogan ?? 'La moto que va contigo'),
        crear('iswc-carousel', { loop: '', clase: 'carrusel-promos' },
          ...promos.map((moto) => crear('iswc-carousel-item', { label: `Promo ${moto.nombre}` },
            crear('div', { clase: 'lamina' },
              crear('iswc-figure', {
                clase: 'foto-lamina',
                src: moto.imagenes[0],
                alt: `Moto ${moto.nombre}`,
                fit: 'contain',
                variant: 'plain',
              }),
              crear('iswc-heading', { level: '3', clase: 'lamina-nombre' }, moto.nombre),
              crear('iswc-badge', { color: 'success', variant: 'filled', clase: 'cinta-bono' }, textoBono(moto.bono)),
              crear('fra-precio', { datos: { antes: moto.antes, ahora: moto.ahora } }),
              crear('iswc-button', { variant: 'filled', href: `#/moto/${moto.id}` }, 'Ver promoción'),
            ),
          )),
        ),
      ),
      crear('iswc-heading', { level: '2', clase: 'seccion-titulo' }, 'Destacados'),
      crear('div', { clase: 'rejilla-motos' },
        ...destacados.map((moto) => crear('fra-moto-card', { datos: moto })),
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
      categoria: 'todas',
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
      crear('iswc-heading', { level: '1', clase: 'seccion-titulo' }, 'Catálogo de motos'),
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
      crear('iswc-option', { value: 'todas', selected: '' }, 'Todas'),
      crear('iswc-option', { value: 'calle' }, 'Calle'),
      crear('iswc-option', { value: 'doble-proposito' }, 'Doble propósito'),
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
    return crear('div', { clase: 'panel-filtros' },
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
    const bono = textoBono(moto.bono);
    const caracteristicas = moto.caracteristicas.map((caracteristica) =>
      crear('li', { clase: 'caracteristica' },
        crear('iswc-icon', { icon: 'mdi:check-circle-outline', clase: 'icono-caracteristica' }),
        crear('iswc-heading', { level: '6', clase: 'texto-caracteristica' }, caracteristica),
      ),
    );
    this.replaceChildren(
      crear('iswc-breadcrumb', { label: 'Ruta de navegación' },
        crear('iswc-breadcrumb-item', { href: '#/' }, 'Inicio'),
        crear('iswc-breadcrumb-item', { href: '#/catalogo' }, 'Catálogo'),
        crear('iswc-breadcrumb-item', { href: '' }, moto.nombre),
      ),
      crear('div', { clase: 'detalle' },
        crear('div', { clase: 'detalle-galeria' },
          crear('fra-galeria', { datos: { imagenes: moto.imagenes, nombre: moto.nombre } }),
        ),
        crear('div', { clase: 'detalle-info' },
          crear('iswc-heading', { level: '1', clase: 'moto-nombre' }, moto.nombre),
          crear('iswc-heading', { level: '6', clase: 'moto-color' }, `Color: ${moto.color} · Cilindraje ${moto.cc} cc`),
          bono ? crear('iswc-badge', { color: 'success', variant: 'filled', clase: 'cinta-bono' }, bono) : null,
          crear('fra-precio', { datos: { antes: moto.antes, ahora: moto.ahora } }),
          crear('iswc-heading', { level: '3', clase: 'seccion-titulo' }, 'Características'),
          crear('ul', { clase: 'caracteristicas' }, ...caracteristicas),
          crear('iswc-heading', { level: '3', clase: 'seccion-titulo' }, 'Términos y condiciones'),
          crear('iswc-heading', { level: '6', clase: 'terminos' }, moto.terminos),
          crear('div', { clase: 'acciones-moto' },
            crear('iswc-button', {
              variant: 'filled',
              clase: 'boton-agregar',
              on: {
                click: () => {
                  agregarLinea(moto.id, 1);
                  avisar(`${moto.nombre} agregada al carrito`, 'success');
                },
              },
            }, 'Agregar al carrito'),
            crear('iswc-button', { variant: 'outlined', href: 'tel:+573023135108' }, 'Llamar 302 313 5108'),
            crear('iswc-button', { variant: 'outlined', href: 'https://wa.me/573023135108' }, 'WhatsApp'),
          ),
        ),
      ),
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
        prop: { value: String(linea.cantidad) },
        on: {
          'iswc-change': (evento) => cambiarCantidad(moto.id, Number(evento.detail.value)),
        },
      });
      return crear('div', { clase: 'linea-carrito', 'data-moto': moto.id },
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
    const total = lineas.reduce((suma, linea) => {
      const moto = buscarProducto(datos, linea.id);
      return suma + (moto ? moto.ahora * linea.cantidad : 0);
    }, 0);
    this.replaceChildren(
      crear('iswc-heading', { level: '1', clase: 'seccion-titulo' }, 'Carrito'),
      crear('div', { clase: 'lineas-carrito' }, ...filas.filter(Boolean)),
      crear('div', { clase: 'total-carrito' },
        crear('iswc-heading', { level: '3', clase: 'total-rotulo' }, 'Total'),
        crear('iswc-heading', { level: '2', clase: 'precio-actual', id: 'total-carrito' }, pesos(total)),
      ),
      crear('iswc-button', { variant: 'filled', href: '#/checkout' }, 'Ir al checkout'),
    );
  }
}

// Fra-checkout: tres pasos (datos, entrega, confirmar) sin pago real.
export class FraCheckout extends HTMLElement {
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
        'Recibirás la confirmación por WhatsApp al 302 313 5108. Este es un pedido simulado: no se realiza ningún pago.'),
      crear('iswc-button', { variant: 'filled', href: '#/catalogo' }, 'Volver al catálogo'),
    );
  }
}

// Fra-contacto: datos de contacto y formulario simulado.
export class FraContacto extends HTMLElement {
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
          crear('iswc-button', { variant: 'outlined', href: contacto.tel ?? 'tel:+573023135108' },
            crear('iswc-icon', { slot: 'start', icon: 'mdi:phone-outline' }), `Teléfono ${contacto.telefono ?? '302 313 5108'}`),
          crear('iswc-button', { variant: 'outlined', href: contacto.whatsapp ?? 'https://wa.me/573023135108' },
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
