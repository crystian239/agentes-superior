// Regras do WIRED, sem tela. Cada peça é uma linha de tabela: o que a janela pede e o que ela decide.
// As peças clássicas seguem o emulador Arcturus; as novas (sinal, seletor, variável) seguem os textos do próprio Habbo.
// shortcut: há um só Habbo na sala, então "quais usuários" é só sim ou não; vira lista quando houver mais gente.

// Direções do Habbo: 0 olha para -y e segue no sentido horário.
export const DIRS = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
export const EQUIPES = ['', 'Vermelho', 'Verde', 'Azul', 'Amarelo'];

// ---------- Campos da janela

const regua = (nome, titulo, min, max, passo, padrao) => ({ t: 'regua', nome, titulo, min, max, passo, padrao });
const numero = (nome, titulo, min, max, padrao, passo = 1) => ({ t: 'numero', nome, titulo, min, max, passo, padrao });
const opcao = (nome, titulo, textos, padrao = 0) => ({ t: 'opcao', nome, titulo, itens: textos.map((x, i) => Array.isArray(x) ? x : [i, x]), padrao });
const varias = (nome, titulo, textos, padrao = []) => ({ t: 'varias', nome, titulo, itens: textos.map((x, i) => Array.isArray(x) ? x : [i, x]), padrao });
const caixa = (nome, texto) => ({ t: 'caixa', nome, texto, padrao: false });
const texto = (nome, titulo, max = 100) => ({ t: 'texto', nome, titulo, max, padrao: '' });
const faixa = (nome, titulo, min, max) => ({ t: 'faixa', nome, titulo, min, max });
const aviso = texto => ({ t: 'aviso', texto });
const lista = (nome, titulo, de) => ({ t: 'lista', nome, titulo, de, padrao: '' });

const COMPARA = ['Menor que', 'Igual', 'Maior que'];
const SETAS = [[0, '↗'], [1, '→'], [2, '↘'], [3, '↓'], [4, '↙'], [5, '←'], [6, '↖'], [7, '↑']];
const GIROS = ['Nenhuma rotação', 'Rotacionar no sentido horário', 'Rotacionar no sentido anti horário', 'Para direções aleatórias'];
const MOVER = [[0, 'Nenhum movimento'], [4, '↗'], [5, '↘'], [6, '↙'], [7, '↖'], [2, '↖ ↘'], [3, '↗ ↙'], [1, 'Mover aleatoriamente']];
const DIAS = ['Domingo', 'Segunda-Feira', 'Terça-Feira', 'Quarta-Feira', 'Quinta-Feira', 'Sexta-Feira', 'Sábado'];
const MESES = ['Jan.', 'Fev.', 'Mar.', 'Abr.', 'Mai.', 'Jun.', 'Jul.', 'Ago.', 'Set.', 'Out.', 'Nov.', 'Dez.'];
const OPERACOES = [[0, 'Atribuir'], [1, 'Somar'], [2, 'Subtrair'], [3, 'Multiplicar'], [4, 'Dividir'], [5, 'Potência'], [6, 'Módulo'], [40, 'Configurar mínimo'], [41, 'Configurar máximo'], [50, 'Aleatório com limite superior'], [60, 'Valor absoluto']];
const UNIDADES = [['1000', 'Segundos'], ['60000', 'Minutos'], ['3600000', 'Horas'], ['86400000', 'Dias']].map(([v, n]) => [+v, n]);

const TIME = opcao('equipe', 'Escolha um time', EQUIPES.map((n, i) => [i, n]).slice(1), 1);
const TIME_OU_QUALQUER = opcao('equipe', 'Escolha um time', [[0, 'Qualquer Equipe'], ...TIME.itens]);
const NOME = texto('texto', 'Digite o nome:', 18);
export const GESTOS = ['Acenar', 'Dançar', 'Sentar', 'Levantar', 'Dormir', 'Acordar', 'Beijo', 'Rir', 'Pular', 'Placa', 'Curtir'];
const ACAO = opcao('acao', 'Ação:', GESTOS);
const VARIAVEL = lista('variavel', 'Selecione uma variável:', 'variaveis');
const ALTURA = numero('altura', 'Selecionar altura:', 0, 40, 0, .01);
const RELOGIO = [numero('minutos', 'Minutos:', 0, 99, 0), numero('segundos', 'Segundos:', 0, 59.5, 0, .5)];
const AREA = { t: 'area', nome: 'area', titulo: 'Seleção de Área', padrao: null };
const VIZINHOS = { t: 'vizinhos', nome: 'casas', titulo: 'Selecionar Pisos Vizinhos', padrao: ['0,-1', '1,0', '0,1', '-1,0'] };
const CENTRO = opcao('centro', 'Perto de:', ['Use o item de ativação', 'Use o usuário acionador']);
const FOTO = varias('criterios', 'Selecione um critério de Mobi que precisa ser marcado:', [['estado', 'Atual estado do Mobi'], ['dir', 'Atual direção'], ['lugar', 'Atual posição no Quarto'], ['altura', 'Altura atual']], ['estado', 'dir', 'lugar']);
const SELETOR = [caixa('filtrar', 'Filtrar seleção existente'), caixa('inverter', 'Inverter')];
const PONTOS = [regua('pontos', 'Defina os pontos: {v} pontos', 1, 100, 1, 1), regua('vezes', 'Quantidade de tempo por jogo: {v}', 1, 10, 1, 1), opcao('tira', 'Tipo de efeito:', ['Adicionar pontos', 'Remover pontos'])];

// ---------- Contas

const igual = (a, b) => a.toLowerCase() === b.toLowerCase();
const compara = (a, modo, b) => modo === 0 ? a < b : modo === 1 ? a === b : a > b;
const dentro = (v, [de, ate] = []) => (de ?? -Infinity) <= v && v <= (ate ?? Infinity);
const naLista = (l, v) => !l.length || l.includes(v);
const um = l => l[Math.floor(Math.random() * l.length)];
const segundosDe = w => w.minutos * 60 + w.segundos;
const naCasa = ([x, y], m) => m.x === x && m.y === y;

export function operar(op, a, b) {
    const r = { 0: b, 1: a + b, 2: a - b, 3: a * b, 4: b ? a / b : a, 5: a ** b, 6: b ? a % b : a, 40: Math.max(a, b), 41: Math.min(a, b), 50: Math.floor(Math.random() * (Math.max(0, b) + 1)), 60: Math.abs(a) }[op];
    return Math.max(-(2 ** 31), Math.min(2 ** 31 - 1, Math.trunc(r))) || 0;
}

// ---------- Quem e o que a peça alcança

// Só as caixas: alavanca, botão, piso colorido e placar também começam com wf_, mas são mobis comuns.
export const ehWired = m => /^wf_(trg|cnd|act|xtra|slc|var)_/.test(m.classe);
const comuns = moveis => moveis.filter(m => !ehWired(m) && !m.lado);

export const alvosDe = (m, moveis, chave = 'ids') => moveis.filter(a => a.idWired && m.wired?.[chave]?.includes(a.idWired));

// O que está configurado, com o padrão de cada campo que a pessoa não mexeu.
export function cfg(m) {
    const w = {};
    for (const c of PECAS[m.classe]?.campos ?? []) if (c.nome) w[c.nome] = c.padrao;
    for (const [k, v] of Object.entries(m.wired ?? {})) if (v != null) w[k] = v;
    return w;
}

export function mobisDe(m, ctx, { moveis }) {
    switch (m.wired?.fonte) {
        case 'gatilho': return ctx.mobi ? [ctx.mobi] : [];
        case 'seletor': return ctx.mobis ?? [];
        case 'sinal': return ctx.sinal?.mobis ?? [];
        case 'todos': return comuns(moveis);
    }
    return alvosDe(m, moveis);
}

export function habboDe(m, ctx) {
    switch (m.wired?.fonteHabbo) {
        case 'seletor': return !!ctx.escolheuHabbo;
        case 'sinal': return !!ctx.sinal?.habbo;
        case 'todos': return true;
    }
    return !!ctx.habbo;
}

// ---------- Variáveis: a caixa dá o nome e cada dono guarda { v, criada, mudou } na chave dela

export const variaveis = moveis => moveis.filter(m => /^wf_var_(user|furni|room|context)$/.test(m.classe) && m.wired?.nome);
export const acharVariavel = (id, moveis) => id && variaveis(moveis).find(v => v.idWired === id);

export function cofres(v, m, ctx, mundo) {
    const { dados } = mundo.sala;
    switch (v?.classe) {
        case 'wf_var_user': return habboDe(m, ctx) ? [dados.varsHabbo ??= {}] : [];
        case 'wf_var_room': return [dados.varsSala ??= {}];
        case 'wf_var_context': return [ctx.vars];
        case 'wf_var_furni': return mobisDe(m, ctx, mundo).map(a => a.vars ??= {});
    }
    return [];
}
const valores = (m, ctx, mundo, id = cfg(m).variavel) => cofres(acharVariavel(id, mundo.moveis), m, ctx, mundo).map(c => c[id]);

// "0=zero" por linha, na caixa Conector de Texto empilhada com a variável.
export function textosDa(v, moveis) {
    const c = moveis.find(m => m.classe === 'wf_xtra_var_text_connector' && naCasa([v.x, v.y], m));
    return new Map((c ? cfg(c).linhas : '').split('\n').map(l => l.match(/^\s*(-?\d+)\s*=\s*(.+?)\s*$/)).filter(Boolean).map(([, n, t]) => [+n, t]));
}

// Troca $(nome) pelo que as peças "Campo" da mesma pilha dizem.
export function preencherTexto(frase, ctx, mundo) {
    const { nome, moveis, sala } = mundo;
    for (const m of ctx.pilha) {
        const w = cfg(m);
        if (!m.classe.startsWith('wf_xtra_text_output_') || !w.nome) continue;
        const v = acharVariavel(w.variavel, moveis), textos = v && w.formato ? textosDa(v, moveis) : null;
        const partes = m.classe.endsWith('_username') ? habboDe(m, ctx) ? [nome] : []
            : m.classe.endsWith('_furni_name') ? mobisDe(m, ctx, mundo).map(a => sala.info(a).nome)
            : valores(m, ctx, mundo).map(c => c ? textos?.get(c.v) ?? c.v : '');
        frase = frase.replaceAll(`$(${w.nome})`, () => (w.tipo ? partes : partes.slice(0, 1)).join(w.separador || ', '));
    }
    return frase;
}

// ---------- Ativadores. "habbo" marca os que trazem alguém; e é o evento.

const inclui = (m, e, chave = 'mobi') => !!e[chave] && alvosDe(m, [e[chave]]).length > 0;
const doTipo = tipo => (w, e) => e.tipo === tipo;
const noMobi = tipo => (w, e, m) => e.tipo === tipo && inclui(m, e);
const venceu = (w, e, m) => e.tipo === 'tempo' && e.caixas.has(m);

function ouviu(w, e) {
    if (e.tipo !== 'fala' || !w.texto) return false;
    const nomes = [], molde = w.texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\$\\\(([^)]+?)\\\)/g, (_, n) => { nomes.push(n); return '(.+?)'; });
    const r = e.fala.match(new RegExp(w.exata || nomes.length ? `^${molde}$` : molde, 'i'));
    return r && { capturas: Object.fromEntries(nomes.map((n, i) => [n, r[i + 1]])), ocultar: w.ocultar };
}
const mudouVariavel = (w, e) => e.tipo === 'variavel' && e.id === w.variavel
    && w.quando.includes(e.modo !== 'mudou' ? { criada: 0, apagada: 4 }[e.modo] : e.depois > e.antes ? 1 : e.depois < e.antes ? 2 : 3);

const GATILHOS = {
    enter_room: { habbo: 1, campos: [{ t: 'quem', nome: 'quem', padrao: '' }], se: (w, e) => e.tipo === 'entrada' && (!w.quem || igual(w.quem, e.nome)) },
    leave_room: { habbo: 1, campos: [], se: doTipo('saida') },
    room_initializes: { campos: [], se: doTipo('inicio') },
    says_something: { habbo: 1, campos: [texto('texto', 'O que é dito:'), { t: 'opcao', nome: 'exata', titulo: 'Escolha o tipo:', itens: [[0, 'Contém palavra-chave'], [1, 'Combinação exata']], padrao: 0 }, caixa('ocultar', 'Ocultar a mensagem do gatilho')], se: ouviu },
    periodically: { relogio: 'repete', campos: [regua('segundos', 'Temporizador: {v} segundos', .5, 30, .5, 5)], se: venceu },
    period_short: { relogio: 'repete', campos: [regua('ms', 'Configurar intervalo: {v} millisegundos', 50, 500, 50, 500)], se: venceu },
    period_long: { relogio: 'repete', campos: [regua('segundos', 'Estabelecer o tempo: {v} segundos', 5, 600, 5, 60)], se: venceu },
    at_given_time: { relogio: 'uma', campos: [regua('segundos', 'Temporizador: {v} segundos', .5, 600, .5, 5)], se: venceu },
    at_time_long: { relogio: 'uma', campos: [regua('segundos', 'Estabelecer o tempo: {v} segundos', 5, 600, 5, 60)], se: venceu },
    state_changed: { habbo: 1, mobis: 1, campos: [], se: noMobi('usado') },
    stuff_state: { mobis: 1, campos: [], se: noMobi('estado') },
    walks_on_furni: { habbo: 1, mobis: 1, campos: [], se: noMobi('entrou') },
    walks_off_furni: { habbo: 1, mobis: 1, campos: [], se: noMobi('saiu') },
    click_furni: { habbo: 1, mobis: 1, campos: [], se: noMobi('clique') },
    click_tile: { habbo: 1, mobis: 1, campos: [aviso('Sem nenhum mobi escolhido, vale qualquer casa vazia do piso.')], se: (w, e, m) => e.tipo === 'clique' && (m.wired?.ids?.length ? inclui(m, e) : !!e.casa) },
    click_user: { habbo: 1, campos: [], se: (w, e) => e.tipo === 'clique' && !!e.avatar },
    user_performs_action: { habbo: 1, campos: [ACAO, regua('danca', 'Filtrar por Dança: {v} (0 vale qualquer uma)', 0, 4, 1, 0)], se: (w, e) => e.tipo === 'acao' && e.acao === w.acao && (w.acao !== 1 || !w.danca || w.danca === e.danca) },
    collision: { habbo: 1, campos: [], se: doTipo('batida') },
    score_achieved: { habbo: 1, campos: [regua('pontos', 'Time precisa marcar: {v} pontos', 1, 1000, 1, 10)], se: (w, e) => e.tipo === 'pontos' && e.antes < w.pontos && e.depois >= w.pontos },
    game_starts: { campos: [], se: doTipo('jogo') },
    game_ends: { campos: [], se: doTipo('fim') },
    clock_counter: { mobis: 1, campos: [aviso('Escolha um ou mais cronômetros.'), ...RELOGIO], se: (w, e, m) => e.tipo === 'relogio' && inclui(m, e) && (s => e.depois > e.antes ? e.antes < s && s <= e.depois : e.depois <= s && s < e.antes)(segundosDe(w)) },
    recv_signal: { mobis: 1, campos: [aviso('Escolha a antena que recebe o sinal.')], se: (w, e, m) => e.tipo === 'sinal' && alvosDe(m, e.antenas).length > 0 },
    var_changed: { campos: [VARIAVEL, varias('quando', 'Ativar quando a variável for:', ['Criada', 'Aumentou', 'Diminuiu', 'Inalterado', 'Apagada'], [0, 1, 2, 4])], se: mudouVariavel },
};

// ---------- Condições. "habbo" marca as que falam de alguém: sem ninguém, elas falham, inclusive as negativas.

const nao = p => ({ ...p, se: (...a) => !p.se(...a) });
const bateFoto = (w, { alvos }) => alvos.every(a => {
    const f = w.fotos?.[a.idWired], c = w.criterios;
    return !f || (!c.includes('estado') || f.estado === (a.estado ?? 0)) && (!c.includes('dir') || f.dir === a.dir) && (!c.includes('lugar') || f.x === a.x && f.y === a.y) && (!c.includes('altura') || f.z === a.z);
});
function fazendo(w, { mundo: { eu } }) {
    const acao = GESTOS[w.acao];
    switch (acao) {
        case 'Acenar': return eu.aceno > 0;
        case 'Dançar': return eu.danca > 0 && (!w.danca || w.danca === eu.danca);
        case 'Sentar': return eu.noChao || eu.base === 'sit';
        case 'Levantar': return !eu.noChao && eu.base === 'std';
        case 'Dormir': return eu.dormindo;
        case 'Acordar': return !eu.dormindo;
        default: return !!acao && eu.gesto === acao;
    }
}
const comHabbo = (a, { sala, eu }) => sala.em(...eu.casa).includes(a);
const algumOuTodos = (todos, l, f) => todos ? l.every(f) : l.some(f);
const rankDe = (placar, e) => 1 + placar.filter((p, i) => i && p > placar[e]).length;

const CONDICOES = {
    time_more_than: { campos: [regua('segundos', 'Ativador será ligado em {v} segundos', .5, 600, .5, 5)], se: (w, { mundo }) => mundo.desde > w.segundos },
    time_less_than: { campos: [regua('segundos', 'O Ativador está ligado por {v} segundos', .5, 600, .5, 5)], se: (w, { mundo }) => mundo.desde < w.segundos },
    trggrer_on_frn: { habbo: 1, mobis: 1, campos: [], se: (w, { alvos, mundo }) => alvos.some(a => comHabbo(a, mundo)) },
    furnis_hv_avtrs: { mobis: 1, campos: [opcao('todos', 'Permite ativação se:', ['Se um dos mobis selecionados possui um avatar nele', 'Se todos os mobis selecionados possuem avatares neles'], 1)], se: (w, { alvos, mundo }) => algumOuTodos(w.todos, alvos, a => comHabbo(a, mundo)) },
    not_hv_avtrs: { mobis: 1, campos: [opcao('todos', 'Defina a condição:', ['Se um dos mobis selecionados não possui nenhum avatar nele', 'Se todos os mobis selecionados não possuem avatares neles'], 1)], se: (w, { alvos, mundo }) => algumOuTodos(w.todos, alvos, a => !comHabbo(a, mundo)) },
    has_furni_on: { mobis: 1, campos: [opcao('todos', 'Permite ativação se:', ['Se um dos Mobis selecionados tem Mobi em cima', 'Todos os Mobis selecionados têm Mobi em cima'])], se: (w, { alvos, mundo }) => !alvos.length || algumOuTodos(w.todos, alvos, a => mundo.sala.emCima(a)) },
    not_furni_on: { mobis: 1, campos: [opcao('todos', 'Defina a condição:', ['Se um ou mais mobis selecionados NÃO têm mobis em cima.', 'Todos os mobis selecionados NÃO têm outros mobis em cima'])], se: (w, { alvos, mundo }) => !alvos.length || algumOuTodos(w.todos, alvos, a => !mundo.sala.emCima(a)) },
    match_snapshot: { mobis: 1, foto: 1, campos: [FOTO], se: bateFoto },
    stuff_is: { mobis: 1, campos: [], se: (w, { alvos, ctx }) => !!ctx.mobi && alvos.some(a => a === ctx.mobi || a.classe === ctx.mobi.classe) },
    actor_in_team: { habbo: 1, campos: [TIME], se: (w, { mundo }) => mundo.equipe === w.equipe },
    user_count_in: { campos: [regua('min', 'Ao menos {v} pessoas', 1, 125, 1, 1), regua('max', 'Não mais de {v} pessoas', 1, 125, 1, 125)], se: (w, { mundo }) => mundo.pessoas >= w.min && mundo.pessoas <= w.max },
    date_rng_active: { campos: [{ t: 'data', nome: 'de', titulo: 'Data de início:', padrao: '' }, { t: 'data', nome: 'ate', titulo: 'Data do final:', padrao: '' }], se: (w, { mundo }) => (!w.de || mundo.agora >= new Date(w.de)) && (!w.ate || mundo.agora <= new Date(w.ate)) },
    match_date: { campos: [varias('semana', 'Dia da semana:', DIAS), varias('meses', 'Mês:', MESES), faixa('dias', 'Dia:', 1, 31), faixa('anos', 'Ano:', 2000, 2100)], se: (w, { mundo: { agora: d } }) => naLista(w.semana, d.getDay()) && naLista(w.meses, d.getMonth()) && dentro(d.getDate(), w.dias) && dentro(d.getFullYear(), w.anos) },
    match_time: { campos: [faixa('horas', 'Horas:', 0, 23), faixa('minutos', 'Minutos:', 0, 59), faixa('segundos', 'Segundos:', 0, 59)], se: (w, { mundo: { agora: d } }) => dentro(d.getHours(), w.horas) && dentro(d.getMinutes(), w.minutos) && dentro(d.getSeconds(), w.segundos) },
    user_performs_action: { habbo: 1, campos: GATILHOS.user_performs_action.campos, se: fazendo },
    triggerer_match: { habbo: 1, campos: [NOME], se: (w, { mundo }) => igual(w.texto, mundo.nome) },
    actor_dir: { habbo: 1, campos: [varias('dirs', 'Selecionar direção:', SETAS)], se: (w, { mundo }) => w.dirs.includes(mundo.eu.dir) },
    counter_time_matches: { mobis: 1, campos: [opcao('compara', 'Escolha o tipo:', COMPARA, 1), ...RELOGIO], se: (w, { alvos }) => alvos.length > 0 && alvos.every(a => compara(Math.floor((a.tempo ?? 0) * 2) / 2, w.compara, segundosDe(w))) },
    team_has_rank: { campos: [TIME, opcao('lugar', 'Posicionamento:', [[1, '1º'], [2, '2º'], [3, '3º'], [4, '4º']], 1)], se: (w, { mundo }) => rankDe(mundo.placar, w.equipe) === w.lugar },
    team_has_score: { campos: [TIME, opcao('compara', 'Escolha o tipo:', COMPARA, 1), numero('pontos', 'Comparar com:', 0, 9999, 1)], se: (w, { mundo }) => compara(mundo.placar[w.equipe], w.compara, w.pontos) },
    has_altitude: { mobis: 1, campos: [opcao('compara', 'Escolha o tipo:', COMPARA, 1), ALTURA], se: (w, { alvos }) => alvos.length > 0 && alvos.every(a => compara(Math.round(a.z * 100), w.compara, Math.round(w.altura * 100))) },
    slc_quantity: { campos: [opcao('de', 'Selecione a fonte:', ['Usar mobis do seletor', 'Usar usuários do seletor']), opcao('compara', 'Escolha o tipo:', COMPARA, 1), numero('n', 'Comparar com:', 0, 999, 1)], se: (w, { ctx }) => compara(w.de ? +!!ctx.escolheuHabbo : (ctx.mobis ?? []).length, w.compara, w.n) },
    valid_moves: { campos: [], se: (w, { ctx, mundo }) => ctx.pilha.every(m => !PECAS[m.classe]?.planeja || (p => p.length > 0 && p.every(q => q.z != null))([...planejar(m, ctx, mundo)])) },
    has_var: { dono: 1, campos: [VARIAVEL], se: (w, { m, ctx, mundo }) => (l => l.length > 0 && l.every(Boolean))(valores(m, ctx, mundo)) },
    var_val_match: { dono: 1, campos: [VARIAVEL, opcao('compara', 'Comparar valor:', COMPARA, 1), numero('valor', 'Definir valor:', -1e9, 1e9, 0), lista('outra', 'Ou a partir da variável:', 'variaveis')], se: (w, { m, ctx, mundo }) => {
        const l = valores(m, ctx, mundo), b = w.outra ? valores(m, ctx, mundo, w.outra)[0]?.v : w.valor;
        return b != null && l.length > 0 && l.every(c => c && compara(c.v, w.compara, b));
    } },
    var_age_match: { dono: 1, campos: [VARIAVEL, opcao('qual', 'Comparar valor:', ['Data de criação', 'Data da última modificação']), opcao('compara', 'Escolha o tipo:', COMPARA, 2), numero('n', 'Duração:', 0, 9999, 5), opcao('unidade', 'Selecionar tempo', UNIDADES, 1000)], se: (w, { m, ctx, mundo }) => {
        const l = valores(m, ctx, mundo), idade = c => Math.floor((mundo.agora - (w.qual ? c.mudou : c.criada)) / w.unidade);
        return l.length > 0 && l.every(c => c && compara(idade(c), w.compara, w.n));
    } },
};
Object.assign(CONDICOES, {
    not_trggrer_on: nao(CONDICOES.trggrer_on_frn), not_match_snap: nao(CONDICOES.match_snapshot), not_in_team: nao(CONDICOES.actor_in_team),
    not_user_count: nao(CONDICOES.user_count_in), not_stuff_is: nao(CONDICOES.stuff_is), not_user_performs_action: nao(CONDICOES.user_performs_action),
    not_triggerer_match: nao(CONDICOES.triggerer_match), neg_has_var: nao(CONDICOES.has_var),
});

// ---------- Seletores: devolvem mobis ou, para o Habbo, sim ou não

const naArea = (a, x, y) => !!a && x >= Math.min(a[0], a[2]) && x <= Math.max(a[0], a[2]) && y >= Math.min(a[1], a[3]) && y <= Math.max(a[1], a[3]);
function vizinhasDe(w, { ctx, mundo }) {
    const c = w.centro ? ctx.habbo && mundo.eu.casa : ctx.mobi && [ctx.mobi.x, ctx.mobi.y];
    return c ? w.casas.map(d => d.split(',').map(Number)).map(([x, y]) => [c[0] + x, c[1] + y]) : [];
}
function noMesmoLugar(w, { alvos, mundo: { sala, moveis } }) {
    const l = new Set();
    for (const a of alvos) for (const c of sala.casas(sala.info(a), a.x, a.y, a.dir)) for (const b of sala.em(...c, a))
        if (w.modo === 3 || (w.modo === 0 ? b.z > a.z : w.modo === 1 ? b.z < a.z : b.z === a.z)) l.add(b);
    return comuns(moveis).filter(b => l.has(b));
}
function deLonge(w, { m, ctx, mundo }, tipo) {
    const casas = new Set(alvosDe(m, mundo.moveis).map(a => `${a.x},${a.y}`));
    const saidas = [...casas].map(c => selecionar(mundo.moveis.filter(b => ehWired(b) && `${b.x},${b.y}` === c && b.classe !== m.classe), { ...ctx, mobis: null, escolheuHabbo: null }, mundo));
    if (tipo === 'habbo') return saidas.some(s => s.escolheuHabbo != null) ? saidas[w.juncao ? 'every' : 'some'](s => s.escolheuHabbo) : null;
    const l = saidas.filter(s => s.mobis).map(s => s.mobis);
    return l.length ? comuns(mundo.moveis).filter(a => l[w.juncao ? 'every' : 'some'](s => s.includes(a))) : null;
}

const SELETORES = {
    furni_picks: { mobis: 1, campos: [], mobi: (w, { alvos }) => alvos },
    furni_area: { campos: [AREA], mobi: (w, { mundo }) => comuns(mundo.moveis).filter(a => naArea(w.area, a.x, a.y)) },
    furni_bytype: { mobis: 1, campos: [caixa('mesmoEstado', 'Selecione mobis apenas se o estado corresponder')], mobi: (w, { alvos, mundo }) => comuns(mundo.moveis).filter(a => alvos.some(b => a.classe === b.classe && (!w.mesmoEstado || a.estado === b.estado))) },
    furni_onfurni: { mobis: 1, campos: [opcao('modo', 'Selecione mobis:', ['Mobis acima de Mobis', 'Mobis sob Mobis', 'Mobis na mesma altura', 'Todos os mobis no piso'])], mobi: noMesmoLugar },
    furni_altitude: { campos: [opcao('compara', 'Escolha o tipo:', COMPARA, 1), ALTURA], mobi: (w, { mundo }) => comuns(mundo.moveis).filter(a => compara(Math.round(a.z * 100), w.compara, Math.round(w.altura * 100))) },
    furni_neighborhood: { campos: [CENTRO, VIZINHOS], mobi: (w, o) => comuns(o.mundo.moveis).filter(a => vizinhasDe(w, o).some(c => naCasa(c, a))) },
    furni_signal: { campos: [], mobi: (w, { ctx }) => ctx.sinal?.mobis ?? [] },
    furni_with_var: { campos: [VARIAVEL, caixa('porValor', 'Selecionar por valor'), opcao('compara', 'Comparar valor:', COMPARA, 1), numero('valor', 'Definir valor:', -1e9, 1e9, 0)], mobi: (w, { mundo }) => comuns(mundo.moveis).filter(a => (c => c && (!w.porValor || compara(c.v, w.compara, w.valor)))(a.vars?.[w.variavel])) },
    users_area: { campos: [AREA], pessoa: (w, { mundo }) => naArea(w.area, ...mundo.eu.casa) },
    users_byname: { campos: [{ t: 'linhas', nome: 'texto', titulo: 'Digite os nomes:', dica: 'Um nome por linha', padrao: '' }], pessoa: (w, { mundo }) => w.texto.split('\n').some(n => igual(n.trim(), mundo.nome)) },
    users_bytype: { campos: [opcao('tipo', 'Tipo de Usuário:', [[1, 'Habbo'], [2, 'Mascote'], [4, 'Bot']], 1)], pessoa: w => w.tipo === 1 },
    users_byaction: { campos: GATILHOS.user_performs_action.campos, pessoa: fazendo },
    users_onfurni: { mobis: 1, campos: [], pessoa: (w, { alvos, mundo }) => alvos.some(a => comHabbo(a, mundo)) },
    users_team: { campos: [TIME_OU_QUALQUER], pessoa: (w, { mundo }) => w.equipe ? mundo.equipe === w.equipe : mundo.equipe > 0 },
    users_neighborhood: { campos: [CENTRO, VIZINHOS], pessoa: (w, o) => vizinhasDe(w, o).some(([x, y]) => x === o.mundo.eu.casa[0] && y === o.mundo.eu.casa[1]) },
    users_signal: { campos: [], pessoa: (w, { ctx }) => !!ctx.sinal?.habbo },
    users_with_var: { campos: [VARIAVEL], pessoa: (w, { mundo }) => !!mundo.sala.dados.varsHabbo?.[w.variavel] },
    remote: { mobis: 1, caixas: 1, campos: [opcao('juncao', 'Tipo de seleção:', ['União', 'Intersecção'])], mobi: (w, o) => deLonge(w, o, 'mobi'), pessoa: (w, o) => deLonge(w, o, 'habbo') },
};
for (const p of Object.values(SELETORES)) p.campos = [...p.campos, ...SELETOR];

function selecionar(pilha, ctx, mundo) {
    const todos = comuns(mundo.moveis);
    for (const m of pilha) {
        const p = PECAS[m.classe], w = cfg(m), o = { m, ctx, mundo, alvos: alvosDe(m, mundo.moveis) };
        const l = p?.mobi?.(w, o), h = p?.pessoa?.(w, o);
        if (l) {
            const s = w.inverter ? todos.filter(a => !l.includes(a)) : l;
            ctx.mobis = !ctx.mobis ? s : todos.filter(a => w.filtrar ? ctx.mobis.includes(a) && s.includes(a) : ctx.mobis.includes(a) || s.includes(a));
        }
        if (h != null) {
            const s = h !== w.inverter;
            ctx.escolheuHabbo = ctx.escolheuHabbo == null ? s : w.filtrar ? ctx.escolheuHabbo && s : ctx.escolheuHabbo || s;
        }
    }
    for (const m of pilha) {
        const w = cfg(m), qual = m.classe.slice(8);
        if (/^filter_furni/.test(qual) && ctx.mobis) {
            const valor = a => { const c = a.vars?.[w.variavel]; return c && [c.v, -c.v, -c.criada, c.criada, -c.mudou, c.mudou][w.ordem]; };
            const l = qual === 'filter_furni' ? ctx.mobis : ctx.mobis.filter(a => valor(a) != null).sort((a, b) => valor(b) - valor(a));
            ctx.mobis = l.slice(0, w.n);
        }
        if (qual === 'filter_users_by_var' && ctx.escolheuHabbo) ctx.escolheuHabbo = !!mundo.sala.dados.varsHabbo?.[w.variavel];
    }
    return ctx;
}

// ---------- Efeitos que movem mobis. Cada um diz aonde o mobi iria; z null é "não cabe" e bate é "há um Habbo no caminho".

const ultimas = new WeakMap(), rumos = new WeakMap();
const adiante = (a, d, n = 1) => [a.x + DIRS[d][0] * n, a.y + DIRS[d][1] * n];

function* perseguir(w, { alvos, mundo: { eu }, vai }) {
    for (const a of alvos) {
        const achou = [1, 2, 3].flatMap(n => [0, 2, 4, 6].map(d => [n, d])).find(([n, d]) => adiante(a, d, n).join() === eu.casa.join());
        if (achou?.[0] === 1) { yield { a, bate: true }; continue; }
        const livres = [0, 2, 4, 6].filter(d => vai(a, ...adiante(a, d)).z != null), volta = (ultimas.get(a) + 4) % 8;
        // Sem ninguém por perto passeia, mas só volta por onde veio se não houver outra saída.
        const d = achou && livres.includes(achou[1]) ? achou[1] : um(livres.length > 1 ? livres.filter(l => l !== volta) : livres);
        if (d == null) continue;
        ultimas.set(a, d);
        yield vai(a, ...adiante(a, d));
    }
}
function* fugir(w, { alvos, mundo: { eu }, vai }) {
    for (const a of alvos) {
        const dx = a.x - eu.casa[0], dy = a.y - eu.casa[1];
        if (Math.hypot(dx, dy) <= 1) yield { a, bate: true };
        else yield Math.abs(dx) > Math.abs(dy) ? vai(a, a.x + Math.sign(dx), a.y) : vai(a, a.x, a.y + Math.sign(dy));
    }
}
function girado(a, giro, direcoes) {
    const l = direcoes(a.classe), i = l.indexOf(a.dir);
    if (!giro || l.length < 2) return a.dir;
    return giro === 3 ? um(l.filter(d => d !== a.dir)) : l[(i + (giro === 1 ? 1 : -1) + l.length) % l.length];
}
const rumoDe = v => v >= 4 ? (v - 4) * 2 : um(v === 1 ? [0, 2, 4, 6] : v === 2 ? [2, 6] : [0, 4]);
function* moverGirar(w, { alvos, mundo, vai }) {
    for (const a of alvos) yield vai(a, ...(w.mover ? adiante(a, rumoDe(w.mover)) : [a.x, a.y]), girado(a, w.girar, mundo.direcoes));
}
function* seguirRumo(w, { m, alvos, mundo: { eu }, vai }) {
    if (!rumos.has(m)) rumos.set(m, new WeakMap());
    const meus = rumos.get(m);
    for (const a of alvos) {
        let d = meus.get(a) ?? w.inicio, p;
        for (let i = 0; i < 8; i++) {
            p = vai(a, ...adiante(a, d));
            p.bate = adiante(a, d).join() === eu.casa.join();
            if (p.z != null || p.bate || !w.vira) break;
            d = w.vira === 6 ? Math.floor(Math.random() * 8) : (d + [0, 1, 2, 7, 6, 4][w.vira]) % 8;
        }
        meus.set(a, d);
        yield p;
    }
}
const filas = new WeakMap();
function* levarAoAlvo(w, { m, alvos, ctx, vai }) {
    const b = um(alvos), a = ctx.mobi;
    if (!a || !b) return;
    const n = filas.has(m) ? filas.get(m) + w.espaco : 0, longe = vai(a, ...adiante(b, w.inicio, n + 1));
    filas.set(m, longe.z != null ? n : 0);
    yield longe.z != null ? longe : vai(a, ...adiante(b, w.inicio));
}
function* aproximar(w, { alvos, alvos2, habbo, mundo: { eu }, vai }) {
    const alvo = w.rumo ? habbo && { x: eu.casa[0], y: eu.casa[1] } : alvos2[0];
    if (!alvo) return;
    for (const a of alvos) {
        let p = null, de = { ...a };
        for (let i = 0; i < w.n; i++) {
            const dx = alvo.x - de.x, dy = alvo.y - de.y;
            const passos = [[Math.sign(dx), 0], [0, Math.sign(dy)]].filter(([x, y]) => x || y);
            if (Math.abs(dy) > Math.abs(dx)) passos.reverse();
            const q = passos.map(([x, y]) => vai(a, de.x + x, de.y + y)).find(q => q.z != null);
            if (!q) break;
            p = q; de = { x: q.x, y: q.y };
        }
        if (p) yield p; else yield { a, z: null, bate: !!w.rumo && Math.abs(alvo.x - a.x) + Math.abs(alvo.y - a.y) === 1 };
    }
}
function* emGrupo(w, { alvos, alvos2, vai }) {
    if (!alvos.length || !alvos2.length) return;
    const dx = alvos2[0].x - alvos[0].x, dy = alvos2[0].y - alvos[0].y, l = alvos.map(a => vai(a, a.x + dx, a.y + dy, a.dir, alvos));
    if (l.every(p => p.z != null)) yield* l;
}
function* voltarFoto(w, { alvos, vai }) {
    for (const a of alvos) {
        const f = w.fotos?.[a.idWired], c = w.criterios;
        if (!f) continue;
        const p = vai(a, ...(c.includes('lugar') ? [f.x, f.y] : [a.x, a.y]), c.includes('dir') ? f.dir : a.dir);
        if (c.includes('altura') && p.z != null) p.z = f.z;
        if (c.includes('estado')) p.estado = f.estado;
        yield p;
    }
}
function* mudarAltura(w, { alvos, vai }) {
    for (const a of alvos) yield { ...vai(a, a.x, a.y), z: Math.max(0, Math.min(40, w.op === 2 ? w.altura : a.z + (w.op ? -w.altura : w.altura))) };
}

const ALVO = 'Os mobis alvo:', MOVIDOS = 'Os móveis em movimento:';
const EFEITOS = {
    toggle_state: { mobis: 1, campos: [opcao('tipo', 'Escolha o tipo de alternância:', ['Alternar para o próximo estado', 'Alternar para o estado anterior'])] },
    toggle_to_rnd: { mobis: 1, campos: [] },
    match_to_sshot: { mobis: 1, foto: 1, campos: [FOTO], planeja: voltarFoto },
    chase: { mobis: 1, campos: [], planeja: perseguir },
    flee: { mobis: 1, campos: [], planeja: fugir },
    move_rotate: { mobis: 1, campos: [opcao('mover', 'Mover Mobi:', MOVER), opcao('girar', 'Girar Mobi:', GIROS)], planeja: moverGirar },
    move_to_dir: { mobis: 1, campos: [opcao('inicio', 'Direção de Início', SETAS), opcao('vira', 'Quando o movimento é bloqueado', ['Esperar', 'Girar à direita 45 graus', 'Girar à direita 90 graus', 'Girar à esquerda 45 graus', 'Girar à esquerda 90 graus', 'Voltar para trás', 'Girar em direção aleatória'])], planeja: seguirRumo },
    move_furni_to: { mobis: 1, campos: [aviso('Move o mobi que ativou o Wired para perto de um dos escolhidos.'), opcao('inicio', 'Selecionar direção:', SETAS), regua('espaco', 'Distância entre os mobis: {v}', 1, 5, 1, 1)], planeja: levarAoAlvo },
    rel_mov: { mobis: 1, campos: [regua('dx', 'Mover {v} quadrados no eixo X', -20, 20, 1, 1), regua('dy', 'Mover {v} quadrados no eixo Y', -20, 20, 1, 0)], *planeja(w, { alvos, vai }) { for (const a of alvos) yield vai(a, a.x + w.dx, a.y + w.dy); } },
    furni_to_furni: { mobis: MOVIDOS, mobis2: ALVO, campos: [], *planeja(w, { alvos, alvos2, vai }) { for (const [i, a] of alvos.entries()) if (alvos2.length) { const b = alvos2[i % alvos2.length]; yield vai(a, b.x, b.y); } } },
    furni_to_user: { habbo: 1, mobis: MOVIDOS, campos: [], *planeja(w, { alvos, mundo: { eu }, vai }) { for (const a of alvos) yield vai(a, ...eu.casa); } },
    move_furni_towards: { mobis: MOVIDOS, mobis2: ALVO, campos: [opcao('rumo', 'Selecionar alvo:', ['Mobis escolhidos', 'O usuário alvo']), regua('n', 'Quadrados a percorrer: {v}', 1, 10, 1, 1)], planeja: aproximar },
    move_furni_as_group: { mobis: MOVIDOS, mobis2: ALVO, campos: [], planeja: emGrupo },
    set_altitude: { mobis: 1, campos: [opcao('op', 'Tipo de efeito:', ['Aumentar', 'Diminuir', 'Configurar valor'], 2), ALTURA], planeja: mudarAltura },
    place_furni: { mobis: 1, campos: [aviso('Coloca uma cópia temporária do mobi escolhido, que some quando você sai do quarto.'), numero('dx', 'Deslocamento X =', -20, 20, 1), numero('dy', 'Deslocamento Y =', -20, 20, 0)] },
    remove_furni: { mobis: 1, campos: [aviso('Só remove mobis temporários. Use "Todos os mobis do quarto" para limpar tudo.')] },
    set_visibility: { mobis: 1, campos: [regua('nivel', 'Visibilidade: {v}%', 0, 100, 5, 0), caixa('atravessa', 'Permitir que os cliques atravessem o alvo')] },
    set_highlight: { mobis: 1, campos: [opcao('ligado', 'Realce:', ['Desativado', 'Ativado'], 1), { t: 'cor', nome: 'cor', titulo: 'Cor do realce:', padrao: '#ffd24a' }, regua('forca', 'Intensidade: {v}%', 10, 100, 10, 50)] },
    teleport_to: { habbo: 1, mobis: 1, campos: [caixa('rapido', 'Teletransporte rápido')] },
    user_to_furni: { habbo: 1, mobis: 1, campos: [] },
    user_walk_to_furni: { habbo: 1, mobis: 1, campos: [] },
    move_rotate_user: { habbo: 1, campos: [opcao('mover', 'Mover usuário:', [[-1, 'Nenhum movimento'], ...SETAS], -1), opcao('girar', 'Girar usuário:', [[-1, 'Nenhuma rotação'], ...SETAS], -1)] },
    teleport_to_room: { habbo: 1, campos: [lista('sala', 'Escolha o quarto:', 'salas')] },
    freeze: { habbo: 1, campos: [caixa('solta', 'Descongelar ao teletransportar')] },
    unfreeze: { habbo: 1, campos: [] },
    show_message: { habbo: 1, campos: [texto('texto', 'Mensagem:')] },
    kick_user: { habbo: 1, campos: [aviso('Como no Habbo, o dono do quarto não é expulso: ele só recebe a mensagem.'), texto('texto', 'Mensagem:')] },
    mute_triggerer: { habbo: 1, campos: [aviso('Como no Habbo, o dono do quarto não é silenciado: ele só recebe a mensagem.'), regua('minutos', 'Duração: {v} minutos', 1, 10, 1, 1), texto('texto', 'Mensagem:')] },
    give_reward: { habbo: 1, mobis: 1, campos: [aviso('O prêmio é uma cópia de um dos mobis escolhidos, sorteado, e vai para o inventário.'), opcao('limite', 'Quantas vezes:', [[0, 'Uma vez'], [86400000, 'Uma vez por dia'], [3600000, 'Uma vez por hora'], [60000, 'Uma vez por minuto']])] },
    reset_timers: { campos: [] },
    join_team: { habbo: 1, campos: [TIME] },
    leave_team: { habbo: 1, campos: [] },
    give_score: { habbo: 1, campos: [aviso('Só marca pontos quem está em uma equipe.'), ...PONTOS] },
    give_score_tm: { campos: [TIME, ...PONTOS] },
    control_clock: { mobis: 1, campos: [aviso('Escolha um ou mais cronômetros.'), opcao('acao', 'Selecione a Opção', ['Começar', 'Parar', 'Reset', 'Pausa', 'Reiniciar'])] },
    adjust_clock: { mobis: 1, campos: [aviso('Escolha um ou mais cronômetros.'), opcao('op', 'Tipo de efeito:', ['Aumentar', 'Diminuir', 'Configurar valor'], 2), ...RELOGIO] },
    call_stacks: { mobis: 1, caixas: 1, campos: [aviso('Escolha uma caixa de cada pilha.')] },
    send_signal: { mobis: 1, campos: [aviso('Escolha a antena que manda o sinal.'), opcao('enviar', 'Mobis para enviar:', [['gatilho', 'Use o item de ativação'], ['seletor', 'Usar mobis do seletor'], ['sinal', 'Usar mobis do sinal']], 'gatilho'), caixa('separar', 'Enviar sinal para cada mobi')] },
    log: { campos: [texto('texto', 'Mensagem de registro:'), { t: 'registros' }] },
    give_var: { dono: 1, campos: [VARIAVEL, numero('valor', 'Valor inicial:', -1e9, 1e9, 0), caixa('trocar', 'Substituir variável existente')] },
    remove_var: { dono: 1, campos: [VARIAVEL] },
    change_var_val: { dono: 1, campos: [VARIAVEL, { ...opcao('op', 'Operação:', OPERACOES, 1), t: 'escolha' }, numero('valor', 'Definir valor:', -1e9, 1e9, 1), lista('outra', 'Ou a partir da variável:', 'variaveis')] },
    set_speech_visibility: { campos: [aviso('Esconde a fala. Só funciona empilhado com "ATIVADOR Wired: Habbo diz algo".')] },
};
// As "negativas" fazem o mesmo, mas quando as condições falham.
for (const n of ['call_stacks', 'send_signal', 'log']) EFEITOS[`neg_${n}`] = EFEITOS[n];

const CAMPO_DE_TEXTO = [texto('nome', 'Nome do Espaço:', 30), aviso('No texto do Wired, use $(nome).'), opcao('tipo', 'Tipo de Espaço:', ['Único', 'Múltiplo']), texto('separador', 'Selecionar delimitador:', 10)];
const ORDEM = { ...opcao('ordem', 'Ordenar por:', ['Maior valor', 'Menor valor', 'Data de criação mais antiga', 'Data de criação mais recente', 'Data de modificação mais antiga', 'Data de modificação mais recente']), t: 'escolha' };
const EXTRAS = {
    random: { campos: [regua('n', 'Selecione {v} efeitos', 1, 20, 1, 1), regua('evita', 'Evitar os efeitos das últimas {v} execuções.', 0, 10, 1, 0)] },
    unseen: { campos: [] },
    or_eval: { campos: [opcao('modo', 'Condições que precisam coincidir:', ['Todas', 'Pelo menos uma', 'Não todas', 'Nenhuma', 'Menos de:', 'Exatamente:', 'Mais de:'], 1), numero('n', 'Quantidade:', 0, 20, 1)] },
    exec_in_order: { campos: [aviso('Os efeitos rodam de baixo para cima, na ordem da pilha.')] },
    execution_limit: { campos: [regua('n', 'Quantidade de execuções: {v}', 1, 100, 1, 1), regua('janela', 'Janela de tempo: {v} segundos', .5, 60, .5, 1)] },
    mov_physics: { campos: [caixa('mantem', 'Manter a altura do mobi'), caixa('atravessa', 'Mover através dos mobis'), caixa('atravessaHabbo', 'Mover através dos Habbos'), caixa('bloqueia', 'Está bloqueado por mobis')] },
    mov_no_animation: { campos: [] },
    mov_carry_users: { campos: [opcao('carona', 'Usuários são carregados quando:', ['estão de pé diretamente sobre o mobi em movimento', 'estão de pé no mesmo piso que o mobi em movimento'])] },
    mov_curve: { campos: [regua('curva', 'Movimento curvado: {v}', 1, 10, 1, 3)] },
    anim_time: { campos: [regua('ms', 'Tempo de animação: {v} millisegundos', 50, 2000, 50, 500)] },
    filter_furni: { campos: [regua('n', 'Filtrar para {v} mobis', 1, 100, 1, 1)] },
    filter_users: { campos: [regua('n', 'Filtrar para {v} Habbos', 1, 100, 1, 1)] },
    filter_furni_by_var: { campos: [VARIAVEL, ORDEM, regua('n', 'Filtrar para {v} mobis', 1, 100, 1, 1)] },
    filter_users_by_var: { campos: [VARIAVEL, ORDEM, regua('n', 'Filtrar para {v} Habbos', 1, 100, 1, 1)] },
    text_output_username: { campos: CAMPO_DE_TEXTO },
    text_output_furni_name: { mobis: 1, campos: CAMPO_DE_TEXTO },
    text_output_variable: { dono: 1, campos: [VARIAVEL, ...CAMPO_DE_TEXTO, opcao('formato', 'Tipo de exibição variável:', ['Numérica', 'Textual'])] },
    text_input_variable: { campos: [aviso('Empilhe com "Habbo diz algo" e escreva $(nome) na frase: o que for dito ali vira o valor da variável.'), texto('nome', 'Nome gravado:', 30), VARIAVEL] },
    var_text_connector: { campos: [aviso('Empilhe com a caixa da variável.'), { t: 'linhas', nome: 'linhas', titulo: 'Conectar texto a variável:', dica: '0=zero\n1=um', padrao: '' }] },
};

const VAR = [texto('nome', 'Nome da variável:', 40)];
const DURA = opcao('dura', 'Opções de disponibilidade:', ['Enquanto o usuário está no quarto', 'Permanente']);
const VARIAVEIS = { user: { campos: [...VAR, DURA] }, furni: { campos: [...VAR, DURA] }, room: { campos: [...VAR, DURA] }, context: { campos: [...VAR, aviso('Vale só durante uma execução da pilha.')] } };

const PECAS = {};
for (const [grupo, pecas] of Object.entries({ trg: GATILHOS, cnd: CONDICOES, slc: SELETORES, act: EFEITOS, xtra: EXTRAS, var: VARIAVEIS }))
    for (const [nome, p] of Object.entries(pecas)) PECAS[`wf_${grupo}_${nome}`] = { grupo, ...p };
export const pecaDe = classe => PECAS[classe];
export const CLASSES = Object.keys(PECAS);

// O que cada peça que ainda não funciona está esperando.
const FALTAS = [
    [/bot_/, 'bots'], [/pet_/, 'mascotes'], [/group/, 'grupos'], [/badge|wearing_b/, 'emblemas'], [/handitem/, 'itens de mão'],
    [/effect|wearing_fx/, 'efeitos no Habbo'], [/transaction|chest|currency|give_furni|contract/, 'troca e baús de moedas'], [/quest|daily|ach/, 'tarefas e conquistas'],
    [/dataframe|message|link_speaker|web_api/, 'rede entre quartos'], [/_ui|context_menu|click_conf/, 'interfaces e menu do Habbo'], [/cine_/, 'câmera de cinema'], [/trax/, 'música Trax'],
];
export const faltaPara = classe => FALTAS.find(([re]) => re.test(classe))?.[1];

// Efeitos que agem sobre alguém e gatilho que dispara sem ninguém: juntos não fazem nada, como no Habbo.
export const pedeHabbo = m => !!PECAS[m.classe]?.habbo && PECAS[m.classe].grupo === 'act' && (m.wired?.fonteHabbo ?? 'gatilho') === 'gatilho';
export const semHabbo = m => PECAS[m.classe]?.grupo === 'trg' && !PECAS[m.classe].habbo && m.classe !== 'wf_trg_recv_signal';

// Como os mobis desta pilha se movem.
export function fisica(pilha) {
    const f = { ms: 500 };
    for (const m of pilha) {
        const w = cfg(m);
        switch (m.classe) {
            case 'wf_xtra_mov_physics': Object.assign(f, w); break;
            case 'wf_xtra_mov_no_animation': f.seco = true; break;
            case 'wf_xtra_mov_carry_users': f.carona = w.carona + 1; break;
            case 'wf_xtra_mov_curve': f.curva = w.curva; break;
            case 'wf_xtra_anim_time': f.ms = w.ms; break;
        }
    }
    return f;
}

// Altura em que o mobi ficaria, ou null se não pode ir. Quem tem algo em cima não sai do lugar.
function cabe(sala, a, x, y, dir, f, ocupada, grupo) {
    const mudaDeCasa = x !== a.x || y !== a.y || dir !== a.dir, casas = sala.casas(sala.info(a), x, y, dir);
    if (!mudaDeCasa) return a.z;
    if (!grupo && sala.emCima(a) || f.bloqueia && casas.some(c => sala.em(...c, grupo ?? a).length)) return null;
    const livre = f.atravessaHabbo ? () => false : ocupada;
    if (!f.mantem && !f.atravessa) return sala.encaixe(sala.info(a), x, y, dir, grupo ?? a, livre);
    if (casas.some(c => sala.base(...c) === null || c.join() === sala.porta.join() || !f.atravessa && sala.encaixe(sala.info(a), x, y, dir, a, livre) === null || !sala.info(a).pisa && livre(...c))) return null;
    return f.mantem ? a.z : Math.max(...casas.map(c => sala.base(...c)));
}

export function planejar(m, ctx, mundo) {
    const f = fisica(ctx.pilha), { sala } = mundo;
    if (m.classe === 'wf_act_furni_to_user') f.atravessaHabbo = true;   // o destino é justamente a casa dele
    const vai = (a, x, y, dir = a.dir, grupo) => ({ a, x, y, dir, z: cabe(sala, a, x, y, dir, f, mundo.ocupada, grupo) });
    return PECAS[m.classe].planeja(cfg(m), { m, ctx, mundo, vai, habbo: habboDe(m, ctx), alvos: mobisDe(m, ctx, mundo), alvos2: alvosDe(m, mundo.moveis, 'ids2') });
}

// ---------- A pilha

const memoria = new WeakMap();
const lembrar = (m, inicio) => { if (!memoria.has(m)) memoria.set(m, inicio); return memoria.get(m); };

function escolherEfeitos(pilha, efeitos) {
    const sorteia = pilha.find(m => m.classe === 'wf_xtra_random'), inedito = pilha.find(m => m.classe === 'wf_xtra_unseen');
    if (sorteia) {
        const w = cfg(sorteia), antes = lembrar(sorteia, []), evita = w.evita ? antes.slice(-w.evita).flat() : [];
        const novos = efeitos.filter(m => !evita.includes(m)), de = novos.length ? novos : [...efeitos];
        for (let i = de.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [de[i], de[j]] = [de[j], de[i]]; }
        const l = efeitos.filter(m => de.slice(0, w.n).includes(m));
        antes.push(l); antes.splice(0, antes.length - 10);
        return l;
    }
    if (inedito) {
        const vistos = lembrar(inedito, new Set());
        if (efeitos.every(m => vistos.has(m))) vistos.clear();
        const m = efeitos.find(m => !vistos.has(m));
        if (m) vistos.add(m);
        return m ? [m] : [];
    }
    return efeitos;
}

function noLimite(pilha, agora) {
    const m = pilha.find(m => m.classe === 'wf_xtra_execution_limit');
    if (!m) return true;
    const w = cfg(m), l = lembrar(m, []);
    while (l.length && agora - l[0] >= w.janela * 1000) l.shift();
    return l.length < w.n && !!l.push(+agora);
}

function condicoesPassam(pilha, ctx, mundo) {
    const r = pilha.filter(m => m.classe.startsWith('wf_cnd_')).map(m => {
        const p = PECAS[m.classe];
        // Condição que ainda não existe não deixa passar, para não ligar o que deveria ficar parado.
        return !!p && (!p.habbo || habboDe(m, ctx)) && !!p.se(cfg(m), { m, ctx, mundo, alvos: mobisDe(m, ctx, mundo) });
    });
    const ou = pilha.find(m => m.classe === 'wf_xtra_or_eval'), certas = r.filter(Boolean).length;
    if (!ou || !r.length) return certas === r.length;
    const { modo, n } = cfg(ou);
    return [certas === r.length, certas > 0, certas < r.length, certas === 0, certas < n, certas === n, certas > n][modo];
}

// Gatilhos e efeitos que um evento aciona. Cada efeito sai com o contexto da pilha: quem ativou, com qual mobi e o que foi selecionado.
export function acionar(evento, mundo) {
    const { moveis } = mundo, saida = { gatilhos: [], efeitos: [], ocultar: false };
    for (const [casa, caixas] of Map.groupBy(moveis.filter(ehWired), m => `${m.x},${m.y}`)) {
        const pilha = caixas.sort((a, b) => (a.z ?? 0) - (b.z ?? 0));
        const ctx = { pilha, habbo: !!evento.habbo, mobi: evento.mobi, sinal: evento.sinal, vars: {} }, capturas = {};
        if (evento.pilhas) { if (!evento.pilhas.has(casa)) continue; }
        else {
            let ocultar = false;
            const gatilhos = pilha.filter(m => {
                const p = PECAS[m.classe], r = p?.grupo === 'trg' && p.se(cfg(m), evento, m);
                if (!r) return false;
                if (p.habbo) ctx.habbo = true;
                Object.assign(capturas, r.capturas); ocultar ||= !!r.ocultar;
                return true;
            });
            if (!gatilhos.length) continue;
            saida.gatilhos.push(...gatilhos);
            if (evento.tipo === 'fala' && (ocultar || pilha.some(m => m.classe === 'wf_act_set_speech_visibility'))) saida.ocultar = true;
        }
        for (const m of pilha) if (m.classe === 'wf_xtra_text_input_variable') {
            const w = cfg(m), v = acharVariavel(w.variavel, moveis), dito = capturas[w.nome];
            if (!v || dito == null) continue;
            const n = [...textosDa(v, moveis)].find(([, t]) => igual(t, dito))?.[0] ?? parseInt(dito, 10);
            if (!Number.isNaN(n)) for (const c of cofres(v, m, ctx, mundo)) c[v.idWired] = { criada: +mundo.agora, ...c[v.idWired], v: n, mudou: +mundo.agora };
        }
        selecionar(pilha, ctx, mundo);
        const passou = condicoesPassam(pilha, ctx, mundo);
        const efeitos = pilha.filter(m => PECAS[m.classe]?.grupo === 'act' && m.classe.startsWith('wf_act_neg_') !== passou && (!PECAS[m.classe].habbo || habboDe(m, ctx)));
        if (efeitos.length && noLimite(pilha, mundo.agora)) saida.efeitos.push(...escolherEfeitos(pilha, efeitos).map(m => ({ m, ctx })));
    }
    return saida;
}
