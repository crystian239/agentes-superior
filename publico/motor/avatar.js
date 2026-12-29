import { Bundle, tela } from './nitro.js';

const CABECA = ['hd', 'fc', 'ey', 'hr', 'hrb', 'fa', 'ea', 'ha', 'he'];
const TRONCO = ['bd', 'sh', 'lg', 'ch', 'cp', 'wa', 'ca', 'cc'];
const ESQ = ['lh', 'ls', 'lc'], DIR = ['rh', 'rs', 'rc'];
const TROCA = { lh: 'rh', ls: 'rs', lc: 'rc', rh: 'lh', rs: 'ls', rc: 'lc' };
// Do fundo para a frente, em cada direção que existe desenhada; 4, 5 e 6 são o espelho de 2, 1 e 0.
const ORDEM = {
    0: [...ESQ, ...TRONCO, ...CABECA, ...DIR],
    1: [...ESQ, ...TRONCO, ...CABECA, ...DIR],
    2: [...ESQ, ...TRONCO, ...CABECA, ...DIR],
    3: [...TRONCO, 'hd', 'lh', 'ls', 'rh', 'rs', 'fc', 'ey', 'hr', 'hrb', 'lc', 'rc', 'fa', 'ea', 'ha', 'he'],
    7: [...ESQ, ...DIR, ...TRONCO, ...CABECA],
};
const REGIAO = Object.fromEntries([['head', CABECA], ['torso', TRONCO], ['leftarm', ESQ], ['rightarm', DIR]].flatMap(([r, l]) => l.map(t => [t, r])));
const ACAO = { Default: 'std', Move: 'wlk', CarryItem: 'crr', UseItem: 'drk', Wave: 'wav', Sit: 'sit' };
const DEITADO = { std: 'lay', spk: 'lsp', sml: 'lsm', agr: 'lag', srp: 'lsr', sad: 'lsa', eyb: 'ley' };
const ESPELHO = 64;
export const TELA = { w: 160, h: 176, x: 48, y: 136 };   // origem do corpo dentro da imagem composta

export class Figurino {
    #libs = new Map(); #prontas = new Map(); #partes = new Map();
    constructor(figura) { this.dados = figura; }

    analisar(texto) {
        return texto.split('.').map(p => p.split('-')).filter(p => this.dados.tipos[p[0]] && p[1])
            .map(([tipo, id, ...cores]) => ({ tipo, id: +id, cores: cores.map(Number) }));
    }

    conjunto(tipo, id) { return this.dados.tipos[tipo]?.conjuntos.find(c => c.id === id); }

    // Partes visíveis da figura, já com biblioteca e cor resolvidas.
    partes(figura) {
        if (this.#partes.has(figura)) return this.#partes.get(figura);
        const saida = {}, some = new Set();
        for (const { tipo, id, cores } of this.analisar(figura)) {
            const c = this.conjunto(tipo, id);
            if (!c) continue;
            c.esconde.forEach(t => some.add(t));
            const paleta = this.dados.cores[this.dados.tipos[tipo].paleta];
            for (const p of c.partes) {
                const cor = p.cor && p.tipo !== 'ey' ? paleta.find(k => k.id === (cores[p.cor - 1] ?? cores[0])) ?? paleta[0] : null;
                const lib = this.dados.partes[`${p.tipo}:${p.id}`];
                if (lib) (saida[p.tipo] ??= []).push({ id: p.id, lib, cor: cor && parseInt(cor.hex, 16) });
            }
        }
        some.forEach(t => delete saida[t]);
        this.#partes.set(figura, saida);
        return saida;
    }

    #lib(nome) {
        if (!this.#libs.has(nome)) {
            const vaga = { bundle: null, pronta: false };
            // Uma peça que não existe na origem some do avatar, sem derrubar o resto.
            vaga.espera = Bundle.baixar(`/assets/roupas/${encodeURIComponent(nome)}.nitro`).then(b => { vaga.bundle = b; }, e => console.warn(e.message)).then(() => { vaga.pronta = true; });
            this.#libs.set(nome, vaga);
        }
        return this.#libs.get(nome);
    }

    async carregar(figura) {
        await Promise.all(Object.values(this.partes(figura)).flat().map(p => this.#lib(p.lib).espera));
    }

    #sprite(parte, tipo, acoes, dir, quadro) {
        const b = this.#lib(parte.lib).bundle;
        for (const a of acoes) for (const q of quadro ? [quadro, 0] : [0]) {
            const s = b?.sprite(`h_${a}_${tipo}_${parte.id}_${dir}_${q}`, parte.cor);
            if (s) return s;
        }
    }

    // pose: { base: std|wlk|sit|lay, quadro, cabeca, aceno, rosto, fala, pisca, danca }
    compor(figura, dir, pose) {
        const chave = JSON.stringify([figura, dir, pose]);
        if (this.#prontas.has(chave)) return this.#prontas.get(chave);
        const partes = this.partes(figura);
        if (Object.values(partes).flat().some(p => !this.#lib(p.lib).pronta)) return null;
        const c = tela(TELA.w, TELA.h), ctx = c.getContext('2d', { willReadFrequently: true });
        const deitado = pose.base === 'lay';

        const espelhoCorpo = dir >= 4 && dir <= 6;
        for (const t of ORDEM[espelhoCorpo ? 6 - dir : dir]) {
            const tipo = espelhoCorpo ? TROCA[t] ?? t : t, regiao = REGIAO[t], passo = pose.danca?.[REGIAO[tipo]];
            const d = ((regiao === 'head' ? pose.cabeca ?? dir : dir) + (passo?.dd ?? 0) + 8) % 8;
            const espelho = d >= 4 && d <= 6, dBase = espelho ? 6 - d : d;
            let acao = passo ? ACAO[passo.acao] ?? 'std' : regiao === 'head' ? 'std' : pose.base, quadro = passo ? passo.quadro : pose.quadro ?? 0;
            if (t === 'ey' && pose.pisca) acao = 'eyb';
            else if (pose.rosto && (t === 'fc' || t === 'ey')) acao = pose.rosto;
            else if (pose.fala && regiao === 'head') { acao = 'spk'; quadro = pose.fala - 1; }
            const acoes = deitado ? [DEITADO[acao] ?? 'lay', 'lay'] : [acao, 'std'];
            const nativo = pose.aceno && !deitado && ESQ.includes(tipo);
            for (const p of partes[tipo] ?? []) {
                // Aceno tem desenho próprio nas 8 direções; o resto é espelhado.
                let s = nativo ? this.#sprite(p, tipo, ['wav'], d, pose.aceno - 1) : null, virar = false;
                if (!s) {
                    // Em pé, a sequência de quadros de caminhada não vale para a peça parada.
                    s = this.#sprite(p, espelho ? TROCA[tipo] ?? tipo : tipo, acoes, dBase, quadro);
                    virar = espelho;
                }
                if (!s) continue;
                const y = TELA.y + s.y + (passo?.dy ?? 0), dx = passo?.dx ?? 0;
                if (virar) {
                    ctx.save(); ctx.translate(TELA.x + ESPELHO - s.x + dx, y); ctx.scale(-1, 1);
                    ctx.drawImage(s.imagem, 0, 0); ctx.restore();
                } else ctx.drawImage(s.imagem, TELA.x + s.x + dx, y);
            }
        }
        if (this.#prontas.size > 1500) this.#prontas.clear();
        this.#prontas.set(chave, c);
        return c;
    }
}
