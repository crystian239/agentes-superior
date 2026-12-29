import { Motor, Avatar, noMundo } from './motor/motor.js';
import { Figurino, TELA } from './motor/avatar.js';
import { Sala, PLANTAS } from './motor/sala.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const novo = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const json = async u => { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return r.json(); };

let relogioAviso;
const [moveis, figura, dancas] = await Promise.all(['moveis', 'figura', 'dancas'].map(n => json(`/dados/${n}.json`)))
    .catch(e => { avisar('Não consegui carregar os dados. O servidor está rodando?', 1e6); throw e; });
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
    nome: 'Visitante', figura: 'hd-180-10.hr-100-45.ch-255-92.lg-280-82.sh-305-62', atual: 0,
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
    if (!estado.salas.length) estado = inicial();
    estado.atual = Math.min(estado.atual, estado.salas.length - 1);
} catch { estado = inicial(); }

function salvar() {
    try { localStorage.setItem('hotel', JSON.stringify(estado)); } catch { avisar('Sem espaço para salvar neste navegador.'); }
}

// ---------- Motor

const eu = new Avatar(estado.nome, estado.figura, 0, 0);
const motor = new Motor($('#cena'), figurino, dancas, {
    andar: (x, y) => motor.andar(eu, x, y),
    selecao: mostrarMovel,
    usar,
    falha: classe => avisar(`${catalogo.get(classe)?.nome ?? classe} não tem desenho disponível.`),
    colocado: (g, lugar, repetir) => {
        const { moveis } = motor.sala.dados;
        if (g.movel) { Object.assign(g.movel, lugar); motor.cancelar(); }
        else {
            const ordem = Math.max(0, ...moveis.map(m => m.ordem ?? 0)) + 1;
            moveis.push({ classe: g.item.classe, estado: 0, ...lugar, ...(lugar.lado && { ordem }) });
            if (!repetir) motor.cancelar();
        }
        motor.assentar(); salvar();
    },
});
window.motor = motor;   // para inspecionar pelo console

function entrar(i) {
    estado.atual = i;
    const s = new Sala(estado.salas[i], catalogo);
    eu.casa = [...s.porta]; eu.caminho = []; eu.dir = 2; eu.danca = 0;
    motor.entrar(s, [eu]);
    // Entra andando pela porta.
    if (s.apoio(s.porta[0] + 1, s.porta[1])) motor.andar(eu, s.porta[0] + 1, s.porta[1]);
    $('#titulo strong').textContent = s.dados.nome;
    $('#titulo small').textContent = `Planta ${PLANTAS[s.dados.planta].nome.toLowerCase()}`;
    listarSalas(); marcarDanca(); salvar();
}

// ---------- Móvel selecionado

function mostrarMovel(m) {
    $('#movel').hidden = !m;
    if (!m) return;
    abrirPainel(null);
    const i = catalogo.get(m.classe), v = motor.visual(m.classe);
    $('#movel h2').textContent = i.nome; $('#movel p').textContent = i.desc;
    $('[data-acao=usar]').disabled = !v || v.estados.length < 2;
    $('[data-acao=girar]').disabled = !v || v.direcoes.length < 2 || !!m.lado;
}

function usar(m) {
    if (motor.usar(m)) { motor.assentar(); salvar(); }
}

const acoes = {
    usar,
    girar: m => motor.girar(m) ? salvar() : avisar('Não dá para girar aqui.'),
    mover: m => motor.temAlgoEmCima(m) ? avisar('Tire primeiro o que está em cima.') : motor.colocar(m, catalogo.get(m.classe), m),
    guardar: m => {
        if (motor.temAlgoEmCima(m)) return avisar('Tire primeiro o que está em cima.');
        const l = motor.sala.dados.moveis;
        l.splice(l.indexOf(m), 1);
        motor.selecionar(null); motor.assentar(); salvar();
    },
};
$$('[data-acao]').forEach(b => { b.onclick = () => motor.selecionado && acoes[b.dataset.acao](motor.selecionado); });

addEventListener('keydown', e => {
    if (e.target.matches('input, select')) { if (e.key === 'Escape') e.target.blur(); return; }
    const m = motor.selecionado;
    if (e.key === 'Escape') { motor.cancelar(); motor.selecionar(null); abrirPainel(null); }
    else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) { if (motor.colocando) motor.girar(); else if (m) acoes.girar(m); }
    else if (e.key === 'Delete' && m) acoes.guardar(m);
    else if (e.key === 'Enter' && e.target === document.body) $('#fala input').focus();
});

// ---------- Painéis

function abrirPainel(id) {
    $$('.painel').forEach(p => { p.hidden = p.id !== id; });
    $$('[data-painel]').forEach(b => b.setAttribute('aria-expanded', b.dataset.painel === id));
    if (id) { $('#movel').hidden = true; ({ catalogo: listarMoveis, roupas: listarRoupas, salas: listarSalas })[id](); }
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
    const img = novo('img', { src, alt: '', loading: 'lazy', onerror: () => img.replaceWith(titulo) });
    const b = novo('button', { title: titulo, onclick }, img);
    b.setAttribute('aria-label', titulo);
    return b;
}

// ---------- Catálogo

const CATEGORIAS = { chair: 'Cadeiras e sofás', table: 'Mesas', bed: 'Camas', rug: 'Tapetes', lighting: 'Iluminação', shelf: 'Estantes', divider: 'Divisórias', gate: 'Portões', wall_decoration: 'Enfeites de parede', window: 'Janelas', floor: 'Pisos', vending_machine: 'Máquinas', food: 'Comida', games: 'Jogos', music: 'Música', pets: 'Animais', trophy: 'Troféus', teleport: 'Teleportes', credit: 'Moedas', present: 'Presentes', roller: 'Esteiras', other: 'Outros' };
const simples = t => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
moveis.forEach(m => { m.chave = simples(`${m.nome} ${m.classe}`); });
$('#categoria').append(...Object.entries(CATEGORIAS).map(([k, v]) => new Option(v, k)));

function listarMoveis() {
    const termos = simples($('#busca').value).split(/\s+/).filter(Boolean), cat = $('#categoria').value;
    $('#categoria').disabled = termos.length > 0;
    const achados = moveis.filter(m => termos.length ? termos.every(t => m.chave.includes(t)) : m.cat === cat);
    $('#total').textContent = achados.length ? `${achados.length} móveis. Clique em um e depois na sala. R gira, Shift repete, Esc cancela.` : 'Nenhum móvel com esse nome.';
    preencher($('#itens'), achados, m => figurinha(`/assets/icones/${encodeURIComponent(m.classe.replace('*', '_'))}_icon.png`, m.nome, () => {
        motor.colocar(m, m);
        if (innerWidth < 700) abrirPainel(null);
    }));
}
let relogioBusca;
$('#busca').oninput = () => { clearTimeout(relogioBusca); relogioBusca = setTimeout(listarMoveis, 200); };
$('#categoria').onchange = listarMoveis;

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

// ---------- Salas

$('#nova-sala select').append(...Object.entries(PLANTAS).map(([k, p]) => new Option(p.nome, k)));
function listarSalas() {
    $('#lista-salas').replaceChildren(...estado.salas.map((s, i) => {
        const abrir = novo('button', { onclick: () => entrar(i) }, s.nome, novo('small', { textContent: `${PLANTAS[s.planta].nome}, ${s.moveis.length} móveis` }));
        abrir.setAttribute('aria-pressed', i === estado.atual);
        return novo('div', { className: 'sala' }, abrir, novo('button', {
            textContent: 'Excluir', disabled: estado.salas.length < 2,
            onclick: () => {
                if (!confirm(`Excluir "${s.nome}" e os ${s.moveis.length} móveis dela?`)) return;
                estado.salas.splice(i, 1);
                if (i === estado.atual) entrar(0); else { if (i < estado.atual) estado.atual--; salvar(); listarSalas(); }
            },
        }));
    }));
    const s = estado.salas[estado.atual];
    $('[name=piso]').value = s.piso.cor; $('[name=parede]').value = s.parede.cor; $('[name=xadrez]').checked = s.piso.xadrez; $('[name=trama]').checked = !!s.parede.trama;
}
$('#nova-sala').onsubmit = e => {
    e.preventDefault();
    const d = new FormData(e.target), nome = d.get('nome').trim();
    if (!nome) return;
    estado.salas.push(montar(nome, d.get('planta'), '#989865', '#bdbfce', []));
    e.target.reset(); entrar(estado.salas.length - 1);
};
$('#decorar').oninput = () => {
    const s = estado.salas[estado.atual];
    s.piso = { cor: $('[name=piso]').value, xadrez: $('[name=xadrez]').checked }; s.parede = { cor: $('[name=parede]').value, trama: $('[name=trama]').checked };
    motor.pintarSala(); salvar();
};

// ---------- Fala e gestos

const ROSTOS = [[/>:\(|😠/, 'agr'], [/:-?\(|😢/, 'sad'], [/:-?o\b|😮/i, 'srp'], [/:-?[)D]|😀|🙂/, 'sml']];
$('#fala').onsubmit = e => {
    e.preventDefault();
    const campo = $('#fala input'), texto = campo.value.trim();
    if (!texto) return;
    campo.value = '';
    eu.fala = Math.min(4, .6 + texto.length * .06);
    const r = ROSTOS.find(([re]) => re.test(texto));
    if (r) { eu.rosto = r[1]; eu.rostoAte = motor.tempo + 4; }
    const [wx, wy] = noMundo(eu.x, eu.y, eu.z), [x, y] = motor.paraTela(wx, wy - 108);
    const b = novo('div', {}, novo('strong', { textContent: `${estado.nome}: ` }), texto);
    $('#baloes').append(b);
    const meia = b.offsetWidth / 2, alt = b.offsetHeight + 3;
    b.style.left = `${Math.max(meia + 4, Math.min(innerWidth - meia - 4, x))}px`;
    b.style.top = `${Math.max(alt, y)}px`;
    [...$('#baloes').children].filter(o => o !== b).forEach(o => { o.style.top = `${parseFloat(o.style.top) - alt}px`; });
    setTimeout(() => { b.style.opacity = 0; setTimeout(() => b.remove(), 400); }, 6000);
};
const marcarDanca = () => { $('#dancar').textContent = eu.danca ? `Dança ${eu.danca}` : 'Dançar'; $('#dancar').setAttribute('aria-pressed', !!eu.danca); };
$('#acenar').onclick = () => { eu.aceno = 2; };
$('#dancar').onclick = () => {
    if (eu.base !== 'std') return avisar('Fique em pé e parado para dançar.');
    eu.danca = (eu.danca + 1) % (dancas.length + 1); marcarDanca();
};
$('#centralizar').onclick = () => motor.centralizar();

await figurino.carregar(eu.figura);
entrar(estado.atual);
