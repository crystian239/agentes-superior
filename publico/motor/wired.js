// Peças que funcionam e o que a janela de cada uma pede. Todo efeito pede também o atraso.
export const camposWired = new Map([
    ['wf_trg_enter_room', 'quem'],
    ['wf_trg_says_something', 'fala'],
    ['wf_trg_periodically', 'tempo'],
    ['wf_trg_state_changed', 'mobis'],
    ['wf_trg_walks_on_furni', 'mobis'],
    ['wf_trg_walks_off_furni', 'mobis'],
    ['wf_cnd_trggrer_on_frn', 'mobis'],
    ['wf_cnd_not_trggrer_on', 'mobis'],
    ['wf_cnd_furnis_hv_avtrs', 'mobis'],
    ['wf_cnd_not_hv_avtrs', 'mobis'],
    ['wf_act_toggle_state', 'mobis'],
    ['wf_act_teleport_to', 'destino'],
    ['wf_act_show_message', 'mensagem'],
]);

export const ehWired = m => m.classe.startsWith('wf_');
// Efeitos que agem sobre alguém e gatilho que dispara sem ninguém: juntos não fazem nada, como no Habbo.
export const pedeHabbo = m => m.classe === 'wf_act_teleport_to' || m.classe === 'wf_act_show_message';
export const semHabbo = m => m.classe === 'wf_trg_periodically';

export const alvosDe = (m, moveis) => moveis.filter(a => a.idWired && m.wired?.ids?.includes(a.idWired));

// Gatilhos e efeitos que um evento aciona. "sob" são os mobis na casa do boneco e "nome" é o dele.
export function acionar(moveis, evento, sob, nome) {
    const habbo = !evento.repetir, igual = (a, b) => a.toLowerCase() === b.toLowerCase();
    const inclui = (m, alvo) => !!alvo && alvosDe(m, [alvo]).length > 0;
    function ativou(m) {
        const { quem, texto, exata } = m.wired ?? {};
        switch (m.classe) {
            case 'wf_trg_enter_room': return !!evento.entrada && (!quem || igual(quem, nome));
            case 'wf_trg_says_something': return !!evento.fala && !!texto && (exata ? igual(evento.fala, texto) : evento.fala.toLowerCase().includes(texto.toLowerCase()));
            case 'wf_trg_periodically': return !!evento.repetir?.has(m);
            case 'wf_trg_state_changed': return inclui(m, evento.usado);
            case 'wf_trg_walks_on_furni': return inclui(m, evento.entrou);
            case 'wf_trg_walks_off_furni': return inclui(m, evento.saiu);
        }
        return false;
    }
    function permite(m) {
        const alvos = alvosDe(m, moveis);
        switch (m.classe) {
            case 'wf_cnd_trggrer_on_frn': return habbo && alvos.some(a => sob.includes(a));
            case 'wf_cnd_not_trggrer_on': return habbo && !alvos.some(a => sob.includes(a));
            case 'wf_cnd_furnis_hv_avtrs': return alvos.every(a => sob.includes(a));
            case 'wf_cnd_not_hv_avtrs': return !alvos.some(a => sob.includes(a));
        }
        return !m.classe.startsWith('wf_cnd_');
    }
    const pilhas = Map.groupBy(moveis.filter(ehWired), m => `${m.x},${m.y}`), saida = { gatilhos: [], efeitos: [] };
    for (const pilha of pilhas.values()) {
        const gatilhos = pilha.filter(ativou);
        if (!gatilhos.length) continue;
        saida.gatilhos.push(...gatilhos);
        if (pilha.every(permite)) saida.efeitos.push(...pilha.filter(m => m.wired && m.classe.startsWith('wf_act_') && camposWired.has(m.classe) && (habbo || !pedeHabbo(m))));
    }
    return saida;
}
