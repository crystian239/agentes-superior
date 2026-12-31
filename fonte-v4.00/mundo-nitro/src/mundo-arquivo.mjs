// Exportar / importar o mundo em arquivo JSON (cópia de segurança e
// transporte por arquivo/link, sem servidor e sem conta nova).
//
// O que vai no arquivo: a camada de edição do dono (móveis colocados,
// móveis do desenho guardados/movidos por ambiente), os cômodos criados,
// o inventário e o visual (roupa/acessório do dono e da equipe, estilo
// do balão). NÃO vai: código da equipe, credencial nenhuma, chave de
// API, conversa, tarefas nem presença — arquivo de mundo é para poder
// mandar para outra pessoa sem vazar a sala.
//
// Formato versionado e validado na importação: arquivo adulterado ou de
// outro aplicativo é recusado com motivo em português, e nada é aplicado
// pela metade (a importação devolve um estado novo, limpo, ou lança erro).

export const FORMATO_MUNDO = 'agentes-superior-mundo';
export const VERSAO_MUNDO = 2;

const LIMITES = {
    salas: 200,          // ambientes com edição
    moveisPorSala: 600,  // móveis colocados num ambiente
    foraPorSala: 600,
    posPorSala: 600,
    comodos: 60,         // cômodos criados pelo dono
    inventarioItens: 400,
    coordMax: 63,        // x/y de tile (maior cômodo hoje: 20x15)
    qtdMax: 9999,
    bytesMax: 2 * 1024 * 1024, // arquivo maior que 2 MB não é mundo nosso
};

const RE_NOME_MOVEL = /^[a-z0-9_]{1,64}$/;
const RE_ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const RE_FIGURA = /^[a-z]{2}-\d{1,5}(-\d{1,3}){0,3}(\.[a-z]{2}-\d{1,5}(-\d{1,3}){0,3}){0,11}$/;
const RE_COR = /^#[0-9a-fA-F]{6}$/;

function ehObjeto(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
function textoLimpo(v, max) {
    if (typeof v !== 'string') return null;
    const t = v.replace(/[\u0000-\u001f\u007f]/g, '').trim();
    return t.length <= max ? t : null;
}
function inteiro(v, min, max) {
    return Number.isInteger(v) && v >= min && v <= max ? v : null;
}
function chavePerigosa(k) {
    return k === '__proto__' || k === 'constructor' || k === 'prototype';
}

// Soma de conferência simples (FNV-1a): pega arquivo cortado/adulterado
// por acidente. Não é assinatura nem prova de autoria.
export function somaConferencia(texto) {
    let h = 0x811c9dc5;
    for (let i = 0; i < texto.length; i++) {
        h ^= texto.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
}

function limparCamada(camada, salaId, erros) {
    const limpa = { add: [], fora: [], pos: {}, parede: [] };
    if (camada == null) return limpa;
    if (!ehObjeto(camada)) { erros.push('Ambiente "' + salaId + '" está em formato errado.'); return limpa; }
    const add = Array.isArray(camada.add) ? camada.add : [];
    if (add.length > LIMITES.moveisPorSala) erros.push('Ambiente "' + salaId + '" tem móveis demais.');
    const uids = new Set();
    for (const m of add.slice(0, LIMITES.moveisPorSala)) {
        if (!ehObjeto(m) || !RE_NOME_MOVEL.test(m.nome || '')) {
            erros.push('Móvel com nome inválido no ambiente "' + salaId + '".'); continue;
        }
        const x = inteiro(m.x, 0, LIMITES.coordMax), y = inteiro(m.y, 0, LIMITES.coordMax);
        const dir = inteiro(m.dir, 0, 7);
        const uid = textoLimpo(m.uid, 64);
        if (x == null || y == null || dir == null || !uid) {
            erros.push('Móvel "' + m.nome + '" com lugar/direção inválidos em "' + salaId + '".'); continue;
        }
        if (uids.has(uid)) { erros.push('Móvel repetido (mesmo código) em "' + salaId + '".'); continue; }
        uids.add(uid);
        limpa.add.push({ uid, nome: m.nome, x, y, dir, z: Math.max(0, Math.min(8, Number(m.z) || 0)), estado: inteiro(m.estado, 0, 99) || 0, teleporte: textoLimpo(m.teleporte ?? '', 80) || '', wired: textoLimpo(m.wired ?? '', 80) || '' });
    }
    const fora = Array.isArray(camada.fora) ? camada.fora : [];
    if (fora.length > LIMITES.foraPorSala) erros.push('Ambiente "' + salaId + '" tem itens guardados demais.');
    for (const f of fora.slice(0, LIMITES.foraPorSala)) {
        const chave = textoLimpo(f, 128);
        if (!chave) { erros.push('Item guardado inválido em "' + salaId + '".'); continue; }
        if (!limpa.fora.includes(chave)) limpa.fora.push(chave);
    }
    const pos = ehObjeto(camada.pos) ? camada.pos : {};
    const chavesPos = Object.keys(pos);
    if (chavesPos.length > LIMITES.posPorSala) erros.push('Ambiente "' + salaId + '" tem móveis movidos demais.');
    for (const chave of chavesPos.slice(0, LIMITES.posPorSala)) {
        if (chavePerigosa(chave) || chave.length > 128) {
            erros.push('Móvel movido com código inválido em "' + salaId + '".'); continue;
        }
        const p = pos[chave] || {};
        const x = inteiro(p.x, 0, LIMITES.coordMax), y = inteiro(p.y, 0, LIMITES.coordMax);
        const dir = inteiro(p.dir, 0, 7);
        if (x == null || y == null || dir == null) {
            erros.push('Móvel movido com lugar inválido em "' + salaId + '".'); continue;
        }
        limpa.pos[chave] = { x, y, dir, z: Math.max(0, Math.min(8, Number(p.z) || 0)), teleporte: textoLimpo(p.teleporte ?? '', 80) || '', wired: textoLimpo(p.wired ?? '', 80) || '' };
    }
    const parede = Array.isArray(camada.parede) ? camada.parede : [];
    for (const f of parede.slice(0, 200)) {
        if (Array.isArray(f) && RE_NOME_MOVEL.test(f[0] || '') && Number.isInteger(f[1]) && Number.isInteger(f[2]) && Number.isInteger(f[3]))
            limpa.parede.push([f[0], f[1], f[2], f[3]]);
    }
    return limpa;
}

function limparSistema(bruto) {
    if (!ehObjeto(bruto)) return null;
    // Lista branca: nunca leva código, token, chave, senha ou credencial.
    const chaves = ['versao','nome','saldo','clube','inventario','historico','feitos','emblemas','emblemaEquipado','amigos','visitas','trocas','pets','placar','perfil','respeitos','respeitosDados','pedidosAmizade','notificacoes','favoritos','historicoSalas','eventosInscritos','roupas','marketplace','moderacao','quiz','proximoId'];
    const out = {};
    for (const k of chaves) if (bruto[k] !== undefined) out[k] = bruto[k];
    const texto = JSON.stringify(out);
    if (/codigoEquipe|teamCode|token|senha|password|apiKey|chaveApi|credencial/i.test(texto)) return null;
    return out;
}

function limparComodo(c, erros) {
    if (!ehObjeto(c) || !RE_ID.test(c.id || '')) {
        erros.push('Cômodo criado com código inválido.'); return null;
    }
    const nome = textoLimpo(c.nome, 28);
    const w = inteiro(c.w, 5, 30), h = inteiro(c.h, 5, 30);
    const piso = typeof c.piso === 'string' && /^\d{3}$/.test(c.piso) ? c.piso : null;
    const parede = typeof c.parede === 'string' && /^\d{3}$/.test(c.parede) ? c.parede : null;
    if (!nome || w == null || h == null || !piso || !parede) {
        erros.push('Cômodo "' + (nome || c.id) + '" com nome/tamanho/piso/parede inválidos.');
        return null;
    }
    return { id: c.id, nome, w, h, piso, parede };
}

function limparVisual(visual, erros) {
    const limpo = { dono: {}, equipe: {}, estiloBalao: '' };
    if (visual == null) return limpo;
    if (!ehObjeto(visual)) { erros.push('Visual em formato errado.'); return limpo; }
    const dono = ehObjeto(visual.dono) ? visual.dono : {};
    for (const campo of ['roupa', 'acessorio']) {
        const v = textoLimpo(dono[campo] ?? '', 60);
        if (v == null) erros.push('Visual do dono inválido (' + campo + ').');
        else if (v) limpo.dono[campo] = v;
    }
    if (dono.figura != null && dono.figura !== '') {
        if (typeof dono.figura === 'string' && RE_FIGURA.test(dono.figura)) limpo.dono.figura = dono.figura;
        else erros.push('Figura do dono inválida.');
    }
    if (dono.cor != null && dono.cor !== '') {
        if (typeof dono.cor === 'string' && RE_COR.test(dono.cor)) limpo.dono.cor = dono.cor;
        else erros.push('Cor do dono inválida.');
    }
    const equipe = ehObjeto(visual.equipe) ? visual.equipe : {};
    for (const nome of Object.keys(equipe).slice(0, 30)) {
        if (chavePerigosa(nome) || nome.length > 40) continue;
        const v = textoLimpo(equipe[nome] ?? '', 60);
        if (v == null) { erros.push('Acessório inválido de "' + nome + '".'); continue; }
        if (v) limpo.equipe[nome] = v;
    }
    const balao = textoLimpo(visual.estiloBalao ?? '', 40);
    if (balao == null) erros.push('Estilo do balão inválido.');
    else limpo.estiloBalao = balao;
    return limpo;
}

// Estado de edição (editar.mjs: {v, salas, comodos, inventario}) limpo e
// validado. Devolve {estado, visual, erros}; estado só presta se erros vazio.
export function limparEstadoMundo(bruto, opcoes = {}) {
    const erros = [];
    const estado = { v: 2, salas: {}, comodos: [], inventario: {}, configSalas: {}, teleportes: [], wired: [] };
    if (!ehObjeto(bruto)) return { estado, visual: limparVisual(null, erros), erros: ['O mundo não está em formato de objeto.'] };
    const salas = ehObjeto(bruto.salas) ? bruto.salas : {};
    const idsSalas = Object.keys(salas);
    if (idsSalas.length > LIMITES.salas) erros.push('Ambientes demais no arquivo.');
    for (const id of idsSalas.slice(0, LIMITES.salas)) {
        if (chavePerigosa(id) || !RE_ID.test(id)) { erros.push('Ambiente com código inválido: "' + id + '".'); continue; }
        estado.salas[id] = limparCamada(salas[id], id, erros);
    }
    const comodos = Array.isArray(bruto.comodos) ? bruto.comodos : [];
    if (comodos.length > LIMITES.comodos) erros.push('Cômodos criados demais no arquivo.');
    const idsComodos = new Set();
    const salasBase = opcoes.salasBase ? new Set(opcoes.salasBase) : null;
    for (const c of comodos.slice(0, LIMITES.comodos)) {
        const limpo = limparComodo(c, erros);
        if (!limpo) continue;
        if (idsComodos.has(limpo.id)) { erros.push('Cômodo repetido: "' + limpo.nome + '".'); continue; }
        if (salasBase && salasBase.has(limpo.id)) {
            erros.push('Cômodo "' + limpo.nome + '" usa o código de um ambiente que já existe.');
            continue;
        }
        idsComodos.add(limpo.id);
        estado.comodos.push(limpo);
    }
    const inventario = ehObjeto(bruto.inventario) ? bruto.inventario : {};
    const nomesInv = Object.keys(inventario);
    if (nomesInv.length > LIMITES.inventarioItens) erros.push('Inventário grande demais.');
    for (const nome of nomesInv.slice(0, LIMITES.inventarioItens)) {
        if (!RE_NOME_MOVEL.test(nome)) { erros.push('Item de inventário inválido: "' + nome + '".'); continue; }
        const qtd = inteiro(inventario[nome], 0, LIMITES.qtdMax);
        if (qtd == null) { erros.push('Quantidade inválida de "' + nome + '" no inventário.'); continue; }
        if (qtd > 0) estado.inventario[nome] = qtd;
    }
    if (ehObjeto(bruto.configSalas)) {
        for (const [id, cfg] of Object.entries(bruto.configSalas).slice(0, 200)) {
            if (!RE_ID.test(id) || !ehObjeto(cfg)) continue;
            estado.configSalas[id] = {
                nome: textoLimpo(cfg.nome ?? '', 40) || '', descricao: textoLimpo(cfg.descricao ?? '', 160) || '',
                lotacao: inteiro(cfg.lotacao, 1, 100) || 25,
                senhaHash: textoLimpo(cfg.senhaHash ?? '', 40) || '',
                direitos: Array.isArray(cfg.direitos) ? cfg.direitos.map(x => textoLimpo(x, 40)).filter(Boolean).slice(0, 50) : [],
                piso: /^\d{3}$/.test(cfg.piso || '') ? cfg.piso : '', parede: /^\d{3}$/.test(cfg.parede || '') ? cfg.parede : '',
            };
        }
    }
    estado.teleportes = Array.isArray(bruto.teleportes) ? bruto.teleportes.slice(0, 100).map(t => ehObjeto(t) ? {
        id: textoLimpo(t.id ?? '', 60) || '', de: textoLimpo(t.de ?? '', 40) || '', para: textoLimpo(t.para ?? '', 40) || '',
        x: inteiro(t.x, 0, 63) || 0, y: inteiro(t.y, 0, 63) || 0 } : null).filter(t => t && t.id && t.de && t.para) : [];
    estado.wired = Array.isArray(bruto.wired) ? bruto.wired.slice(0, 100).map(w => ehObjeto(w) ? {
        id: textoLimpo(w.id ?? '', 60) || '', sala: textoLimpo(w.sala ?? '', 40) || '', gatilho: textoLimpo(w.gatilho ?? '', 40) || '',
        acao: textoLimpo(w.acao ?? '', 80) || '' } : null).filter(w => w && w.id) : [];
    return { estado, visual: limparVisual(bruto.visual, erros), sistema: limparSistema(bruto.sistema), erros };
}

// Monta o objeto do arquivo a partir do estado atual do app.
// extras: {nomeMundo, visual:{dono:{roupa,acessorio,figura,cor},
//          equipe:{nome:acessorio}, estiloBalao}, moedas}
export function exportarMundo(estadoEdicao, extras = {}) {
    const bruto = Object.assign({}, estadoEdicao, { visual: extras.visual, sistema: extras.sistema });
    const { estado, visual, sistema, erros } = limparEstadoMundo(bruto, extras);
    if (erros.length) throw new Error('Não deu para exportar: ' + erros[0]);
    const arquivo = {
        formato: FORMATO_MUNDO,
        versao: VERSAO_MUNDO,
        nomeMundo: textoLimpo(extras.nomeMundo ?? 'Meu mundo', 60) || 'Meu mundo',
        exportadoEm: new Date().toISOString(),
        mundo: Object.assign({}, estado, { visual, sistema }),
    };
    const moedas = inteiro(extras.moedas, 0, 999999999);
    if (moedas != null) arquivo.mundo.moedas = moedas;
    arquivo.soma = somaConferencia(JSON.stringify(arquivo.mundo));
    return arquivo;
}

export function serializarMundo(estadoEdicao, extras = {}) {
    return JSON.stringify(exportarMundo(estadoEdicao, extras), null, 2);
}

export function nomeArquivoMundo(data = new Date()) {
    const p = (n) => String(n).padStart(2, '0');
    return 'meu-mundo-' + data.getFullYear() + p(data.getMonth() + 1) + p(data.getDate()) +
        '-' + p(data.getHours()) + p(data.getMinutes()) + '.json';
}

// Valida sem aplicar. Aceita texto JSON ou objeto já lido.
export function validarArquivoMundo(entrada, opcoes = {}) {
    let obj = entrada;
    if (typeof entrada === 'string') {
        if (entrada.length > LIMITES.bytesMax) {
            return { ok: false, erros: ['Arquivo grande demais para ser um mundo (máximo 2 MB).'], avisos: [] };
        }
        try { obj = JSON.parse(entrada); }
        catch (e) { return { ok: false, erros: ['Esse arquivo não é um JSON válido.'], avisos: [] }; }
    }
    if (!ehObjeto(obj) || obj.formato !== FORMATO_MUNDO) {
        return { ok: false, erros: ['Esse arquivo não é um mundo do Agentes Superior.'], avisos: [] };
    }
    if (![1, VERSAO_MUNDO].includes(obj.versao)) {
        return { ok: false, erros: ['Versão ' + obj.versao + ' do arquivo não é suportada por esta versão do aplicativo (esperada: ' + VERSAO_MUNDO + ').'], avisos: [] };
    }
    const avisos = [];
    if (obj.soma && obj.soma !== somaConferencia(JSON.stringify(obj.mundo))) {
        avisos.push('A soma de conferência não bate: o arquivo pode ter sido cortado ou mexido na mão.');
    }
    const { estado, visual, sistema, erros } = limparEstadoMundo(obj.mundo, opcoes);
    // Móvel que esta versão do app não conhece: avisa, não bloqueia
    // (furniEfetivos já ignora nome fora do catálogo ao desenhar).
    if (opcoes.catalogoNomes) {
        const conhecidos = opcoes.catalogoNomes instanceof Set
            ? opcoes.catalogoNomes : new Set(opcoes.catalogoNomes);
        const desconhecidos = new Set();
        for (const id of Object.keys(estado.salas)) {
            for (const m of estado.salas[id].add) {
                if (!conhecidos.has(m.nome)) desconhecidos.add(m.nome);
            }
        }
        for (const nome of Object.keys(estado.inventario)) {
            if (!conhecidos.has(nome)) desconhecidos.add(nome);
        }
        if (desconhecidos.size) {
            avisos.push(desconhecidos.size + ' móvel(is) deste arquivo não existem nesta versão do aplicativo e não vão aparecer: ' +
                [...desconhecidos].slice(0, 5).join(', ') + (desconhecidos.size > 5 ? '…' : ''));
        }
    }
    const moedas = ehObjeto(obj.mundo) ? inteiro(obj.mundo.moedas, 0, 999999999) : null;
    return {
        ok: erros.length === 0,
        erros, avisos,
        nomeMundo: textoLimpo(obj.nomeMundo ?? '', 60) || 'Mundo importado',
        exportadoEm: typeof obj.exportadoEm === 'string' ? obj.exportadoEm : null,
        estado, visual, sistema, moedas,
    };
}

// Importa de verdade: devolve {estado, visual, moedas, nomeMundo, avisos}
// pronto para o app trocar o estado atual (e reaplicar na tela), ou lança
// Error com o motivo em português. Nunca devolve estado pela metade.
export function importarMundo(entrada, opcoes = {}) {
    const r = validarArquivoMundo(entrada, opcoes);
    if (!r.ok) throw new Error(r.erros[0]);
    return r;
}

// Resumo para a tela de confirmação ("isto vai trocar seu mundo atual").
export function resumoMundo(estado) {
    let moveis = 0, guardados = 0;
    for (const id of Object.keys((estado && estado.salas) || {})) {
        const c = estado.salas[id] || {};
        moveis += (c.add || []).length;
        guardados += (c.fora || []).length;
    }
    const inventario = Object.values((estado && estado.inventario) || {})
        .reduce((s, q) => s + (Number.isInteger(q) ? q : 0), 0);
    return {
        comodosCriados: ((estado && estado.comodos) || []).length,
        ambientesEditados: Object.keys((estado && estado.salas) || {}).length,
        moveisColocados: moveis,
        moveisGuardados: guardados,
        itensInventario: inventario,
        teleportes: ((estado && estado.teleportes) || []).length,
        regrasWired: ((estado && estado.wired) || []).length,
    };
}
