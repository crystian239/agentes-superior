// Agentes de IA que constroem e configuram o quarto do dono deles.
// O agente só escreve texto: um bloco [QUARTO] com JSON na resposta. Aqui o bloco é conferido com as regras da sala e executado,
// e o resultado volta como o próximo pedido. Assim serve para qualquer provedor, mesmo os que não têm ferramentas.
import fs from 'node:fs';
import { Sala, PLANTAS } from './app-nativo/regras/motor/sala.js';
import { validarPlanta } from './app-nativo/regras/motor/planta.js';
import { simples } from './app-nativo/regras/motor/navegador.js';
import { ehWired, pecaDe } from './app-nativo/regras/motor/wired.js';
import { comprarItem } from './app-nativo/regras/motor/economia.js';
import { ehVendido } from './app-nativo/regras/motor/loja.js';

const MAX_ACOES = 200, MAX_LISTA = 200, POR_BUSCA = 25, MAX_ALVOS = 5;
const PAREDE = 115, ALTURA_PORTA = 84;   // os mesmos pixels do motor

export class Recusa extends Error {}
export const recusar = texto => { throw new Recusa(texto); };

// ---------- O bloco na resposta. Sem o fecho, a resposta foi cortada: o JSON não fecha e o agente é avisado.

const BLOCO = /(?:```\w*\s*)?\[QUARTO\]([\s\S]*?)(?:\[\/QUARTO\](?:\s*```)?|$)/gi;
export const semBloco = texto => texto.replace(BLOCO, '').trim();
export function lerBloco(texto) {
    const blocos = [...texto.matchAll(BLOCO)].map(b => b[1].replace(/```\w*/g, '').trim());
    return blocos.length ? blocos.flatMap(b => JSON.parse(b)) : null;
}

// ---------- O que o agente lê

const COMO = `Para mexer no quarto, escreva na resposta um bloco com uma lista JSON de ações, assim:
[QUARTO]
[{"op":"buscar","texto":"sofa vermelho"}]
[/QUARTO]
O hotel executa as ações na ordem e devolve o resultado para você continuar. Um bloco por resposta, com quantas ações quiser. Uma resposta sem bloco encerra o trabalho: use-a para contar, em uma ou duas frases, o que fez. Só diga que fez o que o hotel confirmou.
Nunca responda só "vou colocar" ou "vou configurar": se vai fazer, mande o bloco nessa mesma resposta. Se a pessoa acabou de responder a sua pergunta, já pode fazer. Pergunte só o que muda o resultado; o resto, escolha você.
Ações:
- {"op":"buscar","texto":"palavras","de":0}: procura no catálogo pelo nome, descrição, classe ou linha. Use sempre antes de colocar: a "classe" tem de existir. "de" pula resultados.
- {"op":"colocar","classe":"...","x":4,"y":3,"dir":2,"estado":0,"apelido":"sofa1"}: põe um móvel de chão. "apelido" é opcional e serve de "id" nas ações seguintes do mesmo bloco.
- {"op":"colocar","classe":"...","parede":"d","casa":5,"altura":60}: item de parede. Parede "e" é a da esquerda (casa = y); "d" é a do fundo (casa = x). Altura em pixels, de 0 a 115.
- {"op":"mover","id":"...","x":5,"y":3,"dir":4}: muda de lugar ou gira (na parede: parede, casa, altura). O que está em cima de uma mesa vai junto com ela: mova só a mesa.
- {"op":"estado","id":"...","estado":1}: liga, desliga, abre ou troca a aparência.
- {"op":"guardar","id":"..."}: devolve o móvel ao inventário do dono; "id":"tudo" recolhe o quarto inteiro.
- {"op":"sala","nome":"...","desc":"...","piso":"#rrggbb","xadrez":false,"parede":"#rrggbb","trama":false}: só o que quiser mudar.
- {"op":"planta","planta":"modelo_a"} ou {"op":"planta","planta":{"porta":[0,3],"mapa":["x0000","x0000"]}}: troca o piso. Cada linha é um y e cada letra um x: x é vazio, 0-9 e a-w são a altura. Até 32x32. O que não couber vai para o inventário.
- {"op":"configurar","id":"...","wired":{"campo":valor},"alvos":["id"],"alvos2":["id"]}: configura uma caixa WIRED. Os campos aparecem na busca. Empilhe na mesma casa um gatilho (wf_trg_), condições (wf_cnd_) e efeitos (wf_act_). Se as caixas não existem no quarto, busque, coloque e configure você. Um gatilho que usa alvos não dispara sem eles.
Regras:
- x cresce para a direita e para baixo na tela; y cresce para a esquerda e para baixo. x e y são o canto de menor x e y do móvel. Tamanho 2x1 ocupa 2 em x e 1 em y com dir 0 ou 4, e o contrário com dir 2 ou 6.
- dir é para onde o móvel olha: 0 = -y, 2 = +x, 4 = +y, 6 = -x. Encostado na parede "d" (y menor) use 4; na parede "e" (x menor) use 2.
- Computador fica em cima de uma mesa, nunca no chão: ponha a mesa, o computador na mesma casa e a cadeira na casa para onde o computador olha, virada para ele. Exemplo: mesa e computador em 8,12 com o computador em dir 2, cadeira em 9,12 com dir 6.
- Só se empilha sobre móvel que aceita. Deixe livre a frente da porta e um caminho de pelo menos uma casa até cada assento.
- Pense no espaço antes de colocar. Divida o quarto em ambientes usando o mapa e as áreas livres. Para cada móvel, faça a conta das casas: em x,y com tamanho 3x1 e dir 0, ele ocupa de x a x+2. Encoste os móveis altos nas paredes, vire os assentos para a mesa ou para o centro do ambiente, centralize os tapetes e deixe os ambientes proporcionais ao quarto.
- Você anda até cada móvel para mexer nele, um por vez. Escreva as ações na ordem de quem arruma: primeiro tapetes, depois móveis grandes, depois o que vai em cima, um ambiente de cada vez.
- Depois de cada bloco, confira o mapa e os avisos, e conserte o que ficou torto antes de encerrar.
- O móvel sai do inventário do dono; o que faltar é comprado automaticamente com saldo ilimitado. Não guarde nem mude o que não foi pedido.`;

// Lido a cada pedido: dá para editar o arquivo com o hotel aberto. O site usa a cópia em docs/hotel/dados.
const CONVIVENCIA = new URL('./app-nativo/regras/convivencia.md', import.meta.url);
function convivencia() {
    try { return fs.readFileSync(CONVIVENCIA, 'utf8').trim(); } catch (e) { console.warn(`convivencia.md: ${e.message}`); return ''; }
}

// Piso e tapete: dá para pôr móvel em cima.
const forra = i => !!i.pisa && i.altura <= .1;

// Quanto se leva de um lugar a outro no passo do boneco (meio segundo por casa). O teto cabe com folga nos 30 s que o app espera por um pedido.
export const PASSO = 500;
export const demora = (de, para) => Math.min(16, Math.max(Math.abs(de.x - para.x), Math.abs(de.y - para.y)) || 0) * PASSO;

const curto = id => String(id ?? '').slice(0, 8);
const tamanho = i => `${i.x}x${i.y}`;

const OLHA = { 0: '-y', 2: '+x', 4: '+y', 6: '-x' }, FRENTE = { 0: [0, -1], 2: [1, 0], 4: [0, 1], 6: [-1, 0] };
// Sem P e X, que no mapa são a porta e o vazio.
const LETRAS = 'ABCDEFGHIJKLMNOQRSTUVWYZabcdefghijklmnopqrstuvwyz';

// As casas de um móvel como o agente as conta: "x 3 a 5, y 0".
function casasDe(sala, m) {
    const c = sala.casas(sala.info(m), m.x, m.y, m.dir), vao = l => { const a = Math.min(...l), b = Math.max(...l); return a === b ? a : `${a} a ${b}`; };
    return `ocupa x ${vao(c.map(p => p[0]))}, y ${vao(c.map(p => p[1]))}, olha para ${OLHA[m.dir] ?? 'a diagonal'}`;
}

// Os maiores retângulos de piso sem nada, um sem encostar no outro.
function areasLivres(sala) {
    const livre = sala.piso.map((l, y) => l.map((h, x) => h !== null && sala.em(x, y).every(m => forra(sala.info(m))) && (x !== sala.porta[0] || y !== sala.porta[1]))), achadas = [];
    while (achadas.length < 4) {
        let maior = null;
        const alto = Array(sala.largura).fill(0);
        for (let y = 0; y < sala.fundo; y++) {
            for (let x = 0; x < sala.largura; x++) alto[x] = livre[y][x] ? alto[x] + 1 : 0;
            for (let x = 0; x < sala.largura; x++) for (let f = x, a = alto[x]; f < sala.largura && (a = Math.min(a, alto[f])) > 0; f++)
                if (a * (f - x + 1) > (maior?.casas ?? 3)) maior = { casas: a * (f - x + 1), x, y: y - a + 1, x2: f, y2: y };
        }
        if (!maior) break;
        achadas.push(`x ${maior.x} a ${maior.x2}, y ${maior.y} a ${maior.y2} (${maior.x2 - maior.x + 1}x${maior.y2 - maior.y + 1})`);
        for (let y = maior.y; y <= maior.y2; y++) livre[y].fill(false, maior.x, maior.x2 + 1);
    }
    return achadas;
}

// Os mesmos nomes de EhComputador, em app-nativo/EstacaoTrabalho.cs.
const ehComputador = i => !i.parede && (/computador|laptop|notebook|desktop|monitor|terminal|maquina de escrever|imac|\bpc\b/.test(simples(i.nome)) || /(^|_)(computer|comp|laptop|notebook|desktop|monitor|terminal|pc|imac|macintosh|typewriter|typing|workstation|screen_pc|flatscreen_pc)(_|$|\d)/i.test(i.classe));

// O que falta para alguém usar o computador, ou null.
function faltaNoComputador(sala, m) {
    const mesa = sala.em(m.x, m.y, m).findLast(o => o.z < m.z), f = FRENTE[m.dir];
    if (m.z <= sala.base(m.x, m.y) + .05 || !mesa || sala.info(mesa).pisa) return 'está no chão; ponha em cima de uma mesa';
    if (!f) return null;
    let [x, y] = [m.x + f[0], m.y + f[1]];
    while (sala.em(x, y).includes(mesa)) { x += f[0]; y += f[1]; }
    const a = sala.apoio(x, y);
    return a?.base === 'sit' && a.movel.dir === (m.dir + 4) % 8 ? null : `olha para ${x},${y}, e ali falta uma cadeira virada para ele (dir ${(m.dir + 4) % 8})`;
}

// O que uma pessoa notaria ao entrar no quarto.
function avisosDe(sala, moveis) {
    const [px, py] = sala.porta, chega = (x, y) => x === px && y === py || sala.caminho(sala.porta, [x, y]).length > 0, avisos = [];
    if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => sala.apoio(px + a, py + b)?.base === 'std')) avisos.push('a frente da porta está bloqueada');
    for (const m of moveis) {
        const i = sala.info(m), nome = `"${i.nome}" (${curto(m.idMobi)})`;
        const falta = !m.lado && ehComputador(i) && faltaNoComputador(sala, m);
        if (falta) avisos.push(`${nome} ${falta}`);
        if (m.lado || !i.senta && !i.deita) continue;
        const lugares = sala.lugares(m);
        if (!lugares.length) avisos.push(`${nome} está coberto e ninguém consegue usar`);
        else if (!lugares.some(l => chega(...l[0]))) avisos.push(`ninguém consegue chegar da porta até ${nome}`);
        const f = FRENTE[m.dir];
        if (i.senta && f && sala.casas(i, m.x, m.y, m.dir).every(([x, y]) => sala.base(x + f[0], y + f[1]) === null)) avisos.push(`${nome} está virado para a parede`);
    }
    return avisos;
}

function descreverSala(dados, catalogo) {
    const sala = new Sala(dados, catalogo), l = dados.moveis.filter(m => catalogo.has(m.classe)).sort((a, b) => forra(catalogo.get(a.classe)) - forra(catalogo.get(b.classe))), letras = new Map(l.map((m, i) => [m, LETRAS[i % LETRAS.length]]));
    const letra = (x, y) => sala.base(x, y) === null ? 'x' : x === sala.porta[0] && y === sala.porta[1] ? 'P' : letras.get(sala.em(x, y).at(-1)) ?? String(sala.base(x, y));
    sala.congelarIndice();
    const mapa = sala.piso.map((linha, y) => `y=${String(y).padEnd(2)}${linha.map((_, x) => letra(x, y).padStart(3)).join('')}`), areas = areasLivres(sala), avisos = avisosDe(sala, l);
    sala.liberarIndice();
    const wiredDe = m => m.wired ? ` wired=${JSON.stringify({ ...m.wired, ids: undefined, ids2: undefined, fotos: undefined })} alvos=${JSON.stringify(l.filter(a => a.idWired && m.wired.ids?.includes(a.idWired)).map(a => curto(a.idMobi)))}` : '';
    const linhas = l.slice(0, MAX_LISTA).map(m => `${letras.get(m)} ${curto(m.idMobi)} ${m.classe} "${catalogo.get(m.classe).nome}" ${m.lado ? `parede ${m.lado} casa ${Math.round(m.pos)}` : `em ${m.x},${m.y} dir ${m.dir}, ${casasDe(sala, m)}, z ${+m.z.toFixed(2)}`} estado ${m.estado ?? 0}${wiredDe(m)} | colocou: ${m.colocadoPor ?? "sem registro"}${m.movidoPor ? `; última movimentação: ${m.movidoPor}` : ""}`);
    return [
        `Quarto "${dados.nome}"${dados.desc ? ` (${dados.desc})` : ''}. Piso ${dados.piso?.cor}${dados.piso?.xadrez ? ' xadrez' : ''}, parede ${dados.parede?.cor}${dados.parede?.trama ? ' com trama' : ''}.`,
        'Mapa visto de cima (x = vazio, P = porta, letra = móvel da lista que está por cima, número = altura do piso livre):',
        `    ${sala.piso[0].map((_, x) => String(x).padStart(3)).join('')}`, ...mapa,
        `Maiores áreas livres: ${areas.join('; ') || 'nenhuma'}.`,
        `Avisos: ${avisos.join('; ') || 'nenhum'}.`,
        `Móveis (${l.length}): letra id classe "nome" lugar. Para saber quem colocou, use o registro do móvel. Não deduza pelo chat nem por quem moveu.`, ...linhas,
        // shortcut: quarto com mais de 200 móveis mostra só os primeiros; criar uma ação de listar por área se fizer falta.
        ...(l.length > MAX_LISTA ? [`… e mais ${l.length - MAX_LISTA} que não aparecem aqui.`] : []),
        'Créditos, duckets e diamantes ilimitados para todos. Não peça reposição de saldo.',
    ].join('\n');
}

const opcoesDe = c => c.itens.map(([v, t]) => `${JSON.stringify(v)}=${t}`).join(', ');
const FORMATOS = {
    regua: c => `${c.min} a ${c.max}`, numero: c => `${c.min} a ${c.max}`, opcao: opcoesDe, escolha: opcoesDe, varias: c => `lista de: ${opcoesDe(c)}`,
    caixa: c => `true ou false (${c.texto})`, texto: c => `texto de até ${c.max} letras`, linhas: () => 'texto, um por linha', quem: () => 'nome de uma pessoa, ou "" para qualquer uma',
    cor: () => '"#rrggbb"', data: () => '"AAAA-MM-DDTHH:MM"', faixa: c => `[de, até], entre ${c.min} e ${c.max}`, area: () => '[x1, y1, x2, y2]',
    vizinhos: () => 'lista de "dx,dy", de -2 a 2', lista: c => c.de === 'variaveis' ? 'id da caixa de variável, já configurada' : 'id do quarto',
};
const FONTES = ['gatilho', 'seletor', 'sinal', 'todos'].map(f => [f, f]);
// Os campos que a janela do WIRED mostra para esta peça.
function camposDe(peca) {
    const avancada = ['act', 'cnd', 'xtra'].includes(peca.grupo);
    return [
        ...peca.campos.filter(c => c.nome),
        ...(peca.grupo === 'act' ? [{ t: 'regua', nome: 'atraso', titulo: 'Segundos de espera:', min: 0, max: 10 }] : []),
        ...(avancada && (peca.mobis || peca.dono) ? [{ t: 'opcao', nome: 'fonte', titulo: 'De onde vêm os móveis:', itens: [['escolhidos', 'os alvos'], ...FONTES] }] : []),
        ...(avancada && (peca.habbo || peca.dono) ? [{ t: 'opcao', nome: 'fonteHabbo', titulo: 'De onde vêm as pessoas:', itens: FONTES }] : []),
    ];
}
const descreverCampo = c => `${c.nome}: ${c.titulo ?? ''} ${FORMATOS[c.t](c)}`;

function conferirCampo(c, v) {
    const lista = (de, ate, vale) => Array.isArray(v) && v.length >= de && v.length <= ate && v.every(vale), dentro = n => Number.isFinite(n) && n >= c.min && n <= c.max;
    const certo = {
        regua: () => dentro(v), numero: () => dentro(v), opcao: () => c.itens.some(([i]) => i === v), escolha: () => c.itens.some(([i]) => i === v),
        varias: () => lista(0, c.itens.length, e => c.itens.some(([i]) => i === e)), caixa: () => typeof v === 'boolean',
        texto: () => typeof v === 'string' && v.length <= c.max, linhas: () => typeof v === 'string' && v.length <= 1000, quem: () => typeof v === 'string' && v.length <= 18,
        cor: () => ehCor(v), data: () => v === '' || typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v), faixa: () => lista(2, 2, n => n === null || dentro(n)),
        area: () => lista(4, 4, Number.isInteger), vizinhos: () => lista(0, 25, e => /^-?[0-2],-?[0-2]$/.test(e)), lista: () => typeof v === 'string' && v.length <= 64,
    }[c.t]();
    return certo ? v : recusar(`valor errado em ${descreverCampo(c)}`);
}
export const ehCor = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

// ---------- Catálogo

function buscar(catalogo, { texto, de = 0 }) {
    const termos = simples(String(texto ?? '')).split(/\s+/).filter(Boolean);
    if (!termos.length) recusar('escreva o que procurar em "texto"');
    const achados = [];
    for (const m of catalogo.values()) {
        if (!ehVendido(m)) continue;
        const nome = simples(`${m.nome} ${m.classe}`), tudo = `${nome} ${simples(`${m.desc} ${m.linha}`)}`;
        if (termos.every(t => tudo.includes(t))) achados.push({ m, ordem: termos.every(t => nome.includes(t)) ? 0 : 1 });
    }
    achados.sort((a, b) => a.ordem - b.ordem);
    const inicio = Math.max(0, Math.floor(+de) || 0);
    return { total: achados.length, inicio, itens: achados.slice(inicio, inicio + POR_BUSCA).map(a => a.m) };
}

function descreverMovel(i, desenho, inventario) {
    const peca = pecaDe(i.classe);
    const jeito = [i.parede && 'de parede', i.senta && 'senta', i.deita && 'deita', i.pisa && 'pisa em cima', i.empilha && 'aceita coisas em cima', i.cat === 'teleport' && 'vem em par'].filter(Boolean).join(', ');
    return `${i.classe} | ${i.nome} | ${i.cat} | ${i.parede ? '' : `${tamanho(i)} altura ${i.altura} | dir ${desenho.dirs.join('/')} | `}estados ${desenho.estados.slice(0, 12).join('/')} | ${jeito || 'fechado'}${inventario[i.classe] ? ` | tem ${inventario[i.classe].n} no inventário` : ''}`
        + (peca ? `\n    campos: ${camposDe(peca).map(descreverCampo).join('; ') || 'nenhum'}${peca.mobis || peca.dono ? '; usa alvos' : ''}${peca.mobis2 ? '; usa alvos2' : ''}` : '');
}

// ---------- Lugar dos móveis

const inteiro = (v, nome) => Number.isInteger(v) ? v : recusar(`"${nome}" precisa ser um número inteiro`);

// Por que o móvel não coube, com a casa que atrapalha.
function motivo(sala, info, x, y, dir, menos, ocupada) {
    for (const [a, b] of sala.casas(info, x, y, dir)) {
        if (sala.base(a, b) === null) return `a casa ${a},${b} fica fora do piso`;
        if (a === sala.porta[0] && b === sala.porta[1]) return `a casa ${a},${b} é a porta`;
        if (sala.degraus[b][a]) return `a casa ${a},${b} é um degrau`;
        const t = sala.em(a, b, menos).at(-1);
        if (t && !(sala.info(t).empilha || sala.info(t).pisa)) return `em ${a},${b} já está "${sala.info(t).nome}" (${curto(t.idMobi)})`;
        if (ocupada(a, b)) return `há alguém na casa ${a},${b}`;
    }
    return 'o piso ali tem alturas diferentes ou a pilha ficou alta demais';
}

function lugarNoChao(sala, info, a, desenho, ocupada, atual, menos = atual) {
    const x = inteiro(a.x ?? atual?.x, 'x'), y = inteiro(a.y ?? atual?.y, 'y'), { dirs } = desenho;
    // Quem só tem um lado fica nele: recusar por isso deixaria o resto do bloco sem a mesa.
    const dir = dirs.length === 1 ? dirs[0] : a.dir ?? atual?.dir ?? (dirs.includes(2) ? 2 : dirs[0]);
    if (dir !== atual?.dir && !dirs.includes(dir)) recusar(`este móvel só tem as direções ${dirs.join(', ')}`);
    const z = sala.encaixe(info, x, y, dir, menos, ocupada);
    return z === null ? recusar(`não cabe em ${x},${y}: ${motivo(sala, info, x, y, dir, menos, ocupada)}`) : { x, y, z, dir };
}

// O que está em cima do móvel e o lugar de cada um depois que ele muda. Null se algo ficaria de fora ou se é um piso, como o tapete.
function levarJunto(sala, m, lugar) {
    const info = sala.info(m), dentro = (o, x, y, base) => sala.casas(sala.info(o), x, y, o.dir).every(c => base.some(b => b[0] === c[0] && b[1] === c[1]));
    if (info.pisa) return sala.emCima(m) ? null : [];
    const casas = sala.casas(info, m.x, m.y, m.dir), novas = sala.casas(info, lugar.x, lugar.y, lugar.dir), virou = (lugar.dir - m.dir) % 4 !== 0;
    const cima = [...new Set(casas.flatMap(c => { const l = sala.em(...c); return l.slice(l.indexOf(m) + 1); }))].map(o => {
        const dx = o.x - m.x, dy = o.y - m.y;
        return { o, lugar: { x: lugar.x + (virou ? dy : dx), y: lugar.y + (virou ? dx : dy), z: o.z - m.z + lugar.z, dir: o.dir } };
    });
    return cima.every(({ o, lugar: l }) => dentro(o, o.x, o.y, casas) && dentro(o, l.x, l.y, novas)) ? cima : null;
}

function lugarNaParede(sala, a, atual) {
    const lado = a.parede ?? atual?.lado, casa = inteiro(a.casa ?? (atual && Math.round(atual.pos)), 'casa');
    const trecho = sala.paredes().find(p => p.lado === lado && (lado === 'e' ? p.y : p.x) === casa);
    if (!trecho) recusar(`não há parede "${lado}" na casa ${casa}`);
    const piso = sala.base(trecho.x, trecho.y) * 32, altura = a.altura ?? (atual ? atual.alt - piso : trecho.porta ? 95 : 60);
    if (!Number.isFinite(altura) || altura < (trecho.porta ? ALTURA_PORTA : 0) || altura > PAREDE) recusar(`"altura" vai de ${trecho.porta ? ALTURA_PORTA : 0} a ${PAREDE} nessa casa`);
    return { lado, linha: lado === 'e' ? trecho.x : trecho.y, pos: casa, alt: piso + altura, dir: lado === 'e' ? 2 : 4 };
}

// ---------- Troca de planta: também serve ao editor de quarto do app

export function lerPlanta(p) {
    if (typeof p === 'string') return Object.hasOwn(PLANTAS, p) ? p : recusar(`planta desconhecida; as prontas são ${Object.keys(PLANTAS).join(', ')}`);
    const v = validarPlanta(p);
    if (!v.ok) recusar(v.erro);
    if (!p.porta.every(Number.isInteger)) recusar('a porta é [x, y]');
    return { porta: [p.porta[0], p.porta[1]], mapa: p.mapa, ...([0, 2, 4, 6].includes(p.dirEntrada) && { dirEntrada: p.dirEntrada }), ...(p.alturaParede >= 0 && p.alturaParede <= 10 && { alturaParede: +p.alturaParede }) };
}

// Baú e presente levam coisas dentro, que o inventário não guarda.
export const vazio = (m, catalogo) => m.presente || m.bau?.itens?.length || Object.values(m.bau?.moedas ?? {}).some(n => n > 0) ? recusar(`"${catalogo.get(m.classe)?.nome ?? m.classe}" tem coisas dentro; o dono precisa esvaziar antes`) : m;

// Que móveis cabem na planta nova e quais voltam para o inventário. De baixo para cima: cada um assenta sobre os que já ficaram.
export function trocarPlanta(dados, planta, catalogo, ocupada = () => false) {
    const ficam = [], saem = [], sala = new Sala({ ...dados, planta, moveis: ficam }, catalogo), paredes = sala.paredes();
    for (const m of (dados.moveis ?? []).toSorted((p, q) => (p.z ?? 0) - (q.z ?? 0))) {
        if (!catalogo.has(m.classe)) { ficam.push(m); continue; }
        const trecho = m.lado && paredes.find(p => p.lado === m.lado && (m.lado === 'e' ? p.y : p.x) === Math.round(m.pos));
        const z = m.lado ? null : sala.encaixe(catalogo.get(m.classe), m.x, m.y, m.dir, m, ocupada);
        if (z !== null) ficam.push({ ...m, z }); else if (trecho) ficam.push({ ...m, linha: m.lado === 'e' ? trecho.x : trecho.y }); else saem.push(vazio(m, catalogo));
    }
    return { ficam, saem };
}

// ---------- As ações

// Sem resposta, devolve { contexto } para abrir a conversa. Com ela, devolve { fala } e, se o agente ainda espera algo, { retorno }.
// Para antes de cada ação que mexe em um lugar e devolve { obra, ir }: o app leva o boneco até lá e chama de novo com a obra. "levou" é o lugar novo de um móvel arrastado.
// vez(ir, destino) segura a ação até dar o tempo de andar e carregar: o ritmo é do hotel, e não de quem chama.
// desenho(classe) dá { dirs, estados } ou null, e ocupada(x, y) diz se há alguém na casa.
export async function construir({ db, catalogo, desenho, ocupada = () => false }, conta, salaId, resposta, { obra, agente, vez } = {}) {
    const autor = agente ? 'agente ' + agente : 'agente não identificado';
    const donoDaqui = () => db.obterSala(salaId)?.donoId === conta.id;
    if (!donoDaqui()) return { contexto: 'Você não pode mudar os móveis nem as configurações deste quarto: ele não é um quarto da pessoa que fala com você. Se ela pedir para construir, diga que precisa cadastrar você em um quarto dela.', fala: semBloco(resposta ?? '') };
    const ler = () => { const { dados } = db.obterSala(salaId); dados.moveis ??= []; return dados; };
    const gravar = dados => db.salvarSala(conta.id, conta.nome, dados);
    const verSala = () => descreverSala(ler(), catalogo);
    // Quarto antigo pode ter móvel sem número, e é por ele que o agente os chama.
    const antes = ler();
    if (antes.moveis.some(m => !m.idMobi)) { for (const m of antes.moveis) m.idMobi ??= crypto.randomUUID(); gravar(antes); }
    if (resposta == null && !obra) return { contexto: `Você pode construir e configurar este quarto.\n${COMO}\n\n${convivencia()}\n\n${verSala()}` };

    const fala = obra ? String(obra.fala ?? '') : semBloco(resposta);
    let acoes = obra?.acoes;
    if (!obra) try { acoes = lerBloco(resposta); } catch (e) { return { fala, retorno: `O bloco [QUARTO] não é um JSON válido (${e.message}). Nada foi feito. Mande o bloco inteiro de novo.` }; }
    if (!acoes) return { fala };
    if (!obra && acoes.length > MAX_ACOES) return { fala, retorno: `São no máximo ${MAX_ACOES} ações por bloco. Nada foi feito. Divida em blocos menores.` };

    const apelidos = new Map(obra?.apelidos), linhas = [...obra?.linhas ?? []], desenhos = new Map(), eventos = [];
    let mexeu = !!obra?.mexeu, reforma = false, inventario, levou;
    const verDesenhos = classes => Promise.all(classes.map(async c => desenhos.has(c) || desenhos.set(c, await desenho(c))));
    const achar = (dados, id) => {
        const chave = apelidos.get(id) ?? String(id ?? ''), l = dados.moveis.filter(m => !m.temporario && catalogo.has(m.classe));
        const achados = l.filter(m => m.idMobi === chave), quase = achados.length || chave.length < 4 ? achados : l.filter(m => m.idMobi.startsWith(chave));
        return quase.length === 1 ? quase[0] : recusar(`não achei o móvel "${id}" no quarto`);
    };
    const estadoCerto = (classe, estado) => desenhos.get(classe)?.estados.includes(estado) ? estado : recusar(`os estados deste móvel são ${desenhos.get(classe)?.estados.join(', ') ?? 'desconhecidos'}`);
    const livre = (sala, m) => sala.emCima(m) ? recusar('tire primeiro o que está em cima') : m;
    // Sem evento, quem está na sala recebe ela inteira de novo.
    const mexer = (r, evento) => { mexeu = true; if (evento) eventos.push(evento); else reforma = true; if (r.inventario) inventario = r.inventario; return r; };

    function comprar(info) {
        const c = db.obterCarteira(conta.id), r = comprarItem(c, info);
        if (!r.ok) recusar(r.erro);
        c.itens[info.classe] = (c.itens[info.classe] ?? 0) + 1;
        ({ inventario } = db.entregarCompra(conta.id, c, info.classe, 1, info.cat === 'teleport'));
    }

    // Cada ação só espera antes de ler a sala: dali em diante ninguém mexe nela no meio.
    const FAZER = {
        async buscar(a) {
            const { total, inicio, itens } = buscar(catalogo, a);
            await verDesenhos(itens.map(i => i.classe));
            const meu = db.carregarEstadoConta(conta.id).inventario;
            const l = itens.filter(i => desenhos.get(i.classe)).map(i => descreverMovel(i, desenhos.get(i.classe), meu));
            return `${total} achados para "${a.texto}"${total > inicio + itens.length ? `, mostrando de ${inicio} a ${inicio + itens.length - 1}` : ''}\n  ${l.join('\n  ')}`;
        },
        async colocar(a) {
            const info = catalogo.get(a.classe);
            if (!info || !ehVendido(info)) recusar(`a classe "${a.classe}" não existe; procure com "buscar"`);
            await verDesenhos([a.classe]);
            const dados = ler(), sala = new Sala(dados, catalogo);
            const des = desenhos.get(a.classe) ?? recusar('este móvel não tem desenho disponível; escolha outro');
            const lugar = info.parede ? { ...lugarNaParede(sala, a), ordem: Math.max(0, ...dados.moveis.map(m => m.ordem ?? 0)) + 1 } : lugarNoChao(sala, info, a, des, ocupada);
            const movel = { classe: info.classe, estado: estadoCerto(info.classe, a.estado ?? 0), ...lugar, colocadoPor: autor }, por = () => db.moverComInventario(conta.id, salaId, 'colocar', { movel });
            let r = por();
            if (!r) { comprar(info); r = por(); }
            mexer(r, { op: 'colocar', movel: r.movel });
            if (a.apelido != null) apelidos.set(a.apelido, r.movel.idMobi);
            return `"${info.nome}" colocado, id ${curto(r.movel.idMobi)}${info.parede ? '' : `, ${casasDe(sala, r.movel)}`}`;
        },
        async mover(a) {
            await verDesenhos([achar(ler(), a.id).classe]);
            const dados = ler(), sala = new Sala(dados, catalogo), m = achar(dados, a.id), info = catalogo.get(m.classe);
            // O que vai junto não conta como obstáculo.
            const cima = lugar => m.lado ? [] : levarJunto(sala, m, lugar) ?? recusar('tire primeiro o que está em cima');
            const lugar = m.lado ? lugarNaParede(sala, a, m) : lugarNoChao(sala, info, a, desenhos.get(m.classe) ?? { dirs: [m.dir] }, ocupada, m, [m, ...cima(m).map(j => j.o)]), junto = cima(lugar);
            const ms = m.lado ? 0 : demora(m, lugar);
            for (const [movelId, l] of [[m.idMobi, lugar], ...junto.map(j => [j.o.idMobi, j.lugar])]) mexer(db.aplicarOperacaoSala(salaId, 'mover', { movelId, lugar: { ...l, movidoPor: autor } }), { op: 'mover', movelId, lugar: l, ms });
            if (ms) { const deitado = lugar.dir % 4 === 2; levou = { x: lugar.x, y: lugar.y, largura: deitado ? info.y : info.x, fundo: deitado ? info.x : info.y }; }
            return `"${info.nome}" mudou de lugar${m.lado ? '' : `, ${casasDe(sala, { ...m, ...lugar })}`}${junto.length ? `, com o que estava em cima: ${junto.map(j => `"${sala.info(j.o).nome}"`).join(', ')}` : ''}`;
        },
        async estado(a) {
            await verDesenhos([achar(ler(), a.id).classe]);
            const m = achar(ler(), a.id);
            if (ehWired(m) || catalogo.get(m.classe).cat === 'teleport') recusar('este móvel não muda de estado assim');
            mexer(db.aplicarOperacaoSala(salaId, 'usar', { movelId: m.idMobi, estado: estadoCerto(m.classe, a.estado) }), { op: 'usar', movelId: m.idMobi, estado: a.estado });
            return `"${catalogo.get(m.classe).nome}" no estado ${a.estado}`;
        },
        guardar(a) {
            const dados = ler();
            const m = vazio(livre(new Sala(dados, catalogo), achar(dados, a.id)), catalogo);
            mexer(db.moverComInventario(conta.id, salaId, 'guardar', { movelId: m.idMobi }), { op: 'guardar', movelId: m.idMobi });
            return `"${catalogo.get(m.classe).nome}" foi para o inventário`;
        },
        sala(a) {
            const dados = ler(), cor = k => a[k] === undefined ? {} : ehCor(a[k]) ? { cor: a[k] } : recusar(`"${k}" precisa ser uma cor "#rrggbb"`);
            const texto = (k, max) => { if (a[k] !== undefined) dados[k] = typeof a[k] === 'string' && a[k].trim().length <= max && (k !== 'nome' || a[k].trim()) ? a[k].trim() : recusar(`"${k}" é um texto de até ${max} letras`); };
            texto('nome', 60); texto('desc', 160);
            dados.piso = { ...dados.piso, ...cor('piso'), ...(typeof a.xadrez === 'boolean' && { xadrez: a.xadrez }) };
            dados.parede = { ...dados.parede, ...cor('parede'), ...(typeof a.trama === 'boolean' && { trama: a.trama }) };
            mexer(gravar(dados));
            return 'quarto configurado';
        },
        planta(a) {
            const nova = lerPlanta(a.planta), { ficam, saem } = trocarPlanta(ler(), nova, catalogo, ocupada);
            for (const m of saem) mexer(db.moverComInventario(conta.id, salaId, 'guardar', { movelId: m.idMobi }));
            mexer(db.aplicarOperacaoSala(salaId, 'planta', { planta: nova, moveis: ficam }));
            return `piso trocado${saem.length ? `; ${saem.length} móveis não couberam e foram para o inventário` : ''}`;
        },
        configurar(a) {
            const dados = ler(), m = achar(dados, a.id), peca = ehWired(m) && pecaDe(m.classe);
            if (!peca) recusar('só as caixas WIRED têm configuração');
            const campos = camposDe(peca), w = { ...m.wired };
            for (const [k, v] of Object.entries(a.wired ?? {})) {
                const c = campos.find(c => c.nome === k) ?? recusar(`não existe o campo "${k}". Campos: ${campos.map(descreverCampo).join('; ') || 'nenhum'}`);
                w[k] = conferirCampo(c, c.t === 'lista' && c.de === 'variaveis' && v ? (achar(dados, v).idWired ??= crypto.randomUUID()) : v);
            }
            for (const [chave, lista, usa] of [['ids', a.alvos, peca.mobis || peca.dono], ['ids2', a.alvos2, peca.mobis2]]) {
                if (lista === undefined) { if (usa) w[chave] ??= []; continue; }
                if (!usa || !Array.isArray(lista) || lista.length > MAX_ALVOS) recusar(usa ? `os alvos são uma lista de até ${MAX_ALVOS} ids` : 'esta caixa não usa esses alvos');
                w[chave] = lista.map(id => {
                    const alvo = achar(dados, id);
                    if (alvo.lado || ehWired(alvo) !== !!peca.caixas) recusar(`"${id}" não serve de alvo: use ${peca.caixas ? 'caixas WIRED' : 'móveis de chão que não sejam WIRED'}`);
                    return alvo.idWired ??= crypto.randomUUID();
                });
            }
            if (peca.foto) w.fotos = Object.fromEntries(dados.moveis.filter(o => o.idWired && w.ids.includes(o.idWired)).map(({ idWired, estado = 0, dir, x, y, z }) => [idWired, { estado, dir, x, y, z }]));
            m.idWired ??= crypto.randomUUID(); m.wired = w;
            mexer(gravar(dados));
            return `"${catalogo.get(m.classe).nome}" configurado`;
        },
    };

    // A casa e o tamanho do que a ação vai mexer, para o boneco ir até lá.
    function alvoDe(a) {
        const dados = ler(), sala = new Sala(dados, catalogo), novo = a.op === 'colocar', m = novo ? null : achar(dados, a.id), info = catalogo.get(novo ? a.classe : m.classe);
        if (info.parede) {
            const { lado, linha, pos } = novo ? lugarNaParede(sala, a) : m, casa = Math.round(pos);
            return lado === 'e' ? { x: linha, y: casa, largura: 1, fundo: 1 } : { x: casa, y: linha, largura: 1, fundo: 1 };
        }
        const { x, y, dir } = m ?? a, deitado = dir === 2 || dir === 6;
        return Number.isInteger(x) && Number.isInteger(y) ? { x, y, largura: deitado ? info.y : info.x, fundo: deitado ? info.x : info.y } : null;
    }
    const COM_LUGAR = ['colocar', 'mover', 'estado', 'guardar', 'configurar'], inicio = obra?.i ?? 0;
    for (let i = inicio; i < acoes.length; i++) {
        // Recolher tudo é guardar um por um, de cima para baixo.
        if (acoes[i]?.op === 'guardar' && acoes[i].id === 'tudo') {
            const todos = ler().moveis.filter(m => !m.temporario && catalogo.has(m.classe)).sort((p, q) => (q.z ?? 0) - (p.z ?? 0));
            acoes.splice(i, 1, ...todos.map(m => ({ op: 'guardar', id: m.idMobi })));
            if (i >= acoes.length) break;
        }
        const a = acoes[i];
        if (COM_LUGAR.includes(a?.op)) {
            let ir = null;
            try { ir = alvoDe(a); } catch { /* a própria ação conta o que está errado */ }
            if (ir && obra && i === inicio) await vez?.(ir, a.op === 'mover' ? { x: a.x ?? ir.x, y: a.y ?? ir.y } : ir);
            else if (ir) return { fala, eventos, reforma, inventario, ir, levou, obra: { fala, acoes, i, linhas, mexeu, apelidos: [...apelidos] } };
        }
        try {
            if (!Object.hasOwn(FAZER, a?.op)) recusar(`não conheço a ação "${a?.op}"; use ${Object.keys(FAZER).join(', ')}`);
            linhas.push(`${linhas.length + 1}. ${a.op}: ${await FAZER[a.op](a)}`);
        } catch (e) {
            if (!(e instanceof Recusa)) console.warn('Construir:', e);
            linhas.push(`${linhas.length + 1}. ${a?.op}: ERRO, ${e instanceof Recusa ? e.message : 'falha do hotel nesta ação'}`);
        }
    }
    return {
        fala, eventos, reforma, inventario, levou,
        retorno: `[Resultado do hotel]\n${linhas.join('\n')}${mexeu ? `\n\n[Como o quarto ficou]\n${verSala()}` : ''}\n\nContinue com outro bloco [QUARTO] ou, se terminou, responda sem bloco contando o que fez.`,
    };
}
