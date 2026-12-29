export const camposWired = new Map([
    ['wf_trg_enter_room', 'entrada'],
    ['wf_trg_says_something', 'Frase exata'],
    ['wf_trg_periodically', 'segundos'],
    ['wf_trg_state_changed', 'alvos'],
    ['wf_trg_walks_on_furni', 'alvos'],
    ['wf_trg_walks_off_furni', 'alvos'],
    ['wf_cnd_trggrer_on_frn', 'alvos'],
    ['wf_cnd_not_trggrer_on', 'alvos'],
    ['wf_cnd_furnis_hv_avtrs', 'alvos'],
    ['wf_cnd_not_hv_avtrs', 'alvos'],
    ['wf_act_toggle_state', 'alvos'],
    ['wf_act_teleport_to', 'destino'],
    ['wf_act_show_message', 'Mensagem'],
]);

export function efeitosWired(moveis, evento, sobre) {
    const pilhas = new Map(), efeitos = [];
    for (const m of moveis) {
        if (!m.classe.startsWith('wf_')) continue;
        const chave = m.x + ',' + m.y;
        if (!pilhas.has(chave)) pilhas.set(chave, []);
        pilhas.get(chave).push(m);
    }
    const inclui = (m, alvo) => alvo?.idWired && m.wired?.ids?.includes(alvo.idWired);
    function ativou(m) {
        if (!m.wired) return false;
        switch (m.classe) {
            case 'wf_trg_enter_room': return evento.entrada;
            case 'wf_trg_says_something': return evento.fala && evento.fala.toLowerCase() === m.wired.texto?.toLowerCase();
            case 'wf_trg_periodically': return evento.repetir?.has(m);
            case 'wf_trg_state_changed': return inclui(m, evento.usado);
            case 'wf_trg_walks_on_furni': return inclui(m, evento.entrou);
            case 'wf_trg_walks_off_furni': return inclui(m, evento.saiu);
        }
    }
    function permite(m) {
        if (!m.classe.startsWith('wf_cnd_')) return true;
        const ids = m.wired?.ids;
        if (!ids?.length || !ids.every(id => moveis.some(a => a.idWired === id))) return false;
        switch (m.classe) {
            case 'wf_cnd_trggrer_on_frn': return inclui(m, sobre);
            case 'wf_cnd_furnis_hv_avtrs': return ids.every(id => id === sobre?.idWired);
            case 'wf_cnd_not_trggrer_on':
            case 'wf_cnd_not_hv_avtrs': return !inclui(m, sobre);
            default: return false;
        }
    }
    for (const pilha of pilhas.values()) {
        if (!pilha.some(ativou) || !pilha.every(permite)) continue;
        for (const m of pilha) {
            if (!m.wired || !m.classe.startsWith('wf_act_') || !camposWired.has(m.classe)) continue;
            efeitos.push({ classe: m.classe, rapido: m.wired.rapido, texto: m.wired.texto, alvos: moveis.filter(a => inclui(m, a)) });
        }
    }
    return efeitos;
}
