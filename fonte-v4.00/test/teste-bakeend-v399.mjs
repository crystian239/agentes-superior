// v3.99: protocolo [QUARTO] do @Bakeend (parte pura) + core.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BC = require('../assets/hotel/bakeend-construir.js');
const C = require('../assets/core.js');
let passou = 0, falhou = 0;
const ok = (nome, cond) => {
  if (cond) { passou++; console.log('PASS', nome); }
  else { falhou++; console.log('FAIL', nome); }
};
ok('limites originais', BC.MAX_ACOES === 200 && BC.POR_BUSCA === 25 &&
  BC.MAX_ALVOS === 5 && BC.PAREDE === 115 && BC.ALTURA_PORTA === 84 &&
  BC.MAX_ETAPAS === 15);
ok('COMO tem buscar/colocar/configurar',
  /"op":"buscar"/.test(BC.COMO) && /"op":"colocar"/.test(BC.COMO) &&
  /"op":"configurar"/.test(BC.COMO) &&
  /saldo ilimitado/.test(BC.COMO));
const um = BC.extrairBlocos('Vou arrumar.\n[QUARTO]\n[{"op":"buscar","texto":"sofa"}]\n[/QUARTO]');
ok('um bloco', um.achou && um.acoes.length === 1 &&
  um.fala === 'Vou arrumar.');
const dois = BC.extrairBlocos('[QUARTO][{"op":"buscar","texto":"a"}][/QUARTO] meio [QUARTO]```json\n[{"op":"guardar","id":"tudo"}]\n```[/QUARTO]');
ok('dois blocos concatenados', dois.acoes.length === 2);
const semFecho = BC.extrairBlocos('[QUARTO][{"op":"buscar","texto":"a"}]');
ok('sem fecho le ate o fim', semFecho.acoes.length === 1);
const invalido = BC.extrairBlocos('[QUARTO][{op:buscar}][/QUARTO]');
ok('json invalido recusa igual original',
  /não é um JSON válido/.test(invalido.erro) &&
  /Nada foi feito/.test(invalido.erro));
const muitos = BC.extrairBlocos('[QUARTO]' + JSON.stringify(
  Array.from({ length: 201 }, () => ({ op: 'buscar', texto: 'x' }))) +
  '[/QUARTO]');
ok('mais de 200 acoes recusa', /no máximo 200 ações/.test(muitos.erro));
ok('sem bloco encerra', !BC.extrairBlocos('Pronto, fiz.').achou);
ok('limparFala tira link/marcas/caminho',
  BC.limparFala('Veja [arquivo](file:///C:/x) **pronto** `ok` C:\\Users\\dono\\pasta',
    ['C:\\Users\\dono\\pasta']) === 'Veja arquivo pronto ok');
ok('core temBlocoQuarto', C.temBlocoQuarto('[QUARTO][][/QUARTO]') &&
  !C.temBlocoQuarto('sem bloco'));
ok('core falaSemBloco', C.falaSemBlocoQuarto('Oi [QUARTO][][/QUARTO] tchau') === 'Oi  tchau');
ok('core limparFalaAgente',
  C.limparFalaAgente('**Oi** [a](file:///x)') === 'Oi a');
ok('core etapas 15', C.MAX_ETAPAS_QUARTO === 15);
const tarefasIa = C.tarefasLiberdade('obj',
  { id: 'a1', name: 'Agente' }, ['Fazer x'], 'ia');
ok('liberdade IA executa sem aprovacao',
  tarefasIa[0].aguardandoAprovacao === false);
const tarefasLocal = C.tarefasLiberdade('obj',
  { id: 'a1', name: 'Agente' }, ['Fazer x'], 'proposta-local');
ok('proposta local aguarda aprovacao',
  tarefasLocal[0].aguardandoAprovacao === true);
ok('openrouter padrao original',
  C.PROVEDORES_API.openrouter.modeloPadrao === 'openrouter/auto');
console.log(passou + ' PASS, ' + falhou + ' FAIL');
process.exit(falhou ? 1 : 0);
