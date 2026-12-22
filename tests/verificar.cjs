// Verificación WHAT del catálogo AMEH con Playwright (servidor local).
// Uso:  set NODE_PATH=<ruta con node_modules de playwright> && node tests/verificar.cjs
// La base por defecto es http://localhost:8766 (python -m http.server 8766).

const { chromium } = require('playwright');

const BASE = process.env.AMEH_BASE ?? 'http://localhost:8766';
const NAVEGADOR = process.env.AMEH_CHROME
  ?? 'C:/Users/jeffr/AppData/Local/ms-playwright/chromium-1260/chrome-win64/chrome.exe';
const RUTAS = ['#/', '#/catalogo', '#/catalogo/refrigeracion', '#/contacto'];
const fallos = [];
const pasos = [];

function anotar(nombre, ok, detalle = '') {
  const linea = `${ok ? 'OK  ' : 'FALLO'} ${nombre}${detalle ? ` — ${detalle}` : ''}`;
  pasos.push(linea);
  console.log(linea);
  if (!ok) fallos.push(nombre);
}

/** Espera a que la vista de la ruta esté pintada. */
async function irA(page, ruta) {
  await page.evaluate((destino) => { window.location.hash = destino; }, ruta);
  await page.waitForTimeout(900);
}

async function main() {
  const navegador = await chromium.launch({ executablePath: NAVEGADOR });
  const contexto = await navegador.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await contexto.newPage();
  const errores = [];
  page.on('console', (mensaje) => {
    if (mensaje.type() === 'error') errores.push(`console: ${mensaje.text()}`);
  });
  page.on('pageerror', (error) => errores.push(`pageerror: ${error.message}`));
  // Todo recurso propio (íconos, fotos, datos) debe existir: un 404 en cualquier punto del recorrido falla.
  const faltantes = new Set();
  page.on('response', (respuesta) => {
    if (respuesta.status() === 404 && respuesta.url().startsWith(BASE)) faltantes.add(respuesta.url().slice(BASE.length));
  });

  await page.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);

  // Criterio 1: las rutas cargan sin errores de consola.
  for (const ruta of RUTAS) {
    errores.length = 0;
    await irA(page, ruta);
    const hayVista = await page.locator('#vista > *').count();
    anotar(`ruta ${ruta} carga`, hayVista > 0 && errores.length === 0, errores.join(' | '));
  }

    // Criterio 2: el catálogo muestra 24 productos por página y «Ver más» suma otros 24.
  const datos = await page.evaluate(async () => (await fetch('data/productos.json')).json());
  const total = datos.productos.length;
  await irA(page, '#/catalogo');
  await page.waitForSelector('ame-producto-card');
  const cuenta = (await page.locator('#cuenta-catalogo').textContent()) ?? '';
  anotar('la cuenta del catálogo coincide con el JSON', cuenta.includes(String(total)), `cuenta: ${cuenta.trim()} / json: ${total}`);
  anotar('primera página de 24 productos', (await page.locator('ame-producto-card').count()) === Math.min(24, total));
  await page.locator('#ver-mas').click();
  await page.waitForTimeout(400);
  anotar('«Ver más» suma 24', (await page.locator('ame-producto-card').count()) === Math.min(48, total));

  // Criterio 3: búsqueda y filtro de categoría.
  const muestra = datos.productos.find((p) => p.referencia && p.imagenes.length);
  await irA(page, `#/catalogo?q=${encodeURIComponent(muestra.referencia)}`);
  const nombres = await page.locator('ame-producto-card .tarjeta-nombre').allTextContents();
  anotar('buscar por referencia encuentra el producto', nombres.some((n) => n.trim() === muestra.nombre), `buscado: ${muestra.referencia}`);
  const cat = datos.categorias[0];
  await irA(page, `#/catalogo/${cat.id}`);
  const enCat = datos.productos.filter((p) => p.categoria === cat.id).length;
  const cuentaCat = (await page.locator('#cuenta-catalogo').textContent()) ?? '';
  anotar(`la categoría ${cat.nombre} filtra`, cuentaCat.includes(String(enCat)), `cuenta: ${cuentaCat.trim()} / esperado: ${enCat}`);

  // Criterio 4: la ficha muestra precio y el WhatsApp lleva asesora y referencia.
  await irA(page, `#/producto/${muestra.id}`);
  const wa = await page.locator('.acciones-producto iswc-button').getAttribute('href');
  anotar('la ficha enlaza a WhatsApp con la referencia', Boolean(wa && wa.startsWith(datos.contacto.whatsapp) && decodeURIComponent(wa).includes(muestra.referencia)));
  anotar('la ficha nombra a la asesora', ((await page.locator('ame-producto').textContent()) ?? '').includes(datos.contacto.asesora));

  // Criterio 5: el PDF del catálogo existe.
  const pdf = await page.evaluate(async (ruta) => (await fetch(ruta, { method: 'HEAD' })).status, datos.pdf);
  anotar('el catálogo PDF se sirve', pdf === 200, `estado: ${pdf}`);

  // Criterio 6: sin scroll horizontal en 375x812 y 1366x768.
  for (const tamano of [{ width: 375, height: 812 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(tamano);
    for (const ruta of RUTAS) {
      await irA(page, ruta);
      const medida = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        ancho: window.innerWidth,
      }));
      anotar(`sin scroll horizontal en ${tamano.width}x${tamano.height} (${ruta})`, medida.scroll <= medida.ancho + 1,
        `scrollWidth ${medida.scroll} vs ${medida.ancho}`);
    }
  }

  anotar('ningún recurso propio da 404', faltantes.size === 0, [...faltantes].join(', '));

  await navegador.close();
  console.log(pasos.join('\n'));
  console.log(`\nTotal: ${pasos.length} | fallos: ${fallos.length}`);
  if (fallos.length) {
    console.log(`FALLOS: ${fallos.join(', ')}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
