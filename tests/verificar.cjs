// Verificación WHAT del catálogo AMEH con Playwright (servidor local o sitio publicado).
// Uso:  NODE_PATH=<carpeta con node_modules de playwright> node tests/verificar.cjs
// Base por defecto: http://localhost:8766 (python3 -m http.server 8766). AMEH_BASE apunta a otro sitio; AMEH_CHROME, a otro Chromium.

const { chromium } = require('playwright');

const BASE = (process.env.AMEH_BASE ?? 'http://localhost:8766').replace(/\/$/, '');
const fallos = [];
const pasos = [];

function anotar(nombre, ok, detalle = '') {
  const linea = `${ok ? 'OK   ' : 'FALLO'} ${nombre}${detalle ? ` — ${detalle}` : ''}`;
  pasos.push(linea);
  console.log(linea);
  if (!ok) fallos.push(nombre);
}

/** Código HTTP consumiendo el cuerpo (si no, undici deja el parser en pausa y revienta). */
const codigo = async (u) => { const r = await fetch(u); await r.arrayBuffer(); return r.status; };
const estado = (obj) => `${BASE}/?s=${Buffer.from(JSON.stringify(obj)).toString('base64url')}`;
const tarjetas = (page) => page.locator('ame-feed ame-producto-card').count();

/** Baja hasta que el feed termina («Viste los N productos»), pulsando «Ver más» cuando aparece. */
async function hastaElFinal(page, ambito = 'ame-feed') {
  for (let i = 0; i < 400; i += 1) {
    if (await page.locator(`${ambito} .feed-fin`).count()) return true;
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const mas = page.locator(`${ambito} .ver-mas`);
    if (await mas.count()) await mas.first().click().catch(() => {});
    await page.waitForTimeout(60);
  }
  return false;
}

let navegadorAbierto = null;

async function main() {
  const navegador = await chromium.launch(process.env.AMEH_CHROME ? { executablePath: process.env.AMEH_CHROME } : {});
  navegadorAbierto = navegador;
  const contexto = await navegador.newContext({ viewport: { width: 1366, height: 768 } });
  // El portapapeles es lo que usa el botón de compartir cuando no hay Web Share.
  await contexto.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE }).catch(() => {});
  contexto.setDefaultTimeout(30000);
  contexto.setDefaultNavigationTimeout(30000);
  let page;
  const errores = [];
  const faltantes = new Set();
  // Pestaña nueva (libera la memoria de los feeds completos de pasos anteriores).
  const nuevaPagina = async () => {
    if (page) await page.close();
    page = await contexto.newPage();
    page.on('console', (m) => { if (m.type() === 'error') errores.push(`console: ${m.text()}`); });
    page.on('pageerror', (e) => errores.push(`pageerror: ${e.message}`));
    page.on('response', (r) => { if (r.status() === 404 && r.url().startsWith(BASE)) faltantes.add(r.url().slice(BASE.length)); });
  };
  await nuevaPagina();

  const datos = await (await fetch(`${BASE}/data/productos.json`)).json();
  const total = datos.productos.length;
  const sinPrecio = (p) => !Number.isFinite(p.precio);
  const muestra = datos.productos.find((p) => p.referencia && p.precio);
  const abrir = async (url, espera = 'ame-producto-card, ame-producto, ame-contacto') => {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(espera, { timeout: 20000 }).catch(() => {});
    await page.waitForFunction(() => document.documentElement.hasAttribute('data-listo'), null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(400);
  };

  // Rutas: cada vista carga sin errores de consola.
  for (const [nombre, destino] of [['inicio', BASE + '/'], ['catálogo', estado({ v: 'catalogo' })], ['ficha', estado({ v: 'producto', id: muestra.id })], ['contacto', estado({ v: 'contacto' })]]) {
    errores.length = 0;
    await abrir(destino);
    anotar(`la vista ${nombre} carga`, (await page.locator('#vista > *').count()) > 0 && errores.length === 0, errores.join(' | '));
  }

  // Home: 20 al empezar, 544 al final, sin duplicados, en el orden de ordenInicio.
  await abrir(BASE + '/');
  await page.waitForSelector('ame-feed ame-producto-card');
  await page.waitForFunction(() => document.querySelectorAll('ame-feed ame-producto-card').length >= 20, null, { timeout: 30000 }).catch(() => {});
  anotar('el feed del home empieza con 20 tarjetas', (await tarjetas(page)) === 20, `hay ${await tarjetas(page)}`);
  const llego = await hastaElFinal(page);
  const ids = await page.locator('ame-feed ame-producto-card').evaluateAll((n) => n.map((x) => x.dataset.id));
  anotar(`el feed del home llega a ${total} tarjetas`, llego && ids.length === total, `hay ${ids.length}`);
  anotar('el feed no repite productos', new Set(ids).size === ids.length);
  anotar('el feed sigue el orden de ordenInicio', JSON.stringify(ids) === JSON.stringify(datos.ordenInicio));
  anotar(`aparece «Viste los ${total} productos»`, ((await page.locator('ame-feed .feed-fin').textContent()) ?? '').includes(`Viste los ${total} productos`));

  // Ficha: carrusel de relacionados y feed completo, ambos en el orden de data/rel.
  const rel = await (await fetch(`${BASE}/data/rel/${muestra.id}.json`)).json().catch(() => null);
  await abrir(estado({ v: 'producto', id: muestra.id }));
  await page.waitForSelector('.seccion-feed ame-feed ame-producto-card', { timeout: 15000 }).catch(() => {});
  const carril = await page.locator('.seccion-rel .carril ame-producto-card').evaluateAll((n) => n.map((x) => x.dataset.id ?? x.querySelector('a')?.getAttribute('href')));
  anotar('hay datos de relacionados (data/rel/<id>.json)', Boolean(rel && Array.isArray(rel.rel)));
  if (rel) {
    const hrefs = await page.locator('.seccion-rel .carril ame-producto-card a.tarjeta-enlace').evaluateAll((n) => n.map((x) => JSON.parse(atob(new URL(x.href).searchParams.get('s').replace(/-/g, '+').replace(/_/g, '/'))).id));
    anotar('el carrusel de relacionados sigue el orden de data/rel', JSON.stringify(hrefs) === JSON.stringify(rel.rel.slice(0, 12)), hrefs.slice(0, 3).join(','));
  }
  void carril;
  const finRel = await hastaElFinal(page, '.seccion-feed ame-feed');
  const idsRel = await page.locator('.seccion-feed ame-feed ame-producto-card').evaluateAll((n) => n.map((x) => x.dataset.id));
  anotar(`el feed «También te puede interesar» llega a ${total - 1} sin repetir ni incluir el actual`, finRel && idsRel.length === total - 1 && new Set(idsRel).size === idsRel.length && !idsRel.includes(muestra.id), `hay ${idsRel.length}`);

  // Volver atrás desde la tarjeta 60 restaura cantidad y scroll.
  await nuevaPagina();
  await abrir(BASE + '/');
  for (let i = 0; i < 20 && (await tarjetas(page)) < 60; i += 1) {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const mas = page.locator('ame-feed .ver-mas');
    if (await mas.count()) await mas.first().click().catch(() => {});
    await page.waitForTimeout(150);
  }
  const t60 = page.locator('ame-feed ame-producto-card').nth(59);
  await t60.scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  const yAntes = await page.evaluate(() => window.scrollY);
  await t60.locator('a.tarjeta-enlace').click();
  await page.waitForSelector('ame-producto .detalle');
  const yFicha = await page.evaluate(() => window.scrollY);
  const tituloEnVista = await page.evaluate(() => {
    const t = document.querySelector('.detalle-nombre').getBoundingClientRect();
    const pr = document.querySelector('.caja-compra .precio-actual, .caja-compra .precio-consultar').getBoundingClientRect();
    const cab = document.querySelector('ame-cabecera').getBoundingClientRect();
    return t.top >= cab.bottom - 1 && pr.bottom <= innerHeight;
  });
  anotar('al entrar a la ficha el scroll queda en 0', yFicha === 0, `scrollY ${yFicha}`);
  anotar('el título y el precio quedan en el viewport, bajo la cabecera', tituloEnVista);
  await page.goBack();
  await page.waitForSelector('ame-feed ame-producto-card');
  await page.waitForTimeout(600);
  const despues = { n: await tarjetas(page), y: await page.evaluate(() => window.scrollY) };
  anotar('volver atrás restaura al menos 60 tarjetas', despues.n >= 60, `hay ${despues.n}`);
  anotar('volver atrás restaura el scroll (± 200 px)', Math.abs(despues.y - yAntes) <= 200, `antes ${yAntes}, después ${despues.y}`);

  // Catálogo: Refrigeración por scroll y búsqueda por referencia.
  const refri = datos.productos.filter((p) => p.categoria === 'refrigeracion').length;
  await abrir(estado({ v: 'catalogo', cat: 'refrigeracion' }), 'ame-feed ame-producto-card');
  await hastaElFinal(page);
  anotar(`filtrar Refrigeración da ${refri} por scroll`, (await tarjetas(page)) === refri, `hay ${await tarjetas(page)}`);
  await abrir(estado({ v: 'catalogo', q: muestra.referencia }), 'ame-feed ame-producto-card');
  const nombres = await page.locator('ame-feed .tarjeta-nombre').allTextContents();
  anotar('buscar por referencia encuentra el producto', nombres.some((n) => n.trim() === muestra.nombre), muestra.referencia);

  // PDF.
  await abrir(BASE + '/');
  const cta = await page.locator('iswc-button[href$=".pdf"]:not(.descargar-pdf)').evaluateAll((n) => n.map((x) => [x.getAttribute('target'), x.hasAttribute('download')]));
  anotar('todo CTA al PDF abre en pestaña nueva y no lleva download', cta.length > 0 && cta.every(([t, d]) => t === '_blank' && !d), JSON.stringify(cta));
  const desc = await page.locator('.descargar-pdf').first().getAttribute('download');
  anotar('«Descargar PDF» sí lleva download', desc === 'catalogo-ameh.pdf');
  const pdf = await page.evaluate(async (r) => (await fetch(r, { method: 'HEAD' })).status, datos.pdf);
  anotar('el catálogo PDF se sirve', pdf === 200, `estado ${pdf}`);

  // Ancho completo a 1920.
  await page.setViewportSize({ width: 1920, height: 1080 });
  await abrir(BASE + '/', 'ame-feed ame-producto-card');
  const ancho = await page.evaluate(() => {
    const r = document.querySelector('ame-feed .rejilla-productos').getBoundingClientRect();
    return { w: r.width, x: r.left, vw: innerWidth };
  });
  anotar('a 1920 la rejilla ocupa ≥ 96 % del ancho y arranca a ≤ 32 px', ancho.w >= ancho.vw * 0.96 && ancho.x <= 32, `${Math.round(ancho.w)} de ${ancho.vw}, x=${ancho.x}`);

  // Sin scroll horizontal en las vistas, a cuatro anchos.
  const vistas = [BASE + '/', estado({ v: 'catalogo' }), estado({ v: 'producto', id: muestra.id }), estado({ v: 'contacto' })];
  for (const w of [375, 768, 1366, 1920]) {
    await page.setViewportSize({ width: w, height: w < 600 ? 812 : 768 });
    for (const u of vistas) {
      await abrir(u);
      const m = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, a: innerWidth }));
      anotar(`sin scroll horizontal a ${w} (${u.includes('?s=') ? 'vista ' + u.slice(-6) : 'inicio'})`, m.s <= m.a + 1, `${m.s} vs ${m.a}`);
    }
  }

  // Móvil: navegación inferior en el home, barra de compra en la ficha.
  await page.setViewportSize({ width: 375, height: 812 });
  await abrir(BASE + '/');
  anotar('en móvil la navegación inferior es visible en el home', await page.locator('ame-nav-inferior .nav-fila').isVisible());
  anotar('la navegación inferior marca «Inicio» en el home', await page.locator('ame-nav-inferior [data-pestana="inicio"][data-activo]').count() === 1);
  await abrir(estado({ v: 'producto', id: muestra.id }));
  anotar('en móvil la barra de compra es visible en la ficha', await page.locator('.barra-compra').isVisible());
  anotar('en móvil la navegación inferior se oculta en la ficha', !(await page.locator('ame-nav-inferior .nav-fila').isVisible()));

  // Escritorio: caja de compra sticky.
  await page.setViewportSize({ width: 1366, height: 768 });
  await abrir(estado({ v: 'producto', id: muestra.id }));
  anotar('en escritorio la caja de compra es sticky', (await page.locator('.caja-compra').evaluate((n) => getComputedStyle(n).position)) === 'sticky');

  // Radio, tamaños y WhatsApp.
  await abrir(BASE + '/', 'ame-feed ame-producto-card');
  const medidas = await page.evaluate(() => {
    const px = (el, p) => parseFloat(getComputedStyle(el)[p]);
    const probe = document.createElement('div');
    probe.style.borderRadius = 'var(--iswc-radius)';
    document.body.append(probe);
    const radioKit = getComputedStyle(probe).borderTopLeftRadius;
    probe.remove();
    const t = document.querySelector('ame-feed .tarjeta');
    return {
      radioKit, radio: getComputedStyle(t).borderTopLeftRadius,
      titulo: px(t.querySelector('.tarjeta-nombre'), 'fontSize'), precio: px(t.querySelector('.precio-actual, .precio-consultar'), 'fontSize'),
      secciones: [...document.querySelectorAll('.seccion-titulo')].map((e) => px(e, 'fontSize')),
    };
  });
  anotar('el radio de la tarjeta es el del kit', medidas.radio === medidas.radioKit, `${medidas.radio} vs ${medidas.radioKit}`);
  anotar('título de tarjeta ≤ 15 px y precio ≤ 17 px', medidas.titulo <= 15 && medidas.precio <= 17, `${medidas.titulo}/${medidas.precio}`);
  anotar('títulos de sección ≤ 21 px', medidas.secciones.every((s) => s <= 21), medidas.secciones.join(','));
  const wa = await page.evaluate(() => {
    const lienzo = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const rgb = (c) => { lienzo.clearRect(0, 0, 1, 1); lienzo.fillStyle = '#000'; lienzo.fillStyle = c; lienzo.fillRect(0, 0, 1, 1); return [...lienzo.getImageData(0, 0, 1, 1).data.slice(0, 3)]; };
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    return [...document.querySelectorAll('a.wa[href*="wa.me"]')].map((a) => {
      const cs = getComputedStyle(a);
      const f = rgb(cs.backgroundColor), t = rgb(cs.color);
      const [a1, a2] = [lum(f), lum(t)].sort((x, y) => y - x);
      return { fondo: cs.backgroundColor, ratio: (a1 + 0.05) / (a2 + 0.05), fondoVisible: cs.backgroundColor !== 'rgba(0, 0, 0, 0)' };
    });
  });
  anotar('todo enlace de WhatsApp usa rgb(37, 211, 102) con contraste ≥ 4.5', wa.length > 0 && wa.every((w) => w.fondo === 'rgb(37, 211, 102)' && w.ratio >= 4.5), JSON.stringify(wa.slice(0, 2)));
  const hrefWa = await page.locator('ame-feed ame-producto-card a.wa').first().getAttribute('href');
  const idTarjeta = await page.locator('ame-feed ame-producto-card').first().getAttribute('data-id');
  const textoWa = decodeURIComponent(hrefWa.split('text=')[1]);
  const prod = datos.productos.find((p) => p.id === idTarjeta);
  anotar('el mensaje de WhatsApp termina con la URL /p/<id>/ y la referencia aparece una vez', textoWa.trimEnd().endsWith(`/p/${idTarjeta}/`) && (textoWa.split(prod.referencia).length - 1) <= 1, textoWa.slice(0, 120));

  // Ficha: tamaños.
  await abrir(estado({ v: 'producto', id: muestra.id }));
  const ficha = await page.evaluate(() => ({ t: parseFloat(getComputedStyle(document.querySelector('.detalle-nombre')).fontSize), p: parseFloat(getComputedStyle(document.querySelector('.caja-compra .precio-actual')).fontSize) }));
  anotar('el título de la ficha mide ≤ 26 px y el precio es mayor', ficha.t <= 26 && ficha.p > ficha.t, `${ficha.t}/${ficha.p}`);

  // SPA ?s=: sin recarga, sin #/, recargar conserva, atrás/adelante y enlaces viejos.
  await abrir(BASE + '/', 'ame-feed ame-producto-card');
  await page.evaluate(() => { window.__marca = 7; });
  await page.locator('ame-feed ame-producto-card a.tarjeta-enlace').first().click();
  await page.waitForSelector('ame-producto .detalle');
  const urlFicha = page.url();
  await page.locator('.ruta-miga a').nth(1).click();
  await page.waitForSelector('ame-catalogo');
  await page.locator('a.chip-cat[data-cat="cocina"]').click();
  await page.waitForTimeout(500);
  anotar('navegar inicio → ficha → catálogo no recarga el documento', (await page.evaluate(() => window.__marca)) === 7);
  anotar('la URL lleva ?s= y nunca #/', page.url().includes('?s=') && !page.url().includes('#/'), page.url());
  await page.reload();
  await page.waitForSelector('ame-catalogo ame-producto-card');
  const cuenta = (await page.locator('#cuenta-catalogo').textContent()) ?? '';
  anotar('recargar una vista filtrada abre lo mismo', cuenta.includes(String(datos.productos.filter((p) => p.categoria === 'cocina').length)), cuenta);
  await page.goBack();
  await page.waitForSelector('ame-catalogo');
  await page.goForward();
  await page.waitForSelector('ame-catalogo');
  anotar('atrás y adelante funcionan', page.url().includes('?s='));
  void urlFicha;
  await page.goto(`${BASE}/index.html#/producto/${muestra.id}`);
  await page.waitForSelector('ame-producto .detalle');
  anotar('un enlace viejo #/producto/<id> termina en su ?s=', page.url().includes('?s=') && !page.url().includes('#/'), page.url());
  // Sin hash tras recorrer filtros.
  await abrir(estado({ v: 'catalogo' }), 'ame-feed ame-producto-card');
  await page.locator('#filtro-obsequio').click().catch(() => {});
  await page.waitForTimeout(400);
  anotar('filtrar nunca deja #/ en la URL', !page.url().includes('#/'), page.url());
  void sinPrecio;

  // SEO: páginas estáticas por producto, sitemap, robots, íconos y manifest.
  const sitioAbs = datos.tienda.url.replace(/\/$/, '');
  const aLocal = (u) => u.replace(sitioAbs, BASE);
  const malas = [];
  const imagenes = new Set();
  const idsTodos = datos.productos.map((p) => p.id);
  for (let i = 0; i < idsTodos.length; i += 24) {
    await Promise.all(idsTodos.slice(i, i + 24).map(async (id) => {
      const r = await fetch(`${BASE}/p/${id}.html`);
      const h = await r.text();
      const meta = (re) => (h.match(re) ?? [])[1];
      const ld = (h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/) ?? [])[1];
      let json = null;
      try { json = JSON.parse(ld.split('<\\/').join('</')); } catch { /* inválido */ }
      const prod = Array.isArray(json) ? json.find((x) => x['@type'] === 'Product') : null;
      const producto = datos.productos.find((x) => x.id === id);
      const ok = r.status === 200 && meta(/<title>(.+?)<\/title>/) && meta(/<title>(.+?)<\/title>/).replace(/&quot;|&amp;|&lt;|&gt;/g, '_').length <= 60 && meta(/<meta name="description" content="([^"]+)"/)
        && meta(/<link rel="canonical" href="([^"]+)"/) === `${sitioAbs}/p/${id}/` && meta(/<meta property="og:image" content="([^"]+)"/)
        && meta(/<meta property="og:url" content="([^"]+)"/) === meta(/<link rel="canonical" href="([^"]+)"/)
        && prod && prod.name && (Number.isFinite(producto.precio) ? prod.offers?.price === String(producto.precio) : !prod.offers)
        && !/aggregateRating/.test(ld) && !/location\.replace/.test(h) && !/http-equiv="refresh"/i.test(h) && !/loader\.min\.mjs/.test(h);
      if (!ok) malas.push(id);
      imagenes.add(meta(/<meta property="og:image" content="([^"]+)"/));
    }));
  }
  anotar(`existen ${total} p/<id>.html con title, description, canonical, og:image y JSON-LD Product válido (sin redirección)`, malas.length === 0, malas.slice(0, 3).join(','));
  const malasDir = [];
  for (let i = 0; i < idsTodos.length; i += 24) {
    await Promise.all(idsTodos.slice(i, i + 24).map(async (id) => {
      const r = await fetch(`${BASE}/p/${id}/`);
      const h = await r.text();
      const meta = (re) => (h.match(re) ?? [])[1];
      const ok = r.status === 200 && meta(/<link rel="canonical" href="([^"]+)"/) === `${sitioAbs}/p/${id}/`
        && meta(/<meta property="og:url" content="([^"]+)"/) === `${sitioAbs}/p/${id}/`
        && /class="ficha-nombre"/.test(h) && !/location\.replace/.test(h) && !/http-equiv="refresh"/i.test(h);
      if (!ok) malasDir.push(id);
    }));
  }
  anotar(`existen ${total} fichas en p/<id>/ (URL canónica, sin redirección)`, malasDir.length === 0, malasDir.slice(0, 3).join(','));
  const sinImagen = [];
  for (const u of imagenes) { const r = await fetch(aLocal(u)); await r.arrayBuffer(); if (r.status !== 200) sinImagen.push(u); }
  anotar('todas las og:image responden 200', sinImagen.length === 0, sinImagen.slice(0, 2).join(','));
  const mapa = await (await fetch(`${BASE}/sitemap.xml`)).text();
  anotar(`sitemap.xml lista ${total + 1} URLs`, (mapa.match(/<loc>/g) ?? []).length === total + 1);
  const robots = await (await fetch(`${BASE}/robots.txt`)).text();
  anotar('robots.txt apunta al sitemap', /Sitemap: .*sitemap\.xml/.test(robots));
  const estaticos = await Promise.all(['favicon.ico', 'manifest.webmanifest', 'img/icono-192.png', 'img/icono-512.png', 'img/icono-maskable-512.png'].map(async (r) => [r, (await codigo(`${BASE}/${r}`))]));
  anotar('favicon.ico, manifest e íconos responden 200', estaticos.every(([, c]) => c === 200), JSON.stringify(estaticos.filter(([, c]) => c !== 200)));
  const manifiesto = await (await fetch(`${BASE}/manifest.webmanifest`)).json();
  anotar('el manifest tiene íconos 192 y 512 normales y maskable', ['192x192', '512x512'].every((t) => ['any', 'maskable'].every((f) => manifiesto.icons.some((i) => i.sizes === t && i.purpose === f))));
  await nuevaPagina();
  await page.goto(`${BASE}/p/${muestra.id}.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.ficha-nombre', { timeout: 30000 }).catch(() => {});
  await page.waitForSelector('a.ficha-tienda', { timeout: 30000 }).catch(() => {});
  const finalUrl = new URL(page.url());
  anotar('abrir p/<id>.html NO navega solo: se queda en la ficha estática', finalUrl.pathname.includes('/p/') && (await page.locator('.ficha-nombre').count()) === 1, finalUrl.href);
  const hrefTienda = await page.locator('a.ficha-tienda').first().getAttribute('href');
  const nTienda = await page.locator('a.ficha-tienda').count();
  anotar('la ficha estática ofrece «Ver en la tienda» a la SPA con su ?s=', nTienda === 1 && new URL(hrefTienda, page.url()).searchParams.get('s') !== null, `hay ${nTienda}, href ${hrefTienda}, url ${page.url()}`);

  // Compartir: iswc-share-button en tarjetas y ficha con la URL de la página estática.
  await abrir(estado({ v: 'producto', id: muestra.id }));
  const urlsComp = await page.locator('.caja-compra iswc-share-button, .barra-compra iswc-share-button').evaluateAll((n) => n.map((x) => x.getAttribute('url')));
  anotar('la ficha tiene iswc-share-button con la URL de su página estática', urlsComp.length >= 1 && urlsComp.every((u) => u === `${sitioAbs}/p/${muestra.id}/`), urlsComp.join(','));
  const comp = await page.evaluate(async () => {
    let llamado = null;
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (d) => { llamado = d; } });
    document.querySelector('.caja-compra iswc-share-button').share?.();
    await new Promise((r) => setTimeout(r, 300));
    return llamado;
  });
  anotar('con navigator.share simulado se llama con la URL y el texto del producto', Boolean(comp && comp.url === `${sitioAbs}/p/${muestra.id}/` && comp.text.includes('AMEH Electronics')), JSON.stringify(comp));
  const copiado = await page.evaluate(async () => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    const b = document.querySelector('.caja-compra iswc-share-button');
    b.share?.();
    // El aviso aparece cuando el portapapeles responde: se espera a que el toast lo diga.
    for (let i = 0; i < 40; i += 1) {
      await new Promise((r) => setTimeout(r, 100));
      const message = document.querySelector('iswc-toast')?.textContent ?? '';
      if (message.includes('Enlace copiado')) return message;
    }
    return document.querySelector('iswc-toast')?.textContent ?? document.body.innerText;
  });
  anotar('sin Web Share aparece «Enlace copiado»', /Enlace copiado/.test(copiado));
  await abrir(BASE + '/');
  const tarj = await page.locator('ame-producto-card .compartir-tarjeta').evaluateAll((n) => n.map((x) => x.getAttribute('url')));
  anotar('cada tarjeta del home tiene su iswc-share-button con /p/<id>/', tarj.length >= 20 && tarj.every((u) => /\/p\/[^/]+\/$/.test(u)), `${tarj.length}`);

  // Compartir (e2e propio): la ficha estática no navega sola y el paso a la SPA conserva los utm_*.
  const { correr: correrCompartir } = require('./p-compartir.cjs');
  await correrCompartir({ base: BASE, browser: navegador, anotar });

  // Demo de componentes (view/demo): la galería compartida lista y renderiza cada ame-*.
  await nuevaPagina();
  const antesDemo = errores.length;
  const manifiestoDemo = await (await fetch(`${BASE}/view/demo/manifest.json`)).json();
  const tagDemo = manifiestoDemo.map((m) => m.tag);
  await page.goto(`${BASE}/view/demo/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction((n) => document.body.innerText.includes('<ame-feed>') && document.querySelectorAll('iswc-doc-demo').length >= 1 && n > 0, tagDemo.length, { timeout: 40000 }).catch(() => {});
  await page.waitForTimeout(3000);
  const textoDemo = await page.evaluate(() => document.body.innerText);
  anotar(`view/demo/ lista los ${tagDemo.length} componentes ame-* y carga sin errores`, tagDemo.length >= 13 && tagDemo.every((t) => textoDemo.includes(`<${t}>`)) && errores.length === antesDemo, errores.slice(antesDemo, antesDemo + 2).join(' | '));

  anotar('ningún recurso propio da 404', faltantes.size === 0, [...faltantes].join(', '));
  anotar('la consola queda sin errores', errores.length === 0, errores.slice(0, 3).join(' | '));

  await navegador.close();
  console.log(`\nTotal: ${pasos.length} | fallos: ${fallos.length}`);
  if (fallos.length) {
    console.log(`FALLOS: ${fallos.join(', ')}`);
    process.exitCode = 1;
  }
}

// Tope global (por defecto 20 min): si algo se cuelga, se cierra el navegador y se sale con código 1.
const TOPE_MS = Number(process.env.AMEH_TOPE_MS ?? 1200000);
const reloj = setTimeout(async () => {
  console.error(`Tope global de ${TOPE_MS} ms superado`);
  await navegadorAbierto?.close().catch(() => {});
  process.exit(1);
}, TOPE_MS);

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    clearTimeout(reloj);
    await navegadorAbierto?.close().catch(() => {});
    process.exit(process.exitCode ?? 0);
  });
