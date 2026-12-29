import { Motor, Avatar, noMundo } from './motor/motor.js';
import { Figurino, TELA } from './motor/avatar.js';
import { Sala, PLANTAS, SEPARADAS, casasDa } from './motor/sala.js';
import { Mobi } from './motor/mobi.js';
import { camposWired, ehWired, pedeHabbo, semHabbo, alvosDe, acionar } from './motor/wired.js';
import { guardar, tirar } from './motor/inventario.js';
import { simples, acharSalas } from './motor/navegador.js';
import { ehTeleporte, entradaDe, acharPar, formarPares } from './motor/teleporte.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const novo = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const json = async u => { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return r.json(); };

let relogioAviso;
const [moveis, figura, dancas] = await Promise.all(['moveis', 'figura', 'dancas'].map(n => json(`/dados/${n}.json`)))
    .catch(e => { avisar('Não consegui carregar os dados. O servidor está rodando?', 1e6); throw e; });
for (const m of moveis) m.cat = ehTeleporte(m) ? 'teleport' : m.cat === 'teleport' ? 'other' : m.cat;
const catalogo = new Map(moveis.map(m => [m.classe, m]));
const figurino = new Figurino(figura);

function avisar(texto, ms = 3000) {
    $('#aviso').textContent = texto; $('#aviso').classList.add('visivel');
    clearTimeout(relogioAviso); relogioAviso = setTimeout(() => $('#aviso').classList.remove('visivel'), ms);
}

// ---------- Estado salvo neste navegador

function montar(nome, planta, piso, parede, itens) {
    const s = { nome, planta, piso: { cor: piso, xadrez: false }, parede: { cor: parede }, moveis: [] }, regras = new Sala(s, catalogo);
    for (const [classe, x, y, dir = 0] of itens) {
        const info = catalogo.get(classe), z = info ? regras.encaixe(info, x, y, dir) : null;
        if (z !== null) s.moveis.push({ classe, x, y, z, dir, estado: 0 });
    }
    return s;
}

const inicial = () => ({
    nome: 'Visitante', figura: 'hd-180-10.hr-100-45.ch-255-92.lg-280-82.sh-305-62', atual: 0, inventario: {},
    salas: [
        montar('Lobby Aurora', 'ampla', '#989865', '#bdbfce', [['carpet_standard*1', 4, 4], ['sofa_silo*2', 4, 3, 4], ['table_silo_med*2', 4, 5], ['chair_silo', 7, 5, 6], ['plant_pineapple', 1, 0], ['plant_big_cactus', 14, 0], ['rare_fountain', 11, 8], ['shelves_polyfon', 2, 0, 4], ['jukebox*1', 9, 0, 4], ['rare_dragonlamp*4', 13, 11, 2], ['lamp_armas', 1, 12], ['throne', 12, 1, 4]]),
        montar('Palco do Sol', 'palco', '#986500', '#fecc00', [['throne', 6, 0, 4], ['rare_dragonlamp*4', 4, 0, 2], ['rare_dragonlamp*4', 8, 0, 2], ['chair_plasto*3', 4, 8], ['chair_plasto*3', 6, 8], ['chair_plasto*3', 8, 8], ['plant_bulrush', 12, 0]]),
        montar('Quarto Tranquilo', 'pequena', '#81a2cd', '#dfc7ff', [['bed_polyfon', 5, 0], ['carpet_polar', 2, 3], ['lamp_basic', 4, 0], ['fireplace_polyfon', 1, 0, 4], ['chair_polyfon', 6, 6, 6], ['plant_rose', 7, 7]]),
    ],
});

let estado;
try {
    estado = JSON.parse(localStorage.getItem('hotel')) ?? inicial();
    // Um asset pode sair do catálogo e uma planta pode mudar de nome entre versões.
    estado.salas = estado.salas.filter(s => PLANTAS[s.planta]);
    estado.salas.forEach(s => { s.moveis = s.moveis.filter(m => catalogo.has(m.classe)); s.moveis.forEach(m => { delete m.desde; }); });
    if (!estado.salas.length) estado = { ...inicial(), inventario: estado.inventario };
    estado.inventario = Object.fromEntries(Object.entries(estado.inventario ?? {}).filter(([classe]) => catalogo.has(classe)));
    estado.atual = Math.min(estado.atual, estado.salas.length - 1);
    formarPares(estado.salas, estado.inventario, catalogo, novoPar);
    // Quem fechou a página no meio de uma viagem deixou a porta aberta.
    for (const s of estado.salas) for (const m of s.moveis) if (ehWired(m) || catalogo.get(m.classe).cat === 'teleport') m.estado = 0;
} catch { estado = inicial(); }

function novoPar() { return estado.pares = (estado.pares ?? 0) + 1; }
const devolver = m => guardar(estado.inventario, m.classe, 1, m.par == null ? [] : [m.par]);

function salvar() {
    try { localStorage.setItem('hotel', JSON.stringify(estado)); } catch { avisar('Sem espaço para salvar neste navegador.'); }
}

// ---------- Motor

const eu = new Avatar(estado.nome, estado.figura, 0, 0);
let viajando = false;   // o boneco está em um teleporte e não obedece a cliques no chão
const motor = new Motor($('#cena'), figurino, dancas, {
    andar: (x, y) => !viajando && motor.andar(eu, x, y),
    selecao: mostrarMovel,
    passo: (de, para) => {
        const saiu = motor.sala.apoio(...de)?.movel, entrou = motor.sala.apoio(...para)?.movel;
        if (saiu !== entrou) disparar({ saiu, entrou });
    },
    usar,
    falha: classe => avisar(`${catalogo.get(classe)?.nome ?? classe} não tem desenho disponível.`),
    colocado: (g, lugar) => {
        const { moveis } = motor.sala.dados, tirado = !g.movel && tirar(estado.inventario, g.item.classe);
        if (g.movel) { Object.assign(g.movel, lugar); motor.cancelar(); }
        else if (tirado) {
            const ordem = Math.max(0, ...moveis.map(m => m.ordem ?? 0)) + 1;
            moveis.push({ classe: g.item.classe, estado: 0, ...lugar, ...(lugar.lado && { ordem }), ...(tirado.par != null && { par: tirado.par }) });
            // Como no Habbo: segue com o próximo igual e, quando acaba, volta ao inventário.
            if (!estado.inventario[g.item.classe]) { motor.cancelar(); abrirPainel('inventario'); }
        }
        motor.assentar(); salvar();
    },
});
// Sem a cópia dos efeitos o hotel funciona igual, só que sem o brilho.
json('/dados/efeitos.json').then(e => motor.guardarEfeitos(e)).catch(e => console.warn(e.message));
window.motor = motor;   // para inspecionar pelo console

// "chegada" é o teleporte de onde o boneco sai; sem ela, ele entra pela porta.
function entrar(i, chegada) {
    fecharWired();
    estado.atual = i;
    const dados = estado.salas[i], s = new Sala(dados, catalogo);
    dados.visitas = (dados.visitas ?? 0) + 1; dados.ultima = Date.now();
    eu.casa = chegada ? entradaDe(chegada, catalogo.get(chegada.classe)).dentro : [...s.porta]; eu.caminho = []; eu.dir = chegada?.dir ?? 2; eu.danca = 0;
    motor.entrar(s, [eu]); enquadrar();
    // Entra andando pela porta.
    if (!chegada && s.apoio(s.porta[0] + 1, s.porta[1])) motor.andar(eu, s.porta[0] + 1, s.porta[1]);
    mostrarTitulo(); marcarDanca(); salvar();
    relogios = new WeakMap();
    disparar({ entrada: true });
}

// Mostra a sala inteira ou, se ela não cabe e o boneco ficaria fora da tela, o boneco no centro.
function enquadrar() {
    motor.centralizar();
    const [wx, wy] = noMundo(eu.x, eu.y, eu.z), [x, y] = motor.paraTela(wx, wy);
    if (x < 40 || y < 100 || x > motor.largura - 40 || y > motor.altura - 20) Object.assign(motor.camera, { x: wx, y: wy });
}

function mostrarTitulo() {
    const { nome, planta } = estado.salas[estado.atual];
    $('#titulo strong').textContent = nome;
    $('#titulo small').textContent = `${PLANTAS[planta].nome}, ${casasDa(planta)} casas`;
}

// ---------- Móvel selecionado

function mostrarMovel(m) {
    $('#movel').hidden = !m;
    if (!m) return;
    abrirPainel(null);
    const i = catalogo.get(m.classe), v = motor.visual(m.classe);
    const tele = i.cat === 'teleport', par = acharPar(estado.salas, m);
    $('#movel h2').textContent = i.nome; $('#movel p').textContent = !tele ? i.desc : par ? `Leva para: ${par.sala === estado.atual ? 'esta sala' : estado.salas[par.sala].nome}` : 'O par deste teleporte está no inventário.';
    $('[data-acao=usar]').textContent = m.classe.startsWith('wf_') ? 'Configurar' : 'Usar';
    $('[data-acao=usar]').disabled = !m.classe.startsWith('wf_') && (!v || !tele && v.estados.length < 2);
    $('[data-acao=girar]').disabled = !v || v.direcoes.length < 2 || !!m.lado;
}

function usar(m) {
    if (ehWired(m)) return configurarWired(m);
    if (motor.marcados) return;
    if (catalogo.get(m.classe).cat === 'teleport') return teleportar(m);
    if (motor.usar(m)) { motor.assentar(); salvar(); }
    disparar({ usado: m });
}

// ---------- WIRED

let relogios = new WeakMap();
setInterval(() => {
    if (!motor.sala) return;
    const repetir = new Set(), agora = performance.now();
    for (const m of motor.sala.dados.moveis) {
        if (!semHabbo(m)) continue;
        const prazo = relogios.get(m);
        if (prazo > agora) continue;
        if (prazo != null) repetir.add(m);
        // Conta a partir do prazo, para não atrasar, menos quando a aba ficou parada.
        relogios.set(m, (prazo > agora - 1000 ? prazo : agora) + (m.wired?.segundos || 5) * 1000);
    }
    if (repetir.size) disparar({ repetir });
}, 100);

// O estado das caixas não muda o desenho, só toca a animação de ativada.
const piscar = m => mudar(m, m.estado ? 0 : 1);

function disparar(evento) {
    const sala = motor.sala, { moveis } = sala.dados, { gatilhos, efeitos } = acionar(moveis, evento, sala.em(...eu.casa), estado.nome);
    gatilhos.forEach(piscar);
    for (const m of efeitos) setTimeout(() => motor.sala === sala && moveis.includes(m) && executar(m, sala), (m.wired.atraso ?? 0) * 1000);
}

async function executar(m, sala) {
    const { moveis } = sala.dados, alvos = alvosDe(m, moveis);
    piscar(m);
    if (m.classe === 'wf_act_show_message') { if (m.wired.texto) balao(m.wired.texto, true); return; }
    if (m.classe === 'wf_act_teleport_to') return teleportarWired(sala, alvos, m.wired.rapido);
    for (const alvo of alvos) {
        if (sala.info(alvo).cat === 'teleport') continue;
        if (!motor.visual(alvo.classe)) {
            try { await Mobi.abrir(alvo.classe); } catch { continue; }
            if (motor.sala !== sala) return;
        }
        if (moveis.includes(alvo) && motor.usar(alvo)) { motor.assentar(); salvar(); }
    }
}

async function teleportarWired(sala, alvos, rapido) {
    if (viajando || !alvos.length) return;
    const alvo = alvos[Math.floor(Math.random() * alvos.length)], agora = motor.tempo;
    viajando = true; pedidoDeViagem++; eu.parar();
    // O brilho começa antes de o boneco mudar de lugar e termina um segundo depois.
    const antes = rapido ? .1 : .5;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) eu.efeito = { nome: rapido ? 'BlueTwinkle' : 'Twinkle', desde: agora, ate: agora + antes + 1 };
    let saiu, entrou;
    try {
        await espera(antes * 1000);
        if (motor.sala !== sala || !sala.dados.moveis.includes(alvo)) return;
        // Se não dá para ficar no mobi, vale uma casa ao lado dele.
        const casa = sala.lugares(alvo)[0]?.[0] ?? [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y]) => [alvo.x + x, alvo.y + y]).find(c => sala.apoio(...c));
        if (!casa) return;
        saiu = sala.apoio(...eu.casa)?.movel;
        eu.casa = casa;
        motor.assentar();
        entrou = sala.apoio(...casa)?.movel;
        const [x, y] = motor.paraTela(...noMundo(eu.x, eu.y, eu.z));
        if (x < 40 || y < 100 || x > motor.largura - 40 || y > motor.altura - 20) enquadrar();
    } finally { viajando = false; }
    if (saiu !== entrou) disparar({ saiu, entrou });
}

const MAX_MOBIS = 5;

function fecharWired() { $('#wired').hidden = true; motor.marcados = null; }

// Uma janela por peça, com os textos do Habbo; os mobis são escolhidos com cliques na sala.
function configurarWired(m) {
    const sala = motor.sala, { moveis } = sala.dados, { nome, desc } = sala.info(m), cfg = m.wired ?? {}, form = $('#wired form');
    const tipo = camposWired.get(m.classe), mobis = tipo === 'mobis' || tipo === 'destino', escolhidos = new Set(alvosDe(m, moveis));
    const bloco = (titulo, ...itens) => novo('fieldset', {}, novo('legend', { textContent: titulo }), ...itens);
    const opcao = (type, name, value, texto, checked) => novo('label', {}, novo('input', { type, name, value, checked }), ` ${texto}`);
    const regua = (name, min, max, valor, titulo) => {
        const r = novo('input', { type: 'range', name, min, max, step: .5, value: valor, ariaLabel: titulo('') }), b = bloco('', r);
        (r.oninput = () => { b.firstChild.textContent = titulo(r.value); })();
        return b;
    };
    const campos = {
        quem: () => {
            const campo = novo('input', { name: 'nome', maxLength: 18, value: cfg.quem || '', ariaLabel: 'Nome do Habbo' });
            const b = bloco('Selecione o nome do ativador:', opcao('radio', 'quem', '', 'Qualquer Habbo', !cfg.quem), opcao('radio', 'quem', '1', 'Especificar Habbo', !!cfg.quem), campo);
            (b.onchange = () => { campo.hidden = !b.querySelector('[value="1"]').checked; })();
            return [b];
        },
        fala: () => [bloco('O que é dito:', novo('input', { name: 'texto', maxLength: 100, value: cfg.texto ?? '', ariaLabel: 'O que é dito' })),
            bloco('Escolha o tipo:', opcao('radio', 'exata', '', 'Contém palavra-chave', !cfg.exata), opcao('radio', 'exata', '1', 'Combinação exata', !!cfg.exata))],
        tempo: () => [regua('segundos', .5, 30, cfg.segundos || 5, v => `Temporizador: ${v} segundos`)],
        mensagem: () => [bloco('Mensagem:', novo('input', { name: 'texto', maxLength: 100, value: cfg.texto ?? '', ariaLabel: 'Mensagem' }))],
        destino: () => [bloco('Opções de Tele:', opcao('checkbox', 'rapido', '1', 'Teletransporte rápido', !!cfg.rapido))],
    }[tipo]?.() ?? [];
    if (!tipo) campos.push(novo('p', { textContent: 'Este mobi Wired não pode ser configurado neste cliente ainda.' }));
    if (tipo && m.classe.startsWith('wf_act_')) campos.push(regua('atraso', 0, 10, cfg.atraso ?? 0, v => `Efeito de atraso de ${v} segundos`));

    const pilha = sala.em(m.x, m.y), nomes = f => pilha.filter(f).map(a => sala.info(a).nome).join(', ');
    if (semHabbo(m) && pilha.some(pedeHabbo)) campos.push(bloco('Aviso: Efeitos incompatíveis', `Este Ativador não especifica um Habbo. Você juntou este Ativador com Efeitos (${nomes(pedeHabbo)}) que precisam de alguém para ativá-lo.`));
    if (pedeHabbo(m) && pilha.some(semHabbo)) campos.push(bloco('Aviso: Ativadores incompatíveis', `Este Efeito precisa de um Habbo para ativá-lo. (${nomes(semHabbo)})`));
    if (mobis) {
        const b = bloco('', 'Você deve selecionar um ou mais mobis para esta ação. Você pode selecionar ou cancelar a seleção de mobis no seu quarto clicando neles.');
        const contar = () => { b.firstChild.textContent = `Selecionar Mobi [${escolhidos.size}/${MAX_MOBIS}]`; };
        motor.eventos.marcar = a => {
            if (ehWired(a) || a.lado) return;
            if (!escolhidos.delete(a) && escolhidos.size < MAX_MOBIS) escolhidos.add(a);
            contar();
        };
        contar(); campos.push(b);
    } else motor.eventos.marcar = null;

    form.replaceChildren(novo('div', {}, novo('img', { src: icone(m.classe), alt: '' }), novo('strong', { textContent: nome })), novo('p', { textContent: desc }), ...campos,
        novo('div', { className: 'acoes' }, novo('button', { textContent: 'Pronto', disabled: !tipo }), novo('button', { type: 'button', textContent: 'Cancelar', onclick: fecharWired })));
    form.onsubmit = e => {
        e.preventDefault();
        const d = Object.fromEntries(new FormData(form));
        m.wired = {
            ids: [...escolhidos].map(a => a.idWired ??= crypto.randomUUID()), texto: d.texto?.trim(), exata: !!d.exata, quem: d.quem && d.nome.trim(),
            segundos: d.segundos && +d.segundos, atraso: d.atraso && +d.atraso, rapido: !!d.rapido,
        };
        relogios.delete(m); salvar(); fecharWired();
    };
    abrirPainel(null); motor.selecionar(null);
    motor.marcados = escolhidos; $('#wired').hidden = false;
}

// ---------- Teleportes: 0 é fechado, 1 aberto e 2 em viagem

const espera = ms => new Promise(ok => setTimeout(ok, ms));
const parado = async () => { do await espera(50); while (eu.de || eu.caminho.length); };
const na = ([x, y]) => eu.casa[0] === x && eu.casa[1] === y;
const mudar = (m, novo) => { m.estado = novo; m.desde = motor.tempo; };
let pedidoDeViagem = 0;

async function teleportar(m) {
    if (viajando) return;
    let par = acharPar(estado.salas, m);
    if (!par) return avisar('O par deste teleporte está no inventário. Coloque-o em uma sala.');
    const { sala } = motor, pedido = ++pedidoDeViagem, info = catalogo.get(m.classe), { dentro, frente } = entradaDe(m, info);
    // A pessoa pode trocar de sala ou mexer no móvel enquanto o boneco anda.
    const noLugar = () => motor.sala === sala && sala.dados.moveis.includes(m) && entradaDe(m, info).frente.join() === frente.join();
    // Quem já está dentro viaja direto; nos que dá para pisar, vale entrar por qualquer lado.
    if (!na(dentro) && !motor.andar(eu, ...frente) && !(info.pisa && motor.andar(eu, ...dentro))) return avisar('Não dá para chegar na frente do teleporte.');
    await parado();
    if (viajando || pedido !== pedidoDeViagem || !noLugar() || !na(frente) && !na(dentro)) return;
    viajando = true; motor.selecionar(null);
    try {
        if (!na(dentro)) { mudar(m, 1); await espera(200); motor.andar(eu, ...dentro); await parado(); }
        if (!noLugar() || !na(dentro)) return;
        mudar(m, 2); await espera(700);
        par = acharPar(estado.salas, m);
        if (!noLugar() || !par) return;
        mudar(m, 0); mudar(par.movel, 2);
        if (par.sala !== estado.atual) entrar(par.sala, par.movel);
        else { eu.casa = entradaDe(par.movel, info).dentro; eu.dir = par.movel.dir; motor.assentar(); enquadrar(); }
        const chegou = motor.sala;
        await espera(700);
        if (motor.sala !== chegou) return;
        mudar(par.movel, 1); await espera(200);
        if (motor.sala === chegou && motor.andar(eu, ...entradaDe(par.movel, info).frente)) await parado();
    } finally {
        m.estado = 0; if (par) par.movel.estado = 0;
        viajando = false; salvar();
    }
}

const acoes = {
    usar,
    girar: m => motor.girar(m) ? salvar() : avisar('Não dá para girar aqui.'),
    mover: m => motor.temAlgoEmCima(m) ? avisar('Tire primeiro o que está em cima.') : motor.colocar(m, catalogo.get(m.classe), m),
    guardar: m => {
        if (motor.temAlgoEmCima(m)) return avisar('Tire primeiro o que está em cima.');
        const l = motor.sala.dados.moveis;
        l.splice(l.indexOf(m), 1); devolver(m);
        motor.selecionar(null); motor.assentar(); contarNovos(); salvar();
    },
};
$$('[data-acao]').forEach(b => { b.onclick = () => motor.selecionado && acoes[b.dataset.acao](motor.selecionado); });

addEventListener('keydown', e => {
    if (e.target.matches('input, select, textarea')) { if (e.key === 'Escape') e.target.blur(); return; }
    const m = motor.selecionado;
    if (e.key === 'Escape') { motor.cancelar(); motor.selecionar(null); abrirPainel(null); }
    else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) { if (motor.colocando) motor.girar(); else if (m) acoes.girar(m); }
    else if (e.key === 'Delete' && m) acoes.guardar(m);
    else if (e.key === 'Enter' && e.target === document.body) $('#fala input').focus();
});

// ---------- Painéis

function abrirPainel(id) {
    fecharWired();
    $$('.painel').forEach(p => { p.hidden = p.id !== id; });
    $$('[data-painel]').forEach(b => b.setAttribute('aria-expanded', b.dataset.painel === id));
    vitrine.sala = null; exposto = null;
    if (id) { motor.cancelar(); $('#movel').hidden = true; ({ catalogo: abrirCatalogo, inventario: abrirInventario, roupas: listarRoupas, salas: listarSalas, ficha: mostrarFicha })[id](); }
}
$$('[data-painel]').forEach(b => { b.onclick = () => abrirPainel($(`#${b.dataset.painel}`).hidden ? b.dataset.painel : null); });
$$('.fechar').forEach(b => { b.onclick = () => abrirPainel(null); });

// Preenche a grade aos poucos: há listas com milhares de itens.
function preencher(grade, lista, criar, de = 0) {
    if (!de) { grade.replaceChildren(); grade.scrollTop = 0; }
    grade.append(...lista.slice(de, de + 150).map(criar));
    if (de + 150 < lista.length) grade.append(novo('button', { className: 'mais', textContent: 'Mostrar mais', onclick: e => { e.target.remove(); preencher(grade, lista, criar, de + 150); } }));
}
function figurinha(src, titulo, onclick) {
    const img = novo('img', { src, alt: '', onerror: () => img.replaceWith(titulo) });
    const b = novo('button', { title: titulo, onclick }, img);
    b.setAttribute('aria-label', titulo);
    return b;
}

// ---------- Vitrine: o móvel em uma salinha com o piso e a parede da sala atual

const vitrine = new Motor($('#vitrine canvas'), figurino, dancas, {});
let exposto = null;

// "botao" só fica ativo se o móvel tiver desenho.
async function expor(classe, botao) {
    const info = catalogo.get(classe), tela = $('#vitrine canvas');
    exposto = classe; vitrine.sala = null; botao.disabled = true;
    vitrine.ctx.clearRect(0, 0, tela.width, tela.height);
    $('#vitrine h3').textContent = info?.nome ?? ''; $('#vitrine p').textContent = info?.desc ?? '';
    $('#compra strong').textContent = info?.cat === 'teleport' ? 'grátis, vem em par' : 'grátis';
    if (!info) return;
    const v = await Mobi.abrir(classe).catch(() => null);
    if (exposto !== classe) return;   // já escolheu outro enquanto baixava
    if (!v) { $('#vitrine p').textContent = 'Este móvel não tem desenho disponível.'; return; }
    motor.visual(classe);   // deixa pronto na sala: sem isso, o primeiro toque para colocar não vale
    botao.disabled = false;
    const n = Math.max(info.x, info.y) + 10, { piso, parede } = estado.salas[estado.atual], dir = v.direcao(2);
    const m = { classe, estado: 0, dir, ...(info.parede ? { lado: 'e', linha: 0, pos: 3, alt: 66 } : { x: 2, y: 2, z: 0 }) };
    vitrine.entrar(new Sala({ planta: { porta: [-1, -1], mapa: Array(n).fill('0'.repeat(n)) }, piso, parede, moveis: [m] }, catalogo), []);
    const l = v.limites(dir), [x, y] = info.parede ? noMundo(-.5, 3) : noMundo(2, 2);
    vitrine.camera = {
        x: Math.round(info.parede ? x : x + l.x + l.w / 2), y: Math.round(info.parede ? y - 66 : y + l.y + l.h / 2),
        zoom: Math.min(1, tela.clientWidth / (l.w + 24), tela.clientHeight / (l.h + 24)),
    };
}

const icone = classe => `/assets/icones/${encodeURIComponent(classe.replace('*', '_'))}_icon.png`;
const marcar = (grade, b) => [...grade.children].forEach(o => o.setAttribute('aria-pressed', o === b));

// ---------- Catálogo

const TIPOS_DE_MOVEL = { chair: 'Cadeiras e sofás', table: 'Mesas', bed: 'Camas', rug: 'Tapetes', lighting: 'Iluminação', shelf: 'Estantes', divider: 'Divisórias', gate: 'Portões', wall_decoration: 'Enfeites de parede', window: 'Janelas', floor: 'Pisos', vending_machine: 'Máquinas', food: 'Comida', games: 'Jogos', music: 'Música', pets: 'Animais', trophy: 'Troféus', teleport: 'Teleportes', credit: 'Moedas', present: 'Presentes', roller: 'Esteiras' };
const TIPOS_DE_WIRED = { wired_trigger: 'Gatilhos', wired_effect: 'Efeitos', wired_condition: 'Condições', wired_add_on: 'Complementos', wired: 'Peças' };
const FESTAS = { easter: 'Páscoa', habboween: 'Habboween', xmas: 'Natal', valentine: 'Dia dos Namorados', newyear: 'Ano Novo', summer: 'Verão' };
const FESTA = new RegExp(`^(${Object.keys(FESTAS).join('|')})_?(\\d+)?_?(.*)$`);
const GRUPOS = [['Habbo Club', /^(habbo_club_gifts|old_hc_gifts|club_shop)$/], ['Festas', FESTA], ['Raros', /^(rare|bonusrare|diamond|collectibles)$/], ['Builders Club', /^buildersclub/], ['NFT', /^nft/]];
const LINHAS = { habbo_club_gifts: 'Presentes do HC', old_hc_gifts: 'Presentes antigos do HC', club_shop: 'Loja do HC', rare: 'Raros', bonusrare: 'Raros bônus', diamond: 'Diamantes', collectibles: 'Colecionáveis', trophies: 'Troféus', plants: 'Plantas', rugs: 'Tapetes', windows: 'Janelas', kitchen: 'Cozinha', garden: 'Jardim', school: 'Escola', credit_furni: 'Moedas', gifts: 'Lembranças', presents: 'Presentes', plushie: 'Pelúcias', '': 'Sem linha' };
function nomeDaLinha(linha) {
    const f = linha.match(FESTA);
    const nome = f ? [FESTAS[f[1]], f[2]?.padStart(4, '20'), f[3]].filter(Boolean).join(' ') : LINHAS[linha] ?? linha;
    return (nome[0].toUpperCase() + nome.slice(1)).replaceAll('_', ' ');
}
moveis.forEach(m => { m.chave = simples(`${m.nome} ${m.classe}`); });

// Piso, papel de parede e paisagem são escolhidos em "Decorar esta sala".
const aVenda = moveis.filter(m => !['wallpaper', 'floor_pattern', 'landscape'].includes(m.cat));
const indice = (() => {
    const porTipo = tipos => Object.entries(tipos).map(([cat, nome]) => ({ nome, itens: aVenda.filter(m => m.cat === cat) })).filter(p => p.itens.length);
    const linhas = new Map();
    for (const m of aVenda) { const l = m.linha ?? ''; if (!linhas.has(l)) linhas.set(l, []); linhas.get(l).push(m); }
    const paginas = [...linhas].map(([linha, itens]) => ({ nome: nomeDaLinha(linha), itens, grupo: GRUPOS.find(([, re]) => re.test(linha))?.[0] ?? 'Móveis por linha' }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    const doGrupo = g => paginas.filter(p => p.grupo === g);
    const wired = [{ nome: 'Peças funcionais', itens: aVenda.filter(m => camposWired.has(m.classe)) }, ...porTipo(TIPOS_DE_WIRED)];
    return [['Móveis por tipo', porTipo(TIPOS_DE_MOVEL)], ['Móveis por linha', doGrupo('Móveis por linha')], ...GRUPOS.map(([g]) => [g, doGrupo(g)]), ['Wired', wired]].filter(([, p]) => p.length);
})();

let paginaAtual = null, escolhido = null;
$('#paginas').append(...indice.map(([grupo, paginas], i) => {
    const d = novo('details', { name: 'indice', open: !i }, novo('summary', {}, novo('img', { src: icone(paginas[0].itens[0].classe), alt: '' }), grupo));
    d.append(...paginas.map(p => p.botao = novo('button', { textContent: p.nome, onclick: () => { $('#busca').value = ''; abrirPagina(p); } })));
    return d;
}));

function abrirPagina(p) {
    paginaAtual = p; mostrarItens(p.nome, p.itens);
    $$('#paginas button').forEach(b => b.setAttribute('aria-pressed', b === p.botao));
}
function mostrarItens(titulo, itens) {
    $('#pagina').textContent = titulo;
    const escolher = (m, b) => { escolhido = m; marcar($('#itens'), b); expor(m?.classe, $('#compra button')); };
    preencher($('#itens'), itens, m => { const b = figurinha(icone(m.classe), m.nome, () => escolher(m, b)); return b; });
    escolher(itens[0], $('#itens').firstChild);
}
function buscar() {
    const termos = simples($('#busca').value).split(/\s+/).filter(Boolean);
    if (!termos.length) return abrirPagina(paginaAtual);
    const achados = aVenda.filter(m => termos.every(t => m.chave.includes(t)));
    mostrarItens(achados.length ? `${achados.length} ${achados.length === 1 ? 'móvel' : 'móveis'}` : 'Nenhum móvel com esse nome', achados);
}
function abrirCatalogo() {
    $('#pagina').after($('#vitrine'));
    paginaAtual ??= indice[0][1][0]; buscar();
}
let relogioBusca;
$('#busca').oninput = () => { clearTimeout(relogioBusca); relogioBusca = setTimeout(buscar, 200); };
$('#compra').onsubmit = e => {
    e.preventDefault();
    const n = e.target.n.valueAsNumber;
    const { classe, nome, cat } = escolhido, tele = cat === 'teleport';
    if (tele) for (let i = 0; i < n; i++) { const par = novoPar(); guardar(estado.inventario, classe, 2, [par, par]); }
    else guardar(estado.inventario, classe, n);
    contarNovos(); avisar(`${n} ${tele ? n === 1 ? 'par de ' : 'pares de ' : '× '}${nome} no inventário.`); salvar();
};

// ---------- Inventário

let naMao = null;
function contarNovos() {
    const n = Object.values(estado.inventario).reduce((s, i) => s + i.novos, 0);
    $('#novos').textContent = n || ''; $('#novos').title = n ? `${n} ainda não vistos` : '';
}
function listarInventario() {
    const termos = simples($('#busca-inventario').value).split(/\s+/).filter(Boolean), total = Object.keys(estado.inventario).length;
    const lista = Object.entries(estado.inventario).reverse().map(([classe, i]) => ({ ...i, info: catalogo.get(classe) })).filter(i => termos.every(t => i.info.chave.includes(t)));
    const escolher = (classe, b) => { naMao = classe; marcar($('#guardados'), b); expor(classe, $('#colocar')); };
    preencher($('#guardados'), lista, ({ info, n, novos }) => {
        const b = figurinha(icone(info.classe), `${info.nome}, ${n} no inventário${novos ? `, ${novos} ainda não vistos` : ''}`, () => escolher(info.classe, b));
        b.ondblclick = () => { if (!$('#colocar').disabled) $('#colocar').click(); };
        b.append(novo('b', { textContent: n })); b.classList.toggle('novo', novos > 0);
        return b;
    });
    $('#vazio').hidden = lista.length > 0; $('#vazio p').textContent = total ? 'Nenhum móvel com esse nome no inventário.' : 'Seu inventário está vazio. Compre móveis no catálogo.';
    $('#vitrine').hidden = $('#colocar').hidden = !lista.length;
    // Mantém o escolhido enquanto ele ainda estiver na lista.
    const i = Math.max(0, lista.findIndex(l => l.info.classe === naMao));
    escolher(lista[i]?.info.classe, $('#guardados').children[i]);
}
function abrirInventario() {
    $('#guardados').after($('#vitrine'));
    listarInventario();
    Object.values(estado.inventario).forEach(i => { i.novos = 0; });
    contarNovos(); salvar();
}
$('#busca-inventario').oninput = listarInventario;
$('#colocar').onclick = () => {
    const info = catalogo.get(naMao);
    abrirPainel(null); motor.colocar(info, info);
    avisar('Clique na sala para colocar. R gira, Esc cancela.');
};

// ---------- Visual

const TIPOS = { hd: 'Rosto', hr: 'Cabelo', ha: 'Chapéu', he: 'Cabeça', ea: 'Óculos', fa: 'Máscara', ch: 'Camisa', cc: 'Casaco', cp: 'Estampa', ca: 'Colar', wa: 'Cinto', lg: 'Calça', sh: 'Sapato' };
const OBRIGATORIAS = ['hd', 'ch', 'lg'];
let aba = 'hd', genero = 'M', viradaPrevia = 2;
const lerPecas = () => new Map(figurino.analisar(estado.figura).map(p => [p.tipo, p]));

async function vestir(pecas) {
    const texto = [...pecas.values()].map(p => [p.tipo, p.id, ...p.cores].join('-')).join('.');
    estado.figura = texto; salvar();
    await figurino.carregar(texto);
    if (estado.figura !== texto) return;   // já trocou de novo enquanto baixava
    eu.figura = texto; desenharPrevia();
}
function desenharPrevia() {
    const img = figurino.compor(eu.figura, viradaPrevia, { base: 'std' }), ctx = $('#previa').getContext('2d');
    ctx.clearRect(0, 0, 80, 120);
    if (img) ctx.drawImage(img, -(TELA.x + 32 - 40), -(TELA.y - 108));
}
const doTipo = t => figura.tipos[t].conjuntos.filter(c => c.livre && (c.genero === genero || c.genero === 'U'));
const paletaDe = t => figura.cores[figura.tipos[t].paleta].filter(c => c.livre);
const canais = c => Math.max(0, ...(c?.partes ?? []).map(p => p.cor));

function listarRoupas() {
    $('#nome').value = estado.nome; $('#genero').textContent = genero === 'M' ? 'Peças masculinas' : 'Peças femininas';
    $('#tipos').replaceChildren(...Object.entries(TIPOS).map(([t, n]) => {
        const b = novo('button', { textContent: n, onclick: () => { aba = t; listarRoupas(); } });
        b.setAttribute('aria-pressed', t === aba); return b;
    }));
    preencher($('#pecas'), [...(OBRIGATORIAS.includes(aba) ? [] : [null]), ...doTipo(aba)], c => {
        const b = c ? figurinha(`/assets/previas/${c.id}.png`, `${TIPOS[aba]} ${c.id}`) : novo('button', { textContent: 'Sem' });
        b.setAttribute('aria-pressed', (lerPecas().get(aba)?.id ?? null) === (c?.id ?? null));
        b.onclick = () => {
            const p = lerPecas(), antes = p.get(aba)?.cores ?? [], padrao = paletaDe(aba)[0].id;
            if (c) p.set(aba, { tipo: aba, id: c.id, cores: Array.from({ length: canais(c) }, (_, i) => antes[i] ?? padrao) }); else p.delete(aba);
            vestir(p); listarCores();
            $$('#pecas button').forEach(o => o.setAttribute('aria-pressed', o === b));
        };
        return b;
    });
    listarCores(); desenharPrevia();
}
function listarCores() {
    const p = lerPecas().get(aba), n = p ? canais(figurino.conjunto(aba, p.id)) : 0;
    $('#cores').replaceChildren(...Array.from({ length: n }, (_, i) => novo('div', {}, ...paletaDe(aba).map(c => {
        const b = novo('button', { title: `Cor #${c.hex}`, onclick: () => {
            const l = lerPecas(), q = l.get(aba);
            q.cores[i] = c.id; vestir(l);
            [...b.parentNode.children].forEach(o => o.setAttribute('aria-pressed', o === b));
        } });
        b.style.background = `#${c.hex}`; b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', p.cores[i] === c.id);
        return b;
    }))));
}
$('#virar').onclick = () => { viradaPrevia = (viradaPrevia + 1) % 8; desenharPrevia(); };
$('#genero').onclick = () => { genero = genero === 'M' ? 'F' : 'M'; listarRoupas(); };
$('#sortear').onclick = () => {
    const um = l => l[Math.floor(Math.random() * l.length)];
    vestir(new Map(['hd', 'hr', 'ch', 'lg', 'sh', ...(Math.random() < .3 ? ['ha'] : []), ...(Math.random() < .3 ? ['cc'] : [])].map(t => {
        const c = um(doTipo(t));
        return [t, { tipo: t, id: c.id, cores: Array.from({ length: canais(c) }, () => um(paletaDe(t)).id) }];
    }))).then(listarRoupas);
};
$('#nome').onchange = e => { estado.nome = e.target.value.trim() || 'Visitante'; e.target.value = estado.nome; salvar(); };

// ---------- Navegador de salas

const CATEGORIAS = ['Bate-papo', 'Festas', 'Jogos', 'Casas', 'Construção e decoração', 'Outras'];
const categoriaDe = s => CATEGORIAS.includes(s.categoria) ? s.categoria : 'Outras';
const fechadas = new Set(['Visitadas há pouco', 'Mais visitadas']);
let abaSalas = 'mundo';

// Desenho pequeno da planta, na cor do piso.
function miniatura(planta, cor) {
    const { piso } = new Sala({ planta, moveis: [] }, catalogo), L = 4;
    const casas = piso.flatMap((l, y) => l.map((h, x) => [x, y, h])).filter(c => c[2] !== null).sort((a, b) => a[0] + a[1] - b[0] - b[1])
        .map(([x, y, h]) => [(x - y) * L, (x + y) * L / 2 - h * L]);
    const xs = casas.map(c => c[0]), ys = casas.map(c => c[1]), x0 = Math.min(...xs) - L, y0 = Math.min(...ys) - L / 2;
    const c = novo('canvas', { width: Math.max(...xs) + L - x0, height: Math.max(...ys) + L / 2 + 3 - y0 }), ctx = c.getContext('2d');
    ctx.translate(-x0, -y0);
    const losango = (x, y) => { ctx.beginPath(); ctx.moveTo(x - L, y); ctx.lineTo(x, y - L / 2); ctx.lineTo(x + L, y); ctx.lineTo(x, y + L / 2); ctx.closePath(); };
    for (const [x, y] of casas) {
        ctx.fillStyle = cor; losango(x, y + 3); ctx.fill(); ctx.fillStyle = '#0006'; ctx.fill();
        ctx.fillStyle = cor; losango(x, y); ctx.fill(); ctx.strokeStyle = '#0002'; ctx.lineWidth = .5; ctx.stroke();
    }
    c.setAttribute('aria-hidden', true);
    return c;
}

function linhaDaSala(s) {
    const i = estado.salas.indexOf(s), aqui = i === estado.atual;
    const abrir = novo('button', { className: 'entrar', title: s.desc ?? '', onclick: () => { abrirPainel(null); if (!aqui) entrar(i); } },
        miniatura(s.planta, s.piso.cor), novo('b', { textContent: aqui ? 1 : 0, title: aqui ? 'Você está aqui' : 'Vazia', className: aqui ? 'gente' : '' }),
        novo('span', {}, s.nome, novo('small', { textContent: `de ${estado.nome}` })));
    const estrela = novo('button', { textContent: '★', className: 'estrela', title: 'Favorita', onclick: () => { s.favorita = !s.favorita; salvar(); listarSalas(); } });
    estrela.setAttribute('aria-label', `Favorita: ${s.nome}`); estrela.setAttribute('aria-pressed', !!s.favorita);
    const info = novo('button', { textContent: 'i', className: 'info', title: 'Configurar', onclick: () => abrirFicha(i) });
    info.setAttribute('aria-label', `Configurar ${s.nome}`);
    return novo('div', { className: 'sala' }, abrir, estrela, info);
}

function listarSalas() {
    const { salas } = estado, texto = $('#busca-salas').value.trim(), por = campo => [...salas].filter(s => s[campo]).sort((a, b) => b[campo] - a[campo]).slice(0, 10);
    const secoes = texto ? [['Resultados', acharSalas(salas, $('#filtro').value, texto)]]
        : abaSalas === 'mundo' ? [['Minhas salas', salas], ['Favoritas', salas.filter(s => s.favorita)], ['Visitadas há pouco', por('ultima')], ['Mais visitadas', por('visitas')]]
        : CATEGORIAS.map(c => [c, salas.filter(s => categoriaDe(s) === c)]);
    $$('#abas button').forEach(b => b.setAttribute('aria-pressed', !texto && b.dataset.aba === abaSalas));
    const cheias = secoes.filter(([, l]) => l.length);
    $('#secoes').replaceChildren(...cheias.map(([nome, lista]) => {
        const d = novo('details', { open: !fechadas.has(nome) }, novo('summary', {}, nome, novo('small', { textContent: lista.length })), ...lista.map(linhaDaSala));
        d.ontoggle = () => fechadas[d.open ? 'delete' : 'add'](nome);
        return d;
    }), ...(cheias.length ? [] : [novo('p', { textContent: 'Nenhuma sala encontrada.' })]));
}
$$('#abas button').forEach(b => { b.onclick = () => { abaSalas = b.dataset.aba; $('#busca-salas').value = ''; listarSalas(); }; });
$('#busca-salas').oninput = $('#filtro').onchange = listarSalas;

// ---------- Criar e configurar sala

let naFicha = null, modelo;   // naFicha: sala em edição, ou null ao criar
const campos = $('#dados-sala').elements;
campos.categoria.append(...CATEGORIAS.map(c => new Option(c)));

function abrirFicha(i = null) { naFicha = i === null ? null : estado.salas[i]; abrirPainel('ficha'); }
$('#criar').onclick = () => abrirFicha();
$('#configurar').onclick = () => abrirFicha(estado.atual);

function mostrarFicha() {
    const s = naFicha;
    $('#ficha h2').textContent = s ? 'Configurar sala' : 'Criar sala';
    $('#dados-sala > button').textContent = s ? 'Salvar' : 'Criar sala';
    $('#decorar').hidden = $('#excluir').hidden = !s; $('#modelos').hidden = !!s; $('#separada').hidden = true;
    $('#excluir').disabled = estado.salas.length < 2;
    campos.nome.value = s?.nome ?? ''; campos.desc.value = s?.desc ?? ''; campos.categoria.value = s ? categoriaDe(s) : CATEGORIAS[0]; campos.etiquetas.value = s?.etiquetas?.join(', ') ?? '';
    if (s) {
        $('[name=piso]').value = s.piso.cor; $('[name=parede]').value = s.parede.cor; $('[name=xadrez]').checked = s.piso.xadrez; $('[name=trama]').checked = !!s.parede.trama;
        return;
    }
    const escolher = (planta, b) => { modelo = planta; marcar($('#modelos'), b); $('#separada').hidden = !SEPARADAS.includes(planta); };
    // Os modelos do Habbo primeiro, depois as plantas deste hotel.
    const plantas = Object.keys(PLANTAS).sort((a, b) => b.startsWith('modelo_') - a.startsWith('modelo_'));
    $('#modelos').replaceChildren(...plantas.map(k => {
        const b = novo('button', { type: 'button', title: PLANTAS[k].nome, onclick: () => escolher(k, b) }, miniatura(k, '#989865'), `${casasDa(k)} casas`);
        b.setAttribute('aria-label', `${PLANTAS[k].nome}, ${casasDa(k)} casas`);
        return b;
    }));
    escolher(plantas[0], $('#modelos').firstChild);
}

$('#dados-sala').onsubmit = e => {
    e.preventDefault();
    const nome = campos.nome.value.trim();
    if (!nome) return avisar('Dê um nome para a sala.');
    const dados = { nome, desc: campos.desc.value.trim(), categoria: campos.categoria.value, etiquetas: campos.etiquetas.value.split(',').map(t => t.trim()).filter(Boolean).slice(0, 2) };
    if (naFicha) { Object.assign(naFicha, dados); mostrarTitulo(); salvar(); return abrirPainel('salas'); }
    estado.salas.push(Object.assign(montar(nome, modelo, '#989865', '#bdbfce', []), dados));
    abrirPainel(null); entrar(estado.salas.length - 1);
};
$('#excluir').onclick = () => {
    const s = naFicha, i = estado.salas.indexOf(s);
    if (!confirm(`Excluir "${s.nome}"? Os móveis dela voltam para o inventário.`)) return;
    s.moveis.forEach(devolver); contarNovos();
    estado.salas.splice(i, 1);
    if (i === estado.atual) entrar(0); else { if (i < estado.atual) estado.atual--; salvar(); }
    abrirPainel('salas');
};
$('#decorar').oninput = () => {
    naFicha.piso = { cor: $('[name=piso]').value, xadrez: $('[name=xadrez]').checked }; naFicha.parede = { cor: $('[name=parede]').value, trama: $('[name=trama]').checked };
    if (naFicha === estado.salas[estado.atual]) motor.pintarSala();
    salvar();
};

// ---------- Fala e gestos

const ROSTOS = [[/>:\(|😠/, 'agr'], [/:-?\(|😢/, 'sad'], [/:-?o\b|😮/i, 'srp'], [/:-?[)D]|😀|🙂/, 'sml']];
$('#fala').onsubmit = e => {
    e.preventDefault();
    const campo = $('#fala input'), texto = campo.value.trim();
    if (!texto) return;
    campo.value = '';
    eu.fala = Math.min(4, .6 + texto.length * .06);
    disparar({ fala: texto });
    const r = ROSTOS.find(([re]) => re.test(texto));
    if (r) { eu.rosto = r[1]; eu.rostoAte = motor.tempo + 4; }
    balao(texto);
};

// O balão do WIRED não traz o nome de ninguém e só quem ativou vê.
function balao(texto, wired) {
    const [wx, wy] = noMundo(eu.x, eu.y, eu.z), [x, y] = motor.paraTela(wx, wy - 108);
    const b = novo('div', { className: wired ? 'wired' : '' }, wired ? '' : novo('strong', { textContent: `${estado.nome}: ` }), texto);
    $('#baloes').append(b);
    const meia = b.offsetWidth / 2, alt = b.offsetHeight + 3;
    b.style.left = `${Math.max(meia + 4, Math.min(innerWidth - meia - 4, x))}px`;
    b.style.top = `${Math.max(alt, y)}px`;
    [...$('#baloes').children].filter(o => o !== b).forEach(o => { o.style.top = `${parseFloat(o.style.top) - alt}px`; });
    setTimeout(() => { b.style.opacity = 0; setTimeout(() => b.remove(), 400); }, 6000);
}
const marcarDanca = () => { $('#dancar').textContent = eu.danca ? `Dança ${eu.danca}` : 'Dançar'; $('#dancar').setAttribute('aria-pressed', !!eu.danca); };
$('#acenar').onclick = () => { eu.aceno = 2; };
$('#dancar').onclick = () => {
    if (eu.base !== 'std') return avisar('Fique em pé e parado para dançar.');
    eu.danca = (eu.danca + 1) % (dancas.length + 1); marcarDanca();
};
$('#centralizar').onclick = enquadrar;

await figurino.carregar(eu.figura);
contarNovos();
entrar(estado.atual);
