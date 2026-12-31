// O WIRED do app nativo: regras/wired.js roda aqui, sem navegador, e conversa com o app por uma linha JSON por vez.
// O app manda onde está cada boneco e o que a pessoa fez; daqui saem as mudanças na sala, as janelas e os desenhos por cima da cena.
// Quem anda é sempre o app. Cada linha daqui leva "n", e o app devolve o último "n" que aplicou: assim um retrato antigo não desfaz uma ordem nova.
import fs from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { abrirPagina, arvore, erroNoFormulario, letras, novo, notas, paineis, No, Pincel } from './pagina-wired.mjs';

const enviarLinha = o => process.stdout.write(JSON.stringify(o) + '\n');
// A saída é só do protocolo.
console.log = console.info = console.warn = (...a) => console.error(...a);

const reduzir = process.argv.includes('--reduzir');
abrirPagina(reduzir);
const { Motor, Avatar, noMundo, desenharEfeitoAvatar, desenharItemMao, desenharMascote } = await import('./regras/motor/motor.js');
const { Sala } = await import('./regras/motor/sala.js');
const { GESTOS, ehWired } = await import('./regras/motor/wired.js');
const { arrumarCatalogo } = await import('./regras/motor/loja.js');
const { ligarJogos } = await import('./regras/jogos-ui.js');
const { SALAS_PUBLICAS } = await import('./regras/publicas.js');
const { CONQUISTAS } = await import('./regras/motor/jogos.js');
const { ligarWired, ehRelogio } = await import('./regras/wired.js');
const { ehDado, ehMaquinaOuComida, infoItemMao, itemDeMobi } = await import('./regras/motor/itens-mao.js');

const catalogo = arrumarCatalogo(JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../cache/dados/moveis.json'), 'utf8')));
const espera = ms => new Promise(ok => setTimeout(ok, ms));

// ---------- Ordens para o app

let n = 0, doBoneco = 0, daCamera = 0, vez = 0, calado = 0, sincronizando = false;
function mandar(o, tipo) {
    if (calado) return;
    if (!sincronizando) sincronizar();   // o app precisa da sala já mudada antes de obedecer
    enviarLinha({ ...o, n: ++n, vez });
    if (tipo === 'boneco') doBoneco = n;
}
const avisar = texto => mandar({ t: 'avisar', texto });

// ---------- Pedidos de rede: a sessão da pessoa fica com o app

const pendentes = new Map();
let pedidos = 0, origem = 'http://localhost';
const resposta = (status, corpo) => ({ ok: status >= 200 && status < 300, status, json: async () => corpo });
const buscar = globalThis.fetch;
globalThis.fetch = (url, opcoes = {}) => {
    url = String(url);
    if (!url.startsWith('/')) return buscarFora(url, opcoes);
    if (!/^\/(wired-var|eventos)(\?|$)/.test(url)) return Promise.reject(new Error(`Fora do WIRED: ${url}`));
    return new Promise((ok, falha) => {
        const r = ++pedidos;
        pendentes.set(r, (status, corpo) => { pendentes.delete(r); if (status) ok(resposta(status, corpo)); else falha(new Error('Sem conexão')); });
        mandar({ t: 'pedir', r, url, corpo: opcoes.body ? JSON.parse(opcoes.body) : undefined });
    });
};
// O endereço é escolhido pelo dono da sala, e quem visita é que faz o pedido. Valem as regras do navegador:
// o outro site precisa aceitar pedidos do hotel (CORS), e nada de seguir redirecionamentos.
export async function buscarFora(url, { method = 'GET', headers = {}, body } = {}) {
    const alvo = new URL(url);
    if (!/^https?:$/.test(alvo.protocol)) throw new Error('Endereço inválido');
    const pedir = extra => buscar(alvo, { redirect: 'error', signal: AbortSignal.timeout(10_000), ...extra, headers: { Origin: origem, ...extra.headers } });
    const aceita = r => alvo.origin === origem || ['*', origem].includes(r.headers.get('access-control-allow-origin'));
    if (method !== 'GET' && alvo.origin !== origem) {
        const antes = await pedir({ method: 'OPTIONS', headers: { 'Access-Control-Request-Method': method, 'Access-Control-Request-Headers': 'content-type' } });
        if (!antes.ok || !aceita(antes) || !/(^|[\s,])(\*|content-type)([\s,]|$)/i.test(antes.headers.get('access-control-allow-headers') ?? '')) throw new Error('O site não aceita pedidos do hotel');
    }
    const r = await pedir({ method, headers, body });
    if (!aceita(r)) throw new Error('O site não aceita pedidos do hotel');
    const texto = await r.text();
    if (texto.length > 100_000) throw new Error('Resposta grande demais');
    return { ok: r.ok, status: r.status, json: async () => JSON.parse(texto) };
}

// ---------- O motor daqui não anima nem desenha a sala: só responde às regras e repassa as ordens

const visuais = new Map(), M = Motor.prototype, tela = new No('canvas');
const motor = new Motor(tela, { carregar() {}, compor() {} }, [], {});
Object.defineProperty(motor, 'tempo', { get: () => performance.now() / 1000 });
const calar = f => { calado++; try { return f(); } finally { calado--; } };
motor.visual = classe => visuais.get(classe.split('*')[0]) ?? null;
motor.deslizar = (quem, de, ms = 500, curva = 0) => { if (!reduzir && idDe(quem)) mandar({ t: 'deslizar', id: idDe(quem), de, ms, curva }); };
motor.andar = (a, x, y) => {
    const ok = calar(() => M.andar.call(motor, a, x, y));
    if (ok) mandar({ t: 'andar', id: idDe(a), x, y }, 'boneco');
    return ok;
};
motor.levar = (a, casa, ms = 0, curva = 0) => {
    calar(() => M.levar.call(motor, a, casa, ms, curva));
    mandar({ t: 'levar', id: idDe(a), x: a.casa[0], y: a.casa[1], ms: reduzir ? 0 : ms, curva }, 'boneco');
};
motor.assentar = () => { calar(() => M.assentar.call(motor)); mandar({ t: 'assentar' }, 'boneco'); };
motor.selecionar = m => { motor.selecionado = m; mandar({ t: 'selecionar', id: m?.idMobi ?? null }); };
motor.centralizar = () => mandar({ t: 'centralizar' });

const eu = new Avatar('', '', 0, 0);
function registrar(a, id) {
    a.id = id;
    a.parar = () => { a.caminho = []; mandar({ t: 'parar', id }, 'boneco'); };
    a.visto = { dir: a.dir, figura: a.figura, item: a.handitem ?? 0, alfa: 1 };
    return a;
}
registrar(eu, 'eu');
const idDe = q => q instanceof Avatar ? q.id : q.idMobi;

// ---------- WIRED, com as mesmas ligações de docs/hotel/app.js

const estado = { nome: '', salas: [], grupos: [], emblemas: [], efeitos: [], moedas: {}, conquistas: {} };
const CAMPOS = ['estado', 'x', 'y', 'z', 'dir', 'wired', 'idWired', 'vars', 'tempo', 'duracao', 'bau', 'uiCfg', 'contractCfg', 'rotulo', 'rotuloFixo', 'recordes', 'premiado'];
const DA_SALA = ['varsHabbo', 'varsSala', 'bots', 'mascotes'], DO_PERFIL = ['grupos', 'emblemas', 'efeitos', 'conquistas', 'xp', 'progresso', 'conquistasGanhas', 'missoes', 'emblemasDesbloqueados'];
let gravado = new Map(), perfilGravado = {};
const retratoPerfil = () => Object.fromEntries(DO_PERFIL.map(k => [k, texto(estado[k])]));
const texto = v => v === undefined ? undefined : JSON.stringify(v);
// O que o servidor já tem. As caixas WIRED guardam no estado só a piscada, que não vai para lá.
function lembrar(dados) {
    gravado = new Map(dados.moveis.map(x => [x.idMobi, Object.fromEntries(CAMPOS.map(k => [k, texto(x[k])]))]));
    gravado.set('', Object.fromEntries(DA_SALA.map(k => [k, texto(dados[k])])));
}
// shortcut: junta as mudanças por 300 ms, e fechar o app nesse instante perde a última; gravar ao fechar se fizer falta.
let espera300;
const salvar = () => { espera300 ??= setTimeout(gravar, 300); };
// Só o que mudou desde a última gravação, móvel por móvel.
function gravar() {
    clearTimeout(espera300); espera300 = null;
    const dados = motor.sala?.dados;
    if (!dados) return;
    const diferenca = (alvo, campos, chave) => {
        const antes = gravado.get(chave) ?? {}, agora = {}, mudou = {};
        for (const k of campos) {
            if (k === 'estado' && ehWired(alvo)) continue;
            agora[k] = texto(alvo[k]);
            if (agora[k] !== antes[k]) mudou[k] = alvo[k] ?? null;
        }
        gravado.set(chave, agora);
        return mudou;
    };
    const moveis = dados.moveis.filter(m => !m.temporario && m.idMobi).map(m => ({ id: m.idMobi, campos: diferenca(m, m.lado ? CAMPOS.filter(c => !/^([xyz]|dir)$/.test(c)) : CAMPOS, m.idMobi) })).filter(m => Object.keys(m.campos).length);
    const doQuarto = diferenca(dados, DA_SALA, '');
    if (moveis.length || Object.keys(doQuarto).length) mandar({ t: 'salvar', sala: dados.id, moveis, dados: doQuarto });
    // Só o que mudou: o resto pode ter mudado no site enquanto isso.
    const perfil = retratoPerfil(), mudou = DO_PERFIL.filter(k => perfil[k] !== perfilGravado[k]);
    if (mudou.length) { perfilGravado = perfil; mandar({ t: 'perfil', perfil: Object.fromEntries(mudou.map(k => [k, estado[k]])) }); }
}

let viajando = false, viagem = 0;
const wired = ligarWired({
    motor, eu, estado, novo, salvar, avisar,
    icone: classe => novo('img', { classe }),
    balao: t => mandar({ t: 'balao', texto: t }),
    abrirPainel: () => mandar({ t: 'fecharPaineis' }),
    teleportar: teleportarWired, viajando: () => viajando,
    entrar: i => { viagem++; mandar({ t: 'entrar', sala: estado.salas[i].id }); },
    premiar: classe => { if (catalogo.has(classe)) mandar({ t: 'premiar', classe }); else avisar('Este prêmio não existe no catálogo.'); },
    onSyncRede: (evento, para) => mandar({ t: 'rede', evento, para }),
});
paineis.wired.querySelector('.fechar').onclick = wired.fechar;

// A mesma janela de Jogos do site.
const jogos = ligarJogos({
    motor, eu, estado, novo, avisar, salvar, salasPublicas: SALAS_PUBLICAS,
    getSalaAtual: () => motor.sala?.dados, entrarSala: s => { paineis.jogos.hidden = true; mandar({ t: 'entrar', sala: s.id }); },
});
paineis.jogos.querySelector('.fechar').onclick = () => { paineis.jogos.hidden = true; };

const vizinhas = m => [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y]) => [m.x + x, m.y + y]);
const naSala = (m, sala) => motor.sala === sala && sala.dados.moveis.includes(m);

async function teleportarWired(sala, alvos, rapido) {
    if (viajando || !alvos.length) return;
    const alvo = alvos[Math.floor(Math.random() * alvos.length)], antes = rapido ? .1 : .5;
    viajando = true; viagem++; eu.parar();
    // O brilho começa antes de o boneco mudar de lugar e termina um segundo depois.
    if (!reduzir) mandar({ t: 'brilho', nome: rapido ? 'BlueTwinkle' : 'Twinkle', dura: antes + 1 });
    let saiu, entrou;
    try {
        await espera(antes * 1000);
        if (!naSala(alvo, sala)) return;
        // Se não dá para ficar no mobi, vale uma casa ao lado dele.
        const casa = sala.lugares(alvo)[0]?.[0] ?? vizinhas(alvo).find(c => sala.apoio(...c));
        if (!casa) return;
        saiu = sala.apoio(...eu.casa)?.movel;
        motor.levar(eu, casa);
        entrou = sala.apoio(...casa)?.movel;
        mandar({ t: 'enquadrar' });
    } finally { viajando = false; }
    wired.pisou(saiu, entrou);
}

// A alavanca só funciona de perto: quem está longe anda até ela antes.
async function chegarPerto(m) {
    const { sala } = motor, longe = ([x, y]) => Math.max(Math.abs(eu.casa[0] - x), Math.abs(eu.casa[1] - y));
    if (viajando) return false;
    if (longe([m.x, m.y]) <= 1) return true;
    const pedido = ++viagem;
    if (!vizinhas(m).sort((a, b) => longe(a) - longe(b)).some(c => motor.andar(eu, ...c))) { avisar('Não dá para chegar perto.'); return false; }
    do await espera(50); while (eu.de || eu.caminho.length);
    return !viajando && pedido === viagem && naSala(m, sala) && longe([m.x, m.y]) <= 1;
}

// A mesma ordem de usar() em docs/hotel/app.js. "proprio" é o móvel de que o app cuida: aqui só avisa o WIRED.
async function usar(m, tag, proprio) {
    if (motor.marcados) return;
    const usado = () => wired.disparar({ tipo: 'usado', mobi: m });
    if (ehWired(m)) return wired.configurar(m);
    if (wired.ehEspecial(m)) return wired.configurarEspecial(m);
    if (!wired.podeUsar(m)) return usado();
    if (wired.ehPlacar(m)) return;
    if (wired.ehHighscore(m)) { motor.usar(m); wired.abrirHighscore(m); return usado(); }
    if (wired.ehRoda(m)) { wired.girarRoda(m); return usado(); }
    if (ehRelogio(m)) { wired.usarRelogio(m, tag); return usado(); }
    if (m.classe === 'wf_box') {
        const dx = Math.sign(m.x - eu.casa[0]), dy = Math.sign(m.y - eu.casa[1]);
        if (Math.abs(m.x - eu.casa[0]) + Math.abs(m.y - eu.casa[1]) === 1) {
            const x = m.x + dx, y = m.y + dy, z = motor.sala.encaixe(motor.sala.info(m), x, y, m.dir, m, (i, j) => motor.ocupada(i, j));
            if (z !== null) { const de = [m.x, m.y, m.z]; Object.assign(m, { x, y, z }); motor.deslizar(m, de, 250, 0); motor.assentar(); salvar(); }
        }
        return usado();
    }
    if (proprio) return usado();
    if (jogos.aoUsarJogo(m)) return usado();
    const info = motor.sala.info(m);
    if (ehDado(info)) {
        if (!await chegarPerto(m)) return;
        m.estado = 1 + Math.floor(Math.random() * 6); m.desde = motor.tempo;
        mandar({ t: 'usou', id: m.idMobi, estado: m.estado }); avisar(`${info.nome} rolou: ${m.estado}!`);
        salvar(); wired.estadoMudou(m);
        return usado();
    }
    if (ehMaquinaOuComida(info)) {
        if (!await chegarPerto(m)) return;
        eu.handitem = itemDeMobi(info);
        avisar(`Você pegou: ${infoItemMao(eu.handitem)?.nome ?? 'item'}.`);
        return usado();
    }
    if (m.classe.startsWith('wf_floor_switch') && !await chegarPerto(m)) return;
    if (motor.usar(m)) { motor.assentar(); mandar({ t: 'usou', id: m.idMobi, estado: m.estado }); salvar(); wired.estadoMudou(m); }
    usado();
}

// ---------- O que mudou desde a última conta: móveis e bonecos

let vistos = new Map(), bots = 0;
const aparenciaDe = m => {
    const a = motor.aparencias.get(m) ?? {}, c = motor.cliques.get(m) ?? {};
    return [a.alfa ?? 1, !!a.atravessa || c.modo === 1, a.cor ?? null, a.forca ?? 0, !!c.semSelecao];
};
function sincronizar() {
    if (!motor.sala) return;
    sincronizando = true;
    try {
        const { moveis } = motor.sala.dados, lista = [], vivos = new Set();
        for (const m of moveis) {
            const id = m.idMobi ??= crypto.randomUUID(), v = vistos.get(id), a = aparenciaDe(m);
            vivos.add(id);
            if (v && v[0] === m.x && v[1] === m.y && v[2] === m.z && v[3] === m.dir && v[4] === m.estado && v[5] === m.desde && v[6].every((q, i) => q === a[i])) continue;
            lista.push({ id, x: m.x, y: m.y, z: m.z, dir: m.dir, estado: m.estado ?? 0, ...(v && v[5] !== m.desde && { desde: 1 }), a, ...(!v && { classe: m.classe }) });
            vistos.set(id, [m.x, m.y, m.z, m.dir, m.estado, m.desde, a]);
        }
        const saiu = [...vistos.keys()].filter(id => !vivos.has(id));
        for (const id of saiu) vistos.delete(id);
        if (lista.length || saiu.length) mandar({ t: 'moveis', lista, saiu });
        for (const a of motor.avatares) {
            if (!a.id) {
                registrar(a, `wired:${++bots}`);
                mandar({ t: 'nasce', id: a.id, nome: a.nome, pet: a.tipo === 'pet', figura: a.figura, x: a.casa[0], y: a.casa[1], dir: a.dir }, 'boneco');
            }
            const agora = { dir: a.dir, figura: a.figura, item: a.handitem ?? 0, alfa: a.efeitoId === 13 ? .45 : 1 }, v = a.visto;
            if (a.tipo === 'pet' && a.lado !== a.dir) { a.lado = a.dir; const p = new Pincel({}); desenharMascote(p, a, 32, 54); mandar({ t: 'mascote', id: a.id, c: p.c }); }
            if (agora.dir === v.dir && agora.figura === v.figura && agora.item === v.item && agora.alfa === v.alfa) continue;
            a.visto = agora;
            mandar({ t: 'jeito', id: a.id, ...agora }, 'boneco');
        }
    } finally { sincronizando = false; }
}

// ---------- O resto, uma vez por mensagem ou batida: câmera, janelas e desenho

let tela0 = {}, cam = { x: 0, y: 0, zoom: 1 };
function seMudou(chave, valor, faz) {
    const s = JSON.stringify(valor) ?? 'null';
    if (tela0[chave] === s) return;
    tela0[chave] = s; faz(valor);
}
function mostrar() {
    if (motor.sala) sincronizar();
    const ctx = motor.ctx;
    ctx.limpar();
    if (motor.sala) {
        for (const a of motor.avatares) {
            if (a.tipo === 'pet' || !(a.efeitoId > 0 || a.handitem > 0)) continue;
            let [x, y] = noMundo(a.x, a.y, a.z ?? 0);
            if (a.noChao || a.base === 'sit') y += 16; else if (a.base === 'lay') { x += a.dir === 2 ? 31 : -31; y += 22; }
            const [px, py] = motor.paraTela(x, y);
            ctx.save(); ctx.translate(px, py); ctx.scale(motor.camera.zoom, motor.camera.zoom);
            if (a.efeitoId > 0) desenharEfeitoAvatar(ctx, a, 0, 0, motor.tempo, reduzir);
            if (a.handitem > 0) desenharItemMao(ctx, a, 0, a.base === 'lay' ? -12 : -44);
            ctx.restore();
        }
        wired.posDesenho(ctx);
        const c = motor.camera;
        if (Math.abs(c.x - cam.x) + Math.abs(c.y - cam.y) > .01 || Math.abs(c.zoom - cam.zoom) > 1e-4) { cam = { ...c }; mandar({ t: 'camera', ...cam }); daCamera = n; }
    }
    if (notas.length) mandar({ t: 'som', notas: notas.splice(0) });
    seMudou('pincel', ctx.c, c => mandar({ t: 'desenho', c }));
    seMudou('tremor', [motor.tremor.x, motor.tremor.y], ([x, y]) => mandar({ t: 'tremor', x, y }));
    seMudou('modo', {
        marcados: motor.marcados ? [...motor.marcados].map(idDe) : null, area: motor.area ?? null, casas: !!motor.eventos.marcarCasa,
        travada: motor.cameraTravada, preso: !!motor.sala && (viajando || wired.congelado), filtro: tela.style.filter ?? '',
        menuMovel: motor.sala ? wired.itensMenuContexto('mobi').map(i => i.rotulo) : [], menuBoneco: motor.sala ? wired.itensMenuContexto('avatar').map(i => i.rotulo) : [],
    }, m => mandar({ t: 'modo', ...m }));
    for (const [id, p] of Object.entries(paineis)) seMudou(id, p.hidden ? null : arvore(p), a => mandar({ t: 'painel', id, a }));
}

// ---------- Eventos das janelas

function eventoDaTela({ i, ev, v }) {
    const raiz = Object.values(paineis).find(p => !p.hidden && [...p.todos()].some(x => x.i === i));
    const alvo = raiz && [...raiz.todos()].find(x => x.i === i);
    if (!alvo || alvo.disabled) return;
    const subir = nome => { for (let x = alvo; x; x = x.pai) x[nome]?.({ target: alvo, preventDefault() {} }); };
    if (ev === 'valor') { alvo.value = v; subir('oninput'); subir('onchange'); return; }
    if (ev === 'marcar') {
        if (alvo.type === 'radio') for (const o of raiz.todos()) if (o.type === 'radio' && o.name === alvo.name) o.checked = false;
        alvo.checked = alvo.type === 'radio' || !!v;
        subir('onchange');
        return;
    }
    if (ev === 'clique') alvo.onclick?.({ target: alvo, preventDefault() {} });
    if (ev === 'enviar' || ev === 'clique' && alvo.tag === 'button' && (alvo.type ?? 'submit') === 'submit') {
        let form = alvo; while (form && form.tag !== 'form') form = form.pai;
        if (!form) return;
        const erro = erroNoFormulario(form);
        if (erro) avisar(erro); else form.onsubmit?.({ target: form, preventDefault() {} });
    }
}

// ---------- O que chega do app

const movel = id => motor.sala?.dados.moveis.find(m => m.idMobi === id);
const boneco = id => motor.avatares.find(a => a.id === id);

function lerBonecos(lista) {
    const vivos = new Set();
    for (const [id, nome, figura, cx, cy, x, y, z, dir, base, anda, danca, gesto, aceno, noChao, dormindo, item, bebendo] of lista) {
        vivos.add(id);
        let a = boneco(id);
        if (!a) { a = registrar(new Avatar(nome, figura, cx, cy, dir), id); a.tipo = 'visitante'; motor.avatares.push(a); }
        if (!id.startsWith('wired:')) a.nome = nome;
        Object.assign(a, { figura, casa: [cx, cy], x, y, z, dir, base, danca, gesto, aceno, noChao: !!noChao, dormindo: !!dormindo, handitem: item, bebendo });
        a.de = anda ? a.de ?? [x, y, z] : null;
        if (!anda) a.caminho = [];
        Object.assign(a.visto, { dir, figura, item });
    }
    motor.avatares = motor.avatares.filter(a => !a.id || a === eu || vivos.has(a.id));
}
function lerRetrato(m) {
    if (m.tela) [motor.largura, motor.altura] = m.tela;
    if (!motor.sala) return;
    if (m.moveis) {
        for (const novoDado of m.moveis) {
            const velho = movel(novoDado.idMobi), alvo = velho ?? novoDado;
            if (!velho && !catalogo.has(novoDado.classe)) continue;
            if (velho) Object.assign(velho, novoDado); else motor.sala.dados.moveis.push(novoDado);
            if (velho && 'estado' in novoDado) velho.desde = motor.tempo;
            vistos.set(alvo.idMobi, [alvo.x, alvo.y, alvo.z, alvo.dir, alvo.estado, alvo.desde, aparenciaDe(alvo)]);
        }
    }
    if (m.sairam) { const { dados } = motor.sala; for (const id of m.sairam) { vistos.delete(id); dados.moveis = dados.moveis.filter(x => x.idMobi !== id); } }
    if (m.visuais) for (const [c, [direcoes, estados]] of Object.entries(m.visuais)) visuais.set(c, { direcoes, estados, direcao: d => direcoes.includes(d) ? d : direcoes[0] });
    if (m.b && m.n >= doBoneco) lerBonecos(m.b);
    if (m.cam && m.n >= daCamera) { const [x, y, zoom] = m.cam; Object.assign(motor.camera, { x, y, zoom }); cam = { x, y, zoom }; }
    if ('sel' in m) motor.selecionado = movel(m.sel) ?? null;
    if ('col' in m) motor.colocando = m.col ? { movel: movel(m.col) } : null;
}
const limparTela = () => { tela0 = {}; motor.eventos = {}; };

const SEM_SALA = ['retrato', 'conta', 'letras', 'sair', 'entrar', 'resposta', 'naoSalvou'];
const chegou = {
    retrato() {},
    conta(m) { origem = m.origem; estado.nome = m.nome; eu.nome = m.nome; for (const k of [...DO_PERFIL, 'moedas']) if (m.perfil[k]) estado[k] = m.perfil[k]; perfilGravado = retratoPerfil(); },
    letras(m) { letras.push(...m.larguras); },
    sair() {
        if (!motor.sala) return;
        viagem++; viajando = false; paineis.jogos.hidden = true;
        wired.fechar(); wired.saindo(); gravar(); wired.fechar();
        mostrar();
        motor.sala = null; motor.avatares = [eu]; eu.congelado = null; eu.efeitoId = 0; vistos.clear();
    },
    entrar(m) {
        chegou.sair();
        vez = m.vez; estado.salas = m.salas;
        const dados = m.sala;
        dados.moveis = dados.moveis.filter(x => catalogo.has(x.classe) && !x.temporario);
        lembrar(dados);
        for (const x of dados.moveis) {
            delete x.desde; delete x.rodando; delete x.jogando;
            if (ehWired(x)) x.estado = 0;
        }
        limparTela();
        eu.figura = m.b.find(b => b[0] === 'eu')?.[2] ?? eu.figura;
        motor.sala = new Sala(dados, catalogo); motor.avatares = [eu]; doBoneco = daCamera = 0;
        const { moveis: _, ...retrato } = m;
        lerRetrato(retrato);
        for (const x of dados.moveis) vistos.set(x.idMobi, [x.x, x.y, x.z, x.dir, x.estado, undefined, aparenciaDe(x)]);
        wired.entrou();
        jogos.avancar('explorador');
    },
    // O quarto mudou inteiro. Os móveis que já estavam aqui continuam os mesmos objetos: o WIRED guarda o tempo de cada um.
    reformar(m) {
        const { dados } = motor.sala ?? {};
        if (!dados) return;
        const velhos = new Map(dados.moveis.map(x => [x.idMobi, x]));
        const { nome, planta, grupo, moveis } = m.sala;
        lembrar(m.sala);
        Object.assign(dados, { nome, planta, grupo, moveis: moveis.filter(x => catalogo.has(x.classe)).map(x => Object.assign(velhos.get(x.idMobi) ?? {}, x)) });
        motor.sala = new Sala(dados, catalogo);
        // O app trocou todos os móveis dele: manda de novo a aparência e o estado de cada um.
        for (const x of dados.moveis) vistos.set(x.idMobi, [null, null, null, null, null, x.desde, aparenciaDe(x)]);
    },
    passo(m) { const a = boneco(m.id); if (a) wired.passoAvatar(m.de, m.para, a); if (a === eu) jogos.aoPisarJogo(motor.sala.apoio(...m.para)?.movel); },
    clique(m) { wired.disparar({ tipo: 'clique', mobi: movel(m.id), avatar: boneco(m.quem), casa: m.casa ?? null }); },
    marcar(m) { const a = movel(m.id); if (a) motor.eventos.marcar?.(a); },
    casa(m) { motor.eventos.marcarCasa?.(m.casa); },
    usar(m) { const a = movel(m.id); if (a) return usar(a, m.tag, m.proprio); },
    jogos() { paineis.jogos.hidden = !paineis.jogos.hidden; if (!paineis.jogos.hidden) jogos.abrir(); },
    gol(m) { const bola = movel(m.id); if (bola) for (const p of jogos.aoGol(m.cor, bola)) mandar({ t: 'usou', id: p.idMobi, estado: p.estado }); },
    avancar(m) { if (CONQUISTAS.some(c => c.chave === m.chave)) jogos.avancar(m.chave); },
    menu(m) { const item = wired.itensMenuContexto(m.onde)[m.k]; if (item) wired.clicarMenuContexto(item, movel(m.id)); },
    fala(m) { jogos.avancar('comunicador'); const r = !!(motor.sala && wired.disparar({ tipo: 'fala', fala: m.fala }).ocultar); mandar({ t: 'falou', r: m.r, ocultar: r }); },
    acao(m) { wired.disparar({ tipo: 'acao', acao: GESTOS.indexOf(m.acao), danca: m.danca }); },
    rede(m) { wired.receberSyncRede(m.m); },
    tela(m) { eventoDaTela(m); },
    resposta(m) { pendentes.get(m.r)?.(m.status, m.corpo); },
    naoSalvou() { gravado.clear(); },
};

function receber(linha) {
    const m = JSON.parse(linha);
    if (m.t !== 'entrar') lerRetrato(m);
    if (motor.sala || SEM_SALA.includes(m.t)) Promise.resolve(chegou[m.t]?.(m)).catch(e => console.error(e));
    mostrar();
}
// Uma peça com defeito não pode derrubar as outras.
process.on('uncaughtException', e => console.error(e));
process.on('unhandledRejection', e => console.error(e));
createInterface({ input: process.stdin }).on('line', linha => { if (linha) receber(linha); }).on('close', () => process.exit(0));
setInterval(mostrar, 40);
enviarLinha({ t: 'pronto' });
