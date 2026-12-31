/* Trailers oficiais do telão do cinema.
   Só trailers incorporados do YouTube, dos canais oficiais dos
   estúdios (conferidos um a um no oEmbed do YouTube em 27/12/2026).
   Nada de filme/trailer baixado ou redistribuído dentro do APK:
   o vídeo toca direto do YouTube, com a marca e os controles dele. */

export const CATEGORIAS_TRAILER = [
    { id: 'marvel', nome: 'Marvel', icone: '🦸', trailers: [
        { id: 'TcMBFSGVi1c', titulo: 'Vingadores: Ultimato', canal: 'Marvel Entertainment', cartaz: 'cine_cartaz_marvel_vingadores_ultimato', cartazId: 20001 },
        { id: 'JfVOs4VSpmA', titulo: 'Homem-Aranha: Sem Volta Para Casa', canal: 'Sony Pictures', cartaz: 'cine_cartaz_marvel_homem_aranha', cartazId: 20002 },
        { id: '73_1biulkYk', titulo: 'Deadpool & Wolverine', canal: 'Marvel Entertainment', cartaz: 'cine_cartaz_marvel_deadpool_wolverine', cartazId: 20003 },
        { id: 'u3V5KDHRQvk', titulo: 'Guardiões da Galáxia Vol. 3', canal: 'Marvel Entertainment', cartaz: 'cine_cartaz_marvel_guardioes_3', cartazId: 20004 },
    ] },
    { id: 'dc', nome: 'DC', icone: '🦇', trailers: [
        { id: 'mqqft2x_Aa4', titulo: 'Batman', canal: 'Warner Bros.', cartaz: 'cine_cartaz_dc_batman', cartazId: 20005 },
        { id: 'Ox8ZLF6cGM0', titulo: 'Superman', canal: 'DC', cartaz: 'cine_cartaz_dc_superman', cartazId: 20006 },
        { id: 'zAGVQLHvwOY', titulo: 'Coringa', canal: 'Warner Bros.', cartaz: 'cine_cartaz_dc_coringa', cartazId: 20007 },
    ] },
    { id: 'avatar', nome: 'Avatar', icone: '🌊', trailers: [
        { id: 'd9MyW72ELq0', titulo: 'Avatar: O Caminho da Água', canal: 'Avatar', cartaz: 'cine_cartaz_avatar_caminho_agua', cartazId: 20008 },
        { id: '5PSNL1qE6VY', titulo: 'Avatar', canal: '20th Century Studios', cartaz: 'cine_cartaz_avatar_1', cartazId: 20009 },
    ] },
    { id: 'terror', nome: 'Terror', icone: '👻', trailers: [
        { id: 'FnCdOQsX5kc', titulo: 'It: A Coisa', canal: 'Warner Bros.', cartaz: 'cine_cartaz_terror_it', cartazId: 20010 },
        { id: 'bMgfsdYoEEo', titulo: 'Invocação do Mal: O Último Ritual', canal: 'Warner Bros.', cartaz: 'cine_cartaz_terror_invocacao_mal', cartazId: 20011 },
        { id: 'WR7cc5t7tv8', titulo: 'Um Lugar Silencioso', canal: 'Paramount Pictures', cartaz: 'cine_cartaz_terror_lugar_silencioso', cartazId: 20012 },
    ] },
    { id: 'aventura', nome: 'Aventura', icone: '🗺️', trailers: [
        { id: '2QKg5SZ_35I', titulo: 'Jumanji: Bem-Vindo à Selva', canal: 'Sony Pictures', cartaz: 'cine_cartaz_aventura_jumanji', cartazId: 20013 },
        { id: 'RFinNxS5KN4', titulo: 'Jurassic World', canal: 'Universal Pictures', cartaz: 'cine_cartaz_aventura_jurassic_world', cartazId: 20014 },
        { id: 'eQfMbSe7F2g', titulo: 'Indiana Jones e a Relíquia do Destino', canal: 'Lucasfilm', cartaz: 'cine_cartaz_aventura_indiana_jones', cartazId: 20015 },
        { id: 'Way9Dexny3w', titulo: 'Duna: Parte Dois', canal: 'Warner Bros.', cartaz: 'cine_cartaz_aventura_duna_2', cartazId: 20016 },
    ] },
    { id: 'era-do-gelo', nome: 'Era do Gelo', icone: '🦣', trailers: [
        { id: 'e67Qtn_3hkc', titulo: 'A Era do Gelo: Ponto de Ebulição (novo!)', canal: 'Disney', cartaz: 'cine_cartaz_era_gelo_ponto_ebulicao', cartazId: 20017 },
        { id: 'Ohq6NmKMja8', titulo: 'A Era do Gelo: O Big Bang', canal: '20th Century Studios', cartaz: 'cine_cartaz_era_gelo_big_bang', cartazId: 20018 },
        { id: '6CR1QzHmoWs', titulo: 'A Era do Gelo: O Big Bang (trailer 1)', canal: '20th Century Studios', cartaz: 'cine_cartaz_era_gelo_big_bang_1', cartazId: 20019 },
    ] },
];

/* As sessões ao mesmo tempo (Crystian, 28/12/2026): 6 salas comuns
   e, além delas, 2 salas VIP. Cada sala tem seu filme, horário,
   pôster e posição própria da porta no mesmo corredor. O numero
   7/8 é só o código interno das VIPs; para a pessoa é Sala VIP 1/2. */
/* Corredor em L (28/12/2026): o corredor reto de 39 tiles cortava
   o final e escondia VIPs/banheiros. Agora Salas 1 a 5 ficam na
   parede de cima (portaY=1) e Sala 6, VIP 1, VIP 2 e banheiros na
   parede da esquerda (portaX=1), tudo cabendo inteiro na tela. */
export const SESSOES_CINEMA = [
    { numero: 1, salaId: 'cinema', categoria: 'marvel', indice: 0, horario: '14h00', portaX: 5, portaY: 1 },
    { numero: 2, salaId: 'cinema2', categoria: 'dc', indice: 0, horario: '14h20', portaX: 8, portaY: 1 },
    { numero: 3, salaId: 'cinema3', categoria: 'avatar', indice: 0, horario: '14h40', portaX: 11, portaY: 1 },
    { numero: 4, salaId: 'cinema4', categoria: 'terror', indice: 0, horario: '15h00', portaX: 14, portaY: 1 },
    { numero: 5, salaId: 'cinema5', categoria: 'aventura', indice: 1, horario: '15h20', portaX: 17, portaY: 1 },
    { numero: 6, salaId: 'cinema6', categoria: 'era-do-gelo', indice: 1, horario: '15h40', portaX: 1, portaY: 6 },
    { numero: 7, vipNumero: 1, vip: true, salaId: 'cinemaVip1', categoria: 'marvel', indice: 1, horario: '16h00', portaX: 1, portaY: 9 },
    { numero: 8, vipNumero: 2, vip: true, salaId: 'cinemaVip2', categoria: 'dc', indice: 1, horario: '16h20', portaX: 1, portaY: 12 },
];
/* Frente da porta no corredor em L: parede de cima -> (x,3);
   parede da esquerda -> (3,y). Espera é um tile atrás da frente. */
export function frentePortaCinema(item) {
    return item.portaY === 1 ? [item.portaX, 3] : [3, item.portaY];
}
export function esperaPortaCinema(item) {
    return item.portaY === 1 ? [item.portaX, 4] : [4, item.portaY];
}
export function tilesEntrarPortaCinema(item) {
    return item.portaY === 1
        ? [[item.portaX, 2], [item.portaX, 1]]
        : [[2, item.portaY], [1, item.portaY]];
}
export function nomeSalaCinema(sessao) {
    if (!sessao) return 'Sala';
    return sessao.vip ? 'Sala VIP ' + sessao.vipNumero : 'Sala ' + sessao.numero;
}
/* Banheiros grandes no mesmo corredor das portas das salas. */
export const BANHEIROS_CINEMA = [
    { id: 'banheiroCinemaM', tipo: 'masculino', nome: 'Banheiro masculino', icone: '♂️', portaX: 1, portaY: 15 },
    { id: 'banheiroCinemaF', tipo: 'feminino', nome: 'Banheiro feminino', icone: '♀️', portaX: 1, portaY: 18 },
];
export function sessaoDaSala(salaId) {
    return SESSOES_CINEMA.find(s => s.salaId === salaId) || null;
}
export function trailerDaSessao(sessao) {
    if (!sessao) return null;
    const cat = CATEGORIAS_TRAILER.find(c => c.id === sessao.categoria);
    return cat ? cat.trailers[sessao.indice % cat.trailers.length] : null;
}

/* Cartaz de cada filme: item novo a partir do cartaz original do
   jogo (cine_pstr_2), mesma moldura/tamanho/inclinação, com o
   cartaz oficial do filme dentro. Gerado por
   tools/gerar_cartazes_cinema.py; o principal troca junto com o
   trailer e os outros ficam variados, sem repetir o mesmo filme. */

function chaveFilme(t) {
    return String((t && t.titulo) || '')
        .replace(/\s*\((?:trailer\s*\d+|novo!)\)\s*$/i, '')
        .trim().toLowerCase();
}

/* Parede do cinema/saguão: um cartaz principal (o trailer atual)
   e os demais de filmes diferentes, numa seleção fixa e variada.
   Se o trailer atual for um dos fixos, aquele lugar recebe outro
   filme, para nunca aparecer o mesmo cartaz repetido lado a lado. */
export function cartazesDaParede(salaId, atual, quantidade) {
    const total = Math.max(0, Math.floor(quantidade || 0));
    if (!total) return [];
    if (salaId === 'saguao')
        return SESSOES_CINEMA.map(trailerDaSessao).filter(Boolean).slice(0, total);
    const todos = CATEGORIAS_TRAILER.flatMap(c => c.trailers);
    const principal = atual && atual.cartaz ? atual : todos[0];
    // principal no lugar mais visível da parede (sala: meio;
    // saguão: parede da esquerda, sem bilheteria na frente)
    const indicePrincipal = Math.min(salaId.startsWith('cinema') ? 1 : 5, total - 1);
    const fixos = salaId.startsWith('cinema')
        ? ['cine_cartaz_dc_batman', null, 'cine_cartaz_avatar_caminho_agua']
        : ['cine_cartaz_dc_batman', 'cine_cartaz_avatar_caminho_agua',
           'cine_cartaz_terror_it', 'cine_cartaz_aventura_jurassic_world',
           'cine_cartaz_era_gelo_big_bang', null];
    const porCartaz = new Map(todos.map(t => [t.cartaz, t]));
    const usados = new Set([chaveFilme(principal)]);
    const reservas = trailersMisturados().filter(t => {
        const chave = chaveFilme(t);
        if (usados.has(chave)) return false;
        usados.add(chave);
        return true;
    });
    usados.clear();
    usados.add(chaveFilme(principal));
    const resultado = new Array(total);
    resultado[indicePrincipal] = principal;
    for (let i = 0; i < total; i++) {
        if (i === indicePrincipal) continue;
        const fixo = porCartaz.get(fixos[i]);
        if (fixo && !usados.has(chaveFilme(fixo))) {
            resultado[i] = fixo;
            usados.add(chaveFilme(fixo));
        }
    }
    for (let i = 0; i < total; i++) {
        if (resultado[i]) continue;
        const reserva = reservas.find(t => !usados.has(chaveFilme(t)));
        resultado[i] = reserva || principal;
        if (reserva) usados.add(chaveFilme(reserva));
    }
    return resultado;
}

/* Misturado: um de cada categoria, em rodízio, sem repetir seguido. */
export function trailersMisturados() {
    const filas = CATEGORIAS_TRAILER.map(c => c.trailers.slice());
    const saida = [];
    let restam = true;
    while (restam) {
        restam = false;
        for (const fila of filas) {
            const t = fila.shift();
            if (t) { saida.push(t); restam = true; }
        }
    }
    return saida;
}

export function categoriaTrailer(id) {
    if (id === 'misturado')
        return { id: 'misturado', nome: 'Misturado', icone: '🍿', trailers: trailersMisturados() };
    return CATEGORIAS_TRAILER.find(c => c.id === id) || CATEGORIAS_TRAILER[0];
}

export function todasCategoriasTrailer() {
    return [...CATEGORIAS_TRAILER,
        { id: 'misturado', nome: 'Misturado', icone: '🍿', trailers: trailersMisturados() }];
}

/* Próximo/anterior com volta ao começo/fim da lista. */
export function indiceTrailer(lista, atual, passo) {
    const n = (lista || []).length;
    if (!n) return 0;
    return (((atual + passo) % n) + n) % n;
}

/* Duração do filme de hoje no painel da bilheteria (minutos). */
export const DURACAO_FILME = {
    'vingadores: ultimato': 181, 'homem-aranha: sem volta para casa': 148,
    'deadpool & wolverine': 128, 'guardiões da galáxia vol. 3': 150,
    'batman': 176, 'superman': 129, 'coringa': 122,
    'avatar: o caminho da água': 192, 'avatar': 162,
    'it: a coisa': 135, 'invocação do mal: o último ritual': 135,
    'um lugar silencioso': 90, 'jumanji: bem-vindo à selva': 119,
    'jurassic world': 124, 'indiana jones e a relíquia do destino': 154,
    'duna: parte dois': 166, 'a era do gelo: ponto de ebulição': 95,
    'a era do gelo: o big bang': 94,
};
export function duracaoFilme(titulo) {
    const chave = String(titulo || '').replace(/\s*\((?:trailer\s*\d+|novo!)\)\s*$/i, '').trim().toLowerCase();
    const min = DURACAO_FILME[chave] || 120;
    return Math.floor(min / 60) + 'h' + String(min % 60).padStart(2, '0') + ' (' + min + ' min)';
}
