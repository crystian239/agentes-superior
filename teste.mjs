// node teste.mjs
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import zlib from 'node:zlib';
import { comando } from './docs/hotel/chat.js';
import { CLASSES, GESTOS, acionar, calcularNivel, ehWired, hojeStr, mobisDe, montarPlacar, operar, pecaDe, planejar, preencherTexto, resolverVariavel } from './app-nativo/regras/motor/wired.js';
import { quadroGiro, profSentado, profundidadeMobi, noQuadro, atalhoMobi } from './app-nativo/regras/motor/motor.js';
import { centroDaMao, normalizarDirPose } from './app-nativo/regras/motor/avatar.js';
import { Sala, PLANTAS, SEPARADAS, casasDa, direcaoPara } from './app-nativo/regras/motor/sala.js';
import { validarPlanta, pintarCasa, ajustarAltura, redimensionarMapa, exportarPlanta, importarPlanta, casaEm, MAX_LADO } from './app-nativo/regras/motor/planta.js';
import { ehEsteira, passoEsteiras } from './docs/hotel/motor/esteira.js';
import { ehDado, ehMaquinaOuComida, infoItemMao, itemDeMobi } from './app-nativo/regras/motor/itens-mao.js';
import { SALAS_PUBLICAS } from './app-nativo/regras/publicas.js';
import { arrumarCatalogo } from './app-nativo/regras/motor/loja.js';
import { quadroDaCamada } from './app-nativo/regras/motor/mobi.js';
import { guardar, tirar } from './app-nativo/regras/motor/inventario.js';
import { acharSalas } from './app-nativo/regras/motor/navegador.js';
import { ehTeleporte, entradaDe, acharPar, formarPares } from './app-nativo/regras/motor/teleporte.js';
import { alcanceFala, abafarFala, extrairCorHc, limiteFlood, alternarBloqueio, estaBloqueado, aplicarModeracao, estaSilenciado, estaBanido, removerModeracao, adicionarAmigo, registrarDm, criarGrupo, sairDoGrupo, entrarNoGrupo, criarDenuncia, adicionarNotificacao } from './app-nativo/regras/motor/social.js';
import { precoDe, valorMobiCredito, comprarItem, resgatarCredito, embrulharPresente, desembrulharPresente, criarTroca, adicionarItemTroca, alternarAceiteTroca, confirmarTroca, taxaMercado, tetoPrecoMercado, filtrarOfertas } from './app-nativo/regras/motor/economia.js';
import { criarBot, proximaFalaBot, respostaGarcom, criarMascote, decaimentoPet, acariciarPet, alimentarPet, treinarPet } from './docs/hotel/motor/companheiros.js';
import { nivelJogador, registrarProgresso, obterMissoes, resgatarMissao, entrarEquipePortao, iniciarPartida, pisarBanzai, explodirFreeze, encerrarPartida } from './docs/hotel/motor/jogos.js';
import { respostaNova } from './muse.mjs';
import { lerLinha, limparFala } from './agentes.mjs';
import { atender, chat, wiredVar, salasEstado, salasAcesso, interacao, moderacao, mensagens, amizade, economia, eventosSala, conta, salasRede, presenca, trocaRede, definirBanco, agente, definirMotor, ligarPonte, construcao, obra, definirObra, lerMoveis, lerFigura, lerEfeito, arquivoLocal } from './servidor.mjs';
import { abrirBanco } from './banco.mjs';

// Pedidos ao servidor: quem é a pessoa vem só da sessão.
const pedido = (corpo, token = '') => Object.assign(Readable.from([JSON.stringify(corpo)]), {
    method: 'POST', url: '/x', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
});
const consulta = (url, token = '') => ({ method: 'GET', url, headers: { ...(token && { authorization: `Bearer ${token}` }) } });
async function chamar(fn, req) {
    let status, payload = '';
    await fn(req, { writeHead(s) { status = s; return { end(d) { payload = d ?? ''; } }; } });
    return { status, body: payload ? JSON.parse(payload) : null };
}
// A mesma entrada precisa funcionar no Pages e no Node, sem substituir a sessão do servidor.
for (const [url, dir] of [['/', 'docs'], ['/hotel/index.html', 'docs/hotel']]) {
    const html = fs.readFileSync(path.join(import.meta.dirname, dir, 'index.html'), 'utf8');
    for (const [, src] of html.matchAll(/<script [^>]*src="([^"]+)"/g))
        assert.ok(fs.existsSync(path.join(import.meta.dirname, dir, src)), src);
    await atender(consulta(url), { writeHead(status) {
        assert.equal(status, 200);
        return { end(dados) { assert.equal(String(dados), html.replace('<script src="ponte-mobile.js"></script>', '')); } };
    } });
}
// A réplica do quarto sai de app-nativo/regras, e nada fora dela.
for (const [url, esperado] of [['/espelho', 200], ['/espelho/motor/motor.js', 200], ['/espelho/%2e%2e/%2e%2e/servidor.mjs', 404], ['/espelho/..%5c..%5cbanco.mjs', 404]])
    await atender(consulta(url), { writeHead(status) { assert.equal(status, esperado, url); return { end() {} }; } });
async function cadastrar(usuario) {
    const { body } = await chamar(conta, pedido({ acao: 'registrar', usuario, senha: 'teste123', nome: usuario }));
    return { token: body.token, id: body.conta.id, nome: usuario };
}
// Abre o chat de verdade e guarda o que chega para a pessoa.
async function noChat(pessoa, sala, extra = '') {
    const lista = [], res = new EventEmitter();
    let status;
    res.writeHead = s => { status = s; return res; };
    res.write = linha => lista.push(JSON.parse(linha.slice(6)));
    res.end = () => { res.emit('close'); return res; };
    await chat(consulta(`/chat?sala=${sala}${extra}`, pessoa.token), res);
    return { status, ...lista.shift(), lista, sair: () => res.emit('close') };
}
const salaDe = (pessoa, id, extra = {}) => chamar(salasRede, pedido({ acao: 'salvar', sala: { id, nome: id, planta: 'pequena', moveis: [], ...extra } }, pessoa.token));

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
assert.deepEqual(comando(':pickall'), ['Recolher tudo']);
assert.deepEqual(comando(':RECOLHER'), ['Recolher tudo']);
assert.deepEqual(comando(':recolhertudo'), ['Recolher tudo']);
assert.equal(comando('oi :D'), undefined);
assert.equal(comando(':minha-chave'), undefined, 'uma palavra do WIRED continua sendo fala');
{
    const [ana, bia, dani] = await Promise.all(['ana', 'bia', 'dani'].map(cadastrar));
    const entrar = async (quem, sala = 'lobby') => { const c = await noChat(quem, sala); return { ...c, falas: () => c.lista.filter(m => m.texto) }; };
    assert.equal((await noChat({ token: '' }, 'lobby')).status, 401, 'sem conta ninguém entra no chat');
    const a = await entrar(ana), b = await entrar(bia), c = await entrar(bia), d = await entrar(dani, 'palco');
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
assert.deepEqual([{}, { shiftKey: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }].map(atalhoMobi), [null, 'girar', 'guardar', 'guardar', 'mover']);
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
{
    // Os agentes usam os mesmos móveis no app e no site.
    const cs = fs.readFileSync('app-nativo/EstacaoTrabalho.cs', 'utf8'), js = fs.readFileSync('docs/hotel/ponte-mobile.js', 'utf8');
    const noApp = [...cs.matchAll(/new\("(\w+)", new\("(.+?)", RegexOptions\.Compiled\), ".+?", ".+?", "(\w+)", \[(.+?)\]\)/g)].map(u => [u[1], u[2], u[3], u[4].replaceAll('"', "'")]);
    const noSite = [...js.matchAll(/(\w+): \{ movel: \/(.+?)\/,\s+gesto: '(\w+)', falas: \[(.+?)\] \}/g)].map(u => u.slice(1));
    assert.equal(noApp.length, 8); assert.deepEqual(noSite, noApp);
    assert.equal(fs.readFileSync('docs/hotel/dados/convivencia.md', 'utf8'), fs.readFileSync('app-nativo/regras/convivencia.md', 'utf8'), 'copie regras/convivencia.md para docs/hotel/dados');
}
{
    // Mesa executiva pequena: o computador salvo a 1 desce para o tampo, uma vez só, e o do lado não se mexe.
    const cat = arrumarCatalogo([movel({ classe: 'hc_exe_s_table', nome: '', x: 2, y: 2, empilha: 1 }), movel({ classe: 'pc', nome: '' })]);
    const pcs = [m('hc_exe_s_table', 2, 2), m('pc', 2, 2, 0, 1), m('pc', 3, 3, 0, 1), m('pc', 5, 2, 0, 1)];
    for (let i = 0; i < 2; i++) new Sala({ planta: 'pequena', moveis: pcs }, cat);
    assert.deepEqual(pcs.map(p => +p.z.toFixed(3)), [0, .4, .4, 1]);
    assert.equal(cat.get('hc_exe_s_table').altura, .4);
}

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
    assert(!passa('inexistente_xyz'), 'condição que não existe não libera a pilha');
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
    assert.equal(n, 231, `${n} peças`);

    // Catálogo local: todas as 231 caixas WIRED estão implementadas.
    if (fs.existsSync('cache/dados/moveis.json')) {
        const todas = JSON.parse(fs.readFileSync('cache/dados/moveis.json', 'utf8'));
        const faltando = todas.filter(ehWired).filter(x => !pecaDe(x.classe)).map(x => x.classe);
        assert.deepEqual(faltando, [], 'nenhuma caixa WIRED faltando');
    }

    // Variáveis avançadas: echo, pointer (com proteção a ciclo), reference + var_share, dailytask, time_util, var_import, nível e placar.
    const salaOrigem = { id: 'origem', nome: 'Origem', moveis: [
        { classe: 'wf_var_room', idWired: 'vr', x: 3, y: 3, z: 0, dir: 0, wired: { nome: 'compartilhada' } },
        { classe: 'wf_xtra_var_share', idWired: 'sh', x: 3, y: 3, z: 1, dir: 0, wired: { chave: 'pub', modo: 0 } },
    ], varsSala: { vr: { v: 42, criada: 1, mudou: 1 } } };
    const varRef = caixa('var_reference', { nome: 'ext', sala: 'origem', varNome: 'pub' }, 6);
    const varPtr = caixa('var_pointer', { nome: 'ptr', alvo: 'var_reference' }, 6);
    const varCiclo = { ...caixa('var_pointer', { nome: 'loop', alvo: 'var_ciclo' }, 6), idWired: 'var_ciclo' };
    const varEcho = caixa('var_echo', { nome: 'meuX', origem: 1 }, 6);
    const varDiaria = caixa('var_dailytask', { nome: 'diaria', meta: 3 }, 6);
    const varNum = caixa('var_room', { nome: 'hora' }, 6);
    itens = [piso, luz, varRef, varPtr, varCiclo, varEcho, varDiaria, varNum];
    const mAdv = () => ({ ...mundo(), salas: [salaOrigem], grupos: ['VIP'], emblemas: ['AURORA'], efeitosUsuario: [2], cameraControlada: true, uiAberta: 'menu1', moedas: { creditos: 500 } });
    assert.equal(resolverVariavel('var_pointer', varPtr, { pilha: [], habbo: true, vars: {} }, mAdv(), false).cofres[0].vr.v, 42);
    assert.equal(resolverVariavel('var_pointer', varPtr, { pilha: [], habbo: true, vars: {} }, mAdv(), true).somenteLeitura, true, 'var_share modo 0 é somente leitura');
    assert.equal(resolverVariavel('var_ciclo', varCiclo, { pilha: [], habbo: true, vars: {} }, mAdv(), false).v, null, 'ciclo de ponteiro não trava');
    assert.equal(resolverVariavel('var_echo', varEcho, { pilha: [], habbo: true, vars: {} }, mAdv(), false).ler(), 4);
    assert.deepEqual(calcularNivel(250, { base: 100, crescimento: 0, maxNivel: 10 }), { nivel: 3, xpNoNivel: 50, xpNecessario: 100, progresso: .5 });
    const wSala = mAdv(); wSala.sala.dados.varsSala = { var_room: { v: 99, criada: 1, mudou: 1 } };
    assert.deepEqual(montarPlacar(varNum, { ordem: 0, limite: 3 }, wSala), [{ nome: 'Quarto', valor: 99 }]);
    const vhDiaria = { var_dailytask: { v: 2, criada: 1, mudou: 1, dia: '2020-01-01' } };
    itens = [piso, luz, varDiaria, entra, caixa('cnd_has_var', { variavel: 'var_dailytask' }), troca];
    const wd = mAdv(); wd.sala.dados.varsHabbo = vhDiaria;
    assert.equal(acionar({ tipo: 'entrada' }, wd).efeitos.length, 0, 'dailytask vencida conta como ausente');
    vhDiaria.var_dailytask.dia = hojeStr(wd.agora);
    assert.equal(acionar({ tipo: 'entrada' }, wd).efeitos.length, 1, 'dailytask do dia atual passa');
    itens = [piso, luz, varNum, entra, caixa('xtra_var_time_util', { variavel: 'var_room', parte: 2 }), troca];
    const wt = mAdv(); acionar({ tipo: 'entrada' }, wt);
    assert.equal(wt.sala.dados.varsSala.var_room.v, 10, 'time_util extrai a hora');
    itens = [piso, luz, varNum, entra, caixa('xtra_var_import', { variavel: 'var_room', dados: 'a=77' }), troca];
    const wi = mAdv(); acionar({ tipo: 'entrada' }, wi);
    assert.equal(wi.sala.dados.varsSala.var_room.v, 77, 'var_import grava o valor');

    // Projétil (rotate_to_dir) gira o mobi para a direção do movimento.
    na(6, 6);
    assert.deepEqual(planos(com('rel_mov', { dx: -1 }), caixa('xtra_rotate_to_dir', { deslocamento: 0 })), ['5,6,6']);

    // Novos gatilhos, condições e seletores.
    const passaAdv = (cnd, wired, extra = {}) => {
        itens = [piso, luz, varNum, entra, caixa(`cnd_${cnd}`, wired), troca];
        return acionar({ tipo: 'entrada' }, { ...mAdv(), ...extra }).efeitos.length === 1;
    };
    const bau = { classe: 'luz', idWired: 'bau', x: 2, y: 2, z: 0, dir: 0, bau: { itens: [{ classe: 'chair_plasto', qtd: 3 }] } };
    const passaBau = (cnd, wired) => { itens = [piso, luz, bau, entra, caixa(`cnd_${cnd}`, wired), troca]; return acionar({ tipo: 'entrada' }, mAdv()).efeitos.length === 1; };
    assert(passaBau('chest_has_items', { ids: ['bau'], compara: 1, n: 3 }));
    assert(passaBau('chest_has_item_type', { ids: ['bau'], classe: 'plasto', min: 2 }));
    assert(!passaBau('chest_has_item_type', { ids: ['bau'], classe: 'mesa', min: 1 }));
    itens = [piso, luz, bau, varNum, entra, caixa('xtra_scan_chest_furni_by_type', { ids: ['bau'], classe: 'plasto', variavel: 'var_room' }), troca];
    const ws = mAdv(); acionar({ tipo: 'entrada' }, ws); assert.equal(ws.sala.dados.varsSala.var_room.v, 3);

    eu.handitem = 8; eu.efeitoId = 5;
    assert(passaAdv('has_handitem', { item: 8 })); assert(!passaAdv('not_has_handitem', { item: 8 }));
    eu.handitem = 0;
    assert(!passaAdv('has_handitem', { item: 0 })); assert(passaAdv('not_has_handitem', { item: 0 }));
    assert(passaAdv('wearing_effect', { efeito: 5 })); assert(!passaAdv('not_wearing_fx', { efeito: 5 }));
    assert(passaAdv('user_has_effect', { efeito: 2 })); assert(!passaAdv('not_user_has_effect', { efeito: 2 }));
    assert(passaAdv('wearing_badge', { emblema: 'aurora' })); assert(!passaAdv('not_wearing_b', { emblema: 'aurora' }));
    assert(passaAdv('actor_in_group', { grupo: 'vip' })); assert(!passaAdv('not_in_group', { grupo: 'vip' }));
    assert(passaAdv('cine_camera_controlled', {})); assert(!passaAdv('cine_no_camera_control', {}));
    assert(passaAdv('ui_is_open', { idUi: 'menu1' })); assert(!passaAdv('ui_not_open', { idUi: 'menu1' }));
    eu.efeitoId = 0;

    // Novos gatilhos: bot, cinema, menu, grupo, transação, UI e rede.
    assert.equal(nomes({ tipo: 'bot_usuario', bot: 'Guardia' }, caixa('trg_bot_reached_avtr', { bot: 'guardia' }), troca).length, 1);
    assert.equal(nomes({ tipo: 'bot_mobi', bot: 'Guardia', mobi: piso }, caixa('trg_bot_reached_stf', { ids: ['piso'] }), troca).length, 1);
    assert.equal(nomes({ tipo: 'pular_camera' }, caixa('trg_cine_skip_camera'), troca).length, 1);
    assert.equal(nomes({ tipo: 'menu_contexto', idAcao: 'acao1', rotulo: 'Abrir' }, caixa('trg_click_context_menu', { idAcao: 'acao1' }), troca).length, 1);
    assert.equal(nomes({ tipo: 'grupo', acao: 'entrou', grupo: 'VIP' }, caixa('trg_group_membership', { grupo: 'vip', modo: 1 }), troca).length, 1);
    assert.equal(nomes({ tipo: 'transacao_ok', idTransacao: 't1' }, caixa('trg_transaction_complete', { idTransacao: 't1' }), troca).length, 1);
    assert.equal(nomes({ tipo: 'transacao_falha', idTransacao: 't1' }, caixa('trg_transaction_fail', { idTransacao: 't1' }), troca).length, 1);
    assert.equal(nomes({ tipo: 'ui_fechada', idUi: 'm1' }, caixa('trg_ui_closed', { idUi: 'm1' }), troca).length, 1);
    assert.equal(nomes({ tipo: 'rede_msg', canal: 'geral', mensagem: 'oi mundo' }, caixa('trg_receive_message', { canal: 'geral', mensagem: 'mundo' }), troca).length, 1);
    itens = [piso, luz, varNum, caixa('trg_ui_input', { idUi: 'm1', variavel: 'var_room' }), troca];
    const wu = mAdv(); acionar({ tipo: 'ui_entrada', idUi: 'm1', resposta: '15' }, wu);
    assert.equal(wu.sala.dados.varsSala.var_room.v, 15, 'ui_input grava resposta numérica na variável');
    itens = [piso, luz, varNum, caixa('trg_receive_dataframe', { canal: 'dados', chave: 'pts', variavel: 'var_room' }), troca];
    const wdf = mAdv(); acionar({ tipo: 'rede_df', canal: 'dados', dados: { pts: 88 } }, wdf);
    assert.equal(wdf.sala.dados.varsSala.var_room.v, 88, 'receive_dataframe grava valor na variável');

    // Seletores de grupo e item de mão.
    eu.handitem = 19;
    itens = [piso, luz, entra, caixa('slc_users_group', { grupo: 'vip' }), caixa('act_show_message', { texto: 'ok', fonteHabbo: 'seletor' })];
    assert.equal(acionar({ tipo: 'entrada' }, mAdv()).efeitos.length, 1);
    itens = [piso, luz, entra, caixa('slc_users_handitem', { item: 19 }), caixa('act_show_message', { texto: 'ok', fonteHabbo: 'seletor' })];
    assert.equal(acionar({ tipo: 'entrada' }, mAdv()).efeitos.length, 1);
    eu.handitem = 0;

    // Múltiplos usuários: seleção em lista, filtros, placar, texto múltiplo e colisão.
    {
        const bot1 = { nome: 'Guarda', tipo: 'bot', casa: [2, 2], dir: 0, equipe: 2, grupos: ['Staff'], handitem: 8, vars: { vu: { v: 10, criada: 2, mudou: 2 } } };
        const pet1 = { nome: 'Rex', tipo: 'pet', casa: [3, 3], dir: 0, equipe: 0, grupos: [], handitem: 0, vars: { vu: { v: 30, criada: 3, mudou: 3 } } };
        const bia = { nome: 'Bia', casa: [6, 6], dir: 0, equipe: 1, grupos: ['VIP'], handitem: 19, vars: { vu: { v: 50, criada: 1, mudou: 1 } } };
        const vu = { ...caixa('var_user', { nome: 'pts' }, 6), idWired: 'vu' };
        const wMulti = extra => {
            const w = mAdv();
            w.usuarios = [eu, bot1, pet1, bia];
            w.pessoas = 4;
            w.sala.dados.varsHabbo = { vu: { v: 20, criada: 4, mudou: 4 } };
            return { ...w, ...extra };
        };
        const selUsuarios = (...pilha) => {
            itens = [piso, luz, vu, entra, ...pilha, caixa('act_show_message', { texto: 'ok', fonteHabbo: 'seletor' })];
            return acionar({ tipo: 'entrada' }, wMulti()).efeitos[0]?.ctx.usuarios ?? [];
        };
        assert.deepEqual(selUsuarios(caixa('slc_users_bytype', { tipo: 1 })).map(u => u.nome ?? 'Ana'), ['Ana', 'Bia']);
        assert.deepEqual(selUsuarios(caixa('slc_users_bytype', { tipo: 2 })).map(u => u.nome), ['Rex']);
        assert.deepEqual(selUsuarios(caixa('slc_users_bytype', { tipo: 4 })).map(u => u.nome), ['Guarda']);
        assert.deepEqual(selUsuarios(caixa('slc_users_area', { area: [2, 2, 3, 3] })).map(u => u.nome), ['Guarda', 'Rex']);
        assert.deepEqual(selUsuarios(caixa('slc_users_byname', { texto: 'bia\nrex' })).map(u => u.nome), ['Rex', 'Bia']);
        assert.deepEqual(selUsuarios(caixa('slc_users_team', { equipe: 2 })).map(u => u.nome), ['Guarda']);
        assert.deepEqual(selUsuarios(caixa('slc_users_group', { grupo: 'staff' })).map(u => u.nome), ['Guarda']);
        assert.deepEqual(selUsuarios(caixa('slc_users_handitem', { item: 19 })).map(u => u.nome), ['Bia']);
        assert.deepEqual(selUsuarios(caixa('slc_users_bytype', { tipo: 1 }), caixa('xtra_filter_users', { n: 1 })).length, 1);
        assert.deepEqual(selUsuarios(caixa('slc_users_with_var', { variavel: 'vu' }), caixa('xtra_filter_users_by_var', { variavel: 'vu', ordem: 0, n: 2 })).map(u => u.nome ?? 'Ana'), ['Bia', 'Rex']);
        itens = [piso, luz, vu, entra, caixa('slc_users_bytype', { tipo: 1 }), caixa('cnd_slc_quantity', { de: 1, compara: 1, n: 2 }), troca];
        assert.equal(acionar({ tipo: 'entrada' }, wMulti()).efeitos.length, 1, 'slc_quantity conta múltiplos usuários');
        const campoNomes = caixa('xtra_text_output_username', { nome: 'quem', tipo: 1, separador: ' + ', fonteHabbo: 'seletor' });
        assert.equal(preencherTexto('$(quem)', { pilha: [campoNomes], usuarios: [bia, bot1], vars: {} }, wMulti()), 'Bia + Guarda');
        assert.deepEqual(montarPlacar(vu, { ordem: 0, limite: 3 }, wMulti()).map(l => l.nome), ['Bia', 'Rex', 'Ana']);
        // Outro usuário pisando no mobi é detectado por furnis_hv_avtrs.
        itens = [piso, luz, vu, entra, caixa('cnd_furnis_hv_avtrs', { ids: ['luz'], todos: 1 }), troca];
        assert.equal(acionar({ tipo: 'entrada' }, wMulti()).efeitos.length, 1, 'Bia está em cima da luz');
        // perseguir detecta colisão com outro usuário adjacente.
        na(6, 5);
        itens = [piso, luz, com('chase')];
        const col = [...planejar(com('chase'), { pilha: [com('chase')], habbo: true, vars: {} }, wMulti())];
        assert.equal(col[0].bate, true); assert.equal(col[0].usuario, bia);
    }

    // Endpoint /wired-var do servidor.
    {
        const { token } = await cadastrar('fios'), ler = () => chamar(wiredVar, consulta('/wired-var?chave=teste1')), gravar = (corpo, quem = token) => chamar(wiredVar, pedido(corpo, quem));
        assert.equal((await gravar({ chave: 'teste1', valor: 9 }, '')).status, 401);
        assert.deepEqual(await ler(), { status: 200, body: { chave: 'teste1', valor: 0 } });
        assert.deepEqual(await gravar({ chave: 'teste1', valor: 123 }), { status: 200, body: { chave: 'teste1', valor: 123 } });
        assert.deepEqual(await ler(), { status: 200, body: { chave: 'teste1', valor: 123 } });
        assert.equal((await gravar({ chave: 'ruim!', valor: 1 })).status, 400);
        assert.equal((await gravar({ chave: 'teste1', valor: 'nao' })).status, 400);
    }

    // Editor de planta (:floor)
    {
        assert.deepEqual(comando(':floor'), ['Planta']);
        assert.deepEqual(comando(':pickall'), ['Recolher tudo']);
        const base = { porta: [0, 1], mapa: ['x000', '0000', 'x000'] };
        assert.equal(validarPlanta(base).ok, true);
        assert.equal(validarPlanta(base).casas, 9);
        assert.equal(validarPlanta({ porta: [0, 0], mapa: ['x0'] }).ok, false, 'porta em casa vazia falha');
        assert.equal(validarPlanta({ porta: [0, 0], mapa: Array(MAX_LADO + 1).fill('0') }).ok, false);
        const m1 = pintarCasa(base.mapa, 2, 1, '3');
        assert.equal(m1[1][2], '3');
        const m2 = ajustarAltura(m1, 2, 1, 1);
        assert.equal(m2[1][2], '4');
        const m3 = redimensionarMapa(m2, 6, 4);
        assert.equal(m3.length, 4); assert.equal(m3[0].length, 6);
        const exp = exportarPlanta({ porta: [0, 1], mapa: m3 });
        const imp = importarPlanta(exp, [0, 1]);
        assert.equal(imp.mapa[1][2], '4');
        assert.equal(casasDa(imp), 21);
        // Clique na planta em 3D: o topo e a lateral do bloco alto são dele, e a casa vazia responde no chão
        const torre = new Sala({ planta: { porta: [0, 1], mapa: ['x00', '050', '000'] }, moveis: [] }, catalogo);
        assert.deepEqual([[0, -128], [0, -20], [0, 64], [64, 32], [0, -160]].map(p => casaEm(torre, ...p)), [[1, 1], [1, 1], [2, 2], [2, 0], null]);
        assert.deepEqual(casaEm(new Sala({ planta: { porta: [0, 1], mapa: ['x0', '00'] }, moveis: [] }, catalogo), 0, 0), [0, 0]);
    }

    // Esteiras (rollers)
    {
        const catE = new Map([
            ['esteira', movel({ cat: 'roller', pisa: 1, empilha: 1, altura: .45 })],
            ['caixa', movel({ altura: 1 })],
        ]);
        assert.equal(ehEsteira(catE.get('esteira')), true);
        const r1 = { classe: 'esteira', x: 2, y: 2, z: 0, dir: 2 };
        const r2 = { classe: 'esteira', x: 3, y: 2, z: 0, dir: 2 };
        const cx = { classe: 'caixa', x: 2, y: 2, z: .45, dir: 0 };
        const sE = new Sala({ planta: 'pequena', moveis: [r1, r2, cx] }, catE);
        const av = { casa: [3, 2], caminho: [], de: null };
        const res = passoEsteiras(sE, [av], () => false);
        assert.equal(res.moveis.length, 0, 'avatar no destino bloqueia caixa');
        const sE2 = new Sala({ planta: 'pequena', moveis: [r1, r2, cx] }, catE);
        const res2 = passoEsteiras(sE2, [], () => false);
        assert.equal(res2.moveis.length, 1);
        assert.deepEqual([cx.x, cx.y], [3, 2]);
        const av2 = { casa: [2, 2], caminho: [], de: null };
        const res3 = passoEsteiras(new Sala({ planta: 'pequena', moveis: [r1, r2] }, catE), [av2], () => false);
        assert.equal(res3.avatares.length, 1);
        assert.deepEqual(res3.avatares[0].para, [3, 2]);
    }

    // Itens de mão, máquinas, comidas, dados e poses normalizadas
    {
        assert.equal(ehDado({ cat: 'fortuna', classe: 'edice' }), true);
        assert.equal(ehMaquinaOuComida({ cat: 'vending_machine', classe: 'bar_polyfon' }), true);
        assert.equal(ehMaquinaOuComida({ cat: 'food', classe: 'habbocake' }), true);
        assert.equal(itemDeMobi({ classe: 'samovar', nome: 'Samovar' }), 1);
        assert.equal(itemDeMobi({ classe: 'habbocake', nome: 'Bolo' }), 29);
        assert.equal(infoItemMao(27).tipo, 'flor');
        assert.deepEqual(normalizarDirPose('lay', 4), { dBase: 2, espelho: true });
        assert.deepEqual(normalizarDirPose('sit', 3), { dBase: 2, espelho: false });
        assert.deepEqual(normalizarDirPose('sit', 6), { dBase: 0, espelho: true });
        assert.deepEqual(normalizarDirPose('std', 5), { dBase: 1, espelho: true });
    }

    // Espaços públicos válidos no catálogo
    if (fs.existsSync('cache/dados/moveis.json')) {
        const todas = new Map(JSON.parse(fs.readFileSync('cache/dados/moveis.json', 'utf8')).map(x => [x.classe, x]));
        for (const pub of SALAS_PUBLICAS) {
            assert(PLANTAS[pub.planta], `planta pública ${pub.id}`);
            for (const [cls] of pub.itens) assert(todas.has(cls), `móvel público faltando: ${cls}`);
        }
    }

    // Servidor: salasEstado, salasAcesso (senha, lotação, campainha) e interacao
    {
        const [d1, v1] = await Promise.all(['dono1', 'visita1'].map(cadastrar));
        const entrar = (sala, quem, senha) => chamar(salasAcesso, pedido({ acao: 'entrar', sala, senha, donoId: d1.id }, quem.token));
        await salaDe(d1, 's-priv', { acesso: 'senha', senha: '123', maxPessoas: 5 });
        assert.equal((await entrar('s-priv', { token: '' })).status, 401);
        assert.equal((await entrar('s-priv', v1, 'err')).status, 403, 'mandar o id do dono não abre a sala');
        assert.equal((await noChat(v1, 's-priv')).status, 403, 'sem a senha não ouve a sala');
        assert.equal((await chamar(salasRede, consulta('/salas?id=s-priv', v1.token))).status, 403);
        assert.equal((await entrar('s-priv', v1, '123')).status, 200);
        const aberta = await chamar(salasRede, consulta('/salas?id=s-priv', v1.token));
        assert.equal(aberta.status, 200); assert(!('senha' in aberta.body.sala), 'a senha não sai do servidor para visitantes');
        assert.equal((await entrar('s-priv', d1)).status, 200);
        assert(!JSON.stringify((await chamar(salasRede, consulta('/salas', v1.token))).body).includes('"senha":'), 'a lista não expõe senha');

        // Campainha + interação ao vivo via SSE
        await salaDe(d1, 's-camp', { acesso: 'campainha' });
        assert.equal((await entrar('s-camp', v1)).body.erro, 'ausente', 'sem o dono ninguém abre');
        const dono = await noChat(d1, 's-camp'), toque = await entrar('s-camp', v1);
        assert.equal(toque.status, 202);
        assert(dono.lista.some(e => e.campainha?.id === toque.body.campainha && e.campainha.nome === 'visita1'), 'dono recebeu campainha');
        const responder = quem => chamar(salasAcesso, pedido({ acao: 'campainha_responder', id: toque.body.campainha, aceitar: true }, quem.token));
        assert.equal((await responder(v1)).status, 403, 'quem tocou não se atende');
        assert.equal((await responder(d1)).status, 204);
        assert.equal((await chamar(salasAcesso, consulta(`/salas-acesso?campainha=${toque.body.campainha}`))).body.status, 'aceito');
        const vis = await noChat(v1, 's-camp');
        assert.equal(vis.status, 200);
        assert.equal((await chamar(salasEstado, consulta('/salas-estado'))).body.lotacao['s-camp'], 2);
        assert.equal((await chamar(interacao, pedido({ chave: dono.chave, tipo: 'passar_item', para: vis.id, item: 8 }))).status, 204);
        assert(vis.lista.some(e => e.interacao?.tipo === 'passar_item' && e.interacao.item === 8));
        dono.sair(); vis.sair();
    }

    // Regras puras: social/chat/moderação, economia, bots/mascotes e jogos/progressão
    {
        // Social & Chat
        assert.deepEqual(alcanceFala('falar', [0, 0], [5, 5], 10), { visivel: true, distante: false, dist: 5 });
        assert.deepEqual(alcanceFala('falar', [0, 0], [12, 0], 10), { visivel: true, distante: true, dist: 12 });
        assert.equal(alcanceFala('falar', [0, 0], [20, 0], 10).visivel, false);
        assert.equal(alcanceFala('gritar', [0, 0], [30, 30], 5).visivel, true);
        assert(abafarFala('abcdefghij').endsWith('...'));
        assert.equal(extrairCorHc('@red@ oi', true).cor, '#b52a40');
        assert.equal(extrairCorHc('@red@ oi', false).cor, null);
        assert.equal(limiteFlood('alta').maxMensagens, 3);
        const blq = alternarBloqueio([], 'Troll');
        assert(estaBloqueado(blq.lista, 'troll'));
        const mod = {};
        aplicarModeracao(mod, 'silenciados', 'Bia', 5, 1000);
        assert(estaSilenciado(mod, 'bia', 2000));
        assert(!estaSilenciado(mod, 'bia', 1000 + 6 * 60000));
        aplicarModeracao(mod, 'banidos', 'Leo', 0, 1000);
        assert(estaBanido(mod, 'Leo', 99999999));
        removerModeracao(mod, 'banidos', 'leo');
        assert(!estaBanido(mod, 'leo', 2000));
        const stSoc = { nome: 'Ana', grupos: [] };
        assert(adicionarAmigo(stSoc, { nome: 'Bia' }));
        registrarDm(stSoc, 'Bia', { de: 'Ana', texto: 'Oi!' });
        assert.equal(stSoc.mensagensPrivadas.bia.length, 1);
        const grp = criarGrupo(stSoc, { nome: 'Polícia', criador: 'Ana' });
        assert(stSoc.grupos.includes('Polícia'));
        sairDoGrupo(stSoc, grp.id, 'Ana');
        assert(!stSoc.grupos.includes('Polícia'));
        entrarNoGrupo(stSoc, grp.id, 'Ana');
        assert(stSoc.grupos.includes('Polícia'));
        assert.equal(criarDenuncia({ alvo: 'X', motivo: 'spam' }).status, 'recebida');
        adicionarNotificacao(stSoc, { texto: 'olá' });
        assert.equal(stSoc.notificacoes.length, 1);

        // Economia
        assert.equal(valorMobiCredito('CF_50_goldbar'), 50);
        assert.equal(precoDe({ classe: 'CF_20_moneybag' }).valor, 20);
        const cart = { creditos: 100, duckets: 100, diamantes: 10, bcUsados: 0, bcLimite: 5 };
        const comp = comprarItem(cart, { classe: 'rare_dragonlamp', cat: 'lighting', linha: 'rare' }, 2);
        assert(comp.ok); assert.equal(comp.cashback, 0); assert.equal(cart.creditos, 100);
        assert.equal(comprarItem(cart, { classe: 'x' }, 6, { usarBc: true }).ok, false, 'respeita limite BC');
        assert.equal(resgatarCredito(cart, 'CF_10_coin_gold').valor, 10); assert.equal(cart.creditos, 110);
        const pres = embrulharPresente('throne', 'Ana', 'Bia', 'Feliz dia!');
        assert.equal(desembrulharPresente(pres).item, 'throne');
        const tr = criarTroca('Ana', 'Bia');
        adicionarItemTroca(tr, 'a', 'chair_plasto'); alternarAceiteTroca(tr, 'a'); alternarAceiteTroca(tr, 'b');
        confirmarTroca(tr, 'a'); confirmarTroca(tr, 'b'); assert(tr.concluida);
        assert.equal(taxaMercado(100), 1); assert.equal(tetoPrecoMercado(5), 100);
        assert.equal(filtrarOfertas([{ nome: 'B', preco: 20 }, { nome: 'A', preco: 5 }], { ordem: 'barato' })[0].nome, 'A');

        // Bots e mascotes
        const bot = criarBot({ nome: 'Beto', funcao: 'garcom', falas: ['Oi', 'Tudo bem?'] });
        assert.deepEqual([proximaFalaBot(bot), proximaFalaBot(bot), proximaFalaBot(bot)], ['Oi', 'Tudo bem?', 'Oi']);
        assert.equal(respostaGarcom('quero um café por favor').itemId, 8);
        const pet = criarMascote({ nome: 'Rex', especie: 'cachorro' });
        decaimentoPet(pet, 10); assert(pet.fome < 85);
        assert(acariciarPet(pet).ok && acariciarPet(pet).ok && acariciarPet(pet).ok);
        assert.equal(acariciarPet(pet).ok, false, 'limite de 3 carinhos por dia');
        alimentarPet(pet, 30);
        assert(treinarPet(pet, 'Rex sentar').ok);
        assert.equal(treinarPet(pet, 'Rex fingir').motivo, 'nivel');

        // Jogos e progressão
        assert.equal(nivelJogador(250).nivel, 3);
        const stJ = { xp: 0, moedas: { creditos: 0, duckets: 0, diamantes: 0 } };
        assert.equal(registrarProgresso(stJ, 'fotografo', 1).length, 1);
        assert(stJ.emblemasDesbloqueados.includes('FOTO'));
        const mis = obterMissoes(stJ).find(m => m.id === 'd-foto');
        assert.equal(mis.atual, 1);
        assert(resgatarMissao(stJ, 'd-foto').ok);
        assert.equal(entrarEquipePortao('bb_gate_b'), 3);
        const part = iniciarPartida('banzai', 60);
        const patch = { classe: 'bb_patch1', estado: 0 };
        pisarBanzai(patch, 3, part.placar); pisarBanzai(patch, 3, part.placar); pisarBanzai(patch, 3, part.placar);
        assert.equal(part.placar[3], 4);
        assert.equal(pisarBanzai(patch, 1, part.placar).mudou, false, 'piso travado nível 3 não muda');
        const box = { classe: 'es_box', x: 3, y: 2, estado: 0 };
        const exp = explodirFreeze([2, 2], [box], [{ casa: [4, 2] }], 1, part.placar);
        assert.equal(exp.quebrados.length, 1); assert.equal(exp.atingidos.length, 1);
        assert.equal(encerrarPartida(part).vencedor, 3);
    }

    // Servidor: moderação (silenciar/banir/denúncia), mensagens fora do quarto, amizade, economia e eventos
    {
        const [silvio, vera, zeca] = await Promise.all(['silvio', 'vera', 'zeca'].map(cadastrar));
        await salaDe(zeca, 's-mod');
        const moderar = (quem, acao, alvo, minutos) => chamar(moderacao, pedido({ acao, sala: 's-mod', alvo, minutos, donoId: zeca.id }, quem.token));
        const u1 = await noChat(silvio, 's-mod'), u2 = await noChat(vera, 's-outra');
        const falar = texto => chamar(chat, pedido({ chave: u1.chave, modo: 'falar', texto }));
        assert.equal((await moderar({ token: '' }, 'banir', 'silvio')).status, 401);
        assert.equal((await moderar(vera, 'banir', 'silvio')).status, 403, 'só o dono modera');
        assert.equal((await moderar(zeca, 'silenciar', 'Silvio', 5)).status, 204);
        assert.equal((await falar('oi')).status, 403, 'silenciado bloqueado no chat');
        await chamar(conta, pedido({ acao: 'salvar', estado: { nome: 'Outro' } }, silvio.token));
        assert.equal((await falar('oi')).status, 403, 'trocar de nome não tira o silêncio');
        assert.equal((await moderar(zeca, 'dessilenciar', 'Outro')).status, 204);
        assert.equal((await falar('voltou')).status, 204);
        // Convidados: entram sem senha, arrumam e falam com os agentes só enquanto o dono deixa.
        {
            const rute = await cadastrar('rute');
            const convidar = (quem, mais) => chamar(moderacao, pedido({ acao: 'convidar', sala: 's-mod', alvo: 'rute', ...mais }, quem.token));
            const entrar = () => chamar(salasAcesso, pedido({ acao: 'entrar', sala: 's-mod' }, rute.token));
            const listada = async quem => (await chamar(salasRede, consulta('/salas', quem.token))).body.salas.some(s => s.id === 's-mod');
            await salaDe(zeca, 's-mod', { acesso: 'invisivel', moveis: [{ id: 'mv-c', idMobi: 'mv-c', classe: 'throne', x: 2, y: 2, z: 0, dir: 0, estado: 0 }] });
            assert.equal((await entrar()).status, 403);
            assert.equal((await convidar(rute, { pode: ['entrar'] })).status, 403, 'ninguém se convida');
            assert.equal((await convidar(zeca, { pode: ['tudo'] })).status, 400);
            assert.equal((await convidar(zeca, { pode: ['entrar'] })).status, 204);
            assert.equal((await entrar()).status, 200);
            assert(await listada(rute) && !await listada(silvio), 'a sala invisível só aparece para quem foi convidado');
            const r = await noChat(rute, 's-mod'), d = await noChat(zeca, 's-mod');
            const mexer = (op, mais) => chamar(salasRede, pedido({ acao: 'movel', chave: r.chave, op, movelId: 'mv-c', ...mais }, rute.token));
            assert.equal((await mexer('girar', { dir: 2 })).status, 403);
            assert.equal((await convidar(zeca, { pode: ['entrar', 'arrumar', 'agentes'], dias: 1 })).status, 204);
            assert(r.lista.some(e => e.moderacao?.pode?.includes('arrumar')), 'o convidado sabe na hora');
            assert.equal((await mexer('girar', { dir: 2 })).status, 200);
            assert.equal((await mexer('guardar', {})).status, 403, 'arrumar não é levar embora');
            assert.equal((await chamar(chat, pedido({ chave: r.chave, modo: 'falar', texto: '@Ana oi' }))).status, 204);
            assert.deepEqual(d.lista.findLast(e => e.texto === '@Ana oi').convidado, ['entrar', 'arrumar', 'agentes']);
            assert.equal((await chamar(chat, pedido({ chave: r.chave, agente: 'Ana', texto: 'fingindo' }))).status, 403, 'só o dono fala pelos agentes');
            assert.equal((await chamar(chat, pedido({ chave: d.chave, agente: 'Ana', texto: 'Oi, Rute' }))).status, 204);
            assert(r.lista.some(e => e.agente && e.nome === 'Ana'));
            const { convidadoPode, fechar } = abrirBanco(':memory:'), lista = expira => ({ convidados: { r: { pode: ['entrar'], expira } } });
            assert(convidadoPode(lista(0), 'r', 'entrar') && !convidadoPode(lista(1), 'r', 'entrar') && !convidadoPode(lista(0), 'r', 'arrumar'), 'o prazo e a permissão valem');
            fechar();
            assert.equal((await chamar(moderacao, pedido({ acao: 'desconvidar', sala: 's-mod', alvo: 'rute' }, zeca.token))).status, 204);
            assert.equal((await entrar()).status, 403, 'sem convite, a porta fecha');
            await salaDe(zeca, 's-mod'); r.sair(); d.sair();
        }
        assert.equal((await moderar(zeca, 'banir', 'Vera', 0)).status, 204);
        assert.equal((await chamar(salasAcesso, pedido({ acao: 'entrar', sala: 's-mod' }, vera.token))).status, 403, 'banido não entra');
        assert.equal((await noChat(vera, 's-mod')).status, 403, 'banido não ouve o chat');
        assert.equal((await moderar(zeca, 'banir', 'ninguém')).status, 404);
        assert.equal((await moderar(silvio, 'denunciar', 'Vera')).status, 201);
        assert.equal((await chamar(mensagens, pedido({ de: 'zeca', para: 'Vera', texto: 'dm fora' }, silvio.token))).body.entregue, 1);
        assert(u2.lista.some(e => e.dm?.texto === 'dm fora' && e.dm.de === 'Outro'), 'o remetente é o da sessão');
        assert.equal((await chamar(amizade, pedido({ acao: 'pedir', de: 'zeca', para: 'Vera' }, silvio.token))).body.entregue, 1);
        assert(u2.lista.some(e => e.amizade?.de === 'Outro'));
        u1.sair(); u2.sair();

        // Amigos: o que chega para quem está fora fica guardado, e só amizade dos dois lados mostra onde a pessoa está.
        const ana = await cadastrar('ami_ana'), leo = await cadastrar('ami_leo');
        const { times } = await import('./servidor.mjs');
        const rodada = (quem,dados) => chamar(times,dados ? pedido(dados,quem.token) : consulta('/times',quem.token));
        const convite = { acao:'convidar',para:leo.nome,nomes:['A'],pauta:'Ideias' };
        assert.equal((await rodada(ana,convite)).status,409);
        const amigo = (quem, acao, para) => chamar(amizade, pedido({ acao, para }, quem.token));
        const social = async quem => (await chamar(amizade, consulta('/amizade', quem.token))).body;
        const recado = (quem, para, texto) => chamar(mensagens, pedido({ para, texto }, quem.token));
        assert.equal((await amigo(ana, 'aceitar', leo.nome)).status, 409, 'ninguém se enfia na lista de quem não pediu');
        assert.equal((await amigo(ana, 'pedir', leo.nome)).body.entregue, 0);
        assert.deepEqual((await social(ana)).enviados, [leo.nome]);
        assert.deepEqual((await chamar(amizade, consulta('/amizade?busca=AMI_L', ana.token))).body.achados.map(a => a.nome), [leo.nome]);
        assert.equal((await recado(ana, leo.nome, 'oi')).body.entregue, 0);
        const doLeo = await social(leo);
        assert.deepEqual([doLeo.pedidos, doLeo.conversas.ami_ana[0].texto, doLeo.novos.ami_ana], [[ana.nome], 'oi', 1]);
        assert.equal((await amigo(leo, 'aceitar', ana.nome)).status, 200);
        {
            const {id} = (await rodada(ana,convite)).body;
            assert.ok(id);
            assert.equal((await rodada(leo)).body.id,id);
            const aceitar = {acao:'aceitar',id,nomes:['B']};
            const falar = {acao:'falar',id,turno:0,texto:'proposta'};
            assert.equal((await rodada(ana,aceitar)).status,409);
            assert.equal((await rodada(ana,falar)).status,409);
            assert.equal((await rodada(leo,aceitar)).body.total,3);
            assert.equal((await rodada(leo,falar)).status,409);
            assert.equal((await rodada(ana,falar)).status,200);
            assert.equal((await rodada(ana,falar)).status,409);
            assert.equal((await rodada(leo,{...falar,turno:1})).status,200);
            assert.equal((await rodada(ana,{...falar,turno:2})).body.fim,'Concluída');
            assert.deepEqual((await rodada(leo)).body.falas.map(f=>f.nome),['A','B','A']);
            const novo = (await rodada(ana,convite)).body.id;
            assert.equal((await rodada(leo,{acao:'sair',id:novo})).body.fim,'Convite recusado');
            assert.equal((await rodada(leo,{...aceitar,id:novo})).status,409);
        }
        await salaDe(ana, 's-ami');
        const aqui = await noChat(ana, 's-ami', '&app=1');
        assert.deepEqual((await social(leo)).amigos.map(a => [a.nome, a.online, a.sala]), [[ana.nome, true, 's-ami']]);
        assert.equal((await recado(leo, ana.nome, 'olá')).body.entregue, 1, 'o app nativo recebe');
        assert.equal((await amigo(leo, 'lido', ana.nome)).status, 204);
        assert.deepEqual((await social(leo)).novos, {});
        assert.equal((await amigo(leo, 'remover', ana.nome)).status, 204);
        assert.deepEqual((await social(ana)).amigos.map(a => a.online), [false]);
        aqui.sair();

        // Economia no servidor
        const eco = (quem, corpo) => chamar(economia, pedido(corpo, quem.token));
        assert.equal((await eco({ token: '' }, { acao: 'comprar', donoId: silvio.id, classe: 'throne' })).status, 401, 'o id de outra pessoa não paga a compra');
        assert.equal((await eco(silvio, { acao: 'sincronizar' })).body.carteira.creditos, 2500);
        assert.equal((await eco(silvio, { acao: 'assinar_clube', tipo: 'hc' })).status, 200);
        assert.equal((await eco(silvio, { acao: 'comprar', classe: 'chair_plasto', cat: 'chair', qtd: 10 })).body.cashback, 0);
        for (const item of [{ classe: 'tapete', cat: 'rug' }, { classe: 'joia', linha: 'diamond' }]) {
            const compra = await eco(silvio, { acao: 'comprar', ...item, qtd: 100, entregar: true });
            assert.equal(compra.status, 200);
            assert.equal(compra.body.inventario[item.classe].n, 100);
            const { ilimitada, creditos, duckets, diamantes } = compra.body.carteira;
            assert.deepEqual([ilimitada, creditos, duckets, diamantes], [true, 2500, 1500, 200]);
        }
        const an = await eco(silvio, { acao: 'anunciar', classe: 'chair_plasto', nome: 'Cadeira', preco: 10 });
        assert.equal(an.status, 201);
        assert.equal((await eco(vera, { acao: 'comprar_mercado', id: an.body.oferta.id })).status, 200);
        const antes = (await eco(vera, { acao: 'sincronizar' })).body.carteira.creditos;
        assert.equal((await eco(vera, { acao: 'troca_concluir', creditosA: 0, creditosB: 1e6 })).body.carteira.creditos, antes, 'troca simulada não cria créditos');
        assert.equal((await eco(vera, { acao: 'presentear', para: 'zeca', classe: 'throne' })).status, 404, 'presente só para quem está no hotel');
        const soNoApp = await noChat(zeca, 'sala-app', '&app=1');
        assert.equal((await eco(vera, { acao: 'presentear', para: 'zeca', classe: 'throne' })).status, 404, 'o app nativo ainda não guarda presentes');

        // App nativo: o servidor tira do inventário e põe na sala de uma vez, e avisa a versão web aberta em outra sala
        await salaDe(zeca, 'sala-app');
        const naWeb = await noChat(zeca, 's-mod'), mexer = (quem, op, extra) => chamar(salasRede, pedido({ acao: 'movel', chave: soNoApp.chave, op, inventario: true, ...extra }, quem.token));
        const teles = (await eco(zeca, { acao: 'comprar', classe: 'tele', cat: 'teleport', entregar: true })).body;
        assert.deepEqual([teles.inventario.tele.n, new Set(teles.inventario.tele.pares).size], [2, 1], 'teleporte vem em par');
        await eco(zeca, { acao: 'comprar', classe: 'throne', cat: 'chair', entregar: true });
        const posto = (await mexer(zeca, 'colocar', { movel: { classe: 'throne', x: 1, y: 1, z: 0, dir: 2, estado: 0 } })).body;
        assert.equal(posto.inventario.throne, undefined);
        assert.equal((await mexer(zeca, 'colocar', { movel: { classe: 'throne', x: 2, y: 1, z: 0, dir: 2 } })).status, 409, 'não coloca o que não tem');
        assert.equal(naWeb.lista.at(-1).contaMudou.sala.moveis[0].idMobi, posto.movel.idMobi);
        await mexer(zeca, 'colocar', { movel: { classe: 'tele', x: 3, y: 1, z: 0, dir: 2 } });
        assert.equal((await mexer(zeca, 'guardar', { movelId: posto.movel.idMobi })).body.inventario.throne.n, 1);
        assert.equal((await mexer(zeca, 'guardar', { movelId: posto.movel.idMobi })).status, 409, 'não guarda duas vezes');
        assert.equal((await mexer(zeca, 'recolher_tudo')).body.inventario.tele.pares.length, 2, 'o teleporte volta com o número do par');
        const visita = await noChat(vera, 'sala-app');
        assert.equal((await chamar(salasRede, pedido({ acao: 'movel', chave: visita.chave, op: 'recolher_tudo', inventario: true }, vera.token))).status, 403);
        visita.sair(); naWeb.sair(); soNoApp.sair();

        // Mercado no app nativo: anunciar tira, cancelar devolve e comprar entrega; o site continua mexendo no dele
        const inv = async quem => (await eco(quem, { acao: 'inventario' })).body.inventario;
        const tronos = async quem => (await inv(quem)).throne?.n ?? 0;
        await eco(leo, { acao: 'comprar', classe: 'throne', cat: 'chair', entregar: true });
        const semTer = await eco(vera, { acao: 'anunciar', classe: 'throne', preco: 5, entregar: true });
        assert.equal(semTer.status, 409);
        assert.equal((await eco(vera, { acao: 'anunciar', classe: 'constructor', preco: 5, entregar: true })).status, 409);
        const posta = await eco(leo, { acao: 'anunciar', classe: 'throne', preco: 5, entregar: true });
        assert.deepEqual([posta.status, posta.body.inventario.throne], [201, undefined]);
        assert.equal((await eco(leo, { acao: 'anunciar', classe: 'throne', preco: 5, entregar: true })).status, 409, 'o mesmo móvel não é anunciado duas vezes');
        assert.equal((await eco(leo, { acao: 'cancelar_mercado', id: posta.body.oferta.id, entregar: true })).body.inventario.throne.n, 1);
        assert.equal((await eco(leo, { acao: 'cancelar_mercado', id: posta.body.oferta.id, entregar: true })).status, 404);
        const outra = (await eco(leo, { acao: 'anunciar', classe: 'throne', preco: 5, entregar: true })).body.oferta.id;
        assert.equal((await eco(vera, { acao: 'comprar_mercado', id: outra, entregar: true })).body.inventario.throne.n, 1);
        assert.equal((await eco(vera, { acao: 'comprar_mercado', id: outra, entregar: true })).status, 404);
        assert.deepEqual([await tronos(leo), await tronos(vera)], [0, 1]);
        const doSiteOferta = (await eco(vera, { acao: 'anunciar', classe: 'sofa_do_site', preco: 5 })).body;
        assert.equal(doSiteOferta.inventario, undefined, 'sem "entregar" o servidor não toca no inventário');
        assert.equal((await eco(leo, { acao: 'comprar_mercado', id: doSiteOferta.oferta.id })).body.inventario, undefined);
        assert.equal(await tronos(vera), 1);

        // Troca com o app nativo: o servidor move os dois lados uma vez só
        {
            const rede = (quem, corpo) => chamar(trocaRede, pedido({ chave: quem.chave, ...corpo }));
            const app = await noChat(vera, 'sala-troca', '&app=1&troca=1'), app2 = await noChat(leo, 'sala-troca', '&app=1&troca=1');
            await eco(leo, { acao: 'comprar', classe: 'rug_troca', cat: 'rug', entregar: true });
            const abrir = async (de, para) => (await rede(de, { acao: 'iniciar', paraId: para.id })).body.id;
            const id = await abrir(app, app2);
            const t = (quem, acao, extra) => rede(quem, { acao, id, ...extra });
            assert.equal((await t(app2, 'adicionar', { classe: 'throne' })).status, 409, 'não oferta o que não tem');
            assert.equal((await t(app, 'adicionar', { classe: 'throne' })).status, 200);
            assert.equal((await t(app, 'adicionar', { classe: 'throne' })).status, 409, 'só tem um');
            assert.equal((await t(app2, 'adicionar', { classe: 'rug_troca' })).status, 200);
            assert.equal((await t(app, 'creditos', { valor: 1e9 })).status, 409);
            // O móvel sai do inventário antes da conclusão: nada muda para ninguém
            const fora = (await eco(vera, { acao: 'anunciar', classe: 'throne', preco: 5, entregar: true })).body.oferta.id;
            for (const acao of ['aceitar', 'confirmar']) await t(app, acao), await t(app2, acao);
            assert.deepEqual([(await inv(leo)).rug_troca.n, await tronos(leo)], [1, 0]);
            await eco(vera, { acao: 'cancelar_mercado', id: fora, entregar: true });
            const creditos = async quem => (await eco(quem, { acao: 'sincronizar' })).body.carteira.creditos;
            const [dela, dele] = [await creditos(vera), await creditos(leo)];
            assert.equal((await t(app, 'creditos', { valor: 3 })).status, 200);
            for (const acao of ['aceitar', 'confirmar']) await t(app, acao), await t(app2, acao);
            assert.equal((await t(app, 'confirmar')).status, 404, 'a troca concluída acabou');
            assert.deepEqual([await tronos(vera), await tronos(leo), (await inv(vera)).rug_troca.n, (await inv(leo)).rug_troca], [0, 1, 1, undefined]);

            assert.deepEqual([await creditos(vera), await creditos(leo)], [dela - 3, dele + 3]);

            // App com site: o servidor move os dois, e a aba que participa não é avisada duas vezes
            const web = await noChat(zeca, 'sala-troca'), antigo = await noChat(silvio, 'sala-troca', '&app=1');
            assert.equal((await rede(app2, { acao: 'iniciar', paraId: antigo.id })).status, 404, 'app sem troca fica de fora');
            await eco(zeca, { acao: 'comprar', classe: 'mesa_troca', cat: 'table', entregar: true });
            const misto = await abrir(app2, web), m = (quem, acao, extra) => rede(quem, { acao, id: misto, ...extra });
            await m(app2, 'adicionar', { classe: 'throne' }); await m(web, 'adicionar', { classe: 'mesa_troca' });
            const avisos = () => web.lista.filter(x => x.contaMudou).length, antesDaTroca = avisos();
            for (const acao of ['aceitar', 'confirmar']) await m(app2, acao), await m(web, acao);
            assert.equal(avisos(), antesDaTroca);
            assert.deepEqual([await tronos(zeca) >= 1, (await inv(leo)).mesa_troca.n, (await inv(zeca)).mesa_troca], [true, 1, undefined]);

            // Sair da sala desfaz a troca do app
            const solta = await abrir(app, app2); app.sair();
            assert.equal((await rede(app2, { acao: 'aceitar', id: solta })).status, 404);
            app2.sair(); web.sair(); antigo.sair();
        }

        // Fotos do álbum do app: salvar só elas não apaga o resto da conta
        {
            const ver = async () => (await chamar(conta, consulta('/conta', leo.token))).body.estado, antes = await ver();
            const fotos = [{ img: 'data:image/jpeg;base64,AA==', legenda: 'oi', filtro: 'pb', hora: 1 }];
            assert.equal((await chamar(conta, pedido({ acao: 'salvar', estado: { fotos } }, leo.token))).status, 200);
            const depois = await ver();
            assert.deepEqual(depois.fotos, fotos);
            assert.deepEqual([depois.inventario, depois.lema, depois.figura, depois.nome], [antes.inventario, antes.lema, antes.figura, antes.nome]);
        }

        // Eventos
        const promover = quem => chamar(eventosSala, pedido({ acao: 'promover', salaId: 's-mod', salaNome: 'Festa', titulo: 'Show', dono: 'x' }, quem.token));
        assert.equal((await promover(vera)).status, 403);
        assert.equal((await promover(zeca)).body.evento.dono, 'zeca');
        assert.equal((await chamar(eventosSala, pedido({ acao: 'encerrar', salaId: 's-mod' }, vera.token))).body.eventos.length, 1);
        assert.equal((await chamar(eventosSala, pedido({ acao: 'encerrar', salaId: 's-mod' }, zeca.token))).body.eventos.length, 0);
    }

    // Motor gráfico: sobreposição de mobis maiores, tapetes, culling e índice espacial em sala cheia
    {
        const div = { x: 2, y: 1, altura: 2, pisa: 0, senta: 0, deita: 0, empilha: 0 };
        const mesa2 = { x: 2, y: 2, altura: 1, pisa: 0, senta: 0, deita: 0, empilha: 1 };
        const tap = { x: 2, y: 2, altura: 0, pisa: 1, senta: 0, deita: 0, empilha: 0 };
        assert(profundidadeMobi({ x: 3, y: 3, z: 0, dir: 0 }, tap) < (3 + 3) * 612, 'tapete abaixo do avatar na mesma casa');
        const piso = { x: 2, y: 2, altura: .1, pisa: 1, cat: 'other' }, rug = { x: 2, y: 3, altura: .01, pisa: 1, cat: 'rug' };
        assert(profundidadeMobi({ x: 4, y: 5, z: 0, dir: 0 }, piso) < profundidadeMobi({ x: 3, y: 3, z: .1, dir: 0 }, rug) - 1414, 'piso da casa da frente não cobre o tapete em cima dele');
        assert(profundidadeMobi({ x: 4, y: 5, z: 0, dir: 0 }, { ...piso, altura: 0 }) < profundidadeMobi({ x: 3, y: 3, z: 0, dir: 0 }, rug) - 1414, 'mesma altura: tapete por cima do piso');
        assert(profundidadeMobi({ x: 3, y: 3, z: 0, dir: 0 }, div) > (3 + 3) * 612, 'divisória 2x1 acima do avatar de trás');
        assert(profundidadeMobi({ x: 3, y: 3, z: 0, dir: 0 }, div) < (3 + 4) * 612, 'divisória 2x1 atrás do avatar da frente');
        const pMesa = profundidadeMobi({ x: 2, y: 2, z: 0, dir: 0 }, mesa2);
        const pEmCima = profundidadeMobi({ x: 2, y: 2, z: 1, dir: 0 }, { x: 1, y: 1, altura: 1, pisa: 0, senta: 0, deita: 0, empilha: 0 });
        assert(pEmCima > pMesa, 'item empilhado em mesa 2x2 fica na frente dela');

        const vis = { x0: 0, y0: 0, x1: 200, y1: 150 };
        assert.equal(noQuadro({ x: 10, y: 10, w: 50, h: 50 }, vis), true);
        assert.equal(noQuadro({ x: -40, y: 10, w: 50, h: 50 }, vis), true);
        assert.equal(noQuadro({ x: 250, y: 10, w: 50, h: 50 }, vis), false);
        assert.equal(noQuadro({ x: 10, y: 200, w: 50, h: 50 }, vis), false);

        const catCheio = new Map([['piso', movel({ altura: 0, pisa: 1, empilha: 1 })], ['bloco', movel()]]);
        const moveisCheio = [];
        for (let i = 0; i < 250; i++) moveisCheio.push({ classe: i % 3 ? 'piso' : 'bloco', x: 1 + (i % 28), y: 1 + Math.floor(i / 28) * 2, z: 0, dir: 0 });
        const sCheia = new Sala({ planta: 'modelo_5', moveis: moveisCheio }, catCheio);
        const camSem = sCheia.caminho([1, 2], [20, 20]);
        sCheia.congelarIndice();
        const t0 = performance.now();
        for (let i = 0; i < 30; i++) assert.deepEqual(sCheia.em(1 + (i % 10), 1), sCheia.em(1 + (i % 10), 1));
        const camCom = sCheia.caminho([1, 2], [20, 20]);
        sCheia.liberarIndice();
        assert.deepEqual(camCom, camSem, 'índice espacial mantém exatamente o mesmo caminho');
        assert(performance.now() - t0 < 500, 'pathfinding em sala cheia é rápido');
    }

    // Banco SQLite em disco: persistência entre reinícios e migração local
    {
        const arqDb = path.join(os.tmpdir(), `aurora-teste-${process.pid}-${Date.now()}.sqlite`);
        let db1 = abrirBanco(arqDb);
        const local = {
            nome: 'AuroraGuest', figura: 'hd-180-1.ch-255-92.lg-280-82.sh-305-62', lema: 'Oi!', xp: 340,
            inventario: { chair_plasto: { n: 4, novos: 1 } },
            salas: [{ id: 's-mig', nome: 'Quarto Migrado', planta: 'pequena', piso: { cor: '#989865', xadrez: false }, parede: { cor: '#bdbfce' }, moveis: [{ idMobi: 'm1', classe: 'chair_plasto', x: 2, y: 2, z: 0, dir: 0, estado: 0 }] }],
        };
        const c1 = db1.criarConta({ usuario: 'alice_db', senha: 'segredo', estadoLocal: local });
        assert(c1.token && c1.conta.usuario === 'alice_db');
        assert.equal(c1.estado.xp, 340);
        assert.equal(c1.estado.inventario.chair_plasto.n, 4);
        assert.equal(c1.estado.salas[0].nome, 'Quarto Migrado');
        assert.equal(db1.criarConta({ usuario: 'alice_db', senha: 'outra' }).erro, 'usuario_existe');
        db1.fechar();

        const db2 = abrirBanco(arqDb);
        const auth = db2.autenticar({ usuario: 'alice_db', senha: 'segredo' });
        assert(auth && auth.estado.lema === 'Oi!' && auth.estado.salas[0].moveis[0].idMobi === 'm1');
        assert.equal(db2.autenticar({ usuario: 'alice_db', senha: 'errada' }), null);
        db2.fechar();
        for (const suf of ['', '-wal', '-shm']) try { fs.unlinkSync(arqDb + suf); } catch {}
    }

    // Contas e multiplayer em tempo real: /conta, /salas, /presenca, /troca e SSE
    {
        definirBanco(abrirBanco(':memory:'));
        const rAlice = await chamar(conta, pedido({ acao: 'registrar', usuario: 'alice', senha: '1234', nome: 'Alice', estadoLocal: { figura: 'hd-180-1.ch-255-92', salas: [{ id: 'sala-alice', nome: 'Casa da Alice', planta: 'pequena', piso: { cor: '#989865', xadrez: false }, parede: { cor: '#bdbfce' }, moveis: [{ idMobi: 'm-luz', classe: 'lamp_basic', x: 3, y: 3, z: 0, dir: 0, estado: 0 }] }] } }));
        assert.equal(rAlice.status, 201);
        assert.equal((await chamar(conta, pedido({ acao: 'registrar', usuario: 'alice', senha: '9999' }))).status, 409);
        assert.equal((await chamar(conta, pedido({ acao: 'entrar', usuario: 'alice', senha: 'errada' }))).status, 401);
        const rBob = await chamar(conta, pedido({ acao: 'registrar', usuario: 'bob', senha: '1234', nome: 'Bob' }));
        assert.equal(rBob.status, 201);
        assert.equal((await chamar(conta, pedido({ acao: 'registrar', usuario: 'falsa', senha: '1234', nome: 'ALICE' }))).status, 409, 'nome do hotel é único');
        assert.equal((await chamar(conta, pedido({ acao: 'salvar', estado: { nome: 'alice' } }, rBob.body.token))).body.nome, 'Bob', 'não toma o nome de outra pessoa');
        assert.equal((await chamar(salasRede, pedido({ acao: 'excluir', salaId: 'sala-alice', donoId: rAlice.body.conta.id }, rBob.body.token))).status, 403);
        assert.equal((await chamar(salasRede, pedido({ acao: 'excluir', salaId: 'sala-alice', donoId: rAlice.body.conta.id }))).status, 401);

        // As salas voltam na ordem em que foram criadas, e um hotel grande cabe
        const muitos = Array.from({ length: 5000 }, (_, i) => ({ idMobi: `m${i}`, classe: 'chair_plasto', x: 1, y: 1, z: 0, dir: 0, estado: 0 }));
        const tres = ['b-1', 'b-2', 'b-3'].map(id => ({ id, nome: id, planta: 'pequena', moveis: id === 'b-2' ? muitos : [] }));
        for (let i = 0; i < 2; i++) assert.equal((await chamar(conta, pedido({ acao: 'salvar', estado: { salas: tres } }, rBob.body.token))).status, 200);
        assert.deepEqual((await chamar(conta, consulta('/conta', rBob.body.token))).body.estado.salas.map(s => [s.id, s.moveis.length]), [['b-1', 0], ['b-2', 5000], ['b-3', 0]]);

        // Com convite, só cria conta quem tem o código; quem já tem conta continua entrando
        process.env.CONVITE = 'frase-secreta';
        const convidar = convite => chamar(conta, pedido({ acao: 'registrar', usuario: 'amiga', senha: 'teste123', nome: 'Amiga', convite })).then(r => r.status);
        assert.equal((await chamar(conta, consulta('/conta'))).body.convite, true);
        assert.equal(await convidar(), 403); assert.equal(await convidar('errado'), 403); assert.equal(await convidar(' frase-secreta '), 201);
        assert.equal((await chamar(conta, pedido({ acao: 'entrar', usuario: 'amiga', senha: 'teste123' }))).status, 200);
        delete process.env.CONVITE;

        // Agente: só o dono manda; a sala inteira vê o pedido e a resposta; um pedido por vez
        {
            const fechar = [], ouvir = async (token, lista) => {
                const res = { writeHead() { return this; }, end() {}, write(d) { lista.push(JSON.parse(d.slice(6))); } };
                res.on = (_, f) => fechar.push(f);
                await chat({ method: 'GET', url: `/chat?sala=sala-agente&token=${token}`, headers: {} }, res);
                return lista.find(m => m.chave).chave;
            };
            const doBob = [], daAna = [], chaveBob = await ouvir(rBob.body.token, doBob), chaveAna = await ouvir(rAlice.body.token, daAna);
            const mandar = (chave, token, texto) => chamar(agente, pedido({ chave, tipo: 'claude', texto, lugar: [3, 4] }, token)).then(r => r.status);
            let terminar;
            definirMotor('claude', { pedir: () => new Promise(ok => { terminar = ok; }), async sair() {} });
            assert.equal(await mandar(chaveBob, rBob.body.token, 'oi'), 403);
            process.env.AGENTES_DONO = 'Bob';
            assert.equal(await mandar(chaveAna, rAlice.body.token, 'compre algo'), 403);
            assert.equal(await mandar(chaveBob, rAlice.body.token, 'compre algo'), 403);
            const primeiro = mandar(chaveBob, rBob.body.token, 'pesquise gatos');
            await new Promise(setImmediate);
            assert.equal(await mandar(chaveBob, rBob.body.token, 'outro'), 409);
            terminar('Achei três gatos.'); await primeiro; await new Promise(setImmediate);
            assert.ok(daAna.some(m => m.pessoas?.some(p => p.nome === 'Claude')));
            assert.ok(daAna.some(m => m.texto === 'Claude, pesquise gatos'));
            assert.ok(daAna.some(m => m.nome === 'Claude' && m.texto === 'Achei três gatos.'));
            await mandar(chaveBob, rBob.body.token, 'sair');
            assert.ok(!daAna.at(-1).pessoas.some(p => p.nome === 'Claude'));
            delete process.env.AGENTES_DONO; fechar.forEach(f => f());
        }
        assert.equal(respostaNova('Oi\nMuse pode errar', 'Oi\nliste gatos\nPensando\nUm gato\nMuse pode errar', 'liste gatos'), 'Pensando\nUm gato');
        assert.equal(respostaNova('Oi', 'Oi\nliste gatos\nPronto: liste gatos', 'liste gatos'), 'Pronto: liste gatos');
        assert.equal(limparFala('Criei **[a.txt](file:///C:/x/a.txt)** em C:\\x\\sala', 'C:\\x\\sala'), 'Criei a.txt em');
        assert.deepEqual(lerLinha('claude', { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: 'C:\\x\\a.txt' } }] } }), { passo: 'Lendo a.txt' });
        assert.equal(lerLinha('claude', { type: 'result', is_error: true, result: 'sem login', session_id: 's' }).erro, 'sem login');
        assert.equal(lerLinha('codex', { type: 'item.completed', item: { type: 'agent_message', text: 'ok' } }).resposta, 'ok');
        assert.equal(lerLinha('antigravity', { event: 'result', result: { status: 'SUCCESS', response: 'ok' } }).resposta, 'ok');
        assert.equal(respostaNova('liste gatos\nUm gato', 'liste gatos\nUm gato', 'liste gatos'), null);

        // Cinco senhas erradas seguidas travam a entrada por um minuto
        const entrar = senha => chamar(conta, pedido({ acao: 'entrar', usuario: 'bob', senha })).then(r => r.status);
        for (let i = 0; i < 5; i++) assert.equal(await entrar('errada'), 401);
        assert.equal(await entrar('1234'), 429);

        const listaSalas = await chamar(salasRede, consulta('/salas', rBob.body.token));
        assert(listaSalas.body.salas.some(s => s.id === 'sala-alice'));
        const detalhe = await chamar(salasRede, consulta('/salas?id=sala-alice', rBob.body.token));
        assert.equal(detalhe.body.sala.nome, 'Casa da Alice');

        const sAlice = await noChat(rAlice.body, 'sala-alice', '&figura=hd-180-1.ch-255-92&x=2&y=2');
        const sBob = await noChat(rBob.body, 'sala-alice', '&figura=hd-180-2.ch-255-90&x=1&y=2');
        assert.equal((await chamar(presenca, pedido({ chave: sAlice.chave, destino: [4, 4], figura: 'hd-180-1.ch-255-92' }, rAlice.body.token))).status, 204);
        assert(sBob.lista.some(e => e.avatar?.destino?.[0] === 4 && e.avatar?.figura === 'hd-180-1.ch-255-92'));

        // Dono coloca, gira e recolhe; visitante é bloqueado em edição (403), mas pode usar (200)
        assert.equal((await chamar(salasRede, pedido({ acao: 'movel', chave: sAlice.chave, sala: 'sala-alice', op: 'colocar', movel: { idMobi: 'm-new', classe: 'chair_plasto', x: 5, y: 5, z: 0, dir: 0, estado: 0 } }, rAlice.body.token))).status, 200);
        assert(sBob.lista.some(e => e.salaEvento?.op === 'colocar' && e.salaEvento?.movel?.idMobi === 'm-new'));
        assert.equal((await chamar(salasRede, pedido({ acao: 'movel', chave: sBob.chave, sala: 'sala-alice', op: 'guardar', movelId: 'm-new' }, rBob.body.token))).status, 403);
        assert.equal((await chamar(salasRede, pedido({ acao: 'movel', chave: sBob.chave, sala: 'sala-alice', op: 'usar', movelId: 'm-luz', estado: 1 }, rBob.body.token))).status, 200);
        assert(sAlice.lista.some(e => e.salaEvento?.op === 'usar' && e.salaEvento?.estado === 1));
        const apos = await chamar(salasRede, consulta('/salas?id=sala-alice', rAlice.body.token));
        assert.equal(apos.body.sala.moveis.find(m => m.idMobi === 'm-luz').estado, 1);
        assert.equal(apos.body.sala.moveis.find(m => m.idMobi === 'm-new').colocadoPor, 'jogador ' + apos.body.sala.donoNome);

        // Sync WIRED em rede
        assert.equal((await chamar(presenca, pedido({ chave: sAlice.chave, tipo: 'wired', evento: { tipo: 'rede_msg', canal: 'c1', mensagem: 'vai' } }, rAlice.body.token))).status, 204);
        assert(sBob.lista.some(e => e.wiredSync?.evento?.canal === 'c1'));

        // Troca ao vivo em 2 etapas com oferta acima do saldo gravado.
        const tInit = await chamar(trocaRede, pedido({ acao: 'iniciar', chave: sAlice.chave, paraNome: 'Bob' }, rAlice.body.token));
        assert.equal(tInit.status, 201);
        const tid = tInit.body.id;
        await chamar(trocaRede, pedido({ acao: 'creditos', chave: sAlice.chave, id: tid, valor: 10000 }, rAlice.body.token));
        await chamar(trocaRede, pedido({ acao: 'aceitar', chave: sAlice.chave, id: tid }, rAlice.body.token));
        await chamar(trocaRede, pedido({ acao: 'aceitar', chave: sBob.chave, id: tid }, rBob.body.token));
        await chamar(trocaRede, pedido({ acao: 'confirmar', chave: sAlice.chave, id: tid }, rAlice.body.token));
        const tFim = await chamar(trocaRede, pedido({ acao: 'confirmar', chave: sBob.chave, id: tid }, rBob.body.token));
        assert.equal(tFim.body.concluida, true);
        const contaAlice = await chamar(conta, consulta('/conta', rAlice.body.token));
        const contaBob = await chamar(conta, consulta('/conta', rBob.body.token));
        assert.equal(contaAlice.body.estado.moedas.creditos, 2500);
        assert.equal(contaBob.body.estado.moedas.creditos, 2500);
        sAlice.sair(); sBob.sair();

        // Agente constrói no quarto do dono: compra o que falta, respeita as regras da sala e avisa quem está nela
        {
            const info = o => ({ nome: o.classe, desc: '', cat: 'other', linha: '', x: 1, y: 1, altura: 1, pisa: 0, senta: 0, deita: 0, empilha: 0, parede: 0, ...o });
            const moveis = [info({ classe: 'sofa', nome: 'Sofá Vermelho', x: 2, senta: 1, cat: 'chair' }), info({ classe: 'mesa', empilha: 1 }), info({ classe: 'quadro', parede: 1 }), info({ classe: 'fantasma' }),
                info({ classe: 'tele', cat: 'teleport' }), info({ classe: 'bancada', x: 2, empilha: 1 }), info({ classe: 'computer_flat', nome: 'Computador' }), info({ classe: 'cadeira', senta: 1, cat: 'chair' }), ...['wf_trg_says_something', 'wf_act_toggle_state'].map(classe => info({ classe, altura: .65, pisa: 1, empilha: 1 }))];
            definirObra({ catalogo: new Map(moveis.map(m => [m.classe, m])), desenho: async c => c === 'fantasma' ? null : { dirs: c === 'mesa' ? [0] : [0, 2, 4, 6], estados: [0, 1] }, ritmo: 0 });
            await salaDe(rAlice.body, 'obra', { senha: 'segredo', piso: { cor: '#111111' }, parede: { cor: '#222222' } });
            const vendo = await noChat(rBob.body, 'obra'), token = rAlice.body.token;
            const daSala = async () => (await chamar(salasRede, consulta('/salas?id=obra', token))).body.sala, daConta = async () => (await chamar(conta, consulta('/conta', token))).body.estado;
            // Como o app: volta com a obra até ela acabar.
            const obrar = async (corpo, t = token) => { let r = (await chamar(construcao, pedido(corpo, t))).body; while (r.obra) r = (await chamar(construcao, pedido({ sala: corpo.sala, agente: corpo.agente, obra: r.obra }, t))).body; return r; };
            const mandar = (acoes, t = token) => obrar({ sala: 'obra', agente: 'carla', ...(acoes && { resposta: typeof acoes === 'string' ? acoes : `Vou lá.\n[QUARTO]${JSON.stringify(acoes)}[/QUARTO]` }) }, t);
            assert.equal((await chamar(construcao, pedido({ sala: 'obra' }))).status, 401);
            assert.match((await mandar()).contexto, /Quarto "obra"[\s\S]*y=3 {3}P( {2}0){7}/);
            assert.match((await mandar()).contexto, /# Convivência dos agentes/);
            const deFora = await mandar([{ op: 'sala', nome: 'invadida' }], rBob.body.token);
            assert(!deFora.retorno && /não pode/.test(deFora.contexto)); assert.equal((await daSala()).nome, 'obra', 'só no quarto do próprio dono');
            assert.deepEqual(await mandar('Só conversa.'), { fala: 'Só conversa.' });
            assert.match((await mandar('[QUARTO][{"op":"colocar"')).retorno, /JSON válido/, 'resposta cortada não faz nada');
            assert.match((await mandar([{ op: 'buscar', texto: 'SOFA vermelho' }])).retorno, /1 achados[\s\S]*sofa \| Sofá Vermelho \| chair \| 2x1/);

            const antes = await daConta(), r = await mandar([
                { op: 'colocar', classe: 'sofa', x: 2, y: 1, dir: 4, apelido: 's' }, { op: 'colocar', classe: 'mesa', x: 3, y: 1 }, { op: 'colocar', classe: 'mesa', x: 0, y: 3 }, { op: 'colocar', classe: 'mesa', x: 99, y: 1 },
                { op: 'colocar', classe: 'fantasma', x: 5, y: 5 }, { op: 'colocar', classe: 'quadro', parede: 'd', casa: 4, altura: 50 }, { op: 'colocar', classe: 'quadro', parede: 'd', casa: 40 }, { op: 'mover', id: 's', x: 4, y: 2, dir: 2 }, { op: 'voar' }]);
            assert.equal(r.fala, 'Vou lá.');
            assert.deepEqual(r.retorno.split('\n').slice(1, 10).map(l => !l.includes('ERRO')), [true, false, false, false, false, true, false, true, false]);
            assert.match(r.retorno, /já está "Sofá Vermelho"[\s\S]*é a porta[\s\S]*fora do piso[\s\S]*diamantes ilimitados/);
            assert.deepEqual((await daSala()).moveis.map(m => [m.classe, m.x ?? m.pos, m.y ?? m.linha, m.dir]), [['sofa', 4, 2, 2], ['quadro', 4, 0, 4]]);
            assert.equal((await daConta()).moedas.creditos, antes.moedas.creditos);
            assert.match((await mandar()).contexto, /Sofá Vermelho[^\n]*colocou: agente carla; última movimentação: agente carla/);
            assert.match(r.retorno, /quadro[^\n]*colocou: agente carla/);
            assert.equal((await chamar(construcao, pedido({ sala: 'obra', agente: 'nome invalido' }, token))).status, 400);
            const aviso = vendo.lista.at(-1).salaEvento;
            assert.deepEqual([aviso.op, aviso.lugar.x, aviso.lugar.y], ['mover', 4, 2], 'quem está na sala vê cada mudança');
            const mudar = [{ op: 'mover', id: (await daSala()).moveis[0].idMobi.slice(0, 8), x: 2, y: 1, dir: 4 }];
            await obrar({ sala: 'obra', agente: 'luis', resposta: `[QUARTO]${JSON.stringify(mudar)}[/QUARTO]` });
            assert.match((await mandar()).contexto, /Sofá Vermelho[^\n]*colocou: agente carla; última movimentação: agente luis/);
            assert.match(r.retorno, /ocupa x 2 a 3, y 1, olha para \+y[\s\S]*Maiores áreas livres: x /);

            // Guardado volta ao inventário e é usado antes de comprar outro; teleporte vem em par
            await mandar([{ op: 'guardar', id: (await daSala()).moveis[0].idMobi.slice(0, 8) }, { op: 'colocar', classe: 'sofa', x: 2, y: 2 }, { op: 'colocar', classe: 'tele', x: 6, y: 6 }]);
            const depois = await daConta();
            assert.equal(depois.moedas.creditos, antes.moedas.creditos); assert(!depois.inventario.sofa); assert.equal(depois.inventario.tele.n, 1);
            assert.equal(depois.inventario.tele.pares[0], (await daSala()).moveis.find(m => m.classe === 'tele').par);

            // WIRED: campos conferidos e alvos ligados
            const w = await mandar([{ op: 'colocar', classe: 'mesa', x: 1, y: 6, apelido: 'm' }, { op: 'colocar', classe: 'wf_trg_says_something', x: 7, y: 0, apelido: 'g' }, { op: 'colocar', classe: 'wf_act_toggle_state', x: 7, y: 0, apelido: 'e' },
                { op: 'configurar', id: 'g', wired: { texto: 'abre' } }, { op: 'configurar', id: 'e', alvos: ['m'], wired: { atraso: 2 } }, { op: 'configurar', id: 'e', wired: { atraso: 99 } }, { op: 'configurar', id: 'g', wired: { inventado: 1 } }]);
            assert.equal(w.retorno.match(/ERRO/g).length, 2, w.retorno);
            const l = (await daSala()).moveis, de = c => l.find(m => m.classe === c);
            assert.equal(de('wf_trg_says_something').wired.texto, 'abre'); assert.equal(de('wf_act_toggle_state').z, .65);
            assert.deepEqual(de('wf_act_toggle_state').wired, { atraso: 2, ids: [de('mesa').idWired] });

            // O WIRED do app grava só o que é dele, móvel por móvel; quem não é dono não grava
            {
                const antes = await daSala(), [um, outro] = antes.moveis, wired = corpo => chamar(salasRede, pedido({ acao: 'wired', sala: 'obra', ...corpo }, token));
                assert.equal((await wired({ moveis: [{ id: um.idMobi, campos: { estado: 7, vars: { v: { v: 3 } }, classe: 'trocada', par: 99 } }, { id: 'sumiu', campos: { estado: 1 } }], dados: { varsSala: { a: { v: 1 } }, nome: 'invadida' } })).status, 200);
                const depois = await daSala(), mudado = depois.moveis[0];
                assert.deepEqual([mudado.estado, mudado.vars.v.v, mudado.classe, mudado.par, depois.varsSala.a.v, depois.nome], [7, 3, um.classe, um.par, 1, antes.nome]);
                assert.deepEqual([depois.moveis.length, depois.moveis[1]], [antes.moveis.length, outro]);
                await wired({ moveis: [{ id: um.idMobi, campos: { estado: um.estado ?? 0, vars: null } }] }); assert(!('vars' in (await daSala()).moveis[0]));
                assert.equal((await chamar(salasRede, pedido({ acao: 'wired', sala: 'obra', moveis: [] }, (await cadastrar('xereta')).token))).status, 403);
                const tem = async () => (await daConta()).inventario.mesa?.n ?? 0, tinha = await tem();
                assert.equal((await chamar(economia, pedido({ acao: 'premio', classe: 'mesa' }, token))).status, 200); assert.equal(await tem(), tinha + 1);
                assert.equal((await chamar(economia, pedido({ acao: 'premio', classe: 'nao_existe' }, token))).status, 400);
            }

            // Para antes de cada lugar, diz aonde ir e só mexe quando o app volta
            const passo = async corpo => (await chamar(construcao, pedido({ sala: 'obra', ...corpo }, token))).body, quantos = async () => (await daSala()).moveis.length, eram = await quantos();
            let ida = await passo({ resposta: '[QUARTO][{"op":"buscar","texto":"mesa"},{"op":"colocar","classe":"sofa","x":3,"y":6,"dir":2,"apelido":"z"},{"op":"guardar","id":"z"}][/QUARTO]' });
            assert.deepEqual(ida.ir, { x: 3, y: 6, largura: 1, fundo: 2 }); assert.equal(await quantos(), eram);
            ida = await passo({ obra: ida.obra }); assert.equal(await quantos(), eram + 1); assert.deepEqual(ida.ir, { x: 3, y: 6, largura: 1, fundo: 2 });
            ida = await passo({ obra: ida.obra }); assert.equal(await quantos(), eram);
            assert(!ida.obra && /1\. buscar[\s\S]*2\. colocar[\s\S]*3\. guardar/.test(ida.retorno), ida.retorno);
            assert.equal((await chamar(construcao, pedido({ sala: 'obra', obra: { acoes: 1 } }, token))).status, 400);

            // O hotel segura quem tem pressa: nem pedido repetido, nem pedido em paralelo, nem "aosPoucos: false" pula o tempo de andar e arrastar
            {
                await salaDe(rAlice.body, 'pressa', { planta: { porta: [0, 0], mapa: ['0'.repeat(20), '0'.repeat(20)] } });
                obra.ritmo = .04;   // 20 ms por casa, 40 ms por ação
                const medir = async f => { const i = performance.now(); await f(); return performance.now() - i; }, acoes = a => ({ sala: 'pressa', agente: 'ana', aosPoucos: false, resposta: `[QUARTO]${JSON.stringify(a)}[/QUARTO]` });
                const naSala = async () => (await chamar(salasRede, consulta('/salas?id=pressa', token))).body.sala.moveis;
                const primeira = (await chamar(construcao, pedido(acoes([{ op: 'colocar', classe: 'mesa', x: 1, y: 1 }, { op: 'colocar', classe: 'mesa', x: 2, y: 1 }]), token))).body;
                assert(primeira.obra && !(await naSala()).length, 'nada é feito no primeiro pedido');
                // Três móveis lado a lado: 40 ms de cada ação e 20 ms de cada casa andada.
                assert(await medir(() => obrar(acoes([1, 2, 3].map(x => ({ op: 'colocar', classe: 'mesa', x, y: 1 }))))) >= 115);
                const [mesa] = await naSala(), ver = await noChat(rAlice.body, 'pressa');
                let r; const levou = await medir(async () => { r = await obrar(acoes([{ op: 'mover', id: mesa.idMobi, x: 15, y: 0 }, { op: 'estado', id: mesa.idMobi, estado: 1 }])); });
                assert(!r.retorno.includes('ERRO') && levou >= 14 * 20, `arrastar 14 casas levou ${levou} ms`);
                assert.equal(ver.lista.find(e => e.salaEvento?.op === 'mover').salaEvento.ms, 7000, 'quem vê recebe o tempo do arrasto'); ver.sair();
                const ida = (await chamar(construcao, pedido(acoes([{ op: 'estado', id: mesa.idMobi, estado: 0 }]), token))).body;
                assert(await medir(() => Promise.all([1, 2, 3, 4].map(() => chamar(construcao, pedido({ sala: 'pressa', agente: 'ana', obra: ida.obra }, token))))) >= 115, 'em paralelo também entra na fila');
                const ir = (await chamar(construcao, pedido(acoes([{ op: 'mover', id: mesa.idMobi, x: 5, y: 0 }]), token))).body;
                assert.deepEqual((await chamar(construcao, pedido({ sala: 'pressa', agente: 'ana', obra: ir.obra }, token))).body.levou, { x: 5, y: 0, largura: 1, fundo: 1 }, 'o boneco sabe até onde levar');
                obra.ritmo = 0;
            }

            // Noção de espaço: assento preso ou virado para a parede vira aviso
            const preso = await mandar([{ op: 'colocar', classe: 'sofa', x: 6, y: 9, dir: 0 }, { op: 'colocar', classe: 'sofa', x: 1, y: 0, dir: 0 }]);
            assert.match(preso.retorno, /Avisos: [^\n]*virado para a parede/);

            // Mesa leva o computador junto, até virando; pedir um lado que a mesa não tem não atrapalha. Fora do lugar, vira aviso.
            {
                await salaDe(rAlice.body, 'mesas', {});
                const montar = async acoes => (await obrar({ sala: 'mesas', resposta: `[QUARTO]${JSON.stringify(acoes)}[/QUARTO]` })).retorno;
                const onde = async c => { const m = (await chamar(salasRede, consulta('/salas?id=mesas', token))).body.sala.moveis.find(m => m.classe === c); return [m.x, m.y, m.z, m.dir]; }, id = async c => (await chamar(salasRede, consulta('/salas?id=mesas', token))).body.sala.moveis.find(m => m.classe === c).idMobi;
                assert.match(await montar([{ op: 'colocar', classe: 'mesa', x: 2, y: 2 }, { op: 'colocar', classe: 'computer_flat', x: 2, y: 2, dir: 2 }, { op: 'colocar', classe: 'cadeira', x: 3, y: 2, dir: 6 }]), /Avisos: nenhum/);
                const r = await montar([{ op: 'mover', id: await id('mesa'), x: 5, y: 4, dir: 4 }]);
                assert(!r.includes('ERRO') && /com o que estava em cima: "Computador"[\s\S]*olha para 6,4, e ali falta uma cadeira virada para ele \(dir 6\)/.test(r), r);
                assert.deepEqual([await onde('mesa'), await onde('computer_flat')], [[5, 4, 0, 0], [5, 4, 1, 2]]);
                assert.match(await montar([{ op: 'mover', id: await id('computer_flat'), x: 6, y: 6 }]), /está no chão; ponha em cima de uma mesa/);
                await montar([{ op: 'colocar', classe: 'bancada', x: 1, y: 6, dir: 0 }, { op: 'mover', id: await id('computer_flat'), x: 2, y: 6 }]);
                assert(!(await montar([{ op: 'mover', id: await id('bancada'), x: 2, y: 5, dir: 2 }])).includes('ERRO'));
                assert.deepEqual([await onde('bancada'), await onde('computer_flat')], [[2, 5, 0, 2], [2, 6, 1, 2]]);
                assert.match(await montar([{ op: 'mover', id: await id('bancada'), x: 99, y: 5 }]), /ERRO/); assert.deepEqual(await onde('computer_flat'), [2, 6, 1, 2], 'recusado, nada sai do lugar');
            }

            // Planta menor: o que não cabe vai para o inventário, nada some
            const total = await quantos(), antesDaPlanta = Object.values((await daConta()).inventario).reduce((s, i) => s + i.n, 0), p = await mandar([{ op: 'planta', planta: { porta: [0, 1], mapa: ['x0000', '00000', 'x0000', 'x0000'] } }, { op: 'planta', planta: 'nenhuma' }, { op: 'sala', nome: 'Café', piso: '#abcdef', xadrez: true }, { op: 'sala', piso: 'azul' }]);
            const nova = await daSala(), inv = (await daConta()).inventario, guardados = Object.values(inv).reduce((s, i) => s + i.n, 0);
            assert.equal(p.retorno.match(/ERRO/g).length, 2); assert.equal(nova.moveis.length + guardados, total + antesDaPlanta);
            assert.deepEqual([nova.nome, nova.piso, nova.planta.mapa.length], ['Café', { cor: '#abcdef', xadrez: true }, 4]);

            // Sem dinheiro não compra, e baú com coisas dentro não é recolhido
            await salaDe(rAlice.body, 'obra', { moveis: [{ idMobi: 'bau-cheio', classe: 'mesa', x: 1, y: 1, z: 0, dir: 0, estado: 0, bau: { itens: [{ classe: 'sofa' }] } }] });
            assert.match((await mandar([{ op: 'guardar', id: 'tudo' }])).retorno, /ERRO, "mesa" tem coisas dentro/); assert.equal((await daSala()).moveis.length, 1);

            // Recolher tudo tira um por um, de cima para baixo
            await salaDe(rAlice.body, 'obra', { moveis: [{ idMobi: 'm-baixo', classe: 'mesa', x: 1, y: 1, z: 0, dir: 0, estado: 0 }, { idMobi: 'm-cima', classe: 'mesa', x: 1, y: 1, z: 1, dir: 0, estado: 0 }] });
            await mandar([{ op: 'guardar', id: 'tudo' }]);
            assert.deepEqual(vendo.lista.slice(-2).map(e => e.salaEvento.movelId), ['m-cima', 'm-baixo']); assert.equal(await quantos(), 0);

            // Editor de quarto do app: cria, muda só o que foi pedido, troca a planta e exclui sem perder móvel
            {
                const editar = (corpo, t = token) => chamar(salasRede, pedido(corpo, t)), bob = rBob.body.token, conta_ = async classe => (await daConta()).inventario[classe]?.n ?? 0;
                for (const quarto of [{}, { nome: 'a', planta: { porta: [0, 0], mapa: ['x0'] } }, { nome: 'a', planta: 'toString' }, { nome: 'a', acesso: 'senha' }, { nome: 'a', piso: { cor: 'red' } }, { nome: 'a', maxPessoas: 5000 }]) assert.equal((await editar({ acao: 'criar', quarto })).status, 400, JSON.stringify(quarto));
                const { status, body: { id } } = await editar({ acao: 'criar', quarto: { nome: 'Novo', planta: 'pequena', categoria: 'Casas', moveis: [{ classe: 'sofa' }] } });
                const ver = async (t = token) => (await chamar(salasRede, consulta(`/salas?id=${id}`, t))).body.sala;
                assert.deepEqual([status, (await ver()).moveis, (await ver()).categoria], [201, [], 'Casas'], 'o quarto nasce vazio');
                const moveis = [{ idMobi: 'perto', classe: 'mesa', x: 1, y: 1, z: 0, dir: 0 }, { idMobi: 'longe', classe: 'mesa', x: 5, y: 5, z: 0, dir: 0 }, { idMobi: 't1', classe: 'tele', x: 2, y: 1, z: 0, dir: 2, par: 900 }];
                await salaDe(rAlice.body, id, { ...await ver(), moveis }); await salaDe(rAlice.body, 'outro-lado', { moveis: [{ idMobi: 't2', classe: 'tele', x: 2, y: 1, z: 0, dir: 2, par: 900 }] });
                assert.equal((await editar({ acao: 'configurar', salaId: id, quarto: { nome: 'x' } }, bob)).status, 403);
                assert.equal((await editar({ acao: 'excluir', salaId: id, inventario: true }, bob)).status, 403);
                const dentro = await noChat(rBob.body, id);
                assert.equal((await editar({ acao: 'configurar', salaId: id, quarto: { nome: ' Sala nova ', acesso: 'senha', senha: 'abre', moveis: [], donoId: 'x' } })).status, 200);
                const aviso = dentro.lista.at(-1).salaEvento;
                assert.deepEqual([aviso.op, aviso.sala.nome, aviso.sala.senha, aviso.sala.moveis.length, (await ver()).senha], ['atualizada', 'Sala nova', undefined, 3, 'abre'], 'a senha não vai para os outros e os móveis ficam');
                assert.equal((await ver(bob)).nome, 'Sala nova', 'quem está dentro continua vendo');
                assert.deepEqual((await editar({ acao: 'par', salaId: id, movelId: 't1' }, bob)).body, { sala: 'outro-lado', nome: 'outro-lado', movelId: 't2' });
                assert.equal((await editar({ acao: 'par', salaId: id, movelId: 'perto' })).status, 404);
                const mesas = await conta_('mesa'), menor = (await editar({ acao: 'configurar', salaId: id, quarto: { planta: { porta: [0, 1], mapa: ['x000', '0000', 'x000'], alturaParede: 5, lixo: 1 } } })).body;
                assert.deepEqual([menor.saiu, await conta_('mesa'), (await ver()).planta], [1, mesas + 1, { porta: [0, 1], mapa: ['x000', '0000', 'x000'], alturaParede: 5 }]);
                // Moeda e presente: só o dono abre, e uma vez só
                await salaDe(rAlice.body, id, { ...await ver(), moveis: [...(await ver()).moveis, { idMobi: 'moeda', classe: 'CF_10_coin_gold', x: 3, y: 0 }, { idMobi: 'caixa', classe: 'present_gen1', x: 3, y: 2, presente: { item: 'sofa', de: 'Bob' } }] });
                const { creditos } = (await daConta()).moedas, sofas = await conta_('sofa'), abrir = (movelId, t) => editar({ acao: 'abrir', salaId: id, movelId }, t);
                assert.equal((await abrir('moeda', bob)).status, 403);
                assert.match((await editar({ acao: 'excluir', salaId: id, inventario: true })).body.erro, /coisas dentro/);
                assert.deepEqual([(await abrir('moeda')).body.creditos, (await abrir('moeda')).status, (await daConta()).moedas.creditos], [10, 400, creditos + 10]);
                assert.deepEqual([(await abrir('caixa')).body.classe, await conta_('sofa')], ['sofa', sofas + 1]);
                const fim = await editar({ acao: 'excluir', salaId: id, inventario: true });
                assert.deepEqual([fim.body.saiu, await conta_('mesa'), await ver(), dentro.lista.at(-1).salaEvento.op], [2, mesas + 2, undefined, 'excluida']);
                assert((await daConta()).inventario.tele.pares.includes(900), 'o teleporte volta com o número do par');
                dentro.sair();
                await chamar(conta, pedido({ acao: 'salvar', estado: { favoritas: ['obra'] } }, token)); assert.deepEqual((await daConta()).favoritas, ['obra']);
            }
            vendo.sair();
        }
    }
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
// ---------- Ponte com o site, contra um Realtime falso nesta máquina
{
    // O mínimo do Realtime do Supabase: WebSocket, canais, presença (republicar chega como entrada e saída juntas) e broadcast.
    const clientes = new Set(), pedidos = [];
    let abertas = 0, recusar = false, ref = 0;
    const falso = http.createServer().on('upgrade', (req, socket) => {
        abertas++;
        if (recusar) return socket.destroy();
        socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${crypto.createHash('sha1').update(`${req.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')}\r\n\r\n`);
        const eu = { socket, canais: new Map(), mandar(m) {
            const d = Buffer.from(JSON.stringify(m)), n = d.length < 126 ? Buffer.from([0x81, d.length]) : Buffer.from([0x81, 126, d.length >> 8, d.length & 255]);
            if (socket.writable) socket.write(Buffer.concat([n, d]));
        } };
        clientes.add(eu);
        const noCanal = topic => [...clientes].filter(c => c.canais.has(topic));
        const publicar = (topic, canal, meta) => {
            const antes = canal.meta, lado = m => m ? { [canal.key]: { metas: [m] } } : {};
            canal.meta = meta && { ...meta, phx_ref: `r${++ref}` };
            if (antes || meta) for (const c of noCanal(topic)) c.mandar({ topic, event: 'presence_diff', ref: null, payload: { joins: lado(canal.meta), leaves: lado(antes) } });
        };
        const sair = topic => { const canal = eu.canais.get(topic); eu.canais.delete(topic); if (canal) publicar(topic, canal, null); };
        const receber = ({ topic, event, payload, ref: pedido }) => {
            pedidos.push({ topic, event, payload });
            const canal = eu.canais.get(topic);
            if (event === 'phx_join') {
                const metas = {};
                for (const { key, meta } of noCanal(topic).map(c => c.canais.get(topic))) if (meta) metas[key] = { metas: [meta] };
                eu.canais.set(topic, { key: payload.config.presence.key, pedido, avisos: [] });
                eu.mandar({ topic, event: 'phx_reply', ref: pedido, payload: { status: 'ok', response: {} } });
                eu.mandar({ topic, event: 'presence_state', ref: null, payload: metas });
            } else if (event === 'phx_leave') sair(topic);
            else if (event === 'presence' && canal) {
                // O limite do Supabase: 5 presenças por pessoa a cada 30 s; quem passa cai do canal.
                canal.avisos = canal.avisos.filter(h => Date.now() - h < 30_000);
                if (canal.avisos.push(Date.now()) <= 5) return publicar(topic, canal, payload.payload);
                falso.derrubados = (falso.derrubados ?? 0) + 1;
                sair(topic);
                eu.mandar({ topic, event: 'phx_close', ref: canal.pedido, payload: {} });
            }
            else if (event === 'broadcast' && canal) for (const c of noCanal(topic)) if (c !== eu) c.mandar({ topic, event, ref: null, payload });
            else if (event === 'heartbeat' && !falso.mudo) eu.mandar({ topic, event: 'phx_reply', ref: pedido, payload: { status: 'ok', response: {} } });
        };
        let resto = Buffer.alloc(0);
        socket.on('data', d => {
            resto = Buffer.concat([resto, d]);
            for (;;) {
                if (resto.length < 6) return;
                let n = resto[1] & 127, i = 2;
                if (n === 126) { n = resto.readUInt16BE(2); i = 4; }
                if (resto.length < i + 4 + n) return;
                const mascara = resto.subarray(i, i + 4), dados = Buffer.from(resto.subarray(i + 4, i + 4 + n)).map((b, k) => b ^ mascara[k % 4]), tipo = resto[0] & 15;
                resto = resto.subarray(i + 4 + n);
                if (tipo === 8) return socket.end(Buffer.from([0x88, 0]));
                if (tipo === 1) receber(JSON.parse(dados));
            }
        }).on('error', () => {}).on('close', () => { for (const t of [...eu.canais.keys()]) sair(t); clientes.delete(eu); });
    });
    await new Promise(ok => falso.listen(0, '127.0.0.1', ok));
    const PONTE_URL = `http://127.0.0.1:${falso.address().port}`, PONTE_CHAVE = 'sb_publishable_teste', env = { PONTE_SITE: '1', PONTE_URL, PONTE_CHAVE };
    const ate = async (cond, msg) => { for (let i = 0; i < 400; i++) { if (cond()) return; await new Promise(ok => setTimeout(ok, 5)); } assert.fail(`tempo esgotado: ${msg}`); };
    const calma = () => new Promise(ok => setTimeout(ok, 60));

    // Alguém no navegador, como em docs/hotel/ponte-mobile.js
    async function noSite(id, nome, sala = 'pub-recepcao', avatar = { x: 3, y: 3, dir: 2, figura: 'hd-180-1', lema: 'oi' }, extra = {}) {
        const ws = new WebSocket(`${PONTE_URL.replace('http', 'ws')}/realtime/v1/websocket`), topic = `realtime:hotel-sala-${sala}`, ouviu = [];
        const mandar = (event, payload) => ws.send(JSON.stringify({ topic, event, payload, ref: '1' }));
        const difundir = (event, payload) => mandar('broadcast', { type: 'broadcast', event, payload }), marcar = a => mandar('presence', { type: 'presence', event: 'track', payload: { nome, avatar: a, sala, ...extra } });
        ws.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.event === 'broadcast') ouviu.push({ evento: m.payload.event, ...m.payload.payload }); };
        await new Promise(ok => { ws.onopen = ok; });
        mandar('phx_join', { config: { broadcast: { self: false }, presence: { key: id } } });
        marcar(avatar);
        return { ouviu, difundir, marcar, andar: a => difundir('avatar', { deId: id, avatar: { id, nome, ...a } }),
            falar: (texto, extra) => difundir('fala', { deId: id, nome, modo: 'falar', texto, x: 3, y: 3, ...extra }), sair: () => ws.close() };
    }
    const naSala = (sala = 'pub-recepcao') => [...clientes].flatMap(c => c.canais.get(`realtime:hotel-sala-${sala}`)?.meta?.nome ?? []).sort();
    const ver = c => c.lista.findLast(m => m.pessoas)?.pessoas ?? [], doSite = c => ver(c).filter(p => p.nome.endsWith(' (site)')), falas = c => c.lista.filter(m => m.texto).map(m => `${m.nome}: ${m.texto}`);
    const dizer = (c, corpo) => chamar(chat, pedido({ chave: c.chave, modo: 'falar', x: 1, y: 1, ...corpo }));
    const mexer = (c, corpo, remoteAddress = '127.0.0.1') => chamar(presenca, Object.assign(pedido({ chave: c.chave, ...corpo }), { socket: { remoteAddress } }));
    definirBanco(abrirBanco(':memory:'));
    const [ana, bia] = await Promise.all(['ana', 'bia'].map(cadastrar)), pastaAgentes = fs.mkdtempSync(path.join(os.tmpdir(), 'agentes-')), rapida = { espera: 10, batida: 5000, pastaAgentes };
    process.on('exit', () => fs.rmSync(pastaAgentes, { recursive: true, force: true }));

    // Desligada, sem configuração ou com chave secreta, não abre conexão nenhuma
    {
        const avisar = console.warn, jwt = role => `a.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.b`;
        console.warn = () => {};
        for (const e of [{}, { ...env, PONTE_SITE: '0' }, { PONTE_SITE: '1' }, { ...env, PONTE_CHAVE: 'sb_secret_x' }, { ...env, PONTE_CHAVE: jwt('service_role') }]) {
            ligarPonte(e, rapida);
            const a = await noChat(ana, 'pub-recepcao');
            assert.equal((await dizer(a, { texto: 'só aqui' })).status, 204); a.sair();
        }
        console.warn = avisar;
        await calma(); assert.equal(abertas, 0);
    }
    ligarPonte(env, rapida);

    // Entrar: um vê o outro com nome e roupa. Quarto particular não vai para o site.
    const particular = await noChat(ana, 'quarto-da-ana'); await calma(); assert.equal(abertas, 0); particular.sair();
    const a = await noChat(ana, 'pub-recepcao', '&figura=hd-180-2&x=1&y=1&app=1');
    await ate(() => naSala().join() === 'ana', 'ana aparece no site');
    const cris = await noSite('h-cris', 'Cris');
    await ate(() => doSite(a).length === 1, 'cris aparece no hotel');
    const fantasma = doSite(a)[0];
    assert.deepEqual([fantasma.nome, fantasma.contaId, fantasma.avatar], ['Cris (site)', null, { x: 3, y: 3, dir: 2, figura: 'hd-180-1', lema: 'oi' }]);
    assert.notEqual(fantasma.id, 'h-cris', 'o id daqui não é escolhido por quem está no site');
    await ate(() => cris.ouviu.some(m => m.avatar?.figura === 'hd-180-2'), 'quem chega recebe como a ana está agora');
    assert(!JSON.stringify(pedidos).includes(ana.id), 'a conta não sai do hotel');

    // Andar e dançar, nos dois sentidos. Republicar a presença não tira ninguém da sala.
    await mexer(a, { x: 1, y: 1, danca: 3, destino: [4, 4], placa: 2 });
    await ate(() => cris.ouviu.some(m => m.avatar?.destino), 'o site vê andar');
    const passo = cris.ouviu.findLast(m => m.avatar?.destino);
    assert.deepEqual([passo.avatar.id, passo.avatar.nome, passo.avatar.danca, passo.avatar.destino, 'placa' in passo.avatar], [passo.deId, 'ana', 3, [4, 4], false]);
    a.lista.length = 0;
    cris.andar({ x: 3, y: 3, danca: 2, dir: 4, noChao: true, destino: [5, 5] }); cris.marcar({ x: 3, y: 3, figura: 'hd-180-1' });
    await ate(() => a.lista.some(m => m.avatar), 'o hotel vê andar'); await calma();
    assert.deepEqual(a.lista, [{ avatar: { id: fantasma.id, nome: 'Cris (site)', x: 3, y: 3, destino: [5, 5], dir: 4, danca: 2, noChao: true } }]);
    assert.equal(pedidos.filter(p => p.event === 'presence' && p.payload.payload.nome === 'ana').length, 1, 'a presença daqui é publicada uma vez só');

    // Conversa, sem eco, com dois jogadores daqui na mesma sala
    const b = await noChat(bia, 'pub-recepcao');
    await ate(() => naSala().join() === 'Cris,ana,bia', 'cada um tem a própria presença');
    assert.deepEqual(doSite(b).map(p => [p.avatar.x, p.avatar.y]), [[5, 5]], 'quem chega depois vê a pessoa onde ela parou');
    assert.equal((await dizer(a, { texto: 'oi site' })).status, 204); assert.equal((await dizer(b, { texto: 'olá', modo: 'gritar' })).status, 204);
    cris.falar(' oi hotel ');
    await ate(() => falas(a).length === 3 && falas(b).length === 3 && cris.ouviu.filter(m => m.evento === 'fala').length === 2, 'as falas chegam'); await calma();
    for (const c of [a, b]) { assert.deepEqual(falas(c), ['ana: oi site', 'bia: olá', 'Cris (site): oi hotel']); assert.equal(doSite(c).length, 1); assert.equal(ver(c).length, 3); }
    assert.deepEqual(cris.ouviu.filter(m => m.evento === 'fala').map(m => [m.nome, m.modo, m.texto]), [['ana', 'falar', 'oi site'], ['bia', 'gritar', 'olá']]);

    // Com quem está no site só dá para conversar, e ele não vira dono de nada
    const recusas = [dizer(a, { modo: 'sussurrar', texto: 'psiu', para: fantasma.id }), chamar(interacao, pedido({ chave: a.chave, tipo: 'beijar', para: fantasma.id })),
        chamar(trocaRede, pedido({ acao: 'iniciar', chave: a.chave, paraId: fantasma.id })), chamar(trocaRede, pedido({ acao: 'iniciar', chave: a.chave, paraNome: 'cris (site)' })),
        chamar(amizade, pedido({ acao: 'pedir', para: 'Cris (site)' }, ana.token)), chamar(mensagens, pedido({ para: 'Cris (site)', texto: 'oi' }, ana.token)),
        chamar(economia, pedido({ acao: 'presentear', para: 'Cris (site)', classe: 'sofa' }, ana.token))];
    for (const r of await Promise.all(recusas)) { assert(r.status === 400 || r.status === 409); assert.match(r.body.erro, /está no site/); }
    await calma(); assert(!JSON.stringify(cris.ouviu).includes('psiu'));

    // O agente de IA não vai para o site, nem o que ele fala
    process.env.AGENTES_DONO = 'ana';
    definirMotor('claude', { pedir: async () => 'resposta do agente', async sair() {} });
    await chamar(agente, pedido({ chave: a.chave, tipo: 'claude', texto: 'trabalhe' }, ana.token));
    await ate(() => falas(a).includes('Claude: resposta do agente'), 'o agente responde aqui'); await calma();
    assert(!/Claude|resposta do agente/.test(JSON.stringify(cris.ouviu)) && naSala().join() === 'Cris,ana,bia');
    await chamar(agente, pedido({ chave: a.chave, tipo: 'claude', texto: 'sair' }, ana.token)); delete process.env.AGENTES_DONO;

    // Agentes cadastrados: os daqui vão só com nome, roupa e se são por API; os do site viram boneco aqui e saem com o dono
    {
        const guardar = (id, SalaId, Provedor) => { fs.mkdirSync(path.join(pastaAgentes, id)); fs.writeFileSync(path.join(pastaAgentes, id, 'agente.json'), JSON.stringify({ Id: id, Nome: `Ag ${id}`, SalaId, Provedor, Figura: 'hd-180-1', SessaoId: 'segredo' })); };
        guardar('a1', 'pub-recepcao', 'codex'); guardar('a2', 'pub-recepcao', 'groq'); guardar('a3', 'quarto-da-ana', 'codex');
        const dora = await noSite('h-dora', 'Dora'); await ate(() => dora.ouviu.some(m => m.evento === 'agentes'), 'quem chega recebe os agentes daqui');
        const { dono, deId, lista } = dora.ouviu.findLast(m => m.evento === 'agentes');
        assert.match(dono, /^pc-[0-9a-f]{16}$/); assert.match(deId, /^exe-/);
        assert.deepEqual(lista, [{ id: 'a1', nome: 'Ag a1', figura: 'hd-180-1', api: false }, { id: 'a2', nome: 'Ag a2', figura: 'hd-180-1', api: true }]);
        const robo = (id, casa) => ({ id, nome: `R${id}`, figura: 'hd-180-3', casa }), contar = lista => dora.difundir('agentes', { deId: 'h-dora', dono: 'h-dora', lista });
        contar([robo('x', [2, 2]), null, { id: 7 }]); await ate(() => doSite(a).some(p => p.nome === 'Rx (site)'), 'o agente do site aparece aqui');
        const x = doSite(a).find(p => p.nome === 'Rx (site)'); assert.deepEqual([x.contaId, x.avatar.x, x.avatar.y, x.avatar.lema], [null, 2, 2, 'Agente de IA']);
        contar([robo('x', [4, 2])]); await ate(() => a.lista.some(m => m.avatar?.id === x.id && m.avatar.destino?.join() === '4,2'), 'o agente do site anda');
        dora.difundir('agentes-quarto', { deId: 'h-dora', tipo: 'fala', agente: 'x', texto: 'sou o x' }); await ate(() => falas(a).includes('Rx (site): sou o x'), 'o agente do site fala');
        contar(Array.from({ length: 30 }, (_, i) => robo(`m${i}`, [1, 1]))); await ate(() => doSite(a).filter(p => /^Rm/.test(p.nome)).length === 10, 'limite de agentes por sala');
        contar([robo('x', [4, 2]), { ...robo('y', [5, 2]), api: true }]); await ate(() => doSite(a).filter(p => /^R/.test(p.nome)).length === 2, 'lista trocada');
        // O .exe conta onde os agentes daqui estão, e só a fala solta deles vai
        await mexer(a, { tipo: 'agentes', lista: [{ id: 'a1', casa: [6, 6] }, { id: 'a2', casa: [999, 1] }, null] });
        await ate(() => dora.ouviu.findLast(m => m.evento === 'agentes')?.lista[0].casa?.join() === '6,6', 'o site sabe onde o agente está'); assert(!('casa' in dora.ouviu.findLast(m => m.evento === 'agentes').lista[1]));
        assert.equal((await mexer(a, { tipo: 'agente-fala', agente: 'a1', texto: 'da rede' }, '192.168.0.9')).status, 403); await mexer(a, { tipo: 'agente-fala', agente: 'a3', texto: 'de outra sala' }); await mexer(a, { tipo: 'agente-fala', agente: 'a1', texto: 'bom dia' });
        await ate(() => dora.ouviu.some(m => m.evento === 'agentes-quarto'), 'o agente daqui fala no site'); assert.deepEqual(dora.ouviu.filter(m => m.evento === 'agentes-quarto').map(m => [m.agente, m.texto, m.dono]), [['a1', 'bom dia', dono]]);
        // O dono sai: ficam na sala, com off, menos o de API; e a lembrança passa para o próximo servidor
        const agentesNaSala = () => ver(a).filter(p => p.avatar?.lema === 'Agente de IA').map(p => `${p.nome} ${p.avatar.solto}`).sort().join();
        a.lista.length = 0; dora.sair(); await ate(() => agentesNaSala() === 'Rx (off) true,Ry (site) true', 'dono fora');
        assert.equal(JSON.parse(fs.readFileSync(path.join(pastaAgentes, 'fora.json')))[0][1]['h-dora'].lista.length, 2);
        const volta = await noSite('h-dora', 'Dora'); await ate(() => a.lista.some(m => m.avatar?.nome === 'Rx (site)' && m.avatar.solto === false), 'dono voltou');
        volta.difundir('agentes', { deId: 'h-dora', dono: 'h-dora', lista: [] }); volta.sair(); await ate(() => doSite(a).length === 1 && !agentesNaSala(), 'o dono tirou os agentes');
        for (const id of ['a1', 'a2', 'a3']) fs.rmSync(path.join(pastaAgentes, id), { recursive: true });
    }

    // Mensagem inválida: nada chega torto, nem se passa por outra pessoa
    a.lista.length = 0;
    for (const [texto, extra] of [['x'.repeat(121)], ['quebra\nde linha'], [''], [7], [null], ['oi', { modo: 'sussurrar' }], ['oi', { modo: 'wired' }], ['oi', { para: 'x' }], ['oi', { deId: 'h-ninguem' }], ['oi', { deId: a.id }]]) cris.falar(texto, extra);
    for (const lixo of [null, 7, 'x', [], {}, { deId: null }, { deId: { a: 1 } }]) for (const evento of ['fala', 'avatar', 'agentes', 'agentes-quarto', 'salaEvento', 'moderacao']) cris.difundir(evento, lixo);
    cris.andar(null);
    cris.andar({ id: a.id, x: 1e9, y: 'a', z: null, dir: 11, danca: 9, base: 'voar', gesto: 'a\nb', figura: 'x'.repeat(201), lema: 'l'.repeat(50), handitem: -1, efeitoId: 1.5, noChao: 1, destino: [1, 99], contaId: ana.id });
    await ate(() => a.lista.some(m => m.avatar?.lema), 'o que é válido passa'); await calma();
    assert.deepEqual(falas(a), []); assert(a.lista.every(m => m.avatar));
    assert.deepEqual(a.lista.at(-1).avatar, { id: fantasma.id, nome: 'Cris (site)', dir: 3, lema: 'l'.repeat(38) });

    // Excesso de mensagens, e o nome não imita conta daqui nem esconde letras
    a.lista.length = 0;
    for (let i = 0; i < 9; i++) cris.falar(`fala ${i}`);
    for (let i = 0; i < 60; i++) cris.andar({ x: 1, y: i % 9 });
    const falsa = await noSite('h-falsa', 'ana\u202E\n: '); await ate(() => doSite(a).length === 2, 'segunda pessoa do site'); await calma();
    assert(falas(a).length > 0 && falas(a).length <= 5); assert(a.lista.filter(m => m.avatar).length <= 20);
    assert.deepEqual(ver(a).map(p => p.nome).sort(), ['Cris (site)', 'ana', 'ana (site)', 'bia']);
    falsa.sair(); await ate(() => doSite(a).length === 1, 'quem sai do site some daqui');

    // Sala cheia de gente do site ainda tem vaga para as contas daqui
    const multidao = await Promise.all(Array.from({ length: 35 }, (_, i) => noSite(`h-${i}`, `P${i}`)));
    await ate(() => doSite(a).length === 30, 'limite por sala'); await calma(); assert.equal(doSite(a).length, 30);
    assert.equal((await chamar(salasAcesso, pedido({ acao: 'entrar', sala: 'pub-recepcao' }, bia.token))).status, 200);
    multidao.forEach(p => p.sair()); await ate(() => doSite(a).length === 1, 'a multidão saiu');

    // Queda: o jogo daqui segue, os fantasmas somem e a volta refaz canal e presença
    recusar = true; for (const c of clientes) c.socket.destroy();
    await ate(() => doSite(a).length === 0, 'sem ligação, ninguém do site fica parado na sala');
    b.lista.length = 0; await mexer(a, { x: 4, y: 4, destino: [6, 6] }); assert.equal((await dizer(a, { texto: 'sem site' })).status, 204);
    assert.deepEqual(falas(b), ['ana: sem site']);
    await calma(); recusar = false;
    await ate(() => naSala().join() === 'ana,bia', 'volta sozinha');
    const volta = pedidos.findLast(p => p.event === 'presence' && p.payload.payload.nome === 'ana').payload.payload;
    assert.deepEqual([volta.avatar.x, volta.avatar.y, volta.sala], [6, 6, 'pub-recepcao']);
    const cris2 = await noSite('h-cris', 'Cris'); await ate(() => doSite(a).length === 1 && doSite(b).length === 1, 'cris volta'); await calma();
    assert(!JSON.stringify(cris2.ouviu).includes('sem site'), 'fala antiga não é reenviada');

    // Trocar de nome aparece no site sem republicar a presença
    await chamar(conta, pedido({ acao: 'salvar', estado: { nome: 'Bia Nova' } }, bia.token));
    await ate(() => cris2.ouviu.some(m => m.avatar?.nome === 'Bia Nova'), 'nome novo no site');

    // Quem escutava a sala sai: o outro assume sem perder nem repetir
    const antes = doSite(b)[0].id; a.sair();
    await ate(() => naSala().join() === 'Cris,bia', 'ana some do site');
    cris2.falar('ainda aí?'); await ate(() => falas(b).includes('Cris (site): ainda aí?'), 'a bia passa a escutar'); assert.equal(doSite(b)[0].id, antes);

    // Trocar de sala e sair
    b.sair(); const cafe = await noChat(bia, 'pub-cafe');
    await ate(() => naSala().join() === 'Cris' && naSala('pub-cafe').join() === 'Bia Nova', 'a bia mudou de sala');
    assert.deepEqual(doSite(cafe), []); assert.equal((await chamar(salasEstado, consulta('/salas-estado'))).body.lotacao['pub-recepcao'], undefined, 'sem ninguém daqui, não sobra fantasma');
    cafe.sair(); cris2.sair(); await ate(() => clientes.size === 0, 'todas as conexões fecham');

    // Conexão que morre calada: sem resposta ao sinal, liga de novo
    falso.mudo = true; ligarPonte(env, { espera: 10, batida: 40 }); const ligacoes = abertas, c = await noChat(ana, 'pub-arena');
    await ate(() => abertas >= ligacoes + 2, 'percebe a conexão morta'); c.sair(); await ate(() => clientes.size === 0, 'fim');
    falso.mudo = false;

    // Ligação direta (PONTE_DIRETO): o Supabase só apresenta; passos e falas não passam por ele
    {
        const rtc = await import('node-datachannel');
        ligarPonte({ ...env, PONTE_DIRETO: '1' }, { ...rapida, stun: [] }); await import('node-datachannel'); await calma();
        const d = await noChat(ana, 'pub-recepcao'); await ate(() => naSala().join() === 'ana', 'ana entrou');
        const dani = await noSite('h-dani', 'Dani', 'pub-recepcao', { x: 3, y: 3 }, { direto: true });
        await ate(() => dani.ouviu.some(m => m.evento === 'direto'), 'a ponte oferece a ligação');
        const { oferta, deId, para } = dani.ouviu.find(m => m.evento === 'direto'), direto = []; assert.equal(para, 'h-dani');
        const pc = new rtc.PeerConnection('dani', { iceServers: [] }); let canal;
        pc.onDataChannel(c => { canal = c; c.onMessage(m => direto.push(JSON.parse(m))); });
        pc.onGatheringStateChange(e => { if (e === 'complete') dani.difundir('direto', { deId: 'h-dani', para: deId, resposta: pc.localDescription().sdp }); });
        pc.setRemoteDescription(oferta, 'offer');
        await ate(() => canal?.isOpen(), 'ligou direto'); await calma();
        const noSupabase = () => pedidos.filter(p => p.event === 'broadcast').length, inicio = noSupabase();
        await mexer(d, { x: 1, y: 1, destino: [4, 4] }); await dizer(d, { texto: 'direto daqui' });
        await ate(() => direto.some(m => m.payload.texto === 'direto daqui') && direto.some(m => m.payload.avatar?.destino?.join() === '4,4'), 'o site recebe direto');
        const mandar = (event, payload) => canal.sendMessage(JSON.stringify({ event, payload }));
        // Por aqui só entra andar e falar, sempre em nome de quem está ligado
        d.lista.length = 0; canal.sendMessage('{torto'); canal.sendMessage('null'); mandar('moderacao', { acao: 'banir' }); mandar('fala', { deId, modo: 'falar', texto: 'sou a ana?' }); mandar('avatar', { avatar: { destino: [5, 5] } });
        await ate(() => d.lista.some(m => m.avatar), 'o hotel recebe direto');
        assert.deepEqual(falas(d), ['Dani (site): sou a ana?']); assert.equal(d.lista.length, 2); assert.equal(noSupabase(), inicio, 'nada passou pelo Supabase');
        // Quem exagera perde a ligação direta, e a conversa segue pelo Supabase
        for (let i = 0; i < 100 && canal.isOpen(); i++) mandar('avatar', { avatar: { x: 1, y: 1 } });
        await ate(() => !canal.isOpen(), 'exagero desliga'); await calma();
        await dizer(d, { texto: 'pelo Supabase' }); await ate(() => dani.ouviu.some(m => m.texto === 'pelo Supabase'), 'segue pelo Supabase');
        assert(!d.lista.some(m => m.pessoas), 'a Dani não saiu da sala'); pc.close(); d.sair(); dani.sair(); await ate(() => clientes.size === 0, 'fim da ligação direta'); rtc.cleanup();
    }
    ligarPonte({}); falso.close();

    // O site manda a dança por número (0 a 4)
    for (const pasta of ['docs', 'fonte-v4.00/assets']) {
        const [trecho] = fs.readFileSync(path.join(import.meta.dirname, pasta, 'hotel/ponte-mobile.js'), 'utf8').match(/if \(Number\.isInteger\(corpo\.danca\)[^;]+;/);
        const passa = danca => new Function('corpo', `const av = {}; ${trecho} return av.danca;`)({ danca });
        assert.deepEqual([0, 4, 5, -1, 1.5, true, '2'].map(passa), [0, 4, undefined, undefined, undefined, undefined, undefined]);
    }
}
{   // Site: :sussurrar acha o nome mais comprido de quem está na sala; o resto é fala comum.
    const { lerFala } = await import('./docs/hotel/chat.js'), sala = [{ id: 1, nome: 'Ana' }, { id: 2, nome: 'Ana Maria' }];
    const ler = t => { const r = lerFala(t, sala); return [r.modo, r.para?.id, r.texto]; };
    assert.deepEqual(ler(':sussurrar ana maria oi'), ['sussurrar', 2, 'oi']);
    assert.deepEqual(ler(':sussurrar Ana oi'), ['sussurrar', 1, 'oi']);
    assert.equal(ler(':sussurrar Anabela oi')[1], undefined);
    assert.deepEqual(ler(':gritar ei'), ['gritar', undefined, 'ei']);
    assert.deepEqual(ler(':sentar'), ['falar', undefined, ':sentar']);
}
console.log('ok');
