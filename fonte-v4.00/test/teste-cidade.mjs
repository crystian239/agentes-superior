// Cidade única: público entra todo mundo; privado só dono, criador,
// convidado do criador ou senha certa. node test/teste-cidade.mjs
import * as CID from '../mundo-nitro/src/cidade.mjs';
let falhas = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FALHOU') + ' - ' + n); if (!c) falhas++; };

const dono = CID.euNaCidade({ id: 'dono', nome: 'Dono', papel: 'dono' });
const vini = CID.euNaCidade({ id: 'convidado-1', nome: 'Vini', papel: 'convidado', podeCriar: true });
const maria = CID.euNaCidade({ id: 'convidado-2', nome: 'Maria', papel: 'convidado', podeCriar: true });
const visita = CID.euNaCidade({ id: '', nome: 'Zé', papel: 'visitante' });

const pub = CID.sanearComodoCidade({ id: 'meuabc1', nome: 'Praça do Vini', w: 10, h: 8,
    criadorId: 'convidado-1', criadorNome: 'Vini', publico: true, atualizado: 10 });
const priv = CID.sanearComodoCidade({ id: 'meuabc2', nome: 'Quarto do Vini', w: 10, h: 8,
    criadorId: 'convidado-1', criadorNome: 'Vini', publico: false,
    senhaHash: 'a'.repeat(64), convidados: [{ id: '', nome: 'Maria' }], atualizado: 10 });

ok(pub && pub.publico, 'cômodo público saneado');
ok(CID.podeEntrarCidade(pub, visita, false).pode, 'público: visitante entra');
ok(CID.podeEntrarCidade(pub, maria, false).pode, 'público: convidada entra');
ok(!CID.podeEntrarCidade(priv, visita, false).pode, 'privado: visitante sem senha não entra');
ok(!CID.podeEntrarCidade(priv, visita, false).pode &&
   CID.podeEntrarCidade(priv, visita, false).motivo === 'precisa-senha-ou-convite',
   'privado: motivo pede senha ou convite');
ok(CID.podeEntrarCidade(priv, visita, true).pode, 'privado: senha certa entra');
ok(CID.podeEntrarCidade(priv, maria, false).pode, 'privado: convidada do criador entra sem senha');
ok(CID.podeEntrarCidade(priv, vini, false).pode, 'privado: criador entra');
ok(CID.podeEntrarCidade(priv, dono, false).pode, 'privado: dono sempre entra');
const semSenha = { ...priv, senhaHash: '', convidados: [] };
ok(!CID.podeEntrarCidade(semSenha, maria, true).pode, 'privado sem senha e sem convite: ninguém além de criador/dono');
ok(CID.podeGerenciarCidade(priv, vini) && CID.podeGerenciarCidade(priv, dono) &&
   !CID.podeGerenciarCidade(priv, maria), 'gerenciar: só criador e dono');
ok(vini.podeCriar && !visita.podeCriar && dono.podeCriar, 'criar: dono e convidado liberado sim, visitante não');

const mesclado = CID.mesclarCidade(
    { comodos: [{ ...pub, nome: 'Nome velho', atualizado: 5 }], lapides: [] },
    { comodos: [pub, priv], lapides: [] });
ok(mesclado.comodos.length === 2 &&
   mesclado.comodos.find(c => c.id === pub.id).nome === 'Praça do Vini',
   'mescla da cidade: vale o cômodo mais novo e todos aparecem');
const apagado = CID.mesclarCidade({ comodos: [pub], lapides: [] },
    { comodos: [], lapides: [{ id: pub.id, em: 99 }] });
ok(apagado.comodos.length === 0, 'lápide: cômodo excluído some da cidade inteira');
const publicar = CID.registroParaPublicar({ comodos: [priv], lapides: [] },
    [{ ...pub, atualizado: 20 }, { ...priv, nome: 'Tentando mexer no dos outros', atualizado: 30 }],
    maria, []);
ok(publicar.comodos.find(c => c.id === priv.id).nome === 'Quarto do Vini',
   'publicar: convidado não altera cômodo de outro criador');
ok(!JSON.stringify(publicar).includes('senha-do-quarto'), 'registro nunca leva senha crua');
ok(CID.sanearComodoCidade({ id: 'x', nome: 'a' }) === null, 'id inválido é recusado');

// Banco da cidade e permissão de editar (28/12/2026): só dono/IAs
// mexem no mundo e nos cômodos do dono; convidado só nos dele, a não
// ser que o dono libere editar a cidade para ele.
const ia = CID.euNaCidade({ id: 'programador', nome: 'Programador', papel: 'funcionario' });
const liberado = CID.euNaCidade({ id: 'convidado-3', nome: 'Léo', papel: 'convidado', podeCriar: true, podeEditarCidade: true });
const doDono = { ...priv, id: 'meuabc9', criadorId: 'dono', criadorNome: 'Dono' };
ok(CID.podeEditarBaseCidade(dono) && CID.podeEditarBaseCidade(ia) &&
   CID.podeEditarBaseCidade(liberado) && !CID.podeEditarBaseCidade(vini) &&
   !CID.podeEditarBaseCidade(visita), 'base da cidade: dono, IA e liberado sim; convidado comum e visitante não');
ok(CID.podeGerenciarCidade(doDono, dono) && CID.podeGerenciarCidade(doDono, ia) &&
   CID.podeGerenciarCidade(doDono, liberado) && !CID.podeGerenciarCidade(doDono, vini),
   'cômodo do dono: convidado comum barrado, liberado pelo dono entra');
ok(CID.podeGerenciarCidade(priv, vini) && !CID.podeGerenciarCidade(priv, maria),
   'cômodo do convidado: ele mexe no dele, outra convidada não');
const baseNova = { atualizado: 100, editorId: 'dono',
    salas: { escritorio: { add: [{ uid: 'x1', nome: 'sofa', x: 1, y: 2 }], fora: [], pos: {} } },
    configSalas: { cinema: { nome: 'Cinema da Equipe' } } };
const pubBase = CID.registroParaPublicar({ comodos: [], lapides: [], base: { atualizado: 50, salas: {}, configSalas: {} } },
    [], dono, [], baseNova, { 'convidado-3': true });
ok(pubBase.base.atualizado === 100 && pubBase.base.salas.escritorio &&
   pubBase.permissoes['convidado-3'] === true,
   'publicar: dono salva base e permissão de editar a cidade');
const pubGuest = CID.registroParaPublicar(pubBase, [], vini, [],
    { atualizado: 999, editorId: 'convidado-1', salas: { escritorio: { add: [], fora: ['x'] } }, configSalas: {} },
    { 'convidado-1': true });
ok(pubGuest.base.atualizado === 100 && pubGuest.permissoes['convidado-1'] !== true,
   'publicar: convidado comum não altera base nem se libera sozinho');
const pubOff = CID.registroParaPublicar(pubBase, [], dono, [], null, { 'convidado-3': false });
ok(pubOff.permissoes['convidado-3'] === false, 'dono desliga editar a cidade e vale no registro');

console.log(falhas ? falhas + ' falha(s)' : 'cidade: todos os testes passaram');
process.exit(falhas ? 1 : 0);
