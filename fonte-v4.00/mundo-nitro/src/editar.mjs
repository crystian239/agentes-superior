// Modo de edição do mundo: catálogo de móveis originais (só os que já
// estão no aplicativo, funciona sem internet), pisos, paredes, tamanhos
// de cômodo novo e as regras de onde pode colocar cada móvel.
// A camada de edição do dono fica guardada por cima do desenho base:
// móveis adicionados, móveis do desenho guardados e móveis movidos/girados.

// item: [nome no motor, nome em português, largura, profundidade, bloqueia, direção inicial]
const I = (nome, rotulo, w = 1, d = 1, bloqueia = true, dir = 2) => [nome, rotulo, w, d, bloqueia, dir];
import { CATALOGO_LOCAL } from './catalogo-local.mjs';
import { precoCatalogo } from './sistemas.mjs';

export const CATALOGO = [
    { grupo: 'Mesas e armários', itens: [
        I('table_norja_med', 'Mesa de madeira'), I('table_plasto_round', 'Mesa redonda'),
        I('exe_table', 'Mesa de escritório grande', 2, 1), I('bench_armas', 'Banco de madeira', 2, 1),
        I('shelves_norja', 'Estante de livros'), I('hc_bkshlf', 'Estante medieval', 1, 2),
        I('hc_cab', 'Armário clássico'), I('uni_wardrobe', 'Guarda-roupa'),
        I('exe_drinks_cabinet', 'Armário de bebidas'),
    ] },
    { grupo: 'Cadeiras e sofás', itens: [
        I('chair_norja', 'Cadeira bege', 1, 1, true, 0), I('chair_silo', 'Cadeira cinza', 1, 1, true, 0),
        I('chair_basic', 'Cadeira simples', 1, 1, true, 0), I('hc_roundchair', 'Cadeira redonda', 1, 1, true, 0),
        I('soft_sofachair_norja', 'Poltrona bege', 1, 1, true, 0),
        I('soft_sofa_norja', 'Sofá bege', 2, 1, true, 0), I('club_sofa', 'Sofá clube', 2, 1, true, 0),
    ] },
    { grupo: 'Camas', itens: [
        I('bed_silo_one', 'Cama simples', 1, 2, true, 6), I('bed_armas_one', 'Cama moderna', 1, 2, true, 6),
        I('bed_budget_one', 'Cama azul', 1, 2, true, 6), I('bed_polyfon_one', 'Cama azul clara', 1, 2, true, 6),
        I('bed_trad_one', 'Cama de madeira', 1, 2, true, 6),
    ] },
    { grupo: 'Plantas', itens: [
        I('plant_yukka', 'Planta iuca'), I('plant_bonsai', 'Bonsai'), I('plant_rose', 'Rosas'),
        I('plant_sunflower', 'Girassol'), I('plant_big_cactus', 'Cacto grande'),
        I('exe_plant', 'Planta de escritório'), I('anc_comfy_tree', 'Árvore pequena'),
        I('anc_talltree', 'Árvore grande', 2, 2),
    ] },
    { grupo: 'Luminárias', itens: [
        I('lamp_basic', 'Abajur'), I('lamp_armas', 'Luminária de mesa'),
        I('cine_pillarlight', 'Luminária de cinema'),
    ] },
    { grupo: 'Eletrônicos', itens: [
        I('tv_flat', 'TV de tela plana'), I('tv_luxus', 'TV de luxo'),
        I('arcade_cab', 'Fliperama', 1, 1, true, 4), I('exe_copier', 'Copiadora', 1, 1, true, 6),
        I('exe_c15_printer', 'Impressora', 1, 1, true, 6), I('army_c15_screen', 'Telão', 2, 1),
        I('uni_c23_whiteboard', 'Lousa branca'), I('hc_djset', 'Mesa de DJ', 2, 1),
        I('matic_water_dispenser', 'Bebedouro', 1, 1, true, 4),
        I('ads_mall_coffeem', 'Máquina de café'),
    ] },
    { grupo: 'Cozinha', itens: [
        I('ktchn15_fridge', 'Geladeira de luxo'), I('ktchn_fridge', 'Geladeira'),
        I('fridge', 'Geladeira branca'), I('ktchn_countr_1', 'Balcão de cozinha'),
        I('ktchn_sink', 'Pia de cozinha', 2, 1), I('ktchn_stove', 'Fogão', 2, 1),
        I('classic2_grill', 'Churrasqueira', 2, 1, true, 4),
    ] },
    { grupo: 'Banheiro', itens: [
        I('bathroom_bath1', 'Banheira', 2, 1), I('bathroom_shower1', 'Chuveiro'),
        I('bathroom_sinkmodule1', 'Pia do banheiro'), I('bathroom_toilet1', 'Vaso sanitário'),
        I('bathroom_tablemodule1', 'Balcão do banheiro'),
    ] },
    { grupo: 'Cinema', itens: [
        I('cine_screen', 'Tela de cinema', 1, 6, true, 0), I('cine_curtain', 'Cortina verde-azulada do cinema', 1, 8, false, 0),
        I('cine_curtain_red', 'Cortina vermelha do cinema', 1, 8, false, 0),
        I('cine_platform', 'Banco vermelho de cinema', 1, 4, true, 0),
        I('tile_stella', 'Placa de estrela da calçada da fama', 1, 1, false, 0),
        I('theatre_carpet', 'Carpete vermelho de cinema', 1, 1, false, 0),
        I('cine_tile', 'Piso escuro de cinema', 1, 1, false, 0),
        I('cine_teleport1', 'Porta do cinema', 1, 1, true, 0),
        I('one_way_door*9', 'Cancela automática do cinema', 1, 1, true, 2),
        I('theatre_seat', 'Poltrona vermelha', 1, 1, true, 0),
        I('theatre_seat_b', 'Poltrona preta', 1, 1, true, 0), I('theatre_seat_g', 'Poltrona verde', 1, 1, true, 0),
        I('cine_bench', 'Banco vermelho', 1, 3, true, 0), I('cine_bench_b', 'Banco preto', 1, 3, true, 0),
        I('cine_bench_g', 'Banco verde', 1, 3, true, 0), I('cine_popcorn', 'Pipoqueira'),
        I('cine_soda', 'Refrigerante gigante'), I('cine_bigcorn', 'Pipoca gigante'),
        I('cine_ticket_booth', 'Bilheteria', 2, 1), I('cine_projector', 'Projetor', 1, 1, true, 0),
        I('cine_r18_camera', 'Câmera de cinema', 1, 1, true, 6),
        I('cine_starchair', 'Cadeira de diretor'), I('cine_vipsign', 'Letreiro VIP'),
        I('boutique_clothingpile', 'Camiseta do filme'), I('statue', 'Boneco do herói'),
    ] },
    { grupo: 'Enfeites e lazer', itens: [
        I('exe_rug', 'Tapete de escritório', 2, 2, false, 0), I('hc_crpt', 'Tapete persa', 3, 3, false, 0),
        I('bazaar_c17_ruggreen', 'Tapete verde', 2, 2, false, 0),
        I('theatre_rug', 'Tapete de cinema', 2, 2, false, 0),
        I('habbo20_c20_trophygold', 'Troféu de ouro', 1, 1, true, 4),
        I('bling15_pooltable', 'Mesa de sinuca', 3, 2),
    ] },
    { grupo: 'Piscina e praia', itens: [
        I('bling_pool', 'Piscina', 3, 3), I('lido_chair', 'Cadeira de piscina', 1, 1, true, 4),
        I('lido_bench', 'Banco de piscina', 2, 1), I('lido_table', 'Mesinha de piscina'),
        I('lido_kiosk', 'Quiosque da piscina', 1, 2), I('lidotree1', 'Palmeira'),
        I('lido_parasol', 'Guarda-sol', 1, 1, true, 4),
    ] },
    { grupo: 'Academia', itens: [
        I('olympics_c16_treadmill', 'Esteira', 1, 1, true, 4),
        I('olympics_c16_crosstrainer', 'Elíptico', 1, 1, true, 4),
        I('olympics_c16_weightrack', 'Suporte de pesos'), I('uni_dumbells', 'Halteres'),
    ] },
    { grupo: 'Loja e recepção', itens: [
        I('boutique_counter', 'Vitrine da loja', 2, 1), I('boutique_cashreg', 'Caixa registradora'),
        I('boutique_mannequin1', 'Manequim'), I('val_c19_till', 'Caixa do restaurante'),
        I('exe_table', 'Balcão de recepção', 2, 1),
    ] },
    { grupo: 'Restaurante e cafeteria', itens: [
        I('val_c19_table', 'Mesa de restaurante'), I('val_c19_chair', 'Cadeira de restaurante', 1, 1, true, 0),
        I('diner_rug', 'Tapete de lanchonete', 2, 2, false, 0),
        I('ads_mall_coffeem', 'Máquina de café'), I('coffee_cup', 'Xícara de café', 1, 1, false, 0),
        I('diner_tray_1', 'Prato do dia', 1, 1, false, 0), I('giftflowers', 'Presente com flores'),
        I('uni_gamershelf', 'Estante de livros'),
    ] },
    { grupo: 'Festa e balada', itens: [
        I('hc_djset', 'Mesa de DJ', 2, 1), I('classic8_disco', 'Globo de discoteca'),
        I('qt_val11_discoball', 'Globo de corações'), I('classic5_speaker', 'Caixa de som'),
        I('party_discol', 'Luz de festa'), I('party_bardesk', 'Bar da festa', 2, 1),
        I('party_chair', 'Cadeira neon', 1, 1, true, 0),
    ] },
    { grupo: 'Jardim e parque', itens: [
        I('hotel_c18_fountain', 'Fonte', 2, 2), I('bohogarden_c21_fanpalm', 'Palmeira de jardim'),
        I('bohogarden_c21_rattansofa', 'Sofá de jardim', 2, 1),
        I('bohogarden_c21_rug', 'Tapete de jardim', 2, 2, false, 0),
        I('pcnc_swing', 'Balanço', 2, 1), I('african_fence', 'Cerca de madeira', 2, 1),
        I('anc_talltree', 'Árvore grande', 2, 2), I('bench_armas', 'Banco do parque', 2, 1),
    ] },
    { grupo: 'Escritório', itens: [
        I('exe_table', 'Mesa de escritório grande', 2, 1), I('chair_norja', 'Cadeira de escritório', 1, 1, true, 0),
        I('exe_copier', 'Copiadora', 1, 1, true, 6), I('exe_c15_printer', 'Impressora', 1, 1, true, 6),
        I('uni_c23_whiteboard', 'Lousa branca'), I('army_c15_screen', 'Telão de reunião', 2, 1),
        I('matic_water_dispenser', 'Bebedouro', 1, 1, true, 4), I('exe_plant', 'Planta de escritório'),
        I('shelves_norja', 'Estante de arquivos'),
    ] },
    { grupo: 'Casa e quartos', itens: [
        I('bed_silo_one', 'Cama simples', 1, 2, true, 6), I('soft_sofa_norja', 'Sofá da sala', 2, 1, true, 0),
        I('tv_flat', 'TV da sala'), I('table_plasto_round', 'Mesa de jantar'),
        I('uni_wardrobe', 'Guarda-roupa'), I('lamp_basic', 'Abajur do quarto'),
        I('exe_rug', 'Tapete da sala', 2, 2, false, 0), I('plant_bonsai', 'Bonsai da janela'),
    ] },
    { grupo: 'Escola', itens: [
        I('school_chair', 'Cadeira escolar', 1, 1, true, 0), I('school_c22_chair', 'Cadeira da sala de aula', 1, 1, true, 0),
        I('school_c22_table', 'Mesa de alunos', 2, 1), I('school_c22_teachertable', 'Mesa do professor', 2, 1),
        I('school_bench', 'Banco do pátio', 2, 1), I('school_c22_locker_notele', 'Armário escolar'),
        I('uni_c23_whiteboard', 'Quadro da sala'),
    ] },
    { grupo: 'Hospital', itens: [
        I('bed_budget_one', 'Cama de hospital', 1, 2, true, 6),
        I('xmas_c21_doctorscabinet', 'Armário do médico'),
        I('hween_c18_medicineshelf', 'Armário de remédios'),
        I('antique_c21_medicinebag', 'Maleta de primeiros socorros', 1, 1, false, 0),
        I('chair_silo', 'Cadeira da espera', 1, 1, true, 0), I('lamp_basic', 'Luminária do quarto'),
    ] },
    { grupo: 'Biblioteca', itens: [
        I('uni_bookshelf', 'Estante de biblioteca', 2, 1), I('hc_bkshlf', 'Estante medieval', 1, 2),
        I('shelves_norja', 'Estante de livros'), I('art_c20_coffeetable', 'Mesinha de leitura'),
        I('antique_c21_books', 'Livros antigos', 1, 1, false, 0),
    ] },
];

CATALOGO.push(...CATALOGO_LOCAL); // + móveis originais já no aparelho
export const ITEM_POR_NOME = {};
CATALOGO.forEach(g => g.itens.forEach(it => { ITEM_POR_NOME[it[0]] = it; }));

export const PISOS = [
    ['101', 'Madeira marrom'], ['102', 'Cinza azulado escuro'], ['103', 'Azul'],
    ['104', 'Carpete magenta/vermelho'], ['105', 'Madeira laranja'], ['106', 'Bege acinzentado'],
    ['107', 'Areia'], ['108', 'Verde grama'], ['109', 'Azul acinzentado'],
    ['110', 'Cinza claro'], ['111', 'Oliva acinzentado'], ['112', 'Cinza bem claro'],
];
export const PAREDES = [
    ['201', 'Cinza'], ['202', 'Azul ardósia escuro'], ['203', 'Lavanda'],
    ['204', 'Malva'], ['205', 'Rosa'], ['206', 'Cinza quente'], ['207', 'Marrom'],
    ['208', 'Bege'], ['209', 'Laranja'], ['210', 'Areia'], ['211', 'Dourada'],
    ['212', 'Verde-oliva'],
];
export const TAMANHOS = [
    ['pequeno', 'Pequeno', 8, 7], ['medio', 'Médio', 11, 9], ['grande', 'Grande', 14, 11],
];

// Tiles que um móvel ocupa, já contando o giro (direção 0/4 troca largura/profundidade)
export function tilesDoMovel(w, d, x, y, dir) {
    const girado = dir === 0 || dir === 4;
    const ww = girado ? d : w, dd = girado ? w : d;
    const tiles = [];
    for (let i = 0; i < ww; i++) for (let j = 0; j < dd; j++) tiles.push([x + i, y + j]);
    return tiles;
}

// Chave estável de um móvel do desenho base (nome + lugar de origem)
export function chaveBase(f, ocorrencia) {
    return f[0] + '@' + f[1] + ',' + f[2] + (ocorrencia ? '#' + ocorrencia : '');
}

// Junta desenho base + camada de edição do dono.
// Devolve lista no formato de rooms.mjs com o identificador no índice 9:
// [nome, x, y, direção, z, estado, largura, profundidade, bloqueia, uid]
export function furniEfetivos(def, camada) {
    const c = camada || {};
    const fora = c.fora || [], pos = c.pos || {}, add = c.add || [];
    const vistos = {};
    const lista = [];
    (def.furniBase || def.furni || []).forEach(f => {
        const base = f[0] + '@' + f[1] + ',' + f[2];
        const oc = vistos[base] || 0;
        vistos[base] = oc + 1;
        const chave = chaveBase(f, oc);
        if (fora.indexOf(chave) >= 0) return;
        const p = pos[chave];
        lista.push([f[0], p ? p.x : f[1], p ? p.y : f[2], p ? p.dir : f[3],
            p && p.z != null ? p.z : f[4] || 0, f[5] || 0, f[6] || 1, f[7] || 1, f[8] !== false, 'base:' + chave, (p && p.teleporte) || '', (p && p.wired) || '']);
    });
    add.forEach(m => {
        const it = ITEM_POR_NOME[m.nome];
        if (!it) return;
        lista.push([m.nome, m.x, m.y, m.dir, m.z || 0, m.estado || 0, it[2], it[3], it[4], m.uid, m.teleporte || '', m.wired || '']);
    });
    return lista;
}

// Junta desenho base + camada de edição nos objetos de PAREDE (janela,
// quadro, cartaz, relógio, espelho), igual ao chão: cada um ganha uid no
// índice 7 para selecionar, mover pela parede, girar/trocar de parede,
// guardar e desfazer. Formato: [nome, id, x, y, direção, z, estado, uid]
export function paredeEfetivos(def, camada) {
    const c = camada || {};
    const fora = c.paredeFora || [], pos = c.paredePos || {}, add = c.parede || [];
    const vistos = {};
    const lista = [];
    (def.wallFurni || []).forEach(w => {
        const base = w[0] + '@' + w[2] + ',' + w[3];
        const oc = vistos[base] || 0;
        vistos[base] = oc + 1;
        const chave = base + (oc ? '#' + oc : '');
        if (fora.indexOf(chave) >= 0) return;
        const p = pos[chave];
        lista.push([w[0], w[1], p ? p.x : w[2], p ? p.y : w[3], p ? p.dir : w[4],
            p && p.z != null ? p.z : (w[5] == null ? 1.5 : w[5]), w[6] || 0, 'paredebase:' + chave]);
    });
    add.forEach((w, i) => {
        lista.push([w[0], w[1], w[2], w[3], w[4], w[5] == null ? 1.5 : w[5], w[6] || 0,
            w[7] || ('paredeadd:' + i)]);
    });
    return lista;
}

// Dá para colocar? ocupados: tiles com gente [{x,y,nome}]; ignorarUid: o
// próprio móvel quando ele está sendo movido/girado.
export function podeColocar(def, efetivos, item, x, y, dir, ocupados, ignorarUid, z) {
    const tiles = tilesDoMovel(item[2], item[3], x, y, dir);
    for (const [tx, ty] of tiles) {
        if (tx < 0 || ty < 0 || tx >= def.w || ty >= def.h)
            return { ok: false, motivo: 'Aí fica fora do cômodo. Toque num lugar mais para dentro.' };
        if (tx === def.porta[0] && ty === def.porta[1])
            return { ok: false, motivo: 'Aí é a porta, precisa ficar livre para a equipe entrar.' };
    }
    const meus = {};
    tiles.forEach(([tx, ty]) => { meus[tx + ',' + ty] = true; });
    for (const f of efetivos) {
        if (f[9] === ignorarUid) continue;
        if (!item[4] || f[8] === false) continue; // tapete pode ir embaixo / móvel pode ir sobre tapete
        if ((z || 0) > 0 && (f[4] || 0) < (z || 0)) continue; // empilhado: fica em cima do móvel de baixo
        if ((f[4] || 0) > 0 && Math.abs((f[4] || 0) - (z || 0)) > 0.01) continue;
        const dele = tilesDoMovel(f[6] || 1, f[7] || 1, f[1], f[2], f[3]);
        if (dele.some(([tx, ty]) => meus[tx + ',' + ty])) {
            const rotulo = (ITEM_POR_NOME[f[0]] || [])[1] || 'outro móvel';
            return { ok: false, motivo: 'Aí já tem ' + rotulo.toLowerCase() + '. Escolha um lugar livre.' };
        }
    }
    if (item[4] && !(z > 0)) {
        for (const o of ocupados || []) {
            if (meus[o.x + ',' + o.y])
                return { ok: false, motivo: o.nome + ' está bem aí. Espere ele sair ou escolha outro lugar.' };
        }
    }
    return { ok: true };
}

export function estadoVazio() {
    return { v: 2, salas: {}, comodos: [], inventario: {}, configSalas: {}, teleportes: [], wired: [] };
}
export function camadaDe(estado, salaId) {
    if (!estado.salas[salaId]) estado.salas[salaId] = { add: [], fora: [], pos: {} };
    const c = estado.salas[salaId];
    c.add = c.add || []; c.fora = c.fora || []; c.pos = c.pos || {}; c.parede = c.parede || [];
    c.paredeFora = c.paredeFora || []; c.paredePos = c.paredePos || {};
    return c;
}

/* Catálogo com preço, prévia textual/emoji, clube/raro e uso (sentar/deitar).
   A prévia visual de verdade é colocar no cômodo; o botão mostra nome PT,
   preço e tamanho antes de comprar/colocar. */
const EMOJI_ITEM = [
    [/bed|cama/, '🛏️'], [/chair|sofa|bench|seat|poltrona|cadeira|sofá|banco/, '🪑'],
    [/table|desk|mesa/, '🪵'], [/plant|tree|palm|flower|planta|árvore|flor/, '🌿'],
    [/lamp|light|luminária|abajur/, '💡'], [/tv|screen|computer|arcade|console|telão|computador|fliperama/, '📺'],
    [/fridge|stove|sink|kitchen|geladeira|fogão|pia|cozinha/, '🍳'], [/bath|shower|toilet|banheira|chuveiro|vaso/, '🚿'],
    [/cine|theatre|cinema|poltrona vermelha/, '🎬'], [/pool|praia|piscina|parasol|guarda-sol/, '🏖️'],
    [/rug|carpet|tapete/, '🟩'], [/book|shelf|estante|livro/, '📚'], [/trophy|gold|troféu|ouro/, '🏆'],
    [/dj|speaker|disco|party|festa/, '🪩'], [/school|escola/, '🎒'], [/hospital|medic|médico/, '🏥'],
];
export function metaItem(nome) {
    const it = ITEM_POR_NOME[nome];
    if (!it) return null;
    const grupo = (CATALOGO.find(g => g.itens.some(x => x[0] === nome)) || {}).grupo || '';
    const texto = (nome + ' ' + it[1]).toLowerCase();
    const emoji = (EMOJI_ITEM.find(([re]) => re.test(texto)) || [null, '📦'])[1];
    return {
        nome, rotulo: it[1], grupo, emoji, largura: it[2], profundidade: it[3],
        bloqueia: it[4], direcao: it[5], preco: precoCatalogo(nome, it[1], grupo),
        sentar: /chair|sofa|bench|seat|poltrona|cadeira|sofá|banco/.test(texto),
        deitar: /bed|cama|hammock|rede/.test(texto),
        previa: emoji + ' ' + it[1] + ' · ' + it[2] + '×' + it[3],
    };
}
export const CATALOGO_COM_PRECO = CATALOGO.map(g => ({
    grupo: g.grupo,
    itens: g.itens.map(it => metaItem(it[0])),
}));
/* Móveis de parede que já estão no aparelho (id do gamedata conferido). */
export const CATALOGO_PAREDE = [
    ['window_basic', 4042, 'Janela'], ['window_double_default', 4032, 'Janela dupla'],
    ['attic15_painting', 4596, 'Quadro clássico'], ['diamond_painting1', 4549, 'Quadro diamante'],
    ['pixel_painting_green', 4491, 'Quadro verde'], ['pixel_painting_blue', 4494, 'Quadro azul'],
    ['pixel_painting_red', 4495, 'Quadro vermelho'], ['pixel_painting_pink', 4490, 'Quadro rosa'],
    ['pixel_clock_blue', 4487, 'Relógio azul'], ['pixel_clock_black', 4485, 'Relógio preto'],
    ['wallmirror', 4007, 'Espelho'], ['ads_mirror', 4122, 'Espelho da loja'],
    ['cine_pstr_0', 4519, 'Cartaz de cinema 1'], ['cine_pstr_1', 4517, 'Cartaz de cinema 2'],
    ['cine_pstr_2', 4522, 'Cartaz de cinema 3'], ['cine_pstr_3', 4520, 'Cartaz de cinema 4'],
    ['uni_poster1', 4563, 'Pôster robô'], ['uni_poster2', 4566, 'Pôster anime'],
    ['party_led', 4066, 'Luz LED de festa'], ['cine_light1', 4383, 'Luz de cinema'],
    ['exe_map', 4110, 'Mapa do mundo'], ['diner_poster', 4120, 'Cartaz da lanchonete'],
    ['ktchn_c15_cupboard', 4630, 'Armário de parede da cozinha'],
    ['school_chalkboard', 4418, 'Quadro-negro'], ['hosptl_xray', 4339, 'Raio-X do hospital'],
    ['hs_applause', 4467, 'Letreiro de aplausos'], ['exe_sensor', 4356, 'Sensor de segurança'],
    ['pixel_painting_black', 4493, 'Quadro preto'],
];
export function hashSenhaLocal(senha) {
    let h = 2166136261;
    for (const c of String(senha || '')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    return 'h' + (h >>> 0).toString(36);
}
export function clonarComodoDados(def, efetivos, nome) {
    const add = [];
    let ignorados = 0;
    (efetivos || def.furni || []).forEach((f, i) => {
        if (!ITEM_POR_NOME[f[0]]) { ignorados++; return; }
        add.push({ uid: 'clone' + Date.now().toString(36) + i, nome: f[0], x: f[1], y: f[2], dir: f[3], z: f[4] || 0, estado: f[5] || 0 });
    });
    return {
        comodo: { nome: nome || (def.nome + ' (cópia)'), w: def.w, h: def.h, piso: def.piso, parede: def.parede },
        camada: { add, fora: [], pos: {}, parede: (def.wallFurni || []).slice() },
        ignorados,
    };
}
/* Importa planta HabboShare/XYZ em texto: aceita heightmap (linhas com
   x e dígitos), linhas "classname x y dir z" e crédito em linha própria.
   Não baixa nada e não inventa móvel que não esteja no catálogo local. */
export function importarPlanta(texto) {
    const linhas = String(texto || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const mapa = linhas.filter(l => /^[x0-9]+$/i.test(l) && l.length >= 4);
    const furni = [];
    let credito = '';
    for (const l of linhas) {
        if (/credito|crédito|criador|autor/i.test(l)) credito = l.slice(0, 160);
        const m = l.match(/^([a-z0-9_]+)[\s,;]+(\d+)[\s,;]+(\d+)(?:[\s,;]+(\d+))?(?:[\s,;]+([0-9.]+))?$/i);
        if (m && ITEM_POR_NOME[m[1]]) furni.push({ nome: m[1], x: +m[2], y: +m[3], dir: +(m[4] || 2), z: +(m[5] || 0) });
    }
    const w = mapa.length ? Math.max(...mapa.map(l => l.length)) : Math.max(8, ...furni.map(f => f.x + 2));
    const h = mapa.length || Math.max(7, ...furni.map(f => f.y + 2));
    if (w > 32 || h > 32) return { ok: false, erro: 'planta grande demais (máximo 32×32)' };
    return { ok: true, w, h, furni: furni.filter(f => f.x < w && f.y < h), credito, mapa };
}
