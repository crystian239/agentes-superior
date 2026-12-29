// node teste.mjs
import assert from 'node:assert/strict';
import { quadroGiro } from './publico/motor/motor.js';
import { Sala, PLANTAS, direcaoPara } from './publico/motor/sala.js';
import { quadroDaCamada } from './publico/motor/mobi.js';
import { lerMoveis, lerFigura, arquivoLocal } from './servidor.mjs';

assert.deepEqual(quadroGiro(4, 2, 0), { dir: 2, dx: 0, dy: 0 });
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
    for (let y = 0; y < s.fundo; y++) for (let x = 0; x < s.largura; x++)
        if (s.base(x, y) !== null && (x !== p.porta[0] || y !== p.porta[1])) assert(s.caminho(p.porta, [x, y]).length, `${k}: ${x},${y} alcançável da porta`);
}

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

const [a, b] = lerMoveis('<furnidata><roomitemtypes><furnitype id="1" classname="x*2"><revision>7</revision><name>A &amp; B</name><cansiton>1</cansiton></furnitype></roomitemtypes><wallitemtypes><furnitype id="1" classname="q"><revision>8</revision></furnitype></wallitemtypes></furnidata>');
assert.deepEqual([a.nome, a.senta, a.parede, b.parede, b.nome], ['A & B', 1, 0, 1, 'q']);
const f = lerFigura('<palette id="1"><color id="14" index="0" club="0" selectable="1">F5DA88</color></palette><settype type="hd" paletteid="1"><set id="180" gender="M" selectable="1"><part id="2" type="hd" colorable="1" index="0" colorindex="1"/></set></settype>', '<lib id="corpo" revision="9"><part id="2" type="hd"/></lib>');
assert.equal(f.partes['hd:2'], 'corpo'); assert.equal(f.tipos.hd.conjuntos[0].partes[0].cor, 1);
assert.notEqual(arquivoLocal('roupas/shirt_f_x.nitro', '/1/a').toLowerCase(), arquivoLocal('roupas/shirt_F_x.nitro', '/1/a').toLowerCase());
console.log('ok');
