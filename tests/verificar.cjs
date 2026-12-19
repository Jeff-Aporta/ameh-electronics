// Verificación WHAT de la tienda Fratelli con Playwright (servidor local).
// Uso:  set NODE_PATH=<ruta con node_modules de playwright> && node tests/verificar.cjs
// La base por defecto es http://localhost:8765 (python -m http.server 8765).

const { chromium } = require('playwright');

const BASE = process.env.FRATELLI_BASE ?? 'http://localhost:8765';
const NAVEGADOR = process.env.FRATELLI_CHROME
  ?? 'C:/Users/jeffr/AppData/Local/ms-playwright/chromium-1260/chrome-win64/chrome.exe';
const RUTAS = ['#/', '#/catalogo', '#/moto/ftr-125', '#/carrito', '#/checkout', '#/contacto'];
const fallos = [];
const pasos = [];

function anotar(nombre, ok, detalle = '') {
  const linea = `${ok ? 'OK  ' : 'FALLO'} ${nombre}${detalle ? ` — ${detalle}` : ''}`;
  pasos.push(linea);
  console.log(linea);
  if (!ok) fallos.push(nombre);
}

/** Elige una opción de un iswc-select como lo haría una persona. */
async function elegir(page, id, texto) {
  const select = page.locator(`#${id}`);
  await select.click();
  const porRol = page.getByRole('option', { name: texto, exact: true });
  try {
    await porRol.waitFor({ state: 'visible', timeout: 8000 });
    await porRol.click();
  } catch {
    await page.locator(`iswc-option[value="${texto === 'Doble propósito' ? 'doble-proposito' : texto}"]`).click();
  }
  await page.waitForTimeout(250);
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

  await page.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);

  // Criterio 1: las 6 rutas cargan sin errores de consola.
  for (const ruta of RUTAS) {
    errores.length = 0;
    await irA(page, ruta);
    const hayVista = await page.locator('#vista > *').count();
    anotar(`ruta ${ruta} carga`, hayVista > 0 && errores.length === 0, errores.join(' | '));
  }

  // Criterio 2: filtros del catálogo.
  await irA(page, '#/catalogo');
  await page.waitForSelector('.tarjeta-moto');
  const totalInicial = await page.locator('.tarjeta-moto').count();
  anotar('catálogo muestra las 7 motos', totalInicial === 7, `vistas: ${totalInicial}`);
  await elegir(page, 'filtro-categoria', 'Doble propósito');
  const dobleProposito = await page.locator('.tarjeta-moto').count();
  anotar('filtro doble propósito deja 4 motos', dobleProposito === 4, `vistas: ${dobleProposito}`);
  await elegir(page, 'filtro-categoria', 'Todas');
  await elegir(page, 'filtro-orden', 'Precio: menor a mayor');
  const primero = await page.locator('.tarjeta-moto .moto-nombre').first().textContent();
  anotar('orden precio asc pone FTR 100 primero', (primero ?? '').trim() === 'FTR 100', `primera: ${(primero ?? '').trim()}`);

  // Criterio 3: carrito, checkout y pedido confirmado.
  await irA(page, '#/moto/ftr-125');
  await page.locator('.boton-agregar').click();
  await page.waitForTimeout(400);
  const contador = (await page.locator('#contador-carrito').textContent()) ?? '';
  anotar('agregar FTR 125 deja el contador en 1', contador.trim() === '1', `contador: ${contador.trim()}`);
  await irA(page, '#/checkout');
  await page.locator('#checkout-nombre').fill('Ana Torres');
  await page.locator('#checkout-telefono').fill('3023135108');
  await page.locator('.panel-paso:not([hidden]) iswc-button').click();
  await page.waitForTimeout(300);
  await page.locator('#checkout-direccion').fill('Calle 10 # 20-30');
  await page.locator('#checkout-ciudad').fill('Medellín');
  await page.locator('.panel-paso:not([hidden]) iswc-button').click();
  await page.waitForTimeout(300);
  await page.locator('.panel-paso:not([hidden]) iswc-button').click();
  await page.waitForTimeout(600);
  const pedido = (await page.locator('#pedido-confirmado').textContent()) ?? '';
  anotar('pedido confirmado con número', /FRA-\d{5}/.test(pedido), `pedido: ${pedido.trim()}`);
  const contadorFinal = (await page.locator('#contador-carrito').textContent()) ?? '';
  anotar('el carrito queda vacío tras confirmar', contadorFinal.trim() === '0', `contador: ${contadorFinal.trim()}`);
  await irA(page, '#/carrito');
  const vacio = await page.locator('iswc-empty-state').count();
  anotar('la vista de carrito muestra el estado vacío', vacio === 1, `estados vacíos: ${vacio}`);

  // Criterio 4: sin scroll horizontal en 375x812 y 1366x768.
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
