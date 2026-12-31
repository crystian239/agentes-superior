// Mundo dos Agentes no motor Nitro (cliente Habbo HTML5), sem servidor:
// quartos, mobis e avatares criados chamando o RoomEngine local.
// Comportamento em sim.mjs, ambientes em rooms.mjs.
import { Nitro, RoomEngineEvent, RoomMapData, Vector3d, RoomObjectVariable, EmptyDataType, ConfigurationEvent } from '@nitrots/nitro-renderer';
// @ts-ignore
import { ROOMS, ROOM_BY_ID, ANDAR_SALA } from './rooms.mjs';
// @ts-ignore
import { criarMundo, EQUIPE, GUARDA_ROUPA, FIGURA_DONO, EXPRESSOES, GESTOS, registrarSala, removerSala, atualizarBloqueios, caminhoTiles, tileLivre, direcaoPara } from './sim.mjs';
// @ts-ignore
import { CATALOGO, ITEM_POR_NOME, PISOS, PAREDES, TAMANHOS, tilesDoMovel, furniEfetivos, podeColocar, estadoVazio, camadaDe, metaItem, CATALOGO_PAREDE, paredeEfetivos, hashSenhaLocal, clonarComodoDados, importarPlanta } from './editar.mjs';
// @ts-ignore
import * as SIS from './sistemas.mjs';
// @ts-ignore
import * as VIS from './visita.mjs';
// @ts-ignore
import * as ARQ from './mundo-arquivo.mjs';
// @ts-ignore
import { todasCategoriasTrailer, categoriaTrailer, indiceTrailer, cartazesDaParede, duracaoFilme, SESSOES_CINEMA, BANHEIROS_CINEMA, nomeSalaCinema, sessaoDaSala, trailerDaSessao, frentePortaCinema, esperaPortaCinema, tilesEntrarPortaCinema } from './trailers.mjs';
// @ts-ignore
import { fantasiaDaCategoria } from './npcs.mjs';
// @ts-ignore
import * as CID from './cidade.mjs';

const W: any = window as any;
const BASE = W.__MUNDO_BASE || 'https://nitro.local/mundo';
W.NitroConfig = { 'config.urls': [BASE + '/renderer-config.json'] };

/* ---------- estado persistente (moedas, enfeites, relógio, som) ---------- */
const ls = {
    get(k: string, d: any) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k: string, v: any) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
};
let moedas = +(localStorage.getItem('officeMoedas') || 120);
let enfeites: string[] = ls.get('officeEnfeites', []);
let relogio: any = ls.get('officeRelogio', {});
let somLigado = localStorage.getItem('officeSom') !== '0';
const SONS: Record<string, string> = {
    moeda: 'habbo/sons/sound_catalogue_duckets.mp3', festa: 'habbo/sons/HBSTG_ig_winning.mp3',
    mensagem: 'habbo/sons/sound_console_new_message.mp3', respeito: 'habbo/sons/sound_respect_received.mp3',
    camera: 'habbo/sons/sound_camera_shutter.mp3', relogio: 'habbo/sons/FURNITURE_cuckoo_clock.mp3',
    cinemaInicio: 'habbo/sons/HBSTG_ig_countdown.mp3', aplauso: 'habbo/sons/sound_respect_received.mp3',
    jogos: 'habbo/sons/HBSTG_ig_winning.mp3', loja: 'habbo/sons/sound_catalogue_duckets.mp3',
};
let audioCtx: any = null;
function som(tipo: string) {
    if (!somLigado) return;
    const arquivo = (SIS.arquivoSom && SIS.arquivoSom(tipo)) || SONS[tipo];
    if (arquivo && typeof Audio !== 'undefined') {
        try { const a = new Audio(arquivo); a.volume = .55; const p = a.play(); if (p && p.catch) p.catch(() => { }); return; } catch (e) { }
    }
    // Sem arquivo real para este evento: silêncio, sem bip inventado.

}

/* ---------- mundo + ganchos ---------- */
let salaVista = 'escritorio';
const mundo = criarMundo({
    som,
    chatLines: () => (W.officeChatLines && W.officeChatLines()) || [],
    entrega: (a: any) => {
        const r = relogio[a.info.name] = relogio[a.info.name] || { trabalho: 0, descanso: 0, entregas: 0 };
        r.entregas++; moedas += 20; if (typeof sistemaDono !== 'undefined') { sistemaDono.saldo.moedas += 20; }
        localStorage.setItem('officeMoedas', String(moedas));
        if (r.entregas % 5 === 0) W.officeFesta();
    },
    passo: (a: any) => { if (a.info) sincronizarAgente(a, true); },
    trocouSala: (a: any) => { if (a.info) { removerAvatar(a); sincronizarAgente(a, false); } },
});

/* ---------- motor Nitro ---------- */
let nitro: any = null, motorPronto = false;
const quartosCriados = new Set<string>();
const displays: Record<string, any> = {};
let furniSeq = 1000;
const furniPorSala: Record<string, Record<string, number>> = {};
const CANVAS_W = 1280, CANVAS_H = 760;

function mapaDaSala(def: any) {
    const m = new RoomMapData();
    m.width = def.w; m.height = def.h;
    // Ar livre de verdade: sem parede de interior cercando o ambiente.
    m.wallHeight = def.arLivre ? 0 : 4; m.fixedWallsHeight = def.arLivre ? 0 : -1;
    for (let y = 0; y < def.h; y++) {
        const row: any[] = [];
        for (let x = 0; x < def.w; x++) row.push({ height: 0 });
        m.tileMap.push(row);
    }
    m.dimensions.minX = 0; m.dimensions.maxX = def.w - 1;
    m.dimensions.minY = 0; m.dimensions.maxY = def.h - 1;
    m.doors.push({ x: def.porta[0], y: def.porta[1], z: 0, dir: 2 });
    return m;
}
function mobi(salaId: string, nome: string, x: number, y: number, dir: number, z = 0, estado = 0, uid?: string) {
    const id = furniSeq++;
    (furniPorSala[salaId] = furniPorSala[salaId] || {})[uid || nome + '@' + x + ',' + y] = id;
    if (nome === 'one_way_door*9') {
        // Catraca original (One Way Gate vermelha): pelo nome com *9 o
        // motor não reconhece a categoria e mostra bloco preto; pelo
        // código do item (2605) ele carrega one_way_door.nitro certo.
        nitro.roomEngine.addFurnitureFloor(ROOM_BY_ID[salaId].num, id, 2605,
            new Vector3d(x, y, z), new Vector3d(dir, 0, 0), estado, new EmptyDataType(),
            NaN, -1, 0, 0, '', true, true, -1);
        return id;
    }
    nitro.roomEngine.addFurnitureFloorByTypeName(ROOM_BY_ID[salaId].num, id, nome,
        new Vector3d(x, y, z), new Vector3d(dir, 0, 0), estado, new EmptyDataType(),
        NaN, -1, 0, 0, '', true, true, -1);
    return id;
}
const ENFEITE_FURNI: Record<string, [string, number, number, number]> = {
    trofeu: ['habbo20_c20_trophygold', 17, 8, 4], planta: ['plant_yukka', 0, 10, 2],
    quadro: ['art_c20_paintings', 0, 5, 2], tapete: ['exe_rug', 12, 11, 0],
};
// Mobi de parede (cartaz, quadro, janela, relógio, luminária de parede):
// addFurnitureWall pede o id do gamedata; rooms.mjs guarda [nome, id, x, y, dir, z, estado].
const paredePorSala: Record<string, Record<string, number>> = {};
// Cartazes de filme (moldura original do jogo) nos cine_pstr_* do
// saguão/cinema, sem mexer na edição do dono: só o principal é o
// trailer atual; os outros são filmes diferentes, sem repetir.
let cartazFilmeAtual: any = null;
const cartazAplicadoNaSala: Record<string, string> = {};
function mobiParede(salaId: string, w: any, cartazId?: number) {
    const id = furniSeq++;
    (paredePorSala[salaId] = paredePorSala[salaId] || {})[w[7] || w[0] + '@' + w[2] + ',' + w[3]] = id;
    try {
        nitro.roomEngine.addFurnitureWall(ROOM_BY_ID[salaId].num, id, cartazId || w[1],
            new Vector3d(w[2], w[3], w[5] || 1.5), new Vector3d(w[4], 0, 0), w[6] || 0, '', -1, 0, 0, '', true);
    } catch (e) { }
    return id;
}
function adicionarParede(def: any) {
    const lista = paredeEfetiva(def);
    const totalCartazes = lista.filter((w: any) => String(w[0]).startsWith('cine_pstr_')).length;
    const filmeSala = typeof filmeDaSala === 'function' ? filmeDaSala(def.id) : cartazFilmeAtual;
    const cartazes = (def.id === 'saguao' || sessaoDaSala(def.id)) && filmeSala
        ? cartazesDaParede(def.id, filmeSala, totalCartazes) : [];
    let indiceCartaz = 0;
    lista.forEach((w: any) => {
        const cartaz = String(w[0]).startsWith('cine_pstr_') ? cartazes[indiceCartaz++] : null;
        mobiParede(def.id, w, cartaz ? cartaz.cartazId : undefined);
    });
}
function criarQuarto(def: any) {
    if (quartosCriados.has(def.id)) return;
    quartosCriados.add(def.id);
    const re = nitro.roomEngine;
    re.createRoomInstance(def.num, mapaDaSala(def));
    aplicarConfigSala(def);
    try { re.updateRoomInstancePlaneType(def.num, def.piso, def.parede, '1'); } catch (e) { }
    def.furni.forEach((f: any) => mobi(def.id, f[0], f[1], f[2], f[3], f[4] || 0, f[5] || 0, f[9]));
    adicionarParede(def);
    const filmeCriado = typeof filmeDaSala === 'function' ? filmeDaSala(def.id) : cartazFilmeAtual;
    if (filmeCriado) cartazAplicadoNaSala[def.id] = filmeCriado.cartaz;
    if (def.id === 'escritorio') enfeites.forEach(item => {
        const e = ENFEITE_FURNI[item];
        if (e) mobi('escritorio', e[0], e[1], e[2], e[3]);
    });
}
ROOMS.forEach((r: any, i: number) => { r.num = i + 1; });
let proximoNum = ROOMS.length + 1;

/* ---------- modo de edição: camada do dono por cima do desenho base ---------- */
let estadoEdicao: any = ls.get('officeEdicaoMundo', null) || estadoVazio();
if (!estadoEdicao.salas || !estadoEdicao.comodos) estadoEdicao = estadoVazio();
estadoEdicao = Object.assign(estadoVazio(), estadoEdicao, { v: 2 });
if (!estadoEdicao.inventario) estadoEdicao.inventario = {};
if (!estadoEdicao.configSalas) estadoEdicao.configSalas = {};
if (!Array.isArray(estadoEdicao.teleportes)) estadoEdicao.teleportes = [];
if (!Array.isArray(estadoEdicao.wired)) estadoEdicao.wired = [];
const pilhaDesfazer: string[] = [];
let editando = false;
let ferramenta: string | null = null; // 'colocar' | 'mover'
let itemNaMao: string | null = null; // nome do móvel do catálogo
let selUid: string | null = null; // móvel selecionado no ambiente visto
let grupoAtual = 0;
let buscaCatalogo = '';
let modoPainel = 'catalogo'; // catalogo | novoComodo | renomear | config | planta
let alturaNaMao = 0;
let itemParedeNaMao: string | null = null;
let uidSeq = 0;

function aplicarCamada(def: any) {
    def.furni = furniEfetivos(def, estadoEdicao.salas[def.id]);
    atualizarBloqueios(def.id);
}
function configSala(salaId: string) {
    return (estadoEdicao.configSalas && estadoEdicao.configSalas[salaId]) || {};
}
function aplicarConfigSala(def: any) {
    const cfg = configSala(def.id);
    if (cfg.nome) def.nome = cfg.nome;
    if (cfg.descricao) def.descricao = cfg.descricao;
    if (cfg.lotacao) def.lotacao = cfg.lotacao;
    if (cfg.piso) def.piso = cfg.piso;
    if (cfg.parede) def.parede = cfg.parede;
    return def;
}
function paredeEfetiva(def: any) {
    return paredeEfetivos(def, estadoEdicao.salas[def.id]);
}
function defDeComodo(c: any) {
    return {
        id: c.id, nome: c.nome, andar: 1, w: c.w, h: c.h, piso: c.piso,
        parede: c.parede, porta: c.porta || [0, c.h - 1], furniBase: [], furni: [],
        wallFurni: c.wallFurni || [], meu: true, num: proximoNum++, // meu = cômodo da cidade (criado por alguém)
        categoria: c.categoria || 'Cidade', dono: c.criadorNome || 'Você',
        lotacao: c.lotacao || Math.max(6, Math.min(40, Math.round(c.w * c.h / 9))),
        arLivre: !!c.arLivre, fundo: c.fundo || ['#0d1a10', '#1d3524'],
        descricao: c.descricao || 'Cômodo da cidade', evento: c.evento || '',
        credito: c.credito || 'cômodo criado na cidade com mobis originais',
        // Cidade única: cômodo criado entra na cidade, público ou
        // privado com cadeado (só convidado do criador ou senha).
        cidade: true, criadorId: c.criadorId || 'dono',
        criadorNome: c.criadorNome || 'Dono',
        tipo: c.publico ? 'publico' : 'privado', publico: !!c.publico,
        senhaHash: c.senhaHash || '', convidadosCidade: c.convidados || [],
        atualizadoCidade: c.atualizado || 0,
    };
}
function registrarComodo(c: any) {
    const def = defDeComodo(c);
    ROOMS.push(def);
    registrarSala(def);
    aplicarConfigSala(def);
    aplicarCamada(def);
    return def;
}
ROOMS.forEach((def: any) => { def.furniBase = def.furni.slice(); aplicarCamada(def); });
estadoEdicao.comodos.forEach((c: any) => registrarComodo(c));
let aplicandoCidade = false;
function salvarEdicao() {
    try {
        const defAtual = ROOM_BY_ID[salaVista];
        if (!aplicandoCidade && defAtual && !defAtual.cidade &&
            CID.podeEditarBaseCidade(euCidade()))
            estadoEdicao.baseCidadeAtualizado = Date.now();
    } catch (e) { }
    ls.set('officeEdicaoMundo', estadoEdicao);
    if (W.officeMundoMudou) W.officeMundoMudou();
    agendarPublicarCidade();
}
/* ---------- cidade única: quem sou eu, porta e sincronização ---------- */
let publicarCidadeTimer: any = null, cidadeIniciada = false;
const cidadeDesbloqueados = new Set<string>();
function euCidade() {
    const permissoes = estadoEdicao.permissoesCidade || {};
    if (W.__cidadeEu) {
        const eu = CID.euNaCidade(W.__cidadeEu);
        if (eu.papel === 'convidado' && permissoes[eu.id]) eu.podeEditarCidade = true;
        return eu;
    }
    try {
        const g = JSON.parse(localStorage.getItem('agentes-superior-convidado') || 'null');
        if (g && g.id) return CID.euNaCidade({ id: g.id, nome: g.nome || 'Convidado',
            papel: 'convidado', podeCriar: !!(g.permissoes && g.permissoes.mundo),
            podeEditarCidade: !!(g.permissoes && g.permissoes.editar_cidade) || !!permissoes[g.id] });
    } catch (e) { }
    return CID.euNaCidade({ id: 'dono', nome: 'Dono', papel: 'dono', podeCriar: true });
}
async function hashSenhaCidade(senha: string, comodoId: string) {
    const texto = 'agentes-cidade:' + comodoId + ':' + String(senha || '');
    try {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
        return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
    } catch (e) { return hashSenhaLocal(texto).replace(/^h/, ''); }
}
function comodoCidadeDe(def: any) {
    return { id: def.id, criadorId: def.criadorId, criadorNome: def.criadorNome,
        publico: !!def.publico, senhaHash: def.senhaHash || '',
        convidados: def.convidadosCidade || [] };
}
function podeEntrarDef(def: any) {
    if (!def || !def.cidade) return { pode: true, motivo: 'base' };
    return CID.podeEntrarCidade(comodoCidadeDe(def), euCidade(),
        cidadeDesbloqueados.has(def.id));
}
function podeGerenciarDef(def: any) {
    if (!def) return false;
    // Cômodo base/do dono: só dono, IAs ou quem o dono liberou para
    // editar a cidade. Cômodo criado: criador, dono/IAs ou liberado.
    if (!def.cidade) return CID.podeEditarBaseCidade(euCidade());
    return CID.podeGerenciarCidade(comodoCidadeDe(def), euCidade());
}
function podeEditarDef(def: any) { return podeGerenciarDef(def); }
let portaCidadeEl: HTMLElement | null = null, portaCidadeId = '';
function pedirSenhaCidade(def: any) {
    montarTela();
    portaCidadeId = def.id;
    if (!portaCidadeEl) {
        portaCidadeEl = document.createElement('div');
        portaCidadeEl.id = 'portaCidade';
        portaCidadeEl.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(430px,92%);z-index:14;background:rgba(10,24,16,.98);border:2px solid #a6f750;border-radius:20px;color:#f2f7ec;padding:16px;font-family:system-ui,sans-serif;box-shadow:0 18px 44px rgba(0,0,0,.55)';
        container!.appendChild(portaCidadeEl);
    }
    const temSenha = !!def.senhaHash;
    portaCidadeEl.innerHTML =
        '<div style="font-size:17px;font-weight:900;margin-bottom:6px">🔒 ' + escHtml(def.nome) + '</div>' +
        '<div style="font-size:13px;color:#c8dcbc;line-height:1.5;margin-bottom:10px">Este cômodo da cidade é <b>privado</b>, criado por <b>' +
        escHtml(def.criadorNome || 'alguém') + '</b>. Só entra quem foi convidado pelo criador' +
        (temSenha ? ' ou quem tiver a <b>senha do quarto</b>.' : '. Este quarto não tem senha: peça convite ao criador.') + '</div>' +
        (temSenha
            ? '<label style="font-size:12.5px;color:#c8dcbc">Senha do quarto</label>' +
              '<input id="senhaCidade" type="password" placeholder="Digite a senha do quarto" style="width:100%;box-sizing:border-box;background:#0d1a10;color:#fff;border:1px solid #33513c;border-radius:12px;padding:12px;font-size:15px;margin:4px 0 10px">'
            : '') +
        '<div id="portaCidadeErro" style="font-size:13px;color:#ffb3b3;min-height:18px;margin-bottom:6px"></div>' +
        '<div style="display:flex;gap:8px">' +
        '<button data-porta="voltar" style="background:#16281c;color:#f2f7ec;border:1px solid #33513c;border-radius:12px;padding:11px 8px;font-size:13.5px;font-weight:800;flex:1;cursor:pointer">Voltar</button>' +
        (temSenha ? '<button data-porta="entrar" style="background:#a6f750;color:#12240f;border:0;border-radius:12px;padding:11px 8px;font-size:13.5px;font-weight:900;flex:1;cursor:pointer">🔓 Entrar com a senha</button>' : '') +
        '</div>';
    portaCidadeEl.style.display = 'block';
    portaCidadeEl.querySelectorAll('[data-porta]').forEach((b: any) => {
        b.addEventListener('click', async (ev: Event) => {
            ev.stopPropagation();
            if (b.dataset.porta === 'voltar') { portaCidadeEl!.style.display = 'none'; return; }
            const inp = document.getElementById('senhaCidade') as HTMLInputElement | null;
            const ok = await tentarEntrarCidade(def.id, inp ? inp.value : '');
            if (!ok) {
                const erro = document.getElementById('portaCidadeErro');
                if (erro) erro.textContent = 'Senha errada. Confira e tente de novo, ou peça convite ao criador.';
            }
        });
    });
    const inp = document.getElementById('senhaCidade') as HTMLInputElement | null;
    if (inp) setTimeout(() => inp.focus(), 60);
}
async function tentarEntrarCidade(salaId: string, senha: string) {
    const def = ROOM_BY_ID[salaId];
    if (!def) return false;
    if (podeEntrarDef(def).pode) {
        if (portaCidadeEl) portaCidadeEl.style.display = 'none';
        mostrarSala(salaId);
        return true;
    }
    if (def.senhaHash && senha) {
        const h = await hashSenhaCidade(senha, salaId);
        if (h === def.senhaHash) {
            cidadeDesbloqueados.add(salaId);
            if (portaCidadeEl) portaCidadeEl.style.display = 'none';
            aviso('🔓 Senha certa! Bem-vindo(a) a “' + def.nome + '”');
            mostrarSala(salaId);
            return true;
        }
    }
    aviso('🔒 Senha errada: você não entrou em “' + def.nome + '”');
    return false;
}
function reconstruirFurni(salaId: string) {
    if (!motorPronto || !quartosCriados.has(salaId)) return;
    const def = ROOM_BY_ID[salaId];
    if (!def) return;
    const antigos = furniPorSala[salaId] || {};
    Object.values(antigos).forEach((id: any) => {
        try { nitro.roomEngine.removeRoomObjectFloor(def.num, id); } catch (e) { }
    });
    furniPorSala[salaId] = {};
    Object.values(paredePorSala[salaId] || {}).forEach((id: any) => {
        // móvel de parede ainda carregando fica pendente no motor:
        // sem tirar da fila, o antigo nasce depois por cima do novo
        try {
            const dados = nitro.roomEngine._roomInstanceDatas &&
                nitro.roomEngine._roomInstanceDatas.get(def.num);
            if (dados && dados.removePendingFurnitureWall) dados.removePendingFurnitureWall(id);
        } catch (e) { }
        try { nitro.roomEngine.removeRoomObjectWall(def.num, id); } catch (e) { }
    });
    paredePorSala[salaId] = {};
    aplicarConfigSala(def);
    try { nitro.roomEngine.updateRoomInstancePlaneType(def.num, def.piso, def.parede, '1'); } catch (e) { }
    def.furni.forEach((f: any) => mobi(salaId, f[0], f[1], f[2], f[3], f[4] || 0, f[5] || 0, f[9]));
    adicionarParede(def);
    if (cartazFilmeAtual) cartazAplicadoNaSala[salaId] = cartazFilmeAtual.cartaz;
    if (salaId === 'escritorio') enfeites.forEach(item => {
        const e = ENFEITE_FURNI[item];
        if (e) mobi('escritorio', e[0], e[1], e[2], e[3]);
    });
}

/* avatares: só quem está na sala vista existe no motor */
const avatarNaSala = new Map<any, string>();
// O motor espera direção em GRAUS (0,45,...,315), não 0-7: passar 0-7
// fazia o corpo quase não virar e a animação de andar não aparecer.
function graus(dir: number) { return (((Math.round(dir || 0) % 8) + 8) % 8) * 45; }
function vetorDir(dir: number) { return new Vector3d(graus(dir), 0, 0); }
// Passo já mandado ao motor por personagem: repetir updateLocation a cada
// quadro reinicia a interpolação e a animação (desliza sem mexer pernas).
const passoMandado = new Map<any, string>();
function chavePasso(e: any) {
    return e.sala + ':' + (e.deTile || []).join(',') + '>' + (e.paraTile || []).join(',') + ':' + e.dir;
}
function mesclarFigura(base: string, sufixos: string[]) {
    const porTipo = new Map<string, string>();
    const ordem: string[] = [];
    [base, ...sufixos].forEach(s => (s || '').split('.').filter(Boolean).forEach(seg => {
        const tipo = seg.split('-')[0];
        if (!porTipo.has(tipo)) ordem.push(tipo);
        porTipo.set(tipo, seg);
    }));
    return ordem.map(t => porTipo.get(t)).join('.');
}
/* Guarda-roupa peça por peça: sets que já estão no aparelho (FigureData
   local) + cores das paletas. Salvo por pessoa neste aparelho. */
const PECAS_ROUPA: Record<string, any> = {
    cabelo: { tipo: 'hr', sets: [540, 515, 893, 831], cores: [[45,'#5C4332'],[61,'#2D2D2D'],[35,'#F6D059'],[48,'#DE3900'],[49,'#FFFFFF'],[40,'#D8D3D9'],[37,'#9A5D2E'],[46,'#FF8746']] },
    camisa: { tipo: 'ch', sets: [680, 3030, 255, 660, 635], cores: [[85,'#456F40'],[82,'#4F7AA2'],[71,'#FFBFC2'],[66,'#E7B027'],[76,'#7E5B90'],[92,'#FFFFFF'],[110,'#1E1E1E'],[73,'#9F2B31']] },
    calca: { tipo: 'lg', sets: [715, 3116, 285, 710, 700], cores: [[110,'#1E1E1E'],[82,'#4F7AA2'],[85,'#456F40'],[92,'#FFFFFF'],[71,'#FFBFC2'],[66,'#E7B027'],[64,'#595959'],[76,'#7E5B90']] },
    sapato: { tipo: 'sh', sets: [905, 3016, 735, 295, 725], cores: [[92,'#FFFFFF'],[110,'#1E1E1E'],[85,'#456F40'],[71,'#FFBFC2'],[82,'#4F7AA2'],[66,'#E7B027'],[73,'#9F2B31'],[76,'#7E5B90']] },
    chapeu: { tipo: 'ha', sets: [1016, 1009, 1010, 1006, 1011, 1014, 1025], cores: [[66,'#E7B027'],[85,'#456F40'],[82,'#4F7AA2'],[71,'#FFBFC2'],[110,'#1E1E1E'],[92,'#FFFFFF']] },
    cabeca: { tipo: 'he', sets: [1608, 1605, 1606, 1607, 1610], cores: [[71,'#FFBFC2'],[82,'#4F7AA2'],[85,'#456F40'],[66,'#E7B027'],[76,'#7E5B90'],[92,'#FFFFFF']] },
    oculos: { tipo: 'ea', sets: [1406, 1401, 1403, 1404, 1405], cores: [[110,'#1E1E1E'],[82,'#4F7AA2'],[66,'#E7B027'],[71,'#FFBFC2'],[92,'#FFFFFF']] },
    rosto: { tipo: 'fa', sets: [1202, 1208], cores: [[92,'#FFFFFF'],[110,'#1E1E1E'],[71,'#FFBFC2']] },
    peito: { tipo: 'ca', sets: [1812, 1804, 1806, 1813, 1815, 1818], cores: [[85,'#456F40'],[82,'#4F7AA2'],[66,'#E7B027'],[71,'#FFBFC2'],[76,'#7E5B90'],[92,'#FFFFFF']] },
    cintura: { tipo: 'wa', sets: [2012, 2004], cores: [[110,'#1E1E1E'],[66,'#E7B027'],[85,'#456F40'],[92,'#FFFFFF']] },
    casaco: { tipo: 'cc', sets: [3002], cores: [[82,'#4F7AA2'],[85,'#456F40'],[110,'#1E1E1E'],[71,'#FFBFC2'],[92,'#FFFFFF']] },
    estampa: { tipo: 'cp', sets: [3119], cores: [[92,'#FFFFFF'],[66,'#E7B027'],[71,'#FFBFC2'],[82,'#4F7AA2']] },
};
function pecasSalvas(nome: string): Record<string, string> {
    try { return JSON.parse(localStorage.getItem('figuraPecas:' + nome) || '{}'); } catch (e) { return {}; }
}
function figuraComPecas(base: string, nome: string) {
    const pecas = pecasSalvas(nome);
    return mesclarFigura(base, Object.values(pecas));
}
function idMotor(a: any) { return a.info.idMotor || (a.info.seat + 1); }
function figuraDe(a: any) {
    if (a.info.npc) return a.info.figure; // NPC: roupa da função, sem guarda-roupa da equipe
    // acessório padrão da função/cor, ou o escolhido no guarda-roupa
    let acessorio = a.info.acessorio || '';
    const escolhido = localStorage.getItem('acessorio:' + a.info.name);
    if (escolhido != null) {
        const op = (GUARDA_ROUPA[a.info.name] || []).find((o: any) => o.nome === escolhido);
        if (op) acessorio = op.acessorio;
    }
    const roupa = localStorage.getItem('roupaEquipe') || '';
    const extra: Record<string, string> = {
        '🧢 boné': '.ha-1009-85', '🕶️ óculos de sol': '.ea-1404-110',
        '🎩 cartola': '.ha-1014', '👑 coroa dourada': '.ha-1016',
        '🎉 roupa de festa': '.ha-1006.ea-1406',
    };
    return figuraComPecas(mesclarFigura(a.info.figure, [acessorio, extra[roupa] || '']), a.info.name);
}
function garantirAvatar(a: any) {
    if (!motorPronto || a.sala !== salaVista) return false;
    if (avatarNaSala.get(a) === a.sala) return true;
    removerAvatar(a);
    const def = ROOM_BY_ID[a.sala];
    nitro.roomEngine.addRoomObjectUser(def.num, idMotor(a),
        new Vector3d(a.x, a.y, a.z || 0), vetorDir(a.dir), graus(a.dir), 1, figuraDe(a));
    avatarNaSala.set(a, a.sala);
    aplicarPose(a);
    // Fantasia de corpo inteiro (Thor/Doutor Destino): se a biblioteca
    // do desenho ainda não tinha carregado ao entrar, o boneco fica
    // errado/invisível para sempre. Recria uma vez depois de 4s, já
    // com o desenho carregado, sem piscar de novo.
    const fig = figuraDe(a);
    if (/ch-920[12]/.test(fig) && !(a as any).__fantasiaRecarregada) {
        (a as any).__fantasiaRecarregada = true;
        const salaAgora = a.sala;
        setTimeout(() => {
            if (a.sala === salaAgora && salaVista === salaAgora && motorPronto) {
                removerAvatar(a);
                garantirAvatar(a);
                aplicarPose(a);
            }
        }, 4000);
    }
    return true;
}
function removerAvatar(a: any) {
    const sala = avatarNaSala.get(a);
    if (sala && motorPronto) {
        try { nitro.roomEngine.removeRoomObjectUser(ROOM_BY_ID[sala].num, idMotor(a)); } catch (e) { }
    }
    avatarNaSala.delete(a);
    animAplicada.delete(a);
    passoMandado.delete(a);
}
// Estado já aplicado no motor por agente: expressão/item/efeito só são
// disparados na troca (repetir a cada quadro reiniciaria a animação).
const animAplicada = new Map<any, any>();
function aplicarPose(a: any) {
    if (!motorPronto || avatarNaSala.get(a) !== a.sala) return;
    if (a.paraTile && a.deTile) { sincronizarAgente(a, true); return; }
    const re = nitro.roomEngine, num = ROOM_BY_ID[a.sala].num, id = idMotor(a);
    // deitado: o sprite nasce deslocado; -0.5 em x põe o corpo no meio da cama,
    // cabeça no travesseiro (camas dir 6, travesseiro no +x)
    const dxCama = a.pose === 'lay' ? -0.9 : 0;
    re.updateRoomObjectUserLocation(num, id, new Vector3d(a.x + dxCama, a.y, (a.z || 0) + (a.pose === 'lay' ? 0.3 : 0)), null,
        false, (a.z || 0) + (a.pose === 'lay' ? 0.3 : 0), vetorDir(a.dir), graus(a.dir));
    re.updateRoomObjectUserPosture(num, id, a.pose === 'lay' ? 'lay' : a.pose === 'sit' ? 'sit' : 'std',
        a.pose === 'sit' || a.pose === 'lay' ? String(a.z || 0.5) : null);
    re.updateRoomObjectUserAction(num, id, RoomObjectVariable.FIGURE_TALK, a.acao === 'fala' ? 1 : 0);
    re.updateRoomObjectUserAction(num, id, RoomObjectVariable.FIGURE_SLEEP, a.pose === 'lay' ? 1 : 0);
    const st = animAplicada.get(a) || {};
    const danca = a.acao === 'danca' ? (a.dancaEstilo || 1) : 0;
    if (st.danca !== danca) {
        st.danca = danca;
        re.updateRoomObjectUserAction(num, id, RoomObjectVariable.FIGURE_DANCE, danca);
    }
    const item = a.pose === 'lay' ? 0 : (a.item || 0);
    if (st.item !== item) {
        st.item = item;
        // segurar de verdade; o motor faz beber/comer sozinho de tempos em tempos
        re.updateRoomObjectUserAction(num, id, RoomObjectVariable.FIGURE_CARRY_OBJECT, item);
    }
    const efeito = a.efeito || 0;
    if (st.efeito !== efeito) {
        st.efeito = efeito;
        try { re.updateRoomObjectUserEffect(num, id, efeito); } catch (e) { }
    }
    const gesto = a.gesto || 0;
    if (gesto && st.gesto !== gesto) {
        try { re.updateRoomObjectUserGesture(num, id, gesto); } catch (e) { }
    }
    st.gesto = gesto;
    const expr = ({ aplauso: EXPRESSOES.respeito, respeito: EXPRESSOES.respeito,
        rir: EXPRESSOES.rir, aceno: EXPRESSOES.aceno, beijo: EXPRESSOES.beijo } as any)[a.acao] || 0;
    const agora = Date.now();
    if (expr && (st.expr !== expr || agora - (st.exprEm || 0) > (expr === EXPRESSOES.aceno ? 5200 : 2600))) {
        st.expr = expr; st.exprEm = agora;
        re.updateRoomObjectUserAction(num, id, RoomObjectVariable.FIGURE_EXPRESSION, expr);
    }
    if (!expr) st.expr = 0;
    animAplicada.set(a, st);
}
function sincronizarAgente(a: any, andando: boolean) {
    if (!motorPronto || a.sala !== salaVista) return;
    if (!garantirAvatar(a)) return;
    const re = nitro.roomEngine, num = ROOM_BY_ID[a.sala].num, id = idMotor(a);
    if (andando && a.paraTile && a.deTile) {
        const chave = chavePasso(a);
        if (passoMandado.get(a) !== chave) {
            passoMandado.set(a, chave);
            // 'mv' é a postura de andar do cliente: pernas e braços mexendo
            // quadro a quadro; 'std' deslizava em pé, sem animação.
            re.updateRoomObjectUserPosture(num, id, 'mv', null);
            re.updateRoomObjectUserLocation(num, id,
                new Vector3d(a.deTile[0], a.deTile[1], 0), new Vector3d(a.paraTile[0], a.paraTile[1], 0),
                false, 0, vetorDir(a.dir), graus(a.dir));
        }
    } else { passoMandado.delete(a); aplicarPose(a); }
}

/* dono + Bolt */
let donoNaSala = '', boltNaSala = '';
const ROUPAS_DONO: Record<string, string> = {};
(GUARDA_ROUPA['Dono'] || []).forEach((o: any) => { ROUPAS_DONO[o.nome] = o.acessorio; });
const ESTILOS_BALAO: Record<string, string[]> = {
    '💬 Branco': ['#fdfdfa', '#1c2e24', '#a6f750'],
    '💚 Verde': ['#a6f750', '#12240f', '#5da32a'],
    '🩷 Rosa': ['#ffd6ec', '#5c1031', '#f472b6'],
    '💙 Azul': ['#d3ecff', '#0d2c44', '#4cc9f0'],
    '💛 Dourado': ['#ffe9a8', '#4a3200', '#ffb703'],
    '🖤 Preto': ['#1c2e24', '#ffffff', '#a6f750'],
};
function perfilJogadorLocal() {
    try { return JSON.parse(localStorage.getItem('perfilJogador') || '{}'); } catch (e) { return {}; }
}
function figuraDono() {
    const roupa = localStorage.getItem('roupaDono') || '👑 Coroa dourada';
    const perfil = perfilJogadorLocal();
    const cabeca = 'hd-' + (perfil.sexo === 'F' ? 600 : 180) + '-' + Math.max(1, Math.min(10, Number(perfil.pele) || 1));
    const base = FIGURA_DONO.replace(/hd-\d+-\d+/, cabeca);
    return figuraComPecas(base +
        (ROUPAS_DONO[roupa] != null ? ROUPAS_DONO[roupa] : '.ha-1016'), 'Dono');
}
function sincronizarDonoBolt() {
    if (!motorPronto) return;
    const re = nitro.roomEngine;
    const dono = mundo.dono, bolt = mundo.bolt;
    if (dono.sala === salaVista) {
        const num = ROOM_BY_ID[salaVista].num;
        if (donoNaSala !== salaVista) {
            if (donoNaSala) try { re.removeRoomObjectUser(ROOM_BY_ID[donoNaSala].num, 90); } catch (e) { }
            re.addRoomObjectUser(num, 90, new Vector3d(dono.x, dono.y, dono.z || 0),
                vetorDir(dono.dir), graus(dono.dir), 1, figuraDono());
            donoNaSala = salaVista;
            const ef = Number(localStorage.getItem('efeitoDono') || 0);
            if (ef) try { re.updateRoomObjectUserEffect(num, 90, ef); } catch (e) { }
        }
        if (dono.paraTile && dono.deTile) {
            dono.pose = 'std'; dono.acao = ''; dono.z = 0;
            const chave = chavePasso(dono);
            if (passoMandado.get(dono) !== chave) {
                passoMandado.set(dono, chave);
                re.updateRoomObjectUserPosture(num, 90, 'mv', null);
                re.updateRoomObjectUserLocation(num, 90,
                    new Vector3d(dono.deTile[0], dono.deTile[1], 0),
                    new Vector3d(dono.paraTile[0], dono.paraTile[1], 0),
                    false, 0, vetorDir(dono.dir), graus(dono.dir));
            }
        } else {
            passoMandado.delete(dono);
            const dxCamaDono = dono.pose === 'lay' ? -0.9 : 0;
            re.updateRoomObjectUserLocation(num, 90,
                new Vector3d(dono.x + dxCamaDono, dono.y, (dono.z || 0) + (dono.pose === 'lay' ? 0.3 : 0)), null,
                false, (dono.z || 0) + (dono.pose === 'lay' ? 0.3 : 0), vetorDir(dono.dir), graus(dono.dir));
            re.updateRoomObjectUserPosture(num, 90,
                dono.pose === 'lay' ? 'lay' : dono.pose === 'sit' ? 'sit' : 'std',
                dono.pose === 'sit' || dono.pose === 'lay' ? String(dono.z || 0.5) : null);
        }
        if (dono.item && Date.now() > (dono.itemAte || 0)) dono.item = 0;
        const itemDono = dono.pose === 'lay' ? 0 : (dono.item || 0);
        if (dono.itemAplicado !== itemDono) {
            dono.itemAplicado = itemDono;
            re.updateRoomObjectUserAction(num, 90, RoomObjectVariable.FIGURE_CARRY_OBJECT, itemDono);
        }
        re.updateRoomObjectUserAction(num, 90, RoomObjectVariable.FIGURE_DANCE,
            dono.acao === 'danca' ? (dono.dancaEstilo || 1) : 0);
        re.updateRoomObjectUserAction(num, 90, RoomObjectVariable.FIGURE_TALK,
            dono.texto && Date.now() < (dono.textoAte || 0) ? 1 : 0);
        re.updateRoomObjectUserAction(num, 90, RoomObjectVariable.FIGURE_SLEEP,
            dono.pose === 'lay' ? 1 : 0);
    }
    if (bolt.sala === salaVista) {
        const num = ROOM_BY_ID[salaVista].num;
        if (boltNaSala !== salaVista) {
            if (boltNaSala) try { re.removeRoomObjectUser(ROOM_BY_ID[boltNaSala].num, 91); } catch (e) { }
            // Bolt como pet cachorro de verdade do motor (tipo 2)
            const ok = re.addRoomObjectUser(num, 91, new Vector3d(bolt.x, bolt.y, 0),
                vetorDir(bolt.dir), graus(bolt.dir), 2, '0 0 FFFFFF');
            boltNaSala = ok ? salaVista : '';
            W.__boltPet = ok;
        }
        if (boltNaSala && bolt.paraTile && bolt.deTile) {
            const chave = chavePasso(bolt);
            if (passoMandado.get(bolt) !== chave) {
                passoMandado.set(bolt, chave);
                try { re.updateRoomObjectUserPosture(num, 91, 'mv', null); } catch (e) { }
                re.updateRoomObjectUserLocation(num, 91,
                    new Vector3d(bolt.deTile[0], bolt.deTile[1], 0),
                    new Vector3d(bolt.paraTile[0], bolt.paraTile[1], 0),
                    false, 0, vetorDir(bolt.dir), graus(bolt.dir));
            }
        } else {
            passoMandado.delete(bolt);
            if (boltNaSala) {
                try { re.updateRoomObjectUserPosture(num, 91, bolt.pose || 'std', null); } catch (e) { }
                re.updateRoomObjectUserLocation(num, 91, new Vector3d(bolt.x, bolt.y, 0), null,
                    false, 0, vetorDir(bolt.dir), graus(bolt.dir));
            }
        }
    }
    // pets do hotel (gato, tartaruga, sapo, galinha): pet de verdade do motor
    (mundo.pets || []).forEach((pet: any, i: number) => {
        const id = 92 + i;
        if (pet.sala === salaVista) {
            const num = ROOM_BY_ID[salaVista].num;
            if (petsNaSala.get(pet) !== salaVista) {
                const antes = petsNaSala.get(pet);
                if (antes) try { re.removeRoomObjectUser(ROOM_BY_ID[antes].num, id); } catch (e) { }
                const ok = re.addRoomObjectUser(num, id, new Vector3d(pet.x, pet.y, 0),
                    vetorDir(pet.dir), graus(pet.dir), 2, pet.tipo + ' 0 ' + (pet.cor || 'FFFFFF'));
                petsNaSala.set(pet, ok ? salaVista : '');
            }
            if (petsNaSala.get(pet) && pet.paraTile && pet.deTile) {
                const chave = chavePasso(pet);
                if (passoMandado.get(pet) !== chave) {
                    passoMandado.set(pet, chave);
                    try { re.updateRoomObjectUserPosture(num, id, 'mv', null); } catch (e) { }
                    re.updateRoomObjectUserLocation(num, id,
                        new Vector3d(pet.deTile[0], pet.deTile[1], 0),
                        new Vector3d(pet.paraTile[0], pet.paraTile[1], 0),
                        false, 0, vetorDir(pet.dir), graus(pet.dir));
                }
            } else {
                passoMandado.delete(pet);
                if (petsNaSala.get(pet)) {
                    try { re.updateRoomObjectUserPosture(num, id, pet.pose || 'std', null); } catch (e) { }
                    re.updateRoomObjectUserLocation(num, id, new Vector3d(pet.x, pet.y, 0), null,
                        false, 0, vetorDir(pet.dir), graus(pet.dir));
                }
            }
        }
    });
}
const petsNaSala = new Map<any, string>();

/* ---------- tela: canvas do motor + balões/plaquinhas por cima ---------- */
let container: HTMLElement | null = null, overlay: HTMLElement | null = null;
let tituloEl: HTMLElement | null = null, noiteEl: HTMLElement | null = null;
let quadroEl: HTMLElement | null = null, lousaEl: HTMLElement | null = null;
let painelEl: HTMLElement | null = null, avisoEl: HTMLElement | null = null;
let npcPainelEl: HTMLElement | null = null, npcAberto: any = null;
let balaoDonoEl: HTMLElement | null = null;
let botaoMoverEl: HTMLElement | null = null, dicaEl: HTMLElement | null = null;
let botaoAcoesEl: HTMLElement | null = null, painelAcoesEl: HTMLElement | null = null;
let rankingCinemaEl: HTMLElement | null = null;
let painelAcoesAberto = false;
let destinoDonoTile: any = null;
let portaEl: HTMLElement | null = null;
let botaoGarcomEl: HTMLElement | null = null;
/* Loja do Filme Vingadores Doom peca por peca, so com moveis do
   jogo (Crystian, 28/12/2026: nada de imagem jogada por cima do
   saguao). Letreiro, precos, prateleiras, vitrine, balcao, caixa e
   itens sao mobis de verdade nos tiles x11..20, y0..5 (rooms.mjs),
   com a Lara atras do balcao e o cliente na frente, em y6. */
const LOJA_DOOM = { x0: 11, x1: 20, y0: 0, y1: 5, clienteX: 16, clienteY: 6, laraX: 19, laraY: 3 };
let legendaEl: HTMLElement | null = null, sessaoEscuroEl: HTMLElement | null = null;
let sessaoCinemaFase = 'livre'; let sessaoCinemaTimers: any[] = [];
/* Telão com trailers oficiais incorporados (YouTube dos estúdios):
   vídeo inclinado na parede do telão, painel pequeno de categorias. */
let telaoWrapEl: HTMLElement | null = null, telaoFrameEl: HTMLIFrameElement | null = null;
let botaoTrailersEl: HTMLElement | null = null, painelTrailersEl: HTMLElement | null = null;
let painelTrailersAberto = false;
const trailerCfg = (() => {
    try { return JSON.parse(localStorage.getItem('trailerCinema') || '{}'); } catch (e) { return {}; }
})();
let trailerCategoria = trailerCfg.categoria || 'misturado';
let trailerIndice = 0;
/* Cinema com 6 salas + 2 VIPs ao mesmo tempo: cada sala guarda
   seu filme; trocar o trailer de uma sala não mexe nas outras. */
const trailerPorSala: Record<string, any> = {};
SESSOES_CINEMA.forEach((sessao: any) => {
    trailerPorSala[sessao.salaId] = { categoria: sessao.categoria, indice: sessao.indice };
});
let salaCinemaEscolhida = 1; // sala escolhida na bilheteria
function ehSalaCinema(salaId: string) { return !!sessaoDaSala(salaId); }
function sessaoNumero(numero: number) {
    return SESSOES_CINEMA.find((x: any) => x.numero === numero) || SESSOES_CINEMA[0];
}
function filmeDaSala(salaId: string) {
    const sessao = sessaoDaSala(salaId);
    if (!sessao) return trailerAtual();
    const estado = trailerPorSala[salaId] || sessao;
    const cat = categoriaTrailer(estado.categoria);
    return cat.trailers[indiceTrailer(cat.trailers, estado.indice, 0)] || trailerDaSessao(sessao);
}
function portaXSala(numero: number) { return sessaoNumero(numero).portaX; }
function frenteSala(numero: number) { return frentePortaCinema(sessaoNumero(numero)); }
function esperaSala(numero: number) { return esperaPortaCinema(sessaoNumero(numero)); }
function nomeSalaNumero(numero: number) { return nomeSalaCinema(sessaoNumero(numero)); }
function ehSalaVip(salaId: string) {
    const sessao = sessaoDaSala(salaId);
    return !!(sessao && sessao.vip);
}
function ehBanheiroCinema(salaId: string) {
    return BANHEIROS_CINEMA.some((b: any) => b.id === salaId);
}
let trailerTocando = false, trailerPronto = false, trailerFalhou = false;
let trailerMudo = trailerCfg.mudo !== false; // fora de sessão, baixinho/sem som
let trailerErrosSeguidos = 0, trailerTimeout: any = null;
/* Correção do telão só carregando (28/12/2026): não recarregar o
   mesmo trailer a cada entrada/sessão (isso reiniciava o buffering),
   esperar o telão aparecer antes de carregar e, se o Android barrar
   o autoplay com som, liberar o toque no botão grande do telão. */
let trailerCarregadoId = '', trailerCarregadoEm = 0, trailerBloqueado = false;
let trailerAgendado: any = null;
cartazFilmeAtual = trailerAtual(); // cartaz certo já na primeira entrada no saguão
let donoIngresso = false; // bilhete comprado na bilheteria, com sala escrita
let donoDentroCinema = false; // passou pela catraca do corredor
let sessaoCinemaId = 1; // ingresso vale a sessão inteira; no fim, vence
let donoIngressoSessao = 0;
let donoIngressoSala = 0; // sala escrita no bilhete (7/8 = VIP 1/2)
let donoIngressoFilme = '', donoIngressoHorario = '';
let cancelaAberta = false, passandoCancela = false;
function portasCinemaDaVista(): any[] {
    if (salaVista === 'saguao')
        return [{ x: 6, y: 1, acao: 'corredor', rotulo: '🎬 Corredor · Salas 1 a 6 + VIP 1 e 2' }];
    if (salaVista === 'corredorCinema') {
        const portas: any[] = [
            { x: 0, y: 2, acao: 'saguao', rotulo: '🚪 Voltar ao saguão' },
            { x: 3, y: 2, acao: 'catraca', rotulo: '🎟️ Catraca do Marcos' },
        ];
        SESSOES_CINEMA.forEach((sessao: any) => {
            const filme = filmeDaSala(sessao.salaId);
            portas.push({ x: sessao.portaX, y: sessao.portaY, acao: 'sala',
                salaNumero: sessao.numero,
                rotulo: (sessao.vip ? '👑 ' : '🎬 ') + nomeSalaCinema(sessao) +
                    ' · ' + sessao.horario + (filme ? ' · ' + filme.titulo : '') });
        });
        BANHEIROS_CINEMA.forEach((banheiro: any) => {
            portas.push({ x: banheiro.portaX, y: banheiro.portaY, acao: 'banheiro',
                banheiroId: banheiro.id,
                rotulo: '🚻 ' + banheiro.nome });
        });
        return portas;
    }
    if (ehSalaCinema(salaVista)) {
        const sessao = sessaoDaSala(salaVista);
        return [{ x: 0, y: 2, acao: 'sairSala',
            rotulo: '🚪 Sair da ' + nomeSalaCinema(sessao) + ' para o corredor' }];
    }
    if (ehBanheiroCinema(salaVista)) {
        const banheiro = BANHEIROS_CINEMA.find((b: any) => b.id === salaVista);
        return [{ x: 1, y: 10, acao: 'sairBanheiro',
            rotulo: '🚪 Sair do ' + banheiro.nome.toLowerCase() + ' para o corredor' }];
    }
    return [];
}
let palcoEl: HTMLElement | null = null, botaoTelaEl: HTMLElement | null = null;
let cameraZoom = 1, cameraX = 0, cameraY = 0; // zoom com pinça/botões + arrastar
let suprimirClique = false;
let destaqueEl: HTMLElement | null = null, avisoTimer: any = null, dicaTimer: any = null;
let tituloAberto = false, quadroAberto = false, lousaAberta = false;
const baloes = new Map<any, HTMLElement>();
let visitantes: Map<string, any> = new Map();
function montarTela() {
    if (container) return container;
    container = document.createElement('div');
    container.style.cssText = 'position:relative;width:100%;aspect-ratio:1280/760;background:linear-gradient(180deg,#0d1a10,#1d3524);overflow:hidden;border-radius:26px;touch-action:none';
    overlay = document.createElement('div');
    overlay.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:5';
    tituloEl = document.createElement('div');
    tituloEl.style.cssText = 'position:absolute;left:8px;top:8px;background:rgba(10,24,16,.78);color:#fff;border-radius:99px;padding:4px 10px;font-weight:800;font-size:11.5px;max-width:52%;cursor:pointer';
    tituloEl.title = 'Toque para ver os detalhes do ambiente';
    tituloEl.addEventListener('click', (ev: Event) => { ev.stopPropagation(); tituloAberto = !tituloAberto; atualizarOverlay(); });
    noiteEl = document.createElement('div');
    noiteEl.style.cssText = 'position:absolute;inset:0;background:rgba(8,14,38,.45);pointer-events:none;display:none';
    quadroEl = document.createElement('div');
    quadroEl.style.cssText = 'position:absolute;left:8px;top:38px;background:rgba(16,32,22,.82);color:#e8f5d8;border-radius:99px;padding:3px 9px;font-size:10.5px;font-weight:700;max-width:62%;display:none;cursor:pointer';
    quadroEl.addEventListener('click', (ev: Event) => { ev.stopPropagation(); quadroAberto = !quadroAberto; atualizarOverlay(); });
    lousaEl = document.createElement('div');
    lousaEl.style.cssText = 'position:absolute;left:8px;top:64px;background:rgba(24,44,32,.82);color:#fff;border-radius:99px;padding:3px 9px;font-size:10.5px;font-weight:700;max-width:62%;display:none;cursor:pointer';
    lousaEl.addEventListener('click', (ev: Event) => { ev.stopPropagation(); lousaAberta = !lousaAberta; atualizarOverlay(); });
    avisoEl = document.createElement('div');
    avisoEl.style.cssText = 'position:absolute;left:50%;top:40px;transform:translateX(-50%);background:rgba(24,44,32,.88);color:#fff;border:1px solid rgba(166,247,80,.7);border-radius:99px;padding:5px 11px;font-size:11.5px;font-weight:700;max-width:74%;text-align:center;display:none;z-index:9;pointer-events:none;transition:opacity .25s';
    destaqueEl = document.createElement('div');
    destaqueEl.style.cssText = 'position:absolute;width:' + (64 / CANVAS_W * 100) + '%;height:' + (32 / CANVAS_H * 100) + '%;transform:translate(-50%,-50%);background:rgba(166,247,80,.4);clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%);display:none;pointer-events:none;z-index:4';
    painelEl = document.createElement('div');
    painelEl.style.cssText = 'position:absolute;left:50%;transform:translateX(-50%);width:min(860px,100%);bottom:0;z-index:8;background:rgba(10,24,16,.97);border-top:2px solid #a6f750;border-radius:20px 20px 0 0;color:#f2f7ec;padding:8px 10px 10px;display:none;font-family:system-ui,sans-serif;max-height:30%;overflow-y:auto';
    painelEl.addEventListener('click', (ev: Event) => { ev.stopPropagation(); aoTocarPainel(ev); });
    painelEl.addEventListener('input', (ev: Event) => {
        const alvo = ev.target as HTMLInputElement;
        if (alvo.id !== 'edBusca') return;
        buscaCatalogo = alvo.value;
        const pos = alvo.selectionStart;
        desenharPainel();
        const novo = document.getElementById('edBusca') as HTMLInputElement | null;
        if (novo) { novo.focus(); try { novo.setSelectionRange(pos, pos); } catch (e) { } }
    });
    portaEl = document.createElement('div');
    portaEl.style.cssText = 'position:absolute;transform:translate(-50%,-100%);z-index:4;pointer-events:none;background:rgba(20,28,36,.92);color:#fff;border:1px solid #a6f750;border-radius:99px;padding:2px 9px;font-size:11px;font-weight:900;white-space:nowrap';
    // Sem numero desenhado por cima da tela: a plaquinha de cada
    // sala e movel de verdade no corredor (cine_placa_*), moldada
    // na plaquinha VIP original do jogo (relato de Crystian).
    balaoDonoEl = document.createElement('div');
    balaoDonoEl.style.cssText = 'position:absolute;transform:translate(-50%,-100%);text-align:center;pointer-events:none;display:none';
    // Palco 840x600 que escala para caber inteiro: em pé no celular e
    // deitado em tela cheia o cômodo aparece inteiro, sem cortar nada;
    // balões e plaquinhas acompanham porque moram dentro do palco.
    palcoEl = document.createElement('div');
    palcoEl.style.cssText = 'position:absolute;left:50%;top:50%;width:' + CANVAS_W + 'px;height:' + CANVAS_H + 'px;transform:translate(-50%,-50%)';
    palcoEl.appendChild(noiteEl); palcoEl.appendChild(overlay);
    overlay.appendChild(destaqueEl); overlay.appendChild(balaoDonoEl);
    portaEl.style.zIndex = '6'; container.appendChild(portaEl);
    container.appendChild(palcoEl);
    // título/quadro/lousa fora do palco escalado: nunca cortam no zoom
    tituloEl.style.zIndex='6'; quadroEl.style.zIndex='6'; lousaEl.style.zIndex='6';
    container.appendChild(tituloEl); container.appendChild(quadroEl); container.appendChild(lousaEl);
    rankingCinemaEl = document.createElement('div');
    rankingCinemaEl.id = 'rankingCinema';
    rankingCinemaEl.style.cssText = 'position:absolute;left:8px;top:90px;z-index:6;background:rgba(43,13,29,.88);color:#ffe9a8;border:1px solid rgba(231,176,39,.8);border-radius:12px;padding:5px 9px;font-size:10.5px;font-weight:800;display:none;pointer-events:none;max-width:46%';
    container.appendChild(rankingCinemaEl);
    botaoTelaEl = document.createElement('button');
    botaoTelaEl.textContent = '⛶ Deitar';
    botaoTelaEl.style.cssText = 'position:absolute;right:8px;bottom:8px;z-index:9;background:rgba(10,24,16,.82);color:#fff;border:1px solid rgba(166,247,80,.7);border-radius:99px;padding:6px 10px;font-size:11.5px;font-weight:800;cursor:pointer';
    botaoTelaEl.addEventListener('click', (ev: Event) => {
        ev.stopPropagation();
        W.officeTelaCheia();
    });
    npcPainelEl = document.createElement('div');
    npcPainelEl.style.cssText = 'position:absolute;left:50%;transform:translateX(-50%);width:min(640px,100%);bottom:0;z-index:9;background:rgba(24,18,6,.94);border-top:2px solid #e7b027;border-radius:16px 16px 0 0;color:#fff7e0;padding:8px 10px 10px;display:none;font-family:system-ui,sans-serif;max-height:32%;overflow-y:auto';
    npcPainelEl.addEventListener('click', (ev: Event) => {
        ev.stopPropagation();
        const alvo = (ev.target as HTMLElement).closest('button') as HTMLElement | null;
        if (!alvo) return;
        if (alvo.dataset.fechar) fecharPainelNpc();
        else if (alvo.dataset.bilheteria) acaoBilheteria(alvo.dataset.bilheteria);
        else if (alvo.dataset.garcom != null) pedirGarcomVip(Number(alvo.dataset.garcom));
        else if (alvo.dataset.opcao != null) escolherOpcaoNpc(Number(alvo.dataset.opcao));
    });
    container.appendChild(avisoEl); container.appendChild(painelEl); container.appendChild(npcPainelEl);
    container.appendChild(botaoTelaEl);
    // Zoom dentro do jogo: botões + pinça; arrastar move a câmera.
    const zoomBox = document.createElement('div');
    zoomBox.id = 'zoomMundo';
    zoomBox.style.cssText = 'position:absolute;left:8px;bottom:8px;z-index:9;display:flex;gap:5px';
    [['➖', () => definirZoom(cameraZoom / 1.3)], ['🔍', () => definirZoom(1)],
     ['➕', () => definirZoom(cameraZoom * 1.3)]].forEach(([rotulo, fn]: any) => {
        const b = document.createElement('button');
        b.textContent = rotulo;
        b.style.cssText = 'background:rgba(10,24,16,.82);color:#fff;border:1px solid rgba(166,247,80,.7);border-radius:99px;width:36px;height:36px;font-size:14px;font-weight:900;cursor:pointer';
        b.addEventListener('click', (ev: Event) => { ev.stopPropagation(); fn(); });
        zoomBox.appendChild(b);
    });
    container.appendChild(zoomBox);
    botaoMoverEl = document.createElement('button');
    botaoMoverEl.id = 'botaoMoverObjetos';
    botaoMoverEl.textContent = '🛠️ Mover objetos';
    botaoMoverEl.style.cssText = 'position:absolute;right:8px;top:8px;z-index:10;background:rgba(166,247,80,.92);color:#10240f;border:1px solid #10240f;border-radius:99px;padding:6px 11px;font-size:12px;font-weight:900;cursor:pointer;box-shadow:0 3px 10px rgba(0,0,0,.4)';
    botaoMoverEl.addEventListener('click', (ev: Event) => {
        ev.stopPropagation();
        const ligado = W.officeEditar();
        aviso(ligado ? '🛠️ Toque num objeto e depois no lugar novo (ou arraste o objeto)'
                     : '✔️ Pronto! Toque no chão para seu boneco andar');
    });
    container.appendChild(botaoMoverEl);
    dicaEl = document.createElement('div');
    dicaEl.id = 'dicaMundo';
    dicaEl.style.cssText = 'position:absolute;left:50%;bottom:8px;transform:translateX(-50%);z-index:9;background:rgba(10,24,16,.85);color:#fff;border:1px solid rgba(166,247,80,.6);border-radius:99px;padding:4px 9px;font-size:10.5px;font-weight:700;white-space:nowrap;pointer-events:none;max-width:52%;overflow:hidden;text-overflow:ellipsis;transition:opacity .3s';
    dicaEl.textContent = '👆 Toque no chão para seu boneco andar';
    container.appendChild(dicaEl);
    // Sessão de cinema: escurecer pequeno + legenda discreta embaixo
    sessaoEscuroEl = document.createElement('div');
    sessaoEscuroEl.style.cssText = 'position:absolute;inset:0;background:rgba(4,2,10,.24);pointer-events:none;display:none;z-index:3;transition:opacity .8s';
    container.appendChild(sessaoEscuroEl);
    legendaEl = document.createElement('div');
    legendaEl.id = 'legendaCinema';
    legendaEl.style.cssText = 'position:absolute;left:50%;bottom:34px;transform:translateX(-50%);z-index:9;background:rgba(0,0,0,.72);color:#fff;border-radius:8px;padding:3px 10px;font-size:11px;font-weight:700;pointer-events:none;max-width:72%;text-align:center;display:none';
    container.appendChild(legendaEl);
    // Telão de trailers: vídeo oficial incorporado, inclinado na parede
    // do telão (skew da parede isométrica), atrás dos balões e sem
    // capturar o toque (tocar no chão continua andando).
    const estiloTelao = document.createElement('style');
    estiloTelao.textContent =
        '#telaoCinema{position:absolute;z-index:2;overflow:hidden;background:#000;' +
        'transform-origin:0 0;transform:skewY(26.565deg);pointer-events:none;display:none}' +
        '#telaoCinema iframe{width:100%;height:100%;border:0;display:block}' +
        '#telaoCinema:fullscreen{transform:none!important;left:0!important;top:0!important;' +
        'width:100%!important;height:100%!important;pointer-events:auto}';
    document.head.appendChild(estiloTelao);
    telaoWrapEl = document.createElement('div');
    telaoWrapEl.id = 'telaoCinema';
    telaoFrameEl = document.createElement('iframe');
    telaoFrameEl.setAttribute('allow', 'autoplay; encrypted-media; fullscreen; picture-in-picture');
    telaoFrameEl.setAttribute('allowfullscreen', '');
    telaoFrameEl.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    telaoFrameEl.setAttribute('title', 'Telão do Cinema');
    telaoFrameEl.src = (location.protocol === 'file:'
        ? 'https://nitro.local/telao.html' : location.origin + '/telao.html');
    telaoWrapEl.appendChild(telaoFrameEl);
    palcoEl.appendChild(telaoWrapEl);
    window.addEventListener('message', aoReceberTelao);
    // Botão pequeno de trailers (só no cinema e no saguão) + painel
    botaoTrailersEl = document.createElement('button');
    botaoTrailersEl.id = 'botaoTrailers';
    botaoTrailersEl.textContent = '🎬 Trailers';
    botaoTrailersEl.style.cssText = 'position:absolute;right:8px;bottom:48px;z-index:10;background:rgba(43,13,29,.9);color:#ffe9a8;border:1px solid rgba(231,176,39,.8);border-radius:99px;padding:6px 11px;font-size:12px;font-weight:900;cursor:pointer;display:none';
    botaoTrailersEl.addEventListener('click', (ev: Event) => {
        ev.stopPropagation();
        painelTrailersAberto = !painelTrailersAberto;
        desenharPainelTrailers();
    });
    container.appendChild(botaoTrailersEl);
    botaoGarcomEl = document.createElement('button');
    botaoGarcomEl.id = 'botaoGarcomVip';
    botaoGarcomEl.textContent = '🍽️ Chamar garçom';
    botaoGarcomEl.style.cssText = 'position:absolute;right:8px;bottom:88px;z-index:10;background:linear-gradient(180deg,#3a2a05,#171100);color:#ffd75e;border:2px solid #e7b027;border-radius:99px;padding:8px 13px;font-size:13px;font-weight:1000;cursor:pointer;display:none;box-shadow:0 3px 10px rgba(0,0,0,.5)';
    botaoGarcomEl.addEventListener('click', (ev: Event) => {
        ev.stopPropagation();
        chamarGarcomVip();
    });
    container.appendChild(botaoGarcomEl);
    painelTrailersEl = document.createElement('div');
    painelTrailersEl.id = 'painelTrailers';
    painelTrailersEl.style.cssText = 'position:absolute;left:50%;transform:translateX(-50%);width:min(640px,100%);bottom:0;z-index:11;background:rgba(24,8,20,.96);border-top:2px solid #e7b027;border-radius:16px 16px 0 0;color:#fff7e0;padding:8px 10px 10px;display:none;font-family:system-ui,sans-serif;max-height:40%;overflow-y:auto';
    painelTrailersEl.addEventListener('click', (ev: Event) => {
        ev.stopPropagation();
        const alvo = (ev.target as HTMLElement).closest('button') as HTMLElement | null;
        if (!alvo) return;
        if (alvo.dataset.evento) eventoCinema(alvo.dataset.evento);
        else if (alvo.dataset.categoria) escolherCategoriaTrailer(alvo.dataset.categoria);
        else if (alvo.dataset.trailerAcao) acaoTrailer(alvo.dataset.trailerAcao);
    });
    container.appendChild(painelTrailersEl);
    // Ações do boneco dentro do mundo: botão pequeno abre, Fechar recolhe.
    // Antes ficavam fora da tela do jogo e era difícil clicar.
    botaoAcoesEl = document.createElement('button');
    botaoAcoesEl.id = 'botaoAcoes';
    botaoAcoesEl.textContent = '🎭 Ações';
    botaoAcoesEl.style.cssText = 'position:absolute;right:8px;top:46px;z-index:10;background:rgba(10,24,16,.9);color:#fff;border:1px solid rgba(166,247,80,.85);border-radius:99px;padding:6px 11px;font-size:12px;font-weight:900;cursor:pointer;box-shadow:0 3px 10px rgba(0,0,0,.35)';
    botaoAcoesEl.addEventListener('click', (ev: Event) => {
        ev.stopPropagation();
        painelAcoesAberto = !painelAcoesAberto;
        if (painelAcoesAberto) { painelTrailersAberto = false; desenharPainelTrailers(); fecharPainelNpc(); }
        desenharPainelAcoes();
    });
    container.appendChild(botaoAcoesEl);
    painelAcoesEl = document.createElement('div');
    painelAcoesEl.id = 'painelAcoes';
    painelAcoesEl.style.cssText = 'position:absolute;left:50%;transform:translateX(-50%);width:min(560px,100%);bottom:0;z-index:12;background:rgba(10,24,16,.97);border-top:2px solid #a6f750;border-radius:16px 16px 0 0;color:#f2f7ec;padding:8px 10px 10px;display:none;font-family:system-ui,sans-serif;max-height:58%;overflow-y:auto;box-sizing:border-box';
    painelAcoesEl.addEventListener('click', (ev: Event) => {
        ev.stopPropagation();
        const alvo = (ev.target as HTMLElement).closest('button') as HTMLElement | null;
        if (!alvo) return;
        if (alvo.dataset.fecharAcoes) {
            painelAcoesAberto = false;
            desenharPainelAcoes();
        } else if (alvo.dataset.acaoDono) {
            const resultado = W.officeDonoAcao(alvo.dataset.acaoDono);
            if (resultado) aviso(resultado);
            atualizarOverlay();
        }
    });
    container.appendChild(painelAcoesEl);
    instalarGestosCamera();
    container.addEventListener('click', aoTocar);
    window.addEventListener('resize', ajustarPalco);
    window.addEventListener('orientationchange', () => setTimeout(ajustarPalco, 250));
    document.addEventListener('fullscreenchange', aoMudarTelaCheia);
    desenharPainel();
    requestAnimationFrame(ajustarPalco);
    return container;
}
function definirZoom(z: number, manterCamera?: boolean) {
    cameraZoom = Math.max(.65, Math.min(3.2, z));
    if (Math.abs(cameraZoom - 1) < .01) {
        cameraZoom = 1;
        if (!manterCamera) { cameraX = 0; cameraY = 0; }
    }
    ajustarPalco();
    return cameraZoom;
}
function instalarGestosCamera() {
    if (!container) return;
    const pontos = new Map<number, { x: number, y: number }>();
    let distInicial = 0, zoomInicial = 1, arrastou = false, ultimo = { x: 0, y: 0 };
    let meioInicial = { x: 0, y: 0 }, cameraInicial = { x: 0, y: 0 };
    let toqueInicio: any = null;
    container.addEventListener('pointerdown', (ev: PointerEvent) => {
        const emBotao = (ev.target as HTMLElement).closest('button') ||
            (ev.target as HTMLElement).closest('#edBusca') ||
            (painelEl && painelEl.contains(ev.target as Node)) ||
            (painelTrailersEl && painelTrailersEl.contains(ev.target as Node)) ||
            (painelAcoesEl && painelAcoesEl.contains(ev.target as Node)) ||
            (npcPainelEl && npcPainelEl.contains(ev.target as Node));
        if (emBotao) { toqueInicio = null; return; }
        pontos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
        if (pontos.size === 2) {
            toqueInicio = null; // pinça/segundo dedo não é toque
            const [a, b] = [...pontos.values()];
            distInicial = Math.hypot(a.x - b.x, a.y - b.y);
            zoomInicial = cameraZoom;
            meioInicial = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            cameraInicial = { x: cameraX, y: cameraY };
            ultimo = { x: ev.clientX, y: ev.clientY };
            return;
        }
        toqueInicio = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, t: Date.now() };
        ultimo = { x: ev.clientX, y: ev.clientY };
        arrastou = false;
        if (editando) comecarArrastoEdicao(ev);
    }, true);
    window.addEventListener('pointermove', (ev: PointerEvent) => {
        if (!pontos.has(ev.pointerId)) return;
        const anterior = pontos.get(ev.pointerId)!;
        pontos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
        if (pontos.size === 2) {
            arrastou = true; suprimirClique = true;
            if (arrastoEdicao && arrastoEdicao.arrastou && !arrastoEdicao.camera) {
                // arrastando item com um dedo: o outro dedo move a tela
                // junto, sem largar o item; o dedo do item continua nele
                if (ev.pointerId === arrastoEdicao.id) {
                    moverArrastoEdicao(ev);
                } else {
                    cameraX += ev.clientX - anterior.x;
                    cameraY += ev.clientY - anterior.y;
                    limitarCamera();
                    ajustarPalco();
                    atualizarAlvoArrasto(arrastoEdicao.clientX, arrastoEdicao.clientY);
                }
                return;
            }
            if (distInicial > 0) {
                const [a, b] = [...pontos.values()];
                const d = Math.hypot(a.x - b.x, a.y - b.y);
                cameraX = cameraInicial.x + (a.x + b.x) / 2 - meioInicial.x;
                cameraY = cameraInicial.y + (a.y + b.y) / 2 - meioInicial.y;
                limitarCamera();
                definirZoom(zoomInicial * d / distInicial, true);
            }
            return;
        }
        if (editando) { moverArrastoEdicao(ev); return; }
        if (pontos.size === 1 && (cameraZoom !== 1 || salaVista === 'corredorCinema')) {
            const dx = ev.clientX - ultimo.x, dy = ev.clientY - ultimo.y;
            if (Math.abs(dx) + Math.abs(dy) > 2) {
                cameraX += dx; cameraY += dy;
                limitarCamera();
                ajustarPalco();
                arrastou = true; suprimirClique = true;
            }
            ultimo = { x: ev.clientX, y: ev.clientY };
        }
    }, true);
    const soltar = (ev: PointerEvent) => {
        const eraArrastoEdicao = !!(arrastoEdicao && arrastoEdicao.arrastou &&
            arrastoEdicao.id === ev.pointerId);
        if (editando) soltarArrastoEdicao(ev);
        // toque curto e parado = tocar no chão/objeto/pessoa, sem
        // depender do evento click (o canvas cancela o click no toque)
        if (toqueInicio && toqueInicio.id === ev.pointerId && !eraArrastoEdicao &&
            Date.now() - toqueInicio.t < 2500 &&
            Math.hypot(ev.clientX - toqueInicio.x, ev.clientY - toqueInicio.y) < 12) {
            suprimirClique = true;
            setTimeout(() => { suprimirClique = false; }, 400);
            toqueDireto = true;
            aoTocar({ clientX: ev.clientX, clientY: ev.clientY } as MouseEvent);
            toqueDireto = false;
        }
        if (toqueInicio && toqueInicio.id === ev.pointerId) toqueInicio = null;
        pontos.delete(ev.pointerId);
        if (pontos.size < 2) distInicial = 0;
        if (pontos.size === 1) {
            const [restante] = [...pontos.values()];
            ultimo = { x: restante.x, y: restante.y };
        }
        if (arrastou) setTimeout(() => { suprimirClique = false; }, 80);
    };
    window.addEventListener('pointerup', soltar, true);
    window.addEventListener('pointercancel', soltar, true);
    container.addEventListener('wheel', (ev: WheelEvent) => {
        ev.preventDefault();
        definirZoom(cameraZoom * (ev.deltaY < 0 ? 1.12 : 0.89), true);
    }, { passive: false });
}
function escalaPalco(r: any) {
    const def = ROOM_BY_ID[salaVista];
    const soma = def ? def.w + def.h : 34;
    // Enche a tela sem cortar: largura isométrica ≈ soma*32px,
    // altura ≈ soma*16+parede. Cômodo grande afasta (zoomBase < 1)
    // para caber inteiro, em pé e deitado — era isso que cortava o
    // final do corredor e escondia as salas VIP.
    const zoomBase = Math.max(.55, Math.min(1.65,
        Math.min(CANVAS_W * .94 / (soma * 32), CANVAS_H * .96 / (soma * 16 + 190))));
    const escala = Math.min(r.width / CANVAS_W, r.height / CANVAS_H);
    return escala * cameraZoom * zoomBase;
}
// Posição real na tela (fora da escala do palco): placas e números
// das portas têm tamanho de verdade e ficam legíveis em pé também.
function posTelaReal(pp: any, dx: number, dy: number) {
    const r = container!.getBoundingClientRect();
    const s = escalaPalco(r);
    const deslocaEdicao = editando ? -r.height * .22 : 0;
    const x = r.width / 2 + cameraX + (pp.x - CANVAS_W / 2) * s + dx;
    const y = r.height / 2 + cameraY + deslocaEdicao + (pp.y - CANVAS_H / 2) * s - dy;
    return {
        left: Math.max(4, Math.min(96, x / r.width * 100)) + '%',
        top: Math.max(5, Math.min(95, y / r.height * 100)) + '%',
    };
}
function ajustarPalco() {
    if (!container || !palcoEl) return;
    const r = container.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const deslocaEdicao = editando ? -r.height * .22 : 0;
    palcoEl.style.transform = 'translate(-50%,-50%) translate(' + cameraX + 'px,' + (cameraY + deslocaEdicao) + 'px) scale(' + escalaPalco(r) + ')';
    if (botaoTelaEl)
        botaoTelaEl.textContent = document.fullscreenElement ? '✖ Em pé' : '⛶ Deitar';
}
function aoMudarTelaCheia() {
    if (!container) return;
    if (document.fullscreenElement) {
        container.style.width = '100%';
        container.style.height = '100%';
        container.style.aspectRatio = 'auto';
        container.style.borderRadius = '0';
        // deita a tela quando o aparelho permite; se não permitir, o
        // palco já se ajusta deitado pelo tamanho da tela cheia
        try {
            const ori: any = screen.orientation;
            if (ori && ori.lock) ori.lock('landscape').catch(() => { });
        } catch (e) { }
        aviso('📱 Tela deitada: mundo maior! Toque em ✖ Voltar em pé para sair.');
    } else {
        container.style.width = '100%';
        container.style.height = '';
        container.style.aspectRatio = '1280/760';
        container.style.borderRadius = '26px';
        try {
            const ori: any = screen.orientation;
            if (ori && ori.unlock) ori.unlock();
        } catch (e) { }
    }
    setTimeout(ajustarPalco, 60);
    setTimeout(ajustarPalco, 350);
}
function posicaoTela(a: any) {
    if (!motorPronto || avatarNaSala.get(a) !== a.sala) return null;
    const p = nitro.roomEngine.getRoomObjectScreenLocation(
        ROOM_BY_ID[a.sala].num, idMotor(a), 100, 1);
    return p;
}
function posOverlay(p: any, dy: number) {
    return {
        left: Math.max(4, Math.min(96, p.x / CANVAS_W * 100)) + '%',
        top: Math.max(5, Math.min(96, (p.y - dy) / CANVAS_H * 100)) + '%',
    };
}
function atualizarOverlay() {
    if (!container || !overlay) return;
    const def = ROOM_BY_ID[salaVista];
    aplicarConfigSala(def);
    const fundo = def.fundo || ['#0d1a10', '#1d3524'];
    container.style.background = 'linear-gradient(180deg,' + fundo[0] + ',' + fundo[1] + ')';
    if (motorPronto && nitro && nitro.application && nitro.application.renderer) {
        try { nitro.application.renderer.backgroundColor = parseInt(String(fundo[0]).replace('#', ''), 16); } catch (e) { }
    }
    const ocupacao = mundo.agentes.filter((a: any) => a.sala === salaVista).length +
        mundo.npcs.filter((n: any) => n.sala === salaVista).length +
        (mundo.dono.sala === salaVista ? 1 : 0) +
        [...visitantes.values()].filter((v: any) => v.sala === salaVista).length;
    tituloEl!.style.borderRadius = tituloAberto ? '14px' : '99px';
    tituloEl!.innerHTML = (def.cidade && !def.publico ? '🔒 ' : def.cidade ? '🏙️ ' : '') + escHtml(def.nome) + ' · 👥 ' + ocupacao +
        (tituloAberto
            ? '<div style="font-size:10px;font-weight:600;color:#c8dcbc;max-width:300px;margin-top:2px">' +
              escHtml(def.categoria || '') + ' · dono: ' + escHtml(def.dono || 'Hotel Superior') +
              '/' + (def.lotacao || 25) +
              (def.evento ? ' · 🎉 ' + escHtml(def.evento) : '') +
              (def.credito ? '<br>' + escHtml(def.credito) : '') + '</div>'
            : '');
    if (portaEl && motorPronto) {
        const portas = portasCinemaDaVista();
        // no corredor a placa mostra a sala do bilhete; sem bilhete, a catraca
        const portaCinema = salaVista === 'corredorCinema'
            ? (portas.find((x: any) => x.acao === 'sala' && x.salaNumero === donoIngressoSala) ||
               portas.find((x: any) => x.acao === 'catraca'))
            : portas[0];
        const pp = portaCinema ? tileTela(portaCinema.x, portaCinema.y)
            : tileTela(def.porta[0], def.porta[1]);
        const pos = posTelaReal(pp, 0, portaCinema ? 68 : 24);
        portaEl.style.display = 'block';
        portaEl.style.left = pos.left; portaEl.style.top = pos.top;
        portaEl.textContent = portaCinema ? portaCinema.rotulo : '🚪 Porta';
    } else if (portaEl) portaEl.style.display = 'none';
    if (botaoGarcomEl)
        botaoGarcomEl.style.display = ehSalaVip(salaVista) && !editando ? 'block' : 'none';
    const h = new Date().getHours();
    const noite = W.__officeNoiteDemo || h >= 19 || h < 6;
    noiteEl!.style.display = noite && !def.escuro ? 'block' : 'none';
    if (sessaoEscuroEl) {
        sessaoEscuroEl.style.display =
            ehSalaCinema(salaVista) &&
            (sessaoCinemaFase === 'filme' || sessaoCinemaFase === 'creditos' || donoDentroCinema)
            ? 'block' : 'none';
        // VIP: parede preta de verdade na tela, luz suave nas mesas
        sessaoEscuroEl.style.background = ehSalaVip(salaVista)
            ? 'rgba(0,0,0,.5)' : 'rgba(4,2,10,.24)';
    }
    if (legendaEl && !ehSalaCinema(salaVista)) legendaEl.style.display = 'none';
    if (rankingCinemaEl) {
        // placa no saguão: ranking de quem mais assiste, com coroas
        let mostrarRanking = salaVista === 'saguao' && !editando;
        if (mostrarRanking) {
            try {
                const top = SIS.rankingCinema(sistemaDono, 3);
                rankingCinemaEl.innerHTML = '🏆 Quem mais assiste<br>' +
                    top.map((r: any) => r.coroa + ' ' + escHtml(r.nome) + ' · ' + r.sessoes).join('<br>');
            } catch (e) { mostrarRanking = false; }
        }
        rankingCinemaEl.style.display = mostrarRanking ? 'block' : 'none';
    }
    posicionarTelao(); // fora do cinema/saguão, telão e botão somem sempre
    if (sessaoCinemaFase === 'entrando') { // só começa na entrada da sessão, nunca sozinho depois de encerrar
        const sentados = mundo.agentes.filter((a: any) => a.sala === 'cinema' && a.pose === 'sit' && a.emSessao).length;
        if (sentados >= 3) iniciarFilmeCinema();
    }
    if (destaqueEl) {
        const sel = editando && selUid && ferramenta !== 'mover'
            ? def.furni.find((f: any) => f[9] === selUid) : null;
        const selP = editando && selUid && ferramenta !== 'mover' && !sel
            ? paredeSelecionado() : null;
        if (selP && motorPronto) {
            const idP = (paredePorSala[salaVista] || {})[selP[7]];
            let p: any = null;
            try { p = idP != null && nitro.roomEngine.getRoomObjectScreenLocation(def.num, idP, 20, 1); } catch (e) { }
            if (!p) p = tileTela(selP[2], selP[3]);
            destaqueEl.style.display = 'block';
            destaqueEl.style.left = (p.x / CANVAS_W * 100) + '%';
            destaqueEl.style.top = (p.y / CANVAS_H * 100) + '%';
        } else if (sel) {
            const tiles = tilesDoMovel(sel[6] || 1, sel[7] || 1, sel[1], sel[2], sel[3]);
            const cx = tiles.reduce((s: number, t: any) => s + t[0], 0) / tiles.length;
            const cy = tiles.reduce((s: number, t: any) => s + t[1], 0) / tiles.length;
            const p = tileTela(cx, cy);
            destaqueEl.style.display = 'block';
            destaqueEl.style.left = (p.x / CANVAS_W * 100) + '%';
            destaqueEl.style.top = (p.y / CANVAS_H * 100) + '%';
        } else if (destinoDonoTile && destinoDonoTile.sala === salaVista &&
                   (ferramenta === 'mover' || mundo.dono.paraTile || mundo.dono.caminho.length)) {
            const p = tileTela(destinoDonoTile.x, destinoDonoTile.y);
            destaqueEl.style.display = 'block';
            destaqueEl.style.left = (p.x / CANVAS_W * 100) + '%';
            destaqueEl.style.top = (p.y / CANVAS_H * 100) + '%';
        } else destaqueEl.style.display = 'none';
    }
    // quadro de tarefas reais + lousa de ideias + recado, no escritório
    if (salaVista === 'escritorio') {
        const tarefas = W.officeTarefas ? W.officeTarefas() : [];
        quadroEl!.style.display = 'block';
        quadroEl!.style.borderRadius = quadroAberto ? '12px' : '99px';
        quadroEl!.innerHTML = quadroAberto
            ? '<b style="color:#a6f750">📋 Tarefas da equipe</b><br>' +
              (tarefas.length ? tarefas.slice(0, 3).map((t: string) =>
                  t.replace(/</g, '&lt;').slice(0, 34)).join('<br>') : 'nenhuma tarefa aberta')
            : '📋 Tarefas' + (tarefas.length ? ' (' + tarefas.length + ')' : '');
        const ideias = ls.get('ideiasEquipe', []);
        const recado = localStorage.getItem('recadoDono') || '';
        lousaEl!.style.display = 'block';
        lousaEl!.style.borderRadius = lousaAberta ? '12px' : '99px';
        lousaEl!.style.top = quadroAberto ? '118px' : '64px';
        lousaEl!.innerHTML = lousaAberta
            ? '<b style="color:#a6f750">💡 Lousa de ideias</b><br>' +
              (ideias.slice(-2).length ? ideias.slice(-2).map((t: string) =>
                  '• ' + String(t).replace(/</g, '&lt;').slice(0, 30)).join('<br>') : '• deixe a sua no mural') +
              (recado ? '<br>📌 Recado: ' + recado.replace(/</g, '&lt;').slice(0, 36) : '') +
              (W.officeFoco ? '<br>🎯 MODO FOCO' : '')
            : '💡 Ideias' + (recado ? ' · 📌' : '') + (W.officeFoco ? ' · 🎯' : '');
    } else { quadroEl!.style.display = 'none'; lousaEl!.style.display = 'none'; }
    // balão do dono (fala dele na conversa com um funcionário)
    if (balaoDonoEl) {
        const dono = mundo.dono;
        const falando = dono.texto && Date.now() < (dono.textoAte || 0);
        if (!falando && dono.texto) dono.texto = '';
        if (dono.sala === salaVista && motorPronto && donoNaSala === salaVista) {
            const p = nitro.roomEngine.getRoomObjectScreenLocation(
                ROOM_BY_ID[salaVista].num, 90, 100, 1);
            if (p) {
                balaoDonoEl.style.display = 'block';
                const posDono = posOverlay(p, dono.pose === 'lay' ? -6 : dono.pose === 'sit' ? 64 : 90);
                balaoDonoEl.style.left = posDono.left;
                balaoDonoEl.style.top = posDono.top;
                const estilo = ESTILOS_BALAO[localStorage.getItem('estiloBalaoDono') || ''] ||
                    ESTILOS_BALAO['💬 Branco'];
                balaoDonoEl.innerHTML =
                    (falando ? '<div style="background:' + estilo[0] + ';color:' + estilo[1] + ';border:2px solid ' + estilo[2] + ';border-radius:12px;padding:3px 8px;font-size:11px;font-weight:700;white-space:nowrap;max-width:190px;overflow:hidden;text-overflow:ellipsis;margin:0 auto 3px;width:fit-content">' +
                    String(dono.texto).replace(/</g, '&lt;') + '</div>' : '') +
                    '<div style="background:rgba(20,28,36,.94);color:#fff;border:1px solid #ffd166;border-radius:99px;padding:2px 9px;font-size:11px;font-weight:800;white-space:nowrap;width:fit-content;margin:0 auto">👑 ' +
                    escHtml(W.__perfilNome || 'Você') +
                    (W.__emblemaEquipado ? ' <img src="emblemas/' + escHtml(W.__emblemaEquipado) + '.png" style="width:14px;height:14px;vertical-align:-2px">' : '') + '</div>';
            } else balaoDonoEl.style.display = 'none';
        } else balaoDonoEl.style.display = 'none';
    }
    mundo.agentes.forEach((a: any) => {
        if (a.balaoAte && Date.now() > a.balaoAte && a.texto === a.balaoTexto) {
            a.texto = ''; a.balaoAte = 0;
        }
        let el = baloes.get(a);
        if (a.sala !== salaVista) { if (el) el.style.display = 'none'; return; }
        const p = posicaoTela(a);
        if (!p) { if (el) el.style.display = 'none'; return; }
        if (!el) {
            el = document.createElement('div');
            el.style.cssText = 'position:absolute;transform:translate(-50%,-100%);text-align:center;pointer-events:none';
            overlay!.appendChild(el); baloes.set(a, el);
        }
        el.style.display = 'block';
        const posA = posOverlay(p, a.pose === 'lay' ? -6 : a.pose === 'sit' ? 64 + (a.info.seat % 3) * 12 : 90 + (a.info.seat % 3) * 12);
        el.style.left = posA.left;
        el.style.top = posA.top;
        const balao = a.texto
            ? '<div style="background:#fdfdfa;color:#1c2e24;border-radius:12px;padding:3px 8px;font-size:11px;font-weight:600;white-space:nowrap;max-width:180px;overflow:hidden;text-overflow:ellipsis;margin:0 auto 3px;width:fit-content">' +
              a.texto.replace(/</g, '&lt;') + '</div>' : '';
        el.innerHTML = balao +
            '<div style="background:rgba(20,28,36,' + (a.fresco ? '.94' : '.55') + ');color:#fff;border-radius:99px;padding:2px 9px;font-size:11px;font-weight:800;white-space:nowrap;width:fit-content;margin:0 auto">' +
            '<span style="color:' + a.info.color + '">●</span> ' + a.info.name + '</div>';
    });
    // NPCs/bots trabalhando: balão da função + plaquinha nome · função
    mundo.npcs.forEach((n: any) => {
        let el = baloes.get(n);
        if (n.sala !== salaVista) { if (el) el.style.display = 'none'; return; }
        const p = posicaoTela(n);
        if (!p) { if (el) el.style.display = 'none'; return; }
        if (!el) {
            el = document.createElement('div');
            el.style.cssText = 'position:absolute;transform:translate(-50%,-100%);text-align:center;pointer-events:none';
            overlay!.appendChild(el); baloes.set(n, el);
        }
        el.style.display = 'block';
        const posN = posOverlay(p, (n.pose === 'sit' ? 76 : 102) + (n.info.seat % 4) * 15);
        el.style.left = posN.left;
        el.style.top = posN.top;
        el.innerHTML = (n.texto && !n.paraTile
            ? '<div style="background:#fff7e0;color:#3a2c10;border:1px solid #e7b027;border-radius:12px;padding:3px 8px;font-size:11px;font-weight:600;white-space:nowrap;max-width:190px;overflow:hidden;text-overflow:ellipsis;margin:0 auto 3px;width:fit-content">' +
              String(n.texto).replace(/</g, '&lt;') + '</div>' : '') +
            '<div style="background:rgba(36,28,10,.94);color:#fff;border:1px solid ' + n.info.color + ';border-radius:99px;padding:2px 9px;font-size:11px;font-weight:800;white-space:nowrap;width:fit-content;margin:0 auto">' +
            n.info.icone + ' ' + escHtml(n.info.name) + ' · ' + escHtml(n.info.funcao) + '</div>';
    });
    visitantes.forEach((v: any) => {
        let el = baloes.get(v);
        if (v.sala !== salaVista || v.naSala !== salaVista || !motorPronto) {
            if (el) el.style.display = 'none'; return;
        }
        const p = nitro.roomEngine.getRoomObjectScreenLocation(
            ROOM_BY_ID[salaVista].num, v.idNum, 100, 1);
        if (!p) { if (el) el.style.display = 'none'; return; }
        if (!el) {
            el = document.createElement('div');
            el.style.cssText = 'position:absolute;transform:translate(-50%,-100%);text-align:center;pointer-events:none';
            overlay!.appendChild(el); baloes.set(v, el);
        }
        if (v.texto && Date.now() > v.textoAte) v.texto = '';
        el.style.display = 'block';
        const posV = posOverlay(p, 104);
        el.style.left = posV.left;
        el.style.top = posV.top;
        el.innerHTML = (v.texto
            ? '<div style="background:#fdfdfa;color:#1c2e24;border-radius:12px;padding:3px 8px;font-size:11px;font-weight:600;white-space:nowrap;max-width:180px;overflow:hidden;text-overflow:ellipsis;margin:0 auto 3px;width:fit-content">' +
              String(v.texto).replace(/</g, '&lt;') + '</div>' : '') +
            '<div style="background:rgba(20,28,36,.94);color:#fff;border-radius:99px;padding:2px 9px;font-size:11px;font-weight:800;white-space:nowrap;width:fit-content;margin:0 auto">👋 ' +
            String(v.nome).replace(/</g, '&lt;') + '</div>';
    });
    // Plaquinhas/balões sem sobrepor: quem cair em cima de outra
    // desce um pouquinho, em ordem de cima para baixo.
    try {
        const visiveis: any[] = [];
        baloes.forEach((el: any) => {
            if (el && el.style.display !== 'none') { el.style.marginTop = '0px'; visiveis.push(el); }
        });
        if (balaoDonoEl && balaoDonoEl.style.display !== 'none') {
            balaoDonoEl.style.marginTop = '0px'; visiveis.push(balaoDonoEl);
        }
        const caixas = visiveis.map((el: any) => ({ el, r: el.getBoundingClientRect() }))
            .filter((c: any) => c.r.width > 0)
            .sort((a: any, b: any) => a.r.top - b.r.top);
        const postas: any[] = [];
        caixas.forEach((c: any) => {
            let desce = 0;
            postas.forEach((p: any) => {
                const sobreX = c.r.left < p.r.right - 8 && c.r.right > p.r.left + 8;
                const sobreY = c.r.top + desce < p.r.bottom + 2 && c.r.bottom + desce > p.r.top;
                if (sobreX && sobreY) desce = Math.max(desce, p.r.bottom + 2 - c.r.top);
            });
            if (desce > 0) c.el.style.marginTop = Math.min(desce, 96) + 'px';
            postas.push({ r: { left: c.r.left, right: c.r.right, top: c.r.top + desce, bottom: c.r.bottom + desce } });
        });
    } catch (e) { }
    if (typeof desenharVisitantes === 'function' && motorPronto) desenharVisitantes();
}
let toqueDireto = false;
function desenharPainelAcoes() {
    if (!painelAcoesEl) return;
    painelAcoesEl.style.display = painelAcoesAberto ? 'block' : 'none';
    if (botaoAcoesEl) botaoAcoesEl.textContent = painelAcoesAberto ? '✖ Fechar' : '🎭 Ações';
    if (!painelAcoesAberto) return;
    const acoes: any[] = [
        ['sentar', '🪑 Sentar'], ['deitar', '🛏️ Deitar'], ['acenar', '👋 Acenar'],
        ['dancar', '🕺 Dançar'], ['falar', '💬 Falar'], ['levantar', '🧍 Levantar'],
    ];
    const btnAcao = BTN + ';white-space:nowrap;min-height:36px;padding:6px 4px;font-size:12px';
    painelAcoesEl.innerHTML =
        '<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">' +
        '<div style="flex:1;font-size:13.5px;font-weight:900">🎭 Ações do meu boneco</div>' +
        '<button data-fechar-acoes="1" style="' + btnAcao + '">✖ Fechar</button></div>' +
        '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">' +
        acoes.map(([id, rotulo]: any) =>
            '<button data-acao-dono="' + id + '" style="' + btnAcao + '">' +
            rotulo + '</button>').join('') + '</div>';
}
function marcosDaPorta() {
    return mundo.npcs.find((n: any) => n.info.def.id === 'porteiro');
}
function npcCinema(id: string) {
    return mundo.npcs.find((n: any) => n.info.def.id === id);
}
function marcosFala(texto: string) {
    const marcos = marcosDaPorta();
    if (!marcos) return;
    marcos.sala = 'corredorCinema';
    marcos.atendendo = null;
    marcos.caminho = []; marcos.deTile = null; marcos.paraTile = null;
    marcos.x = 3; marcos.y = 3; marcos.z = 0; marcos.pose = 'std';
    marcos.destinoTexto = texto;
    marcos.item = 80;
    marcos.dir = 4;
    marcos.texto = texto;
    marcos.acao = 'fala'; marcos.acaoAte = mundo.simT + 6;
    marcos.espera = Math.max(marcos.espera || 0, 7);
    if (marcos.postoSessao) marcos.postoSessao.texto = texto;
    atualizarOverlay();
}
function rafaelFala(texto: string) {
    const rafael = npcCinema('orientador-cinema');
    if (!rafael) return;
    rafael.texto = texto;
    rafael.acao = 'fala'; rafael.acaoAte = mundo.simT + 6;
    rafael.espera = Math.max(rafael.espera || 0, 7);
    atualizarOverlay();
}
function diegoFala(texto: string) {
    const diego = npcCinema('seguranca-saguao');
    if (!diego) return;
    diego.texto = texto;
    diego.acao = 'fala'; diego.acaoAte = mundo.simT + 6;
    diego.espera = Math.max(diego.espera || 0, 7);
    atualizarOverlay();
}
function definirCancela(aberta: boolean) {
    cancelaAberta = aberta;
    if (!motorPronto || !nitro) return;
    const mapa = furniPorSala.corredorCinema || {};
    const chave = Object.keys(mapa).find(k => k.startsWith('one_way_door*9@'));
    if (!chave) return;
    const [gx, gy] = chave.split('@')[1].split(',').map(Number);
    try {
        // estado do item original: 0 fechada, 1 aberta (animação do jogo)
        nitro.roomEngine.updateRoomObjectFloor(ROOM_BY_ID.corredorCinema.num, mapa[chave],
            new Vector3d(gx, gy, 0), new Vector3d(2, 0, 0), aberta ? 1 : 0,
            new EmptyDataType());
    } catch (e) { }
}
function ingressoValido(salaNumero?: number) {
    if (!donoIngresso || donoIngressoSessao !== sessaoCinemaId || !donoIngressoSala)
        return false;
    return salaNumero == null || donoIngressoSala === salaNumero;
}
function esperarChegar(x: number, y: number, sala: string, depois: () => void) {
    let tentativas = 0;
    const timer = setInterval(() => {
        tentativas++;
        if ((mundo.dono.sala === sala && mundo.dono.x === x && mundo.dono.y === y &&
            !mundo.dono.paraTile) || tentativas > 150) {
            clearInterval(timer);
            depois();
        }
    }, 200);
}
function andarTilesDono(tiles: any[], depois: () => void) {
    mundo.dono.caminho = tiles.map(([x, y]) => ({ sala: mundo.dono.sala, x, y }));
    mundo.dono.deTile = null; mundo.dono.paraTile = null;
    mundo.dono.pose = 'std'; mundo.dono.z = 0;
    const ultimo = tiles[tiles.length - 1];
    esperarChegar(ultimo[0], ultimo[1], mundo.dono.sala, depois);
}
/* Catraca do corredor: Marcos confere o bilhete (filme, sala e
   horário). Sem bilhete ou bilhete vencido não passa; com bilhete
   certo a catraca abre e o Rafael orientador leva andando até a
   porta da sala escrita no bilhete, onde está o pôster do filme. */
function barrarNaCatraca() {
    definirCancela(false);
    const vencido = donoIngresso && !ingressoValido();
    marcosFala(vencido ? 'Seu ingresso venceu! Compre outro 🎟️'
        : 'Sem bilhete não passa pela catraca! 🎟️');
    diegoFala('Bilheteria no saguão, por favor 🛡️');
    aviso(vencido ? '🎟️ Ingresso vencido: compre outro na bilheteria'
        : '🎟️ Sem bilhete: compre na bilheteria escolhendo Salas 1 a 6 ou VIP 1 e 2');
    som('mensagem');
    if (salaVista === 'corredorCinema' && mundo.dono.sala === 'corredorCinema' &&
        donoDentroCinema) {
        donoDentroCinema = false;
        mundo.irTile(mundo.dono, 'corredorCinema', 2, 2, '');
    }
    atualizarOverlay();
    return false;
}
function barrarSalaErrada(salaNumero: number) {
    const sessao = sessaoNumero(salaNumero);
    const filme = filmeDaSala(sessao.salaId);
    rafaelFala('Essa é a ' + nomeSalaNumero(salaNumero) + ' (' + (filme ? filme.titulo : '') +
        '). Seu bilhete é da ' + nomeSalaNumero(donoIngressoSala) + '! 🧭');
    diegoFala('Sala errada não entra, hein 🛡️');
    aviso('🎟️ Sala errada: seu bilhete é da ' + nomeSalaNumero(donoIngressoSala) +
        ' · ' + donoIngressoFilme + ' · ' + donoIngressoHorario);
    som('mensagem');
    atualizarOverlay();
    return false;
}
function entrarSalaCinema(salaNumero: number) {
    if (!ingressoValido(salaNumero)) return barrarSalaErrada(salaNumero);
    if (passandoCancela) return true;
    const sessao = sessaoNumero(salaNumero);
    const filme = filmeDaSala(sessao.salaId);
    const [frenteX, frenteY] = frenteSala(salaNumero);
    passandoCancela = true;
    rafaelFala('Chegamos! ' + nomeSalaNumero(salaNumero) + ', pôster de ' +
        (filme ? filme.titulo : 'filme') + ' na porta 🖼️');
    mundo.irTile(mundo.dono, 'corredorCinema', frenteX, frenteY, '');
    esperarChegar(frenteX, frenteY, 'corredorCinema', () => {
        andarTilesDono(tilesEntrarPortaCinema(sessao), () => {
            passandoCancela = false;
            donoDentroCinema = true;
            mostrarSala(sessao.salaId, { x: 2, y: 2, dir: 4 }, true);
            aviso('🎬 ' + nomeSalaNumero(salaNumero) + ' · ' + (filme ? filme.titulo : '') +
                ' · sessão das ' + sessao.horario + ' — bom filme! 🍿');
            const rafael = npcCinema('orientador-cinema');
            if (rafael) {
                rafael.espera = 12;
                mundo.irDestino(rafael, 'corredorCinema', 7, 4, 'std', 6, 0,
                    'posso te levar até a sua sala! 🧭');
            }
        });
    });
    return true;
}
function orientarParaSala() {
    if (!ingressoValido()) return barrarNaCatraca();
    const salaNumero = donoIngressoSala;
    const sessao = sessaoNumero(salaNumero);
    const filme = filmeDaSala(sessao.salaId);
    const [frenteX, frenteY] = frenteSala(salaNumero);
    const [esperaX, esperaY] = esperaSala(salaNumero);
    const rafael = npcCinema('orientador-cinema');
    rafaelFala('Sua sala é a ' + nomeSalaNumero(salaNumero) + ' · ' +
        (filme ? filme.titulo : '') + ' das ' + sessao.horario +
        '. Vem comigo, eu te levo! 🧭');
    aviso('🧭 Rafael vai te levar andando até a porta da ' + nomeSalaNumero(salaNumero));
    if (rafael) {
        rafael.atendendo = null; rafael.parceiroSocial = null;
        rafael.espera = 30;
        mundo.irDestino(rafael, 'corredorCinema', frenteX, frenteY, 'std', 0, 0,
            'é por aqui: ' + nomeSalaNumero(salaNumero) + ' 🧭');
    }
    mundo.irTile(mundo.dono, 'corredorCinema', esperaX, esperaY, '');
    let tentativas = 0;
    const timer = setInterval(() => {
        tentativas++;
        const donoChegou = mundo.dono.sala === 'corredorCinema' &&
            mundo.dono.x === esperaX && mundo.dono.y === esperaY && !mundo.dono.paraTile;
        const rafaelChegou = !rafael || (rafael.sala === 'corredorCinema' &&
            rafael.x === frenteX && rafael.y === frenteY && !rafael.paraTile);
        if ((donoChegou && rafaelChegou) || tentativas > 70) {
            clearInterval(timer);
            entrarSalaCinema(salaNumero);
        }
    }, 200);
    return true;
}
function conferirCatracaEEntrar() {
    if (passandoCancela) return true;
    if (salaVista === 'saguao') return entrarCorredorCinema();
    if (salaVista !== 'corredorCinema') return false;
    if (donoDentroCinema) return orientarParaSala();
    if (!ingressoValido()) return barrarNaCatraca();
    passandoCancela = true;
    marcosFala('Bilhete conferido: ' + nomeSalaNumero(donoIngressoSala) + ' · ' +
        donoIngressoFilme + ' · ' + donoIngressoHorario + ' 🎟️');
    aviso('🎟️ Marcos conferiu seu bilhete da ' + nomeSalaNumero(donoIngressoSala) +
        ' e liberou a catraca');
    mundo.irTile(mundo.dono, 'corredorCinema', 2, 2, '');
    esperarChegar(2, 2, 'corredorCinema', () => {
        definirCancela(true); // catraca automática abre com a animação original
        som('porta');
        andarTilesDono([[3, 2], [4, 2]], () => {
            definirCancela(false);
            passandoCancela = false;
            donoDentroCinema = true;
            orientarParaSala();
        });
    });
    return true;
}
function entrarCorredorCinema() {
    if (passandoCancela) return true;
    passandoCancela = true;
    mundo.irTile(mundo.dono, 'saguao', 6, 4, '');
    esperarChegar(6, 4, 'saguao', () => {
        som('porta');
        andarTilesDono([[6, 3], [6, 2], [6, 1]], () => {
            passandoCancela = false;
            mostrarSala('corredorCinema', { x: 1, y: 2, dir: 2 });
            aviso('🎬 Corredor do cinema: banheiros livres 🚻 · bilhete só para as salas');
            // Sem bilhete ninguem e barrado no corredor: banheiro nao
            // pede bilhete. A catraca so confere quem vai para a sala.
            if (ingressoValido()) setTimeout(() => conferirCatracaEEntrar(), 500);
        });
    });
    return true;
}
function tentarEntrarSalaCinema(salaNumero: number) {
    if (!ingressoValido()) {
        if (!donoDentroCinema) return barrarNaCatraca();
        marcosFala('Sem bilhete não entra em sala nenhuma! 🎟️');
        aviso('🎟️ Sem bilhete: compre na bilheteria escolhendo Salas 1 a 6 ou VIP 1 e 2');
        return false;
    }
    if (!ingressoValido(salaNumero)) {
        const [esperaX, esperaY] = esperaSala(salaNumero);
        if (donoDentroCinema) mundo.irTile(mundo.dono, 'corredorCinema', esperaX, esperaY, '');
        return barrarSalaErrada(salaNumero);
    }
    if (!donoDentroCinema) return conferirCatracaEEntrar();
    return orientarParaSala();
}
function sairSalaParaCorredor() {
    if (passandoCancela) return true;
    const sessao = sessaoDaSala(salaVista);
    if (!sessao) return false;
    passandoCancela = true;
    mundo.irTile(mundo.dono, salaVista, 2, 2, '');
    esperarChegar(2, 2, salaVista, () => {
        andarTilesDono([[1, 2], [0, 2]], () => {
            passandoCancela = false;
            const [frenteX, frenteY] = frentePortaCinema(sessao);
            mostrarSala('corredorCinema',
                { x: frenteX, y: frenteY, dir: 4 });
            rafaelFala('Saiu da ' + nomeSalaCinema(sessao) +
                '? Seu bilhete vale nesta sessão, pode voltar! 🧭');
            aviso(ingressoValido(sessao.numero)
                ? '🚪 Você saiu da ' + nomeSalaCinema(sessao) +
                  '. Pode voltar sem comprar de novo nesta sessão'
                : '🚪 Você voltou para o corredor');
        });
    });
    return true;
}
function entrarBanheiroCinema(banheiroId: string) {
    const banheiro = BANHEIROS_CINEMA.find((b: any) => b.id === banheiroId);
    if (!banheiro || salaVista !== 'corredorCinema') return false;
    // Banheiro e livre: sem bilhete, sem catraca e sem orientador
    // barrando, para dono, convidados e frequentadores. Bilhete
    // continua exigido so para salas de sessao e VIP.
    if (passandoCancela) return true;
    passandoCancela = true;
    const [frenteX, frenteY] = frentePortaCinema(banheiro);
    mundo.irTile(mundo.dono, 'corredorCinema', frenteX, frenteY, '');
    esperarChegar(frenteX, frenteY, 'corredorCinema', () => {
        andarTilesDono(tilesEntrarPortaCinema(banheiro), () => {
            passandoCancela = false;
            mostrarSala(banheiro.id, { x: 1, y: 9, dir: 0 }, true);
            aviso('🚻 ' + banheiro.nome + ' · entrada livre, sem bilhete');
        });
    });
    return true;
}
function sairBanheiroCinema() {
    const banheiro = BANHEIROS_CINEMA.find((b: any) => b.id === salaVista);
    if (!banheiro || passandoCancela) return false;
    passandoCancela = true;
    mundo.irTile(mundo.dono, salaVista, 1, 9, '');
    esperarChegar(1, 9, salaVista, () => {
        andarTilesDono([[1, 10]], () => {
            passandoCancela = false;
            const [frenteX, frenteY] = frentePortaCinema(banheiro);
            mostrarSala('corredorCinema', { x: frenteX, y: frenteY, dir: 4 });
            aviso(ingressoValido()
                ? '🚪 Você voltou para o corredor. Seu bilhete continua valendo nesta sessão'
                : '🚪 Você voltou para o corredor · banheiros livres, bilhete só para as salas');
        });
    });
    return true;
}
function sairCorredorParaSaguao() {
    if (passandoCancela) return true;
    passandoCancela = true;
    const voltar = () => {
        andarTilesDono([[1, 2], [0, 2]], () => {
            passandoCancela = false;
            donoDentroCinema = false;
            mostrarSala('saguao', { x: 6, y: 1, dir: 4 });
            som('porta');
            andarTilesDono([[6, 2], [6, 3], [6, 4]], () => {
                marcosFala('Volte sempre! 🎬');
                aviso(ingressoValido()
                    ? '🚪 Você voltou ao saguão. Seu bilhete da ' +
                      nomeSalaNumero(donoIngressoSala) + ' vale nesta sessão'
                    : '🚪 Você voltou para a bilheteria');
            });
        });
    };
    if (donoDentroCinema) {
        mundo.irTile(mundo.dono, 'corredorCinema', 4, 2, '');
        esperarChegar(4, 2, 'corredorCinema', () => {
            definirCancela(true);
            som('porta');
            andarTilesDono([[3, 2], [2, 2]], () => {
                definirCancela(false);
                voltar();
            });
        });
    } else {
        mundo.irTile(mundo.dono, 'corredorCinema', 1, 2, '');
        esperarChegar(1, 2, 'corredorCinema', voltar);
    }
    return true;
}
function tentarPortaCinema(porta?: any) {
    const alvo = porta || portasCinemaDaVista()[0];
    if (!alvo) return false;
    if (alvo.acao === 'corredor') return entrarCorredorCinema();
    if (alvo.acao === 'catraca') return conferirCatracaEEntrar();
    if (alvo.acao === 'sala') return tentarEntrarSalaCinema(alvo.salaNumero);
    if (alvo.acao === 'banheiro') return entrarBanheiroCinema(alvo.banheiroId);
    if (alvo.acao === 'sairBanheiro') return sairBanheiroCinema();
    if (alvo.acao === 'sairSala') return sairSalaParaCorredor();
    if (alvo.acao === 'saguao') return sairCorredorParaSaguao();
    return false;
}
function portaCinemaNoToque(mx: number, my: number) {
    const portas = portasCinemaDaVista();
    if (!portas.length) return null;
    let melhor: any = null;
    portas.forEach((porta: any) => {
        const p = tileTela(porta.x, porta.y);
        const centro = { x: p.x, y: p.y - 58 };
        const distancia = Math.hypot(centro.x - mx, centro.y - my);
        if (distancia < 82 && (!melhor || distancia < melhor.distancia))
            melhor = { porta, distancia, centro };
    });
    return melhor;
}
/* Tocar num item da vitrine/prateleira ou na estrutura: o dono anda
   até a frente do balcão e a Lara abre a loja para comprar. */
function irComprarLojaDoom() {
    const lara = mundo.npcs.find((n: any) => n.info.def.id === 'vendedora-lembrancas');
    if (!lara) return false;
    fecharPainelNpc();
    if (mundo.dono.sala !== 'saguao') {
        mundo.dono.sala = 'saguao';
        mundo.dono.x = 6; mundo.dono.y = 6; donoNaSala = '';
    }
    mundo.dono.acao = ''; mundo.dono.pose = 'std'; mundo.dono.z = 0;
    destinoDonoTile = { sala: 'saguao', x: LOJA_DOOM.clienteX, y: LOJA_DOOM.clienteY };
    mundo.irTile(mundo.dono, 'saguao', LOJA_DOOM.clienteX, LOJA_DOOM.clienteY, '');
    aviso('🛍️ Indo até a Loja do Filme · Vingadores Doom');
    atualizarOverlay();
    esperarChegar(LOJA_DOOM.clienteX, LOJA_DOOM.clienteY, 'saguao', () => {
        mundo.dono.dir = direcaoPara(lara.x - mundo.dono.x, lara.y - mundo.dono.y);
        falarNpc('vendedora-lembrancas', 'Oi! Balde Doom, copo Thor, combo herói... o que vai levar? 🍿');
        abrirPainelNpc(lara);
    });
    return true;
}
function aoTocar(ev: MouseEvent) {
    if (!container || (suprimirClique && !toqueDireto)) return;
    // toque medido no palco já escalado: certo em pé e deitado
    const r = (palcoEl || container).getBoundingClientRect();
    const mx = (ev.clientX - r.left) / r.width * CANVAS_W;
    const my = (ev.clientY - r.top) / r.height * CANVAS_H;
    let perto: any = null, melhor = 54, pertoNpc: any = null, melhorNpc = 54;
    mundo.agentes.forEach((a: any) => {
        if (a.sala !== salaVista) return;
        const p = posicaoTela(a);
        if (!p) return;
        const d = Math.hypot(p.x - mx, p.y - 60 - my);
        if (d < melhor) { melhor = d; perto = a; }
    });
    mundo.npcs.forEach((n: any) => {
        if (n.sala !== salaVista) return;
        const p = posicaoTela(n);
        if (!p) return;
        const d = Math.hypot(p.x - mx, p.y - 60 - my);
        if (d < melhorNpc) { melhorNpc = d; pertoNpc = n; }
    });
    const [tx, ty] = tileDoToque(mx, my);
    W.__ultimoToque = { tx, ty, editando, ferramenta };
    if (editando) { aoTocarEdicao(tx, ty, mx, my); return; }
    const portaTocada = portaCinemaNoToque(mx, my);
    if (portaTocada && portaTocada.distancia <= melhorNpc + 18) {
        fecharPainelNpc();
        tentarPortaCinema(portaTocada.porta);
        return;
    }
    const defToque = ROOM_BY_ID[salaVista];
    const especial = (defToque.furni || []).find((f: any) =>
        tilesDoMovel(f[6] || 1, f[7] || 1, f[1], f[2], f[3]).some(([x, y]: any) => x === tx && y === ty) && (f[10] || f[11]));
    if (especial && especial[10] && ROOM_BY_ID[especial[10]]) {
        aviso('🌀 Teleporte para ' + ROOM_BY_ID[especial[10]].nome);
        som('guiaConvite');
        mostrarSala(especial[10]);
        return;
    }
    if (especial && especial[11]) { executarWired(especial[11], especial); return; }
    if (pertoNpc && melhorNpc <= melhor) { abrirPainelNpc(pertoNpc); return; }
    if (salaVista === 'saguao' && tx >= LOJA_DOOM.x0 && tx <= LOJA_DOOM.x1 &&
        ty >= LOJA_DOOM.y0 && ty <= LOJA_DOOM.y1) { irComprarLojaDoom(); return; }
    fecharPainelNpc();
    if (perto && W.officeTap) { W.officeTap(perto.info.name, perto); return; }
    // dono anda até o tile tocado
    const def = ROOM_BY_ID[salaVista];
    if (tx >= 0 && ty >= 0 && tx < def.w && ty < def.h) {
        mundo.dono.sala = mundo.dono.sala; // dono troca de ambiente pelos botões
        if (mundo.dono.sala !== salaVista) {
            mundo.dono.sala = salaVista;
            mundo.dono.x = def.porta[0]; mundo.dono.y = def.porta[1];
            donoNaSala = '';
        }
        mundo.dono.acao = ''; mundo.dono.pose = 'std'; mundo.dono.z = 0;
        let destino: any = null;
        for (let raio = 0; raio <= 3 && !destino; raio++)
            for (let dx = -raio; dx <= raio && !destino; dx++)
                for (let dy = -raio; dy <= raio; dy++) {
                    if (Math.max(Math.abs(dx), Math.abs(dy)) !== raio) continue;
                    if (tileLivre(salaVista, tx + dx, ty + dy) &&
                        caminhoTiles(salaVista, [mundo.dono.x, mundo.dono.y], [tx + dx, ty + dy]))
                        destino = [tx + dx, ty + dy];
                }
        if (destino) {
            destinoDonoTile = { sala: salaVista, x: destino[0], y: destino[1] };
            mundo.irTile(mundo.dono, salaVista, destino[0], destino[1], '');
            atualizarOverlay();
        } else aviso('🚧 Não dá para andar até aí — toque num chão livre');
    }
}
// Calibração do toque: cômodo grande é desenhado menor para caber na tela,
// então a escala é medida com dois móveis conhecidos do ambiente (posição
// real no motor). Sem móveis, usa um funcionário; sem ninguém, o centro.
function calibracaoTela(def: any) {
    if (motorPronto && def) {
        const ids = furniPorSala[salaVista] || {};
        const pontos: any[] = [];
        for (const f of def.furni) {
            const id = ids[f[9]];
            if (id == null || (f[4] || 0) > 0) continue;
            try {
                const p = nitro.roomEngine.getRoomObjectScreenLocation(def.num, id, 10, 1);
                if (p) pontos.push({ tx: f[1], ty: f[2], px: p.x, py: p.y });
            } catch (e) { }
            if (pontos.length >= 24) break;
        }
        let melhor: any = null, maior = 0;
        for (let i = 0; i < pontos.length; i++)
            for (let j = i + 1; j < pontos.length; j++) {
                const d = Math.abs(pontos[i].tx - pontos[j].tx) + Math.abs(pontos[i].ty - pontos[j].ty);
                if (d > maior) { maior = d; melhor = [pontos[i], pontos[j]]; }
            }
        if (melhor && maior >= 4) {
            const [a, b] = melhor;
            // tela: px = ox + (tx-ty)*32*s ; py = oy + (tx+ty)*16*s
            const du = (b.tx - b.ty) - (a.tx - a.ty);
            const dv = (b.tx + b.ty) - (a.tx + a.ty);
            let s = 0;
            if (Math.abs(du) >= Math.abs(dv) && du) s = (b.px - a.px) / (du * 32);
            else if (dv) s = (b.py - a.py) / (dv * 16);
            if (s > 0.2 && s < 2.5) {
                return {
                    x: a.px - (a.tx - a.ty) * 32 * s,
                    y: a.py - (a.tx + a.ty) * 16 * s,
                    s,
                };
            }
        }
        if (pontos.length) {
            const a = pontos[0];
            return { x: a.px - (a.tx - a.ty) * 32, y: a.py - (a.tx + a.ty) * 16, s: 1 };
        }
    }
    const a = mundo.agentes.find((x: any) => x.sala === salaVista && avatarNaSala.get(x) === salaVista);
    if (a) {
        const p = posicaoTela(a);
        if (p) return { x: p.x - (a.x - a.y) * 32, y: p.y - (a.x + a.y) * 16, s: 1 };
    }
    return { x: CANVAS_W / 2, y: 150, s: 1 };
}
// Ponto da tela de um tile pela geometria do próprio motor: exato em
// cômodo pequeno e grande, em pé e deitado.
function pontoTelaTile(x: number, y: number) {
    const def = ROOM_BY_ID[salaVista];
    if (motorPronto && def) {
        try {
            const geometry = nitro.roomEngine.getRoomInstanceGeometry(def.num, 1);
            const canvas = nitro.roomEngine.getRoomInstanceRenderingCanvas(def.num, 1);
            if (geometry && canvas) {
                const p = geometry.getScreenPoint(new Vector3d(x, y, 0));
                if (p) return {
                    x: p.x * canvas.scale + canvas.width / 2 + canvas.screenOffsetX,
                    y: p.y * canvas.scale + canvas.height / 2 + canvas.screenOffsetY,
                };
            }
        } catch (e) { }
    }
    const c = calibracaoTela(def);
    return { x: c.x + (x - y) * 32 * c.s, y: c.y + (x + y) * 16 * c.s };
}
function tileTela(x: number, y: number) {
    return pontoTelaTile(x, y);
}
function tileFracional(mx: number, my: number) {
    const o = pontoTelaTile(0, 0), ex = pontoTelaTile(1, 0), ey = pontoTelaTile(0, 1);
    const ax = ex.x - o.x, ay = ex.y - o.y, bx = ey.x - o.x, by = ey.y - o.y;
    const det = ax * by - ay * bx;
    if (!det) return [0, 0];
    const dx = mx - o.x, dy = my - o.y;
    return [(dx * by - dy * bx) / det, (ax * dy - ay * dx) / det];
}
function tileDoToque(mx: number, my: number) {
    const [fx, fy] = tileFracional(mx, my);
    return [Math.round(fx), Math.round(fy)];
}
// Objeto de parede sob o toque (janela, quadro, cartaz...): posição real
// no motor, categoria WALL. Sem isso eles nunca eram selecionáveis.
function paredeNoToque(mx: number, my: number) {
    const def = ROOM_BY_ID[salaVista];
    if (!def || !motorPronto) return null;
    let achado: any = null, melhor = 78;
    paredeEfetiva(def).forEach((w: any) => {
        const id = (paredePorSala[salaVista] || {})[w[7]];
        if (id == null) return;
        try {
            const p = nitro.roomEngine.getRoomObjectScreenLocation(def.num, id, 20, 1);
            if (!p) return;
            const d = Math.hypot(p.x - mx, p.y - my);
            if (d < melhor) { melhor = d; achado = w; }
        } catch (e) { }
    });
    return achado;
}

/* ---------- troca de ambiente ---------- */
function mostrarSala(salaId: string, destino?: any, autorizadoCinema?: boolean) {
    if (!ROOM_BY_ID[salaId]) return salaVista;
    // Cidade única: cômodo privado só abre para dono, criador,
    // convidado do criador ou quem digitar a senha do quarto.
    if (salaId !== salaVista && ROOM_BY_ID[salaId].cidade && !podeEntrarDef(ROOM_BY_ID[salaId]).pode) {
        pedirSenhaCidade(ROOM_BY_ID[salaId]);
        return salaVista;
    }
    // Sala de sessão só pela catraca do corredor, com bilhete daquela
    // sala conferido pelo Marcos e o Rafael levando até a porta.
    // Botão de ambiente e painel de trailers não pulam a fila.
    if (ehSalaCinema(salaId) && salaVista !== salaId && !autorizadoCinema) {
        const sessao = sessaoDaSala(salaId);
        if (salaVista !== 'corredorCinema')
            mostrarSala('corredorCinema', { x: 1, y: 2, dir: 2 });
        tentarEntrarSalaCinema(sessao.numero);
        return salaVista;
    }
    if (ehBanheiroCinema(salaId) && salaVista !== salaId && !autorizadoCinema) {
        if (salaVista !== 'corredorCinema')
            mostrarSala('corredorCinema', { x: 1, y: 2, dir: 2 });
        entrarBanheiroCinema(salaId);
        return salaVista;
    }
    if (!ehSalaCinema(salaId) && salaId !== 'corredorCinema' &&
        !ehBanheiroCinema(salaId))
        donoDentroCinema = false;
    if (ehSalaCinema(salaId))
        donoDentroCinema = true;
    if (salaId !== salaVista) { selUid = null; if (ferramenta === 'mover') ferramenta = null; }
    salaVista = salaId;
    // corredor em L (6 salas + 2 VIPs + banheiros): abre inteiro,
    // sem cortar o final; arrastar e pinça movem/aproximam a vista
    if (salaId === 'corredorCinema') { definirZoom(1); cameraX = 0; cameraY = 0; }
    else if (cameraZoom < 1) definirZoom(1);
    aplicarConfigSala(ROOM_BY_ID[salaId]);
    if (mundo.dono.sala !== salaId || destino) {
        mundo.dono.sala = salaId;
        mundo.dono.x = destino ? destino.x : ROOM_BY_ID[salaId].porta[0];
        mundo.dono.y = destino ? destino.y : ROOM_BY_ID[salaId].porta[1];
        if (destino && destino.dir != null) mundo.dono.dir = destino.dir;
        mundo.dono.caminho = []; mundo.dono.deTile = null; mundo.dono.paraTile = null;
        mundo.dono.pose = 'std'; mundo.dono.z = 0; mundo.dono.acao = '';
        donoNaSala = '';
    }
    try {
        if (typeof sistemaDono !== 'undefined' && sistemaDono) {
            SIS.registrarSalaVisitada(sistemaDono, salaId);
            salvarSistemas();
        }
    } catch (e) { }
    if (motorPronto) {
        const def = ROOM_BY_ID[salaId];
        criarQuarto(def);
        nitro.roomEngine.setActiveRoomId(def.num);
        if (!displays[salaId]) {
            displays[salaId] = nitro.roomEngine.getRoomInstanceDisplay(def.num, 1, CANVAS_W, CANVAS_H, 64);
            nitro.roomEngine.initializeRoomInstanceRenderingCanvas(def.num, 1, CANVAS_W, CANVAS_H);
        }
        const stage = nitro.application.stage;
        Object.values(displays).forEach((d: any) => { if (d && d.parent) d.parent.removeChild(d); });
        if (displays[salaId]) stage.addChild(displays[salaId]);
        mundo.agentes.forEach((a: any) => { removerAvatar(a); garantirAvatar(a); aplicarPose(a); });
        mundo.npcs.forEach((n: any) => { removerAvatar(n); garantirAvatar(n); aplicarPose(n); });
        const npcDaSala = mundo.npcs.find((n: any) => n.sala === salaId);
        if (npcDaSala && Date.now() - (npcDaSala.cumprimentouEm || 0) > 45000) {
            npcDaSala.cumprimentouEm = Date.now();
            mundo.cumprimentarNpc(npcDaSala);
        }
        fecharPainelNpc();
        donoNaSala = ''; boltNaSala = '';
        sincronizarDonoBolt();
    }
    // telão: em cada sala passa o filme daquela sessão, com som;
    // saindo da sala, pausa para não vazar para outro cômodo
    if (ehSalaCinema(salaId)) {
        const estado = trailerPorSala[salaId];
        if (estado) { trailerCategoria = estado.categoria; trailerIndice = estado.indice; }
        posicionarTelao();
        trailerMudo = false; // dentro da sala o filme passa com som
        if (trailerFalhou) { trailerFalhou = false; trailerErrosSeguidos = 0; }
        if (trailerPronto &&
            sessaoCinemaFase !== 'entrando') carregarTrailer(true);
        const filme = filmeDaSala(salaId);
        if (filme) legendaCinema('🎬 ' + nomeSalaCinema(sessaoDaSala(salaId)) +
            ' · ' + filme.titulo);
    } else if (trailerTocando) {
        mandarTelao({ acao: 'pausar' });
        trailerTocando = false;
    }
    if (!ehSalaCinema(salaId) && salaId !== 'saguao' && salaId !== 'corredorCinema') {
        painelTrailersAberto = false;
        if (telaoWrapEl) telaoWrapEl.style.display = 'none';
        if (botaoTrailersEl) botaoTrailersEl.style.display = 'none';
        if (painelTrailersEl) painelTrailersEl.style.display = 'none';
        legendaCinema('');
    }
    if ((salaId === 'saguao' || salaId === 'corredorCinema') && telaoWrapEl)
        telaoWrapEl.style.display = 'none';
    atualizarOverlay();
    desenharPainel();
    desenharPainelTrailers();
    return salaVista;
}

/* ---------- laço principal ---------- */
let ultimoT = 0, rodando = false, acumuladoPets = 0, acumuladoCompraNpc = 0;
let ultimoQuadroReal = 0, errosLaco = 0, rafLaco = 0;
// Um laço só, sempre: agendar de novo com um quadro já marcado é
// ignorado. Sem isso, o vigia abaixo empilhava laços ao voltar de
// segundo plano/atualizar e cada laço extra adiantava os bonecos,
// que ficavam rápidos demais do nada (relato de Crystian 28/12/2026).
function agendarLaco() {
    if (rafLaco || !rodando) return;
    rafLaco = requestAnimationFrame((t) => { rafLaco = 0; laco(t); });
}
function laco(t: number) {
    if (!rodando) return;
    // Agenda o próximo quadro ANTES de tudo: se qualquer erro acontecer
    // num quadro (celular), o movimento nunca morre de vez — era isso
    // que travava todos os bonecos, NPCs e o dono no mesmo lugar,
    // com os botões ainda respondendo (vídeo de Crystian 28/12/2026).
    agendarLaco();
    ultimoQuadroReal = Date.now();
    try { quadroLaco(t); } catch (e) {
        errosLaco++;
        if (errosLaco <= 3) try { console.warn('[mundo] erro num quadro, seguindo', e); } catch (e2) { }
    }
}
// Vigia: se o navegador do aparelho parar de chamar o quadro
// (tela deitada, volta de segundo plano), religa o laço sozinho,
// cancelando o quadro antigo para nunca existirem dois laços.
setInterval(() => {
    if (rodando && ultimoQuadroReal && Date.now() - ultimoQuadroReal > 1200) {
        if (rafLaco) cancelAnimationFrame(rafLaco);
        rafLaco = 0;
        ultimoT = performance.now();
        ultimoQuadroReal = Date.now();
        agendarLaco();
    }
}, 700);
function quadroLaco(t: number) {
    // Tempo real do quadro, com teto de 50ms: celular rápido e lento
    // andam no mesmo ritmo, sem salto para "recuperar" tempo perdido
    // e sem quadro repetido adiantando o movimento.
    const dt = Math.max(0, Math.min(.05, (t - ultimoT) / 1000));
    ultimoT = t;
    if (!dt) return;
    const estados = W.officePresence ? W.officePresence() : [];
    // Celular lento: anda o tempo real em passos de 50ms, sem câmera
    // lenta nem teleporte.
    let restante = dt;
    while (restante > 0.0001) {
        const passo = Math.min(.05, restante);
        mundo.tick(passo, estados);
        restante -= passo;
    }
    acumuladoPets += dt;
    acumuladoCompraNpc += dt;
    if (acumuladoCompraNpc >= 55) {
        acumuladoCompraNpc = 0;
        // frequentador comprando de quem vende no cômodo que ele está
        // vendo: paga e recebe o item no inventário dele.
        const vendedor = mundo.npcs.find((n: any) => n.sala === salaVista && !n.info.def.visitante &&
            (n.info.def.opcoes || []).some((o: any) => o.produto));
        const cliente = mundo.npcs.find((n: any) => n.sala === salaVista && n.info.def.visitante && !n.atendendo);
        if (vendedor && cliente) {
            const produtos = vendedor.info.def.opcoes.filter((o: any) => o.produto);
            const opcao = produtos[Math.floor(Math.random() * produtos.length)];
            npcComprarProduto(cliente.info.def.id, vendedor.info.def.id, opcao.produto);
        }
    }
    if (acumuladoPets >= 30) {
        acumuladoPets = 0;
        try { SIS.tickPets(sistemaDono, .5); salvarSistemas(); } catch (e) { }
    }
    if (sessaoVisita) sessaoVisita.mover({ ambiente: mundo.dono.sala, x: mundo.dono.x, y: mundo.dono.y, dir: mundo.dono.dir });
    mundo.agentes.forEach((a: any) => {
        const r = relogio[a.info.name] = relogio[a.info.name] || { trabalho: 0, descanso: 0, entregas: 0 };
        if (a.modo === 'trabalho') r.trabalho += dt; else r.descanso += dt;
        if (a.sala === salaVista && !a.andando) aplicarPose(a);
    });
    mundo.npcs.forEach((n: any) => {
        if (n.sala === salaVista && !n.paraTile) aplicarPose(n);
    });
    if (salaVista === 'corredorCinema' && !passandoCancela) {
        const naCancela = mundo.agentes.concat(mundo.npcs).some((a: any) =>
            a.sala === 'corredorCinema' && a.x === 3 && a.y === 2);
        if (naCancela !== cancelaAberta) definirCancela(naCancela);
    }
    if (Math.floor(mundo.simT) % 10 === 0) ls.set('officeRelogio', relogio);
    try { sincronizarDonoBolt(); } catch (e) { }
    try { atualizarOverlay(); } catch (e) { }
}

/* ---------- NPCs/bots: conversa e opções da função ---------- */
function abrirPainelNpc(npc: any) {
    if (!npcPainelEl || !npc) return false;
    if (npc.info.def.id === 'bilheteiro' || npc.info.def.id === 'bilheteira')
        return abrirPainelBilheteria(npc);
    if (npc.info.def.garcomVip) {
        if (pedidoGarcomVip && pedidoGarcomVip.fase === 'cardapio')
            return abrirCardapioGarcomVip();
        return chamarGarcomVip();
    }
    if (npc.info.def.id === 'porteiro' && salaVista === 'corredorCinema') {
        // clicou no Marcos: ele confere o bilhete na catraca na hora
        if (!ingressoValido()) { barrarNaCatraca(); return true; }
        aviso('🎟️ Entregando o bilhete ao Marcos na catraca...');
        setTimeout(() => conferirCatracaEEntrar(), 500);
        return true;
    }
    if (npc.info.def.id === 'orientador-cinema' && salaVista === 'corredorCinema') {
        // clicou no Rafael: ele orienta e leva até a sala do bilhete
        if (!ingressoValido()) {
            rafaelFala('Compra o bilhete na bilheteria que eu te levo até a sala! 🧭');
            aviso('🎟️ Sem bilhete: escolha Salas 1 a 6 ou VIP 1 e 2 na bilheteria');
            return true;
        }
        if (!donoDentroCinema) conferirCatracaEEntrar();
        else orientarParaSala();
        return true;
    }
    npcAberto = npc;
    const def = npc.info.def;
    if (def.lojaDoom) {
        // Loja do Filme Vingadores Doom: vitrine verde igual a previa
        // aprovada, itens recortados dela, preco em moedas e compra
        // caindo no inventario pelo caminho normal de produto.
        npcPainelEl.style.maxHeight = '78%';
        npcPainelEl.style.background = 'linear-gradient(180deg,rgba(6,46,32,.97),rgba(4,28,20,.97))';
        npcPainelEl.style.borderTop = '3px solid #2ee66b';
        npcPainelEl.innerHTML =
            '<div style="text-align:center;margin-bottom:6px">' +
            '<div style="font-size:11px;letter-spacing:3px;color:#ffd75e;font-weight:900">★ LOJA DO FILME ★</div>' +
            '<div style="font-size:20px;font-weight:900;color:#fff">VINGADORES <span style="color:#2ee66b">DOOM</span></div>' +
            '<div style="font-size:11.5px;color:#c9f5d8">🎁 ' + escHtml(def.nome) + ' vendendo · itens exclusivos do filme · toca para comprar</div></div>' +
            '<button data-fechar="1" style="' + BTN + ';position:absolute;right:10px;top:8px">✖ Fechar</button>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px">' +
            def.opcoes.filter((o: any) => o.produto).map((o: any) => {
                const i = def.opcoes.indexOf(o);
                return '<button data-opcao="' + i + '" style="background:rgba(8,60,40,.9);border:1px solid #2ee66b;border-radius:12px;padding:5px;color:#fff;cursor:pointer;text-align:center">' +
                    '<img src="mundo/assets/loja-doom/' + o.imagemLoja + '.jpg" alt="" style="width:100%;height:84px;object-fit:contain;background:#062e20;border-radius:8px;display:block">' +
                    '<div style="font-size:11px;font-weight:900;margin-top:4px;line-height:1.2">' + escHtml(o.produto.nome.replace(' (Vingadores Doom)', '')) + '</div>' +
                    '<div style="font-size:11px;color:#ffd75e;font-weight:900">🪙 ' + o.produto.moedas + ' moedas</div></button>';
            }).join('') + '</div>' +
            '<div style="font-size:11px;color:#c9f5d8;text-align:center;margin-top:6px">Pagou, a Lara entrega e o item cai no seu inventário 🎁</div>';
        npcPainelEl.style.display = 'block';
        return true;
    }
    npcPainelEl.style.maxHeight = '32%';
    npcPainelEl.style.background = 'rgba(24,18,6,.94)';
    npcPainelEl.style.borderTop = '2px solid #e7b027';
    npcPainelEl.innerHTML =
        '<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">' +
        '<div style="flex:1;font-size:14px;font-weight:900">' + def.icone + ' ' + escHtml(def.nome) +
        ' <span style="color:#ffe9a8">· ' + escHtml(def.funcao) + '</span></div>' +
        '<button data-fechar="1" style="' + BTN + '">✖ Fechar</button></div>' +
        '<div style="font-size:11.5px;color:#e8dcc0;margin-bottom:7px">' +
        (def.visitante ? 'Curtindo o mundo por aqui. Quer conversar?' : 'Trabalhando aqui. O que quer pedir?') + '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:7px">' +
        def.opcoes.map((o: any, i: number) =>
            '<button data-opcao="' + i + '" style="' + (i === 0 ? BTN_VERDE : BTN) + ';flex:1;white-space:nowrap">' +
            escHtml(o.rotulo) + '</button>').join('') + '</div>';
    npcPainelEl.style.display = 'block';
    return true;
}

/* ---------- Bilheteria: 2 atendentes, filme de hoje e pagamento ----
   Clicar no Enzo ou na Bia abre o painel: filme de hoje, duração,
   valor do ingresso, dublada/legendada, VIP/comum, combo e o
   voucher grátis do dono. Depois de pago, clicar na catraca, na
   porta ou no Marcos confere o bilhete, abre a catraca e o boneco
   anda sozinho até a porta e entra na sala. */
const PRECO_INGRESSO = { comum: 20, vip: 40, combo: 15 };
let bilheteriaEscolha = { audio: 'dublado', tipo: 'comum', combo: false };
function totalBilheteria() {
    const sessao = sessaoNumero(salaCinemaEscolhida);
    const tipo = sessao.vip ? 'vip' : bilheteriaEscolha.tipo;
    return PRECO_INGRESSO[tipo] + (bilheteriaEscolha.combo ? PRECO_INGRESSO.combo : 0);
}
function abrirPainelBilheteria(npc: any) {
    if (!npcPainelEl || !npc) return false;
    npcAberto = npc;
    npcPainelEl.style.maxHeight = '78%';
    npcPainelEl.style.width = 'min(720px,100%)';
    const def = npc.info.def;
    const sessao = sessaoNumero(salaCinemaEscolhida);
    const filme = filmeDaSala(sessao.salaId);
    const cat = categoriaTrailer(trailerPorSala[sessao.salaId].categoria);
    const e = bilheteriaEscolha;
    const sel = (ativo: boolean) => ativo ? BTN_VERDE : BTN;
    const botaoSala = (x: any) => {
        const f = filmeDaSala(x.salaId);
        return '<button data-bilheteria="sala' + x.numero + '" style="' +
            sel(x.numero === salaCinemaEscolhida) +
            ';flex:1 1 30%;white-space:normal;line-height:1.25">' +
            (x.vip ? '👑 ' : '🎬 ') + nomeSalaCinema(x) +
            ' · ' + x.horario + '<br><span style="font-size:11px">' +
            escHtml(f ? f.titulo : '') + '</span></button>';
    };
    const botoesSalas =
        '<div style="flex:1 1 100%;font-size:11px;font-weight:900;color:#ffe9a8">🎬 Salas comuns</div>' +
        SESSOES_CINEMA.filter((x: any) => !x.vip).map(botaoSala).join('') +
        '<div style="flex:1 1 100%;font-size:11px;font-weight:900;color:#ffd75e">👑 Salas VIP · paredes pretas · poltronas maiores · garçom na sala</div>' +
        SESSOES_CINEMA.filter((x: any) => x.vip).map(botaoSala).join('');
    npcPainelEl.innerHTML =
        '<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">' +
        '<div style="flex:1;font-size:14px;font-weight:900">🎟️ Bilheteria · ' + escHtml(def.nome) +
        ' <span style="color:#ffe9a8">6 salas + 2 VIPs ao mesmo tempo</span></div>' +
        '<button data-fechar="1" style="' + BTN + '">✖ Fechar</button></div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:7px">' + botoesSalas + '</div>' +
        '<div style="font-size:13px;color:#fff7e0;margin-bottom:2px">🎬 Bilhete: <b>' +
        nomeSalaCinema(sessao) + ' · ' + escHtml(filme ? filme.titulo : 'Sessão de trailers') +
        '</b> (' + escHtml(cat.nome) + ') · 🕐 ' + sessao.horario + ' · ' +
        (e.audio === 'dublado' ? '🎧 dublada' : '💬 legendada') + '</div>' +
        '<div style="font-size:12px;color:#e8dcc0;margin-bottom:7px">⏱️ Duração: ' +
        duracaoFilme(filme ? filme.titulo : '') +
        ' · 🎟️ Comum: ' + PRECO_INGRESSO.comum + ' moedas · 👑 VIP: ' +
        PRECO_INGRESSO.vip + ' moedas · 🍿 Combo: +' + PRECO_INGRESSO.combo +
        ' moedas · Total: <b>' + totalBilheteria() + ' moedas</b></div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:7px;margin-bottom:7px">' +
        '<button data-bilheteria="dublado" style="' + sel(e.audio === 'dublado') + ';flex:1">🎧 Dublada</button>' +
        '<button data-bilheteria="legendado" style="' + sel(e.audio === 'legendado') + ';flex:1">💬 Legendada</button>' +
        '<button data-bilheteria="comum" style="' + sel(e.tipo === 'comum') + ';flex:1">🎟️ Comum</button>' +
        '<button data-bilheteria="vip" style="' + sel(e.tipo === 'vip') + ';flex:1">👑 VIP</button>' +
        '<button data-bilheteria="combo" style="' + sel(e.combo) + ';flex:1">🍿🥤 Combo ' + (e.combo ? '✔' : '') + '</button></div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:7px">' +
        '<button data-bilheteria="pagar" style="' + BTN_VERDE + ';flex:2">💰 Pagar ' + totalBilheteria() +
        ' moedas · bilhete ' + nomeSalaCinema(sessao) + ' das ' + sessao.horario + '</button>' +
        '<button data-bilheteria="voucher" style="' + BTN + ';flex:2">👑 Sou o dono: voucher VIP + combo grátis · ' +
        nomeSalaCinema(sessao) + '</button></div>';
    npcPainelEl.style.display = 'block';
    return true;
}
function entregarIngressoDono(voucher: boolean) {
    const npc = npcAberto;
    const e = bilheteriaEscolha;
    const sessao = sessaoNumero(salaCinemaEscolhida);
    const filme = filmeDaSala(sessao.salaId);
    donoIngresso = true;
    donoIngressoSessao = sessaoCinemaId;
    donoIngressoSala = sessao.numero;
    donoIngressoFilme = filme ? filme.titulo : 'Cinema';
    donoIngressoHorario = sessao.horario;
    registrarSessaoDonoCinema(false);
    SIS.cinemaEstado(sistemaDono).audio = e.audio;
    if (e.audio === 'dublado') legendaCinema('');
    const tipoIngresso = sessao.vip ? 'vip' : e.tipo;
    SIS.entregarProduto(sistemaDono, { item: 'cine_vipsign',
        nome: (voucher || tipoIngresso === 'vip' ? 'Ingresso VIP' : 'Ingresso') +
            ' · ' + nomeSalaCinema(sessao) + ' · ' + donoIngressoFilme +
            ' · ' + sessao.horario + ' · ' + (e.audio === 'dublado' ? 'dublada' : 'legendada'),
        moedas: voucher ? 0 : PRECO_INGRESSO[tipoIngresso], gratis: voucher });
    if (voucher || e.combo) {
        [['cine_bigcorn', 'Combo: pipoca grande'], ['cine_soda', 'Combo: refrigerante']]
            .forEach(([item, nome]) => SIS.entregarProduto(sistemaDono,
                { item, nome, moedas: voucher ? 0 : PRECO_INGRESSO.combo, gratis: voucher }));
    }
    salvarSistemas();
    if (npc) mundo.interagirNpc(npc, { rotulo: '🎟️ Ingresso', item: 73, itemDono: 73, acao: 'respeito' });
    if (voucher) {
        falarNpc('porteiro', 'O dono chegou! Voucher VIP da ' + nomeSalaCinema(sessao) + ' liberado 👑');
        falarNpc('seguranca-saguao', 'Boa noite, dono! Seja muito bem-vindo 🛡️');
        falarNpc('orientador-cinema', 'Eu levo o dono até a ' + nomeSalaCinema(sessao) + '! 🧭');
        som('aplauso');
    } else som('moeda');
    fecharPainelNpc();
    aviso(voucher
        ? '👑 Voucher VIP + combo grátis · bilhete ' + nomeSalaCinema(sessao) + ' · ' +
          donoIngressoFilme + ' das ' + sessao.horario +
          '! Clique na porta do corredor para passar pela catraca'
        : '🎟️ Bilhete pago (' + totalBilheteria() + ' moedas) · ' + nomeSalaCinema(sessao) +
          ' · ' + donoIngressoFilme + ' das ' + sessao.horario +
          ' · ' + (e.audio === 'dublado' ? 'dublada' : 'legendada') +
          '! Clique na porta do corredor');
    atualizarOverlay();
}
function acaoBilheteria(acao: string) {
    if (/^sala[1-8]$/.test(acao)) {
        salaCinemaEscolhida = Number(acao.slice(4));
        bilheteriaEscolha.tipo = sessaoNumero(salaCinemaEscolhida).vip ? 'vip' : 'comum';
    }
    else if (acao === 'dublado' || acao === 'legendado') bilheteriaEscolha.audio = acao;
    else if (acao === 'comum' || acao === 'vip') {
        // Sala VIP só entra com ingresso VIP escrito Sala VIP 1 ou 2
        bilheteriaEscolha.tipo = sessaoNumero(salaCinemaEscolhida).vip ? 'vip' : acao;
    }
    else if (acao === 'combo') bilheteriaEscolha.combo = !bilheteriaEscolha.combo;
    else if (acao === 'pagar') { entregarIngressoDono(false); return; }
    else if (acao === 'voucher') { entregarIngressoDono(true); return; }
    if (npcAberto) abrirPainelBilheteria(npcAberto);
}
W.officeBilheteria = (acao?: string) => {
    const npc = npcPorId('bilheteiro');
    if (!npc) return false;
    abrirPainelBilheteria(npc);
    if (acao) acaoBilheteria(acao);
    return true;
};

W.officeNpcOpcao = (id: string, idx: number) => {
    const npc = mundo.npcs.find((n: any) => n.info.def.id === id);
    if (!npc) return false;
    abrirPainelNpc(npc);
    return escolherOpcaoNpc(idx || 0);
};
function fecharPainelNpc() {
    npcAberto = null;
    if (npcPainelEl) {
        npcPainelEl.style.display = 'none';
        npcPainelEl.style.maxHeight = '32%';
        npcPainelEl.style.width = 'min(640px,100%)';
    }
}
/* Garçom das salas VIP (Crystian, 28/12/2026): chama pelo botão
   ou tocando nele, ele vem até a poltrona, mostra o cardápio da
   loja/bomboniere, a pessoa pede e compra com ele; ele sai
   andando até a loja da Lara no saguão, pega o item, volta,
   entrega na mão/inventário e cobra as moedas na entrega.
   Combo do dono continua grátis. */
let pedidoGarcomVip: any = null;
function garcomDaSalaVip(salaId: string) {
    const sessao = sessaoDaSala(salaId);
    if (!sessao || !sessao.vip) return null;
    return npcPorId('garcom-vip' + sessao.vipNumero);
}
function tilePertoDoDono(npc: any) {
    let melhor: any = null, menor = Infinity;
    [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
        .forEach(([dx, dy]) => {
            const tx = mundo.dono.x + dx, ty = mundo.dono.y + dy;
            if (!tileLivre(mundo.dono.sala, tx, ty)) return;
            const caminho = npc.sala === mundo.dono.sala
                ? caminhoTiles(mundo.dono.sala, [npc.x, npc.y], [tx, ty]) : [1];
            const dist = caminho ? caminho.length : Infinity;
            if (dist < menor) { menor = dist; melhor = [tx, ty]; }
        });
    return melhor || [mundo.dono.x, mundo.dono.y];
}
function cardapioGarcomVip() {
    const lara = npcPorId('vendedora-lembrancas');
    const produtos = lara ? lara.info.def.opcoes
        .filter((o: any) => o.produto)
        .map((o: any) => ({ ...o.produto, imagemLoja: o.imagemLoja })) : [];
    return [{ item: 'cine_bigcorn', nome: 'Combo do dono', moedas: 0,
        comboDono: true, imagemLoja: 'combo-heroi' }, ...produtos];
}
function chamarGarcomVip() {
    if (!ehSalaVip(salaVista)) {
        aviso('🍽️ O garçom atende dentro da Sala VIP 1 e da Sala VIP 2');
        return false;
    }
    const sessao = sessaoDaSala(salaVista);
    const garcom = garcomDaSalaVip(salaVista);
    if (!garcom) return false;
    if (pedidoGarcomVip && pedidoGarcomVip.fase !== 'entregue') {
        aviso('🍽️ ' + garcom.info.name + ' já está cuidando do seu pedido: ' +
            (pedidoGarcomVip.produto ? pedidoGarcomVip.produto.nome : 'vindo até você'));
        return true;
    }
    pedidoGarcomVip = { fase: 'vindo', garcomId: garcom.info.def.id,
        salaId: salaVista, produto: null };
    if (W.officeBalaoDono) W.officeBalaoDono('🍽️ Garçom, por favor!');
    garcom.atendendo = { garcomVip: true };
    garcom.atendimento = 999;
    garcom.parceiroSocial = null;
    garcom.postoSessao = null;
    garcom.espera = 999;
    garcom.texto = 'já vou até sua poltrona! 🍽️';
    garcom.acao = 'aceno'; garcom.acaoAte = mundo.simT + 4;
    const [tx, ty] = tilePertoDoDono(garcom);
    mundo.irDestino(garcom, mundo.dono.sala, tx, ty, 'std',
        direcaoPara(mundo.dono.x - tx, mundo.dono.y - ty), 0,
        'boa sessão na ' + nomeSalaCinema(sessao) + '! Quer ver o cardápio? 🍽️',
        () => {
            if (!pedidoGarcomVip || pedidoGarcomVip.fase !== 'vindo') return;
            if (garcom.sala !== mundo.dono.sala) { pedidoGarcomVip = null; chamarGarcomVip(); return; }
            garcom.dir = direcaoPara(mundo.dono.x - garcom.x, mundo.dono.y - garcom.y);
            garcom.item = 80;
            pedidoGarcomVip.fase = 'cardapio';
            abrirCardapioGarcomVip();
        });
    garcom.itemDestino = 80;
    aviso('🍽️ Você chamou ' + garcom.info.name + ', garçom da ' +
        nomeSalaCinema(sessao) + '. Ele vem até sua poltrona');
    atualizarOverlay();
    return true;
}
function abrirCardapioGarcomVip() {
    if (!npcPainelEl || !pedidoGarcomVip) return false;
    const garcom = npcPorId(pedidoGarcomVip.garcomId);
    const sessao = sessaoDaSala(pedidoGarcomVip.salaId);
    if (!garcom || !sessao) return false;
    npcAberto = garcom;
    npcPainelEl.style.maxHeight = '78%';
    npcPainelEl.style.width = 'min(720px,100%)';
    npcPainelEl.style.background = 'linear-gradient(180deg,rgba(24,18,4,.98),rgba(8,6,2,.98))';
    npcPainelEl.style.borderTop = '3px solid #e7b027';
    npcPainelEl.innerHTML =
        '<div style="text-align:center;margin-bottom:6px">' +
        '<div style="font-size:11px;letter-spacing:3px;color:#ffd75e;font-weight:900">👑 ' +
        escHtml(nomeSalaCinema(sessao)) + ' 👑</div>' +
        '<div style="font-size:19px;font-weight:1000;color:#fff">🍽️ Cardápio do garçom</div>' +
        '<div style="font-size:11.5px;color:#ffe9a8">' + escHtml(garcom.info.name) +
        ' busca na loja lá fora e traz até sua poltrona · paga na entrega</div></div>' +
        '<button data-fechar="1" style="' + BTN + ';position:absolute;right:10px;top:8px">✖ Fechar</button>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px">' +
        cardapioGarcomVip().map((produto: any, i: number) =>
            '<button data-garcom="' + i + '" style="background:rgba(42,32,6,.95);border:1px solid #e7b027;border-radius:12px;padding:5px;color:#fff;cursor:pointer;text-align:center">' +
            '<img src="mundo/assets/loja-doom/' + produto.imagemLoja + '.jpg" alt="" style="width:100%;height:76px;object-fit:contain;background:#171100;border-radius:8px;display:block">' +
            '<div style="font-size:11px;font-weight:900;margin-top:4px;line-height:1.2">' +
            escHtml(produto.nome.replace(' (Vingadores Doom)', '')) + '</div>' +
            '<div style="font-size:11px;color:#ffd75e;font-weight:900">' +
            (produto.comboDono ? '👑 grátis para o dono' : '🪙 ' + produto.moedas + ' moedas') +
            '</div></button>').join('') + '</div>';
    npcPainelEl.style.display = 'block';
    return true;
}
function pedirGarcomVip(idx: number) {
    if (!pedidoGarcomVip || pedidoGarcomVip.fase !== 'cardapio') return false;
    const produto = cardapioGarcomVip()[idx];
    const garcom = npcPorId(pedidoGarcomVip.garcomId);
    const sessao = sessaoDaSala(pedidoGarcomVip.salaId);
    if (!produto || !garcom || !sessao) return false;
    fecharPainelNpc();
    pedidoGarcomVip.fase = 'buscando';
    pedidoGarcomVip.produto = produto;
    if (W.officeBalaoDono)
        W.officeBalaoDono('🍽️ Quero: ' + produto.nome.replace(' (Vingadores Doom)', ''));
    garcom.texto = 'anotado! Vou buscar na loja lá fora 🍽️';
    garcom.item = 80; garcom.itemDestino = 80;
    garcom.acao = 'aceno'; garcom.acaoAte = mundo.simT + 4;
    aviso('🍽️ Pedido feito com ' + garcom.info.name + ': ' + produto.nome +
        (produto.comboDono ? ' · grátis para o dono 👑' : ' · 🪙 ' + produto.moedas + ' moedas na entrega') +
        '. Ele saiu andando até a loja da Lara no saguão');
    // caminho real: VIP -> corredor -> catraca -> saguão -> Lara
    mundo.irDestino(garcom, 'saguao', 13, 4, 'std', 2, 0,
        'Lara, um pedido da ' + nomeSalaCinema(sessao) + ': ' +
        produto.nome.replace(' (Vingadores Doom)', '') + ' 🍽️', () => {
            if (!pedidoGarcomVip || pedidoGarcomVip.fase !== 'buscando') return;
            pedidoGarcomVip.fase = 'pegando';
            const lara = npcPorId('vendedora-lembrancas');
            if (lara) {
                lara.texto = 'aqui está o pedido da ' + nomeSalaCinema(sessao) + '! 🎁';
                lara.acao = 'aceno'; lara.acaoAte = mundo.simT + 4;
            }
            garcom.texto = 'peguei na loja! Voltando para a ' + nomeSalaCinema(sessao) + ' 🍿';
            garcom.item = 73; garcom.itemDestino = 73;
            som('loja');
            setTimeout(() => voltarGarcomVip(), 1800);
        });
    atualizarOverlay();
    return true;
}
function voltarGarcomVip() {
    if (!pedidoGarcomVip) return false;
    const garcom = npcPorId(pedidoGarcomVip.garcomId);
    const produto = pedidoGarcomVip.produto;
    if (!garcom || !produto) return false;
    pedidoGarcomVip.fase = 'voltando';
    const [tx, ty] = tilePertoDoDono(garcom);
    mundo.irDestino(garcom, mundo.dono.sala, tx, ty, 'std',
        direcaoPara(mundo.dono.x - tx, mundo.dono.y - ty), 0,
        'seu pedido chegou: ' + produto.nome.replace(' (Vingadores Doom)', '') + '! 🍽️',
        () => entregarPedidoGarcomVip());
    garcom.itemDestino = 73;
    return true;
}
function entregarPedidoGarcomVip() {
    if (!pedidoGarcomVip || pedidoGarcomVip.fase !== 'voltando') return false;
    const garcom = npcPorId(pedidoGarcomVip.garcomId);
    const produto = pedidoGarcomVip.produto;
    if (!garcom || !produto) return false;
    if (garcom.sala !== mundo.dono.sala ||
        Math.hypot(garcom.x - mundo.dono.x, garcom.y - mundo.dono.y) > 2.5)
        return voltarGarcomVip();
    pedidoGarcomVip.fase = 'entregue';
    garcom.dir = direcaoPara(mundo.dono.x - garcom.x, mundo.dono.y - garcom.y);
    garcom.item = 73;
    let resultado: any;
    if (produto.comboDono) {
        SIS.entregarProduto(sistemaDono,
            { item: 'cine_bigcorn', nome: 'Combo do dono: pipoca grande', moedas: 0, gratis: true });
        resultado = SIS.entregarProduto(sistemaDono,
            { item: 'cine_soda', nome: 'Combo do dono: refrigerante', moedas: 0, gratis: true });
    } else {
        resultado = SIS.entregarProduto(sistemaDono, produto);
    }
    if (resultado && resultado.ok) {
        salvarSistemas();
        mundo.dono.item = 73;
        mundo.dono.itemAte = Date.now() + 12000;
        garcom.texto = produto.comboDono
            ? 'combo do dono entregue, por conta da casa! 👑'
            : 'entregue! Foram 🪙 ' + produto.moedas + ' moedas 🍽️';
        som('loja');
        aviso('🍽️ ' + garcom.info.name + ' voltou da loja e entregou: ' +
            produto.nome + ' foi para sua mão e inventário' +
            (produto.comboDono ? ' · grátis para o dono 👑'
                               : ' · cobrado 🪙 ' + produto.moedas + ' moedas'));
    } else {
        garcom.texto = 'não consegui entregar o pedido 😕';
        aviso('🪙 Não deu para entregar: ' + ((resultado && resultado.erro) || 'erro'));
    }
    atualizarOverlay();
    setTimeout(() => {
        if (!pedidoGarcomVip || pedidoGarcomVip.fase !== 'entregue') return;
        const sessao = sessaoDaSala(pedidoGarcomVip.salaId);
        pedidoGarcomVip = null;
        garcom.atendendo = null;
        garcom.espera = 3;
        if (sessao) mundo.irDestino(garcom, sessao.salaId, 9, 13, 'std', 0, 0,
            'garçom da ' + nomeSalaCinema(sessao) + ', é só chamar! 🍽️');
    }, 4500);
    return true;
}
W.officeGarcomVip = (idx?: number) => {
    if (idx == null) return chamarGarcomVip();
    return pedirGarcomVip(idx);
};
W.officeEstadoGarcomVip = () => {
    const garcom = pedidoGarcomVip ? npcPorId(pedidoGarcomVip.garcomId)
        : garcomDaSalaVip(salaVista);
    return {
        fase: pedidoGarcomVip ? pedidoGarcomVip.fase : 'livre',
        produto: pedidoGarcomVip && pedidoGarcomVip.produto
            ? pedidoGarcomVip.produto.nome : '',
        garcom: garcom ? { id: garcom.info.def.id, nome: garcom.info.name,
            sala: garcom.sala, x: garcom.x, y: garcom.y,
            texto: garcom.texto || '', item: garcom.item || 0 } : null,
        dono: { sala: mundo.dono.sala, x: mundo.dono.x, y: mundo.dono.y },
        salaVista,
    };
};
function escolherOpcaoNpc(idx: number) {
    const npc = npcAberto;
    if (!npc) return false;
    const opcao = npc.info.def.opcoes[idx];
    if (!opcao) return false;
    fecharPainelNpc();
    if (W.officeBalaoDono) W.officeBalaoDono(opcao.rotulo);
    // Marcos confere bilhetes na catraca do corredor; Rafael orienta
    // e leva andando até a porta da sala escrita no bilhete.
    if (npc.info.def.id === 'porteiro' && idx === 0) {
        if (!ingressoValido()) { barrarNaCatraca(); return true; }
        setTimeout(() => conferirCatracaEEntrar(), 500);
        aviso('🎟️ Entregando o bilhete ao Marcos na catraca...');
        atualizarOverlay();
        return true;
    }
    if (npc.info.def.id === 'orientador-cinema' && idx === 0) {
        if (!ingressoValido()) {
            rafaelFala('Compra o bilhete na bilheteria que eu te levo até a sala! 🧭');
            aviso('🎟️ Sem bilhete: escolha Salas 1 a 6 ou VIP 1 e 2 na bilheteria');
            return true;
        }
        if (!donoDentroCinema) conferirCatracaEEntrar();
        else orientarParaSala();
        return true;
    }
    mundo.interagirNpc(npc, opcao);
    if ((npc.info.def.id === 'bilheteiro' || npc.info.def.id === 'bilheteira') && idx === 0) {
        const sessao = sessaoNumero(salaCinemaEscolhida);
        const filme = filmeDaSala(sessao.salaId);
        donoIngresso = true;
        donoIngressoSessao = sessaoCinemaId; // vale entrar e sair nesta sessão
        donoIngressoSala = sessao.numero;
        donoIngressoFilme = filme ? filme.titulo : 'Cinema';
        donoIngressoHorario = sessao.horario;
        registrarSessaoDonoCinema(false);
        som('moeda');
        setTimeout(() => aviso('🎟️ Bilhete da ' + nomeSalaCinema(sessao) + ' · ' +
            donoIngressoFilme + ' das ' + sessao.horario +
            '! Passe pela catraca com o Marcos'), 2600);
    }
    // Voucher VIP do dono: sem comprar, tratado como muito especial,
    // entrada VIP e combo grátis entregue no inventário.
    if (opcao.voucherDono) {
        const sessao = sessaoNumero(salaCinemaEscolhida);
        const filme = filmeDaSala(sessao.salaId);
        donoIngresso = true;
        donoIngressoSessao = sessaoCinemaId;
        donoIngressoSala = sessao.numero;
        donoIngressoFilme = filme ? filme.titulo : 'Cinema';
        donoIngressoHorario = sessao.horario;
        registrarSessaoDonoCinema(false);
        [['cine_bigcorn', 'Combo do dono: pipoca grande'], ['cine_soda', 'Combo do dono: refrigerante'],
         ['cine_vipsign', 'Voucher VIP do dono']].forEach(([item, nome]) =>
            SIS.entregarProduto(sistemaDono, { item, nome, moedas: 0, gratis: true }));
        salvarSistemas();
        falarNpc('porteiro', 'O dono chegou! Voucher VIP liberado na catraca 👑');
        falarNpc('seguranca-saguao', 'Boa noite, dono! Seja muito bem-vindo 🛡️');
        som('aplauso');
        setTimeout(() => aviso('👑 Voucher VIP + combo grátis · bilhete ' + nomeSalaNumero(donoIngressoSala) + ' · ' + donoIngressoFilme + '. Entrada VIP liberada!'), 1800);
    }
    if (opcao.audioCinema) {
        SIS.cinemaEstado(sistemaDono).audio = opcao.audioCinema;
        salvarSistemas();
        if (opcao.audioCinema === 'dublado') legendaCinema('');
        setTimeout(() => aviso(opcao.audioCinema === 'dublado'
            ? '🎧 Sessão dublada escolhida na bilheteria' : '💬 Sessão legendada escolhida na bilheteria'), 1500);
    }
    if (opcao.clubeCinema) {
        const c = SIS.cinemaEstado(sistemaDono);
        setTimeout(() => aviso('🎟️ Clube do cinema: ' + c.carimbos + '/5 carimbos' +
            (c.gratis ? ' · ' + c.gratis + ' sessão grátis guardada!' : ' · a cada 5 sessões, uma grátis')), 1500);
    }
    // Loja real em todos os meios de venda: pagou, o NPC entrega e o
    // produto cai no inventário do dono para levar para o quarto.
    if (opcao.produto) {
        const produto = opcao.produto;
        setTimeout(() => {
            const r = SIS.entregarProduto(sistemaDono, produto);
            if (r.ok) {
                salvarSistemas();
                som('loja');
                aviso(npc.info.def.lojaDoom
                    ? '✅ Compra entregue! ' + r.nome + ' foi para seu inventário (×' + r.qtd + ')'
                    : '🎁 ' + npc.info.name + ' entregou: ' + r.nome + ' foi para seu inventário (×' + r.qtd + ')');
                if (npc.info.def.id === 'heroi-cinema' || npc.info.def.id === 'heroina-cinema') {
                    SIS.cinemaEstado(sistemaDono).fotosHeroi++;
                    salvarSistemas(); som('camera');
                }
            } else aviso('🪙 Não deu para comprar: ' + r.erro);
            atualizarOverlay();
        }, 2200);
    }
    if (opcao.itemDono) {
        mundo.dono.item = opcao.itemDono;
        mundo.dono.itemAte = Date.now() + 10000;
    }
    som(/comprar|pagar|depositar|ingresso|fichas/i.test(opcao.rotulo) ? 'moeda' : 'mensagem');
    aviso(npc.info.icone + ' ' + npc.info.name + ' (' + npc.info.funcao + ')' +
        (npc.info.def.visitante ? ' vem conversar com você!' : ' vem te atender!'));
    atualizarOverlay();
    return true;
}

/* ---------- modo de edição: painel e operações ---------- */
const EMOJI_GRUPO: Record<string, string> = {
    'Mesas e armários': '🗄️', 'Cadeiras e sofás': '🛋️', 'Camas': '🛏️', 'Plantas': '🌿',
    'Luminárias': '💡', 'Eletrônicos': '📺', 'Cozinha': '🍳', 'Banheiro': '🚿',
    'Cinema': '🎬', 'Enfeites e lazer': '🎈', 'Piscina e praia': '🏖️', 'Academia': '🏋️',
    'Loja e recepção': '🛍️', 'Restaurante e cafeteria': '🍽️', 'Festa e balada': '🪩',
    'Jardim e parque': '🌳', 'Biblioteca': '📚', 'Escritório': '💼',
    'Casa e quartos': '🏠', 'Escola': '🎒', 'Hospital': '🏥',
};
function escHtml(s: any) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, (c: string) =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as any)[c]);
}
function aviso(msg: string) {
    W.__ultimoAviso = msg;
    if (!avisoEl) return;
    avisoEl.textContent = msg;
    avisoEl.style.display = 'block';
    clearTimeout(avisoTimer);
    avisoEl.style.opacity = '1';
    avisoTimer = setTimeout(() => { if (avisoEl) { avisoEl.style.opacity = '0'; setTimeout(() => { if (avisoEl) avisoEl.style.display = 'none'; }, 260); } }, Math.min(3000, 1600 + msg.length * 28));
}
function rotuloDe(nome: string) {
    const it = ITEM_POR_NOME[nome];
    return it ? it[1] : nome;
}
const BTN = 'background:#16281c;color:#f2f7ec;border:1px solid #33513c;border-radius:10px;padding:8px 6px;font-size:12.5px;font-weight:700;min-height:40px;cursor:pointer';
const BTN_VERDE = 'background:#a6f750;color:#12240f;border:0;border-radius:10px;padding:8px 6px;font-size:12.5px;font-weight:900;min-height:40px;cursor:pointer';
function desenharPainel() {
    if (!painelEl) return;
    if (botaoTelaEl) botaoTelaEl.style.display = editando ? 'none' : 'block';
    const zoomEl = document.getElementById('zoomMundo');
    if (zoomEl) { zoomEl.style.display = 'flex'; zoomEl.style.bottom = editando ? '32%' : '8px'; }
    if (botaoMoverEl) botaoMoverEl.textContent = editando ? '✔️ Terminar' : '🛠️ Mover objetos';
    if (dicaEl) {
        // dica curta e temporária: aparece ao entrar/editar e some
        // sozinha para não tapar o cômodo enquanto joga
        dicaEl.style.bottom = editando ? '32%' : '8px';
        dicaEl.textContent = editando
            ? '🛠️ Arraste o objeto · borda move a tela'
            : '👆 Toque no chão para andar';
        dicaEl.style.display = 'block';
        dicaEl.style.opacity = '1';
        clearTimeout(dicaTimer);
        dicaTimer = setTimeout(() => {
            if (dicaEl) { dicaEl.style.opacity = '0'; setTimeout(() => { if (dicaEl) dicaEl.style.display = 'none'; }, 320); }
        }, 3800);
    }
    if (!editando) { painelEl.style.display = 'none'; return; }
    painelEl.style.display = 'block';
    const def = ROOM_BY_ID[salaVista];
    let h = '';
    if (ferramenta === 'colocar' || ferramenta === 'mover') {
        const oque = ferramenta === 'colocar'
            ? (itemParedeNaMao
                ? 'Toque na parede do fundo onde quer colocar: <b>' + escHtml(rotuloParede(itemParedeNaMao)) + '</b>'
                : 'Toque no chão onde quer colocar: <b>' + escHtml(rotuloDe(itemNaMao || '')) + '</b>' +
                  (alturaNaMao ? ' (altura ' + alturaNaMao.toFixed(2) + ')' : ''))
            : (paredeSelecionado() ? 'Toque na parede, no novo lugar do objeto' : 'Toque no chão, no novo lugar do móvel');
        h = '<div style="display:flex;align-items:center;gap:8px">' +
            '<div style="flex:1;font-size:14px">🛠️ ' + oque + '</div>' +
            '<button data-acao="cancelarFerramenta" style="' + BTN + '">Cancelar</button>' +
            '<button data-acao="pronto" style="' + BTN_VERDE + '">✔️ Pronto</button></div>';
        painelEl.innerHTML = h;
        return;
    }
    if (['novoComodo','renomear','excluir','config','planta'].includes(modoPainel)) {
        if (modoPainel === 'excluir') {
            h = '<div style="font-size:13.5px;font-weight:900;margin-bottom:6px">Excluir o cômodo “' + escHtml(def.nome) + '”?</div>' +
                '<div style="font-size:13px;color:#c8dcbc;margin-bottom:10px">Os móveis que você colocou nele também somem. Dá para desfazer logo depois, se arrependeu.</div>' +
                '<div style="display:flex;gap:8px"><button data-acao="cancelarForm" style="' + BTN + ';flex:1">Não, voltar</button>' +
                '<button data-acao="confirmarExcluir" style="background:#e5484d;color:#fff;border:0;border-radius:12px;padding:10px 8px;font-size:13px;font-weight:900;min-height:44px;flex:1;cursor:pointer">🗑️ Excluir mesmo</button></div>';
        } else if (modoPainel === 'renomear') {
            h = '<div style="font-size:13.5px;font-weight:900;margin-bottom:8px">✏️ Renomear cômodo</div>' +
                '<input id="edNome" value="' + escHtml(def.nome) + '" maxlength="28" style="width:100%;box-sizing:border-box;background:#0d1a10;color:#fff;border:1px solid #33513c;border-radius:12px;padding:12px;font-size:15px;margin-bottom:10px">' +
                '<div style="display:flex;gap:8px"><button data-acao="cancelarForm" style="' + BTN + ';flex:1">Voltar</button>' +
                '<button data-acao="salvarNome" style="' + BTN_VERDE + ';flex:1">Salvar nome</button></div>';
        } else if (modoPainel === 'config') {
            const cfg = configSala(def.id);
            const opcoesCfg = (lista: any[], sel: string) => lista.map((o: any) =>
                '<option value="' + o[0] + '"' + (o[0] === sel ? ' selected' : '') + '>' + o[1] + '</option>').join('');
            const selCssCfg = 'width:100%;box-sizing:border-box;background:#0d1a10;color:#fff;border:1px solid #33513c;border-radius:12px;padding:11px;font-size:14px;margin:4px 0 8px';
            const inpCfg = 'width:100%;box-sizing:border-box;background:#0d1a10;color:#fff;border:1px solid #33513c;border-radius:12px;padding:11px;font-size:14px;margin:4px 0 8px';
            h = '<div style="font-size:13.5px;font-weight:900;margin-bottom:6px">⚙️ Configurar ambiente</div>' +
                '<label>Nome</label><input id="cfgNome" value="' + escHtml(cfg.nome || def.nome) + '" maxlength="40" style="' + inpCfg + '">' +
                '<label>Descrição</label><input id="cfgDescricao" value="' + escHtml(cfg.descricao || def.descricao || '') + '" maxlength="160" style="' + inpCfg + '">' +
                '<div style="display:flex;gap:8px"><div style="flex:1"><label>Lotação</label><input id="cfgLotacao" type="number" min="1" max="100" value="' + (cfg.lotacao || def.lotacao || 25) + '" style="' + inpCfg + '"></div>' +
                '<div style="flex:1"><label>Piso</label><select id="cfgPiso" style="' + selCssCfg + '">' + opcoesCfg(PISOS, cfg.piso || def.piso) + '</select></div>' +
                '<div style="flex:1"><label>Parede</label><select id="cfgParede" style="' + selCssCfg + '">' + opcoesCfg(PAREDES, cfg.parede || def.parede) + '</select></div></div>' +
                (def.cidade
                    ? '<label>Quem pode entrar neste cômodo da cidade</label><select id="cfgPublico" style="' + selCssCfg + '">' +
                      '<option value="publico"' + (def.publico ? ' selected' : '') + '>🏙️ Público — qualquer pessoa da cidade entra</option>' +
                      '<option value="privado"' + (!def.publico ? ' selected' : '') + '>🔒 Privado — só convidado meu ou quem tiver a senha</option></select>' +
                      '<label>Senha do quarto (vazio mantém a atual' + (def.senhaHash ? '; já tem senha 🔒' : '; ainda sem senha') + ')</label><input id="cfgSenha" type="password" placeholder="Nova senha do quarto" style="' + inpCfg + '">' +
                      '<label style="display:flex;gap:8px;align-items:center;font-size:13px"><input id="cfgSemSenha" type="checkbox" style="width:auto"> Tirar a senha do quarto</label>' +
                      '<label>Convidados deste quarto (nomes separados por vírgula; eles entram sem senha)</label><input id="cfgConvidados" value="' + escHtml((def.convidadosCidade || []).map((g: any) => g.nome).join(', ')) + '" placeholder="Ex.: Vini, Maria" style="' + inpCfg + '">'
                    : '<label>Senha local do ambiente (vazio mantém a atual; visitante sem senha não entra)</label><input id="cfgSenha" type="password" placeholder="Nova senha local" style="' + inpCfg + '">') +
                '<label>Quem tem direitos (nomes separados por vírgula)</label><input id="cfgDireitos" value="' + escHtml((cfg.direitos || []).join(', ')) + '" style="' + inpCfg + '">' +
                '<div style="display:flex;gap:8px"><button data-acao="cancelarForm" style="' + BTN + ';flex:1">Voltar</button>' +
                '<button data-acao="salvarConfig" style="' + BTN_VERDE + ';flex:1">Salvar configuração</button></div>';
        } else if (modoPainel === 'planta') {
            h = '<div style="font-size:13.5px;font-weight:900;margin-bottom:6px">🗺️ Importar planta HabboShare/XYZ</div>' +
                '<div style="font-size:12.5px;color:#c8dcbc;margin-bottom:8px">Cole a planta em texto: linhas do mapa com x e números, móveis como “nome x y direção altura” e a linha de crédito. Só entram móveis que já estão no aparelho.</div>' +
                '<input id="plantaNome" placeholder="Nome do cômodo importado" maxlength="28" style="width:100%;box-sizing:border-box;background:#0d1a10;color:#fff;border:1px solid #33513c;border-radius:12px;padding:11px;font-size:14px;margin-bottom:8px">' +
                '<textarea id="plantaTexto" rows="5" placeholder="Cole a planta aqui" style="width:100%;box-sizing:border-box;background:#0d1a10;color:#fff;border:1px solid #33513c;border-radius:12px;padding:11px;font-size:13px;margin-bottom:8px"></textarea>' +
                '<div style="display:flex;gap:8px"><button data-acao="cancelarForm" style="' + BTN + ';flex:1">Voltar</button>' +
                '<button data-acao="importarPlanta" style="' + BTN_VERDE + ';flex:1">Importar planta</button></div>';
        } else {
            const opcoes = (lista: any[], sel: string) => lista.map((o: any) =>
                '<option value="' + o[0] + '"' + (o[0] === sel ? ' selected' : '') + '>' + o[1] + '</option>').join('');
            const selCss = 'width:100%;box-sizing:border-box;background:#0d1a10;color:#fff;border:1px solid #33513c;border-radius:12px;padding:11px;font-size:14px;margin:4px 0 10px';
            h = '<div style="font-size:13.5px;font-weight:900;margin-bottom:8px">➕ Novo cômodo na cidade</div>' +
                '<div style="font-size:12.5px;color:#c8dcbc;margin-bottom:8px">A cidade é uma só: todo mundo vê seu cômodo nela. Você escolhe se ele fica público ou privado.</div>' +
                '<label style="font-size:12.5px;color:#c8dcbc">Nome do cômodo</label>' +
                '<input id="edNome" placeholder="Ex.: Sala de jogos" maxlength="28" style="width:100%;box-sizing:border-box;background:#0d1a10;color:#fff;border:1px solid #33513c;border-radius:12px;padding:12px;font-size:15px;margin:4px 0 10px">' +
                '<div style="display:flex;gap:8px"><div style="flex:1"><label style="font-size:12.5px;color:#c8dcbc">Tamanho</label>' +
                '<select id="edTamanho" style="' + selCss + '">' + opcoes(TAMANHOS, 'medio') + '</select></div>' +
                '<div style="flex:1"><label style="font-size:12.5px;color:#c8dcbc">Piso</label>' +
                '<select id="edPiso" style="' + selCss + '">' + opcoes(PISOS, '111') + '</select></div>' +
                '<div style="flex:1"><label style="font-size:12.5px;color:#c8dcbc">Parede</label>' +
                '<select id="edParede" style="' + selCss + '">' + opcoes(PAREDES, '201') + '</select></div></div>' +
                '<label style="font-size:12.5px;color:#c8dcbc">Quem pode entrar</label>' +
                '<select id="edPublico" style="' + selCss + '">' +
                '<option value="publico">🏙️ Público — qualquer pessoa da cidade entra</option>' +
                '<option value="privado">🔒 Privado — só convidado meu ou quem tiver a senha</option></select>' +
                '<label style="font-size:12.5px;color:#c8dcbc">Senha do quarto (só se for privado; pode deixar vazio)</label>' +
                '<input id="edSenha" type="password" placeholder="Senha do quarto" style="width:100%;box-sizing:border-box;background:#0d1a10;color:#fff;border:1px solid #33513c;border-radius:12px;padding:12px;font-size:15px;margin:4px 0 10px">' +
                '<label style="font-size:12.5px;color:#c8dcbc">Convidados (nomes separados por vírgula; entram sem senha)</label>' +
                '<input id="edConvidados" placeholder="Ex.: Vini, Maria" style="width:100%;box-sizing:border-box;background:#0d1a10;color:#fff;border:1px solid #33513c;border-radius:12px;padding:12px;font-size:15px;margin:4px 0 10px">' +
                '<div style="display:flex;gap:8px"><button data-acao="cancelarForm" style="' + BTN + ';flex:1">Voltar</button>' +
                '<button data-acao="criar" style="' + BTN_VERDE + ';flex:1">➕ Criar na cidade</button></div>';
        }
        painelEl.innerHTML = h;
        return;
    }
    const sel = selUid ? def.furni.find((f: any) => f[9] === selUid) : null;
    const selParede = !sel ? paredeSelecionado() : null;
    h += '<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">' +
        '<div style="flex:1;font-size:13px;font-weight:900">🛠️ Editando: ' + escHtml(def.nome) + '</div>' +
        '<button data-acao="pronto" style="' + BTN_VERDE + '">✔️ Pronto</button></div>';
    if (selParede) {
        h += '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;background:#16281c;border:1px solid #a6f750;border-radius:14px;padding:7px;margin-bottom:8px">' +
            '<div style="flex:1;font-size:13.5px;font-weight:800;padding-left:4px">🖼️ ' + escHtml(rotuloParede(selParede[0])) + ' (parede)</div>' +
            '<button data-acao="girar" style="' + BTN + '">🔄 Virar de parede</button>' +
            '<button data-acao="mover" style="' + BTN + '">✋ Mover</button>' +
            '<button data-acao="alturaMenos" style="' + BTN + '">⬇️ Altura</button>' +
            '<button data-acao="alturaMais" style="' + BTN + '">⬆️ Altura ' + Number(selParede[5] || 1.5).toFixed(2) + '</button>' +
            '<button data-acao="guardar" style="' + BTN + '">📦 Guardar</button></div>';
    }
    if (sel) {
        h += '<div style="display:flex;align-items:center;gap:6px;background:#16281c;border:1px solid #a6f750;border-radius:14px;padding:7px;margin-bottom:8px">' +
            '<div style="flex:1;font-size:13.5px;font-weight:800;padding-left:4px">' + escHtml(rotuloDe(sel[0])) + '</div>' +
            '<button data-acao="girar" style="' + BTN + '">🔄 Girar</button>' +
            '<button data-acao="mover" style="' + BTN + '">✋ Mover</button>' +
            '<button data-acao="duplicar" style="' + BTN + '">👯 Duplicar</button>' +
            '<button data-acao="alturaMenos" style="' + BTN + '">⬇️ Altura</button>' +
            '<button data-acao="alturaMais" style="' + BTN + '">⬆️ Altura ' + Number(sel[4] || 0).toFixed(2) + '</button>' +
            '<button data-acao="teleporte" style="' + BTN + '">🌀 Teleporte' + (sel[10] ? ': ' + escHtml((ROOM_BY_ID[sel[10]] || {}).nome || sel[10]) : '') + '</button>' +
            '<button data-acao="wired" style="' + BTN + '">🧠 Wired' + (sel[11] ? ': ' + escHtml(sel[11]) : '') + '</button>' +
            '<button data-acao="guardar" style="' + BTN + '">📦 Guardar</button></div>';
    }
    h += '<div style="font-size:11px;font-weight:700;color:#ffe9a8;margin-bottom:5px">' + escHtml(W.__saldoTexto || ('🪙 ' + moedas + ' moedas')) + '</div>';
    h += '<div style="font-size:12.5px;color:#c8dcbc;margin-bottom:8px">Toque num móvel do catálogo e depois no chão para colocar. Toque num móvel já colocado para girar, mover, duplicar, empilhar, ligar teleporte/wired ou guardar.</div>';
    h += '<input id="edBusca" placeholder="🔎 Buscar móvel (ex.: sofá, piscina, cama)" value="' + escHtml(buscaCatalogo) + '" ' +
        'style="width:100%;box-sizing:border-box;background:#0d1a10;color:#fff;border:1px solid #33513c;border-radius:12px;padding:10px 12px;font-size:14px;margin-bottom:8px">';
    const guardados = Object.keys(estadoEdicao.inventario)
        .filter((n: string) => estadoEdicao.inventario[n] > 0 && ITEM_POR_NOME[n]);
    const grupos = [{
        grupo: 'Meu inventário',
        itens: guardados.map((n: string) => ITEM_POR_NOME[n]),
    }].concat(CATALOGO).concat([{
        grupo: 'Parede',
        itens: CATALOGO_PAREDE.map((w: any) => ['parede:' + w[0], w[2], 1, 1, false, 2]),
    }]);
    if (grupoAtual >= grupos.length) grupoAtual = 0;
    h += '<div style="display:flex;gap:6px;overflow-x:auto;padding-bottom:8px">' + grupos.map((g: any, i: number) =>
        '<button data-acao="grupo" data-valor="' + i + '" style="' + (i === grupoAtual ? BTN_VERDE : BTN) +
        ';white-space:nowrap;border-radius:99px;padding:8px 13px;min-height:40px">' +
        (EMOJI_GRUPO[g.grupo] || (g.grupo === 'Meu inventário' ? '🎒' : '')) + ' ' + escHtml(g.grupo) + '</button>').join('') + '</div>';
    const busca = buscaCatalogo.trim().toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    let itensMostrar: any[], emojiGrupo = '';
    if (busca) {
        const vistos: Record<string, boolean> = {};
        itensMostrar = [];
        CATALOGO.forEach((g: any) => g.itens.forEach((it: any) => {
            const rotulo = it[1].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            if (rotulo.indexOf(busca) >= 0 && !vistos[it[0]]) {
                vistos[it[0]] = true;
                itensMostrar.push(it);
            }
        }));
        emojiGrupo = '🔎';
    } else {
        itensMostrar = grupos[grupoAtual].itens;
        emojiGrupo = EMOJI_GRUPO[grupos[grupoAtual].grupo] || '🎒';
    }
    h += '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:6px;max-height:118px;overflow-y:auto;padding-right:2px">' +
        (itensMostrar.length ? itensMostrar.map((it: any) => {
            const parede = String(it[0]).startsWith('parede:');
            const nomeReal = parede ? String(it[0]).slice(7) : it[0];
            const meta = parede ? null : metaItem(nomeReal);
            const preco = meta ? meta.preco : SIS.precoCatalogo(nomeReal, it[1], 'Parede');
            const qtd = qtdInventario(nomeReal);
            const precoTxt = preco.diamantes && preco.raro ? preco.diamantes + ' 💎' :
                preco.moedas ? preco.moedas + ' 🪙' : preco.duckets ? preco.duckets + ' 🦆' : preco.diamantes + ' 💎';
            return '<button data-acao="item" data-valor="' + it[0] + '" style="' + BTN + ';text-align:left;line-height:1.25">' +
                (meta ? meta.emoji : '🖼️') + ' ' + escHtml(it[1]) +
                '<br><span style="color:#ffe9a8;font-size:11px">' + (qtd ? '🎒×' + qtd + ' no inventário' : 'comprar e colocar · ' + precoTxt) +
                (preco.clube ? ' · 👑 liberado para o dono' : '') +
                (preco.raro ? ' · raro' : '') + (preco.ltd ? ' · LTD' : '') + '</span></button>';
        }).join('') : '<div style="font-size:13px;color:#c8dcbc;padding:8px">Nenhum móvel com esse nome. Tente outra palavra.</div>') + '</div>';
    h += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:9px">' +
        '<button data-acao="novo" style="' + BTN + ';flex:1">➕ Novo cômodo</button>' +
        '<button data-acao="clonar" style="' + BTN + ';flex:1">👯 Clonar cômodo</button>' +
        '<button data-acao="config" style="' + BTN + ';flex:1">⚙️ Configurar</button>' +
        '<button data-acao="planta" style="' + BTN + ';flex:1">🗺️ Importar planta</button>' +
        '<button data-acao="desfazer" style="' + BTN + ';flex:1;opacity:' + (pilhaDesfazer.length ? '1' : '.45') + '">↩️ Desfazer</button>' +
        (def.meu
            ? '<button data-acao="renomear" style="' + BTN + ';flex:1">✏️ Renomear</button>' +
              '<button data-acao="excluir" style="' + BTN + ';flex:1">🗑️ Excluir cômodo</button>'
            : '') +
        '</div>';
    painelEl.innerHTML = h;
}
function aoTocarPainel(ev: Event) {
    const alvo = (ev.target as HTMLElement).closest('[data-acao]') as HTMLElement | null;
    if (!alvo) return;
    const acao = alvo.getAttribute('data-acao'), valor = alvo.getAttribute('data-valor') || '';
    const campo = (id: string) => {
        const el = document.getElementById(id) as HTMLInputElement | null;
        return el ? el.value : '';
    };
    if (acao === 'grupo') { grupoAtual = +valor; desenharPainel(); }
    else if (acao === 'item') {
        if (valor.startsWith('parede:')) { itemParedeNaMao = valor.slice(7); itemNaMao = null; }
        else { itemNaMao = valor; itemParedeNaMao = null; }
        ferramenta = 'colocar'; selUid = null; desenharPainel();
    }
    else if (acao === 'cancelarFerramenta') { ferramenta = null; itemNaMao = null; itemParedeNaMao = null; alturaNaMao = 0; desenharPainel(); }
    else if (acao === 'pronto') W.officeEditar(false);
    else if (acao === 'girar') girarSelecionado();
    else if (acao === 'mover') { ferramenta = 'mover'; desenharPainel(); }
    else if (acao === 'guardar') guardarSelecionado();
    else if (acao === 'duplicar') duplicarSelecionado();
    else if (acao === 'alturaMais') mudarAlturaSelecionado(.25);
    else if (acao === 'alturaMenos') mudarAlturaSelecionado(-.25);
    else if (acao === 'teleporte') ligarTeleporteSelecionado();
    else if (acao === 'wired') ligarWiredSelecionado();
    else if (acao === 'clonar') clonarComodoAtual();
    else if (acao === 'config') { modoPainel = 'config'; desenharPainel(); }
    else if (acao === 'planta') { modoPainel = 'planta'; desenharPainel(); }
    else if (acao === 'salvarConfig') salvarConfigSala({
        nome: campo('cfgNome'), descricao: campo('cfgDescricao'), lotacao: Number(campo('cfgLotacao')),
        piso: campo('cfgPiso'), parede: campo('cfgParede'), senha: campo('cfgSenha'), direitos: campo('cfgDireitos'),
        publico: campo('cfgPublico'), convidados: campo('cfgConvidados'),
        semSenha: !!(document.getElementById('cfgSemSenha') as HTMLInputElement | null)?.checked });
    else if (acao === 'importarPlanta') importarPlantaTexto(campo('plantaTexto'), campo('plantaNome'));
    else if (acao === 'desfazer') desfazerEdicao();
    else if (acao === 'novo') { modoPainel = 'novoComodo'; desenharPainel(); }
    else if (acao === 'renomear') { modoPainel = 'renomear'; desenharPainel(); }
    else if (acao === 'excluir') { modoPainel = 'excluir'; desenharPainel(); }
    else if (acao === 'cancelarForm') { modoPainel = 'catalogo'; desenharPainel(); }
    else if (acao === 'criar') criarComodo(campo('edNome'), campo('edTamanho'), campo('edPiso'), campo('edParede'),
        { publico: campo('edPublico') === 'publico', senha: campo('edSenha'), convidados: campo('edConvidados') });
    else if (acao === 'salvarNome') renomearComodo(salaVista, campo('edNome'));
    else if (acao === 'confirmarExcluir') excluirComodo(salaVista);
}

function ocupadosNaSala(salaId: string) {
    const lista: any[] = [];
    mundo.agentes.forEach((a: any) => {
        if (a.sala === salaId) lista.push({ x: a.x, y: a.y, nome: a.info.name });
    });
    if (mundo.dono.sala === salaId) lista.push({ x: mundo.dono.x, y: mundo.dono.y, nome: 'Você' });
    if (mundo.bolt.sala === salaId) lista.push({ x: mundo.bolt.x, y: mundo.bolt.y, nome: 'O Bolt' });
    return lista;
}
function ninguemPreso(salaId: string) {
    const def = ROOM_BY_ID[salaId];
    for (const o of ocupadosNaSala(salaId)) {
        if (caminhoTiles(salaId, def.porta, [o.x, o.y]) === null) return false;
    }
    // a porta não pode ficar selada: pelo menos 3 lugares livres alcançáveis
    const bloqueado: Record<string, boolean> = {};
    def.furni.forEach((f: any) => {
        if (f[8] === false || (f[4] || 0) > 0) return;
        tilesDoMovel(f[6] || 1, f[7] || 1, f[1], f[2], f[3])
            .forEach(([tx, ty]: any) => { bloqueado[tx + ',' + ty] = true; });
    });
    let livres = 0;
    for (let x = 0; x < def.w && livres < 3; x++)
        for (let y = 0; y < def.h && livres < 3; y++) {
            if (bloqueado[x + ',' + y]) continue;
            if (caminhoTiles(salaId, def.porta, [x, y]) !== null) livres++;
        }
    return livres >= 3;
}
// Aplica a mudança só se ninguém ficar preso; guarda o passo para desfazer
function tentarMutacao(salaId: string, mexer: () => void) {
    if (!podeEditarDef(ROOM_BY_ID[salaId])) {
        aviso('🔒 Este cômodo é de ' + ((ROOM_BY_ID[salaId] || {}).criadorNome || ((ROOM_BY_ID[salaId] || {}).cidade ? 'outra pessoa' : 'o dono')) + ': só o criador, o dono e as IAs podem mexer nele. Você só mexe nos cômodos que você criou.');
        return false;
    }
    const antes = JSON.stringify(estadoEdicao);
    mexer();
    const def = ROOM_BY_ID[salaId];
    if (def) aplicarCamada(def);
    if (def && !ninguemPreso(salaId)) {
        estadoEdicao = JSON.parse(antes);
        aplicarCamada(def);
        aviso('Assim alguém ficaria preso no cômodo. Deixe um caminho livre até a porta.');
        return false;
    }
    pilhaDesfazer.push(antes);
    if (pilhaDesfazer.length > 30) pilhaDesfazer.shift();
    salvarEdicao();
    reconstruirFurni(salaId);
    desenharPainel();
    atualizarOverlay();
    return true;
}
function rotuloParede(nome: string) {
    const w = CATALOGO_PAREDE.find((x: any) => x[0] === nome);
    return w ? w[2] : nome;
}
function comprarParaColocar(nome: string, rotulo: string, grupo: string) {
    if (qtdInventario(nome) > 0) return { ok: true, comprou: false };
    const meta = metaItem(nome);
    const oferta = meta ? meta.preco : SIS.precoCatalogo(nome, rotulo, grupo);
    const r = SIS.comprarCatalogo(sistemaDono, oferta);
    if (!r.ok) { aviso('Não deu para comprar: ' + r.erro); return { ok: false, comprou: false }; }
    salvarSistemas(); som('loja');
    return { ok: true, comprou: true };
}
function colocarMovel(nome: string, x: number, y: number, z = alturaNaMao) {
    const def = ROOM_BY_ID[salaVista];
    const item = ITEM_POR_NOME[nome];
    if (!def || !item) return false;
    if (!podeEditarDef(def)) {
        aviso('🔒 Este cômodo é de ' + (def.criadorNome || (def.cidade ? 'outra pessoa' : 'o dono')) + ': só o criador, o dono e as IAs podem mexer nele. Você só mexe nos cômodos que você criou.');
        return false;
    }
    const pode = podeColocar(def, def.furni, item, x, y, item[5], ocupadosNaSala(salaVista), null, z || 0);
    if (!pode.ok) { aviso(pode.motivo); return false; }
    const compra = comprarParaColocar(nome, item[1], (metaItem(nome) || {}).grupo || '');
    if (!compra.ok) return false;
    const uid = 'meu' + Date.now().toString(36) + (uidSeq++);
    const ok = tentarMutacao(salaVista, () => {
        camadaDe(estadoEdicao, salaVista).add.push({ uid, nome, x, y, dir: item[5], z: z || 0 });
    });
    if (ok) {
        mexerInventarioSistema(nome, -1);
        ferramenta = null; itemNaMao = null; alturaNaMao = 0; selUid = uid;
        aviso(rotuloDe(nome) + ' colocado! Toque em Girar se quiser virar.');
        desenharPainel();
    } else if (compra.comprou) {
        aviso(rotuloDe(nome) + ' comprado e guardado no inventário, porque aí alguém ficaria preso.');
    }
    return ok;
}
function colocarParede(nome: string, tx: number, ty: number, fx?: number, fy?: number) {
    const def = ROOM_BY_ID[salaVista];
    const itemParede = CATALOGO_PAREDE.find((w: any) => w[0] === nome);
    if (!def || !itemParede) return false;
    if (!podeEditarDef(def)) {
        aviso('🔒 Este cômodo é de ' + (def.criadorNome || (def.cidade ? 'outra pessoa' : 'o dono')) + ': só o criador, o dono e as IAs podem mexer nele. Você só mexe nos cômodos que você criou.');
        return false;
    }
    if (def.arLivre) { aviso('Ambiente ao ar livre não tem parede para pendurar.'); return false; }
    let entrada: any = null;
    const alvo = alvoParede(def, fx == null ? tx : fx, fy == null ? ty : fy);
    if (alvo) entrada = [nome, itemParede[1], alvo.x, alvo.y, alvo.dir, 1.5, 0,
        'parede' + Date.now().toString(36) + (uidSeq++)];
    else { aviso('Toque numa parede do fundo (atrás ou à esquerda) para pendurar.'); return false; }
    const compra = comprarParaColocar(nome, itemParede[2], 'Parede');
    if (!compra.ok) return false;
    const ok = tentarMutacao(salaVista, () => { camadaDe(estadoEdicao, salaVista).parede.push(entrada); });
    if (ok) {
        mexerInventarioSistema(nome, -1);
        ferramenta = null; itemParedeNaMao = null;
        selUid = entrada[7];
        aviso(itemParede[2] + ' pendurado na parede! Toque nele para mover.');
        desenharPainel();
    }
    return ok;
}

function movelSelecionado() {
    const def = ROOM_BY_ID[salaVista];
    return selUid && def ? def.furni.find((f: any) => f[9] === selUid) : null;
}
/* Objeto de parede selecionado (janela, quadro, cartaz, relógio...):
   seleciona, move pela parede, gira/troca de parede, guarda e desfaz,
   igual objeto de chão. */
function paredeSelecionado() {
    const def = ROOM_BY_ID[salaVista];
    return selUid && def ? paredeEfetiva(def).find((w: any) => w[7] === selUid) : null;
}
// Para onde o toque aponta na parede: parede do fundo (y=0, dir 180) ou
// parede da esquerda (x=0, dir 90), pela posição fracionária do toque.
function alvoParede(def: any, fx: number, fy: number) {
    if (!def || def.arLivre) return null;
    const distFundo = Math.abs(fy - 0), distEsquerda = Math.abs(fx - 0);
    if (distFundo <= distEsquerda && fx >= -1 && fx < def.w && fy < 2.5)
        return { x: Math.max(0, Math.min(def.w - 1, Math.round(fx))), y: .5, dir: 180 };
    if (fy >= -1 && fy < def.h && fx < 2.5)
        return { x: .5, y: Math.max(0, Math.min(def.h - 1, Math.round(fy))), dir: 90 };
    return null;
}
function mexerParedeSelecionado(novoX: number, novoY: number, novoDir: number, novoZ?: number) {
    const sel = paredeSelecionado();
    if (!sel) return false;
    const def = ROOM_BY_ID[salaVista];
    const z = novoZ == null ? (sel[5] == null ? 1.5 : sel[5]) : Math.max(.4, Math.min(3.2, novoZ));
    if (novoDir === 180 && (novoX < 0 || novoX >= def.w)) { aviso('Aí fica fora da parede.'); return false; }
    if (novoDir === 90 && (novoY < 0 || novoY >= def.h)) { aviso('Aí fica fora da parede.'); return false; }
    return tentarMutacao(salaVista, () => {
        const camada = camadaDe(estadoEdicao, salaVista);
        const meu = camada.parede.find((w: any, i: number) =>
            (w[7] || ('paredeadd:' + i)) === selUid);
        if (meu) { meu[2] = novoX; meu[3] = novoY; meu[4] = novoDir; meu[5] = z; meu[7] = selUid; }
        else camada.paredePos[String(selUid).slice(11)] = { x: novoX, y: novoY, dir: novoDir, z };
    });
}
function girarParedeSelecionado() {
    const sel = paredeSelecionado();
    if (!sel) return false;
    const def = ROOM_BY_ID[salaVista];
    // girar = trocar de parede mantendo a posição ao longo dela
    const ok = sel[4] === 180
        ? mexerParedeSelecionado(.5, Math.max(0, Math.min(def.h - 1, Math.round(sel[2]))), 90)
        : mexerParedeSelecionado(Math.max(0, Math.min(def.w - 1, Math.round(sel[3]))), .5, 180);
    if (ok) aviso(rotuloParede(sel[0]) + ' virado para a outra parede!');
    return ok;
}
function guardarParedeSelecionado() {
    const sel = paredeSelecionado();
    if (!sel) return false;
    const rotulo = rotuloParede(sel[0]);
    const ok = tentarMutacao(salaVista, () => {
        const camada = camadaDe(estadoEdicao, salaVista);
        const i = camada.parede.findIndex((w: any, j: number) =>
            (w[7] || ('paredeadd:' + j)) === selUid);
        if (i >= 0) camada.parede.splice(i, 1);
        else {
            const chave = String(selUid).slice(11);
            if (camada.paredeFora.indexOf(chave) < 0) camada.paredeFora.push(chave);
            delete camada.paredePos[chave];
        }
    });
    if (ok) {
        mexerInventarioSistema(sel[0], 1);
        selUid = null;
        aviso(rotulo + ' guardado no seu inventário 🎒');
        desenharPainel();
    }
    return ok;
}
function mexerSelecionado(novoX: number, novoY: number, novoDir: number, novoZ?: number) {
    const sel = movelSelecionado();
    if (!sel) return false;
    const def = ROOM_BY_ID[salaVista];
    const z = novoZ == null ? (sel[4] || 0) : Math.max(0, Math.min(3, novoZ));
    const item = [sel[0], rotuloDe(sel[0]), sel[6] || 1, sel[7] || 1, sel[8] !== false, novoDir];
    const pode = podeColocar(def, def.furni, item, novoX, novoY, novoDir, ocupadosNaSala(salaVista), selUid, z);
    if (!pode.ok) { aviso(pode.motivo); return false; }
    return tentarMutacao(salaVista, () => {
        const camada = camadaDe(estadoEdicao, salaVista);
        const meu = camada.add.find((m: any) => m.uid === selUid);
        if (meu) { meu.x = novoX; meu.y = novoY; meu.dir = novoDir; meu.z = z; }
        else camada.pos[String(selUid).slice(5)] = { x: novoX, y: novoY, dir: novoDir, z, teleporte: sel[10] || '', wired: sel[11] || '' };
    });
}
function mudarAlturaSelecionado(delta: number) {
    const selP = paredeSelecionado();
    if (selP) {
        const okP = mexerParedeSelecionado(selP[2], selP[3], selP[4], (selP[5] || 1.5) + delta);
        if (okP) aviso('Altura na parede: ' + Number(paredeSelecionado()[5] || 1.5).toFixed(2));
        return okP;
    }
    const sel = movelSelecionado();
    if (!sel) return false;
    const ok = mexerSelecionado(sel[1], sel[2], sel[3], (sel[4] || 0) + delta);
    if (ok) aviso('Altura do móvel: ' + Number(movelSelecionado()[4] || 0).toFixed(2) + ' (empilhar de verdade)');
    return ok;
}
function duplicarSelecionado() {
    const sel = movelSelecionado();
    if (!sel) return false;
    const def = ROOM_BY_ID[salaVista];
    const compra = comprarParaColocar(sel[0], rotuloDe(sel[0]), (metaItem(sel[0]) || {}).grupo || '');
    if (!compra.ok) return false;
    const item = ITEM_POR_NOME[sel[0]];
    for (let raio = 1; raio < Math.max(def.w, def.h); raio++) {
        for (let dx = -raio; dx <= raio; dx++) for (let dy = -raio; dy <= raio; dy++) {
            const x = sel[1] + dx, y = sel[2] + dy;
            if (!podeColocar(def, def.furni, item, x, y, sel[3], ocupadosNaSala(salaVista), null, sel[4] || 0).ok) continue;
            const uid = 'meu' + Date.now().toString(36) + (uidSeq++);
            const ok = tentarMutacao(salaVista, () => {
                camadaDe(estadoEdicao, salaVista).add.push({ uid, nome: sel[0], x, y, dir: sel[3], z: sel[4] || 0, estado: sel[5] || 0 });
            });
            if (ok) { mexerInventarioSistema(sel[0], -1); selUid = uid; aviso(rotuloDe(sel[0]) + ' duplicado!'); desenharPainel(); return true; }
        }
    }
    aviso('Não achei lugar livre para duplicar aqui.');
    return false;
}
function gravarEspecialSelecionado(campo: string, valor: string) {
    const sel = movelSelecionado();
    if (!sel) return false;
    return tentarMutacao(salaVista, () => {
        const camada = camadaDe(estadoEdicao, salaVista);
        const meu = camada.add.find((m: any) => m.uid === selUid);
        if (meu) meu[campo] = valor;
        else {
            const chave = String(selUid).slice(5);
            camada.pos[chave] = Object.assign({}, camada.pos[chave] || { x: sel[1], y: sel[2], dir: sel[3], z: sel[4] || 0 },
                { teleporte: sel[10] || '', wired: sel[11] || '', [campo]: valor });
        }
    });
}
function ligarTeleporteSelecionado() {
    const sel = movelSelecionado();
    if (!sel) return false;
    const destinos = ROOMS.filter((r: any) => r.id !== salaVista);
    const atual = destinos.findIndex((r: any) => r.id === sel[10]);
    const destino = destinos[(atual + 1) % destinos.length];
    const ok = gravarEspecialSelecionado('teleporte', destino.id);
    if (ok) {
        estadoEdicao.teleportes = (estadoEdicao.teleportes || []).filter((t: any) => t.id !== selUid);
        estadoEdicao.teleportes.push({ id: selUid, de: salaVista, para: destino.id, x: sel[1], y: sel[2] });
        salvarEdicao();
        aviso('🌀 Teleporte ligado para ' + destino.nome + '. Toque nele fora da edição para viajar.');
        desenharPainel();
    }
    return ok;
}
function ligarWiredSelecionado() {
    const sel = movelSelecionado();
    if (!sel) return false;
    const acoes = ['luz', 'som', 'balao', 'porta'];
    const proxima = acoes[(acoes.indexOf(sel[11]) + 1) % acoes.length];
    const ok = gravarEspecialSelecionado('wired', proxima);
    if (ok) {
        estadoEdicao.wired = (estadoEdicao.wired || []).filter((w: any) => w.id !== selUid);
        estadoEdicao.wired.push({ id: selUid, sala: salaVista, gatilho: 'toque', acao: proxima });
        salvarEdicao();
        aviso('🧠 Wired ligado: tocar faz “' + proxima + '”.');
        desenharPainel();
    }
    return ok;
}
function executarWired(acao: string, furni: any) {
    if (acao === 'luz') {
        const def = ROOM_BY_ID[salaVista];
        def.escuro = !def.escuro;
        aviso(def.escuro ? '💡 Wired: luz apagada neste ambiente' : '💡 Wired: luz acesa neste ambiente');
        atualizarOverlay();
    } else if (acao === 'som') { som('mensagem'); aviso('🔔 Wired: som tocado'); }
    else if (acao === 'balao') { W.officeBalaoDono('Wired funcionou! 🧠'); aviso('💬 Wired: balão do dono'); }
    else if (acao === 'porta') { aviso('🚪 Wired: porta destacada'); som('guiaConvite'); }
    return true;
}
function girarSelecionado() {
    if (paredeSelecionado()) { girarParedeSelecionado(); return; }
    const sel = movelSelecionado();
    if (sel) mexerSelecionado(sel[1], sel[2], (sel[3] + 2) % 8);
}
function guardarSelecionado() {
    if (paredeSelecionado()) { guardarParedeSelecionado(); return; }
    const sel = movelSelecionado();
    if (!sel) return;
    const rotulo = rotuloDe(sel[0]);
    const ok = tentarMutacao(salaVista, () => {
        const camada = camadaDe(estadoEdicao, salaVista);
        const i = camada.add.findIndex((m: any) => m.uid === selUid);
        if (i >= 0) camada.add.splice(i, 1);
        else {
            const chave = String(selUid).slice(5);
            if (camada.fora.indexOf(chave) < 0) camada.fora.push(chave);
            delete camada.pos[chave];
        }
    });
    if (ok) {
        mexerInventarioSistema(sel[0], 1);
        selUid = null;
        aviso(rotulo + ' guardado no seu inventário 🎒');
        desenharPainel();
    }
}
/* Arrastar objeto com o dedo no modo de edição: segura no objeto,
   arrasta até o lugar novo e solta. Toque simples continua valendo:
   toca no objeto e depois toca no lugar novo. */
let arrastoEdicao: any = null;
let bordaCameraRaf = 0;
function tileDoEvento(ev: PointerEvent) {
    const r = (palcoEl || container!).getBoundingClientRect();
    const mx = (ev.clientX - r.left) / r.width * CANVAS_W;
    const my = (ev.clientY - r.top) / r.height * CANVAS_H;
    return tileDoToque(mx, my);
}
function telaDoEvento(ev: PointerEvent) {
    const r = (palcoEl || container!).getBoundingClientRect();
    return [(ev.clientX - r.left) / r.width * CANVAS_W,
            (ev.clientY - r.top) / r.height * CANVAS_H];
}
function limitarCamera() {
    if (!container) return;
    const r = container.getBoundingClientRect();
    cameraX = Math.max(-r.width * .62, Math.min(r.width * .62, cameraX));
    cameraY = Math.max(-r.height * .62, Math.min(r.height * .62, cameraY));
}
// Câmera andando junto enquanto arrasta o item: encostou o dedo na
// borda da tela, a tela rola para o item poder ir longe no cômodo.
function rolarCameraNaBorda() {
    bordaCameraRaf = 0;
    const a = arrastoEdicao;
    if (!a || !a.arrastou || !container) return;
    const r = container.getBoundingClientRect();
    const margem = Math.max(28, Math.min(64, r.height * .16, r.width * .16));
    let dx = 0, dy = 0;
    // quanto mais encosta na borda, mais rápido a tela anda junto
    if (a.clientX > r.right - margem) dx = -Math.min(2.6, 0.9 + (a.clientX - (r.right - margem)) / 14);
    else if (a.clientX < r.left + margem) dx = Math.min(2.6, 0.9 + ((r.left + margem) - a.clientX) / 14);
    if (a.clientY > r.bottom - margem) dy = -Math.min(2.6, 0.9 + (a.clientY - (r.bottom - margem)) / 14);
    else if (a.clientY < r.top + margem) dy = Math.min(2.6, 0.9 + ((r.top + margem) - a.clientY) / 14);
    if (dx || dy) {
        cameraX += dx; cameraY += dy;
        limitarCamera();
        ajustarPalco();
        atualizarAlvoArrasto(a.clientX, a.clientY);
    }
    bordaCameraRaf = requestAnimationFrame(rolarCameraNaBorda);
}
function atualizarAlvoArrasto(clientX: number, clientY: number) {
    const a = arrastoEdicao;
    if (!a) return;
    a.clientX = clientX; a.clientY = clientY;
    const ev = { clientX, clientY } as PointerEvent;
    const [tx, ty] = tileDoEvento(ev);
    a.tx = tx; a.ty = ty;
    if (a.parede) {
        const [mx, my] = telaDoEvento(ev);
        const [fx, fy] = tileFracional(mx, my);
        const def = ROOM_BY_ID[salaVista];
        const selP = paredeSelecionado();
        const alvo = selP && selP[4] === 90
            ? { x: .5, y: Math.max(0, Math.min(def.h - 1, Math.round(fy))), dir: 90 }
            : selP && selP[4] === 180
                ? { x: Math.max(0, Math.min(def.w - 1, Math.round(fx))), y: .5, dir: 180 }
                : alvoParede(def, fx, fy);
        if (alvo) { a.alvoParede = alvo; destinoDonoTile = { sala: salaVista, x: alvo.x, y: alvo.y }; }
    } else {
        destinoDonoTile = { sala: salaVista, x: tx, y: ty };
    }
    atualizarOverlay();
}
function comecarArrastoEdicao(ev: PointerEvent) {
    if ((ev.target as HTMLElement).closest('button') ||
        (ev.target as HTMLElement).closest('#edBusca') ||
        painelEl!.contains(ev.target as Node)) return;
    const [tx, ty] = tileDoEvento(ev);
    const [mx, my] = telaDoEvento(ev);
    arrastoEdicao = { id: ev.pointerId, x0: ev.clientX, y0: ev.clientY,
        clientX: ev.clientX, clientY: ev.clientY, tx, ty, arrastou: false,
        parede: false, camera: false, alvoParede: null };
    if (!ferramenta) aoTocarEdicao(tx, ty, mx, my); // já seleciona ao encostar
    arrastoEdicao.parede = !!paredeSelecionado();
}
function moverArrastoEdicao(ev: PointerEvent) {
    const a = arrastoEdicao;
    if (!a || ev.pointerId !== a.id) return;
    if (Math.hypot(ev.clientX - a.x0, ev.clientY - a.y0) < 8) return;
    const sel = movelSelecionado(), selP = paredeSelecionado();
    if (!sel && !selP) {
        // arrastar no vazio move a câmera (para alcançar o outro lado)
        a.camera = true; a.arrastou = true;
        cameraX += ev.clientX - a.clientX;
        cameraY += ev.clientY - a.clientY;
        limitarCamera();
        a.clientX = ev.clientX; a.clientY = ev.clientY;
        ajustarPalco();
        return;
    }
    if (!a.arrastou) {
        a.arrastou = true;
        ferramenta = 'mover';
        desenharPainel();
        if (!bordaCameraRaf) bordaCameraRaf = requestAnimationFrame(rolarCameraNaBorda);
    }
    atualizarAlvoArrasto(ev.clientX, ev.clientY);
}
function soltarArrastoEdicao(ev: PointerEvent) {
    const a = arrastoEdicao;
    if (!a || ev.pointerId !== a.id) return;
    arrastoEdicao = null;
    if (bordaCameraRaf) { cancelAnimationFrame(bordaCameraRaf); bordaCameraRaf = 0; }
    if (!a.arrastou) return;
    suprimirClique = true;
    setTimeout(() => { suprimirClique = false; }, 120);
    if (a.camera) { desenharPainel(); atualizarOverlay(); return; }
    const selP = paredeSelecionado();
    if (selP) {
        if (a.alvoParede && mexerParedeSelecionado(a.alvoParede.x, a.alvoParede.y, a.alvoParede.dir)) {
            ferramenta = null;
            aviso(rotuloParede(selP[0]) + ' movido na parede! Toque em ✔️ Terminar quando acabar');
        } else {
            ferramenta = null;
            aviso('🚧 Solte encostado numa parede do fundo ou da esquerda');
        }
        desenharPainel(); atualizarOverlay();
        return;
    }
    const sel = movelSelecionado();
    if (sel && mexerSelecionado(a.tx, a.ty, sel[3])) {
        ferramenta = null;
        aviso(rotuloDe(sel[0]) + ' movido! Toque em ✔️ Terminar quando acabar');
    } else {
        ferramenta = null;
        aviso('🚧 Não deu para soltar aí — tente um chão livre');
    }
    desenharPainel(); atualizarOverlay();
}
function aoTocarEdicao(tx: number, ty: number, mx?: number, my?: number) {
    const def = ROOM_BY_ID[salaVista];
    const [fx, fy] = (mx == null || my == null) ? [tx, ty] : tileFracional(mx, my);
    if (ferramenta === 'colocar' && itemParedeNaMao) { colocarParede(itemParedeNaMao, tx, ty, fx, fy); return; }
    if (ferramenta === 'colocar' && itemNaMao) { colocarMovel(itemNaMao, tx, ty); return; }
    if (ferramenta === 'mover') {
        const selP = paredeSelecionado();
        if (selP) {
            const alvo = alvoParede(def, fx, fy);
            if (alvo && mexerParedeSelecionado(alvo.x, alvo.y, alvo.dir)) {
                ferramenta = null;
                aviso(rotuloParede(selP[0]) + ' movido na parede!');
                desenharPainel();
            } else aviso('Toque numa parede do fundo ou da esquerda, no lugar novo.');
            return;
        }
        const sel = movelSelecionado();
        if (sel && mexerSelecionado(tx, ty, sel[3])) {
            ferramenta = null;
            aviso(rotuloDe(sel[0]) + ' movido!');
            desenharPainel();
        }
        return;
    }
    // objeto de parede tocado (janela/quadro/cartaz): ganha do móvel de
    // chão quando o toque cai nele, na parede do fundo ou da esquerda
    if (mx != null && my != null) {
        const parede = paredeNoToque(mx, my);
        if (parede && (fx < 2.5 || fy < 2.5)) {
            selUid = parede[7];
            desenharPainel();
            atualizarOverlay();
            return;
        }
    }
    // seleciona o móvel tocado; se tocou no corpo alto dele, o tile
    // cai atrás — por isso procura também nos vizinhos (o que bloqueia
    // ganha do tapete e o mais perto ganha do mais longe)
    let achado: any = null, melhorDist = 99;
    def.furni.forEach((f: any) => {
        const tiles = tilesDoMovel(f[6] || 1, f[7] || 1, f[1], f[2], f[3]);
        const dist = Math.min(...tiles.map(([x, y]: any) =>
            Math.max(Math.abs(x - tx), Math.abs(y - ty))));
        if (dist > 1) return;
        const bloqueia = f[8] !== false;
        if (!achado || dist < melhorDist ||
            (dist === melhorDist && bloqueia && achado[8] === false) ||
            (dist === melhorDist && bloqueia && (f[4] || 0) >= (achado[4] || 0))) {
            achado = f; melhorDist = dist;
        }
    });
    selUid = achado ? achado[9] : null;
    desenharPainel();
    atualizarOverlay();
}
async function criarComodo(nome: string, tamanhoId: string, piso: string, parede: string, opcoes?: any) {
    nome = String(nome || '').trim().slice(0, 28);
    if (!nome) { aviso('Dê um nome para o cômodo novo.'); return null; }
    const tam = TAMANHOS.find((t: any) => t[0] === tamanhoId) || TAMANHOS[1];
    if (tam[0] === 'grande') {
        try {
            if (!SIS.clubeAtivo(sistemaDono, 'arquiteto')) {
                aviso('Cômodo grande é só para quem tem Arquiteto ativo. Assine em Mundo completo ou escolha médio/pequeno.');
                return null;
            }
        } catch (e) { }
    }
    const eu = euCidade();
    if (!eu.podeCriar) {
        aviso('Você não tem permissão para criar cômodo na cidade. Peça ao dono para liberar o mundo para você.');
        return null;
    }
    const idNovo = 'meu' + Date.now().toString(36) + (uidSeq++);
    const publico = !opcoes || opcoes.publico !== false;
    const comodo: any = {
        id: idNovo,
        nome, w: tam[2], h: tam[3],
        piso: PISOS.some((p: any) => p[0] === piso) ? piso : '111',
        parede: PAREDES.some((p: any) => p[0] === parede) ? parede : '201',
        criadorId: eu.id, criadorNome: eu.nome, publico,
        senhaHash: (!publico && opcoes && opcoes.senha)
            ? await hashSenhaCidade(opcoes.senha, idNovo) : '',
        convidados: String((opcoes && opcoes.convidados) || '').split(',')
            .map((x: string) => x.trim()).filter(Boolean).slice(0, 50)
            .map((n: string) => ({ id: '', nome: n })),
        categoria: 'Cidade', atualizado: Date.now(),
    };
    pilhaDesfazer.push(JSON.stringify(estadoEdicao));
    estadoEdicao.comodos.push(comodo);
    registrarComodo(comodo);
    modoPainel = 'catalogo';
    salvarEdicao();
    mostrarSala(comodo.id);
    aviso((publico ? '🏙️ Cômodo público “' : '🔒 Cômodo privado “') + nome + '” criado na cidade! Agora coloque os móveis do seu jeito.');
    desenharPainel();
    return comodo.id;
}
function registrarComodoImportado(comodo: any, camada: any) {
    pilhaDesfazer.push(JSON.stringify(estadoEdicao));
    estadoEdicao.comodos.push(comodo);
    estadoEdicao.salas[comodo.id] = camada;
    const def = registrarComodo(comodo);
    modoPainel = 'catalogo';
    salvarEdicao();
    mostrarSala(comodo.id);
    desenharPainel();
    return def;
}
function clonarComodoAtual(nome?: string) {
    const def = ROOM_BY_ID[salaVista];
    const dados = clonarComodoDados(def, def.furni, nome || (def.nome + ' (cópia)'));
    const comodo = Object.assign({ id: 'meu' + Date.now().toString(36) + (uidSeq++) }, dados.comodo,
        { categoria: 'Cidade', credito: 'cópia de ' + def.nome + ' · ' + (def.credito || ''),
          criadorId: euCidade().id, criadorNome: euCidade().nome, publico: false, atualizado: Date.now() });
    registrarComodoImportado(comodo, dados.camada);
    aviso('👯 Cômodo clonado: ' + comodo.nome + (dados.ignorados ? ' (' + dados.ignorados + ' móveis sem catálogo ficaram de fora)' : ''));
    return comodo.id;
}
async function salvarConfigSala(dados: any) {
    const def = ROOM_BY_ID[salaVista];
    if (!podeGerenciarDef(def)) {
        aviso('🔒 Só o criador, o dono e as IAs podem mudar este cômodo. Você só mexe nos cômodos que você criou.');
        return false;
    }
    const antiga = configSala(salaVista);
    estadoEdicao.configSalas[salaVista] = {
        nome: String(dados.nome || def.nome).trim().slice(0, 40),
        descricao: String(dados.descricao || '').trim().slice(0, 160),
        lotacao: Math.max(1, Math.min(100, Number(dados.lotacao) || def.lotacao || 25)),
        piso: PISOS.some((p: any) => p[0] === dados.piso) ? dados.piso : def.piso,
        parede: PAREDES.some((p: any) => p[0] === dados.parede) ? dados.parede : def.parede,
        senhaHash: dados.senha ? hashSenhaLocal(dados.senha) : (antiga.senhaHash || ''),
        direitos: String(dados.direitos || '').split(',').map((x: string) => x.trim()).filter(Boolean).slice(0, 50),
    };
    const c = estadoEdicao.comodos.find((x: any) => x.id === salaVista);
    if (c) { c.nome = estadoEdicao.configSalas[salaVista].nome; c.piso = estadoEdicao.configSalas[salaVista].piso; c.parede = estadoEdicao.configSalas[salaVista].parede; }
    if (def.cidade) {
        if (dados.publico) c.publico = dados.publico === 'publico';
        if (dados.semSenha) c.senhaHash = '';
        else if (dados.senha) c.senhaHash = await hashSenhaCidade(dados.senha, salaVista);
        if (dados.convidados != null) c.convidados = String(dados.convidados).split(',')
            .map((x: string) => x.trim()).filter(Boolean).slice(0, 50)
            .map((n: string) => ({ id: '', nome: n }));
        c.atualizado = Date.now();
        def.publico = !!c.publico; def.tipo = c.publico ? 'publico' : 'privado';
        def.senhaHash = c.senhaHash || ''; def.convidadosCidade = c.convidados || [];
        if (!c.publico && c.senhaHash) cidadeDesbloqueados.add(salaVista);
    }
    aplicarConfigSala(def);
    salvarEdicao();
    reconstruirFurni(salaVista);
    modoPainel = 'catalogo';
    atualizarOverlay(); desenharPainel();
    aviso(def.cidade ? (def.publico ? '🏙️ Cômodo público na cidade, salvo para todo mundo.' : '🔒 Cômodo privado na cidade: só convidado seu ou quem tiver a senha entra.') : '⚙️ Ambiente configurado e salvo na cidade para todo mundo.');
    return true;
}
function importarPlantaTexto(texto: string, nome?: string) {
    const r = importarPlanta(texto);
    if (!r.ok) { aviso('Não deu para importar a planta: ' + r.erro); return null; }
    const comodo = {
        id: 'meu' + Date.now().toString(36) + (uidSeq++),
        nome: String(nome || 'Planta importada').trim().slice(0, 28) || 'Planta importada',
        w: Math.max(5, r.w), h: Math.max(5, r.h), piso: '111', parede: '201',
        categoria: 'Mundos de fãs', credito: r.credito || 'planta importada pelo dono (HabboShare/XYZ), sem crédito informado',
        descricao: 'Importado de planta HabboShare/XYZ',
    };
    const camada = { add: r.furni.map((f: any, i: number) => ({
        uid: 'planta' + Date.now().toString(36) + i, nome: f.nome, x: f.x, y: f.y, dir: f.dir, z: f.z || 0 })),
        fora: [], pos: {}, parede: [] };
    registrarComodoImportado(comodo, camada);
    aviso('🗺️ Planta importada com ' + camada.add.length + ' móveis que já estão no aparelho.');
    return comodo.id;
}
function renomearComodo(salaId: string, nome: string) {
    const def = ROOM_BY_ID[salaId];
    nome = String(nome || '').trim().slice(0, 28);
    if (!def || !def.cidade || !podeGerenciarDef(def)) return false;
    if (!nome) { aviso('O nome não pode ficar vazio.'); return false; }
    pilhaDesfazer.push(JSON.stringify(estadoEdicao));
    const c = estadoEdicao.comodos.find((x: any) => x.id === salaId);
    if (c) c.nome = nome;
    def.nome = nome;
    modoPainel = 'catalogo';
    salvarEdicao();
    atualizarOverlay();
    desenharPainel();
    aviso('Agora o cômodo se chama “' + nome + '”.');
    return true;
}
function tirarComodoDaTela(def: any) {
    // quem estiver dentro volta para a porta do escritório
    const esc = ROOM_BY_ID['escritorio'];
    const sair = (a: any) => {
        if (a.sala !== def.id) return;
        a.sala = 'escritorio'; a.x = esc.porta[0]; a.y = esc.porta[1];
        a.caminho = []; a.deTile = null; a.paraTile = null; a.andando = false;
        if (a.info) { removerAvatar(a); }
    };
    mundo.agentes.forEach(sair);
    sair(mundo.dono); sair(mundo.bolt);
    donoNaSala = ''; boltNaSala = '';
    removerSala(def.id);
    const i = ROOMS.indexOf(def);
    if (i >= 0) ROOMS.splice(i, 1);
    quartosCriados.delete(def.id);
    delete displays[def.id];
    delete furniPorSala[def.id];
}
function excluirComodo(salaId: string) {
    const def = ROOM_BY_ID[salaId];
    if (!def || !def.cidade || !podeGerenciarDef(def)) return false;
    estadoEdicao.lapidesCidade = estadoEdicao.lapidesCidade || [];
    estadoEdicao.lapidesCidade.push({ id: salaId, em: Date.now() });
    pilhaDesfazer.push(JSON.stringify(estadoEdicao));
    estadoEdicao.comodos = estadoEdicao.comodos.filter((c: any) => c.id !== salaId);
    delete estadoEdicao.salas[salaId];
    tirarComodoDaTela(def);
    modoPainel = 'catalogo';
    selUid = null; ferramenta = null;
    salvarEdicao();
    mostrarSala('escritorio');
    aviso('Cômodo excluído. Se arrependeu, toque em Desfazer.');
    desenharPainel();
    return true;
}
function reaplicarTudo() {
    // cômodos criados: tira os que sumiram, registra os que voltaram
    ROOMS.filter((r: any) => r.cidade).slice().forEach((def: any) => {
        if (!estadoEdicao.comodos.some((c: any) => c.id === def.id)) tirarComodoDaTela(def);
    });
    estadoEdicao.comodos.forEach((c: any) => {
        const def = ROOM_BY_ID[c.id];
        if (!def) registrarComodo(c);
        else { def.nome = c.nome; def.piso = c.piso; def.parede = c.parede;
            def.publico = !!c.publico; def.senhaHash = c.senhaHash || '';
            def.convidadosCidade = c.convidados || []; def.criadorId = c.criadorId || 'dono';
            def.criadorNome = c.criadorNome || 'Dono'; }
    });
    ROOMS.forEach((def: any) => aplicarCamada(def));
    quartosCriados.forEach((salaId: string) => reconstruirFurni(salaId));
    if (!ROOM_BY_ID[salaVista]) mostrarSala('escritorio');
    selUid = null; ferramenta = null; itemNaMao = null; modoPainel = 'catalogo';
    salvarEdicao();
    atualizarOverlay();
    desenharPainel();
}
function desfazerEdicao() {
    const antes = pilhaDesfazer.pop();
    if (!antes) { aviso('Nada para desfazer.'); return false; }
    estadoEdicao = JSON.parse(antes);
    reaplicarTudo();
    aviso('Desfeito! Voltou como estava antes.');
    return true;
}

/* ---------- partida do motor ---------- */
function iniciarMotor() {
    if (nitro) return;
    Nitro.bootstrap();
    nitro = (Nitro as any).instance;
    W.__nitro = nitro;
    const view = nitro.application.view;
    view.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    montarTela();
    (palcoEl || container)!.insertBefore(view, (palcoEl || container)!.firstChild);
    ajustarPalco();
    try { nitro.application.renderer.resize(CANVAS_W, CANVAS_H); } catch (e) { }
    nitro.core.configuration.events.addEventListener(ConfigurationEvent.LOADED, () => {
        nitro.communication.init();
        nitro.init();
    });
    nitro.roomEngine.events.addEventListener(RoomEngineEvent.ENGINE_INITIALIZED, () => {
        if (motorPronto) return;
        motorPronto = true;
        W.__mundoPronto = true;
        mostrarSala(salaVista);
    });
    nitro.core.configuration.init();
}

/* ---------- interface que o aplicativo usa (mesma de antes) ---------- */
W.startOffice = function () {
    const alvo = document.getElementById('officeWorld');
    if (!alvo) return;
    montarTela();
    alvo.appendChild(container!);
    ajustarPalco();
    requestAnimationFrame(ajustarPalco);
    iniciarMotor();
    iniciarCidade();
    if (motorPronto) mostrarSala(salaVista);
    if (!rodando) { rodando = true; ultimoT = performance.now(); agendarLaco(); }
};
W.officeAndar = () => ROOM_BY_ID[salaVista].andar;
W.officeSala = () => salaVista;
W.officeSalas = () => ROOMS.map((r: any) => {
    aplicarConfigSala(r);
    const ocupacao = mundo.agentes.filter((a: any) => a.sala === r.id).length +
        mundo.npcs.filter((n: any) => n.sala === r.id).length +
        (mundo.dono.sala === r.id ? 1 : 0) + [...visitantes.values()].filter((v: any) => v.sala === r.id).length;
    let favorito = false, historico = -1;
    try {
        favorito = sistemaDono.favoritos.includes(r.id);
        historico = sistemaDono.historicoSalas.indexOf(r.id);
    } catch (e) { }
    return { id: r.id, nome: r.nome, andar: r.andar, meu: !!r.meu, tipo: r.tipo || 'publico',
        publico: !!r.publico, credito: r.credito || '', categoria: r.categoria || '',
        dono: r.dono || 'Hotel Superior', lotacao: r.lotacao || 25, ocupacao,
        descricao: r.descricao || '', evento: r.evento || '', arLivre: !!r.arLivre,
        favorito, historico, senha: !!(configSala(r.id).senhaHash || r.senhaHash),
        cidade: !!r.cidade, privado: !!(r.cidade && !r.publico),
        cadeado: !!(r.cidade && !r.publico), criadorNome: r.criadorNome || '',
        podeGerenciar: podeGerenciarDef(r), podeEntrar: podeEntrarDef(r).pode,
        convidadosCidade: (r.convidadosCidade || []).length,
        direitos: configSala(r.id).direitos || [] };
});
W.officeEditar = (ativo?: boolean) => {
    const querLigar = ativo == null ? !editando : !!ativo;
    if (querLigar && !euCidade().podeCriar) {
        aviso('Você pode passear pela cidade, mas não tem permissão para criar nem editar cômodo. Peça ao dono para liberar o mundo.');
        return false;
    }
    editando = querLigar;
    ferramenta = null; itemNaMao = null; itemParedeNaMao = null; alturaNaMao = 0; selUid = null; modoPainel = 'catalogo';
    montarTela();
    ajustarPalco();
    if (editando) definirZoom(1);
    desenharPainel();
    atualizarOverlay();
    if (editando) aviso('Modo de edição ligado: monte o mundo do seu jeito!');
    if (W.officeMundoMudou) W.officeMundoMudou();
    return editando;
};
W.officeEditando = () => editando;
W.officeDonoEstado = () => ({ sala: mundo.dono.sala, x: mundo.dono.x, y: mundo.dono.y,
    andando: !!(mundo.dono.paraTile || mundo.dono.caminho.length), caminho: mundo.dono.caminho.length });
W.officeSelecionado = () => {
    const sel = movelSelecionado();
    if (sel) return { nome: sel[0], rotulo: rotuloDe(sel[0]), x: sel[1], y: sel[2], dir: sel[3], parede: false };
    const selP = paredeSelecionado();
    return selP ? { nome: selP[0], rotulo: rotuloParede(selP[0]), x: selP[2], y: selP[3],
        dir: selP[4], z: selP[5], parede: true, uid: selP[7] } : null;
};
W.officeDonoDir = () => mundo.dono.dir;
W.__arrasto = () => arrastoEdicao ? { arrastou: arrastoEdicao.arrastou, parede: arrastoEdicao.parede, camera: arrastoEdicao.camera, tx: arrastoEdicao.tx, ty: arrastoEdicao.ty, alvoParede: arrastoEdicao.alvoParede } : null;
W.officeParede = () => {
    const def = ROOM_BY_ID[salaVista];
    const r = (palcoEl || container!).getBoundingClientRect();
    return paredeEfetiva(def).map((w: any) => {
        let clientX = 0, clientY = 0;
        const id = (paredePorSala[salaVista] || {})[w[7]];
        try {
            const p = id != null && motorPronto &&
                nitro.roomEngine.getRoomObjectScreenLocation(def.num, id, 20, 1);
            if (p) {
                clientX = r.left + p.x / CANVAS_W * r.width;
                clientY = r.top + p.y / CANVAS_H * r.height;
            }
        } catch (e) { }
        return { nome: w[0], rotulo: rotuloParede(w[0]), x: w[2], y: w[3], dir: w[4],
            z: w[5], uid: w[7], clientX, clientY };
    });
};
W.officePontoPortaCinema = (salaNumero?: number) => {
    const portas = portasCinemaDaVista();
    const porta = salaNumero
        ? portas.find((x: any) => x.acao === 'sala' && x.salaNumero === salaNumero)
        : portas[0];
    if (!porta) return null;
    const p = tileTela(porta.x, porta.y);
    const r = (palcoEl || container!).getBoundingClientRect();
    return { clientX: r.left + p.x / CANVAS_W * r.width,
             clientY: r.top + (p.y - 58) / CANVAS_H * r.height };
};
W.officeTentarPortaCinema = () => tentarPortaCinema();
W.officePainelAcoes = (abrir?: boolean) => {
    painelAcoesAberto = abrir == null ? !painelAcoesAberto : !!abrir;
    desenharPainelAcoes();
    return painelAcoesAberto;
};
W.officePontoTile = (x: number, y: number) => {
    const p = pontoTelaTile(x, y);
    const r = (palcoEl || container!).getBoundingClientRect();
    return { clientX: r.left + p.x / CANVAS_W * r.width,
             clientY: r.top + p.y / CANVAS_H * r.height };
};
W.officeColocarMovel = (nome: string, x: number, y: number, z?: number) => colocarMovel(nome, x, y, z || 0);
W.officeClonarComodo = (nome?: string) => clonarComodoAtual(nome);
W.officeConfigurarSala = (dados: any) => salvarConfigSala(dados || {});
W.officeImportarPlanta = (texto: string, nome?: string) => importarPlantaTexto(texto, nome);
W.officeAlturaMovel = (delta: number) => mudarAlturaSelecionado(delta);
W.officeCatalogo = () => CATALOGO.map((g: any) => ({ grupo: g.grupo, itens: g.itens.map((it: any) => metaItem(it[0])) }))
    .concat([{ grupo: 'Parede', itens: CATALOGO_PAREDE.map((w: any) => ({ nome: w[0], rotulo: w[2], emoji: '🖼️', preco: SIS.precoCatalogo(w[0], w[2], 'Parede') })) }]);
W.officeCriarComodo = (nome: string, tamanho: string, piso: string, parede: string, opcoes?: any) =>
    criarComodo(nome, tamanho, piso, parede, opcoes);
W.officeRenomearComodo = (id: string, nome: string) => renomearComodo(id, nome);
W.officeExcluirComodo = (id: string) => excluirComodo(id);
W.officeDesfazerEdicao = () => desfazerEdicao();
/* personagem do dono: sentar, deitar, acenar, dançar, levantar, roupa */
W.officeDonoAcao = (acao: string, texto?: string) => {
    const dono = mundo.dono;
    const def = ROOM_BY_ID[dono.sala];
    if (acao === 'sentar' || acao === 'deitar') {
        const querCama = acao === 'deitar';
        let melhor: any = null, melhorCaminho = Infinity;
        (def ? def.furni : []).forEach((f: any) => {
            const meta = metaItem(f[0]);
            const ehCama = meta ? meta.deitar : /bed|hammock/.test(f[0]);
            const ehAssento = meta ? meta.sentar : /chair|sofa|bench|seat/.test(f[0]);
            if (querCama ? !ehCama : !ehAssento) return;
            tilesDoMovel(f[6] || 1, f[7] || 1, f[1], f[2], f[3]).forEach(([tx, ty]: any) => {
                if (f[0] === 'cine_platform' && tx !== f[1] + 1 && tx !== f[1] + 2) return;
                const caminho = caminhoTiles(dono.sala, [dono.x, dono.y], [tx, ty]);
                const dist = caminho ? caminho.length + (querCama ? (Math.abs(tx - f[1]) + Math.abs(ty - f[2])) * 10 : 0) : Infinity;
                if (dist < melhorCaminho) { melhorCaminho = dist; melhor = { f, tx, ty }; }
            });
        });
        dono.acao = '';
        if (melhor) {
            const pose = querCama ? 'lay' : 'sit';
            const z = querCama ? 0.8 : Math.max(.5, (melhor.f[4] || 0) + .5);
            const dir = querCama ? (melhor.f[3] + 2) % 8 : melhor.f[3];
            if (dono.x === melhor.tx && dono.y === melhor.ty) {
                dono.caminho = []; dono.deTile = null; dono.paraTile = null; dono.andando = false;
                dono.pose = pose; dono.z = z; dono.dir = dir;
                return querCama ? '🛏️ Você deitou na cama' : '🪑 Você sentou';
            }
            mundo.irDestino(dono, dono.sala, melhor.tx, melhor.ty, pose, dir, z,
                querCama ? 'deitando...' : 'sentando...');
            return querCama ? '🚶 Andando até a cama para deitar...' : '🚶 Andando até o assento para sentar...';
        }
        dono.caminho = []; dono.deTile = null; dono.paraTile = null; dono.andando = false;
        dono.pose = querCama ? 'lay' : 'sit';
        dono.z = querCama ? 0.1 : 0.5;
        dono.dir = 4;
        return querCama ? '😴 Você deitou no chão (não achei cama aqui)' : '🧎 Você sentou no chão (não achei assento aqui)';
    }
    dono.caminho = []; dono.deTile = null; dono.paraTile = null; dono.andando = false;
    if (acao === 'acenar') {
        dono.pose = 'std'; dono.z = 0; dono.acao = 'aceno'; dono.dir = 4;
        W.officeBalaoDono(texto || 'Oi, equipe! 👋');
        if (motorPronto && donoNaSala === dono.sala) {
            const num = ROOM_BY_ID[dono.sala].num;
            const acenar = () => {
                try {
                    nitro.roomEngine.updateRoomObjectUserAction(num, 90,
                        RoomObjectVariable.FIGURE_EXPRESSION, EXPRESSOES.aceno);
                    nitro.roomEngine.updateRoomObjectUserGesture(num, 90, GESTOS.sorriso);
                } catch (e) { }
            };
            acenar(); setTimeout(acenar, 2600);
            mundo.agentes.forEach((a: any) => {
                if (a.sala === dono.sala && a.pose !== 'lay') { a.acao = 'aceno'; a.acaoAte = mundo.simT + 6; }
            });
        }
        return '👋 Você acenou para a equipe';
    }
    if (acao === 'dancar') {
        dono.pose = 'std'; dono.z = 0; dono.acao = 'danca'; dono.dir = 4;
        dono.dancaEstilo = 1 + Math.floor(Math.random() * 4);
        W.officeBalaoDono(texto || 'Vamos dançar! 🪩');
        try { feito('dancas', 1); } catch (e) { }
        som('festa');
        return '🕺 Você está dançando! Toque em Levantar para parar';
    }
    if (acao === 'falar') {
        dono.pose = 'std'; dono.z = 0; dono.acao = 'fala'; dono.dir = 4;
        W.officeBalaoDono(texto || 'Oi, equipe!');
        som('mensagemEnviada');
        return '💬 Você falou em balão';
    }
    dono.pose = 'std'; dono.z = 0; dono.acao = ''; dono.dir = 4;
    return '🧍 Você levantou';
};
W.officeEstilosBalao = () => Object.keys(ESTILOS_BALAO);
W.officeEstiloBalao = (nome?: string) => {
    if (nome && ESTILOS_BALAO[nome]) {
        localStorage.setItem('estiloBalaoDono', nome);
        atualizarOverlay();
    }
    return localStorage.getItem('estiloBalaoDono') || '💬 Branco';
};
W.officeRoupasDono = () => Object.keys(ROUPAS_DONO);
W.officeRoupaDono = (nome?: string) => {
    if (nome && ROUPAS_DONO[nome] != null) {
        try {
            const id = 'roupa-dono:' + nome;
            if (!sistemaDono.roupas.includes(id)) {
                const r = SIS.comprarRoupa(sistemaDono, { id, nome, preco: { moedas: 12 },
                    clube: /coroa/i.test(nome) ? 'hc' : '' });
                if (!r.ok) return '⚠️ ' + r.erro;
                salvarSistemas(); som('loja');
            }
        } catch (e) { }
        localStorage.setItem('roupaDono', nome);
        donoNaSala = ''; // recria o personagem já com a roupa nova
        sincronizarDonoBolt();
    }
    return localStorage.getItem('roupaDono') || '👑 Coroa dourada';
};
/* guarda-roupa da equipe: opções válidas por funcionário (frente de UI usa) */
W.officeGuardaRoupa = () => JSON.parse(JSON.stringify(GUARDA_ROUPA));
W.officeAcessorio = (nome: string, opcao?: string) => {
    const opcoes = GUARDA_ROUPA[nome] || [];
    if (opcao && opcoes.some((o: any) => o.nome === opcao)) {
        try {
            const id = 'acessorio:' + nome + ':' + opcao;
            if (!sistemaDono.roupas.includes(id)) {
                const r = SIS.comprarRoupa(sistemaDono, { id, nome: opcao + ' de ' + nome, preco: { moedas: 8 } });
                if (!r.ok) return '⚠️ ' + r.erro;
                salvarSistemas(); som('loja');
            }
        } catch (e) { }
        localStorage.setItem('acessorio:' + nome, opcao);
        const a = mundo.agentes.find((x: any) => x.info.name === nome);
        if (a) { removerAvatar(a); garantirAvatar(a); }
    }
    return localStorage.getItem('acessorio:' + nome) || (opcoes[0] && opcoes[0].nome) || '';
};
/* balões de conversa: fala do dono e resposta real do funcionário */
W.officeBalaoDono = (texto: string) => {
    mundo.dono.texto = String(texto || '').slice(0, 90);
    mundo.dono.textoAte = Date.now() + 7000;
    atualizarOverlay();
};
W.officeBalaoAgente = (nome: string, texto: string) => {
    const a = mundo.agentes.find((x: any) => x.info.name === nome);
    if (!a) return false;
    a.texto = String(texto || '').slice(0, 90);
    a.balaoTexto = a.texto;
    a.balaoAte = Date.now() + 9000;
    a.acao = 'fala';
    setTimeout(() => { if (a.acao === 'fala') a.acao = ''; }, 4000);
    atualizarOverlay();
    return true;
};
W.__tileTela = (x: number, y: number) => tileTela(x, y);
W.__calibracao = () => calibracaoTela(ROOM_BY_ID[salaVista]);
W.__tileDoToque = (x: number, y: number) => tileDoToque(x, y);
W.__estadoEdicao = () => JSON.parse(JSON.stringify(estadoEdicao));
W.officeIrSala = (id: string) => mostrarSala(id);
W.officeIrParaAndar = (n: number) => { mostrarSala(ANDAR_SALA[n] || 'escritorio'); return n; };
W.officeTrocarAndar = () => {
    const atual = ROOM_BY_ID[salaVista].andar;
    const prox = atual >= 4 ? 1 : atual + 1;
    mostrarSala(ANDAR_SALA[prox]);
    return prox;
};
W.officeOnde = () => mundo.onde();
W.officeNpcs = () => mundo.ondeNpcs();
W.officeLojaDoom = () => { mostrarSala('saguao'); return irComprarLojaDoom(); };
W.officeNpcAbrir = (id: string) => {
    const npc = mundo.npcs.find((n: any) => n.info.def.id === id);
    if (!npc) return false;
    if (npc.sala !== salaVista) mostrarSala(npc.sala);
    return abrirPainelNpc(npc);
};
W.officeNpcInteragir = (id: string, idx: number) => {
    const npc = mundo.npcs.find((n: any) => n.info.def.id === id);
    if (!npc) return false;
    if (npc.sala !== salaVista) mostrarSala(npc.sala);
    npcAberto = npc;
    return escolherOpcaoNpc(idx || 0);
};
W.officeFestaAgora = () => W.officeFesta();
W.officeFesta = () => {
    mostrarSala('festa');
    mundo.festa();
    try { feito('dancas', 1); } catch (e) { }
    som('festa');
};
W.officeCorridaAgora = () => { mostrarSala('quintal'); mundo.corrida(); };

/* ---------- telão de trailers oficiais ----------
   Categorias em português (Marvel, DC, Avatar, Terror, Aventura,
   Era do Gelo, Misturado), um trailer atrás do outro no telão.
   Fora de sessão passa sem som; na sessão, com som e luz apagada.
   Sem internet ou trailer que não carrega: aviso pequeno e volta o
   telão original do jogo mudando de cor, sem travar nada. */
function salvarTrailerCfg() {
    try {
        localStorage.setItem('trailerCinema',
            JSON.stringify({ categoria: trailerCategoria, mudo: trailerMudo }));
    } catch (e) { }
}
function salaTrailerAtual() {
    return ehSalaCinema(salaVista) ? salaVista : sessaoNumero(salaCinemaEscolhida).salaId;
}
function estadoTrailerAtual() {
    const salaId = salaTrailerAtual();
    if (!trailerPorSala[salaId]) {
        const sessao = sessaoDaSala(salaId);
        trailerPorSala[salaId] = { categoria: sessao.categoria, indice: sessao.indice };
    }
    return trailerPorSala[salaId];
}
function sincronizarTrailerAtual() {
    const estado = estadoTrailerAtual();
    trailerCategoria = estado.categoria;
    trailerIndice = estado.indice;
}
function trailerAtual(salaId?: string) {
    if (salaId && ehSalaCinema(salaId)) return filmeDaSala(salaId);
    if (ehSalaCinema(salaVista)) return filmeDaSala(salaVista);
    return filmeDaSala(sessaoNumero(salaCinemaEscolhida).salaId);
}
function avancarTrailerAtual(passo: number) {
    const estado = estadoTrailerAtual();
    const cat = categoriaTrailer(estado.categoria);
    estado.indice = indiceTrailer(cat.trailers, estado.indice, passo);
    sincronizarTrailerAtual();
}
function mandarTelao(cmd: any) {
    try {
        if (telaoFrameEl && telaoFrameEl.contentWindow)
            telaoFrameEl.contentWindow.postMessage(
                Object.assign({ tipo: 'trailer' }, cmd), '*');
    } catch (e) { }
}
function posicionarTelao() {
    if (ehSalaCinema(salaVista) || salaVista === 'saguao' || salaVista === 'corredorCinema')
        atualizarCartazesCategoria();
    if (botaoTrailersEl)
        botaoTrailersEl.style.display =
            (ehSalaCinema(salaVista) || salaVista === 'saguao' ||
             salaVista === 'corredorCinema') && !editando ? 'block' : 'none';
    if (!telaoWrapEl) return;
    const def = ROOM_BY_ID[salaVista];
    const tela = def && (def.furni || []).find((f: any) => f[0] === 'cine_screen');
    const mostrar = ehSalaCinema(salaVista) && motorPronto &&
        (!trailerFalhou || trailerBloqueado) &&
        sessaoCinemaFase !== 'entrando' && tela && (tela[3] || 0) === 0;
    if (telaoWrapEl)
        telaoWrapEl.style.pointerEvents = trailerBloqueado ? 'auto' : 'none';
    if (!mostrar) { telaoWrapEl.style.display = 'none'; return; }
    // encaixe medido no telão original: parede isométrica inclinada
    const p = pontoTelaTile(tela[1], tela[2]);
    const p2 = pontoTelaTile(tela[1] + 1, tela[2]);
    const s = Math.max(.4, (p2.x - p.x) / 32);
    telaoWrapEl.style.left = (p.x - 67 * s) + 'px';
    telaoWrapEl.style.top = (p.y - 180 * s) + 'px';
    telaoWrapEl.style.width = (194 * s) + 'px';
    telaoWrapEl.style.height = (190 * s) + 'px';
    telaoWrapEl.style.display = 'block';
}
function carregarTrailer(comSom: boolean, forcar = false) {
    atualizarCartazesCategoria();
    const t = trailerAtual();
    if (comSom) trailerMudo = false;
    if (!t || trailerFalhou) return;
    salvarTrailerCfg();
    if (ehSalaCinema(salaVista))
        legendaCinema('🎬 ' + nomeSalaCinema(sessaoDaSala(salaVista)) + ' · ' + t.titulo);
    // Mesmo trailer já tocando ou carregando há pouco: só retoma/liga
    // o som. Recarregar reiniciava o buffering e ficava "carregando".
    if (!forcar && trailerCarregadoId === t.id &&
        (trailerTocando || Date.now() - trailerCarregadoEm < 20000)) {
        mandarTelao({ acao: 'tocar', id: t.id, mudo: trailerMudo, volume: 85 });
        desenharPainelTrailers();
        return;
    }
    trailerCarregadoId = t.id;
    trailerCarregadoEm = Date.now();
    trailerBloqueado = false;
    posicionarTelao();
    // Espera o telão aparecer na parede (tamanho de verdade) antes de
    // mandar carregar: player criado escondido/0x0 travava carregando.
    clearTimeout(trailerAgendado);
    const salaDoPedido = salaVista;
    trailerAgendado = setTimeout(() => {
        if (!ehSalaCinema(salaVista) || salaVista !== salaDoPedido) return;
        posicionarTelao();
        mandarTelao({ acao: 'carregar', id: t.id, mudo: trailerMudo,
            volume: sessaoCinemaFase === 'filme' || donoDentroCinema ? 85 : 40 });
    }, 350);
    clearTimeout(trailerTimeout);
    trailerTimeout = setTimeout(() => {
        if (!trailerTocando && ehSalaCinema(salaVista)) {
            // Não some nem fica carregando para sempre: botão grande
            // de tocar no próprio telão + aviso em português.
            trailerBloqueado = true;
            posicionarTelao();
            aviso('▶️ Toque no telão para tocar o trailer com som');
            desenharPainelTrailers();
        }
    }, 18000);
    desenharPainelTrailers();
}
function trailerErro(codigo: any) {
    trailerTocando = false;
    trailerErrosSeguidos++;
    // trailer que o estúdio não deixa incorporar: pula para o próximo
    if ((codigo === 101 || codigo === 150 || codigo === 153) &&
        trailerErrosSeguidos < 4) {
        // incorporação barrada neste trailer: próximo da categoria;
        // o painel mantém o link oficial deste no YouTube
        avancarTrailerAtual(1);
        carregarTrailer(true, true);
        return;
    }
    if (trailerErrosSeguidos >= 3 || codigo === 'sem-internet') {
        trailerFalhou = true;
        posicionarTelao();
        if (ehSalaCinema(salaVista)) aviso('📡 Sem internet para os trailers agora — telão do jogo de volta');
        if (sessaoCinemaFase === 'filme') legendaCinema(LEGENDAS_CINEMA[0]);
        desenharPainelTrailers();
    }
}
function aoReceberTelao(ev: MessageEvent) {
    if (!telaoFrameEl || ev.source !== telaoFrameEl.contentWindow) return;
    const msg: any = ev.data;
    if (!msg || msg.tipo !== 'telao') return;
    // evento atrasado do trailer anterior não derruba o atual
    if (msg.id && trailerCarregadoId && msg.id !== trailerCarregadoId &&
        msg.evento !== 'pronto') return;
    if (msg.evento === 'pronto') {
        trailerPronto = true;
        if (ehSalaCinema(salaVista) && !trailerFalhou) carregarTrailer(true);
    } else if (msg.evento === 'tocando') {
        trailerTocando = true;
        trailerBloqueado = false;
        trailerErrosSeguidos = 0;
        clearTimeout(trailerTimeout);
        posicionarTelao();
        desenharPainelTrailers();
    } else if (msg.evento === 'bloqueado' || msg.evento === 'demorou') {
        trailerTocando = false;
        trailerBloqueado = true;
        posicionarTelao();
        if (ehSalaCinema(salaVista))
            aviso('▶️ Toque no telão para tocar o trailer com som');
        desenharPainelTrailers();
    } else if (msg.evento === 'toque-tocar') {
        trailerBloqueado = false;
        trailerMudo = false;
        posicionarTelao();
    } else if (msg.evento === 'pausado') {
        trailerTocando = false;
        desenharPainelTrailers();
    } else if (msg.evento === 'terminou') {
        trailerTocando = false;
        avancarTrailerAtual(1);
        if (ehSalaCinema(salaVista)) {
            // intervalo com propaganda dos outros cômodos entre trailers
            if (sessaoCinemaFase === 'filme') intervaloCinema();
            carregarTrailer(true, true);
        }
    } else if (msg.evento === 'erro') trailerErro(msg.codigo);
}
/* Cartazes de filme na parede: item novo a partir do cartaz original
   do jogo (mesma moldura, tamanho e inclinação aprovados), com o
   cartaz oficial do filme dentro. Só o principal troca junto com o
   trailer — inclusive no Misturado; os outros ficam variados. */
function atualizarCartazesCategoria() {
    const t = trailerAtual();
    if (!t || !t.cartaz) return;
    cartazFilmeAtual = t;
    SESSOES_CINEMA.forEach((sessao: any) => {
        const filme = filmeDaSala(sessao.salaId);
        if (filme && quartosCriados.has(sessao.salaId) &&
            cartazAplicadoNaSala[sessao.salaId] !== filme.cartaz)
            reconstruirFurni(sessao.salaId);
    });
}
let fantasiaCinemaAtual = '';
function aplicarFantasiaCinema() {
    const f = fantasiaDaCategoria(trailerCategoria);
    if (!f || fantasiaCinemaAtual === f.rotulo) return;
    fantasiaCinemaAtual = f.rotulo;
    [['heroi-cinema', f.heroi], ['heroina-cinema', f.heroina]].forEach(([id, figura]: any) => {
        const n = npcPorId(id);
        if (!n || n.info.figure === figura) return;
        n.info.figure = figura;
        removerAvatar(n);
        garantirAvatar(n);
    });
}
function escolherCategoriaTrailer(id: string) {
    const estado = estadoTrailerAtual();
    estado.categoria = id;
    estado.indice = 0;
    sincronizarTrailerAtual();
    atualizarCartazesCategoria();
    aplicarFantasiaCinema();
    trailerFalhou = false;
    trailerErrosSeguidos = 0;
    salvarTrailerCfg();
    const cat = categoriaTrailer(id);
    const sessao = sessaoDaSala(salaTrailerAtual());
    if (!ehSalaCinema(salaVista)) {
        aviso('🎬 ' + nomeSalaCinema(sessao) + ' agora passa ' + cat.nome +
            '. Compre o bilhete dessa sala na bilheteria');
        desenharPainelTrailers();
        return;
    }
    posicionarTelao();
    carregarTrailer(true, true); // ele escolheu: toca com som
    aviso(cat.icone + ' Trailers de ' + cat.nome + ' na ' + nomeSalaCinema(sessao) + '!');
}
function acaoTrailer(acao: string) {
    sincronizarTrailerAtual();
    const cat = categoriaTrailer(trailerCategoria);
    if (acao === 'fechar') { painelTrailersAberto = false; desenharPainelTrailers(); }
    else if (acao === 'anterior' || acao === 'proximo') {
        trailerFalhou = false; trailerErrosSeguidos = 0;
        avancarTrailerAtual(acao === 'proximo' ? 1 : -1);
        if (!ehSalaCinema(salaVista)) {
            aviso('🎟️ Entre numa sala pelo corredor para ver os trailers');
            desenharPainelTrailers();
            return;
        }
        posicionarTelao();
        carregarTrailer(true, true);
    } else if (acao === 'pausar-tocar') {
        if (trailerTocando) mandarTelao({ acao: 'pausar' });
        else {
            trailerFalhou = false; trailerErrosSeguidos = 0;
            if (!ehSalaCinema(salaVista)) {
                aviso('🎟️ Entre numa sala pelo corredor para ver os trailers');
                desenharPainelTrailers();
                return;
            }
            posicionarTelao();
            trailerBloqueado = false;
            mandarTelao({ acao: 'tocar', id: trailerAtual() ? trailerAtual().id : '',
                mudo: false, volume: 85 });
            trailerMudo = false;
            if (!trailerPronto) carregarTrailer(true, true);
        }
    } else if (acao === 'abrir-youtube') {
        const atual = trailerAtual();
        if (atual) {
            const url = 'https://www.youtube.com/watch?v=' + atual.id;
            try {
                if ((window as any).Android && (window as any).Android.openExternal)
                    (window as any).Android.openExternal(url);
                else window.open(url, '_blank');
            } catch (e) { window.open(url, '_blank'); }
        }
    } else if (acao === 'som') {
        trailerMudo = !trailerMudo;
        salvarTrailerCfg();
        mandarTelao({ acao: 'som', mudo: trailerMudo, volume: 85 });
        desenharPainelTrailers();
    } else if (acao === 'tela-cheia') {
        try {
            if (document.fullscreenElement) document.exitFullscreen();
            else if (telaoWrapEl && telaoWrapEl.requestFullscreen)
                telaoWrapEl.requestFullscreen().catch(() =>
                    aviso('⛶ Tela cheia não abriu neste aparelho'));
        } catch (e) { aviso('⛶ Tela cheia não abriu neste aparelho'); }
    } else if (acao === 'sessao') {
        painelTrailersAberto = false;
        desenharPainelTrailers();
        donoDentroCinema = false;
        salaCinemaEscolhida = 1;
        mostrarSala('saguao', { x: 6, y: 3, dir: 0 });
        mundo.sessaoCinema();
        iniciarSessaoCinemaVisual();
        aviso(ingressoValido(1)
            ? '🎟️ Sessão da equipe na Sala 1: seu bilhete já vale, passe pela catraca'
            : '🎟️ Sessão da equipe na Sala 1: compre o bilhete da Sala 1 com o Enzo');
    } else if (acao === 'encerrar') encerrarSessaoCinema();
    else if (acao === 'audio-dublado' || acao === 'audio-legendado') {
        SIS.cinemaEstado(sistemaDono).audio = acao === 'audio-dublado' ? 'dublado' : 'legendado';
        salvarSistemas();
        if (acao === 'audio-dublado') legendaCinema('');
        aviso(acao === 'audio-dublado' ? '🎧 Sessão dublada' : '💬 Sessão legendada');
        desenharPainelTrailers();
    }
}
function infoCinemaDono() {
    try {
        const c = SIS.cinemaEstado(sistemaDono);
        const top = SIS.rankingCinema(sistemaDono, 1)[0];
        return '👑 Dono VIP · 🎟️ Clube: ' + c.carimbos + '/5 carimbos' +
            (c.gratis ? ' · ' + c.gratis + ' grátis' : '') +
            ' · ' + (c.audio === 'dublado' ? '🎧 dublada' : '💬 legendada') +
            (top ? ' · 🏆 ' + escHtml(top.nome) + ' (' + top.sessoes + ')' : '');
    } catch (e) { return ''; }
}
function desenharPainelTrailers() {
    if (!painelTrailersEl) return;
    painelTrailersEl.style.display = painelTrailersAberto ? 'block' : 'none';
    if (!painelTrailersAberto) return;
    sincronizarTrailerAtual();
    const cat = categoriaTrailer(trailerCategoria);
    const t = trailerAtual();
    const sessaoPainel = sessaoDaSala(salaTrailerAtual());
    const listaSessoes = SESSOES_CINEMA.map((x: any) => {
        const f = filmeDaSala(x.salaId);
        return nomeSalaCinema(x) + ' ' + x.horario + ' ' + (f ? f.titulo : '');
    }).join(' · ');
    const chip = (c: any) =>
        '<button data-categoria="' + c.id + '" style="' +
        (c.id === trailerCategoria ? BTN_VERDE : BTN) +
        ';flex:1;white-space:nowrap;padding:7px 4px;font-size:12px">' +
        c.icone + ' ' + escHtml(c.nome) + '</button>';
    painelTrailersEl.innerHTML =
        '<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">' +
        '<div style="flex:1;font-size:14px;font-weight:900">🎬 ' + nomeSalaCinema(sessaoPainel) +
        ' · ' + sessaoPainel.horario + ' · telão</div>' +
        '<button data-trailer-acao="fechar" style="' + BTN + '">✖ Fechar</button></div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:7px">' +
        todasCategoriasTrailer().map(chip).join('') + '</div>' +
        '<div style="font-size:12px;color:#e8dcc0;margin-bottom:7px">' +
        (trailerFalhou
            ? '📡 Sem internet para os trailers agora. Toque numa categoria para tentar de novo.'
            : trailerBloqueado
            ? '▶️ O Android segurou o som automático: toque no botão grande do telão, ou em Tocar aqui. Filme: <b>' +
              escHtml(t ? t.titulo : '') + '</b>'
            : (trailerTocando ? '▶️ Passando agora: ' : '⏸️ No telão: ') +
              '<b>' + escHtml(t ? t.titulo : '') + '</b> · ' + cat.icone + ' ' +
              escHtml(cat.nome) + ' (' + (trailerIndice + 1) + '/' + cat.trailers.length + ')') +
        '</div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
        '<button data-trailer-acao="anterior" style="' + BTN + ';flex:1">⏮ Anterior</button>' +
        '<button data-trailer-acao="pausar-tocar" style="' + BTN_VERDE + ';flex:1">' +
        (trailerTocando ? '⏸ Pausar' : '▶ Tocar') + '</button>' +
        '<button data-trailer-acao="proximo" style="' + BTN + ';flex:1">Próximo ⏭</button>' +
        '<button data-trailer-acao="som" style="' + BTN + ';flex:1">' +
        (trailerMudo ? '🔇 Sem som' : '🔊 Com som') + '</button>' +
        '<button data-trailer-acao="tela-cheia" style="' + BTN + ';flex:1">⛶ Tela cheia</button>' +
        '</div>' +
        '<div style="display:flex;gap:6px;margin-top:6px">' +
        '<button data-trailer-acao="pausar-tocar" style="' + BTN_VERDE +
        ';flex:2;padding:12px 6px;font-size:15px">' +
        (trailerTocando ? '⏸ Pausar trailer' : '▶ Tocar trailer com som') + '</button>' +
        '<button data-trailer-acao="abrir-youtube" style="' + BTN +
        ';flex:1;padding:12px 6px">▶ Trailer oficial no YouTube</button></div>' +
        '<div style="display:flex;gap:6px;margin-top:6px">' +
        (sessaoCinemaFase === 'filme' || sessaoCinemaFase === 'entrando'
            ? '<button data-trailer-acao="encerrar" style="' + BTN + ';flex:1">💡 Encerrar sessão</button>'
            : '<button data-trailer-acao="sessao" style="' + BTN_VERDE + ';flex:1">🎟️ Começar sessão com a equipe</button>') +
        '</div>' +
        '<div style="font-size:13px;font-weight:900;margin:8px 0 5px">🎬 Eventos do cinema</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:5px">' +
        [['estreia','🌟 Estreia'],['bomboniere','🍿 Bomboniere'],['vip','👑 Sala VIP'],
         ['terror','👻 Meia-noite'],['maratona','🎞️ Maratona'],['aniversario','🎂 Aniversário'],
         ['celular','📱 Celular'],['faxina','🧹 Faxina'],['projetor','📽️ Projetor'],
         ['premiado','🏆 Premiado'],['preferencial','♿ Preferencial'],['cartaz','🖼️ Cartaz novo'],
         ['convidados','👑 Convidados'],['lembrancas','🎁 Lembranças'],['heroi','🦸 Foto herói'],
         ['intervalo','📣 Intervalo'],['premiacao','🏆 Premiação'],['ranking','👑 Ranking']]
            .map(([id, rot]) => '<button data-evento="' + id + '" style="' + BTN + ';padding:7px 2px;font-size:12px">' + rot + '</button>').join('') +
        '</div>' +
        '<div style="font-size:11px;color:#ffe9a8;margin-top:7px">' + infoCinemaDono() + '</div>' +
        '<div style="display:flex;gap:6px;margin-top:6px">' +
        '<button data-trailer-acao="audio-dublado" style="' + BTN + ';flex:1">🎧 Dublada</button>' +
        '<button data-trailer-acao="audio-legendado" style="' + BTN + ';flex:1">💬 Legendada</button>' +
        '<button data-evento="convidados" style="' + BTN_VERDE + ';flex:1">👑 Liberar convidados</button></div>' +
        '<div style="font-size:11px;color:#ffe9a8;margin-top:7px">🎬 6 salas + 2 VIPs ao mesmo tempo: ' +
        escHtml(listaSessoes) + '</div>' +
        '<div style="font-size:10.5px;color:#cbbfa5;margin-top:6px">Trailers oficiais dos canais dos estúdios no YouTube, um atrás do outro em cada sala. Precisa de internet.</div>';
}
W.officeTrailers = () => {
    sincronizarTrailerAtual();
    return {
        categoria: trailerCategoria, indice: trailerIndice,
        titulo: trailerAtual() ? trailerAtual().titulo : '',
        tocando: trailerTocando, pronto: trailerPronto, bloqueado: trailerBloqueado,
        carregadoId: trailerCarregadoId,
        falhou: trailerFalhou, mudo: trailerMudo,
        categorias: todasCategoriasTrailer().map((c: any) => c.nome),
        cartaz: cartazFilmeAtual ? cartazFilmeAtual.cartaz : '',
        salaVista, salaEscolhida: salaCinemaEscolhida,
        sessoes: SESSOES_CINEMA.map((x: any) => {
            const f = filmeDaSala(x.salaId);
            return { sala: x.numero, nome: nomeSalaCinema(x), vip: !!x.vip,
                salaId: x.salaId, horario: x.horario, portaX: x.portaX,
                filme: f ? f.titulo : '', cartaz: f ? f.cartaz : '' };
        }),
        banheiros: BANHEIROS_CINEMA.map((b: any) => ({ ...b })),
        bilhete: { valido: ingressoValido(), sala: donoIngressoSala,
            nomeSala: donoIngressoSala ? nomeSalaNumero(donoIngressoSala) : '',
            filme: donoIngressoFilme, horario: donoIngressoHorario },
    };
};
W.officeCinemaSeisSalas = () => W.officeTrailers();
W.officeCinemaComprarSala = (numero: number, acao?: string) => {
    salaCinemaEscolhida = Math.max(1, Math.min(8, numero || 1));
    bilheteriaEscolha.tipo = sessaoNumero(salaCinemaEscolhida).vip ? 'vip' : 'comum';
    const npc = npcPorId('bilheteiro');
    if (!npc) return false;
    abrirPainelBilheteria(npc);
    if (acao) acaoBilheteria(acao);
    return W.officeTrailers();
};
W.officeCinemaEntrar = () => tentarPortaCinema();
W.officeCinemaSala = (numero: number) => {
    // prévia/teste: entra direto na sala para conferir filme e pôster
    const sessao = sessaoNumero(numero);
    const filme = filmeDaSala(sessao.salaId);
    donoIngresso = true;
    donoIngressoSessao = sessaoCinemaId;
    donoIngressoSala = sessao.numero;
    donoIngressoFilme = filme ? filme.titulo : '';
    donoIngressoHorario = sessao.horario;
    salaCinemaEscolhida = sessao.numero;
    mostrarSala(sessao.salaId, { x: 2, y: 2, dir: 4 }, true);
    return W.officeTrailers();
};
W.officeEscolherTrailer = (id: string) => escolherCategoriaTrailer(id);
W.officeAcaoTrailer = (acao: string) => acaoTrailer(acao);

/* ---------- sessão de cinema funcionando ----------
   Bilheteria no saguão (Enzo), equipe pega pipoca, senta nos bancos
   vermelhos, luz apaga, cortina verde-azulada abre, telão ligado,
   legenda pequena embaixo e créditos no fim. */
// fases: livre | entrando | filme | creditos
const LEGENDAS_CINEMA = [
    '🎬 O filme começou! Boa sessão, equipe!',
    '— Aventura à vista, capitão!',
    '— Segura a pipoca que lá vem a cena boa!',
    '— A equipe unida vence qualquer desafio!',
    '— Que trilha sonora bonita...',
];
function definirEstadoCinema(cortina: number, tela: number) {
    SESSOES_CINEMA.forEach((sessao: any) => {
        const def = ROOM_BY_ID[sessao.salaId];
        if (!def) return;
        (def.furniBase || []).forEach((f: any) => {
            if (f[0] === 'cine_curtain') f[5] = cortina;
            if (f[0] === 'cine_screen') f[5] = tela;
        });
        aplicarCamada(def);
        if (quartosCriados.has(sessao.salaId)) reconstruirFurni(sessao.salaId);
    });
}
function legendaCinema(texto: string) {
    if (!legendaEl) return;
    let legendada = true;
    try { legendada = SIS.cinemaEstado(sistemaDono).audio !== 'dublado'; } catch (e) { }
    legendaEl.textContent = texto;
    legendaEl.style.display = texto && ehSalaCinema(salaVista) && legendada ? 'block' : 'none';
}
function vencerIngressoCinema() {
    if (donoIngresso) aviso('🎟️ A sessão acabou e seu ingresso venceu. Para a próxima, compre outro');
    donoIngresso = false;
    donoIngressoSessao = 0;
    donoIngressoSala = 0;
    donoIngressoFilme = '';
    donoIngressoHorario = '';
    sessaoCinemaId++;
}
/* ===== Eventos do cinema 1 a 12 (Crystian, 27/12/2026) ===== */
function npcPorId(id: string): any { return mundo.npcs.find((n: any) => n.info.def.id === id); }
function mandarNpc(id: string, sala: string, x: number, y: number, dir: number, texto: string, espera = 20) {
    const n = npcPorId(id); if (!n) return;
    n.espera = espera; n.destinoAcao = ''; n.parceiroSocial = null;
    mundo.irDestino(n, sala, x, y, 'std', dir, 0, texto);
}
function falarNpc(id: string, texto: string) { const n = npcPorId(id); if (n) n.texto = texto; }
let ultimoEventoCinema = '';
/* ===== Cinema do dono: voucher VIP, convidados, loja real ===== */
function registrarSessaoDonoCinema(usarGratis: boolean) {
    try {
        const r = SIS.registrarSessaoCinema(sistemaDono, sistemaDono.nome, { usarGratis });
        salvarSistemas();
        if (r.ganhouGratis) setTimeout(() =>
            aviso('🎟️ Clube do cinema: 5 sessões! Você ganhou uma sessão grátis 👑'), 3200);
        return r;
    } catch (e) { return null; }
}
function donoPresenteCinema() {
    return mundo.dono.sala === 'saguao' || mundo.dono.sala === 'corredorCinema' ||
        ehSalaCinema(mundo.dono.sala);
}
const CONVIDADOS_CINEMA = ['carol-espectadora', 'andre-espectador', 'maya-turista', 'lucas-turista',
    'julia-amiga', 'manu-amiga', 'vitor-jogador', 'larissa-jogadora'];
const POLTRONAS_CONVIDADOS = [[5, 6], [6, 6], [13, 6], [14, 6], [5, 9], [6, 9], [13, 9], [14, 9]];
const POLTRONAS_CONVIDADOS_VIP = [[3, 6], [4, 6], [8, 6], [11, 6], [16, 6], [17, 6], [3, 9], [16, 9]];
// Sessão só para convidados: com o dono na bilheteria, os 8 entram de
// graça e são tratados muito bem; sem o dono, pagam ingresso normal.
function liberarConvidadosCinema() {
    const regra = SIS.convidadoCinema(donoPresenteCinema());
    if (!regra.gratis) return convidadoPagaCinema();
    const sessaoConvidados = sessaoNumero(donoIngressoSala || salaCinemaEscolhida);
    falarNpc('bilheteiro', 'Convidados do dono: tudo por conta da casa! 👑');
    falarNpc('porteiro', 'Catraca liberada para os convidados do dono! 🍿');
    falarNpc('orientador-cinema', 'Convidados, eu levo vocês até a ' +
        nomeSalaCinema(sessaoConvidados) + '! 🧭');
    definirCancela(true); som('porta');
    const poltronas = sessaoConvidados.vip ? POLTRONAS_CONVIDADOS_VIP : POLTRONAS_CONVIDADOS;
    const reais = [...visitantes.values()].slice(0, 8);
    reais.forEach((v: any, i: number) => {
        const [x, y] = poltronas[i];
        v.sala = sessaoConvidados.salaId; v.x = x; v.y = y; v.dir = 0; v.pose = 'sit'; v.z = 0.64;
        v.texto = 'convidado VIP do dono 👑'; v.item = 73;
        SIS.registrarSessaoCinema(sistemaDono, v.nome, {});
    });
    CONVIDADOS_CINEMA.slice(reais.length).forEach((id, j) => {
        const i = reais.length + j;
        const [x, y] = poltronas[i];
        const n = npcPorId(id); if (!n) return;
        n.espera = 40; n.parceiroSocial = null; n.itemDestino = 73;
        mundo.irDestino(n, sessaoConvidados.salaId, x, y, 'sit', 0, 0.64,
            'convidado VIP do dono, entrada de graça! 👑');
        SIS.registrarSessaoCinema(sistemaDono, n.info.name, {});
    });
    SIS.cinemaEstado(sistemaDono).convidadosLiberados += 8;
    salvarSistemas();
    setTimeout(() => definirCancela(false), 4000);
    aviso('👑 Sessão só para convidados: os 8 entraram de graça na ' + nomeSalaCinema(sessaoConvidados) + ' com você presente!');
    atualizarOverlay();
    return { ok: true, gratis: true, convidados: 8 };
}
function convidadoPagaCinema() {
    // sem o dono no cinema, convidado paga ingresso normal com o Enzo
    const n = npcPorId('carol-espectadora');
    if (n) {
        n.espera = 24; n.parceiroSocial = null;
        mundo.irDestino(n, 'saguao', 3, 3, 'std', 0, 0,
            'o dono não está... vou pagar meu ingresso 🎟️');
        n.inventario = n.inventario || [];
        n.inventario.push({ item: 'ingresso', nome: 'Ingresso pago' });
    }
    falarNpc('bilheteiro', 'Sem o dono aqui, ingresso normal: pagando, entra! 🎟️');
    som('moeda');
    aviso('🎟️ Dono fora do cinema: convidado paga ingresso normal na bilheteria.');
    return { ok: true, gratis: false };
}
// NPC comprando de verdade: vai até quem vende, paga, recebe o item
// no inventário dele e segura na mão. Vale para toda venda da cidade.
function npcComprarProduto(compradorId: string, vendedorId: string, produto: any) {
    const comprador = npcPorId(compradorId), vendedor = npcPorId(vendedorId);
    if (!comprador || !vendedor || !produto) return false;
    comprador.espera = 26; comprador.parceiroSocial = null;
    const destinoCompra = vendedor.info.def.lojaDoom
        ? [17, LOJA_DOOM.clienteY] // frente do balcão da loja física
        : [Math.max(0, vendedor.x - 1), vendedor.y + 1];
    mundo.irDestino(comprador, vendedor.sala,
        destinoCompra[0], destinoCompra[1], 'std', 0, 0,
        'quero comprar: ' + produto.nome + ' 🪙');
    setTimeout(() => {
        vendedor.texto = 'pagamento recebido! Aqui está: ' + produto.nome + ' 🎁';
        vendedor.acao = 'aceno'; vendedor.acaoAte = mundo.simT + 4;
        comprador.inventario = comprador.inventario || [];
        comprador.inventario.push({ item: produto.item, nome: produto.nome });
        comprador.item = 80;
        comprador.texto = 'comprei e recebi: ' + produto.nome + '! 🎁';
        som('loja');
        atualizarOverlay();
    }, 3500);
    return true;
}
const PROPAGANDAS_CINEMA = [
    '📣 Intervalo: café quentinho na Cafeteria com a Bia! ☕',
    '📣 Intervalo: prato do dia no Restaurante com o Rafa! 🍽️',
    '📣 Intervalo: lembranças do filme com a Lara no saguão! 🎁',
    '📣 Intervalo: foto com o Capitão Estrela no saguão! 🦸',
    '📣 Intervalo: treino na Academia com o Bruno! 🏋️',
    '📣 Intervalo: livro novo na Biblioteca com a Alice! 📚',
];
function intervaloCinema() {
    try {
        const c = SIS.cinemaEstado(sistemaDono);
        const texto = PROPAGANDAS_CINEMA[c.intervalos % PROPAGANDAS_CINEMA.length];
        c.intervalos++; salvarSistemas();
        legendaCinema(texto);
        falarNpc('projecionista', 'intervalo com propaganda! já volta o trailer 📣');
        aviso(texto);
        return texto;
    } catch (e) { return ''; }
}
function premiacaoEquipe() {
    const nomes = EQUIPE.map((e: any) => e.name);
    const vencedor = SIS.funcionarioDoMes(sistemaDono, nomes);
    salvarSistemas();
    const agente = mundo.agentes.find((a: any) => a.info.name === vencedor);
    if (agente) {
        agente.emSessao = false; agente.etapasCinema = [];
        mundo.irDestino(agente, 'saguao', 9, 7, 'std', 4, 0,
            'funcionário do mês! 🏆 obrigado, equipe!');
        agente.acao = 'respeito'; agente.acaoAte = mundo.simT + 12;
        agente.item = 80;
        const estado = sistemasEquipe[vencedor];
        if (estado) { SIS.entregarProduto(estado, { item: 'habbo20_c20_trophygold', nome: 'Troféu de funcionário do mês', moedas: 0, gratis: true }); salvarSistemas(); }
    }
    mandarNpc('fotografo', 'saguao', 11, 9, 0, 'foto do funcionário do mês! 📸', 28);
    mandarNpc('heroi-cinema', 'saguao', 7, 9, 2, 'parabéns, campeão! 🦸', 28);
    falarNpc('bilheteiro', 'premiação no tapete vermelho! 🏆');
    som('aplauso');
    aviso('🏆 Premiação da equipe: ' + vencedor + ' é o funcionário do mês, troféu no inventário dele!');
    return vencedor;
}
function eventoCinema(tipo: string) {
    ultimoEventoCinema = tipo;
    painelTrailersAberto = false; desenharPainelTrailers();
    const fila: [string, number, number][] = [['carol-espectadora', 9, 4], ['andre-espectador', 10, 4],
        ['maya-turista', 11, 4], ['lucas-turista', 12, 4], ['julia-amiga', 13, 4], ['manu-amiga', 9, 5], ['vitor-jogador', 10, 5]];
    if (tipo === 'estreia') {
        fila.forEach(([id, x, y], i) => mandarNpc(id, 'saguao', x, y, 6,
            ['cheguei arrumada para a estreia! 🌟', 'tapete vermelho, que chique!', 'quero ver o cartaz novo!',
             'foto minha, Igor! 📸', 'estreia é o melhor dia!', 'cheguei cedo para a fila!', 'hoje é noite de gala!'][i], 26));
        mandarNpc('fotografo', 'saguao', 8, 6, 2, 'olha para a câmera! 📸', 26);
        falarNpc('porteiro', 'estreia hoje! fila pela catraca do corredor 🎟️');
        falarNpc('bilheteiro', 'ingressos da estreia aqui! 🎬');
        aviso('🌟 Estreia: tapete vermelho, fila grande, fotógrafo e cartaz novo no saguão!');
    } else if (tipo === 'bomboniere') {
        mandarNpc('julia-amiga', 'saguao', 8, 4, 0, 'pipoca grande, por favor! 🍿', 22);
        mandarNpc('manu-amiga', 'saguao', 10, 4, 0, 'um refrigerante bem gelado 🥤', 22);
        mandarNpc('vitor-jogador', 'saguao', 8, 5, 0, 'combo com desconto, Enzo!', 22);
        mandarNpc('larissa-jogadora', 'saguao', 10, 5, 0, 'chocolate para o filme 🍫', 22);
        falarNpc('bilheteiro', 'combo: pipoca grande + refri + chocolate com desconto!');
        npcComprarProduto('vitor-jogador', 'bilheteiro',
            { item: 'cine_bigcorn', nome: 'Combo bomboniere', moedas: 14 });
        aviso('🍿 Bomboniere completa! Toque no Enzo para o combo com desconto.');
    } else if (tipo === 'vip') {
        const sessaoVip = sessaoNumero(7);
        const filmeVip = filmeDaSala(sessaoVip.salaId);
        donoIngresso = true; donoIngressoSessao = sessaoCinemaId;
        donoIngressoSala = 7; donoIngressoFilme = filmeVip ? filmeVip.titulo : '';
        donoIngressoHorario = sessaoVip.horario; salaCinemaEscolhida = 7;
        mandarNpc('kaique-socio', 'cinemaVip1', 16, 9, 0, 'poltrona VIP é outro nível 👑', 28);
        mandarNpc('isabela-visitante', 'cinemaVip1', 11, 9, 0, 'garçom, um suco por favor!', 28);
        mandarNpc('garcom-vip1', 'cinemaVip1', 9, 11, 2, 'pedido VIP chegando! 🍽️', 24);
        falarNpc('porteiro', 'ingresso da Sala VIP 1 conferido, catraca liberada 👑');
        aviso('👑 Sala VIP 1: paredes pretas, poltronas maiores, garçom na sala e seu bilhete VIP vale nesta sessão.');
    } else if (tipo === 'terror') {
        trailerPorSala.cinema4 = { categoria: 'terror', indice: 0 };
        salaCinemaEscolhida = 4; sincronizarTrailerAtual();
        atualizarCartazesCategoria();
        mandarNpc('carol-espectadora', 'cinema4', 7, 7, 0, 'ai, que medo! 👻', 28);
        mandarNpc('andre-espectador', 'cinema4', 8, 7, 0, 'segura minha mão! 😱', 28);
        falarNpc('seguranca-cinema', 'Sala 4, meia-noite: de olho em tudo 🛡️');
        if (sessaoEscuroEl) sessaoEscuroEl.style.display = ehSalaCinema(salaVista) ? 'block' : 'none';
        aviso('👻 Meia-noite de terror na Sala 4: luz baixa, gente com medo e a Fabiana de olho. Entre pela catraca!');
    } else if (tipo === 'maratona') {
        trailerPorSala.cinema = { categoria: 'misturado', indice: 0 };
        salaCinemaEscolhida = 1; sincronizarTrailerAtual();
        atualizarCartazesCategoria();
        fila.slice(0, 4).forEach(([id], i) => mandarNpc(id, 'cinema', 7, 5 + i * 2, 0, 'maratona na Sala 1: não saio! 🎞️', 32));
        aviso('🎞️ Maratona na Sala 1: trailers seguidos sem sair. Pausa para banheiro: saia e volte pela catraca na mesma sessão!');
    } else if (tipo === 'aniversario') {
        mandarNpc('manu-amiga', 'saguao', 12, 8, 6, 'hoje é meu aniversário! 🎂', 28);
        mandarNpc('julia-amiga', 'saguao', 11, 8, 2, 'parabéns para você! 🎉', 28);
        mandarNpc('vitor-jogador', 'saguao', 13, 8, 6, 'parabéns! 🎉', 28);
        mandarNpc('larissa-jogadora', 'saguao', 11, 9, 2, 'muitas felicidades! 🎂', 28);
        mandarNpc('fotografo', 'saguao', 12, 10, 0, 'foto com a equipe! 📸', 28);
        falarNpc('bilheteiro', 'parabéns antes do trailer! 🎂');
        aviso('🎂 Aniversário no cinema: parabéns no saguão e foto com a equipe!');
    } else if (tipo === 'celular') {
        mandarNpc('vitor-jogador', 'cinema', 9, 7, 0, 'alô? tô no cinema! 📱', 10);
        setTimeout(() => mundo.simularBagunca('vitor-jogador', 'celular tocando na sessão'), 2500);
        aviso('📱 Celular tocando na sessão: a segurança vai avisar e expulsar se repetir.');
    } else if (tipo === 'faxina') {
        mandarNpc('camareira', 'cinema', 7, 6, 2, 'limpando a pipoca do chão 🧹', 26);
        mandarNpc('projecionista', 'cinema', 10, 12, 6, 'ajudando na faxina!', 26);
        falarNpc('seguranca-cinema', 'sala limpa para a próxima sessão 🛡️');
        aviso('🧹 Faxina depois da sessão: Dona Rosa e Rui limpando antes da próxima.');
    } else if (tipo === 'projetor') {
        falarNpc('projecionista', 'o projetor falhou! já conserto 📽️');
        falarNpc('carol-espectadora', 'cadê o filme?!');
        falarNpc('andre-espectador', 'a tela tá falhando!');
        falarNpc('maya-turista', 'Rui, conserta logo!');
        let falhas = 0;
        const timer = setInterval(() => {
            falhas++;
            definirEstadoCinema(1, falhas % 2 ? 0 : 3);
            if (falhas >= 6) {
                clearInterval(timer);
                definirEstadoCinema(1, 3);
                falarNpc('projecionista', 'projetor consertado! 📽️');
                aviso('📽️ Projetor consertado pelo Rui. Boa sessão!');
            }
        }, 700);
        aviso('📽️ Projetor quebrando: tela falhando e o Rui consertando.');
    } else if (tipo === 'premiado') {
        mandarNpc('maya-turista', 'saguao', 10, 7, 4, 'ganhei o ingresso premiado! 🏆', 28);
        mandarNpc('fotografo', 'saguao', 12, 7, 6, 'foto da ganhadora! 📸', 28);
        falarNpc('bilheteiro', 'bilhete sorteado: pipoca grátis! 🍿');
        aviso('🏆 Ingresso premiado: Maya ganhou pipoca grátis e foto no saguão!');
    } else if (tipo === 'preferencial') {
        mandarNpc('cida-hospede', 'saguao', 3, 3, 0, 'fila preferencial, obrigada! 👵', 26);
        mandarNpc('paula-mae', 'saguao', 3, 4, 0, 'preferencial para gestante 🤰', 26);
        mandarNpc('mel-filha', 'saguao', 3, 5, 0, 'criança também passa na frente!', 26);
        falarNpc('bilheteiro', 'preferencial primeiro: idoso, gestante e criança 🎟️');
        aviso('♿ Fila preferencial na bilheteria: Dona Cida, Paula e Mel na frente!');
    } else if (tipo === 'convidados') {
        liberarConvidadosCinema();
    } else if (tipo === 'lembrancas') {
        mandarNpc('julia-amiga', 'saguao', 14, 5, 0, 'quero a camiseta do filme! 👕', 26);
        mandarNpc('vitor-jogador', 'saguao', 16, 5, 0, 'o boneco do herói é meu! 🧸', 26);
        npcComprarProduto('julia-amiga', 'vendedora-lembrancas',
            { item: 'boutique_clothingpile', nome: 'Camiseta do filme', moedas: 15 });
        setTimeout(() => npcComprarProduto('vitor-jogador', 'vendedora-lembrancas',
            { item: 'statue', nome: 'Boneco do herói', moedas: 25 }), 4200);
        aviso('🎁 Loja de lembranças: a Lara vende, recebe o pagamento e entrega no inventário!');
    } else if (tipo === 'heroi') {
        mandarNpc('maya-turista', 'saguao', 13, 8, 2, 'foto com o herói! 🦸', 26);
        mandarNpc('fotografo', 'saguao', 12, 10, 0, 'sorri com o Capitão Estrela! 📸', 26);
        falarNpc('heroi-cinema', 'pose de herói! foto comigo aqui 🦸');
        falarNpc('heroina-cinema', 'foto com a heroína também! 🦸‍♀️');
        aviso('🦸 Foto com personagem: toque no Capitão Estrela no saguão!');
    } else if (tipo === 'intervalo') {
        intervaloCinema();
    } else if (tipo === 'premiacao') {
        premiacaoEquipe();
    } else if (tipo === 'ranking') {
        const top = SIS.rankingCinema(sistemaDono, 5);
        aviso('🏆 Quem mais assiste: ' + top.map((r: any) => r.coroa + ' ' + r.nome + ' (' + r.sessoes + ')').join(' · '));
        falarNpc('bilheteiro', 'ranking na placa do saguão! 🏆');
    } else if (tipo === 'cartaz') {
        const ordem = ['marvel', 'dc', 'avatar', 'terror', 'aventura', 'era-do-gelo', 'misturado'];
        const estado = estadoTrailerAtual();
        estado.categoria = ordem[(ordem.indexOf(estado.categoria) + 1) % ordem.length];
        estado.indice = 0; sincronizarTrailerAtual();
        atualizarCartazesCategoria(); aplicarFantasiaCinema(); salvarTrailerCfg();
        falarNpc('fotografo', 'cartaz novo na parede! 🖼️');
        aviso('🖼️ Cartaz novo na parede: ' + (trailerAtual() ? trailerAtual().titulo : trailerCategoria) + '. Olhe o saguão e a sala!');
    }
}
W.officeEventoCinema = (t: string) => eventoCinema(t);
W.officeLiberarConvidados = () => liberarConvidadosCinema();
W.officeConvidadoPaga = () => convidadoPagaCinema();
W.officeNpcComprar = (c: string, v: string, produto: any) => npcComprarProduto(c, v, produto);
W.officeIntervaloCinema = () => intervaloCinema();
W.officePremiacao = () => premiacaoEquipe();
W.officeCinemaNovo = () => {
    const c = SIS.cinemaEstado(sistemaDono);
    return { cinema: JSON.parse(JSON.stringify(c)),
        ranking: SIS.rankingCinema(sistemaDono, 5),
        donoPresente: donoPresenteCinema(), ingressoValido: ingressoValido(),
        inventario: sistemaDono.inventario.map((x: any) => ({ ...x })),
        convidadosNaSala: CONVIDADOS_CINEMA.map(id => {
            const n = npcPorId(id);
            return n ? { id, sala: n.sala, texto: n.texto, inventario: n.inventario || [] } : null;
        }),
        vendedora: !!npcPorId('vendedora-lembrancas'), heroi: !!npcPorId('heroi-cinema'),
        heroina: !!npcPorId('heroina-cinema'), fantasia: fantasiaCinemaAtual };
};
W.officeUltimoEventoCinema = () => ultimoEventoCinema;

function encerrarSessaoCinema() {
    sessaoCinemaTimers.forEach(clearTimeout);
    sessaoCinemaTimers = [];
    sessaoCinemaFase = 'livre';
    vencerIngressoCinema();
    definirEstadoCinema(1, 3);
    if (sessaoEscuroEl) sessaoEscuroEl.style.display = 'none';
    legendaCinema('');
    trailerMudo = true;
    salvarTrailerCfg();
    mandarTelao({ acao: 'som', mudo: true, volume: 40 });
    mundo.fimSessaoCinema();
    posicionarTelao();
    desenharPainelTrailers();
    aviso('💡 Luzes acesas! Obrigado pela sessão 🍿');
}
function iniciarFilmeCinema() {
    if (sessaoCinemaFase === 'filme' || sessaoCinemaFase === 'creditos') return;
    sessaoCinemaFase = 'filme';
    definirEstadoCinema(1, 3); // cortina abre, telão ligado
    if (sessaoEscuroEl) sessaoEscuroEl.style.display = ehSalaCinema(salaVista) ? 'block' : 'none';
    som('cinemaInicio');
    mundo.projecionistaLigar();
    aviso('🎬 Rui ligou o projetor — luzes apagando, telão claro!');
    posicionarTelao();
    desenharPainelTrailers();
    if (!trailerFalhou) {
        // trailer de verdade no telão, com som, um atrás do outro;
        // a sessão dura enquanto ele quiser (Encerrar sessão no painel)
        trailerMudo = false;
        salvarTrailerCfg();
        carregarTrailer(true);
        return;
    }
    LEGENDAS_CINEMA.forEach((texto, i) => {
        sessaoCinemaTimers.push(setTimeout(() => {
            legendaCinema(texto);
            definirEstadoCinema(1, [3, 2, 5, 4, 3][i] || 3); // cena do filme muda
        }, i * 9000));
    });
    sessaoCinemaTimers.push(setTimeout(() => {
        sessaoCinemaFase = 'creditos';
        legendaCinema('🎬 Fim do filme — créditos: equipe do Agentes Superior 🍿');
        som('aplauso');
    }, LEGENDAS_CINEMA.length * 9000));
    sessaoCinemaTimers.push(setTimeout(() => {
        sessaoCinemaFase = 'livre';
        vencerIngressoCinema();
        definirEstadoCinema(1, 3);
        if (sessaoEscuroEl) sessaoEscuroEl.style.display = 'none';
        legendaCinema('');
        mundo.fimSessaoCinema();
        aviso('💡 Luzes acesas! Obrigado pela sessão 🍿');
    }, LEGENDAS_CINEMA.length * 9000 + 8000));
}
function iniciarSessaoCinemaVisual() {
    sessaoCinemaTimers.forEach(clearTimeout);
    sessaoCinemaTimers = [];
    sessaoCinemaFase = 'entrando';
    definirEstadoCinema(0, 3); // cortina fecha antes da sessão
    aviso('🎟️ Sessão da equipe na Sala 1: peguem o bilhete com o Enzo, passem pela catraca e o Rafael leva até a porta!');
    // quando a equipe sentar nos bancos, o filme começa sozinho;
    // se demorar, começa mesmo assim para não travar a sessão
    sessaoCinemaTimers.push(setTimeout(iniciarFilmeCinema, 30000));
}
W.officeEstadoCinemaVisual = (cortina: number, tela: number) => definirEstadoCinema(cortina, tela);
W.officeEstadoSessaoCinema = () => ({
    fase: sessaoCinemaFase,
    legenda: legendaEl ? legendaEl.textContent : '',
    escuro: !!(sessaoEscuroEl && sessaoEscuroEl.style.display !== 'none'),
    sentados: mundo.agentes.filter((a: any) => a.sala === 'cinema' && a.pose === 'sit').length,
    donoIngresso,
    donoIngressoValido: ingressoValido(),
    bilhete: { sala: donoIngressoSala, filme: donoIngressoFilme,
        horario: donoIngressoHorario, valido: ingressoValido() },
    sessoes: W.officeTrailers().sessoes,
    donoDentroCinema,
    salaVista,
    dono: { sala: mundo.dono.sala, x: mundo.dono.x, y: mundo.dono.y },
    cancelaAberta,
    segurancas: mundo.npcs.filter((n: any) => n.info.def.seguranca)
        .map((n: any) => n.info.name + '@' + n.sala + ':' + n.texto),
    ocorrencia: mundo.ocorrencia,
    marcos: (() => { const m = marcosDaPorta(); return m ? { sala: m.sala, x: m.x, y: m.y, texto: m.texto } : null; })(),
    rafael: (() => { const m = npcCinema('orientador-cinema'); return m ? { sala: m.sala, x: m.x, y: m.y, texto: m.texto } : null; })(),
    diego: (() => { const m = npcCinema('seguranca-saguao'); return m ? { sala: m.sala, x: m.x, y: m.y, texto: m.texto } : null; })(),
    acoesAberto: painelAcoesAberto,
    postos: mundo.npcs.filter((n: any) => n.postoSessao).map((n: any) => n.info.name + '@' + n.sala + ':' + n.texto),
});

W.officeSessaoCinema = () => { donoIngresso = false; donoIngressoSessao = 0; donoIngressoSala = 0; donoDentroCinema = false; salaCinemaEscolhida = 1; mostrarSala('saguao', { x: 6, y: 3, dir: 0 }); mundo.sessaoCinema(); iniciarSessaoCinemaVisual(); };
W.officePortaCinema = () => tentarPortaCinema();
W.officeEncerrarSessaoCinema = () => encerrarSessaoCinema();
W.officeSimularBagunca = (id: string) => mundo.simularBagunca(id);
W.officeReuniao = () => { mostrarSala('reuniao'); mundo.reuniao(); };
W.officeSom = () => {
    somLigado = !somLigado;
    localStorage.setItem('officeSom', somLigado ? '1' : '0');
    return somLigado;
};
let audioAmbiente: any = null;
W.officeSomAmbienteReal = (ligar: boolean) => {
    if (audioAmbiente) { try { audioAmbiente.pause(); } catch (e) { } audioAmbiente = null; }
    if (!ligar || !somLigado) return false;
    const def = ROOM_BY_ID[salaVista] || {};
    const tipo = ehSalaCinema(salaVista) || salaVista === 'saguao' || salaVista === 'corredorCinema' ? 'cinemaInicio'
        : salaVista === 'festa' || salaVista === 'baile' || salaVista === 'lazer' ? 'festa'
        : salaVista === 'arena' ? 'jogos' : 'relogio';
    const arquivo = (SIS.arquivoSom && SIS.arquivoSom(tipo)) || SONS[tipo];
    if (!arquivo) return false;
    try {
        audioAmbiente = new Audio(arquivo);
        audioAmbiente.loop = true; audioAmbiente.volume = .18;
        const pr = audioAmbiente.play(); if (pr && pr.catch) pr.catch(() => { });
        return true;
    } catch (e) { return false; }
};
W.officeMoedas = () => '∞';
W.officeEnfeites = () => enfeites;
W.officeComprar = (item: string, preco: number) => {
    const mapa: Record<string, string> = {
        trofeu: 'habbo20_c20_trophygold', planta: 'plant_yukka',
        quadro: 'art_c20_paintings', tapete: 'exe_rug',
    };
    const nomeMovel = mapa[item] || item;
    if (enfeites.indexOf(item) >= 0) return false;
    const oferta = { item: nomeMovel, nome: rotuloDe(nomeMovel), moedas: preco };
    const r = SIS.comprarCatalogo(sistemaDono, oferta);
    if (!r.ok) return false;
    enfeites.push(item);
    ls.set('officeEnfeites', enfeites);
    salvarSistemas();
    const e = ENFEITE_FURNI[item];
    if (e && motorPronto && quartosCriados.has('escritorio')) mobi('escritorio', e[0], e[1], e[2], e[3]);
    som('moeda');
    return true;
};
W.officeRelatorio = () => mundo.agentes.map((a: any) => {
    const r = relogio[a.info.name] || { trabalho: 0, descanso: 0, entregas: 0 };
    return { nome: a.info.name, trabalho: Math.round(r.trabalho / 60), descanso: Math.round(r.descanso / 60), entregas: r.entregas };
});
W.officeFoto = () => {
    try {
        som('camera');
        return nitro.application.renderer.extract.canvas(nitro.application.stage).toDataURL('image/png');
    } catch (e) { return null; }
};
W.officeAdvance = (segundos: number) => {
    const estados = W.officePresence ? W.officePresence() : [];
    const passos = Math.round(segundos / .05);
    for (let i = 0; i < passos; i++) mundo.tick(.05, estados);
    mundo.agentes.forEach((a: any) => { removerAvatar(a); garantirAvatar(a); aplicarPose(a); });
    mundo.npcs.forEach((n: any) => { removerAvatar(n); garantirAvatar(n); aplicarPose(n); });
    atualizarOverlay();
};
W.officeZoom = () => definirZoom(cameraZoom >= 2.4 ? 1 : cameraZoom + 0.45);
W.officeCamera = () => ({ zoom: cameraZoom, x: cameraX, y: cameraY });
W.officeTelaCheia = () => {
    montarTela();
    const el: any = container;
    if (document.fullscreenElement) {
        document.exitFullscreen();
        return false;
    }
    if (el.requestFullscreen) {
        const p = el.requestFullscreen();
        if (p && p.catch) p.catch(() => {
            aviso('Este aparelho não deixou abrir a tela cheia aqui. Vire o celular deitado que o mundo acompanha.');
        });
        return true;
    }
    aviso('Este aparelho não deixou abrir a tela cheia aqui. Vire o celular deitado que o mundo acompanha.');
    return false;
};
W.officeTelaCheiaLigada = () => !!document.fullscreenElement;

/* ---------- sistemas do hotel: economia, emblemas, amigos, trocas,
   clube, eventos, jogos, pets (lógica em sistemas.mjs, estado salvo) ---------- */
function carregarSistema(nome: string, chave: string) {
    try {
        const txt = localStorage.getItem(chave);
        if (txt) return SIS.desserializar(txt);
    } catch (e) { }
    return SIS.estadoInicial(nome);
}
const sistemaDono: any = carregarSistema('Dono', 'mundoSistemaDono');
// Dono com dinheiro infinito para arrumar os cômodos (pedido dele):
// moedas, duckets e diamantes nunca acabam e nada fica bloqueado.
sistemaDono.dinheiroInfinito = true;
if (!localStorage.getItem('mundoSistemaDono')) {
    sistemaDono.saldo.moedas = moedas;
    sistemaDono.inventario = [{ item: 'chair_basic', qtd: 1 }, { item: 'pet_comida', qtd: 3 }];
}
const sistemasEquipe: Record<string, any> = {};
EQUIPE.forEach((e: any) => {
    sistemasEquipe[e.name] = carregarSistema(e.name, 'mundoSistema:' + e.name);
    if (!sistemasEquipe[e.name].inventario.length)
        sistemasEquipe[e.name].inventario = [{ item: 'chair_basic', qtd: 1 }, { item: 'pet_comida', qtd: 2 }];
});
// Amigos da equipe já aceitos (presença local real vem do app); pedidos
// novos ficam pendentes até responderem no Mundo completo.
if (!localStorage.getItem('amigosEquipeSemeados')) {
    EQUIPE.forEach((e: any) => {
        if (!sistemaDono.amigos.some((a: any) => a.nome === e.name))
            sistemaDono.amigos.push({ nome: e.name, desde: Date.now(), visitas: 0, presenca: 'local' });
    });
    localStorage.setItem('amigosEquipeSemeados', '1');
}
// Roupa/acessório que já estava vestido antes da loja unificada não cobra de novo.
try {
    const roupaAtual = localStorage.getItem('roupaDono');
    if (roupaAtual && !sistemaDono.roupas.includes('roupa-dono:' + roupaAtual))
        sistemaDono.roupas.push('roupa-dono:' + roupaAtual);
    EQUIPE.forEach((e: any) => {
        const ac = localStorage.getItem('acessorio:' + e.name);
        const id = ac ? 'acessorio:' + e.name + ':' + ac : '';
        if (id && !sistemaDono.roupas.includes(id)) sistemaDono.roupas.push(id);
    });
} catch (e) { }
function qtdInventario(item: string) {
    const entrada = sistemaDono.inventario.find((x: any) => x.item === item);
    return entrada ? entrada.qtd : 0;
}
function espelharInventario() {
    const espelho: Record<string, number> = {};
    sistemaDono.inventario.forEach((x: any) => {
        if (ITEM_POR_NOME[x.item] || CATALOGO_PAREDE.some((w: any) => w[0] === x.item))
            espelho[x.item] = x.qtd;
    });
    estadoEdicao.inventario = espelho;
}
function mexerInventarioSistema(item: string, delta: number) {
    let entrada = sistemaDono.inventario.find((x: any) => x.item === item);
    if (!entrada) { entrada = { item, qtd: 0 }; sistemaDono.inventario.push(entrada); }
    entrada.qtd += delta;
    if (entrada.qtd <= 0) sistemaDono.inventario = sistemaDono.inventario.filter((x: any) => x !== entrada);
    salvarSistemas();
    return qtdInventario(item);
}
if (!localStorage.getItem('inventarioUnificadoV318')) {
    Object.keys(estadoEdicao.inventario || {}).forEach(nome => {
        const qtd = Number(estadoEdicao.inventario[nome]) || 0;
        if (qtd > 0) {
            let entrada = sistemaDono.inventario.find((x: any) => x.item === nome);
            if (!entrada) { entrada = { item: nome, qtd: 0 }; sistemaDono.inventario.push(entrada); }
            entrada.qtd += qtd;
        }
    });
    localStorage.setItem('inventarioUnificadoV318', '1');
}
espelharInventario();
// Ranking do cinema começa com os espectadores da casa; o dono sobe
// assistindo sessões de verdade.
try {
    const cCinema = SIS.cinemaEstado(sistemaDono);
    if (!Object.keys(cCinema.ranking).length) {
        cCinema.ranking = { 'Carol': 12, 'André': 10, 'Maya': 8, 'Lucas': 7, 'Dono': 3 };
        salvarSistemas();
    }
} catch (e) { }
W.__saldoTexto = SIS.saldoTexto(sistemaDono);
// Pet adotado volta ao mundo ao reabrir, com nome/cor/seguindo salvos.
sistemaDono.pets.forEach((pet: any) => {
    if (mundo.pets.some((x: any) => x.petSistemaId === pet.id)) return;
    const cat = SIS.PETS.find((x: any) => x.arquivo === pet.arquivo) || SIS.PETS[pet.tipo] || SIS.PETS[0];
    mundo.pets.push({ petSistemaId: pet.id, nome: pet.nome, tipo: cat.tipo, cor: pet.cor || 'FFFFFF',
        salas: ['parque', 'quintal', 'escritorio'], sala: pet.seguindo ? mundo.dono.sala : 'parque',
        x: pet.seguindo ? mundo.dono.x + 1 : 6, y: pet.seguindo ? mundo.dono.y : 8, z: 0, dir: 4,
        caminho: [], andando: false, passoT: 0, deTile: null, paraTile: null, espera: 2,
        seguindo: !!pet.seguindo, pose: 'std' });
});
function notificarSistema(titulo: string, texto: string, tipo?: string) {
    const n = SIS.notificar(sistemaDono, titulo, texto, tipo || 'info');
    try {
        if ((window as any).Android && (window as any).Android.notify)
            (window as any).Android.notify(titulo, texto);
    } catch (e) { }
    som('mensagem');
    return n;
}
function salvarSistemas() {
    try {
        localStorage.setItem('mundoSistemaDono', SIS.serializar(sistemaDono));
        Object.keys(sistemasEquipe).forEach(n =>
            localStorage.setItem('mundoSistema:' + n, SIS.serializar(sistemasEquipe[n])));
    } catch (e) { }
    moedas = sistemaDono.saldo.moedas;
    localStorage.setItem('officeMoedas', String(moedas));
    espelharInventario();
    try { localStorage.setItem('officeEdicaoMundo', JSON.stringify(estadoEdicao)); } catch (e) { }
    W.__saldoTexto = SIS.saldoTexto(sistemaDono);
    W.__perfilNome = (sistemaDono.perfil && sistemaDono.perfil.nome) || sistemaDono.nome || 'Você';
    W.__emblemaEquipado = sistemaDono.emblemaEquipado || '';
}
function feito(nomeFeito: string, qtd = 1) {
    const novos = SIS.registrarFeito(sistemaDono, nomeFeito, qtd);
    salvarSistemas();
    return novos;
}
let eventoAtual: any = null, sinucaAtual: any = null, xadrezAtual: any = null;
W.officeSaldo = () => ({ ...sistemaDono.saldo, infinito: true });
W.officeSistemaResumo = () => {
    const presencas = W.officePresence ? W.officePresence() : [];
    const presencaPorNome: Record<string, any> = {};
    EQUIPE.forEach((e: any, i: number) => { presencaPorNome[e.name] = presencas[i] || { fresco: false, modo: 'offline' }; });
    const anunciosEquipe: any[] = [];
    Object.keys(sistemasEquipe).forEach(nome => {
        (sistemasEquipe[nome].marketplace || []).filter((a: any) => a.estado === 'ativo')
            .forEach((a: any) => anunciosEquipe.push({ ...a, vendedor: nome }));
    });
    return {
        saldo: { ...sistemaDono.saldo, infinito: true },
        perfil: { ...sistemaDono.perfil, respeitos: sistemaDono.respeitos || 0,
            emblemaEquipado: sistemaDono.emblemaEquipado || '' },
        emblemas: SIS.EMBLEMAS.map((e: any) => ({ ...e, tem: sistemaDono.emblemas.includes(e.id),
            equipado: sistemaDono.emblemaEquipado === e.id,
            progresso: Math.min(e.meta, sistemaDono.feitos[e.feito] || 0) })),
        amigos: sistemaDono.amigos.map((a: any) => ({ ...a,
            presenca: presencaPorNome[a.nome]
                ? (presencaPorNome[a.nome].fresco ? presencaPorNome[a.nome].modo : 'sem anúncio recente')
                : 'sem anúncio local',
            fresco: !!(presencaPorNome[a.nome] && presencaPorNome[a.nome].fresco) })),
        pedidosAmizade: sistemaDono.pedidosAmizade,
        notificacoes: sistemaDono.notificacoes,
        favoritos: sistemaDono.favoritos, historicoSalas: sistemaDono.historicoSalas,
        eventosInscritos: sistemaDono.eventosInscritos,
        moderacao: sistemaDono.moderacao,
        visitas: sistemaDono.visitas, trocas: sistemaDono.trocas,
        clube: { hc: SIS.clubeAtivo(sistemaDono, 'hc'), arquiteto: SIS.clubeAtivo(sistemaDono, 'arquiteto'),
            hcAte: sistemaDono.clube.hcAte, arquitetoAte: sistemaDono.clube.arquitetoAte },
        inventario: sistemaDono.inventario.map((x: any) => ({ ...x,
            rotulo: rotuloDe(x.item) !== x.item ? rotuloDe(x.item) : rotuloParede(x.item),
            meta: metaItem(x.item) })),
        precos: SIS.PRECOS, pets: sistemaDono.pets,
        catalogo: (W.officeCatalogo ? W.officeCatalogo() : [])
            .flatMap((g: any) => (g.itens || []).map((m: any) => ({
                item: m.nome, nome: m.rotulo || m.nome, meta: { ...m, grupo: g.grupo,
                    nome: m.rotulo || m.nome, previa: m.previa || ('grupo ' + g.grupo) },
            }))),
        catalogoPets: SIS.PETS, placar: sistemaDono.placar,
        roupas: sistemaDono.roupas,
        marketplace: sistemaDono.marketplace.filter((a: any) => a.estado === 'ativo').concat(anunciosEquipe),
        quiz: SIS.proximaPerguntaQuiz(sistemaDono),
        salas: W.officeSalas(),
        mundosFas: ROOMS.filter((r: any) => r.categoria === 'Mundos de fãs')
            .map((r: any) => ({ id: r.id, nome: r.nome, credito: r.credito })),
    };
};
W.officeRecompensaDiaria = () => { const r = SIS.recompensaDiaria(sistemaDono); salvarSistemas(); if (r.ok) som('moeda'); return r; };
W.officeComprarSistema = (item: string, moeda?: string) => {
    const fixo = SIS.PRECOS.find((x: any) => x.item === item);
    const meta = metaItem(item);
    const oferta = fixo || (meta ? meta.preco : SIS.precoCatalogo(item, rotuloParede(item), 'Parede'));
    const r = SIS.comprarCatalogo(sistemaDono, oferta, moeda);
    salvarSistemas(); if (r.ok) som('loja'); return r;
};
W.officeVenderSistema = (item: string) => {
    const meta = metaItem(item);
    const r = SIS.venderCatalogo(sistemaDono, item, meta ? meta.preco : SIS.precoCatalogo(item, rotuloParede(item), 'Parede'));
    salvarSistemas(); if (r.ok) som('moeda'); return r;
};
W.officeAmigo = (nome: string, remover?: boolean) => {
    const r = remover ? SIS.removerAmigo(sistemaDono, nome) : SIS.solicitarAmizade(sistemaDono, nome);
    if (r.ok && !remover) notificarSistema('Pedido de amizade', 'Pedido enviado para ' + nome + '.', 'amigos');
    salvarSistemas(); return r;
};
W.officeResponderAmizade = (id: number, aceitar: boolean) => {
    const r = SIS.responderPedidoAmizade(sistemaDono, id, aceitar);
    salvarSistemas(); return r;
};
W.officePerfil = (dados?: any) => {
    if (dados) {
        const r = SIS.atualizarPerfil(sistemaDono, dados);
        localStorage.setItem('perfilJogador', JSON.stringify(sistemaDono.perfil));
        donoNaSala = ''; sincronizarDonoBolt();
        salvarSistemas(); atualizarOverlay();
        return r;
    }
    return { ok: true, perfil: { ...sistemaDono.perfil, respeitos: sistemaDono.respeitos || 0,
        emblemaEquipado: sistemaDono.emblemaEquipado || '' } };
};
W.officeRespeito = (para: string) => {
    const r = SIS.darRespeito(sistemaDono, para);
    if (r.ok) {
        const outro = sistemasEquipe[para];
        if (outro) SIS.receberRespeito(outro);
        const a = mundo.agentes.find((x: any) => x.info.name === para);
        if (a) { a.acao = 'respeito'; a.acaoAte = mundo.simT + 4; }
        som('respeito');
    }
    salvarSistemas(); return r;
};
W.officeEquiparEmblema = (id: string) => {
    const r = SIS.equiparEmblema(sistemaDono, id);
    salvarSistemas(); atualizarOverlay(); return r;
};
W.officeFavoritoSala = (salaId: string) => {
    const r = SIS.alternarFavorito(sistemaDono, salaId);
    salvarSistemas(); return r;
};
W.officeNotificacoes = (marcarLidas?: boolean) => {
    if (marcarLidas) sistemaDono.notificacoes.forEach((n: any) => { n.lida = true; });
    salvarSistemas();
    return sistemaDono.notificacoes;
};
W.officeModerarVisitante = (nome: string, acao: string) => {
    const r = SIS.moderarVisitante(sistemaDono, nome, acao);
    if (r.ok && (acao === 'expulsar' || acao === 'banir')) {
        [...visitantes.values()].filter((v: any) => v.nome === nome).forEach((v: any) => {
            if (v.naSala && motorPronto)
                try { nitro.roomEngine.removeRoomObjectUser(ROOM_BY_ID[v.naSala].num, v.idNum); } catch (e) { }
            visitantes.delete(v.id);
        });
    }
    salvarSistemas(); atualizarOverlay(); return r;
};
W.officeMarketplace = (acao: string, itemOuId: any, preco?: number) => {
    let r: any;
    if (acao === 'anunciar') r = SIS.anunciarMarketplace(sistemaDono, itemOuId, preco);
    else if (acao === 'cancelar') r = SIS.cancelarAnuncio(sistemaDono, itemOuId);
    else if (acao === 'comprar') {
        const vendedorNome = Object.keys(sistemasEquipe).find(nome =>
            (sistemasEquipe[nome].marketplace || []).some((a: any) => a.id === itemOuId && a.estado === 'ativo'));
        if (!vendedorNome) return { ok: false, erro: 'anúncio não encontrado ou é seu' };
        r = SIS.comprarAnuncio(sistemaDono, sistemasEquipe[vendedorNome], itemOuId);
    } else return { ok: false, erro: 'ação de marketplace desconhecida' };
    salvarSistemas(); if (r.ok) som('loja'); return r;
};
W.officeConvidarVisita = (para: string) => {
    const r = SIS.convidarVisita(sistemaDono, para, salaVista);
    salvarSistemas(); return r;
};
W.officeResponderVisita = (id: number, aceitar: boolean) => {
    const r = SIS.responderVisita(sistemaDono, id, aceitar);
    if (r.ok && aceitar) feito('visitas', 1);
    salvarSistemas(); return r;
};
W.officeTroca = (paraNome: string, oferece: any, pede: any) => {
    const outro = sistemasEquipe[paraNome];
    if (!outro) return { ok: false, erro: 'funcionário não encontrado' };
    const listaOferece = Array.isArray(oferece) ? oferece : [oferece];
    const listaPede = Array.isArray(pede) ? pede : [pede];
    const prop = SIS.proporTroca(sistemaDono, paraNome, listaOferece, listaPede);
    if (prop.ok) notificarSistema('Troca proposta', 'Confira os dois lados e confirme para trocar com ' + paraNome + '.', 'troca');
    salvarSistemas(); return prop;
};
W.officeResponderTroca = (paraNome: string, id: number, aceitar: boolean) => {
    const outro = sistemasEquipe[paraNome];
    if (!outro) return { ok: false, erro: 'funcionário não encontrado' };
    const r = SIS.responderTroca(sistemaDono, outro, id, aceitar);
    if (r.ok && aceitar) som('moeda');
    salvarSistemas(); return r;
};
W.officeAssinarClube = (qual: string, dias: number) => {
    const r = SIS.assinarClube(sistemaDono, qual, dias || 30);
    if (r.ok) feito('clube', 1);
    salvarSistemas(); return r;
};
W.officeEvento = (tipo: string) => {
    const nomes = ['Você', ...EQUIPE.map((e: any) => e.name)];
    eventoAtual = SIS.criarEvento(tipo, nomes);
    const desempenhos: Record<string, number> = {};
    desempenhos['Você'] = tipo === 'quiz' ? Math.min(10, (sistemaDono.quiz.acertos || 0) % 11)
        : tipo === 'danca' ? (mundo.dono.acao === 'danca' ? 9 : 5)
        : Math.min(10, 5 + (sistemaDono.placar.gols || 0) % 6);
    mundo.agentes.forEach((a: any) => {
        desempenhos[a.info.name] = tipo === 'corrida'
            ? Math.max(0, Math.min(10, a.necessidades.energia / 12 + (a.velocidadeExtra || 1)))
            : tipo === 'danca' ? Math.max(0, Math.min(10, a.necessidades.diversao / 11 + (a.acao === 'danca' ? 2 : 0)))
            : Math.max(0, Math.min(10, (sistemasEquipe[a.info.name].quiz.acertos || 0) % 11));
    });
    SIS.inscreverEvento(sistemaDono, tipo);
    SIS.rodadaEvento(eventoAtual, desempenhos);
    const estados: Record<string, any> = { 'Você': sistemaDono };
    EQUIPE.forEach((e: any) => { estados[e.name] = sistemasEquipe[e.name]; });
    const r = SIS.finalizarEvento(eventoAtual, estados);
    if (r && r.vencedor === 'Você') feito('eventos_vencidos', 1);
    salvarSistemas(); som(r && r.vencedor === 'Você' ? 'vitoria' : 'jogos');
    if (tipo === 'corrida') W.officeCorridaAgora();
    if (tipo === 'danca') W.officeFesta();
    return { ok: true, vencedor: r && r.vencedor, placar: eventoAtual.placar || eventoAtual.pontos || {} };
};
W.officeQuiz = (indice?: number, opcao?: number) => {
    if (indice == null) return { ok: true, ...SIS.proximaPerguntaQuiz(sistemaDono), perguntas: SIS.PERGUNTAS };
    const r = SIS.responderQuiz(sistemaDono, indice, opcao);
    salvarSistemas(); return r;
};
W.officeChuteGol = (canto: number) => {
    mostrarSala('arena');
    const r = SIS.chuteAGol(sistemaDono, canto);
    salvarSistemas(); som(r && r.gol ? 'vitoria' : 'derrota'); return r;
};
W.officeSinuca = (forca?: number) => {
    mostrarSala('jogos');
    if (!sinucaAtual || sinucaAtual.fim) sinucaAtual = SIS.novaSinuca('Você', 'Muse Principal');
    const r = SIS.tacadaSinuca(sinucaAtual, forca || 5);
    return { ok: true, ...r, jogo: sinucaAtual };
};
W.officeXadrez = (de?: string, para?: string) => {
    mostrarSala('jogos');
    if (!xadrezAtual || xadrezAtual.fim) xadrezAtual = SIS.novoXadrez();
    if (!de || !para) return { ok: true, jogo: xadrezAtual, aviso: 'xadrez com movimento legal por peça; sem roque, en passant ou xeque-mate formal' };
    const coord = (v: any) => Array.isArray(v) ? v :
        [String(v).toLowerCase().charCodeAt(0) - 97, 8 - Number(String(v).slice(1))];
    const r = SIS.moverXadrez(xadrezAtual, coord(de), coord(para));
    return { ...r, jogo: xadrezAtual };
};
W.officePet = (acao: string, arquivo?: string, id?: number, extra?: any) => {
    let r: any;
    const sincronizarPetMundo = (pet: any) => {
        let mp = mundo.pets.find((x: any) => x.petSistemaId === pet.id);
        if (!mp) {
            const cat = SIS.PETS.find((x: any) => x.arquivo === pet.arquivo) || SIS.PETS[0];
            mp = { petSistemaId: pet.id, nome: pet.nome, tipo: cat.tipo, cor: pet.cor || 'FFFFFF',
                salas: ['parque', 'quintal', 'escritorio'], sala: salaVista,
                x: Math.min(ROOM_BY_ID[salaVista].w - 1, mundo.dono.x + 1), y: mundo.dono.y, z: 0, dir: 4,
                caminho: [], andando: false, passoT: 0, deTile: null, paraTile: null, espera: 2, pose: 'std' };
            mundo.pets.push(mp);
        }
        mp.nome = pet.nome; mp.cor = pet.cor || mp.cor; mp.seguindo = !!pet.seguindo;
        if (pet.seguindo) mp.espera = 0;
        return mp;
    };
    if (acao === 'adotar') {
        r = SIS.adotarPet(sistemaDono, arquivo, extra && extra.nome);
        if (r.ok) {
            if (extra && extra.cor) SIS.renomearPet(sistemaDono, r.pet.id, r.pet.nome, extra.cor);
            sincronizarPetMundo(r.pet);
            notificarSistema('Pet adotado', r.pet.nome + ' entrou no mundo.', 'pet');
        }
    } else if (acao === 'alimentar') r = SIS.alimentarPet(sistemaDono, id);
    else if (acao === 'carinho') r = SIS.carinhoPet(sistemaDono, id);
    else if (acao === 'seguir') {
        r = SIS.seguirDono(sistemaDono, id, extra);
        if (r.ok) sincronizarPetMundo(r.pet);
    } else if (acao === 'treinar' || acao === 'comando') {
        const comando = String(extra || 'sentar');
        r = SIS.treinarPet(sistemaDono, id, comando);
        if (r.ok) {
            const mp = sincronizarPetMundo(r.pet);
            mp.pose = comando === 'sentar' ? 'sit' : comando === 'deitar' ? 'lay' : 'std';
            if (comando === 'girar') mp.dir = (mp.dir + 2) % 8;
            if (comando === 'vir') { mp.seguindo = true; mp.espera = 0; }
            if (comando === 'dancar') mp.dir = 4;
            som('respeito');
        }
    } else if (acao === 'renomear') {
        r = SIS.renomearPet(sistemaDono, id, extra && extra.nome, extra && extra.cor);
        if (r.ok) {
            const mp = sincronizarPetMundo(r.pet);
            petsNaSala.delete(mp); // recria com a cor nova
        }
    } else r = { ok: false, erro: 'ação de pet desconhecida' };
    salvarSistemas(); return r;
};
W.officeFeito = (nomeFeito: string) => feito(nomeFeito, 1);
salvarSistemas();


/* guarda-roupa peça por peça (dono e funcionários) + efeitos locais */
W.officePecasRoupa = (quem?: string) => {
    const copia = JSON.parse(JSON.stringify(PECAS_ROUPA));
    const nomesParte: Record<string, string> = { cabelo:'Cabelo', camisa:'Camisa', calca:'Calça',
        sapato:'Sapato', chapeu:'Chapéu/coroa', cabeca:'Acessório de cabeça', oculos:'Óculos',
        rosto:'Rosto', peito:'Peito/asas', cintura:'Cintura', casaco:'Casaco', estampa:'Estampa' };
    Object.keys(copia).forEach(parte => {
        copia[parte].preco = parte === 'chapeu' ? 10 : 6;
        copia[parte].posse = copia[parte].sets.map((setId: number) =>
            sistemaDono.roupas.some((id: string) => id.startsWith('peca:' + (quem || 'Dono') + ':' + parte + ':' + setId + ':')));
        copia[parte].modelos = copia[parte].sets.map((setId: number, i: number) => ({
            setId, nome: (nomesParte[parte] || parte) + ' modelo ' + (i + 1),
            previa: 'prévia no personagem ao vestir · código ' + copia[parte].tipo + '-' + setId,
            preco: copia[parte].preco, tem: copia[parte].posse[i],
            clube: parte === 'chapeu' && setId === 1016 ? 'hc' : '',
        }));
    });
    return copia;
};
W.officeVestirPeca = (quem: string, parte: string, setId: number, corId: number) => {
    const def = PECAS_ROUPA[parte];
    if (!def || !def.sets.includes(setId)) return { ok: false, erro: 'peça não está no aparelho' };
    const idRoupa = 'peca:' + quem + ':' + parte + ':' + setId + ':' + (corId || 0);
    if (!sistemaDono.roupas.includes(idRoupa)) {
        const r = SIS.comprarRoupa(sistemaDono, { id: idRoupa,
            nome: parte + ' modelo ' + setId + ' de ' + quem,
            preco: { moedas: parte === 'chapeu' ? 10 : 6 },
            clube: parte === 'chapeu' && setId === 1016 ? 'hc' : '' });
        if (!r.ok) return r;
        salvarSistemas(); som('loja');
    }
    const pecas = pecasSalvas(quem);
    pecas[parte] = def.tipo + '-' + setId + (corId ? '-' + corId : '');
    localStorage.setItem('figuraPecas:' + quem, JSON.stringify(pecas));
    if (quem === 'Dono') { donoNaSala = ''; sincronizarDonoBolt(); }
    else {
        const a = mundo.agentes.find((x: any) => x.info.name === quem);
        if (a) { removerAvatar(a); garantirAvatar(a); }
    }
    return { ok: true, pecas, jaTinha: sistemaDono.roupas.filter((x: string) => x === idRoupa).length > 0 };
};
W.officeTirarPeca = (quem: string, parte: string) => {
    const pecas = pecasSalvas(quem);
    delete pecas[parte];
    localStorage.setItem('figuraPecas:' + quem, JSON.stringify(pecas));
    if (quem === 'Dono') { donoNaSala = ''; sincronizarDonoBolt(); }
    else {
        const a = mundo.agentes.find((x: any) => x.info.name === quem);
        if (a) { removerAvatar(a); garantirAvatar(a); }
    }
    return { ok: true, pecas };
};
W.officeEfeitosDono = () => [
    { id: 0, nome: 'Sem efeito' }, { id: 1, nome: '🔦 Holofote' },
    { id: 4, nome: '✨ Brilhos' }, { id: 7, nome: '🦋 Borboletas' },
    { id: 8, nome: '🪰 Vaga-lumes' }, { id: 9, nome: '💖 Corações' },
];
W.officeEfeitoDono = (id?: number) => {
    if (id != null) {
        localStorage.setItem('efeitoDono', String(id));
        if (motorPronto && donoNaSala === salaVista)
            try { nitro.roomEngine.updateRoomObjectUserEffect(ROOM_BY_ID[salaVista].num, 90, id); } catch (e) { }
    }
    return Number(localStorage.getItem('efeitoDono') || 0);
};

/* exportar / importar o mundo em arquivo (sem segredo nenhum) */
W.officeExportarMundoTexto = () => ARQ.serializarMundo(estadoEdicao, {
    visual: {
        dono: { ...pecasSalvas('Dono'), roupa: localStorage.getItem('roupaDono') || '' },
        equipe: Object.fromEntries(EQUIPE.map((e: any) => [e.name, localStorage.getItem('acessorio:' + e.name) || ''])),
        estiloBalao: localStorage.getItem('estiloBalaoDono') || '',
    },
    sistema: JSON.parse(SIS.serializar(sistemaDono)),
    moedas: sistemaDono.saldo.moedas,
    nomeMundo: 'Mundo da equipe',
});
W.officeNomeArquivoMundo = () => ARQ.nomeArquivoMundo();
W.officeImportarMundoTexto = (texto: string) => {
    try {
        const r = ARQ.importarMundo(texto, { catalogoNomes: Object.keys(ITEM_POR_NOME) });
        pilhaDesfazer.push(JSON.stringify(estadoEdicao));
        estadoEdicao = r.estado;
        if (r.sistema) {
            const novoSistema = SIS.desserializar(JSON.stringify(r.sistema));
            Object.keys(sistemaDono).forEach(k => delete sistemaDono[k]);
            Object.assign(sistemaDono, novoSistema);
            localStorage.setItem('perfilJogador', JSON.stringify(sistemaDono.perfil || {}));
            for (let i = mundo.pets.length - 1; i >= 0; i--)
                if (mundo.pets[i].petSistemaId) mundo.pets.splice(i, 1);
            sistemaDono.pets.forEach((pet: any) => {
                const cat = SIS.PETS.find((x: any) => x.arquivo === pet.arquivo) || SIS.PETS[0];
                mundo.pets.push({ petSistemaId: pet.id, nome: pet.nome, tipo: cat.tipo, cor: pet.cor || 'FFFFFF',
                    salas: ['parque', 'quintal', 'escritorio'], sala: pet.seguindo ? mundo.dono.sala : 'parque',
                    x: 6, y: 8, z: 0, dir: 4, caminho: [], andando: false, passoT: 0,
                    deTile: null, paraTile: null, espera: 2, seguindo: !!pet.seguindo, pose: 'std' });
            });
        } else if (r.moedas != null) {
            sistemaDono.saldo.moedas = r.moedas;
        }
        if (r.visual && r.visual.dono) {
            if (r.visual.dono.roupa) localStorage.setItem('roupaDono', r.visual.dono.roupa);
            const pecasImportadas: Record<string, string> = {};
            Object.keys(r.visual.dono).forEach(k => {
                if (k !== 'roupa' && typeof r.visual.dono[k] === 'string')
                    pecasImportadas[k] = r.visual.dono[k];
            });
            if (Object.keys(pecasImportadas).length)
                localStorage.setItem('figuraPecas:Dono', JSON.stringify(pecasImportadas));
        }
        if (r.visual && r.visual.equipe) {
            Object.keys(r.visual.equipe).forEach(nome => {
                const v = r.visual.equipe[nome];
                if (typeof v === 'string') localStorage.setItem('acessorio:' + nome, v);
            });
        }
        if (r.visual && r.visual.estiloBalao)
            localStorage.setItem('estiloBalaoDono', r.visual.estiloBalao);
        reaplicarTudo();
        salvarSistemas();
        donoNaSala = ''; sincronizarDonoBolt();
        return { ok: true, resumo: ARQ.resumoMundo(estadoEdicao), avisos: r.avisos || [],
            sistema: !!r.sistema };
    } catch (e: any) {
        return { ok: false, erro: String(e && e.message || e) };
    }
};

/* ---------- cidade única sincronizada (Supabase do dono) ----------
   Registro em equipe/cidade/comodos.json: todo aparelho lê a mesma
   cidade; quem cria/edita o cômodo dele publica de volta. Senha do
   quarto nunca vai no registro, só o resumo (hash) dela. */
function urlCidadePublica() {
    const cfg = configVisita();
    return cfg.supabaseUrl ? cfg.supabaseUrl.replace(/\/$/, '') +
        '/storage/v1/object/public/equipe/cidade/comodos.json' : '';
}
async function buscarRegistroCidade() {
    const url = urlCidadePublica();
    if (!url) return null;
    try {
        const r = await fetch(url + '?t=' + Date.now(), { cache: 'no-store' });
        if (!r.ok) return null;
        return CID.sanearRegistroCidade(await r.json());
    } catch (e) { return null; }
}
function meusComodosParaCidade() {
    return (estadoEdicao.comodos || []).map((c: any) => {
        const cfg = configSala(c.id);
        return { ...c, nome: cfg.nome || c.nome, descricao: cfg.descricao || c.descricao || '',
            lotacao: cfg.lotacao || c.lotacao, piso: cfg.piso || c.piso,
            parede: cfg.parede || c.parede,
            criadorId: c.criadorId || 'dono', criadorNome: c.criadorNome || 'Dono',
            camada: estadoEdicao.salas[c.id] || { add: [], fora: [], pos: {}, parede: [] } };
    });
}
function baseLocalCidade() {
    const salas: any = {}, configSalas: any = {};
    ROOMS.filter((r: any) => !r.cidade).forEach((r: any) => {
        if (estadoEdicao.salas[r.id]) salas[r.id] = estadoEdicao.salas[r.id];
        if (estadoEdicao.configSalas[r.id]) configSalas[r.id] = estadoEdicao.configSalas[r.id];
    });
    return { atualizado: estadoEdicao.baseCidadeAtualizado || 0,
        editorId: euCidade().id, salas, configSalas };
}
function aplicarRegistroCidade(registro: any) {
    const reg = CID.sanearRegistroCidade(registro || {});
    const lapides = {};
    reg.lapides.forEach((l: any) => { lapides[l.id] = l.em; });
    aplicandoCidade = true;
    try {
        // lápide: cômodo excluído pelo criador some da cidade inteira
        ROOMS.filter((r: any) => r.cidade && lapides[r.id] &&
            lapides[r.id] >= (r.atualizadoCidade || 0)).slice().forEach((def: any) => {
            estadoEdicao.comodos = estadoEdicao.comodos.filter((c: any) => c.id !== def.id);
            delete estadoEdicao.salas[def.id];
            tirarComodoDaTela(def);
            if (salaVista === def.id) mostrarSala('escritorio');
        });
        reg.comodos.forEach((c: any) => {
            const local = estadoEdicao.comodos.find((x: any) => x.id === c.id);
            if (local && (local.atualizado || 0) >= c.atualizado && ROOM_BY_ID[c.id]) return;
            const { camada, ...dados } = c;
            if (!local) estadoEdicao.comodos.push(dados);
            else Object.assign(local, dados);
            estadoEdicao.salas[c.id] = camada;
            let def = ROOM_BY_ID[c.id];
            if (!def) def = registrarComodo(dados);
            else {
                def.nome = c.nome; def.w = c.w; def.h = c.h;
                def.piso = c.piso; def.parede = c.parede;
                def.publico = !!c.publico; def.tipo = c.publico ? 'publico' : 'privado';
                def.senhaHash = c.senhaHash || ''; def.convidadosCidade = c.convidados || [];
                def.criadorId = c.criadorId; def.criadorNome = c.criadorNome;
                def.dono = c.criadorNome; def.descricao = c.descricao || def.descricao;
                def.atualizadoCidade = c.atualizado;
                aplicarCamada(def);
                if (quartosCriados.has(c.id)) reconstruirFurni(c.id);
            }
            def.atualizadoCidade = c.atualizado;
        });
        estadoEdicao.lapidesCidade = reg.lapides;
        // Permissões de editar a cidade (só o dono publica; vale na
        // hora em que o aparelho sincroniza, a cada 30 segundos).
        estadoEdicao.permissoesCidade = reg.permissoes || {};
        // Base da cidade: melhorias do dono/IAs nos cômodos que já
        // existiam, restauradas do banco ao abrir/sincronizar.
        if (reg.base && reg.base.atualizado > (estadoEdicao.baseCidadeAtualizado || 0)) {
            Object.keys(reg.base.salas || {}).forEach(id => {
                estadoEdicao.salas[id] = reg.base.salas[id];
            });
            Object.keys(reg.base.configSalas || {}).forEach(id => {
                estadoEdicao.configSalas[id] = reg.base.configSalas[id];
            });
            estadoEdicao.baseCidadeAtualizado = reg.base.atualizado;
            ROOMS.filter((r: any) => !r.cidade).forEach((def: any) => {
                aplicarConfigSala(def); aplicarCamada(def);
                if (quartosCriados.has(def.id)) reconstruirFurni(def.id);
            });
        }
        ls.set('officeEdicaoMundo', estadoEdicao);
        if (W.officeMundoMudou) W.officeMundoMudou();
        atualizarOverlay();
    } finally { aplicandoCidade = false; }
    return reg.comodos.length;
}
async function sincronizarCidade() {
    const reg = await buscarRegistroCidade();
    if (!reg) return { ok: false, comodos: 0 };
    const n = aplicarRegistroCidade(reg);
    return { ok: true, comodos: n };
}
async function publicarCidade() {
    const cfg = configVisita();
    const eu = euCidade();
    if (!cfg.supabaseUrl || !cfg.chavePublica || !eu.podeCriar) return { ok: false };
    const remoto = await buscarRegistroCidade();
    const registro = CID.registroParaPublicar(remoto, meusComodosParaCidade(), eu,
        estadoEdicao.lapidesCidade || [], baseLocalCidade(),
        estadoEdicao.permissoesCidade || {});
    try {
        const r = await fetch(cfg.supabaseUrl.replace(/\/$/, '') +
            '/storage/v1/object/equipe/cidade/comodos.json', {
            method: 'POST',
            headers: { apikey: cfg.chavePublica, Authorization: 'Bearer ' + cfg.chavePublica,
                'Content-Type': 'application/json', 'x-upsert': 'true' },
            body: JSON.stringify(registro),
        });
        if (!r.ok) return { ok: false, status: r.status };
        aplicarRegistroCidade(registro);
        return { ok: true, comodos: registro.comodos.length };
    } catch (e) { return { ok: false }; }
}
function agendarPublicarCidade() {
    if (aplicandoCidade || !cidadeIniciada) return;
    clearTimeout(publicarCidadeTimer);
    publicarCidadeTimer = setTimeout(() => { publicarCidade(); }, 2500);
}
function iniciarCidade() {
    if (cidadeIniciada) return;
    cidadeIniciada = true;
    sincronizarCidade().then(() => publicarCidade());
    setInterval(() => { sincronizarCidade(); }, 30000);
}
W.officeCidade = () => ({ eu: euCidade(),
    permissoes: estadoEdicao.permissoesCidade || {},
    baseAtualizado: estadoEdicao.baseCidadeAtualizado || 0,
    comodos: ROOMS.filter((r: any) => r.cidade).map((r: any) => ({
        id: r.id, nome: r.nome, publico: !!r.publico, cadeado: !r.publico,
        criadorNome: r.criadorNome, podeEntrar: podeEntrarDef(r).pode,
        podeGerenciar: podeGerenciarDef(r) })) });
W.officeSincronizarCidade = () => sincronizarCidade();
W.officePublicarCidade = () => publicarCidade();
W.officeEntrarCidade = (id: string, senha?: string) => tentarEntrarCidade(id, senha || '');
W.officeDefinirEuCidade = (eu: any) => { W.__cidadeEu = eu; cidadeDesbloqueados.clear();
    if (W.officeMundoMudou) W.officeMundoMudou(); return euCidade(); };
// Só o dono liga/desliga quem pode editar a cidade; publica na hora.
W.officePermissaoCidade = async (pessoaId: string, ligado: boolean) => {
    if (euCidade().papel !== 'dono') return { ok: false, erro: 'só o dono libera editar a cidade' };
    estadoEdicao.permissoesCidade = estadoEdicao.permissoesCidade || {};
    estadoEdicao.permissoesCidade[pessoaId] = !!ligado;
    ls.set('officeEdicaoMundo', estadoEdicao);
    const r = await publicarCidade();
    return { ok: !!(r && r.ok), permissoes: estadoEdicao.permissoesCidade };
};

/* visita ao vivo: convite com código próprio (nunca o da equipe),
   visitante anda e fala em balão; atualiza a cada 2 segundos. */
let sessaoVisita: any = null;
visitantes = new Map<string, any>();
let proximoIdVisitante = 100;
function configVisita() {
    const doApp = W.officeConfigVisita ? W.officeConfigVisita() : null;
    const cfg = doApp || (window as any).AGENTES_CONFIG || {};
    return {
        supabaseUrl: cfg.supabaseUrl || '',
        chavePublica: cfg.chavePublica || cfg.anonKey || '',
        credencialDono: cfg.credencialDono || '',
    };
}
const PASSO_SQL_VISITA = 'Para visita segura e nuvem: abra o Supabase do projeto agentes-superior, entre em SQL Editor, cole inteiro o arquivo api/mundo-visita-nuvem.sql uma vez, rode, confira as funções visita_* e mundo_* e teste com outro aparelho. Sem isso, o app usa o convite legado isolado e não finge que o SQL foi aplicado.';
let transporteVisitaAtual: any = null;
function sincronizarVisitantes(presentes: any[], falas: any[]) {
    const vistos = new Set<string>();
    const porSala: Record<string, number> = {};
    (presentes || []).forEach((p: any) => {
        const moderacao = sistemaDono.moderacao || {};
        if ((moderacao.banidos || []).includes(p.nome) || (moderacao.expulsos || []).includes(p.nome)) return;
        const def = ROOM_BY_ID[p.ambiente];
        if (!def) return;
        const cfg = configSala(p.ambiente);
        if (cfg.senhaHash && !p.ehDono && !(cfg.direitos || []).includes(p.nome)) return;
        if (def.cidade && !p.ehDono && !CID.podeEntrarCidade(comodoCidadeDe(def),
            { id: '', nome: p.nome, papel: 'visitante' }, false).pode) return;
        porSala[p.ambiente] = (porSala[p.ambiente] || 0) + 1;
        if (porSala[p.ambiente] > (def.lotacao || 25)) return;
        vistos.add(String(p.id));
        let v = visitantes.get(String(p.id));
        if (!v) {
            v = { id: String(p.id), idNum: proximoIdVisitante++, nome: p.nome,
                visualId: p.visualId, sala: p.ambiente, x: p.x, y: p.y, dir: p.dir,
                atualX: p.x, atualY: p.y, fila: [], proximoPasso: 0,
                texto: '', textoAte: 0, naSala: '' };
            visitantes.set(v.id, v);
            notificarSistema('Visitante entrou', p.nome + ' entrou no mundo.', 'visita');
            salvarSistemas();
        }
        const mudouSala = v.sala !== p.ambiente;
        v.nome = p.nome; v.visualId = p.visualId; v.ehDono = !!p.ehDono;
        v.sala = p.ambiente; v.x = p.x; v.y = p.y; v.dir = p.dir;
        if (mudouSala) { v.atualX = p.x; v.atualY = p.y; v.fila = []; }
        else if (v.atualX !== p.x || v.atualY !== p.y) {
            const caminho = caminhoTiles(p.ambiente, [v.atualX, v.atualY], [p.x, p.y]);
            v.fila = caminho && caminho.length <= 40 ? caminho.slice(1) : [[p.x, p.y]];
        }
    });
    (falas || []).forEach((f: any) => {
        const v = visitantes.get(String(f.deId));
        if (v && SIS.visitantePodeFalar(sistemaDono, v.nome)) {
            v.texto = f.texto; v.textoAte = Date.now() + 9000;
        }
    });
    [...visitantes.keys()].forEach(id => {
        if (!vistos.has(id)) {
            const v = visitantes.get(id);
            if (v && v.naSala && motorPronto)
                try { nitro.roomEngine.removeRoomObjectUser(ROOM_BY_ID[v.naSala].num, v.idNum); } catch (e) { }
            visitantes.delete(id);
        }
    });
    desenharVisitantes();
}
function desenharVisitantes() {
    if (!motorPronto) return;
    visitantes.forEach((v: any) => {
        const def = ROOM_BY_ID[v.sala];
        if (!def || v.sala !== salaVista) {
            if (v.naSala) {
                try { nitro.roomEngine.removeRoomObjectUser(ROOM_BY_ID[v.naSala].num, v.idNum); } catch (e) { }
                v.naSala = '';
            }
            return;
        }
        if (v.naSala !== v.sala) {
            if (v.naSala) try { nitro.roomEngine.removeRoomObjectUser(ROOM_BY_ID[v.naSala].num, v.idNum); } catch (e) { }
            nitro.roomEngine.addRoomObjectUser(def.num, v.idNum,
                new Vector3d(v.atualX, v.atualY, 0), vetorDir(v.dir), graus(v.dir), 1,
                VIS.visualVisitante(v.visualId).figura);
            v.naSala = v.sala;
        }
        if (v.fila && v.fila.length && Date.now() >= (v.proximoPasso || 0)) {
            const [nx, ny] = v.fila.shift();
            const dx = nx - v.atualX, dy = ny - v.atualY;
            v.dir = direcaoPara(dx, dy); // visitante também anda de frente, sem moonwalk
            nitro.roomEngine.updateRoomObjectUserPosture(def.num, v.idNum, 'mv', null);
            nitro.roomEngine.updateRoomObjectUserLocation(def.num, v.idNum,
                new Vector3d(v.atualX, v.atualY, 0), new Vector3d(nx, ny, 0),
                false, 0, vetorDir(v.dir), graus(v.dir));
            v.atualX = nx; v.atualY = ny;
            v.proximoPasso = Date.now() + 560; // mesmo ritmo calmo dos NPCs
        } else if (!v.fila || !v.fila.length) {
            try { nitro.roomEngine.updateRoomObjectUserPosture(def.num, v.idNum, 'std', null); } catch (e) { }
        }
    });
}
function iniciarSessaoVisita(transporte: any, eu: any) {
    if (sessaoVisita) sessaoVisita.parar(false);
    transporteVisitaAtual = transporte;
    sessaoVisita = VIS.criarSessaoVisita({
        transporte, eu, intervaloMs: 1000,
        aoAtualizar: (r: any) => sincronizarVisitantes(r.presentes, r.falasNovas),
        aoErro: (e: any) => { (window as any).__visitaErro = String(e && e.message || e); },
    });
    sessaoVisita.iniciar();
    sessaoVisita.mover({ ambiente: mundo.dono.sala, x: mundo.dono.x, y: mundo.dono.y, dir: mundo.dono.dir });
    return sessaoVisita;
}
W.officeVisuaisVisitante = () => VIS.VISUAIS_VISITANTE.map((v: any) => ({ id: v.id, nome: v.nome, cor: v.cor }));
W.officeCriarConviteVisita = async () => {
    try {
        const cfg = configVisita();
        const codigo = VIS.gerarCodigoVisita();
        let transporte: any = null, modo = 'legado', avisoSql = '';
        if (cfg.credencialDono) {
            try {
                transporte = VIS.criarTransporteRpc({
                    supabaseUrl: cfg.supabaseUrl, chavePublica: cfg.chavePublica,
                    credencialDono: cfg.credencialDono,
                });
                await transporte.criarVisita(codigo, 120);
                modo = 'rpc';
            } catch (e: any) {
                transporte = null;
                avisoSql = ' Visita segura ainda não aplicada no banco. ' + PASSO_SQL_VISITA;
            }
        } else {
            avisoSql = ' Sem credencial do dono neste aparelho, usei o convite legado isolado. ' + PASSO_SQL_VISITA;
        }
        if (!transporte) {
            transporte = VIS.criarTransporteLegado({
                supabaseUrl: cfg.supabaseUrl, chavePublica: cfg.chavePublica, codigo,
            });
        }
        const convite = VIS.criarConvite({
            codigo, modo, supabaseUrl: cfg.supabaseUrl,
            chavePublica: cfg.chavePublica, nomeMundo: 'Mundo da equipe',
            validadeMin: 120,
        });
        let euId = localStorage.getItem('visitaEuId');
        if (!euId) { euId = 'dono-' + Math.random().toString(36).slice(2, 10); localStorage.setItem('visitaEuId', euId); }
        iniciarSessaoVisita(transporte, { id: euId, nome: sistemaDono.perfil.nome || 'Dono',
            visualId: localStorage.getItem('visitaVisual') || 'verde', ehDono: true });
        notificarSistema('Convite de visita criado', 'Convite válido por 2 horas.', 'visita');
        salvarSistemas();
        return { ok: true, codigo, texto: convite.texto, modo,
            aviso: 'Vale por 2 horas. Quem entrar anda tile a tile e fala no seu mundo; atualiza a cada 1 segundo.' + avisoSql };
    } catch (e: any) { return { ok: false, erro: String(e && e.message || e) }; }
};
W.officeEntrarVisita = async (textoConvite: string, nome: string, visualId: string) => {
    try {
        const convite = VIS.lerConvite(textoConvite);
        if (!convite) return { ok: false, erro: 'Não reconheci esse convite. Cole o convite inteiro.' };
        if (VIS.conviteExpirado(convite)) return { ok: false, erro: 'Esse convite já venceu. Peça um novo.' };
        const cfg = configVisita();
        const nomeFinal = String(nome || sistemaDono.perfil.nome || 'Visitante').trim().slice(0, 24);
        const visualFinal = visualId || localStorage.getItem('visitaVisual') || 'azul';
        localStorage.setItem('visitaNome', nomeFinal);
        localStorage.setItem('visitaVisual', visualFinal);
        let euId = localStorage.getItem('visitaEuId');
        if (!euId) { euId = 'vis-' + Math.random().toString(36).slice(2, 10); localStorage.setItem('visitaEuId', euId); }
        let transporte: any;
        if (convite.modo === 'rpc') {
            transporte = VIS.criarTransporteRpc({
                supabaseUrl: convite.supabaseUrl || cfg.supabaseUrl,
                chavePublica: convite.chavePublica || cfg.chavePublica,
            });
            const entrada = await transporte.entrar(convite.codigo, nomeFinal, visualFinal);
            euId = entrada.id;
        } else {
            transporte = VIS.criarTransporteLegado({
                supabaseUrl: convite.supabaseUrl || cfg.supabaseUrl,
                chavePublica: convite.chavePublica || cfg.chavePublica,
                codigo: convite.codigo,
            });
        }
        iniciarSessaoVisita(transporte, { id: euId, nome: nomeFinal, visualId: visualFinal, ehDono: false });
        return { ok: true, modo: convite.modo, aviso: 'Você entrou na visita! Ande tocando no chão e fale pelo botão de visita.' };
    } catch (e: any) {
        return { ok: false, erro: String(e && e.message || e) + ' Se o convite é seguro, confira se o SQL já foi aplicado. ' + PASSO_SQL_VISITA };
    }
};
W.officeFalarVisita = async (texto: string) => {
    if (!sessaoVisita) return { ok: false, erro: 'Nenhuma visita aberta agora.' };
    W.officeBalaoDono(texto);
    try { await sessaoVisita.falar(texto); return { ok: true }; }
    catch (e: any) { return { ok: false, erro: String(e && e.message || e) }; }
};
W.officeEncerrarVisita = async () => {
    try {
        if (transporteVisitaAtual && transporteVisitaAtual.modo === 'rpc' && transporteVisitaAtual.encerrarVisita)
            await transporteVisitaAtual.encerrarVisita();
        else if (transporteVisitaAtual && transporteVisitaAtual.encerrar)
            await transporteVisitaAtual.encerrar();
    } catch (e) { }
    if (sessaoVisita) { await sessaoVisita.parar(true); sessaoVisita = null; }
    transporteVisitaAtual = null;
    sincronizarVisitantes([], []);
    return { ok: true };
};
W.officeVisitantesAgora = () => [...visitantes.values()].map((v: any) =>
    ({ nome: v.nome, sala: v.sala, x: v.atualX, y: v.atualY, visualId: v.visualId }));
W.officeSalvarMundoNuvem = async () => {
    const cfg = configVisita();
    if (!cfg.credencialDono) return { ok: false, erro: 'Falta a credencial do dono neste aparelho. ' + PASSO_SQL_VISITA };
    try {
        const transporte = VIS.criarTransporteRpc({
            supabaseUrl: cfg.supabaseUrl, chavePublica: cfg.chavePublica,
            credencialDono: cfg.credencialDono,
        });
        await transporte.salvarMundoNuvem(estadoEdicao, {
            visual: { dono: { ...pecasSalvas('Dono'), roupa: localStorage.getItem('roupaDono') || '' },
                estiloBalao: localStorage.getItem('estiloBalaoDono') || '' },
            sistema: JSON.parse(SIS.serializar(sistemaDono)),
            moedas: sistemaDono.saldo.moedas, nomeMundo: 'Mundo da equipe',
        });
        notificarSistema('Mundo salvo na nuvem', 'Backup completo salvo no Supabase.', 'nuvem');
        salvarSistemas();
        return { ok: true, aviso: 'Mundo salvo na nuvem.' };
    } catch (e: any) {
        return { ok: false, erro: 'Não deu para salvar na nuvem: ' + String(e && e.message || e) + '. ' + PASSO_SQL_VISITA };
    }
};
W.officeCarregarMundoNuvem = async () => {
    const cfg = configVisita();
    if (!cfg.credencialDono) return { ok: false, erro: 'Falta a credencial do dono neste aparelho. ' + PASSO_SQL_VISITA };
    try {
        const transporte = VIS.criarTransporteRpc({
            supabaseUrl: cfg.supabaseUrl, chavePublica: cfg.chavePublica,
            credencialDono: cfg.credencialDono,
        });
        const r = await transporte.carregarMundoNuvem({ catalogoNomes: Object.keys(ITEM_POR_NOME) });
        if (!r) return { ok: false, erro: 'Ainda não há mundo salvo na nuvem.' };
        pilhaDesfazer.push(JSON.stringify(estadoEdicao));
        estadoEdicao = r.estado;
        if (r.sistema) {
            const novoSistema = SIS.desserializar(JSON.stringify(r.sistema));
            Object.keys(sistemaDono).forEach(k => delete sistemaDono[k]);
            Object.assign(sistemaDono, novoSistema);
        }
        reaplicarTudo(); salvarSistemas();
        return { ok: true, aviso: 'Mundo carregado da nuvem.', atualizadoEm: r.atualizadoEm };
    } catch (e: any) {
        return { ok: false, erro: 'Não deu para carregar da nuvem: ' + String(e && e.message || e) + '. ' + PASSO_SQL_VISITA };
    }
};
W.__mundo = mundo;
