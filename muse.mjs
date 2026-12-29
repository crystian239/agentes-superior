// Conversa com o chat do Muse por um Chrome (ou Edge) de verdade, com janela visível e perfil próprio.
// O login, os captchas e as aprovações que o Muse pedir são feitos pela pessoa, na janela: nada disso é automático.
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { setTimeout as esperar } from 'node:timers/promises';

const PROGRAMAS = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium',
];

// Corre dentro da página. O campo de e-mail do login é um <input>, então não é confundido com o chat.
const NA_PAGINA = `(() => {
    const visivel = e => { const r = e.getBoundingClientRect(); return r.width > 8 && r.height > 8 && getComputedStyle(e).visibility !== 'hidden'; };
    const campo = [...document.querySelectorAll('textarea, [contenteditable="true"]')].filter(visivel).at(-1);
    const parar = [...document.querySelectorAll('button')].some(b => visivel(b) && /^(parar|interromper|stop)\\b/i.test(b.ariaLabel || b.innerText || ''));
    return { campo: !!campo, escrito: campo ? (campo.value ?? campo.innerText).trim() : '', ocupado: parar, texto: (document.querySelector('main') ?? document.body).innerText,
        focar() { campo.focus(); } };
})()`;

const linhasDe = texto => texto.split('\n').map(l => l.trim()).filter(Boolean);

// O que apareceu depois do pedido, sem o rodapé que a página já mostrava antes. Nulo: o pedido ainda não está na conversa.
// shortcut: lê o texto da tela sem conhecer o HTML do Muse; trocar por seletores se vier texto de botão junto.
export function respostaNova(antes, depois, pedido, rodape = Infinity) {
    const velhas = linhasDe(antes), novas = linhasDe(depois), inicio = pedido.slice(0, 60);
    // O pedido é a primeira repetição que não existia antes; as seguintes são o Muse citando o pedido.
    const jaHavia = velhas.filter(l => l.includes(inicio)).length;
    const i = novas.flatMap((l, n) => l.includes(inicio) ? [n] : [])[jaHavia] ?? -1;
    if (i < 0) return null;
    const resto = novas.slice(i + 1);
    while (rodape-- > 0 && resto.length && velhas.length && resto.at(-1) === velhas.at(-1)) { resto.pop(); velhas.pop(); }
    return resto.join('\n');
}
// Quantas linhas finais são da página, e não da conversa: medido assim que o pedido aparece, antes de haver resposta igual à anterior.
function medirRodape(antes, depois) {
    const a = linhasDe(antes), b = linhasDe(depois);
    let n = 0;
    while (n < a.length && n < b.length && a.at(-1 - n) === b.at(-1 - n)) n++;
    return n;
}

export function criarMuse({ url, pasta, extras = [], silencio = 8000, limite = 15 * 60_000 }) {
    let navegador;                 // { mandar, processo }
    const abas = new Map();        // agente -> { targetId, sessionId }

    function abrirNavegador() {
        const programa = PROGRAMAS.find(p => fs.existsSync(p));
        if (!programa) throw new Error('Não achei o Chrome nem o Edge neste computador.');
        fs.mkdirSync(pasta, { recursive: true });
        // Por "pipe", nenhum outro programa do computador consegue comandar este navegador, e ele fecha junto com o servidor.
        const processo = spawn(programa, [`--user-data-dir=${pasta}`, '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check', ...extras, 'about:blank'],
            { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
        const pendentes = new Map(), saida = processo.stdio[3], entrada = processo.stdio[4];
        let numero = 0, resto = '', vivo = true;
        const fechar = () => {
            if (!vivo) return;
            vivo = false; navegador = null; abas.clear();
            for (const p of pendentes.values()) p.reject(new Error('O navegador do Muse foi fechado.'));
            pendentes.clear();
        };
        processo.on('error', fechar).on('exit', fechar);
        saida.on('error', fechar);
        entrada.setEncoding('utf8').on('error', fechar).on('data', parte => {
            const mensagens = (resto + parte).split('\0');
            resto = mensagens.pop();
            for (const m of mensagens.map(t => JSON.parse(t))) {
                const p = pendentes.get(m.id);
                if (!p) continue;
                pendentes.delete(m.id);
                if (m.error) p.reject(new Error(m.error.message)); else p.resolve(m.result);
            }
        });
        const mandar = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
            if (!vivo) return reject(new Error('O navegador do Muse foi fechado.'));
            pendentes.set(++numero, { resolve, reject });
            saida.write(JSON.stringify({ id: numero, method, params, sessionId }) + '\0');
        });
        return { mandar, processo };
    }

    async function abaDe(agente) {
        navegador ??= abrirNavegador();
        const { mandar } = navegador, guardada = abas.get(agente);
        if (guardada) {
            const { targetInfos } = await mandar('Target.getTargets');
            if (targetInfos.some(t => t.targetId === guardada.targetId)) return guardada;
        }
        const { targetId } = await mandar('Target.createTarget', { url });
        const { sessionId } = await mandar('Target.attachToTarget', { targetId, flatten: true });
        const aba = {
            targetId,
            mandar: (m, p) => mandar(m, p, sessionId),
            // Durante uma troca de página não há o que ler: conta como página ainda vazia.
            async ler(depois = 'return p') {
                const r = await mandar('Runtime.evaluate', { expression: `(() => { const p = ${NA_PAGINA}; ${depois} })()`, returnByValue: true }, sessionId)
                    .catch(e => { if (!navegador) throw e; if (/session/i.test(e.message)) throw new Error('A aba do Muse foi fechada.'); });
                return r?.result?.value ?? { campo: false, escrito: '', ocupado: false, texto: '' };
            },
        };
        abas.set(agente, aba);
        return aba;
    }

    // aoPasso recebe { login: true } se a pessoa precisa entrar na conta, e { texto } a cada novidade na tela.
    async function pedir(agente, pedido, aoPasso) {
        const aba = await abaDe(agente), fim = Date.now() + limite;
        let avisou = false, p;
        for (const inicio = Date.now(); !(p = await aba.ler()).campo; await esperar(700)) {
            if (Date.now() > fim) throw new Error('Ninguém entrou na conta do Muse a tempo.');
            if (!avisou && Date.now() - inicio > 8000) { avisou = true; aoPasso({ login: true }); }
        }
        if (p.escrito) throw new Error('Já há um texto começado no chat do Muse. Envie ou apague na janela dele.');
        const antes = p.texto;
        await aba.ler('p.focar(); return p');
        await aba.mandar('Input.insertText', { text: pedido });
        await esperar(300);
        const tecla = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 };
        await aba.mandar('Input.dispatchKeyEvent', { type: 'keyDown', text: '\r', ...tecla });
        await aba.mandar('Input.dispatchKeyEvent', { type: 'keyUp', ...tecla });

        const enviado = Date.now();
        let ultima = '', mudou = Date.now(), rodape;
        // shortcut: "terminou" = tela parada e sem botão de parar; uma pausa longa do Muse sem botão encerra cedo demais.
        while (Date.now() < fim) {
            await esperar(700);
            p = await aba.ler();
            if (rodape == null && respostaNova(antes, p.texto, pedido) != null) rodape = medirRodape(antes, p.texto);
            const nova = rodape == null ? null : respostaNova(antes, p.texto, pedido, rodape);
            if (nova == null && Date.now() - enviado > 20_000) throw new Error('O pedido não apareceu no chat do Muse. Veja a janela dele.');
            if (nova && nova !== ultima) { ultima = nova; mudou = Date.now(); aoPasso({ texto: nova }); }
            if (ultima && !p.ocupado && Date.now() - mudou > silencio) return ultima;
        }
        throw new Error('O Muse passou de 15 minutos. Continue pela janela dele.');
    }

    async function sair(agente) {
        const aba = abas.get(agente);
        abas.delete(agente);
        if (aba) await navegador?.mandar('Target.closeTarget', { targetId: aba.targetId }).catch(() => {});
    }
    return { pedir, sair, fechar: () => navegador?.processo.kill() };
}
