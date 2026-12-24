// E2E de compartir: la ficha estática de /p/<slug>/ NO navega sola y el paso a la SPA es solo por clic,
// conservando los utm_* de la visita (WhatsApp, Facebook y Telegram los mandan).
// Uso suelto:  NODE_PATH=<node_modules con playwright> node tests/p-compartir.cjs
// Como módulo:  const { correr } = require('./p-compartir.cjs');  await correr({ base, browser, anotar });

const { chromium } = require('playwright');

const BASE = (process.env.AMEH_BASE ?? 'http://localhost:8766').replace(/\/$/, '');

/** Estado SPA de la URL (`?s=`): JSON en base64url. */
function estadoDe(url) {
  const s = new URL(url).searchParams.get('s');
  if (!s) return null;
  try { return JSON.parse(Buffer.from(s, 'base64url').toString()); } catch { return null; }
}

/**
 * Comprueba las fichas estáticas: no redirigen solas y su enlace a la SPA lleva `?s=` y los `utm_*`.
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
  const datos = await (await fetch(`${base}/data/productos.json`)).json();
  const conFoto = datos.productos.filter((p) => p.imagenes?.length);
  const muestra = conFoto.slice(0, 3);
  const antiguo = datos.productos.find((p) => !p.imagenes?.length) ?? datos.productos[0];
  const casos = [...muestra.map((p) => ({ id: p.id, url: `${base}/p/${p.id}/`, sufijo: `/p/${p.id}/` })),
    { id: antiguo.id, url: `${base}/p/${antiguo.id}.html`, sufijo: `/p/${antiguo.id}.html` }];
  const propio = browser ?? await chromium.launch(process.env.AMEH_CHROME ? { executablePath: process.env.AMEH_CHROME } : {});
  const contexto = await propio.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await contexto.newPage();
  try {
    for (const caso of casos) {
      await page.goto(`${caso.url}?utm_source=facebook&utm_medium=social`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(3000);
      const quieta = new URL(page.url());
      registrar(`${caso.sufijo} no navega sola en 3 s`, quieta.pathname.includes(caso.sufijo) && (await page.locator('.ficha-nombre').count()) === 1, quieta.pathname);
      registrar(`${caso.sufijo} muestra la ficha sin la SPA`, (await page.locator('#vista').count()) === 0);
      const enlace = page.locator('a.ficha-tienda').first();
      await enlace.scrollIntoViewIfNeeded();
      await enlace.click();
      await page.waitForLoadState('domcontentloaded');
      await page.waitForTimeout(800);
      const destino = new URL(page.url());
      const estado = estadoDe(destino.href);
      registrar(`«Ver en la tienda» lleva a la SPA con ?s= del producto`, destino.pathname === '/' || destino.pathname === '/index.html', destino.pathname);
      registrar(`«Ver en la tienda» conserva el estado del producto`, Boolean(estado && estado.v === 'producto' && estado.id === caso.id), JSON.stringify(estado));
      registrar(`«Ver en la tienda» conserva los utm_*`, destino.searchParams.get('utm_source') === 'facebook', destino.search);
    }
  } finally {
    await contexto.close();
    if (!browser) await propio.close();
  }
  return { pasos, fallos };
}

if (require.main === module) {
  correr()
    .then(({ fallos }) => { process.exitCode = fallos.length ? 1 : 0; })
    .catch((error) => { console.error(error); process.exitCode = 1; });
}

module.exports = { correr, estadoDe };
