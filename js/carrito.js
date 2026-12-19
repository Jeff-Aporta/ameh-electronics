// Carrito de la tienda: vive en memoria y se persiste en localStorage.

const CLAVE = 'fratelli:carrito';
const CLAVE_PEDIDO = 'fratelli:pedido';
const lineas = new Map();
const oyentes = new Set();

/** Recupera el carrito guardado en el navegador. */
export function cargarCarrito() {
  lineas.clear();
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE) ?? '[]');
    if (Array.isArray(guardado)) {
      for (const [id, cantidad] of guardado) {
        if (typeof id === 'string' && Number.isFinite(cantidad) && cantidad > 0) lineas.set(id, cantidad);
      }
    }
  } catch {
    lineas.clear();
  }
}

/** Guarda el carrito y avisa a los que lo escuchan. */
export function guardarCarrito() {
  localStorage.setItem(CLAVE, JSON.stringify([...lineas.entries()]));
  avisar();
}

/** Agrega una unidad de un producto. */
export function agregarLinea(id, cantidad = 1) {
  lineas.set(id, (lineas.get(id) ?? 0) + cantidad);
  guardarCarrito();
}

/** Quita una línea del carrito. */
export function quitarLinea(id) {
  lineas.delete(id);
  guardarCarrito();
}

/** Fija la cantidad de una línea (0 o menos la quita). */
export function cambiarCantidad(id, cantidad) {
  if (!Number.isFinite(cantidad) || cantidad <= 0) lineas.delete(id);
  else lineas.set(id, cantidad);
  guardarCarrito();
}

/** Vacía el carrito. */
export function vaciarCarrito() {
  lineas.clear();
  guardarCarrito();
}

/** Número de motos en el carrito. */
export function totalLineas() {
  let total = 0;
  for (const cantidad of lineas.values()) total += cantidad;
  return total;
}

/** Líneas del carrito como lista de pares [id, cantidad]. */
export function lineasCarrito() {
  return [...lineas.entries()].map(([id, cantidad]) => ({ id, cantidad }));
}

/** Registra un oyente de los cambios del carrito. */
export function alCambiarCarrito(funcion) {
  oyentes.add(funcion);
  return () => oyentes.delete(funcion);
}

/** Guarda el número del último pedido simulado. */
export function guardarPedido(numero) {
  localStorage.setItem(CLAVE_PEDIDO, numero);
}

/** Lee el número del último pedido simulado. */
export function leerPedido() {
  return localStorage.getItem(CLAVE_PEDIDO);
}

function avisar() {
  for (const funcion of oyentes) funcion();
}
