// v4.01: versao nova do @Bakeend (commit 6395f9c) incorporada igual,
// adaptando so o ambiente. Confere presenca das pecas dele e que os
// agentes continuam sendo so os cadastrados pelo dono.
import fs from 'node:fs';
let falhas = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FALHOU') + ' - ' + n); if (!c) falhas++; };
const ler = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = ler('assets/app.js'), core = ler('assets/core.js'),
  equipe = ler('assets/equipe.js'), gerente = ler('assets/gerente.js'),
  ponte = ler('assets/hotel/ponte-mobile.js'), index = ler('assets/index.html');

ok(app.includes("versaoApp = '4.01'"), 'versao 4.01');
ok(index.includes('equipe-v401.js') && index.includes('gerente-v401.js') &&
   index.includes('ponte-web-v401.js') && index.includes('estilo.css'),
   'index carrega equipe/gerente/ponte-web/estilo do Bakeend');
ok(ponte.includes('RTCPeerConnection') && ponte.includes('p2pSala'),
   'P2P WebRTC quartos/sussurro/interacoes/DM/amizade na ponte');
ok(gerente.includes('Plano para aprovar') && gerente.includes("nome === 'aprovar'"),
   'gerente: plano detalhado + aprovar plano');
ok(equipe.includes('filaGlobal') && equipe.includes('reuniaoAoVivo'),
   'equipe: fila global + reuniao ao vivo');
ok(equipe.includes('agentesCadastrados()') && app.includes('Nenhuma IA cadastrada'),
   'agentes so cadastrados, vazio pede cadastrar');
ok(!app.includes('Muse Principal, Programador, Revisor, Testador, Visual e Gemini entram'),
   'sem 6 agentes fixos');
ok(fs.existsSync(new URL('../assets/hotel/som.js', import.meta.url)) &&
   fs.existsSync(new URL('../assets/hotel/icones/barra/agentes.png', import.meta.url)) &&
   fs.existsSync(new URL('../assets/hotel/icones/logo-aurora.png', import.meta.url)),
   'som + icones barra/logo do Bakeend');
console.log(falhas ? falhas + ' FALHA(S)' : 'TODOS PASSARAM');
process.exit(falhas ? 1 : 0);
