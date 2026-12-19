// Utilidades mínimas para armar el DOM con etiquetas del kit ISWC.
// No se escribe HTML suelto: todo nodo se crea por su nombre de etiqueta.

/**
 * Crea un elemento y le aplica atributos, propiedades y eventos.
 * @param {string} tag nombre de la etiqueta (iswc-* o fra-*)
 * @param {object} props atributos (`clave`), propiedades (`prop`) y oyentes (`on`)
 * @param {...(Node|string|number|null|false|undefined)} hijos contenido
 * @returns {HTMLElement} el nodo creado
 */
export function crear(tag, props = {}, ...hijos) {
  const nodo = document.createElement(tag);
  for (const [clave, valor] of Object.entries(props)) {
    if (valor === null || valor === undefined || valor === false) continue;
    if (clave === 'prop') {
      for (const [nombre, dato] of Object.entries(valor)) nodo[nombre] = dato;
      continue;
    }
    if (clave === 'on') {
      for (const [evento, funcion] of Object.entries(valor)) nodo.addEventListener(evento, funcion);
      continue;
    }
    if (clave === 'clase') {
      nodo.setAttribute('class', String(valor));
      continue;
    }
    if (typeof valor === 'object' || typeof valor === 'function') {
      nodo[clave] = valor;
      continue;
    }
    nodo.setAttribute(clave, valor === true ? '' : String(valor));
  }
  for (const hijo of hijos.flat(3)) {
    if (hijo === null || hijo === undefined || hijo === false) continue;
    if (typeof hijo === 'string' || typeof hijo === 'number') {
      nodo.appendChild(document.createTextNode(String(hijo)));
      continue;
    }
    nodo.appendChild(hijo);
  }
  return nodo;
}

/** Formatea un valor en pesos colombianos con Intl es-CO (sin decimales). */
export function pesos(valor) {
  const numero = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(valor);
  return `$${numero}`;
}
