// Ponte com o site (docs/hotel/ponte-mobile.js): quem está no .exe e quem está no navegador se veem nas salas públicas.
// Só abre conexões de saída, para o Realtime do Supabase, e não grava nada lá. Tudo que chega de lá é de gente sem conta.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { MAX_LADO } from './app-nativo/regras/motor/planta.js';

const SALA_VALIDA = /^[\w-]{1,64}$/;
const CAMPOS = ['x', 'y', 'z', 'dir', 'base', 'gesto', 'figura', 'lema', 'danca', 'noChao', 'dormindo', 'handitem', 'efeitoId', 'destino'];
const MAX_REMOTOS = 30;   // por sala, abaixo das 50 vagas: ninguém do site tranca a porta para as contas daqui
const MAX_PASSOS = 20;    // atualizações do boneco por segundo, por pessoa
const MAX_DIRETO = 60;    // mensagens por segundo na ligação direta, por pessoa; quem passa disso volta ao Supabase

const MAX_AGENTES = 10;   // agentes de fora por sala, somados aos MAX_REMOTOS sem encher as 50 vagas

const inteiro = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
const casa = c => Array.isArray(c) && c.length === 2 && c.every(v => inteiro(v, MAX_LADO - 1));

// Só passa o que o jogo entende, dentro dos limites; o resto da mensagem é ignorado.
function lerAvatar(a) {
    const r = {};
    if (!a || typeof a !== 'object') return r;
    if (casa([a.x, a.y])) [r.x, r.y] = [a.x, a.y];
    if (casa(a.destino)) r.destino = [...a.destino];
    if (Number.isFinite(a.z) && Math.abs(a.z) <= 100) r.z = a.z;
    if (Number.isFinite(a.dir)) r.dir = ((Math.round(a.dir) % 8) + 8) % 8;
    if (inteiro(a.danca, 4)) r.danca = a.danca;
    for (const k of ['handitem', 'efeitoId']) if (inteiro(a[k], 9999)) r[k] = a[k];
    for (const k of ['noChao', 'dormindo']) if (typeof a[k] === 'boolean') r[k] = a[k];
    if (['std', 'wlk', 'sit', 'lay'].includes(a.base)) r.base = a.base;
    if (a.gesto === null || typeof a.gesto === 'string' && /^\p{L}{1,24}$/u.test(a.gesto)) r.gesto = a.gesto;
    if (typeof a.figura === 'string' && /^[\w.-]{1,200}$/.test(a.figura)) r.figura = a.figura;
    if (typeof a.lema === 'string') r.lema = a.lema.replace(/\p{C}/gu, '').slice(0, 38);
    return r;
}
const nomeDoSite = n => `${String(typeof n === 'string' ? n : '').normalize('NFC').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/ +/g, ' ').trim().slice(0, 18) || 'Visitante'} (site)`;
// Como a pessoa fica para quem chega depois: já no destino e sem repetir o gesto.
const parado = ({ destino, gesto, ...a }) => destino ? { ...a, x: destino[0], y: destino[1] } : a;

// Os agentes que o .exe guarda, para o site desenhar: nome, roupa e se rodam por API (os de app/Api.cs). Nada da conversa nem da chave sai daqui.
const POR_API = new Set(['openrouter', 'opencodezen', 'opencodego', 'openai', 'geminiapi', 'groq', 'deepseek', 'mistral', 'apipropria']);
export function lerAgentes(pasta, sala) {
    let ids;
    try { ids = fs.readdirSync(pasta); } catch { return []; }
    return ids.flatMap(dir => {
        try {
            const a = JSON.parse(fs.readFileSync(path.join(pasta, dir, 'agente.json'), 'utf8').replace(/^\uFEFF/, ''));
            return a.SalaId === sala ? [{ id: String(a.Id), nome: String(a.Nome).slice(0, 18), figura: a.Figura, api: POR_API.has(a.Provedor) }] : [];
        } catch { return []; }   // pasta que não é de agente, ou arquivo sendo gravado agora
    });
}

function ehPublica(chave) {
    if (chave.startsWith('sb_publishable_')) return true;
    try { return JSON.parse(Buffer.from(chave.split('.')[1], 'base64url')).role === 'anon'; } catch { return false; }
}

const PONTE_URL_PADRAO = 'https://xrnasaatjalabztqsgpx.supabase.co';
const PONTE_CHAVE_PADRAO = 'sb_publishable_evCBh1_V5maHrXXGxfGbBQ_UbYByfe2';

/** Cria a ponte por padrão (só desliga com PONTE_SITE=0). "hotel" é o que o servidor empresta: conexoes, presentes, enviar, atualizarLista, falaValida e flood. */
export function criarPonte(env, hotel, { espera = 1000, batida = 25_000, stun = ['stun:stun.l.google.com:19302'] } = {}) {
    if (env.PONTE_SITE === '0') return null;
    const PONTE_URL = env.PONTE_URL || PONTE_URL_PADRAO;
    const PONTE_CHAVE = env.PONTE_CHAVE || PONTE_CHAVE_PADRAO;
    if (!/^https?:\/\//.test(PONTE_URL) || !URL.canParse(PONTE_URL) || !ehPublica(PONTE_CHAVE)) {
        console.warn('Ponte com o site desligada: confira PONTE_URL e PONTE_CHAVE no .env (só a chave pública do Supabase).');
        return null;
    }
    const endereco = `${PONTE_URL.replace(/^http/, 'ws').replace(/\/+$/, '')}/realtime/v1/websocket?apikey=${encodeURIComponent(PONTE_CHAVE)}&vsn=1.0.0`;
    const marca = `exe-${crypto.randomUUID().slice(0, 8)}-`;   // começo dos ids daqui no site: é por ela que o eco é reconhecido
    const dono = `pc-${createHash('sha256').update(`${os.hostname()}|${import.meta.dirname}`).digest('hex').slice(0, 16)}`;   // o mesmo a cada abertura: o site troca a lista em vez de somar
    const lugares = new Map();     // agente daqui -> casa onde está, contada pelo .exe
    const elos = new Map();        // conexão local -> a ligação dela com o site
    const fantasmas = new Map();   // sala -> Map(id no site -> conexão fantasma)
    const lembrados = new Map(hotel.agentesFora?.ler() ?? []);   // sala -> { dono: { deId, lista } }: os agentes dos outros, que ficam aqui mesmo com o dono fora
    const bonecos = new Map();     // sala -> Map(dono:agente -> conexão fantasma)
    let ref = 0, webrtc = null;
    // Ligação direta com cada navegador: ligada por padrão (só desliga com PONTE_DIRETO=0).
    // Passos e falas não gastam a cota do Supabase, que só apresenta os dois.
    if (env.PONTE_DIRETO !== '0') import('node-datachannel').then(m => {
        webrtc = m;
        for (const [sala, daSala] of fantasmas)
            for (const [id, f] of daSala)
                if (f.querDireto && !f.pc) ligarDireto(sala, id, f);
    }, e => console.warn(`Ligação direta desligada: ${e.message}`));

    function mandar(elo, event, payload, topic = elo.topico) {
        if (elo.ws?.readyState !== WebSocket.OPEN) return;
        elo.ws.send(JSON.stringify({ topic, event, payload, ref: String(++ref) }));
        return String(ref);
    }
    // Só transmite pelos canais P2P WebRTC abertos (sem fallback pelo Supabase).
    function difundir(elo, event, payload) {
        if (!elo.dentro) return;
        const { sala } = elo.c, presenca = ouvinte(sala)?.presenca;
        const canais = presenca && [...presenca.keys()].filter(id => !id.startsWith(marca)).map(id => fantasmas.get(sala)?.get(id)?.canal).filter(c => c?.isOpen());
        if (!canais?.length) return;
        const texto = JSON.stringify({ event, payload });
        for (const c of canais) try { c.sendMessage(texto); } catch { /* canal fechou agora */ }
    }
    function mandarParaFantasma(f, event, payload) {
        if (!f?.canal?.isOpen()) return false;
        try { f.canal.sendMessage(JSON.stringify({ event, payload })); return true; } catch { return false; }
    }
    function acharFantasma(quem) {
        const alvo = String(quem || '').toLowerCase();
        for (const [sala, daSala] of fantasmas) {
            for (const [id, f] of daSala) {
                if (f.id === quem || id === quem || f.nome.toLowerCase() === alvo) return { sala, id, f };
            }
        }
        return null;
    }
    const publico = a => Object.fromEntries(CAMPOS.filter(k => a[k] !== undefined).map(k => [k, a[k]]));

    // ---------- Ligação de cada jogador local

    function conectar(elo) {
        const ws = elo.ws = new WebSocket(endereco);
        elo.vivo = true;
        ws.onopen = () => { elo.pedido = mandar(elo, 'phx_join', { config: { broadcast: { self: false }, presence: { key: elo.id } } }); };
        ws.onmessage = ({ data }) => {
            if (elo.ws !== ws) return;
            elo.vivo = true;
            // Uma exceção solta aqui derrubaria o hotel inteiro.
            try { receber(elo, JSON.parse(data)); } catch (e) { console.warn(`Ponte com o site: ${e.message}`); }
        };
        ws.onclose = ws.onerror = () => cair(elo, ws);
        elo.pulso = setInterval(() => {
            if (!elo.vivo) return cair(elo, ws);   // sem resposta desde o último sinal: a conexão morreu calada
            elo.vivo = false;
            mandar(elo, 'heartbeat', {}, 'phoenix');
            if (elo === ouvinte(elo.c.sala)) contarAgentes(elo, true);
        }, batida);
    }
    function largar(elo) {
        const { ws } = elo;
        clearInterval(elo.pulso); clearTimeout(elo.volta);
        elo.ws = elo.presenca = null; elo.dentro = false;
        ws?.close();
    }
    function cair(elo, ws) {
        if (elo.ws !== ws) return;
        largar(elo);
        elo.volta = setTimeout(conectar, Math.min(60_000, espera * 2 ** elo.quedas++), elo);
        sincronizar(elo.c.sala);
    }

    function receber(elo, m) {
        if (m?.topic !== elo.topico) return;
        const p = m.payload ?? {}, { sala } = elo.c;
        if (m.event === 'phx_reply' && m.ref === elo.pedido) {
            if (p.status !== 'ok') return cair(elo, elo.ws);
            elo.quedas = 0; elo.dentro = true;
            // Uma vez só: o site tira da sala quem republica a presença. Daí em diante, só "avatar".
            mandar(elo, 'presence', { type: 'presence', event: 'track', payload: { nome: elo.c.nome, avatar: parado({ ...publico(elo.c.avatar), destino: elo.destino }), sala } });
        } else if (m.event === 'phx_error' || m.event === 'phx_close') cair(elo, elo.ws);
        else if (m.event === 'presence_state' || m.event === 'presence_diff') {
            if (m.event === 'presence_state') elo.presenca = new Map();
            const presenca = elo.presenca ??= new Map(), metas = lado => Object.entries(lado ?? {}).flatMap(([id, v]) => (v?.metas ?? []).map(meta => [id, meta]));
            for (const [id, meta] of metas(m.event === 'presence_state' ? p : p.joins)) presenca.set(id, (presenca.get(id) ?? new Map()).set(meta.phx_ref, meta));
            // Republicar a presença chega como entrada e saída juntas: só sai quem ficou sem nenhuma.
            for (const [id, { phx_ref }] of metas(p.leaves)) if (presenca.get(id)?.delete(phx_ref) && !presenca.get(id).size) presenca.delete(id);
            if (elo === ouvinte(sala)) sincronizar(sala);
        } else if (m.event === 'broadcast' && elo === ouvinte(sala) && p.event === 'direto') ouvir(sala, p.event, p.payload);
    }

    // ---------- Ligação direta

    // shortcut: uma tentativa por entrada na sala; se cair, segue pelo Supabase até a pessoa entrar de novo.
    function ligarDireto(sala, id, f) {
        const elo = ouvinte(sala);
        if (!webrtc || !elo) return;
        try {
            const pc = f.pc = new webrtc.PeerConnection('hotel', { iceServers: stun, maxMessageSize: 16_384 }), canal = pc.createDataChannel('hotel');
            let mandou = false, recentes = [];
            const oferecer = () => {
                const oferta = !mandou && f.pc === pc && pc.localDescription()?.sdp;
                if (!oferta) return;
                mandou = true; f.oferta = elo.id;
                mandar(elo, 'broadcast', { type: 'broadcast', event: 'direto', payload: { deId: elo.id, para: id, oferta } });
            };
            // Um pacote só, com todos os caminhos; se o STUN demorar, vai com os que já achou.
            pc.onGatheringStateChange(estado => { if (estado === 'complete') oferecer(); });
            setTimeout(oferecer, 2000).unref();
            canal.onOpen(() => {
                f.canal = canal;
                const atual = ouvinte(sala);
                if (atual) {
                    const texto = JSON.stringify({ event: 'avatar', payload: { deId: atual.id, avatar: { id: atual.id, nome: atual.c.nome, ...publico({ ...atual.c.avatar, gesto: null, destino: atual.destino }) } } });
                    try { canal.sendMessage(texto); } catch { /* fechou agora */ }
                    contarAgentes(atual, false);
                    const estado = hotel.estadoSala?.(sala);
                    if (estado) mandarParaFantasma(f, 'sala-estado', { deId: atual.id, sala: estado });
                }
            });
            canal.onClosed(() => { if (f.pc === pc) desligar(f); });
            pc.onStateChange(estado => { if (['disconnected', 'failed', 'closed'].includes(estado) && f.pc === pc) desligar(f); });
            canal.onMessage(texto => {
                const agora = Date.now();
                recentes = recentes.filter(hora => agora - hora < 1000);
                if (f.pc !== pc || typeof texto !== 'string') return;
                if (recentes.push(agora) > MAX_DIRETO) return desligar(f);
                try {
                    const { event, payload } = JSON.parse(texto);
                    if (['avatar', 'fala', 'interacao', 'dm', 'amizade', 'sala-estado', 'sala-movel', 'agentes', 'agentes-quarto'].includes(event))
                        ouvir(sala, event, { ...payload, deId: id });   // por aqui ninguém fala por outro
                } catch { /* mensagem torta */ }
            });
        } catch (e) { console.warn(`Ligação direta: ${e.message}`); desligar(f); }
    }
    function desligar(f) {
        const { pc } = f;
        f.pc = f.canal = f.oferta = null;
        try { pc?.close(); } catch { /* já fechada */ }
    }

    // ---------- Agentes de IA daqui

    function contarAgentes(elo, soSeMudou) {
        const lista = (hotel.agentesDaSala?.(elo.c.sala) ?? []).map(a => ({ ...a, ...(lugares.has(a.id) && { casa: lugares.get(a.id) }) })), texto = JSON.stringify(lista);
        if (!elo.dentro || soSeMudou && texto === (elo.agentes ?? '[]')) return;
        elo.agentes = texto;
        difundir(elo, 'agentes', { deId: elo.id, dono, lista });
    }

    // ---------- Agentes de IA dos outros

    // Quem fala pelo site é dono de si; outro .exe diz de que PC é, porque o id dele muda a cada abertura.
    const donoDe = d => d.deId.startsWith('exe-') ? /^pc-[0-9a-f]{16}$/.test(d.dono) && d.dono !== dono ? d.dono : null : d.deId;
    function lembrar(sala, d) {
        const deQuem = donoDe(d);
        if (!deQuem || !Array.isArray(d.lista)) return;
        const lista = d.lista.slice(0, MAX_AGENTES).filter(a => typeof a?.id === 'string' && a.id.length <= 64 && lerAvatar(a).figura)
            .map(a => ({ id: a.id, nome: nomeDoSite(a.nome), figura: a.figura, api: a.api === true, ...(casa(a.casa) && { casa: a.casa }) }));
        // Um agente fica numa sala só: o último aviso vale.
        for (const [outra, donos] of lembrados) if (outra !== sala && donos[deQuem]) {
            donos[deQuem].lista = donos[deQuem].lista.filter(a => !lista.some(n => n.id === a.id));
            if (!donos[deQuem].lista.length) delete donos[deQuem];
            arrumarAgentes(outra);
        }
        const donos = lembrados.get(sala) ?? {};
        delete donos[deQuem];
        if (lista.length) donos[deQuem] = { deId: d.deId, lista };
        for (const velho of Object.keys(donos).slice(0, -20)) delete donos[velho];
        lembrados.set(sala, donos);
        hotel.agentesFora?.gravar([...lembrados]);
        arrumarAgentes(sala);
    }
    // Deixa na sala exatamente os lembrados: com "(off)" quando o dono saiu, menos os que rodam por API. Só há bonecos onde há alguém daqui.
    function arrumarAgentes(sala) {
        const tem = bonecos.get(sala) ?? new Map(), quer = new Map(), presenca = [...ouvinte(sala)?.presenca?.keys() ?? []];
        if ([...elos.values()].some(e => e.c.sala === sala)) for (const [deQuem, { deId, lista }] of Object.entries(lembrados.get(sala) ?? {})) {
            const online = presenca.some(id => deId.startsWith('exe-') ? id.slice(0, 13) === deId.slice(0, 13) : id === deId);
            for (const a of lista) if (quer.size < MAX_AGENTES) quer.set(`${deQuem}:${a.id}`, { ...a, solto: !online, nome: online || a.api ? a.nome : a.nome.replace(/\(site\)$/, '(off)') });
        }
        let mudou = false;
        for (const [k, a] of tem) if (!quer.has(k)) { tem.delete(k); hotel.conexoes.delete(a.chave); mudou = true; }
        for (const [k, { nome, figura, casa: lugar, solto }] of quer) {
            const a = tem.get(k), destino = lugar && { destino: lugar }, avatar = { figura, lema: 'Agente de IA', solto };
            if (!a) {
                const novo = { ...fantasma(sala, '', parado({ dir: 2, ...avatar, ...destino })), nome, visto: String(lugar) };
                tem.set(k, novo); hotel.conexoes.set(novo.chave, novo); mudou = true;
            } else if (a.nome !== nome || a.avatar.figura !== figura || a.avatar.solto !== solto || a.visto !== String(lugar)) {
                const anda = a.visto !== String(lugar) && destino;
                a.nome = nome; a.visto = String(lugar); Object.assign(a.avatar, parado({ ...avatar, ...anda }));
                for (const p of hotel.presentes(sala)) hotel.enviar(p, { avatar: { id: a.id, nome, ...avatar, ...anda } });
            }
        }
        bonecos.set(sala, tem);
        if (mudou) hotel.atualizarLista(sala);
    }

    // ---------- Quem é do site

    // Dois jogadores daqui na mesma sala recebem tudo em dobro: só um deles escuta.
    const ouvinte = sala => [...elos.values()].find(e => e.c.sala === sala && e.presenca);

    const fantasma = (sala, nome, avatar) => ({ res: { write() {} }, id: crypto.randomUUID(), chave: crypto.randomUUID(), sala, nome: nomeDoSite(nome), contaId: null,
        semCaixa: true, remoto: true, recentes: [], avatar });

    function sincronizar(sala) {
        const presenca = ouvinte(sala)?.presenca ?? new Map(), daSala = fantasmas.get(sala) ?? new Map();
        let sairam = 0, entraram = 0;
        for (const [id, f] of daSala) if (!presenca.has(id)) { desligar(f); daSala.delete(id); hotel.conexoes.delete(f.chave); sairam++; }
        for (const [id, metas] of presenca) {
            if (daSala.size >= MAX_REMOTOS) break;
            if (daSala.has(id) || id.startsWith(marca) || id.length > 64) continue;
            const meta = [...metas.values()].at(-1);
            const f = { ...fantasma(sala, meta.nome, parado(lerAvatar(meta.avatar))), passos: [], querDireto: meta.direto === true };
            daSala.set(id, f); hotel.conexoes.set(f.chave, f); entraram++;
            if (f.querDireto) ligarDireto(sala, id, f);
        }
        fantasmas.set(sala, daSala);
        arrumarAgentes(sala);
        if (sairam || entraram) hotel.atualizarLista(sala);
        // Quem chegou leu a presença antiga: conta onde e como cada um daqui está agora.
        if (entraram) for (const e of elos.values()) if (e.c.sala === sala) mostrar(e, { ...e.c.avatar, gesto: null, destino: e.destino });
        if (entraram) contarAgentes(ouvinte(sala));
    }

    function ouvir(sala, evento, d) {
        const f = fantasmas.get(sala)?.get(d?.deId);
        if (!f) return;
        if (evento === 'direto') {
            if (!f.pc || !f.oferta || d.para !== f.oferta || typeof d.resposta !== 'string') return;
            f.oferta = null;
            try { f.pc.setRemoteDescription(d.resposta, 'answer'); } catch { desligar(f); }
            return;
        }
        // Passos, falas e agentes chegam somente via canal P2P direto.
        const todos = dados => { for (const p of hotel.presentes(sala)) hotel.enviar(p, dados); };
        if (evento === 'avatar' || evento === 'agentes') {
            const agora = Date.now();
            f.passos = f.passos.filter(hora => agora - hora < 1000);
            if (f.passos.length >= MAX_PASSOS) return;
            f.passos.push(agora);
        }
        if (evento === 'agentes') {
            lembrar(sala, d);
        } else if (evento === 'agentes-quarto') {
            const a = d.tipo === 'fala' && bonecos.get(sala)?.get(`${donoDe(d)}:${d.agente}`), texto = typeof d.texto === 'string' ? d.texto.replace(/\s+/g, ' ').slice(0, 120) : '';
            if (a && hotel.falaValida(texto) && !hotel.flood(a, texto)) todos({ modo: 'falar', texto: texto.trim(), de: a.id, nome: a.nome });
        } else if (evento === 'avatar') {
            const novo = lerAvatar(d.avatar), nome = d.avatar?.nome === undefined ? f.nome : nomeDoSite(d.avatar.nome);
            Object.assign(f.avatar, parado(novo));
            todos({ avatar: { id: f.id, nome, ...novo } });
            if (nome !== f.nome) { f.nome = nome; hotel.atualizarLista(sala); }
        } else if (evento === 'fala') {
            const { modo, texto, x, y, para } = d;
            if (!['falar', 'gritar', 'sussurrar'].includes(modo) || !hotel.falaValida(texto) || hotel.flood(f, texto)) return;
            if (modo === 'sussurrar') {
                const alvo = hotel.presentes(sala).find(p => !p.remoto && (p.id === para || p.nome.toLowerCase() === String(para || '').toLowerCase()));
                if (alvo) hotel.enviar(alvo, { modo, texto: texto.trim(), de: f.id, nome: f.nome, para: alvo.nome, ...(casa([x, y]) && { x, y }) });
                return;
            }
            if (para != null) return;
            todos({ modo, texto: texto.trim(), de: f.id, nome: f.nome, ...(casa([x, y]) && { x, y }) });
        } else if (evento === 'interacao') {
            const { tipo, paraId, item } = d;
            if (!['respeitar', 'passar_item', 'acenar', 'beijar'].includes(tipo)) return;
            const alvo = hotel.presentes(sala).find(p => !p.remoto && p.id === paraId);
            if (!alvo) return;
            todos({ interacao: { tipo, deId: f.id, deNome: f.nome, paraId: alvo.id, paraNome: alvo.nome, ...(item != null && { item: Number(item) || 0 }) } });
        } else if (evento === 'dm') {
            const texto = typeof d.texto === 'string' ? d.texto.trim().slice(0, 200) : '';
            if (!texto || hotel.flood(f, texto)) return;
            const alvo = hotel.presentes(sala).find(p => !p.remoto && (p.id === d.paraId || p.nome.toLowerCase() === String(d.para || '').toLowerCase()));
            if (!alvo) return;
            hotel.enviar(alvo, { dm: { de: f.nome, para: alvo.nome, texto, hora: Number(d.hora) || Date.now(), p2p: true } });
        } else if (evento === 'amizade') {
            if (!['pedir', 'aceitar', 'recusar', 'remover'].includes(d.acao)) return;
            const alvo = hotel.presentes(sala).find(p => !p.remoto && (p.id === d.paraId || p.nome.toLowerCase() === String(d.para || '').toLowerCase()));
            if (!alvo) return;
            hotel.enviar(alvo, { amizade: { acao: d.acao, de: f.nome, para: alvo.nome, p2p: true } });
        } else if (evento === 'sala-estado' || evento === 'sala-movel') {
            if (d.sala && typeof d.sala === 'object') todos({ p2pSala: { evento, de: f.nome, sala: d.sala } });
            else if (evento === 'sala-movel' && d.movel && typeof d.movel === 'object') todos({ p2pSala: { evento, de: f.nome, movel: d.movel } });
        }
    }

    // ---------- O que o servidor avisa

    const mostrar = (elo, avatar) => difundir(elo, 'avatar', { deId: elo.id, avatar: { id: elo.id, nome: elo.c.nome, ...publico(avatar) } });
    return {
        entrar(c) {
            if (!SALA_VALIDA.test(c.sala)) return;
            const elo = { c, id: marca + c.id, topico: `realtime:hotel-sala-${c.sala}`, quedas: 0 };
            elos.set(c, elo);
            conectar(elo);
            arrumarAgentes(c.sala);
        },
        sair(c) {
            const elo = elos.get(c);
            if (!elo) return;
            elos.delete(c);
            mandar(elo, 'phx_leave', {});
            largar(elo);
            sincronizar(c.sala);
        },
        andar(c, avatar) {
            const elo = elos.get(c);
            if (!elo) return;
            elo.destino = avatar.destino;
            mostrar(elo, avatar);
        },
        // O .exe conta onde estão os agentes dele e o que eles dizem por conta própria.
        agentes(c, lista) {
            for (const a of lista) if (typeof a?.id === 'string' && casa(a.casa)) lugares.set(a.id, a.casa);
            const elo = elos.has(c) && ouvinte(c.sala);
            if (elo) contarAgentes(elo, true);
        },
        agenteFalou(c, id, texto) {
            const elo = elos.get(c);
            if (elo && hotel.agentesDaSala?.(c.sala).some(a => a.id === id)) difundir(elo, 'agentes-quarto', { deId: elo.id, dono, tipo: 'fala', agente: id, texto });
        },
        renomear(c) { if (elos.has(c)) mostrar(elos.get(c), {}); },
        falar(c, { modo, texto, x, y }) {
            const elo = elos.get(c);
            if (elo) difundir(elo, 'fala', { deId: elo.id, nome: c.nome, modo, texto, x, y });
        },
        sussurrar(c, alvoId, { texto, x, y }) {
            const elo = elos.get(c), achado = acharFantasma(alvoId);
            return !!(elo && achado && mandarParaFantasma(achado.f, 'fala', { deId: elo.id, nome: c.nome, modo: 'sussurrar', para: achado.id, texto, x, y }));
        },
        interacao(c, alvoId, dados) {
            const elo = elos.get(c), achado = acharFantasma(alvoId);
            return !!(elo && achado && mandarParaFantasma(achado.f, 'interacao', { deId: elo.id, deNome: c.nome, paraId: achado.id, paraNome: achado.f.nome, ...dados }));
        },
        dm(deNome, paraNome, texto) {
            const achado = acharFantasma(paraNome);
            if (!achado) return false;
            const elo = ouvinte(achado.sala);
            return !!(elo && mandarParaFantasma(achado.f, 'dm', { deId: elo.id, de: deNome, para: achado.f.nome, texto, hora: Date.now() }));
        },
        amizade(deNome, paraNome, acao) {
            const achado = acharFantasma(paraNome);
            if (!achado) return false;
            const elo = ouvinte(achado.sala);
            return !!(elo && mandarParaFantasma(achado.f, 'amizade', { deId: elo.id, de: deNome, para: achado.f.nome, acao }));
        },
        salaMovel(sala, movel) {
            const elo = ouvinte(sala);
            if (elo) difundir(elo, 'sala-movel', { deId: elo.id, movel });
        },
    };
}
