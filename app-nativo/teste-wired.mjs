// Confere o processo do WIRED como o app o usa: por linhas JSON, com um app de mentira que obedece às ordens.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { Sala } from './regras/motor/sala.js';
import { CLASSES, pecaDe } from './regras/motor/wired.js';
import { arrumarCatalogo } from './regras/motor/loja.js';
import { JOGO_WIRED } from './regras/jogo-wired.js';
import { ehDado } from './regras/motor/itens-mao.js';

const catalogo = arrumarCatalogo(JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../cache/dados/moveis.json'), 'utf8')));
const espera = ms => new Promise(ok => setTimeout(ok, ms));

function ligar() {
    const p = spawn(process.execPath, [path.join(import.meta.dirname, 'wired.mjs')], { stdio: ['pipe', 'pipe', 'pipe'] });
    const app = { chegou: [], erros: '', n: 0, vez: 0, moveis: new Map(), bonecos: new Map(), paineis: {}, modo: {}, cam: { x: 0, y: 0, zoom: 1 }, desenho: [] };
    p.stderr.on('data', d => { app.erros += d; });
    const eu = app.eu = { id: 'eu', x: 0, y: 0, dir: 2, item: 0 };
    app.bonecos.set('eu', eu);
    const linha = b => [b.id, b.nome ?? 'Ana', b.figura ?? 'hd-1', b.x, b.y, b.x, b.y, 0, b.dir, 'std', 0, 0, null, 0, 0, 0, b.item ?? 0, 0];
    app.mandar = (t, m = {}) => p.stdin.write(JSON.stringify({ t, n: app.n, b: [...app.bonecos.values()].map(linha), ...m }) + '\n');
    app.passo = (x, y, b = eu) => { const de = [b.x, b.y]; Object.assign(b, { x, y }); app.mandar('passo', { id: b.id, de, para: [x, y] }); };
    createInterface({ input: p.stdout }).on('line', l => {
        const m = JSON.parse(l);
        app.n = m.n ?? app.n; app.chegou.push(m);
        const b = app.bonecos.get(m.id);
        if (m.t === 'moveis') { for (const x of m.lista) app.moveis.set(x.id, { ...app.moveis.get(x.id), ...x }); for (const id of m.saiu) app.moveis.delete(id); }
        else if (m.t === 'nasce') app.bonecos.set(m.id, m);
        else if (m.t === 'jeito') Object.assign(b, { dir: m.dir, figura: m.figura, item: m.item });
        else if (m.t === 'levar') { Object.assign(b, { x: m.x, y: m.y }); app.mandar('retrato'); }
        else if (m.t === 'andar') app.passo(m.x, m.y, b);
        else if (m.t === 'painel') app.paineis[m.id] = m.a;
        else if (m.t === 'modo') app.modo = m;
        else if (m.t === 'camera') { app.cam = m; app.mandar('retrato', { cam: [m.x, m.y, m.zoom] }); }
        else if (m.t === 'desenho') app.desenho = m.c;
        else if (m.t === 'pedir') app.mandar('resposta', { r: m.r, status: 200, corpo: { valor: 42 } });
    });
    app.ate = async (que, f, ms = 4000) => {
        for (const fim = Date.now() + ms; Date.now() < fim; await espera(10)) { const r = f(); if (r) return r; }
        assert.fail(`Não aconteceu: ${que}\n${app.erros}`);
    };
    app.veio = (t, f = () => true) => app.chegou.find(m => m.t === t && f(m));
    app.disse = (texto, t = 'balao') => app.ate(`"${texto}"`, () => app.veio(t, m => m.texto.includes(texto)));
    app.entrar = (sala, extra = {}) => {
        app.vez++; app.chegou.length = 0; app.moveis = new Map(sala.moveis.map(m => [m.idMobi, { ...m }])); app.bonecos = new Map([['eu', eu]]);
        [eu.x, eu.y] = new Sala(sala, catalogo).porta;
        const classes = [...new Set(sala.moveis.map(m => m.classe.split('*')[0]))];
        app.mandar('entrar', { vez: app.vez, sala, salas: [{ id: 'outra', nome: 'Outra' }], tela: [800, 600], cam: [0, 0, 1], visuais: Object.fromEntries(classes.map(c => [c, [[0, 2, 4, 6], [0, 1, 2]]])), ...extra });
        return app.ate('entrar', () => app.modo.vez === app.vez || app.veio('modo') || app.veio('desenho') || app.veio('painel'));
    };
    app.nos = a => a ? [a, ...(a.f ?? []).flatMap(app.nos)] : [];
    app.no = (id, f) => app.nos(app.paineis[id]).find(f);
    app.clicar = (id, texto) => app.mandar('tela', { i: app.no(id, x => x.t === 'button' && x.x === texto).i, ev: 'clique' });
    app.sair = () => new Promise(ok => { p.once('exit', ok); p.stdin.end(); });
    app.mandar('conta', { origem: 'http://127.0.0.1:1', nome: 'Ana', perfil: { moedas: { creditos: 100 }, grupos: [], emblemas: [], efeitos: [], conquistas: {} } });
    return app;
}

let serie = 0;
const mobi = (classe, x, y, extra = {}) => ({ idMobi: extra.idWired ?? `m${++serie}`, classe, x, y, z: 0, dir: 0, estado: 0, ...extra });
const quarto = (id, moveis) => ({ id, nome: id, planta: 'ampla', piso: { cor: '#9fa2af' }, parede: { cor: '#797f9d' }, moveis });
const pilha = (x, y, ...caixas) => caixas.map(([classe, wired = {}, idWired]) => mobi(classe, x, y, { wired, idWired: idWired ?? `w${++serie}` }));

// ---------- Todas as peças: abre a janela, salva o que ela mostra e roda numa pilha
async function todasAsPecas() {
    const app = ligar();
    const alvos = [mobi('wf_colortile', 3, 3, { idWired: 'luz' }), mobi('wf_upcounter1', 4, 3, { idWired: 'relogio' }), mobi('wf_storage_coins1', 5, 3, { idWired: 'bau', bau: { moedas: { creditos: 50 }, itens: [] } })];
    const ids = alvos.map(a => a.idWired);
    // Uma casa por peça que age, com um gatilho de fala; as outras só abrem a janela.
    const casas = [];
    for (let y = 0; y < 13; y++) for (let x = 6; x < 14; x++) casas.push([x, y]);
    const agem = CLASSES.filter(c => pecaDe(c).grupo === 'act');
    for (let i = 0; i < agem.length; i += casas.length) {
        const parte = agem.slice(i, i + casas.length);
        await app.entrar(quarto(`agem${i}`, [...structuredClone(alvos), mobi('wf_var_user', 1, 1, { idWired: 'v1', wired: { nome: 'pontos' } }), ...parte.flatMap((c, k) => pilha(...casas[k], ['wf_trg_says_something', { texto: `peca ${k}` }], [c, { ids, ids2: ids, variavel: 'v1', texto: 'oi', bot: 'Zé', pet: 'Rex', segundos: 0 }]))]));
        for (let k = 0; k < parte.length; k++) app.mandar('fala', { r: k + 1, fala: `peca ${k}` });
        await app.ate(`rodar ${parte.length} efeitos`, () => app.veio('falou', m => m.r === parte.length));
        assert.equal(app.erros, '');
    }
    const caixas = CLASSES.map(c => mobi(c, 6 + serie % 8, serie % 13));
    await app.entrar(quarto('janelas', [...structuredClone(alvos), mobi('wf_var_user', 1, 1, { idWired: 'v1', wired: { nome: 'pontos' } }), ...caixas]));
    for (const m of caixas) {
        app.mandar('usar', { id: m.idMobi });
        const nome = catalogo.get(m.classe).nome;
        await app.ate(`janela de ${m.classe}`, () => app.no('wired', x => x.t === 'strong' && x.x === nome));
        app.chegou.length = 0;
        app.clicar('wired', 'Pronto');
        await app.ate(`salvar ${m.classe}`, () => app.veio('salvar', s => s.moveis.some(a => a.id === m.idMobi && a.campos.wired)) && !app.paineis.wired);
    }
    // Baús, contratos, janelas, anotação, recordes, placares e o resto que não é caixa também responde
    const ajudantes = [...catalogo.keys()].filter(c => /^wf_(?!(trg|cnd|act|xtra|slc|var)_)|^highscore_|^(bb|es|fball)_(counter|score)/.test(c)).map(c => mobi(c, 6 + serie % 8, serie % 13));
    await app.entrar(quarto('ajudantes', ajudantes));
    for (const m of ajudantes) {
        app.mandar('usar', { id: m.idMobi });
        if (/^wf_(storage_(coins|furni)|ui_|contract_|label$)/.test(m.classe)) {
            await app.ate(`janela de ${m.classe}`, () => app.no('wired', x => x.x === catalogo.get(m.classe).nome));
            app.clicar('wired', 'Pronto');
            await app.ate(`fechar ${m.classe}`, () => !app.paineis.wired);
        }
    }
    await espera(100);
    assert.equal(app.erros, '');
    await app.sair();
    return CLASSES.length + ajudantes.length;
}

// ---------- O que cada parte faz de verdade
async function comportamento() {
    const app = ligar();
    const site = http.createServer((q, r) => { r.writeHead(200, q.url.startsWith('/livre') ? { 'access-control-allow-origin': '*' } : {}); r.end('{"valor":7}'); });
    await new Promise(ok => site.listen(0, '127.0.0.1', ok));
    const fora = `http://127.0.0.1:${site.address().port}`;
    const diz = (texto, ...efeitos) => [['wf_trg_says_something', { texto }], ...efeitos];
    const api = (id, url) => [['wf_var_room', { nome: id, dura: 1 }, id], ['wf_xtra_var_web_api', { variavel: id, url, metodo: 0 }]];
    await app.entrar(quarto('teste', [
        mobi('wf_colortile', 3, 3, { idWired: 'luz' }), mobi('chair_plasto', 5, 5, { idWired: 'alvo', dir: 2 }), mobi('wf_label', 8, 8, { rotulo: 'Olá', rotuloFixo: true }),
        mobi('bb_counter', 9, 9, { idWired: 'relogio' }), mobi('highscore_classic*1', 10, 10), mobi('wf_colorwheel', 11, 11, { idWired: 'roda' }), mobi('wf_box', 2, 2, { idWired: 'caixa' }),
        ...pilha(12, 0, ['wf_trg_enter_room'], ['wf_act_show_message', { texto: 'Bem-vindo' }]),
        ...pilha(12, 1, ...diz('muda', ['wf_act_toggle_state', { ids: ['luz'] }])),
        ...pilha(12, 2, ...diz('anda', ['wf_act_move_rotate', { ids: ['luz'], mover: 1, girar: 0 }])),
        ...pilha(12, 3, ...diz('vai', ['wf_act_teleport_to', { ids: ['alvo'], rapido: true }])),
        ...pilha(12, 4, ...diz('cinema', ['wf_act_cine_control_camera', { podePular: true, travar: true }], ['wf_act_cine_move_camera', { x: 5, y: 5, ms: 200 }], ['wf_act_cine_darkness', { nivel: 60, raio: 100, foco: 0 }], ['wf_act_cine_camera_fx', { efeito: 1, forca: 80 }], ['wf_act_cine_speech', { texto: 'Era uma vez', autor: 'Narrador', segundos: 0 }])),
        ...pilha(12, 5, ...diz('som', ['wf_act_play_trax_sound', { som: 3, volume: 50 }])),
        ...pilha(12, 6, ...diz('robo', ['wf_act_bot_move', { bot: 'Zé', ids: ['luz'] }])),
        ...pilha(12, 7, ...diz('efeito', ['wf_act_give_user_effect', { efeito: 1, duracao: 0 }], ['wf_act_set_visibility', { ids: ['luz'], nivel: 40, atravessa: true }], ['wf_act_set_highlight', { ids: ['luz'], ligado: 1, cor: '#ff0000', forca: 50 }])),
        ...pilha(12, 8, ...diz('pergunta', ['wf_act_open_ui', { idUi: 'nome', tipo: 3, titulo: 'Nome', texto: 'Qual?' }])),
        ...pilha(12, 9, ['wf_trg_ui_input', { idUi: 'nome', esperado: 'bola' }], ['wf_act_show_message', { texto: 'Acertou' }]),
        ...pilha(12, 10, ...diz('premio', ['wf_act_give_reward', { ids: ['alvo'], limite: 0 }])),
        ...pilha(12, 11, ...diz('congela', ['wf_act_freeze', { solta: true }])),
        ...pilha(12, 12, ...diz('api', ...api('nossa', ''), ...api('livre', `${fora}/livre`), ...api('fechada', `${fora}/fechada`), ['wf_act_show_message', { texto: 'pediu' }])),
        ...pilha(11, 0, ['wf_trg_walks_on_furni', { ids: ['luz'] }], ['wf_act_show_message', { texto: 'Pisou' }]),
        ...pilha(11, 1, ['wf_trg_receive_message', {}], ['wf_act_toggle_state', { ids: ['luz'] }]),
        ...pilha(11, 2, ...diz('pagar', ['wf_act_init_transaction', { moeda: 'duckets', valor: 3520, direto: true }])),
    ]));
    await app.disse('Bem-vindo');
    await app.ate('anotação', () => app.desenho.some(c => c[0] === 't' && c[1] === 'Olá'));

    let r = 0;
    const falar = async fala => { app.mandar('fala', { r: ++r, fala }); return (await app.ate(`resposta a "${fala}"`, () => app.veio('falou', m => m.r === r))).ocultar; };
    await falar('nada');
    await falar('pagar'); await app.disse('Transação concluída (3520 duckets)', 'avisar');
    await falar('muda'); await app.ate('ligar o piso', () => app.moveis.get('luz').estado === 1);
    await app.ate('salvar só o estado', () => app.veio('salvar', m => m.sala === 'teste' && m.moveis.some(a => a.id === 'luz' && a.campos.estado === 1 && !a.campos.wired)));
    await falar('anda'); await app.ate('mover com deslize', () => app.veio('deslizar', m => m.id === 'luz') && (app.moveis.get('luz').x !== 3 || app.moveis.get('luz').y !== 3));
    app.passo(app.moveis.get('luz').x, app.moveis.get('luz').y); await app.disse('Pisou');

    await falar('vai'); await app.ate('teleporte', () => app.eu.x === 5 && app.eu.y === 5); assert(app.veio('brilho'));
    await falar('cinema');
    await app.ate('câmera, véu e filtro', () => app.modo.travada && app.modo.filtro === 'grayscale(0.8)' && app.cam.y > 100 && app.desenho.some(c => c[0] === 'e' && c[1] === .6 && c[2].length === 1));
    await app.ate('fala de cinema', () => app.no('wired-fala-cine', x => x.x === 'Era uma vez'));
    app.mandar('tela', { i: app.paineis['wired-pular-cena'].i, ev: 'clique' }); await app.ate('pular a cena', () => !app.modo.travada && !app.paineis['wired-pular-cena']);
    await falar('som'); assert.deepEqual((await app.ate('som', () => app.veio('som'))).notas, [{ tipo: 'sawtooth', de: 900, ate: 180, inicio: 0, dura: .22, vol: .11 }]);
    await falar('robo'); const robo = await app.ate('nascer o bot', () => app.veio('nasce')); await app.ate('bot andar', () => app.veio('andar', m => m.id === robo.id));
    await falar('efeito'); await app.ate('aparência', () => app.moveis.get('luz').a?.join() === '0.4,true,#ff0000,0.5,false'); await app.ate('holofote', () => app.desenho.some(c => c[0] === 'p' && c[2]?.g === 'l'));

    await falar('pergunta');
    const campo = await app.ate('janela com campo', () => app.no('wired-ui', x => x.t === 'input'));
    app.mandar('tela', { i: campo.i, ev: 'valor', v: 'bola' }); app.mandar('tela', { i: campo.i, ev: 'enviar' });
    await app.disse('Acertou'); assert.equal(app.paineis['wired-ui'], null);
    await falar('premio'); assert.equal((await app.ate('prêmio', () => app.veio('premiar'))).classe, 'chair_plasto');
    await falar('api');
    const salvo = k => app.chegou.some(m => m.t === 'salvar' && m.dados.varsSala?.[k]);
    await app.ate('variáveis da rede', () => salvo('nossa') && salvo('livre')); await espera(200); assert(!salvo('fechada'));
    app.mandar('rede', { m: { evento: { tipo: 'rede_msg', canal: 'geral', mensagem: 'x' } } }); await app.ate('recado de outro quarto', () => app.moveis.get('luz').estado === 2);

    // Relógio, recordes e roda
    app.mandar('usar', { id: 'relogio' }); await app.ate('relógio andar', () => app.moveis.get('relogio').estado === 29); app.mandar('usar', { id: 'relogio' });
    app.mandar('usar', { id: [...app.moveis.values()].find(m => m.classe.startsWith('highscore')).idMobi }); await app.ate('recordes', () => app.no('wired-ui', x => x.x?.includes('Nenhum recorde')));
    app.mandar('usar', { id: 'roda' }); await app.ate('roda girar', () => app.moveis.get('roda').estado === 9); await app.ate('roda parar', () => app.moveis.get('roda').estado < 9);

    // Janela: escolher mobi no quarto, campo inválido e um retrato antigo do app
    const muda = [...app.moveis.values()].find(m => m.classe === 'wf_act_toggle_state'), anda = [...app.moveis.values()].find(m => m.classe === 'wf_trg_says_something');
    app.mandar('usar', { id: muda.idMobi }); await app.ate('mobis marcados', () => app.modo.marcados?.join() === 'luz');
    app.mandar('marcar', { id: 'alvo' }); await app.ate('dois marcados', () => app.modo.marcados?.length === 2); app.mandar('marcar', { id: 'luz' });
    app.chegou.length = 0; app.clicar('wired', 'Pronto');
    assert.deepEqual((await app.ate('salvar os escolhidos', () => app.veio('salvar'))).moveis.find(m => m.id === muda.idMobi).campos.wired.ids, ['alvo']); await app.ate('desmarcar', () => app.modo.marcados === null);
    app.mandar('usar', { id: anda.idMobi }); await app.ate('abrir de novo', () => app.paineis.wired); app.clicar('wired', 'Cancelar'); await app.ate('cancelar', () => !app.paineis.wired);
    const antigo = app.n; await falar('vai'); await app.ate('voltar ao alvo', () => app.chegou.filter(m => m.t === 'levar').length === 1);
    app.mandar('retrato', { n: antigo, b: [] }); app.mandar('retrato');
    await falar('congela'); await app.ate('prender', () => app.modo.preso);

    // O app mexe na sala e o WIRED vê; o quarto inteiro muda e nada se perde
    app.mandar('retrato', { moveis: [{ idMobi: 'novo', classe: 'chair_plasto', x: 7, y: 2, z: 0, dir: 0, estado: 0 }], sairam: ['caixa'] });
    app.chegou.length = 0;
    app.mandar('reformar', { sala: quarto('teste', [...app.moveis.values()].filter(m => m.idMobi && m.idMobi !== 'caixa').map(({ a, id, desde, ...m }) => m)) });
    await app.ate('refazer a aparência', () => app.veio('moveis', m => m.lista.some(x => x.id === 'luz' && x.a[0] === .4)));
    app.mandar('sair'); await app.ate('fechar tudo', () => app.modo.preso === false);
    assert.equal(app.erros, '');
    site.close(); await app.sair();
}

// ---------- A Arena WIRED de verdade: pisar no anel começa o jogo
async function arena() {
    const sala = quarto('arena', []), regras = new Sala(sala, catalogo), app = ligar();
    for (const [classe, x, y, dir = 0, extras] of JOGO_WIRED) { const z = regras.encaixe(catalogo.get(classe), x, y, dir); if (z !== null) sala.moveis.push(mobi(classe, x, y, { z, dir, ...structuredClone(extras) })); }
    await app.entrar(sala);
    await app.disse('Bem-vindo');
    app.passo(1, 5); app.passo(2, 5);
    await app.disse('Valendo!'); await app.ate('ir ao centro', () => app.eu.x === 7 && app.eu.y === 6);
    app.passo(7, 5); app.passo(6, 4); await app.disse('+10 pontos!');
    await app.ate('dragões perseguirem', () => app.veio('deslizar', m => m.id.startsWith('perseguidor')));
    assert.equal(app.erros, ''); await app.sair();
}

// ---------- Dado e máquina de bebida: o boneco chega perto, o dado cai de 1 a 6 e a bebida fica na mão
async function dadoEMaquina() {
    const app = ligar(), dado = [...catalogo.values()].find(i => ehDado(i) && !i.classe.startsWith('wf_')).classe;
    await app.entrar(quarto('jogos', [mobi(dado, 5, 5, { idWired: 'dado' }), mobi('samovar', 9, 5, { idWired: 'cha' }), mobi('samovar', 9, 9, { idWired: 'doApp' })]));
    app.mandar('usar', { id: 'dado' }); await app.disse('rolou:', 'avisar');
    assert(app.moveis.get('dado').estado >= 1 && app.moveis.get('dado').estado <= 6); assert.equal(app.veio('usou').estado, app.moveis.get('dado').estado);
    assert(Math.max(Math.abs(app.eu.x - 5), Math.abs(app.eu.y - 5)) <= 1, 'só rola de perto');
    app.mandar('usar', { id: 'cha' }); await app.disse('Você pegou: Chá', 'avisar'); await app.ate('chá na mão', () => app.eu.item === 1);
    app.chegou.length = 0; app.mandar('usar', { id: 'doApp', proprio: true }); await espera(150);
    assert(!app.veio('avisar') && !app.veio('andar'), 'do que o app cuida, o WIRED só fica sabendo');
    assert.equal(app.erros, ''); await app.sair();
}

// ---------- Jogos: a mesma janela do site, com placar, conquista e missão; o progresso volta ao servidor só no que mudou
async function jogos() {
    for (const f of ['jogos-ui.js', 'motor/jogos.js']) assert.equal(fs.readFileSync(path.join(import.meta.dirname, 'regras', f), 'utf8'), fs.readFileSync(path.join(import.meta.dirname, '../docs/hotel', f), 'utf8'), `${f} igual ao do site`);
    const app = ligar(), textos = () => app.nos(app.paineis.jogos).map(x => x.x ?? '').join('|');
    await app.entrar(quarto('partidas', [mobi('bb_gate_g', 4, 4, { idWired: 'portao' }), mobi('bb_patch1', 5, 4, { idWired: 'piso' }), mobi('fball_score_r', 9, 9, { idWired: 'placar' }), mobi('fball_ball', 8, 8, { idWired: 'bola' }), mobi('es_tile', 2, 2, { idWired: 'neve' }), mobi('es_box', 3, 2, { idWired: 'gelo' })]));
    app.mandar('jogos'); await app.ate('abre a janela', () => textos().includes('Nenhuma partida'));
    app.passo(4, 4); await app.disse('time Verde', 'avisar');
    app.clicar('jogos', 'Banzai'); await app.disse('Banzai iniciado', 'avisar');
    for (let i = 0; i < 3; i++) { app.passo(5, 4); app.passo(6, 4); }
    await app.ate('piso travado do time verde', () => app.moveis.get('piso').estado === 6);
    await app.ate('placar na janela', () => /Banzai · \d+s\|.*\|4\|/.test(textos()));
    app.clicar('jogos', 'Encerrar'); await app.disse('Vencedor: Time Verde (4 pts)', 'avisar'); await app.disse('Campeão', 'avisar');
    const salvo = (await app.ate('progresso salvo', () => app.veio('perfil', m => m.perfil.conquistasGanhas?.campeao === 1))).perfil;
    assert(salvo.xp >= 120 && !('grupos' in salvo), 'só o que mudou');
    app.clicar('jogos', 'Banzai'); await app.ate('piso limpo na outra partida', () => app.moveis.get('piso').estado === 0);
    app.clicar('jogos', 'Freeze'); await app.disse('Freeze iniciado', 'avisar');
    app.mandar('usar', { id: 'neve' }); await app.disse('1 bloco(s)', 'avisar');
    app.clicar('jogos', 'Futebol'); app.mandar('gol', { id: 'bola', cor: 'r' }); await app.disse('trave vermelha (1)', 'avisar');
    await app.ate('placar da sala e da partida', () => app.veio('usou', m => m.id === 'placar' && m.estado === 1) && /Futebol · \d+s\|.*\|1\|/.test(textos()));
    app.clicar('jogos', 'Missões'); await app.ate('missão pronta', () => app.nos(app.paineis.jogos).some(x => x.x === 'Resgatar' && !x.disabled));
    app.clicar('jogos', 'Eventos'); await app.ate('eventos', () => textos().includes('Eventos ativos'));
    app.clicar('jogos', 'Promover evento aqui'); await app.disse('Título do evento: preencha', 'avisar');
    app.mandar('avancar', { chave: 'inventada' }); app.mandar('avancar', { chave: 'fotografo' }); await app.disse('Fotógrafo', 'avisar');
    app.mandar('jogos'); await app.ate('fecha a janela', () => app.paineis.jogos === null);
    assert.equal(app.erros, ''); await app.sair();
}

const [quantas] = await Promise.all([todasAsPecas(), comportamento(), arena(), dadoEMaquina(), jogos()]);
console.log(`WIRED do app: ${quantas} peças abertas, salvas ou usadas; arena e partidas jogadas.`);
