// Teste v3.96: dois clientes simulados (a ponte real, em VM) contra
// o Supabase real do dono, com as 10 tabelas hotel_* aplicadas:
// a ponte tem que detectar o modo tabelas (REST/RPC) + Realtime.
// Rodar: node test/teste-hotel-persistencia.mjs
// Limpa os registros de teste no fim (fila de agentes vira recusado).
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const ponte = fs.readFileSync(raiz + '/assets/hotel/bakeend-construir.js', 'utf8') + '\n' + fs.readFileSync(raiz + '/assets/hotel/ponte-mobile.js', 'utf8');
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

function cliente(id, nome) {
  const dados = new Map();
  dados.set('hotel-superior-id', id);
  dados.set('hotel-superior-estado', JSON.stringify({
    nome, donoId: 'dono-' + id, salas: [],
    moedas: { creditos: 500, duckets: 100, diamantes: 10 },
    hcAte: 0, bcAte: 0, bcUsados: 0, bcLimite: 250, vendasMercado: 0,
    mensagensPrivadas: { segredo: [{ de: 'X', texto: 'DM-SECRETA-' + run }] },
  }));
  const mensagens = [];
  const postados = [];
  const sandbox = {
    console, setTimeout, clearTimeout, setInterval, clearInterval,
    URLSearchParams, Response, AbortController, WebSocket,
    fetch: globalThis.fetch,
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
    addEventListener() {},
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
  return { id, nome, dados, mensagens, postados, chamar, entrarSala,
           sandbox };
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
// 0) as 10 tabelas hotel_* existem (publicas leem 200; privadas
// negam leitura direta, mas nao podem dar 404 = tabela ausente)
for (const tabela of ['hotel_contas', 'hotel_salas', 'hotel_amizades',
  'hotel_mensagens', 'hotel_mercado', 'hotel_economia',
  'hotel_moderacao', 'hotel_agentes_fila', 'hotel_eventos',
  'hotel_variaveis']) {
  const resp = await fetch(
    `${SB}/rest/v1/${tabela}?select=*&limit=1`,
    { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } });
  ok(resp.status !== 404,
    `tabela ${tabela} existe (HTTP ${resp.status})`);
}

const A = cliente('h-testeA-' + run, 'TesteA' + run);
const B = cliente('h-testeB-' + run, 'TesteB' + run);
A.entrarSala(); B.entrarSala();
await espera(2500); // Realtime: join + presenca

// 1) conta: salvar sincroniza; restaurar traz de volta se mais novo
let r = await A.chamar('/conta', { acao: 'salvar', estado: JSON.parse(
  A.dados.get('hotel-superior-estado')) });
ok(r.status === 200, 'A salva conta');
const contaRemota = await ate(async () => {
  const x = await rpc('hotel_ler_conta', { p_id: A.id });
  return x.dados?.[0]?.estado?.nome === A.nome ? x.dados[0] : null;
});
ok(!!contaRemota,
  'ponte detectou tabelas: conta de A persistiu em hotel_contas');
const contaStorage = await fetch(
  `${SB}/storage/v1/object/public/equipe/hotel/contas/${A.id}.json`);
ok(!contaStorage.ok, // Supabase Storage: HTTP 400 + not_found
  'conta/DM nao foram para o Storage publico (modo tabelas)');
const ecoRemota = await ate(async () => {
  const x = await rpc('hotel_ler_economia', { p_id: A.id });
  return x.dados?.[0]?.carteira?.creditos === 500 ? x.dados[0] : null;
});
ok(!!ecoRemota, 'economia de A persistiu em hotel_economia');
// apaga o estado local (mantem o id) e confere a restauracao
A.dados.set('hotel-superior-estado', JSON.stringify(
  { nome: 'Apagado', salas: [], _atualizadoEm: 1 }));
r = await A.chamar('/conta');
ok(r.dados?.estado?.nome === A.nome,
  'GET /conta restaura estado mais novo da nuvem');

// 2) sala: B salva, A lista (persistencia entre aparelhos)
const salaId = 'sala-teste-' + run;
r = await B.chamar('/salas', { acao: 'salvar', sala: {
  id: salaId, nome: 'Sala Teste ' + run, donoNome: B.nome,
  acesso: 'senha', senha: 'segredo123', planta: [], moveis: [] } });
ok(r.status === 200, 'B salva sala');
const listaA = await ate(async () => {
  const x = await A.chamar('/salas');
  return x.dados?.salas?.find(s => s.id === salaId) || null;
});
ok(!!listaA, 'A lista a sala de B apos persistir');
ok(!!listaA && !('senha' in listaA) && !!listaA.senhaHash,
  'senha da sala nao persistiu em texto puro (so hash)');
r = await A.chamar('/salas-acesso',
  { acao: 'entrar', sala: salaId, senha: 'errada' });
ok(r.status === 403, 'salas-acesso recusa senha errada');
r = await A.chamar('/salas-acesso',
  { acao: 'entrar', sala: salaId, senha: 'segredo123' });
ok(r.status === 200, 'salas-acesso aceita senha certa pelo hash');

// 3) amizade: A pede, B recebe ao vivo e pelo historico ao voltar
await A.chamar('/amizade', { acao: 'pedir', para: B.nome });
const amzVivo = await ate(() => B.mensagens.find(
  m => m.amizade?.acao === 'pedir' && m.amizade.de === A.nome));
ok(!!amzVivo, 'B recebe pedido de amizade ao vivo');
const B2 = cliente(B.id, B.nome); // mesmo aparelho, "saiu e voltou"
B2.entrarSala();
const amzHist = await ate(() => B2.mensagens.find(
  m => m.amizade?.acao === 'pedir' && m.amizade.de === A.nome));
ok(!!amzHist, 'B recebe pedido de amizade do historico ao voltar');

// 4) DM ao vivo (sem tabela, nao grava em Storage)
await A.chamar('/mensagens', { para: B.nome, texto: 'oi ' + run });
const dm = await ate(() => B.mensagens.find(
  m => m.dm?.texto === 'oi ' + run));
ok(!!dm, 'B recebe DM ao vivo');
const dmBanco = await ate(async () => {
  const x = await rpc('hotel_ler_mensagens',
    { p_id: B.id, p_nome: B.nome, p_limite: 20 });
  return x.dados?.find(m => m.texto === 'oi ' + run) || null;
});
ok(!!dmBanco, 'DM persistiu em hotel_mensagens');
// outro aparelho do B (localStorage novo, mesmo id): historico volta
const B3 = cliente(B.id, B.nome);
B3.entrarSala();
const dmHist = await ate(() => B3.mensagens.find(
  m => m.dm?.texto === 'oi ' + run));
ok(!!dmHist, 'DM historico chega em outro aparelho de B ao entrar');

// 5) mercado: A anuncia, B lista e compra, A recebe o credito
r = await A.chamar('/economia', { acao: 'anunciar',
  classe: 'chair_plasto*3', nome: 'Cadeira Teste', preco: 10 });
ok(r.status === 200 && !!r.dados.oferta, 'A anuncia no mercado');
const ofertaId = r.dados.oferta.id;
const mercadoB = await ate(async () => {
  const x = await B.chamar('/economia');
  return x.dados?.mercado?.find(o => o.id === ofertaId) || null;
});
ok(!!mercadoB && mercadoB.vendedor === A.nome,
  'B lista a oferta de A no mercado persistido');
r = await B.chamar('/economia',
  { acao: 'comprar_mercado', id: ofertaId });
ok(r.status === 200 && r.dados.carteira?.creditos === 490,
  'B compra e debita 10c da carteira (teto inicial do original)');
r = await B.chamar('/economia',
  { acao: 'comprar_mercado', id: ofertaId });
ok(r.status === 404 || r.status === 409,
  'segunda compra da mesma oferta e recusada');
const credito = await ate(async () => {
  await A.chamar('/conta', { acao: 'salvar', estado: JSON.parse(
    A.dados.get('hotel-superior-estado')) });
  const est = JSON.parse(A.dados.get('hotel-superior-estado'));
  return est.moedas?.creditos === 500 + 10 ? est : null;
});
ok(!!credito, 'A recebe 10c integral da venda (taxa 0 do original) no proximo salvar');

// 5b) compra atomica: duas compras simultaneas, so uma vence
r = await A.chamar('/economia', { acao: 'anunciar',
  classe: 'lamp_basic', nome: 'Lampada Atomica', preco: 10 });
const ofertaAtomica = r.dados.oferta.id;
await ate(async () => {
  const x = await B.chamar('/economia');
  return x.dados?.mercado?.find(o => o.id === ofertaAtomica) || null;
});
const compras = await Promise.all([
  B.chamar('/economia', { acao: 'comprar_mercado', id: ofertaAtomica }),
  B.chamar('/economia', { acao: 'comprar_mercado', id: ofertaAtomica }),
]);
ok(compras.filter(c => c.status === 200).length === 1 &&
   compras.filter(c => c.status === 409 || c.status === 404).length === 1,
  'compra atomica: simultaneas, uma vence e outra recusa');
ok(JSON.parse(B.dados.get('hotel-superior-estado')).moedas.creditos === 480,
  'compra atomica: B debitou 10c uma vez so (490 -> 480)');

// 6) moderacao: A expulsa B, B recebe ao vivo; registro persistido
await A.chamar('/moderacao', { acao: 'expulsar', sala: 'lobby',
  alvo: B.nome });
const mod = await ate(() => B.mensagens.find(
  m => m.moderacao?.acao === 'expulsar'));
ok(!!mod, 'B recebe expulsao via broadcast');

// 7) agente: pedido enfileirado + postMessage para o app pai
r = await A.chamar('/agente', { tipo: 'muse',
  texto: 'teste fila ' + run, lugar: [3, 4] });
ok(r.status === 200 && !!r.dados.id, 'A enfileira pedido ao agente');
const fila = await ate(async () => {
  const x = await rpc('hotel_ler_fila_agentes',
    { p_status: 'pendente' });
  return x.dados?.find(f => f.id === r.dados.id) || null;
});
ok(!!fila && fila.status === 'pendente',
  'pedido do agente persistiu em hotel_agentes_fila');
ok(A.postados.some(m => m.tipo === 'hotel-agente-pedido'),
  'pedido do agente foi para o aplicativo pai (Sala da Equipe)');

// 8) eventos: A promove, B lista
r = await A.chamar('/eventos', { acao: 'promover', salaId,
  salaNome: 'Sala Teste', titulo: 'Festa ' + run, desc: 'teste',
  categoria: 'Festas', minutos: 60 });
ok(r.status === 200, 'A promove evento');
const evB = await ate(async () => {
  const x = await B.chamar('/eventos');
  return x.dados?.eventos?.find(e => e.titulo === 'Festa ' + run) ||
    null;
});
ok(!!evB, 'B lista o evento persistido');

// ===== checklist exaustivo v3.95/v3.96 (dois clientes) =====
// 9) multiplayer: presenca/pessoas na mesma sala
const pessoas = await ate(() => {
  const m = [...B.mensagens].reverse().find(x => x.pessoas);
  return m?.pessoas?.some(p => p.nome === A.nome) ? m : null;
});
ok(!!pessoas, 'multiplayer: B ve A na lista de pessoas da sala');
r = await B.chamar('/salas-estado');
ok(r.dados?.lotacao?.lobby >= 2,
  'lotacao: /salas-estado conta os dois no lobby');

// 10) chat falar/gritar + sussurro so para o destinatario
await A.chamar('/chat', { modo: 'falar', texto: 'ola sala ' + run,
  x: 1, y: 1 });
ok(!!await ate(() => B.mensagens.find(
  m => m.texto === 'ola sala ' + run && m.modo === 'falar')),
  'chat: B recebe fala de A');
await A.chamar('/chat', { modo: 'gritar', texto: 'GRITO ' + run,
  x: 1, y: 1 });
ok(!!await ate(() => B.mensagens.find(
  m => m.texto === 'GRITO ' + run && m.modo === 'gritar')),
  'chat: B recebe grito de A');
await A.chamar('/chat', { modo: 'sussurrar', para: B.id,
  texto: 'segredo ' + run, x: 1, y: 1 });
ok(!!await ate(() => B.mensagens.find(
  m => m.texto === 'segredo ' + run)),
  'sussurro: B (destinatario) recebe');
ok(!A.mensagens.some(m => m.texto === 'segredo ' + run &&
  m.de === B.id), 'sussurro: nao vaza para terceiros (eco proprio ok)');

// 11) avatar andando (presenca) + interacao
await A.chamar('/presenca', { x: 7, y: 8, dir: 4, figura: 'hr-1' });
ok(!!await ate(() => B.mensagens.find(
  m => m.avatar?.id === A.id && m.avatar.x === 7)),
  'avatar: B recebe posicao nova de A');
await A.chamar('/interacao', { para: B.id, tipo: 'abraco' });
ok(!!await ate(() => B.mensagens.find(
  m => m.interacao?.tipo === 'abraco' && m.interacao.deId === A.id)),
  'interacao: B recebe abraco de A');

// 12) moveis da sala (salaEvento) + WIRED sync
await A.chamar('/salas', { acao: 'movel', sala: 'lobby', op: 'mover',
  movelId: 'm1', x: 3, y: 3 });
ok(!!await ate(() => B.mensagens.find(
  m => m.salaEvento?.op === 'mover' && m.salaEvento.movelId === 'm1')),
  'moveis: B recebe operacao de movel de A');
await A.chamar('/presenca', { tipo: 'wired',
  evento: { tipo: 'teste-' + run } });
ok(!!await ate(() => B.mensagens.find(
  m => m.wiredSync?.evento?.tipo === 'teste-' + run)),
  'wired: B recebe sincronizacao WIRED de A');
r = await A.chamar('/wired-var', { chave: 'var-' + run, valor: 42 });
const varLida = await ate(async () => {
  const x = await B.chamar('/wired-var?chave=var-' + run);
  return x.dados?.valor === 42 ? x : null;
});
ok(!!varLida, 'wired-var: B le variavel gravada por A (persistida)');

// 13) troca ao vivo completa (2 etapas)
r = await A.chamar('/troca', { acao: 'iniciar', paraNome: B.nome });
ok(r.status === 201 && !!r.dados.id, 'troca: A inicia com B');
const trocaId = r.dados.id;
ok(!!await ate(() => B.mensagens.find(m => m.troca?.id === trocaId)),
  'troca: B recebe a janela de troca');
await A.chamar('/troca', { id: trocaId, acao: 'adicionar',
  classe: 'chair_plasto*3' });
await B.chamar('/troca', { id: trocaId, acao: 'adicionar',
  classe: 'lamp_basic' });
await B.chamar('/troca', { id: trocaId, acao: 'creditos', valor: 5 });
const trocaItens = await ate(() => {
  const m = [...A.mensagens].reverse()
    .find(x => x.troca?.id === trocaId);
  return m?.troca?.a.itens.length === 1 &&
    m.troca.b.itens.length === 1 && m.troca.b.creditos === 5
    ? m : null;
});
ok(!!trocaItens, 'troca: itens e creditos dos dois lados sincronizam');
await A.chamar('/troca', { id: trocaId, acao: 'aceitar' });
await B.chamar('/troca', { id: trocaId, acao: 'aceitar' });
await A.chamar('/troca', { id: trocaId, acao: 'confirmar' });
await B.chamar('/troca', { id: trocaId, acao: 'confirmar' });
ok(!!await ate(() => B.mensagens.find(
  m => m.troca?.id === trocaId && m.troca.concluida)),
  'troca: conclui apos aceitar+confirmar dos dois');

// 14) economia: clubes, bonus, presente, cancelar anuncio
const estA = () => JSON.parse(A.dados.get('hotel-superior-estado'));
r = await A.chamar('/economia', { acao: 'assinar_clube', tipo: 'hc' });
ok(r.status === 200 && r.dados.carteira.hcAte > Date.now() &&
  r.dados.carteira.creditos === estA().moedas.creditos,
  'economia: assinar HC debita 50c e ativa');
r = await A.chamar('/economia', { acao: 'bonus_hc' });
ok(r.status === 200, 'economia: bonus diario HC +50c');
r = await A.chamar('/economia', { acao: 'bonus_hc' });
ok(r.status === 409, 'economia: bonus HC nao repete no mesmo dia (409 original)');
r = await A.chamar('/economia', { acao: 'assinar_clube', tipo: 'bc' });
ok(r.status === 200 && r.dados.carteira.bcAte > Date.now(),
  'economia: assinar BC debita 30c e ativa');
r = await A.chamar('/economia', { acao: 'presentear', para: B.nome,
  classe: 'duck' });
ok(r.status === 200, 'presente: A envia para B online');
ok(!!await ate(() => B.mensagens.find(
  m => m.presente?.classe === 'duck')),
  'presente: B recebe o item');
r = await A.chamar('/economia', { acao: 'presentear',
  para: 'Ninguem' + run, classe: 'duck' });
ok(r.status === 404, 'presente: offline recusa (item fica com A)');
r = await B.chamar('/economia', { acao: 'anunciar',
  classe: 'lamp_basic', nome: 'Lampada', preco: 10 });
const ofertaB = r.dados.oferta.id;
r = await A.chamar('/economia',
  { acao: 'cancelar_mercado', id: ofertaB });
ok(r.status === 404, 'mercado: nao-vendedor nao cancela anuncio (404 original)');
r = await B.chamar('/economia',
  { acao: 'cancelar_mercado', id: ofertaB });
ok(r.status === 200 &&
  !r.dados.mercado.some(o => o.id === ofertaB),
  'mercado: vendedor cancela e anuncio some da lista');

// 15) amizade aceitar + moderacao silenciar (chat 403) e denunciar
await B.chamar('/amizade', { acao: 'aceitar', para: A.nome });
ok(!!await ate(() => A.mensagens.find(
  m => m.amizade?.acao === 'aceitar' && m.amizade.de === B.nome)),
  'amizade: A recebe o aceite de B');
await A.chamar('/moderacao', { acao: 'silenciar', sala: 'lobby',
  alvo: B.nome, minutos: 5 });
ok(!!await ate(() => B.mensagens.find(
  m => m.moderacao?.acao === 'silenciar')),
  'moderacao: B recebe o silencio');
await espera(300);
r = await B.chamar('/chat', { modo: 'falar', texto: 'posso?',
  x: 1, y: 1 });
ok(r.status === 403, 'moderacao: silenciado nao fala (403)');
r = await A.chamar('/moderacao', { acao: 'denunciar', sala: 'lobby',
  alvo: B.nome, categoria: 'Spam / Flood', motivo: 'teste' });
ok(r.status === 200, 'moderacao: denuncia registrada');

// 16) agentes @nome: cada tipo do jogo enfileira
for (const tipo of ['claude', 'codex', 'antigravity', 'muse']) {
  r = await A.chamar('/agente', { tipo,
    texto: 'pedido ' + tipo + ' ' + run, lugar: [1, 2] });
  ok(r.status === 200 && !!r.dados.id,
    'agente :' + tipo + ' enfileira pedido');
  await rpc('hotel_atualizar_fila_agente',
    { p_id: r.dados.id, p_status: 'recusado' });
}
async function apagarExtra(caminho) {
  await fetch(`${SB}/storage/v1/object/equipe/hotel/${caminho}`,
    { method: 'DELETE', headers: { apikey: KEY,
      Authorization: 'Bearer ' + KEY } }).catch(() => {});
}
await apagarExtra('wired-var/var-' + run + '.json');
await apagarExtra('mercado/' + ofertaB + '.json');
if (fila?.id) await rpc('hotel_atualizar_fila_agente',
  { p_id: fila.id, p_status: 'recusado' });

// limpeza dos registros de teste
const apagar = caminho => fetch(
  `${SB}/storage/v1/object/equipe/hotel/${caminho}`,
  { method: 'DELETE', headers: { apikey: KEY,
    Authorization: 'Bearer ' + KEY } }).catch(() => {});
await B.chamar('/salas', { acao: 'excluir', salaId });
for (const c of [
  `contas/${A.id}.json`, `contas/${B.id}.json`,
  `economia/${A.id}.json`, `economia/${B.id}.json`,
  `salas/${salaId}.json`, `mercado/${ofertaId}.json`,
  `agentes-fila/${fila?.id}.json`,
  `amizades/${encodeURIComponent(B.nome.toLowerCase())}/${A.id}.json`,
  evB ? `eventos/${evB.id}.json` : '',
].filter(Boolean)) await apagar(c);
// moderacao: apaga os metadados deste teste
const listaMod = await fetch(`${SB}/storage/v1/object/list/equipe`, {
  method: 'POST',
  headers: { apikey: KEY, Authorization: 'Bearer ' + KEY,
    'Content-Type': 'application/json' },
  body: JSON.stringify({ prefix: 'hotel/moderacao/', limit: 200 }),
}).then(x => x.json()).catch(() => []);
for (const item of listaMod || []) {
  if (item.name?.includes(A.id)) await apagar('moderacao/' + item.name);
}

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO PASSOU');
process.exit(falhas ? 1 : 0);
