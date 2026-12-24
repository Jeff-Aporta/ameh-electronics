// Traza del hilo principal: cuánto tiempo ocupa cada tarea larga (> 50 ms) mientras carga la portada.
// Uso:  NODE_PATH=<node_modules con playwright> node tests/medir-hilo.cjs [base-url]
// Imprime las 5 tareas más largas (nombre, duración) y cuántas pasan de 50 ms.
const { chromium } = require('playwright');

const BASE = (process.env.AMEH_BASE ?? process.argv[2] ?? 'http://localhost:8766').replace(/\/$/, '');
const LIMITE_MS = 50;

/** Trae la traza del navegador y devuelve las tareas del hilo principal con su duración. */
async function trazar(navegador, url) {
  const contexto = await navegador.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await contexto.newPage();
  const client = await contexto.newCDPSession(page);
  const eventos = [];
  client.on('Tracing.dataCollected', (datos) => eventos.push(...datos.value));
  await client.send('Tracing.start', {
    categories: 'devtools.timeline,disabled-by-default-devtools.timeline',
    transferMode: 'ReportEvents',
    options: 'sampling-frequency=10000',
  });
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForTimeout(5000);
  await client.send('Tracing.end');
  await new Promise((r) => setTimeout(r, 500));
  await contexto.close();
  return eventos.filter((e) => e.name === 'RunTask' && Number.isFinite(e.dur) && e.dur > 1000);
}

async function main() {
  const navegador = await chromium.launch(process.env.AMEH_CHROME ? { executablePath: process.env.AMEH_CHROME } : {});
  const tasks = await trazar(navegador, BASE);
  await navegador.close();
  const enMs = (e) => Math.round(e.dur / 1000);
  const order = [...tasks].sort((a, b) => b.dur - a.dur);
  const long = order.filter((e) => e.dur >= LIMITE_MS * 1000);
  console.log(`\nTareas largas (>= ${LIMITE_MS} ms): ${long.length} de ${tasks.length} tasks > 1 ms`);
  console.log('| # | tarea | ms |');
  console.log('|---|---|---|');
  order.slice(0, 5).forEach((e, i) => console.log(`| ${i + 1} | ${e.args?.data?.functionName || e.name} | ${enMs(e)} |`));
  const sum = long.reduce((acc, e) => acc + e.dur, 0) / 1000;
  console.log(`\nTotal en tareas >= ${LIMITE_MS} ms: ${Math.round(sum)} ms`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
