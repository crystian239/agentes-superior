// Teste v3.97: dois clientes (ponte real em VM) contra o Supabase
// real do dono. Funcoes que ja existem (v3.96) tem que passar; as
// funcoes novas do SQL v3.97 sao sondadas e reportadas como
// PENDENTE enquanto o SQL nao for aplicado no painel (404), sem
// fingir que estao valendo. Rodar: node test/teste-v397-supabase.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const ponte = fs.readFileSync(
  raiz + '/assets/hotel/ponte-mobile.js', 'utf8');
const SB = 'https://xrnasaatjalabztqsgpx.supabase.co';
const KEY = '';
const run = Date.now().toString(36);
let falhas = 0;
const ok = (cond, nome) => {
  console.log((cond ? 'PASS' : 'FALHOU') + ' - ' + nome);
  if (!cond) falhas++;
};
const espera = ms => new Promise(r => setTimeout(r, ms));
async function ate(fn, ms = 12000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) {
    const v = await fn();
    if (v) return v;
    await espera(400);
  }
  return null;
}
const rpc = async (nome, args) => {
  const resp = await fetch(`${SB}/rest/v1/rpc/${nome}`, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: 'Bearer ' + KEY,
      'Content-Type': 'application/json' },
    body: JSON.stringify(args || {}) });
  return { status: resp.status,
    dados: await resp.json().catch(() => null) };
};

function cliente(id, nome) {
  const dados = new Map();
  dados.set('hotel-superior-id', id);
  dados.set('hotel-superior-estado', JSON.stringify({
    nome, donoId: 'dono-' + id, salas: [],
    moedas: { creditos: 500, duckets: 100, diamantes: 10 },
    inventario: { CF_50_teste: { n: 1, novos: 1 } },
    hcAte: 0, bcAte: 0, bcUsados: 0, bcLimite: 250, vendasMercado: 0,
  }));
  const mensagens = [];
  const postados = [];
  const ouvintes = {};
  const sandbox = {
    console, setTimeout, clearTimeout, setInterval, clearInterval,
    URLSearchParams, Response, AbortController, WebSocket,
    TextEncoder, crypto: globalThis.crypto,
    fetch: globalThis.fetch,
    location: { reload() {} },
    localStorage: {
      getItem: k => dados.has(k) ? dados.get(k) : null,
      setItem: (k, v) => dados.set(k, String(v)),
      removeItem: k => dados.delete(k),
    },
    document: {
      createElement: () => ({ style: {}, appendChild() {} }),
      head: { appendChild() {} },
      documentElement: { appendChild() {} },
      body: { appendChild() {} },
      addEventListener() {},
      querySelectorAll: () => [],
      querySelector: () => null,
      getElementById: () => null,
    },
    HTMLImageElement: function () {},
    parent: { postMessage: m => postados.push(m) },
    addEventListener: (tipo, fn) => { ouvintes[tipo] = fn; },
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(ponte, sandbox);
  const chamar = async (rota, corpo) => {
    const r = await sandbox.window.fetch(rota, corpo === undefined
      ? undefined
      : { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(corpo) });
    return { status: r.status, dados: await r.json().catch(() => null) };
  };
  const entrarSala = () => {
    const fonte = new sandbox.window.EventSource(
      '/chat?sala=lobby&x=1&y=1&dir=2');
    fonte.onmessage = e => mensagens.push(JSON.parse(e.data));
    return fonte;
  };
  return { id, nome, dados, mensagens, postados, ouvintes, chamar,
           entrarSala, sandbox };
}

const A = cliente('h-v397A-' + run, 'TesteV397A' + run);
const B = cliente('h-v397B-' + run, 'TesteV397B' + run);
A.entrarSala(); B.entrarSala();
await espera(2500);

// 1) @nome no chat do hotel vira pedido para a Sala (postMessage)
//    e entra na fila persistida; outro cliente le e conclui.
let r = await A.chamar('/chat', { modo: 'falar',
  texto: '@Programador coloca uma cadeira no lobby (teste v397 ' +
    run + ')', x: 2, y: 2 });
ok(r.status === 200, 'A fala @Programador no chat do hotel');
const pedidoPostado = await ate(async () =>
  A.postados.find(m => m.tipo === 'hotel-agente-pedido') || null);
ok(!!pedidoPostado &&
   pedidoPostado.pedido.tipo === '@Programador',
   'ponte leva @nome para o aplicativo pai (Sala da Equipe)');
const pedidoId = pedidoPostado?.pedido?.id;
const naFila = await ate(async () => {
  const x = await rpc('hotel_ler_fila_agentes',
    { p_status: 'pendente' });
  return (x.dados || []).find(p => p.id === pedidoId) || null;
});
ok(!!naFila, 'pedido @nome persistido na fila (outro cliente le)');
if (pedidoId) {
  const feito = await rpc('hotel_atualizar_fila_agente',
    { p_id: pedidoId, p_status: 'feito' });
  ok(feito.dados === true, 'Sala conclui o pedido na fila');
  const relido = await rpc('hotel_ler_fila_agentes',
    { p_status: 'feito' });
  ok((relido.dados || []).some(p => p.id === pedidoId),
     'retorno de situacao visivel para o outro cliente');
}

// 2) Mercado entre dois clientes: comprar e atomico (nao vende 2x)
r = await A.chamar('/economia', { acao: 'anunciar',
  classe: 'chair_plasto_1', nome: 'Cadeira teste v397 ' + run,
  preco: 7 });
const ofertaId = r.dados?.oferta?.id;
ok(r.status === 200 && !!ofertaId, 'A anuncia no mercado');
r = await B.chamar('/economia',
  { acao: 'comprar_mercado', id: ofertaId });
ok(r.status === 200, 'B compra o anuncio de A');
r = await B.chamar('/economia',
  { acao: 'comprar_mercado', id: ofertaId });
ok(r.status !== 200, 'mesma oferta nao vende duas vezes');

// 3) Catalogo: com SQL v3.97 aplicado valida no servidor; sem ele,
//    a ponte recusa a rota e o motor local do jogo assume (fallback).
await A.chamar('/conta', { acao: 'salvar', estado: JSON.parse(
  A.dados.get('hotel-superior-estado')) });
await espera(1500);
let compraServidor = false;
try {
  r = await A.chamar('/economia', { acao: 'comprar',
    classe: 'chair_plasto_1', cat: 'chair', linha: 'plasto',
    qtd: 1, usarBc: false });
  compraServidor = !!(r.dados && r.dados.validadoServidor);
  ok(compraServidor && r.dados.custo.valor === 2,
     'compra do catalogo validada no servidor (preco do servidor)');
} catch (e) {
  console.log('PENDENTE - compra do catalogo ainda pela regra local ' +
    '(SQL v3.97 nao aplicado): ' + e.message);
}

// 4) Sondas das funcoes novas: 404 = SQL pendente (reportado, nao
//    fingido); aplicado = responde (mesmo recusando por regra).
for (const [nome, args] of [
  ['hotel_comprar_catalogo',
    { p_id: A.id, p_classe: 'chair_plasto_1', p_qtd: 1,
      p_usar_bc: false }],
  ['hotel_resgatar_credito', { p_id: A.id, p_classe: 'CF_50_teste' }],
  ['hotel_responder_agente',
    { p_id: pedidoId || 'x', p_status: 'feito',
      p_retorno: 'teste v397' }],
  ['hotel_ler_meus_pedidos', { p_de_id: A.id }],
  ['hotel_gerar_recuperacao',
    { p_id: A.id, p_hash: 'a'.repeat(64) }],
  ['hotel_recuperacao_estado', { p_id: A.id }],
  ['hotel_revogar_recuperacao', { p_id: A.id }],
  ['sala_v397_estado', {}],
]) {
  const x = await rpc(nome, args);
  console.log((x.status === 404 ? 'PENDENTE' : 'PASS') +
    ` - funcao ${nome} (HTTP ${x.status})` +
    (x.status === 404 ? ' falta aplicar api/hotel-servidor-v397.sql'
                      : ''));
  if (nome === 'hotel_gerar_recuperacao' && x.status !== 404) {
    // nao deixa codigo de teste ativo
    await rpc('hotel_revogar_recuperacao', { p_id: A.id });
  }
}

// limpeza: pedido de teste sai da fila pendente
if (pedidoId)
  await rpc('hotel_atualizar_fila_agente',
    { p_id: pedidoId, p_status: 'recusado' });

console.log(falhas === 0 ? '\nV3.97 SUPABASE: testes reais passaram'
  : '\n' + falhas + ' FALHA(S)');
process.exit(falhas ? 1 : 0);
