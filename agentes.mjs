// Agentes que usam a assinatura da pessoa: chama os programas oficiais, já instalados e com login feito neste computador.
// O hotel não lê nem guarda o login deles. Cada agente mexe só na pasta de trabalho da sala.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

const casa = os.homedir();
const curto = alvo => String(alvo ?? '').split(/[\\/]/).at(-1).slice(0, 60);

// Cada programa: onde procurar, como chamar, como entregar o pedido e como ler cada linha que ele devolve.
// ler() devolve só o que a linha trouxe: { sessao, passo, fala, resposta, erro, fim }.
const PROGRAMAS = {
    claude: {
        nome: 'Claude', arquivo: 'claude', lugares: [path.join(casa, '.local/bin')],
        // Sem terminal, sem conectores e sem as configurações pessoais: um pedido não alcança e-mail nem outros projetos.
        args: s => ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'acceptEdits', '--setting-sources', '', '--strict-mcp-config',
            '--tools', 'Read,Write,Edit,Glob,Grep,WebSearch,WebFetch', '--allowedTools', 'WebSearch,WebFetch', ...(s ? ['--resume', s] : [])],
        entrada: t => t,
        ler(e) {
            if (e.type === 'result') return { sessao: e.session_id, fim: true, ...(e.is_error ? { erro: e.result || e.subtype } : { resposta: e.result }) };
            if (e.type !== 'assistant') return {};
            const b = e.message?.content?.[0] ?? {}, i = b.input ?? {};
            if (b.type === 'text') return { fala: b.text };
            const verbo = { Read: 'Lendo', Write: 'Escrevendo', Edit: 'Editando', Glob: 'Procurando arquivos', Grep: 'Procurando', WebSearch: 'Pesquisando', WebFetch: 'Abrindo' }[b.name];
            return b.type === 'tool_use' && verbo ? { passo: `${verbo} ${curto(i.file_path) || i.query || i.url || i.pattern || ''}`.trim() } : {};
        },
    },
    codex: {
        nome: 'Codex', arquivo: 'codex', lugares: [],
        extensao: ['.vscode/extensions', /^openai\.chatgpt-/, 'bin/windows-x86_64'],
        // Sem as configurações pessoais (e os conectores delas); a proteção do Windows precisa ser pedida de novo.
        args: s => ['exec', '--json', '--skip-git-repo-check', '--ignore-user-config', '-c', 'windows.sandbox="elevated"', '--sandbox', 'workspace-write', ...(s ? ['resume', s] : []), '-'],
        entrada: t => t,
        ler(e) {
            const i = e.item ?? {};
            if (e.type === 'thread.started') return { sessao: e.thread_id };
            if (e.type === 'turn.completed') return { fim: true };
            if (e.type === 'turn.failed' || e.type === 'error') return { fim: e.type === 'turn.failed', erro: e.error?.message ?? e.message };
            if (e.type === 'item.completed' && i.type === 'agent_message') return { fala: i.text, resposta: i.text };
            if (e.type === 'item.started' && i.type === 'command_execution') return { passo: 'Usando o terminal' };
            if (e.type === 'item.completed' && i.type === 'file_change') return { passo: `Escrevendo ${curto(i.changes?.[0]?.path)}` };
            return e.type === 'item.started' && i.type === 'web_search' ? { passo: `Pesquisando ${i.query ?? ''}`.trim() } : {};
        },
    },
    antigravity: {
        nome: 'Antigravity', arquivo: 'agy', lugares: [path.join(casa, 'AppData/Local/agy/bin')],
        args: s => ['--input-format', 'stream-json', '--output-format', 'stream-json', '--mode', 'accept-edits', '--sandbox', ...(s ? ['--conversation', s] : []), '-p', ''],
        entrada: t => JSON.stringify({ event: 'user', message: { content: t } }) + '\n',
        ler(e) {
            if (e.event === 'init') return { sessao: e.conversation_id };
            if (e.event === 'result') return { fim: true, ...(e.result.status === 'SUCCESS' ? { resposta: e.result.response } : { erro: e.result.error || e.result.status }) };
            const p = e.step_update ?? {}, par = p.tool_info?.parameters ?? {};
            if (p.step_type !== 'tool' || p.state !== 'ACTIVE') return {};
            const verbo = { read_file: 'Lendo', write_file: 'Escrevendo', edit_file: 'Editando', search_web: 'Pesquisando', run_command: 'Usando o terminal' }[p.tool_name];
            return { passo: verbo ? `${verbo} ${curto(par.Path) || par.query || ''}`.trim() : 'Trabalhando' };
        },
    },
};
export const nomeDoAgente = tipo => PROGRAMAS[tipo]?.nome;
export const lerLinha = (tipo, evento) => PROGRAMAS[tipo].ler(evento);

// O que o agente diz aparece para a sala toda: sem links de arquivo, sem marcas de formatação e sem o caminho da pasta pessoal.
export function limparFala(texto, pasta = '') {
    let t = String(texto ?? '').replace(/\[([^\]]+)\]\(file:[^)]*\)/g, '$1').replace(/\*\*|`/g, '');
    for (const c of [pasta, casa]) if (c) for (const v of new Set([c, c.replaceAll('\\', '/')])) t = t.replaceAll(v, '');
    return t.trim();
}

// shortcut: no Windows só acha programas .exe; o Codex instalado pelo npm (.cmd) não é visto se a extensão do VS Code não existir.
function achar({ arquivo, lugares, extensao }) {
    const nome = process.platform === 'win32' ? `${arquivo}.exe` : arquivo, pastas = [...(process.env.PATH ?? '').split(path.delimiter), ...lugares];
    if (extensao) {
        const raiz = path.join(casa, extensao[0]);
        const versoes = fs.existsSync(raiz) ? fs.readdirSync(raiz).filter(d => extensao[1].test(d)) : [];
        pastas.push(...versoes.map(d => path.join(raiz, d, extensao[2])).sort((a, b) => fs.statSync(path.dirname(path.dirname(b))).mtimeMs - fs.statSync(path.dirname(path.dirname(a))).mtimeMs));
    }
    return pastas.filter(Boolean).map(p => path.join(p, nome)).find(p => fs.existsSync(p));
}

export function criarAgente(tipo, { pasta, limite = 15 * 60_000 }) {
    const programa = PROGRAMAS[tipo], sessoes = new Map(), rodando = new Map();
    process.on('exit', () => { for (const p of rodando.values()) p.kill(); });
    return {
        async pedir(sala, texto, aoPasso) {
            const exe = achar(programa);
            if (!exe) throw new Error(`O ${programa.nome} não está instalado neste computador.`);
            const trabalho = path.join(pasta, sala);
            fs.mkdirSync(trabalho, { recursive: true });
            const p = spawn(exe, programa.args(sessoes.get(sala)), { cwd: trabalho, windowsHide: true });
            rodando.set(sala, p);
            const relogio = setTimeout(() => p.kill(), limite);
            let resposta = '', erro = '', fim = false, reclamacao = '', guardada;
            const contar = t => { if (t) aoPasso({ texto: limparFala(t, trabalho) }); };
            try {
                const saiu = new Promise((resolve, reject) => p.on('error', reject).on('close', resolve));
                saiu.catch(() => {});
                p.stderr.on('data', d => { reclamacao = (reclamacao + d).slice(-300); });
                p.stdin.on('error', () => {}).end(programa.entrada(texto));
                for await (const linha of createInterface({ input: p.stdout })) {
                    let e; try { e = JSON.parse(linha); } catch { continue; }
                    const r = programa.ler(e);
                    if (r.sessao) sessoes.set(sala, r.sessao);
                    // A última fala costuma ser a própria resposta: só é contada como passo se vier outra coisa depois.
                    if (r.passo || r.fala) { contar(guardada); guardada = r.fala; contar(r.passo); }
                    if (r.resposta) resposta = r.resposta;
                    if (r.erro) erro = r.erro;
                    fim ||= !!r.fim;
                }
                await saiu;
            } finally { clearTimeout(relogio); rodando.delete(sala); }
            if (fim && resposta) return limparFala(resposta, trabalho);
            // O detalhe técnico fica no terminal do hotel; a sala vê uma frase curta.
            console.warn(`${programa.nome}:`, erro || reclamacao || 'parou sem responder');
            throw new Error(erro ? limparFala(erro, trabalho).slice(0, 160) : `o ${programa.nome} parou sem responder. Confira se ele está com o login feito.`);
        },
        async sair(sala) { rodando.get(sala)?.kill(); sessoes.delete(sala); },
    };
}
