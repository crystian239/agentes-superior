import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const [pasta, entrada] = process.argv.slice(2);
const raiz = fs.realpathSync(pasta);
const origem = 'https://aurora.invalid';
const tipos = { html:'text/html', htm:'text/html', css:'text/css', js:'text/javascript', mjs:'text/javascript', json:'application/json', svg:'image/svg+xml', png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', webp:'image/webp', gif:'image/gif', ico:'image/x-icon', woff:'font/woff', woff2:'font/woff2', ttf:'font/ttf', avif:'image/avif' };
const erros = new Set();
function arquivo(nome) {
    assert(!nome.split(/[\\/]/).some(p => !p || p.startsWith('.') || /[:\0]/.test(p)), 'Caminho inválido');
    const real = fs.realpathSync(path.join(raiz, nome));
    assert(!path.relative(raiz, real).startsWith('..') && !path.isAbsolute(path.relative(raiz, real)), 'Fora do projeto');
    assert(fs.statSync(real).size <= 16_000_000, 'Arquivo grande demais');
    return real;
}
let browser;
try {
    assert(/\.html?$/i.test(entrada));
    arquivo(entrada);
    const roteiro = path.join(path.dirname(entrada), 'navegador.json');
    const passos = fs.existsSync(path.join(raiz, roteiro)) ? JSON.parse(fs.readFileSync(arquivo(roteiro), 'utf8').replace(/^\uFEFF/, '')) : [];
    assert(Array.isArray(passos) && passos.length <= 40, 'Use uma lista de até 40 passos');
    browser = await chromium.launch({ channel:'msedge', headless:true, chromiumSandbox:true, timeout:15000 });
    const contexto = await browser.newContext({ serviceWorkers:'block', acceptDownloads:false });
    await contexto.routeWebSocket('**/*', ws => ws.close());
    await contexto.route('**/*', async rota => {
        const url = new URL(rota.request().url());
        try {
            assert(url.origin === origem && rota.request().method() === 'GET');
            const nome = decodeURIComponent(url.pathname.slice(1)) + (url.pathname.endsWith('/') ? 'index.html' : '');
            const tipo = tipos[path.extname(nome).slice(1).toLowerCase()];
            assert(typeof tipo === 'string');
            const body = fs.readFileSync(arquivo(nome));
            await rota.fulfill({ body, contentType:tipo, headers:{ 'Content-Security-Policy':"default-src 'self' data: blob: 'unsafe-inline'; connect-src 'self'; object-src 'none'; frame-src 'none'; form-action 'self'" } });
        } catch {
            if (erros.size < 10) erros.add('Recurso indisponível: ' + url.pathname.slice(0,150));
            await rota.abort().catch(() => {});
        }
    });
    const fotos = fs.mkdtempSync(path.join(raiz,'.aurora-'));
    const page = await contexto.newPage();
    page.setDefaultTimeout(3000);
    await page.addInitScript(() => {
        const animados = new WeakSet();
        for (const evento of ['animationstart','transitionstart'])
            document.addEventListener(evento, e => animados.add(e.target), true);
        window.auroraAnimou = elemento => animados.has(elemento);
    });
    page.on('pageerror', e => { if (erros.size < 10) erros.add(e.message.slice(0,300)); });
    page.on('console', m => { if (m.type() === 'error' && erros.size < 10) erros.add(m.text().slice(0,300)); });
    const url = origem + '/' + entrada.split(/[\\/]/).map(encodeURIComponent).join('/');
    async function conferir(nome, largura, altura) {
        await page.setViewportSize({ width:largura, height:altura });
        await page.goto(url, {waitUntil:'load', timeout:8000});
        await page.waitForTimeout(300);
        const estado = await page.evaluate(() => ({
            largura:document.documentElement.scrollWidth,
            texto:document.body.innerText.slice(0,600),
            elementos:document.querySelectorAll('canvas,svg,img,video,input,button,textarea').length
        }));
        console.log(nome, JSON.stringify(estado));
        if (estado.largura > largura + 1) erros.add(nome + ': conteúdo ultrapassa a largura da tela');
        if (!estado.texto.trim() && !estado.elementos) erros.add(nome + ': página aparentemente vazia');
        await foto(nome);
    }
    async function foto(nome) {
        const destino = path.join(fotos,nome+'.png');
        fs.writeFileSync(destino, await page.screenshot({animations:'disabled'}), {flag:'wx'});
        console.log('Captura:', path.relative(raiz,destino));
    }
    await conferir('celular',390,844);
    await conferir('desktop',1366,768);
    let verificou = false;
    try {
        for (const [acao, seletor, valor] of passos) {
            const alvo = page.locator(seletor || 'body');
            switch (acao) {
                case 'clicar': await alvo.click(); break;
                case 'preencher': await alvo.fill(valor); break;
                case 'tecla': await alvo.press(valor); break;
                case 'arrastar': await alvo.dragTo(page.locator(valor)); break;
                case 'hover': await alvo.hover(); break;
                case 'animou':
                    await page.waitForFunction(el => window.auroraAnimou(el), await alvo.elementHandle());
                    verificou = true;
                    break;
                case 'recarregar': await page.reload(); break;
                case 'visivel': await alvo.waitFor({state:'visible'}); verificou = true; break;
                case 'oculto': await alvo.waitFor({state:'hidden'}); verificou = true; break;
                case 'texto': assert(valor?.length); await alvo.filter({hasText:valor}).first().waitFor({state:'visible'}); verificou = true; break;
                default: throw Error('Ação inválida: '+acao);
            }
            console.log('OK', acao, seletor ?? '');
        }
        if (!verificou && (passos.length || await page.locator('button,input,textarea,select,[draggable=true],[role=button]').count()))
            erros.add('Falta navegador.json com uma verificação do comportamento interativo.');
    } finally { if (passos.length) await foto('resultado'); }
} catch (e) { erros.add(String(e).slice(0,1000)); }
finally { await browser?.close(); }
for (const erro of erros) console.log('FALHA:', erro);
process.exitCode = erros.size ? 1 : 0;
