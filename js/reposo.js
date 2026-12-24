// Programador de carga escalonada: el trabajo NO crítico espera a un rato libre del hilo.
// Es el mismo código del kit (iswc-ui-kit@7f1a0d406477a53ffd3b407290038e9d86921b23,
// src/js/rendimiento/carga-diferida.ts) en JavaScript plano: el kit lo publica solo en TypeScript,
// que el navegador no puede importar, así que esta app lo lleva mientras el autor lo sube a dist/ESM.

/** Opciones de una tarea diferida. */
const DEFAULT_OPTIONS = { timeout: 2000 };

/**
 * Corre `fn` en un rato libre del hilo (o al vencer `timeout`). Devuelve una promesa con su resultado.
 * @param {Function} fn tarea a diferir
 * @param {{timeout?: number}} [options] espera máxima
 * @returns {Promise<any>} el resultado de la tarea
 */
export function enReposo(fn, options = DEFAULT_OPTIONS) {
  return new Promise((resolve, reject) => {
    const run = (deadline) => {
      try {
        resolve(fn(deadline));
      } catch (error) {
        reject(error);
      }
    };
    if (typeof globalThis.requestIdleCallback === 'function') globalThis.requestIdleCallback(run, { timeout: options.timeout });
    else setTimeout(() => run({ didTimeout: false, timeRemaining: () => 16 }), 1);
  });
}

/** Cede el hilo (deja pintar y atender la entrada) y vuelve. */
export function ceder() {
  if (globalThis.scheduler?.yield) return globalThis.scheduler.yield();
  return new Promise((resolver) => setTimeout(resolver, 0));
}

/** Resuelve tras el primer pintado del documento (dos `requestAnimationFrame`). */
export function trasPrimerPintado() {
  return new Promise((resolver) => {
    if (typeof requestAnimationFrame !== 'function') {
      setTimeout(resolver, 0);
      return;
    }
    requestAnimationFrame(() => requestAnimationFrame(() => resolver()));
  });
}

/**
 * Recorre `items` en trozos que no pasan de `presupuesto` ms y cede el hilo entre trozos.
 * @param {Iterable} items elementos a recorrer
 * @param {Function} fn tarea de cada elemento
 * @param {{budget?: number}} [options] presupuesto por trozo
 * @returns {Promise<void>} termina cuando se recorrió todo
 */
export async function porTrozos(items, fn, options = {}) {
  const budget = options.budget ?? 8;
  let i = 0;
  let start = performance.now();
  for (const item of items) {
    fn(item, i);
    i += 1;
    if (performance.now() - start >= budget) {
      await ceder();
      start = performance.now();
    }
  }
}
