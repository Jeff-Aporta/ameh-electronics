// E2E contra el parpadeo: mide la página cuadro a cuadro mientras se desplaza y se navega.
// QUÉ se comprueba: la cabecera mide siempre lo mismo, el scroll no se mueve solo en ningún nivel, y al cambiar de vista
// nunca se ve la página en blanco, a medias o con el pie asomando.
// Uso suelto:  NODE_PATH=<node_modules con playwright> node tests/parpadeo.cjs     (AMEH_BASE, AMEH_CHROME)
// Como módulo:  await require('./parpadeo.cjs').correr({ base, browser, anotar });

const { chromium } = require('playwright');

const BASE = (process.env.AMEH_BASE ?? 'http://localhost:8766').replace(/\/$/, '');
const PANTALLAS = [
  { nombre: 'escritorio', viewport: { width: 1366, height: 768 } },
  { nombre: 'ventana mediana', viewport: { width: 1159, height: 995 } },
  { nombre: 'móvil', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
];

/** Se inyecta en la página: anota cada cuadro que se pinta y cada salto de diseño. */
function vigilar() {
  window.__cuadros = [];
  window.__saltos = [];
  new PerformanceObserver((lista) => {
    for (const e of lista.getEntries()) {
      window.__saltos.push({ valor: e.value, quien: (e.sources ?? []).slice(0, 2).map((s) => `${s.node?.localName ?? 'texto'}.${s.node?.className ?? ''}`).join('|') });
    }
  }).observe({ type: 'layout-shift', buffered: true });
  const cuadro = () => {
    const cabecera = document.querySelector('ame-cabecera');
    const vista = document.getElementById('vista');
    if (cabecera && vista) {
      const pie = document.querySelector('ame-pie');
      const visibles = [...vista.children].filter((n) => !n.classList.contains('vista-previa'));
      window.__cuadros.push({
        alto: Math.round(cabecera.getBoundingClientRect().height * 10) / 10,
        y: Math.round(window.scrollY),
        pie: Boolean(pie?.childElementCount) && pie.getBoundingClientRect().top < innerHeight,
        blanco: !visibles.some((n) => n.getBoundingClientRect().height > 100),
        dobles: visibles.length > 1,
        apagadas: [...document.querySelectorAll('#vista ame-producto-card')].some((c) => { const r = c.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 && getComputedStyle(c).visibility === 'visible' && Number(getComputedStyle(c).opacity) < 0.99; }),
      });
    }
    requestAnimationFrame(cuadro);
  };
  requestAnimationFrame(cuadro);
}

async function correr({ base = BASE, browser = null, anotar = null } = {}) {
  const fallos = [];
  const registrar = anotar ?? ((nombre, ok, detalle = '') => {
    console.log(`${ok ? 'OK   ' : 'FALLO'} ${nombre}${detalle ? ` — ${detalle}` : ''}`);
    if (!ok) fallos.push(nombre);
  });
  const propio = browser ?? await chromium.launch(process.env.AMEH_CHROME ? { executablePath: process.env.AMEH_CHROME } : {});
  await Promise.all(PANTALLAS.map(async ({ nombre, ...opciones }) => {
    const contexto = await propio.newContext(opciones);
    try {
      const page = await contexto.newPage();
      await page.addInitScript(vigilar);
      const listo = () => page.waitForFunction(() => document.documentElement.hasAttribute('data-listo') && document.querySelector('ame-pie')?.childElementCount, null, { timeout: 30000 });
      /** Corre una acción y resume lo que se vio en pantalla. */
      const tramo = async (accion, ms) => {
        await page.evaluate(() => { window.__cuadros = []; window.__saltos = []; });
        await accion();
        await page.waitForTimeout(ms);
        return page.evaluate(() => ({ cuadros: window.__cuadros, saltos: window.__saltos }));
      };
      const saltosDe = (s) => s.reduce((a, x) => a + x.valor, 0);
      const altos = (c) => [...new Set(c.map((x) => x.alto))];

      const carga = await (async () => {
        await page.goto(`${base}/`, { waitUntil: 'commit' });
        await listo();
        await page.waitForTimeout(500);
        return page.evaluate(() => ({ cuadros: window.__cuadros, saltos: window.__saltos }));
      })();
      registrar(`${nombre}: al cargar, la cabecera sale con su alto final`, altos(carga.cuadros).length === 1, altos(carga.cuadros).join(','));
      registrar(`${nombre}: al cargar nada salta de sitio (CLS < 0.05)`, saltosDe(carga.saltos) < 0.05, `${saltosDe(carga.saltos).toFixed(3)} ${carga.saltos.map((s) => s.quien).slice(0, 3).join(' ; ')}`);

      // Todos los niveles de scroll: se para en cada uno y la página se tiene que quedar quieta.
      const quieta = await page.evaluate(async () => {
        const cuadro = () => new Promise((r) => { requestAnimationFrame(r); });
        const cab = document.querySelector('ame-cabecera');
        const alto = cab.getBoundingClientRect().height;
        const malos = [];
        const niveles = [];
        for (let y = 0; y <= 400; y += 10) niveles.push(y);
        for (let y = 450; y <= 2000; y += 50) niveles.push(y);
        for (const y of [...niveles, ...niveles.slice().reverse()]) {
          window.scrollTo(0, y);
          for (let i = 0; i < 3; i += 1) {
            await cuadro();
            if (Math.abs(window.scrollY - y) > 1 || cab.getBoundingClientRect().height !== alto || Math.abs(cab.getBoundingClientRect().top) > 0.5) { malos.push(y); break; }
          }
        }
        window.scrollTo(0, 0);
        return { malos, revisados: niveles.length * 2 };
      });
      registrar(`${nombre}: la página se queda quieta en todos los niveles de scroll`, quieta.malos.length === 0, `${quieta.revisados} niveles, se mueven: ${quieta.malos.slice(0, 5).join(',') || 'ninguno'}`);
      if (!opciones.hasTouch) {
        await page.mouse.move(400, 500);
        const vaiven = await tramo(async () => {
          for (const dy of [60, 60, 60, -30, -30, 60, 60, -60, -60, -60]) { await page.mouse.wheel(0, dy); await page.waitForTimeout(60); }
        }, 200);
        registrar(`${nombre}: subir y bajar con la rueda no cambia la cabecera`, altos(vaiven.cuadros).length === 1, altos(vaiven.cuadros).join(','));
      }

      const navegar = async (que, accion) => {
        const { cuadros, saltos } = await tramo(accion, 1200);
        const cuenta = (k) => cuadros.filter((c) => c[k]).length;
        const ok = cuadros.length > 0 && altos(cuadros).length === 1 && !cuenta('pie') && !cuenta('blanco') && !cuenta('dobles') && !cuenta('apagadas') && saltosDe(saltos) < 0.02;
        registrar(`${nombre}: ${que} entra de una vez, sin parpadeo`, ok, `${cuadros.length} cuadros · pie ${cuenta('pie')} · en blanco ${cuenta('blanco')} · dobles ${cuenta('dobles')} · apagadas ${cuenta('apagadas')} · CLS ${saltosDe(saltos).toFixed(3)} ${saltos.map((s) => s.quien).slice(0, 2).join(' ; ')}`);
      };
      await page.evaluate(() => window.scrollTo(0, 0));
      await navegar('una categoría', () => page.locator('ame-categorias .chip-cat[data-cat="cocina"]').click());
      await navegar('otra categoría', () => page.locator('ame-categorias .chip-cat[data-cat="lavado"]').click());
      await navegar('la ficha', () => page.locator('#vista ame-producto-card a.tarjeta-enlace').first().click());
      await navegar('atrás', () => page.goBack());
      await navegar('atrás otra vez', () => page.goBack());
      await navegar('el inicio', () => page.locator('ame-cabecera a.marca').click());
    } finally {
      await contexto.close();
    }
  }));
  if (!browser) await propio.close();
  return { fallos };
}

if (require.main === module) {
  correr()
    .then(({ fallos }) => { process.exitCode = fallos.length ? 1 : 0; })
    .catch((error) => { console.error(error); process.exitCode = 1; });
}

module.exports = { correr };
