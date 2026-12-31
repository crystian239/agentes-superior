// Cidade única do joguinho (pedido do dono, 28/12/2026): a cidade é
// uma só para dono, funcionários, convidados e visitantes. Quem tem
// permissão cria cômodo e coloca na cidade, escolhendo público
// (qualquer pessoa da cidade entra) ou privado (só quem o criador
// convidou ou quem tiver a senha do quarto; o dono sempre entra).
// O registro da cidade mora no Supabase do dono (bucket equipe,
// cidade/comodos.json): todo aparelho lê a mesma cidade e quem cria
// publica o cômodo dele. A senha nunca vai no registro: só o resumo
// (hash) dela, e o cadeado aparece sem mostrar senha nenhuma.

export function textoLimpo(v, max) {
    return String(v == null ? '' : v).replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, max || 80);
}
export function idCidadeValido(id) {
    return /^[a-z0-9][a-z0-9_-]{2,63}$/i.test(String(id || ''));
}
// Um cômodo da cidade, saneado. Devolve null se não presta.
export function sanearComodoCidade(c) {
    if (!c || !idCidadeValido(c.id)) return null;
    const nome = textoLimpo(c.nome, 40);
    if (!nome) return null;
    const w = Math.max(5, Math.min(32, Math.round(Number(c.w) || 10)));
    const h = Math.max(5, Math.min(32, Math.round(Number(c.h) || 8)));
    const convidados = (Array.isArray(c.convidados) ? c.convidados : [])
        .slice(0, 50).map(g => ({
            id: textoLimpo(g && g.id, 80), nome: textoLimpo(g && g.nome, 40),
        })).filter(g => g.id || g.nome);
    const camadaBruta = c.camada && typeof c.camada === 'object' ? c.camada : {};
    const lista = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
    const camada = {
        add: lista(camadaBruta.add, 400).filter(f => f && /^[a-z0-9_]+$/i.test(String(f.nome || '')))
            .map(f => ({ uid: textoLimpo(f.uid, 60) || ('c' + Math.random().toString(36).slice(2, 9)),
                nome: String(f.nome), x: Math.round(Number(f.x) || 0), y: Math.round(Number(f.y) || 0),
                dir: Math.round(Number(f.dir) || 0) % 8, z: Number(f.z) || 0,
                estado: Math.round(Number(f.estado) || 0) })),
        fora: lista(camadaBruta.fora, 400).map(v => textoLimpo(v, 60)).filter(Boolean),
        pos: (camadaBruta.pos && typeof camadaBruta.pos === 'object') ? camadaBruta.pos : {},
        parede: lista(camadaBruta.parede, 200),
        paredeFora: lista(camadaBruta.paredeFora, 200).map(v => textoLimpo(v, 60)).filter(Boolean),
        paredePos: (camadaBruta.paredePos && typeof camadaBruta.paredePos === 'object') ? camadaBruta.paredePos : {},
    };
    return {
        id: String(c.id), nome, w, h,
        piso: /^[0-9]{1,6}$/.test(String(c.piso || '')) ? String(c.piso) : '111',
        parede: /^[0-9]{1,6}$/.test(String(c.parede || '')) ? String(c.parede) : '201',
        criadorId: textoLimpo(c.criadorId, 80) || 'dono',
        criadorNome: textoLimpo(c.criadorNome, 40) || 'Dono',
        publico: c.publico !== false && c.publico !== 'privado' ? !!c.publico : false,
        senhaHash: /^[a-f0-9]{16,128}$/i.test(String(c.senhaHash || '')) ? String(c.senhaHash).toLowerCase() : '',
        convidados,
        descricao: textoLimpo(c.descricao, 160),
        categoria: textoLimpo(c.categoria, 40) || 'Cidade',
        credito: textoLimpo(c.credito, 160),
        lotacao: Math.max(1, Math.min(100, Math.round(Number(c.lotacao) || 25))),
        atualizado: Math.max(0, Math.round(Number(c.atualizado) || 0)),
        camada,
    };
}
// Base da cidade: edições dos cômodos que já existiam (escritório,
// cinema, quartos...) feitas pelo dono ou pelas IAs. Só quem tem a
// permissão de editar a cidade publica a base; todo aparelho aplica.
export function sanearBaseCidade(b) {
    const bruto = b && typeof b === 'object' ? b : {};
    const mapa = (v) => {
        const out = {};
        if (v && typeof v === 'object') Object.keys(v).slice(0, 120).forEach(k => {
            if (idCidadeValido(k) && v[k] && typeof v[k] === 'object')
                out[k] = JSON.parse(JSON.stringify(v[k]));
        });
        return out;
    };
    return {
        atualizado: Math.max(0, Math.round(Number(bruto.atualizado) || 0)),
        editorId: textoLimpo(bruto.editorId, 80),
        salas: mapa(bruto.salas),
        configSalas: mapa(bruto.configSalas),
    };
}
export function sanearPermissoesCidade(v) {
    const out = {};
    if (v && typeof v === 'object') Object.keys(v).slice(0, 50).forEach(k => {
        const id = textoLimpo(k, 80);
        if (id) out[id] = !!v[k];
    });
    return out;
}
export function sanearRegistroCidade(r) {
    const comodos = (r && Array.isArray(r.comodos) ? r.comodos : [])
        .map(sanearComodoCidade).filter(Boolean).slice(0, 200);
    const lapides = (r && Array.isArray(r.lapides) ? r.lapides : [])
        .filter(l => l && idCidadeValido(l.id))
        .map(l => ({ id: String(l.id), em: Math.max(0, Math.round(Number(l.em) || 0)) }))
        .slice(0, 200);
    return { versao: 2, atualizado: Math.max(0, Math.round(Number(r && r.atualizado) || 0)),
        comodos, lapides,
        base: sanearBaseCidade(r && r.base),
        permissoes: sanearPermissoesCidade(r && r.permissoes) };
}
// Quem sou eu na cidade: dono sempre pode tudo; convidado com a
// permissão do mundo liberada pode criar; visitante só passeia.
export function euNaCidade(bruto) {
    const b = bruto && typeof bruto === 'object' ? bruto : {};
    const papel = ['dono', 'convidado', 'visitante', 'funcionario'].includes(b.papel) ? b.papel : 'dono';
    return {
        id: textoLimpo(b.id, 80) || (papel === 'dono' ? 'dono' : ''),
        nome: textoLimpo(b.nome, 40) || (papel === 'dono' ? 'Dono' : 'Visitante'),
        papel,
        podeCriar: papel === 'dono' || papel === 'funcionario' || !!b.podeCriar,
        // Editar a cidade (mundo e cômodos do dono): só dono, IAs
        // funcionários ou quem o dono liberar pessoa por pessoa.
        podeEditarCidade: papel === 'dono' || papel === 'funcionario' || !!b.podeEditarCidade,
    };
}
export function ehCriador(comodo, eu) {
    return !!(comodo && eu && eu.id && comodo.criadorId === eu.id);
}
export function ehConvidadoDoComodo(comodo, eu) {
    if (!comodo || !eu) return false;
    return (comodo.convidados || []).some(g =>
        (g.id && eu.id && g.id === eu.id) ||
        (g.nome && eu.nome && g.nome.toLowerCase() === eu.nome.toLowerCase()));
}
// Pode entrar? Público: todo mundo da cidade. Privado: dono, criador,
// convidado do criador ou senha certa (quem chama confere a senha e
// passa senhaConfere; aqui nunca se guarda nem se compara senha crua).
export function podeEntrarCidade(comodo, eu, senhaConfere) {
    if (!comodo) return { pode: false, motivo: 'comodo-nao-existe' };
    if (comodo.publico) return { pode: true, motivo: 'publico' };
    if (eu && eu.papel === 'dono') return { pode: true, motivo: 'dono' };
    if (ehCriador(comodo, eu)) return { pode: true, motivo: 'criador' };
    if (ehConvidadoDoComodo(comodo, eu)) return { pode: true, motivo: 'convidado' };
    if (comodo.senhaHash && senhaConfere) return { pode: true, motivo: 'senha' };
    return { pode: false, motivo: comodo.senhaHash ? 'precisa-senha-ou-convite' : 'precisa-convite' };
}
export function podeEditarBaseCidade(eu) {
    return !!(eu && eu.podeEditarCidade);
}
export function podeGerenciarCidade(comodo, eu) {
    return !!(eu && (eu.podeEditarCidade || ehCriador(comodo, eu)));
}
// Mescla o registro da cidade (remoto) com os cômodos deste aparelho:
// vale o mais novo de cada cômodo; lápide mais nova apaga o cômodo.
export function mesclarCidade(local, remoto) {
    const L = sanearRegistroCidade(local || {});
    const R = sanearRegistroCidade(remoto || {});
    const lapides = {};
    [...L.lapides, ...R.lapides].forEach(l => {
        if (!lapides[l.id] || l.em > lapides[l.id].em) lapides[l.id] = l;
    });
    const porId = {};
    [...L.comodos, ...R.comodos].forEach(c => {
        if (!porId[c.id] || c.atualizado >= porId[c.id].atualizado) porId[c.id] = c;
    });
    const comodos = Object.values(porId)
        .filter(c => !(lapides[c.id] && lapides[c.id].em >= c.atualizado))
        .sort((a, b) => a.nome.localeCompare(b.nome));
    const base = R.base.atualizado >= L.base.atualizado ? R.base : L.base;
    return {
        versao: 2,
        atualizado: Math.max(L.atualizado, R.atualizado, base.atualizado, ...comodos.map(c => c.atualizado), 0),
        comodos,
        lapides: Object.values(lapides).sort((a, b) => b.em - a.em).slice(0, 200),
        base,
        permissoes: { ...L.permissoes, ...R.permissoes },
    };
}
// Registro para publicar: só cômodos que eu criei (ou todos, se dono)
// entram daqui; os dos outros ficam como estão no registro remoto.
export function registroParaPublicar(remoto, meusComodos, eu, lapidesNovas, baseLocal, permissoesLocais) {
    const registroRemoto = sanearRegistroCidade(remoto || {});
    const meus = (meusComodos || []).map(sanearComodoCidade).filter(Boolean)
        .filter(c => eu && (eu.podeEditarCidade || c.criadorId === eu.id));
    // Base e permissões: só quem pode editar a cidade publica a base;
    // só o dono publica quem tem permissão. Os outros preservam o remoto.
    const baseNova = (eu && eu.podeEditarCidade && baseLocal)
        ? sanearBaseCidade(baseLocal) : registroRemoto.base;
    const permissoesNovas = (eu && eu.papel === 'dono' && permissoesLocais)
        ? sanearPermissoesCidade(permissoesLocais) : registroRemoto.permissoes;
    const mesclado = mesclarCidade(registroRemoto, {
        comodos: meus,
        lapides: lapidesNovas || [],
        atualizado: Date.now(),
        base: baseNova,
        permissoes: permissoesNovas,
    });
    if (eu && eu.podeEditarCidade && baseLocal && baseNova.atualizado >= registroRemoto.base.atualizado) mesclado.base = baseNova;
    if (eu && eu.papel === 'dono' && permissoesLocais) mesclado.permissoes = permissoesNovas;
    mesclado.atualizado = Date.now();
    return mesclado;
}
