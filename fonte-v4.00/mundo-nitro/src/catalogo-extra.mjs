// Catálogo extra de móveis (frente catálogo/roupas, 27/12/2026).
// 293 mobis novos validados contra o FurnitureData completo e a lista de
// arquivos .nitro do sphynxkitten/nitro-assets (classname, dimensões,
// sentar/deitar). ATENÇÃO: os arquivos .nitro e as fichas no
// FurnitureData recortado ainda NÃO foram copiados para assets/ — o
// download em lote foi interrompido por verificação de segurança do
// sistema sobre o conteúdo externo e aguarda aprovação do Crystian.
// Não ligar na loja/edição antes de baixar furniture/nitro/<id>.nitro
// para assets/furniture/ e acrescentar as fichas em
// assets/gamedata/FurnitureData.json (roomitemtypes).
// Preço na escala do sistemas.mjs (cadeira 3, sofá clube 25, sinuca 80):
// moedas = preço principal; duckets = alternativa; diamantes só raro/grande.
// Formato de item compatível com editar.mjs via paraEditar() abaixo.

export const CATALOGO_EXTRA = [
 {
  "id": "couch_norja",
  "nome": "Sofá Norja",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "solarium_norja",
  "nome": "Poltrona de sol Norja",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 8,
   "duckets": 24,
   "diamantes": 0
  }
 },
 {
  "id": "shelves_silo",
  "nome": "Estante Silo",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 14,
   "duckets": 42,
   "diamantes": 0
  }
 },
 {
  "id": "table_silo_med",
  "nome": "Mesa Silo média",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 18,
   "duckets": 54,
   "diamantes": 0
  }
 },
 {
  "id": "sofa_silo",
  "nome": "Sofá Silo",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "sofachair_silo",
  "nome": "Poltrona Silo",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "bed_silo_two",
  "nome": "Cama de casal Silo",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 3,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": true,
  "preco": {
   "moedas": 36,
   "duckets": 108,
   "diamantes": 0
  }
 },
 {
  "id": "table_silo_small",
  "nome": "Mesinha Silo",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 9,
   "duckets": 27,
   "diamantes": 0
  }
 },
 {
  "id": "barchair_silo",
  "nome": "Banqueta Silo",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "silo_studydesk",
  "nome": "Escrivaninha Silo",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "bed_armas_two",
  "nome": "Cama de casal moderna",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 3,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": true,
  "preco": {
   "moedas": 36,
   "duckets": 108,
   "diamantes": 0
  }
 },
 {
  "id": "table_armas",
  "nome": "Mesa moderna",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 18,
   "duckets": 54,
   "diamantes": 0
  }
 },
 {
  "id": "small_table_armas",
  "nome": "Mesinha moderna",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 9,
   "duckets": 27,
   "diamantes": 0
  }
 },
 {
  "id": "small_chair_armas",
  "nome": "Cadeira moderna pequena",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "fireplace_armas",
  "nome": "Lareira moderna",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "bar_armas",
  "nome": "Bar moderno",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 28,
   "duckets": 84,
   "diamantes": 0
  }
 },
 {
  "id": "lamp2_armas",
  "nome": "Luminária moderna de chão",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 8,
   "duckets": 24,
   "diamantes": 0
  }
 },
 {
  "id": "table_polyfon_small",
  "nome": "Mesinha Polyfon",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 18,
   "duckets": 54,
   "diamantes": 0
  }
 },
 {
  "id": "chair_polyfon",
  "nome": "Cadeira Polyfon",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "table_polyfon_med",
  "nome": "Mesa Polyfon média",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 18,
   "duckets": 54,
   "diamantes": 0
  }
 },
 {
  "id": "sofachair_polyfon",
  "nome": "Poltrona Polyfon",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "sofa_polyfon",
  "nome": "Sofá Polyfon",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "bed_polyfon",
  "nome": "Cama de casal Polyfon",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 3,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": true,
  "preco": {
   "moedas": 36,
   "duckets": 108,
   "diamantes": 0
  }
 },
 {
  "id": "fireplace_polyfon",
  "nome": "Lareira Polyfon",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "bar_polyfon",
  "nome": "Bar Polyfon",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 28,
   "duckets": 84,
   "diamantes": 0
  }
 },
 {
  "id": "table_polyfon",
  "nome": "Mesa Polyfon grande",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 18,
   "duckets": 54,
   "diamantes": 0
  }
 },
 {
  "id": "bed_trad",
  "nome": "Cama de casal de madeira",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 3,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": true,
  "preco": {
   "moedas": 36,
   "duckets": 108,
   "diamantes": 0
  }
 },
 {
  "id": "bed_budget",
  "nome": "Cama de casal azul",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 3,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": true,
  "preco": {
   "moedas": 36,
   "duckets": 108,
   "diamantes": 0
  }
 },
 {
  "id": "chair_plasto",
  "nome": "Cadeira de plástico",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "chair_plasty",
  "nome": "Cadeira Plasty",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "table_plasto_4leg",
  "nome": "Mesa de plástico",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 18,
   "duckets": 54,
   "diamantes": 0
  }
 },
 {
  "id": "table_plasto_square",
  "nome": "Mesa quadrada de plástico",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 9,
   "duckets": 27,
   "diamantes": 0
  }
 },
 {
  "id": "table_plasto_bigsquare",
  "nome": "Mesa grande de plástico",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 18,
   "duckets": 54,
   "diamantes": 0
  }
 },
 {
  "id": "shelves_basic",
  "nome": "Estante simples",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 14,
   "duckets": 42,
   "diamantes": 0
  }
 },
 {
  "id": "divider_nor1",
  "nome": "Divisória Norja",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 8,
   "duckets": 24,
   "diamantes": 0
  }
 },
 {
  "id": "divider_silo1",
  "nome": "Divisória Silo",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 8,
   "duckets": 24,
   "diamantes": 0
  }
 },
 {
  "id": "divider_arm1",
  "nome": "Divisória moderna",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 8,
   "duckets": 24,
   "diamantes": 0
  }
 },
 {
  "id": "divider_poly3",
  "nome": "Divisória Polyfon",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 11,
   "duckets": 33,
   "diamantes": 0
  }
 },
 {
  "id": "glass_stool",
  "nome": "Banqueta de vidro",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "heartsofa",
  "nome": "Sofá coração",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "uni_ottoman",
  "nome": "Puff redondo",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 4,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "uni_chair",
  "nome": "Cadeira universitária",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "uni_bed",
  "nome": "Cama universitária",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 3,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": true,
  "preco": {
   "moedas": 27,
   "duckets": 81,
   "diamantes": 0
  }
 },
 {
  "id": "uni_hipbed",
  "nome": "Cama descolada",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 3,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": true,
  "preco": {
   "moedas": 27,
   "duckets": 81,
   "diamantes": 0
  }
 },
 {
  "id": "uni_messbed",
  "nome": "Cama bagunçada",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 3,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": true,
  "preco": {
   "moedas": 27,
   "duckets": 81,
   "diamantes": 0
  }
 },
 {
  "id": "uni_messwardrobe",
  "nome": "Guarda-roupa bagunçado",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 14,
   "duckets": 42,
   "diamantes": 0
  }
 },
 {
  "id": "uni_laptop",
  "nome": "Notebook",
  "tema": "Eletrônicos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "uni_gamerdesk",
  "nome": "Mesa gamer",
  "tema": "Eletrônicos",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 12,
   "duckets": 36,
   "diamantes": 0
  }
 },
 {
  "id": "uni_projector",
  "nome": "Projetor universitário",
  "tema": "Eletrônicos",
  "largura": 3,
  "profundidade": 3,
  "bloqueia": true,
  "direcao": 4,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 34,
   "duckets": 102,
   "diamantes": 0
  }
 },
 {
  "id": "uni_fridge",
  "nome": "Geladeira universitária",
  "tema": "Cozinha",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 28,
   "duckets": 84,
   "diamantes": 0
  }
 },
 {
  "id": "uni_pizza",
  "nome": "Pizza na caixa",
  "tema": "Cozinha",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 6,
   "duckets": 18,
   "diamantes": 0
  }
 },
 {
  "id": "uni_snacks",
  "nome": "Salgadinhos",
  "tema": "Cozinha",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 6,
   "duckets": 18,
   "diamantes": 0
  }
 },
 {
  "id": "uni_drinks",
  "nome": "Bebidas",
  "tema": "Cozinha",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "uni_plush1",
  "nome": "Pelúcia",
  "tema": "Enfeites e lazer",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "uni_plush2",
  "nome": "Pelúcia 2",
  "tema": "Enfeites e lazer",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "uni_owl",
  "nome": "Coruja de pelúcia",
  "tema": "Enfeites e lazer",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "uni_rubik",
  "nome": "Cubo mágico",
  "tema": "Enfeites e lazer",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "uni_manga",
  "nome": "Mangás",
  "tema": "Biblioteca",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "uni_hipbookcase",
  "nome": "Estante descolada",
  "tema": "Biblioteca",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 4,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 14,
   "duckets": 42,
   "diamantes": 0
  }
 },
 {
  "id": "modern_c17_sofa",
  "nome": "Sofá moderno 2017",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "modern_c17_lamp",
  "nome": "Luminária moderna 2017",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "modern_c17_bed",
  "nome": "Cama moderna 2017",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 3,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": true,
  "preco": {
   "moedas": 25,
   "duckets": 75,
   "diamantes": 0
  }
 },
 {
  "id": "modern_c17_lowtable",
  "nome": "Mesa baixa moderna",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 3,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 16,
   "duckets": 48,
   "diamantes": 0
  }
 },
 {
  "id": "modern_c17_rug",
  "nome": "Tapete moderno",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 3,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 25,
   "duckets": 75,
   "diamantes": 0
  }
 },
 {
  "id": "modern_c17_plant",
  "nome": "Planta moderna",
  "tema": "Plantas",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "modern_c17_tv",
  "nome": "TV moderna",
  "tema": "Eletrônicos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "modern_c17_desk",
  "nome": "Escrivaninha moderna",
  "tema": "Escritório",
  "largura": 1,
  "profundidade": 2,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "modern_c17_chair",
  "nome": "Cadeira moderna 2017",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "modern_c17_shelf",
  "nome": "Prateleira moderna",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 2,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "modern_c17_floorlamp",
  "nome": "Luminária de chão moderna",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "modern_c17_pillow",
  "nome": "Almofadas modernas",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "modern_c17_speakers",
  "nome": "Caixas de som modernas",
  "tema": "Eletrônicos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "hc_chr",
  "nome": "Cadeira HC",
  "tema": "Escritório",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "hc_tbl",
  "nome": "Mesa HC",
  "tema": "Escritório",
  "largura": 1,
  "profundidade": 3,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 15,
   "duckets": 45,
   "diamantes": 0
  }
 },
 {
  "id": "hc_lmp",
  "nome": "Luminária HC",
  "tema": "Escritório",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 8,
   "duckets": 24,
   "diamantes": 0
  }
 },
 {
  "id": "hc_dsk",
  "nome": "Escrivaninha HC",
  "tema": "Escritório",
  "largura": 1,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "hc_btlr",
  "nome": "Mordomo HC",
  "tema": "Enfeites e lazer",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 28,
   "duckets": 84,
   "diamantes": 0
  }
 },
 {
  "id": "hc_crtn",
  "nome": "Cortina HC",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 14,
   "duckets": 42,
   "diamantes": 0
  }
 },
 {
  "id": "hc_machine",
  "nome": "Máquina HC",
  "tema": "Eletrônicos",
  "largura": 1,
  "profundidade": 3,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 16,
   "duckets": 48,
   "diamantes": 0
  }
 },
 {
  "id": "hc_rllr",
  "nome": "Roleta HC",
  "tema": "Festa e balada",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "hc_rntgn",
  "nome": "Raio-X HC",
  "tema": "Hospital",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "hc_bigvase",
  "nome": "Vaso grande HC",
  "tema": "Plantas",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "hc_knight_1",
  "nome": "Armadura de cavaleiro",
  "tema": "Enfeites e lazer",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "hc_roundtable",
  "nome": "Mesa redonda HC",
  "tema": "Escritório",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "hc_radio",
  "nome": "Rádio HC",
  "tema": "Eletrônicos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 18,
   "duckets": 54,
   "diamantes": 0
  }
 },
 {
  "id": "hc_luggage",
  "nome": "Malas HC",
  "tema": "Enfeites e lazer",
  "largura": 1,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "hcc_stool",
  "nome": "Banqueta HC",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "exe_s_table",
  "nome": "Mesinha de escritório",
  "tema": "Escritório",
  "largura": 2,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 18,
   "duckets": 54,
   "diamantes": 0
  }
 },
 {
  "id": "exe_bardesk",
  "nome": "Balcão de escritório",
  "tema": "Escritório",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 8,
   "duckets": 24,
   "diamantes": 0
  }
 },
 {
  "id": "exe_chair2",
  "nome": "Cadeira executiva 2",
  "tema": "Escritório",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "exe_corner",
  "nome": "Canto de escritório",
  "tema": "Escritório",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 8,
   "duckets": 24,
   "diamantes": 0
  }
 },
 {
  "id": "exe_globe",
  "nome": "Globo terrestre",
  "tema": "Escritório",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "exe_gate",
  "nome": "Portão de escritório",
  "tema": "Escritório",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 11,
   "duckets": 33,
   "diamantes": 0
  }
 },
 {
  "id": "exe_cubelight",
  "nome": "Luz cúbica de escritório",
  "tema": "Escritório",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 8,
   "duckets": 24,
   "diamantes": 0
  }
 },
 {
  "id": "exe_light",
  "nome": "Luminária de escritório",
  "tema": "Escritório",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 8,
   "duckets": 24,
   "diamantes": 0
  }
 },
 {
  "id": "exe_wrkdesk",
  "nome": "Mesa de trabalho",
  "tema": "Escritório",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "exe_glassdvdr",
  "nome": "Divisória de vidro",
  "tema": "Escritório",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 11,
   "duckets": 33,
   "diamantes": 0
  }
 },
 {
  "id": "computer_old",
  "nome": "Computador antigo",
  "tema": "Eletrônicos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "steampunk_computer",
  "nome": "Computador steampunk",
  "tema": "Eletrônicos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "ktchn_desk",
  "nome": "Bancada de cozinha",
  "tema": "Cozinha",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 12,
   "duckets": 36,
   "diamantes": 0
  }
 },
 {
  "id": "ktchn10_stove",
  "nome": "Fogão clássico",
  "tema": "Cozinha",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 12,
   "duckets": 36,
   "diamantes": 0
  }
 },
 {
  "id": "ktchn10_sink",
  "nome": "Pia clássica",
  "tema": "Cozinha",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "ktchn_c15_table_g",
  "nome": "Mesa de cozinha verde",
  "tema": "Cozinha",
  "largura": 2,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 18,
   "duckets": 54,
   "diamantes": 0
  }
 },
 {
  "id": "ktchn_c15_chair_b",
  "nome": "Cadeira de cozinha azul",
  "tema": "Cozinha",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "ktchn_c15_chair_g",
  "nome": "Cadeira de cozinha verde",
  "tema": "Cozinha",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "ktchn_c15_lamp_p",
  "nome": "Luminária de cozinha rosa",
  "tema": "Cozinha",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 8,
   "duckets": 24,
   "diamantes": 0
  }
 },
 {
  "id": "ktchn_c15_cereal",
  "nome": "Caixa de cereal",
  "tema": "Cozinha",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "ktchn15_cabinet",
  "nome": "Armário de cozinha de luxo",
  "tema": "Cozinha",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 4,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "messy_c21_kitchenette",
  "nome": "Cozinha compacta",
  "tema": "Cozinha",
  "largura": 1,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "bling_fridge",
  "nome": "Geladeira Bling",
  "tema": "Cozinha",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 28,
   "duckets": 84,
   "diamantes": 0
  }
 },
 {
  "id": "classic7_fridge",
  "nome": "Geladeira clássica",
  "tema": "Cozinha",
  "largura": 1,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "bathroom_bath2",
  "nome": "Banheira 2",
  "tema": "Banheiro",
  "largura": 1,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "bathroom_bath3",
  "nome": "Banheira 3",
  "tema": "Banheiro",
  "largura": 1,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "bathroom_bath4",
  "nome": "Banheira 4",
  "tema": "Banheiro",
  "largura": 1,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "bathroom_shower2",
  "nome": "Chuveiro 2",
  "tema": "Banheiro",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "bathroom_shower3",
  "nome": "Chuveiro 3",
  "tema": "Banheiro",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "bathroom_shower4",
  "nome": "Chuveiro 4",
  "tema": "Banheiro",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "bathroom_toilet2",
  "nome": "Vaso sanitário 2",
  "tema": "Banheiro",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "bathroom_toilet3",
  "nome": "Vaso sanitário 3",
  "tema": "Banheiro",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "bathroom_sinkmodule2",
  "nome": "Pia do banheiro 2",
  "tema": "Banheiro",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 4,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 28,
   "duckets": 84,
   "diamantes": 0
  }
 },
 {
  "id": "bathroom_tablemodule2",
  "nome": "Balcão do banheiro 2",
  "tema": "Banheiro",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 4,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 9,
   "duckets": 27,
   "diamantes": 0
  }
 },
 {
  "id": "bling_toilet",
  "nome": "Vaso Bling",
  "tema": "Banheiro",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "bling_shwr",
  "nome": "Chuveiro Bling",
  "tema": "Banheiro",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "plant_small_cactus",
  "nome": "Cacto pequeno",
  "tema": "Plantas",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "plant_cruddy",
  "nome": "Planta murcha",
  "tema": "Plantas",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "plant_bulrush",
  "nome": "Junco",
  "tema": "Plantas",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "noob_plant",
  "nome": "Planta inicial",
  "tema": "Plantas",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "theatre_plant",
  "nome": "Planta de teatro",
  "tema": "Plantas",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "bling11_plant",
  "nome": "Planta Bling",
  "tema": "Plantas",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "garden_orchtree",
  "nome": "Árvore do jardim",
  "tema": "Jardim e parque",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "garden_jungle",
  "nome": "Planta da selva",
  "tema": "Jardim e parque",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "garden_flytrap",
  "nome": "Planta carnívora",
  "tema": "Jardim e parque",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "garden_c15_toolshed",
  "nome": "Galpão de ferramentas",
  "tema": "Jardim e parque",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "garden15_lawnmower",
  "nome": "Cortador de grama",
  "tema": "Jardim e parque",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "pcnc_fountain",
  "nome": "Fonte do parque",
  "tema": "Jardim e parque",
  "largura": 4,
  "profundidade": 4,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 55,
   "duckets": 110,
   "diamantes": 1
  }
 },
 {
  "id": "pcnc_gazebo",
  "nome": "Quiosque do parque",
  "tema": "Jardim e parque",
  "largura": 5,
  "profundidade": 5,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 82,
   "duckets": 164,
   "diamantes": 1
  }
 },
 {
  "id": "pcnc_tree",
  "nome": "Árvore do parque",
  "tema": "Jardim e parque",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "pcnc_redbench",
  "nome": "Banco vermelho do parque",
  "tema": "Jardim e parque",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "pcnc_wbench",
  "nome": "Banco de madeira do parque",
  "tema": "Jardim e parque",
  "largura": 3,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 16,
   "duckets": 48,
   "diamantes": 0
  }
 },
 {
  "id": "pcnc_bbq",
  "nome": "Churrasqueira do parque",
  "tema": "Jardim e parque",
  "largura": 2,
  "profundidade": 3,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 25,
   "duckets": 75,
   "diamantes": 0
  }
 },
 {
  "id": "bohogarden_c21_rattantable",
  "nome": "Mesa de vime",
  "tema": "Jardim e parque",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "bohogarden_c21_snakeplant",
  "nome": "Espada-de-são-jorge",
  "tema": "Plantas",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "bohogarden_c21_cheeseplant",
  "nome": "Costela-de-adão",
  "tema": "Plantas",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "bohogarden_c21_fireheater",
  "nome": "Aquecedor de jardim",
  "tema": "Jardim e parque",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "bohogarden_c21_hanginglantern",
  "nome": "Lanterna pendurada",
  "tema": "Jardim e parque",
  "largura": 1,
  "profundidade": 2,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "party_seat",
  "nome": "Assento de festa",
  "tema": "Festa e balada",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "party_djtable",
  "nome": "Mesa de DJ da festa",
  "tema": "Festa e balada",
  "largura": 1,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "party_table",
  "nome": "Mesa de festa",
  "tema": "Festa e balada",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 9,
   "duckets": 27,
   "diamantes": 0
  }
 },
 {
  "id": "party_barcorn",
  "nome": "Canto do bar da festa",
  "tema": "Festa e balada",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 9,
   "duckets": 27,
   "diamantes": 0
  }
 },
 {
  "id": "party_block",
  "nome": "Bloco de festa",
  "tema": "Festa e balada",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "party_beamer",
  "nome": "Projetor de festa",
  "tema": "Festa e balada",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "party_lantern",
  "nome": "Lanterna de festa",
  "tema": "Festa e balada",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 8,
   "duckets": 24,
   "diamantes": 0
  }
 },
 {
  "id": "bling_chair_a",
  "nome": "Cadeira Bling A",
  "tema": "Festa e balada",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "bling_chair_b",
  "nome": "Cadeira Bling B",
  "tema": "Festa e balada",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "bling_sofa",
  "nome": "Sofá Bling",
  "tema": "Festa e balada",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "bling_bed",
  "nome": "Cama Bling",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 3,
  "bloqueia": true,
  "direcao": 2,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 36,
   "duckets": 108,
   "diamantes": 0
  }
 },
 {
  "id": "bling11_sofa",
  "nome": "Sofá Bling 11",
  "tema": "Festa e balada",
  "largura": 3,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "bling11_rug1",
  "nome": "Tapete Bling 1",
  "tema": "Festa e balada",
  "largura": 2,
  "profundidade": 2,
  "bloqueia": false,
  "direcao": 4,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 18,
   "duckets": 54,
   "diamantes": 0
  }
 },
 {
  "id": "bling11_statue1",
  "nome": "Estátua Bling",
  "tema": "Enfeites e lazer",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "diner_shaker",
  "nome": "Coqueteleira de lanchonete",
  "tema": "Restaurante e cafeteria",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "diner_tray_4",
  "nome": "Bandeja de lanchonete 4",
  "tema": "Restaurante e cafeteria",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 6,
   "duckets": 18,
   "diamantes": 0
  }
 },
 {
  "id": "diner_tray_6",
  "nome": "Bandeja de lanchonete 6",
  "tema": "Restaurante e cafeteria",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 6,
   "duckets": 18,
   "diamantes": 0
  }
 },
 {
  "id": "dessertcafe_c17_coffeetable",
  "nome": "Mesinha da cafeteria de sobremesas",
  "tema": "Restaurante e cafeteria",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "dessertcafe_c17_froyo",
  "nome": "Iogurte gelado",
  "tema": "Restaurante e cafeteria",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "boutique_table1",
  "nome": "Mesa da boutique",
  "tema": "Loja e recepção",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 11,
   "duckets": 33,
   "diamantes": 0
  }
 },
 {
  "id": "boutique_sofa1",
  "nome": "Sofá da boutique",
  "tema": "Loja e recepção",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "boutique_sofa2",
  "nome": "Sofá da boutique 2",
  "tema": "Loja e recepção",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "boutique_changing1",
  "nome": "Provador da boutique",
  "tema": "Loja e recepção",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "school_table",
  "nome": "Mesa escolar",
  "tema": "Escola",
  "largura": 3,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 24,
   "duckets": 72,
   "diamantes": 0
  }
 },
 {
  "id": "school_locker_b",
  "nome": "Armário escolar azul",
  "tema": "Escola",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "school_locker_r",
  "nome": "Armário escolar vermelho",
  "tema": "Escola",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "school_locker_g",
  "nome": "Armário escolar verde",
  "tema": "Escola",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 4,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "school_chair_b",
  "nome": "Cadeira escolar azul",
  "tema": "Escola",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "school_chair_g",
  "nome": "Cadeira escolar verde",
  "tema": "Escola",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "school_chairgold",
  "nome": "Cadeira escolar dourada",
  "tema": "Escola",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "school_coatrack_g",
  "nome": "Cabideiro escolar verde",
  "tema": "Escola",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "school_gate",
  "nome": "Portão da escola",
  "tema": "Escola",
  "largura": 3,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 16,
   "duckets": 48,
   "diamantes": 0
  }
 },
 {
  "id": "school_cafe",
  "nome": "Cantina da escola",
  "tema": "Escola",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "school_c22_cafe",
  "nome": "Cantina nova da escola",
  "tema": "Escola",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "school_c22_coatrack",
  "nome": "Cabideiro novo da escola",
  "tema": "Escola",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "hosptl_bbag",
  "nome": "Bolsa de sangue",
  "tema": "Hospital",
  "largura": 1,
  "profundidade": 3,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": true,
  "preco": {
   "moedas": 27,
   "duckets": 81,
   "diamantes": 0
  }
 },
 {
  "id": "army_c15_cabinet",
  "nome": "Armário do exército",
  "tema": "Hospital",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 4,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 11,
   "duckets": 33,
   "diamantes": 0
  }
 },
 {
  "id": "army_c15_bookshelf",
  "nome": "Estante do exército",
  "tema": "Biblioteca",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 4,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 14,
   "duckets": 42,
   "diamantes": 0
  }
 },
 {
  "id": "classic9_bookshelf",
  "nome": "Estante clássica de livros",
  "tema": "Biblioteca",
  "largura": 1,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "classic9_books",
  "nome": "Livros clássicos",
  "tema": "Biblioteca",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "stories_sch_bookshelf",
  "nome": "Estante de histórias",
  "tema": "Biblioteca",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 14,
   "duckets": 42,
   "diamantes": 0
  }
 },
 {
  "id": "art_c20_shelves",
  "nome": "Estante de arte",
  "tema": "Biblioteca",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "art_c20_desk",
  "nome": "Mesa de desenho",
  "tema": "Escola",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "art_c20_chair",
  "nome": "Cadeira de arte",
  "tema": "Escola",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "art_c20_easel",
  "nome": "Cavalete de pintura",
  "tema": "Escola",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "art_c20_canvas",
  "nome": "Tela de pintura",
  "tema": "Escola",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "art_c20_sofa",
  "nome": "Sofá de arte",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "art_c20_rug",
  "nome": "Tapete de arte",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 3,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 25,
   "duckets": 75,
   "diamantes": 0
  }
 },
 {
  "id": "art_c20_plant",
  "nome": "Planta de arte",
  "tema": "Plantas",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "bw_sofa",
  "nome": "Sofá de praia",
  "tema": "Piscina e praia",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "bw_chair",
  "nome": "Cadeira de praia",
  "tema": "Piscina e praia",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "bw_table",
  "nome": "Mesa de praia",
  "tema": "Piscina e praia",
  "largura": 2,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 18,
   "duckets": 54,
   "diamantes": 0
  }
 },
 {
  "id": "bw_sboard",
  "nome": "Prancha de surfe",
  "tema": "Piscina e praia",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "bw_boat",
  "nome": "Barco",
  "tema": "Piscina e praia",
  "largura": 2,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 4,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 16,
   "duckets": 48,
   "diamantes": 0
  }
 },
 {
  "id": "bw_croc",
  "nome": "Crocodilo inflável",
  "tema": "Piscina e praia",
  "largura": 1,
  "profundidade": 3,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 16,
   "duckets": 48,
   "diamantes": 0
  }
 },
 {
  "id": "bw_lgchair",
  "nome": "Cadeira salva-vidas",
  "tema": "Piscina e praia",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "summer_raft1",
  "nome": "Balsa de verão",
  "tema": "Piscina e praia",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "summer_icebox",
  "nome": "Caixa térmica",
  "tema": "Piscina e praia",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 28,
   "duckets": 84,
   "diamantes": 0
  }
 },
 {
  "id": "olympics_c16_counter",
  "nome": "Balcão olímpico",
  "tema": "Academia",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 4,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 12,
   "duckets": 36,
   "diamantes": 0
  }
 },
 {
  "id": "olympics_c16_softmat",
  "nome": "Colchonete",
  "tema": "Academia",
  "largura": 2,
  "profundidade": 2,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 18,
   "duckets": 54,
   "diamantes": 0
  }
 },
 {
  "id": "olympics_c16_pommel",
  "nome": "Cavalo de ginástica",
  "tema": "Academia",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "olympics_c16_saladbar",
  "nome": "Bar de saladas",
  "tema": "Academia",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "olympics_c16_table",
  "nome": "Mesa olímpica",
  "tema": "Academia",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 12,
   "duckets": 36,
   "diamantes": 0
  }
 },
 {
  "id": "olympics_c16_bbeam",
  "nome": "Trave de equilíbrio",
  "tema": "Academia",
  "largura": 3,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 16,
   "duckets": 48,
   "diamantes": 0
  }
 },
 {
  "id": "fball_ball2",
  "nome": "Bola de futebol 2",
  "tema": "Academia",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 23,
   "duckets": 69,
   "diamantes": 0
  }
 },
 {
  "id": "fball_counter",
  "nome": "Balcão do futebol",
  "tema": "Academia",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 26,
   "duckets": 78,
   "diamantes": 0
  }
 },
 {
  "id": "fball_goldenboot",
  "nome": "Chuteira de ouro",
  "tema": "Enfeites e lazer",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "chess_w_queen",
  "nome": "Rainha branca de xadrez",
  "tema": "Enfeites e lazer",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "chess_b_king",
  "nome": "Rei preto de xadrez",
  "tema": "Enfeites e lazer",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "chess_w_knight",
  "nome": "Cavalo branco de xadrez",
  "tema": "Enfeites e lazer",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "chess_b_pawn",
  "nome": "Peão preto de xadrez",
  "tema": "Enfeites e lazer",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "theatre_stage",
  "nome": "Palco de teatro",
  "tema": "Cinema",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "theatre_chair",
  "nome": "Cadeira de teatro",
  "tema": "Cinema",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "theatre_curtain",
  "nome": "Cortina de teatro",
  "tema": "Cinema",
  "largura": 3,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 16,
   "duckets": 48,
   "diamantes": 0
  }
 },
 {
  "id": "theatre_spotlight",
  "nome": "Refletor de teatro",
  "tema": "Cinema",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "theatre_stool",
  "nome": "Banqueta de teatro",
  "tema": "Cinema",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "theatre_carpet",
  "nome": "Tapete de teatro",
  "tema": "Cinema",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "cine_star",
  "nome": "Estrela de cinema",
  "tema": "Cinema",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 23,
   "duckets": 69,
   "diamantes": 0
  }
 },
 {
  "id": "cine_tile",
  "nome": "Piso de cinema",
  "tema": "Cinema",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 9,
   "duckets": 27,
   "diamantes": 0
  }
 },
 {
  "id": "cine_platform",
  "nome": "Plataforma de cinema",
  "tema": "Cinema",
  "largura": 4,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 19,
   "duckets": 57,
   "diamantes": 0
  }
 },
 {
  "id": "xmas10_fireplace",
  "nome": "Lareira de Natal",
  "tema": "Natal",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "xmas10_present",
  "nome": "Presente de Natal",
  "tema": "Natal",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "xmas08_chair",
  "nome": "Cadeira de Natal",
  "tema": "Natal",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "xmas08_table",
  "nome": "Mesa de Natal",
  "tema": "Natal",
  "largura": 2,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 18,
   "duckets": 54,
   "diamantes": 0
  }
 },
 {
  "id": "xmas08_icetree",
  "nome": "Árvore de gelo",
  "tema": "Natal",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "xmas_snow",
  "nome": "Neve",
  "tema": "Natal",
  "largura": 2,
  "profundidade": 2,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 19,
   "duckets": 57,
   "diamantes": 0
  }
 },
 {
  "id": "hween09_chair",
  "nome": "Cadeira de Halloween",
  "tema": "Halloween",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "hween09_table",
  "nome": "Mesa de Halloween",
  "tema": "Halloween",
  "largura": 1,
  "profundidade": 3,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 16,
   "duckets": 48,
   "diamantes": 0
  }
 },
 {
  "id": "hween09_tv",
  "nome": "TV de Halloween",
  "tema": "Halloween",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "hween09_ghost",
  "nome": "Fantasma",
  "tema": "Halloween",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "hween08_bed",
  "nome": "Cama de Halloween",
  "tema": "Halloween",
  "largura": 1,
  "profundidade": 3,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": true,
  "preco": {
   "moedas": 27,
   "duckets": 81,
   "diamantes": 0
  }
 },
 {
  "id": "hween08_bath",
  "nome": "Banheira de Halloween",
  "tema": "Halloween",
  "largura": 1,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "easter11_basket",
  "nome": "Cesta de Páscoa",
  "tema": "Páscoa",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "easter13_stage_1",
  "nome": "Palco de Páscoa",
  "tema": "Páscoa",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "val_cauldron",
  "nome": "Caldeirão do amor",
  "tema": "Namorados",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 28,
   "duckets": 84,
   "diamantes": 0
  }
 },
 {
  "id": "val_choco",
  "nome": "Chocolate dos namorados",
  "tema": "Namorados",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "val_basket",
  "nome": "Cesta dos namorados",
  "tema": "Namorados",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "carpet_valentine",
  "nome": "Tapete dos namorados",
  "tema": "Namorados",
  "largura": 2,
  "profundidade": 7,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 49,
   "duckets": 98,
   "diamantes": 1
  }
 },
 {
  "id": "arabian_rug",
  "nome": "Tapete árabe",
  "tema": "Enfeites e lazer",
  "largura": 3,
  "profundidade": 5,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 51,
   "duckets": 102,
   "diamantes": 1
  }
 },
 {
  "id": "rare_snowrug",
  "nome": "Tapete de neve raro",
  "tema": "Enfeites e lazer",
  "largura": 2,
  "profundidade": 2,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 19,
   "duckets": 57,
   "diamantes": 0
  }
 },
 {
  "id": "rare_moonrug",
  "nome": "Tapete da lua raro",
  "tema": "Enfeites e lazer",
  "largura": 2,
  "profundidade": 2,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 19,
   "duckets": 57,
   "diamantes": 0
  }
 },
 {
  "id": "gothic_carpet",
  "nome": "Tapete gótico",
  "tema": "Enfeites e lazer",
  "largura": 2,
  "profundidade": 4,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 31,
   "duckets": 93,
   "diamantes": 0
  }
 },
 {
  "id": "carpet_polar",
  "nome": "Tapete polar",
  "tema": "Enfeites e lazer",
  "largura": 2,
  "profundidade": 3,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 24,
   "duckets": 72,
   "diamantes": 0
  }
 },
 {
  "id": "doormat_plain",
  "nome": "Capacho",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 9,
   "duckets": 27,
   "diamantes": 0
  }
 },
 {
  "id": "doormat_love",
  "nome": "Capacho do amor",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 9,
   "duckets": 27,
   "diamantes": 0
  }
 },
 {
  "id": "jp_tatami",
  "nome": "Tatame japonês",
  "tema": "Temático japonês",
  "largura": 2,
  "profundidade": 2,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 18,
   "duckets": 54,
   "diamantes": 0
  }
 },
 {
  "id": "jp_bamboo",
  "nome": "Bambu japonês",
  "tema": "Temático japonês",
  "largura": 2,
  "profundidade": 2,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 19,
   "duckets": 57,
   "diamantes": 0
  }
 },
 {
  "id": "jp_lantern",
  "nome": "Lanterna japonesa",
  "tema": "Temático japonês",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 8,
   "duckets": 24,
   "diamantes": 0
  }
 },
 {
  "id": "jp_table",
  "nome": "Mesa japonesa",
  "tema": "Temático japonês",
  "largura": 2,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 18,
   "duckets": 54,
   "diamantes": 0
  }
 },
 {
  "id": "jp_bed",
  "nome": "Cama japonesa",
  "tema": "Temático japonês",
  "largura": 2,
  "profundidade": 3,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": true,
  "preco": {
   "moedas": 36,
   "duckets": 108,
   "diamantes": 0
  }
 },
 {
  "id": "jp_divider",
  "nome": "Divisória japonesa",
  "tema": "Temático japonês",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 8,
   "duckets": 24,
   "diamantes": 0
  }
 },
 {
  "id": "jp_gate",
  "nome": "Portão japonês",
  "tema": "Temático japonês",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 11,
   "duckets": 33,
   "diamantes": 0
  }
 },
 {
  "id": "jp_pillow",
  "nome": "Almofada japonesa",
  "tema": "Temático japonês",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "greek_seat",
  "nome": "Assento grego",
  "tema": "Temático grego",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "greek_gate",
  "nome": "Portão grego",
  "tema": "Temático grego",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 14,
   "duckets": 42,
   "diamantes": 0
  }
 },
 {
  "id": "greek_c19_table",
  "nome": "Mesa grega",
  "tema": "Temático grego",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 9,
   "duckets": 27,
   "diamantes": 0
  }
 },
 {
  "id": "greek_c19_chair",
  "nome": "Cadeira grega",
  "tema": "Temático grego",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "greek_c19_vase1",
  "nome": "Vaso grego",
  "tema": "Temático grego",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "bazaar_c17_camel",
  "nome": "Camelo do bazar",
  "tema": "Temático bazar",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 4,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "bazaar_c17_rugblue",
  "nome": "Tapete azul do bazar",
  "tema": "Temático bazar",
  "largura": 3,
  "profundidade": 2,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 25,
   "duckets": 75,
   "diamantes": 0
  }
 },
 {
  "id": "bazaar_c17_pots",
  "nome": "Potes do bazar",
  "tema": "Temático bazar",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "bazaar_c17_fruitbasket",
  "nome": "Cesta de frutas do bazar",
  "tema": "Temático bazar",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 6,
   "duckets": 18,
   "diamantes": 0
  }
 },
 {
  "id": "attic15_cabinet",
  "nome": "Armário do sótão",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 4,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "attic15_sofa",
  "nome": "Sofá do sótão",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "attic15_chair",
  "nome": "Cadeira do sótão",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 7,
   "duckets": 21,
   "diamantes": 0
  }
 },
 {
  "id": "attic15_bigtable",
  "nome": "Mesa grande do sótão",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 4,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 12,
   "duckets": 36,
   "diamantes": 0
  }
 },
 {
  "id": "attic15_lamp",
  "nome": "Luminária do sótão",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 4,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 8,
   "duckets": 24,
   "diamantes": 0
  }
 },
 {
  "id": "attic15_telescope",
  "nome": "Telescópio",
  "tema": "Enfeites e lazer",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "attic15_chest",
  "nome": "Baú do sótão",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "attic15_box",
  "nome": "Caixa do sótão",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 4,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "classic1_chair",
  "nome": "Cadeira clássica",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "classic1_table1",
  "nome": "Mesa clássica",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "classic1_sofa",
  "nome": "Sofá clássico",
  "tema": "Casa e quartos",
  "largura": 3,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 16,
   "duckets": 48,
   "diamantes": 0
  }
 },
 {
  "id": "classic1_lamp",
  "nome": "Luminária clássica",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "classic1_shelf",
  "nome": "Estante clássica",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "classic1_desk",
  "nome": "Escrivaninha clássica",
  "tema": "Escritório",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "classic1_plant",
  "nome": "Planta clássica",
  "tema": "Plantas",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "classic2_trashcan",
  "nome": "Lixeira clássica",
  "tema": "Cozinha",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 4,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "neonpunk_c20_bed",
  "nome": "Cama neon",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 3,
  "bloqueia": true,
  "direcao": 2,
  "sentar": false,
  "deitar": true,
  "preco": {
   "moedas": 25,
   "duckets": 75,
   "diamantes": 0
  }
 },
 {
  "id": "neonpunk_c20_table",
  "nome": "Mesa neon",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "neonpunk_c20_stool",
  "nome": "Banqueta neon",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": true,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "neonpunk_c20_lamp",
  "nome": "Luminária neon",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "neonpunk_c20_carpet",
  "nome": "Tapete neon",
  "tema": "Casa e quartos",
  "largura": 4,
  "profundidade": 4,
  "bloqueia": false,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 55,
   "duckets": 110,
   "diamantes": 1
  }
 },
 {
  "id": "neonpunk_c20_cupboard",
  "nome": "Armário neon",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 10,
   "duckets": 30,
   "diamantes": 0
  }
 },
 {
  "id": "neonpunk_c20_dresser",
  "nome": "Cômoda neon",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "romantique_c15_dresser",
  "nome": "Cômoda romântica",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 4,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "val_c18_wardrobe",
  "nome": "Guarda-roupa dos namorados",
  "tema": "Casa e quartos",
  "largura": 1,
  "profundidade": 2,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 },
 {
  "id": "celestial_c19_wardrobe",
  "nome": "Guarda-roupa celestial",
  "tema": "Casa e quartos",
  "largura": 2,
  "profundidade": 1,
  "bloqueia": true,
  "direcao": 0,
  "sentar": false,
  "deitar": false,
  "preco": {
   "moedas": 13,
   "duckets": 39,
   "diamantes": 0
  }
 }
];

export const CATALOGO_EXTRA_GRUPOS = [
 {
  "grupo": "Casa e quartos",
  "itens": [
   "couch_norja",
   "solarium_norja",
   "shelves_silo",
   "table_silo_med",
   "sofa_silo",
   "sofachair_silo",
   "bed_silo_two",
   "table_silo_small",
   "barchair_silo",
   "silo_studydesk",
   "bed_armas_two",
   "table_armas",
   "small_table_armas",
   "small_chair_armas",
   "fireplace_armas",
   "bar_armas",
   "lamp2_armas",
   "table_polyfon_small",
   "chair_polyfon",
   "table_polyfon_med",
   "sofachair_polyfon",
   "sofa_polyfon",
   "bed_polyfon",
   "fireplace_polyfon",
   "bar_polyfon",
   "table_polyfon",
   "bed_trad",
   "bed_budget",
   "chair_plasto",
   "chair_plasty",
   "table_plasto_4leg",
   "table_plasto_square",
   "table_plasto_bigsquare",
   "shelves_basic",
   "divider_nor1",
   "divider_silo1",
   "divider_arm1",
   "divider_poly3",
   "glass_stool",
   "heartsofa",
   "uni_ottoman",
   "uni_chair",
   "uni_bed",
   "uni_hipbed",
   "uni_messbed",
   "uni_messwardrobe",
   "modern_c17_sofa",
   "modern_c17_lamp",
   "modern_c17_bed",
   "modern_c17_lowtable",
   "modern_c17_rug",
   "modern_c17_chair",
   "modern_c17_shelf",
   "modern_c17_floorlamp",
   "modern_c17_pillow",
   "hc_crtn",
   "hcc_stool",
   "bling_bed",
   "art_c20_sofa",
   "art_c20_rug",
   "doormat_plain",
   "doormat_love",
   "attic15_cabinet",
   "attic15_sofa",
   "attic15_chair",
   "attic15_bigtable",
   "attic15_lamp",
   "attic15_chest",
   "attic15_box",
   "classic1_chair",
   "classic1_table1",
   "classic1_sofa",
   "classic1_lamp",
   "classic1_shelf",
   "neonpunk_c20_bed",
   "neonpunk_c20_table",
   "neonpunk_c20_stool",
   "neonpunk_c20_lamp",
   "neonpunk_c20_carpet",
   "neonpunk_c20_cupboard",
   "neonpunk_c20_dresser",
   "romantique_c15_dresser",
   "val_c18_wardrobe",
   "celestial_c19_wardrobe"
  ]
 },
 {
  "grupo": "Eletrônicos",
  "itens": [
   "uni_laptop",
   "uni_gamerdesk",
   "uni_projector",
   "modern_c17_tv",
   "modern_c17_speakers",
   "hc_machine",
   "hc_radio",
   "computer_old",
   "steampunk_computer"
  ]
 },
 {
  "grupo": "Cozinha",
  "itens": [
   "uni_fridge",
   "uni_pizza",
   "uni_snacks",
   "uni_drinks",
   "ktchn_desk",
   "ktchn10_stove",
   "ktchn10_sink",
   "ktchn_c15_table_g",
   "ktchn_c15_chair_b",
   "ktchn_c15_chair_g",
   "ktchn_c15_lamp_p",
   "ktchn_c15_cereal",
   "ktchn15_cabinet",
   "messy_c21_kitchenette",
   "bling_fridge",
   "classic7_fridge",
   "classic2_trashcan"
  ]
 },
 {
  "grupo": "Enfeites e lazer",
  "itens": [
   "uni_plush1",
   "uni_plush2",
   "uni_owl",
   "uni_rubik",
   "hc_btlr",
   "hc_knight_1",
   "hc_luggage",
   "bling11_statue1",
   "fball_goldenboot",
   "chess_w_queen",
   "chess_b_king",
   "chess_w_knight",
   "chess_b_pawn",
   "arabian_rug",
   "rare_snowrug",
   "rare_moonrug",
   "gothic_carpet",
   "carpet_polar",
   "attic15_telescope"
  ]
 },
 {
  "grupo": "Biblioteca",
  "itens": [
   "uni_manga",
   "uni_hipbookcase",
   "army_c15_bookshelf",
   "classic9_bookshelf",
   "classic9_books",
   "stories_sch_bookshelf",
   "art_c20_shelves"
  ]
 },
 {
  "grupo": "Plantas",
  "itens": [
   "modern_c17_plant",
   "hc_bigvase",
   "plant_small_cactus",
   "plant_cruddy",
   "plant_bulrush",
   "noob_plant",
   "theatre_plant",
   "bling11_plant",
   "bohogarden_c21_snakeplant",
   "bohogarden_c21_cheeseplant",
   "art_c20_plant",
   "classic1_plant"
  ]
 },
 {
  "grupo": "Escritório",
  "itens": [
   "modern_c17_desk",
   "hc_chr",
   "hc_tbl",
   "hc_lmp",
   "hc_dsk",
   "hc_roundtable",
   "exe_s_table",
   "exe_bardesk",
   "exe_chair2",
   "exe_corner",
   "exe_globe",
   "exe_gate",
   "exe_cubelight",
   "exe_light",
   "exe_wrkdesk",
   "exe_glassdvdr",
   "classic1_desk"
  ]
 },
 {
  "grupo": "Festa e balada",
  "itens": [
   "hc_rllr",
   "party_seat",
   "party_djtable",
   "party_table",
   "party_barcorn",
   "party_block",
   "party_beamer",
   "party_lantern",
   "bling_chair_a",
   "bling_chair_b",
   "bling_sofa",
   "bling11_sofa",
   "bling11_rug1"
  ]
 },
 {
  "grupo": "Hospital",
  "itens": [
   "hc_rntgn",
   "hosptl_bbag",
   "army_c15_cabinet"
  ]
 },
 {
  "grupo": "Banheiro",
  "itens": [
   "bathroom_bath2",
   "bathroom_bath3",
   "bathroom_bath4",
   "bathroom_shower2",
   "bathroom_shower3",
   "bathroom_shower4",
   "bathroom_toilet2",
   "bathroom_toilet3",
   "bathroom_sinkmodule2",
   "bathroom_tablemodule2",
   "bling_toilet",
   "bling_shwr"
  ]
 },
 {
  "grupo": "Jardim e parque",
  "itens": [
   "garden_orchtree",
   "garden_jungle",
   "garden_flytrap",
   "garden_c15_toolshed",
   "garden15_lawnmower",
   "pcnc_fountain",
   "pcnc_gazebo",
   "pcnc_tree",
   "pcnc_redbench",
   "pcnc_wbench",
   "pcnc_bbq",
   "bohogarden_c21_rattantable",
   "bohogarden_c21_fireheater",
   "bohogarden_c21_hanginglantern"
  ]
 },
 {
  "grupo": "Restaurante e cafeteria",
  "itens": [
   "diner_shaker",
   "diner_tray_4",
   "diner_tray_6",
   "dessertcafe_c17_coffeetable",
   "dessertcafe_c17_froyo"
  ]
 },
 {
  "grupo": "Loja e recepção",
  "itens": [
   "boutique_table1",
   "boutique_sofa1",
   "boutique_sofa2",
   "boutique_changing1"
  ]
 },
 {
  "grupo": "Escola",
  "itens": [
   "school_table",
   "school_locker_b",
   "school_locker_r",
   "school_locker_g",
   "school_chair_b",
   "school_chair_g",
   "school_chairgold",
   "school_coatrack_g",
   "school_gate",
   "school_cafe",
   "school_c22_cafe",
   "school_c22_coatrack",
   "art_c20_desk",
   "art_c20_chair",
   "art_c20_easel",
   "art_c20_canvas"
  ]
 },
 {
  "grupo": "Piscina e praia",
  "itens": [
   "bw_sofa",
   "bw_chair",
   "bw_table",
   "bw_sboard",
   "bw_boat",
   "bw_croc",
   "bw_lgchair",
   "summer_raft1",
   "summer_icebox"
  ]
 },
 {
  "grupo": "Academia",
  "itens": [
   "olympics_c16_counter",
   "olympics_c16_softmat",
   "olympics_c16_pommel",
   "olympics_c16_saladbar",
   "olympics_c16_table",
   "olympics_c16_bbeam",
   "fball_ball2",
   "fball_counter"
  ]
 },
 {
  "grupo": "Cinema",
  "itens": [
   "theatre_stage",
   "theatre_chair",
   "theatre_curtain",
   "theatre_spotlight",
   "theatre_stool",
   "theatre_carpet",
   "cine_star",
   "cine_tile",
   "cine_platform"
  ]
 },
 {
  "grupo": "Natal",
  "itens": [
   "xmas10_fireplace",
   "xmas10_present",
   "xmas08_chair",
   "xmas08_table",
   "xmas08_icetree",
   "xmas_snow"
  ]
 },
 {
  "grupo": "Halloween",
  "itens": [
   "hween09_chair",
   "hween09_table",
   "hween09_tv",
   "hween09_ghost",
   "hween08_bed",
   "hween08_bath"
  ]
 },
 {
  "grupo": "Páscoa",
  "itens": [
   "easter11_basket",
   "easter13_stage_1"
  ]
 },
 {
  "grupo": "Namorados",
  "itens": [
   "val_cauldron",
   "val_choco",
   "val_basket",
   "carpet_valentine"
  ]
 },
 {
  "grupo": "Temático japonês",
  "itens": [
   "jp_tatami",
   "jp_bamboo",
   "jp_lantern",
   "jp_table",
   "jp_bed",
   "jp_divider",
   "jp_gate",
   "jp_pillow"
  ]
 },
 {
  "grupo": "Temático grego",
  "itens": [
   "greek_seat",
   "greek_gate",
   "greek_c19_table",
   "greek_c19_chair",
   "greek_c19_vase1"
  ]
 },
 {
  "grupo": "Temático bazar",
  "itens": [
   "bazaar_c17_camel",
   "bazaar_c17_rugblue",
   "bazaar_c17_pots",
   "bazaar_c17_fruitbasket"
  ]
 }
];

// Converte para o formato do editar.mjs: [nome, rotulo, w, d, bloqueia, dir]
export function paraEditar(item) {
    return [item.id, item.nome, item.largura, item.profundidade, item.bloqueia, item.direcao];
}
export const GRUPOS_EDITAR_EXTRA = CATALOGO_EXTRA_GRUPOS.map(g => ({
    grupo: g.grupo,
    itens: g.itens.map(id => paraEditar(CATALOGO_EXTRA.find(i => i.id === id))),
}));
