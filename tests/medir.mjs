// Medición con Lighthouse 12 (móvil y escritorio, 3 corridas cada una, mediana de LCP/FCP/TBT/peso).
// El paquete se instala en un tmp (nada al repo): npm install --prefix <tmp> lighthouse@12
// Uso:  node tests/medir.mjs [base-url]
// Imprime una tabla markdown con la mediana de cada métrica.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const BASE = (process.env.AMEH_BASE ?? process.argv[2] ?? 'http://localhost:8766').replace(/\/$/, '');
const CORRIDAS = Number(process.env.AMEH_CORRIDAS ?? 3);
const DIR = process.env.AMEH_LH_DIR ?? mkdtempSync(join(tmpdir(), 'ameh-lighthouse-'));

/** Instala Lighthouse en el tmp si no está (una vez). */
function lighthouseEnTmp() {
  const paquete = join(DIR, 'node_modules', 'lighthouse', 'core', 'index.js');
  if (existsSync(paquete)) return paquete;
  execFileSync('npm', ['install', '--prefix', DIR, '--no-audit', '--no-fund', 'lighthouse@12'], { stdio: 'inherit' });
  return paquete;
}

/** Chrome del sistema o el de Playwright. */
function chrome() {
  if (process.env.AMEH_CHROME) return process.env.AMEH_CHROME;
  const base = join(process.env.HOME ?? '/root', '.cache', 'ms-playwright');
  if (existsSync(base)) {
    const candidatos = readdirSync(base).filter((d) => d.startsWith('chromium-')).map((d) => join(base, d, 'chrome-linux', 'chrome')).filter(existsSync);
    if (candidatos.length) return candidatos.sort().reverse()[0];
  }
  return 'google-chrome';
}

/** Mediana de una lista de números. */
function mediana(valores) {
  const orden = [...valores].sort((a, b) => a - b);
  const medio = Math.floor(orden.length / 2);
  return orden.length % 2 ? orden[medio] : (orden[medio - 1] + orden[medio]) / 2;
}

/** Corre Lighthouse y devuelve las métricas de una pasada. */
async function medir(url, movil) {
  const { default: lighthouse } = await import(pathToFileURL(lighthouseEnTmp()).href);
  const { launch } = await import(pathToFileURL(join(DIR, 'node_modules', 'chrome-launcher', 'dist', 'index.js')).href);
  const navegador = await launch({ chromePath: chrome(), chromeFlags: ['--headless=new', '--no-sandbox'] });
  try {
    const resultado = await lighthouse(url, {
      port: navegador.port,
      output: 'json',
      logLevel: 'error',
      onlyCategories: ['performance'],
      formFactor: movil ? 'mobile' : 'desktop',
      screenEmulation: movil
        ? { mobile: true, width: 360, height: 640, deviceScaleFactor: 2, disabled: false }
        : { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false },
      throttlingMethod: 'simulate',
      throttling: movil
        ? { rttMs: 150, throughputKbps: 1638.4, cpuSlowdownMultiplier: 4 }
        : { rttMs: 40, throughputKbps: 10240, cpuSlowdownMultiplier: 1 },
      maxWaitForLoad: 60000,
    });
    const lhr = resultado.lhr;
    return {
      lcp: lhr.audits['largest-contentful-paint'].numericValue,
      fcp: lhr.audits['first-contentful-paint'].numericValue,
      tbt: lhr.audits['total-blocking-time'].numericValue,
      peso: lhr.audits['total-byte-weight'].numericValue,
      elemento: lhr.audits['largest-contentful-paint-element']?.details?.items?.[0]?.items?.[0]?.node?.snippet ?? '',
    };
  } finally {
    await navegador.kill();
  }
}

const METRICAS = [['LCP', 'lcp'], ['FCP', 'fcp'], ['TBT', 'tbt'], ['Peso', 'peso']];

async function main() {
  const filas = [];
  for (const movil of [true, false]) {
    const tomas = [];
    for (let i = 0; i < CORRIDAS; i += 1) {
      const t = await medir(BASE, movil);
      tomas.push(t);
      console.log(`  ${movil ? 'móvil' : 'escritorio'} corrida ${i + 1}: LCP ${Math.round(t.lcp)} ms, FCP ${Math.round(t.fcp)} ms, TBT ${Math.round(t.tbt)} ms, peso ${Math.round(t.peso / 1024)} KiB`);
    }
    const fila = { modo: movil ? 'móvil' : 'escritorio' };
    for (const [nombre, clave] of METRICAS) fila[nombre] = mediana(tomas.map((t) => t[clave]));
    fila.elemento = tomas[0].elemento;
    filas.push(fila);
  }
  console.log('\n| Medida | Móvil (mediana) | Escritorio (mediana) |');
  console.log('|---|---|---|');
  for (const [nombre] of METRICAS) {
    const movil = filas[0][nombre];
    const escritorio = filas[1][nombre];
    const unidad = nombre === 'Peso' ? ' KiB' : ' ms';
    const fmt = (v) => (nombre === 'Peso' ? Math.round(v / 1024) : Math.round(v));
    console.log(`| ${nombre} | ${fmt(movil)}${unidad} | ${fmt(escritorio)}${unidad} |`);
  }
  console.log(`\nElemento LCP: ${filas[0].elemento}`);
  console.log(`\nBase: ${BASE} (${CORRIDAS} corridas por modo)`);
}

await main();
