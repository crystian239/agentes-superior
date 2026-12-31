// Visita de outras pessoas ao mundo + salvar o mundo na nuvem.
//
// Três caminhos, do mais simples ao mais completo:
//
// 1) ARQUIVO/LINK (funciona já, sem servidor, sem conta, sem custo):
//    o dono exporta o mundo (mundo-arquivo.mjs) e manda o arquivo; a
//    outra pessoa importa e passeia numa CÓPIA do mundo. Não é ao vivo:
//    dono e visitante não se veem. É o convite para conhecer, não a visita.
//
// 2) SUPABASE LEGADO (ao vivo, só tabelas que já existem): as tabelas
//    equipe_presenca/equipe_mensagens são isoladas pelo código mandado
//    no cabeçalho x-team-key (RLS: team_code = cabeçalho). Um código de
//    VISITA separado cria uma partição separada: quem tem o convite só
//    enxerga linhas da visita, nunca as da Sala da Equipe — desde que o
//    código de visita NUNCA seja o código da equipe (este módulo recusa).
//    Limites honestos: sem identidade verificada (visitante pode fingir
//    nome, apagar linha da visita, encher de fala), e QUEBRA quando a
//    etapa 2 da sala segura fechar o código compartilhado. Serve como
//    ponte transitória se o dono aceitar, não como desenho final.
//
// 3) RPC NOVO (ao vivo, desenho recomendado): tabelas visita_* sem
//    acesso direto da chave pública, funções security definer, código de
//    convite guardado só como resumo (hash), validade, token individual
//    por visitante, dono conferido pela credencial individual que já
//    existe (sala segura). Sobrevive à etapa 2. Precisa o dono aprovar e
//    aplicar o SQL de mundo-nitro/VISITA-E-NUVEM.md uma vez no painel do
//    Supabase — nada foi aplicado por este módulo. O mesmo SQL traz
//    mundo_salvar/mundo_carregar (mundo na nuvem, só o dono lê/escreve).
//
// Nenhum caminho manda código da equipe, credencial de funcionário ou
// chave de API para o visitante. O convite leva só: endereço do projeto,
// chave PÚBLICA (a mesma que já vai no aplicativo) e o código de visita
// com validade. Presença é real: só aparece quem publicou posição agora;
// sem publicação fresca, o visitante some da tela (nada inventado).

import { exportarMundo, importarMundo } from './mundo-arquivo.mjs';

export const PREFIXO_VISITA = 'VISITA-';
// Sem 0/O, 1/I/L: código para ditar e digitar sem confusão.
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const VALIDADE_PADRAO_MIN = 120;
export const PRESENCA_FRESCA_MS = 15000;
export const FALA_MAX = 140;

function bytesAleatorios(n, fonte) {
    if (fonte) return fonte(n);
    const b = new Uint8Array(n);
    const c = globalThis.crypto;
    if (c && c.getRandomValues) { c.getRandomValues(b); return b; }
    throw new Error('Este aparelho não tem gerador aleatório seguro para criar o convite.');
}

// Código curto de convite: VISITA- + 8 letras/números (~40 bits: adivinhar
// pela internet é inviável na prática, e ainda tem validade curta).
// Rejeição de viés: só aceita byte < 248 (31*8) para não favorecer letra.
export function gerarCodigoVisita(fonteBytes) {
    let out = '';
    while (out.length < 8) {
        for (const byte of bytesAleatorios(16, fonteBytes)) {
            if (byte >= 248) continue;
            out += ALFABETO[byte % ALFABETO.length];
            if (out.length === 8) break;
        }
    }
    return PREFIXO_VISITA + out;
}

export function normalizarCodigoVisita(texto) {
    if (typeof texto !== 'string') return null;
    const t = texto.toUpperCase().replace(/[\s_]/g, '');
    const m = t.match(/^(?:VISITA-?)?([ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8})$/);
    return m ? PREFIXO_VISITA + m[1] : null;
}

// Token individual do visitante (caminho legado/arquivo; no RPC quem gera
// é o banco). Fica só no aparelho do visitante.
export function gerarTokenVisitante(fonteBytes) {
    const b = bytesAleatorios(24, fonteBytes);
    let bin = '';
    for (const byte of b) bin += String.fromCharCode(byte);
    const b64 = typeof btoa !== 'undefined' ? btoa(bin)
        : Buffer.from(bin, 'binary').toString('base64');
    return 'vis_' + b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function limparNomeVisitante(nome) {
    if (typeof nome !== 'string') return null;
    const t = nome.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim();
    return t.length >= 2 && t.length <= 24 ? t : null;
}

export function limparFala(texto) {
    if (typeof texto !== 'string') return '';
    return texto.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ')
        .trim().slice(0, FALA_MAX);
}

// Visuais prontos do visitante (figuras conferidas no motor; a UI mostra
// nome+cor, o visitante escolhe um — não digita figura livre).
export const VISUAIS_VISITANTE = [
    { id: 'azul', nome: 'Azul', cor: '#4CC9F0', figura: 'hd-180-1.hr-831-45.ch-255-82.lg-285-110.sh-295-92' },
    { id: 'rosa', nome: 'Rosa', cor: '#F472B6', figura: 'hd-600-1.hr-515-48.ch-635-71.lg-700-110.sh-725-92' },
    { id: 'amarelo', nome: 'Amarelo', cor: '#FFB703', figura: 'hd-180-1.hr-893-35.ch-3030-66.lg-3116-110-62.sh-3016-110' },
    { id: 'roxo', nome: 'Roxo', cor: '#F72585', figura: 'hd-180-1.hr-831-49.ch-255-76.lg-285-110.sh-295-92' },
    { id: 'verde', nome: 'Verde', cor: '#A6F750', figura: 'hd-600-1.hr-540-61.ch-660-82.lg-710-82.sh-735-68' },
    { id: 'vermelho', nome: 'Vermelho', cor: '#EF476F', figura: 'hd-600-1.hr-515-45.ch-635-85.lg-700-110.sh-725-92' },
];
export function visualVisitante(id) {
    return VISUAIS_VISITANTE.find(v => v.id === id) || VISUAIS_VISITANTE[0];
}

const RE_AMBIENTE = /^[a-z0-9][a-z0-9_-]{0,39}$/;
// Posição/ambiente/direção saneados; null = publicação inválida (ignorar).
export function limparPosicao(p) {
    if (!p || typeof p !== 'object') return null;
    if (!RE_AMBIENTE.test(p.ambiente || '')) return null;
    const x = p.x, y = p.y, dir = p.dir;
    if (!Number.isInteger(x) || x < 0 || x > 63) return null;
    if (!Number.isInteger(y) || y < 0 || y > 63) return null;
    if (!Number.isInteger(dir) || dir < 0 || dir > 7) return null;
    return { ambiente: p.ambiente, x, y, dir };
}

/* ---------------- convite (texto/link para mandar) ---------------- */

// Monta o convite. modo: 'rpc' (recomendado) ou 'legado'.
// NÃO coloque código da equipe nem credencial aqui — a função recusa
// campos com esses nomes para não vazar por engano de integração.
export function criarConvite(opcoes) {
    const codigo = normalizarCodigoVisita(opcoes && opcoes.codigo);
    if (!codigo) throw new Error('Código de visita inválido.');
    for (const proibido of ['codigoEquipe', 'teamCode', 'credencial', 'donoCredencial', 'apiKey']) {
        if (opcoes[proibido]) throw new Error('Convite não pode levar ' + proibido + '.');
    }
    const validadeMin = Number.isInteger(opcoes.validadeMin) && opcoes.validadeMin > 0
        ? Math.min(opcoes.validadeMin, 24 * 60) : VALIDADE_PADRAO_MIN;
    const convite = {
        tipo: 'agentes-superior-visita',
        versao: 1,
        modo: opcoes.modo === 'legado' ? 'legado' : 'rpc',
        codigo,
        supabaseUrl: String(opcoes.supabaseUrl || '').replace(/\/+$/, ''),
        chavePublica: String(opcoes.chavePublica || ''),
        nomeMundo: String(opcoes.nomeMundo || 'Meu mundo').slice(0, 60),
        expiraEm: new Date(Date.now() + validadeMin * 60000).toISOString(),
    };
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(convite.supabaseUrl)) {
        throw new Error('Endereço do projeto inválido para o convite.');
    }
    if (!convite.chavePublica) throw new Error('Falta a chave pública da sala no convite.');
    const q = new URLSearchParams({
        c: codigo, m: convite.modo, u: convite.supabaseUrl,
        k: convite.chavePublica, e: convite.expiraEm, n: convite.nomeMundo,
    });
    convite.link = 'agentes-superior://visita?' + q.toString();
    convite.texto = '🏠 Convite para visitar meu mundo no Agentes Superior!\n' +
        'Código da visita: ' + codigo + '\n' +
        'Vale até ' + new Date(convite.expiraEm).toLocaleString('pt-BR') + '.\n' +
        'Abra o aplicativo, toque em "Visitar um mundo" e cole este convite inteiro:\n' +
        convite.link;
    return convite;
}

// Lê o que a pessoa colou: link do convite, JSON do convite ou só o
// código (aí faltam endereço/chave — a UI pede ou usa os do próprio app
// se for o mesmo projeto). Devolve null se não reconhecer.
export function lerConvite(texto) {
    if (typeof texto !== 'string') return null;
    const t = texto.trim();
    const link = t.match(/agentes-superior:\/\/visita\?(\S+)/);
    if (link) {
        const q = new URLSearchParams(link[1]);
        const codigo = normalizarCodigoVisita(q.get('c') || '');
        if (!codigo) return null;
        return {
            tipo: 'agentes-superior-visita', versao: 1,
            modo: q.get('m') === 'legado' ? 'legado' : 'rpc',
            codigo,
            supabaseUrl: (q.get('u') || '').replace(/\/+$/, ''),
            chavePublica: q.get('k') || '',
            nomeMundo: (q.get('n') || 'Meu mundo').slice(0, 60),
            expiraEm: q.get('e') || null,
            completo: !!(q.get('u') && q.get('k')),
        };
    }
    try {
        const obj = JSON.parse(t);
        if (obj && obj.tipo === 'agentes-superior-visita') {
            const codigo = normalizarCodigoVisita(obj.codigo || '');
            if (!codigo) return null;
            return Object.assign({}, obj, {
                codigo, completo: !!(obj.supabaseUrl && obj.chavePublica),
            });
        }
    } catch (e) { /* não é JSON: tenta só o código */ }
    const codigo = normalizarCodigoVisita(t);
    if (codigo) {
        return { tipo: 'agentes-superior-visita', versao: 1, modo: 'rpc', codigo,
            supabaseUrl: '', chavePublica: '', nomeMundo: 'Meu mundo',
            expiraEm: null, completo: false };
    }
    return null;
}

export function conviteExpirado(convite, agora = Date.now()) {
    if (!convite || !convite.expiraEm) return false;
    const t = Date.parse(convite.expiraEm);
    return !isNaN(t) && agora > t;
}

/* ---------------- transporte comum (REST do Supabase) ---------------- */

function baseRest(url) {
    const u = String(url || '').replace(/\/+$/, '');
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(u)) {
        throw new Error('Endereço do projeto inválido.');
    }
    return u + '/rest/v1';
}

async function chamar(fetchImpl, url, opcoes) {
    const r = await fetchImpl(url, opcoes);
    const texto = await r.text();
    if (!r.ok) {
        const e = new Error('O serviço recusou (HTTP ' + r.status + ').');
        e.status = r.status;
        throw e;
    }
    return texto ? JSON.parse(texto) : null;
}

/* ---- caminho 2: legado, partição isolada nas tabelas existentes ---- */
// opcoes: {supabaseUrl, chavePublica, codigo, codigosProibidos:[código da
// equipe], fetchImpl}. O código de visita vira team_code SÓ das linhas da
// visita; a Sala da Equipe (outro team_code) continua invisível.
export function criarTransporteLegado(opcoes) {
    const codigo = normalizarCodigoVisita(opcoes.codigo);
    if (!codigo) throw new Error('Código de visita inválido.');
    for (const proibido of opcoes.codigosProibidos || []) {
        if (proibido && String(proibido).toUpperCase() === codigo) {
            throw new Error('O código de visita não pode ser o código da equipe.');
        }
    }
    const base = baseRest(opcoes.supabaseUrl);
    const fetchImpl = opcoes.fetchImpl || globalThis.fetch;
    const headers = {
        apikey: opcoes.chavePublica,
        Authorization: 'Bearer ' + opcoes.chavePublica,
        'x-team-key': codigo,
        'Content-Type': 'application/json',
    };
    return {
        modo: 'legado',
        codigo,
        // eu: {id, nome, visualId, ehDono}; posicao: {ambiente,x,y,dir}
        async publicar(eu, posicao) {
            const pos = limparPosicao(posicao);
            if (!pos) throw new Error('Posição inválida.');
            const atividade = JSON.stringify({
                v: 1, nome: limparNomeVisitante(eu.nome) || 'Visitante',
                visual: visualVisitante(eu.visualId).id, dono: !!eu.ehDono, ...pos,
            });
            await chamar(fetchImpl, base + '/equipe_presenca', {
                method: 'POST',
                headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
                body: JSON.stringify([{
                    team_code: codigo, agente_id: 'visita:' + eu.id,
                    status: 'visita', atividade, visto_em: new Date().toISOString(),
                }]),
            });
        },
        async lerPresencas(agora = Date.now()) {
            const linhas = await chamar(fetchImpl,
                base + '/equipe_presenca?team_code=eq.' + encodeURIComponent(codigo) +
                '&status=eq.visita&limit=50', { headers });
            const out = [];
            for (const linha of linhas || []) {
                const visto = Date.parse(linha.visto_em || '');
                if (isNaN(visto) || agora - visto > PRESENCA_FRESCA_MS) continue;
                let dados;
                try { dados = JSON.parse(linha.atividade || ''); } catch (e) { continue; }
                const pos = limparPosicao(dados);
                const nome = limparNomeVisitante(dados && dados.nome);
                if (!pos || !nome || !String(linha.agente_id || '').startsWith('visita:')) continue;
                out.push({
                    id: String(linha.agente_id).slice(7), nome,
                    visualId: visualVisitante(dados.visual).id,
                    ehDono: !!dados.dono, ...pos, vistoEm: visto,
                });
            }
            return out;
        },
        async falar(eu, texto) {
            const fala = limparFala(texto);
            if (!fala) return null;
            const linhas = await chamar(fetchImpl, base + '/equipe_mensagens', {
                method: 'POST',
                headers: { ...headers, Prefer: 'return=representation' },
                body: JSON.stringify({
                    team_code: codigo, agente_id: 'visita:' + eu.id,
                    autor_nome: limparNomeVisitante(eu.nome) || 'Visitante',
                    funcao: eu.ehDono ? 'dono-visita' : 'visitante',
                    tipo: 'visita', texto: fala,
                }),
            });
            return linhas && linhas[0] ? linhas[0].id : null;
        },
        async lerFalas(desdeId = 0) {
            const linhas = await chamar(fetchImpl,
                base + '/equipe_mensagens?team_code=eq.' + encodeURIComponent(codigo) +
                '&tipo=eq.visita&id=gt.' + (Number(desdeId) || 0) +
                '&order=id.asc&limit=50', { headers });
            return (linhas || []).map(l => ({
                id: l.id,
                deId: String(l.agente_id || '').replace(/^visita:/, ''),
                nome: limparNomeVisitante(l.autor_nome) || 'Visitante',
                ehDono: l.funcao === 'dono-visita',
                texto: limparFala(l.texto),
                criadoEm: l.criado || null,
            })).filter(f => f.texto);
        },
        async sair(eu) {
            await chamar(fetchImpl,
                base + '/equipe_presenca?team_code=eq.' + encodeURIComponent(codigo) +
                '&agente_id=eq.' + encodeURIComponent('visita:' + eu.id),
                { method: 'DELETE', headers });
        },
        // Encerrar (dono): apaga presença e falas da partição da visita.
        async encerrar() {
            const filtro = '?team_code=eq.' + encodeURIComponent(codigo);
            await chamar(fetchImpl, base + '/equipe_presenca' + filtro,
                { method: 'DELETE', headers });
            await chamar(fetchImpl, base + '/equipe_mensagens' + filtro + '&tipo=eq.visita',
                { method: 'DELETE', headers });
        },
    };
}

/* ---- caminho 3: RPC novo (SQL em VISITA-E-NUVEM.md, dono aplica) ---- */
// opcoes: {supabaseUrl, chavePublica, credencialDono (só no aparelho do
// dono; visitante NÃO manda), fetchImpl}
export function criarTransporteRpc(opcoes) {
    const base = baseRest(opcoes.supabaseUrl);
    const fetchImpl = opcoes.fetchImpl || globalThis.fetch;
    const headersBase = {
        apikey: opcoes.chavePublica,
        Authorization: 'Bearer ' + opcoes.chavePublica,
        'Content-Type': 'application/json',
    };
    async function rpc(nome, corpo, comoDono) {
        const headers = { ...headersBase };
        if (comoDono) {
            if (!opcoes.credencialDono) throw new Error('Só o dono pode fazer isso (falta a credencial do dono).');
            headers['x-agent-credential'] = opcoes.credencialDono;
        }
        return chamar(fetchImpl, base + '/rpc/' + nome, {
            method: 'POST', headers, body: JSON.stringify(corpo || {}),
        });
    }
    let token = null; // token individual do visitante, só neste aparelho
    return {
        modo: 'rpc',
        // Dono: abre a visita com o código gerado no aparelho.
        async criarVisita(codigo, validadeMin = VALIDADE_PADRAO_MIN) {
            const c = normalizarCodigoVisita(codigo);
            if (!c) throw new Error('Código de visita inválido.');
            return rpc('visita_criar', {
                p_codigo: c,
                p_validade_min: Math.min(Math.max(validadeMin | 0, 5), 24 * 60),
            }, true);
        },
        async encerrarVisita() { return rpc('visita_encerrar', {}, true); },
        // Visitante: entra com código+nome+visual, recebe token próprio.
        async entrar(codigo, nome, visualId) {
            const c = normalizarCodigoVisita(codigo);
            const n = limparNomeVisitante(nome);
            if (!c) throw new Error('Código de visita inválido.');
            if (!n) throw new Error('Escolha um nome de 2 a 24 letras.');
            const r = await rpc('visita_entrar', {
                p_codigo: c, p_nome: n, p_visual: visualVisitante(visualId).id,
            }, false);
            token = r && r.token;
            if (!token) throw new Error('O serviço não devolveu o passe do visitante.');
            return { id: String(r.visitante_id), expiraEm: r.expira_em };
        },
        // Visitante publica posição (e fala junto, se houver).
        async publicar(eu, posicao, fala) {
            const pos = limparPosicao(posicao);
            if (!pos) throw new Error('Posição inválida.');
            if (!token) throw new Error('Entre na visita antes de publicar a posição.');
            return rpc('visita_publicar', {
                p_token: token, p_ambiente: pos.ambiente, p_x: pos.x,
                p_y: pos.y, p_dir: pos.dir, p_fala: limparFala(fala || ''),
            }, false);
        },
        // Dono publica a própria posição na visita aberta.
        async publicarDono(posicao, fala) {
            const pos = limparPosicao(posicao);
            if (!pos) throw new Error('Posição inválida.');
            return rpc('visita_publicar_dono', {
                p_ambiente: pos.ambiente, p_x: pos.x, p_y: pos.y,
                p_dir: pos.dir, p_fala: limparFala(fala || ''),
            }, true);
        },
        async falar(eu, texto) {
            // Fala vai junto da próxima publicação de posição; aqui força
            // uma publicação só de fala mantendo a última posição conhecida.
            if (!eu.ultimaPosicao) throw new Error('Sem posição conhecida para falar.');
            return this.publicar(eu, eu.ultimaPosicao, texto);
        },
        // Quem está na visita agora (visitante usa o token; dono, a credencial).
        async lerPresencas() {
            const linhas = token
                ? await rpc('visita_ler', { p_token: token }, false)
                : await rpc('visita_listar', {}, true);
            const out = [];
            for (const l of linhas || []) {
                const pos = limparPosicao(l);
                const nome = limparNomeVisitante(l.nome);
                if (!pos || !nome) continue;
                out.push({
                    id: String(l.visitante_id), nome,
                    visualId: visualVisitante(l.visual).id,
                    ehDono: !!l.eh_dono, ...pos,
                    fala: limparFala(l.fala || ''),
                    falaEm: l.fala_em || null,
                    vistoEm: Date.parse(l.visto_em || '') || 0,
                });
            }
            return out;
        },
        async sair() {
            if (!token) return;
            const t = token; token = null;
            await rpc('visita_sair', { p_token: t }, false);
        },
        /* mundo na nuvem (só dono; visitante não tem acesso) */
        async salvarMundoNuvem(estadoEdicao, extras = {}) {
            const arquivo = exportarMundo(estadoEdicao, extras);
            return rpc('mundo_salvar', { p_mundo: arquivo }, true);
        },
        async carregarMundoNuvem(opcoesImportar = {}) {
            const r = await rpc('mundo_carregar', {}, true);
            if (!r || !r.mundo) return null;
            const importado = importarMundo(r.mundo, opcoesImportar);
            importado.atualizadoEm = r.atualizado_em || null;
            return importado;
        },
    };
}

/* ---------------- sessão ao vivo (dono ou visitante) ---------------- */
// Junta transporte + repetição: publica minha posição quando muda (e um
// sinal de vida a cada 10s), lê os outros a cada intervalo e entrega
// {presentes, falasNovas} para a UI desenhar avatar + balão.
// opcoes: {transporte, eu:{id,nome,visualId,ehDono}, aoAtualizar,
//          aoErro, intervaloMs (padrão 2000; não baixar de 1000: é REST,
//          não tempo real de verdade — a UI deve dizer "atualiza a cada
//          poucos segundos", sem fingir instantâneo)}
export function criarSessaoVisita(opcoes) {
    const transporte = opcoes.transporte;
    const eu = { ...opcoes.eu };
    const intervaloMs = Math.max(1000, opcoes.intervaloMs || 2000);
    let timer = null, ultimaPosicao = null, ultimoEnvio = 0;
    let ultimoIdFala = 0, falasVistas = new Set(), rodando = false;

    async function publicarSePreciso(forcarFala) {
        if (!ultimaPosicao) return;
        const agora = Date.now();
        if (!forcarFala && agora - ultimoEnvio < 10000 && !publicarSePreciso.mudou) return;
        publicarSePreciso.mudou = false;
        ultimoEnvio = agora;
        eu.ultimaPosicao = ultimaPosicao;
        if (transporte.modo === 'rpc' && eu.ehDono) {
            await transporte.publicarDono(ultimaPosicao, forcarFala || '');
        } else if (transporte.modo === 'rpc') {
            await transporte.publicar(eu, ultimaPosicao, forcarFala || '');
        } else {
            await transporte.publicar(eu, ultimaPosicao);
            if (forcarFala) await transporte.falar(eu, forcarFala);
        }
    }

    async function ciclo() {
        if (!rodando) return;
        try {
            await publicarSePreciso('');
            const presentes = (await transporte.lerPresencas())
                .filter(p => p.id !== String(eu.id));
            let falasNovas = [];
            if (transporte.lerFalas) {
                falasNovas = (await transporte.lerFalas(ultimoIdFala))
                    .filter(f => f.deId !== String(eu.id));
                for (const f of falasNovas) ultimoIdFala = Math.max(ultimoIdFala, f.id || 0);
            } else {
                // RPC: a fala vem na presença; balão novo = fala_em novo.
                for (const p of presentes) {
                    if (!p.fala || !p.falaEm) continue;
                    const chave = p.id + '@' + p.falaEm;
                    if (falasVistas.has(chave)) continue;
                    falasVistas.add(chave);
                    falasNovas.push({ deId: p.id, nome: p.nome, ehDono: p.ehDono,
                        texto: p.fala, criadoEm: p.falaEm });
                }
                if (falasVistas.size > 500) falasVistas = new Set([...falasVistas].slice(-200));
            }
            if (opcoes.aoAtualizar) opcoes.aoAtualizar({ presentes, falasNovas });
        } catch (e) {
            if (opcoes.aoErro) opcoes.aoErro(e);
        }
    }

    return {
        eu,
        iniciar() {
            if (rodando) return;
            rodando = true;
            ciclo();
            timer = setInterval(ciclo, intervaloMs);
            if (timer && timer.unref) timer.unref();
        },
        async parar(sairDeVerdade = true) {
            rodando = false;
            if (timer) clearInterval(timer);
            timer = null;
            if (sairDeVerdade && transporte.sair) {
                try { await transporte.sair(eu); } catch (e) { /* já saiu/expirou */ }
            }
        },
        // UI chama quando o personagem anda/troca de ambiente.
        mover(posicao) {
            const pos = limparPosicao(posicao);
            if (!pos) return false;
            if (JSON.stringify(pos) !== JSON.stringify(ultimaPosicao)) {
                ultimaPosicao = pos;
                publicarSePreciso.mudou = true;
                publicarSePreciso('').catch(e => { if (opcoes.aoErro) opcoes.aoErro(e); });
            }
            return true;
        },
        async falar(texto) {
            const fala = limparFala(texto);
            if (!fala) return false;
            await publicarSePreciso(fala);
            return true;
        },
    };
}
