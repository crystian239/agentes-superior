import { tela } from './nitro.js';
import { Mobi, QPS } from './mobi.js';
import { TELA } from './avatar.js';
export { PLACAS } from './avatar.js';
import { direcaoPara, COLCHAO } from './sala.js';

const PAREDE = 115, ALTURA_PORTA = 84, ESPESSURA = .25, PASSO = .5;   // PASSO: segundos por casa
// Peso de cada eixo na ordem de desenho, segundo a câmera do Habbo.
const PROF_CASA = 612, PROF_Z = 408, PROF_CAMADA = .707;
// Ajuste, em pixels, do corpo sentado e do deitado em relação ao assento e ao colchão.
const SENTADO = { y: 16 }, DEITADO = { x: 31, y: 22 };
// Quem deita fica por cima do colchão e da coberta (camadas até 1274) e atrás da borda da frente e do saco de dormir (1342 ou mais).
const PROF_PE = 10, PROF_DEITADO = 1300;
// Os sofás do Habbo avançam 1000 por assento nas camadas; quem senta acompanha, para ficar entre a almofada e o encosto ou o braço.
const PROF_ASSENTO = 1000 * PROF_CAMADA;

// Centro da casa (x, y) na altura z, em pixels do mundo.
export const noMundo = (x, y, z = 0) => [(x - y) * 32, (x + y) * 16 - z * 32];
const profundidade = (x, y, z) => (x + y) * PROF_CASA + z * PROF_Z;
export const profSentado = (m, x, y) => profundidade(m.x, m.y, m.z) + (x + y - m.x - m.y) * PROF_ASSENTO + PROF_PE;

const tom = (hex, f) => `rgb(${[1, 3, 5].map(i => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * f))).join()})`;

function poligono(ctx, pontos, cor, linha) {
    ctx.beginPath();
    pontos.forEach(p => ctx.lineTo(p[0], p[1]));
    ctx.closePath();
    ctx.fillStyle = cor; ctx.fill();
    if (linha) { ctx.strokeStyle = linha; ctx.stroke(); }
}

// Polígono convexo sem suavização, linha a linha: o Habbo desenha a sala com pixels inteiros.
function chapa(ctx, pontos, cor) {
    ctx.fillStyle = cor;
    const ys = pontos.map(p => p[1]);
    for (let y = Math.round(Math.min(...ys)); y < Math.round(Math.max(...ys)); y++) {
        const xs = pontos.flatMap(([ax, ay], i) => {
            const [bx, by] = pontos[(i + 1) % pontos.length], m = y + .5;
            return (ay <= m) !== (by <= m) ? [ax + (bx - ax) * (m - ay) / (by - ay)] : [];
        });
        if (xs.length) { const a = Math.round(Math.min(...xs)); ctx.fillRect(a, y, Math.round(Math.max(...xs)) - a, 1); }
    }
}

function bloco(ctx, x0, y0, x1, y1, z, base, cor) {
    const p = noMundo;
    chapa(ctx, [p(x0, y1, z), p(x1, y1, z), p(x1, y1, base), p(x0, y1, base)], tom(cor, .87));
    chapa(ctx, [p(x1, y0, z), p(x1, y1, z), p(x1, y1, base), p(x1, y0, base)], tom(cor, .73));
    chapa(ctx, [p(x0, y0, z), p(x1, y0, z), p(x1, y1, z), p(x0, y1, z)], cor);
}

export class Avatar {
    constructor(nome, figura, x, y, dir = 2) {
        Object.assign(this, { nome, figura, x, y, z: 0, dir, casa: [x, y], caminho: [], base: 'std', andou: 0, danca: 0, aceno: 0, fala: 0, rosto: null, rostoAte: 0 });
    }
    parar() { this.caminho = []; }
    levantar() { this.noChao = this.dormindo = false; this.danca = 0; this.gesto = null; }
}

function desenharGesto(ctx, a, x, y, tempo, reduzir) {
    const t = reduzir ? 0 : tempo;
    ctx.save();
    ctx.textAlign = 'center'; ctx.font = 'bold 14px Verdana'; ctx.lineWidth = 3;
    ctx.strokeStyle = '#14232a'; ctx.fillStyle = '#fff';
    if (a.dormindo) {
        for (let i = 0; i < 3; i++) {
            const f = (t * .6 + i / 3) % 1, dx = Math.round(10 * f), dy = Math.round(25 * f);
            ctx.font = `bold ${10 + Math.round(6 * f)}px Verdana`;
            ctx.globalAlpha = Math.min(1, (1 - f) * 4);
            ctx.strokeText('z', x + dx, y - dy); ctx.fillText('z', x + dx, y - dy);
        }
    } else if (a.gesto === 'Beijo' && a.restante < 1.55) {
        const f = reduzir ? .6 : 1 - a.restante / 1.55;
        x += Math.round([1, 1, 1, 0, -1, -1, -1, 0][a.dir] * (19 + 28 * f));
        y += Math.round(51 - 43 * f);
        ctx.globalAlpha = Math.min(1, a.restante * 3);
        ctx.fillStyle = '#a82149';
        ctx.fillRect(x - 5, y - 4, 4, 1); ctx.fillRect(x + 1, y - 4, 4, 1);
        for (const [i, w] of [6, 6, 5, 4, 3, 2, 1].entries()) ctx.fillRect(x - w, y + i - 3, w * 2, 1);
        ctx.fillStyle = '#ff567a'; ctx.fillRect(x - 5, y - 3, 10, 2); ctx.fillRect(x - 3, y - 1, 6, 2);
        ctx.fillStyle = '#fff'; ctx.fillRect(x - 4, y - 3, 2, 1);
    }
    ctx.restore();
}

export function quadroGiro(dir, anterior, segundos) {
    const t = segundos / .2;
    if (t >= 1) return { dir, dx: 0, dy: 0 };
    return {
        dir: t < .5 ? anterior : dir,
        dx: Math.round(4 * Math.sin(2 * Math.PI * t)),
        dy: -Math.round(32 * t * (1 - t)) || 0,
    };
}

// Desenho coberto por uma cor, para o efeito WIRED de realce.
const tingidos = new WeakMap();
function tingido(imagem, cor, forca) {
    const chave = cor + forca, feitos = tingidos.get(imagem) ?? new Map();
    if (!feitos.has(chave)) {
        const c = tela(imagem.width, imagem.height), ctx = c.getContext('2d');
        ctx.drawImage(imagem, 0, 0);
        ctx.globalCompositeOperation = 'source-atop'; ctx.globalAlpha = forca; ctx.fillStyle = cor; ctx.fillRect(0, 0, c.width, c.height);
        if (feitos.size > 8) feitos.clear();
        tingidos.set(imagem, feitos.set(chave, c));
    }
    return feitos.get(chave);
}

// Mobi escolhido em uma peça WIRED: contorno branco e corpo cinza, como no Habbo.
const realces = new WeakMap();
function realce(imagem) {
    if (!realces.has(imagem)) {
        const { width: w, height: h } = imagem, c = tela(w, h), d = imagem.getContext('2d').getImageData(0, 0, w, h);
        for (let i = 0; i < d.data.length; i += 4) d.data.fill(d.data[i] || d.data[i + 1] || d.data[i + 2] ? 153 : 255, i, i + 3);
        c.getContext('2d').putImageData(d, 0, 0);
        realces.set(imagem, c);
    }
    return realces.get(imagem);
}

export class Motor {
    #giros = new WeakMap();
    #deslizes = new WeakMap();   // móvel ou avatar -> de onde vem, em quanto tempo e com que curva
    aparencias = new WeakMap();  // móvel -> { alfa, atravessa, cor, forca } postos pelo WIRED
    constructor(canvas, figurino, dancas, eventos) {
        Object.assign(this, { canvas, figurino, dancas, eventos, ctx: canvas.getContext('2d') });
        this.reduzir = matchMedia('(prefers-reduced-motion: reduce)');
        this.sala = null; this.avatares = []; this.tempo = 0;
        this.camera = { x: 0, y: 0, zoom: 1 };
        this.mouse = null; this.colocando = null; this.selecionado = null; this.desenhados = [];
        this.efeitos = {};      // nome -> quadros prontos
        this.marcados = null;   // mobis escolhidos na janela do WIRED, ou null com ela fechada
        this.visuais = new Map();   // classe -> Mobi pronto, ou null enquanto carrega ou se falhou
        this.#entrada();
        new ResizeObserver(() => this.#redimensionar()).observe(canvas);
        this.#redimensionar();
        let antes = performance.now();
        const quadro = agora => {
            const dt = Math.min((agora - antes) / 1000, .1); antes = agora;
            if (this.sala) { this.atualizar(dt); this.desenhar(); }
            requestAnimationFrame(quadro);
        };
        requestAnimationFrame(quadro);
    }

    // ---------- Sala e câmera

    entrar(sala, avatares) {
        this.sala = sala; this.avatares = avatares;
        this.colocando = null; this.selecionar(null);
        this.pintarSala();
        avatares.forEach(a => { a.levantar(); this.#pousar(a); });
        this.centralizar();
    }

    centralizar() {
        const f = this.fundoSala, m = 40;
        const cabe = Math.min(this.largura / (f.imagem.width + m), this.altura / (f.imagem.height + m));
        // Só zooms que mantêm o pixel inteiro, menos em telas pequenas.
        this.camera.zoom = cabe >= 2 ? 2 : cabe >= 1 ? 1 : Math.max(.5, cabe);
        this.camera.x = f.x + f.imagem.width / 2; this.camera.y = f.y + f.imagem.height / 2;
    }

    #redimensionar() {
        const r = this.canvas.getBoundingClientRect(), d = devicePixelRatio || 1;
        this.largura = r.width; this.altura = r.height;
        this.canvas.width = Math.round(r.width * d); this.canvas.height = Math.round(r.height * d);
    }

    paraTela(x, y) {
        const { camera: c } = this;
        return [(x - c.x) * c.zoom + this.largura / 2, (y - c.y) * c.zoom + this.altura / 2];
    }
    paraMundo(x, y) {
        const { camera: c } = this;
        return [(x - this.largura / 2) / c.zoom + c.x, (y - this.altura / 2) / c.zoom + c.y];
    }

    zoom(fator, px = this.largura / 2, py = this.altura / 2) {
        const [mx, my] = this.paraMundo(px, py), c = this.camera;
        c.zoom = Math.max(.5, Math.min(4, c.zoom * fator));
        c.x = mx - (px - this.largura / 2) / c.zoom; c.y = my - (py - this.altura / 2) / c.zoom;
    }

    // Piso e paredes só mudam com a sala, então ficam prontos em uma imagem.
    pintarSala() {
        const s = this.sala, { cor: piso } = s.dados.piso, parede = s.dados.parede.cor;
        let maior = 0; const cantos = [];
        s.piso.forEach((l, y) => l.forEach((h, x) => { if (h !== null) { maior = Math.max(maior, h); cantos.push([x, y, h]); } }));
        const xs = cantos.map(([x, y]) => (x - y) * 32), ys = cantos.map(([x, y]) => (x + y) * 16);
        const x0 = Math.min(...xs) - 48, y0 = Math.min(...ys) - maior * 32 - PAREDE - 32;
        const c = tela(Math.max(...xs) + 48 - x0, Math.max(...ys) + 32 - y0), ctx = c.getContext('2d');
        ctx.translate(-x0, -y0);

        this.paredes = s.paredes();
        const alto = maior + PAREDE / 32, e = .5, t = ESPESSURA;
        for (const { lado, x, y, porta } of this.paredes) {
            const h = s.base(x, y), de = porta ? h + ALTURA_PORTA / 32 : h - ESPESSURA;
            // Tons medidos nos papéis de parede do Habbo: direita .97, esquerda .78, topo .6, pontas 1 e .8.
            const p = noMundo, [a, b] = lado === 'e' ? [[x - e, y + e], [x - e, y - e]] : [[x - e, y - e], [x + e, y - e]];
            const face = lado === 'e' ? .78 : .97, [tx, ty] = lado === 'e' ? [-t, 0] : [0, -t], q = lado === 'e' ? a : b;
            chapa(ctx, [p(...a, de), p(...b, de), p(...b, alto), p(...a, alto)], tom(parede, face));
            if (s.dados.parede.trama) {
                ctx.fillStyle = tom(parede, face * .87);
                const [[ax, topo], [, base]] = [p(...a, alto), p(...a, de)];
                for (let i = 0; i < 32; i++) for (let v = topo + (lado === 'e' ? -1 : 1) * (i + .5) / 2 | 0, fim = v + base - topo, k = v + (v & 1) + ((i >> 1) + (ax >> 5)) % 2; k < fim; k += 2) ctx.fillRect(ax + i, k, 1, 1);
            }
            chapa(ctx, [p(...q, de), p(...q, alto), p(q[0] + tx, q[1] + ty, alto), p(q[0] + tx, q[1] + ty, de)], tom(parede, lado === 'e' ? 1 : .8));
            chapa(ctx, [p(...a, alto), p(...b, alto), p(b[0] + tx, b[1] + ty, alto), p(a[0] + tx, a[1] + ty, alto)], tom(parede, .6));
            // Fecha o topo no canto em que as duas paredes se encontram.
            if (lado === 'd' && this.paredes.some(q => q.lado === 'e' && q.x === x && q.y === y)) chapa(ctx, [p(x - e - t, y - e - t, alto), p(x - e, y - e - t, alto), p(x - e, y - e, alto), p(x - e - t, y - e, alto)], tom(parede, .6));
        }

        cantos.sort((a, b) => a[0] + a[1] - b[0] - b[1]);
        for (const [x, y, h] of cantos) {
            const cor = s.dados.piso.xadrez && (x + y) % 2 ? tom(piso, .88) : tom(piso, 1), hex = this.#hex(cor);
            const d = s.degraus[y][x];
            // A lateral desce até o piso vizinho quando ele é mais baixo.
            const fundo = Math.min(h - ESPESSURA, ...[s.base(x + 1, y), s.base(x, y + 1)].filter(v => v !== null));
            if (!d) {
                bloco(ctx, x - e, y - e, x + e, y + e, h, fundo, hex);
                // Rejunte de 1 pixel no contorno da casa, no tom do piso inicial do Habbo.
                const [cx, cy] = noMundo(x, y, h);
                ctx.fillStyle = tom(hex, .935);
                for (let i = 0; i < 16; i++) for (const lado of [-1, 1]) ctx.fillRect(cx - 1 + lado * 2 * i, cy - 16 + i, 2, 1);
                continue;
            }
            // Quatro degraus subindo na direção do vizinho mais alto, desenhados de trás para a frente.
            const n = [0, 1, 2, 3];
            for (const i of d[0] + d[1] < 0 ? n.reverse() : n) {
                const z = h + (i + 1) / 5, a = i / 4 - e, b = a + .25;
                if (d[0]) bloco(ctx, x + (d[0] > 0 ? a : -b), y - e, x + (d[0] > 0 ? b : -a), y + e, z, fundo, hex);
                else bloco(ctx, x - e, y + (d[1] > 0 ? a : -b), x + e, y + (d[1] > 0 ? b : -a), z, fundo, hex);
            }
        }
        this.fundoSala = { imagem: c, x: x0, y: y0 };
    }

    #hex(rgb) { return `#${rgb.match(/\d+/g).map(v => (+v).toString(16).padStart(2, '0')).join('')}`; }

    // ---------- Avatares

    // Casas que o avatar toma agora.
    #tomadas(a) { return a.base === 'lay' ? this.sala.lugar(...a.casa) : [a.casa]; }
    ocupada(x, y, menos) { return this.avatares.some(a => a !== menos && this.#tomadas(a).some(c => c[0] === x && c[1] === y)); }

    andar(a, x, y) {
        if (this.sala.lugar(x, y).some(c => c[0] === a.casa[0] && c[1] === a.casa[1])) { a.parar(); return true; }
        const c = this.sala.caminho(a.casa, [x, y], (i, j) => this.ocupada(i, j, a), this.#tomadas(a));
        // No meio de um passo, termina a casa atual antes de seguir a rota nova.
        a.caminho = c;
        if (c.length) a.levantar();
        return c.length > 0;
    }

    #pousar(a) {
        const p = this.sala.apoio(...a.casa);
        // Entra na cama por qualquer casa livre, mas deita com a cabeça no travesseiro.
        [a.casa] = this.sala.lugar(...a.casa);
        [a.x, a.y] = a.casa;
        a.base = p?.base ?? 'std';
        a.z = p?.z ?? this.sala.base(...a.casa) ?? 0;
        if (p?.movel && a.base !== 'std') a.dir = a.base === 'lay' ? (p.movel.dir % 4 === 0 ? 4 : 2) : p.movel.dir;
        if (a.base !== 'std') { a.danca = 0; a.noChao = false; }
        a.de = null;
    }

    // Mostra o móvel ou o avatar indo de um ponto até onde ele já está.
    deslizar(quem, de, ms = 500, curva = 0) {
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) this.#deslizes.set(quem, { de, inicio: this.tempo, dura: ms / 1000, curva });
    }
    #onde(quem) {
        const { x, y, z } = quem, d = this.#deslizes.get(quem), t = d ? (this.tempo - d.inicio) / d.dura : 1;
        if (t >= 1) { this.#deslizes.delete(quem); return [x, y, z, 0]; }
        return [...[x, y, z].map((v, i) => d.de[i] + (v - d.de[i]) * t), Math.sin(Math.PI * t) * d.curva * 8];
    }

    // Leva o avatar direto para outra casa, sem andar.
    levar(a, casa, ms, curva) {
        const de = [a.x, a.y, a.z];
        a.parar(); a.levantar(); a.casa = casa; this.#pousar(a);
        if (ms) this.deslizar(a, de, ms, curva);
    }

    // Depois de mexer nos móveis, todos se reacomodam.
    assentar() {
        for (const [i, a] of this.avatares.entries()) {
            if (a.de) { a.caminho = []; continue; }
            this.#pousar(a);
            // Girar a cama pode juntar dois no mesmo lado: o segundo vai para um lugar livre do móvel.
            const antes = this.avatares.slice(0, i), livre = c => !antes.some(o => o.casa[0] === c[0] && o.casa[1] === c[1]);
            const m = this.sala.apoio(...a.casa)?.movel, l = !livre(a.casa) && m && this.sala.lugares(m).find(l => livre(l[0]));
            if (l) { a.casa = l[0]; this.#pousar(a); }
        }
    }

    atualizar(dt) {
        this.tempo += dt;
        for (const a of this.avatares) {
            for (const k of ['aceno', 'fala']) a[k] = Math.max(0, a[k] - dt);
            if (a.gesto && (a.restante -= dt) <= 0) a.gesto = null;
            let resto = dt;
            while (resto > 0) {
                if (!a.de) {
                    const prox = a.caminho.shift();
                    if (!prox) break;
                    // O mundo pode ter mudado desde que a rota foi traçada.
                    const destino = a.caminho.at(-1) ?? prox, livre = this.sala.apoio(...prox);
                    const meus = [this.sala.apoio(...a.casa)?.movel, this.sala.apoio(...destino)?.movel];
                    if (!livre || this.ocupada(...prox, a) || livre.base !== 'std' && !meus.includes(livre.movel)) { a.parar(); this.#pousar(a); break; }
                    // Quem está deitado levanta pela casa da cama mais perto da saída.
                    const longe = c => Math.hypot(c[0] - prox[0], c[1] - prox[1]);
                    const sai = this.#tomadas(a).reduce((p, c) => longe(c) < longe(p) ? c : p);
                    a.de = [...sai, a.z]; a.para = [...prox, livre.z];
                    a.dir = direcaoPara(prox[0] - sai[0], prox[1] - sai[1]);
                    a.casa = prox; a.base = 'wlk'; a.t = 0;
                }
                const u = Math.min(resto, PASSO - a.t);
                a.t += u; a.andou += u; resto -= u;
                const f = a.t / PASSO;
                [a.x, a.y, a.z] = a.de.map((v, i) => v + (a.para[i] - v) * f);
                if (a.t >= PASSO - 1e-9) {
                    const origem = a.de;
                    a.de = null;
                    if (!a.caminho.length) { this.#pousar(a); }
                    else [a.x, a.y] = a.casa;
                    this.eventos.passo?.(origem, a.casa);
                }
            }
        }
    }

    #pose(a) {
        const tick = Math.floor(this.tempo * QPS), p = { base: a.base, quadro: a.base === 'wlk' ? Math.floor(a.andou * 8) % 4 : 0 };
        if (a.noChao) p.base = 'sit';
        if (a.danca && a.base === 'std') {
            const d = this.dancas[a.danca - 1];
            p.danca = d[Math.floor(tick / 2) % d.length];
        }
        if (a.aceno) p.aceno = Math.floor(tick / 4) % 2 + 1;
        if (a.gesto === 'Placa') p.placa = a.placa;
        if (a.gesto === 'Curtir') p.curtir = true;
        if (a.gesto === 'Beijo' && a.restante > .9) {
            p.beijo = a.restante > 1.55 ? 1 : 2;
            p.rosto = 'blw'; p.pisca = 1;
        } else if (a.gesto === 'Rir') {
            const r = Math.floor((2 - a.restante) * QPS) % 6;
            p.rosto = 'sml';
            if (a.restante > .25) p.riso = this.reduzir.matches || r >= 2 ? 1 : 2;
            if (r < 3 && p.riso) p.pisca = 1;
        } else if (a.rosto && this.tempo < a.rostoAte) p.rosto = a.rosto;
        else if (a.fala) p.fala = Math.floor(tick / 4) % 2 + 1;
        if (a.dormindo || this.tempo % 4 < .12) p.pisca = 1;
        return p;
    }

    // ---------- Desenho

    guardarEfeitos(dados) {
        for (const [nome, quadros] of Object.entries(dados)) this.efeitos[nome] = quadros.map(({ w, h, x, y, rgba }) => {
            const imagem = tela(w, h), pixels = Uint8ClampedArray.from(atob(rgba), c => c.charCodeAt(0));
            imagem.getContext('2d').putImageData(new ImageData(pixels, w, h), 0, 0);
            return { imagem, w, h, x, y };
        });
    }

    visual(classe) {
        if (!this.visuais.has(classe)) {
            this.visuais.set(classe, null);
            Mobi.abrir(classe).then(m => this.visuais.set(classe, m), e => this.eventos.falha?.(classe, e));
        }
        return this.visuais.get(classe);
    }

    #cor(classe) { return +(classe.split('*')[1] ?? 0); }

    #pecas(m, extra) {
        const v = this.visual(m.classe);
        if (!v) return [];
        const alvo = extra?.fantasma ? this.colocando : m;
        const giro = this.#giros.get(alvo);
        let dir = m.dir, dx = 0, dy = 0;
        if (giro) {
            const dt = this.tempo - giro.inicio;
            ({ dir, dx, dy } = quadroGiro(dir, giro.dir, dt));
            if (dt >= .2) this.#giros.delete(alvo);
        }
        const camadas = v.camadas(dir, m.estado ?? 0, this.#cor(m.classe), Math.floor((this.tempo - (m.desde ?? -1e4)) * QPS));
        // Se todas as camadas ignoram o mouse, o móvel ainda precisa poder ser clicado.
        const furado = !camadas.every(c => c.furado);
        const { alfa = 1, atravessa = false, cor, forca } = this.aparencias.get(m) ?? {};
        let x, y, prof;
        if (m.lado) {
            // Itens de parede são guardados pelo centro do desenho.
            const l = v.limites(v.direcao(m.dir)), [cx, cy] = this.#pontoParede(m);
            x = Math.round(cx - l.x - l.w / 2); y = Math.round(cy - l.y - l.h / 2); prof = -1e6 + (m.ordem ?? 0) * 100;
        } else {
            const [a, b, z, pulo] = this.#onde(m);
            [x, y] = noMundo(a, b, z).map(Math.round); y -= Math.round(pulo); prof = profundidade(a, b, z);
        }
        const marcado = this.marcados?.has(m);
        return camadas.map(c => ({ ...c, ...(!c.soma && !c.sombra && (marcado ? { imagem: realce(c.imagem) } : cor && { imagem: tingido(c.imagem, cor, forca) })), ...extra, alfa: c.alfa * (extra?.alfa ?? (marcado ? 1 : alfa)), x: x + c.x + dx, y: y + c.y + dy, prof: prof + c.z * PROF_CAMADA, furado: furado && c.furado || atravessa && !this.marcados, movel: m }));
    }

    #pontoParede({ lado, linha, pos, alt }) {
        const [x, y] = lado === 'e' ? noMundo(linha - .5, pos) : noMundo(pos, linha - .5);
        return [x, y - alt];
    }

    desenhar() {
        const { ctx, camera: c } = this, d = devicePixelRatio || 1, z = c.zoom * d;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        ctx.setTransform(z, 0, 0, z, Math.round(this.canvas.width / 2 - c.x * z), Math.round(this.canvas.height / 2 - c.y * z));
        ctx.imageSmoothingEnabled = c.zoom < 1;
        ctx.drawImage(this.fundoSala.imagem, this.fundoSala.x, this.fundoSala.y);

        const lista = this.sala.dados.moveis.filter(m => m !== this.colocando?.movel).flatMap(m => this.#pecas(m));
        for (const a of this.avatares) {
            const imagem = this.figurino.compor(a.figura, a.noChao ? Math.round(a.dir / 2) * 2 % 8 : a.dir, this.#pose(a));
            if (!imagem) continue;
            const [ax, ay, az, pulo] = this.#onde(a);
            let [x, y] = noMundo(ax, ay, az), prof = profundidade(ax, ay, az) + PROF_PE;
            y -= pulo;
            if (a.noChao) y += SENTADO.y;
            else if (a.base === 'sit') { y += SENTADO.y; prof = profSentado(this.sala.apoio(...a.casa).movel, a.x, a.y); }
            else if (a.base === 'lay') {
                x += a.dir === 2 ? DEITADO.x : -DEITADO.x; y += DEITADO.y;
                const { movel: m } = this.sala.apoio(...a.casa), cama = profundidade(m.x, m.y, m.z), lado = a.x + a.y - m.x - m.y;
                prof = cama + PROF_DEITADO + lado * PROF_CASA;
            }
            if (a.gesto === 'Pular' && !this.reduzir.matches) y -= 112 * a.restante * (1 - a.restante);
            lista.push({ imagem, w: TELA.w, h: TELA.h, x: Math.round(x) - TELA.x - 32, y: Math.round(y) - TELA.y, alfa: 1, prof, avatar: a });
            const e = a.efeito, q = e && this.tempo < e.ate && this.efeitos[e.nome]?.[Math.floor((this.tempo - e.desde) * QPS / 2)];
            if (q) lista.push({ ...q, x: Math.round(x) - 32 + q.x, y: Math.round(y) + q.y, alfa: 1, soma: true, furado: true, prof: prof + .1 });
        }
        const g = this.colocando;
        if (g?.alvo) lista.push(...this.#pecas({ ...g.item, ...g.alvo, estado: g.item.estado ?? 0 }, { alfa: g.alvo.valido ? .7 : .3, fantasma: true }));
        lista.sort((a, b) => a.prof - b.prof);
        this.desenhados = lista;

        const pintar = p => {
            ctx.globalAlpha = p.alfa;
            ctx.globalCompositeOperation = p.soma ? 'lighter' : 'source-over';
            ctx.drawImage(p.imagem, p.x, p.y);
        };
        let i = 0;
        for (; i < lista.length && lista[i].prof < -5e5; i++) pintar(lista[i]);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        for (const [x, y] of this.area ?? []) { const z = this.sala.base(x, y); if (z !== null) poligono(ctx, [noMundo(x - .5, y - .5, z), noMundo(x + .5, y - .5, z), noMundo(x + .5, y + .5, z), noMundo(x - .5, y + .5, z)], '#ffd24a60', '#ffd24a'); }
        if (this.mouse && !this.arrasto?.moveu) this.#cursor();
        for (; i < lista.length; i++) pintar(lista[i]);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        for (const p of lista) if (p.avatar?.dormindo || p.avatar?.gesto) {
            desenharGesto(ctx, p.avatar, p.x + TELA.x + 32, p.y + TELA.y - (p.avatar.base === 'lay' ? 66 : 103), this.tempo, this.reduzir.matches);
        }
    }

    #cursor() {
        const { ctx, sala, colocando: g } = this;
        let casas = [], z, cor = '#ffffff';
        if (g) {
            if (!g.alvo || g.alvo.lado) return;
            casas = sala.casas(g.info, g.alvo.x, g.alvo.y, g.alvo.dir); z = g.alvo.z; cor = g.alvo.valido ? '#8dff9a' : '#ff6b6b';
        } else {
            const m = this.alvoEm(...this.mouse)?.movel, c = this.casaEm(...this.mouse);
            casas = m && !m.lado && this.#lugaresPerto(m, ...this.mouse)[0] || (c ? [c] : []);
            if (!casas.length) return;
            const a = sala.apoio(...casas[0]); z = a ? a.movel?.z ?? a.z : sala.base(...casas[0]);
        }
        ctx.lineWidth = 2;
        for (const [x, y] of casas) poligono(ctx, [noMundo(x - .5, y - .5, z), noMundo(x + .5, y - .5, z), noMundo(x + .5, y + .5, z), noMundo(x - .5, y + .5, z)], `${cor}30`, cor);
        ctx.lineWidth = 1;
    }

    // ---------- Ponteiro

    // Casa do piso sob um ponto da tela; se duas se sobrepõem, vale a da frente.
    casaEm(px, py) {
        const [mx, my] = this.paraMundo(px, py), s = this.sala;
        let achada = null;
        for (let y = 0; y < s.fundo; y++) for (let x = 0; x < s.largura; x++) {
            const h = s.base(x, y);
            if (h === null) continue;
            const [cx, cy] = noMundo(x, y, h);
            if (Math.abs(mx - cx) / 32 + Math.abs(my - cy) / 16 <= 1 && (!achada || x + y >= achada[0] + achada[1])) achada = [x, y];
        }
        return achada;
    }

    // Ponto da parede sob o cursor.
    paredeEm(px, py) {
        const [mx, my] = this.paraMundo(px, py);
        for (const { lado, x, y, porta } of [...this.paredes].reverse()) {
            const linha = lado === 'e' ? x : y, pos = lado === 'e' ? linha - .5 - mx / 32 : mx / 32 + linha - .5;
            if (Math.abs(pos - (lado === 'e' ? y : x)) > .5) continue;
            const alt = (linha - .5 + pos) * 16 - my, piso = this.sala.base(x, y) * 32;
            if (alt >= piso + (porta ? ALTURA_PORTA : 0) && alt <= this.altoParede()) return { lado, linha, pos, alt, dir: lado === 'e' ? 2 : 4 };
        }
        return null;
    }
    altoParede() { return Math.max(...this.sala.piso.flat().map(h => h ?? 0)) * 32 + PAREDE; }

    // O que está desenhado sob o ponto, com precisão de pixel.
    alvoEm(px, py) {
        const [mx, my] = this.paraMundo(px, py);
        for (let i = this.desenhados.length - 1; i >= 0; i--) {
            const p = this.desenhados[i], x = Math.floor(mx - p.x), y = Math.floor(my - p.y);
            if (p.fantasma || p.sombra || p.furado || x < 0 || y < 0 || x >= p.w || y >= p.h) continue;
            if (p.imagem.getContext('2d').getImageData(x, y, 1, 1).data[3] > 40) return p;
        }
        return null;
    }

    selecionar(m) { this.selecionado = m; this.eventos.selecao?.(m); }

    // ---------- Móveis

    // item novo ({ classe }) ou um que já está na sala.
    colocar(item, info, movel = null) {
        this.selecionar(null);
        this.colocando = { item: { classe: item.classe, estado: item.estado ?? 0 }, info, movel, dir: item.dir ?? null, alvo: null };
        this.#mirar();
    }
    cancelar() { this.colocando = null; }

    #mirar() {
        const g = this.colocando;
        if (!g || !this.mouse) return;
        if (g.info.parede) { const p = this.paredeEm(...this.mouse); g.alvo = p && { ...p, valido: true }; return; }
        const v = this.visual(g.item.classe), c = this.casaEm(...this.mouse);
        if (!c) { g.alvo = null; return; }
        const dir = v ? v.direcao(g.dir ?? 2) : g.dir ?? 0;
        const z = this.sala.encaixe(g.info, c[0], c[1], dir, g.movel, (x, y) => this.ocupada(x, y));
        g.alvo = { x: c[0], y: c[1], dir, z: z ?? this.sala.base(...c), valido: z !== null && !!v };
    }

    girar(m = null) {
        const g = this.colocando, v = this.visual((g?.item ?? m)?.classe);
        if (!v) return false;
        const prox = d => v.direcoes[(v.direcoes.indexOf(v.direcao(d)) + 1) % v.direcoes.length];
        const animar = (alvo, dir) => {
            if (v.direcoes.length > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches)
                this.#giros.set(alvo, { dir, inicio: this.tempo });
        };
        if (g) { animar(g, g.dir ?? 2); g.dir = prox(g.dir ?? 2); this.#mirar(); return true; }
        if (m.lado) return false;
        const dir = prox(m.dir), z = this.sala.encaixe(this.sala.info(m), m.x, m.y, dir, m, (x, y) => this.ocupada(x, y));
        if (z === null || this.temAlgoEmCima(m)) return false;
        animar(m, m.dir);
        Object.assign(m, { dir, z }); this.assentar();
        return true;
    }

    temAlgoEmCima(m) { return this.sala.emCima(m); }

    // Vai para o próximo estado ou, com outro passo, para o que estiver a essa distância.
    usar(m, passo = 1) {
        const v = this.visual(m.classe);
        if (!v || v.estados.length < 2) return false;
        if (this.sala.aberto(m) && this.sala.casas(this.sala.info(m), m.x, m.y, m.dir).some(c => this.ocupada(...c))) return false;
        m.estado = v.estados[(v.estados.indexOf(m.estado ?? 0) + passo + v.estados.length) % v.estados.length];
        m.desde = this.tempo;
        return true;
    }

    #entrada() {
        const el = this.canvas, dedos = new Map();
        const ponto = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
        el.addEventListener('pointerdown', e => {
            if (!this.sala) return;
            el.setPointerCapture(e.pointerId);
            dedos.set(e.pointerId, ponto(e));
            this.mouse = ponto(e); this.#mirar();
            this.arrasto = { inicio: ponto(e), camera: { ...this.camera }, moveu: dedos.size > 1, botao: e.button };
        });
        el.addEventListener('pointermove', e => {
            if (!this.sala) return;
            const p = ponto(e);
            if (dedos.size === 2 && dedos.has(e.pointerId)) {
                const dist = () => { const [a, b] = [...dedos.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; };
                const antes = dist(); dedos.set(e.pointerId, p);
                const [a, b] = [...dedos.values()];
                this.zoom(dist() / antes, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
                return;
            }
            this.mouse = p; this.#mirar();
            const a = this.arrasto;
            if (!a || !dedos.has(e.pointerId)) return;
            const dx = p[0] - a.inicio[0], dy = p[1] - a.inicio[1];
            if (Math.hypot(dx, dy) > 6) a.moveu = true;
            if (a.moveu) { this.camera.x = a.camera.x - dx / this.camera.zoom; this.camera.y = a.camera.y - dy / this.camera.zoom; }
        });
        const soltar = e => {
            dedos.delete(e.pointerId);
            const a = this.arrasto;
            if (dedos.size) return;
            this.arrasto = null;
            if (e.type === 'pointerup' && a && !a.moveu && a.botao === 0) this.#clique(...ponto(e), e.shiftKey);
        };
        el.addEventListener('pointerup', soltar);
        el.addEventListener('pointercancel', soltar);
        el.addEventListener('pointerleave', () => { this.mouse = null; });
        el.addEventListener('wheel', e => {
            e.preventDefault();
            if (this.sala) this.zoom(e.deltaY < 0 ? 1.25 : .8, ...ponto(e));
        }, { passive: false });
        el.addEventListener('dblclick', e => {
            const m = this.sala && !this.colocando && this.alvoEm(...ponto(e));
            if (m?.movel) this.eventos.usar?.(m.movel, m.tag);
        });
    }

    // Lugares do móvel, do mais perto ao mais longe do ponto da tela.
    #lugaresPerto(m, px, py) {
        const [mx, my] = this.paraMundo(px, py), { senta } = this.sala.info(m);
        // No assento vale quase só a posição lateral: o encosto e a frente pertencem ao mesmo lugar.
        const dist = ([x, y]) => { const q = noMundo(x, y, this.sala.apoio(x, y).z); return Math.hypot(q[0] - mx, (q[1] - my) * (senta ? .25 : 2)); };
        return this.sala.lugares(m).map(l => [Math.min(...l.map(dist)), l]).sort((a, b) => a[0] - b[0]).map(p => p[1]);
    }

    #clique(px, py, repetir) {
        const g = this.colocando;
        if (g) {
            if (g.alvo?.valido) { const { valido, ...lugar } = g.alvo; this.eventos.colocado?.(g, lugar, repetir); }
            return;
        }
        const p = this.alvoEm(px, py), m = p?.movel;
        if (this.eventos.marcarCasa) { const c = this.casaEm(px, py); if (c) this.eventos.marcarCasa(c); return; }
        if (m && this.marcados) { this.eventos.marcar?.(m); return; }
        this.selecionar(m ?? null);
        this.eventos.clicou?.({ mobi: m, avatar: p?.avatar, casa: !m && !p?.avatar ? this.casaEm(px, py) : null });
        if (p?.avatar) return;
        // Clicar em cadeira, cama ou tapete também leva o avatar até a casa mais próxima do clique.
        const casa = this.casaEm(px, py);
        if (m && !m.lado) {
            // Se o lugar clicado estiver ocupado ou sem acesso, tenta o seguinte.
            this.#lugaresPerto(m, px, py).some(l => this.eventos.andar?.(...l[0]));
            return;
        }
        if (casa && !m) this.eventos.andar?.(...casa);
    }
}
