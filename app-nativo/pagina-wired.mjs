// O mínimo de página para regras/wired.js e regras/wired-tela.js rodarem sem navegador.
// As janelas viram árvores que o app desenha; o canvas e o som viram listas de comandos.

let ultimoNo = 0;
export class No {
    constructor(tag) { Object.assign(this, { i: ++ultimoNo, tag, filhos: [], hidden: false, style: {}, className: '' }); }
    append(...l) {
        for (const f of l) {
            if (f === '' || f == null) continue;
            const n = f instanceof No ? f : Object.assign(new No('#'), { textContent: String(f) });
            n.pai = this; this.filhos.push(n);
        }
    }
    replaceChildren(...l) { this.filhos = []; this.append(...l); }
    get firstChild() { return this.filhos[0]; }
    get value() { return this.tag === 'select' ? String((this.filhos.find(o => o.selected) ?? this.filhos[0])?.value ?? '') : this.valor ?? ''; }
    set value(v) {
        if (this.tag === 'select') for (const o of this.filhos) o.selected = o.value === String(v);
        else this.valor = v == null ? '' : String(v);
    }
    get classList() { return { toggle: (c, sim) => { this.className = [...this.className.split(' ').filter(x => x && x !== c), ...(sim ? [c] : [])].join(' '); } }; }
    setAttribute(nome, v) { if (nome === 'aria-pressed') this.ariaPressed = !!v; }
    // Só ".classe alvo", como pedem as abas dos jogos.
    querySelectorAll(s) { const [dentro, alvo] = s.split(' '); return [...this.querySelector(dentro)?.todos() ?? []].filter(n => n.tag === alvo); }
    focus() {}
    addEventListener() {}
    getBoundingClientRect() { return { left: 0, top: 0, width: 1, height: 1 }; }
    getContext() { return this.pincel ??= new Pincel(this); }
    *todos() { yield this; for (const f of this.filhos) yield* f.todos(); }
    querySelector(s) { const alvo = s.split(' ').at(-1); return [...this.todos()].find(n => alvo[0] === '.' ? n.className.split(' ').includes(alvo.slice(1)) : n.tag === alvo) ?? null; }
}
export const novo = (tag, props = {}, ...filhos) => { const e = Object.assign(new No(tag), props); e.append(...filhos); return e; };

const fechar = () => novo('button', { className: 'fechar', type: 'button', textContent: '×', ariaLabel: 'Fechar' });
export const paineis = {
    wired: novo('section', { hidden: true }, novo('header', {}, novo('h2', { textContent: 'Mobis Wired' }), fechar()), novo('form')),
    'wired-boss': novo('div', { hidden: true }), 'wired-placar': novo('aside', { hidden: true }),
    'wired-pular-cena': novo('button', { hidden: true, type: 'button', textContent: 'Pular cena' }), 'wired-fala-cine': novo('div', { hidden: true }),
    jogos: novo('section', { hidden: true }, novo('header', {}, novo('h2', { textContent: 'Jogos e progressão' }), fechar()),
        novo('nav', { className: 'abas' }, ...[['partidas', 'Partidas'], ['eventos', 'Eventos'], ['conquistas', 'Conquistas'], ['missoes', 'Missões'], ['emblemas', 'Emblemas']]
            .map(([aba, textContent]) => novo('button', { type: 'button', dataset: { aba }, textContent }))),
        novo('div', { className: 'jogos-corpo' })),
    'wired-ui': novo('section', { hidden: true }, novo('header', {}, novo('h2'), fechar()), novo('div', { className: 'corpo' })),
};

const PROPS = ['type', 'name', 'checked', 'className', 'placeholder', 'maxLength', 'min', 'max', 'step', 'ariaLabel', 'disabled', 'rows', 'classe', 'hidden', 'title', 'ariaPressed'];
export function arvore(n) {
    if (n.tag === '#') return { i: n.i, t: '#', x: n.textContent };
    const r = { i: n.i, t: n.tag };
    if (n.textContent != null) r.x = String(n.textContent);
    if (['input', 'select', 'textarea', 'option'].includes(n.tag)) r.v = n.value;
    if (typeof n.style === 'string') r.style = n.style;
    for (const p of PROPS) if (n[p]) r[p] = n[p];
    for (const p of ['min', 'max', 'step']) if (n[p] != null) r[p] = n[p];
    if (n.filhos.length) r.f = n.filhos.map(arvore);
    return r;
}

// O navegador confere os campos antes de enviar o formulário; aqui quem confere somos nós.
export function erroNoFormulario(form) {
    for (const e of form.todos()) {
        if (e.tag !== 'input' || e.hidden) continue;
        const nome = (e.ariaLabel ?? e.pai?.filhos.find(f => f.tag === 'legend')?.textContent ?? 'Campo').replace(/:$/, ''), v = e.value.trim();
        if (e.required && v === '') return `${e.ariaLabel ?? e.placeholder ?? nome}: preencha este campo.`;
        if (e.type === 'color' && !/^#[0-9a-f]{6}$/i.test(v)) return `${nome}: use uma cor como #ffaa00.`;
        if (e.type === 'datetime-local' && v && !(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v) && !Number.isNaN(Date.parse(v)))) return `${nome}: data ou hora inválida.`;
        if (e.type !== 'number' || v === '' && !e.required) continue;
        const n = Number(v), passo = Number(e.step ?? 1), base = Number(e.min ?? 0);
        if (v === '' || !Number.isFinite(n) || n < (e.min ?? -Infinity) || n > (e.max ?? Infinity)) return `${nome}: use um número${e.min != null && e.max != null ? ` de ${e.min} a ${e.max}` : e.min != null ? ` a partir de ${e.min}` : ''}.`;
        if (passo > 0 && Math.abs((n - base) / passo - Math.round((n - base) / passo)) > 1e-6) return passo === 1 ? `${nome}: use um número inteiro.` : `${nome}: use passos de ${passo}.`;
    }
    return null;
}

// ---------- Canvas: só anota o que foi pedido, já na posição da tela

export const letras = [];   // largura de cada caractere de Verdana negrito 1px, medida pelo app
const cor1 = c => typeof c === 'string' ? c : { g: c.g, p: c.p, s: c.s };
export class Pincel {
    constructor(canvas) { this.canvas = canvas; this.limpar(); }
    limpar() { Object.assign(this, { c: [], fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1, font: '10px Verdana', textAlign: 'start', textBaseline: 'alphabetic', m: [1, 1, 0, 0], pilha: [], caminho: [] }); }
    save() { const { fillStyle, strokeStyle, lineWidth, globalAlpha, font, textAlign, textBaseline, m } = this; this.pilha.push({ fillStyle, strokeStyle, lineWidth, globalAlpha, font, textAlign, textBaseline, m }); }
    restore() { Object.assign(this, this.pilha.pop()); }
    translate(x, y) { const [a, b, tx, ty] = this.m; this.m = [a, b, tx + x * a, ty + y * b]; }
    scale(x, y) { const [a, b, tx, ty] = this.m; this.m = [a * x, b * y, tx, ty]; }
    ponto(x, y) { const [a, b, tx, ty] = this.m; return [+(x * a + tx).toFixed(2), +(y * b + ty).toFixed(2)]; }
    ret(x, y, w, h) { const [a, b] = this.ponto(x, y), [c, d] = this.ponto(x + w, y + h); return [Math.min(a, c), Math.min(b, d), Math.abs(c - a), Math.abs(d - b)]; }
    get grossura() { return this.lineWidth * Math.abs(this.m[0]); }
    clearRect() { this.c = []; }
    fillRect(...r) { this.c.push(['r', ...this.ret(...r), this.tinta(this.fillStyle), this.globalAlpha]); }
    strokeRect(...r) { this.c.push(['b', ...this.ret(...r), this.tinta(this.strokeStyle), this.globalAlpha, this.grossura]); }
    tinta(c) {
        if (typeof c === 'string') return c;
        const k = Math.abs(this.m[0]), p = c.g === 'l' ? [...this.ponto(c.p[0], c.p[1]), ...this.ponto(c.p[2], c.p[3])] : [...this.ponto(c.p[0], c.p[1]), c.p[2] * k, c.p[5] * k];
        return { ...cor1(c), p };
    }
    texto(tipo, t, x, y, c) { this.c.push([tipo, String(t), ...this.ponto(x, y), parseFloat(this.font.match(/([\d.]+)px/)[1]) * Math.abs(this.m[0]), this.textAlign, this.textBaseline, this.tinta(c), this.globalAlpha, this.grossura]); }
    fillText(t, x, y) { this.texto('t', t, x, y, this.fillStyle); }
    strokeText(t, x, y) { this.texto('T', t, x, y, this.strokeStyle); }
    measureText(t) { const px = parseFloat(this.font.match(/([\d.]+)px/)[1]); return { width: [...String(t)].reduce((s, l) => s + (letras[l.charCodeAt(0)] ?? .7), 0) * px }; }
    beginPath() { this.caminho = []; }
    moveTo(x, y) { this.caminho.push(['M', ...this.ponto(x, y)]); }
    lineTo(x, y) { this.caminho.push([this.caminho.length ? 'L' : 'M', ...this.ponto(x, y)]); }
    closePath() { this.caminho.push(['Z']); }
    ellipse(x, y, rx, ry, _giro, de, ate) { this.caminho.push(['A', ...this.ponto(x, y), rx * Math.abs(this.m[0]), ry * Math.abs(this.m[1]), de, ate]); }
    arc(x, y, r, de, ate) { this.ellipse(x, y, r, r, 0, de, ate); }
    fill() { this.c.push(['p', this.caminho, this.tinta(this.fillStyle), null, this.globalAlpha, 0]); }
    stroke() { this.c.push(['p', this.caminho, null, this.tinta(this.strokeStyle), this.globalAlpha, this.grossura]); }
    #degrade(g, p) { const s = []; return { g, p, s, addColorStop: (o, c) => { s.push([o, c]); } }; }
    createLinearGradient(...p) { return this.#degrade('l', p); }
    createRadialGradient(...p) { return this.#degrade('r', p); }
    // Só a escuridão do cinema desenha outro canvas: um véu com furos redondos.
    drawImage(canvas) {
        const [veu, ...furos] = canvas.getContext().c;
        this.c.push(['e', parseFloat(veu[5].split(',')[3]), furos.filter(f => f[2]?.g === 'r').map(f => [f[2].p[0], f[2].p[1], f[2].p[3]])]);
    }
}

// ---------- Som: as notas do sintetizador, para o app tocar

export const notas = [];
class AudioFalso {
    currentTime = 0; state = 'running'; destination = null;
    createOscillator() {
        const nota = { tipo: 'sine' }, vol = () => nota.ganho?.vol ?? 0;
        return {
            set type(t) { nota.tipo = t; },
            frequency: { setValueAtTime: f => { nota.de = nota.ate = f; }, exponentialRampToValueAtTime: f => { nota.ate = f; } },
            connect: g => { nota.ganho = g; }, start: t => { nota.inicio = t; }, stop: t => { notas.push({ tipo: nota.tipo, de: nota.de, ate: nota.ate, inicio: nota.inicio, dura: +(t - .02 - nota.inicio).toFixed(3), vol: vol() }); },
        };
    }
    createGain() { const g = { vol: 0, gain: { setValueAtTime: v => { g.vol = v; }, exponentialRampToValueAtTime() {} }, connect() {} }; return g; }
}

export function abrirPagina(reduzir) {
    Object.assign(globalThis, {
        window: { AudioContext: AudioFalso },
        document: { querySelector: s => paineis[s.slice(1)], createElement: tag => new No(tag) },
        Option: function Option(textContent, value, _padrao, selected) { return novo('option', { textContent, value, selected }); },
        matchMedia: () => ({ matches: reduzir }), ResizeObserver: class { observe() {} }, requestAnimationFrame() {}, devicePixelRatio: 1,
    });
    // A sessão da pessoa fica no app: nada aqui a guarda ou a lê.
    for (const nome of ['localStorage', 'sessionStorage']) Object.defineProperty(globalThis, nome, { value: undefined, configurable: true });
}
