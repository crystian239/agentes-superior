// Servidor do hotel: contas, salas e assets do HabboAssets, com cópia permanente em cache/. Também entrega docs/, a versão web.
//   node servidor.mjs                 abre em http://127.0.0.1:3000
//   node servidor.mjs --baixar-tudo   copia o catálogo inteiro para cache/ e sai (pode interromper e repetir)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { aplicarModeracao, criarDenuncia, estaBanido, estaSilenciado, limiteFlood, normalizarNome, removerModeracao, adicionarAmigo, registrarDm, estaBloqueado } from './app-nativo/regras/motor/social.js';
import { BONUS_HC_DIARIO, comprarItem, precoDe, resgatarCredito, tetoPrecoMercado } from './app-nativo/regras/motor/economia.js';
import { abrirBanco } from './banco.mjs';
import { criarMuse } from './muse.mjs';
import { criarAgente, nomeDoAgente } from './agentes.mjs';
import { PASSO, Recusa, construir, demora, ehCor, lerPlanta, recusar, trocarPlanta, vazio } from './construir.mjs';
import { acharPar } from './app-nativo/regras/motor/teleporte.js';
import { arrumarCatalogo } from './app-nativo/regras/motor/loja.js';
import { lerNitro } from './app-nativo/regras/motor/nitro.js';
import { criarPonte, lerAgentes } from './ponte.mjs';

let db = abrirBanco(':memory:');
export function definirBanco(novo) {
    try { db?.fechar?.(); } catch {}
    db = novo;
    wiredVars.clear();
    modSalas.clear();
    liberados.clear();
    tentativas.clear();
    trocasAtivas.clear();
    mercado = [...db.listarMercado()];
}

const RAIZ = import.meta.dirname;
const PUBLICO = path.join(RAIZ, 'docs');
const REGRAS = path.join(RAIZ, 'app-nativo', 'regras');   // vai no instalador; docs não
const CACHE = path.join(RAIZ, 'cache');
const DADOS = path.join(CACHE, 'dados');
const API = 'https://www.habboassets.com/api/v2';
const CDN = 'https://cdn.habboassets.com';

async function baixar(url, opcoes = {}) {
    for (let tentativa = 1; ; tentativa++) {
        try {
            const r = await fetch(url, { ...opcoes, signal: AbortSignal.timeout(60_000) });
            if (r.ok) return Buffer.from(await r.arrayBuffer());
            await r.body?.cancel();
            if (r.status < 500 && r.status !== 429) throw Object.assign(new Error(`${r.status} ${url}`), { status: r.status });
            if (tentativa === 4) throw new Error(`${r.status} ${url}`);
        } catch (e) {
            if (e.status || tentativa === 4) throw e;
        }
        await new Promise(ok => setTimeout(ok, 1000 * 2 ** tentativa));
    }
}

function gravar(arquivo, dados) {
    fs.mkdirSync(path.dirname(arquivo), { recursive: true });
    const parcial = `${arquivo}.${process.pid}.parcial`;
    fs.writeFileSync(parcial, dados);
    fs.renameSync(parcial, arquivo);
}

// ---------- Dados do jogo: lidos de dentro do zip do client, por partes (~2 MB em vez de 77 MB)

async function abrirZip(url) {
    const faixa = (a, b) => baixar(url, { headers: { Range: `bytes=${a}-${b}` } });
    const tamanho = +(await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(20_000) })).headers.get('content-length');
    const fim = await faixa(Math.max(0, tamanho - 65_557), tamanho - 1);
    const e = fim.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
    if (e < 0) throw new Error('Pacote do client inválido');
    const indice = await faixa(fim.readUInt32LE(e + 16), fim.readUInt32LE(e + 16) + fim.readUInt32LE(e + 12) - 1);
    const entradas = {};
    for (let p = 0; p < indice.length;) {
        const nome = indice.readUInt16LE(p + 28);
        entradas[path.posix.basename(indice.toString('utf8', p + 46, p + 46 + nome))] =
            { metodo: indice.readUInt16LE(p + 10), tamanho: indice.readUInt32LE(p + 20), inicio: indice.readUInt32LE(p + 42) };
        p += 46 + nome + indice.readUInt16LE(p + 30) + indice.readUInt16LE(p + 32);
    }
    return async nome => {
        const { metodo, tamanho, inicio } = entradas[nome] ?? (() => { throw new Error(`${nome} não está no pacote`); })();
        const b = await faixa(inicio, inicio + 30 + 1024 + tamanho);
        const corpo = 30 + b.readUInt16LE(26) + b.readUInt16LE(28);
        const dados = b.subarray(corpo, corpo + tamanho);
        return metodo ? zlib.inflateRawSync(dados) : dados;
    };
}

const atributos = texto => Object.fromEntries([...texto.matchAll(/([\w-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));
const semEntidades = t => t.replace(/&(amp|lt|gt|quot|apos|#\d+);/g, (_, e) =>
    ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[e] ?? String.fromCodePoint(+e.slice(1)));

export function lerMoveis(xml) {
    const parede = xml.indexOf('<wallitemtypes>');
    return [...xml.matchAll(/<furnitype id="\d+" classname="([^"]+)">(.*?)<\/furnitype>/gs)].map(m => {
        const v = k => semEntidades(m[2].match(new RegExp(`<${k}>([^<]*)</${k}>`))?.[1] ?? '');
        return {
            classe: m[1], nome: v('name') || m[1], desc: v('description'), rev: v('revision'), cat: v('category') || 'other', linha: v('furniline'),
            x: +v('xdim') || 1, y: +v('ydim') || 1, altura: +v('height') || 0,
            pisa: +v('canstandon'), senta: +v('cansiton'), deita: +v('canlayon'), empilha: +v('canputstuffon'),
            parede: +(parede >= 0 && m.index > parede),
        };
    });
}

export function lerFigura(figuredata, figuremap) {
    const cores = {}, tipos = {}, partes = {}, revisoes = {};
    for (const p of figuredata.matchAll(/<palette id="(\d+)">(.*?)<\/palette>/gs))
        cores[p[1]] = [...p[2].matchAll(/<color ([^>]*)>(\w+)</g)].map(c => {
            const a = atributos(c[1]);
            return { id: +a.id, hex: c[2], livre: a.selectable === '1' };
        });
    for (const t of figuredata.matchAll(/<settype ([^>]*)>(.*?)<\/settype>/gs)) {
        const a = atributos(t[1]);
        tipos[a.type] = {
            paleta: a.paletteid,
            conjuntos: [...t[2].matchAll(/<set ([^>]*?)(?:\/>|>(.*?)<\/set>)/gs)].map(s => {
                const c = atributos(s[1]);
                return {
                    id: +c.id, genero: c.gender, livre: c.selectable === '1',
                    partes: [...(s[2] ?? '').matchAll(/<part ([^>]*)\/>/g)].map(p => atributos(p[1])).sort((p, q) => p.index - q.index)
                        .map(p => ({ id: +p.id, tipo: p.type, cor: p.colorable === '1' ? +p.colorindex : 0 })),
                    esconde: [...(s[2] ?? '').matchAll(/<layer parttype="(\w+)"/g)].map(l => l[1]),
                };
            }),
        };
    }
    for (const l of figuremap.matchAll(/<lib id="([^"]+)" revision="(\d+)">(.*?)<\/lib>/gs)) {
        revisoes[l[1]] = l[2];
        for (const p of l[3].matchAll(/<part ([^>]*)\/>/g)) { const a = atributos(p[1]); partes[`${a.type}:${a.id}`] ??= l[1]; }
    }
    return { cores, tipos, partes, revisoes };
}

// Blocos de um SWF: [tipo, conteúdo].
function* blocosDoSwf(swf) {
    const b = swf.toString('latin1', 0, 3) === 'CWS' ? zlib.inflateSync(swf.subarray(8)) : swf.subarray(8);
    for (let p = Math.ceil((5 + (b[0] >> 3) * 4) / 8) + 4; p < b.length;) {
        const cab = b.readUInt16LE(p); p += 2;
        let n = cab & 63;
        if (n === 63) { n = b.readUInt32LE(p); p += 4; }
        yield [cab >> 6, b.subarray(p, p + n)];
        p += n;
    }
}

// As danças são XML embutido (tag 87) em um SWF.
function lerDanca(swf) {
    for (const [tipo, d] of blocosDoSwf(swf)) {
        const xml = tipo === 87 ? d.toString('utf8', 6) : '';
        if (xml.includes('<animation')) return [...xml.matchAll(/<frame>(.*?)<\/frame>/gs)].map(q =>
            Object.fromEntries([...q[1].matchAll(/<bodypart ([^>]*)>/g)].map(m => {
                const a = atributos(m[1]);
                return [a.id, { acao: a.action, quadro: +a.frame || 0, dx: +a.dx || 0, dy: +a.dy || 0, dd: +a.dd || 0 }];
            })));
    }
    throw new Error('SWF de dança sem animação');
}

// Quadros de um efeito de avatar feito de uma camada só: pixels RGBA em base64 e posição em relação à origem do boneco.
export function lerEfeito(swf) {
    const imagens = {}, nomes = {}, quadros = [];
    let manifesto = '';
    for (const [tipo, d] of blocosDoSwf(swf)) {
        if (tipo === 36) {
            const p = zlib.inflateSync(d.subarray(7));   // ARGB já multiplicado pelo alfa
            for (let i = 0; i < p.length; i += 4) {
                const [a, ...cor] = p.subarray(i, i + 4);
                p.set([...cor.map(c => a && Math.min(255, Math.round(c * 255 / a))), a], i);
            }
            imagens[d.readUInt16LE(0)] = { w: d.readUInt16LE(3), h: d.readUInt16LE(5), rgba: p.toString('base64') };
        } else if (tipo === 76) {
            for (let n = d.readUInt16LE(0), p = 2; n > 0; n--) {
                const fim = d.indexOf(0, p + 2);
                nomes[d.toString('utf8', p + 2, fim)] = d.readUInt16LE(p); p = fim + 1;
            }
        } else if (tipo === 87 && d.includes('<manifest')) manifesto = d.toString('utf8', 6);
    }
    const lib = manifesto.match(/<library id="([^"]+)"/)?.[1];
    for (const [, nome, n, x, y] of manifesto.matchAll(/<asset name="(h_\w+_(\d+))"[^>]*>\s*<param key="offset" value="(-?\d+),(-?\d+)"/g))
        quadros[n] = { ...imagens[nomes[`${lib}_${nome}`]], x: -x, y: -y };
    if (!quadros.length || quadros.some(q => !q.rgba)) throw new Error('SWF de efeito sem quadros');
    return quadros;
}

let moveis, figura, catalogo;
const FORMATO = 3;   // aumente quando um leitor mudar ou entrar um arquivo novo, para refazer os dados já salvos
const urls = new Map();   // caminho dentro de cache/ -> URL de origem; só o que está aqui pode ser baixado

async function atualizarDados() {
    const marca = path.join(DADOS, 'build.txt');
    const atual = fs.existsSync(marca) ? fs.readFileSync(marca, 'utf8') : '';
    try {
        const build = JSON.parse(await baixar(`${API}/swfs/builds`)).data[0].name, versao = `${build} ${FORMATO}`;
        if (versao !== atual) {
            console.log(`Baixando dados do client ${build}...`);
            const ler = await abrirZip(`${CDN}/packs/${build}.zip`);
            const texto = async n => (await ler(n)).toString('utf8');
            gravar(path.join(DADOS, 'moveis.json'), JSON.stringify(lerMoveis(await texto('furnidata_xml.xml'))));
            gravar(path.join(DADOS, 'figura.json'), JSON.stringify(lerFigura(await texto('figuredata.xml'), await texto('figuremap.xml'))));
            const dancas = [];
            for (let i = 1; i <= 4; i++) dancas.push(lerDanca(await ler(`Dance${i}.swf`)));
            gravar(path.join(DADOS, 'dancas.json'), JSON.stringify(dancas));
            const efeitos = {};
            for (const n of ['Twinkle', 'BlueTwinkle']) efeitos[n] = lerEfeito(await ler(`${n}.swf`));
            gravar(path.join(DADOS, 'efeitos.json'), JSON.stringify(efeitos));
            gravar(marca, versao);
        }
    } catch (e) {
        if (!atual) throw e;
        console.warn(`HabboAssets indisponível (${e.message}); usando a cópia local.`);
    }
    moveis = JSON.parse(fs.readFileSync(path.join(DADOS, 'moveis.json'), 'utf8'));
    figura = JSON.parse(fs.readFileSync(path.join(DADOS, 'figura.json'), 'utf8'));
    catalogo = arrumarCatalogo(structuredClone(moveis));
    urls.clear();
    // Os nomes vêm da internet e viram caminho no disco.
    const registrar = (pasta, nome, url) => { if (/^[\w\-. ]+$/.test(nome)) urls.set(`${pasta}/${nome}`, url); };
    for (const { classe, rev } of moveis) {
        const base = classe.split('*')[0], icone = `${classe.replace('*', '_')}_icon.png`;
        registrar('furni', `${base}.nitro`, `${CDN}/derived/furni/${rev}/${base}/${base}.nitro`);
        registrar('icones', icone, `${CDN}/images.habbo.com/dcr/hof_furni/${rev}/${icone}`);
    }
    for (const [lib, rev] of Object.entries(figura.revisoes))
        registrar('roupas', `${lib}.nitro`, `${CDN}/derived/clothing/${lib}/${rev}/${lib}.nitro`);
    for (const { conjuntos } of Object.values(figura.tipos)) for (const c of conjuntos) {
        const lib = c.livre && c.partes.map(p => figura.partes[`${p.tipo}:${p.id}`]).find(Boolean);
        if (lib) registrar('previas', `${c.id}.png`, `${CDN}/derived/clothing/${lib}/${figura.revisoes[lib]}/set_${c.id}.png`);
    }
}

// ---------- Cache

// A revisão entra no nome em disco: quando o Habbo troca um asset, a versão nova é baixada.
export function arquivoLocal(chave, url) {
    const rev = url.match(/\/(\d+)\//)?.[1] ?? '0';
    const { dir, name, ext } = path.posix.parse(chave);
    // Há nomes que só diferem em maiúsculas (shirt_f_x e shirt_F_x) e o Windows não os separa.
    const caixa = [...name].map((c, i) => c !== c.toLowerCase() ? i.toString(36) : '').filter(Boolean).join('-');
    return path.join(CACHE, dir, `${name}@${rev}${caixa && `~${caixa}`}${ext}`);
}

const emCurso = new Map();
async function obter(chave) {
    const url = urls.get(chave);
    if (!url) throw Object.assign(new Error('Asset desconhecido'), { status: 404 });
    const arquivo = arquivoLocal(chave, url);
    if (fs.existsSync(arquivo)) return arquivo;
    if (!emCurso.has(arquivo)) emCurso.set(arquivo, baixar(url)
        .then(d => { gravar(arquivo, d); return arquivo; })
        .finally(() => emCurso.delete(arquivo)));
    return emCurso.get(arquivo);
}

// Direções e estados que o desenho de um móvel tem; nulo se ele não tem desenho. A mesma leitura de app-nativo/regras/motor/mobi.js.
const desenhos = new Map();
async function desenhoDe(classe) {
    const base = classe.split('*')[0];
    if (desenhos.has(base)) return desenhos.get(base);
    let lido = null;
    try {
        const arquivos = await lerNitro(new Uint8Array(await fs.promises.readFile(await obter(`furni/${base}.nitro`))).buffer);
        const v = JSON.parse(Buffer.from(arquivos[Object.keys(arquivos).find(n => n.endsWith('.json'))])).visualizations.find(v => v.size === 64);
        if (v) lido = {
            dirs: Object.keys(v.directions ?? { 0: {} }).map(Number).sort((a, b) => a - b),
            estados: [...new Set([0, ...Object.keys(v.animations ?? {}).map(Number).filter(i => i < 100 && v.animations[i].transitionTo == null)])].sort((a, b) => a - b),
        };
    } catch (e) { if (e.status !== 404) { console.warn(`${base}: ${e.message}`); return null; } }
    desenhos.set(base, lido);
    return lido;
}

async function baixarTudo() {
    const fila = [...urls.keys()].filter(c => !fs.existsSync(arquivoLocal(c, urls.get(c))));
    const total = fila.length, falhas = [];
    let feitos = 0;
    console.log(`${urls.size} arquivos no catálogo, ${total} para baixar.`);
    await Promise.all(Array.from({ length: 16 }, async () => {
        for (let chave; (chave = fila.pop());) {
            try { await obter(chave); } catch (e) { falhas.push(`${chave}\t${e.message}`); }
            if (++feitos % 500 === 0 || feitos === total) console.log(`${feitos}/${total} (${falhas.length} falhas)`);
        }
    }));
    gravar(path.join(CACHE, 'falhas.txt'), falhas.sort().join('\n'));
    console.log(`Pronto. ${total - falhas.length} baixados, ${falhas.length} sem arquivo na origem ou com erro (cache/falhas.txt).`);
}

// ---------- HTTP

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp3': 'audio/mpeg', '.nitro': 'application/octet-stream' };

// Cada aba recebe uma chave privada para enviar e um identificador público para receber sussurros.
const conexoes = new Map();
const enviar = (c, dados) => c.res.write(`data: ${JSON.stringify(dados)}\n\n`);
const presentes = sala => [...conexoes.values()].filter(c => c.sala === sala);
function atualizarLista(sala) {
    const lista = presentes(sala);
    const pessoas = lista.map(({ id, nome, contaId, avatar }) => ({
        id, nome, contaId,
        ...(avatar?.figura && { avatar }),
    }));
    for (const c of lista) enviar(c, { pessoas });
}

function tokenDaReq(req) {
    const auth = req.headers?.authorization || '';
    if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
    try { return new URL(req.url, 'http://x').searchParams.get('token') || ''; } catch { return ''; }
}
// Quem é a pessoa vem só da sessão; ids e nomes escritos no pedido não valem como identidade.
const contaDaReq = req => db.obterSessao(tokenDaReq(req))?.conta;
const contaOu401 = (req, res) => {
    const c = contaDaReq(req);
    if (!c) jsonResp(res, 401, { erro: 'Entre na sua conta.' });
    return c;
};
// Do nome digitado para o id: primeiro quem está online (a segunda aba de alguém aparece como "Ana #2"), depois o cadastro.
const idPeloNome = nome => {
    const chave = normalizarNome(nome);
    return [...conexoes.values()].find(c => normalizarNome(c.nome) === chave)?.contaId ?? db.contaPorNome(nome)?.id;
};
function enviarPara(contaId, dados) {
    // Amizade e recado vão também para o app nativo; "semCaixa" só vale para presentes e trocas.
    const abas = [...conexoes.values()].filter(c => c.contaId === contaId);
    for (const c of abas) enviar(c, dados);
    return abas.length;
}

// O que cada convidado pode: entrar sem senha, mudar móveis de lugar, falar com os agentes do dono e mexer no quadro.
const PODE_CONVIDADO = ['entrar', 'arrumar', 'agentes', 'tarefas'], MAX_CONVIDADOS = 8;
const podeDoConvidado = (sala, contaId) => { const m = obterModSala(sala); return db.convidadoPode(m, contaId) ? m.convidados[contaId].pode : []; };
// As regras de cada sala ficam no banco, junto da sala; as públicas não estão lá e são abertas.
const liberados = new Set();   // `sala:conta` de quem acertou a senha ou teve a campainha atendida
const ehDono = (sala, contaId) => !!contaId && db.obterSala(sala)?.donoId === contaId;
function barreira(sala, contaId) {
    const reg = db.obterSala(sala), acesso = reg?.dados.acesso || 'aberta';
    if (!reg || reg.donoId === contaId) return null;
    if (estaBanido(obterModSala(sala), contaId)) return 'banido';
    if (db.convidadoPode(obterModSala(sala), contaId, 'entrar')) return null;
    return acesso === 'aberta' || acesso !== 'invisivel' && liberados.has(`${sala}:${contaId}`) ? null : acesso;
}

const falaValida = texto => typeof texto === 'string' && !!texto.trim() && texto.length <= 120 && !/\p{Cc}/u.test(texto);
// Passou do limite de mensagens da sala? Se não, a fala já fica contada.
function flood(c, texto) {
    const agora = Date.now(), lim = limiteFlood(db.obterSala(c.sala)?.dados.chatCfg?.protecao), t = texto.trim().toLowerCase();
    c.recentes = c.recentes.filter(m => agora - m.hora < lim.janelaMs);
    if (c.recentes.length >= lim.maxMensagens || c.recentes.filter(m => m.texto === t).length >= lim.maxRepetidas) return true;
    c.recentes.push({ texto: t, hora: agora });
    return false;
}

// Quem está no site entra na sala como conexão sem conta (ponte.mjs): dá para ver e conversar, e nada mais.
let ponte = null;
export const ligarPonte = (env, opcoes) => {
    const pasta = opcoes?.pastaAgentes ?? path.join(CACHE, 'agentes'), fora = path.join(pasta, 'fora.json');
    const agentesFora = {
        ler() { try { return JSON.parse(fs.readFileSync(fora, 'utf8')); } catch { return []; } },
        gravar(x) { try { fs.mkdirSync(pasta, { recursive: true }); fs.writeFileSync(fora, JSON.stringify(x)); } catch (e) { console.warn(`Agentes dos outros: ${e.message}`); } },
    };
    ponte = criarPonte(env, {
        conexoes, presentes, enviar, atualizarLista, falaValida, flood, agentesFora,
        agentesDaSala: sala => lerAgentes(pasta, sala),
        estadoSala: sala => {
            const reg = db?.obterSala?.(sala);
            if (!reg?.dados) return null;
            const { senha, ...semSenha } = reg.dados;
            return semSenha;
        },
    }, opcoes);
};
const SO_CONVERSA = { erro: 'Essa pessoa está no site: por enquanto só dá para falar ou gritar na sala.' };
const doSite = (...quem) => [...conexoes.values()].some(c => c.remoto && quem.some(q => q === c.id || normalizarNome(q) === normalizarNome(c.nome)));

export async function chat(req, res) {
    const fim = status => res.writeHead(status).end();
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return fim(403);
    if (req.method === 'GET') {
        const p = new URL(req.url, 'http://x').searchParams, sala = p.get('sala'), dela = contaDaReq(req);
        if (!dela) return fim(401);
        if (!sala || !/^[\w-]{1,64}$/.test(sala)) return fim(400);
        if (barreira(sala, dela.id)) return fim(403);
        const chave = crypto.randomUUID(), id = crypto.randomUUID();
        const nomes = new Set(presentes(sala).map(c => c.nome.toLowerCase()));
        let apelido = dela.nome;
        for (let i = 2; nomes.has(apelido.toLowerCase()); i++) apelido = `${dela.nome} #${i}`;
        const figuraParam = p.get('figura')?.slice(0, 200) || '';
        const xParam = Number(p.get('x')), yParam = Number(p.get('y')), dirParam = Number(p.get('dir'));
        const avatar = {
            figura: figuraParam,
            lema: (p.get('lema') || '').slice(0, 38),
            x: Number.isFinite(xParam) ? xParam : 0,
            y: Number.isFinite(yParam) ? yParam : 0,
            z: 0,
            dir: Number.isFinite(dirParam) ? ((Math.round(dirParam) % 8) + 8) % 8 : 2,
            base: 'std', danca: 0, noChao: false, dormindo: false, handitem: 0, efeitoId: 0,
        };
        const c = { res, id, chave, sala, nome: apelido, contaId: dela.id, recentes: [], avatar,
            // O app nativo ainda não guarda presentes e trocas: para eles, quem está só no app conta como fora do hotel.
            semCaixa: p.get('app') === '1',
            // O app novo troca móveis: quem mexe no inventário dele é o servidor.
            trocaNativa: p.get('app') === '1' && p.get('troca') === '1' };
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
        conexoes.set(chave, c);
        res.on('close', () => { conexoes.delete(chave); largarTrocas(chave); ponte?.sair(c); atualizarLista(sala); });
        enviar(c, { chave, id, convidado: podeDoConvidado(sala, dela.id) });
        ponte?.entrar(c);
        return atualizarLista(sala);
    }
    if (req.method !== 'POST') return fim(405);
    if (req.headers['content-type'] !== 'application/json') return fim(415);
    let corpo = '';
    try {
        req.setEncoding('utf8');
        for await (const parte of req) {
            corpo += parte;
            if (corpo.length > 2048) return fim(413);
        }
        corpo = JSON.parse(corpo);
    } catch { return fim(400); }
    const { chave, modo, texto, para, x, y } = corpo ?? {}, c = conexoes.get(chave);
    if (!c) return fim(401);
    if (estaSilenciado(obterModSala(c.sala), c.contaId)) return fim(403);
    // O agente vive no PC do dono: é ele quem conta aos convidados o que o agente respondeu.
    if (corpo.agente !== undefined) {
        const agente = String(corpo.agente).replace(/\p{C}/gu, '').trim().slice(0, 30);
        if (!ehDono(c.sala, c.contaId)) return fim(403);
        if (!agente || typeof texto !== 'string' || !texto.trim() || texto.length > 900 || /\p{Cc}/u.test(texto)) return fim(400);
        for (const a of presentes(c.sala)) enviar(a, { modo: 'falar', texto: texto.trim(), de: c.id, nome: agente, agente: true });
        return fim(204);
    }
    if (!['falar', 'gritar', 'sussurrar'].includes(modo) || !falaValida(texto)) return fim(400);
    const sala = presentes(c.sala), alvo = sala.find(a => a.id === para);
    if (modo === 'sussurrar' ? !alvo || alvo === c : para != null) return fim(409);
    const pos = typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y) ? { x, y } : {};
    if (alvo?.remoto) {
        if (modo === 'sussurrar' && ponte?.sussurrar(c, alvo.id, { texto: texto.trim(), ...pos })) {
            enviar(c, { modo, texto: texto.trim(), de: c.id, nome: c.nome, para: alvo.nome, ...pos });
            return fim(204);
        }
        return jsonResp(res, 400, SO_CONVERSA);
    }
    if (flood(c, texto)) return fim(429);
    const pode = alvo ? [] : podeDoConvidado(c.sala, c.contaId);
    for (const a of alvo ? [c, alvo] : sala) enviar(a, { modo, texto: texto.trim(), de: c.id, nome: c.nome, para: alvo?.nome, ...pos, ...(pode.length && ehDono(c.sala, a.contaId) && { convidado: pode }) });
    if (!alvo) ponte?.falar(c, { modo, texto: texto.trim(), ...pos });
    return fim(204);
}

// ---------- Agentes de IA: avatares sem pessoa por trás, que trabalham com as assinaturas do dono.

const agentes = new Map();   // `sala:tipo` -> conexão sem pessoa por trás
const motores = {
    ...Object.fromEntries(['claude', 'codex', 'antigravity'].map(tipo => [tipo, criarAgente(tipo, { pasta: path.join(CACHE, 'trabalho') })])),
    muse: criarMuse({ url: process.env.MUSE_URL || 'https://muse.ai/', pasta: path.join(CACHE, 'muse-navegador') }),
};
export const definirMotor = (tipo, novo) => { motores[tipo] = novo; };
const ROUPAS = {
    claude: 'hd-180-10.hr-100-45.ch-255-66.lg-280-110.sh-305-62', codex: 'hd-180-1.hr-828-61.ch-255-91.lg-280-64.sh-305-62',
    antigravity: 'hd-180-2.hr-110-39.ch-255-82.lg-280-82.sh-305-62', muse: 'hd-180-10.hr-831-37.ch-255-71.lg-280-110.sh-305-62',
};
const recortar = (t, n) => t.length > n ? `${t.slice(0, n - 1)}…` : t;

export async function agente(req, res) {
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return jsonResp(res, 403);
    if (req.method !== 'POST') return jsonResp(res, 405);
    const dela = contaOu401(req, res);
    if (!dela) return;
    // As assinaturas são de uso individual e os agentes mexem no computador dela: só o dono dá ordens, os amigos assistem.
    const dono = process.env.AGENTES_DONO?.trim().toLowerCase();
    if (!dono || dela.usuario !== dono) return jsonResp(res, 403, { erro: dono ? 'Só o dono dos agentes pode dar ordens a eles.' : 'Falta pôr o seu usuário em AGENTES_DONO, no arquivo .env.' });
    const corpo = await lerJson(req, res, 8192);
    if (!corpo) return;
    const c = conexoes.get(corpo.chave), texto = String(corpo.texto ?? '').replace(/\s+/g, ' ').trim();
    if (!c || c.contaId !== dela.id) return jsonResp(res, 401);
    const { tipo } = corpo;
    if (!Object.hasOwn(motores, tipo)) return jsonResp(res, 400, { erro: 'Não conheço esse agente.' });
    if (!texto || texto.length > 1000) return jsonResp(res, 400, { erro: 'Escreva o pedido depois do nome do agente (até 1000 letras).' });
    const { sala } = c, lugarDele = `${sala}:${tipo}`, nome = nomeDoAgente(tipo) ?? 'Muse', motor = motores[tipo];
    let a = agentes.get(lugarDele);
    if (texto.toLowerCase() === 'sair') {
        if (a) { agentes.delete(lugarDele); conexoes.delete(a.chave); atualizarLista(sala); motor.sair(sala); }
        return jsonResp(res, 204);
    }
    if (a?.ocupado) return jsonResp(res, 409, { erro: `${nome} ainda está trabalhando nesta sala.` });
    if (!a) {
        a = { res: { write() {} }, id: crypto.randomUUID(), chave: crypto.randomUUID(), sala, nome, contaId: null, recentes: [],
            avatar: { figura: ROUPAS[tipo], lema: 'Agente de IA', dir: 2 } };
        agentes.set(lugarDele, a); conexoes.set(a.chave, a);
        atualizarLista(sala);
    }
    a.ocupado = true;
    const todos = dados => { if (agentes.get(lugarDele) === a) for (const p of presentes(sala)) enviar(p, dados); };
    const falar = (t, fim) => todos({ modo: 'falar', texto: t, de: a.id, nome: a.nome, fim });
    const mexer = extra => { const { destino, gesto, ...fica } = extra; Object.assign(a.avatar, fica); todos({ avatar: { id: a.id, ...extra } }); };
    todos({ modo: 'falar', texto: `${nome}, ${texto}`, de: c.id, nome: c.nome });
    const lugar = corpo.lugar;
    if (Array.isArray(lugar) && lugar.length === 2 && lugar.every(Number.isInteger)) mexer({ destino: lugar, x: lugar[0], y: lugar[1] });
    mexer({ lema: recortar(`Trabalhando: ${texto}`, 38) });
    jsonResp(res, 202);

    let ultimo = 0;
    try {
        const resposta = await motor.pedir(sala, texto, passo => {
            if (passo.login) return falar('Preciso que o dono entre na conta do Muse, na janela que abriu no computador do hotel.');
            if (Date.now() - ultimo < 2500) return;
            ultimo = Date.now();
            falar(recortar(passo.texto.split('\n').at(-1), 120));
        });
        falar(recortar(resposta, 4000), true);
        mexer({ gesto: 'Acenar' });
    } catch (e) {
        falar(`Não consegui: ${e.message}`);
    } finally {
        a.ocupado = false;
        mexer({ lema: 'Agente de IA' });
    }
}

const wiredVars = new Map();
const campainhas = new Map();     // id -> { id, sala, contaId, status }
const modSalas = new Map();       // salaId -> { silenciados: {}, banidos: {} }, pelo id da conta
const denunciasServidor = [];
const tentativas = new Map();    // usuário -> { erros, ate }
const eventosAtivos = [];
const trocasAtivas = new Map();
let mercado = [...db.listarMercado()];

const obterModSala = salaId => {
    if (!modSalas.has(salaId)) modSalas.set(salaId, db.lerModeracao(salaId));
    return modSalas.get(salaId);
};

async function lerJson(req, res, limite = 1024) {
    if (req.headers['content-type'] !== 'application/json') { res.writeHead(415).end(); return null; }
    let corpo = '';
    try {
        req.setEncoding('utf8');
        for await (const parte of req) {
            corpo += parte;
            if (corpo.length > limite) { res.writeHead(413).end(); return null; }
        }
        return JSON.parse(corpo);
    } catch { res.writeHead(400).end(); return null; }
}

const jsonResp = (res, status, corpo) => {
    if (corpo === undefined) return res.writeHead(status).end();
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(corpo));
};

export async function wiredVar(req, res) {
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return jsonResp(res, 403);
    if (req.method === 'GET') {
        const chave = new URL(req.url, 'http://x').searchParams.get('chave')?.trim();
        if (!chave || !/^[\w.-]{1,64}$/.test(chave)) return jsonResp(res, 400);
        const valor = wiredVars.has(chave) ? wiredVars.get(chave) : db.lerWiredVar(chave);
        return jsonResp(res, 200, { chave, valor });
    }
    if (req.method !== 'POST') return jsonResp(res, 405);
    if (!contaOu401(req, res)) return;
    const corpo = await lerJson(req, res, 512);
    if (!corpo) return;
    const { chave, valor } = corpo;
    if (typeof chave !== 'string' || !/^[\w.-]{1,64}$/.test(chave) || typeof valor !== 'number' || !Number.isFinite(valor)) return jsonResp(res, 400);
    if (!wiredVars.has(chave) && wiredVars.size >= 500) wiredVars.delete(wiredVars.keys().next().value);
    wiredVars.set(chave, valor);
    db.gravarWiredVar(chave, valor);
    return jsonResp(res, 200, { chave, valor });
}

export function salasEstado(req, res) {
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return jsonResp(res, 403);
    if (req.method !== 'GET') return jsonResp(res, 405);
    const lotacao = {};
    for (const c of conexoes.values()) lotacao[c.sala] = (lotacao[c.sala] ?? 0) + 1;
    return jsonResp(res, 200, { lotacao });
}

export async function salasAcesso(req, res) {
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return jsonResp(res, 403);
    if (req.method === 'GET') {
        const id = new URL(req.url, 'http://x').searchParams.get('campainha');
        const c = id && campainhas.get(id);
        if (!c) return jsonResp(res, 404);
        return jsonResp(res, 200, { status: c.status });
    }
    if (req.method !== 'POST') return jsonResp(res, 405);
    const dela = contaOu401(req, res);
    if (!dela) return;
    const corpo = await lerJson(req, res, 1024);
    if (!corpo) return;
    const { acao, sala } = corpo;
    if (acao === 'entrar') {
        if (!sala || !/^[\w-]{1,64}$/.test(sala)) return jsonResp(res, 400);
        const reg = db.obterSala(sala), maxPessoas = reg?.dados.maxPessoas || 50, motivo = barreira(sala, dela.id);
        if (motivo === 'banido' || motivo === 'invisivel') return jsonResp(res, 403, { erro: motivo });
        if (presentes(sala).length >= maxPessoas) return jsonResp(res, 409, { erro: 'lotada', maxPessoas });
        if (motivo === 'senha') {
            if (!reg.dados.senha || corpo.senha !== reg.dados.senha) return jsonResp(res, 403, { erro: 'senha' });
            liberados.add(`${sala}:${dela.id}`);
        }
        if (motivo === 'campainha') {
            const donos = presentes(sala).filter(c => c.contaId === reg.donoId);
            if (!donos.length) return jsonResp(res, 403, { erro: 'ausente' });
            const id = crypto.randomUUID();
            campainhas.set(id, { id, sala, contaId: dela.id, status: 'pendente' });
            if (campainhas.size > 200) campainhas.delete(campainhas.keys().next().value);
            for (const c of donos) enviar(c, { campainha: { id, nome: dela.nome, sala } });
            return jsonResp(res, 202, { campainha: id });
        }
        return jsonResp(res, 200, { ok: true });
    }
    if (acao === 'campainha_responder') {
        const pedido = typeof corpo.id === 'string' ? campainhas.get(corpo.id) : null;
        if (!pedido) return jsonResp(res, 404);
        if (!ehDono(pedido.sala, dela.id)) return jsonResp(res, 403, { erro: 'proibido' });
        pedido.status = corpo.aceitar ? 'aceito' : 'recusado';
        if (corpo.aceitar) liberados.add(`${pedido.sala}:${pedido.contaId}`);
        return jsonResp(res, 204);
    }
    return jsonResp(res, 400);
}

export async function interacao(req, res) {
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return jsonResp(res, 403);
    if (req.method !== 'POST') return jsonResp(res, 405);
    const corpo = await lerJson(req, res, 512);
    if (!corpo) return;
    const { chave, tipo, para, item } = corpo, c = conexoes.get(chave);
    if (!c) return jsonResp(res, 401);
    if (!['respeitar', 'passar_item', 'acenar', 'beijar'].includes(tipo)) return jsonResp(res, 400);
    const sala = presentes(c.sala), alvo = sala.find(a => a.id === para);
    if (!alvo || alvo === c) return jsonResp(res, 409);
    if (alvo.remoto) {
        const dados = { tipo, ...(item != null && { item: Number(item) || 0 }) };
        if (ponte?.interacao(c, alvo.id, dados)) {
            for (const a of sala) enviar(a, { interacao: { tipo, deId: c.id, deNome: c.nome, paraId: alvo.id, paraNome: alvo.nome, ...(item != null && { item: Number(item) || 0 }) } });
            return jsonResp(res, 204);
        }
        return jsonResp(res, 409, SO_CONVERSA);
    }
    const payload = { interacao: { tipo, deId: c.id, deNome: c.nome, paraId: alvo.id, paraNome: alvo.nome, ...(item != null && { item: Number(item) || 0 }) } };
    for (const a of sala) enviar(a, payload);
    return jsonResp(res, 204);
}

export async function moderacao(req, res) {
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return jsonResp(res, 403);
    const dela = contaOu401(req, res);
    if (!dela) return;
    if (req.method === 'GET') {
        const sala = new URL(req.url, 'http://x').searchParams.get('sala');
        if (!ehDono(sala, dela.id)) return jsonResp(res, 403, { erro: 'proibido' });
        const m = obterModSala(sala), agora = Date.now();
        const ativos = mapa => Object.values(mapa ?? {}).filter(e => e.expira === 0 || e.expira > agora);
        return jsonResp(res, 200, { silenciados: ativos(m.silenciados), banidos: ativos(m.banidos), convidados: Object.values(m.convidados ?? {}) });
    }
    if (req.method !== 'POST') return jsonResp(res, 405);
    const corpo = await lerJson(req, res, 2048);
    if (!corpo) return;
    const { acao, sala, alvo, minutos = 5, motivo = '' } = corpo;
    if (acao === 'denunciar') {
        if (!alvo) return jsonResp(res, 400);
        const den = criarDenuncia({ alvo, categoria: corpo.categoria, motivo, sala: sala ?? '', evidencias: corpo.evidencias, autor: dela.nome });
        den.autorId = dela.id;
        denunciasServidor.unshift(den);
        if (denunciasServidor.length > 200) denunciasServidor.length = 200;
        db.inserirDenuncia(den);
        return jsonResp(res, 201, { id: den.id, status: den.status });
    }
    if (!sala || !/^[\w-]{1,64}$/.test(sala) || !alvo) return jsonResp(res, 400);
    if (!ehDono(sala, dela.id)) return jsonResp(res, 403, { erro: 'proibido' });
    const id = idPeloNome(alvo), m = obterModSala(sala);
    if (!id) return jsonResp(res, 404, { erro: 'Pessoa não encontrada.' });
    if (id === dela.id) return jsonResp(res, 400, { erro: 'Você é o dono desta sala.' });
    const avisarAlvo = extra => { for (const c of presentes(sala)) if (c.contaId === id) enviar(c, { moderacao: { acao, sala, alvo, motivo, ...extra } }); };
    const tipo = { silenciar: 'silenciados', dessilenciar: 'silenciados', banir: 'banidos', desbanir: 'banidos' }[acao];
    if (acao === 'convidar' || acao === 'desconvidar') {
        const lista = m.convidados ??= {};
        if (acao === 'desconvidar') { delete lista[id]; liberados.delete(`${sala}:${id}`); }
        else {
            const pode = PODE_CONVIDADO.filter(p => Array.isArray(corpo.pode) && corpo.pode.includes(p)), dias = Number(corpo.dias) || 0;
            if (!pode.length || dias < 0 || dias > 365) return jsonResp(res, 400, { erro: 'Marque o que a pessoa pode fazer.' });
            if (!lista[id] && Object.keys(lista).length >= MAX_CONVIDADOS) return jsonResp(res, 409, { erro: `O quarto já tem ${MAX_CONVIDADOS} convidados.` });
            lista[id] = { nome: String(alvo), pode, expira: dias ? Date.now() + dias * 864e5 : 0 };
        }
        db.gravarModeracao(sala, m);
        avisarAlvo({ pode: podeDoConvidado(sala, id) });
        return jsonResp(res, 204);
    }
    if (acao === 'expulsar') avisarAlvo();
    else if (acao === 'dessilenciar' || acao === 'desbanir') removerModeracao(m, tipo, id);
    else if (tipo) {
        const min = Number(minutos) || (acao === 'banir' ? 0 : 5);
        aplicarModeracao(m, tipo, id, min);
        m[tipo][id].nome = String(alvo);
        avisarAlvo(acao === 'silenciar' ? { minutos: min } : {});
        if (acao === 'banir') {
            delete m.convidados?.[id];
            liberados.delete(`${sala}:${id}`);
            for (const c of presentes(sala)) if (c.contaId === id) c.res.end();
        }
    } else return jsonResp(res, 400);
    if (tipo) db.gravarModeracao(sala, m);
    return jsonResp(res, 204);
}

const temNome = (lista, nome) => (lista ?? []).some(n => normalizarNome(n?.nome ?? n) === normalizarNome(nome));
const semNome = (lista, nome) => (lista ?? []).filter(n => normalizarNome(n?.nome ?? n) !== normalizarNome(nome));
// Amizades e recados ficam guardados no perfil: chegam mesmo para quem está com o hotel fechado.
function mexerNoPerfil(contaId, mudar) {
    const p = db.perfilDe(contaId);
    if (!p) return;
    const parte = { amigos: p.amigos, pedidosAmizade: p.pedidosAmizade, pedidosEnviados: p.pedidosEnviados, mensagensPrivadas: p.mensagensPrivadas, recadosNovos: p.recadosNovos };
    mudar(parte);
    db.salvarEstadoConta(contaId, parte);
}

export async function mensagens(req, res) {
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return jsonResp(res, 403);
    if (req.method !== 'POST') return jsonResp(res, 405);
    const dela = contaOu401(req, res);
    if (!dela) return;
    const corpo = await lerJson(req, res, 1024);
    if (!corpo) return;
    const { para, texto } = corpo;
    if (!para || typeof texto !== 'string' || !texto.trim() || texto.length > 200) return jsonResp(res, 400);
    if (doSite(para)) {
        const limpo = texto.trim();
        if (ponte?.dm(dela.nome, para, limpo)) {
            const dm = { de: dela.nome, para, texto: limpo, hora: Date.now(), p2p: true };
            return jsonResp(res, 200, { entregue: 1, dm });
        }
        return jsonResp(res, 409, SO_CONVERSA);
    }
    const alvo = idPeloNome(para), destino = alvo && db.perfilDe(alvo);
    if (!destino) return jsonResp(res, 404, { erro: 'Não há ninguém com esse nome no hotel.' });
    const dm = { de: dela.nome, para: destino.nome, texto: texto.trim(), hora: Date.now() };
    mexerNoPerfil(dela.id, p => registrarDm(p, destino.nome, dm));
    if (estaBloqueado(destino.bloqueados, dela.nome)) return jsonResp(res, 200, { entregue: 0, dm });
    mexerNoPerfil(alvo, p => {
        const k = normalizarNome(dela.nome);
        registrarDm(p, dela.nome, dm);
        p.recadosNovos = { ...p.recadosNovos, [k]: (p.recadosNovos?.[k] ?? 0) + 1 };
    });
    return jsonResp(res, 200, { entregue: enviarPara(alvo, { dm }), dm });
}

const encontros = new Map();
export async function times(req, res) {
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return jsonResp(res, 403);
    if (!['GET','POST'].includes(req.method)) return jsonResp(res, 405);
    const eu = contaOu401(req, res);
    if (!eu) return;
    const corpo = req.method === 'POST' ? await lerJson(req, res, 12000) : {};
    if (!corpo) return;
    const erro = erro => jsonResp(res, 409, { erro });
    const agora = Date.now();
    for (const [id,t] of encontros) if (t.ate <= agora) encontros.delete(id);
    let t = encontros.get(eu.id);
    const disponivel = id => !encontros.has(id) || encontros.get(id).fim;
    const amigos = (a,b) => {
        const p = db.perfilDe(a), q = db.perfilDe(b);
        return p && q && temNome(p.amigos,q.nome) && temNome(q.amigos,p.nome) &&
            !estaBloqueado(p.bloqueados,q.nome) && !estaBloqueado(q.bloqueados,p.nome);
    };
    const { acao, nomes, pauta } = corpo;
    const valido = (s,n) => typeof s === 'string' && s.trim() && s.length <= n;
    if (['convidar','aceitar'].includes(acao) && !(Array.isArray(nomes) && nomes.length && nomes.length <= 6 && nomes.every(n=>valido(n,60))))
        return erro('Escolha de uma a seis IAs.');
    if (acao === 'convidar') {
        const alvo = typeof corpo.para === 'string' && idPeloNome(corpo.para);
        if (!alvo || alvo === eu.id || !amigos(eu.id,alvo)) return erro('Escolha um amigo confirmado.');
        if (!valido(pauta,1000)) return erro('Escreva um objetivo de até 1000 caracteres.');
        if (!disponivel(eu.id) || !disponivel(alvo)) return erro('Já existe um convite ou uma sessão em andamento.');
        t = { id:crypto.randomUUID(), contas:[eu.id,alvo], pauta, equipes:[nomes], falas:[], ordem:[], ate:agora+180000 };
        for (const id of t.contas) encontros.set(id,t);
        enviarPara(alvo,{ conviteIA:true });
    } else if (req.method === 'POST' && (!t || corpo.id !== t.id || t.fim)) return erro('Sessão encerrada.');
    if (!t) return jsonResp(res,200,{});
    const lado = t.contas.indexOf(eu.id), outro = t.contas[1-lado];
    function fechar(motivo) { t.fim = motivo; t.ate = agora+300000; }
    if (!t.fim && !amigos(...t.contas)) fechar('Amizade indisponível');
    if (!t.fim && acao === 'sair') fechar(t.ordem.length ? 'Interrompida' : lado ? 'Convite recusado' : 'Convite cancelado');
    if (!t.fim && acao === 'aceitar') {
        if (!lado || t.ordem.length) return erro('Convite indisponível.');
        t.equipes.push(nomes);
        for (let i=0; i<Math.max(...t.equipes.map(e=>e.length)); i++)
            for (const [l,e] of t.equipes.entries()) if (i<e.length) t.ordem.push([l,i]);
        t.ordem.push([0,0]);
        t.ate = agora+300000;
    }
    if (!t.fim && acao === 'falar') {
        const vez = t.ordem[t.falas.length];
        if (!vez || vez[0] !== lado || corpo.turno !== t.falas.length || !valido(corpo.texto,2000)) return erro('Resposta fora de turno ou inválida.');
        t.falas.push({ nome:t.equipes[lado][vez[1]], texto:corpo.texto, lado });
        t.ate = agora+300000;
        if (t.falas.length === t.ordem.length) fechar('Concluída');
    }
    const vez = t.ordem[t.falas.length];
    return jsonResp(res,200,{ id:t.id, amigo:db.perfilDe(outro)?.nome, lado, pauta:t.pauta, equipes:t.equipes,
        falas:t.falas, fim:t.fim, indice:!t.fim && vez?.[0] === lado ? vez[1] : -1, total:t.ordem.length });
}

export async function amizade(req, res) {
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return jsonResp(res, 403);
    if (req.method !== 'GET' && req.method !== 'POST') return jsonResp(res, 405);
    const dela = contaOu401(req, res);
    if (!dela) return;
    if (req.method === 'GET') {
        const busca = (new URL(req.url, 'http://x').searchParams.get('busca') ?? '').trim();
        if (busca) return jsonResp(res, 200, { achados: busca.length < 2 ? [] : db.buscarContas(busca, dela.id) });
        const meu = db.perfilDe(dela.id);
        const amigos = (meu.amigos ?? []).map(a => {
            const nome = a?.nome ?? a, id = idPeloNome(nome), outro = id && db.perfilDe(id);
            // Só quem também tem você na lista mostra onde está.
            const mutuo = !!outro && temNome(outro.amigos, dela.nome);
            const aqui = mutuo && [...conexoes.values()].find(c => c.contaId === id);
            return { nome, figura: outro?.figura ?? '', lema: mutuo ? outro.lema : '', online: !!aqui, sala: aqui ? aqui.sala : null };
        });
        return jsonResp(res, 200, { amigos, pedidos: meu.pedidosAmizade ?? [], enviados: meu.pedidosEnviados ?? [], conversas: meu.mensagensPrivadas ?? {}, novos: meu.recadosNovos ?? {} });
    }
    const corpo = await lerJson(req, res, 512);
    if (!corpo) return;
    let { acao } = corpo;
    const { para } = corpo;
    if (!['pedir', 'aceitar', 'recusar', 'remover', 'lido'].includes(acao) || !para) return jsonResp(res, 400);
    if (doSite(para)) {
        if (['pedir', 'aceitar', 'recusar', 'remover'].includes(acao) && ponte?.amizade(dela.nome, para, acao))
            return jsonResp(res, 204);
        return jsonResp(res, 409, SO_CONVERSA);
    }
    const alvo = idPeloNome(para), outro = alvo && db.perfilDe(alvo);
    if (!outro) return jsonResp(res, 404, { erro: 'Não há ninguém com esse nome no hotel.' });
    if (alvo === dela.id) return jsonResp(res, 400);
    if (acao === 'lido') {
        mexerNoPerfil(dela.id, p => { delete p.recadosNovos?.[normalizarNome(outro.nome)]; });
        return jsonResp(res, 204);
    }
    if (acao === 'remover') {
        mexerNoPerfil(dela.id, p => { p.amigos = semNome(p.amigos, outro.nome); });
        return jsonResp(res, 204);
    }
    const meu = db.perfilDe(dela.id), bloqueado = estaBloqueado(outro.bloqueados, dela.nome);
    if (acao === 'pedir' && temNome(meu.pedidosAmizade, outro.nome)) acao = 'aceitar';   // os dois se pediram
    if (acao === 'aceitar') {
        // Sem um pedido do outro lado, ninguém entra na lista de ninguém.
        if (!temNome(outro.pedidosEnviados, dela.nome) && !temNome(outro.amigos, dela.nome)) return jsonResp(res, 409, { erro: 'Esse pedido não existe mais.' });
        mexerNoPerfil(dela.id, p => { adicionarAmigo(p, { nome: outro.nome }); p.pedidosAmizade = semNome(p.pedidosAmizade, outro.nome); });
        mexerNoPerfil(alvo, p => { adicionarAmigo(p, { nome: dela.nome }); p.pedidosEnviados = semNome(p.pedidosEnviados, dela.nome); });
    } else if (acao === 'recusar') {
        mexerNoPerfil(dela.id, p => { p.pedidosAmizade = semNome(p.pedidosAmizade, outro.nome); });
        mexerNoPerfil(alvo, p => { p.pedidosEnviados = semNome(p.pedidosEnviados, dela.nome); });
    } else if (!bloqueado) {
        mexerNoPerfil(alvo, p => { p.pedidosAmizade = [...semNome(p.pedidosAmizade, dela.nome), dela.nome].slice(-50); });
        mexerNoPerfil(dela.id, p => { p.pedidosEnviados = [...semNome(p.pedidosEnviados, outro.nome), outro.nome].slice(-50); });
    }
    return jsonResp(res, 200, { entregue: bloqueado ? 0 : enviarPara(alvo, { amizade: { acao, de: dela.nome, para } }) });
}

const resumoCarteira = c => ({ ilimitada: true, creditos: c.creditos, duckets: c.duckets, diamantes: c.diamantes, hcAte: c.hcAte, bcAte: c.bcAte, bcUsados: c.bcUsados, bcLimite: c.bcLimite, vendas: c.vendas, totalItens: Object.values(c.itens).reduce((s, n) => s + n, 0) });

// O app nativo mudou algo desta conta: a versão web aberta em outro lugar atualiza a cópia dela, para não salvar a antiga por cima.
function avisarConta(contaId, dados, menos) {
    for (const c of conexoes.values()) if (c.contaId === contaId && !c.semCaixa && c.chave !== menos) enviar(c, { contaMudou: dados });
}

export async function economia(req, res) {
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return jsonResp(res, 403);
    const dela = contaOu401(req, res);
    if (!dela) return;
    if (req.method === 'GET') return jsonResp(res, 200, { carteira: resumoCarteira(db.obterCarteira(dela.id)), mercado: [...mercado] });
    if (req.method !== 'POST') return jsonResp(res, 405);
    const corpo = await lerJson(req, res, 2048);
    if (!corpo) return;
    const { acao } = corpo, donoId = dela.id, c = db.obterCarteira(donoId), agora = Date.now();
    if (acao === 'inventario') return jsonResp(res, 200, { carteira: resumoCarteira(c), inventario: db.verInventario(donoId) });
    if (acao === 'preco') return jsonResp(res, 200, precoDe(corpo));
    // Prêmio de uma caixa WIRED no app nativo: um móvel, direto no inventário.
    if (acao === 'premio') {
        if (typeof corpo.classe !== 'string' || !obra.catalogo?.has(corpo.classe)) return jsonResp(res, 400);
        const { inventario } = db.premiar(donoId, corpo.classe);
        avisarConta(donoId, { inventario });
        return jsonResp(res, 200, { inventario });
    }
    if (acao === 'sincronizar') return jsonResp(res, 200, { carteira: resumoCarteira(c), mercado: [...mercado] });
    if (acao === 'comprar') {
        const info = { classe: String(corpo.classe || ''), cat: String(corpo.cat || ''), linha: String(corpo.linha || '') };
        if (!info.classe) return jsonResp(res, 400);
        const qtd = Math.max(1, Math.min(100, Math.floor(Number(corpo.qtd) || 1)));
        const usarBc = !!corpo.usarBc && c.bcAte > agora;
        const r = comprarItem(c, info, qtd, { usarBc });
        if (!r.ok) return jsonResp(res, 409, { erro: r.erro, carteira: resumoCarteira(c) });
        if (!usarBc) c.itens[info.classe] = (c.itens[info.classe] ?? 0) + qtd;
        if (corpo.entregar === true) {
            const { inventario } = db.entregarCompra(donoId, c, info.classe, qtd, info.cat === 'teleport');
            avisarConta(donoId, { inventario });
            return jsonResp(res, 200, { ...r, carteira: resumoCarteira(c), inventario });
        }
        db.salvarCarteira(donoId, c);
        return jsonResp(res, 200, { ...r, carteira: resumoCarteira(c) });
    }
    if (acao === 'resgatar_credito') {
        const r = resgatarCredito(c, corpo.classe);
        if (!r.ok) return jsonResp(res, 400);
        db.salvarCarteira(donoId, c);
        return jsonResp(res, 200, { ...r, carteira: resumoCarteira(c) });
    }
    if (acao === 'assinar_clube') {
        const tipo = corpo.tipo === 'bc' ? 'bc' : 'hc';
        const trintaDias = 30 * 864e5;
        if (tipo === 'hc') c.hcAte = Math.max(agora, c.hcAte) + trintaDias;
        else { c.bcAte = Math.max(agora, c.bcAte) + trintaDias; c.bcLimite += 250; }
        db.salvarCarteira(donoId, c);
        return jsonResp(res, 200, { ok: true, tipo, carteira: resumoCarteira(c) });
    }
    if (acao === 'bonus_hc') {
        const hoje = new Date(agora).toISOString().slice(0, 10);
        if (c.hcAte <= agora) return jsonResp(res, 403, { erro: 'Assine o Habbo Club primeiro.' });
        if (c.bonusDia === hoje) return jsonResp(res, 409, { erro: 'Bônus diário já resgatado hoje.' });
        c.bonusDia = hoje; c.creditos += BONUS_HC_DIARIO;
        db.salvarCarteira(donoId, c);
        return jsonResp(res, 200, { ok: true, valor: BONUS_HC_DIARIO, carteira: resumoCarteira(c) });
    }
    if (acao === 'anunciar') {
        const preco = Math.floor(Number(corpo.preco) || 0), classe = String(corpo.classe || ''), nome = String(corpo.nome || classe).slice(0, 60);
        const teto = tetoPrecoMercado(c.vendas);
        if (!classe || preco < 1 || preco > teto) return jsonResp(res, 400, { erro: `Preço deve ficar entre 1 e ${teto} créditos.` });
        const oferta = { id: `mkt-${Date.now()}-${Math.floor(Math.random() * 1000)}`, classe, nome, vendedor: dela.nome, vendedorId: donoId, preco, criada: agora };
        // "entregar" (app nativo): o móvel sai do inventário aqui. O site tira o dele por conta própria.
        let inventario;
        if (corpo.entregar === true) {
            const r = db.anunciarDoInventario(donoId, oferta);
            if (!r) return jsonResp(res, 409, { erro: 'Você não tem esse móvel no inventário (teleporte em par não pode ser anunciado).' });
            ({ inventario } = r);
            avisarConta(donoId, { inventario });
        } else db.inserirOferta(oferta);
        mercado.unshift(oferta);
        return jsonResp(res, 201, { oferta, taxa: 0, carteira: resumoCarteira(c), mercado: [...mercado], inventario });
    }
    if (acao === 'comprar_mercado') {
        const idx = mercado.findIndex(o => o.id === corpo.id);
        if (idx < 0) return jsonResp(res, 404, { erro: 'Oferta não encontrada.' });
        const o = mercado[idx];
        const pagar = () => {
            c.itens[o.classe] = (c.itens[o.classe] ?? 0) + 1;
            db.salvarCarteira(donoId, c);
            const vend = db.obterCarteira(o.vendedorId);   // o próprio hotel vende e não tem carteira
            if (vend) {
                vend.creditos += o.preco; vend.vendas++;
                db.salvarCarteira(o.vendedorId, vend);
            }
            db.removerOferta(o.id);
        };
        let inventario;
        if (corpo.entregar === true) {
            ({ inventario } = db.entregarDoMercado(donoId, o.classe, pagar));
            avisarConta(donoId, { inventario });
        } else pagar();
        mercado.splice(idx, 1);
        return jsonResp(res, 200, { ok: true, oferta: o, carteira: resumoCarteira(c), mercado: [...mercado], inventario });
    }
    if (acao === 'cancelar_mercado') {
        const idx = mercado.findIndex(o => o.id === corpo.id && o.vendedorId === donoId);
        if (idx < 0) return jsonResp(res, 404);
        const removida = mercado[idx];
        let inventario;
        if (corpo.entregar === true) {
            ({ inventario } = db.entregarDoMercado(donoId, removida.classe, () => db.removerOferta(removida.id)));
            avisarConta(donoId, { inventario });
        } else db.removerOferta(removida.id);
        mercado.splice(idx, 1);
        return jsonResp(res, 200, { ok: true, oferta: removida, mercado: [...mercado], inventario });
    }
    if (acao === 'presentear') {
        const { para, classe, mensagem = '' } = corpo;
        if (!para || !classe) return jsonResp(res, 400);
        if (doSite(para)) return jsonResp(res, 409, SO_CONVERSA);
        // Só uma aba recebe: cada aba que recebe guarda o móvel no inventário.
        const id = idPeloNome(para), aba = [...conexoes.values()].find(x => x.contaId === id && !x.semCaixa);
        if (!aba) return jsonResp(res, 404, { erro: `${para} não está no hotel agora.` });
        enviar(aba, { presente: { de: dela.nome, para, classe, mensagem: String(mensagem).slice(0, 120) } });
        return jsonResp(res, 204);
    }
    if (acao === 'troca_concluir') {
        c.vendas++;
        db.salvarCarteira(donoId, c);
        return jsonResp(res, 200, { ok: true, carteira: resumoCarteira(c) });
    }
    return jsonResp(res, 400);
}

// ---------- Contas, Salas em rede, Presença e Trocas ao vivo

const LIMITE_ESTADO = 8_000_000;   // hotel inteiro de uma pessoa: milhares de móveis e as 12 fotos do álbum

export async function conta(req, res) {
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return jsonResp(res, 403);
    if (req.method === 'GET') {
        const dela = contaDaReq(req);
        if (!dela) return jsonResp(res, 200, { autenticado: false, convite: !!process.env.CONVITE });
        return jsonResp(res, 200, { autenticado: true, conta: dela, estado: db.carregarEstadoConta(dela.id) });
    }
    if (req.method !== 'POST') return jsonResp(res, 405);
    const corpo = await lerJson(req, res, LIMITE_ESTADO);
    if (!corpo) return;
    const { acao } = corpo;
    if (acao === 'registrar') {
        // Com CONVITE definido, só cria conta quem recebeu o código.
        if (process.env.CONVITE && String(corpo.convite ?? '').trim() !== process.env.CONVITE) return jsonResp(res, 403, { erro: 'Código de convite errado. Peça o código ao dono do hotel.' });
        const r = db.criarConta({ usuario: corpo.usuario, senha: corpo.senha, nome: corpo.nome, estadoLocal: corpo.estadoLocal });
        if (r.erro === 'usuario_existe') return jsonResp(res, 409, { erro: 'Este nome de usuário já existe.' });
        if (r.erro === 'nome_existe') return jsonResp(res, 409, { erro: 'Já existe alguém com esse nome no hotel.' });
        if (r.erro) return jsonResp(res, 400, { erro: r.erro === 'senha_curta' ? 'A senha deve ter pelo menos 4 caracteres.' : 'Usuário inválido (3 a 18 caracteres: a-z, 0-9, _, ., -).' });
        return jsonResp(res, 201, r);
    }
    if (acao === 'entrar') {
        const usuario = String(corpo.usuario ?? '').trim().toLowerCase().slice(0, 18), agora = Date.now();
        const t = tentativas.get(usuario) ?? { erros: 0, ate: 0 };
        if (t.ate > agora) return jsonResp(res, 429, { erro: 'Muitas senhas erradas. Espere um minuto e tente de novo.' });
        const r = db.autenticar({ usuario, senha: corpo.senha });
        if (!r) {
            if (tentativas.size > 1000) tentativas.clear();
            const erros = t.erros + 1;
            tentativas.set(usuario, erros >= 5 ? { erros: 0, ate: agora + 60_000 } : { erros, ate: 0 });
            return jsonResp(res, 401, { erro: 'Usuário ou senha incorretos.' });
        }
        tentativas.delete(usuario);
        return jsonResp(res, 200, r);
    }
    if (acao === 'sair') {
        db.encerrarSessao(tokenDaReq(req));
        return jsonResp(res, 204);
    }
    const dela = contaOu401(req, res);
    if (!dela) return;
    if (acao === 'salvar') {
        const r = db.salvarEstadoConta(dela.id, corpo.estado);
        if (!r) return jsonResp(res, 400);
        if (r.nome !== dela.nome) for (const c of conexoes.values()) if (c.contaId === dela.id) {
            c.nome = r.nome;
            for (const outro of presentes(c.sala)) if (outro !== c) enviar(outro, { avatar: { id: c.id, nome: c.nome } });
            ponte?.renomear(c);
            atualizarLista(c.sala);
        }
        return jsonResp(res, 200, { ok: true, nome: r.nome });
    }
    if (acao === 'migrar') {
        const r = db.migrarEstadoLocal(dela.id, corpo.estadoLocal);
        return jsonResp(res, 200, r);
    }
    return jsonResp(res, 400);
}

// ---------- Editor de quarto do app nativo: só os campos que ele manda mudam, e os móveis nunca vêm do app

const CATEGORIAS = ['Bate-papo', 'Festas', 'Jogos', 'Casas', 'Construção e decoração', 'Outras'], ACESSOS = ['aberta', 'campainha', 'senha', 'invisivel'];
function lerQuarto(q, antes = {}) {
    const texto = (k, max, nome) => typeof q[k] === 'string' && q[k].trim().length <= max ? q[k].trim() : recusar(`${nome} vai até ${max} letras.`);
    const um = (k, lista) => lista.includes(q[k]) ? q[k] : recusar(`"${k}" desconhecido.`), cor = k => ehCor(q[k]?.cor) ? q[k].cor : recusar('A cor precisa ser "#rrggbb".');
    const LER = {
        nome: () => texto('nome', 60, 'O nome') || recusar('Dê um nome ao quarto.'),
        desc: () => texto('desc', 160, 'A descrição'),
        categoria: () => um('categoria', CATEGORIAS),
        etiquetas: () => Array.isArray(q.etiquetas) && q.etiquetas.length <= 2 && q.etiquetas.every(e => typeof e === 'string' && e.trim() && e.length <= 30) ? q.etiquetas.map(e => e.trim()) : recusar('São até duas etiquetas, de até 30 letras.'),
        acesso: () => um('acesso', ACESSOS),
        senha: () => texto('senha', 40, 'A senha'),
        maxPessoas: () => Number.isInteger(q.maxPessoas) && q.maxPessoas >= 10 && q.maxPessoas <= 100 ? q.maxPessoas : recusar('A lotação vai de 10 a 100 pessoas.'),
        piso: () => ({ cor: cor('piso'), xadrez: !!q.piso.xadrez }),
        parede: () => ({ cor: cor('parede'), trama: !!q.parede.trama, oculta: !!q.parede.oculta }),
        atravessar: () => !!q.atravessar,
        planta: () => lerPlanta(q.planta),
    };
    const novo = Object.fromEntries(Object.keys(LER).filter(k => q[k] !== undefined).map(k => [k, LER[k]()])), fica = { ...antes, ...novo };
    if (fica.acesso === 'senha' && !fica.senha) recusar('Escreva a senha do quarto.');
    return novo;
}

function mexerNoQuarto(res, dela, corpo) {
    const { acao } = corpo, id = String(corpo.salaId ?? ''), quarto = corpo.quarto ?? {};
    const contar = salaEvento => { for (const c of presentes(id)) enviar(c, { salaEvento }); };
    if (acao === 'criar') {
        const novo = lerQuarto({ nome: '', planta: 'pequena', piso: { cor: '#989865' }, parede: { cor: '#bdbfce' }, ...quarto });
        return jsonResp(res, 201, { id: db.salvarSala(dela.id, dela.nome, { ...novo, id: crypto.randomUUID(), moveis: [] }).id });
    }
    if (acao === 'par') {
        // Para onde o teleporte leva. Quem está de visita também viaja; a porta do outro quarto continua valendo.
        const reg = db.obterSala(id), movel = !barreira(id, dela.id) && reg?.dados.moveis?.find(m => m.idMobi && m.idMobi === corpo.movelId);
        if (!movel) return jsonResp(res, 404, { erro: 'Este teleporte não está mais aqui.' });
        const salas = [reg.dados, ...db.listarSalas(dela.id).filter(s => s.donoId === reg.donoId && s.id !== id).map(s => db.obterSala(s.id).dados)].map(d => ({ ...d, moveis: d.moveis ?? [] }));
        const par = acharPar(salas, movel);
        return par?.movel.idMobi ? jsonResp(res, 200, { sala: salas[par.sala].id, nome: salas[par.sala].nome, movelId: par.movel.idMobi }) : jsonResp(res, 404, { erro: 'O par deste teleporte não está em nenhum quarto.' });
    }
    if (acao === 'configurar') {
        const ocupada = (x, y) => presentes(id).some(c => c.avatar?.x === x && c.avatar?.y === y);
        const r = db.reformarSala(dela.id, id, dados => {
            const novo = lerQuarto(quarto, dados), { ficam = dados.moveis, saem = [] } = novo.planta ? trocarPlanta(dados, novo.planta, obra.catalogo, ocupada) : {};
            // Entrada nova: quem já saiu precisa passar por ela de novo; quem está dentro continua.
            if (novo.acesso && novo.acesso !== dados.acesso || novo.senha !== undefined && novo.senha !== dados.senha) {
                for (const k of liberados) if (k.startsWith(`${id}:`)) liberados.delete(k);
                for (const c of presentes(id)) liberados.add(`${id}:${c.contaId}`);
            }
            Object.assign(dados, novo, { moveis: ficam });
            return { saem };
        });
        if (!r) return jsonResp(res, 403, { erro: 'Você não é dono deste quarto.' });
        const { senha, ...semSenha } = r.dados, { nome, desc, categoria, etiquetas, acesso, maxPessoas, planta, piso, parede, atravessar, moveis } = r.dados;
        contar({ op: 'atualizada', sala: semSenha });
        avisarConta(dela.id, { inventario: r.inventario, sala: { id, nome, desc, categoria, etiquetas, acesso, senha, maxPessoas, planta, piso, parede, atravessar, moveis } });
        return jsonResp(res, 200, { ok: true, saiu: r.saem, inventario: r.inventario });
    }
    if (acao === 'excluir') {
        const r = db.reformarSala(dela.id, id, ({ moveis = [] }) => ({ saem: moveis.map(m => vazio(m, obra.catalogo)), excluir: true }));
        if (!r) return jsonResp(res, 403, { erro: 'Você não é dono deste quarto.' });
        contar({ op: 'excluida' });
        return jsonResp(res, 200, { ok: true, saiu: r.saem, inventario: r.inventario });
    }
    // "abrir": troca o móvel de crédito por moedas, ou tira o que está no presente.
    let ganhou;
    const r = db.reformarSala(dela.id, id, ({ moveis = [] }) => {
        const i = moveis.findIndex(m => m.idMobi && m.idMobi === corpo.movelId), m = moveis[i], carteira = db.obterCarteira(dela.id), credito = m && resgatarCredito(carteira, m.classe);
        if (!credito?.ok && !m?.presente?.item) recusar('Este móvel não está mais no quarto.');
        moveis.splice(i, 1);
        if (credito.ok) { db.salvarCarteira(dela.id, carteira); ganhou = { creditos: credito.valor }; return {}; }
        ganhou = { classe: m.presente.item, de: m.presente.de };
        return { saem: [{ classe: m.presente.item }] };
    });
    if (!r) return jsonResp(res, 403, { erro: 'Só o dono pode abrir.' });
    contar({ op: 'guardar', movelId: corpo.movelId });
    avisarConta(dela.id, { inventario: r.inventario, sala: { id, moveis: r.dados.moveis } });
    return jsonResp(res, 200, { ...ganhou, inventario: r.inventario });
}

const OPS_DONO_SALA = new Set(['colocar', 'mover', 'girar', 'guardar', 'recolher_tudo', 'decorar', 'planta']);

export async function salasRede(req, res) {
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return jsonResp(res, 403);
    const dela = contaOu401(req, res);
    if (!dela) return;
    if (req.method === 'GET') {
        const id = new URL(req.url, 'http://x').searchParams.get('id');
        if (id) {
            const reg = db.obterSala(id);
            if (!reg) return jsonResp(res, 404, { erro: 'Sala não encontrada.' });
            const erro = barreira(id, dela.id), { senha, ...semSenha } = reg.dados;
            if (erro) return jsonResp(res, 403, { erro });
            return jsonResp(res, 200, { sala: reg.donoId === dela.id ? reg.dados : semSenha });
        }
        const lotacao = {};
        for (const c of conexoes.values()) lotacao[c.sala] = (lotacao[c.sala] ?? 0) + 1;
        const salas = db.listarSalas(dela.id).map(s => ({ ...s, lotacao: lotacao[s.id] ?? 0 }));
        return jsonResp(res, 200, { salas, lotacao });
    }
    if (req.method !== 'POST') return jsonResp(res, 405);
    const corpo = await lerJson(req, res, LIMITE_ESTADO);
    if (!corpo) return;
    const { acao } = corpo;
    // A versão web exclui sem "inventario": ela mesma já guardou os móveis na cópia dela.
    if (['criar', 'configurar', 'abrir', 'par'].includes(acao) || acao === 'excluir' && corpo.inventario === true) {
        try { return mexerNoQuarto(res, dela, corpo); }
        catch (e) { if (!(e instanceof Recusa)) throw e; return jsonResp(res, 400, { erro: e.message[0].toUpperCase() + e.message.slice(1) }); }
    }
    if (acao === 'salvar') {
        if (!corpo.sala) return jsonResp(res, 400);
        const r = db.salvarSala(dela.id, dela.nome, corpo.sala);
        if (r.erro === 'proibido') return jsonResp(res, 403, { erro: 'Você não é dono desta sala.' });
        if (!r.ok) return jsonResp(res, 400, { erro: r.erro });
        const { senha, ...semSenha } = r.sala;
        const origem = corpo.chave && conexoes.get(corpo.chave);
        for (const c of presentes(r.id)) if (c !== origem) enviar(c, { salaEvento: { op: 'atualizada', sala: semSenha } });
        return jsonResp(res, 200, { ok: true, id: r.id });
    }
    if (acao === 'excluir') {
        if (!corpo.salaId) return jsonResp(res, 400);
        const r = db.excluirSala(dela.id, String(corpo.salaId));
        if (r.erro === 'proibido') return jsonResp(res, 403);
        if (!r.ok) return jsonResp(res, 404);
        return jsonResp(res, 204);
    }
    if (acao === 'wired') {
        const lista = corpo.moveis ?? [];
        if (typeof corpo.sala !== 'string' || !Array.isArray(lista) || !lista.every(m => m?.campos && typeof m.campos === 'object')) return jsonResp(res, 400);
        const dados = db.gravarWired(dela.id, corpo.sala, lista, corpo.dados);
        if (!dados) return jsonResp(res, 403, { erro: 'Apenas o dono pode editar esta sala.' });
        const { varsHabbo, varsSala, bots, mascotes, moveis } = dados;
        avisarConta(dela.id, { sala: { id: corpo.sala, moveis, varsHabbo, varsSala, bots, mascotes } });
        return jsonResp(res, 200, { ok: true });
    }
    if (acao === 'movel') {
        const c = corpo.chave && conexoes.get(corpo.chave);
        if (!c) return jsonResp(res, 401);
        const { op } = corpo;
        if (!op) return jsonResp(res, 400);
        const reg = db.obterSala(c.sala);
        const arrumando = reg && c.contaId !== reg.donoId && ['mover', 'girar'].includes(op) && podeDoConvidado(c.sala, c.contaId).includes('arrumar');
        if (reg && OPS_DONO_SALA.has(op) && c.contaId !== reg.donoId && !arrumando) return jsonResp(res, 403, { erro: 'Apenas o dono pode editar esta sala.' });
        let feito = null;
        if (reg && op === 'colocar' && corpo.movel && typeof corpo.movel === 'object') {
            corpo.movel.colocadoPor = 'jogador ' + reg.donoNome;
            delete corpo.movel.movidoPor;
        }
        if (reg && op === 'mover' && corpo.lugar && typeof corpo.lugar === 'object') {
            delete corpo.lugar.colocadoPor;
            corpo.lugar.movidoPor = 'jogador ' + (arrumando ? c.nome : reg.donoNome);
        }
        if (corpo.inventario === true) {
            if (!reg || !['colocar', 'guardar', 'recolher_tudo'].includes(op)) return jsonResp(res, 400);
            feito = db.moverComInventario(c.contaId, c.sala, op, corpo);
            if (!feito) return jsonResp(res, 409, { erro: op === 'colocar' ? 'Esse móvel não está mais no seu inventário.' : 'Esse móvel não está mais na sala.' });
            corpo.movel = feito.movel;
        } else if (reg) feito = db.aplicarOperacaoSala(c.sala, op, corpo);
        if (c.semCaixa && feito) avisarConta(reg.donoId, { inventario: feito.inventario, sala: { id: c.sala, moveis: feito.dados.moveis } });
        const evt = {
            op, deId: c.id, deNome: c.nome,
            ...(corpo.movel && { movel: corpo.movel }),
            ...(corpo.movelId && { movelId: corpo.movelId }),
            ...(typeof corpo.indice === 'number' && { indice: corpo.indice }),
            ...(corpo.lugar && { lugar: corpo.lugar }),
            ...(corpo.estado != null && { estado: corpo.estado }),
            ...(corpo.dir != null && { dir: corpo.dir }),
            ...(corpo.x != null && { x: corpo.x }),
            ...(corpo.y != null && { y: corpo.y }),
            ...(corpo.z != null && { z: corpo.z }),
            ...(corpo.decoracao && { decoracao: corpo.decoracao }),
            ...(corpo.planta && { planta: corpo.planta }),
            ...(Array.isArray(corpo.moveis) && { moveis: corpo.moveis }),
        };
        for (const outro of presentes(c.sala)) if (outro !== c) enviar(outro, { salaEvento: evt });
        return jsonResp(res, 200, { ok: true, inventario: feito?.inventario, movel: feito?.movel });
    }
    return jsonResp(res, 400);
}

// Os agentes de IA do app nativo constroem por aqui, com a conta de quem os cadastrou e só nos quartos dela.
export let obra = { get catalogo() { return catalogo; }, desenho: desenhoDe };
export const definirObra = nova => { obra = nova; };
// Uma ação por vez, no tempo de andar até o lugar, mexer e, se for o caso, arrastar o móvel. Quem pede antes espera aqui.
const vezes = new Map();   // conta, sala e agente -> { livre: quando termina a última ação, em: onde ela terminou }
function esperarVez(quem, ir, destino) {
    const agora = Date.now(), ritmo = obra.ritmo ?? 1, antes = vezes.get(quem);
    const comeca = Math.max(agora, antes ? antes.livre + demora(antes.em, ir) * ritmo : 0);
    for (const [q, v] of vezes) if (v.livre < agora - 60_000) vezes.delete(q);
    vezes.set(quem, { em: destino, livre: comeca + Math.max(2 * PASSO, demora(ir, destino)) * ritmo });
    return new Promise(ok => setTimeout(ok, comeca - agora));
}
export async function construcao(req, res) {
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return jsonResp(res, 403);
    if (req.method !== 'POST') return jsonResp(res, 405);
    const dela = contaOu401(req, res);
    if (!dela) return;
    const corpo = await lerJson(req, res, 500_000);
    if (!corpo) return;
    const { sala, resposta, obra: andamento, agente } = corpo;
    if (agente != null && (typeof agente !== 'string' || !/^[a-zA-Z0-9_-]{1,23}$/.test(agente))) return jsonResp(res, 400);
    if (typeof sala !== 'string' || resposta != null && typeof resposta !== 'string' || andamento && ![andamento.acoes, andamento.linhas, andamento.apelidos].every(Array.isArray)) return jsonResp(res, 400);
    const ocupada = (x, y) => presentes(sala).some(c => c.avatar?.x === x && c.avatar?.y === y);
    const { eventos = [], reforma, inventario, ...r } = await construir({ db, catalogo: obra.catalogo, desenho: obra.desenho, ocupada }, dela, sala, resposta, { obra: andamento, agente, vez: (ir, destino) => esperarVez(`${dela.id}:${sala}:${agente ?? ''}`, ir, destino) });
    if (reforma || eventos.length) {
        const { senha, ...semSenha } = db.obterSala(sala).dados, { id, nome, desc, planta, piso, parede, moveis } = semSenha;
        for (const salaEvento of reforma ? [{ op: 'atualizada', reforma: true, sala: semSenha }] : eventos) for (const c of presentes(sala)) enviar(c, { salaEvento });
        avisarConta(dela.id, { inventario, sala: { id, nome, desc, planta, piso, parede, moveis } });
    }
    return jsonResp(res, 200, r);
}

export async function presenca(req, res) {
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return jsonResp(res, 403);
    if (req.method !== 'POST') return jsonResp(res, 405);
    const corpo = await lerJson(req, res, 4096);
    if (!corpo) return;
    const c = corpo.chave && conexoes.get(corpo.chave);
    if (!c) return jsonResp(res, 401);
    if (corpo.tipo === 'wired') {
        const destinoSala = corpo.salaDestino || c.sala;
        for (const outro of presentes(destinoSala)) if (outro !== c) enviar(outro, { wiredSync: { deId: c.id, sala: c.sala, evento: corpo.evento } });
        return jsonResp(res, 204);
    }
    // Só o .exe aberto neste PC fala pelos agentes daqui: com HOST aberto, a rede também chega a esta rota.
    // shortcut: atrás de um túnel todos parecem locais; se o servidor for exposto assim, exigir a conta do dono.
    if (['agentes', 'agente-fala'].includes(corpo.tipo) && !/^(::1$|(::ffff:)?127\.)/.test(req.socket?.remoteAddress ?? '')) return jsonResp(res, 403);
    if (corpo.tipo === 'agentes') { if (Array.isArray(corpo.lista)) ponte?.agentes(c, corpo.lista.slice(0, 30)); return jsonResp(res, 204); }
    if (corpo.tipo === 'agente-fala') {
        const texto = String(corpo.texto ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
        if (falaValida(texto)) ponte?.agenteFalou(c, corpo.agente, texto);
        return jsonResp(res, 204);
    }
    const av = c.avatar ??= {};
    for (const k of ['x', 'y', 'z', 'dir', 'danca', 'placa', 'handitem', 'bebendo', 'efeitoId', 'aceno']) {
        if (typeof corpo[k] === 'number' && Number.isFinite(corpo[k])) av[k] = corpo[k];
    }
    for (const k of ['noChao', 'dormindo']) if (typeof corpo[k] === 'boolean') av[k] = corpo[k];
    if (typeof corpo.figura === 'string' && corpo.figura.length <= 200) av.figura = corpo.figura;
    if (typeof corpo.lema === 'string') av.lema = corpo.lema.slice(0, 38);
    if (typeof corpo.base === 'string' && ['std', 'wlk', 'sit', 'lay'].includes(corpo.base)) av.base = corpo.base;
    if (corpo.gesto === null || typeof corpo.gesto === 'string') av.gesto = corpo.gesto ? corpo.gesto.slice(0, 24) : null;
    const payload = { avatar: { id: c.id, nome: c.nome, ...av } };
    if (Array.isArray(corpo.destino) && corpo.destino.length === 2 && corpo.destino.every(Number.isFinite)) {
        payload.avatar.destino = [corpo.destino[0], corpo.destino[1]];
    }
    for (const outro of presentes(c.sala)) if (outro !== c) enviar(outro, payload);
    ponte?.andar(c, payload.avatar);
    return jsonResp(res, 204);
}

function notificarTroca(t) {
    const view = {
        id: t.id, sala: t.sala, concluida: t.concluida, cancelada: t.cancelada,
        a: { id: t.a.id, nome: t.a.nome, itens: t.a.itens, creditos: t.a.creditos, aceito: t.a.aceito, confirmado: t.a.confirmado },
        b: { id: t.b.id, nome: t.b.nome, itens: t.b.itens, creditos: t.b.creditos, aceito: t.b.aceito, confirmado: t.b.confirmado },
    };
    for (const p of [t.a, t.b]) {
        const conn = conexoes.get(p.chave);
        if (conn) enviar(conn, { troca: view });
    }
}

// Quem sai da sala com o app no meio desfaz a troca: a chave dele não volta.
function largarTrocas(chave) {
    for (const t of trocasAtivas.values()) if (t.nativa && (t.a.chave === chave || t.b.chave === chave)) {
        t.cancelada = true;
        notificarTroca(t);
        trocasAtivas.delete(t.id);
    }
}

export async function trocaRede(req, res) {
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return jsonResp(res, 403);
    if (req.method !== 'POST') return jsonResp(res, 405);
    const corpo = await lerJson(req, res, 2048);
    if (!corpo) return;
    const c = corpo.chave && conexoes.get(corpo.chave);
    if (!c) return jsonResp(res, 401);
    const { acao } = corpo;
    if (acao === 'iniciar') {
        if (doSite(corpo.paraId, corpo.paraNome)) return jsonResp(res, 409, SO_CONVERSA);
        const alvo = [...conexoes.values()].find(x => x.contaId && (!x.semCaixa || x.trocaNativa) && x.contaId !== c.contaId && (x.id === corpo.paraId || (corpo.paraNome && normalizarNome(x.nome) === normalizarNome(corpo.paraNome))));
        if (!alvo) return jsonResp(res, 404, { erro: 'Usuário não encontrado online.' });
        const t = {
            id: `trd-${crypto.randomUUID()}`, sala: c.sala, concluida: false, cancelada: false,
            // Com o app nativo num dos lados, o servidor confere e move os móveis; entre duas pessoas no site, cada tela move os seus.
            nativa: !!(c.semCaixa || alvo.semCaixa),
            a: { chave: c.chave, id: c.id, contaId: c.contaId, nome: c.nome, app: !!c.semCaixa, itens: [], creditos: 0, aceito: false, confirmado: false },
            b: { chave: alvo.chave, id: alvo.id, contaId: alvo.contaId, nome: alvo.nome, app: !!alvo.semCaixa, itens: [], creditos: 0, aceito: false, confirmado: false },
        };
        trocasAtivas.set(t.id, t);
        notificarTroca(t);
        return jsonResp(res, 201, { id: t.id });
    }
    const t = trocasAtivas.get(corpo.id);
    if (!t || t.concluida || t.cancelada) return jsonResp(res, 404, { erro: 'Troca não encontrada.' });
    const eu = t.a.chave === c.chave ? t.a : t.b.chave === c.chave ? t.b : null;
    if (!eu) return jsonResp(res, 403);
    const outro = eu === t.a ? t.b : t.a;
    if (acao === 'cancelar') {
        t.cancelada = true;
        notificarTroca(t);
        trocasAtivas.delete(t.id);
        return jsonResp(res, 200, { ok: true });
    }
    const zerarAceite = () => { t.a.aceito = t.b.aceito = t.a.confirmado = t.b.confirmado = false; };
    if (acao === 'adicionar' && typeof corpo.classe === 'string' && eu.itens.length < 9) {
        if (t.nativa && !db.temMoveis(eu.contaId, [...eu.itens, corpo.classe])) return jsonResp(res, 409, { erro: 'Você não tem esse móvel no inventário (teleporte em par não entra na troca).' });
        eu.itens.push(corpo.classe); zerarAceite();
    } else if (acao === 'remover' && typeof corpo.indice === 'number') {
        eu.itens.splice(corpo.indice, 1); zerarAceite();
    } else if (acao === 'creditos') {
        const valor = Math.max(0, Math.floor(Number(corpo.valor) || 0));
        if (t.nativa && valor > db.obterCarteira(eu.contaId).creditos) return jsonResp(res, 409, { erro: 'Você não tem tantos créditos.' });
        eu.creditos = valor; zerarAceite();
    } else if (acao === 'aceitar') {
        eu.aceito = !eu.aceito; eu.confirmado = false;
    } else if (acao === 'confirmar') {
        if (!t.a.aceito || !t.b.aceito) return jsonResp(res, 409, { erro: 'Ambos precisam aceitar antes de confirmar.' });
        eu.confirmado = true;
        if (t.a.confirmado && t.b.confirmado) {
            if (t.nativa) {
                const falta = db.trocarMoveis(t.a, t.b);
                if (falta) {
                    zerarAceite(); notificarTroca(t);
                    return jsonResp(res, 409, { erro: `${falta} não tem mais o que ofereceu. Nada foi trocado.` });
                }
                // A aba que participa move os móveis na tela dela; avisá-la também faria a mudança duas vezes.
                for (const p of [t.a, t.b]) avisarConta(p.contaId, { inventario: db.lerInventario(p.contaId) }, p.app ? undefined : p.chave);
            } else {
                const ca = db.obterCarteira(t.a.contaId), cb = db.obterCarteira(t.b.contaId);
                ca.vendas++; db.salvarCarteira(t.a.contaId, ca);
                cb.vendas++; db.salvarCarteira(t.b.contaId, cb);
            }
            t.concluida = true;
            notificarTroca(t);
            trocasAtivas.delete(t.id);
            return jsonResp(res, 200, { ok: true, concluida: true });
        }
    }
    notificarTroca(t);
    return jsonResp(res, 200, { ok: true });
}

export async function eventosSala(req, res) {
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return jsonResp(res, 403);
    const agora = Date.now();
    for (let i = eventosAtivos.length - 1; i >= 0; i--) if (eventosAtivos[i].expira <= agora) eventosAtivos.splice(i, 1);
    if (req.method === 'GET') return jsonResp(res, 200, { eventos: [...eventosAtivos] });
    if (req.method !== 'POST') return jsonResp(res, 405);
    const dela = contaOu401(req, res);
    if (!dela) return;
    const corpo = await lerJson(req, res, 1024);
    if (!corpo) return;
    if (corpo.acao === 'promover') {
        if (!corpo.salaId || !corpo.titulo) return jsonResp(res, 400);
        if (!ehDono(corpo.salaId, dela.id)) return jsonResp(res, 403, { erro: 'Só o dono promove eventos na sala.' });
        const ev = {
            id: `evt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            salaId: String(corpo.salaId).slice(0, 64),
            salaNome: String(corpo.salaNome || 'Sala').slice(0, 60),
            titulo: String(corpo.titulo).trim().slice(0, 60),
            desc: String(corpo.desc || '').trim().slice(0, 160),
            categoria: String(corpo.categoria || 'Festas').slice(0, 30),
            dono: dela.nome,
            expira: agora + Math.max(5, Math.min(180, Number(corpo.minutos) || 60)) * 60000,
        };
        const velho = eventosAtivos.findIndex(e => e.salaId === ev.salaId);
        if (velho >= 0) eventosAtivos.splice(velho, 1);
        eventosAtivos.unshift(ev);
        return jsonResp(res, 201, { evento: ev, eventos: [...eventosAtivos] });
    }
    if (corpo.acao === 'encerrar') {
        const i = eventosAtivos.findIndex(e => (e.id === corpo.id || e.salaId === corpo.salaId) && ehDono(e.salaId, dela.id));
        if (i >= 0) eventosAtivos.splice(i, 1);
        return jsonResp(res, 200, { eventos: [...eventosAtivos] });
    }
    return jsonResp(res, 400);
}

export async function atender(req, res) {
    let caminho;
    try { caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    try {
        if (caminho === '/chat') return await chat(req, res);
        if (caminho === '/agente') return await agente(req, res);
        if (caminho === '/wired-var') return await wiredVar(req, res);
        if (caminho === '/salas-estado') return salasEstado(req, res);
        if (caminho === '/salas-acesso') return await salasAcesso(req, res);
        if (caminho === '/interacao') return await interacao(req, res);
        if (caminho === '/moderacao') return await moderacao(req, res);
        if (caminho === '/mensagens') return await mensagens(req, res);
        if (caminho === '/amizade') return await amizade(req, res);
        if (caminho === '/times') return await times(req, res);
        if (caminho === '/economia') return await economia(req, res);
        if (caminho === '/eventos') return await eventosSala(req, res);
        if (caminho === '/conta') return await conta(req, res);
        if (caminho === '/salas') return await salasRede(req, res);
        if (caminho === '/construir') return await construcao(req, res);
        if (caminho === '/presenca') return await presenca(req, res);
        if (caminho === '/troca') return await trocaRede(req, res);
        let arquivo;
        if (caminho.startsWith('/assets/')) arquivo = await obter(caminho.slice(8));
        else if (/^\/dados\/(moveis|figura|dancas|efeitos)\.json$/.test(caminho)) arquivo = path.join(DADOS, path.basename(caminho));
        else {
            const espelho = /^\/espelho(?:\/|$)/.test(caminho), pasta = espelho ? REGRAS : PUBLICO;
            arquivo = path.join(pasta, espelho ? caminho.slice(9) || 'espelho.html' : caminho === '/' ? 'index.html' : caminho);
            if (!arquivo.startsWith(pasta + path.sep)) throw Object.assign(new Error('Fora da pasta'), { status: 404 });
        }
        let dados = await fs.promises.readFile(arquivo);
        // A ponte estática substitui fetch e EventSource. No Node valem as rotas autenticadas do hotel.
        if (arquivo === path.join(PUBLICO, 'hotel', 'index.html'))
            dados = dados.toString().replace('<script src="ponte-mobile.js"></script>', '');
        const tipo = TIPOS[path.extname(arquivo)] ?? 'application/octet-stream';
        res.writeHead(200, {
            'Content-Type': /text|json/.test(tipo) ? `${tipo}; charset=utf-8` : tipo,
            'Cache-Control': caminho.startsWith('/assets/') ? 'max-age=86400' : 'no-cache',
        }).end(dados);
    } catch (e) {
        const status = e.status === 404 || e.code === 'ENOENT' || e.code === 'EISDIR' ? 404 : 502;
        if (status === 502) console.warn(e.message);
        res.writeHead(status).end();
    }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    definirBanco(abrirBanco(path.join(CACHE, 'hotel.sqlite')));
    await atualizarDados();
    if (process.argv.includes('--baixar-tudo')) await baixarTudo();
    else {
        ligarPonte(process.env);
        const porta = +process.env.PORT || 3000, host = process.env.HOST || '127.0.0.1';
        // Aberto pelo HotelAurora.exe: quando a janela fecha, o servidor sai junto (e os agentes com ele).
        if (process.env.HOTEL_JANELA) process.stdin.on('error', () => process.exit()).on('close', () => process.exit()).resume();
        // Pela internet, conexão parada costuma cair: um sinal vazio mantém o chat aberto.
        setInterval(() => { for (const c of conexoes.values()) c.res.write(':\n\n'); }, 25_000);
        http.createServer(atender)
            .on('error', e => {
                console.error(e.code === 'EADDRINUSE' ? `A porta ${porta} já está em uso: feche o outro servidor ou defina a variável PORT.` : e);
                process.exit(1);
            })
            .listen(porta, host, () => console.log(`Motor em http://${host}:${porta} · cadastro ${process.env.CONVITE ? 'só com convite' : 'aberto a todos'}`));
    }
}
