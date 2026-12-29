import { noMundo, PLACAS } from './motor/motor.js';
import { simples } from './motor/navegador.js';

const ROSTOS = [[/>:\(|😠/, 'agr'], [/:-?\(|😢/, 'sad'], [/:-?o\b|😮/i, 'srp'], [/:-?[)D]|😀|🙂/, 'sml']];
const ATALHOS = {
    'o/': 'Acenar', ':wave': 'Acenar', ':acenar': 'Acenar', ':sit': 'Sentar', ':sentar': 'Sentar',
    ':stand': 'Levantar', ':levantar': 'Levantar', ':idle': 'Dormir', ':dormir': 'Dormir', ':acordar': 'Acordar',
    ':kiss': 'Beijo', ':beijo': 'Beijo', ':laugh': 'Rir', ':rir': 'Rir', ':jump': 'Pular', ':pular': 'Pular',
    ':help': 'Ajuda', ':ajuda': 'Ajuda', '_b': 'Curtir', ':d': 'Rir',
};

export function comando(texto) {
    const t = simples(texto.trim());
    if (Object.hasOwn(ATALHOS, t)) return [ATALHOS[t]];
    const [nome, valor, sobra] = t.split(/\s+/);
    const placa = [':sign', ':placa'].includes(nome);
    if (!placa && ![':dance', ':dancar'].includes(nome)) return;
    if (!placa && !valor) return ['Dançar'];
    if (sobra || !/^\d+$/.test(valor) || +valor > (placa ? PLACAS.length - 1 : 4)) return ['Ajuda'];
    return [placa ? 'Placa' : 'Dançar', +valor];
}

export function ligarChat({ motor, eu, wired, novo, avisar, abrirPainel, agir }) {
    const $ = s => document.querySelector(s), campo = $('#fala input'), modo = $('#modo'), destino = $('#destino');
    const mensagens = $('#mensagens'), baloes = $('#baloes'), historicos = new WeakMap();
    let conexao, chave, id, historico;
    const mostrar = () => { mensagens.scrollTop = mensagens.scrollHeight; };

    function escolher(alvo) {
        if (![...destino.options].some(o => o.value === alvo)) return avisar('Esta pessoa já saiu da sala.');
        modo.value = 'sussurrar'; destino.hidden = false; destino.value = alvo; campo.focus();
    }
    modo.onchange = () => {
        destino.hidden = modo.value !== 'sussurrar';
        if (!destino.hidden && !destino.value) destino.focus(); else campo.focus();
    };
    destino.onchange = () => campo.focus();

    function balao({ modo, texto, nome, de, para }) {
        const meu = de === id, recado = modo === 'wired';
        const autor = recado ? 'WIRED' : para ? (meu ? `Você → ${para}` : `${nome} → você`) : nome;
        const titulo = `${autor}: `;
        const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        const quem = recado || meu ? novo('strong', {}, titulo) : novo('button', { title: `Sussurrar para ${nome}`, onclick: () => escolher(de) }, titulo);
        const linha = novo('p', { className: modo }, novo('time', {}, hora), quem, texto);
        const fim = mensagens.scrollTop + mensagens.clientHeight >= mensagens.scrollHeight - 8;
        historico.push(linha); mensagens.append(linha);
        if (historico.length > 100) historico.shift().remove();
        if (fim || meu) mostrar();

        const [wx, wy] = noMundo(eu.x, eu.y, eu.z);
        const [x, y] = meu || recado ? motor.paraTela(wx, wy - (eu.gesto || eu.dormindo ? 130 : 108)) : [motor.largura / 2, motor.altura * .35];
        const b = novo('div', { className: modo }, recado ? '' : novo('strong', {}, titulo), texto);
        baloes.append(b);
        const meia = b.offsetWidth / 2, alt = b.offsetHeight + 3;
        b.style.left = `${Math.max(meia + 4, Math.min(motor.largura - meia - 4, x))}px`;
        let topo = Math.max(alt, Math.min(motor.altura, y));
        b.style.top = `${topo}px`;
        for (let atual = b; atual.previousElementSibling; atual = atual.previousElementSibling) {
            const anterior = atual.previousElementSibling;
            topo = Math.min(parseFloat(anterior.style.top), topo - atual.offsetHeight - 3);
            anterior.style.top = `${topo}px`;
        }
        setTimeout(() => { b.style.opacity = 0; setTimeout(() => b.remove(), 400); }, 6000);
    }

    function lista(pessoas) {
        const anterior = destino.value, outros = pessoas.filter(p => p.id !== id);
        destino.replaceChildren(new Option(outros.length ? 'Para quem?' : 'Só você aqui', ''), ...outros.map(p => new Option(p.nome, p.id)));
        if (outros.some(p => p.id === anterior)) destino.value = anterior;
        $('#presenca').textContent = chave ? `${pessoas.length} no chat · Você é ${pessoas.find(p => p.id === id)?.nome}` : 'Conectando ao chat…';
    }

    function entrar(sala) {
        conexao?.close(); chave = null; lista([]);
        historico = historicos.get(sala) ?? [];
        historicos.set(sala, historico);
        mensagens.replaceChildren(...historico); mostrar(); baloes.replaceChildren();
        campo.value = ''; modo.value = 'falar'; destino.hidden = true;
        conexao = new EventSource('/chat?' + new URLSearchParams({ sala: sala.id, nome: eu.nome }));
        conexao.onmessage = e => {
            if (e.target !== conexao) return;
            const m = JSON.parse(e.data);
            if (m.chave) { chave = m.chave; id = m.id; }
            else if (m.pessoas) lista(m.pessoas);
            else balao(m);
        };
        conexao.onerror = () => { chave = null; lista([]); };
    }

    async function falar(tipo) {
        const texto = campo.value.trim();
        if (!texto) return;
        const acao = comando(texto);
        if (acao) {
            campo.value = '';
            if (acao[0] === 'Ajuda') { $('#comandos').open = true; return abrirPainel('historico'); }
            return agir(...acao);
        }
        const privado = tipo === 'sussurrar', para = privado ? destino.value : undefined;
        if (privado && !para) return avisar('Escolha alguém da sala para receber o sussurro.');
        if (!chave) return avisar('O chat está desconectado. Tente de novo em instantes.');
        campo.value = '';
        eu.dormindo = false;
        eu.fala = Math.min(4, .6 + texto.length * .06);
        const r = ROSTOS.find(([re]) => re.test(texto));
        if (r) { eu.rosto = r[1]; eu.rostoAte = motor.tempo + 4; }
        // Um sussurro não ativa caixas que possam revelar o texto aos demais.
        if (!privado && wired.disparar({ tipo: 'fala', fala: texto }).ocultar) return;
        const origem = conexao;
        const resposta = await fetch('/chat', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chave, modo: tipo, texto, para }),
        }).catch(() => null);
        if (resposta?.ok || origem !== conexao) return;
        if (!campo.value && (!privado || modo.value === tipo && destino.value === para)) campo.value = texto;
        avisar(resposta?.status === 429 ? 'Muitas mensagens. Aguarde 5 segundos.' : resposta?.status === 409 ? 'O destinatário saiu da sala.' : 'Não foi possível enviar. Tente novamente.');
    }
    $('#fala').onsubmit = e => { e.preventDefault(); falar(modo.value); };
    campo.onkeydown = e => {
        if (e.key === 'Enter' && e.shiftKey && !e.isComposing && modo.value === 'falar') { e.preventDefault(); falar('gritar'); }
    };
    return { entrar, balao, mostrar };
}
