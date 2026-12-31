// Teste de integração da SALA SEGURA contra uma equipe DESCARTÁVEL.
//
// Pré-requisito: ETAPA 1 de api/sala-segura.sql já aplicada no projeto.
// NÃO rode a etapa 2 para testar: o corte é global do projeto.
//
// Uso (código de equipe inventado só para o teste; os dados de teste
// são apagados no fim pela função sala_apagar_minha_equipe):
//   SALA_URL=https://SEU-PROJETO.supabase.co \
//   SALA_CHAVE_PUBLICA=sb_publishable_... \
//   node test/teste-sala-segura-integracao.js
//
// O que ele prova, de verdade, contra o banco:
//   dono se registra uma vez; funcionário com credencial própria posta
//   e o banco preenche o autor (autor falso no corpo é ignorado);
//   leitura não traz team_code; funcionário não registra/revoga/lê o
//   registro; tarefa criada pelo dono, situação mudada pelo responsável,
//   título protegido; revogar corta o acesso; gerar credencial nova
//   invalida a antiga; registro auditável só do dono.
'use strict';
const crypto = require('crypto');

const URL_BASE = (process.env.SALA_URL || '').replace(/\/+$/, '');
const ANON = process.env.SALA_CHAVE_PUBLICA || '';
if (!URL_BASE || !ANON) {
  console.error('Defina SALA_URL e SALA_CHAVE_PUBLICA (chave pública da sala).');
  process.exit(2);
}
const REST = URL_BASE + '/rest/v1';
// Código inventado só para esta equipe de teste (não é o da equipe real).
const CODIGO_TESTE = 'TESTE-' + crypto.randomBytes(6).toString('hex').toUpperCase();
const cred = () => 'asup_' + crypto.randomBytes(32).toString('base64url');
const credDono = cred();
let credFunc = cred();
let falhas = 0;
function ok(cond, nome) {
  console.log((cond ? 'PASS' : 'FALHOU') + ' - ' + nome);
  if (!cond) falhas++;
}
async function chamar(metodo, caminho, { credencial, codigoAntigo, corpo } = {}) {
  const headers = {
    'Content-Type': 'application/json',
    apikey: ANON,
    Authorization: 'Bearer ' + ANON,
    Prefer: 'return=representation'
  };
  if (credencial) headers['x-agent-credential'] = credencial;
  if (codigoAntigo) headers['x-team-key'] = codigoAntigo;
  const r = await fetch(REST + caminho, {
    method: metodo, headers,
    body: corpo === undefined ? undefined : JSON.stringify(corpo)
  });
  const texto = await r.text();
  let json = null;
  try { json = texto ? JSON.parse(texto) : null; } catch (e) { /* texto puro */ }
  return { status: r.status, ok: r.ok, json, texto };
}
const rpc = (nome, corpo, opcoes) =>
  chamar('POST', '/rpc/' + nome, Object.assign({ corpo }, opcoes));

(async () => {
  // estado antes: sem credencial, não autenticado
  let r = await rpc('sala_estado', {}, {});
  ok(r.ok && r.json.autenticado === false, 'sem credencial, sala_estado diz nao autenticado');

  // equipe descartavel nasce na sala antiga (etapa 1 ainda nao cortou)
  r = await chamar('POST', '/equipe_mensagens', {
    codigoAntigo: CODIGO_TESTE,
    corpo: { team_code: CODIGO_TESTE, agente_id: 'dono',
             autor_nome: 'Dono', funcao: 'Dono', tipo: 'mensagem',
             texto: 'equipe de teste descartavel' }
  });
  ok(r.ok, 'equipe descartavel criada na sala antiga');

  // dono se registra uma vez, com o código antigo como prova inicial
  r = await rpc('sala_registrar_dono',
    { p_nome: 'Dono Teste', p_funcao: 'Dono', p_credencial: credDono },
    { credencial: credDono, codigoAntigo: CODIGO_TESTE });
  ok(r.ok, 'dono se registra uma vez (etapa 1)');
  r = await rpc('sala_registrar_dono',
    { p_nome: 'Outro', p_funcao: 'Dono', p_credencial: cred() },
    { codigoAntigo: CODIGO_TESTE });
  ok(!r.ok, 'segundo dono e recusado (porta fecha)');

  // dono registra funcionário com credencial individual
  r = await rpc('sala_registrar_participante', {
    p_agente_id: 'revisora-teste', p_nome: 'Revisora Teste',
    p_funcao: 'Revisor', p_papel: 'funcionario', p_credencial: credFunc
  }, { credencial: credDono });
  ok(r.ok, 'dono registra funcionario com credencial individual');

  // funcionário NÃO registra, NÃO revoga, NÃO lê o registro
  r = await rpc('sala_registrar_participante', {
    p_agente_id: 'invasor', p_nome: 'Invasor', p_funcao: 'X',
    p_papel: 'gerente', p_credencial: cred()
  }, { credencial: credFunc });
  ok(!r.ok, 'funcionario nao registra participante');
  r = await rpc('sala_definir_ativa',
    { p_agente_id: 'revisora-teste', p_ativa: false }, { credencial: credFunc });
  ok(!r.ok, 'funcionario nao revoga credencial');
  r = await rpc('sala_listar_registro', { p_limite: 10 }, { credencial: credFunc });
  ok(!r.ok, 'funcionario nao le o registro auditavel');

  // mensagem com autor falso no corpo: banco preenche o autor real
  r = await chamar('POST', '/sala_mensagens', {
    credencial: credFunc,
    corpo: { tipo: 'mensagem', texto: 'apresentacao de teste',
             agente_id: 'dono', autor_nome: 'Dono Falso', funcao: 'Dono' }
  });
  ok(r.ok && r.json[0].agente_id === 'revisora-teste' &&
     r.json[0].autor_nome === 'Revisora Teste',
     'autor falso ignorado: banco preenche quem escreveu de verdade');
  ok(r.ok && !('team_code' in r.json[0]), 'mensagem retornada sem team_code');

  // leitura da conversa: sem team_code, só com credencial ativa
  r = await chamar('GET', '/sala_mensagens?order=id.desc&limit=5',
    { credencial: credFunc });
  ok(r.ok && r.json.length >= 1 && r.json.every(m => !('team_code' in m)),
     'leitura da conversa sem team_code');
  r = await chamar('GET', '/sala_mensagens?limit=5', {});
  ok(r.ok && Array.isArray(r.json) && r.json.length === 0,
     'sem credencial, leitura volta vazia');

  // presença é sempre a própria
  r = await chamar('POST', '/sala_presenca', {
    credencial: credFunc,
    corpo: { agente_id: 'dono', status: 'respondendo', atividade: 'escrevendo a resposta' }
  });
  ok(r.ok && r.json[0].agente_id === 'revisora-teste',
     'presenca forcada como dono vira a propria');

  // tarefa: dono cria, responsável muda situação, título protegido
  r = await chamar('POST', '/sala_tarefas', {
    credencial: credDono,
    corpo: { id: 'tarefa-teste-1', titulo: 'Revisar o teste',
             descricao: 'conferir', agente_id: 'revisora-teste', status: 'a_fazer' }
  });
  ok(r.ok && r.json[0].criado_por === 'dono', 'dono cria tarefa (criado_por pelo banco)');
  r = await chamar('POST', '/sala_tarefas', {
    credencial: credFunc,
    corpo: { id: 'tarefa-invasora', titulo: 'X', agente_id: 'revisora-teste' }
  });
  ok(!r.ok, 'funcionario nao cria tarefa');
  r = await chamar('PATCH', '/sala_tarefas?id=eq.tarefa-teste-1', {
    credencial: credFunc, corpo: { status: 'fazendo' }
  });
  ok(r.ok, 'responsavel muda a situacao da propria tarefa');
  r = await chamar('PATCH', '/sala_tarefas?id=eq.tarefa-teste-1', {
    credencial: credFunc,
    corpo: { titulo: 'Titulo trocado', descricao: 'conferir',
             agente_id: 'revisora-teste', status: 'concluida' }
  });
  ok(!r.ok, 'funcionario nao troca titulo/descricao/responsavel');

  // revogar corta o acesso; reativar devolve
  r = await rpc('sala_definir_ativa',
    { p_agente_id: 'revisora-teste', p_ativa: false }, { credencial: credDono });
  ok(r.ok, 'dono revoga a credencial');
  r = await chamar('GET', '/sala_mensagens?limit=5', { credencial: credFunc });
  ok(r.ok && r.json.length === 0, 'revogada nao le mais a sala');
  r = await chamar('POST', '/sala_mensagens', {
    credencial: credFunc, corpo: { texto: 'ainda estou aqui?' }
  });
  ok(!r.ok, 'revogada nao posta mais');
  r = await rpc('sala_definir_ativa',
    { p_agente_id: 'revisora-teste', p_ativa: true }, { credencial: credDono });
  ok(r.ok, 'dono reativa a credencial');

  // gerar credencial nova invalida a antiga na hora
  const credAntiga = credFunc;
  credFunc = cred();
  r = await rpc('sala_registrar_participante', {
    p_agente_id: 'revisora-teste', p_nome: 'Revisora Teste',
    p_funcao: 'Revisor', p_papel: 'funcionario', p_credencial: credFunc
  }, { credencial: credDono });
  ok(r.ok, 'dono gera credencial nova (rotacao)');
  r = await chamar('POST', '/sala_mensagens', {
    credencial: credAntiga, corpo: { texto: 'credencial antiga' }
  });
  ok(!r.ok, 'credencial antiga para de valer na hora');
  r = await chamar('POST', '/sala_mensagens', {
    credencial: credFunc, corpo: { texto: 'credencial nova funcionando' }
  });
  ok(r.ok, 'credencial nova funciona');

  // registro auditável: só o dono, com quem fez o quê
  r = await rpc('sala_listar_registro', { p_limite: 50 }, { credencial: credDono });
  const acoes = (r.json || []).map(x => x.acao);
  ok(r.ok && acoes.includes('mensagem_enviada') &&
     acoes.includes('credencial_revogada') &&
     acoes.includes('credencial_trocada'),
     'registro auditavel do dono tem mensagem, revogacao e troca');
  ok(r.ok && r.json.every(x => !('team_code' in x)),
     'registro sem team_code');

  // lista de participantes sem segredo
  r = await rpc('sala_listar_participantes', {}, { credencial: credDono });
  ok(r.ok && r.json.length === 2 &&
     r.json.every(p => !('credencial_hash' in p) && !('team_code' in p)),
     'lista de participantes sem hash e sem team_code');

  // dono troca a propria credencial provando a atual
  const credDonoAntiga = credDono;
  const credDonoNova = cred();
  r = await rpc('sala_trocar_credencial_dono',
    { p_credencial: credDonoNova }, { credencial: credDonoAntiga });
  ok(r.ok, 'dono troca a propria credencial');
  r = await rpc('sala_estado', {}, { credencial: credDonoAntiga });
  ok(r.ok && r.json.autenticado === false, 'credencial antiga do dono para de valer');

  // limpeza da equipe descartável
  r = await rpc('sala_apagar_minha_equipe',
    { p_confirmacao: 'APAGAR' }, { credencial: credDonoNova });
  ok(r.ok, 'equipe de teste apagada no fim');
  r = await rpc('sala_estado', {}, { credencial: credDonoNova });
  ok(r.ok && r.json.autenticado === false, 'depois de apagar, credencial nao vale mais');

  console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTODOS OS TESTES DE INTEGRACAO PASSARAM');
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error('ERRO:', e.message); process.exit(1); });
