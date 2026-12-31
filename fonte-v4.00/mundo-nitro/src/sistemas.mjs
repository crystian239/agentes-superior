// Sistemas do hotel (lógica pura, testável, sem tela): economia, emblemas,
// amigos/visita, trocas, Habbo Club/Arquiteto, eventos/competições, jogos da
// arena e do salão, pets e catálogo de sons. Tudo em português e o estado é
// serializável (JSON) para salvar no aparelho. A tela/motor só chama estas
// funções e mostra o resultado; nada aqui desenha nem finge estado.
//
// Economia de verdade do hotel: moedas, duckets e diamantes. Colocar móvel
// do inventário não cobra de novo; comprar do catálogo debita de verdade.
// Exceção do dono (pedido dele em 27/12/2026): dinheiro infinito para
// arrumar os cômodos — moedas, duckets e diamantes nunca acabam, nada é
// debitado e nenhum item fica bloqueado por preço, Clube HC ou Arquiteto.
// Funcionários/NPCs seguem com a economia normal.

export const MOEDAS = {
    moedas: { nome: 'Moedas', simbolo: '🪙' },
    duckets: { nome: 'Duckets', simbolo: '🦆' },
    diamantes: { nome: 'Diamantes', simbolo: '💎' },
};

// Preços de referência do catálogo (a loja da tela usa estes valores).
export const PRECOS = [
    { item: 'chair_basic', nome: 'Cadeira básica', moedas: 3 },
    { item: 'table_plasto_round', nome: 'Mesa redonda', moedas: 5 },
    { item: 'club_sofa', nome: 'Sofá do clube', moedas: 25, clube: 'hc' },
    { item: 'hc_djset', nome: 'Mesa de DJ do clube', moedas: 60, clube: 'hc' },
    { item: 'bling15_pooltable', nome: 'Mesa de sinuca', moedas: 80 },
    { item: 'fball_trophy', nome: 'Troféu de futebol', duckets: 50 },
    { item: 'habbo20_c20_trophygold', nome: 'Troféu de ouro', diamantes: 10 },
    { item: 'CF_50_goldbar', nome: 'Barra de ouro', moedas: 50 },
    { item: 'pet_comida', nome: 'Comida de pet', duckets: 5 },
    { item: 'pet_brinquedo', nome: 'Brinquedo de pet', duckets: 15 },
    { item: 'rare_daffodil_rug', nome: 'Tapete raro de pétalas', diamantes: 25, raro: true },
    { item: 'statue', nome: 'Estátua rara do Cupido', diamantes: 18, raro: true },
    { item: 'bolly_fountain', nome: 'Fonte rara', moedas: 120, raro: true },
    { item: 'hc_frplc', nome: 'Lareira do clube', moedas: 90, clube: 'hc', raro: true },
    { item: 'exe_elevator', nome: 'Elevador teleporte Arquiteto', diamantes: 12, clube: 'arquiteto', ltd: true, estoque: 20 },
    { item: 'cine_screen', nome: 'Tela de cinema LTD', diamantes: 30, ltd: true, estoque: 10 },
];

export function estadoInicial(nome) {
    return {
        versao: 2,
        nome: nome || 'Dono',
        saldo: { moedas: 100, duckets: 50, diamantes: 5 },
        dinheiroInfinito: false,   // true só para o dono do mundo
        inventario: [],            // [{item, qtd}]
        historico: [],             // [{moeda, qtd, motivo, quando}]
        feitos: {},                // feito -> quantidade (para emblemas)
        emblemas: [],              // ids desbloqueados
        amigos: [],                // [{nome, desde, visitas}]
        visitas: [],               // convites [{de, para, ambiente, estado}]
        trocas: [],                // [{id, de, para, oferece, pede, estado}]
        clube: { hcAte: 0, arquitetoAte: 0 },
        pets: [],                  // [{id, tipo, nome, dono, fome, felicidade, nivel, seguindo}]
        placar: { gols: 0, chutes: 0, vitorias: 0, derrotas: 0 },
        perfil: { nome: nome || 'Dono', lema: 'Construindo o mundo da equipe', sexo: 'M', pele: 1, criadoEm: Date.now() },
        respeitos: 0, respeitosDados: {}, emblemaEquipado: '',
        pedidosAmizade: [], notificacoes: [], favoritos: [], historicoSalas: [],
        eventosInscritos: [], roupas: [], marketplace: [],
        moderacao: { silenciados: [], expulsos: [], banidos: [] },
        quiz: { respondidas: [], acertos: 0 },
        proximoId: 1,
        cinema: { sessoes: 0, carimbos: 0, gratis: 0, ranking: {},
            audio: 'dublado', intervalos: 0, convidadosLiberados: 0,
            funcionarioMes: '', fotosHeroi: 0 },
    };
}
export function serializar(estado) { return JSON.stringify(estado); }
export function desserializar(texto) {
    const e = JSON.parse(texto);
    if (!e || ![1, 2].includes(e.versao)) throw new Error('estado de versão desconhecida');
    const base = estadoInicial(e.nome);
    const out = Object.assign(base, e, { versao: 2 });
    out.saldo = Object.assign(base.saldo, e.saldo || {});
    out.dinheiroInfinito = e.dinheiroInfinito === true;
    out.clube = Object.assign(base.clube, e.clube || {});
    out.placar = Object.assign(base.placar, e.placar || {});
    out.perfil = Object.assign(base.perfil, e.perfil || {});
    out.moderacao = Object.assign(base.moderacao, e.moderacao || {});
    out.quiz = Object.assign(base.quiz, e.quiz || {});
    out.cinema = Object.assign(base.cinema, e.cinema || {});
    if (!out.cinema.ranking || typeof out.cinema.ranking !== 'object') out.cinema.ranking = {};
    ['inventario','historico','emblemas','amigos','visitas','trocas','pets','pedidosAmizade','notificacoes','favoritos','historicoSalas','eventosInscritos','roupas','marketplace']
        .forEach(k => { if (!Array.isArray(out[k])) out[k] = []; });
    out.pets = out.pets.map(p => Object.assign({ cor: 'FFFFFF', xp: 0, comandos: [], seguindo: false }, p));
    return out;
}
const agora = () => Date.now();
function idNovo(e) { return e.proximoId++; }
function qtdItem(e, item) { const i = e.inventario.find(x => x.item === item); return i ? i.qtd : 0; }
function mexerItem(e, item, delta) {
    let i = e.inventario.find(x => x.item === item);
    if (!i) { i = { item, qtd: 0 }; e.inventario.push(i); }
    i.qtd += delta;
    if (i.qtd <= 0) e.inventario = e.inventario.filter(x => x !== i);
}

/* ---------------- economia ---------------- */
export function ganhar(e, moeda, qtd, motivo) {
    if (!MOEDAS[moeda] || !(qtd > 0)) return { ok: false, erro: 'moeda ou quantidade inválida' };
    e.saldo[moeda] += qtd;
    e.historico.push({ moeda, qtd, motivo: motivo || '', quando: agora() });
    return { ok: true, saldo: e.saldo[moeda] };
}
export function dinheiroInfinito(e) { return !!(e && e.dinheiroInfinito); }
export function saldoTexto(e) {
    if (dinheiroInfinito(e)) return '👑 Dono · 🪙 ∞ moedas · 🦆 ∞ duckets · 💎 ∞ diamantes';
    return '🪙 ' + e.saldo.moedas + ' moedas · 🦆 ' + e.saldo.duckets +
        ' duckets · 💎 ' + e.saldo.diamantes + ' diamantes';
}
export function gastar(e, moeda, qtd, motivo) {
    if (!MOEDAS[moeda] || !(qtd > 0)) return { ok: false, erro: 'moeda ou quantidade inválida' };
    if (dinheiroInfinito(e)) {
        // Dono: nunca debita, nunca trava por saldo.
        e.historico.push({ moeda, qtd: 0, motivo: (motivo || '') + ' (dono: dinheiro infinito)', quando: agora() });
        return { ok: true, saldo: e.saldo[moeda], infinito: true };
    }
    if (e.saldo[moeda] < qtd) return { ok: false, erro: 'saldo de ' + MOEDAS[moeda].nome + ' insuficiente' };
    e.saldo[moeda] -= qtd;
    e.historico.push({ moeda, qtd: -qtd, motivo: motivo || '', quando: agora() });
    return { ok: true, saldo: e.saldo[moeda] };
}
export function comprar(e, item) {
    const p = PRECOS.find(x => x.item === item);
    if (!p) return { ok: false, erro: 'item fora do catálogo' };
    if (p.clube && !clubeAtivo(e, p.clube)) return { ok: false, erro: 'item só para quem tem ' + (p.clube === 'hc' ? 'Habbo Club' : 'Arquiteto') };
    const moeda = ['moedas', 'duckets', 'diamantes'].find(m => p[m]);
    const r = gastar(e, moeda, p[moeda], 'compra: ' + p.nome);
    if (!r.ok) return r;
    mexerItem(e, item, 1);
    registrarFeito(e, 'compras', 1);
    return { ok: true, item, saldo: e.saldo };
}
export function vender(e, item) {
    const p = PRECOS.find(x => x.item === item);
    if (!p || qtdItem(e, item) < 1) return { ok: false, erro: 'você não tem esse item' };
    const moeda = ['moedas', 'duckets', 'diamantes'].find(m => p[m]);
    mexerItem(e, item, -1);
    return ganhar(e, moeda, Math.max(1, Math.floor(p[moeda] / 2)), 'venda: ' + p.nome);
}
// Recompensa diária de verdade: só uma vez por dia (data local AAAA-MM-DD).
export function recompensaDiaria(e, hoje) {
    const dia = hoje || new Date().toISOString().slice(0, 10);
    if (e.ultimaRecompensa === dia) return { ok: false, erro: 'recompensa de hoje já pega' };
    e.ultimaRecompensa = dia;
    const bonus = clubeAtivo(e, 'hc') ? 2 : 1;
    ganhar(e, 'duckets', 10 * bonus, 'recompensa diária');
    ganhar(e, 'moedas', 5 * bonus, 'recompensa diária');
    registrarFeito(e, 'dias', 1);
    return { ok: true, duckets: 10 * bonus, moedas: 5 * bonus };
}

/* ---------------- emblemas / conquistas ---------------- */
export const EMBLEMAS = [
    { id: 'primeira_visita', imagem: 'emblemas/primeira_visita.png', nome: 'Primeira visita', feito: 'visitas', meta: 1, premio: { duckets: 5 } },
    { id: 'anfitriao', imagem: 'emblemas/anfitriao.png', nome: 'Anfitrião', feito: 'visitas', meta: 10, premio: { moedas: 20 } },
    { id: 'comprador', imagem: 'emblemas/comprador.png', nome: 'Comprador', feito: 'compras', meta: 5, premio: { duckets: 10 } },
    { id: 'colecionador', imagem: 'emblemas/colecionador.png', nome: 'Colecionador', feito: 'compras', meta: 25, premio: { diamantes: 2 } },
    { id: 'artilheiro', imagem: 'emblemas/artilheiro.png', nome: 'Artilheiro', feito: 'gols', meta: 10, premio: { moedas: 30 } },
    { id: 'campeao', imagem: 'emblemas/campeao.png', nome: 'Campeão de eventos', feito: 'eventos_vencidos', meta: 3, premio: { diamantes: 5 } },
    { id: 'dancante', imagem: 'emblemas/dancante.png', nome: 'Pé de valsa', feito: 'dancas', meta: 20, premio: { duckets: 15 } },
    { id: 'sabio', imagem: 'emblemas/sabio.png', nome: 'Sábio do quiz', feito: 'quiz_acertos', meta: 15, premio: { moedas: 25 } },
    { id: 'amigo_dos_pets', imagem: 'emblemas/amigo_dos_pets.png', nome: 'Amigo dos pets', feito: 'carinhos', meta: 20, premio: { duckets: 15 } },
    { id: 'negociante', imagem: 'emblemas/negociante.png', nome: 'Negociante', feito: 'trocas', meta: 5, premio: { moedas: 20 } },
    { id: 'fiel', imagem: 'emblemas/fiel.png', nome: 'Morador fiel', feito: 'dias', meta: 7, premio: { diamantes: 3 } },
    { id: 'clube', imagem: 'emblemas/clube.png', nome: 'Membro do clube', feito: 'clube', meta: 1, premio: { duckets: 20 } },
];
// Registra um feito e devolve os emblemas novos (com prêmio já creditado).
export function registrarFeito(e, feito, qtd) {
    e.feitos[feito] = (e.feitos[feito] || 0) + (qtd || 1);
    const novos = [];
    for (const emb of EMBLEMAS) {
        if (emb.feito === feito && e.feitos[feito] >= emb.meta && !e.emblemas.includes(emb.id)) {
            e.emblemas.push(emb.id);
            for (const m in emb.premio) ganhar(e, m, emb.premio[m], 'emblema: ' + emb.nome);
            novos.push(emb);
        }
    }
    return novos;
}

/* ---------------- amigos / visita ---------------- */
export function adicionarAmigo(e, nome) {
    if (!nome || nome === e.nome) return { ok: false, erro: 'nome inválido' };
    if (e.amigos.some(a => a.nome === nome)) return { ok: false, erro: 'já é seu amigo' };
    e.amigos.push({ nome, desde: agora(), visitas: 0 });
    return { ok: true };
}
export function removerAmigo(e, nome) {
    const antes = e.amigos.length;
    e.amigos = e.amigos.filter(a => a.nome !== nome);
    return { ok: e.amigos.length < antes };
}
// Convidar para visitar um ambiente; o outro lado aceita/recusa de verdade.
export function convidarVisita(e, para, ambiente) {
    if (!e.amigos.some(a => a.nome === para)) return { ok: false, erro: 'só dá para convidar amigo da lista' };
    const v = { id: idNovo(e), de: e.nome, para, ambiente: ambiente || 'escritorio', estado: 'pendente' };
    e.visitas.push(v);
    return { ok: true, visita: v };
}
export function responderVisita(e, id, aceitar) {
    const v = e.visitas.find(x => x.id === id && x.estado === 'pendente');
    if (!v) return { ok: false, erro: 'convite não encontrado' };
    v.estado = aceitar ? 'aceita' : 'recusada';
    if (aceitar) {
        const a = e.amigos.find(x => x.nome === v.para);
        if (a) a.visitas++;
        registrarFeito(e, 'visitas', 1);
    }
    return { ok: true, visita: v };
}

/* ---------------- trocas de móveis ---------------- */
// Troca entre dois estados (dono x funcionário/visitante). Nada muda até aceitar.
export function proporTroca(e, paraNome, oferece, pede) {
    for (const item of oferece) if (qtdItem(e, item) < 1) return { ok: false, erro: 'você não tem: ' + item };
    const t = { id: idNovo(e), de: e.nome, para: paraNome, oferece: oferece.slice(), pede: pede.slice(), estado: 'pendente' };
    e.trocas.push(t);
    return { ok: true, troca: t };
}
export function responderTroca(eDe, ePara, id, aceitar) {
    const t = eDe.trocas.find(x => x.id === id && x.estado === 'pendente');
    if (!t) return { ok: false, erro: 'troca não encontrada' };
    if (!aceitar) { t.estado = 'recusada'; return { ok: true, troca: t }; }
    for (const item of t.oferece) if (qtdItem(eDe, item) < 1) return { ok: false, erro: 'quem ofereceu não tem mais: ' + item };
    for (const item of t.pede) if (qtdItem(ePara, item) < 1) return { ok: false, erro: 'o outro lado não tem: ' + item };
    t.oferece.forEach(item => { mexerItem(eDe, item, -1); mexerItem(ePara, item, 1); });
    t.pede.forEach(item => { mexerItem(ePara, item, -1); mexerItem(eDe, item, 1); });
    t.estado = 'aceita';
    registrarFeito(eDe, 'trocas', 1); registrarFeito(ePara, 'trocas', 1);
    return { ok: true, troca: t };
}

/* ---------------- Habbo Club / Arquiteto ---------------- */
export const CLUBES = {
    hc: { nome: 'Habbo Club', precoDia: { diamantes: 1 }, beneficios: ['roupas e mobis do clube', 'recompensa diária em dobro', 'emblema de membro', 'salas do clube'] },
    arquiteto: { nome: 'Arquiteto', precoDia: { diamantes: 1 }, beneficios: ['quartos maiores', 'mais mobis por quarto', 'ferramentas de construção'] },
};
export function clubeAtivo(e, qual, quando) {
    // Dono tem Habbo Club e Arquiteto liberados para sempre.
    if (dinheiroInfinito(e)) return true;
    return (qual === 'hc' ? e.clube.hcAte : e.clube.arquitetoAte) > (quando || agora());
}
export function assinarClube(e, qual, dias) {
    const c = CLUBES[qual];
    if (!c || !(dias > 0)) return { ok: false, erro: 'assinatura inválida' };
    const moeda = Object.keys(c.precoDia)[0];
    const r = gastar(e, moeda, c.precoDia[moeda] * dias, c.nome + ' por ' + dias + ' dia(s)');
    if (!r.ok) return r;
    const campo = qual === 'hc' ? 'hcAte' : 'arquitetoAte';
    e.clube[campo] = Math.max(agora(), e.clube[campo]) + dias * 86400000;
    registrarFeito(e, 'clube', 1);
    return { ok: true, ate: e.clube[campo], beneficios: c.beneficios };
}

/* ---------------- eventos / competições ---------------- */
export const EVENTOS = {
    corrida: { nome: 'Corrida no parque', premio: { moedas: 30, duckets: 10 } },
    danca: { nome: 'Competição de dança', premio: { moedas: 25, duckets: 10 } },
    quiz: { nome: 'Quiz do hotel', premio: { moedas: 20, diamantes: 1 } },
};
export function criarEvento(tipo, participantes) {
    if (!EVENTOS[tipo]) return null;
    return { tipo, nome: EVENTOS[tipo].nome, pontos: Object.fromEntries((participantes || []).map(p => [p, 0])), rodada: 0, fim: false };
}
// Uma rodada de corrida/dança: cada participante ganha pontos pelo desempenho
// (0..10 informado pela tela/motor, ou sorteado com rng injetável p/ teste).
export function rodadaEvento(ev, desempenhos, rng) {
    if (ev.fim) return ev;
    ev.rodada++;
    for (const nome in ev.pontos) {
        const d = desempenhos && desempenhos[nome] != null ? desempenhos[nome] : Math.floor((rng || Math.random)() * 11);
        ev.pontos[nome] += Math.max(0, Math.min(10, d));
    }
    return ev;
}
// Encerra e premia o vencedor no estado dele (mapa nome -> estado).
export function finalizarEvento(ev, estados) {
    ev.fim = true;
    const ordem = Object.entries(ev.pontos).sort((a, b) => b[1] - a[1]);
    const vencedor = ordem.length ? ordem[0][0] : null;
    if (vencedor && estados && estados[vencedor]) {
        const e = estados[vencedor];
        for (const m in EVENTOS[ev.tipo].premio) ganhar(e, m, EVENTOS[ev.tipo].premio[m], 'prêmio: ' + ev.nome);
        registrarFeito(e, 'eventos_vencidos', 1);
        if (ev.tipo === 'danca') registrarFeito(e, 'dancas', 1);
    }
    return { vencedor, ordem };
}
export const PERGUNTAS = [
    { pergunta: 'Qual moeda do hotel tem um patinho?', opcoes: ['Moedas', 'Duckets', 'Diamantes'], certa: 1 },
    { pergunta: 'Onde fica a mesa de sinuca?', opcoes: ['Salão de jogos', 'Banheiro', 'Cozinha'], certa: 0 },
    { pergunta: 'Quem é o mascote cachorro da equipe?', opcoes: ['Rex', 'Bolt', 'Totó'], certa: 1 },
    { pergunta: 'Qual clube libera mobis exclusivos?', opcoes: ['Habbo Club', 'Clube do livro', 'Nenhum'], certa: 0 },
    { pergunta: 'Na arena, o que o chute a gol tenta acertar?', opcoes: ['A trave', 'O gol', 'A arquibancada'], certa: 1 },
    { pergunta: 'Onde o dono monta cômodos novos?', opcoes: ['Editar mundo', 'Na conversa', 'No relógio'], certa: 0 },
    { pergunta: 'Qual móvel guarda roupas?', opcoes: ['Geladeira', 'Guarda-roupa', 'Pipoqueira'], certa: 1 },
    { pergunta: 'O que o Habbo Club libera?', opcoes: ['Mobis e roupas do clube', 'Senha dos outros', 'Nada'], certa: 0 },
    { pergunta: 'Onde fica a bilheteria?', opcoes: ['Saguão do cinema', 'Banheiro', 'Arena'], certa: 0 },
    { pergunta: 'Qual pet é o mascote cachorro?', opcoes: ['Bolt', 'Draco', 'Mimi'], certa: 0 },
    { pergunta: 'Para trocar móvel com segurança, o que precisa?', opcoes: ['Confirmar os dois lados', 'Apagar o quarto', 'Correr'], certa: 0 },
    { pergunta: 'Qual moeda compra comida de pet na loja?', opcoes: ['Duckets', 'Reais', 'Pontos de conversa'], certa: 0 },
    { pergunta: 'Onde a equipe dorme sem anúncio recente?', opcoes: ['Nos quartos', 'Na piscina', 'Na rua'], certa: 0 },
    { pergunta: 'O que aparece quando alguém fala no mundo?', opcoes: ['Balão de fala', 'Chuva', 'Um trem'], certa: 0 },
    { pergunta: 'Qual clube ajuda a construir?', opcoes: ['Arquiteto', 'Clube do livro', 'Nenhum'], certa: 0 },
    { pergunta: 'Onde ficam os cartazes do cinema?', opcoes: ['Nas paredes', 'Debaixo da poltrona', 'No projetor'], certa: 0 },
    { pergunta: 'O que fazer antes de importar um mundo?', opcoes: ['Conferir o resumo', 'Apagar tudo', 'Trocar a senha'], certa: 0 },
    { pergunta: 'Qual item é raro e brilha?', opcoes: ['Barra de ouro', 'Cadeira simples', 'Xícara'], certa: 0 },
    { pergunta: 'Quem aprova o trabalho da equipe?', opcoes: ['Gerente e dono', 'Visitante', 'Pet'], certa: 0 },
    { pergunta: 'Onde o visitante pode andar?', opcoes: ['Nos ambientes da visita', 'Na sala segura', 'Nas contas'], certa: 0 },
];
export function proximaPerguntaQuiz(e) {
    const feitas = new Set((e.quiz && e.quiz.respondidas) || []);
    let indice = PERGUNTAS.findIndex((_, i) => !feitas.has(i));
    if (indice < 0) { e.quiz.respondidas = []; indice = 0; }
    return { indice, pergunta: PERGUNTAS[indice].pergunta, opcoes: PERGUNTAS[indice].opcoes, total: PERGUNTAS.length };
}
export function responderQuiz(e, indicePergunta, opcao) {
    const p = PERGUNTAS[indicePergunta];
    if (!p) return { ok: false, erro: 'pergunta inválida' };
    e.quiz = e.quiz || { respondidas: [], acertos: 0 };
    const repetida = e.quiz.respondidas.includes(indicePergunta);
    if (!repetida) e.quiz.respondidas.push(indicePergunta);
    const acertou = opcao === p.certa;
    if (acertou && !repetida) { e.quiz.acertos++; ganhar(e, 'duckets', 2, 'quiz: acerto'); registrarFeito(e, 'quiz_acertos', 1); }
    return { ok: true, acertou, certa: p.certa, repetida, proxima: proximaPerguntaQuiz(e) };
}

/* ---------------- jogos: arena e salão ---------------- */
// Chute a gol: escolha um canto (0..5); o goleiro pula num canto (rng).
export function chuteAGol(e, canto, rng) {
    if (!(canto >= 0 && canto <= 5)) return { ok: false, erro: 'canto inválido (0 a 5)' };
    const goleiro = rng ? Math.floor(rng() * 6) : [0, 2, 4, 1, 3, 5][e.placar.chutes % 6]; // padrão aprendível, não só sorteio
    const gol = canto !== goleiro;
    e.placar.chutes++;
    if (gol) { e.placar.gols++; ganhar(e, 'duckets', 3, 'gol na arena'); registrarFeito(e, 'gols', 1); }
    return { ok: true, gol, goleiro, placar: e.placar };
}
// Sinuca simplificada por turnos: 7 bolas de cada + preta. Tacada com força
// 0..10: acerta se a força cair na faixa da bola (rng define a faixa).
export function novaSinuca(jogadorA, jogadorB) {
    return { jogadores: [jogadorA, jogadorB], vez: 0, bolas: [7, 7], preta: true, fim: false, vencedor: null };
}
export function tacadaSinuca(jogo, forca, rng) {
    if (jogo.fim) return { ok: false, erro: 'jogo acabou' };
    const faixa = rng ? 3 + Math.floor(rng() * 5) : 3 + ((jogo.bolas[0] + jogo.bolas[1] + (jogo.preta ? 1 : 0)) % 5); // faixa aprendível pela mesa
    const acertou = Math.abs(forca - faixa) <= 1;
    const vez = jogo.vez;
    if (acertou) {
        if (jogo.bolas[vez] > 0) jogo.bolas[vez]--;
        else if (jogo.preta) { jogo.preta = false; jogo.fim = true; jogo.vencedor = jogo.jogadores[vez]; }
    } else jogo.vez = 1 - jogo.vez;
    return { ok: true, acertou, faixa, bolas: jogo.bolas.slice(), vez: jogo.jogadores[jogo.vez], fim: jogo.fim, vencedor: jogo.vencedor };
}
// Xadrez simplificado por turnos (sem xeque/roque/en passant — dito na tela):
// mover peça própria para casa livre ou capturar peça adversária; capturar o
// rei adversário vence. Tabuleiro 8x8, peças: rei, rainha, torre, bispo,
// cavalo, peão (só valida turno, dono e destino — movimento livre simplificado).
export function novoXadrez() {
    const linha = ['torre', 'cavalo', 'bispo', 'rainha', 'rei', 'bispo', 'cavalo', 'torre'];
    const tab = Array.from({ length: 8 }, () => Array(8).fill(null));
    linha.forEach((p, x) => { tab[0][x] = { peca: p, cor: 'preta' }; tab[7][x] = { peca: p, cor: 'branca' }; tab[1][x] = { peca: 'peao', cor: 'preta' }; tab[6][x] = { peca: 'peao', cor: 'branca' }; });
    return { tabuleiro: tab, vez: 'branca', fim: false, vencedor: null, capturadas: [] };
}
export function moverXadrez(jogo, de, para) {
    if (jogo.fim) return { ok: false, erro: 'jogo acabou' };
    const [dx, dy] = de, [px, py] = para;
    const dentro = (x, y) => x >= 0 && x < 8 && y >= 0 && y < 8;
    if (!dentro(dx, dy) || !dentro(px, py)) return { ok: false, erro: 'fora do tabuleiro' };
    const peca = jogo.tabuleiro[dy][dx];
    if (!peca || peca.cor !== jogo.vez) return { ok: false, erro: 'não é sua peça ou não é sua vez' };
    const alvo = jogo.tabuleiro[py][px];
    if (alvo && alvo.cor === jogo.vez) return { ok: false, erro: 'casa ocupada pela sua peça' };
    const mx = px - dx, my = py - dy, ax = Math.abs(mx), ay = Math.abs(my);
    const livre = () => {
        const sx = Math.sign(mx), sy = Math.sign(my);
        let x = dx + sx, y = dy + sy;
        while (x !== px || y !== py) { if (jogo.tabuleiro[y][x]) return false; x += sx; y += sy; }
        return true;
    };
    let legal = false;
    if (peca.peca === 'rei') legal = ax <= 1 && ay <= 1 && (ax + ay > 0);
    else if (peca.peca === 'rainha') legal = (ax === ay || mx === 0 || my === 0) && livre();
    else if (peca.peca === 'torre') legal = (mx === 0 || my === 0) && livre();
    else if (peca.peca === 'bispo') legal = ax === ay && ax > 0 && livre();
    else if (peca.peca === 'cavalo') legal = (ax === 1 && ay === 2) || (ax === 2 && ay === 1);
    else if (peca.peca === 'peao') {
        const dir = peca.cor === 'branca' ? -1 : 1;
        const inicio = peca.cor === 'branca' ? 6 : 1;
        legal = (mx === 0 && my === dir && !alvo) ||
            (mx === 0 && dy === inicio && my === dir * 2 && !alvo && !jogo.tabuleiro[dy + dir][dx]) ||
            (ax === 1 && my === dir && !!alvo);
    }
    if (!legal) return { ok: false, erro: 'movimento não vale para ' + peca.peca };
    if (alvo) { jogo.capturadas.push(alvo); if (alvo.peca === 'rei') { jogo.fim = true; jogo.vencedor = jogo.vez; } }
    jogo.tabuleiro[py][px] = peca; jogo.tabuleiro[dy][dx] = null;
    if (peca.peca === 'peao' && (py === 0 || py === 7)) peca.peca = 'rainha';
    jogo.vez = jogo.vez === 'branca' ? 'preta' : 'branca';
    return { ok: true, capturou: alvo || null, fim: jogo.fim, vencedor: jogo.vencedor, vez: jogo.vez };
}

/* ---------------- pets ---------------- */
// Catálogo = arquivos .nitro em mundo-nitro/assets/pet/. Para o motor usar,
// a integração precisa acrescentar estes nomes em "pet.types" da config do
// renderer NA ORDEM abaixo (índice = tipo do pet) e baixar os arquivos novos
// para o aparelho junto do mundo. Os 5 primeiros já estavam na config.
export const PETS = [
    { tipo: 0, arquivo: 'dog', nome: 'Cachorro', comida: 'ração' },
    { tipo: 1, arquivo: 'cat', nome: 'Gato', comida: 'peixe' },
    { tipo: 2, arquivo: 'turtle', nome: 'Tartaruga', comida: 'alface' },
    { tipo: 3, arquivo: 'frog', nome: 'Sapo', comida: 'mosca' },
    { tipo: 4, arquivo: 'chicken', nome: 'Galinha', comida: 'milho' },
    { tipo: 5, arquivo: 'bear', nome: 'Urso', comida: 'mel' },
    { tipo: 6, arquivo: 'pig', nome: 'Porco', comida: 'maçã' },
    { tipo: 7, arquivo: 'lion', nome: 'Leão', comida: 'carne' },
    { tipo: 8, arquivo: 'rhino', nome: 'Rinoceronte', comida: 'folhas' },
    { tipo: 9, arquivo: 'spider', nome: 'Aranha', comida: 'inseto' },
    { tipo: 10, arquivo: 'dragon', nome: 'Dragão', comida: 'fruta mágica' },
    { tipo: 11, arquivo: 'monkey', nome: 'Macaco', comida: 'banana' },
    { tipo: 12, arquivo: 'horse', nome: 'Cavalo', comida: 'cenoura' },
    { tipo: 13, arquivo: 'terrier', nome: 'Terrier', comida: 'ração' },
    { tipo: 14, arquivo: 'cow', nome: 'Vaca', comida: 'capim' },
    { tipo: 15, arquivo: 'gnome', nome: 'Gnomo', comida: 'cogumelo' },
    { tipo: 16, arquivo: 'velociraptor', nome: 'Velociraptor', comida: 'carne' },
    { tipo: 17, arquivo: 'pterosaur', nome: 'Pterossauro', comida: 'peixe' },
    { tipo: 18, arquivo: 'haloompa', nome: 'Haloompa', comida: 'doce' },
    { tipo: 19, arquivo: 'demonmonkey', nome: 'Macaco demoníaco', comida: 'pimenta' },
    { tipo: 20, arquivo: 'monsterplant', nome: 'Planta monstro', comida: 'água' },
    { tipo: 21, arquivo: 'fools', nome: 'Bobo', comida: 'bolo' },
    { tipo: 22, arquivo: 'dragondog', nome: 'Cachorro dragão', comida: 'ração mágica' },
];
export function adotarPet(e, arquivo, nomePet) {
    const cat = PETS.find(p => p.arquivo === arquivo);
    if (!cat) return { ok: false, erro: 'animal fora do catálogo' };
    const pet = { id: idNovo(e), tipo: cat.tipo, arquivo, nome: nomePet || cat.nome, dono: e.nome, fome: 30, felicidade: 70, nivel: 1, seguindo: false };
    e.pets.push(pet);
    return { ok: true, pet };
}
function acharPet(e, id) { return e.pets.find(p => p.id === id); }
export function alimentarPet(e, id) {
    const pet = acharPet(e, id);
    if (!pet) return { ok: false, erro: 'pet não encontrado' };
    if (qtdItem(e, 'pet_comida') < 1) return { ok: false, erro: 'sem comida de pet no inventário (compre na loja)' };
    mexerItem(e, 'pet_comida', -1);
    pet.fome = Math.max(0, pet.fome - 40);
    pet.felicidade = Math.min(100, pet.felicidade + 10);
    return { ok: true, pet };
}
export function carinhoPet(e, id) {
    const pet = acharPet(e, id);
    if (!pet) return { ok: false, erro: 'pet não encontrado' };
    pet.felicidade = Math.min(100, pet.felicidade + 15);
    registrarFeito(e, 'carinhos', 1);
    return { ok: true, pet };
}
export function seguirDono(e, id, seguir) {
    const pet = acharPet(e, id);
    if (!pet) return { ok: false, erro: 'pet não encontrado' };
    pet.seguindo = seguir == null ? !pet.seguindo : !!seguir;
    return { ok: true, pet };
}
// Passagem do tempo (minutos): fome sobe, felicidade cai se faminto.
export function tickPets(e, minutos) {
    for (const pet of e.pets) {
        pet.fome = Math.min(100, pet.fome + minutos * 0.5);
        if (pet.fome > 70) pet.felicidade = Math.max(0, pet.felicidade - minutos * 0.3);
    }
    return e.pets;
}

/* ---------------- sons ---------------- */
// Biblioteca em assets/habbo/sons/ do app (20 arquivos originais). A tela usa
// som(evento) -> arquivo; evento sem arquivo cai no bip atual do main.ts.
export const SONS = {
    moeda: 'sound_catalogue_duckets.mp3',
    loja: 'sound_catalogue_duckets.mp3',
    festa: 'HBSTG_ig_winning.mp3',
    cinemaInicio: 'HBSTG_ig_countdown.mp3',
    contagem: 'HBSTG_ig_countdown.mp3',
    aplauso: 'sound_respect_received.mp3',
    jogos: 'HBSTG_ig_winning.mp3',
    mensagem: 'sound_console_new_message.mp3',
    mensagemEnviada: 'sound_console_message_sent.mp3',
    respeito: 'sound_respect_received.mp3',
    camera: 'sound_camera_shutter.mp3',
    relogio: 'FURNITURE_cuckoo_clock.mp3',
    contagem: 'HBSTG_ig_countdown.mp3',
    vitoria: 'HBSTG_ig_winning.mp3',
    derrota: 'HBSTG_ig_losing.mp3',
    ajuda: 'sound_call_for_help.mp3',
    guiaPedido: 'sound_guide_help_requested.mp3',
    guiaConvite: 'sound_guide_received_invitation.mp3',
    nevePegar: 'HBSTG_snowwar_get_snowball.mp3',
    neveFazer: 'HBSTG_snowwar_make_snowball.mp3',
    neveJogar: 'HBSTG_snowwar_throw.mp3',
    neveAcertar: 'HBSTG_snowwar_hit1.mp3',
    neveErrar: 'HBSTG_snowwar_miss.mp3',
    neveAndar: 'HBSTG_snowwar_walk.mp3',
};
export function arquivoSom(evento) { return SONS[evento] ? 'habbo/sons/' + SONS[evento] : null; }

/* ---------------- perfil, respeitos, emblemas, notificações ---------------- */
export function notificar(e, titulo, texto, tipo) {
    const n = { id: idNovo(e), titulo, texto, tipo: tipo || 'info', quando: agora(), lida: false };
    e.notificacoes.unshift(n);
    e.notificacoes = e.notificacoes.slice(0, 60);
    return n;
}
export function atualizarPerfil(e, dados) {
    e.perfil = e.perfil || {};
    if (dados.nome) { e.perfil.nome = String(dados.nome).trim().slice(0, 24); e.nome = e.perfil.nome; }
    if (dados.lema != null) e.perfil.lema = String(dados.lema).trim().slice(0, 80);
    if (['M', 'F'].includes(dados.sexo)) e.perfil.sexo = dados.sexo;
    if (dados.pele != null) e.perfil.pele = Math.max(1, Math.min(10, Number(dados.pele) || 1));
    return { ok: true, perfil: e.perfil };
}
export function darRespeito(e, para, hoje) {
    const dia = hoje || new Date().toISOString().slice(0, 10);
    e.respeitosDados = e.respeitosDados || {};
    if (!para || para === e.nome) return { ok: false, erro: 'escolha outra pessoa' };
    if (e.respeitosDados[para] === dia) return { ok: false, erro: 'você já deu respeito para ' + para + ' hoje' };
    e.respeitosDados[para] = dia;
    registrarFeito(e, 'respeitos_dados', 1);
    return { ok: true, para };
}
export function receberRespeito(e) { e.respeitos = (e.respeitos || 0) + 1; return e.respeitos; }
export function equiparEmblema(e, id) {
    if (id && !e.emblemas.includes(id)) return { ok: false, erro: 'você ainda não tem esse emblema' };
    e.emblemaEquipado = id || '';
    return { ok: true, emblemaEquipado: e.emblemaEquipado };
}

/* ---------------- amigos com pedido/aceite e presença local ---------------- */
export function solicitarAmizade(e, nome) {
    nome = String(nome || '').trim().slice(0, 24);
    if (!nome || nome === e.nome) return { ok: false, erro: 'nome inválido' };
    if (e.amigos.some(a => a.nome === nome)) return { ok: false, erro: 'já é seu amigo' };
    if (e.pedidosAmizade.some(p => p.nome === nome && p.estado === 'pendente')) return { ok: false, erro: 'pedido já enviado' };
    const pedido = { id: idNovo(e), nome, estado: 'pendente', quando: agora() };
    e.pedidosAmizade.push(pedido);
    notificar(e, 'Pedido de amizade', 'Você pediu amizade para ' + nome + '.', 'amigos');
    return { ok: true, pedido };
}
export function responderPedidoAmizade(e, id, aceitar) {
    const p = e.pedidosAmizade.find(x => x.id === id && x.estado === 'pendente');
    if (!p) return { ok: false, erro: 'pedido não encontrado' };
    p.estado = aceitar ? 'aceito' : 'recusado';
    if (aceitar && !e.amigos.some(a => a.nome === p.nome))
        e.amigos.push({ nome: p.nome, desde: agora(), visitas: 0, presenca: 'local' });
    notificar(e, aceitar ? 'Amigo novo' : 'Pedido recusado', p.nome + (aceitar ? ' entrou na sua lista.' : ' não entrou na lista.'), 'amigos');
    return { ok: true, pedido: p };
}
export function registrarSalaVisitada(e, salaId) {
    e.historicoSalas = [salaId, ...e.historicoSalas.filter(x => x !== salaId)].slice(0, 20);
    return e.historicoSalas;
}
export function alternarFavorito(e, salaId) {
    const i = e.favoritos.indexOf(salaId);
    if (i >= 0) e.favoritos.splice(i, 1); else e.favoritos.push(salaId);
    return { ok: true, favorito: i < 0, favoritos: e.favoritos };
}
export function inscreverEvento(e, eventoId) {
    if (!e.eventosInscritos.includes(eventoId)) e.eventosInscritos.push(eventoId);
    notificar(e, 'Evento', 'Você se inscreveu: ' + eventoId, 'evento');
    return { ok: true, eventosInscritos: e.eventosInscritos };
}

/* ---------------- moderação do quarto/visita ---------------- */
export function moderarVisitante(e, nome, acao) {
    nome = String(nome || '').trim();
    if (!nome) return { ok: false, erro: 'visitante inválido' };
    e.moderacao = e.moderacao || { silenciados: [], expulsos: [], banidos: [] };
    const listas = { silenciar: 'silenciados', expulsar: 'expulsos', banir: 'banidos' };
    if (acao === 'desbanir') {
        e.moderacao.banidos = e.moderacao.banidos.filter(x => x !== nome);
        e.moderacao.silenciados = e.moderacao.silenciados.filter(x => x !== nome);
        return { ok: true, moderacao: e.moderacao };
    }
    const lista = listas[acao];
    if (!lista) return { ok: false, erro: 'ação de moderação desconhecida' };
    if (!e.moderacao[lista].includes(nome)) e.moderacao[lista].push(nome);
    notificar(e, 'Moderação', nome + ': ' + acao + ' aplicado neste mundo.', 'moderacao');
    return { ok: true, moderacao: e.moderacao };
}
export function visitantePodeFalar(e, nome) {
    const m = e.moderacao || {};
    return !(m.silenciados || []).includes(nome) && !(m.banidos || []).includes(nome);
}

/* ---------------- catálogo completo, roupas, raros/LTD, marketplace ---------------- */
export function precoCatalogo(item, nome, grupo) {
    const fixo = PRECOS.find(p => p.item === item);
    if (fixo) return { ...fixo };
    let soma = 0;
    for (const c of String(item)) soma = (soma * 31 + c.charCodeAt(0)) % 997;
    const raro = /rare|gold|trophy|statue|diamond|bling/.test(item);
    const clube = item.startsWith('hc_') || item.startsWith('hcc_') ? 'hc' : item.startsWith('exe_') && soma % 5 === 0 ? 'arquiteto' : '';
    const moedas = raro ? 45 + (soma % 55) : 3 + (soma % 28);
    return { item, nome: nome || item, grupo: grupo || '', moedas, duckets: moedas * 3, diamantes: raro ? 5 + (soma % 15) : 0, clube, raro };
}
export function comprarCatalogo(e, oferta, moedaEscolhida) {
    if (!oferta || !oferta.item) return { ok: false, erro: 'item inválido' };
    if (oferta.clube && !clubeAtivo(e, oferta.clube))
        return { ok: false, erro: 'item só para quem tem ' + (oferta.clube === 'hc' ? 'Habbo Club' : 'Arquiteto') };
    if (!dinheiroInfinito(e) && oferta.ltd && oferta.estoque != null && oferta.estoque <= 0) return { ok: false, erro: 'edição limitada esgotada' };
    const moeda = moedaEscolhida && oferta[moedaEscolhida] ? moedaEscolhida
        : ['moedas', 'duckets', 'diamantes'].find(m => oferta[m]);
    if (!moeda) return { ok: false, erro: 'item sem preço' };
    const r = gastar(e, moeda, oferta[moeda], 'compra: ' + (oferta.nome || oferta.item));
    if (!r.ok) return r;
    mexerItem(e, oferta.item, 1);
    const entrada = e.inventario.find(x => x.item === oferta.item);
    if (entrada) { entrada.nome = oferta.nome || oferta.item; entrada.raro = !!oferta.raro; entrada.ltd = !!oferta.ltd; }
    registrarFeito(e, 'compras', 1);
    notificar(e, 'Compra feita', (oferta.nome || oferta.item) + ' foi para o inventário.', 'loja');
    return { ok: true, item: oferta.item, moeda, preco: oferta[moeda], saldo: e.saldo };
}
export function venderCatalogo(e, item, oferta) {
    const p = oferta || precoCatalogo(item);
    if (qtdItem(e, item) < 1) return { ok: false, erro: 'você não tem esse item' };
    const moeda = ['moedas', 'duckets', 'diamantes'].find(m => p[m]);
    mexerItem(e, item, -1);
    return ganhar(e, moeda, Math.max(1, Math.floor(p[moeda] / 2)), 'venda: ' + (p.nome || item));
}
export function comprarRoupa(e, roupa) {
    if (!roupa || !roupa.id) return { ok: false, erro: 'roupa inválida' };
    if (e.roupas.includes(roupa.id)) return { ok: false, erro: 'você já tem essa roupa' };
    if (roupa.clube && !clubeAtivo(e, 'hc')) return { ok: false, erro: 'roupa só para Habbo Club' };
    const preco = roupa.preco || { moedas: 8 };
    const moeda = ['moedas', 'duckets', 'diamantes'].find(m => preco[m]);
    const r = gastar(e, moeda, preco[moeda], 'roupa: ' + (roupa.nome || roupa.id));
    if (!r.ok) return r;
    e.roupas.push(roupa.id);
    registrarFeito(e, 'compras', 1);
    return { ok: true, roupa: roupa.id, saldo: e.saldo };
}
export function anunciarMarketplace(e, item, precoMoedas) {
    if (qtdItem(e, item) < 1) return { ok: false, erro: 'você não tem esse item' };
    if (!(precoMoedas > 0)) return { ok: false, erro: 'preço inválido' };
    mexerItem(e, item, -1);
    const anuncio = { id: idNovo(e), vendedor: e.nome, item, moedas: Math.round(precoMoedas), quando: agora(), estado: 'ativo' };
    e.marketplace.push(anuncio);
    return { ok: true, anuncio };
}
export function cancelarAnuncio(e, id) {
    const a = e.marketplace.find(x => x.id === id && x.estado === 'ativo');
    if (!a) return { ok: false, erro: 'anúncio não encontrado' };
    a.estado = 'cancelado'; mexerItem(e, a.item, 1);
    return { ok: true, anuncio: a };
}
export function comprarAnuncio(comprador, vendedor, id) {
    const a = vendedor.marketplace.find(x => x.id === id && x.estado === 'ativo');
    if (!a) return { ok: false, erro: 'anúncio não encontrado' };
    const r = gastar(comprador, 'moedas', a.moedas, 'marketplace: ' + a.item);
    if (!r.ok) return r;
    ganhar(vendedor, 'moedas', a.moedas, 'marketplace vendido: ' + a.item);
    mexerItem(comprador, a.item, 1);
    a.estado = 'vendido';
    return { ok: true, anuncio: a, saldo: comprador.saldo };
}

/* ---------------- pets: treino, comandos, nome e cor ---------------- */
export const COMANDOS_PET = ['sentar', 'deitar', 'pular', 'girar', 'vir', 'dancar'];
export function treinarPet(e, id, comando) {
    const pet = acharPet(e, id);
    if (!pet) return { ok: false, erro: 'pet não encontrado' };
    if (!COMANDOS_PET.includes(comando)) return { ok: false, erro: 'comando desconhecido' };
    pet.xp = (pet.xp || 0) + 12;
    pet.felicidade = Math.min(100, pet.felicidade + 6);
    pet.fome = Math.min(100, pet.fome + 3);
    if (!pet.comandos.includes(comando)) pet.comandos.push(comando);
    pet.nivel = 1 + Math.floor(pet.xp / 60);
    registrarFeito(e, 'treinos_pet', 1);
    return { ok: true, pet, comando };
}
export function renomearPet(e, id, nome, cor) {
    const pet = acharPet(e, id);
    if (!pet) return { ok: false, erro: 'pet não encontrado' };
    if (nome) pet.nome = String(nome).trim().slice(0, 20);
    if (cor && /^[0-9a-fA-F]{6}$/.test(cor)) pet.cor = cor.toUpperCase();
    return { ok: true, pet };
}


/* ---------------- loja real: pagar e receber o item ----------------
   Vale para todos os meios de venda da cidade (loja de lembranças,
   cafeteria, restaurante, loja, shopping, bar, salão, bomboniere):
   o NPC atende, a pessoa paga e o produto cai no inventário dela de
   verdade, para levar para o quarto e colocar quando fizer sentido.
   Dono não paga (dinheiro infinito) e voucher/combo do dono é grátis. */
export function entregarProduto(e, produto) {
    if (!produto || !produto.item) return { ok: false, erro: 'produto inválido' };
    const preco = produto.moedas || 0;
    if (!produto.gratis && preco > 0) {
        const r = gastar(e, 'moedas', preco, 'loja: ' + (produto.nome || produto.item));
        if (!r.ok) return r;
    } else {
        e.historico.push({ moeda: 'moedas', qtd: 0,
            motivo: 'loja grátis: ' + (produto.nome || produto.item), quando: agora() });
    }
    mexerItem(e, produto.item, 1);
    const entrada = e.inventario.find(x => x.item === produto.item);
    if (entrada) entrada.nome = produto.nome || produto.item;
    registrarFeito(e, 'compras', 1);
    notificar(e, 'Compra entregue', (produto.nome || produto.item) + ' foi para o seu inventário.', 'loja');
    return { ok: true, item: produto.item, nome: produto.nome || produto.item,
        preco: produto.gratis ? 0 : preco, qtd: qtdItem(e, produto.item), saldo: e.saldo };
}

/* ---------------- cinema: clube, ranking, convidados ---------------- */
export function cinemaEstado(e) {
    e.cinema = Object.assign(estadoInicial(e.nome).cinema, e.cinema || {});
    if (!e.cinema.ranking || typeof e.cinema.ranking !== 'object') e.cinema.ranking = {};
    return e.cinema;
}
// Registra uma sessão assistida: alimenta o ranking de quem mais
// assiste e o cartão fidelidade do dono (a cada 5 pagas, 1 grátis).
export function registrarSessaoCinema(e, nome, opcoes) {
    const c = cinemaEstado(e);
    const quem = String(nome || e.nome || 'Dono').slice(0, 24);
    c.ranking[quem] = (c.ranking[quem] || 0) + 1;
    let ganhouGratis = false, usouGratis = false;
    if (quem === e.nome) {
        c.sessoes++;
        if (opcoes && opcoes.usarGratis && c.gratis > 0) { c.gratis--; usouGratis = true; }
        else {
            c.carimbos++;
            if (c.carimbos >= 5) { c.carimbos -= 5; c.gratis++; ganhouGratis = true; }
        }
    }
    return { ok: true, nome: quem, total: c.ranking[quem], carimbos: c.carimbos,
        gratis: c.gratis, ganhouGratis, usouGratis };
}
export function rankingCinema(e, limite) {
    const c = cinemaEstado(e);
    const coroas = ['👑', '🥈', '🥉'];
    return Object.entries(c.ranking)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, limite || 5)
        .map(([nome, sessoes], i) => ({ nome, sessoes, coroa: coroas[i] || '🎬' }));
}
// Regra dos convidados do dono: com o dono presente na bilheteria,
// entram de graça e são tratados como VIP; sem o dono, pagam normal.
export function convidadoCinema(donoPresente) {
    return donoPresente
        ? { gratis: true, vip: true, texto: 'Convidado do dono: entrada VIP liberada de graça! 👑' }
        : { gratis: false, vip: false, texto: 'Sem o dono aqui, ingresso normal na bilheteria 🎟️' };
}
export function funcionarioDoMes(e, nomes, quando) {
    const c = cinemaEstado(e);
    const lista = (nomes && nomes.length) ? nomes : ['Muse Principal'];
    const d = quando ? new Date(quando) : new Date();
    c.funcionarioMes = lista[(d.getFullYear() * 12 + d.getMonth()) % lista.length];
    return c.funcionarioMes;
}
