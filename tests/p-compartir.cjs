// E2E de compartir: `p/<id>/` es la misma app que la ficha de `?s=`, sin redirección para nadie. Se ve lo mismo, y sus enlaces
// siguen dentro de la SPA con `?s=` sin recargar. Los enlaces viejos de nombre largo abren el mismo producto.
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
  const muestra = data.productos.filter((p) => p.imagenes?.length && p.slug).slice(0, 2);
  const casos = [...muestra.map((p) => ({ p, ruta: `p/${p.id}/` })), { p: muestra[0], ruta: `p/${muestra[0].slug}/` }, { p: muestra[1], ruta: `p/${muestra[1].slug}.html` }];
  const propio = browser ?? await chromium.launch(process.env.AMEH_CHROME ? { executablePath: process.env.AMEH_CHROME } : {});
  const contexto = await propio.newContext({ viewport: { width: 1366, height: 768 } });
  /** Lo que ve la persona en la ficha: textos, enlaces y piezas, en orden. */
  const ver = async (page, url) => {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('ame-producto ame-feed ame-producto-card', { timeout: 30000 });
    await page.waitForFunction(() => document.documentElement.hasAttribute('data-listo'), null, { timeout: 30000 });
    return page.evaluate(() => ({
      titulo: document.title,
      texto: document.querySelector('ame-producto').innerText.replace(/\s+/g, ' ').trim(),
      piezas: [...document.querySelectorAll('ame-producto *')].map((n) => n.localName).filter((n) => n.includes('-')).join(','),
      enlaces: [...document.querySelectorAll('ame-producto a[href], ame-categorias a[href]')].map((a) => a.href),
    }));
  };
  try {
    const page = await contexto.newPage();
    for (const { p, ruta } of casos) {
      const navegaciones = [];
      const anotarNav = (f) => { if (f === page.mainFrame()) navegaciones.push(f.url()); };
      const enSpa = await ver(page, `${base}/?s=${Buffer.from(JSON.stringify({ v: 'producto', id: p.id })).toString('base64url')}`);
      page.on('framenavigated', anotarNav);
      const enP = await ver(page, `${base}/${ruta}`);
      page.off('framenavigated', anotarNav);
      registrar(`${ruta} se queda en su dirección corta, sin redirección`, new URL(page.url()).pathname.endsWith(`/p/${p.id}/`) && !new URL(page.url()).search, navegaciones.join(' → '));
      registrar(`${ruta} se ve idéntica a la ficha de la tienda`, enP.texto.includes(p.nombre) && ['titulo', 'texto', 'piezas'].every((k) => enP[k] === enSpa[k]) && enP.enlaces.join() === enSpa.enlaces.join());
      const fuera = enP.enlaces.filter((h) => h.startsWith(base) && !h.includes('?s=') && !h.endsWith('.pdf') && h !== `${base}/`);
      registrar(`${ruta} enlaza a la tienda con ?s=`, enP.enlaces.some((h) => h.startsWith(`${base}/?s=`)) && fuera.length === 0, fuera.slice(0, 2).join(' '));
    }
    await page.evaluate(() => { window.__misma = true; });
    await page.locator('ame-producto ame-producto-card a.tarjeta-enlace').first().click();
    await page.waitForFunction(() => location.search.includes('s='), null, { timeout: 10000 });
    registrar('desde p/<id>/ se pasa a otro producto sin recargar', (await page.evaluate(() => window.__misma === true)) && stateOf(page.url())?.v === 'producto' && page.url().startsWith(`${base}/?s=`), page.url());
    await page.goBack();
    await page.waitForFunction((n) => document.querySelector('#vista > ame-producto:not(.vista-previa) .detalle-nombre')?.textContent.includes(n), casos.at(-1).p.nombre, { timeout: 10000 });
    registrar('atrás vuelve a p/<id>/ sin recargar', (await page.evaluate(() => window.__misma === true)) && page.url().endsWith(`/p/${casos.at(-1).p.id}/`), page.url());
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

module.exports = { correr, stateOf };
