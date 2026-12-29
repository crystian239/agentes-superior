// Servidor do motor: entrega a pasta publico/ e os assets do HabboAssets, com cópia permanente em cache/.
//   node servidor.mjs                 abre em http://127.0.0.1:3000
//   node servidor.mjs --baixar-tudo   copia o catálogo inteiro para cache/ e sai (pode interromper e repetir)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';

const RAIZ = import.meta.dirname;
const PUBLICO = path.join(RAIZ, 'publico');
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

let moveis, figura;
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

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.nitro': 'application/octet-stream' };

// Cada aba recebe uma chave privada para enviar e um identificador público para receber sussurros.
const conexoes = new Map();
const enviar = (c, dados) => c.res.write(`data: ${JSON.stringify(dados)}\n\n`);
const presentes = sala => [...conexoes.values()].filter(c => c.sala === sala);
function atualizarLista(sala) {
    const lista = presentes(sala), pessoas = lista.map(({ id, nome }) => ({ id, nome }));
    for (const c of lista) enviar(c, { pessoas });
}

export async function chat(req, res) {
    const fim = status => res.writeHead(status).end();
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return fim(403);
    if (req.method === 'GET') {
        const p = new URL(req.url, 'http://x').searchParams, sala = p.get('sala'), nome = p.get('nome')?.trim();
        if (!sala || !/^[\w-]{1,64}$/.test(sala) || !nome || nome.length > 18 || /\p{Cc}/u.test(nome)) return fim(400);
        const chave = crypto.randomUUID(), id = crypto.randomUUID();
        const nomes = new Set(presentes(sala).map(c => c.nome.toLowerCase()));
        let apelido = nome;
        for (let i = 2; nomes.has(apelido.toLowerCase()); i++) apelido = `${nome} #${i}`;
        const c = { res, id, sala, nome: apelido, recentes: [] };
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
        conexoes.set(chave, c);
        res.on('close', () => { conexoes.delete(chave); atualizarLista(sala); });
        enviar(c, { chave, id });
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
    const { chave, modo, texto, para } = corpo ?? {}, c = conexoes.get(chave);
    if (!c) return fim(401);
    if (!['falar', 'gritar', 'sussurrar'].includes(modo) || typeof texto !== 'string' || !texto.trim() || texto.length > 120 || /\p{Cc}/u.test(texto)) return fim(400);
    const sala = presentes(c.sala), alvo = sala.find(a => a.id === para);
    if (modo === 'sussurrar' ? !alvo || alvo === c : para != null) return fim(409);
    const agora = Date.now();
    c.recentes = c.recentes.filter(m => agora - m.hora < 5000);
    if (c.recentes.length >= 5 || c.recentes.filter(m => m.texto === texto.trim().toLowerCase()).length >= 2) return fim(429);
    c.recentes.push({ texto: texto.trim().toLowerCase(), hora: agora });
    for (const a of alvo ? [c, alvo] : sala) enviar(a, { modo, texto: texto.trim(), de: c.id, nome: c.nome, para: alvo?.nome });
    return fim(204);
}

async function atender(req, res) {
    let caminho;
    try { caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    try {
        if (caminho === '/chat') return await chat(req, res);
        let arquivo;
        if (caminho.startsWith('/assets/')) arquivo = await obter(caminho.slice(8));
        else if (/^\/dados\/(moveis|figura|dancas|efeitos)\.json$/.test(caminho)) arquivo = path.join(DADOS, path.basename(caminho));
        else {
            arquivo = path.join(PUBLICO, caminho === '/' ? 'index.html' : caminho);
            if (!arquivo.startsWith(PUBLICO + path.sep)) throw Object.assign(new Error('Fora da pasta'), { status: 404 });
        }
        const dados = await fs.promises.readFile(arquivo);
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
    await atualizarDados();
    if (process.argv.includes('--baixar-tudo')) await baixarTudo();
    else {
        const porta = +process.env.PORT || 3000;
        http.createServer(atender)
            .on('error', e => {
                console.error(e.code === 'EADDRINUSE' ? `A porta ${porta} já está em uso: feche o outro servidor ou defina a variável PORT.` : e);
                process.exit(1);
            })
            .listen(porta, '127.0.0.1', () => console.log(`Motor em http://127.0.0.1:${porta}`));
    }
}
