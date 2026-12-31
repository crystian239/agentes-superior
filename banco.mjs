// Banco de dados SQLite (node:sqlite) para contas, sessões, salas, inventários, carteiras, mercado, WIRED e moderação.
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { COTA_BC_INICIAL } from './app-nativo/regras/motor/economia.js';
import { guardar, tirar } from './app-nativo/regras/motor/inventario.js';
import { normalizarNome } from './app-nativo/regras/motor/social.js';

const DURACAO_SESSAO_MS = 30 * 864e5;
const FIGURA_PADRAO = 'hd-180-10.hr-100-45.ch-255-92.lg-280-82.sh-305-62';

const MERCADO_INICIAL = [
    { id: 'mkt-1', classe: 'chair_plasto*3', nome: 'Cadeira Plasto', vendedor: 'Hotel Aurora', vendedorId: 'hotel', preco: 4 },
    { id: 'mkt-2', classe: 'rare_dragonlamp*4', nome: 'Lâmpada de Dragão', vendedor: 'Hotel Aurora', vendedorId: 'hotel', preco: 45 },
    { id: 'mkt-3', classe: 'throne', nome: 'Trono', vendedor: 'Hotel Aurora', vendedorId: 'hotel', preco: 80 },
    { id: 'mkt-4', classe: 'queue_tile1*3', nome: 'Habbo Roller Azul', vendedor: 'Hotel Aurora', vendedorId: 'hotel', preco: 7 },
    { id: 'mkt-5', classe: 'edice', nome: 'Holo-Dado', vendedor: 'Hotel Aurora', vendedorId: 'hotel', preco: 12 },
    { id: 'mkt-6', classe: 'wf_act_toggle_state', nome: 'Efeito WIRED: Mudar Estado', vendedor: 'Hotel Aurora', vendedorId: 'hotel', preco: 6 },
];

export function hashSenha(senha) {
    const salt = crypto.randomBytes(16).toString('hex');
    const chave = crypto.scryptSync(String(senha), salt, 64).toString('hex');
    return `${salt}:${chave}`;
}

export function verificarSenha(senha, hash) {
    const [salt, esperado] = String(hash ?? '').split(':');
    if (!salt || !esperado) return false;
    try {
        const atual = crypto.scryptSync(String(senha), salt, 64);
        const exp = Buffer.from(esperado, 'hex');
        return atual.length === exp.length && crypto.timingSafeEqual(atual, exp);
    } catch { return false; }
}

const perfilPadrao = () => ({
    figura: FIGURA_PADRAO,
    lema: '',
    guardaRoupa: Array(10).fill(null),
    respeitos: 0,
    relacoes: {},
    amigos: [],
    pedidosAmizade: [],
    pedidosEnviados: [],
    recadosNovos: {},
    mensagensPrivadas: {},
    listaGrupos: [],
    bloqueados: [],
    denuncias: [],
    notificacoes: [],
    fotos: [],
    xp: 0,
    progresso: {},
    conquistasGanhas: {},
    missoes: {},
    emblemasDesbloqueados: ['AURORA'],
    grupos: [],
    emblemas: ['AURORA'],
    efeitos: [],
    conquistas: {},
    historicoEconomia: [],
});

const carteiraPadrao = () => ({
    creditos: 2500, duckets: 1500, diamantes: 200,
    hcAte: 0, bcAte: 0, bcUsados: 0, bcLimite: COTA_BC_INICIAL,
    vendas: 0, bonusDia: '', itens: {},
});

const parse = (texto, padrao) => {
    try { return JSON.parse(texto); } catch { return padrao; }
};

export function abrirBanco(caminho = ':memory:') {
    if (caminho !== ':memory:') fs.mkdirSync(path.dirname(caminho), { recursive: true });
    const sqlite = new DatabaseSync(caminho);
    if (caminho !== ':memory:') sqlite.exec('PRAGMA journal_mode = WAL;');

    sqlite.exec(`
        CREATE TABLE IF NOT EXISTS contas (
            id TEXT PRIMARY KEY,
            usuario TEXT UNIQUE NOT NULL,
            nome TEXT NOT NULL,
            senha_hash TEXT NOT NULL,
            criado_em INTEGER NOT NULL,
            ultimo_login INTEGER NOT NULL,
            perfil_json TEXT NOT NULL,
            inventario_json TEXT NOT NULL,
            carteira_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS sessoes (
            token TEXT PRIMARY KEY,
            conta_id TEXT NOT NULL,
            criado_em INTEGER NOT NULL,
            expira_em INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS salas (
            id TEXT PRIMARY KEY,
            dono_id TEXT NOT NULL,
            dono_nome TEXT NOT NULL,
            nome TEXT NOT NULL,
            dados_json TEXT NOT NULL,
            atualizado_em INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS mercado (
            id TEXT PRIMARY KEY,
            classe TEXT NOT NULL,
            nome TEXT NOT NULL,
            vendedor TEXT NOT NULL,
            vendedor_id TEXT NOT NULL,
            preco INTEGER NOT NULL,
            criada INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS wired_vars (
            chave TEXT PRIMARY KEY,
            valor REAL NOT NULL
        );
        CREATE TABLE IF NOT EXISTS moderacao_salas (
            sala_id TEXT PRIMARY KEY,
            dados_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS denuncias (
            id TEXT PRIMARY KEY,
            dados_json TEXT NOT NULL,
            criada INTEGER NOT NULL
        );
    `);

    const totalMercado = sqlite.prepare('SELECT COUNT(*) AS n FROM mercado').get().n;
    if (!totalMercado) {
        const ins = sqlite.prepare('INSERT OR IGNORE INTO mercado (id, classe, nome, vendedor, vendedor_id, preco, criada) VALUES (?, ?, ?, ?, ?, ?, ?)');
        const agora = Date.now();
        MERCADO_INICIAL.forEach((o, i) => ins.run(o.id, o.classe, o.nome, o.vendedor, o.vendedorId, o.preco, agora - (MERCADO_INICIAL.length - i) * 900e3));
    }

    const qContaId = sqlite.prepare('SELECT * FROM contas WHERE id = ?');
    const qContaUsr = sqlite.prepare('SELECT * FROM contas WHERE usuario = ?');
    const qSessao = sqlite.prepare('SELECT s.token, s.expira_em, c.id, c.usuario, c.nome, c.criado_em FROM sessoes s JOIN contas c ON c.id = s.conta_id WHERE s.token = ?');
    const qSalasDono = sqlite.prepare('SELECT * FROM salas WHERE dono_id = ? ORDER BY rowid');
    const qSalaId = sqlite.prepare('SELECT * FROM salas WHERE id = ?');

    const contaPublica = c => ({ id: c.id, usuario: c.usuario, nome: c.nome, criadoEm: c.criado_em });

    // O nome do hotel é único: é por ele que as pessoas acham umas às outras.
    // shortcut: percorre todas as contas; crie uma coluna com índice quando passar de uns 10 mil cadastros.
    function contaPorNome(nome) {
        const chave = normalizarNome(nome);
        return chave ? sqlite.prepare('SELECT id, nome FROM contas').all().find(c => normalizarNome(c.nome) === chave) ?? null : null;
    }
    const nomeLivre = (nome, contaId) => !/\p{Cc}/u.test(nome) && [undefined, contaId].includes(contaPorNome(nome)?.id);

    function novaSessao(contaId) {
        const token = crypto.randomBytes(24).toString('hex');
        const agora = Date.now();
        sqlite.prepare('INSERT INTO sessoes (token, conta_id, criado_em, expira_em) VALUES (?, ?, ?, ?)').run(token, contaId, agora, agora + DURACAO_SESSAO_MS);
        return token;
    }

    function obterSessao(token) {
        if (!token || typeof token !== 'string') return null;
        const row = qSessao.get(token);
        if (!row) return null;
        if (row.expira_em <= Date.now()) {
            sqlite.prepare('DELETE FROM sessoes WHERE token = ?').run(token);
            return null;
        }
        return { token: row.token, conta: { id: row.id, usuario: row.usuario, nome: row.nome, criadoEm: row.criado_em } };
    }

    function encerrarSessao(token) {
        if (token) sqlite.prepare('DELETE FROM sessoes WHERE token = ?').run(String(token));
    }

    function obterCarteira(donoId) {
        const id = String(donoId || 'local').slice(0, 64);
        const row = qContaId.get(id);
        if (row) return { ...carteiraPadrao(), ...parse(row.carteira_json, {}), itens: parse(row.carteira_json, {}).itens ?? {} };
        return null;
    }

    function salvarCarteira(donoId, c) {
        const id = String(donoId || 'local').slice(0, 64);
        const row = qContaId.get(id);
        if (!row) return false;
        const dados = {
            creditos: Math.max(0, Math.floor(Number(c.creditos) || 0)),
            duckets: Math.max(0, Math.floor(Number(c.duckets) || 0)),
            diamantes: Math.max(0, Math.floor(Number(c.diamantes) || 0)),
            hcAte: Number(c.hcAte) || 0,
            bcAte: Number(c.bcAte) || 0,
            bcUsados: Math.max(0, Math.floor(Number(c.bcUsados) || 0)),
            bcLimite: Math.max(0, Math.floor(Number(c.bcLimite) || COTA_BC_INICIAL)),
            vendas: Math.max(0, Math.floor(Number(c.vendas) || 0)),
            bonusDia: String(c.bonusDia || ''),
            itens: c.itens ?? {},
        };
        sqlite.prepare('UPDATE contas SET carteira_json = ? WHERE id = ?').run(JSON.stringify(dados), id);
        return true;
    }

    // Só o perfil, sem salas nem carteira: é o que amizades e recados precisam.
    function perfilDe(contaId) {
        const r = qContaId.get(contaId);
        return r ? { ...perfilPadrao(), ...parse(r.perfil_json, {}), nome: r.nome } : null;
    }

    function buscarContas(trecho, menos) {
        const k = normalizarNome(trecho);
        return sqlite.prepare('SELECT id, nome, perfil_json FROM contas').all()
            .filter(c => c.id !== menos && normalizarNome(c.nome).includes(k)).slice(0, 10)
            .map(c => ({ nome: c.nome, figura: parse(c.perfil_json, {}).figura || FIGURA_PADRAO }));
    }

    function carregarEstadoConta(contaId) {
        const row = qContaId.get(contaId);
        if (!row) return null;
        const perfil = { ...perfilPadrao(), ...parse(row.perfil_json, {}) };
        const inventario = parse(row.inventario_json, {});
        const carteira = { ...carteiraPadrao(), ...parse(row.carteira_json, {}) };
        const salas = qSalasDono.all(contaId).map(r => {
            const d = parse(r.dados_json, {});
            return { ...d, id: r.id, donoId: r.dono_id, donoNome: r.dono_nome, nome: d.nome || r.nome };
        });
        return {
            donoId: row.id,
            conta: contaPublica(row),
            criadoEm: row.criado_em,
            nome: row.nome,
            ...perfil,
            inventario,
            moedas: { creditos: carteira.creditos, duckets: carteira.duckets, diamantes: carteira.diamantes },
            hcAte: carteira.hcAte,
            bcAte: carteira.bcAte,
            bcUsados: carteira.bcUsados,
            bcLimite: carteira.bcLimite,
            vendasMercado: carteira.vendas,
            atual: 0,
            salas,
        };
    }

    const CAMPOS_PERFIL = ['figura', 'lema', 'guardaRoupa', 'respeitos', 'relacoes', 'amigos', 'pedidosAmizade', 'pedidosEnviados', 'recadosNovos', 'mensagensPrivadas', 'listaGrupos', 'bloqueados', 'denuncias', 'notificacoes', 'fotos', 'xp', 'progresso', 'conquistasGanhas', 'missoes', 'emblemasDesbloqueados', 'grupos', 'emblemas', 'efeitos', 'conquistas', 'historicoEconomia', 'favoritas'];

    function salvarEstadoConta(contaId, estadoParcial) {
        const row = qContaId.get(contaId);
        if (!row || !estadoParcial || typeof estadoParcial !== 'object') return false;
        const perfil = { ...perfilPadrao(), ...parse(row.perfil_json, {}) };
        for (const k of CAMPOS_PERFIL) if (k in estadoParcial && estadoParcial[k] !== undefined) perfil[k] = estadoParcial[k];
        const pedido = typeof estadoParcial.nome === 'string' ? estadoParcial.nome.trim().slice(0, 18) : '';
        const nome = pedido && nomeLivre(pedido, contaId) ? pedido : row.nome;
        const inventario = estadoParcial.inventario && typeof estadoParcial.inventario === 'object' ? estadoParcial.inventario : parse(row.inventario_json, {});
        sqlite.prepare('UPDATE contas SET nome = ?, perfil_json = ?, inventario_json = ? WHERE id = ?')
            .run(nome, JSON.stringify(perfil), JSON.stringify(inventario), contaId);
        if (nome !== row.nome) sqlite.prepare('UPDATE salas SET dono_nome = ? WHERE dono_id = ?').run(nome, contaId);
        if (Array.isArray(estadoParcial.salas)) {
            for (const s of estadoParcial.salas) {
                if (s && !s.publica && s.id) salvarSala(contaId, nome, s);
            }
        }
        return { nome };
    }

    function salvarSala(donoId, donoNome, sala) {
        if (!sala || typeof sala !== 'object') return { erro: 'invalido' };
        const id = String(sala.id || crypto.randomUUID()).slice(0, 64);
        if (!/^[\w-]{1,64}$/.test(id)) return { erro: 'id_invalido' };
        const existente = qSalaId.get(id);
        if (existente && existente.dono_id !== donoId) return { erro: 'proibido' };
        const nome = String(sala.nome || 'Sala').trim().slice(0, 60) || 'Sala';
        const copia = { ...sala, id, donoId, donoNome, nome };
        sqlite.prepare(`
            INSERT INTO salas (id, dono_id, dono_nome, nome, dados_json, atualizado_em)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET dono_nome = excluded.dono_nome, nome = excluded.nome, dados_json = excluded.dados_json, atualizado_em = excluded.atualizado_em
        `).run(id, donoId, donoNome, nome, JSON.stringify(copia), Date.now());
        return { ok: true, id, sala: copia };
    }

    function excluirSala(donoId, salaId) {
        const existente = qSalaId.get(salaId);
        if (!existente) return { ok: false, erro: 'nao_encontrada' };
        if (existente.dono_id !== donoId) return { ok: false, erro: 'proibido' };
        sqlite.prepare('DELETE FROM salas WHERE id = ?').run(salaId);
        return { ok: true };
    }

    function obterSala(salaId) {
        const r = qSalaId.get(String(salaId || ''));
        if (!r) return null;
        const dados = parse(r.dados_json, {});
        return { id: r.id, donoId: r.dono_id, donoNome: r.dono_nome, atualizadoEm: r.atualizado_em, dados: { ...dados, id: r.id, donoId: r.dono_id, donoNome: r.dono_nome } };
    }

    function listarSalas(solicitanteId = '') {
        return sqlite.prepare('SELECT * FROM salas ORDER BY atualizado_em DESC').all().map(r => {
            const d = parse(r.dados_json, {});
            return {
                id: r.id, donoId: r.dono_id, donoNome: r.dono_nome, nome: d.nome || r.nome,
                desc: d.desc || '', categoria: d.categoria || 'Outras', etiquetas: d.etiquetas || [],
                acesso: d.acesso || 'aberta', maxPessoas: d.maxPessoas || 50,
                planta: d.planta, piso: d.piso || { cor: '#989865', xadrez: false }, parede: d.parede || { cor: '#bdbfce' },
                visitas: d.visitas || 0, ultima: d.ultima || r.atualizado_em,
            };
        }).filter(s => s.acesso !== 'invisivel' || (solicitanteId && (s.donoId === solicitanteId || convidadoPode(lerModeracao(s.id), solicitanteId, 'entrar'))));
    }

    function migrarEstadoLocal(contaId, estadoLocal) {
        const row = qContaId.get(contaId);
        if (!row || !estadoLocal || typeof estadoLocal !== 'object') {
            return { estado: carregarEstadoConta(contaId), migrados: { salas: 0, itens: 0 } };
        }
        const perfil = { ...perfilPadrao(), ...parse(row.perfil_json, {}) };
        if (typeof estadoLocal.figura === 'string' && estadoLocal.figura.trim()) perfil.figura = estadoLocal.figura.trim();
        if (typeof estadoLocal.lema === 'string') perfil.lema = estadoLocal.lema.slice(0, 38);
        if (Array.isArray(estadoLocal.guardaRoupa)) {
            perfil.guardaRoupa = Array.from({ length: 10 }, (_, i) => perfil.guardaRoupa?.[i] || estadoLocal.guardaRoupa[i] || null);
        }
        perfil.xp = Math.max(perfil.xp || 0, Number(estadoLocal.xp) || 0);
        perfil.respeitos = Math.max(perfil.respeitos || 0, Number(estadoLocal.respeitos) || 0);
        if (estadoLocal.progresso && typeof estadoLocal.progresso === 'object') {
            perfil.progresso = { ...perfil.progresso };
            for (const [k, v] of Object.entries(estadoLocal.progresso)) perfil.progresso[k] = Math.max(Number(perfil.progresso[k]) || 0, Number(v) || 0);
        }
        if (estadoLocal.conquistasGanhas && typeof estadoLocal.conquistasGanhas === 'object') {
            perfil.conquistasGanhas = { ...perfil.conquistasGanhas, ...estadoLocal.conquistasGanhas };
        }
        for (const k of ['emblemasDesbloqueados', 'emblemas', 'grupos']) {
            if (Array.isArray(estadoLocal[k])) perfil[k] = [...new Set([...(perfil[k] || []), ...estadoLocal[k]])];
        }
        if (Array.isArray(estadoLocal.amigos)) {
            const mapa = new Map((perfil.amigos || []).map(a => [String(a.nome || a).toLowerCase(), a]));
            for (const a of estadoLocal.amigos) {
                const k = String(a?.nome || a || '').toLowerCase();
                if (k && !mapa.has(k)) mapa.set(k, a);
            }
            perfil.amigos = [...mapa.values()];
        }
        if (Array.isArray(estadoLocal.fotos)) {
            const vistos = new Set((perfil.fotos || []).map(f => f.id));
            perfil.fotos = [...(perfil.fotos || []), ...estadoLocal.fotos.filter(f => f && !vistos.has(f.id))].slice(0, 12);
        }

        const inventario = parse(row.inventario_json, {});
        let itensMigrados = 0;
        if (estadoLocal.inventario && typeof estadoLocal.inventario === 'object') {
            for (const [classe, entry] of Object.entries(estadoLocal.inventario)) {
                const qtd = Math.max(0, Math.floor(Number(entry?.n) || 0));
                if (!qtd) continue;
                const atual = inventario[classe] ?? { n: 0, novos: 0 };
                atual.n += qtd;
                atual.novos = (atual.novos || 0) + Math.max(0, Math.floor(Number(entry?.novos) || 0));
                if (Array.isArray(entry?.pares) && entry.pares.length) atual.pares = [...(atual.pares || []), ...entry.pares];
                inventario[classe] = atual;
                itensMigrados += qtd;
            }
        }

        sqlite.prepare('UPDATE contas SET perfil_json = ?, inventario_json = ? WHERE id = ?')
            .run(JSON.stringify(perfil), JSON.stringify(inventario), contaId);

        let salasMigradas = 0;
        if (Array.isArray(estadoLocal.salas)) {
            for (const s of estadoLocal.salas) {
                if (!s || s.publica || !s.planta) continue;
                let id = String(s.id || crypto.randomUUID()).slice(0, 64);
                const existe = /^[\w-]{1,64}$/.test(id) ? qSalaId.get(id) : null;
                if (!/^[\w-]{1,64}$/.test(id) || (existe && existe.dono_id !== contaId)) id = crypto.randomUUID();
                const res = salvarSala(contaId, row.nome, { ...s, id });
                if (res.ok) salasMigradas++;
            }
        }

        return { estado: carregarEstadoConta(contaId), migrados: { salas: salasMigradas, itens: itensMigrados } };
    }

    function criarConta({ usuario, senha, nome, estadoLocal } = {}) {
        const usr = String(usuario ?? '').trim().toLowerCase();
        if (!/^[a-z0-9_.-]{3,18}$/.test(usr)) return { erro: 'usuario_invalido' };
        if (typeof senha !== 'string' || senha.length < 4) return { erro: 'senha_curta' };
        if (qContaUsr.get(usr)) return { erro: 'usuario_existe' };
        const id = crypto.randomUUID();
        const apelido = String(nome || usuario).trim().slice(0, 18) || usr;
        if (!nomeLivre(apelido)) return { erro: 'nome_existe' };
        const agora = Date.now();
        sqlite.prepare(`
            INSERT INTO contas (id, usuario, nome, senha_hash, criado_em, ultimo_login, perfil_json, inventario_json, carteira_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(id, usr, apelido, hashSenha(senha), agora, agora, JSON.stringify(perfilPadrao()), JSON.stringify({}), JSON.stringify(carteiraPadrao()));
        if (estadoLocal && typeof estadoLocal === 'object') migrarEstadoLocal(id, estadoLocal);
        const token = novaSessao(id);
        return { token, conta: contaPublica(qContaId.get(id)), estado: carregarEstadoConta(id) };
    }

    function autenticar({ usuario, senha } = {}) {
        const usr = String(usuario ?? '').trim().toLowerCase();
        const row = qContaUsr.get(usr);
        if (!row || !verificarSenha(senha, row.senha_hash)) return null;
        sqlite.prepare('UPDATE contas SET ultimo_login = ? WHERE id = ?').run(Date.now(), row.id);
        const token = novaSessao(row.id);
        return { token, conta: contaPublica(row), estado: carregarEstadoConta(row.id) };
    }

    function acharMovel(moveis, { movelId, indice, movel } = {}) {
        if (movelId) {
            const i = moveis.findIndex(m => m.idMobi === movelId);
            if (i >= 0) return i;
        }
        if (typeof indice === 'number' && moveis[indice]) return indice;
        if (movel?.classe) {
            return moveis.findIndex(m => m.classe === movel.classe && (m.lado ? m.lado === movel.lado && m.linha === movel.linha && m.pos === movel.pos : m.x === movel.x && m.y === movel.y && m.z === movel.z));
        }
        return -1;
    }

    function aplicarOperacaoSala(salaId, op, payload = {}) {
        const reg = obterSala(salaId);
        if (!reg) return null;
        const dados = reg.dados;
        dados.moveis ??= [];
        const moveis = dados.moveis;
        if (op === 'colocar' && payload.movel) {
            moveis.push({ ...payload.movel });
        } else if (op === 'mover') {
            const i = acharMovel(moveis, payload);
            if (i >= 0 && payload.lugar) Object.assign(moveis[i], payload.lugar);
        } else if (op === 'girar') {
            const i = acharMovel(moveis, payload);
            if (i >= 0 && (payload.dir != null || payload.z != null)) Object.assign(moveis[i], { movidoPor: 'jogador ' + reg.donoNome, ...(payload.dir != null && { dir: payload.dir }), ...(payload.z != null && { z: payload.z }) });
        } else if (op === 'guardar') {
            const i = acharMovel(moveis, payload);
            if (i >= 0) moveis.splice(i, 1);
        } else if (op === 'usar') {
            const i = acharMovel(moveis, payload);
            if (i >= 0 && payload.estado != null) moveis[i].estado = payload.estado;
        } else if (op === 'bola') {
            const i = acharMovel(moveis, payload);
            if (i >= 0) Object.assign(moveis[i], { ...(payload.x != null && { x: payload.x }), ...(payload.y != null && { y: payload.y }), ...(payload.z != null && { z: payload.z }) });
        } else if (op === 'recolher_tudo') {
            dados.moveis = moveis.filter(m => m.temporario);
        } else if (op === 'decorar' && payload.decoracao) {
            if (payload.decoracao.piso) dados.piso = payload.decoracao.piso;
            if (payload.decoracao.parede) dados.parede = payload.decoracao.parede;
            if (typeof payload.decoracao.atravessar === 'boolean') dados.atravessar = payload.decoracao.atravessar;
        } else if (op === 'planta' && payload.planta) {
            dados.planta = payload.planta;
            if (Array.isArray(payload.moveis)) dados.moveis = payload.moveis;
        }
        salvarSala(reg.donoId, reg.donoNome, dados);
        return { donoId: reg.donoId, dados };
    }

    // O que o WIRED do app nativo muda: só estes campos, móvel por móvel, para não desfazer o que outra pessoa ou um agente acabou de mexer.
    const CAMPOS_WIRED = ['estado', 'x', 'y', 'z', 'dir', 'wired', 'idWired', 'vars', 'tempo', 'duracao', 'bau', 'uiCfg', 'contractCfg', 'rotulo', 'rotuloFixo', 'recordes', 'premiado'];
    const CAMPOS_WIRED_SALA = ['varsHabbo', 'varsSala', 'bots', 'mascotes'];
    function gravarWired(contaId, salaId, moveis, doQuarto) {
        const reg = obterSala(salaId);
        if (reg?.donoId !== contaId) return null;
        const mesclar = (alvo, novo, campos) => { for (const k of campos) if (novo?.[k] === null) delete alvo[k]; else if (novo?.[k] !== undefined) alvo[k] = novo[k]; };
        const porId = new Map((reg.dados.moveis ?? []).map(m => [m.idMobi, m]));
        for (const { id, campos } of moveis) if (id && porId.has(id)) mesclar(porId.get(id), campos, CAMPOS_WIRED);
        mesclar(reg.dados, doQuarto, CAMPOS_WIRED_SALA);
        salvarSala(reg.donoId, reg.donoNome, reg.dados);
        return reg.dados;
    }

    // ---------- Inventário mexido pelo servidor (app nativo): o que sai de um lugar entra no outro na mesma gravação

    function mexerInventario(contaId, mudar) {
        sqlite.exec('BEGIN IMMEDIATE');
        try {
            const inventario = parse(qContaId.get(contaId)?.inventario_json, {}), r = mudar(inventario);
            if (r) sqlite.prepare('UPDATE contas SET inventario_json = ? WHERE id = ?').run(JSON.stringify(inventario), contaId);
            sqlite.exec('COMMIT');
            return r ? { ...r, inventario } : null;
        } catch (e) { sqlite.exec('ROLLBACK'); throw e; }
    }

    const devolver = (inventario, m) => { if (!m.temporario) guardar(inventario, m.classe, 1, m.par == null ? [] : [m.par]); };

    // Muda o quarto ou o exclui. O que "mudar" tira dele ("saem") volta ao inventário do dono na mesma gravação; null se o quarto não é dele.
    const reformarSala = (contaId, salaId, mudar) => mexerInventario(contaId, inventario => {
        const reg = obterSala(salaId);
        if (reg?.donoId !== contaId) return null;
        const { saem = [], excluir } = mudar(reg.dados);
        for (const m of saem) devolver(inventario, m);
        if (excluir) excluirSala(contaId, salaId); else salvarSala(contaId, reg.donoNome, reg.dados);
        return { dados: reg.dados, saem: saem.length };
    });

    // Põe na sala, guarda um móvel ou recolhe todos; null se o móvel não estava onde deveria.
    const moverComInventario = (contaId, salaId, op, corpo) => mexerInventario(contaId, inventario => {
        const moveis = obterSala(salaId)?.dados.moveis ?? [];
        let movel;
        if (op === 'colocar') {
            const tirado = tirar(inventario, String(corpo.movel?.classe));
            if (!tirado) return null;
            movel = { ...corpo.movel, idMobi: crypto.randomUUID(), ...(tirado.par != null && { par: tirado.par }) };
        } else if (op === 'guardar') {
            movel = moveis[acharMovel(moveis, { movelId: corpo.movelId })];
            if (!movel) return null;
            devolver(inventario, movel);
        } else for (const m of moveis) devolver(inventario, m);
        return { ...aplicarOperacaoSala(salaId, op, { ...corpo, movel }), movel };
    });

    // Compra: cobra e entrega juntos. Teleporte vem em par, com um número que nenhum outro da conta usa.
    const entregarCompra = (contaId, carteira, classe, qtd, tele) => mexerInventario(contaId, inventario => {
        if (tele) {
            const usados = [...carregarEstadoConta(contaId).salas.flatMap(s => (s.moveis ?? []).map(m => m.par ?? 0)), ...Object.values(inventario).flatMap(i => i.pares ?? [])];
            let par = usados.reduce((a, b) => Math.max(a, b), 0);
            for (let i = 0; i < qtd; i++) { par++; guardar(inventario, classe, 2, [par, par]); }
        } else guardar(inventario, classe, qtd);
        salvarCarteira(contaId, carteira);
        return {};
    });

    const premiar = (contaId, classe) => mexerInventario(contaId, inventario => { guardar(inventario, classe, 1); return {}; });

    const verInventario = contaId => mexerInventario(contaId, inventario => { for (const i of Object.values(inventario)) i.novos = 0; return {}; }).inventario;

    // Mercado no app nativo: o móvel sai do inventário (fica guardado na oferta) ou volta a ele na mesma gravação.
    // Teleporte em par fica de fora: a oferta e a troca com o site não guardam o número do par.
    const contem = (inventario, classes) => classes.every(c => Object.hasOwn(inventario, c) && !inventario[c].pares?.length && inventario[c].n >= classes.filter(x => x === c).length);
    const lerInventario = contaId => parse(qContaId.get(contaId)?.inventario_json, {});
    const temMoveis = (contaId, classes) => contem(lerInventario(contaId), classes);
    const anunciarDoInventario = (contaId, oferta) => mexerInventario(contaId, inventario => {
        if (!contem(inventario, [oferta.classe])) return null;
        tirar(inventario, oferta.classe); inserirOferta(oferta);
        return {};
    });
    const entregarDoMercado = (contaId, classe, gravar) => mexerInventario(contaId, inventario => { guardar(inventario, classe, 1); gravar(); return {}; });

    // Troca com alguém no app nativo: os dois lados mudam juntos, ou nenhum. Devolve quem não tem o que ofereceu, ou null.
    function trocarMoveis(a, b) {
        sqlite.exec('BEGIN IMMEDIATE');
        try {
            const lados = [a, b].map(l => ({ ...l, inventario: lerInventario(l.contaId), carteira: obterCarteira(l.contaId) }));
            const falta = lados.find(l => !l.carteira || !contem(l.inventario, l.itens) || l.carteira.creditos < l.creditos);
            if (!falta) {
                for (const l of lados) for (const c of l.itens) tirar(l.inventario, c);
                lados.forEach((l, i) => {
                    const outro = lados[1 - i];
                    for (const c of outro.itens) guardar(l.inventario, c, 1);
                    l.carteira.creditos += outro.creditos - l.creditos; l.carteira.vendas++;
                    salvarCarteira(l.contaId, l.carteira);
                    sqlite.prepare('UPDATE contas SET inventario_json = ? WHERE id = ?').run(JSON.stringify(l.inventario), l.contaId);
                });
            }
            sqlite.exec('COMMIT');
            return falta ? falta.nome : null;
        } catch (e) { sqlite.exec('ROLLBACK'); throw e; }
    }

    const listarMercado = () => sqlite.prepare('SELECT id, classe, nome, vendedor, vendedor_id AS vendedorId, preco, criada FROM mercado ORDER BY criada DESC').all();
    const inserirOferta = o => sqlite.prepare('INSERT OR REPLACE INTO mercado (id, classe, nome, vendedor, vendedor_id, preco, criada) VALUES (?, ?, ?, ?, ?, ?, ?)').run(o.id, o.classe, o.nome, o.vendedor, o.vendedorId, o.preco, o.criada);
    const removerOferta = id => sqlite.prepare('DELETE FROM mercado WHERE id = ?').run(String(id));

    const lerWiredVar = chave => sqlite.prepare('SELECT valor FROM wired_vars WHERE chave = ?').get(chave)?.valor ?? 0;
    const gravarWiredVar = (chave, valor) => sqlite.prepare('INSERT INTO wired_vars (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor').run(chave, valor);

    // Convidado do dono: até quando vale (0 = sem prazo) e o que pode fazer na sala.
    const convidadoPode = (m, contaId, o) => { const c = m.convidados?.[contaId]; return !!c && (!c.expira || c.expira > Date.now()) && (!o || c.pode.includes(o)); };
    const lerModeracao = salaId => parse(sqlite.prepare('SELECT dados_json FROM moderacao_salas WHERE sala_id = ?').get(salaId)?.dados_json, { silenciados: {}, banidos: {} });
    const gravarModeracao = (salaId, m) => sqlite.prepare('INSERT INTO moderacao_salas (sala_id, dados_json) VALUES (?, ?) ON CONFLICT(sala_id) DO UPDATE SET dados_json = excluded.dados_json').run(salaId, JSON.stringify(m));

    const inserirDenuncia = den => sqlite.prepare('INSERT OR REPLACE INTO denuncias (id, dados_json, criada) VALUES (?, ?, ?)').run(den.id, JSON.stringify(den), den.criada || Date.now());

    return {
        criarConta, autenticar, obterSessao, encerrarSessao, contaPorNome, perfilDe, buscarContas,
        carregarEstadoConta, salvarEstadoConta, migrarEstadoLocal,
        obterCarteira, salvarCarteira,
        moverComInventario, reformarSala, entregarCompra, premiar, verInventario, gravarWired,
        temMoveis, anunciarDoInventario, entregarDoMercado, trocarMoveis, lerInventario,
        listarSalas, obterSala, salvarSala, excluirSala, aplicarOperacaoSala,
        listarMercado, inserirOferta, removerOferta,
        lerWiredVar, gravarWiredVar,
        lerModeracao, gravarModeracao, convidadoPode,
        inserirDenuncia,
        fechar: () => sqlite.close(),
    };
}
