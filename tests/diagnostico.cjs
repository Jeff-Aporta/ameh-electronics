// Diagnostico rapido: imprime el estado de la pagina paso a paso.
const { chromium } = require('playwright');

const BASE = process.env.FRATELLI_BASE ?? 'http://localhost:8765';
const NAVEGADOR = process.env.FRATELLI_CHROME
  ?? 'C:/Users/jeffr/AppData/Local/ms-playwright/chromium-1260/chrome-win64/chrome.exe';

(async () => {
  const navegador = await chromium.launch({ executablePath: NAVEGADOR });
  const page = await navegador.newPage({ viewport: { width: 1366, height: 768 } });
  page.on('console', (m) => console.log(`[console:${m.type()}]`, m.text().slice(0, 300)));
  page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 300)));
  page.on('requestfailed', (r) => console.log('[fallo]', r.url().slice(0, 200), r.failure()?.errorText));
  page.on('response', async (r) => {
    const tipo = r.headers()['content-type'] ?? '';
    if (tipo.includes('html') || r.status() >= 400) {
      console.log('[resp]', r.status(), tipo.slice(0, 40), r.url().slice(0, 200));
    }
  });
  console.log('--> goto');
  await page.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(8000);
  console.log('--> defines', await page.evaluate(() => ({
    icon: !!customElements.get('iswc-icon'),
    vista: document.getElementById('vista')?.children.length ?? -1,
  })));
  await navegador.close();
})().catch((e) => { console.error('ERROR', e.message); process.exit(1); });
