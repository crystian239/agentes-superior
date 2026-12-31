// Ambientes extra: MUNDOS DE FÃS de verdade (HabboShare), remontados com
// mobis originais .nitro já existentes — NÃO importados como imagem MPU,
// porque o motor atual não tem o mobi de fundo (ads_background) e imagem
// colada atrás seria fingimento de quarto. Cada um leva nome do mundo e
// crédito do criador no campo `credito` (mostrar na UI ao entrar).
// Mesmo formato de rooms.mjs: furni [nome,x,y,dir,z,estado,larg,prof,bloqueia],
// wallFurni [nome,id,x,y,dir,z,estado], spot [ambiente,x,y,pose,dir,z].
const F = (nome, x, y, dir = 2, larg = 1, prof = 1, bloqueia = true, z = 0, estado = 0) =>
    [nome, x, y, dir, z, estado, larg, prof, bloqueia];
const mesaCadeiras = (x, y) => [
    F('table_plasto_round', x, y, 0, 2, 2), F('chair_silo', x - 1, y + 1, 2), F('chair_silo', x + 2, y + 1, 6),
    F('chair_silo', x, y + 2, 0), F('chair_silo', x + 1, y - 1, 4),
];
const arvores = pts => pts.map(([x, y]) => F('anc_talltree', x, y, 2, 1, 1));
const plantas = pts => pts.map(([x, y]) => F('plant_yukka', x, y, 2, 1, 1));

export const ROOMS_EXTRA = [
    {
        id: 'cafeteria_asiatica', nome: 'Cafeteria Asiática (fã)', andar: 1, w: 20, h: 14,
        piso: '106', parede: '210', porta: [0, 13], tipo: 'publico', publico: true,
        credito: 'mundo de fã: Asian Cafeteria Room, de xShake (HabboShare) — remontado com mobis originais, não importado como MPU',
        furni: [
            F('dessertcafe_c17_counter', 3, 1, 2, 1, 2), F('dessertcafe_c17_counter', 6, 1, 2, 1, 2),
            F('dessertcafe_c17_shelf', 10, 1, 2), F('dessertcafe_c17_donut', 13, 1, 2),
            F('dessertcafe_c17_mochi', 15, 1, 2), F('dessertcafe_c17_teaplant', 17, 1, 2),
            F('dessertcafe_c17_rug', 7, 5, 0, 2, 3, false), F('dessertcafe_c17_sofa', 7, 5, 0, 1, 2),
            F('dessertcafe_c17_armchair', 10, 6, 6), F('dessertcafe_c17_table', 8, 8, 0, 1, 1),
            ...mesaCadeiras(3, 6), ...mesaCadeiras(14, 6), ...mesaCadeiras(8, 10),
            F('dessertcafe_c17_vase', 3, 6, 0, 1, 1, false, 0.75), F('coffee_cup', 14, 6, 0, 1, 1, false, 0.75),
            ...plantas([[1, 11], [18, 11], [18, 3]]),
        ],
        wallFurni: [['diner_poster', 4120, 5, 0.5, 180, 1.5, 0], ['window_basic', 4042, 0.5, 5, 90, 1.4, 0]],
    },
    {
        id: 'sorveteria_yuup', nome: 'Sorveteria Yuup (fã)', andar: 1, w: 20, h: 14,
        piso: '110', parede: '204', porta: [0, 13], tipo: 'publico', publico: true,
        credito: 'mundo de fã: Yuup Hotel Custom Ice Cream Room, de Alemao (HabboShare, com planta do quarto) — remontado com mobis originais, não importado como MPU',
        furni: [
            F('boutique_counter', 4, 1, 2, 1, 2), F('boutique_counter', 7, 1, 2, 1, 2),
            F('ktchn15_fridge', 11, 1, 2), F('dessertcafe_c17_glass', 13, 1, 2),
            F('dessertcafe_c17_creamrolls', 15, 1, 2), F('boutique_cashreg', 17, 1, 2),
            F('carpet_soft', 8, 5, 0, 4, 2, false),
            ...mesaCadeiras(3, 6), ...mesaCadeiras(9, 7), ...mesaCadeiras(15, 6), ...mesaCadeiras(6, 10),
            F('habbocake', 9, 7, 0, 1, 1, false, 0.75), F('cine_bigcorn', 15, 6, 0, 1, 1, false, 0.75),
            F('soft_sofa_norja', 17, 10, 0, 1, 2), F('lamp_basic', 1, 10, 2),
            ...plantas([[18, 3], [1, 4]]),
        ],
        wallFurni: [['pixel_painting_green', 4491, 8, 0.5, 180, 1.6, 0], ['window_double_default', 4032, 0.5, 6, 90, 1.4, 0]],
    },
    {
        id: 'castelo_habbocity', nome: 'Castelo HabboCity (fã)', andar: 4, w: 22, h: 16,
        piso: '104', parede: '202', porta: [0, 15], tipo: 'publico', publico: true,
        credito: 'mundo de fã: HabboCity Custom Homeroom Castle Themed, de Netsky (HabboShare) — remontado com mobis originais, não importado como MPU',
        furni: [
            F('greek_pillars', 3, 2, 2, 1, 2), F('greek_pillars', 18, 2, 2, 1, 2),
            F('greek_pillars', 3, 10, 2, 1, 2), F('greek_pillars', 18, 10, 2, 1, 2),
            F('rare_daffodil_rug', 9, 6, 0, 3, 3, false), F('club_sofa', 10, 3, 0, 1, 2),
            F('habbo20_c20_trophygold', 9, 2, 4), F('prize1', 12, 2, 4),
            F('hc_frplc', 6, 1, 2, 1, 2), F('hc_bkshlf', 15, 1, 0, 4, 1),
            ...mesaCadeiras(5, 7), ...mesaCadeiras(15, 7),
            F('statue', 10, 11, 4), F('s12_bonfire', 12, 11, 2),
            F('lamp_armas', 2, 13, 2), F('lamp_armas', 19, 13, 2),
            ...plantas([[1, 6], [20, 6]]),
        ],
        wallFurni: [['attic15_painting', 4596, 10, 0.5, 180, 1.5, 0], ['window_basic', 4042, 0.5, 7, 90, 1.6, 0]],
    },
    {
        id: 'estacao_espacial', nome: 'Estação Espacial (fã)', andar: 4, w: 22, h: 15,
        piso: '110', parede: '201', porta: [0, 14], tipo: 'publico', publico: true, escuro: true,
        credito: 'mundo de fã: Space Ship Station Homeroom, de Oosoopolaroficial (HabboShare) — remontado com mobis originais, não importado como MPU',
        furni: [
            F('army_c15_screen', 8, 0, 2, 1, 2), F('army_c15_screen', 13, 0, 2, 1, 2),
            F('computer_flatscreen', 4, 2, 2), F('computer_flatscreen', 6, 2, 2),
            F('computer_laptop', 15, 2, 2), F('console', 10, 4, 2, 1, 1, false, 0.4, 1),
            F('chair_norja', 4, 4, 0), F('chair_norja', 6, 4, 0), F('chair_norja', 15, 4, 0),
            F('exe_copier', 19, 2, 6), F('exe_elevator', 1, 2, 2, 1, 2),
            F('carpet_standard', 8, 8, 0, 5, 3, false), F('soft_sofa_norja', 9, 8, 0, 1, 2),
            F('club_sofa', 13, 8, 0, 1, 2), ...mesaCadeiras(10, 11),
            F('spotlight', 3, 11, 2), F('spotlight', 18, 11, 6),
            F('bump_lights', 6, 12, 2), F('bump_lights', 15, 12, 2),
        ],
        wallFurni: [['exe_map', 4110, 10, 0.5, 180, 1.7, 0], ['pixel_clock_blue', 4487, 18, 0.5, 180, 2.0, 0]],
    },
    {
        id: 'rua_moderna_rp', nome: 'Rua Moderna Roleplay (fã)', andar: 1, w: 24, h: 16,
        piso: '102', parede: '214', porta: [0, 15], tipo: 'publico', publico: true,
        credito: 'mundo de fã: RP Modern Street, de Ellian (HabboShare, Roleplay/cidade) — remontado com mobis originais, não importado como MPU',
        furni: [
            F('ads_mall_kiosk', 3, 2, 2, 1, 2), F('ads_mall_elevator', 7, 1, 2, 1, 2),
            F('boutique_counter', 12, 2, 2, 1, 2), F('boutique_mannequin1', 15, 2, 4),
            F('school_bus', 19, 3, 2, 2, 3),
            F('urban_lamp', 2, 7, 2), F('urban_lamp', 10, 7, 2), F('urban_lamp', 18, 7, 2),
            F('urban_bench', 5, 8, 0, 1, 2), F('urban_bench_plain', 14, 8, 0, 1, 2),
            F('bump_road', 8, 10, 0, 3, 3, false), F('bump_signs', 12, 10, 2),
            F('paris15_bicycle', 20, 9, 2), F('hotel_c18_fountain', 10, 12, 2, 2, 2),
            ...arvores([[1, 12], [22, 12], [22, 6]]), ...plantas([[6, 13], [16, 13]]),
        ],
        wallFurni: [['window_double_default', 4032, 5, 0.5, 180, 1.4, 0], ['uni_poster1', 4563, 14, 0.5, 180, 1.6, 0]],
    },
    {
        id: 'cidade_vitoriana', nome: 'Casas Vitorianas myBobba (fã)', andar: 1, w: 24, h: 16,
        piso: '106', parede: '206', porta: [0, 15], tipo: 'publico', publico: true,
        credito: 'mundo de fã: myBobba Victorian Townhouses, de Lana (Hubbly) e Puffin (HabboShare, Roleplay) — remontado com mobis originais, não importado como MPU',
        furni: [
            F('hc_bkshlf', 3, 1, 0, 4, 1), F('hc_cab', 9, 1, 0, 2, 1), F('hc_frplc', 14, 1, 2, 1, 2),
            F('hc_tv', 18, 1, 2), F('hc_roundchair', 20, 3, 4),
            F('carpet_armas', 9, 6, 0, 4, 2, false), F('club_sofa', 10, 6, 0, 1, 2),
            F('soft_sofa_norja', 14, 6, 0, 1, 2), F('antique_c21_books', 11, 9, 0, 1, 1, false, 0.75),
            ...mesaCadeiras(4, 8), ...mesaCadeiras(17, 9),
            F('lamp_armas', 2, 12, 2), F('lamp_armas', 21, 12, 2),
            F('plant_rose', 7, 12, 2), F('plant_rose', 16, 12, 2),
            ...arvores([[1, 5], [22, 5]]),
        ],
        wallFurni: [['attic15_painting', 4596, 11, 0.5, 180, 1.5, 0], ['diamond_painting1', 4549, 18, 0.5, 180, 1.5, 0], ['window_basic', 4042, 0.5, 8, 90, 1.4, 0]],
    },
    {
        id: 'salao_jogos_leet', nome: 'Salão de Jogos Leet (fã)', andar: 2, w: 22, h: 15,
        piso: '103', parede: '207', porta: [0, 14], tipo: 'publico', publico: true,
        credito: 'mundo de fã: Leet Hotel Custom Game Hall Room, de Jonas (HabboShare) — remontado com mobis originais, não importado como MPU',
        furni: [
            F('arcade_cab', 3, 2, 4, 1, 1, true, 0, 1), F('arcade_cab', 5, 2, 4, 1, 1, true, 0, 1),
            F('ads_gsArcade_1', 7, 2, 4, 1, 1, true, 0, 1), F('ads_gsArcade_2', 9, 2, 4, 1, 1, true, 0, 1),
            F('bling15_pooltable', 14, 4, 2, 1, 2), F('chess_boardtile', 18, 8, 0, 2, 2, false),
            F('chess_w_king', 18, 8, 4), F('chess_b_queen', 19, 9, 0),
            F('uni_games', 12, 2, 2), F('console', 5, 6, 2, 1, 1, false, 0.4, 1),
            F('tv_flat', 16, 1, 2, 1, 2, true, 0, 1),
            F('exe_rug', 8, 9, 0, 3, 3, false), F('soft_sofa_norja', 8, 9, 0, 1, 2),
            F('club_sofa', 11, 9, 0, 1, 2), ...mesaCadeiras(16, 11),
            F('fball_trophy', 20, 2, 4), F('prize1', 20, 4, 4),
            ...plantas([[1, 12], [20, 12]]),
        ],
        wallFurni: [['uni_poster1', 4563, 5, 0.5, 180, 1.6, 0], ['uni_poster2', 4566, 0.5, 6, 90, 1.6, 0], ['party_led', 4066, 17, 0.5, 180, 1.8, 0]],
    },
    {
        id: 'creche_colorida', nome: 'Creche Colorida (fã)', andar: 2, w: 20, h: 14,
        piso: '111', parede: '203', porta: [0, 13], tipo: 'publico', publico: true,
        credito: 'mundo de fã: Colorful Daycare MPU, de Oosoopolaroficial (HabboShare) — remontado com mobis originais, não importado como MPU',
        furni: [
            F('carpet_soft', 7, 5, 0, 4, 2, false), F('bazaar_c17_ruggreen', 13, 8, 0, 2, 3, false),
            F('bed_budget_one', 2, 2, 6, 3, 1), F('bed_trad_one', 7, 2, 6, 3, 1),
            F('school_bench', 13, 2, 2, 1, 2), F('school_c22_table', 16, 2, 2, 1, 2),
            F('party_ball', 10, 8, 2), F('habbocake', 5, 8, 0, 1, 1, false, 0.75),
            ...mesaCadeiras(4, 9), ...mesaCadeiras(14, 10),
            F('soft_sofa_norja', 17, 6, 0, 1, 2), F('lamp_basic', 1, 11, 2),
            F('plant_sunflower', 18, 11, 2), F('plant_bonsai', 10, 11, 2),
            F('books_0', 3, 5, 2), F('books_1', 4, 5, 2),
        ],
        wallFurni: [['pixel_painting_pink', 4490, 8, 0.5, 180, 1.6, 0], ['window_basic', 4042, 0.5, 5, 90, 1.4, 0]],
    },
];

export const SPOTS_EXTRA = {
    cafeteriaAsiaticaMesa: ['cafeteria_asiatica', 8, 9, 'sit', 0, 0.5],
    sorveteriaBalcao: ['sorveteria_yuup', 6, 4, 'std', 0, 0],
    casteloTrono: ['castelo_habbocity', 10, 5, 'sit', 4, 0.5],
    estacaoConsole: ['estacao_espacial', 10, 6, 'std', 0, 0],
    ruaFonte: ['rua_moderna_rp', 10, 10, 'std', 4, 0],
    vitorianaSofa: ['cidade_vitoriana', 11, 8, 'sit', 4, 0.5],
    salaoLeetSinuca: ['salao_jogos_leet', 14, 7, 'std', 4, 0],
    crecheMeio: ['creche_colorida', 10, 7, 'std', 4, 0],
};
// Portas sugeridas para a integração ligar aos ambientes atuais.
export const PORTAS_EXTRA = {
    cafeteria_asiatica: ['cafeteria', 'restaurante', 'recepcao'],
    sorveteria_yuup: ['cafeteria', 'parque', 'praia'],
    castelo_habbocity: ['saguao', 'baile', 'teatro'],
    estacao_espacial: ['saguao', 'jogos', 'biblioteca'],
    rua_moderna_rp: ['rua', 'shopping', 'delegacia', 'hospital', 'escola'],
    cidade_vitoriana: ['rua', 'recepcao', 'parque'],
    salao_jogos_leet: ['jogos', 'arena', 'festa'],
    creche_colorida: ['escola', 'parque', 'biblioteca'],
};
