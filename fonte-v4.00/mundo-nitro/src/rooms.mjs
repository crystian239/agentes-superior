// Ambientes do mundo dos agentes: um quarto Nitro por ambiente, mobis
// originais do Habbo (.nitro) e lugares de interação (spots).
// Hotel completo: recepção como centro, cômodos públicos e privados.
// furni: [nome, x, y, direção, z, estado, largura, profundidade, bloqueia]
//   largura/profundidade na convenção do sim/editor (troca em direção 0/4).
// wallFurni: [nome, idNoGamedata, x, y, direção, z, estado] — mobi de parede:
//   parede do fundo direito (y=0): x=tile, y=0.5, direção 180;
//   parede do fundo esquerdo (x=0): x=0.5, y=tile, direção 90.
// spot:  [ambiente, x, y, pose, direção, z]

import { ROOMS_EXTRA, SPOTS_EXTRA, PORTAS_EXTRA } from './ambientes-extra.mjs';
import { SESSOES_CINEMA, BANHEIROS_CINEMA, nomeSalaCinema, trailerDaSessao, frentePortaCinema } from './trailers.mjs';
export const ROOMS = [
    {
        id: "escritorio", nome: "Escritório da Equipe", andar: 1, w: 20, h: 14,
        piso: "101", parede: "201", porta: [0, 13], tipo: "privado", credito: "remontado da referência Doublex Office Room, de xShake (HabboShare)",
        furni: [
            ["table_norja_med", 3, 1, 2, 0, 0, 2, 2, true], ["computer_flatscreen", 3, 1, 2, 0.8, 0, 1, 1, true], ["exe_c15_desktidy", 4, 1, 2, 0.8, 0, 1, 1, false], ["chair_norja", 3, 3, 0, 0, 0, 1, 1, true],
            ["table_norja_med", 6, 1, 2, 0, 0, 2, 2, true], ["computer_flatscreen", 6, 1, 2, 0.8, 0, 1, 1, true], ["exe_c15_desktidy", 7, 1, 2, 0.8, 0, 1, 1, false], ["chair_norja", 6, 3, 0, 0, 0, 1, 1, true],
            ["table_norja_med", 9, 1, 2, 0, 0, 2, 2, true], ["computer_flatscreen", 9, 1, 2, 0.8, 0, 1, 1, true], ["exe_c15_desktidy", 10, 1, 2, 0.8, 0, 1, 1, false], ["chair_norja", 9, 3, 0, 0, 0, 1, 1, true],
            ["table_norja_med", 12, 1, 2, 0, 0, 2, 2, true], ["computer_flatscreen", 12, 1, 2, 0.8, 0, 1, 1, true], ["exe_c15_desktidy", 13, 1, 2, 0.8, 0, 1, 1, false], ["chair_norja", 12, 3, 0, 0, 0, 1, 1, true],
            ["table_norja_med", 15, 1, 2, 0, 0, 2, 2, true], ["computer_flatscreen", 15, 1, 2, 0.8, 0, 1, 1, true], ["exe_c15_desktidy", 16, 1, 2, 0.8, 0, 1, 1, false], ["chair_norja", 15, 3, 0, 0, 0, 1, 1, true],
            ["army_c15_screen", 8, 0, 2, 0, 0, 1, 2, true], ["uni_c23_whiteboard", 14, 1, 2, 0, 0, 1, 1, true], ["shelves_polyfon", 1, 1, 0, 0, 0, 1, 2, true], ["shelves_norja", 18, 1, 2, 0, 0, 1, 1, true],
            ["hc_bkshlf", 19, 4, 0, 0, 0, 4, 1, true], ["exe_copier", 18, 6, 6, 0, 0, 1, 1, true], ["exe_c15_printer", 18, 7, 6, 0, 0, 1, 1, true], ["matic_water_dispenser", 18, 9, 4, 0, 0, 1, 1, true],
            ["ads_mall_coffeem", 1, 4, 2, 0, 0, 1, 1, true], ["exe_drinks_cabinet", 1, 6, 2, 0, 0, 1, 2, true], ["exe_rug", 7, 7, 0, 0, 0, 3, 3, false], ["carpet_standard", 13, 8, 0, 0, 0, 5, 3, false],
            ["soft_sofa_norja", 8, 8, 0, 0, 0, 1, 2, true], ["club_sofa", 11, 8, 0, 0, 0, 1, 2, true], ["soft_sofachair_norja", 7, 10, 2, 0, 0, 1, 1, true], ["table_plasto_round", 9, 10, 0, 0, 0, 2, 2, true],
            ["chair_silo", 8, 11, 2, 0, 0, 1, 1, true], ["chair_silo", 11, 11, 6, 0, 0, 1, 1, true], ["chair_silo", 9, 12, 0, 0, 0, 1, 1, true], ["chair_silo", 10, 9, 4, 0, 0, 1, 1, true],
            ["antique_c21_books", 9, 10, 0, 0.75, 0, 1, 1, false], ["exe_sofa", 14, 10, 0, 0, 0, 1, 3, true], ["exe_chair", 13, 10, 2, 0, 0, 1, 1, true], ["lamp_armas", 17, 10, 4, 0, 0, 1, 1, true],
            ["habbo20_c20_trophygold", 17, 4, 4, 0, 0, 1, 1, true], ["prize1", 17, 5, 4, 0, 0, 1, 1, true], ["plant_yukka", 1, 9, 2, 0, 0, 1, 1, true], ["exe_plant", 19, 11, 2, 0, 0, 1, 1, true],
            ["plant_bonsai", 2, 11, 2, 0, 0, 1, 1, true], ["plant_rose", 17, 2, 2, 0, 0, 1, 1, true], ["divider_silo2", 5, 5, 0, 0, 0, 1, 2, true], ["divider_silo2", 12, 5, 0, 0, 0, 1, 2, true],
        ],
        wallFurni: [
            ["exe_map", 4110, 5, 0.5, 180, 1.7, 0], ["pixel_clock_blue", 4487, 16, 0.5, 180, 2.0, 0], ["window_double_default", 4032, 0.5, 4, 90, 1.4, 0],
            ["attic15_painting", 4596, 0.5, 8, 90, 1.5, 0], ["diamond_painting1", 4549, 18, 0.5, 180, 1.5, 0],
        ],
    },
    {
        id: "copa", nome: "Copa", andar: 1, w: 16, h: 12,
        piso: "102", parede: "205", porta: [0, 11], tipo: "publico",
        furni: [
            ["ktchn15_fridge", 1, 1, 2, 0, 0, 1, 1, true], ["ktchn_countr_2", 3, 1, 2, 0, 0, 1, 2, true], ["ktchn_sink", 5, 1, 2, 0, 0, 1, 2, true], ["ktchn_stove", 8, 1, 2, 0, 0, 1, 2, true],
            ["ktchn_countr_1", 10, 1, 2, 0, 0, 1, 1, true], ["ktchn_fridge", 12, 1, 2, 0, 0, 1, 1, true], ["ktchn_c15_microwave", 3, 1, 2, 0.9, 0, 1, 1, true], ["ktchn15_coffeemaker", 10, 1, 2, 0.9, 0, 1, 1, true],
            ["ktchn_plates", 6, 1, 2, 0.9, 0, 1, 1, false], ["ktchn_c15_bread", 11, 1, 2, 0.9, 0, 1, 1, false], ["ads_mall_coffeem", 14, 1, 2, 0, 0, 1, 1, true], ["exe_drinks_cabinet", 14, 4, 6, 0, 0, 1, 2, true],
            ["ktchn_trash", 14, 7, 4, 0, 0, 1, 1, true], ["bazaar_c17_ruggreen", 6, 4, 0, 0, 0, 2, 3, false], ["table_plasto_round", 3, 5, 0, 0, 0, 2, 2, true], ["chair_silo", 2, 6, 2, 0, 0, 1, 1, true],
            ["chair_silo", 5, 6, 6, 0, 0, 1, 1, true], ["chair_silo", 3, 7, 0, 0, 0, 1, 1, true], ["chair_silo", 4, 4, 4, 0, 0, 1, 1, true], ["coffee_cup", 3, 5, 0, 0.75, 0, 1, 1, false],
            ["table_plasto_round", 9, 6, 0, 0, 0, 2, 2, true], ["chair_silo", 8, 7, 2, 0, 0, 1, 1, true], ["chair_silo", 11, 7, 6, 0, 0, 1, 1, true], ["chair_silo", 9, 8, 0, 0, 0, 1, 1, true],
            ["chair_silo", 10, 5, 4, 0, 0, 1, 1, true], ["pizza", 9, 6, 0, 0.75, 0, 1, 1, false], ["table_plasto_round", 12, 9, 0, 0, 0, 2, 2, true], ["chair_silo", 11, 10, 2, 0, 0, 1, 1, true],
            ["chair_silo", 14, 10, 6, 0, 0, 1, 1, true], ["chair_silo", 12, 11, 0, 0, 0, 1, 1, true], ["chair_silo", 13, 8, 4, 0, 0, 1, 1, true], ["habbocake", 12, 9, 0, 0.75, 0, 1, 1, false],
            ["soft_sofa_norja", 2, 9, 0, 0, 0, 1, 2, true], ["lamp_basic", 1, 8, 2, 0, 0, 1, 1, true], ["plant_yukka", 15, 10, 2, 0, 0, 1, 1, true], ["exe_plant", 1, 3, 2, 0, 0, 1, 1, true],
            ["plant_bonsai", 6, 10, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["ktchn_c15_cupboard", 4630, 4, 0.5, 180, 1.9, 0], ["ktchn_c15_cupboard", 4630, 9, 0.5, 180, 1.9, 0], ["diner_poster", 4120, 0.5, 5, 90, 1.5, 0],
        ],
    },
    {
        id: "descanso", nome: "Descanso", andar: 1, w: 16, h: 12,
        piso: "111", parede: "203", porta: [0, 11], tipo: "publico", credito: "remontado da referência VIP Lounge, de AbdielPixel (HabboShare)",
        furni: [
            ["bed_silo_one", 2, 2, 6, 0, 0, 3, 1, true], ["lamp_basic", 6, 1, 2, 0, 0, 1, 1, true], ["plant_bonsai", 1, 1, 2, 0, 0, 1, 1, true], ["tv_flat", 10, 1, 2, 0, 1, 1, 2, true],
            ["tv_luxus", 13, 1, 6, 0, 0, 3, 1, true], ["carpet_soft", 8, 5, 0, 0, 0, 4, 2, false], ["exe_rug", 3, 7, 0, 0, 0, 3, 3, false], ["soft_sofa_norja", 9, 5, 0, 0, 0, 1, 2, true],
            ["club_sofa", 12, 5, 0, 0, 0, 1, 2, true], ["soft_sofachair_norja", 14, 5, 6, 0, 0, 1, 1, true], ["table_plasto_round", 10, 8, 0, 0, 0, 2, 2, true], ["chair_silo", 9, 9, 2, 0, 0, 1, 1, true],
            ["chair_silo", 12, 9, 6, 0, 0, 1, 1, true], ["chair_silo", 10, 10, 0, 0, 0, 1, 1, true], ["chair_silo", 11, 7, 4, 0, 0, 1, 1, true], ["antique_c21_books", 10, 8, 0, 0.75, 0, 1, 1, false],
            ["shelves_norja", 15, 2, 6, 0, 0, 1, 1, true], ["hc_cab", 15, 8, 0, 0, 0, 2, 1, true], ["lamp_armas", 2, 10, 2, 0, 0, 1, 1, true], ["club_sofa", 2, 6, 2, 0, 0, 1, 2, true],
            ["plant_yukka", 15, 10, 2, 0, 0, 1, 1, true], ["exe_plant", 6, 10, 2, 0, 0, 1, 1, true], ["plant_bonsai", 1, 4, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["pixel_painting_green", 4491, 5, 0.5, 180, 1.6, 0], ["window_basic", 4042, 0.5, 6, 90, 1.4, 0], ["pixel_clock_green", 4486, 14, 0.5, 180, 2.0, 0],
        ],
    },
    {
        id: "lazer", nome: "Lazer", andar: 1, w: 18, h: 13,
        piso: "103", parede: "207", porta: [0, 12], tipo: "publico",
        furni: [
            ["tv_flat", 7, 1, 2, 0, 1, 1, 2, true], ["army_c15_screen", 11, 0, 2, 0, 0, 1, 2, true], ["exe_rug", 7, 5, 0, 0, 0, 3, 3, false], ["bazaar_c17_ruggreen", 12, 8, 0, 0, 0, 2, 3, false],
            ["soft_sofa_norja", 6, 5, 0, 0, 0, 1, 2, true], ["club_sofa", 9, 5, 0, 0, 0, 1, 2, true], ["soft_sofachair_norja", 5, 5, 2, 0, 0, 1, 1, true], ["table_plasto_round", 7, 8, 0, 0, 0, 2, 2, true],
            ["chair_silo", 6, 9, 2, 0, 0, 1, 1, true], ["chair_silo", 9, 9, 6, 0, 0, 1, 1, true], ["chair_silo", 7, 10, 0, 0, 0, 1, 1, true], ["chair_silo", 8, 7, 4, 0, 0, 1, 1, true],
            ["cine_bigcorn", 7, 8, 0, 0.75, 0, 1, 1, false], ["arcade_cab", 15, 2, 4, 0, 1, 1, 1, true], ["arcade_cab", 16, 2, 4, 0, 1, 1, 1, true], ["ads_gsArcade_2", 17, 2, 4, 0, 1, 1, 1, true],
            ["bling15_pooltable", 13, 7, 2, 0, 0, 1, 2, true], ["hc_djset", 1, 1, 2, 0, 1, 1, 3, true], ["djesko_turntable", 1, 4, 2, 0, 1, 1, 1, true], ["console", 7, 3, 2, 0.4, 1, 1, 1, false],
            ["uni_games", 12, 3, 2, 0, 0, 1, 1, true], ["exe_sofa", 2, 9, 0, 0, 0, 1, 3, true], ["lamp_armas", 1, 7, 2, 0, 0, 1, 1, true], ["plant_yukka", 17, 11, 2, 0, 0, 1, 1, true],
            ["exe_plant", 4, 11, 2, 0, 0, 1, 1, true], ["plant_bonsai", 14, 11, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["uni_poster1", 4563, 4, 0.5, 180, 1.6, 0], ["uni_poster2", 4566, 0.5, 5, 90, 1.6, 0], ["party_led", 4066, 15, 0.5, 180, 1.8, 0],
        ],
    },
    {
        id: "reuniao", nome: "Sala de Reunião", andar: 2, w: 18, h: 13,
        piso: "101", parede: "201", porta: [0, 12], tipo: "privado", credito: "remontado da referência Elegant Event Room, de midnight (HabboShare)",
        furni: [
            ["army_c15_screen", 7, 0, 2, 0, 0, 1, 2, true], ["uni_c23_whiteboard", 12, 1, 2, 0, 0, 1, 1, true], ["carpet_standard", 6, 4, 0, 0, 0, 5, 3, false], ["table_norja_med", 5, 5, 2, 0, 0, 2, 2, true],
            ["table_norja_med", 7, 5, 2, 0, 0, 2, 2, true], ["table_norja_med", 9, 5, 2, 0, 0, 2, 2, true], ["table_norja_med", 11, 5, 2, 0, 0, 2, 2, true], ["chair_norja", 5, 4, 4, 0, 0, 1, 1, true],
            ["chair_norja", 5, 7, 0, 0, 0, 1, 1, true], ["chair_norja", 7, 4, 4, 0, 0, 1, 1, true], ["chair_norja", 7, 7, 0, 0, 0, 1, 1, true], ["chair_norja", 9, 4, 4, 0, 0, 1, 1, true],
            ["chair_norja", 9, 7, 0, 0, 0, 1, 1, true], ["chair_norja", 11, 4, 4, 0, 0, 1, 1, true], ["chair_norja", 11, 7, 0, 0, 0, 1, 1, true], ["computer_laptop", 8, 5, 4, 0.8, 0, 1, 1, false],
            ["coffee_cup", 10, 5, 0, 0.8, 0, 1, 1, false], ["antique_c21_books", 6, 5, 0, 0.8, 0, 1, 1, false], ["shelves_polyfon", 1, 1, 0, 0, 0, 1, 2, true], ["shelves_norja", 16, 1, 2, 0, 0, 1, 1, true],
            ["exe_copier", 16, 4, 6, 0, 0, 1, 1, true], ["soft_sofa_norja", 2, 10, 0, 0, 0, 1, 2, true], ["club_sofa", 13, 10, 0, 0, 0, 1, 2, true], ["lamp_armas", 16, 10, 4, 0, 0, 1, 1, true],
            ["plant_yukka", 1, 6, 2, 0, 0, 1, 1, true], ["exe_plant", 17, 7, 2, 0, 0, 1, 1, true], ["plant_bonsai", 4, 11, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["school_chalkboard", 4418, 0.5, 4, 90, 1.6, 0], ["exe_map", 4110, 3, 0.5, 180, 1.7, 0], ["pixel_clock_black", 4485, 15, 0.5, 180, 2.0, 0],
            ["window_double_default", 4032, 0.5, 9, 90, 1.4, 0],
        ],
    },
    {
        id: "banheiro", nome: "Banheiro", andar: 2, w: 13, h: 11,
        piso: "110", parede: "214", porta: [0, 10], tipo: "publico",
        furni: [
            ["bathroom_bath1", 1, 1, 2, 0, 0, 2, 1, true], ["bathroom_shower1", 4, 1, 2, 0, 1, 1, 1, true], ["bathroom_sinkmodule1", 6, 1, 2, 0, 0, 1, 1, true], ["bathroom_sinkmodule1", 7, 1, 2, 0, 0, 1, 1, true],
            ["bathroom_toilet1", 10, 1, 2, 0, 0, 1, 1, true], ["bathroom_toilet1", 11, 1, 2, 0, 0, 1, 1, true], ["bathroom_tablemodule1", 6, 3, 2, 0, 0, 1, 1, true], ["bathroom_shampoo", 6, 3, 2, 0.8, 0, 1, 1, false],
            ["bathroom_toiletroll", 9, 2, 2, 0, 0, 1, 1, true], ["bling11_towels", 11, 4, 6, 0, 0, 1, 1, true], ["bathroom_floortile1", 4, 5, 0, 0, 0, 2, 2, false], ["bathroom_floortile1", 8, 7, 0, 0, 0, 2, 2, false],
            ["plant_bonsai", 1, 6, 2, 0, 0, 1, 1, true], ["lamp_basic", 11, 8, 4, 0, 0, 1, 1, true], ["uni_wardrobe", 1, 8, 2, 0, 0, 1, 2, true], ["plant_bonsai", 12, 10, 2, 0, 0, 1, 1, true],
            ["exe_plant", 3, 9, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["wallmirror", 4007, 6, 0.5, 180, 1.7, 0], ["wallmirror", 4007, 8, 0.5, 180, 1.7, 0], ["window_basic", 4042, 0.5, 4, 90, 1.8, 0],
        ],
    },
    {
        id: "varanda", nome: "Varanda", andar: 2, w: 16, h: 11,
        piso: "106", parede: "214", porta: [0, 10], tipo: "publico",
        furni: [
            ["carpet_armas", 5, 4, 0, 0, 0, 4, 2, false], ["soft_sofa_norja", 5, 4, 0, 0, 0, 1, 2, true], ["chair_silo", 3, 4, 2, 0, 0, 1, 1, true], ["chair_silo", 8, 4, 6, 0, 0, 1, 1, true],
            ["table_plasto_round", 5, 7, 0, 0, 0, 2, 2, true], ["chair_silo", 4, 8, 2, 0, 0, 1, 1, true], ["chair_silo", 7, 8, 6, 0, 0, 1, 1, true], ["chair_silo", 5, 9, 0, 0, 0, 1, 1, true],
            ["chair_silo", 6, 6, 4, 0, 0, 1, 1, true], ["coffee_cup", 5, 7, 0, 0.75, 0, 1, 1, false], ["lido_parasol", 11, 4, 4, 0, 0, 1, 1, true], ["js_c16_lounger", 11, 7, 0, 0, 0, 3, 1, true],
            ["js_c16_lounger", 13, 7, 0, 0, 0, 3, 1, true], ["bench_armas", 2, 8, 0, 0, 0, 1, 2, true], ["lamp_armas", 1, 6, 2, 0, 0, 1, 1, true], ["hc_lmpst", 14, 2, 4, 0, 0, 1, 1, true],
            ["plant_yukka", 1, 1, 2, 0, 0, 1, 1, true], ["plant_rose", 14, 1, 2, 0, 0, 1, 1, true], ["plant_sunflower", 1, 9, 2, 0, 0, 1, 1, true], ["bolly_palm", 14, 9, 2, 0, 0, 1, 1, true],
            ["plant_big_cactus", 9, 2, 2, 0, 0, 1, 1, true], ["african_fence", 4, 0, 2, 0, 0, 1, 2, true], ["african_fence", 7, 0, 2, 0, 0, 1, 2, true], ["african_fence", 10, 0, 2, 0, 0, 1, 2, true],
        ],
        wallFurni: [
            ["window_double_default", 4032, 0.5, 3, 90, 1.4, 0],
        ],
    },
    {
        id: "quintal", nome: "Quintal", andar: 2, w: 20, h: 15,
        piso: "108", parede: "214", porta: [0, 14], tipo: "publico",
        furni: [
            ["african_fence", 1, 0, 2, 0, 0, 1, 2, true], ["african_fence", 3, 0, 2, 0, 0, 1, 2, true], ["african_fence", 5, 0, 2, 0, 0, 1, 2, true], ["african_fence", 7, 0, 2, 0, 0, 1, 2, true],
            ["african_fence", 9, 0, 2, 0, 0, 1, 2, true], ["african_fence", 11, 0, 2, 0, 0, 1, 2, true], ["african_fence", 13, 0, 2, 0, 0, 1, 2, true], ["african_fence", 15, 0, 2, 0, 0, 1, 2, true],
            ["african_fence", 17, 0, 2, 0, 0, 1, 2, true], ["anc_talltree", 1, 2, 2, 0, 0, 2, 2, true], ["anc_comfy_tree", 17, 2, 2, 0, 0, 1, 1, true], ["plant_fruittree", 9, 2, 2, 0, 0, 1, 1, true],
            ["plant_rose", 4, 2, 2, 0, 0, 1, 1, true], ["plant_sunflower", 6, 2, 2, 0, 0, 1, 1, true], ["garden_flo1", 12, 2, 2, 0, 0, 1, 1, true], ["garden_flo2", 14, 2, 2, 0, 0, 1, 1, true],
            ["plant_big_cactus", 3, 12, 2, 0, 0, 1, 1, true], ["plant_yukka", 16, 12, 2, 0, 0, 1, 1, true], ["bling_pool", 2, 6, 2, 0, 1, 1, 3, true], ["hotel_c18_pool", 6, 9, 0, 0, 1, 4, 3, true],
            ["lido_parasol", 11, 6, 4, 0, 0, 1, 1, true], ["js_c16_lounger", 11, 9, 0, 0, 0, 3, 1, true], ["bling11_towels", 13, 9, 2, 0, 0, 1, 1, true], ["classic2_grill", 17, 10, 4, 0, 0, 1, 3, true],
            ["table_plasto_round", 14, 5, 0, 0, 0, 2, 2, true], ["chair_silo", 13, 6, 2, 0, 0, 1, 1, true], ["chair_silo", 16, 6, 6, 0, 0, 1, 1, true], ["chair_silo", 14, 7, 0, 0, 0, 1, 1, true],
            ["chair_silo", 15, 4, 4, 0, 0, 1, 1, true], ["cine_bigcorn", 14, 5, 0, 0.75, 0, 1, 1, false], ["bench_armas", 5, 5, 0, 0, 0, 1, 2, true], ["bench_armas", 14, 12, 0, 0, 0, 1, 2, true],
            ["urban_bench", 8, 13, 0, 0, 0, 1, 2, true], ["hc_lmpst", 18, 13, 4, 0, 0, 1, 1, true], ["hc_lmpst", 1, 13, 2, 0, 0, 1, 1, true], ["svnr_de", 12, 12, 2, 0, 0, 1, 1, true],
            ["env_grass", 10, 11, 0, 0, 0, 2, 2, false], ["env_grass", 3, 11, 0, 0, 0, 2, 2, false],
        ],
        wallFurni: [
        ],
    },
    {
        id: "quarto0", nome: "Quarto", andar: 3, w: 14, h: 12,
        piso: "101", parede: "202", porta: [0, 11], tipo: "privado",
        furni: [
            ["bed_silo_one", 2, 2, 6, 0, 0, 3, 1, true], ["lamp_basic", 6, 1, 2, 0, 0, 1, 1, true], ["uni_alarm", 6, 1, 2, 0.7, 0, 1, 1, false], ["table_norja_med", 9, 1, 2, 0, 0, 2, 2, true],
            ["computer_flatscreen", 9, 1, 2, 0.8, 1, 1, 1, true], ["chair_norja", 9, 3, 0, 0, 0, 1, 1, true], ["shelves_norja", 12, 1, 2, 0, 0, 1, 1, true], ["books_0", 12, 1, 2, 1.2, 0, 1, 1, false],
            ["uni_wardrobe", 12, 5, 4, 0, 0, 1, 2, true], ["hc_cab", 12, 9, 6, 0, 0, 2, 1, true], ["carpet_soft", 5, 6, 0, 0, 0, 4, 2, false], ["soft_sofa_norja", 3, 8, 0, 0, 0, 1, 2, true],
            ["soft_sofachair_norja", 6, 8, 6, 0, 0, 1, 1, true], ["table_plasto_round", 9, 8, 0, 0, 0, 2, 2, true], ["chair_silo", 8, 9, 2, 0, 0, 1, 1, true], ["chair_silo", 11, 9, 6, 0, 0, 1, 1, true],
            ["chair_silo", 9, 10, 0, 0, 0, 1, 1, true], ["chair_silo", 10, 7, 4, 0, 0, 1, 1, true], ["coffee_cup", 9, 8, 0, 0.75, 0, 1, 1, false], ["tv_flat", 3, 5, 6, 0, 1, 1, 2, true],
            ["plant_bonsai", 1, 10, 2, 0, 0, 1, 1, true], ["exe_plant", 7, 10, 2, 0, 0, 1, 1, true], ["lamp_armas", 1, 5, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["pixel_painting_green", 4491, 4, 0.5, 180, 1.6, 0], ["window_basic", 4042, 0.5, 5, 90, 1.4, 0], ["pixel_clock_blue", 4487, 11, 0.5, 180, 2.0, 0],
        ],
    },
    {
        id: "quarto1", nome: "Quarto", andar: 3, w: 14, h: 12,
        piso: "101", parede: "204", porta: [0, 11], tipo: "privado",
        furni: [
            ["bed_armas_one", 2, 2, 6, 0, 0, 3, 1, true], ["lamp_basic", 6, 1, 2, 0, 0, 1, 1, true], ["uni_alarm", 6, 1, 2, 0.7, 0, 1, 1, false], ["table_norja_med", 9, 1, 2, 0, 0, 2, 2, true],
            ["computer_flatscreen", 9, 1, 2, 0.8, 1, 1, 1, true], ["chair_norja", 9, 3, 0, 0, 0, 1, 1, true], ["shelves_norja", 12, 1, 2, 0, 0, 1, 1, true], ["books_0", 12, 1, 2, 1.2, 0, 1, 1, false],
            ["uni_wardrobe", 12, 5, 4, 0, 0, 1, 2, true], ["hc_cab", 12, 9, 6, 0, 0, 2, 1, true], ["carpet_soft", 5, 6, 0, 0, 0, 4, 2, false], ["soft_sofa_norja", 3, 8, 0, 0, 0, 1, 2, true],
            ["soft_sofachair_norja", 6, 8, 6, 0, 0, 1, 1, true], ["table_plasto_round", 9, 8, 0, 0, 0, 2, 2, true], ["chair_silo", 8, 9, 2, 0, 0, 1, 1, true], ["chair_silo", 11, 9, 6, 0, 0, 1, 1, true],
            ["chair_silo", 9, 10, 0, 0, 0, 1, 1, true], ["chair_silo", 10, 7, 4, 0, 0, 1, 1, true], ["coffee_cup", 9, 8, 0, 0.75, 0, 1, 1, false], ["tv_flat", 3, 5, 6, 0, 1, 1, 2, true],
            ["plant_bonsai", 1, 10, 2, 0, 0, 1, 1, true], ["exe_plant", 7, 10, 2, 0, 0, 1, 1, true], ["lamp_armas", 1, 5, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["pixel_painting_blue", 4494, 4, 0.5, 180, 1.6, 0], ["window_basic", 4042, 0.5, 5, 90, 1.4, 0], ["pixel_clock_blue", 4487, 11, 0.5, 180, 2.0, 0],
        ],
    },
    {
        id: "quarto2", nome: "Quarto", andar: 3, w: 14, h: 12,
        piso: "101", parede: "205", porta: [0, 11], tipo: "privado",
        furni: [
            ["bed_budget_one", 2, 2, 6, 0, 0, 3, 1, true], ["lamp_basic", 6, 1, 2, 0, 0, 1, 1, true], ["uni_alarm", 6, 1, 2, 0.7, 0, 1, 1, false], ["table_norja_med", 9, 1, 2, 0, 0, 2, 2, true],
            ["computer_flatscreen", 9, 1, 2, 0.8, 1, 1, 1, true], ["chair_norja", 9, 3, 0, 0, 0, 1, 1, true], ["shelves_norja", 12, 1, 2, 0, 0, 1, 1, true], ["books_0", 12, 1, 2, 1.2, 0, 1, 1, false],
            ["uni_wardrobe", 12, 5, 4, 0, 0, 1, 2, true], ["hc_cab", 12, 9, 6, 0, 0, 2, 1, true], ["carpet_soft", 5, 6, 0, 0, 0, 4, 2, false], ["soft_sofa_norja", 3, 8, 0, 0, 0, 1, 2, true],
            ["soft_sofachair_norja", 6, 8, 6, 0, 0, 1, 1, true], ["table_plasto_round", 9, 8, 0, 0, 0, 2, 2, true], ["chair_silo", 8, 9, 2, 0, 0, 1, 1, true], ["chair_silo", 11, 9, 6, 0, 0, 1, 1, true],
            ["chair_silo", 9, 10, 0, 0, 0, 1, 1, true], ["chair_silo", 10, 7, 4, 0, 0, 1, 1, true], ["coffee_cup", 9, 8, 0, 0.75, 0, 1, 1, false], ["tv_flat", 3, 5, 6, 0, 1, 1, 2, true],
            ["plant_bonsai", 1, 10, 2, 0, 0, 1, 1, true], ["exe_plant", 7, 10, 2, 0, 0, 1, 1, true], ["lamp_armas", 1, 5, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["pixel_painting_red", 4495, 4, 0.5, 180, 1.6, 0], ["window_basic", 4042, 0.5, 5, 90, 1.4, 0], ["pixel_clock_blue", 4487, 11, 0.5, 180, 2.0, 0],
        ],
    },
    {
        id: "quarto3", nome: "Quarto", andar: 3, w: 14, h: 12,
        piso: "101", parede: "206", porta: [0, 11], tipo: "privado",
        furni: [
            ["bed_polyfon_one", 2, 2, 6, 0, 0, 3, 1, true], ["lamp_basic", 6, 1, 2, 0, 0, 1, 1, true], ["uni_alarm", 6, 1, 2, 0.7, 0, 1, 1, false], ["table_norja_med", 9, 1, 2, 0, 0, 2, 2, true],
            ["computer_flatscreen", 9, 1, 2, 0.8, 1, 1, 1, true], ["chair_norja", 9, 3, 0, 0, 0, 1, 1, true], ["shelves_norja", 12, 1, 2, 0, 0, 1, 1, true], ["books_0", 12, 1, 2, 1.2, 0, 1, 1, false],
            ["uni_wardrobe", 12, 5, 4, 0, 0, 1, 2, true], ["hc_cab", 12, 9, 6, 0, 0, 2, 1, true], ["carpet_soft", 5, 6, 0, 0, 0, 4, 2, false], ["soft_sofa_norja", 3, 8, 0, 0, 0, 1, 2, true],
            ["soft_sofachair_norja", 6, 8, 6, 0, 0, 1, 1, true], ["table_plasto_round", 9, 8, 0, 0, 0, 2, 2, true], ["chair_silo", 8, 9, 2, 0, 0, 1, 1, true], ["chair_silo", 11, 9, 6, 0, 0, 1, 1, true],
            ["chair_silo", 9, 10, 0, 0, 0, 1, 1, true], ["chair_silo", 10, 7, 4, 0, 0, 1, 1, true], ["coffee_cup", 9, 8, 0, 0.75, 0, 1, 1, false], ["tv_flat", 3, 5, 6, 0, 1, 1, 2, true],
            ["plant_bonsai", 1, 10, 2, 0, 0, 1, 1, true], ["exe_plant", 7, 10, 2, 0, 0, 1, 1, true], ["lamp_armas", 1, 5, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["pixel_painting_pink", 4490, 4, 0.5, 180, 1.6, 0], ["window_basic", 4042, 0.5, 5, 90, 1.4, 0], ["pixel_clock_blue", 4487, 11, 0.5, 180, 2.0, 0],
        ],
    },
    {
        id: "quarto4", nome: "Quarto", andar: 3, w: 14, h: 12,
        piso: "101", parede: "207", porta: [0, 11], tipo: "privado",
        furni: [
            ["bed_trad_one", 2, 2, 6, 0, 0, 3, 2, true], ["lamp_basic", 6, 1, 2, 0, 0, 1, 1, true], ["uni_alarm", 6, 1, 2, 0.7, 0, 1, 1, false], ["table_norja_med", 9, 1, 2, 0, 0, 2, 2, true],
            ["computer_flatscreen", 9, 1, 2, 0.8, 1, 1, 1, true], ["chair_norja", 9, 3, 0, 0, 0, 1, 1, true], ["shelves_norja", 12, 1, 2, 0, 0, 1, 1, true], ["books_0", 12, 1, 2, 1.2, 0, 1, 1, false],
            ["uni_wardrobe", 12, 5, 4, 0, 0, 1, 2, true], ["hc_cab", 12, 9, 6, 0, 0, 2, 1, true], ["carpet_soft", 5, 6, 0, 0, 0, 4, 2, false], ["soft_sofa_norja", 3, 8, 0, 0, 0, 1, 2, true],
            ["soft_sofachair_norja", 6, 8, 6, 0, 0, 1, 1, true], ["table_plasto_round", 9, 8, 0, 0, 0, 2, 2, true], ["chair_silo", 8, 9, 2, 0, 0, 1, 1, true], ["chair_silo", 11, 9, 6, 0, 0, 1, 1, true],
            ["chair_silo", 9, 10, 0, 0, 0, 1, 1, true], ["chair_silo", 10, 7, 4, 0, 0, 1, 1, true], ["coffee_cup", 9, 8, 0, 0.75, 0, 1, 1, false], ["tv_flat", 3, 5, 6, 0, 1, 1, 2, true],
            ["plant_bonsai", 1, 10, 2, 0, 0, 1, 1, true], ["exe_plant", 7, 10, 2, 0, 0, 1, 1, true], ["lamp_armas", 1, 5, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["pixel_painting_black", 4493, 4, 0.5, 180, 1.6, 0], ["window_basic", 4042, 0.5, 5, 90, 1.4, 0], ["pixel_clock_blue", 4487, 11, 0.5, 180, 2.0, 0],
        ],
    },
    {
        id: "salinha", nome: "Salinha Comum", andar: 3, w: 16, h: 12,
        piso: "111", parede: "201", porta: [0, 11], tipo: "publico",
        furni: [
            ["tv_flat", 6, 1, 2, 0, 1, 1, 2, true], ["army_c15_screen", 10, 0, 2, 0, 0, 1, 2, true], ["exe_rug", 5, 5, 0, 0, 0, 3, 3, false], ["bazaar_c17_ruggreen", 11, 8, 0, 0, 0, 2, 3, false],
            ["soft_sofa_norja", 5, 5, 0, 0, 0, 1, 2, true], ["club_sofa", 8, 5, 0, 0, 0, 1, 2, true], ["soft_sofachair_norja", 4, 5, 2, 0, 0, 1, 1, true], ["table_plasto_round", 6, 8, 0, 0, 0, 2, 2, true],
            ["chair_silo", 5, 9, 2, 0, 0, 1, 1, true], ["chair_silo", 8, 9, 6, 0, 0, 1, 1, true], ["chair_silo", 6, 10, 0, 0, 0, 1, 1, true], ["chair_silo", 7, 7, 4, 0, 0, 1, 1, true],
            ["cine_bigcorn", 6, 8, 0, 0.75, 0, 1, 1, false], ["arcade_cab", 14, 2, 4, 0, 1, 1, 1, true], ["shelves_norja", 1, 1, 2, 0, 0, 1, 1, true], ["uni_gamershelf", 2, 1, 2, 0, 0, 1, 2, true],
            ["console", 6, 3, 2, 0.4, 1, 1, 1, false], ["exe_sofa", 11, 9, 0, 0, 0, 1, 3, true], ["lamp_armas", 1, 8, 2, 0, 0, 1, 1, true], ["plant_yukka", 14, 10, 2, 0, 0, 1, 1, true],
            ["exe_plant", 3, 10, 2, 0, 0, 1, 1, true], ["plant_bonsai", 13, 5, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["uni_poster2", 4566, 4, 0.5, 180, 1.6, 0], ["window_basic", 4042, 0.5, 5, 90, 1.4, 0],
        ],
    },
    {
        id: "saguao", nome: "Saguão do Cinema", andar: 4, w: 22, h: 15,
        piso: "104", parede: "208", porta: [0, 14], tipo: "publico", credito: "remontado da referência Habblet Custom Cinema Reception, sem crédito (HabboShare); saguão ampliado a pedido do dono para caber fantasias, filas e loja",
        furni: [
            ["cine_ticket_booth", 2, 1, 2, 0, 0, 1, 1, true], ["ads_mall_kiosk", 4, 1, 2, 0, 0, 1, 1, true], ["cine_popcorn", 8, 1, 2, 0, 1, 1, 1, true], ["cine_soda", 10, 1, 2, 0, 0, 1, 1, true],
            ["cine_bigcorn", 8, 3, 2, 0, 0, 1, 1, true], ["cine_soda", 10, 3, 2, 0, 0, 1, 1, true], ["cine_vipsign", 13, 1, 2, 0, 0, 1, 1, true], ["exe_drinks_cabinet", 19, 1, 2, 0, 0, 1, 2, true],
            ["hc_crpt", 6, 6, 0, 0, 0, 5, 3, false], ["hc_crpt", 14, 10, 0, 0, 0, 5, 3, false], ["cine_bench_b", 3, 9, 0, 0, 0, 1, 3, true], ["cine_bench_g", 11, 8, 0, 0, 0, 1, 3, true], ["cine_bench", 7, 13, 0, 0, 0, 1, 3, true],
            ["cine_r18_camera", 20, 7, 6, 0, 0, 1, 1, true], ["cine_starchair", 1, 7, 2, 0, 0, 1, 1, true], ["cine_starchair", 20, 10, 6, 0, 0, 1, 1, true], ["cine_starchair", 17, 13, 2, 0, 0, 1, 1, true], ["cine_pillarlight", 1, 4, 2, 0, 0, 1, 2, true],
            ["cine_pillarlight", 20, 4, 6, 0, 0, 1, 2, true], ["plant_yukka", 1, 13, 2, 0, 0, 1, 1, true], ["exe_plant", 20, 13, 2, 0, 0, 1, 1, true],
            ["rope_divider", 1, 5, 0, 0, 0, 1, 2, true], ["rope_divider", 3, 5, 0, 0, 0, 1, 2, true], ["rope_divider", 5, 5, 0, 0, 0, 1, 2, true],
            ["cine_bigcorn", 18, 3, 2, 0, 0, 1, 1, true], ["cine_popcorn", 16, 1, 2, 0, 1, 1, 1, true],
        ],
        wallFurni: [
            ["cine_pstr_0", 4519, 2, 0.5, 180, 1.6, 0], ["cine_pstr_1", 4517, 5, 0.5, 180, 1.6, 0], ["cine_pstr_2", 4522, 12, 0.5, 180, 1.6, 0],
            ["cine_pstr_3", 4520, 15, 0.5, 180, 1.6, 0], ["cine_pstr_4", 4514, 0.5, 4, 90, 1.6, 0], ["cine_pstr_5", 4518, 0.5, 8, 90, 1.6, 0],
            ["cine_light1", 4383, 0.5, 2, 90, 2.2, 1], ["cine_light1", 4383, 7, 0.5, 180, 2.4, 1],
        ],
    },
    {
        id: "cinema", nome: "Cinema da Equipe", andar: 4, w: 20, h: 15,
        piso: "104", parede: "208", porta: [0, 14], tipo: "publico", escuro: true, credito: "remontado da referência Cinema, de CastielHP (HabboShare)",
        furni: [
            ["cine_curtain_red", 6, 0, 0, 0, 1, 8, 1, false], ["cine_screen", 7, 0, 0, 0, 1, 6, 1, true], ["theatre_rug", 9, 2, 0, 0, 0, 1, 1, false],
            ["hc_crpt", 8, 3, 0, 0, 0, 5, 3, false], ["theatre_seat", 5, 5, 0, 0, 0, 1, 1, true], ["theatre_seat", 6, 5, 0, 0, 0, 1, 1, true], ["theatre_seat", 7, 5, 0, 0, 0, 1, 1, true], ["theatre_seat", 8, 5, 0, 0, 0, 1, 1, true], ["theatre_seat", 9, 5, 0, 0, 0, 1, 1, true], ["theatre_seat", 10, 5, 0, 0, 0, 1, 1, true], ["theatre_seat", 11, 5, 0, 0, 0, 1, 1, true], ["theatre_seat", 12, 5, 0, 0, 0, 1, 1, true], ["theatre_seat", 13, 5, 0, 0, 0, 1, 1, true], ["theatre_seat", 14, 5, 0, 0, 0, 1, 1, true], ["theatre_seat", 5, 7, 0, 0, 0, 1, 1, true], ["theatre_seat", 6, 7, 0, 0, 0, 1, 1, true], ["theatre_seat", 7, 7, 0, 0, 0, 1, 1, true], ["theatre_seat", 8, 7, 0, 0, 0, 1, 1, true], ["theatre_seat", 9, 7, 0, 0, 0, 1, 1, true], ["theatre_seat", 10, 7, 0, 0, 0, 1, 1, true], ["theatre_seat", 11, 7, 0, 0, 0, 1, 1, true], ["theatre_seat", 12, 7, 0, 0, 0, 1, 1, true], ["theatre_seat", 13, 7, 0, 0, 0, 1, 1, true], ["theatre_seat", 14, 7, 0, 0, 0, 1, 1, true], ["theatre_seat", 5, 9, 0, 0, 0, 1, 1, true], ["theatre_seat", 6, 9, 0, 0, 0, 1, 1, true], ["theatre_seat", 7, 9, 0, 0, 0, 1, 1, true], ["theatre_seat", 8, 9, 0, 0, 0, 1, 1, true], ["theatre_seat", 9, 9, 0, 0, 0, 1, 1, true], ["theatre_seat", 10, 9, 0, 0, 0, 1, 1, true], ["theatre_seat", 11, 9, 0, 0, 0, 1, 1, true], ["theatre_seat", 12, 9, 0, 0, 0, 1, 1, true], ["theatre_seat", 13, 9, 0, 0, 0, 1, 1, true], ["theatre_seat", 14, 9, 0, 0, 0, 1, 1, true], ["theatre_seat_b", 5, 11, 0, 0, 0, 1, 1, true], ["theatre_seat_b", 6, 11, 0, 0, 0, 1, 1, true], ["theatre_seat_b", 7, 11, 0, 0, 0, 1, 1, true], ["theatre_seat_b", 8, 11, 0, 0, 0, 1, 1, true], ["theatre_seat_b", 9, 11, 0, 0, 0, 1, 1, true], ["theatre_seat_b", 10, 11, 0, 0, 0, 1, 1, true], ["theatre_seat_b", 11, 11, 0, 0, 0, 1, 1, true], ["theatre_seat_b", 12, 11, 0, 0, 0, 1, 1, true], ["theatre_seat_b", 13, 11, 0, 0, 0, 1, 1, true], ["theatre_seat_b", 14, 11, 0, 0, 0, 1, 1, true],
            ["cine_projector", 9, 13, 0, 0, 1, 1, 1, true], ["cine_bench", 3, 13, 0, 0, 0, 1, 3, true], ["cine_starchair", 16, 13, 6, 0, 0, 1, 1, true],
            ["cine_pillarlight", 1, 5, 2, 0, 0, 1, 2, true], ["cine_pillarlight", 18, 5, 6, 0, 0, 1, 2, true], ["cine_pillarlight", 1, 11, 2, 0, 0, 1, 2, true], ["cine_pillarlight", 18, 11, 6, 0, 0, 1, 2, true],
            ["cine_bigcorn", 8, 13, 2, 0, 0, 1, 1, true], ["cine_soda", 11, 13, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["cine_pstr_0", 4519, 2, 0.5, 180, 1.7, 0], ["cine_pstr_1", 4517, 4, 0.5, 180, 1.7, 0], ["cine_pstr_2", 4522, 15, 0.5, 180, 1.7, 0],
            ["cine_pstr_3", 4520, 17, 0.5, 180, 1.7, 0], ["cine_pstr_6", 4513, 0.5, 7, 90, 1.7, 0], ["cine_light1", 4383, 0.5, 4, 90, 2.3, 1],
            ["cine_light1", 4383, 0.5, 11, 90, 2.3, 1],
        ],
    },
    {
        id: "recepcao", nome: "Recepção do Hotel", andar: 1, w: 20, h: 14,
        piso: "106", parede: "206", porta: [0, 13], tipo: "publico", publico: true, credito: "quarto público oficial Recepção, remontado com mobis originais",
        furni: [
            ["carpet_standard", 8, 6, 0, 0, 0, 5, 3, false], ["hc_crpt", 8, 2, 0, 0, 0, 5, 3, false], ["ktchn_countr_1", 6, 2, 2, 0, 0, 1, 1, true], ["ktchn_countr_1", 7, 2, 2, 0, 0, 1, 1, true],
            ["ktchn_countr_1", 8, 2, 2, 0, 0, 1, 1, true], ["ktchn_countr_1", 9, 2, 2, 0, 0, 1, 1, true], ["ktchn_countr_1", 10, 2, 2, 0, 0, 1, 1, true], ["ktchn_countr_1", 11, 2, 2, 0, 0, 1, 1, true],
            ["ktchn_countr_1", 12, 2, 2, 0, 0, 1, 1, true], ["ktchn_countr_1", 13, 2, 2, 0, 0, 1, 1, true], ["computer_flatscreen", 8, 2, 2, 0.9, 1, 1, 1, true], ["computer_flatscreen", 11, 2, 2, 0.9, 1, 1, 1, true],
            ["exe_c15_telephone", 9, 2, 2, 0.9, 0, 1, 1, false], ["chair_norja", 8, 1, 4, 0, 0, 1, 1, true], ["chair_norja", 11, 1, 4, 0, 0, 1, 1, true], ["attic15_clock", 17, 1, 2, 0, 0, 1, 1, true],
            ["exe_elevator", 1, 1, 2, 0, 0, 1, 1, true], ["ads_mall_elevator", 18, 4, 6, 0, 0, 1, 1, true], ["exe_sofa", 4, 9, 0, 0, 0, 1, 3, true], ["soft_sofa_norja", 13, 9, 0, 0, 0, 1, 2, true],
            ["club_sofa", 16, 9, 0, 0, 0, 1, 2, true], ["soft_sofachair_norja", 3, 9, 2, 0, 0, 1, 1, true], ["table_plasto_round", 9, 10, 0, 0, 0, 2, 2, true], ["chair_silo", 8, 11, 2, 0, 0, 1, 1, true],
            ["chair_silo", 11, 11, 6, 0, 0, 1, 1, true], ["chair_silo", 9, 12, 0, 0, 0, 1, 1, true], ["chair_silo", 10, 9, 4, 0, 0, 1, 1, true], ["giftflowers", 9, 10, 0, 0.75, 0, 1, 1, false],
            ["lamp_armas", 2, 6, 2, 0, 0, 1, 1, true], ["lamp_armas", 17, 7, 4, 0, 0, 1, 1, true], ["greek_pillars", 3, 4, 2, 0, 0, 1, 2, true], ["greek_pillars", 16, 4, 2, 0, 0, 1, 2, true],
            ["rope_divider", 6, 5, 0, 0, 0, 1, 2, true], ["rope_divider", 12, 5, 0, 0, 0, 1, 2, true], ["plant_yukka", 1, 12, 2, 0, 0, 1, 1, true], ["bolly_palm", 18, 12, 2, 0, 0, 1, 1, true],
            ["exe_plant", 5, 12, 2, 0, 0, 1, 1, true], ["plant_rose", 15, 6, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["pixel_clock_blue", 4487, 10, 0.5, 180, 2.3, 0], ["attic15_painting", 4596, 4, 0.5, 180, 1.7, 0], ["diamond_painting1", 4549, 15, 0.5, 180, 1.7, 0],
            ["window_double_default", 4032, 0.5, 5, 90, 1.4, 0], ["window_double_default", 4032, 0.5, 10, 90, 1.4, 0],
        ],
    },
    {
        id: "corredor", nome: "Corredor dos Quartos", andar: 3, w: 20, h: 9,
        piso: "102", parede: "206", porta: [0, 8], tipo: "privado",
        furni: [
            ["hc_crpt", 2, 3, 0, 0, 0, 5, 3, false], ["hc_crpt", 8, 3, 0, 0, 0, 5, 3, false], ["hc_crpt", 14, 3, 0, 0, 0, 5, 3, false], ["ktchn_c15_tele", 2, 0, 2, 0, 0, 1, 1, true],
            ["lamp_basic", 3, 1, 2, 0, 0, 1, 1, true], ["ktchn_c15_tele", 5, 0, 2, 0, 0, 1, 1, true], ["lamp_basic", 6, 1, 2, 0, 0, 1, 1, true], ["ktchn_c15_tele", 8, 0, 2, 0, 0, 1, 1, true],
            ["lamp_basic", 9, 1, 2, 0, 0, 1, 1, true], ["ktchn_c15_tele", 11, 0, 2, 0, 0, 1, 1, true], ["lamp_basic", 12, 1, 2, 0, 0, 1, 1, true], ["ktchn_c15_tele", 14, 0, 2, 0, 0, 1, 1, true],
            ["lamp_basic", 15, 1, 2, 0, 0, 1, 1, true], ["ktchn_c15_tele", 17, 0, 2, 0, 0, 1, 1, true], ["lamp_basic", 18, 1, 2, 0, 0, 1, 1, true], ["exe_plant", 1, 6, 2, 0, 0, 1, 1, true],
            ["plant_yukka", 18, 6, 2, 0, 0, 1, 1, true], ["plant_bonsai", 10, 7, 2, 0, 0, 1, 1, true], ["bench_armas", 5, 7, 0, 0, 0, 1, 2, true], ["bench_armas", 14, 7, 0, 0, 0, 1, 2, true],
        ],
        wallFurni: [
            ["pixel_painting_blue", 4494, 3, 0.5, 180, 1.8, 0], ["pixel_painting_red", 4495, 9, 0.5, 180, 1.8, 0], ["pixel_painting_green", 4491, 15, 0.5, 180, 1.8, 0],
            ["window_basic", 4042, 0.5, 4, 90, 1.5, 0], ["pixel_clock_black", 4485, 18, 0.5, 180, 2.1, 0],
        ],
    },
    {
        id: "restaurante", nome: "Restaurante", andar: 1, w: 18, h: 14,
        piso: "101", parede: "209", porta: [0, 13], tipo: "publico",
        furni: [
            ["ktchn_stove", 2, 1, 2, 0, 1, 1, 2, true], ["ktchn_sink", 5, 1, 2, 0, 0, 1, 2, true], ["ktchn15_fridge", 8, 1, 2, 0, 0, 1, 1, true], ["ktchn_countr_2", 10, 1, 2, 0, 0, 1, 2, true],
            ["ktchn_countr_2", 13, 1, 2, 0, 0, 1, 2, true], ["ktchn_gate", 16, 2, 6, 0, 0, 1, 2, true], ["ktchn_plates", 10, 1, 2, 0.9, 0, 1, 1, false], ["ktchn_pots", 4, 1, 2, 0, 0, 1, 2, true],
            ["carpet_armas", 7, 7, 0, 0, 0, 4, 2, false], ["table_plasto_round", 3, 6, 0, 0, 0, 2, 2, true], ["chair_silo", 2, 7, 2, 0, 0, 1, 1, true], ["chair_silo", 5, 7, 6, 0, 0, 1, 1, true],
            ["chair_silo", 3, 8, 0, 0, 0, 1, 1, true], ["chair_silo", 4, 5, 4, 0, 0, 1, 1, true], ["diner_tray_1", 3, 6, 0, 0.75, 0, 1, 1, false], ["table_plasto_round", 8, 6, 0, 0, 0, 2, 2, true],
            ["chair_silo", 7, 7, 2, 0, 0, 1, 1, true], ["chair_silo", 10, 7, 6, 0, 0, 1, 1, true], ["chair_silo", 8, 8, 0, 0, 0, 1, 1, true], ["chair_silo", 9, 5, 4, 0, 0, 1, 1, true],
            ["diner_tray_3", 8, 6, 0, 0.75, 0, 1, 1, false], ["table_plasto_round", 13, 6, 0, 0, 0, 2, 2, true], ["chair_silo", 12, 7, 2, 0, 0, 1, 1, true], ["chair_silo", 15, 7, 6, 0, 0, 1, 1, true],
            ["chair_silo", 13, 8, 0, 0, 0, 1, 1, true], ["chair_silo", 14, 5, 4, 0, 0, 1, 1, true], ["diner_tray_2", 13, 6, 0, 0.75, 0, 1, 1, false], ["table_plasto_round", 5, 10, 0, 0, 0, 2, 2, true],
            ["chair_silo", 4, 11, 2, 0, 0, 1, 1, true], ["chair_silo", 7, 11, 6, 0, 0, 1, 1, true], ["chair_silo", 5, 12, 0, 0, 0, 1, 1, true], ["chair_silo", 6, 9, 4, 0, 0, 1, 1, true],
            ["diner_tray_5", 5, 10, 0, 0.75, 0, 1, 1, false], ["table_plasto_round", 11, 10, 0, 0, 0, 2, 2, true], ["chair_silo", 10, 11, 2, 0, 0, 1, 1, true], ["chair_silo", 13, 11, 6, 0, 0, 1, 1, true],
            ["chair_silo", 11, 12, 0, 0, 0, 1, 1, true], ["chair_silo", 12, 9, 4, 0, 0, 1, 1, true], ["jp_tray1", 11, 10, 0, 0.75, 0, 1, 1, false], ["table_plasto_round", 15, 11, 0, 0, 0, 2, 2, true],
            ["chair_silo", 14, 12, 2, 0, 0, 1, 1, true], ["chair_silo", 17, 12, 6, 0, 0, 1, 1, true], ["chair_silo", 15, 13, 0, 0, 0, 1, 1, true], ["chair_silo", 16, 10, 4, 0, 0, 1, 1, true],
            ["tray_cake", 15, 11, 0, 0.75, 0, 1, 1, false], ["lamp_armas", 1, 11, 2, 0, 0, 1, 1, true], ["plant_yukka", 17, 9, 2, 0, 0, 1, 1, true], ["exe_plant", 1, 4, 2, 0, 0, 1, 1, true],
            ["plant_bonsai", 16, 8, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["ktchn_c15_cupboard", 4630, 6, 0.5, 180, 2.0, 0], ["diner_poster", 4120, 0.5, 5, 90, 1.6, 0], ["window_double_default", 4032, 0.5, 10, 90, 1.4, 0],
        ],
    },
    {
        id: "cafeteria", nome: "Cafeteria", andar: 1, w: 16, h: 12,
        piso: "106", parede: "210", porta: [0, 11], tipo: "publico", publico: true, credito: "quarto público oficial Cafeteria; referência Custom Small Coffee House, de Jonas (HabboShare)",
        furni: [
            ["dessertcafe_c17_counter", 2, 1, 2, 0, 0, 2, 1, true], ["dessertcafe_c17_counter", 4, 1, 2, 0, 0, 2, 1, true], ["dessertcafe_c17_glass", 7, 1, 2, 0, 0, 2, 1, true], ["dessertcafe_c17_shelf", 10, 1, 2, 0, 0, 2, 1, true],
            ["ads_mall_coffeem", 12, 1, 2, 0, 1, 1, 1, true], ["ktchn15_coffeemaker", 3, 1, 2, 0.9, 1, 1, 1, true], ["dessertcafe_c17_donut", 7, 1, 2, 0.9, 0, 1, 1, false], ["dessertcafe_c17_creamrolls", 8, 2, 2, 0.7, 0, 1, 1, false],
            ["calippo", 14, 2, 6, 0, 0, 1, 1, true], ["dessertcafe_c17_rug", 6, 6, 0, 0, 0, 1, 2, false], ["dessertcafe_c17_floor", 10, 8, 0, 0, 0, 2, 2, false], ["dessertcafe_c17_sofa", 3, 7, 0, 0, 0, 1, 2, true],
            ["dessertcafe_c17_armchair", 2, 7, 2, 0, 0, 1, 1, true], ["table_plasto_round", 8, 6, 0, 0, 0, 2, 2, true], ["chair_silo", 7, 7, 2, 0, 0, 1, 1, true], ["chair_silo", 10, 7, 6, 0, 0, 1, 1, true],
            ["chair_silo", 8, 8, 0, 0, 0, 1, 1, true], ["chair_silo", 9, 5, 4, 0, 0, 1, 1, true], ["coffee_cup", 8, 6, 0, 0.75, 0, 1, 1, false], ["table_plasto_round", 12, 8, 0, 0, 0, 2, 2, true],
            ["chair_silo", 11, 9, 2, 0, 0, 1, 1, true], ["chair_silo", 14, 9, 6, 0, 0, 1, 1, true], ["chair_silo", 12, 10, 0, 0, 0, 1, 1, true], ["chair_silo", 13, 7, 4, 0, 0, 1, 1, true],
            ["dessertcafe_c17_mochi", 12, 8, 0, 0.75, 0, 1, 1, false], ["dessertcafe_c17_table", 5, 10, 2, 0, 0, 1, 1, true], ["chair_silo", 5, 11, 0, 0, 0, 1, 1, true], ["dessertcafe_c17_teaplant", 1, 10, 2, 0, 0, 1, 1, true],
            ["plant_yukka", 14, 10, 2, 0, 0, 1, 1, true], ["dessertcafe_c17_vase", 13, 5, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["diner_poster", 4120, 5, 0.5, 180, 1.7, 0], ["window_basic", 4042, 0.5, 5, 90, 1.4, 0], ["pixel_clock_pink", 4483, 13, 0.5, 180, 2.1, 0],
        ],
    },
    {
        id: "piscina", nome: "Piscina", andar: 2, w: 20, h: 15,
        piso: "103", parede: "214", porta: [0, 14], tipo: "publico",
        furni: [
            ["hotel_c18_pool", 6, 3, 0, 0, 1, 4, 3, true], ["hotel_c18_pool", 10, 3, 0, 0, 1, 4, 3, true], ["hotel_c18_pool", 6, 7, 0, 0, 1, 4, 3, true], ["hotel_c18_pool", 10, 7, 0, 0, 1, 4, 3, true],
            ["bw_pool_a3", 5, 5, 2, 0, 0, 1, 1, true], ["bw_shower", 3, 3, 2, 0, 0, 1, 1, true], ["lido_parasol", 2, 7, 2, 0, 0, 1, 1, true], ["js_c16_lounger", 2, 9, 2, 0, 0, 3, 1, true],
            ["js_c16_lounger", 2, 11, 2, 0, 0, 3, 1, true], ["tiki_parasol", 17, 6, 4, 0, 0, 1, 1, true], ["coco_divan", 16, 9, 6, 0, 0, 1, 2, true], ["coco_divan_c3", 16, 12, 6, 0, 0, 1, 2, true],
            ["bling11_towels", 4, 12, 2, 0, 0, 1, 1, true], ["bw_bball", 15, 4, 2, 0, 0, 1, 1, false], ["lido_kiosk", 17, 1, 0, 0, 0, 4, 1, true], ["bling_pool", 8, 13, 0, 0, 1, 1, 3, true],
            ["bolly_palm", 1, 1, 2, 0, 0, 1, 1, true], ["plant_yukka", 18, 13, 2, 0, 0, 1, 1, true], ["plant_big_cactus", 4, 1, 2, 0, 0, 1, 1, true], ["bolly_palm", 15, 13, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["window_double_default", 4032, 0.5, 5, 90, 1.4, 0],
        ],
    },
    {
        id: "academia", nome: "Academia", andar: 2, w: 17, h: 13,
        piso: "102", parede: "215", porta: [0, 12], tipo: "publico",
        furni: [
            ["party_floor", 7, 6, 0, 0, 1, 2, 2, false], ["olympics_c16_treadmill", 2, 2, 2, 0, 1, 1, 1, true], ["olympics_c16_treadmill", 5, 2, 2, 0, 1, 1, 1, true], ["olympics_c16_treadmill", 8, 2, 2, 0, 1, 1, 1, true],
            ["olympics_c16_treadmill", 11, 2, 2, 0, 1, 1, 1, true], ["paris15_bicycle", 13, 2, 2, 0, 0, 2, 1, true], ["paris15_bicycle", 14, 5, 2, 0, 0, 2, 1, true], ["olympics_c16_weightrack", 2, 6, 2, 0, 0, 1, 1, true],
            ["uni_dumbells", 4, 6, 2, 0, 0, 1, 1, true], ["track12_weight", 6, 6, 2, 0, 0, 1, 2, true], ["school_c22_equipment", 10, 6, 2, 0, 0, 2, 1, true], ["olympics_c16_trampoline", 13, 9, 2, 0, 0, 1, 1, true],
            ["bench_armas", 3, 10, 0, 0, 0, 1, 2, true], ["matic_water_dispenser", 15, 10, 4, 0, 0, 1, 1, true], ["uni_wardrobe", 15, 1, 6, 0, 0, 1, 2, true], ["plant_yukka", 1, 11, 2, 0, 0, 1, 1, true],
            ["exe_plant", 8, 11, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["wallmirror", 4007, 4, 0.5, 180, 1.7, 0], ["wallmirror", 4007, 7, 0.5, 180, 1.7, 0], ["wallmirror", 4007, 10, 0.5, 180, 1.7, 0],
            ["window_double_default", 4032, 0.5, 5, 90, 1.4, 0], ["pixel_clock_red", 4481, 14, 0.5, 180, 2.1, 0],
        ],
    },
    {
        id: "loja", nome: "Loja", andar: 1, w: 17, h: 13,
        piso: "110", parede: "204", porta: [0, 12], tipo: "publico",
        furni: [
            ["boutique_counter", 3, 1, 2, 0, 0, 1, 2, true], ["boutique_counter", 6, 1, 2, 0, 0, 1, 2, true], ["boutique_table2", 10, 1, 2, 0, 0, 1, 3, true], ["boutique_cashreg", 10, 1, 2, 0.9, 0, 1, 1, false],
            ["ads_mall_kiosk", 15, 2, 6, 0, 0, 2, 1, true], ["clrack", 2, 5, 0, 0, 0, 1, 3, true], ["clrack", 2, 8, 0, 0, 0, 1, 3, true], ["boutique_mannequin1", 8, 5, 2, 0, 0, 1, 1, true],
            ["runway_manqn_1", 10, 5, 2, 0, 0, 1, 1, true], ["runway_manqn_2", 12, 5, 2, 0, 0, 1, 1, true], ["runway_head", 14, 5, 2, 0, 0, 1, 1, true], ["boutique_clothingpile", 8, 8, 2, 0, 0, 1, 1, true],
            ["shelves_norja", 15, 8, 6, 0, 0, 1, 1, true], ["hc_cab", 15, 11, 6, 0, 0, 2, 1, true], ["carpet_soft", 6, 9, 0, 0, 0, 4, 2, false], ["soft_sofa_norja", 5, 10, 0, 0, 0, 1, 2, true],
            ["lamp_armas", 2, 11, 2, 0, 0, 1, 1, true], ["boutique_plant1", 1, 3, 2, 0, 0, 1, 1, true], ["boutique_plant2", 13, 11, 2, 0, 0, 1, 2, true],
        ],
        wallFurni: [
            ["ads_mirror", 4122, 5, 0.5, 180, 1.7, 0], ["window_double_default", 4032, 0.5, 5, 90, 1.4, 0], ["boutique_lampwall", 4423, 12, 0.5, 180, 2.0, 0],
        ],
    },
    {
        id: "jogos", nome: "Salão de Jogos", andar: 2, w: 18, h: 13,
        piso: "103", parede: "202", porta: [0, 12], tipo: "publico",
        furni: [
            ["arcade_cab", 2, 1, 2, 0, 1, 1, 1, true], ["arcade_cab", 4, 1, 2, 0, 1, 1, 1, true], ["arcade_cab", 6, 1, 2, 0, 1, 1, 1, true], ["arcade_cab", 8, 1, 2, 0, 1, 1, 1, true],
            ["ads_gsArcade_1", 11, 1, 2, 0, 1, 1, 1, true], ["ads_gsArcade_2", 13, 1, 2, 0, 1, 1, 1, true], ["bling11_slot", 15, 1, 2, 0, 1, 1, 1, true], ["bling15_pooltable", 4, 6, 2, 0, 0, 1, 2, true],
            ["bling15_pooltable", 10, 6, 2, 0, 0, 1, 2, true], ["chess_boardtile", 14, 7, 0, 0, 0, 2, 2, false], ["chess_w_king", 14, 7, 2, 0, 0, 1, 1, false], ["chess_b_queen", 15, 8, 2, 0, 0, 1, 1, false],
            ["hc_djset", 2, 10, 2, 0, 1, 1, 3, true], ["exe_sofa", 9, 10, 0, 0, 0, 1, 3, true], ["edicehc", 7, 9, 2, 0, 0, 1, 1, true], ["table_plasto_round", 14, 10, 0, 0, 0, 2, 2, true],
            ["chair_silo", 13, 11, 2, 0, 0, 1, 1, true], ["chair_silo", 16, 11, 6, 0, 0, 1, 1, true], ["chair_silo", 14, 12, 0, 0, 0, 1, 1, true], ["chair_silo", 15, 9, 4, 0, 0, 1, 1, true],
            ["uni_games", 14, 10, 0, 0.75, 0, 1, 1, false], ["plant_yukka", 17, 11, 2, 0, 0, 1, 1, true], ["exe_plant", 1, 5, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["party_led", 4066, 6, 0.5, 180, 1.9, 1], ["uni_poster1", 4563, 0.5, 5, 90, 1.6, 0], ["pixel_clock_red", 4481, 15, 0.5, 180, 2.1, 0],
        ],
    },
    {
        id: "biblioteca", nome: "Biblioteca", andar: 2, w: 18, h: 14,
        piso: "101", parede: "207", porta: [0, 13], tipo: "publico",
        furni: [
            ["hc_bkshlf", 1, 1, 0, 0, 0, 4, 1, true], ["hc_bkshlf", 4, 1, 0, 0, 0, 4, 1, true], ["hc_bkshlf", 7, 1, 0, 0, 0, 4, 1, true], ["hc_bkshlf", 10, 1, 0, 0, 0, 4, 1, true],
            ["hc_bkshlf", 13, 1, 0, 0, 0, 4, 1, true], ["uni_bookshelf", 16, 1, 0, 0, 0, 1, 2, true], ["hc_bkshlf", 17, 5, 0, 0, 0, 4, 1, true], ["shelves_armas", 1, 6, 6, 0, 0, 1, 2, true],
            ["carpet_standard", 7, 7, 0, 0, 0, 5, 3, false], ["table_norja_med", 4, 6, 2, 0, 0, 2, 2, true], ["chair_norja", 4, 8, 0, 0, 0, 1, 1, true], ["chair_norja", 5, 5, 4, 0, 0, 1, 1, true],
            ["books_1", 4, 6, 2, 0.8, 0, 1, 1, false], ["lamp_armas", 5, 6, 2, 0.8, 0, 1, 1, false], ["table_norja_med", 9, 6, 2, 0, 0, 2, 2, true], ["chair_norja", 9, 8, 0, 0, 0, 1, 1, true],
            ["chair_norja", 10, 5, 4, 0, 0, 1, 1, true], ["books_1", 9, 6, 2, 0.8, 0, 1, 1, false], ["lamp_armas", 10, 6, 2, 0.8, 0, 1, 1, false], ["table_norja_med", 13, 9, 2, 0, 0, 2, 2, true],
            ["chair_norja", 13, 11, 0, 0, 0, 1, 1, true], ["chair_norja", 14, 8, 4, 0, 0, 1, 1, true], ["books_1", 13, 9, 2, 0.8, 0, 1, 1, false], ["lamp_armas", 14, 9, 2, 0.8, 0, 1, 1, false],
            ["soft_sofachair_norja", 3, 11, 2, 0, 0, 1, 1, true], ["soft_sofachair_norja", 15, 11, 6, 0, 0, 1, 1, true], ["club_sofa", 8, 11, 0, 0, 0, 1, 2, true], ["bookpile", 6, 11, 2, 0, 0, 1, 1, true],
            ["plant_yukka", 1, 12, 2, 0, 0, 1, 1, true], ["exe_plant", 16, 12, 2, 0, 0, 1, 1, true], ["plant_bonsai", 12, 4, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["attic15_painting", 4596, 0.5, 5, 90, 1.6, 0], ["pixel_clock_black", 4485, 15, 0.5, 180, 2.2, 0], ["window_double_default", 4032, 0.5, 10, 90, 1.4, 0],
        ],
    },
    {
        id: "parque", nome: "Parque", andar: 2, w: 20, h: 15,
        piso: "108", parede: "214", porta: [0, 14], tipo: "publico", publico: true, credito: "quarto público oficial Parque; referências de AbdielPixel e Oosoopolaroficial (HabboShare)",
        furni: [
            ["african_fence", 1, 0, 2, 0, 0, 1, 2, true], ["african_fence", 3, 0, 2, 0, 0, 1, 2, true], ["african_fence", 5, 0, 2, 0, 0, 1, 2, true], ["african_fence", 7, 0, 2, 0, 0, 1, 2, true],
            ["african_fence", 9, 0, 2, 0, 0, 1, 2, true], ["african_fence", 11, 0, 2, 0, 0, 1, 2, true], ["african_fence", 13, 0, 2, 0, 0, 1, 2, true], ["african_fence", 15, 0, 2, 0, 0, 1, 2, true],
            ["african_fence", 17, 0, 2, 0, 0, 1, 2, true], ["anc_talltree", 2, 2, 2, 0, 0, 2, 2, true], ["anc_comfy_tree", 16, 2, 2, 0, 0, 1, 1, true], ["hotel_c18_tree", 9, 2, 2, 0, 0, 1, 1, true],
            ["hotel_c18_cypress", 5, 2, 2, 0, 0, 1, 1, true], ["hotel_c18_cypress", 13, 2, 2, 0, 0, 1, 1, true], ["bolly_fountain", 8, 6, 2, 0, 1, 2, 2, true], ["plant_rose", 4, 5, 2, 0, 0, 1, 1, true],
            ["plant_sunflower", 14, 5, 2, 0, 0, 1, 1, true], ["garden_flo1", 3, 11, 2, 0, 0, 1, 1, true], ["garden_flo2", 16, 11, 2, 0, 0, 1, 1, true], ["garden_flo3", 7, 12, 2, 0, 0, 1, 1, true],
            ["plant_big_cactus", 12, 12, 2, 0, 0, 1, 1, true], ["urban_bench", 5, 8, 0, 0, 0, 1, 2, true], ["urban_bench_plain", 12, 8, 0, 0, 0, 1, 2, true], ["bench_armas", 8, 11, 0, 0, 0, 1, 2, true],
            ["table_plasto_round", 15, 9, 0, 0, 0, 2, 2, true], ["chair_silo", 14, 10, 2, 0, 0, 1, 1, true], ["chair_silo", 17, 10, 6, 0, 0, 1, 1, true], ["chair_silo", 15, 11, 0, 0, 0, 1, 1, true],
            ["chair_silo", 16, 8, 4, 0, 0, 1, 1, true], ["pizza", 15, 9, 0, 0.75, 0, 1, 1, false], ["statue", 2, 8, 2, 0, 0, 1, 1, true], ["svnr_de", 17, 8, 2, 0, 0, 1, 1, true],
            ["hc_lmpst", 1, 13, 2, 0, 0, 1, 1, true], ["hc_lmpst", 18, 13, 4, 0, 0, 1, 1, true], ["env_grass", 5, 10, 0, 0, 0, 2, 2, false], ["env_grass", 12, 10, 0, 0, 0, 2, 2, false],
            ["rare_daffodil_rug", 8, 9, 0, 0, 0, 2, 2, false],
        ],
        wallFurni: [
        ],
    },
    {
        id: "praia", nome: "Praia", andar: 2, w: 20, h: 14,
        piso: "107", parede: "214", porta: [0, 13], tipo: "publico",
        furni: [
            ["sandrug", 3, 3, 0, 0, 0, 2, 2, false], ["sandrug", 8, 3, 0, 0, 0, 2, 2, false], ["sandrug", 13, 3, 0, 0, 0, 2, 2, false], ["sandrug", 5, 8, 0, 0, 0, 2, 2, false],
            ["sandrug", 11, 8, 0, 0, 0, 2, 2, false], ["xmas14_beachhut", 2, 1, 2, 0, 0, 2, 2, true], ["xmas14_hammock", 7, 2, 2, 0, 0, 3, 1, true], ["xmas14_recliner", 12, 2, 2, 0, 0, 3, 1, true],
            ["tiki_parasol", 5, 6, 2, 0, 0, 1, 1, true], ["js_c16_lounger", 5, 8, 0, 0, 0, 3, 1, true], ["js_c16_lounger", 7, 8, 0, 0, 0, 3, 1, true], ["lido_parasol", 14, 6, 4, 0, 0, 1, 1, true],
            ["coco_divan", 14, 9, 6, 0, 0, 1, 2, true], ["bling11_towels", 11, 10, 2, 0, 0, 1, 1, true], ["bw_bball", 10, 6, 2, 0, 0, 1, 1, false], ["s12_bonfire", 16, 10, 4, 0, 0, 2, 2, true],
            ["bolly_palm", 1, 10, 2, 0, 0, 1, 1, true], ["bolly_palm", 18, 3, 2, 0, 0, 1, 1, true], ["plant_big_cactus", 18, 12, 2, 0, 0, 1, 1, true], ["plant_pineapple", 10, 12, 2, 0, 0, 1, 1, true],
            ["hotel_c18_pool", 15, 1, 0, 0, 1, 4, 3, true],
        ],
        wallFurni: [
        ],
    },
    {
        id: "festa", nome: "Salão de Festas", andar: 4, w: 19, h: 14,
        piso: "104", parede: "202", porta: [0, 13], tipo: "publico", escuro: true, credito: "remontado da referência BSS Hotel Disco, sem crédito (HabboShare)",
        furni: [
            ["party_floor", 6, 5, 0, 0, 1, 2, 2, false], ["party_floor", 8, 5, 0, 0, 1, 2, 2, false], ["party_floor", 10, 5, 0, 0, 1, 2, 2, false], ["party_floor", 6, 7, 0, 0, 1, 2, 2, false],
            ["party_floor", 8, 7, 0, 0, 1, 2, 2, false], ["party_floor", 10, 7, 0, 0, 1, 2, 2, false], ["party_floor", 6, 9, 0, 0, 1, 2, 2, false], ["party_floor", 8, 9, 0, 0, 1, 2, 2, false],
            ["party_floor", 10, 9, 0, 0, 1, 2, 2, false], ["party_djset", 8, 1, 2, 0, 1, 3, 1, true], ["party_ball", 8, 3, 2, 1.8, 1, 1, 1, false], ["party_discol", 5, 2, 2, 0, 1, 1, 1, true],
            ["party_discol", 12, 2, 2, 0, 1, 1, 1, true], ["spotlight", 3, 2, 2, 0, 1, 1, 1, true], ["spotlight", 14, 2, 6, 0, 1, 1, 1, true], ["bardesk_polyfon", 15, 5, 6, 0, 0, 1, 2, true],
            ["bar_chair_armas", 14, 5, 2, 0, 0, 1, 1, true], ["bar_chair_armas", 14, 7, 2, 0, 0, 1, 1, true], ["exe_drinks_cabinet", 16, 2, 6, 0, 0, 1, 2, true], ["party_tray", 15, 8, 6, 0, 0, 1, 1, true],
            ["exe_sofa", 2, 10, 0, 0, 0, 1, 3, true], ["club_sofa", 13, 11, 0, 0, 0, 1, 2, true], ["party_chair", 5, 11, 0, 0, 0, 1, 1, true], ["party_chair", 11, 11, 0, 0, 0, 1, 1, true],
            ["table_plasto_round", 3, 6, 0, 0, 0, 2, 2, true], ["chair_silo", 2, 7, 2, 0, 0, 1, 1, true], ["chair_silo", 5, 7, 6, 0, 0, 1, 1, true], ["chair_silo", 3, 8, 0, 0, 0, 1, 1, true],
            ["chair_silo", 4, 5, 4, 0, 0, 1, 1, true], ["tray_cake", 3, 6, 0, 0.75, 0, 1, 1, false], ["plant_yukka", 1, 12, 2, 0, 0, 1, 1, true], ["exe_plant", 17, 12, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["party_led", 4066, 5, 0.5, 180, 1.9, 1], ["party_led", 4066, 12, 0.5, 180, 1.9, 1], ["party_lights", 4310, 0.5, 6, 90, 2.0, 1],
        ],
    },
    {
        id: "teatro", nome: "Teatro", andar: 4, w: 19, h: 15,
        piso: "104", parede: "208", porta: [0, 14], tipo: "publico", escuro: true, publico: true, credito: "quarto público oficial Teatro, remontado com mobis originais",
        furni: [
            ["cine_curtain", 2, 0, 0, 0, 0, 1, 8, true], ["cine_curtain", 10, 0, 0, 0, 0, 1, 8, true], ["party_block2", 7, 2, 0, 0, 0, 2, 2, true], ["party_block2", 9, 2, 0, 0, 0, 2, 2, true],
            ["party_block2", 11, 2, 0, 0, 0, 2, 2, true], ["party_mic", 9, 3, 2, 0.6, 0, 1, 1, false], ["spotlight", 3, 3, 2, 0, 1, 1, 1, true], ["spotlight", 15, 3, 6, 0, 1, 1, 1, true],
            ["hc_crpt", 8, 6, 0, 0, 0, 5, 3, false], ["theatre_seat", 4, 7, 0, 0, 0, 1, 1, true], ["theatre_seat", 5, 7, 0, 0, 0, 1, 1, true], ["theatre_seat", 6, 7, 0, 0, 0, 1, 1, true],
            ["theatre_seat", 7, 7, 0, 0, 0, 1, 1, true], ["theatre_seat", 11, 7, 0, 0, 0, 1, 1, true], ["theatre_seat", 12, 7, 0, 0, 0, 1, 1, true], ["theatre_seat", 13, 7, 0, 0, 0, 1, 1, true],
            ["theatre_seat", 14, 7, 0, 0, 0, 1, 1, true], ["theatre_seat", 4, 9, 0, 0, 0, 1, 1, true], ["theatre_seat", 5, 9, 0, 0, 0, 1, 1, true], ["theatre_seat", 6, 9, 0, 0, 0, 1, 1, true],
            ["theatre_seat", 7, 9, 0, 0, 0, 1, 1, true], ["theatre_seat", 11, 9, 0, 0, 0, 1, 1, true], ["theatre_seat", 12, 9, 0, 0, 0, 1, 1, true], ["theatre_seat", 13, 9, 0, 0, 0, 1, 1, true],
            ["theatre_seat", 14, 9, 0, 0, 0, 1, 1, true], ["theatre_seat_b", 4, 11, 0, 0, 0, 1, 1, true], ["theatre_seat_b", 5, 11, 0, 0, 0, 1, 1, true], ["theatre_seat_b", 6, 11, 0, 0, 0, 1, 1, true],
            ["theatre_seat_b", 7, 11, 0, 0, 0, 1, 1, true], ["theatre_seat_b", 11, 11, 0, 0, 0, 1, 1, true], ["theatre_seat_b", 12, 11, 0, 0, 0, 1, 1, true], ["theatre_seat_b", 13, 11, 0, 0, 0, 1, 1, true],
            ["theatre_seat_b", 14, 11, 0, 0, 0, 1, 1, true], ["cine_bench", 8, 13, 0, 0, 0, 1, 3, true], ["cine_pillarlight", 1, 7, 2, 0, 0, 1, 2, true], ["cine_pillarlight", 17, 7, 6, 0, 0, 1, 2, true],
            ["cine_r18_camera", 16, 12, 6, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["hs_applause", 4467, 9, 0.5, 180, 2.2, 1], ["cine_pstr_3", 4520, 0.5, 6, 90, 1.7, 0], ["cine_light2", 4382, 0.5, 10, 90, 2.2, 1],
            ["cine_light2", 4382, 16, 0.5, 180, 2.2, 1],
        ],
    },
    {
        id: "clubehc", nome: "Clube HC", andar: 4, w: 18, h: 13,
        piso: "104", parede: "208", porta: [0, 12], tipo: "publico", publico: true, credito: "quarto público oficial Clube HC, remontado com mobis originais",
        furni: [
            ["hc_crpt", 6, 5, 0, 0, 0, 5, 3, false], ["carpet_standard", 12, 8, 0, 0, 0, 5, 3, false], ["hc_frplc", 8, 1, 2, 0, 0, 3, 1, true], ["hcc_sofa", 6, 5, 0, 0, 0, 1, 2, true],
            ["hcc_sofa", 10, 5, 0, 0, 0, 1, 2, true], ["hcc_sofachair", 5, 5, 2, 0, 0, 1, 1, true], ["hcc_sofachair", 13, 5, 6, 0, 0, 1, 1, true], ["hcc_chair", 8, 8, 0, 0, 0, 1, 1, true],
            ["hcc_table", 8, 7, 2, 0, 0, 2, 1, true], ["hc_tv", 14, 1, 2, 0, 1, 1, 2, true], ["hcc_minibar", 16, 4, 6, 0, 0, 1, 1, true], ["hc_trll", 15, 7, 6, 0, 0, 2, 1, true],
            ["hcc_shelf", 1, 1, 2, 0, 0, 2, 1, true], ["hc_bkshlf", 17, 8, 0, 0, 0, 4, 1, true], ["hc_djset", 2, 10, 2, 0, 1, 1, 3, true], ["lamp_armas", 3, 7, 2, 0, 0, 1, 1, true],
            ["plant_yukka", 1, 12, 2, 0, 0, 1, 1, true], ["exe_plant", 16, 12, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["attic15_painting", 4596, 4, 0.5, 180, 1.7, 0], ["diamond_painting1", 4549, 13, 0.5, 180, 1.7, 0], ["pixel_clock_black", 4485, 0.5, 5, 90, 2.0, 0],
        ],
    },
    {
        id: "delegacia", nome: "Delegacia", andar: 1, w: 17, h: 13,
        piso: "102", parede: "201", porta: [0, 12], tipo: "publico", credito: "ambiente temático da comunidade (delegacia), remontado com mobis originais",
        furni: [
            ["ktchn_countr_1", 5, 2, 2, 0, 0, 1, 1, true], ["ktchn_countr_1", 6, 2, 2, 0, 0, 1, 1, true], ["ktchn_countr_1", 7, 2, 2, 0, 0, 1, 1, true], ["ktchn_countr_1", 8, 2, 2, 0, 0, 1, 1, true],
            ["ktchn_countr_1", 9, 2, 2, 0, 0, 1, 1, true], ["ktchn_countr_1", 10, 2, 2, 0, 0, 1, 1, true], ["ktchn_countr_1", 11, 2, 2, 0, 0, 1, 1, true], ["ktchn_countr_1", 12, 2, 2, 0, 0, 1, 1, true],
            ["computer_flatscreen", 7, 2, 2, 0.9, 1, 1, 1, true], ["computer_flatscreen", 10, 2, 2, 0.9, 1, 1, 1, true], ["chair_norja", 7, 1, 4, 0, 0, 1, 1, true], ["chair_norja", 10, 1, 4, 0, 0, 1, 1, true],
            ["prison_dvdr1", 14, 2, 2, 0, 0, 1, 1, true], ["prison_dvdr1", 15, 2, 2, 0, 0, 1, 1, true], ["prison_gate", 16, 2, 2, 0, 0, 1, 1, true], ["prison_dvdr2", 14, 5, 0, 0, 0, 1, 2, true],
            ["det_divider", 3, 6, 0, 0, 0, 1, 2, true], ["det_body", 7, 8, 0, 0, 0, 3, 2, false], ["exe_seccam", 1, 1, 2, 0, 0, 1, 1, true], ["shelves_norja", 1, 4, 2, 0, 0, 1, 1, true],
            ["hc_cab", 1, 8, 2, 0, 0, 2, 1, true], ["table_plasto_round", 5, 10, 0, 0, 0, 2, 2, true], ["chair_silo", 4, 11, 2, 0, 0, 1, 1, true], ["chair_silo", 7, 11, 6, 0, 0, 1, 1, true],
            ["chair_silo", 5, 12, 0, 0, 0, 1, 1, true], ["chair_silo", 6, 9, 4, 0, 0, 1, 1, true], ["antique_c21_books", 5, 10, 0, 0.75, 0, 1, 1, false], ["bench_armas", 11, 10, 0, 0, 0, 1, 2, true],
            ["plant_yukka", 16, 11, 2, 0, 0, 1, 1, true], ["exe_plant", 3, 11, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["exe_sensor", 4356, 5, 0.5, 180, 2.2, 0], ["det_bhole", 4056, 0.5, 5, 90, 1.8, 0], ["pixel_clock_black", 4485, 12, 0.5, 180, 2.1, 0],
            ["window_basic", 4042, 0.5, 9, 90, 1.5, 0],
        ],
    },
    {
        id: "shopping", nome: "Shopping", andar: 1, w: 19, h: 14,
        piso: "110", parede: "206", porta: [0, 13], tipo: "publico", credito: "ambiente temático da comunidade (shopping), remontado com mobis originais",
        furni: [
            ["carpet_standard", 7, 6, 0, 0, 0, 5, 3, false], ["hc_crpt", 7, 2, 0, 0, 0, 5, 3, false], ["ads_mall_kiosk", 3, 3, 2, 0, 0, 2, 1, true], ["ads_mall_kiosk", 15, 3, 6, 0, 0, 2, 1, true],
            ["ads_mall_coffeem", 9, 1, 2, 0, 1, 1, 1, true], ["boutique_counter", 2, 7, 6, 0, 0, 1, 2, true], ["boutique_counter", 16, 7, 6, 0, 0, 1, 2, true], ["clrack", 2, 10, 0, 0, 0, 1, 3, true],
            ["clrack", 15, 10, 0, 0, 0, 1, 3, true], ["boutique_mannequin1", 6, 4, 2, 0, 0, 1, 1, true], ["runway_manqn_2", 12, 4, 2, 0, 0, 1, 1, true], ["bolly_fountain", 8, 8, 2, 0, 1, 2, 2, true],
            ["bench_armas", 5, 11, 0, 0, 0, 1, 2, true], ["bench_armas", 12, 11, 0, 0, 0, 1, 2, true], ["ads_mall_elevator", 17, 1, 6, 0, 0, 1, 1, true], ["exe_elevator", 1, 1, 2, 0, 0, 1, 1, true],
            ["boutique_plant2", 1, 12, 2, 0, 0, 1, 2, true], ["boutique_plant2", 17, 12, 2, 0, 0, 1, 2, true], ["plant_yukka", 5, 1, 2, 0, 0, 1, 1, true], ["plant_yukka", 13, 1, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["window_double_default", 4032, 0.5, 5, 90, 1.4, 0], ["window_double_default", 4032, 5, 0.5, 180, 1.4, 0], ["pixel_clock_blue", 4487, 14, 0.5, 180, 2.1, 0],
        ],
    },
    {
        id: "hospital", nome: "Hospital", andar: 2, w: 17, h: 13,
        piso: "110", parede: "214", porta: [0, 12], tipo: "publico", credito: "ambiente temático da comunidade (hospital), remontado com mobis originais",
        furni: [
            ["hosptl_bed", 2, 2, 6, 0, 0, 3, 1, true], ["hosptl_bed", 2, 6, 6, 0, 0, 3, 1, true], ["hosptl_curtain", 6, 2, 6, 0, 0, 1, 3, true], ["hosptl_curtain", 6, 6, 6, 0, 0, 1, 3, true],
            ["hosptl_cab2", 10, 1, 2, 0, 0, 1, 2, true], ["hosptl_cab1", 13, 1, 2, 0, 0, 1, 1, true], ["hosptl_defibs", 14, 3, 6, 0, 0, 1, 1, true], ["hosptl_light", 5, 1, 2, 0, 1, 1, 1, true],
            ["hosptl_skele", 15, 6, 6, 0, 0, 1, 1, true], ["fball_scales", 13, 6, 6, 0, 0, 1, 1, true], ["hosptl_seat", 9, 9, 0, 0, 0, 1, 2, true], ["hosptl_seat", 12, 9, 0, 0, 0, 1, 2, true],
            ["table_plasto_round", 5, 10, 0, 0, 0, 2, 2, true], ["chair_silo", 4, 11, 2, 0, 0, 1, 1, true], ["chair_silo", 7, 11, 6, 0, 0, 1, 1, true], ["chair_silo", 5, 12, 0, 0, 0, 1, 1, true],
            ["chair_silo", 6, 9, 4, 0, 0, 1, 1, true], ["coffee_cup", 5, 10, 0, 0.75, 0, 1, 1, false], ["matic_water_dispenser", 15, 10, 4, 0, 0, 1, 1, true], ["plant_yukka", 1, 11, 2, 0, 0, 1, 1, true],
            ["exe_plant", 8, 11, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["hosptl_xray", 4339, 8, 0.5, 180, 1.7, 0], ["window_double_default", 4032, 0.5, 5, 90, 1.4, 0], ["pixel_clock_blue", 4487, 14, 0.5, 180, 2.1, 0],
        ],
    },
    {
        id: "escola", nome: "Escola", andar: 2, w: 18, h: 13,
        piso: "101", parede: "213", porta: [0, 12], tipo: "publico", credito: "ambiente temático da comunidade (escola), remontado com mobis originais",
        furni: [
            ["school_console", 8, 1, 2, 0, 0, 1, 1, true], ["chair_norja", 8, 2, 4, 0, 0, 1, 1, true], ["school_console_b", 3, 5, 2, 0, 0, 1, 1, true], ["school_chair", 3, 6, 0, 0, 0, 1, 1, true],
            ["school_console_b", 3, 8, 2, 0, 0, 1, 1, true], ["school_chair", 3, 9, 0, 0, 0, 1, 1, true], ["school_console_g", 6, 5, 2, 0, 0, 1, 1, true], ["school_chair", 6, 6, 0, 0, 0, 1, 1, true],
            ["school_console_g", 6, 8, 2, 0, 0, 1, 1, true], ["school_chair", 6, 9, 0, 0, 0, 1, 1, true], ["school_console_b", 9, 5, 2, 0, 0, 1, 1, true], ["school_chair", 9, 6, 0, 0, 0, 1, 1, true],
            ["school_console_b", 9, 8, 2, 0, 0, 1, 1, true], ["school_chair", 9, 9, 0, 0, 0, 1, 1, true], ["school_console_g", 12, 5, 2, 0, 0, 1, 1, true], ["school_chair", 12, 6, 0, 0, 0, 1, 1, true],
            ["school_console_g", 12, 8, 2, 0, 0, 1, 1, true], ["school_chair", 12, 9, 0, 0, 0, 1, 1, true], ["school_locker_r_notele", 1, 1, 2, 0, 0, 1, 1, true], ["school_locker_b_notele", 2, 1, 2, 0, 0, 1, 1, true],
            ["school_locker_g_notele", 15, 1, 2, 0, 0, 1, 1, true], ["school_stuff_01", 8, 1, 2, 0.8, 0, 1, 1, false], ["school_stuff_02", 12, 1, 2, 0.8, 0, 1, 1, false], ["shelves_norja", 16, 4, 6, 0, 0, 1, 1, true],
            ["school_fountain", 16, 8, 6, 0, 0, 1, 1, true], ["school_coatrack_b", 1, 6, 6, 0, 0, 1, 2, true], ["school_floor", 7, 10, 0, 0, 0, 2, 2, false], ["plant_yukka", 1, 11, 2, 0, 0, 1, 1, true],
            ["exe_plant", 16, 11, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["school_chalkboard", 4418, 8, 0.5, 180, 1.7, 0], ["school_chalkboard2", 4512, 11, 0.5, 180, 1.7, 0], ["window_double_default", 4032, 0.5, 5, 90, 1.4, 0],
            ["pixel_clock_red", 4481, 15, 0.5, 180, 2.1, 0],
        ],
    },
    {
        id: "rua", nome: "Rua da Cidade", andar: 1, w: 20, h: 13,
        piso: "102", parede: "214", porta: [0, 12], tipo: "publico", credito: "cidade interligada no espírito dos pacotes Roleplay (RaGEZONE), remontada com mobis originais; pack .sql não importado (fonte atrás de login/pack gigante)",
        furni: [
            ["bump_road", 2, 6, 0, 0, 0, 2, 2, false], ["bump_road", 4, 6, 0, 0, 0, 2, 2, false], ["bump_road", 6, 6, 0, 0, 0, 2, 2, false], ["bump_road", 8, 6, 0, 0, 0, 2, 2, false],
            ["bump_road", 10, 6, 0, 0, 0, 2, 2, false], ["bump_road", 12, 6, 0, 0, 0, 2, 2, false], ["bump_road", 14, 6, 0, 0, 0, 2, 2, false], ["bump_road", 16, 6, 0, 0, 0, 2, 2, false],
            ["bump_lights", 3, 4, 2, 0, 0, 1, 1, true], ["bump_signs", 16, 4, 4, 0, 0, 1, 1, true], ["urban_blocker", 9, 9, 2, 0, 0, 1, 1, true], ["hc_lmpst", 1, 4, 2, 0, 0, 1, 1, true],
            ["hc_lmpst", 18, 4, 4, 0, 0, 1, 1, true], ["urban_lamp", 6, 10, 2, 0, 0, 1, 1, true], ["urban_lamp", 13, 10, 4, 0, 0, 1, 1, true], ["anc_comfy_tree", 2, 2, 2, 0, 0, 1, 1, true],
            ["hotel_c18_tree", 17, 2, 2, 0, 0, 1, 1, true], ["plant_fruittree", 9, 2, 2, 0, 0, 1, 1, true], ["urban_bench", 5, 3, 0, 0, 0, 1, 2, true], ["urban_bench_plain", 13, 3, 0, 0, 0, 1, 2, true],
            ["ads_mall_kiosk", 16, 9, 6, 0, 0, 2, 1, true], ["school_bus", 2, 9, 2, 0, 0, 4, 2, true], ["plant_rose", 6, 2, 2, 0, 0, 1, 1, true], ["plant_sunflower", 12, 2, 2, 0, 0, 1, 1, true],
            ["plant_yukka", 18, 11, 2, 0, 0, 1, 1, true], ["african_fence", 1, 0, 2, 0, 0, 1, 2, true], ["african_fence", 3, 0, 2, 0, 0, 1, 2, true], ["african_fence", 5, 0, 2, 0, 0, 1, 2, true],
            ["african_fence", 7, 0, 2, 0, 0, 1, 2, true], ["african_fence", 9, 0, 2, 0, 0, 1, 2, true], ["african_fence", 11, 0, 2, 0, 0, 1, 2, true], ["african_fence", 13, 0, 2, 0, 0, 1, 2, true],
            ["african_fence", 15, 0, 2, 0, 0, 1, 2, true], ["african_fence", 17, 0, 2, 0, 0, 1, 2, true],
        ],
        wallFurni: [
        ],
    },
    {
        id: "banco", nome: "Banco", andar: 1, w: 16, h: 12,
        piso: "110", parede: "201", porta: [0, 11], tipo: "publico", credito: "ambiente temático da cidade (banco), remontado com mobis originais",
        furni: [
            ["ktchn_countr_1", 4, 2, 2, 0, 0, 1, 1, true], ["ktchn_countr_1", 5, 2, 2, 0, 0, 1, 1, true], ["ktchn_countr_1", 6, 2, 2, 0, 0, 1, 1, true], ["ktchn_countr_1", 7, 2, 2, 0, 0, 1, 1, true],
            ["ktchn_countr_1", 8, 2, 2, 0, 0, 1, 1, true], ["ktchn_countr_1", 9, 2, 2, 0, 0, 1, 1, true], ["ktchn_countr_1", 10, 2, 2, 0, 0, 1, 1, true], ["ktchn_countr_1", 11, 2, 2, 0, 0, 1, 1, true],
            ["boutique_cashreg", 6, 2, 2, 0.9, 0, 1, 1, false], ["computer_flatscreen", 9, 2, 2, 0.9, 1, 1, 1, true], ["chair_norja", 6, 1, 4, 0, 0, 1, 1, true], ["chair_norja", 9, 1, 4, 0, 0, 1, 1, true],
            ["jetset_vault_door", 13, 1, 2, 0, 0, 1, 2, true], ["jetset_vault_wall", 13, 4, 6, 0, 0, 1, 2, true], ["safe_silo", 2, 1, 2, 0, 0, 1, 1, true], ["CF_50_goldbar", 2, 4, 2, 0, 0, 1, 1, true],
            ["CF_20_moneybag", 2, 6, 2, 0, 0, 1, 1, true], ["jetset_moneypatch", 7, 5, 0, 0, 0, 2, 2, false], ["hc_crpt", 6, 7, 0, 0, 0, 5, 3, false], ["rope_divider", 5, 5, 0, 0, 0, 1, 2, true],
            ["rope_divider", 9, 5, 0, 0, 0, 1, 2, true], ["bench_armas", 5, 10, 0, 0, 0, 1, 2, true], ["bench_armas", 10, 10, 0, 0, 0, 1, 2, true], ["plant_yukka", 14, 10, 2, 0, 0, 1, 1, true],
            ["exe_plant", 1, 10, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["pixel_clock_black", 4485, 8, 0.5, 180, 2.2, 0], ["exe_sensor", 4356, 0.5, 4, 90, 2.2, 0], ["window_double_default", 4032, 0.5, 8, 90, 1.4, 0],
        ],
    },
    {
        id: "baile", nome: "Salão de Baile", andar: 4, w: 19, h: 14,
        piso: "101", parede: "206", porta: [0, 13], tipo: "publico", publico: true, credito: "sala pública clássica 2005-2009 (Salão de Baile), remontada com mobis originais",
        furni: [
            ["carpet_standard", 7, 6, 0, 0, 0, 5, 3, false], ["hc_crpt", 7, 2, 0, 0, 0, 5, 3, false], ["hc_djset", 8, 1, 2, 0, 1, 1, 3, true], ["party_ball", 8, 4, 2, 1.8, 1, 1, 1, false],
            ["greek_pillars", 3, 3, 2, 0, 0, 1, 2, true], ["greek_pillars", 15, 3, 2, 0, 0, 1, 2, true], ["greek_pillars", 3, 10, 2, 0, 0, 1, 2, true], ["greek_pillars", 15, 10, 2, 0, 0, 1, 2, true],
            ["hcc_sofa", 4, 7, 6, 0, 0, 1, 2, true], ["hcc_sofa", 14, 7, 6, 0, 0, 1, 2, true], ["hcc_sofachair", 6, 11, 0, 0, 0, 1, 1, true], ["hcc_sofachair", 12, 11, 0, 0, 0, 1, 1, true],
            ["table_plasto_round", 3, 5, 0, 0, 0, 2, 2, true], ["chair_silo", 2, 6, 2, 0, 0, 1, 1, true], ["chair_silo", 5, 6, 6, 0, 0, 1, 1, true], ["chair_silo", 3, 7, 0, 0, 0, 1, 1, true],
            ["chair_silo", 4, 4, 4, 0, 0, 1, 1, true], ["giftflowers", 3, 5, 0, 0.75, 0, 1, 1, false], ["table_plasto_round", 15, 5, 0, 0, 0, 2, 2, true], ["chair_silo", 14, 6, 2, 0, 0, 1, 1, true],
            ["chair_silo", 17, 6, 6, 0, 0, 1, 1, true], ["chair_silo", 15, 7, 0, 0, 0, 1, 1, true], ["chair_silo", 16, 4, 4, 0, 0, 1, 1, true], ["tray_cake", 15, 5, 0, 0.75, 0, 1, 1, false],
            ["attic15_clock", 17, 1, 2, 0, 0, 1, 1, true], ["plant_yukka", 1, 12, 2, 0, 0, 1, 1, true], ["exe_plant", 17, 12, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["attic15_painting", 4596, 5, 0.5, 180, 1.7, 0], ["diamond_painting1", 4549, 13, 0.5, 180, 1.7, 0], ["window_double_default", 4032, 0.5, 6, 90, 1.4, 0],
        ],
    },
    {
        id: "bar", nome: "Bar", andar: 4, w: 16, h: 12,
        piso: "101", parede: "207", porta: [0, 11], tipo: "publico", escuro: true, credito: "sala pública clássica 2005-2009 (Bar), remontada com mobis originais",
        furni: [
            ["bardesk_polyfon", 3, 1, 2, 0, 0, 1, 2, true], ["bardesk_polyfon", 6, 1, 2, 0, 0, 1, 2, true], ["bardesk_polyfon", 9, 1, 2, 0, 0, 1, 2, true], ["exe_drinks_cabinet", 12, 1, 2, 0, 0, 1, 2, true],
            ["bar_basic", 14, 3, 6, 0, 0, 1, 1, true], ["bar_chair_armas", 3, 3, 0, 0, 0, 1, 1, true], ["bar_chair_armas", 5, 3, 0, 0, 0, 1, 1, true], ["bar_chair_armas", 7, 3, 0, 0, 0, 1, 1, true],
            ["bar_chair_armas", 9, 3, 0, 0, 0, 1, 1, true], ["hc_djset", 1, 6, 6, 0, 1, 1, 3, true], ["carpet_armas", 6, 7, 0, 0, 0, 4, 2, false], ["table_plasto_round", 6, 7, 0, 0, 0, 2, 2, true],
            ["chair_silo", 5, 8, 2, 0, 0, 1, 1, true], ["chair_silo", 8, 8, 6, 0, 0, 1, 1, true], ["chair_silo", 6, 9, 0, 0, 0, 1, 1, true], ["chair_silo", 7, 6, 4, 0, 0, 1, 1, true],
            ["coffee_cup", 6, 7, 0, 0.75, 0, 1, 1, false], ["table_plasto_round", 11, 8, 0, 0, 0, 2, 2, true], ["chair_silo", 10, 9, 2, 0, 0, 1, 1, true], ["chair_silo", 13, 9, 6, 0, 0, 1, 1, true],
            ["chair_silo", 11, 10, 0, 0, 0, 1, 1, true], ["chair_silo", 12, 7, 4, 0, 0, 1, 1, true], ["pizza", 11, 8, 0, 0.75, 0, 1, 1, false], ["club_sofa", 2, 10, 0, 0, 0, 1, 2, true],
            ["lamp_armas", 14, 10, 4, 0, 0, 1, 1, true], ["plant_yukka", 14, 6, 2, 0, 0, 1, 1, true], ["exe_plant", 1, 3, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["party_led", 4066, 6, 0.5, 180, 1.9, 1], ["diner_poster", 4120, 0.5, 5, 90, 1.6, 0], ["pixel_clock_red", 4481, 13, 0.5, 180, 2.1, 0],
        ],
    },
    {
        id: "beleza", nome: "Salão de Beleza", andar: 1, w: 16, h: 12,
        piso: "110", parede: "204", porta: [0, 11], tipo: "publico", credito: "sala pública clássica 2005-2009 (Salão de Beleza), remontada com mobis originais",
        furni: [
            ["romantique_mirrortabl", 3, 1, 2, 0, 0, 1, 1, true], ["chair_silo", 3, 3, 0, 0, 0, 1, 1, true], ["romantique_mirrortabl", 6, 1, 2, 0, 0, 1, 1, true], ["chair_silo", 6, 3, 0, 0, 0, 1, 1, true],
            ["romantique_mirrortabl", 9, 1, 2, 0, 0, 1, 1, true], ["chair_silo", 9, 3, 0, 0, 0, 1, 1, true], ["romantique_mirrortabl", 12, 1, 2, 0, 0, 1, 1, true], ["chair_silo", 12, 3, 0, 0, 0, 1, 1, true],
            ["boutique_counter", 2, 7, 6, 0, 0, 1, 2, true], ["runway_manqn_2", 6, 7, 2, 0, 0, 1, 1, true], ["runway_head", 8, 7, 2, 0, 0, 1, 1, true], ["clrack", 11, 7, 0, 0, 0, 1, 3, true],
            ["soft_sofa_norja", 4, 10, 0, 0, 0, 1, 2, true], ["lamp_armas", 2, 10, 2, 0, 0, 1, 1, true], ["carpet_soft", 7, 8, 0, 0, 0, 4, 2, false], ["boutique_plant1", 14, 10, 2, 0, 0, 1, 1, true],
            ["plant_rose", 1, 5, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
            ["ads_mirror", 4122, 4, 0.5, 180, 1.8, 0], ["ads_mirror", 4122, 7, 0.5, 180, 1.8, 0], ["ads_mirror", 4122, 10, 0.5, 180, 1.8, 0],
            ["boutique_lampwall", 4423, 13, 0.5, 180, 2.0, 0],
        ],
    },
    {
        id: "arena", nome: "Arena de Jogo", andar: 2, w: 20, h: 14,
        piso: "108", parede: "214", porta: [0, 13], tipo: "publico", publico: true, credito: "sala pública clássica 2005-2009 (Arena de Jogo), remontada com mobis originais",
        furni: [
            ["env_grass", 5, 4, 0, 0, 0, 2, 2, false], ["env_grass", 8, 4, 0, 0, 0, 2, 2, false], ["env_grass", 11, 4, 0, 0, 0, 2, 2, false], ["env_grass", 5, 7, 0, 0, 0, 2, 2, false],
            ["env_grass", 8, 7, 0, 0, 0, 2, 2, false], ["env_grass", 11, 7, 0, 0, 0, 2, 2, false], ["fball_goal_b", 2, 6, 6, 0, 0, 1, 3, true], ["fball_goal_r", 16, 6, 6, 0, 0, 1, 3, true],
            ["fball_ball", 9, 6, 2, 0, 0, 1, 1, false], ["fball_audbench", 5, 1, 2, 0, 0, 1, 4, true], ["fball_audbench", 11, 1, 2, 0, 0, 1, 4, true], ["fball_bench", 7, 11, 0, 0, 0, 1, 3, true],
            ["fball_score_b", 1, 1, 2, 0, 0, 1, 1, true], ["fball_trophy", 18, 1, 4, 0, 0, 1, 1, true], ["fball_light", 1, 11, 2, 0, 0, 1, 1, true], ["fball_light", 18, 11, 4, 0, 0, 1, 1, true],
            ["plant_yukka", 18, 6, 2, 0, 0, 1, 1, true], ["plant_big_cactus", 2, 12, 2, 0, 0, 1, 1, true],
        ],
        wallFurni: [
        ],
    },
];

ROOMS.push(...ROOMS_EXTRA); // mundos de fãs (HabboShare), crédito em cada um
export const ROOM_BY_ID = {};
ROOMS.forEach(r => { ROOM_BY_ID[r.id] = r; });

// Lugares nomeados (mesmos nomes do joguinho antigo quando dá)
export const SPOTS = {
    mesa0: ["escritorio", 3, 3, "sit", 0, 0.5], mesa1: ["escritorio", 6, 3, "sit", 0, 0.5], mesa2: ["escritorio", 9, 3, "sit", 0, 0.5],
    mesa3: ["escritorio", 12, 3, "sit", 0, 0.5], mesa4: ["escritorio", 15, 3, "sit", 0, 0.5], escritorio: ["escritorio", 9, 6, "std", 4, 0],
    quadro: ["escritorio", 14, 3, "std", 0, 0], estanteLivro: ["escritorio", 2, 3, "std", 6, 0], bebedouro: ["escritorio", 17, 9, "std", 2, 0],
    plantaRegar: ["escritorio", 16, 3, "std", 2, 0], sofaEsc: ["escritorio", 8, 8, "sit", 0, 0.5], copaMesa1: ["copa", 3, 7, "sit", 0, 0.5],
    copaMesa2: ["copa", 9, 8, "sit", 0, 0.5], copaBalcao: ["copa", 6, 3, "std", 0, 0], copaGeladeira: ["copa", 1, 3, "std", 0, 0],
    copaMeio: ["copa", 6, 6, "std", 4, 0], copaDentro: ["copa", 7, 6, "std", 6, 0], cama: ["descanso", 2, 2, "lay", 0, 0.8],
    sofa1: ["descanso", 9, 5, "sit", 0, 0.5], sofa2: ["descanso", 12, 5, "sit", 0, 0.5], poltrona: ["descanso", 14, 5, "sit", 6, 0.5],
    tv1: ["lazer", 6, 5, "sit", 0, 0.5], tv2: ["lazer", 9, 5, "sit", 0, 0.5], fliperama: ["lazer", 15, 4, "std", 0, 0],
    sinuca: ["lazer", 13, 6, "std", 4, 0], conversa1: ["lazer", 3, 8, "std", 2, 0], conversa2: ["lazer", 5, 8, "std", 6, 0],
    lazerPlanta: ["lazer", 16, 11, "std", 4, 0], dj: ["lazer", 2, 3, "std", 0, 0], reuniaoTela: ["reuniao", 8, 3, "std", 4, 0],
    reuniao1: ["reuniao", 5, 7, "sit", 0, 0.5], reuniao2: ["reuniao", 11, 7, "sit", 0, 0.5], reuniao3: ["reuniao", 9, 7, "sit", 0, 0.5],
    reuniao4: ["reuniao", 7, 4, "sit", 4, 0.5], reuniaoEntrada: ["reuniao", 3, 9, "std", 2, 0], banheiroPia: ["banheiro", 6, 2, "std", 0, 0],
    banheiroEspelho: ["banheiro", 7, 2, "std", 0, 0], banheiroMeio: ["banheiro", 5, 6, "std", 4, 0], banho: ["banheiro", 4, 2, "std", 0, 0],
    varandaCadeira: ["varanda", 3, 4, "sit", 2, 0.5], varandaSofa: ["varanda", 5, 4, "sit", 0, 0.5], varandaMeio: ["varanda", 6, 9, "std", 4, 0],
    quintalPicnic: ["quintal", 13, 6, "sit", 2, 0.5], quintalBanco: ["quintal", 15, 12, "sit", 0, 0.5], quintalChurrasco: ["quintal", 16, 10, "std", 2, 0],
    quintalPiscina: ["quintal", 5, 9, "std", 6, 0], quintalMeio: ["quintal", 10, 7, "std", 4, 0], jardim: ["quintal", 6, 3, "std", 0, 0],
    salaComum: ["salinha", 5, 5, "sit", 0, 0.5], salinhaTv: ["salinha", 8, 5, "sit", 0, 0.5], bilheteria: ["saguao", 3, 3, "std", 0, 0], filaCinema1: ["saguao", 3, 5, "std", 0, 0], filaCinema2: ["saguao", 4, 6, "std", 0, 0], filaCinema3: ["saguao", 5, 7, "std", 0, 0], filaCinema4: ["saguao", 6, 8, "std", 0, 0], filaCinema5: ["saguao", 7, 9, "std", 0, 0], portaBilheteria: ["saguao", 6, 4, "std", 0, 0], portaCinema: ["cinema", 2, 2, "std", 4, 0],
    pipoqueira: ["saguao", 8, 4, "std", 0, 0], refrigerante: ["saguao", 10, 4, "std", 0, 0], saguaoMeio: ["saguao", 9, 7, "std", 4, 0],
    projetor: ["cinema", 9, 12, "std", 0, 0], recepcaoBalcao: ["recepcao", 9, 4, "std", 0, 0], recepcaoSofa: ["recepcao", 4, 9, "sit", 0, 0.5],
    recepcaoMeio: ["recepcao", 10, 7, "std", 4, 0], corredorMeio: ["corredor", 10, 5, "std", 4, 0], corredorBanco: ["corredor", 5, 7, "sit", 0, 0.5],
    restauranteMesa: ["restaurante", 8, 8, "sit", 0, 0.5], restauranteBalcao: ["restaurante", 11, 3, "std", 0, 0], cafeteriaMesa: ["cafeteria", 8, 8, "sit", 0, 0.5],
    cafeteriaBalcao: ["cafeteria", 5, 3, "std", 0, 0], piscinaBeira: ["piscina", 5, 8, "std", 2, 0], piscinaLounge: ["piscina", 2, 9, "sit", 2, 0.5],
    academiaEsteira: ["academia", 5, 4, "std", 0, 0], academiaPeso: ["academia", 4, 8, "std", 0, 0], lojaVitrine: ["loja", 7, 3, "std", 0, 0],
    lojaProvador: ["loja", 10, 7, "std", 4, 0], jogosFliperama: ["jogos", 4, 3, "std", 0, 0], jogosSinuca: ["jogos", 10, 5, "std", 4, 0],
    bibliotecaMesa: ["biblioteca", 9, 8, "sit", 0, 0.5], bibliotecaEstante: ["biblioteca", 7, 3, "std", 0, 0], parqueBanco: ["parque", 5, 8, "sit", 0, 0.5],
    parqueFonte: ["parque", 9, 9, "std", 0, 0], praiaLounge: ["praia", 5, 8, "sit", 0, 0.5], praiaMeio: ["praia", 10, 9, "std", 4, 0],
    festaPista: ["festa", 8, 7, "std", 4, 0], festaBar: ["festa", 13, 6, "std", 2, 0], teatroPlateia: ["teatro", 11, 9, "sit", 0, 0.5],
    teatroPalco: ["teatro", 9, 5, "std", 4, 0], clubeSofa: ["clubehc", 6, 5, "sit", 0, 0.5], clubeMeio: ["clubehc", 9, 9, "std", 4, 0],
    delegaciaBalcao: ["delegacia", 8, 4, "std", 0, 0], delegaciaBanco: ["delegacia", 11, 10, "sit", 0, 0.5], shoppingMeio: ["shopping", 9, 6, "std", 4, 0],
    shoppingVitrine: ["shopping", 4, 5, "std", 2, 0], hospitalEspera: ["hospital", 9, 9, "sit", 0, 0.5], hospitalLeito: ["hospital", 7, 4, "std", 6, 0],
    escolaCarteira: ["escola", 6, 6, "sit", 0, 0.5], escolaQuadro: ["escola", 9, 3, "std", 4, 0], ruaMeio: ["rua", 10, 5, "std", 4, 0],
    ruaBanco: ["rua", 5, 3, "sit", 0, 0.5], bancoBalcao: ["banco", 7, 4, "std", 0, 0], bancoEspera: ["banco", 5, 10, "sit", 0, 0.5],
    bailePista: ["baile", 9, 7, "std", 4, 0], baileSofa: ["baile", 4, 7, "sit", 6, 0.5], barBalcao: ["bar", 5, 3, "sit", 0, 0.5],
    barMesa: ["bar", 11, 10, "sit", 0, 0.5], belezaCadeira: ["beleza", 6, 3, "sit", 0, 0.5], belezaSofa: ["beleza", 4, 10, "sit", 0, 0.5],
    arenaCampo: ["arena", 9, 8, "std", 4, 0], arenaBanco: ["arena", 7, 11, "sit", 0, 0.5], cama0: ["quarto0", 2, 2, "lay", 0, 0.8],
    quarto0: ["quarto0", 5, 5, "std", 4, 0], mesaQuarto0: ["quarto0", 9, 3, "sit", 0, 0.5], poltrona1: ["cinema", 6, 5, "sit", 0, 0.5],
    cama1: ["quarto1", 2, 2, "lay", 0, 0.8], quarto1: ["quarto1", 5, 5, "std", 4, 0], mesaQuarto1: ["quarto1", 9, 3, "sit", 0, 0.5],
    poltrona2: ["cinema", 8, 5, "sit", 0, 0.5], cama2: ["quarto2", 2, 2, "lay", 0, 0.8], quarto2: ["quarto2", 5, 5, "std", 4, 0],
    mesaQuarto2: ["quarto2", 9, 3, "sit", 0, 0.5], poltrona3: ["cinema", 10, 5, "sit", 0, 0.5], cama3: ["quarto3", 2, 2, "lay", 0, 0.8],
    quarto3: ["quarto3", 5, 5, "std", 4, 0], mesaQuarto3: ["quarto3", 9, 3, "sit", 0, 0.5], poltrona4: ["cinema", 12, 5, "sit", 0, 0.5],
    cama4: ["quarto4", 2, 2, "lay", 0, 0.8], quarto4: ["quarto4", 5, 5, "std", 4, 0], mesaQuarto4: ["quarto4", 9, 3, "sit", 0, 0.5],
    poltrona5: ["cinema", 14, 5, "sit", 0, 0.5],
};

// Portas: de um ambiente para o outro (entra pela porta, aparece na porta).
// Recepção é o centro do hotel; corredor liga os quartos.
export const PORTAS = {
    recepcao: ["escritorio", "restaurante", "cafeteria", "loja", "saguao", "corredor", "reuniao", "piscina", "parque", "clubehc", "delegacia", "shopping", "hospital", "escola", "rua", "banco", "beleza"],
    escritorio: ["recepcao", "copa", "descanso", "lazer", "reuniao", "salinha", "saguao", "biblioteca", "delegacia", "rua"],
    copa: ["escritorio", "descanso", "restaurante", "cafeteria"],
    descanso: ["escritorio", "copa", "lazer"],
    lazer: ["escritorio", "descanso", "jogos", "festa", "bar"],
    reuniao: ["escritorio", "recepcao", "banheiro", "varanda", "quintal", "biblioteca", "escola"],
    banheiro: ["reuniao", "varanda", "academia", "hospital"],
    varanda: ["reuniao", "banheiro", "quintal", "praia"],
    quintal: ["reuniao", "varanda", "parque", "piscina", "praia"],
    corredor: ["recepcao", "salinha", "quarto0", "quarto1", "quarto2", "quarto3", "quarto4"],
    salinha: ["escritorio", "corredor", "biblioteca"],
    quarto0: ["corredor"],
    quarto1: ["corredor"],
    quarto2: ["corredor"],
    quarto3: ["corredor"],
    quarto4: ["corredor"],
    saguao: ["recepcao", "escritorio", "cinema", "teatro", "clubehc"],
    cinema: ["saguao"],
    teatro: ["saguao", "festa", "baile"],
    festa: ["teatro", "lazer", "jogos", "clubehc", "baile", "bar"],
    restaurante: ["recepcao", "copa", "cafeteria"],
    cafeteria: ["recepcao", "restaurante", "copa", "shopping", "rua"],
    loja: ["recepcao", "shopping", "rua", "beleza"],
    piscina: ["recepcao", "quintal", "praia", "academia"],
    academia: ["piscina", "banheiro", "jogos", "arena"],
    jogos: ["lazer", "academia", "festa", "arena"],
    biblioteca: ["escritorio", "reuniao", "salinha", "escola"],
    parque: ["recepcao", "quintal", "praia", "rua", "arena"],
    praia: ["parque", "quintal", "piscina", "varanda"],
    clubehc: ["saguao", "festa", "recepcao", "baile", "bar"],
    delegacia: ["recepcao", "escritorio", "rua", "banco"],
    shopping: ["recepcao", "loja", "cafeteria", "rua", "beleza"],
    hospital: ["recepcao", "banheiro", "rua"],
    escola: ["biblioteca", "reuniao", "recepcao", "rua"],
    rua: ["recepcao", "cafeteria", "loja", "shopping", "delegacia", "hospital", "banco", "escola", "parque", "escritorio"],
    banco: ["rua", "recepcao", "delegacia"],
    baile: ["clubehc", "festa", "teatro"],
    bar: ["festa", "clubehc", "lazer"],
    beleza: ["loja", "shopping", "recepcao"],
    arena: ["jogos", "parque", "academia"],
};
export const ANDAR_SALA = {
    1: 'recepcao', 2: 'reuniao', 3: 'corredor', 4: 'saguao',
};

Object.assign(SPOTS, SPOTS_EXTRA);
Object.entries(PORTAS_EXTRA).forEach(([id, destinos]) => {
    PORTAS[id] = [...new Set([...(PORTAS[id] || []), ...destinos])];
    destinos.forEach(d => {
        PORTAS[d] = PORTAS[d] || [];
        if (!PORTAS[d].includes(id)) PORTAS[d].push(id);
    });
});

/* ---------- refinamento visual/temático (v3.18) ----------
   A lista acima é a planta base; aqui cada ambiente ganha dono, lotação,
   categoria, fundo temático, crédito conferido e densificação por tema.
   Mobi curinga fora do tema sai; ar livre não tem parede de interior. */
const NOMES_QUARTOS = ['Quarto do Muse Principal', 'Quarto do Programador', 'Quarto do Revisor', 'Quarto do Testador', 'Quarto do Visual'];
const CREDITOS_CORRIGIDOS = {
    copa: 'remontado das referências Asian Cafeteria Room, de xShake, e Custom Small Coffee House, de Jonas (HabboShare)',
    lazer: 'remontado da referência BSS Hotel Disco BG, sem crédito (HabboShare)',
    banheiro: 'montado com mobis originais de banheiro; referência Leet Small Pool, criador desconhecido (HabboShare), não era banheiro',
    festa: 'salão de festas remontado com mobis originais',
    cafeteria: 'quarto público oficial Cafeteria, remontado com mobis originais',
    varanda: 'remontado da referência Habblet Sun Terrace, de Nem/Hablush (HabboShare)',
    quintal: 'remontado das referências Modern Park, de Oosoopolaroficial, e Hubbe Hotel Custom Park, de AbdielPixel (HabboShare)',
    quarto0: 'remontado da referência Wibbo Homeroom, de Crowzx/RetroLun (HabboShare), personalizado para o Muse Principal',
    quarto1: 'remontado da referência Wibbo Homeroom, de Crowzx/RetroLun (HabboShare), personalizado para o Programador',
    quarto2: 'remontado da referência Wibbo Homeroom, de Crowzx/RetroLun (HabboShare), personalizado para o Revisor',
    quarto3: 'remontado da referência Wibbo Homeroom, de Crowzx/RetroLun (HabboShare), personalizado para o Testador',
    quarto4: 'remontado da referência Wibbo Homeroom, de Crowzx/RetroLun (HabboShare), personalizado para o Visual',
};
const AR_LIVRE = new Set(['varanda', 'quintal', 'piscina', 'parque', 'praia', 'rua', 'arena', 'rua_moderna_rp', 'cidade_vitoriana']);
const FUNDOS = {
    cinema: ['#120711', '#2b0d1d'], saguao: ['#1b0d18', '#3a1530'], teatro: ['#120711', '#2b0d1d'],
    festa: ['#140a24', '#2d1450'], baile: ['#1d1408', '#3d2a10'], clubehc: ['#171106', '#33240d'],
    piscina: ['#06222e', '#0b4a63'], praia: ['#07303a', '#0e6b7a'], parque: ['#0a2414', '#175c2e'],
    quintal: ['#0a2414', '#175c2e'], varanda: ['#10251c', '#1d4d38'], arena: ['#0a2414', '#1b6b35'],
    rua: ['#101722', '#26344d'], rua_moderna_rp: ['#101722', '#26344d'], cidade_vitoriana: ['#1c1626', '#3a2c4d'],
    hospital: ['#0d2229', '#174552'], escola: ['#1d1a0d', '#453d17'], biblioteca: ['#1a120b', '#3a2817'],
    banheiro: ['#0b2027', '#174552'], academia: ['#151a24', '#2b3850'], loja: ['#21101d', '#47203d'],
    shopping: ['#111827', '#27395c'], beleza: ['#24101d', '#4d2140'], banco: ['#101a14', '#24402e'],
    delegacia: ['#10141f', '#27324d'], estacao_espacial: ['#050816', '#17204d'], castelo_habbocity: ['#171126', '#332154'],
};
const CATEGORIAS = {
    escritorio: 'Equipe', copa: 'Equipe', descanso: 'Equipe', lazer: 'Equipe', reuniao: 'Equipe',
    banheiro: 'Equipe', varanda: 'Equipe', quintal: 'Equipe', salinha: 'Equipe',
    saguao: 'Cinema', cinema: 'Cinema', teatro: 'Cinema',
    recepcao: 'Hotel', corredor: 'Hotel', restaurante: 'Hotel', cafeteria: 'Hotel', piscina: 'Hotel',
    academia: 'Hotel', loja: 'Hotel', jogos: 'Hotel', biblioteca: 'Hotel', parque: 'Público',
    praia: 'Hotel', festa: 'Festa', clubehc: 'Clube', baile: 'Festa', bar: 'Festa', arena: 'Jogo',
    delegacia: 'Cidade', shopping: 'Cidade', hospital: 'Cidade', escola: 'Cidade', rua: 'Cidade',
    banco: 'Cidade', beleza: 'Cidade',
};
function donoDaSala(r) {
    if (r.id.startsWith('quarto')) return NOMES_QUARTOS[Number(r.id.slice(6))].replace('Quarto do ', '');
    if (r.meu) return 'Você';
    if (r.publico) return 'Hotel Superior';
    if (['escritorio','copa','descanso','lazer','reuniao','banheiro','varanda','quintal','salinha','saguao','cinema'].includes(r.id)) return 'Equipe';
    return 'Hotel Superior';
}
function tilesOcupados(r) {
    const s = new Set();
    r.furni.forEach(f => {
        if (f[8] === false || (f[4] || 0) > 0) return;
        const girado = f[3] === 0 || f[3] === 4;
        const w = girado ? (f[7] || 1) : (f[6] || 1), d = girado ? (f[6] || 1) : (f[7] || 1);
        for (let x = 0; x < w; x++) for (let y = 0; y < d; y++) s.add((f[1] + x) + ',' + (f[2] + y));
    });
    return s;
}
const EXTRAS_TEMA = {
    escritorio: [['exe_c15_telephone',1,1],['books_1',1,1],['uni_alarm',1,1],['computer_laptop',1,1]],
    copa: [['ktchn_plates',1,1],['coffee_cup',1,1],['pizza',1,1],['ktchn_trash',1,1]],
    descanso: [['books_0',1,1],['lamp_basic',1,1],['giftflowers',1,1],['coffee_cup',1,1]],
    lazer: [['uni_games',1,1],['console',1,1],['cine_bigcorn',1,1],['party_chair',1,1]],
    reuniao: [['computer_laptop',1,1],['coffee_cup',1,1],['books_1',1,1],['uni_alarm',1,1]],
    banheiro: [['bathroom_shampoo',1,1],['bathroom_toiletroll',1,1],['bling11_towels',1,1],['bathroom_tablemodule1',1,1]],
    varanda: [['plant_rose',1,1],['plant_sunflower',1,1],['coffee_cup',1,1],['lamp_basic',1,1]],
    quintal: [['garden_flo3',1,1],['plant_sunflower',1,1],['urban_bench_plain',1,2],['svnr_de',1,1]],
    salinha: [['uni_games',1,1],['books_0',1,1],['cine_bigcorn',1,1],['coffee_cup',1,1]],
    recepcao: [['giftflowers',1,1],['rope_divider',1,1],['attic15_clock',1,1],['exe_c15_telephone',1,1]],
    corredor: [['lamp_basic',1,1],['bench_armas',1,2],['books_1',1,1],['giftflowers',1,1]],
    restaurante: [['diner_tray_1',1,1],['tray_cake',1,1],['coffee_cup',1,1],['ktchn_plates',1,1]],
    cafeteria: [['dessertcafe_c17_donut',1,1],['dessertcafe_c17_mochi',1,1],['coffee_cup',1,1],['dessertcafe_c17_vase',1,1]],
    piscina: [['lido_table',1,1],['lido_bench',2,1],['bling11_towels',1,1],['bw_bball',1,1]],
    academia: [['uni_dumbells',1,1],['track12_weight',2,1],['matic_water_dispenser',1,1],['bench_armas',1,2]],
    loja: [['boutique_clothingpile',1,1],['runway_head',1,1],['boutique_mannequin1',1,1],['boutique_cashreg',1,1]],
    jogos: [['uni_games',1,1],['edicehc',1,1],['bling11_slot',1,1],['fball_trophy',1,1]],
    biblioteca: [['books_0',1,1],['books_1',1,1],['bookpile',1,1],['antique_c21_books',1,1]],
    parque: [['garden_flo1',1,1],['garden_flo2',1,1],['urban_bench_plain',1,2],['svnr_de',1,1]],
    praia: [['bw_bball',1,1],['bling11_towels',1,1],['plant_pineapple',1,1],['s12_bonfire',1,1]],
    festa: [['party_chair',1,1],['spotlight',1,1],['party_tray',1,1],['tray_cake',1,1]],
    teatro: [['cine_bench',1,3],['spotlight',1,1],['cine_starchair',1,1],['party_mic',1,1]],
    clubehc: [['hcc_chair',1,1],['hc_trll',1,2],['giftflowers',1,1],['prize1',1,1]],
    delegacia: [['exe_seccam',1,1],['antique_c21_books',1,1],['bench_armas',1,2],['computer_laptop',1,1]],
    shopping: [['boutique_clothingpile',1,1],['runway_head',1,1],['bench_armas',1,2],['ads_mall_coffeem',1,1]],
    hospital: [['hosptl_defibs',1,1],['antique_c21_medicinebag',1,1],['fball_scales',1,1],['coffee_cup',1,1]],
    escola: [['school_stuff_01',1,1],['school_stuff_02',1,1],['books_0',1,1],['school_fountain',1,1]],
    rua: [['bump_signs',1,1],['urban_lamp',1,1],['paris15_bicycle',1,2],['urban_bench_plain',1,2]],
    banco: [['CF_20_moneybag',1,1],['CF_50_goldbar',1,1],['rope_divider',1,1],['safe_silo',1,1]],
    baile: [['giftflowers',1,1],['tray_cake',1,1],['attic15_clock',1,1],['hcc_chair',1,1]],
    bar: [['coffee_cup',1,1],['pizza',1,1],['party_tray',1,1],['bar_chair_armas',1,1]],
    beleza: [['runway_head',1,1],['boutique_clothingpile',1,1],['plant_rose',1,1],['giftflowers',1,1]],
    arena: [['fball_ball',1,1],['fball_trophy',1,1],['fball_light',1,1],['fball_bench',1,3]],
};
function densificar(r) {
    const extras = EXTRAS_TEMA[r.id] || [['books_1',1,1],['giftflowers',1,1],['lamp_basic',1,1],['coffee_cup',1,1]];
    const ocupados = tilesOcupados(r);
    const spots = new Set(Object.values(SPOTS).filter(s => s[0] === r.id).map(s => s[1] + ',' + s[2]));
    const candidatos = [];
    for (let x = 1; x < r.w - 1; x++) candidatos.push([x, 1], [x, r.h - 2]);
    for (let y = 2; y < r.h - 2; y++) candidatos.push([1, y], [r.w - 2, y]);
    let colocados = 0;
    for (const [nome, w, d] of extras) {
        for (const [x, y] of candidatos) {
            const dir = y <= 1 ? 2 : x >= r.w - 2 ? 6 : x <= 1 ? 2 : 0;
            const girado = dir === 0 || dir === 4;
            const ww = girado ? d : w, dd = girado ? w : d;
            if (x + ww > r.w || y + dd > r.h) continue;
            let livre = true;
            for (let i = 0; i < ww; i++) for (let j = 0; j < dd; j++) {
                const k = (x + i) + ',' + (y + j);
                if (ocupados.has(k) || spots.has(k) || (x + i === r.porta[0] && y + j === r.porta[1])) livre = false;
            }
            if (!livre) continue;
            r.furni.push([nome, x, y, dir, 0, 0, w, d, true]);
            for (let i = 0; i < ww; i++) for (let j = 0; j < dd; j++) ocupados.add((x + i) + ',' + (y + j));
            colocados++;
            break;
        }
    }
    return colocados;
}
const QUADROS_PAREDE = [
    ['attic15_painting', 4596], ['diamond_painting1', 4549], ['pixel_painting_green', 4491],
    ['pixel_painting_blue', 4488], ['pixel_painting_red', 4489], ['pixel_painting_pink', 4490],
];
ROOMS.forEach((r, idx) => {
    if (r.id.startsWith('quarto')) r.nome = NOMES_QUARTOS[Number(r.id.slice(6))];
    if (CREDITOS_CORRIGIDOS[r.id]) r.credito = CREDITOS_CORRIGIDOS[r.id];
    if (!r.credito) r.credito = 'ambiente remontado com mobis originais';
    r.categoria = CATEGORIAS[r.id] || (r.id.startsWith('quarto') ? 'Quartos' : 'Mundos de fãs');
    r.dono = donoDaSala(r);
    r.lotacao = Math.max(6, Math.min(40, Math.round(r.w * r.h / 9)));
    r.arLivre = AR_LIVRE.has(r.id);
    r.fundo = FUNDOS[r.id] || ['#0d1a10', '#1d3524'];
    r.descricao = r.descricao || (r.categoria + ' · ' + r.nome + ' · até ' + r.lotacao + ' pessoas');
    r.evento = r.evento || ({ cinema: 'Sessão de cinema', festa: 'Festa da equipe', baile: 'Baile', arena: 'Chute a gol', jogos: 'Sinuca e xadrez', clubehc: 'Encontro HC' }[r.id] || '');
    // cores conferidas na prévia de pisos/paredes: cinema/teatro escuros,
    // saguão com carpete vermelho, baile dourado.
    if (r.id === 'teatro') { r.piso = '102'; r.parede = '202'; r.escuro = true; }
    // Cinema Premiere Bundle: carpete vermelho e parede escura avermelhada
    if (r.id === 'cinema') { r.piso = '104'; r.parede = '209'; r.escuro = true; }
    if (r.id === 'saguao') { r.piso = '104'; r.parede = '207'; }
    if (r.id === 'baile') { r.piso = '105'; r.parede = '211'; }
    if (r.id === 'festa') { r.piso = '102'; r.parede = '203'; r.escuro = true; }
    if (r.id === 'clubehc') { r.piso = '101'; r.parede = '207'; }
    if (r.id === 'banheiro') { r.piso = '112'; r.parede = '202'; }
    if (r.arLivre) r.wallFurni = [];
    // curinga fora de tema
    r.furni = r.furni.filter(f => {
        if (r.id === 'banheiro' && ['uni_wardrobe', 'lamp_basic', 'exe_plant'].includes(f[0])) return false;
        if (r.id === 'arena' && ['plant_yukka', 'plant_big_cactus'].includes(f[0])) return false;
        if (r.id === 'piscina' && ['plant_yukka', 'plant_big_cactus'].includes(f[0])) return false;
        if (r.id === 'rua' && f[0] === 'african_fence') return false;
        if (r.id === 'cinema' && ['cine_bigcorn', 'cine_soda', 'cine_bench', 'cine_starchair'].includes(f[0])) return false;
        if (!r.arLivre && ['anc_talltree', 'anc_comfy_tree', 'bolly_palm', 'hc_lmpst'].includes(f[0]) && r.id !== 'escritorio') return false;
        return true;
    });
    // variedade de cadeira/mesa por tema (não é mais tudo chair_silo)
    const cadeiraTema = { restaurante: 'val_c19_chair', cafeteria: 'dessertcafe_c17_armchair', copa: 'chair_norja', biblioteca: 'hc_roundchair', escola: 'school_chair', delegacia: 'chair_norja', banco: 'chair_norja', beleza: 'hc_roundchair', bar: 'bar_chair_armas' }[r.id];
    let nCadeira = 0;
    r.furni.forEach(f => {
        if (f[0] === 'chair_silo' && cadeiraTema && (++nCadeira % 2 === 0)) f[0] = cadeiraTema;
        if (r.id.startsWith('quarto') && f[0] === 'exe_plant') f[0] = ['plant_rose', 'plant_bonsai', 'giftflowers', 'plant_sunflower', 'plant_bonsai'][Number(r.id.slice(6))];
    });
    if (r.id !== 'cinema') densificar(r);
    // janela/quadro/relógio em parede de interior pobre
    if (!r.arLivre && (r.wallFurni || []).length < 4) {
        r.wallFurni = r.wallFurni || [];
        const q = QUADROS_PAREDE[idx % QUADROS_PAREDE.length];
        if (!r.wallFurni.some(w => w[0] === q[0])) r.wallFurni.push([q[0], q[1], Math.max(2, Math.floor(r.w / 3)), 0.5, 180, 1.6, 0]);
        if (!r.wallFurni.some(w => /window/.test(w[0])) && !['cinema','teatro','clubehc','festa'].includes(r.id))
            r.wallFurni.push(['window_basic', 4042, 0.5, Math.max(2, Math.floor(r.h / 3)), 90, 1.4, 0]);
    }
});

/* Cinema igual ao Cinema Premiere Bundle (HabboMedia/Habbox, cena
   802x634): telão preto na parede do fundo com cortinas verde-azuladas
   nas bordas e luminárias de pilar laranja dos dois lados, fileira de
   placas de estrela na frente do telão, carpete vermelho em volta,
   centro escuro, 6 bancos vermelhos de cinema (cine_platform) em
   3 fileiras com corredor no meio, 3 cartazes na parede da esquerda
   (The Rabbit, Get Frank, Avatar Editor) com luminárias entre eles,
   porta do cinema com cordões dourados perto do canto, lixeira na
   frente e projetor atrás no centro. Só mobis originais do jogo. */
(function refazerCinema() {
    const r = ROOM_BY_ID.cinema;
    r.credito = 'remontado igual ao Cinema Premiere Bundle (HabboMedia, crédito Habbox Wiki), com mobis originais';
    const furni = [];
    // centro escuro sob os bancos (piso escuro original do cinema)
    for (let x = 3; x <= 16; x++) for (let y = 4; y <= 13; y++)
        furni.push(['cine_tile', x, y, 0, 0, 0, 1, 1, false]);
    // carpete vermelho em volta do centro escuro
    for (let x = 0; x < 20; x++) for (let y = 0; y < 15; y++) {
        if (x >= 3 && x <= 16 && y >= 4 && y <= 13) continue;
        if (y === 2 && x >= 5 && x <= 14) continue;
        furni.push(['theatre_carpet', x, y, 0, 0, 0, 1, 1, false]);
    }
    // placas de estrela na frente do telão
    for (let x = 5; x <= 14; x++)
        furni.push(['tile_stella', x, 2, 0, 0.01, 0, 1, 1, false]);
    furni.push(
        // cortinas verde-azuladas e telão preto ligado
        ['cine_curtain', 0, 0, 0, 0, 1, 1, 8, false],
        ['cine_curtain', 12, 0, 0, 0, 1, 1, 8, false],
        ['cine_screen', 7, 0, 0, 0, 3, 1, 6, true],
        // luminárias de pilar laranja dos dois lados do telão
        ['cine_pillarlight', 5, 1, 0, 0, 1, 1, 2, true],
        ['cine_pillarlight', 13, 1, 0, 0, 1, 1, 2, true],
        // porta do cinema no canto da parede dos cartazes, com cordões
        ['cine_porta_cinema', 0, 2, 2, 0, 0, 1, 1, true],
        ['rope_divider', 1, 3, 0, 0, 0, 1, 2, false],
        ['rope_divider', 2, 1, 2, 0, 0, 2, 1, false],
        // lixeira na frente, perto do telão
        ['ktchn_trash', 16, 3, 0, 0, 0, 1, 1, true],
        // projetor atrás, no centro (Rui cuida dele)
        ['cine_projector', 9, 14, 0, 0, 1, 1, 1, true],
    );
    // 6 bancos vermelhos em 3 fileiras, corredor no meio
    [6, 9, 12].forEach(y => {
        furni.push(['cine_platform', 4, y, 0, 0, 0, 1, 4, true]);
        furni.push(['cine_platform', 12, y, 0, 0, 0, 1, 4, true]);
    });
    r.furni = furni;
    r.wallFurni = [
        // parede da esquerda: The Rabbit, Get Frank, Avatar Editor
        ['cine_pstr_2', 4522, 0.5, 11, 90, 1.7, 0],
        ['cine_pstr_1', 4517, 0.5, 8, 90, 1.7, 0],
        ['cine_pstr_5', 4518, 0.5, 5, 90, 1.7, 0],
        // luminárias prateadas entre os cartazes e perto da porta
        ['cine_light1', 4383, 0.5, 9.6, 90, 1.9, 1],
        ['cine_light1', 4383, 0.5, 6.6, 90, 1.9, 1],
        ['cine_light2', 4382, 0.5, 3.4, 90, 2.1, 1],
    ];
    SPOTS.poltrona1 = ['cinema', 5, 6, 'sit', 0, 0.64];
    SPOTS.poltrona2 = ['cinema', 13, 6, 'sit', 0, 0.64];
    SPOTS.poltrona3 = ['cinema', 5, 9, 'sit', 0, 0.64];
    SPOTS.poltrona4 = ['cinema', 13, 9, 'sit', 0, 0.64];
    SPOTS.poltrona5 = ['cinema', 6, 12, 'sit', 0, 0.64];
    SPOTS.projetor = ['cinema', 9, 13, 'std', 0, 0];
})();

/* Saguão arrumado: bilheteria e pipoca alinhadas no fundo, bancos
   simétricos, carpete no centro, cartazes nas duas paredes. */
(function refazerSaguao() {
    const r = ROOM_BY_ID.saguao;
    r.furni = [
        ['cine_ticket_booth', 2, 1, 2, 0, 0, 1, 1, true], ['cine_ticket_booth', 4, 1, 2, 0, 0, 1, 1, true],
        ['cine_popcorn', 8, 1, 2, 0, 1, 1, 1, true], ['cine_soda', 10, 1, 2, 0, 0, 1, 1, true],
        // Loja do Filme Vingadores Doom peca por peca, so com moveis
        // do jogo (Crystian, 28/12/2026: nada de imagem jogada por
        // cima). Letreiro e precos na plaquinha VIP original moldada
        // (y0), prateleiras com itens moldados dos originais (y1),
        // Lara atras do balcao em y3, vitrine de vidro com balde,
        // copo, combo e ingresso em cima do balcao (y4), caixa no
        // canto e cliente na frente em y6, no tapete vermelho.
        ['cine_loja_letreiro', 11, 0, 2, 0, 0, 1, 1, true],
        ['cine_loja_preco_400', 12, 0, 2, 0, 0, 1, 1, true],
        ['cine_loja_preco_80', 13, 0, 2, 0, 0, 1, 1, true],
        ['cine_loja_preco_150', 14, 0, 2, 0, 0, 1, 1, true],
        ['cine_loja_preco_200', 15, 0, 2, 0, 0, 1, 1, true],
        ['cine_loja_preco_60', 16, 0, 2, 0, 0, 1, 1, true],
        ['cine_loja_preco_250', 17, 0, 2, 0, 0, 1, 1, true],
        ['cine_loja_preco_180', 18, 0, 2, 0, 0, 1, 1, true],
        ['cine_loja_preco_40', 19, 0, 2, 0, 0, 1, 1, true],
        ['cine_loja_letreiro_doom', 20, 0, 2, 0, 0, 1, 1, true],
        ...[11, 12, 13, 14, 15, 16, 17, 18, 19].map(x =>
            ['dessertcafe_c17_shelf', x, 1, 2, 0, 0, 1, 2, true]),
        // itens na prateleira, cada um no seu lugar
        ['cine_loja_pipoca_salgada', 11, 1, 2, 1.35, 0, 1, 1, false],
        ['cine_loja_pipoca_doce', 12, 1, 2, 1.35, 0, 1, 1, false],
        ['cine_loja_doces', 13, 1, 2, 1.35, 0, 1, 1, false],
        ['cine_loja_chaveiro', 15, 1, 2, 1.35, 0, 1, 1, false],
        ['cine_loja_camiseta', 17, 1, 2, 1.35, 0, 1, 1, false],
        ['cine_loja_ingresso', 19, 1, 2, 1.35, 0, 1, 1, false],
        // boneco Doom em pe no chao, ao lado da prateleira
        ['cine_loja_boneco', 20, 2, 6, 0, 0, 1, 1, true],
        ['boutique_plant1', 10, 5, 6, 0, 0, 1, 1, true],
        ['cine_pillarlight', 11, 3, 2, 0, 0, 1, 2, true],
        // vitrine de vidro + balcao, itens exclusivos em cima
        ...[11, 13, 15, 17].map(x =>
            ['dessertcafe_c17_glass', x, 4, 2, 0, 0, 1, 2, true]),
        ...[12, 14, 16, 18].map(x =>
            ['dessertcafe_c17_counter', x, 4, 2, 0, 0, 1, 2, true]),
        ['cine_loja_balde', 12, 4, 2, 0.95, 0, 1, 1, false],
        ['cine_loja_copo', 14, 4, 2, 0.95, 0, 1, 1, false],
        ['cine_loja_combo', 16, 4, 2, 0.95, 0, 1, 1, false],
        ['cine_loja_ingresso', 18, 4, 2, 0.95, 0, 1, 1, false],
        ['boutique_counter', 19, 4, 2, 0, 0, 1, 2, true],
        ['boutique_cashreg', 19, 4, 2, 0.9, 0, 1, 1, false],
        ['computer_flatscreen', 20, 4, 2, 0.95, 0, 1, 1, false],
        ['cine_bigcorn', 20, 8, 2, 0, 0, 1, 1, true],
        ['plant_yukka', 10, 6, 2, 0, 0, 1, 1, true],
        ['plant_yukka', 20, 7, 6, 0, 0, 1, 1, true],
        ['rope_divider', 11, 7, 0, 0, 0, 1, 1, false],
        ['rope_divider', 19, 7, 0, 0, 0, 1, 1, false],
        ...[6, 7].flatMap(y => [12, 13, 14, 15, 16, 17, 18].map(x =>
            ['theatre_carpet', x, y, 0, 0, 0, 1, 1, false])),
        // porta original do cinema junto à bilheteria: clicar nela
        // teleporta para a frente da porta de dentro, com o Marcos
        // conferindo o bilhete ao lado dela
        ['cine_teleport1', 6, 1, 2, 0, 0, 1, 1, true],
        // a catraca automática original fica no corredor do cinema,
        // com o Marcos conferindo o bilhete (ver corredorCinema)
        ['rope_divider', 5, 3, 0, 0, 0, 1, 1, false], ['rope_divider', 7, 2, 0, 0, 0, 1, 1, false],
        ['rope_divider', 2, 4, 0, 0, 0, 1, 1, false], ['rope_divider', 4, 4, 0, 0, 0, 1, 1, false],
        ['rope_divider', 8, 4, 0, 0, 0, 1, 1, false], ['rope_divider', 10, 4, 0, 0, 0, 1, 1, false],
        ['hc_crpt', 6, 6, 0, 0, 0, 5, 3, false],
        ['cine_bench', 3, 8, 0, 0, 0, 1, 3, true], ['cine_bench', 14, 10, 0, 0, 0, 1, 3, true],
        ['cine_bench', 7, 11, 0, 0, 0, 1, 3, true],
        ['cine_pillarlight', 1, 4, 2, 0, 0, 1, 2, true], ['cine_pillarlight', 20, 9, 6, 0, 0, 1, 2, true],
        ['cine_r18_camera', 19, 11, 6, 0, 0, 1, 1, true], ['cine_starchair', 1, 8, 2, 0, 0, 1, 1, true],
        ['cine_bigcorn', 15, 11, 2, 0, 0, 1, 1, true], ['plant_bonsai', 2, 11, 2, 0, 0, 1, 1, true],
    ];
    // cartaz Vingadores Doom de parede, na moldura original do
    // cinema, ao lado da loja (mobi de parede de verdade)
    r.wallFurni = (r.wallFurni || []).filter(w => !(w[0] === 'cine_pstr_3'));
    r.wallFurni.push(['cine_loja_cartaz', 20043, 9.5, 0.5, 180, 1.7, 0]);
    r.wallFurni.push(['cine_light1', 4383, 17, 0.5, 180, 2.4, 1]);
})();


/* Cinema com sessões ao mesmo tempo (Crystian, 28/12/2026):
   saguão -> corredor bonito com catraca, segurança e orientador ->
   6 salas comuns + 2 salas VIP + banheiros masculino/feminino,
   todos com porta no mesmo corredor. Sala 1 é a sala aprovada;
   2 a 6 são cópias dela. As VIPs são remontadas mais bonitas:
   paredes pretas, poltronas maiores, mesas e luz suave. */
(function cinemaSeisSalas() {
    const base = ROOM_BY_ID.cinema;
    base.nome = 'Cinema · Sala 1';
    base.evento = 'Sessão da Sala 1';
    const copia = a => a.map(f => f.slice());
    const furniVip = () => {
        const furni = [];
        // centro bem escuro e carpete vermelho só no corredor central
        for (let x = 2; x <= 17; x++) for (let y = 4; y <= 13; y++)
            furni.push(['cine_tile', x, y, 0, 0, 0, 1, 1, false]);
        for (let y = 3; y <= 14; y++) [9, 10].forEach(x =>
            furni.push(['theatre_carpet', x, y, 0, 0, 0, 1, 1, false]));
        for (let x = 5; x <= 14; x++)
            furni.push(['tile_stella', x, 2, 0, 0.01, 0, 1, 1, false]);
        furni.push(
            ['cine_curtain', 0, 0, 0, 0, 1, 1, 8, false],
            ['cine_curtain', 12, 0, 0, 0, 1, 1, 8, false],
            ['cine_screen', 7, 0, 0, 0, 3, 1, 6, true],
            ['cine_pillarlight', 5, 1, 0, 0, 1, 1, 2, true],
            ['cine_pillarlight', 13, 1, 0, 0, 1, 1, 2, true],
            ['cine_porta_cinema', 0, 2, 2, 0, 0, 1, 1, true],
            ['rope_divider', 1, 3, 0, 0, 0, 1, 2, false],
            ['rope_divider', 2, 1, 2, 0, 0, 2, 1, false],
            ['cine_vipsign', 17, 1, 2, 0, 0, 1, 1, true],
            ['habbo20_c20_trophygold', 18, 3, 4, 0, 0, 1, 1, true],
            ['exe_drinks_cabinet', 1, 12, 2, 0, 0, 1, 2, true],
            ['cine_projector', 9, 14, 0, 0, 1, 1, 1, true],
            ['plant_yukka', 1, 13, 2, 0, 0, 1, 1, true],
            ['exe_plant', 18, 13, 2, 0, 0, 1, 1, true],
        );
        // 3 fileiras confortáveis: sofás grandes, poltronas e mesas
        [6, 9, 12].forEach(y => {
            furni.push(
                ['club_sofa', 3, y, 0, 0, 0, 1, 2, true],
                ['table_plasto_round', 6, y, 0, 0, 0, 2, 2, true],
                ['soft_sofachair_norja', 8, y, 0, 0, 0, 1, 1, true],
                ['soft_sofachair_norja', 11, y, 0, 0, 0, 1, 1, true],
                ['table_plasto_round', 13, y, 0, 0, 0, 2, 2, true],
                ['club_sofa', 16, y, 0, 0, 0, 1, 2, true],
                ['lamp_armas', 2, y, 2, 0, 0, 1, 1, true],
                ['lamp_armas', 18, y, 6, 0, 0, 1, 1, true],
            );
        });
        return furni;
    };
    SESSOES_CINEMA.slice(1).forEach(sessao => {
        const nome = nomeSalaCinema(sessao);
        const sala = {
            id: sessao.salaId, nome: 'Cinema · ' + nome, andar: 4,
            w: base.w, h: base.h,
            piso: sessao.vip ? '102' : base.piso,
            // 3104 é a parede original mais escura do motor; com a
            // luz baixa da sessão ela fica preta na tela.
            parede: sessao.vip ? '3104' : base.parede,
            porta: base.porta.slice(), tipo: 'publico', escuro: true,
            credito: sessao.vip
                ? 'sala VIP remontada com mobis originais: paredes pretas, poltronas maiores, mesas e luz suave'
                : base.credito,
            categoria: 'Cinema', dono: 'Equipe',
            lotacao: base.lotacao, arLivre: false,
            fundo: sessao.vip ? ['#000000', '#090909'] : ['#120711', '#2b0d1d'],
            evento: 'Sessão da ' + nome,
            descricao: 'Cinema · ' + nome + ' · sessão das ' + sessao.horario +
                (sessao.vip ? ' · garçom na sala' : ''),
            furni: sessao.vip ? furniVip() : copia(base.furni),
            wallFurni: copia(base.wallFurni || []),
        };
        ROOMS.push(sala);
        ROOM_BY_ID[sala.id] = sala;
    });
    // plaquinha da sala tambem dentro dela, ao lado da porta de
    // saida: mesmo movel moldado na plaquinha VIP original
    SESSOES_CINEMA.forEach(sessao => {
        const placa = sessao.vip
            ? 'cine_placa_vip_' + sessao.vipNumero
            : 'cine_placa_sala_' + sessao.numero;
        ROOM_BY_ID[sessao.salaId].furni.push([placa, 1, 4, 4, 0, 0, 1, 1, true]);
    });
    // poltronas nomeadas de cada sala (espectadores sentados)
    SESSOES_CINEMA.forEach(sessao => {
        const lugares = sessao.vip
            ? [[3, 6], [4, 6], [8, 6], [11, 6], [16, 6], [17, 6]]
            : [[5, 6], [6, 6], [13, 6], [14, 6], [5, 9], [13, 9]];
        lugares.forEach(([x, y], i) => {
            SPOTS['poltronaSala' + sessao.numero + '_' + (i + 1)] =
                [sessao.salaId, x, y, 'sit', 0, 0.64];
        });
    });
    const furni = [];
    // Corredor em L (28/12/2026): o corredor reto de 39 tiles cortava
    // o final e escondia VIPs/banheiros. Agora são 20x20: Salas 1 a 5
    // na parede de cima, Sala 6, VIP 1, VIP 2 e banheiros na parede
    // da esquerda, com carpete vermelho ligando os dois lados e um
    // cantinho de espera bonito no meio.
    for (let x = 4; x < 20; x++) for (let y = 3; y <= 6; y++)
        furni.push(['theatre_carpet', x, y, 0, 0, 0, 1, 1, false]);
    for (let x = 3; x <= 6; x++) for (let y = 3; y < 20; y++)
        furni.push(['theatre_carpet', x, y, 0, 0, 0, 1, 1, false]);
    for (let x = 1; x <= 4; x++) for (let y = 2; y <= 3; y++)
        furni.push(['theatre_carpet', x, y, 0, 0, 0, 1, 1, false]);
    furni.push(
        // entrada vinda do saguão e catraca automática original:
        // Marcos confere o bilhete aqui, Diego de olho, Rafael orienta
        ['cine_porta_cinema', 0, 2, 2, 0, 0, 1, 1, true],
        ['one_way_door*9', 3, 2, 2, 0, 0, 1, 1, false], // passa pelo tile quando o Marcos libera
        ['rope_divider', 2, 1, 0, 0, 0, 1, 1, false],
        ['rope_divider', 2, 3, 0, 0, 0, 1, 1, false],
        ['rope_divider', 4, 1, 0, 0, 0, 1, 1, false],
        ['rope_divider', 4, 3, 0, 0, 0, 1, 1, false],
        ['cine_vipsign', 2, 7, 2, 0, 0, 1, 1, true],
        // cantinho de espera no meio do L
        ['cine_bench', 10, 8, 0, 0, 0, 1, 3, true],
        ['cine_bench', 16, 8, 0, 0, 0, 1, 3, true],
        ['cine_bench', 8, 13, 2, 0, 0, 1, 3, true],
        ['cine_starchair', 13, 11, 2, 0, 0, 1, 1, true],
        ['cine_starchair', 8, 17, 2, 0, 0, 1, 1, true],
        ['cine_bigcorn', 18, 11, 6, 0, 0, 1, 1, true],
        ['cine_soda', 17, 12, 6, 0, 0, 1, 1, true],
        ['cine_r18_camera', 18, 14, 6, 0, 0, 1, 1, true],
        ['plant_bonsai', 8, 8, 2, 0, 0, 1, 1, true],
        ['plant_bonsai', 19, 7, 2, 0, 0, 1, 1, true],
        ['plant_bonsai', 7, 19, 2, 0, 0, 1, 1, true],
        ['plant_yukka', 19, 18, 2, 0, 0, 1, 1, true],
    );
    const wallFurni = [];
    const portaCorredor = (item, filme, placa) => {
        const cima = item.portaY === 1;
        // Porta original do cinema, com a plaquinha da sala ao lado:
        // movel moldado na plaquinha VIP original do jogo
        // (cine_placa_*), nada de numero desenhado por cima da tela.
        furni.push(['cine_porta_cinema', item.portaX, item.portaY, 2, 0, 0, 1, 1, true]);
        if (cima) {
            furni.push([placa, item.portaX - 1, 2, 2, 0, 0, 1, 1, true]);
            furni.push(['rope_divider', item.portaX + 1, 2, 0, 0, 0, 1, 1, false]);
        } else {
            furni.push([placa, 2, item.portaY - 1, 4, 0, 0, 1, 1, true]);
            furni.push(['rope_divider', 2, item.portaY + 1, 0, 0, 0, 1, 1, false]);
        }
        // pôster oficial do filme daquela sala, ao lado da porta,
        // na moldura original aprovada
        if (filme) wallFurni.push(cima
            ? [filme.cartaz, filme.cartazId, item.portaX + 1.5, 0.5, 180, 1.7, 0]
            : [filme.cartaz, filme.cartazId, 0.5, item.portaY + 1.5, 90, 1.7, 0]);
        const [fx, fy] = frentePortaCinema(item);
        return [fx, fy];
    };
    SESSOES_CINEMA.forEach(sessao => {
        const placa = sessao.vip
            ? 'cine_placa_vip_' + sessao.vipNumero
            : 'cine_placa_sala_' + sessao.numero;
        const [fx, fy] = portaCorredor(sessao, trailerDaSessao(sessao), placa);
        SPOTS['portaSala' + sessao.numero] = ['corredorCinema', fx, fy, 'std', 0, 0];
    });
    BANHEIROS_CINEMA.forEach(banheiro => {
        const placa = banheiro.tipo === 'feminino'
            ? 'cine_placa_banheiro_f' : 'cine_placa_banheiro_m';
        const [fx, fy] = portaCorredor(banheiro, null, placa);
        SPOTS['portaBanheiroCinema' + banheiro.tipo] =
            ['corredorCinema', fx, fy, 'std', 0, 0];
    });
    const corredor = {
        id: 'corredorCinema',
        nome: 'Corredor do Cinema · Salas 1 a 6 + VIP 1 e 2', andar: 4,
        w: 20, h: 20, piso: '104', parede: '207', porta: [1, 2], tipo: 'publico',
        credito: 'corredor em L das 6 salas, 2 VIPs e banheiros, com mobis originais do cinema',
        categoria: 'Cinema', dono: 'Equipe', lotacao: 40, arLivre: false,
        fundo: ['#1b0d18', '#3a1530'], evento: '6 salas + 2 VIPs ao mesmo tempo',
        descricao: 'Cinema · catraca com o Marcos, segurança Diego, orientador Rafael, Salas 1 a 6, VIP 1 e 2 e banheiros masculino/feminino',
        furni, wallFurni,
    };
    ROOMS.push(corredor);
    ROOM_BY_ID[corredor.id] = corredor;

    // Banheiros grandes do cinema, com itens originais do jogo:
    // pias, espelhos, vasos em cabines com divisória, chuveiro,
    // toalhas, papel e banco. Privacidade simples nas cabines.
    BANHEIROS_CINEMA.forEach(banheiro => {
        const feminino = banheiro.tipo === 'feminino';
        const furniBanheiro = [];
        [[2, 5], [6, 5], [10, 5], [2, 8], [6, 8], [10, 8]].forEach(([x, y]) =>
            furniBanheiro.push(['bathroom_floortile1', x, y, 0, 0, 0, 2, 2, false]));
        furniBanheiro.push(
            ['bathroom_sinkmodule1', 2, 1, 2, 0, 0, 1, 1, true],
            ['bathroom_sinkmodule1', 3, 1, 2, 0, 0, 1, 1, true],
            ['bathroom_sinkmodule1', 5, 1, 2, 0, 0, 1, 1, true],
            ['bathroom_sinkmodule1', 6, 1, 2, 0, 0, 1, 1, true],
            ['bathroom_tablemodule1', 2, 3, 2, 0, 0, 1, 1, true],
            ['bathroom_tablemodule1', 5, 3, 2, 0, 0, 1, 1, true],
            ['bathroom_shampoo', 2, 3, 2, 0.8, 0, 1, 1, false],
            ['bling11_towels', 7, 1, 2, 0, 0, 1, 1, true],
            ['bathroom_toilet1', 10, 1, 2, 0, 0, 1, 1, true],
            ['bathroom_toilet1', 12, 1, 2, 0, 0, 1, 1, true],
            ['bathroom_toilet1', 14, 1, 2, 0, 0, 1, 1, true],
            // divisórias laterais e frente das cabines
            ['divider_silo2', 9, 1, 2, 0, 0, 2, 1, true],
            ['divider_silo2', 11, 1, 2, 0, 0, 2, 1, true],
            ['divider_silo2', 13, 1, 2, 0, 0, 2, 1, true],
            ['divider_silo2', 15, 1, 2, 0, 0, 2, 1, true],
            ['det_divider', 9, 3, 0, 0, 0, 2, 1, false],
            ['det_divider', 11, 3, 0, 0, 0, 2, 1, false],
            ['det_divider', 13, 3, 0, 0, 0, 2, 1, false],
            ['bathroom_toiletroll', 9, 4, 2, 0, 0, 1, 1, true],
            ['bathroom_toiletroll', 11, 4, 2, 0, 0, 1, 1, true],
            ['bathroom_toiletroll', 13, 4, 2, 0, 0, 1, 1, true],
            ['bathroom_shower1', 1, 5, 2, 0, 1, 1, 1, true],
            ['cine_bench', 6, 9, 0, 0, 0, 1, 3, true],
            ['plant_bonsai', 14, 9, 2, 0, 0, 1, 1, true],
            ['lamp_basic', 1, 8, 2, 0, 0, 1, 1, true],
            ['jetset_vault_door', 1, 10, 2, 0, 0, 1, 2, true],
        );
        if (feminino) furniBanheiro.push(
            ['bathroom_bath1', 12, 7, 2, 0, 0, 2, 1, true],
            ['bling11_towels', 14, 7, 6, 0, 0, 1, 1, true],
            ['plant_rose', 3, 8, 2, 0, 0, 1, 1, true],
        );
        else furniBanheiro.push(
            ['bathroom_sinkmodule1', 12, 7, 2, 0, 0, 1, 1, true],
            ['bathroom_sinkmodule1', 13, 7, 2, 0, 0, 1, 1, true],
            ['plant_bonsai', 3, 8, 2, 0, 0, 1, 1, true],
        );
        const salaBanheiro = {
            id: banheiro.id, nome: banheiro.nome + ' do Cinema', andar: 4,
            w: 16, h: 12, piso: '112', parede: feminino ? '205' : '214',
            porta: [1, 10], tipo: 'publico',
            credito: 'banheiro grande remontado com mobis originais de banheiro',
            categoria: 'Cinema', dono: 'Equipe', lotacao: 16, arLivre: false,
            fundo: feminino ? ['#2b1020', '#4a1d35'] : ['#0b2027', '#174552'],
            evento: banheiro.nome,
            descricao: banheiro.nome + ' grande do cinema · pias, espelhos, cabines e vasos',
            furni: furniBanheiro,
            wallFurni: [
                ['wallmirror', 4007, 2, 0.5, 180, 1.7, 0],
                ['wallmirror', 4007, 4, 0.5, 180, 1.7, 0],
                ['wallmirror', 4007, 6, 0.5, 180, 1.7, 0],
                ['window_basic', 4042, 0.5, 5, 90, 1.8, 0],
            ],
        };
        ROOMS.push(salaBanheiro);
        ROOM_BY_ID[salaBanheiro.id] = salaBanheiro;
        SPOTS['piaBanheiroCinema' + banheiro.tipo] = [banheiro.id, 5, 2, 'std', 0, 0];
        SPOTS['espelhoBanheiroCinema' + banheiro.tipo] = [banheiro.id, 3, 2, 'std', 0, 0];
        SPOTS['cabineBanheiroCinema' + banheiro.tipo] = [banheiro.id, 12, 4, 'std', 0, 0];
    });

    // ligações: saguão <-> corredor <-> salas, VIPs e banheiros
    PORTAS.saguao = PORTAS.saguao.filter(id => id !== 'cinema');
    if (!PORTAS.saguao.includes('corredorCinema')) PORTAS.saguao.push('corredorCinema');
    PORTAS.corredorCinema = ['saguao', ...SESSOES_CINEMA.map(s => s.salaId),
        ...BANHEIROS_CINEMA.map(b => b.id)];
    SESSOES_CINEMA.forEach(sessao => { PORTAS[sessao.salaId] = ['corredorCinema']; });
    BANHEIROS_CINEMA.forEach(banheiro => { PORTAS[banheiro.id] = ['corredorCinema']; });
})();
