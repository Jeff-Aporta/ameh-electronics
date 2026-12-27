// Auditoría de enlaces: ningún enlace ni archivo propio está roto.
// QUÉ se comprueba: todas las páginas `p/…` (las cortas y las de nombre largo ya compartidas) responden 200 y todo lo que
// enlazan existe; y en las vistas de la app cada enlace lleva a una página que responde o a un `?s=` que existe en el catálogo.
// Uso suelto:  NODE_PATH=<node_modules con playwright> node tests/enlaces.cjs     (AMEH_BASE, AMEH_CHROME)
// Como módulo:  await require('./enlaces.cjs').correr({ base, browser, anotar });

const { chromium } = require('playwright');
const pedir = require('./pedir.cjs');

const BASE = (process.env.AMEH_BASE ?? 'http://localhost:8766').replace(/\/$/, '');

async function correr({ base = BASE, browser = null, anotar = null } = {}) {
  const fallos = [];
  const registrar = anotar ?? ((nombre, ok, detalle = '') => {
    console.log(`${ok ? 'OK   ' : 'FALLO'} ${nombre}${detalle ? ` — ${detalle}` : ''}`);
    if (!ok) fallos.push(nombre);
  });
  const datos = await (await pedir(`${base}/data/productos.json`)).json();
  const productos = new Set(datos.productos.flatMap((p) => [p.id, p.slug]));
  const categorias = new Set(datos.categorias.map((c) => c.id));
  const visto = new Map();
  /** Motivo por el que una URL propia está rota, o '' si sirve. Las ajenas no se piden. */
  const revisar = (href) => {
    const u = new URL(href);
    if (!u.href.startsWith(`${base}/`)) return '';
    const s = u.searchParams.get('s');
    if (s) {
      let e = null;
      try { e = JSON.parse(Buffer.from(s, 'base64url').toString()); } catch { return 'el ?s= no se puede leer'; }
      if (!['inicio', 'catalogo', 'producto', 'contacto'].includes(e.v)) return `vista desconocida «${e.v}»`;
      if (e.v === 'producto' && !productos.has(e.id)) return `producto inexistente «${e.id}»`;
      if (e.cat && !categorias.has(e.cat)) return `categoría inexistente «${e.cat}»`;
    }
    const limpia = `${u.origin}${u.pathname}`;
    if (!visto.has(limpia)) visto.set(limpia, pedir(limpia).then(async (r) => { await r.arrayBuffer(); return r.status === 200 ? '' : `responde ${r.status}`; }, (e) => e.message));
    return visto.get(limpia);
  };
  const enTandas = async (lista, tarea) => { for (let i = 0; i < lista.length; i += 32) await Promise.all(lista.slice(i, i + 32).map(tarea)); };

  const paginas = datos.productos.flatMap((p) => [`p/${p.id}/`, ...(p.slug ? [`p/${p.slug}/`, `p/${p.slug}.html`] : [])]);
  const rotas = [];
  const enlaces = new Map();
  await enTandas(paginas, async (ruta) => {
    const r = await pedir(`${base}/${ruta}`);
    const h = await r.text();
    if (r.status !== 200) { rotas.push(`${ruta} responde ${r.status}`); return; }
    const raiz = new URL((h.match(/<base href="([^"]+)"/) ?? [])[1] ?? '.', `${base}/${ruta}`);
    for (const [, valor] of h.matchAll(/\s(?:href|src)="([^"#]+)"/g)) {
      const u = new URL(valor.replaceAll('&amp;', '&'), raiz).href;
      if (!enlaces.has(u)) enlaces.set(u, ruta);
    }
  });
  registrar(`las ${paginas.length} páginas p/ (cortas y viejas) responden 200`, rotas.length === 0, rotas.slice(0, 3).join(' | '));
  const malos = [];
  await enTandas([...enlaces], async ([u, desde]) => { const m = await revisar(u); if (m) malos.push(`${u} (en ${desde}): ${m}`); });
  registrar(`los ${enlaces.size} enlaces y archivos de las páginas p/ existen`, malos.length === 0, malos.slice(0, 3).join(' | '));

  const propio = browser ?? await chromium.launch(process.env.AMEH_CHROME ? { executablePath: process.env.AMEH_CHROME } : {});
  const contexto = await propio.newContext({ viewport: { width: 1366, height: 768 } });
  contexto.setDefaultNavigationTimeout(60000);
  try {
    const page = await contexto.newPage();
    const faltantes = new Set();
    page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(base)) faltantes.add(r.url()); });
    const estado = (o) => `?s=${Buffer.from(JSON.stringify(o)).toString('base64url')}`;
    const primero = datos.productos[0].id;
    const vistas = ['', `p/${primero}/`, estado({ v: 'contacto' }), estado({ v: 'catalogo' }), ...datos.categorias.map((c) => estado({ v: 'catalogo', cat: c.id }))];
    const rotos = [];
    let cuantos = 0;
    for (const v of vistas) {
      await page.goto(`${base}/${v}`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.documentElement.hasAttribute('data-listo') && document.querySelector('ame-pie')?.childElementCount, null, { timeout: 30000 });
      const hrefs = await page.evaluate(() => [...new Set([...document.querySelectorAll('a[href]')].map((a) => a.href))].filter((h) => h.startsWith('http')));
      cuantos += hrefs.length;
      for (const h of hrefs) { const m = await revisar(h); if (m) rotos.push(`${h} (en ${v || 'inicio'}): ${m}`); }
    }
    registrar(`los ${cuantos} enlaces de ${vistas.length} vistas de la app llevan a algo que existe`, cuantos > 0 && rotos.length === 0, rotos.slice(0, 3).join(' | '));
    registrar('ninguna vista pide un archivo propio que no exista', faltantes.size === 0, [...faltantes].slice(0, 3).join(' | '));
  } finally {
    await contexto.close();
    if (!browser) await propio.close();
  }
  return { fallos };
}

if (require.main === module) {
  correr()
    .then(({ fallos }) => { process.exitCode = fallos.length ? 1 : 0; })
    .catch((error) => { console.error(error); process.exitCode = 1; });
}

module.exports = { correr };
