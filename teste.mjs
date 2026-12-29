// node teste.mjs
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import zlib from 'node:zlib';
import { comando } from './publico/chat.js';
import { CLASSES, GESTOS, acionar, ehWired, mobisDe, operar, pecaDe, planejar, preencherTexto } from './publico/motor/wired.js';
import { quadroGiro, profSentado } from './publico/motor/motor.js';
import { centroDaMao } from './publico/motor/avatar.js';
import { Sala, PLANTAS, SEPARADAS, casasDa, direcaoPara } from './publico/motor/sala.js';
import { quadroDaCamada } from './publico/motor/mobi.js';
import { guardar, tirar } from './publico/motor/inventario.js';
import { acharSalas } from './publico/motor/navegador.js';
import { ehTeleporte, entradaDe, acharPar, formarPares } from './publico/motor/teleporte.js';
import { chat, lerMoveis, lerFigura, lerEfeito, arquivoLocal } from './servidor.mjs';

assert.deepEqual(comando(' :D '), ['Rir']);
{
    const width = 12, height = 12, data = new Uint8ClampedArray(width * height * 4);
    for (let y = 2; y < 8; y++) for (let x = 7; x < 10; x++) data[(y * width + x) * 4 + 3] = 255;
    data[(10 * width + 1) * 4 + 3] = 255;
    assert.deepEqual(centroDaMao({ width, height, data }), [8, 6]);
}
assert.deepEqual(comando(':DANÇAR 4'), ['Dançar', 4]);
assert.deepEqual(comando(':sign 0'), ['Placa', 0]);
assert.deepEqual(comando(':placa 17'), ['Placa', 17]);
assert.deepEqual(comando(':sign 18'), ['Ajuda']);
assert.deepEqual(comando('_b'), ['Curtir']);
assert.equal(comando('oi :D'), undefined);
assert.equal(comando(':minha-chave'), undefined, 'uma palavra do WIRED continua sendo fala');
{
    const entrar = async (nome, sala = 'lobby') => {
        const eventos = [], res = new EventEmitter();
        res.writeHead = status => assert.equal(status, 200);
        res.write = linha => eventos.push(JSON.parse(linha.slice(6)));
        await chat({ method: 'GET', headers: {}, url: `/chat?nome=${nome}&sala=${sala}` }, res);
        return { ...eventos.shift(), falas: () => eventos.filter(m => m.texto), sair: () => res.emit('close') };
    };
    const a = await entrar('Ana'), b = await entrar('Bia'), c = await entrar('Bia'), d = await entrar('Dani', 'palco');
    const mandar = (modo, texto, para) => {
        const req = Readable.from([JSON.stringify({ chave: a.chave, modo, texto, para })]);
        return chat(Object.assign(req, { method: 'POST', headers: { 'content-type': 'application/json' } }), { writeHead: status => ({ end: () => status }) });
    };
    assert.equal(await mandar('sussurrar', 'privada', b.id), 204);
    assert.equal(await mandar('sussurrar', 'outra sala', d.id), 409);
    assert.equal(await mandar('sussurrar', 'sem alvo'), 409);
    assert.equal(await mandar('gritar', 'todos'), 204);
    assert.deepEqual([a, b, c, d].map(p => p.falas().map(m => m.texto)), [['privada', 'todos'], ['privada', 'todos'], ['todos'], []]);
    assert(!('chave' in b.falas()[0]));
    b.sair();
    assert.equal(await mandar('sussurrar', 'saiu', b.id), 409);
    assert.equal(await mandar('falar', 'x'.repeat(121)), 400);
    assert.equal(await mandar('falar', 'todos'), 204);
    assert.equal(await mandar('falar', 'TODOS'), 429);
    a.sair(); c.sair(); d.sair();
    assert.equal(await mandar('falar', 'sessão encerrada'), 401);
}

assert.deepEqual(quadroGiro(4, 2, 0), { dir: 2, dx: 0, dy: 0 });
// Camadas reais, de costas: plasto (almofada -3, encosto 133) e os dois lugares do polyfon (almofadas 0 e 1005, encostos 600 e 1201).
const senta = (x, almofada, encosto) => { const p = profSentado({ x: 0, y: 0, z: 0 }, x, 0) / .707; assert(almofada < p && p < encosto, `lugar ${x}: ${p}`); };
senta(0, -3, 133); senta(0, 0, 600); senta(1, 1005, 1201);
assert.deepEqual(quadroGiro(4, 2, .05), { dir: 2, dx: 4, dy: -6 });
assert.deepEqual(quadroGiro(4, 2, .1), { dir: 4, dx: 0, dy: -8 });
assert.deepEqual(quadroGiro(4, 2, .15), { dir: 4, dx: -4, dy: -6 });
assert.deepEqual(quadroGiro(4, 2, .2), { dir: 4, dx: 0, dy: 0 });

const movel = o => ({ x: 1, y: 1, altura: 1, pisa: 0, senta: 0, deita: 0, empilha: 0, cat: 'other', ...o });
const catalogo = new Map(Object.entries({
    mesa: movel({ empilha: 1 }), sofa: movel({ x: 2, senta: 1 }), tapete: movel({ x: 2, y: 2, altura: 0, pisa: 1 }),
    cama: movel({ x: 2, y: 3, altura: 1.7, deita: 1 }), estante: movel(), portao: movel({ cat: 'gate' }),
}));
const sala = (planta, ...moveis) => new Sala({ planta, moveis }, catalogo);
const m = (classe, x, y, dir = 0, z = 0, estado = 0) => ({ classe, x, y, dir, z, estado });

for (const [k, p] of Object.entries(PLANTAS)) {
    assert(p.mapa.every(l => l.length === p.mapa[0].length), `${k}: linhas do mesmo tamanho`);
    const s = sala(k);
    assert(s.paredes().some(q => q.porta), `${k}: a porta fica em uma parede`);
    // Espalha a partir da porta, com a mesma regra de degrau do caminho.
    const vistas = new Set([p.porta.join()]), fila = [p.porta];
    for (const [x, y] of fila) for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const sobe = (s.apoio(a, b)?.z ?? 99) - s.apoio(x, y).z;
        if (!vistas.has(`${a},${b}`) && sobe <= 1.1 && sobe >= -3) { vistas.add(`${a},${b}`); fila.push([a, b]); }
    }
    assert.equal(vistas.size - 1 < casasDa(k), SEPARADAS.includes(k), `${k}: toda casa é alcançável da porta, menos nas plantas separadas`);
}
assert.deepEqual(['a', 'i', 'u', '5'].map(m => casasDa(`modelo_${m}`)), [104, 416, 748, 1024], 'mesmo número de casas do Habbo');

const lista = [{ nome: 'Café do João', etiquetas: ['festa'] }, { nome: 'Festa', desc: 'Só amigos', categoria: 'Jogos' }], nomes = (...a) => acharSalas(lista, ...a).map(s => s.nome);
assert.deepEqual(nomes('tudo', 'FESTA'), ['Café do João', 'Festa']);
assert.deepEqual(nomes('nome', 'joao cafe'), ['Café do João'], 'sem acento e em qualquer ordem');
assert.deepEqual(nomes('etiqueta', 'festa'), ['Café do João']);
assert.deepEqual(nomes('tudo', 'praia'), []);

let s = sala('pequena');
assert.deepEqual(s.caminho([1, 1], [4, 4]), [[2, 2], [3, 3], [4, 4]]);
assert.deepEqual(s.caminho([1, 1], [1, 1]), []);
assert.deepEqual(s.caminho([1, 1], [0, 0]), []);
assert.deepEqual(s.caminho([1, 1], [2, 1], (x, y) => x === 2 && y === 1), [], 'casa com outro avatar');
s = sala('pequena', m('estante', 2, 1));
assert.deepEqual(s.caminho([1, 1], [2, 1]), [], 'móvel bloqueia');
assert.equal(s.caminho([1, 1], [2, 2]).length, 2, 'não corta a quina');
s = sala('pequena', m('sofa', 3, 3, 2));
assert.equal(s.apoio(3, 4).base, 'sit', 'girado, o sofá ocupa y');
assert.equal(s.apoio(4, 3).base, 'std');
assert(!s.caminho([2, 3], [5, 3]).some(c => c[0] === 3 && c[1] === 3), 'não atravessa o assento');
assert.equal(sala('pequena', m('portao', 2, 2)).apoio(2, 2), null);
assert.equal(sala('pequena', m('portao', 2, 2, 0, 0, 1)).apoio(2, 2).base, 'std');

// Sofá encostado, com só o lado esquerdo livre: chega ao outro assento por cima dele.
s = sala('pequena', m('sofa', 3, 0), ...[[3, 1], [4, 1], [5, 1], [5, 0]].map(c => m('estante', ...c)));
assert.deepEqual(s.caminho([2, 0], [4, 0]), [[3, 0], [4, 0]]);
assert.deepEqual(s.caminho([2, 0], [4, 0], (x, y) => x === 3 && y === 0), [], 'não passa por cima de quem está sentado');
const cama = m('cama', 3, 1);
s = sala('pequena', cama);
assert.deepEqual(s.lugares(cama).map(l => l[0]), [[3, 1], [4, 1]], 'dois lados, cabeça no travesseiro');
assert.deepEqual(s.caminho([5, 3], [4, 1]), [[4, 3]], 'entra pela casa mais perto daquele lado');
assert.deepEqual(s.caminho([5, 3], [4, 1], (x, y) => x === 4 && y === 2), [], 'lado ocupado');
assert.deepEqual(s.caminho([4, 1], [5, 4], undefined, s.lugar(4, 1)), [[5, 4]], 'sai pelo pé da cama');
s = sala('pequena', { ...cama, dir: 2 });
assert.deepEqual(s.lugares(s.dados.moveis[0]).map(l => l.length + ':' + l[0]), ['3:3,1', '3:3,2'], 'girada, as faixas correm em x');

s = sala('pequena', m('mesa', 2, 2), m('tapete', 4, 4), m('estante', 6, 6));
const info = n => catalogo.get(n);
assert.equal(s.encaixe(info('estante'), 2, 2, 0), 1, 'empilha na mesa');
assert.equal(s.encaixe(info('estante'), 5, 5, 0), 0, 'sobre o tapete');
assert.equal(s.encaixe(info('estante'), 6, 6, 0), null, 'estante não aceita nada em cima');
assert.equal(s.encaixe(info('estante'), 0, 3, 0), null, 'porta fica livre');
assert.equal(s.encaixe(info('sofa'), 7, 7, 0), null, 'fora da sala');
assert.equal(s.encaixe(info('mesa'), 2, 2, 0, s.dados.moveis[0]), 0, 'ignora o próprio móvel');
assert.equal(s.encaixe(info('estante'), 3, 3, 0, null, () => true), null, 'avatar no lugar');

assert.equal(direcaoPara(1, 0), 2); assert.equal(direcaoPara(0, 1), 4); assert.equal(direcaoPara(-1, -1), 7);

const camada = (x, ids) => ({ ...x, frameSequences: { 0: { frames: Object.fromEntries(ids.map((id, i) => [i, { id }])) } } });
assert.equal(quadroDaCamada(undefined, 9).id, 0);
assert.equal(quadroDaCamada(camada({ frameRepeat: 2 }, [5, 6, 7]), 3).id, 6);
assert.equal(quadroDaCamada(camada({ loopCount: 1 }, [5, 6, 7]), 99).id, 7);

const inv = {};
guardar(inv, 'sofa', 2); guardar(inv, 'mesa'); guardar(inv, 'sofa');
assert.deepEqual(Object.entries(inv), [['mesa', { n: 1, novos: 1 }], ['sofa', { n: 3, novos: 3 }]], 'agrupa, e o último a chegar fica no fim');
inv.sofa.novos = 0;
assert(tirar(inv, 'sofa')); assert.deepEqual(inv.sofa, { n: 2, novos: 0 });
assert(tirar(inv, 'mesa')); assert(!('mesa' in inv), 'some quando acaba');
assert.equal(tirar(inv, 'mesa'), null, 'não tira o que não tem');

guardar(inv, 'porta', 2, [1, 1]); guardar(inv, 'porta', 2, [2, 2]);
assert.deepEqual([tirar(inv, 'porta').par, tirar(inv, 'porta').par, inv.porta], [2, 2, { n: 2, novos: 2, pares: [1, 1] }], 'dois seguidos formam par');
const tele = (classe, cat, nome = '') => ehTeleporte({ classe, cat, nome });
assert.deepEqual([tele('doorB', 'teleport'), tele('bb_rnd_tele', 'teleport'), tele('xmas14_tele', 'other'), tele('school_locker_b_notele', 'other'), tele('x', 'other', 'Teletransporte Y'), tele('ads_teletubbies_cake', 'other', 'Bolo')], [true, false, true, false, true, false]);
assert.deepEqual(entradaDe({ x: 3, y: 3, dir: 2 }, movel()), { dentro: [3, 3], frente: [4, 3] });
assert.deepEqual(entradaDe({ x: 3, y: 3, dir: 0 }, movel()), { dentro: [3, 3], frente: [3, 2] });
assert.deepEqual(entradaDe({ x: 3, y: 3, dir: 2 }, movel({ x: 1, y: 3 })), { dentro: [5, 3], frente: [6, 3] }, 'comprido: entra pela ponta');
const comTele = new Map([...catalogo, ['porta', movel({ cat: 'teleport' })]]), pa = m('porta', 1, 1), pb = m('porta', 2, 2), pc = m('porta', 3, 3), duas = [{ moveis: [pa, m('mesa', 5, 5)] }, { moveis: [pb, pc] }], solto = {};
let numero = 0;
formarPares(duas, solto, comTele, () => ++numero);
assert.deepEqual([pa.par, pb.par, pc.par, solto], [1, 1, 2, { porta: { n: 1, novos: 1, pares: [2] } }], 'junta os avulsos, e o que sobra ganha um par');
formarPares(duas, solto, comTele, () => ++numero); assert.equal(numero, 2, 'não mexe em quem já tem par');
assert.deepEqual([acharPar(duas, pa), acharPar(duas, pc)], [{ sala: 1, movel: pb }, null]);
const aberta = e => new Sala({ planta: 'pequena', moveis: [m('porta', 2, 2, 0, 0, e)] }, comTele).apoio(2, 2)?.base ?? null;
assert.deepEqual([aberta(0), aberta(1)], [null, 'std'], 'só se entra no teleporte aberto');

const [a, b] = lerMoveis('<furnidata><roomitemtypes><furnitype id="1" classname="x*2"><revision>7</revision><furniline>iced</furniline><name>A &amp; B</name><cansiton>1</cansiton></furnitype></roomitemtypes><wallitemtypes><furnitype id="1" classname="q"><revision>8</revision></furnitype></wallitemtypes></furnidata>');
assert.deepEqual([a.nome, a.linha, a.senta, a.parede, b.parede, b.nome], ['A & B', 'iced', 1, 0, 1, 'q']);
const f = lerFigura('<palette id="1"><color id="14" index="0" club="0" selectable="1">F5DA88</color></palette><settype type="hd" paletteid="1"><set id="180" gender="M" selectable="1"><part id="2" type="hd" colorable="1" index="0" colorindex="1"/></set></settype>', '<lib id="corpo" revision="9"><part id="2" type="hd"/></lib>');
assert.equal(f.partes['hd:2'], 'corpo'); assert.equal(f.tipos.hd.conjuntos[0].partes[0].cor, 1);
assert.notEqual(arquivoLocal('roupas/shirt_f_x.nitro', '/1/a').toLowerCase(), arquivoLocal('roupas/shirt_F_x.nitro', '/1/a').toLowerCase());
{
    // Sala com o boneco em 4,4, em cima do tapete; as caixas ficam empilhadas em 1,1.
    const eu = { casa: [4, 4], dir: 2, danca: 0, aceno: 0 }, cat = new Map([['tapete', movel({ altura: 0, pisa: 1, empilha: 1 })], ['luz', movel()]]);
    const info = cat.get.bind(cat); cat.get = c => info(c) ?? (c.startsWith('wf_') ? movel({ empilha: 1 }) : undefined);
    const piso = { classe: 'tapete', idWired: 'piso', x: 4, y: 4, z: 0, dir: 0 }, luz = { classe: 'luz', idWired: 'luz', x: 6, y: 6, z: 0, dir: 0, estado: 0 };
    let itens;
    const caixa = (peca, wired, x = 1) => ({ classe: `wf_${peca}`, idWired: peca, x, y: 1, z: 0, dir: 0, wired });
    const mundo = () => { const sala = new Sala({ planta: 'pequena', moveis: itens }, cat); return { sala, moveis: itens, eu, nome: 'Ana', equipe: 0, placar: [0, 5, 9, 0, 0], pessoas: 1, agora: new Date(2026, 0, 5, 10, 30), desde: 20, ocupada: (x, y) => x === eu.casa[0] && y === eu.casa[1], direcoes: () => [0, 2, 4, 6] }; };
    const roda = (evento, ...pilha) => { itens = [piso, luz, ...pilha]; return acionar(evento, mundo()); };
    const nomes = (...a) => roda(...a).efeitos.map(e => e.m.classe.slice(7));
    const entra = caixa('trg_enter_room'), tempo = caixa('trg_periodically'), troca = caixa('act_toggle_state', { ids: ['luz'] }), recado = caixa('act_show_message', { texto: 'oi' });
    const passa = (cnd, wired) => nomes({ tipo: 'entrada' }, entra, caixa(`cnd_${cnd}`, wired), troca).length === 1;
    const riso = { acao: GESTOS.indexOf('Rir') };
    assert.equal(nomes({ tipo: 'acao', ...riso }, caixa('trg_user_performs_action', riso), troca).length, 1);
    eu.gesto = 'Rir';
    assert(passa('user_performs_action', riso));
    eu.gesto = null;
    assert(!passa('user_performs_action', riso));

    const pisa = caixa('trg_walks_on_furni', { ids: ['piso'] }), fala = texto => caixa('trg_says_something', texto);
    assert.deepEqual(nomes({ tipo: 'entrou', mobi: piso }, pisa, troca, recado), ['toggle_state', 'show_message']);
    assert.deepEqual(nomes({ tipo: 'saiu', mobi: piso }, pisa, troca), []);
    assert.equal(nomes({ tipo: 'fala', fala: 'acende a LUZ aí' }, fala({ texto: 'Luz' }), troca).length, 1);
    assert.equal(nomes({ tipo: 'fala', fala: 'acende a LUZ aí' }, fala({ texto: 'Luz', exata: true }), troca).length, 0);
    assert.equal(nomes({ tipo: 'fala', fala: 'LUZ' }, fala({ texto: 'Luz', exata: 1 }), troca).length, 1);
    assert.equal(roda({ tipo: 'fala', fala: 'luz' }, fala({ texto: 'luz', ocultar: true }), troca).ocultar, true);
    assert.equal(roda({ tipo: 'entrada', nome: 'Ana' }, caixa('trg_enter_room', { quem: 'ana' })).gatilhos.length, 1);
    assert.equal(roda({ tipo: 'entrada', nome: 'Bia' }, caixa('trg_enter_room', { quem: 'ana' })).gatilhos.length, 0);
    assert.deepEqual(['wf_floor_switch1', 'wf_colortile', 'wf_act_toggle_state'].map(classe => ehWired({ classe })), [false, false, true]);

    // O temporizador não traz ninguém: a condição sobre o Habbo falha e, sem ela, só passa o efeito que não pede um.
    const bateu = { tipo: 'tempo', caixas: new Set([tempo]) }, sobre = caixa('cnd_trggrer_on_frn', { ids: ['piso'] });
    assert.deepEqual(nomes(bateu, tempo, sobre, troca), []);
    assert.deepEqual(nomes(bateu, tempo, troca, recado), ['toggle_state']);
    assert.deepEqual(nomes(bateu, tempo, caixa('act_show_message', { texto: 'oi', fonteHabbo: 'todos' })), ['show_message']);

    assert(passa('trggrer_on_frn', { ids: ['piso'] })); assert(!passa('trggrer_on_frn', { ids: ['luz'] })); assert(passa('not_trggrer_on', { ids: ['luz'] }));
    assert(passa('furnis_hv_avtrs', { ids: ['piso', 'luz'], todos: 0 })); assert(!passa('furnis_hv_avtrs', { ids: ['piso', 'luz'] }), 'o padrão é todos');
    assert(passa('time_more_than', { segundos: 10 })); assert(!passa('time_less_than', { segundos: 10 }));
    assert(passa('match_date', { semana: [1] })); assert(!passa('match_date', { dias: [6, null] })); assert(passa('match_time', { horas: [10, 11], minutos: [null, 30] }));
    assert(passa('team_has_rank', { equipe: 2, lugar: 1 })); assert(passa('team_has_score', { equipe: 1, compara: 1, pontos: 5 })); assert(passa('not_in_team', { equipe: 1 }));
    assert(passa('user_count_in')); assert(!passa('not_user_count')); assert(passa('triggerer_match', { texto: 'ANA' })); assert(passa('has_altitude', { ids: ['luz'], altura: 0 }));
    const foto = { ids: ['luz'], fotos: { luz: { estado: 0, dir: 0, x: 6, y: 6, z: 0 } } };
    assert(passa('match_snapshot', foto)); luz.estado = 1; assert(!passa('match_snapshot', foto)); assert(passa('match_snapshot', { ...foto, criterios: ['lugar'] })); luz.estado = 0;
    assert(!passa('has_handitem'), 'condição que não existe não libera a pilha');
    const falha = caixa('cnd_time_less_than', { segundos: 1 }), vale = caixa('cnd_time_more_than', { segundos: 1 });
    assert.equal(nomes({ tipo: 'entrada' }, entra, falha, vale, caixa('xtra_or_eval'), troca).length, 1);
    assert.deepEqual(nomes({ tipo: 'entrada' }, entra, falha, troca, caixa('act_neg_log')), ['neg_log'], 'a negativa roda quando a condição falha');

    const sorteio = caixa('xtra_random'), inedito = caixa('xtra_unseen');
    assert.equal(nomes({ tipo: 'entrada' }, entra, sorteio, troca, recado).length, 1);
    assert.deepEqual([1, 2, 3].map(() => nomes({ tipo: 'entrada' }, entra, inedito, troca, recado)[0]), ['toggle_state', 'show_message', 'toggle_state']);
    const limite = caixa('xtra_execution_limit', { n: 2 }); assert.deepEqual([1, 2, 3].map(() => nomes({ tipo: 'entrada' }, entra, limite, troca).length), [1, 1, 0]);

    // Seletores e sinal.
    const alcance = (evento, efeito, ...pilha) => { const e = roda(evento, ...pilha, efeito).efeitos[0]; return e ? mobisDe(e.m, e.ctx, mundo()).map(a => a.classe) : null; };
    const doSeletor = caixa('act_toggle_state', { fonte: 'seletor' });
    assert.deepEqual(alcance({ tipo: 'entrada' }, doSeletor, entra, caixa('slc_furni_area', { area: [7, 7, 5, 5] })), ['luz']);
    assert.deepEqual(alcance({ tipo: 'entrada' }, doSeletor, entra, caixa('slc_furni_bytype', { ids: ['luz'], inverter: true })), ['tapete']);
    assert.deepEqual(alcance({ tipo: 'entrada' }, doSeletor, entra, caixa('slc_remote', { ids: ['slc_furni_area'] }), caixa('slc_furni_area', { area: [5, 5, 7, 7] }, 2)), ['luz']);
    assert.deepEqual(alcance({ tipo: 'sinal', antenas: [luz], sinal: { mobis: [piso] } }, caixa('act_toggle_state', { fonte: 'sinal' }), caixa('trg_recv_signal', { ids: ['luz'] })), ['tapete']);

    // Movimento: persegue até três casas em linha, para e avisa quando encosta, e nunca atravessa parede.
    const planos = (efeito, ...pilha) => { itens = [piso, luz, efeito, ...pilha]; return [...planejar(efeito, { pilha: [efeito, ...pilha], habbo: true, vars: {} }, mundo())].map(p => p.bate ? 'bate' : p.z == null ? 'não cabe' : [p.x, p.y, p.dir].join()); };
    const na = (x, y) => Object.assign(luz, { x, y }), com = (peca, w) => caixa(`act_${peca}`, { ids: ['luz'], ...w });
    na(4, 7); assert.deepEqual(planos(com('chase')), ['4,6,0']);
    na(4, 5); assert.deepEqual(planos(com('chase')), ['bate']); assert.deepEqual(planos(com('flee')), ['bate']);
    na(4, 6); assert.deepEqual(planos(com('flee')), ['4,7,0']);
    na(7, 7); assert.deepEqual(planos(com('rel_mov', { dx: 1 })), ['não cabe']); assert.deepEqual(planos(com('rel_mov', { dx: -2 })), ['5,7,0']);
    assert.deepEqual(planos(com('move_rotate', { mover: 4, girar: 1 })), ['7,6,2']);
    assert.deepEqual(planos(com('move_to_dir', { inicio: 2, vira: 5 })), ['6,7,0'], 'na parede, volta'); assert.deepEqual(planos(com('move_to_dir', { inicio: 2, vira: 0 })), ['não cabe'], 'ou espera');
    na(6, 4); assert.deepEqual(planos(com('furni_to_user')), ['4,4,0']); assert.deepEqual(planos(com('rel_mov', { dx: -2 })), ['não cabe'], 'o Habbo bloqueia'); assert.deepEqual(planos(com('rel_mov', { dx: -2 }), caixa('xtra_mov_physics', { atravessaHabbo: true })), ['4,4,0']);
    na(6, 6); assert.deepEqual(planos(com('furni_to_furni', { ids2: ['piso'] }), caixa('xtra_mov_physics', { bloqueia: true })), ['não cabe']);
    const empilhado = { classe: 'luz', x: 6, y: 6, z: 1, dir: 0 }; assert.deepEqual(planos(com('rel_mov', { dx: -1 }), empilhado), ['não cabe'], 'com algo em cima não sai');

    // Variáveis: a frase dá o valor, a condição compara e o texto mostra.
    const pontos = caixa('var_user', { nome: 'pontos' }, 5), ouve = [fala({ texto: 'quero $(n) balas' }), caixa('xtra_text_input_variable', { nome: 'n', variavel: 'var_user' })];
    const guardados = {};
    const acum = (evento, ...pilha) => { itens = [piso, luz, pontos, ...pilha]; const w = mundo(); w.sala.dados.varsHabbo = guardados; return acionar(evento, w); };
    assert.equal(acum({ tipo: 'fala', fala: 'Quero 7 balas' }, ...ouve, caixa('cnd_var_val_match', { variavel: 'var_user', compara: 1, valor: 7 }), troca).efeitos.length, 1);
    assert.equal(guardados.var_user.v, 7);
    const campo = caixa('xtra_text_output_variable', { nome: 'p', variavel: 'var_user', formato: 1 }), nome = caixa('xtra_text_output_username', { nome: 'eu' });
    itens = [pontos, caixa('xtra_var_text_connector', { linhas: '7=sete' }, 5)]; const w = mundo(); w.sala.dados.varsHabbo = guardados;
    assert.equal(preencherTexto('$(eu) tem $(p)', { pilha: [campo, nome], habbo: true, vars: {} }, w), 'Ana tem sete');
    assert.deepEqual([operar(4, 7, 2), operar(4, 7, 0), operar(6, 7, 4), operar(40, 1, 5), operar(5, 10, 40)], [3, 7, 3, 5, 2 ** 31 - 1]);

    // Toda peça roda com a configuração padrão, sem erro.
    let n = 0;
    for (const classe of CLASSES) { n++; roda({ tipo: 'entrada' }, entra, { ...caixa(classe.slice(3)) }, troca); const p = pecaDe(classe); if (p.planeja) planos({ ...caixa(classe.slice(3), { ids: ['luz'], ids2: ['piso'] }) }); }
    assert(n > 130, `${n} peças`);
}
{
    // SWF mínimo com um pixel vermelho meio transparente, o nome dele e a posição.
    const u16 = (...n) => Buffer.concat(n.map(v => { const b = Buffer.alloc(2); b.writeUInt16LE(v); return b; }));
    const bloco = (tipo, d) => { const n = Buffer.alloc(4); n.writeUInt32LE(d.length); return Buffer.concat([u16(tipo << 6 | 63), n, d]); };
    const imagem = Buffer.concat([u16(1), Buffer.from([5]), u16(1, 1), zlib.deflateSync(Buffer.from([128, 128, 0, 0]))]);
    const manifesto = '<manifest><library id="Fx"/><asset name="h_std_fx_0"><param key="offset" value="-13,34"/></asset></manifest>';
    const swf = Buffer.concat([Buffer.from('FWS\0\0\0\0\0'), Buffer.alloc(5), bloco(36, imagem), bloco(87, Buffer.concat([Buffer.alloc(6), Buffer.from(manifesto)])), bloco(76, Buffer.concat([u16(1, 1), Buffer.from('Fx_h_std_fx_0\0')]))]);
    assert.deepEqual(lerEfeito(swf), [{ w: 1, h: 1, rgba: Buffer.from([255, 0, 0, 128]).toString('base64'), x: 13, y: -34 }]);
}
console.log('ok');
