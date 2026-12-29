// WIRED na página: relógios, execução dos efeitos e a janela de cada peça. As regras ficam em motor/wired.js.
import { Mobi } from './motor/mobi.js';
import { DIRS, EQUIPES, acionar, acharVariavel, alvosDe, cfg, cofres, ehWired, faltaPara, fisica, habboDe, mobisDe, operar, pecaDe, pedeHabbo, planejar, preencherTexto, semHabbo, variaveis } from './motor/wired.js';

const RELOGIO = /^(bb|fball|es)_counter$|^wf_(game_)?upcounter\d$|^fball_c26_/, PLACAR = /^(?:bb|es|fball)_score_([rgby])$/, PLACA = /^wf_(pressure|ring|arrow)plate/;
export const ehRelogio = m => RELOGIO.test(m.classe);
const sobe = m => /up/.test(m.classe), deJogo = m => !/^wf_upcounter/.test(m.classe), TEMPOS = [30, 60, 120, 180, 300, 600];
const MAX_MOBIS = 5, MAX_TEMPORARIOS = 50, MAX_POR_SEGUNDO = 200;

export function ligarWired({ motor, eu, estado, novo, icone, salvar, avisar, balao, entrar, teleportar, viajando, premiar, abrirPainel }) {
    const janela = document.querySelector('#wired'), form = janela.querySelector('form');
    let alarmes = new WeakMap(), vezes = new WeakMap(), zerado = 0, placar = [0, 0, 0, 0, 0], equipe = 0, congelado = null, gastos = 0, deSaida = false, inicioDoSegundo = 0, antes = performance.now(), salvarDepois = null;
    const registros = [];

    const mudar = (m, novo) => { m.estado = novo; m.desde = motor.tempo; };
    // O estado das caixas não muda o desenho, só toca a animação de ativada.
    const piscar = m => mudar(m, m.estado ? 0 : 1);
    // Um Wired pode mexer na sala vinte vezes por segundo: grava no máximo três.
    const guardar = () => { salvarDepois ??= setTimeout(() => { salvarDepois = null; salvar(); }, 300); };
    // Quem está andando confere o caminho a cada casa; reacomodar agora só o faria parar.
    const acomodar = () => { if (!eu.de && !eu.caminho.length) motor.assentar(); };
    function estadoMudou(m) { acomodar(); guardar(); disparar({ tipo: 'estado', mobi: m }); }

    const mundo = () => ({
        sala: motor.sala, moveis: motor.sala.dados.moveis, eu, nome: estado.nome, equipe, placar, pessoas: motor.avatares.length,
        agora: new Date(), desde: (performance.now() - zerado) / 1000, ocupada: (x, y) => motor.ocupada(x, y), direcoes: classe => motor.visual(classe)?.direcoes ?? [0],
    });

    function disparar(evento) {
        const sala = motor.sala;
        if (!sala || gastos > MAX_POR_SEGUNDO) return {};
        const { moveis } = sala.dados, r = acionar({ nome: estado.nome, ...evento }, mundo());
        r.gatilhos.forEach(piscar);
        gastos += r.efeitos.length;
        if (gastos > MAX_POR_SEGUNDO) avisar('Os Wireds desta sala estão se ativando sem parar. Alguns foram pausados.');
        for (const { m, ctx } of r.efeitos) {
            const rodar = () => { if (motor.sala === sala && moveis.includes(m)) executar(m, ctx, sala); };
            // Ao sair, a sala some logo em seguida: não dá para esperar.
            if (evento.tipo === 'saida' && !m.wired?.atraso) rodar(); else setTimeout(rodar, (m.wired?.atraso ?? 0) * 1000);
        }
        return r;
    }

    // ---------- Tempo

    setInterval(() => {
        const agora = performance.now(), dt = Math.min(1, (agora - antes) / 1000), caixas = new Set();
        antes = agora;
        if (agora - inicioDoSegundo > 1000) { inicioDoSegundo = agora; gastos = 0; }
        if (!motor.sala) return;
        for (const m of motor.sala.dados.moveis) {
            const tipo = pecaDe(m.classe)?.relogio;
            if (m.rodando) correr(m, dt);
            if (!tipo || alarmes.get(m) > agora) continue;
            const prazo = alarmes.get(m), w = cfg(m);
            if (prazo != null) caixas.add(m);
            // Conta a partir do prazo, para não atrasar, menos quando a aba ficou parada.
            alarmes.set(m, prazo != null && tipo === 'uma' ? Infinity : (prazo > agora - 1000 ? prazo : agora) + (w.ms ?? w.segundos * 1000));
        }
        if (caixas.size) disparar({ tipo: 'tempo', caixas });
    }, 50);

    function marcarTempo(m, tempo) {
        const antes = m.tempo ?? 0;
        m.tempo = Math.max(0, Math.min(5999, tempo));
        m.estado = m.classe === 'wf_upcounter2' ? +!!m.rodando : sobe(m) ? Math.floor(m.tempo) : Math.ceil(m.tempo);
        if (m.tempo !== antes) disparar({ tipo: 'relogio', mobi: m, antes, depois: m.tempo });
    }
    function correr(m, dt) {
        marcarTempo(m, m.tempo + (sobe(m) ? dt : -dt));
        if (!sobe(m) && !m.tempo) parar(m);
    }
    const inicial = m => sobe(m) ? 0 : m.duracao ?? TEMPOS[0];
    function comecar(m) {
        if (m.rodando) return;
        if (!sobe(m) && !m.tempo) marcarTempo(m, inicial(m));
        m.rodando = true; marcarTempo(m, m.tempo ?? 0);
        if (!deJogo(m) || m.jogando) return;
        m.jogando = true; placar = [0, 0, 0, 0, 0]; vezes = new WeakMap(); mostrarPlacar();
        disparar({ tipo: 'jogo' });
    }
    function pausar(m) { m.rodando = false; marcarTempo(m, m.tempo ?? 0); guardar(); }
    function parar(m) { pausar(m); if (m.jogando) { m.jogando = false; disparar({ tipo: 'fim' }); } }
    function zerar(m) { parar(m); marcarTempo(m, inicial(m)); }
    function usarRelogio(m, tag) {
        if (tag !== 'reset') return m.rodando ? pausar(m) : comecar(m);
        if (m.rodando) return;
        if (!sobe(m)) m.duracao = TEMPOS[(TEMPOS.indexOf(inicial(m)) + 1) % TEMPOS.length];
        zerar(m);
    }

    // ---------- Pontos

    function mostrarPlacar() {
        for (const m of motor.sala.dados.moveis) { const t = m.classe.match(PLACAR); if (t) m.estado = placar['_rgby'.indexOf(t[1])]; }
    }
    function pontuar(m, w, time) {
        const n = vezes.get(m) ?? 0;
        if (!time || n >= w.vezes) return;
        vezes.set(m, n + 1);
        const antes = placar[time], depois = Math.max(0, antes + (w.tira ? -w.pontos : w.pontos));
        placar[time] = depois; mostrarPlacar();
        avisar(`Time ${EQUIPES[time]}: ${depois} pontos`);
        disparar({ tipo: 'pontos', antes, depois });
    }

    // ---------- Efeitos

    async function trocar(m, passo) {
        const { sala } = motor;
        if (sala.info(m).cat === 'teleport' || ehRelogio(m) || PLACAR.test(m.classe)) return;
        if (!motor.visual(m.classe)) {
            try { await Mobi.abrir(m.classe); } catch { return; }
            if (motor.sala !== sala || !sala.dados.moveis.includes(m)) return;
        }
        if (motor.usar(m, passo(motor.visual(m.classe)?.estados.length ?? 1))) estadoMudou(m);
    }

    function mover(m, ctx, sala) {
        const f = fisica(ctx.pilha);
        for (const { a, x, y, z, dir, bate, estado: novoEstado } of planejar(m, ctx, mundo())) {
            if (bate) setTimeout(() => disparar({ tipo: 'batida', mobi: a }));
            if (novoEstado != null && novoEstado !== (a.estado ?? 0)) { mudar(a, novoEstado); estadoMudou(a); }
            // O mobi que a pessoa está reposicionando fica com ela.
            if (bate || z == null || motor.colocando?.movel === a || x === a.x && y === a.y && z === a.z && dir === a.dir) continue;
            const carrega = f.carona && !eu.de && !eu.caminho.length && (f.carona === 1 ? sala.apoio(...eu.casa)?.movel === a : sala.em(...eu.casa).includes(a));
            const de = [a.x, a.y, a.z], girou = dir !== a.dir, casa = [eu.casa[0] + x - a.x, eu.casa[1] + y - a.y];
            Object.assign(a, { x, y, z, dir });
            if (!f.seco && !girou) motor.deslizar(a, de, f.ms, f.curva);
            if (carrega && sala.apoio(...casa)) motor.levar(eu, casa, f.seco ? 0 : f.ms, f.curva);
            acomodar(); guardar();
        }
    }

    // Pisos de pressão descem com quem pisa; depois avisa os ativadores de andar.
    function pisou(saiu, entrou) {
        if (saiu === entrou) return;
        for (const [m, e] of [[saiu, 0], [entrou, 1]]) if (m && PLACA.test(m.classe) && m.estado !== e) { mudar(m, e); estadoMudou(m); }
        if (saiu) disparar({ tipo: 'saiu', mobi: saiu });
        if (entrou) disparar({ tipo: 'entrou', mobi: entrou });
    }
    function levarHabbo(casa, ctx) {
        const { sala } = motor, f = fisica(ctx.pilha);
        if (viajando() || !sala.apoio(...casa)) return;
        const saiu = sala.apoio(...eu.casa)?.movel;
        motor.levar(eu, casa, f.seco ? 0 : f.ms, f.curva);
        pisou(saiu, sala.apoio(...eu.casa)?.movel);
    }
    const lugarEm = m => motor.sala.lugares(m)[0]?.[0];

    function executar(m, ctx, sala) {
        const w = cfg(m), { dados } = sala, { moveis } = dados, alvos = mobisDe(m, ctx, { moveis }).filter(a => moveis.includes(a)), sorteado = alvos[Math.floor(Math.random() * alvos.length)];
        const falar = () => { const t = preencherTexto(w.texto, ctx, mundo()); if (t) balao(t, true); };
        const v = acharVariavel(w.variavel, moveis), donos = v ? cofres(v, m, ctx, mundo()) : [];
        const avisarVariavel = (i, modo, antes, depois) => v.classe !== 'wf_var_context' && disparar({ tipo: 'variavel', id: w.variavel, modo, antes, depois, habbo: ctx.habbo, mobi: v.classe === 'wf_var_furni' ? alvos[i] : undefined });
        piscar(m);
        if (pecaDe(m.classe).planeja) return mover(m, ctx, sala);
        switch (m.classe.replace(/^wf_act_(neg_)?/, '')) {
            case 'toggle_state': return alvos.forEach(a => trocar(a, () => w.tipo ? -1 : 1));
            case 'toggle_to_rnd': return alvos.forEach(a => trocar(a, n => 1 + Math.floor(Math.random() * (n - 1))));
            case 'show_message': case 'kick_user': case 'mute_triggerer': return falar();
            case 'teleport_to': if (congelado?.solta) congelado = null; return teleportar(sala, alvos, w.rapido);
            case 'teleport_to_room': { const i = estado.salas.findIndex(s => s.id === w.sala); if (i >= 0 && !viajando() && !deSaida) entrar(i); return; }
            case 'user_to_furni': { const c = sorteado && lugarEm(sorteado); if (c) levarHabbo(c, ctx); return; }
            case 'user_walk_to_furni': { const c = sorteado && !congelado && !viajando() && lugarEm(sorteado); if (c) motor.andar(eu, ...c); return; }
            case 'move_rotate_user':
                if (w.mover >= 0) { const c = [eu.casa[0] + DIRS[w.mover][0], eu.casa[1] + DIRS[w.mover][1]]; if (!motor.ocupada(...c, eu)) levarHabbo(c, ctx); }
                if (w.girar >= 0 && eu.base === 'std') eu.dir = w.girar;
                return;
            case 'freeze': eu.parar(); congelado = { solta: w.solta }; return;
            case 'unfreeze': congelado = null; return;
            case 'reset_timers': zerado = performance.now(); alarmes = new WeakMap(); return;
            case 'join_team': equipe = w.equipe; return avisar(`Você entrou no time ${EQUIPES[equipe]}.`);
            case 'leave_team': if (equipe) avisar(`Você saiu do time ${EQUIPES[equipe]}.`); equipe = 0; return;
            case 'give_score': return pontuar(m, w, equipe);
            case 'give_score_tm': return pontuar(m, w, w.equipe);
            case 'control_clock': return alvos.filter(ehRelogio).forEach(a => [() => { zerar(a); comecar(a); }, () => parar(a), () => zerar(a), () => pausar(a), () => comecar(a)][w.acao]());
            case 'adjust_clock': return alvos.filter(ehRelogio).forEach(a => { const s = w.minutos * 60 + w.segundos; marcarTempo(a, w.op === 2 ? s : (a.tempo ?? 0) + (w.op ? -s : s)); guardar(); });
            case 'call_stacks': return void disparar({ tipo: 'pilhas', pilhas: new Set(alvosDe(m, moveis).map(a => `${a.x},${a.y}`)), habbo: ctx.habbo, mobi: ctx.mobi, sinal: ctx.sinal });
            case 'send_signal': {
                const mobis = { gatilho: ctx.mobi ? [ctx.mobi] : [], seletor: ctx.mobis ?? [], sinal: ctx.sinal?.mobis ?? [] }[w.enviar], antenas = alvosDe(m, moveis);
                antenas.filter(a => a.classe.startsWith('wf_antenna')).forEach(piscar);
                for (const l of w.separar && mobis.length ? mobis.map(a => [a]) : [mobis]) disparar({ tipo: 'sinal', antenas, sinal: { mobis: l, habbo: ctx.habbo }, mobi: l[0], habbo: ctx.habbo });
                return;
            }
            case 'log': registros.push(`${new Date().toLocaleTimeString('pt-BR')} ${preencherTexto(w.texto, ctx, mundo())}`); registros.splice(0, registros.length - 50); return;
            case 'set_visibility': return alvos.forEach(a => motor.aparencias.set(a, { ...motor.aparencias.get(a), alfa: w.nivel / 100, atravessa: w.atravessa }));
            case 'set_highlight': return alvos.forEach(a => motor.aparencias.set(a, { ...motor.aparencias.get(a), cor: w.ligado ? w.cor : null, forca: w.forca / 100 }));
            case 'place_furni':
                for (const a of alvos) {
                    const x = a.x + w.dx, y = a.y + w.dy, z = sala.info(a).cat === 'teleport' ? null : sala.encaixe(sala.info(a), x, y, a.dir, null, (i, j) => motor.ocupada(i, j));
                    if (z !== null && moveis.filter(b => b.temporario).length < MAX_TEMPORARIOS) moveis.push({ classe: a.classe, x, y, z, dir: a.dir, estado: a.estado, temporario: true });
                }
                return acomodar();
            case 'remove_furni': dados.moveis.splice(0, moveis.length, ...moveis.filter(a => !(a.temporario && alvos.includes(a)))); if (!moveis.includes(motor.selecionado)) motor.selecionar(null); return acomodar();
            case 'give_reward': {
                const premios = alvos.filter(a => sala.info(a).cat !== 'teleport'), p = premios[Math.floor(Math.random() * premios.length)];
                if (!p) return;
                if (m.premiado && (!w.limite || Date.now() - m.premiado < w.limite)) return avisar('Você já recebeu este prêmio.');
                m.premiado = Date.now(); return premiar(p.classe);
            }
            case 'give_var': return donos.forEach((c, i) => {
                const antes = c[w.variavel], agora = Date.now();
                if (antes && !w.trocar) return;
                c[w.variavel] = { v: w.valor, criada: agora, mudou: agora }; guardar();
                avisarVariavel(i, antes ? 'mudou' : 'criada', antes?.v ?? 0, w.valor);
            });
            case 'remove_var': return donos.forEach((c, i) => { const antes = c[w.variavel]; if (antes) { delete c[w.variavel]; guardar(); avisarVariavel(i, 'apagada', antes.v, 0); } });
            case 'change_var_val': {
                const outros = w.outra ? cofres(acharVariavel(w.outra, moveis), m, ctx, mundo()).map(c => c[w.outra]?.v) : null;
                return donos.forEach((c, i) => {
                    const atual = c[w.variavel], b = outros ? outros[i] ?? outros[0] : w.valor;
                    if (!atual || b == null) return;
                    const antes = atual.v;
                    atual.v = operar(w.op, antes, b); atual.mudou = Date.now(); guardar();
                    avisarVariavel(i, 'mudou', antes, atual.v);
                });
            }
        }
    }

    // ---------- Entrada e saída da sala

    const limpar = dados => { dados.moveis = dados.moveis.filter(m => !m.temporario); for (const m of dados.moveis) { delete m.rodando; delete m.jogando; } };
    function saindo() {
        if (!motor.sala) return;
        deSaida = true;
        try { disparar({ tipo: 'saida' }); } finally { deSaida = false; }
        limpar(motor.sala.dados);
    }
    function entrou() {
        const { dados } = motor.sala;
        alarmes = new WeakMap(); vezes = new WeakMap(); zerado = performance.now(); placar = [0, 0, 0, 0, 0]; equipe = 0; congelado = null; motor.aparencias = new WeakMap();
        for (const v of dados.moveis) if (v.classe.startsWith('wf_var_') && !cfg(v).dura) for (const c of [dados.varsHabbo, dados.varsSala, ...dados.moveis.map(m => m.vars)]) if (c) delete c[v.idWired];
        for (const m of dados.moveis) { if (PLACA.test(m.classe)) m.estado = 0; if (ehRelogio(m)) marcarTempo(m, m.tempo ?? inicial(m)); }
        mostrarPlacar();
        disparar({ tipo: 'inicio' }); disparar({ tipo: 'entrada' });
    }

    // ---------- Janela: um bloco por campo da tabela, com os textos do Habbo

    function fechar() { janela.hidden = true; motor.marcados = motor.area = motor.eventos.marcar = motor.eventos.marcarCasa = null; }

    const bloco = (titulo, ...itens) => novo('fieldset', {}, novo('legend', { textContent: titulo }), ...itens);
    const marca = (type, name, texto, checked) => novo('label', {}, novo('input', { type, name, checked }), ` ${texto}`);
    const selecao = (titulo, itens, valor) => { const s = novo('select', { ariaLabel: titulo }, ...itens.map(([v, t]) => new Option(t, v, false, String(v) === String(valor)))); return [s, bloco(titulo, s)]; };
    const DONOS = { user: 'Usuário', furni: 'Mobi', room: 'Quarto', context: 'Contexto' };

    // Devolve o que mostrar e como ler o valor na hora de salvar.
    function campo(c, valor) {
        const entrada = props => novo('input', { ariaLabel: c.titulo, ...props });
        const num = v => v === '' ? null : +v;
        switch (c.t) {
            case 'aviso': return { no: novo('p', { textContent: c.texto }) };
            case 'registros': return { no: bloco('Visualizar registros', novo('pre', { textContent: registros.slice(-10).join('\n') || 'Nenhum registro ainda.' })) };
            case 'regua': {
                const r = entrada({ type: 'range', min: c.min, max: c.max, step: c.passo, value: valor, ariaLabel: c.titulo.replace('{v}', '') }), no = bloco('', r);
                (r.oninput = () => { no.firstChild.textContent = c.titulo.replace('{v}', r.value); })();
                return { no, ler: () => +r.value };
            }
            case 'numero': { const e = entrada({ type: 'number', min: c.min, max: c.max, step: c.passo, value: valor, required: true }); return { no: bloco(c.titulo, e), ler: () => +e.value }; }
            case 'faixa': {
                const l = [0, 1].map(i => entrada({ type: 'number', min: c.min, max: c.max, value: valor?.[i] ?? '', placeholder: ['de', 'até'][i], ariaLabel: `${c.titulo} ${['de', 'até'][i]}` }));
                return { no: bloco(`${c.titulo} (vazio: não filtrar)`, novo('div', { className: 'lado' }, ...l)), ler: () => l.map(e => num(e.value)) };
            }
            case 'opcao': { const l = c.itens.map(([v, t]) => marca('radio', c.nome, t, v === valor || v === +valor)); return { no: bloco(c.titulo, ...l), ler: () => c.itens[Math.max(0, l.findIndex(r => r.firstChild.checked))][0] }; }
            case 'varias': { const l = c.itens.map(([v, t]) => marca('checkbox', c.nome, t, valor.includes(v))); return { no: bloco(c.titulo, ...l), ler: () => c.itens.filter((_, i) => l[i].firstChild.checked).map(([v]) => v) }; }
            case 'escolha': { const [s, no] = selecao(c.titulo, c.itens, valor); return { no, ler: () => +s.value }; }
            case 'caixa': { const no = marca('checkbox', c.nome, c.texto, !!valor); return { no, ler: () => no.firstChild.checked }; }
            case 'texto': { const e = entrada({ maxLength: c.max, value: valor }); return { no: bloco(c.titulo, e), ler: () => e.value.trim() }; }
            case 'linhas': { const e = novo('textarea', { rows: 4, maxLength: 1000, value: valor, placeholder: c.dica, ariaLabel: c.titulo }); return { no: bloco(c.titulo, e), ler: () => e.value }; }
            case 'data': { const e = entrada({ type: 'datetime-local', value: valor }); return { no: bloco(c.titulo, e), ler: () => e.value }; }
            case 'cor': { const e = entrada({ type: 'color', value: valor }); return { no: bloco(c.titulo, e), ler: () => e.value }; }
            case 'quem': {
                const e = entrada({ maxLength: 18, value: valor || '', ariaLabel: 'Nome do Habbo' }), l = [marca('radio', 'quem', 'Qualquer Habbo', !valor), marca('radio', 'quem', 'Especificar Habbo', !!valor)], no = bloco('Selecione o nome do ativador:', ...l, e);
                (no.onchange = () => { e.hidden = l[0].firstChild.checked; })();
                return { no, ler: () => l[0].firstChild.checked ? '' : e.value.trim() };
            }
            case 'lista': {
                const itens = c.de === 'salas' ? estado.salas.map(s => [s.id ??= crypto.randomUUID(), s.nome])
                    : variaveis(motor.sala.dados.moveis).map(v => [v.idWired, `${v.wired.nome} (${DONOS[v.classe.slice(7)]})`]);
                const [s, no] = selecao(c.titulo, [['', itens.length ? 'Nenhuma' : c.de === 'salas' ? 'Nenhum quarto' : 'Coloque e configure antes uma caixa de variável'], ...itens], valor);
                return { no, ler: () => s.value };
            }
            case 'vizinhos': {
                const l = [];
                for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const v = `${x},${y}`; l.push(novo('input', { type: 'checkbox', value: v, checked: valor.includes(v), ariaLabel: `Casa ${v}`, className: x || y ? '' : 'centro' })); }
                return { no: bloco(c.titulo, novo('div', { className: 'vizinhos' }, ...l)), ler: () => l.filter(e => e.checked).map(e => e.value) };
            }
            case 'area': {
                let area = valor, aberta = false;
                const no = bloco(c.titulo, 'Clique em um canto da área no quarto e depois no canto oposto.');
                const pintar = () => { motor.area = []; if (area) for (let y = Math.min(area[1], area[3]); y <= Math.max(area[1], area[3]); y++) for (let x = Math.min(area[0], area[2]); x <= Math.max(area[0], area[2]); x++) motor.area.push([x, y]); };
                motor.eventos.marcarCasa = ([x, y]) => { area = aberta ? [area[0], area[1], x, y] : [x, y, x, y]; aberta = !aberta; pintar(); };
                pintar();
                return { no, ler: () => area };
            }
        }
    }

    function configurar(m) {
        abrirPainel(null); motor.selecionar(null); fechar();
        const { sala } = motor, { moveis } = sala.dados, { nome, desc } = sala.info(m), w = cfg(m), p = pecaDe(m.classe), campos = [], ler = {};
        const por = (c, valor = w[c.nome]) => { const { no, ler: l } = campo(c, valor); if (l) ler[c.nome] = l; campos.push(no); };
        const falta = faltaPara(m.classe);
        if (!p) campos.push(novo('p', { textContent: falta ? `Esta peça ainda não funciona: ela precisa de ${falta}, e este hotel ainda não tem isso.` : 'Este mobi Wired ainda não funciona neste hotel.' }));
        p?.campos.forEach(c => por(c));
        const pilha = moveis.filter(a => a.x === m.x && a.y === m.y), nomes = f => pilha.filter(f).map(a => sala.info(a).nome).join(', ');

        const listas = !p ? [] : [...(p.mobis || p.dono ? [['ids', p.mobis?.length ? p.mobis : null]] : []), ...(p.mobis2 ? [['ids2', p.mobis2]] : [])].map(([chave, titulo]) => ({ chave, titulo, set: new Set(alvosDe(m, moveis, chave)) }));
        if (listas.length) {
            let atual = listas[0];
            const contagem = novo('strong'), contar = () => { contagem.textContent = `Selecionar Mobi [${atual.set.size}/${MAX_MOBIS}]`; motor.marcados = atual.set; };
            const abas = listas.length > 1 ? listas.map((l, i) => { const r = marca('radio', 'qualLista', l.titulo, !i); r.onchange = () => { atual = l; contar(); }; return r; }) : [];
            campos.push(bloco('', contagem, ...abas, novo('span', { textContent: 'Você deve selecionar um ou mais mobis para esta ação. Você pode selecionar ou cancelar a seleção de mobis no seu quarto clicando neles.' })));
            motor.eventos.marcar = a => {
                if (a.lado || ehWired(a) !== !!p.caixas) return;
                if (!atual.set.delete(a) && atual.set.size < MAX_MOBIS) atual.set.add(a);
                contar();
            };
            contar();
        } else motor.marcados = new Set();

        if (p && ['act', 'cnd', 'xtra'].includes(p.grupo)) {
            const avancadas = [], fonte = (chave, titulo, itens) => { const [s, no] = selecao(titulo, itens, m.wired?.[chave] ?? itens[0][0]); ler[chave] = () => s.value; avancadas.push(no); };
            if (p.dono || p.mobis && !p.caixas && !p.foto && !m.classe.endsWith('send_signal')) fonte('fonte', 'Selecione a fonte do Mobi:', [['escolhidos', 'Use mobis escolhidos'], ['gatilho', 'Use o item de ativação'], ['seletor', 'Usar mobis do seletor'], ['sinal', 'Usar mobis do sinal'], ['todos', 'Todos os mobis do quarto']]);
            if (p.dono || p.habbo || m.classe.endsWith('output_username')) fonte('fonteHabbo', 'Selecionar usuários fonte:', [['gatilho', 'Use o usuário acionador'], ['seletor', 'Usar usuários do seletor'], ['sinal', 'Usar usuários do Sinal'], ['todos', 'Todos os usuários no quarto']]);
            if (avancadas.length) campos.push(novo('details', {}, novo('summary', { textContent: 'Configurações avançadas' }), ...avancadas));
        }
        if (p?.grupo === 'act') por({ t: 'regua', nome: 'atraso', titulo: 'Efeito de atraso de {v} segundos', min: 0, max: 10, passo: .5 }, m.wired?.atraso ?? 0);
        if (semHabbo(m) && pilha.some(pedeHabbo)) campos.push(bloco('Aviso: Efeitos incompatíveis', `Este Ativador não especifica um Habbo. Você juntou este Ativador com Efeitos (${nomes(pedeHabbo)}) que precisam de alguém para ativá-lo.`));
        if (pedeHabbo(m) && pilha.some(semHabbo)) campos.push(bloco('Aviso: Ativadores incompatíveis', `Este Efeito precisa de um Habbo para ativá-lo. (${nomes(semHabbo)})`));

        form.replaceChildren(novo('div', {}, icone(m.classe), novo('strong', { textContent: nome })), novo('p', { textContent: / desc$/.test(desc) ? '' : desc }), ...campos,
            novo('div', { className: 'acoes' }, novo('button', { textContent: 'Pronto', disabled: !p }), novo('button', { type: 'button', textContent: 'Cancelar', onclick: fechar })));
        form.onsubmit = e => {
            e.preventDefault();
            const ids = l => [...l].filter(a => moveis.includes(a)).map(a => a.idWired ??= crypto.randomUUID());
            m.idWired ??= crypto.randomUUID();
            m.wired = { ...Object.fromEntries(Object.entries(ler).map(([k, f]) => [k, f()])), ...Object.fromEntries(listas.map(l => [l.chave, ids(l.set)])) };
            if (p.foto) m.wired.fotos = Object.fromEntries([...listas[0].set].map(({ idWired, estado = 0, dir, x, y, z }) => [idWired, { estado, dir, x, y, z }]));
            alarmes.delete(m); vezes.delete(m); salvar(); fechar();
        };
        janela.hidden = false;
    }

    return {
        disparar, configurar, fechar, pisou, usarRelogio, estadoMudou, saindo, entrou, 
        ehPlacar: m => PLACAR.test(m.classe), get congelado() { return !!congelado; },
    };
}
