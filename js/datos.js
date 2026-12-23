// Los datos de la tienda viven solo en data/productos.json: la app los lee
// con fetch y nunca copia la información en el código.

let cache = null;

/**
 * Descarga (una sola vez) el catálogo de la tienda.
 * @returns {Promise<object>} el contenido de data/productos.json
 */
export async function obtenerDatos() {
  if (cache) return cache;
  const url = new URL("../data/productos.json", import.meta.url);
  // Sin `cache: 'no-cache'`: el <link rel="preload" as="fetch" crossorigin> del index se reutiliza.
  const respuesta = await fetch(url);
  if (!respuesta.ok) throw new Error(`No se pudo cargar ${url.pathname}`);
  cache = await respuesta.json();
  return cache;
}

/**
 * Busca un producto por su identificador.
 * @param {object} datos catálogo completo
 * @param {string} id identificador del producto
 * @returns {object|null} el producto o null
 */
export function buscarProducto(datos, id) {
  return datos.productos.find((producto) => producto.id === id) ?? null;
}
