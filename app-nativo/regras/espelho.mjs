// Fotografa a réplica do quarto (espelho.html) no Edge sem janela.
// O pedido vem pela entrada, para a sessão não aparecer na lista de processos: {"url","token","destino"}
import { chromium } from 'playwright-core';
import { text } from 'node:stream/consumers';

const { url, token, destino } = JSON.parse(await text(process.stdin));
const browser = await chromium.launch({ channel: 'msedge', headless: true, chromiumSandbox: true, timeout: 15000 });
try {
    const contexto = await browser.newContext({
        serviceWorkers: 'block', acceptDownloads: false,
        storageState: { cookies: [], origins: [{ origin: new URL(url).origin, localStorage: [{ name: 'aurora_token', value: token }] }] },
    });
    const page = await contexto.newPage();
    const r = await page.goto(url, { timeout: 8000 });
    if (!r.ok()) throw new Error(`O espelho respondeu ${r.status()}.`);
    await page.waitForSelector('body[data-pronto]', { timeout: 25000 });
    if (await page.getAttribute('body', 'data-pronto') !== 'sim') throw new Error(await page.innerText('p'));
    await page.locator('main').screenshot({ path: destino });
} catch (e) { console.error(e.message); process.exitCode = 1; }
finally { await browser.close(); }
