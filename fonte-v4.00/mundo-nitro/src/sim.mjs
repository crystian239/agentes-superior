// Comportamento do mundo dos agentes (sem desenho): presença real manda.
// trabalhando -> mesa dele; livre -> vida própria pelos ambientes;
// sem anúncio recente -> dormindo no quarto dele. Nada inventado.
import { ROOM_BY_ID, SPOTS, PORTAS } from './rooms.mjs';
import { NPCS } from './npcs.mjs';
import { SESSOES_CINEMA, BANHEIROS_CINEMA, frentePortaCinema } from './trailers.mjs';
export { NPCS };

// Direção do corpo olhando para onde anda (convenção Habbo):
// 0=norte(-y) 1=nordeste 2=leste(+x) 3=sudeste 4=sul(+y) 5=sudoeste 6=oeste(-x) 7=noroeste
export function direcaoPara(dx, dy) {
    return Math.round(((Math.atan2(dx, -dy) * 4 / Math.PI) + 8) % 8);
}

// figure = corpo/cabelo/roupa; acessorio = peça de verdade do Habbo por
// função/cor (não esconde rosto nem cabelo). Conjuntos conferidos no
// FigureData/FigureMap e nos .nitro de assets/figure/.
export const EQUIPE = [
    { seat: 0, name: 'Muse Principal', color: '#A6F750', figure: 'hd-180-1.hr-831-45.ch-255-85.lg-285-110.sh-295-92', acessorio: '.ca-1804-85' },
    { seat: 1, name: 'Programador', color: '#4CC9F0', figure: 'hd-600-1.hr-540-61.ch-660-82.lg-710-82.sh-735-68', acessorio: '.he-1607.ea-1403-82' },
    { seat: 2, name: 'Revisor', color: '#FFB703', figure: 'hd-180-1.hr-893-35.ch-3030-66.lg-3116-110-62.sh-3016-110', acessorio: '.ea-1401-66.ca-1806-66' },
    { seat: 3, name: 'Testador', color: '#F472B6', figure: 'hd-600-1.hr-515-48.ch-635-71.lg-700-110.sh-725-92', acessorio: '.he-1606-71.ca-1818' },
    { seat: 4, name: 'Visual', color: '#F72585', figure: 'hd-180-1.hr-831-49.ch-255-76.lg-285-110.sh-295-92', acessorio: '.ca-1815-76.ea-1405' },
];
export const FIGURA_DONO = 'hd-180-1.hr-831-61.ch-3030-110.lg-285-82.sh-3016-66.ca-1813-66'; // dono distinto do Muse: cabelo preto, roupa preta/azul, medalha e coroa
// Guarda-roupa pronto para a frente de edição/UI: opções por pessoa,
// sufixo de figura válido (carrega de verdade). A primeira é o padrão.
export const GUARDA_ROUPA = {
    'Muse Principal': [
        { nome: '👔 Gravata verde', acessorio: '.ca-1804-85' },
        { nome: '🧢 Boné verde', acessorio: '.ha-1009-85' },
        { nome: '🕶️ Óculos de sol', acessorio: '.ea-1404-110' },
        { nome: '🪽 Asas verdes', acessorio: '.ca-1815-85' },
        { nome: 'Sem acessório', acessorio: '' },
    ],
    'Programador': [
        { nome: '🎧 Headset e óculos azuis', acessorio: '.he-1607.ea-1403-82' },
        { nome: '🎀 Laço azul', acessorio: '.he-1606-82' },
        { nome: '🧢 Boné azul', acessorio: '.ha-1009-82' },
        { nome: '🪽 Asas azuis', acessorio: '.ca-1815-82' },
        { nome: 'Sem acessório', acessorio: '' },
    ],
    'Revisor': [
        { nome: '👓 Óculos e gravata borboleta', acessorio: '.ea-1401-66.ca-1806-66' },
        { nome: '🎩 Chapéu amarelo', acessorio: '.ha-1011-66' },
        { nome: '🏅 Medalha', acessorio: '.ca-1813' },
        { nome: '🪽 Asas amarelas', acessorio: '.ca-1815-66' },
        { nome: 'Sem acessório', acessorio: '' },
    ],
    'Testador': [
        { nome: '🎀 Laço e colar rosa', acessorio: '.he-1606-71.ca-1818' },
        { nome: '⭐ Estrela rosa', acessorio: '.he-1605-71' },
        { nome: '🪽 Asas rosas', acessorio: '.ca-1815-71' },
        { nome: '🕶️ Óculos futurista', acessorio: '.ea-1405' },
        { nome: 'Sem acessório', acessorio: '' },
    ],
    'Visual': [
        { nome: '🪽 Asas roxas e óculos futurista', acessorio: '.ca-1815-76.ea-1405' },
        { nome: '🪶 Pena colorida', acessorio: '.he-1610' },
        { nome: '👳 Turbante azul', acessorio: '.ha-1025' },
        { nome: '🪽 Asas brancas', acessorio: '.ca-1815-92' },
        { nome: 'Sem acessório', acessorio: '' },
    ],
    'Dono': [
        { nome: '👑 Coroa dourada', acessorio: '.ha-1016-66' },
        { nome: '🧢 Boné verde', acessorio: '.ha-1009-85' },
        { nome: '🎩 Cartola', acessorio: '.ha-1014' },
        { nome: '🕶️ Óculos de sol', acessorio: '.ea-1404-110' },
        { nome: '🎉 Festa', acessorio: '.ha-1006.ea-1406' },
        { nome: '🪽 Asas verdes', acessorio: '.ca-1815-85' },
        { nome: 'Sem enfeite', acessorio: '' },
    ],
};
// Itens de mão do cliente (ri de hh_human_item): segurar e beber/comer.
export const ITENS_MAO = {
    cafe: 66, caneca: 6, refrigerante: 43, garrafa: 67,
    pipoca: 73, salgadinho: 63, livro: 80, milkshake: 9,
};
// Expressões/gestos do cliente (ids do AvatarAction do motor).
export const EXPRESSOES = { aceno: 1, beijo: 2, rir: 3, chorar: 4, respeito: 7 };
export const GESTOS = { sorriso: 1, bravo: 2, surpreso: 3, triste: 4 };

const LAZER = [
    { node: 'copaMesa1', texto: 'lanchando', tipo: 'fome', item: ITENS_MAO.salgadinho },
    { node: 'copaMesa2', texto: 'tomando café', tipo: 'fome', item: ITENS_MAO.cafe },
    { node: 'copaBalcao', texto: 'lanchando no balcão', tipo: 'fome', item: ITENS_MAO.refrigerante },
    { node: 'copaGeladeira', texto: 'pegando um lanche', tipo: 'fome', item: ITENS_MAO.milkshake },
    { node: 'sofa1', texto: 'descansando no sofá', tipo: 'energia' },
    { node: 'sofa2', texto: 'assistindo TV', tipo: 'diversao' },
    { node: 'poltrona', texto: 'relaxando na poltrona', tipo: 'energia' },
    { node: 'tv1', texto: 'assistindo TV', tipo: 'diversao' },
    { node: 'tv2', texto: 'jogando videogame', tipo: 'diversao' },
    { node: 'fliperama', texto: 'no fliperama', tipo: 'diversao' },
    { node: 'sinuca', texto: 'jogando sinuca', tipo: 'diversao' },
    { node: 'dj', texto: 'tocando música no DJ', tipo: 'diversao' },
    { node: 'quadro', texto: 'escrevendo ideia na lousa', tipo: 'diversao' },
    { node: 'estanteLivro', texto: 'olhando o quadro de fotos', tipo: 'diversao', item: ITENS_MAO.livro },
    { node: 'plantaRegar', texto: 'regando as plantas', tipo: 'energia' },
    { node: 'bebedouro', texto: 'bebendo água', tipo: 'fome', item: ITENS_MAO.caneca },
    { node: 'banheiroPia', texto: 'lavando o rosto', tipo: 'energia' },
    { node: 'banho', texto: 'tomando banho', tipo: 'energia' },
    { node: 'varandaCadeira', texto: 'tomando ar na varanda', tipo: 'energia' },
    { node: 'varandaSofa', texto: 'descansando na varanda', tipo: 'energia' },
    { node: 'quintalPicnic', texto: 'lanche no quintal', tipo: 'fome', item: ITENS_MAO.salgadinho },
    { node: 'quintalPiscina', texto: 'na beira da piscina', tipo: 'diversao' },
    { node: 'quintalChurrasco', texto: 'fazendo churrasco', tipo: 'fome' },
    { node: 'quintalBanco', texto: 'sentado no quintal', tipo: 'energia' },
    { node: 'jardim', texto: 'cuidando das flores do jardim', tipo: 'energia' },
    { node: 'salaComum', texto: 'comemorando com a equipe', tipo: 'diversao' },
    { node: 'salinhaTv', texto: 'assistindo TV na salinha', tipo: 'diversao' },
    { node: 'bilheteria', texto: 'sessão de cinema', tipo: 'diversao', sessao: true },
    { node: 'pipoqueira', texto: 'pegando pipoca', tipo: 'fome', item: ITENS_MAO.pipoca },
    { node: 'refrigerante', texto: 'pegando refrigerante', tipo: 'fome', item: ITENS_MAO.refrigerante },
    { node: 'recepcaoBalcao', texto: 'na recepção do hotel', tipo: 'diversao' },
    { node: 'recepcaoSofa', texto: 'descansando na recepção', tipo: 'energia' },
    { node: 'corredorBanco', texto: 'sentado no corredor', tipo: 'energia' },
    { node: 'restauranteMesa', texto: 'almoçando no restaurante', tipo: 'fome' },
    { node: 'restauranteBalcao', texto: 'pedindo no restaurante', tipo: 'fome' },
    { node: 'cafeteriaMesa', texto: 'café na cafeteria', tipo: 'fome' },
    { node: 'cafeteriaBalcao', texto: 'pedindo um doce', tipo: 'fome' },
    { node: 'piscinaBeira', texto: 'na beira da piscina', tipo: 'diversao' },
    { node: 'piscinaLounge', texto: 'relaxando na piscina', tipo: 'energia' },
    { node: 'academiaEsteira', texto: 'treinando na academia', tipo: 'energia' },
    { node: 'academiaPeso', texto: 'levantando peso', tipo: 'energia' },
    { node: 'lojaVitrine', texto: 'olhando a vitrine da loja', tipo: 'diversao' },
    { node: 'lojaProvador', texto: 'provando roupa na loja', tipo: 'diversao' },
    { node: 'jogosFliperama', texto: 'no salão de jogos', tipo: 'diversao' },
    { node: 'jogosSinuca', texto: 'jogando sinuca', tipo: 'diversao' },
    { node: 'bibliotecaMesa', texto: 'lendo na biblioteca', tipo: 'diversao' },
    { node: 'bibliotecaEstante', texto: 'procurando um livro', tipo: 'diversao' },
    { node: 'parqueBanco', texto: 'descansando no parque', tipo: 'energia' },
    { node: 'parqueFonte', texto: 'perto da fonte do parque', tipo: 'energia' },
    { node: 'praiaLounge', texto: 'tomando sol na praia', tipo: 'energia' },
    { node: 'praiaMeio', texto: 'passeando na praia', tipo: 'diversao' },
    { node: 'festaPista', texto: 'na pista do salão de festas', tipo: 'diversao' },
    { node: 'festaBar', texto: 'no bar da festa', tipo: 'fome' },
    { node: 'teatroPlateia', texto: 'assistindo à peça no teatro', tipo: 'diversao' },
    { node: 'teatroPalco', texto: 'ensaiando no palco', tipo: 'diversao' },
    { node: 'clubeSofa', texto: 'no Clube HC', tipo: 'energia' },
    { node: 'delegaciaBalcao', texto: 'na delegacia', tipo: 'diversao' },
    { node: 'shoppingMeio', texto: 'passeando no shopping', tipo: 'diversao' },
    { node: 'shoppingVitrine', texto: 'olhando vitrines', tipo: 'diversao' },
    { node: 'hospitalEspera', texto: 'na sala de espera do hospital', tipo: 'energia' },
    { node: 'escolaCarteira', texto: 'estudando na escola', tipo: 'diversao' },
    { node: 'escolaQuadro', texto: 'escrevendo no quadro da escola', tipo: 'diversao' },
    { node: 'ruaMeio', texto: 'passeando pela rua da cidade', tipo: 'diversao' },
    { node: 'ruaBanco', texto: 'sentado no banco da rua', tipo: 'energia' },
    { node: 'bancoBalcao', texto: 'no banco pagando contas', tipo: 'diversao' },
    { node: 'bailePista', texto: 'dançando no salão de baile', tipo: 'diversao' },
    { node: 'barBalcao', texto: 'no balcão do bar', tipo: 'fome' },
    { node: 'belezaCadeira', texto: 'no salão de beleza', tipo: 'energia' },
    { node: 'arenaCampo', texto: 'jogando na arena', tipo: 'diversao' },
    { node: 'arenaBanco', texto: 'assistindo ao jogo na arena', tipo: 'diversao' },
    { node: 'cafeteriaAsiaticaMesa', texto: 'na cafeteria asiática de fã', tipo: 'fome', item: ITENS_MAO.cafe },
    { node: 'sorveteriaBalcao', texto: 'tomando sorvete na sorveteria Yuup', tipo: 'fome' },
    { node: 'casteloTrono', texto: 'no trono do castelo HabboCity', tipo: 'diversao' },
    { node: 'estacaoConsole', texto: 'pilotando a estação espacial', tipo: 'diversao' },
    { node: 'ruaFonte', texto: 'na rua moderna da cidade RP', tipo: 'diversao' },
    { node: 'vitorianaSofa', texto: 'descansando na cidade vitoriana', tipo: 'energia' },
    { node: 'salaoLeetSinuca', texto: 'sinuca no salão de jogos Leet', tipo: 'diversao' },
    { node: 'crecheMeio', texto: 'brincando na creche colorida', tipo: 'diversao' },
];
const FRASES = ['e aí, como tá sua parte?', 'tô adiantando aqui', 'boa! qualquer coisa me chama',
    'viu a última missão?', 'vi sim, já tô de olho', 'depois a gente revisa junto',
    'vou pegar um café, quer?', 'quero! já volto pra mesa', 'o mundo ficou bonito, né?',
    'meu quarto é o mais bonito', 'você viu a varanda nova?', 'depois quero jogar uma sinuca',
    'que tal um lanche no quintal?', 'a piscina tá chamando',
    'quando o dono chamar, a gente corre', 'precisando de ajuda, me chama'];
const LUGARES_CONVERSA = [['conversa1', 'conversa2'], ['copaMeio', 'copaDentro'],
    ['quintalMeio', 'quintalPiscina'], ['saguaoMeio', 'bilheteria'], ['varandaMeio', 'varandaCadeira']];

function bloqueados(roomId) {
    const r = ROOM_BY_ID[roomId], set = new Set();
    r.furni.forEach(f => {
        if (f[8] === false) return;
        const w = f[6] || 1, d = f[7] || 1;
        const girado = f[3] === 0 || f[3] === 4;
        const ww = girado ? d : w, dd = girado ? w : d;
        for (let x = 0; x < ww; x++) for (let y = 0; y < dd; y++)
            set.add((f[1] + x) + ',' + (f[2] + y));
    });
    return set;
}
const BLOQ = {};
Object.keys(ROOM_BY_ID).forEach(id => { BLOQ[id] = bloqueados(id); });

// Modo de edição: cômodos criados pelo dono e móveis colocados/movidos/
// guardados valem na hora para o caminho da equipe.
export function atualizarBloqueios(roomId) {
    if (ROOM_BY_ID[roomId]) BLOQ[roomId] = bloqueados(roomId);
}
export function tileLivre(roomId, x, y) {
    const r = ROOM_BY_ID[roomId];
    return !!r && x >= 0 && y >= 0 && x < r.w && y < r.h && !(BLOQ[roomId] && BLOQ[roomId].has(x + ',' + y));
}
export function registrarSala(def) {
    ROOM_BY_ID[def.id] = def;
    // cômodo do dono ligado à recepção (centro do hotel) e ao escritório
    const ligacoes = ['recepcao', 'escritorio'].filter(id => ROOM_BY_ID[id]);
    PORTAS[def.id] = ligacoes;
    ligacoes.forEach(id => {
        PORTAS[id] = PORTAS[id] || [];
        if (PORTAS[id].indexOf(def.id) < 0) PORTAS[id].push(def.id);
    });
    const cx = Math.floor(def.w / 2), cy = Math.floor(def.h / 2);
    SPOTS['visita_' + def.id] = [def.id, cx, cy, 'std', 4, 0];
    if (!LAZER.some(o => o.node === 'visita_' + def.id))
        LAZER.push({ node: 'visita_' + def.id, texto: 'conhecendo o cômodo novo', tipo: 'diversao' });
    atualizarBloqueios(def.id);
}
export function removerSala(roomId) {
    delete ROOM_BY_ID[roomId];
    delete PORTAS[roomId];
    Object.keys(PORTAS).forEach(id => {
        PORTAS[id] = PORTAS[id].filter(v => v !== roomId);
    });
    delete SPOTS['visita_' + roomId];
    const i = LAZER.findIndex(o => o.node === 'visita_' + roomId);
    if (i >= 0) LAZER.splice(i, 1);
    delete BLOQ[roomId];
}

export function caminhoTiles(roomId, de, para) {
    const r = ROOM_BY_ID[roomId];
    if (!r || !BLOQ[roomId]) return null;
    const alvo = para[0] + ',' + para[1];
    if (de[0] === para[0] && de[1] === para[1]) return [];
    const fila = [de], veio = {}; veio[de[0] + ',' + de[1]] = null;
    while (fila.length) {
        const [x, y] = fila.shift();
        if (x + ',' + y === alvo) break;
        [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([dx, dy]) => {
            const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
            if (nx < 0 || ny < 0 || nx >= r.w || ny >= r.h || k in veio) return;
            if (BLOQ[roomId].has(k) && k !== alvo) return;
            if (dx && dy && (BLOQ[roomId].has((x + dx) + ',' + y) || BLOQ[roomId].has(x + ',' + (y + dy)))) return;
            veio[k] = x + ',' + y; fila.push([nx, ny]);
        });
    }
    if (!(alvo in veio)) return null;
    const pts = []; let k = alvo;
    while (k) { const [x, y] = k.split(',').map(Number); pts.unshift([x, y]); k = veio[k]; }
    return pts.slice(1);
}
function rotaSalas(de, para) {
    if (de === para) return [para];
    const fila = [de], veio = {}; veio[de] = null;
    while (fila.length) {
        const atual = fila.shift();
        if (atual === para) break;
        (PORTAS[atual] || []).forEach(v => {
            if (!(v in veio)) { veio[v] = atual; fila.push(v); }
        });
    }
    if (!(para in veio)) return [para];
    const salas = []; let n = para;
    while (n) { salas.unshift(n); n = veio[n]; }
    return salas;
}

export function criarMundo(ganchos) {
    const g = ganchos || {};
    const agentes = EQUIPE.map((e, i) => ({
        info: e, sala: 'quarto' + i, x: 2, y: 2, z: 0.8, dir: 0,
        pose: 'lay', texto: '', modo: 'offline', fresco: false,
        caminho: [], espera: 2 + i * 1.7, destino: 'cama' + i, destinoTexto: '',
        destinoPose: 'lay', destinoDir: 2, destinoZ: 0.6, andando: false,
        passoT: 0, deTile: null, paraTile: null, semente: 1234 + i * 777,
        necessidades: { fome: 40 + i * 13, energia: 55 - i * 7, diversao: 35 + i * 11 },
        gosto: { fome: [.8, 1.2, .6, .9, .7][i], energia: [.7, .6, 1.1, .8, 1.2][i], diversao: [1.1, .9, .7, 1.3, .8][i] },
        emSessao: false, etapasCinema: [], emConversa: false, entregando: false,
        velocidadeExtra: 1, cafeDia: '', filmeDia: '', acao: '', acaoAte: 0,
        item: 0, itemDestino: 0, efeito: 0, dancaEstilo: 1, gesto: 0,
    }));
    const dono = { sala: 'escritorio', x: 6, y: 6, z: 0, dir: 4, caminho: [], andando: false, passoT: 0, deTile: null, paraTile: null, texto: '' };
    const bolt = { sala: 'escritorio', x: 3, y: 9, z: 0, dir: 2, caminho: [], andando: false, passoT: 0, deTile: null, paraTile: null, espera: 3 };
    // pets do hotel além do Bolt (tipo = índice em pet.types da config)
    const pets = [
        { nome: 'gato', tipo: 1, cor: 'F2A65A', salas: ['biblioteca', 'salinha', 'recepcao'], sala: 'biblioteca', x: 6, y: 10, z: 0, dir: 2, caminho: [], andando: false, passoT: 0, deTile: null, paraTile: null, espera: 4 },
        { nome: 'tartaruga', tipo: 2, cor: '7FB069', salas: ['piscina', 'parque', 'quintal'], sala: 'piscina', x: 5, y: 11, z: 0, dir: 2, caminho: [], andando: false, passoT: 0, deTile: null, paraTile: null, espera: 7 },
        { nome: 'sapo', tipo: 3, cor: '8AC926', salas: ['parque', 'quintal', 'varanda'], sala: 'parque', x: 10, y: 10, z: 0, dir: 2, caminho: [], andando: false, passoT: 0, deTile: null, paraTile: null, espera: 5 },
        { nome: 'dragão', tipo: 10, cor: 'FF6B6B', salas: ['castelo_habbocity', 'parque', 'quintal'], sala: 'castelo_habbocity', x: 10, y: 8, z: 0, dir: 2, caminho: [], andando: false, passoT: 0, deTile: null, paraTile: null, espera: 8 },
        { nome: 'macaco', tipo: 11, cor: 'B08968', salas: ['praia', 'parque', 'quintal'], sala: 'parque', x: 12, y: 9, z: 0, dir: 2, caminho: [], andando: false, passoT: 0, deTile: null, paraTile: null, espera: 5 },
        { nome: 'porco', tipo: 6, cor: 'FFAFCC', salas: ['quintal', 'parque', 'rua_moderna_rp'], sala: 'quintal', x: 8, y: 11, z: 0, dir: 2, caminho: [], andando: false, passoT: 0, deTile: null, paraTile: null, espera: 6 },
        { nome: 'galinha', tipo: 4, cor: 'FFFFFF', salas: ['praia', 'quintal', 'parque'], sala: 'praia', x: 9, y: 11, z: 0, dir: 2, caminho: [], andando: false, passoT: 0, deTile: null, paraTile: null, espera: 6 },
    ];
    // NPCs/bots trabalhando nos ambientes (não são as IAs da equipe):
    // rotina própria por função, sem presença inventada de funcionário.
    const npcs = NPCS.map((def, i) => {
        // frequentadores começam espalhados pela própria rotina,
        // para o mundo já abrir movimentado em vários cômodos
        const etapa0 = def.visitante ? i % def.rotina.length : 0;
        const passo0 = def.rotina[etapa0];
        return {
            info: { seat: 100 + i, idMotor: 200 + i, name: def.nome, funcao: def.funcao,
                icone: def.icone, color: def.cor, figure: def.figure, acessorio: '', npc: true, def },
            sala: passo0[9] || def.sala, x: passo0[0], y: passo0[1], z: passo0[4] || 0,
            dir: passo0[2], pose: passo0[3] || 'std', texto: passo0[5] || '',
            modo: 'npc', fresco: true, caminho: [], espera: def.esperaInicial != null ? def.esperaInicial : 3 + (i % 7) * 1.9,
            destino: null, destinoTexto: '', destinoPose: 'std', destinoDir: passo0[2], destinoZ: 0,
            andando: false, passoT: 0, deTile: null, paraTile: null,
            item: passo0[6] || 0, itemDestino: 0, efeito: 0, gesto: 0, dancaEstilo: 1,
            acao: passo0[8] || '', acaoAte: 6 + (i % 5),
            etapa: etapa0, atendendo: null, atendimento: 0, velocidadeExtra: 1,
            parceiroSocial: null, desvio: false,
            necessidades: { fome: 15 + (i * 7) % 45, sede: 10 + (i * 11) % 45,
                energia: 10 + (i * 13) % 45, diversao: 15 + (i * 17) % 45,
                banheiro: 5 + (i * 19) % 40, sono: 5 + (i * 23) % 40 },
        };
    });
    let simT = 0, conversa = null, proximaConversa = 6, acordando = null;
    let festaAte = 0, reuniaoAte = 0, sessaoAte = 0;

    function sorteio(a) { a.semente = (a.semente * 1103515245 + 12345) % 2147483648; return a.semente / 2147483648; }

    // Monta o caminho: tiles até a porta, troca de ambiente, tiles até o lugar
    function irPara(a, destino, texto, item) {
        const spot = SPOTS[destino];
        if (!spot || !ROOM_BY_ID[spot[0]] || !ROOM_BY_ID[a.sala]) return;
        a.itemDestino = item || 0;
        const [salaDestino, sx, sy, pose, dir, z] = spot;
        a.destino = destino; a.destinoTexto = texto || '';
        a.destinoPose = pose; a.destinoDir = dir; a.destinoZ = z;
        a.caminho = [];
        const salas = rotaSalas(a.sala, salaDestino);
        // Portas do cinema: saguão <-> corredor (catraca do Marcos)
        // <-> salas 1 a 6, VIP 1 e 2 e banheiros, aparecendo na
        // frente da porta certa, não pela porta genérica do ambiente.
        // É por aqui que o garçom VIP sai andando até a loja do
        // saguão e volta com o pedido.
        const PORTAIS_CINEMA = {
            'saguao>corredorCinema': { saida: [6, 3], chegada: [2, 2] },
            'corredorCinema>saguao': { saida: [2, 2], chegada: [6, 4] },
        };
        SESSOES_CINEMA.forEach(sessao => {
            PORTAIS_CINEMA['corredorCinema>' + sessao.salaId] =
                { saida: frentePortaCinema(sessao), chegada: [2, 2] };
            PORTAIS_CINEMA[sessao.salaId + '>corredorCinema'] =
                { saida: [2, 2], chegada: frentePortaCinema(sessao) };
        });
        BANHEIROS_CINEMA.forEach(banheiro => {
            PORTAIS_CINEMA['corredorCinema>' + banheiro.id] =
                { saida: frentePortaCinema(banheiro), chegada: [1, 9] };
            PORTAIS_CINEMA[banheiro.id + '>corredorCinema'] =
                { saida: [1, 9], chegada: frentePortaCinema(banheiro) };
        });
        const saidaPortal = (de, para) =>
            (PORTAIS_CINEMA[de + '>' + para] || {}).saida || null;
        const chegadaPortal = (de, para) =>
            (PORTAIS_CINEMA[de + '>' + para] || {}).chegada || null;
        let salaAtual = a.sala, pos = [a.x, a.y];
        salas.forEach((sala, idx) => {
            if (idx > 0) {
                const chegada = chegadaPortal(salas[idx - 1], sala) || ROOM_BY_ID[sala].porta;
                a.caminho.push({ trocaSala: sala, x: chegada[0], y: chegada[1] });
                salaAtual = sala;
                pos = chegada.slice();
            }
            const ultimo = idx === salas.length - 1;
            const alvo = ultimo ? [sx, sy]
                : (saidaPortal(sala, salas[idx + 1]) || ROOM_BY_ID[sala].porta);
            const pts = caminhoTiles(sala, pos, alvo);
            if (pts) pts.forEach(p => a.caminho.push({ sala, x: p[0], y: p[1] }));
            pos = alvo;
        });
        a.pose = 'std'; a.z = 0;
        if (!a.caminho.length) chegar(a);
    }
    function irTile(a, sala, x, y, texto) {
        irDestino(a, sala, x, y, 'std', a.dir, 0, texto || '');
    }
    function irDestino(a, sala, x, y, pose, dir, z, texto, aoChegar) {
        const nome = '__destino_' + (a.info ? a.info.seat : 'dono') + '_' + Math.floor(simT * 10);
        SPOTS[nome] = [sala, x, y, pose || 'std', dir == null ? a.dir : dir, z || 0];
        a.aoChegar = aoChegar || null;
        irPara(a, nome, texto || '');
        a.destino = nome;
        return a.caminho.length > 0;
    }
    function chegar(a) {
        a.pose = a.destinoPose || 'std';
        a.dir = a.destinoDir != null ? a.destinoDir : a.dir;
        a.z = a.destinoZ || 0;
        a.texto = a.destinoTexto || '';
        a.andando = false;
        a.item = a.itemDestino || 0;
        if (a.destinoAcao) { a.acao = a.destinoAcao; a.acaoAte = simT + (a.destinoAcaoTempo || 12); a.destinoAcao = ''; }
        if (a.aoChegar) { const fn = a.aoChegar; a.aoChegar = null; fn(a); }
        if (a.emSessao && !a.caminho.length) a.etapaEspera = a.etapaEsperaAtual || 3;
    }
    function proximaEtapaCinema(a) {
        const etapa = a.etapasCinema.shift();
        if (!etapa) { a.emSessao = false; a.espera = 6; return; }
        a.etapaEsperaAtual = etapa.espera;
        irPara(a, etapa.node, etapa.texto, etapa.item);
        a.espera = etapa.espera + 60;
        if (etapa.acao) { a.acao = etapa.acao; a.acaoAte = simT + etapa.espera; }
        if (etapa.som && g.som) g.som(etapa.som);
    }
    function irSessaoCinema(a, atrasado) {
        a.emSessao = true;
        a.etapasCinema = [];
        if (atrasado) a.etapasCinema.push({ node: 'saguaoMeio', texto: 'atrasado para o filme!', espera: 2 });
        // Estratégia da sessão: fila na bilheteria com o Enzo, paga e
        // pega o ingresso, pipoca, entrega o bilhete ao Marcos na
        // porta, senta e assiste. Fim só quando a sessão encerrar.
        a.etapasCinema.push(
            { node: 'filaCinema' + (a.info.seat + 1), texto: 'na fila do ingresso 🎟️', espera: 2 + a.info.seat * 2 },
            { node: 'bilheteria', texto: 'comprando ingresso 🎟️', espera: 3, som: 'moeda', item: ITENS_MAO.livro },
            { node: 'pipoqueira', texto: 'pegando pipoca 🍿', espera: 3, item: ITENS_MAO.pipoca },
            { node: 'portaBilheteria', texto: 'indo para o corredor do cinema 🎟️', espera: 2, item: ITENS_MAO.livro },
            { node: 'portaSala1', texto: 'bilhete da Sala 1 conferido na catraca 🎟️', espera: 3, item: ITENS_MAO.livro },
            { node: 'portaCinema', texto: 'entrei na Sala 1 🎬', espera: 2, item: ITENS_MAO.pipoca },
            { node: 'poltrona' + (a.info.seat + 1), texto: atrasado ? 'cheguei atrasado! assistindo ao filme' : 'assistindo ao filme com pipoca', espera: 900, item: ITENS_MAO.pipoca });
        proximaEtapaCinema(a);
    }
    function decidir(a, estado) {
        a.fresco = estado.fresco;
        // Festa/reunião chamadas pelo dono seguram a equipe no lugar até
        // acabar, mesmo com presença de trabalho (senão voltam pra mesa).
        if ((simT < festaAte || simT < reuniaoAte || simT < sessaoAte) && estado.modo !== 'offline') return;
        if (a.modo === 'trabalho' && estado.modo === 'livre' && !a.entregando) {
            a.entregando = true;
            if (g.entrega) g.entrega(a);
            irPara(a, 'estanteLivro', 'entregando no mural');
            a.espera = 3;
            setTimeout(() => { a.entregando = false; }, 6000);
        }
        if (estado.modo === 'trabalho') {
            a.emSessao = false; a.etapasCinema = [];
            if (a.modo !== 'trabalho' || a.destino !== 'mesa' + a.info.seat)
                irPara(a, 'mesa' + a.info.seat, estado.texto);
            else if (!a.caminho.length) a.texto = estado.texto;
            a.modo = 'trabalho';
        } else if (estado.modo === 'livre') {
            if (a.modo !== 'livre') { a.modo = 'livre'; a.espera = 0; }
            if (a.emSessao || a.entregando) return;
            if (!a.caminho.length && a.espera <= 0) {
                const agora = new Date(), hoje = agora.toDateString();
                if (agora.getHours() >= 7 && agora.getHours() < 10 && a.cafeDia !== hoje) {
                    a.cafeDia = hoje;
                    irPara(a, ['copaMesa1', 'copaMesa2', 'copaBalcao', 'copaGeladeira', 'copaMeio'][a.info.seat],
                        'café da manhã: plano do dia', ITENS_MAO.cafe);
                    a.espera = 14; return;
                }
                if (agora.getDay() === 5 && agora.getHours() >= 18 && a.filmeDia !== hoje) {
                    a.filmeDia = hoje; irSessaoCinema(a, a.info.seat === 4); return;
                }
                const ocupados = {};
                agentes.forEach(o => { if (o !== a && o.destino) ocupados[o.destino] = true; });
                let livres = LAZER.filter(o => !ocupados[o.node]);
                if (!livres.length) livres = LAZER;
                let op = livres[0], melhor = -1;
                livres.forEach(o => {
                    const nota = a.necessidades[o.tipo] * a.gosto[o.tipo] + sorteio(a) * 35;
                    if (nota > melhor) { melhor = nota; op = o; }
                });
                a.necessidades[op.tipo] = Math.max(5, a.necessidades[op.tipo] - 55);
                if (op.sessao) { irSessaoCinema(a, false); return; }
                irPara(a, op.node, op.texto, op.item);
                a.espera = 7 + sorteio(a) * 8;
            }
        } else {
            const minhaCama = 'cama' + a.info.seat;
            if (a.modo !== 'offline' || a.destino !== minhaCama) irPara(a, minhaCama, '');
            a.modo = 'offline';
        }
    }
    function passoAgente(a, dt) {
        a.necessidades.fome = Math.min(100, a.necessidades.fome + dt * 1.1);
        a.necessidades.energia = Math.min(100, a.necessidades.energia + dt * .8);
        a.necessidades.diversao = Math.min(100, a.necessidades.diversao + dt * .9);
        if (a.espera > 0 && !a.caminho.length) a.espera -= dt;
        if (a.emSessao && !a.caminho.length) {
            a.etapaEspera = (a.etapaEspera || 0) - dt;
            if (a.etapaEspera <= 0) proximaEtapaCinema(a);
        }
        if (a.acao && simT > a.acaoAte) { a.acao = ''; a.efeito = 0; a.gesto = 0; }
        avancarCaminho(a, dt);
    }
    function avancarCaminho(a, dt) {
        if (!a.caminho.length) { a.andando = false; return; }
        const prox = a.caminho[0];
        if (prox.trocaSala) {
            a.caminho.shift();
            a.sala = prox.trocaSala;
            const porta = ROOM_BY_ID[a.sala].porta;
            a.x = prox.x != null ? prox.x : porta[0];
            a.y = prox.y != null ? prox.y : porta[1];
            a.z = 0; a.deTile = null; a.paraTile = null;
            if (g.som) g.som('porta');
            if (g.trocouSala) g.trocouSala(a);
            return;
        }
        if (!a.paraTile) {
            a.deTile = [a.x, a.y]; a.paraTile = [prox.x, prox.y]; a.passoT = 0;
            const dx = prox.x - a.x, dy = prox.y - a.y;
            // Direção Habbo: 0=norte(-y), 2=leste(+x), 4=sul(+y), 6=oeste(-x).
            // atan2(dx, dy) invertia norte/sul e o boneco andava de costas (moonwalk).
            a.dir = direcaoPara(dx, dy);
            a.pose = 'std'; a.z = 0; a.andando = true;
            if (g.passo) g.passo(a);
        }
        // Ritmo calmo de passeio: ~556ms por tile. O motor interpola o
        // tile em 500ms e os passos acompanham, sem correr nem deslizar.
        a.passoT += dt * 1.8 * (a.velocidadeExtra || 1);
        if (a.passoT >= 1) {
            a.x = a.paraTile[0]; a.y = a.paraTile[1];
            a.deTile = null; a.paraTile = null; a.passoT = 0;
            a.caminho.shift();
            if (!a.caminho.length && a.destinoPose) chegar(a);
        }
    }
    function cuidarConversa(dt) {
        proximaConversa -= dt;
        if (conversa) {
            conversa.tempo -= dt;
            const vez = Math.floor((conversa.total - conversa.tempo) / 2.4) % 2;
            conversa.par.forEach((a, i) => {
                if (!a.caminho.length) {
                    a.pose = 'std';
                    a.dir = i === 0 ? 2 : 6;
                    a.texto = vez === i
                        ? conversa.frases[Math.floor((conversa.total - conversa.tempo) / 2.4) % conversa.frases.length]
                        : 'ouvindo...';
                    a.acao = vez === i ? 'fala' : '';
                    a.gesto = vez === i ? 0 : GESTOS.sorriso;
                }
            });
            if (conversa.tempo <= 0) {
                conversa.par.forEach(a => {
                    a.emConversa = false; a.espera = 0; a.gesto = 0;
                    a.acao = 'rir'; a.acaoAte = simT + 2.5;
                });
                conversa = null; proximaConversa = 7;
            }
            return;
        }
        if (proximaConversa > 0) return;
        const livres = agentes.filter(a => a.modo === 'livre' && !a.emConversa && !a.emSessao);
        if (livres.length < 2) { proximaConversa = 4; return; }
        const reais = (g.chatLines && g.chatLines()) || [];
        const frases = reais.length ? reais.concat(FRASES) : FRASES;
        const lugar = LUGARES_CONVERSA[Math.floor(Math.random() * LUGARES_CONVERSA.length)];
        conversa = { par: [livres[0], livres[1]], tempo: 20, total: 20, frases };
        if (g.som) g.som('mensagem');
        livres[0].emConversa = livres[1].emConversa = true;
        irPara(livres[0], lugar[0], '');
        irPara(livres[1], lugar[1], '');
    }
    function cuidarChamado(estados) {
        agentes.forEach((a, i) => {
            const est = estados[i] || { modo: 'offline' };
            if (est.modo === 'trabalho' && a.modo === 'offline' && !acordando &&
                a.destino === 'cama' + a.info.seat && !a.caminho.length) {
                const outro = agentes.filter((o, j) => o !== a && (estados[j] || {}).modo !== 'offline')[0]
                    || agentes.filter(o => o !== a)[0];
                if (outro) {
                    acordando = { dormindo: a, acordador: outro, fase: 'indo' };
                    outro.emConversa = false;
                    irPara(outro, 'quarto' + a.info.seat, 'vou acordar ele!');
                }
            }
        });
        if (!acordando) return;
        const d = acordando.dormindo, w = acordando.acordador;
        if (acordando.fase === 'indo' && !w.caminho.length) {
            acordando.fase = 'acordou'; acordando.tempo = 2.6;
            w.pose = 'std'; w.texto = 'acorda! o dono chamou pra trabalhar'; w.acao = 'fala';
            d.texto = '';
        } else if (acordando.fase === 'acordou') {
            acordando.tempo -= .05;
            if (acordando.tempo <= 0) {
                d.modo = 'livre'; d.destino = null; d.pose = 'std'; d.z = 0;
                w.modo = 'livre'; w.destino = null; w.acao = '';
                acordando = null;
            }
        }
    }
    function cuidarBolt(dt) {
        bolt.espera -= dt;
        if (bolt.seguindo && !bolt.caminho.length && bolt.espera <= 0) {
            const alvoX = Math.max(0, Math.min(ROOM_BY_ID[dono.sala].w - 1, dono.x + 1));
            const falso = { sala: bolt.sala, x: bolt.x, y: bolt.y, caminho: [], destinoPose: 'std', destinoTexto: '', destinoDir: 2, destinoZ: 0 };
            SPOTS['__bolt'] = [dono.sala, alvoX, dono.y, 'std', 2, 0];
            irPara(Object.assign(falso, { info: { seat: 0 } }), '__bolt', '');
            bolt.caminho = falso.caminho;
            bolt.espera = 2;
            avancarCaminho(bolt, dt);
            return;
        }
        if (!bolt.caminho.length && bolt.espera <= 0) {
            const sala = agentes[Math.floor(Math.random() * agentes.length)].sala;
            const r = ROOM_BY_ID[sala];
            const x = 1 + Math.floor(Math.random() * (r.w - 2));
            const y = 1 + Math.floor(Math.random() * (r.h - 2));
            if (!BLOQ[sala].has(x + ',' + y)) {
                const falso = { sala: bolt.sala, x: bolt.x, y: bolt.y, caminho: [], destinoPose: 'std', destinoTexto: '', destinoDir: 2, destinoZ: 0 };
                SPOTS['__bolt'] = [sala, x, y, 'std', 2, 0];
                // reaproveita irPara com um agente temporário
                const antes = bolt.caminho;
                irPara(Object.assign(falso, { info: { seat: 0 } }), '__bolt', '');
                bolt.caminho = falso.caminho;
                bolt.espera = 5 + Math.random() * 6;
            } else bolt.espera = 1;
        }
        avancarCaminho(bolt, dt);
    }
    function cuidarPets(dt) {
        pets.forEach((pet, indice) => {
            pet.espera -= dt;
            if (pet.seguindo && !pet.caminho.length && pet.espera <= 0) {
                const salaDono = ROOM_BY_ID[dono.sala];
                const alvoX = Math.max(0, Math.min(salaDono.w - 1, dono.x + (indice % 2 ? 1 : -1)));
                const alvoY = Math.max(0, Math.min(salaDono.h - 1, dono.y + (indice % 3 === 0 ? 1 : 0)));
                if (!BLOQ[dono.sala].has(alvoX + ',' + alvoY) && (pet.sala !== dono.sala || pet.x !== alvoX || pet.y !== alvoY)) {
                    const falso = { sala: pet.sala, x: pet.x, y: pet.y, caminho: [], destinoPose: 'std', destinoTexto: '', destinoDir: 2, destinoZ: 0 };
                    SPOTS['__seguir_' + indice] = [dono.sala, alvoX, alvoY, 'std', 2, 0];
                    irPara(Object.assign(falso, { info: { seat: 0 } }), '__seguir_' + indice, '');
                    pet.caminho = falso.caminho;
                }
                pet.espera = 1.5;
                avancarCaminho(pet, dt);
                return;
            }
            if (!pet.caminho.length && pet.espera <= 0) {
                const sala = pet.salas[Math.floor(Math.random() * pet.salas.length)];
                const r = ROOM_BY_ID[sala];
                const x = 1 + Math.floor(Math.random() * (r.w - 2));
                const y = 1 + Math.floor(Math.random() * (r.h - 2));
                if (!BLOQ[sala].has(x + ',' + y)) {
                    const falso = { sala: pet.sala, x: pet.x, y: pet.y, caminho: [], destinoPose: 'std', destinoTexto: '', destinoDir: 2, destinoZ: 0 };
                    SPOTS['__pet_' + pet.nome] = [sala, x, y, 'std', 2, 0];
                    irPara(Object.assign(falso, { info: { seat: 0 } }), '__pet_' + pet.nome, '');
                    pet.caminho = falso.caminho;
                    pet.espera = 6 + Math.random() * 8;
                } else pet.espera = 1;
            }
            avancarCaminho(pet, dt);
        });
    }
    function irEtapaNpc(npc, tentativas) {
        const def = npc.info.def;
        const passo = def.rotina[npc.etapa % def.rotina.length];
        const salaPasso = passo[9] || def.sala;
        const ocupado = npcs.some(o => o !== npc && o.sala === salaPasso &&
            o.x === passo[0] && o.y === passo[1] && !o.caminho.length);
        if (ocupado) {
            // Lugar ocupado nao vira estatua: pula para o proximo
            // ponto da rotina em vez de esperar parado no mesmo tile
            // (Thor/Destino travados, relato de Crystian 28/12/2026).
            if ((tentativas || 0) < def.rotina.length) {
                npc.etapa = (npc.etapa + 1) % def.rotina.length;
                return irEtapaNpc(npc, (tentativas || 0) + 1);
            }
            npc.aguardandoLugar = true;
            npc.espera = 2;
            npc.texto = 'esperando liberar o lugar';
            return false;
        }
        npc.aguardandoLugar = false;
        npc.destinoAcao = passo[8] || '';
        npc.destinoAcaoTempo = passo[7] || 8;
        irDestino(npc, passo[9] || def.sala, passo[0], passo[1],
            passo[3] || 'std', passo[2], passo[4] || 0, passo[5] || '');
        npc.itemDestino = passo[6] || 0;
        if (!npc.caminho.length) npc.item = passo[6] || 0;
        npc.espera = passo[7] || 8;
    }
    // Necessidades humanas dos frequentadores: quando apertam, a
    // pessoa interrompe o passeio, vai comer/beber/descansar/ao
    // banheiro/cochilar/se divertir e depois volta para a rotina.
    // vários lugares por necessidade, para não lotar um cômodo só
    const DESVIOS = {
        fome: [['cafeteriaMesa', 'bateu uma fome, vou lanchar', ITENS_MAO.salgadinho],
            ['restauranteMesa', 'vou almoçar no restaurante', ITENS_MAO.salgadinho],
            ['copaMesa1', 'lanche rápido na copa', ITENS_MAO.salgadinho],
            ['copaMesa2', 'lanche rápido na copa', ITENS_MAO.cafe],
            ['barMesa', 'petisco no bar', ITENS_MAO.salgadinho]],
        sede: [['copaBalcao', 'vou beber uma água', ITENS_MAO.caneca],
            ['cafeteriaBalcao', 'pedindo um suco', ITENS_MAO.milkshake],
            ['bebedouro', 'bebendo água no bebedouro', ITENS_MAO.caneca],
            ['barBalcao', 'bebida geladinha no bar', ITENS_MAO.refrigerante]],
        energia: [['sofa1', 'descansando um pouquinho', 0],
            ['poltrona', 'relaxando na poltrona', 0],
            ['recepcaoSofa', 'descansando na recepção', ITENS_MAO.cafe],
            ['parqueBanco', 'descansando no parque', 0],
            ['clubeSofa', 'descansando no Clube HC', 0]],
        diversao: [['festaPista', 'quero me divertir um pouco!', 0],
            ['jogosFliperama', 'uma partidinha para relaxar', 0],
            ['tv1', 'assistindo TV um pouco', ITENS_MAO.pipoca],
            ['bailePista', 'dançando um pouco', 0],
            ['shoppingMeio', 'passeando no shopping', 0]],
        banheiro: [['banheiroPia', 'lavando o rosto no banheiro', 0],
            ['banheiroEspelho', 'me arrumando no espelho', 0],
            ['banheiroMeio', 'passando no banheiro', 0]],
        sono: [['sofa2', 'cochilando no sofá', 0],
            ['varandaSofa', 'cochilando na varanda', 0],
            ['praiaLounge', 'cochilando na praia', 0],
            ['piscinaLounge', 'cochilando na piscina', 0]],
    };
    function cuidarNecessidade(npc) {
        if (!npc.info.def.visitante || npc.sala.startsWith('cinema')) return false;
        let maior = '', valor = 95;
        Object.entries(npc.necessidades).forEach(([k, v]) => {
            if (v > valor) { valor = v; maior = k; }
        });
        if (!maior) return false;
        npc.necessidades[maior] = 15;
        const opcoesDesvio = DESVIOS[maior];
        const [node, texto, item] = opcoesDesvio[npc.info.seat % opcoesDesvio.length];
        npc.desvio = true;
        npc.destinoAcao = '';
        irPara(npc, node, texto, item);
        npc.espera = 12;
        return true;
    }
    function cuidarNpcs(dt) {
        npcs.forEach(npc => {
            if (npc.info.def.visitante) {
                npc.necessidades.fome = Math.min(100, npc.necessidades.fome + dt * .3);
                npc.necessidades.sede = Math.min(100, npc.necessidades.sede + dt * .35);
                npc.necessidades.energia = Math.min(100, npc.necessidades.energia + dt * .22);
                npc.necessidades.diversao = Math.min(100, npc.necessidades.diversao + dt * .28);
                npc.necessidades.banheiro = Math.min(100, npc.necessidades.banheiro + dt * .25);
                npc.necessidades.sono = Math.min(100, npc.necessidades.sono + dt * .17);
            }
            if (npc.acao && simT > npc.acaoAte) { npc.acao = ''; npc.efeito = 0; npc.gesto = 0; }
            if (npc.atendendo) {
                if (!npc.caminho.length) {
                    npc.atendimento -= dt;
                    if (npc.atendimento <= 0) {
                        npc.atendendo = null;
                        npc.etapa = (npc.etapa + 1) % npc.info.def.rotina.length;
                        npc.espera = 0;
                    }
                }
            } else if (npc.postoSessao) {
                // posto fixo da sessão: Enzo na bilheteria, Marcos na
                // porta, Rui no projetor — não sai para a rotina
                if (!npc.caminho.length) {
                    npc.texto = npc.postoSessao.texto;
                    npc.dir = npc.postoSessao.dir;
                    npc.item = npc.postoSessao.item || 0;
                    npc.espera = 5;
                }
            } else if (!npc.caminho.length && !npc.parceiroSocial && !npc.ocorrencia) {
                npc.espera -= dt;
                if (npc.espera <= 0) {
                    if (npc.aguardandoLugar) {
                        irEtapaNpc(npc); // tenta o mesmo lugar de novo
                    } else if (npc.desvio) {
                        npc.desvio = false;
                        irEtapaNpc(npc); // volta para onde estava no passeio
                    } else if (!cuidarNecessidade(npc)) {
                        // passeio com variação: às vezes pula uma etapa,
                        // para não parecer robô repetindo o mesmo caminho
                        const pulo = npc.info.def.visitante && Math.random() < .18 ? 2 : 1;
                        npc.etapa = (npc.etapa + pulo) % npc.info.def.rotina.length;
                        irEtapaNpc(npc);
                    }
                }
            }
            avancarCaminho(npc, dt);
        });
    }

    /* ---------- Vida social: NPCs interagindo uns com os outros ----------
       Casais, amigos, família, clientes com quem trabalha e
       frequentadores se encontram no mesmo cômodo: um anda até o
       outro, ficam de frente, conversam em balão revezando a fala,
       riem, acenam, dançam ou se beijam (casal) e depois cada um
       volta para a sua rotina. Nada de presença inventada da equipe. */
    const FRASES_SOCIAIS = {
        casal: ['você tá linda hoje 💕', 'obrigado, amor!', 'vamos passear mais um pouco?',
            'vamos! de mãos dadas', 'esse lugar é perfeito', 'com você tudo fica melhor'],
        familia: ['olha que legal aqui!', 'viu? te falei que era bom', 'vamos lanchar juntos?',
            'vamos! tô com fome', 'tira uma foto nossa 📸', 'sorri, todo mundo!'],
        amigos: ['e aí, tá curtindo?', 'demais! esse mundo é show', 'viu o cinema novo?',
            'vi! os trailers são ótimos', 'bora dançar depois?', 'bora! e jogar sinuca também'],
        cliente: ['oi! pode me ajudar?', 'claro! é pra já', 'obrigado pelo atendimento!',
            'imagina, volte sempre!', 'vocês são muito atenciosos', 'a gente capricha!'],
        geral: ['oi! tudo bem por aqui?', 'tudo ótimo, e você?', 'que lugar movimentado!',
            'é o melhor do hotel', 'já foi no cinema?', 'fui! recomendo demais'],
    };
    let encontros = [], proximoEncontro = 3;
    function tipoEncontro(a, b) {
        const fa = a.info.def.funcao, fb = b.info.def.funcao;
        if (/Namorad/.test(fa) || /Namorad/.test(fb)) return 'casal';
        if (/Mãe|Pai|Filha/.test(fa) || /Mãe|Pai|Filha/.test(fb)) return 'familia';
        if (!a.info.def.visitante || !b.info.def.visitante) return 'cliente';
        if (a.info.def.par === b.info.def.id) return 'amigos';
        return 'geral';
    }
    function livreParaSocial(npc) {
        return !npc.atendendo && !npc.postoSessao && !npc.parceiroSocial &&
            !npc.caminho.length && npc.espera > 2 && npc.pose !== 'lay';
    }
    function comecarEncontro(a, b) {
        const tipo = tipoEncontro(a, b);
        const encontro = { a, b, tipo, tempo: 14, total: 14,
            frases: FRASES_SOCIAIS[tipo] };
        encontros.push(encontro);
        a.parceiroSocial = b; b.parceiroSocial = a;
        a.espera = Math.max(a.espera, 16);
        // quem trabalha fica no posto (Marcos na cancela!): o
        // frequentador é quem anda até ele
        const parado = !b.info.def.visitante ? b : a;
        const mover = parado === a ? b : a;
        const dist = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
        if (dist > 2) {
            let melhor = null, menor = Infinity;
            [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
                const tx = parado.x + dx, ty = parado.y + dy;
                if (!tileLivre(parado.sala, tx, ty)) return;
                if (npcs.some(o => o !== mover && o.sala === parado.sala && o.x === tx && o.y === ty)) return;
                const caminho = caminhoTiles(parado.sala, [mover.x, mover.y], [tx, ty]);
                if (caminho && caminho.length < menor) { menor = caminho.length; melhor = [tx, ty]; }
            });
            if (melhor) {
                mover.destinoAcao = '';
                irDestino(mover, parado.sala, melhor[0], melhor[1], 'std',
                    direcaoPara(parado.x - melhor[0], parado.y - melhor[1]), 0, '');
                mover.espera = 16;
            }
        }
        return encontro;
    }
    function terminarEncontro(encontro) {
        [encontro.a, encontro.b].forEach(npc => {
            if (npc.parceiroSocial) npc.parceiroSocial = null;
            npc.gesto = 0;
            if (!npc.atendendo && !npc.postoSessao) {
                npc.acao = 'rir'; npc.acaoAte = simT + 2.5;
                npc.espera = Math.min(npc.espera, 2.5);
            }
        });
    }
    function cuidarSocial(dt) {
        encontros = encontros.filter(encontro => {
            const { a, b } = encontro;
            if (a.atendendo || b.atendendo || a.postoSessao || b.postoSessao ||
                a.sala !== b.sala) { terminarEncontro(encontro); return false; }
            encontro.tempo -= dt;
            if (encontro.tempo <= 0) { terminarEncontro(encontro); return false; }
            if (!a.caminho.length && !b.caminho.length) {
                const passado = encontro.total - encontro.tempo;
                const vez = Math.floor(passado / 2.6) % 2;
                [a, b].forEach((npc, i) => {
                    const outro = i === 0 ? b : a;
                    npc.dir = direcaoPara(outro.x - npc.x, outro.y - npc.y);
                    npc.espera = Math.max(npc.espera, 4);
                    if (vez === i) {
                        npc.texto = encontro.frases[
                            Math.floor(passado / 2.6) % encontro.frases.length];
                        npc.acao = encontro.tipo === 'casal' && passado > 10 ? 'beijo'
                            : (encontro.tipo === 'amigos' && passado > 8 ? 'danca' : 'fala');
                        npc.acaoAte = simT + 2.6;
                        npc.gesto = GESTOS.sorriso;
                    } else {
                        npc.texto = '';
                        if (npc.acao === 'fala') npc.acao = '';
                        npc.gesto = GESTOS.sorriso;
                    }
                });
            }
            return true;
        });
        proximoEncontro -= dt;
        if (proximoEncontro > 0 || encontros.length >= 10) return;
        proximoEncontro = 2.5;
        const porSala = {};
        encontros.forEach(e => { porSala[e.a.sala] = (porSala[e.a.sala] || 0) + 1; });
        const candidatos = [];
        npcs.forEach(a => {
            if (!a.info.def.visitante || !livreParaSocial(a)) return;
            if ((porSala[a.sala] || 0) >= 2) return;
            npcs.forEach(b => {
                if (b === a || b.sala !== a.sala || !livreParaSocial(b)) return;
                const dist = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
                if (dist > 8) return;
                let nota = 20 - dist;
                if (a.info.def.par === b.info.def.id) nota += 60; // casal/amigos/família primeiro
                else if (!b.info.def.visitante) nota += 25; // cliente com quem trabalha
                candidatos.push({ a, b, nota: nota + Math.random() * 12 });
            });
        });
        candidatos.sort((x, y) => y.nota - x.nota);
        const usados = new Set();
        for (const c of candidatos) {
            if (encontros.length >= 10) break;
            if (usados.has(c.a) || usados.has(c.b)) continue;
            if ((porSala[c.a.sala] || 0) >= 2) continue;
            usados.add(c.a); usados.add(c.b);
            porSala[c.a.sala] = (porSala[c.a.sala] || 0) + 1;
            comecarEncontro(c.a, c.b);
        }
    }

    /* ---------- Segurança do cinema ----------
       Dois seguranças NPC (saguão e dentro da sala). Se acontece
       briga, bagunça, furar cancela ou entrar sem ingresso, quem
       está perto chama o segurança: ele vai até lá, avisa em balão
       e, se a pessoa não se comportar, expulsa da sala levando até
       a porta/cancela para fora, igual cinema normal.
       O dono nunca é barrado nem expulso pelo segurança. */
    let ocorrencia = null, proximaBagunca = 150;
    function segurancaPerto(sala) {
        const lista = npcs.filter(n => n.info.def.seguranca && !n.ocorrencia);
        return lista.find(n => n.sala === sala) ||
            lista.find(n => n.sala === 'corredorCinema') || lista[0] || null;
    }
    function chamarSeguranca(alvo, motivo, teimoso) {
        // dono é dono: segurança nunca barra nem expulsa o dono
        if (!alvo || alvo === dono || ocorrencia) return false;
        if (!alvo.info || !alvo.info.def || alvo.info.def.seguranca) return false;
        const seguranca = segurancaPerto(alvo.sala);
        if (!seguranca) return false;
        const chamador = npcs.find(n => n !== alvo && n !== seguranca &&
            n.sala === alvo.sala && !n.ocorrencia && !n.atendendo);
        ocorrencia = { alvo, seguranca, chamador, motivo: motivo || 'bagunça',
            teimoso: teimoso !== false, fase: 'chamando', tempo: 0 };
        alvo.ocorrencia = true; seguranca.ocorrencia = true;
        alvo.atendendo = null;
        if (alvo.parceiroSocial) alvo.parceiroSocial.parceiroSocial = null;
        alvo.parceiroSocial = null;
        alvo.texto = 'fazendo ' + ocorrencia.motivo + '! 😤';
        alvo.acao = 'danca'; alvo.acaoAte = simT + 6;
        if (chamador) {
            chamador.texto = 'Segurança! Vem aqui, por favor! 🛡️';
            chamador.acao = 'aceno'; chamador.acaoAte = simT + 5;
            chamador.espera = Math.max(chamador.espera, 6);
        }
        seguranca.texto = 'já vou aí! 🛡️';
        seguranca.acao = 'aceno'; seguranca.acaoAte = simT + 4;
        irDestino(seguranca, alvo.sala, alvo.x, alvo.y, 'std', seguranca.dir, 0, 'já vou aí! 🛡️');
        // para do lado da pessoa, não em cima dela
        const vizinho = [[1, 0], [-1, 0], [0, 1], [0, -1]]
            .map(([dx, dy]) => [alvo.x + dx, alvo.y + dy])
            .find(([x, y]) => tileLivre(alvo.sala, x, y));
        if (vizinho) irDestino(seguranca, alvo.sala, vizinho[0], vizinho[1],
            'std', direcaoPara(alvo.x - vizinho[0], alvo.y - vizinho[1]), 0, 'já vou aí! 🛡️');
        return true;
    }
    function simularBagunca(id) {
        const alvo = id ? npcs.find(n => n.info.def.id === id)
            : npcs.find(n => n.info.def.visitante &&
                (n.sala.startsWith('cinema') || n.sala === 'saguao' || n.sala === 'corredorCinema') && !n.ocorrencia);
        if (!alvo) return false;
        return chamarSeguranca(alvo, 'bagunça', true);
    }
    function cuidarSeguranca(dt) {
        // de vez em quando alguém apronta no cinema/saguão e é chamado
        proximaBagunca -= dt;
        if (proximaBagunca <= 0) {
            proximaBagunca = 150 + Math.random() * 120;
            if (!ocorrencia && Math.random() < .6) {
                const candidatos = npcs.filter(n => n.info.def.visitante &&
                    (n.sala.startsWith('cinema') || n.sala === 'saguao' || n.sala === 'corredorCinema') &&
                    !n.ocorrencia && !n.atendendo && !n.caminho.length);
                if (candidatos.length)
                    chamarSeguranca(candidatos[Math.floor(Math.random() * candidatos.length)],
                        'bagunça', Math.random() < .5);
            }
        }
        if (!ocorrencia) return;
        const { alvo, seguranca } = ocorrencia;
        ocorrencia.tempo += dt;
        if (ocorrencia.fase === 'chamando') {
            if (!seguranca.caminho.length && seguranca.sala === alvo.sala) {
                ocorrencia.fase = 'avisando'; ocorrencia.tempo = 0;
                seguranca.dir = direcaoPara(alvo.x - seguranca.x, alvo.y - seguranca.y);
                seguranca.texto = 'calma aí! Sem ' + ocorrencia.motivo + ' no cinema 🛡️';
                seguranca.acao = 'fala'; seguranca.acaoAte = simT + 5;
                alvo.dir = direcaoPara(seguranca.x - alvo.x, seguranca.y - alvo.y);
                alvo.texto = ocorrencia.teimoso ? 'não vou parar não! 😤' : 'foi mal, segurança...';
                alvo.acao = ocorrencia.teimoso ? 'danca' : 'respeito';
                alvo.acaoAte = simT + 5;
            } else if (ocorrencia.tempo > 40) {
                alvo.ocorrencia = false; seguranca.ocorrencia = false;
                ocorrencia = null;
            }
        } else if (ocorrencia.fase === 'avisando' && ocorrencia.tempo > 6) {
            if (!ocorrencia.teimoso) {
                alvo.texto = 'desculpa, vou me comportar';
                alvo.acao = 'respeito'; alvo.acaoAte = simT + 4;
                seguranca.texto = 'assim sim. Boa sessão! 🍿';
                alvo.ocorrencia = false; seguranca.ocorrencia = false;
                alvo.espera = 6; seguranca.espera = 3;
                ocorrencia = null;
                return;
            }
            ocorrencia.fase = 'expulsando'; ocorrencia.tempo = 0;
            seguranca.texto = 'não se comportou: para fora da sala! 🚪';
            seguranca.acao = 'fala'; seguranca.acaoAte = simT + 6;
            alvo.texto = 'tá bom, já vou saindo...';
            alvo.acao = ''; alvo.item = 0;
            // expulso pela porta/cancela, para o saguão, longe da sala
            irDestino(alvo, 'saguao', 9, 10, 'std', 4, 0, 'expulso do cinema 🚪');
            alvo.espera = 45;
            irDestino(seguranca, 'corredorCinema', 5, 4, 'std', 6, 0, 'de olho na catraca 🛡️');
            seguranca.espera = 8;
            if (g.som) g.som('mensagem');
        } else if (ocorrencia.fase === 'expulsando') {
            if ((!alvo.caminho.length && alvo.sala === 'saguao') || ocorrencia.tempo > 45) {
                alvo.texto = 'fui expulso do cinema... 🚪';
                alvo.pose = 'std'; alvo.z = 0;
                alvo.espera = 45; // fica de castigo no saguão, sem voltar já
                seguranca.texto = 'ordem restabelecida 🛡️';
                alvo.ocorrencia = false; seguranca.ocorrencia = false;
                ocorrencia = null;
            }
        }
    }
    // Dono tocou no NPC e escolheu uma opção: ele para a rotina, anda até
    // perto do dono, responde em balão e faz a ação da função. Depois volta
    // ao trabalho. Não é IA nem funcionário da equipe.
    function interagirNpc(npc, opcao) {
        if (!npc || !opcao) return false;
        if (npc.parceiroSocial) npc.parceiroSocial.parceiroSocial = null;
        npc.parceiroSocial = null;
        npc.atendendo = opcao;
        npc.atendimento = 8;
        npc.texto = 'já vou aí!';
        npc.acao = 'aceno'; npc.acaoAte = simT + 3;
        let melhor = null, menor = Infinity;
        [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([dx, dy]) => {
            const tx = dono.x + dx, ty = dono.y + dy;
            if (!tileLivre(dono.sala, tx, ty)) return;
            if (npc.sala === dono.sala && npc.x === tx && npc.y === ty) { melhor = [tx, ty]; menor = 0; return; }
            const caminho = npc.sala === dono.sala ? caminhoTiles(dono.sala, [npc.x, npc.y], [tx, ty]) : [1];
            const dist = caminho ? caminho.length : Infinity;
            if (dist < menor) { menor = dist; melhor = [tx, ty]; }
        });
        const dirDono = melhor
            ? direcaoPara(dono.x - melhor[0], dono.y - melhor[1])
            : npc.dir;
        npc.destinoAcao = opcao.acao || 'aceno';
        npc.destinoAcaoTempo = 6;
        irDestino(npc, dono.sala, melhor ? melhor[0] : npc.x, melhor ? melhor[1] : npc.y,
            'std', dirDono, 0, opcao.resposta, () => {
                npc.dir = direcaoPara(dono.x - npc.x, dono.y - npc.y);
                npc.item = opcao.item || 0;
                npc.atendimento = 8;
            });
        npc.itemDestino = opcao.item || 0;
        if (!npc.caminho.length) npc.item = opcao.item || 0;
        return true;
    }
    function cumprimentarNpc(npc) {
        if (!npc || npc.atendendo || npc.caminho.length) return false;
        npc.texto = 'Olá! Sou ' + npc.info.name + ', ' + npc.info.funcao.toLowerCase() + ' daqui.';
        npc.acao = 'aceno'; npc.acaoAte = simT + 4;
        npc.espera = Math.max(npc.espera, 5);
        return true;
    }
    function tick(dt, estados) {
        simT += dt;
        cuidarChamado(estados);
        agentes.forEach((a, i) => {
            const est = estados[i] || { modo: 'offline', texto: '', fresco: false };
            const ocupado = acordando && (acordando.dormindo === a || acordando.acordador === a);
            if (est.modo !== 'livre' && a.emConversa) {
                a.emConversa = false;
                if (conversa) { conversa.par.forEach(o => { o.emConversa = false; o.acao = ''; }); conversa = null; }
            }
            if (!ocupado && !a.emConversa) decidir(a, est);
            passoAgente(a, dt);
        });
        cuidarConversa(dt);
        cuidarNpcs(dt);
        cuidarSocial(dt);
        cuidarSeguranca(dt);
        avancarCaminho(dono, dt);
        cuidarBolt(dt);
        cuidarPets(dt);
    }
    return {
        agentes, dono, bolt, pets, npcs, interagirNpc, cumprimentarNpc,
        chamarSeguranca, simularBagunca,
        get ocorrencia() { return ocorrencia ? { alvo: ocorrencia.alvo.info.name, seguranca: ocorrencia.seguranca.info.name, fase: ocorrencia.fase, motivo: ocorrencia.motivo } : null; },
        get simT() { return simT; },
        get festaAte() { return festaAte; },
        get reuniaoAte() { return reuniaoAte; },
        tick, irPara, irTile, irDestino,
        sessaoCinema() {
            sessaoAte = simT + 900;
            // cada NPC no seu posto de verdade durante a sessão
            const posto = (id, sala, x, y, dir, texto, item) => {
                const npc = npcs.find(n => n.info.def.id === id);
                if (!npc) return;
                npc.atendendo = null;
                npc.postoSessao = { texto, dir, item: item || 0 };
                npc.destinoAcao = ''; npc.itemDestino = item || 0;
                irDestino(npc, sala, x, y, 'std', dir, 0, texto);
                npc.espera = 5;
            };
            posto('bilheteiro', 'saguao', 3, 2, 4, 'ingressos aqui! 🎟️', ITENS_MAO.livro);
            posto('porteiro', 'corredorCinema', 3, 3, 4, 'bilhetes aqui na catraca! 🎟️', ITENS_MAO.livro);
            posto('seguranca-saguao', 'corredorCinema', 5, 4, 6, 'de olho na catraca 🛡️', ITENS_MAO.livro);
            posto('orientador-cinema', 'corredorCinema', 7, 4, 6, 'eu levo até a sua sala! 🧭', ITENS_MAO.livro);
            posto('projecionista', 'cinema', 9, 13, 0, 'preparando o projetor 🎬', ITENS_MAO.livro);
            agentes.forEach(a => { if (a.modo !== 'offline') irSessaoCinema(a, a.info.seat === 4); });
        },
        projecionistaLigar() {
            const rui = npcs.find(n => n.info.def.id === 'projecionista');
            if (rui && rui.postoSessao) {
                rui.postoSessao.texto = 'projetor ligado! 🎬';
                rui.texto = 'projetor ligado! 🎬';
                rui.acao = 'aceno'; rui.acaoAte = simT + 4;
            }
            const marcos = npcs.find(n => n.info.def.id === 'porteiro');
            if (marcos && marcos.postoSessao) marcos.postoSessao.texto = 'boa sessão! 🍿';
        },
        fimSessaoCinema() {
            sessaoAte = simT + 30;
            npcs.forEach(n => { n.postoSessao = null; n.espera = 2; });
            agentes.forEach(a => {
                if (!a.emSessao) return;
                a.etapasCinema = [
                    { node: 'poltrona' + (a.info.seat + 1), texto: 'aplaudindo o filme 👏', espera: 4, acao: 'aplauso', som: 'aplauso', item: ITENS_MAO.pipoca },
                    { node: 'saguaoMeio', texto: 'que filme bom! 🍿', espera: 6, acao: 'rir' }];
                a.etapaEspera = 0;
                if (!a.caminho.length) proximaEtapaCinema(a);
            });
        },
        festa() {
            festaAte = simT + 22;
            const lugares = [[5, 6], [8, 9], [11, 6], [6, 11], [12, 11]];
            agentes.forEach((a, i) => {
                if (a.modo === 'offline') return;
                a.emConversa = false; a.emSessao = false; a.etapasCinema = [];
                a.destinoAcao = 'danca'; a.destinoAcaoTempo = 18;
                irDestino(a, 'festa', lugares[i][0], lugares[i][1], 'std', 4, 0, 'festa da equipe!');
                a.espera = 20;
                a.dancaEstilo = (i % 4) + 1;
                a.efeito = [4, 7, 8, 9, 1][i];
            });
            dono.destinoAcao = 'danca'; dono.destinoAcaoTempo = 18;
            irDestino(dono, 'festa', 9, 7, 'std', 4, 0, 'festa da equipe!');
        },
        reuniao() {
            reuniaoAte = simT + 14;
            agentes.forEach((a, i) => {
                if (a.modo === 'offline') return;
                a.emConversa = false;
                const lugares = ['reuniaoTela', 'reuniao1', 'reuniao2', 'reuniao3', 'reuniao4'];
                irPara(a, lugares[i], i === 0 ? 'reunião: missão nova, equipe!' : 'ouvindo o Gerente');
                a.espera = 14;
                if (i > 0) { a.acao = 'respeito'; a.acaoAte = simT + 12; }
            });
        },
        corrida() {
            agentes.forEach((a, i) => {
                a.velocidadeExtra = 1.6;
                irPara(a, ['quintalPicnic', 'quintalPiscina', 'quintalBanco', 'quintalChurrasco', 'varandaSofa'][i],
                    'correndo no quintal!');
                a.espera = 8;
                setTimeout(() => { a.velocidadeExtra = 1; }, 9000);
            });
        },
        onde() {
            return agentes.map(a => ({
                name: a.info.name, sala: a.sala,
                andar: ROOM_BY_ID[a.sala] ? ROOM_BY_ID[a.sala].andar : 1,
                onde: 'em ' + (ROOM_BY_ID[a.sala] ? ROOM_BY_ID[a.sala].nome.toLowerCase() : 'outro cômodo'),
                texto: a.andando ? 'andando' : (a.texto || ''),
            }));
        },
        ondeNpcs() {
            return npcs.map(n => ({
                id: n.info.def.id, name: n.info.name, funcao: n.info.funcao,
                sala: n.sala, x: n.x, y: n.y, pose: n.pose, dir: n.dir,
                acao: n.acao || '', andando: !!n.paraTile,
                texto: n.texto || '', atendendo: !!n.atendendo,
                visitante: !!n.info.def.visitante,
                conversandoCom: n.parceiroSocial ? n.parceiroSocial.info.name : '',
                seguranca: !!n.info.def.seguranca, ocorrencia: !!n.ocorrencia,
            }));
        },
    };
}
