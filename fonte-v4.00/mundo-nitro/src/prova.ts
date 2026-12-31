// Prova: mundo dos agentes com o motor Nitro (@nitrots/nitro-renderer), SEM servidor.
// O quarto, os mobis e os avatares são criados chamando o RoomEngine local;
// andar/sentar/dançar/acenar saem da lógica pronta do cliente Habbo (Nitro).
import { Nitro, RoomEngineEvent, RoomMapData, Vector3d, RoomObjectVariable, EmptyDataType, ConfigurationEvent } from '@nitrots/nitro-renderer';

const logEl = document.getElementById('log');
const log = (m: string) => { logEl.textContent = m; console.log('[prova]', m); };
(window as any).__log = log;

const ROOM = 1;
const W = 14, H = 12; // tiles

const FUNCIONARIOS = [
    { nome: 'Muse Principal', figure: 'hd-180-1.hr-831-45.ch-255-85.lg-285-110.sh-295-92' },
    { nome: 'Programador', figure: 'hd-600-1.hr-540-61.ch-660-82.lg-710-82.sh-735-68' },
    { nome: 'Revisor', figure: 'hd-180-1.hr-893-33.ch-3030-66.lg-3116-110-62.sh-3016-110' },
    { nome: 'Testador', figure: 'hd-600-1.hr-515-33.ch-635-71.lg-700-110.sh-725-92' },
    { nome: 'Visual', figure: 'hd-180-1.hr-831-1408.ch-255-76.lg-285-110.sh-295-92' },
];

Nitro.bootstrap();
const nitro: any = (Nitro as any).instance;
(window as any).__nitro = nitro;
document.body.appendChild(nitro.application.view);
nitro.core.configuration.events.addEventListener(ConfigurationEvent.LOADED, () => {
    log('configuração carregada — iniciando motor');
    nitro.communication.init();
    nitro.init();
});
nitro.core.configuration.init();
log('carregando configuração…');

let started = false;
nitro.roomEngine.events.addEventListener(RoomEngineEvent.ENGINE_INITIALIZED, () => {
    if (started) return; started = true;
    log('motor pronto — montando escritório');
    try { montar(); } catch (e: any) { log('ERRO: ' + (e.stack || e.message)); }
});

function mapa(): any {
    const m = new RoomMapData();
    m.width = W; m.height = H; m.wallHeight = 4; m.fixedWallsHeight = -1;
    for (let y = 0; y < H; y++) {
        const row: any[] = [];
        for (let x = 0; x < W; x++) row.push({ height: 0 });
        m.tileMap.push(row);
    }
    m.dimensions.minX = 0; m.dimensions.maxX = W - 1;
    m.dimensions.minY = 0; m.dimensions.maxY = H - 1;
    m.doors.push({ x: 0, y: H - 1, z: 0, dir: 2 });
    return m;
}

let furniId = 100;
function mobi(type: string, x: number, y: number, dir: number, z = 0, state = 0) {
    const ok = nitro.roomEngine.addFurnitureFloorByTypeName(
        ROOM, furniId++, type, new Vector3d(x, y, z), new Vector3d(dir, 0, 0),
        state, new EmptyDataType(), NaN, -1, 0, 0, '', true, true, -1);
    console.log('[prova] mobi', type, x, y, dir, ok);
}

function montar() {
    const re = nitro.roomEngine;
    re.createRoomInstance(ROOM, mapa());
    re.setActiveRoomId(ROOM);
    const display = re.getRoomInstanceDisplay(ROOM, 1, window.innerWidth, window.innerHeight, 64);
    if (display) nitro.application.stage.addChild(display);
    re.initializeRoomInstanceRenderingCanvas(ROOM, 1, window.innerWidth, window.innerHeight);
    log('quarto criado — colocando mobis');

    // 5 estações de trabalho encostadas na parede do fundo (y=1 mesa, y=2 cadeira)
    for (let i = 0; i < 5; i++) {
        const x = 2 + i * 2;
        mobi('table_norja_med', x, 1, 2);
        mobi('computer_flatscreen', x, 1, 2, 0.8);
        mobi('chair_norja', x, 2, 0);
    }
    mobi('shelves_norja', 0, 1, 2);
    mobi('plant_yukka', 12, 1, 2);
    mobi('lamp_armas', 13, 3, 4);
    mobi('soft_sofa_norja', 10, 8, 0);
    mobi('exe_rug', 5, 7, 0);
    mobi('table_plasto_round', 5, 8, 0);
    mobi('chair_silo', 4, 8, 2);
    mobi('chair_silo', 6, 8, 6);
    mobi('plant_bonsai', 1, 9, 0);
    mobi('club_sofa', 1, 6, 2);

    // funcionários entram pela porta (canto inferior esquerdo)
    FUNCIONARIOS.forEach((f, i) => {
        re.addRoomObjectUser(ROOM, i + 1, new Vector3d(0, H - 1, 0), new Vector3d(2, 0, 0), 2, 1, f.figure);
    });
    log('funcionários entraram — andando para as mesas');
    roteiro();
}

const espera = (ms: number) => new Promise(r => setTimeout(r, ms));

// anda tile a tile (o motor anima o passo e vira o corpo na direção)
async function andar(id: number, caminho: [number, number][]) {
    const re = nitro.roomEngine;
    let atual = caminho[0];
    for (let i = 1; i < caminho.length; i++) {
        const alvo = caminho[i];
        const dir = Math.atan2(alvo[0] - atual[0], -(alvo[1] - atual[1]));
        const direcao = Math.round(((dir * 4 / Math.PI) + 8) % 8);
        re.updateRoomObjectUserLocation(ROOM, id,
            new Vector3d(atual[0], atual[1], 0), new Vector3d(alvo[0], alvo[1], 0),
            false, 0, new Vector3d(direcao, 0, 0), direcao);
        atual = alvo;
        await espera(520);
    }
}

function reta(de: [number, number], para: [number, number]): [number, number][] {
    const pts: [number, number][] = [de];
    let [x, y] = de;
    while (x !== para[0]) { x += Math.sign(para[0] - x); pts.push([x, y]); }
    while (y !== para[1]) { y += Math.sign(para[1] - y); pts.push([x, y]); }
    return pts;
}

async function roteiro() {
    const re = nitro.roomEngine;
    await espera(1500);
    // cada um anda reto até a frente da sua mesa, vira e senta de frente pro monitor
    await Promise.all(FUNCIONARIOS.map(async (_f, i) => {
        const x = 2 + i * 2;
        await espera(i * 700);
        await andar(i + 1, reta([0, H - 1], [x, 3]));
        await andar(i + 1, [[x, 3], [x, 2]]);
        re.updateRoomObjectUserPosture(ROOM, i + 1, 'sit', '0.5');
        re.updateRoomObjectUserLocation(ROOM, i + 1, new Vector3d(x, 2, 0.5), null, false, 0.5, new Vector3d(0, 0, 0), 0);
    }));
    log('todos sentados trabalhando');
    await espera(3500);
    // Muse Principal levanta, acena e dança; os outros falam
    re.updateRoomObjectUserPosture(ROOM, 1, 'std', null);
    await andar(1, reta([2, 2], [5, 6]));
    re.updateRoomObjectUserAction(ROOM, 1, RoomObjectVariable.FIGURE_EXPRESSION, 1);
    log('Muse Principal acenando');
    await espera(2000);
    re.updateRoomObjectUserAction(ROOM, 1, RoomObjectVariable.FIGURE_DANCE, 1);
    for (let i = 2; i <= 5; i++) re.updateRoomObjectUserAction(ROOM, i, RoomObjectVariable.FIGURE_TALK, 1);
    log('dançando + equipe falando');
    await espera(4000);
    re.updateRoomObjectUserAction(ROOM, 1, RoomObjectVariable.FIGURE_DANCE, 0);
    await andar(1, reta([5, 6], [2, 3]));
    await andar(1, [[2, 3], [2, 2]]);
    re.updateRoomObjectUserPosture(ROOM, 1, 'sit', '0.5');
    re.updateRoomObjectUserLocation(ROOM, 1, new Vector3d(2, 2, 0.5), null, false, 0.5, new Vector3d(0, 0, 0), 0);
    log('voltou para a mesa — prova completa');
    (window as any).__provaCompleta = true;
}
