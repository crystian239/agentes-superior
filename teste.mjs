// node teste.mjs
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { acionar } from './publico/motor/wired.js';
import { quadroGiro, profSentado } from './publico/motor/motor.js';
import { Sala, PLANTAS, SEPARADAS, casasDa, direcaoPara } from './publico/motor/sala.js';
import { quadroDaCamada } from './publico/motor/mobi.js';
import { guardar, tirar } from './publico/motor/inventario.js';
import { acharSalas } from './publico/motor/navegador.js';
import { ehTeleporte, entradaDe, acharPar, formarPares } from './publico/motor/teleporte.js';
import { lerMoveis, lerFigura, lerEfeito, arquivoLocal } from './servidor.mjs';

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
    const piso = { classe: 'tapete', idWired: 'piso' }, luz = { classe: 'luz', idWired: 'luz', x: 8 };
    const caixa = (classe, wired) => ({ classe, x: 2, y: 3, wired });
    const passo = caixa('wf_trg_walks_on_furni', { ids: ['piso'] }), fala = caixa('wf_trg_says_something', { texto: 'Luz' }), tempo = caixa('wf_trg_periodically', {});
    const condicao = caixa('wf_cnd_trggrer_on_frn', { ids: ['piso'] }), efeito = caixa('wf_act_toggle_state', { ids: ['luz'] }), recado = caixa('wf_act_show_message', { texto: 'oi' });
    const itens = [piso, luz, passo, fala, tempo, condicao, efeito, recado];
    const efeitos = (evento, sob = [piso]) => acionar(itens, evento, sob, 'Ana').efeitos;
    assert.deepEqual(efeitos({ entrou: piso }), [efeito, recado]);
    assert.equal(efeitos({ fala: 'acende a LUZ aí' }).length, 2);
    fala.wired.exata = true;
    assert.equal(efeitos({ fala: 'acende a LUZ aí' }).length, 0);
    assert.equal(efeitos({ fala: 'LUZ' }).length, 2);
    assert.equal(efeitos({ fala: 'LUZ' }, []).length, 0);
    assert.equal(efeitos({ saiu: piso }).length, 0);
    // O temporizador não traz ninguém: a condição sobre o Habbo falha e, sem ela, só passa o efeito que não pede um.
    assert.equal(efeitos({ repetir: new Set([tempo]) }).length, 0);
    condicao.x++;
    assert.deepEqual(efeitos({ repetir: new Set([tempo]) }), [efeito]);
    const entra = caixa('wf_trg_enter_room', { quem: 'ana' });
    itens.push(entra);
    assert.deepEqual(acionar(itens, { entrada: true }, [], 'Ana').gatilhos, [entra]);
    assert.equal(acionar(itens, { entrada: true }, [], 'Bia').gatilhos.length, 0);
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
