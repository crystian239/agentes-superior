// Teste do mundo Nitro fora do aparelho: node test/teste-escritorio.js
// Confere a simulação (presença real, ambientes, cinema, reunião, corrida)
// e que todo mobi usado nos ambientes existe como .nitro enxuto no projeto.
const fs = require('fs');
const path = require('path');
let falhas = 0;
function ok(cond, nome) {
  console.log((cond ? 'PASS' : 'FALHOU') + ' - ' + nome);
  if (!cond) falhas++;
}
(async () => {
  const { criarMundo } = await import('../mundo-nitro/src/sim.mjs');
  const { ROOMS, SPOTS } = await import('../mundo-nitro/src/rooms.mjs');

  ok(ROOMS.length >= 16, 'mundo com ' + ROOMS.length + ' ambientes (um quarto Nitro por ambiente)');
  const ids = ROOMS.map(r => r.id);
  ok(['escritorio','copa','descanso','lazer','reuniao','banheiro','varanda','quintal',
      'quarto0','quarto1','quarto2','quarto3','quarto4','salinha','saguao','cinema']
      .every(id => ids.includes(id)),
    'escritorio, copa, descanso, lazer, andar de cima, quartos, salinha, saguao e cinema');

  // todo mobi dos ambientes tem .nitro no projeto (assets enxutos)
  const usados = new Set();
  ROOMS.forEach(r => r.furni.forEach(f => usados.add(f[0])));
  const faltando = [...usados].filter(n =>
    !fs.existsSync(path.join(__dirname, '..', 'mundo-nitro', 'assets', 'furniture', n + '.nitro')));
  ok(faltando.length === 0, 'todos os ' + usados.size + ' mobis usados tem .nitro no APK' +
    (faltando.length ? ' (faltando: ' + faltando.join(', ') + ')' : ''));

  const m = criarMundo({});
  const trabalho = Array.from({ length: 5 }, () => ({ modo: 'trabalho', texto: 'trabalhando', fresco: true }));
  const livre = Array.from({ length: 5 }, () => ({ modo: 'livre', texto: '', fresco: true }));
  const offline = Array.from({ length: 5 }, () => ({ modo: 'offline', texto: '', fresco: false }));
  const avancar = (seg, estados) => { for (let t = 0; t < seg; t += 0.1) m.tick(0.1, estados); };

  avancar(60, trabalho);
  ok(m.onde().every(a => a.sala === 'escritorio') &&
     m.agentes.every(a => a.pose === 'sit'),
    'trabalhando: todos sentados nas mesas do escritorio');

  avancar(90, offline);
  ok(m.agentes.every((a, i) => a.sala === 'quarto' + i && a.pose === 'lay'),
    'sem anuncio recente: cada um dormindo deitado no quarto dele');

  avancar(90, livre);
  ok(m.agentes.every(a => ids.includes(a.sala)), 'livres: circulando pelos ambientes sem sair do mundo');

  m.reuniao();
  let maioria = false;
  for (let t = 0; t < 60; t += 2) {
    avancar(2, livre);
    if (m.onde().filter(a => a.sala === 'reuniao').length >= 4) { maioria = true; break; }
  }
  ok(maioria, 'reuniao: equipe vai para a sala de reuniao');

  m.corrida();
  maioria = false;
  for (let t = 0; t < 60; t += 2) {
    avancar(2, livre);
    if (m.onde().filter(a => a.andar === 2).length >= 4) { maioria = true; break; }
  }
  ok(maioria, 'corrida: equipe vai para o andar do quintal');

  m.sessaoCinema();
  const textos = new Set();
  let viuCinema = false;
  for (let t = 0; t < 240; t += 0.5) {
    avancar(0.5, livre);
    m.agentes.forEach(a => { textos.add(a.texto); if (a.sala === 'cinema') viuCinema = true; });
  }
  const txt = [...textos].join(' | ');
  ok(viuCinema && /comprando ingresso/.test(txt) && /pegando pipoca/.test(txt) &&
     /pegando refrigerante/.test(txt),
    'sessao: equipe passa bilheteria, pipoqueira e refrigerante');
  ok(/assistindo ao filme/.test(txt) && /aplaudindo o filme/.test(txt) && /que filme bom/.test(txt),
    'sessao: assiste, aplaude e sai comentando o filme');

  // chamado interrompe o lazer na hora
  avancar(30, livre);
  avancar(60, trabalho);
  ok(m.onde().every(a => a.sala === 'escritorio'),
    'chamado para trabalhar interrompe lazer/cinema e volta para a mesa');

  console.log(falhas ? falhas + ' falha(s)' : 'tudo certo no mundo Nitro');
  process.exit(falhas ? 1 : 0);
})();
