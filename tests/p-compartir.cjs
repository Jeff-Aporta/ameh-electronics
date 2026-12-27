// E2E de compartir: a WhatsApp, Facebook y Google la ficha de /p/<slug>/ les queda quieta y completa;
// a una persona la pasa sola a la SPA con el `?s=` del producto y los utm_* de la visita.
// Uso suelto:  NODE_PATH=<node_modules con playwright> node tests/p-compartir.cjs
// Como módulo:  const { correr } = require('./p-compartir.cjs');  await correr({ base, browser, anotar });

const { chromium } = require('playwright');

const BASE = (process.env.AMEH_BASE ?? 'http://localhost:8766').replace(/\/$/, '');

/** Estado SPA de la URL (`?s=`): JSON en base64url. */
function stateOf(url) {
  const s = new URL(url).searchParams.get('s');
  if (!s) return null;
  try { return JSON.parse(Buffer.from(s, 'base64url').toString()); } catch { return null; }
}

/**
 * Comprueba las fichas estáticas con un rastreador (sin redirección) y con una persona (pasa a la SPA).
 * @param {object} opciones `{ base, browser, anotar }`
 * @returns {Promise<{pasos: string[], fallos: string[]}>}
 */
async function correr({ base = BASE, browser = null, anotar = null } = {}) {
  const pasos = [];
  const fallos = [];
  const registrar = anotar ?? ((nombre, ok, detalle = '') => {
    const linea = `${ok ? 'OK   ' : 'FALLO'} ${nombre}${detalle ? ` — ${detalle}` : ''}`;
    pasos.push(linea);
    console.log(linea);
    if (!ok) fallos.push(nombre);
  });
  const data = await (await fetch(`${base}/data/productos.json`)).json();
  const withPhoto = data.productos.filter((p) => p.imagenes?.length);
  const sample = withPhoto.slice(0, 3);
  const old = data.productos.find((p) => !p.imagenes?.length) ?? data.productos[0];
  const cases = [...sample.map((p) => ({ id: p.id, url: `${base}/p/${p.id}/`, suffix: `/p/${p.id}/` })),
    { id: old.id, url: `${base}/p/${old.id}.html`, suffix: `/p/${old.id}.html` }];
  const propio = browser ?? await chromium.launch(process.env.AMEH_CHROME ? { executablePath: process.env.AMEH_CHROME } : {});
  const vista = { viewport: { width: 1366, height: 768 } };
  const rastreador = await propio.newContext({ ...vista, userAgent: 'WhatsApp/2.23.20.0' });
  const persona = await propio.newContext(vista);
  try {
    const quieta = await rastreador.newPage();
    const page = await persona.newPage();
    for (const item of cases) {
      const url = `${item.url}?utm_source=facebook&utm_medium=social`;
      await quieta.goto(url, { waitUntil: 'domcontentloaded' });
      await quieta.locator('av-spa-redirect[data-destino]').waitFor({ state: 'attached', timeout: 20000 });
      await quieta.waitForTimeout(1000);
      registrar(`${item.suffix} a WhatsApp no lo redirige y le muestra la ficha`, new URL(quieta.url()).pathname.includes(item.suffix) && (await quieta.locator('.ficha-nombre').count()) === 1, quieta.url());
      await page.goto(url, { waitUntil: 'commit' });
      const llego = await page.waitForURL((u) => u.searchParams.has('s'), { timeout: 20000, waitUntil: 'commit' }).then(() => true, () => false);
      const destino = new URL(page.url());
      const state = stateOf(destino.href);
      registrar(`${item.suffix} pasa sola a la SPA`, llego && /^(\/ameh-electronics)?\/$/.test(destino.pathname), destino.pathname);
      registrar(`${item.suffix} abre el mismo producto`, Boolean(state && state.v === 'producto' && state.id === item.id), JSON.stringify(state));
      registrar(`${item.suffix} conserva los utm_*`, destino.searchParams.get('utm_source') === 'facebook', destino.search);
    }
  } finally {
    await rastreador.close();
    await persona.close();
    if (!browser) await propio.close();
  }
  return { pasos, fallos };
}

if (require.main === module) {
  correr()
    .then(({ fallos }) => { process.exitCode = fallos.length ? 1 : 0; })
    .catch((error) => { console.error(error); process.exitCode = 1; });
}

module.exports = { correr, stateOf };
