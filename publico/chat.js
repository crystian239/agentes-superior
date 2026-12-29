import { pedir } from './conta-ui.js';
import { noMundo, PLACAS } from './motor/motor.js';
import { simples } from './motor/navegador.js';
import { CHAT_PADRAO, abafarFala, alcanceFala, estaBloqueado, estaSilenciado, extrairCorHc } from './motor/social.js';
import { hcAtivo } from './motor/economia.js';

const ROSTOS = [[/>:\(|😠/, 'agr'], [/:-?\(|😢/, 'sad'], [/:-?o\b|😮/i, 'srp'], [/:-?[)D]|😀|🙂/, 'sml']];
const ATALHOS = {
    'o/': 'Acenar', ':wave': 'Acenar', ':acenar': 'Acenar', ':sit': 'Sentar', ':sentar': 'Sentar',
    ':stand': 'Levantar', ':levantar': 'Levantar', ':idle': 'Dormir', ':dormir': 'Dormir', ':acordar': 'Acordar',
    ':kiss': 'Beijo', ':beijo': 'Beijo', ':laugh': 'Rir', ':rir': 'Rir', ':jump': 'Pular', ':pular': 'Pular',
    ':help': 'Ajuda', ':ajuda': 'Ajuda', '_b': 'Curtir', ':d': 'Rir',
    ':pickall': 'Recolher tudo', ':recolher': 'Recolher tudo', ':recolhertudo': 'Recolher tudo',
    ':floor': 'Planta', ':planta': 'Planta',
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

export function ligarChat({ motor, eu, estado, wired, novo, avisar, abrirPainel, agir, recolherTudo, getSalaAtual, getToken, onPessoas, onAvatar, onSalaEvento, onWiredSync, onTroca, onCampainha, onInteracao, onDm, onAmizade, onModeracao, onPresente, onFalaLocal }) {
    const $ = s => document.querySelector(s), campo = $('#fala input'), modo = $('#modo'), destino = $('#destino');
    const mensagens = $('#mensagens'), baloes = $('#baloes'), historicos = new WeakMap();
    let conexao, chave, id, historico;
    const mostrar = () => { mensagens.scrollTop = mensagens.scrollHeight; };
    const cfgChat = () => ({ ...CHAT_PADRAO, ...(getSalaAtual?.()?.chatCfg ?? {}) });

    function escolher(alvo) {
        if (![...destino.options].some(o => o.value === alvo)) return avisar('Esta pessoa já saiu da sala.');
        modo.value = 'sussurrar'; destino.hidden = false; destino.value = alvo; campo.focus();
    }
    modo.onchange = () => {
        destino.hidden = modo.value !== 'sussurrar';
        if (!destino.hidden && !destino.value) destino.focus(); else campo.focus();
    };
    destino.onchange = () => campo.focus();

    function balao({ modo, texto, nome, de, para, x: mx, y: my }) {
        const meu = de === id, recado = modo === 'wired';
        if (!recado && !meu && nome && estaBloqueado(estado?.bloqueados, nome)) return;
        const cfg = cfgChat();
        const alc = !recado && !meu && mx != null && my != null ? alcanceFala(modo, [mx, my], eu.casa, cfg.alcance) : { visivel: true, distante: false };
        if (!alc.visivel) return;
        const corInfo = !recado ? extrairCorHc(texto, meu ? hcAtivo(estado) : true) : { texto, cor: null };
        const exibido = alc.distante ? abafarFala(corInfo.texto) : corInfo.texto;
        const autor = recado ? 'WIRED' : para ? (meu ? `Você → ${para}` : `${nome} → você`) : nome;
        const titulo = `${autor}: `;
        const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        const quem = recado || meu ? novo('strong', {}, titulo) : novo('button', { title: `Sussurrar para ${nome}`, onclick: () => escolher(de) }, titulo);
        const linha = novo('p', { className: `${modo}${alc.distante ? ' distante' : ''}` }, novo('time', {}, hora), quem, exibido);
        if (corInfo.cor) linha.style.color = corInfo.cor;
        const fim = mensagens.scrollTop + mensagens.clientHeight >= mensagens.scrollHeight - 8;
        historico.push(linha); mensagens.append(linha);
        if (historico.length > 100) historico.shift().remove();
        if (fim || meu) mostrar();

        const falante = meu ? eu : motor.avatares.find(a => a.idSessao === de);
        const [wx, wy] = falante ? noMundo(falante.x, falante.y, falante.z) : [0, 0];
        const [x, y] = falante || recado ? motor.paraTela(wx, wy - ((falante?.gesto || falante?.dormindo) ? 130 : 108)) : [motor.largura / 2, motor.altura * .35];
        const largCls = cfg.largura === 'estreita' ? ' balao-estreito' : cfg.largura === 'larga' ? ' balao-largo' : '';
        const b = novo('div', { className: `${modo}${alc.distante ? ' distante' : ''}${largCls}` }, recado ? '' : novo('strong', {}, titulo), exibido);
        if (corInfo.cor) b.style.color = corInfo.cor;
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
        setTimeout(() => { b.style.opacity = 0; setTimeout(() => b.remove(), 400); }, (cfg.velocidade || 6) * 1000);
    }

    function lista(pessoas) {
        const anterior = destino.value, outros = pessoas.filter(p => p.id !== id);
        destino.replaceChildren(new Option(outros.length ? 'Para quem?' : 'Só você aqui', ''), ...outros.map(p => new Option(p.nome, p.id)));
        if (outros.some(p => p.id === anterior)) destino.value = anterior;
        $('#presenca').textContent = chave ? `${pessoas.length} no chat · Você é ${pessoas.find(p => p.id === id)?.nome}` : 'Conectando ao chat…';
        onPessoas?.(pessoas, id);
    }

    function entrar(sala) {
        conexao?.close(); chave = null; lista([]);
        historico = historicos.get(sala) ?? [];
        historicos.set(sala, historico);
        mensagens.replaceChildren(...historico); mostrar(); baloes.replaceChildren();
        campo.value = ''; modo.value = 'falar'; destino.hidden = true;
        const params = { sala: sala.id, figura: eu.figura, lema: eu.lema || '', x: String(eu.casa[0]), y: String(eu.casa[1]), dir: String(eu.dir) };
        const tk = getToken?.();
        if (tk) params.token = tk;
        conexao = new EventSource('/chat?' + new URLSearchParams(params));
        conexao.onmessage = e => {
            if (e.target !== conexao) return;
            const m = JSON.parse(e.data);
            if (m.chave) { chave = m.chave; id = m.id; }
            else if (m.pessoas) lista(m.pessoas);
            else if (m.avatar) onAvatar?.(m.avatar);
            else if (m.salaEvento) onSalaEvento?.(m.salaEvento);
            else if (m.wiredSync) onWiredSync?.(m.wiredSync);
            else if (m.troca) onTroca?.(m.troca);
            else if (m.campainha) onCampainha?.(m.campainha);
            else if (m.interacao) onInteracao?.(m.interacao);
            else if (m.dm) onDm?.(m.dm);
            else if (m.amizade) onAmizade?.(m.amizade);
            else if (m.moderacao) onModeracao?.(m.moderacao);
            else if (m.presente) onPresente?.(m.presente);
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
            if (acao[0] === 'Ajuda') return abrirPainel('ajuda');
            if (acao[0] === 'Recolher tudo') return recolherTudo();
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
        if (estaSilenciado(getSalaAtual?.()?.moderacao, eu.nome)) return avisar('Você está silenciado nesta sala.');
        if (!privado && wired.disparar({ tipo: 'fala', fala: texto }).ocultar) return;
        onFalaLocal?.(texto);
        const origem = conexao;
        const resposta = await pedir('/chat', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chave, modo: tipo, texto, para, x: eu.casa[0], y: eu.casa[1] }),
        }).catch(() => null);
        if (resposta?.ok || origem !== conexao) return;
        if (!campo.value && (!privado || modo.value === tipo && destino.value === para)) campo.value = texto;
        avisar(resposta?.status === 403 ? 'Você está silenciado nesta sala.' : resposta?.status === 429 ? 'Muitas mensagens. Aguarde alguns segundos.' : resposta?.status === 409 ? 'O destinatário saiu da sala.' : 'Não foi possível enviar. Tente novamente.');
    }
    $('#fala').onsubmit = e => { e.preventDefault(); falar(modo.value); };
    campo.onkeydown = e => {
        if (e.key === 'Enter' && e.shiftKey && !e.isComposing && modo.value === 'falar') { e.preventDefault(); falar('gritar'); }
    };
    async function enviarInteracao(tipo, para, item) {
        if (!chave) return false;
        const r = await pedir('/interacao', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chave, tipo, para, item }),
        }).catch(() => null);
        return !!r?.ok;
    }
    const ultimasFalas = (n = 5) => (historico ?? []).slice(-n).map(p => p.textContent);
    return { entrar, balao, mostrar, escolher, enviarInteracao, ultimasFalas, get chave() { return chave; }, get id() { return id; } };
}
