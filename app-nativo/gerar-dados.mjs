// Leva para o app nativo o que só existe no código da versão web: plantas, salas públicas e casos para conferir as regras.
//   node gerar-dados.mjs            escreve dados.json (embutido no .exe)
//   node gerar-dados.mjs casos.json escreve também os casos que "HotelAurora.exe --conferir casos.json" compara
import fs from 'node:fs';
import path from 'node:path';
import { PLANTAS, Sala } from './regras/motor/sala.js';
import { SALAS_PUBLICAS } from './regras/publicas.js';
import { quadroGiro } from './regras/motor/motor.js';
import { arrumarCatalogo, ehVendido, montarIndice } from './regras/motor/loja.js';

const origem = path.join(import.meta.dirname, '../cache/dados/moveis.json');
if (!fs.existsSync(origem)) { console.error('Falta a lista de móveis: abra o hotel uma vez (npm run dev) e tente de novo.'); process.exit(1); }
const moveis = JSON.parse(fs.readFileSync(origem, 'utf8'));
const catalogo = arrumarCatalogo(moveis);
// "Peças funcionais" fica de fora: junta peças que o app ainda não usa e não tem categoria própria.
const indice = montarIndice(moveis.filter(ehVendido)).map(([nome, paginas]) => ({ nome, paginas: paginas.filter(p => p.cat != null || p.linha != null) }));

fs.writeFileSync(path.join(import.meta.dirname, 'dados.json'), JSON.stringify({
    plantas: PLANTAS, publicas: SALAS_PUBLICAS, indice: indice.map(g => ({ ...g, paginas: g.paginas.map(({ nome, cat, linha }) => ({ nome, cat, linha })) })),
}));
if (process.argv[2]) {
    const casos = SALAS_PUBLICAS.map(p => {
        const dados = { planta: p.planta, moveis: [] }, s = new Sala(dados, catalogo), z = [];
        for (const [classe, x, y, dir = 0] of p.itens) {
            const h = s.encaixe(catalogo.get(classe), x, y, dir);
            z.push(h);
            if (h !== null) dados.moveis.push({ classe, x, y, z: h, dir, estado: 0 });
        }
        const rotas = [];
        for (let y = 0; y < s.fundo; y++) for (let x = 0; x < s.largura; x++) {
            const a = s.apoio(x, y);
            rotas.push({ para: [x, y], caminho: s.caminho(s.porta, [x, y]), z: a?.z ?? null, base: a?.base ?? null });
        }
        // Girar cada móvel no lugar, com alguém na casa seguinte, e saber se há algo em cima dele.
        const giros = dados.moveis.map(m => [s.encaixe(s.info(m), m.x, m.y, (m.dir + 2) % 8, m, (x, y) => x === m.x + 1 && y === m.y), s.emCima(m)]);
        return { id: p.id, z, rotas, giros };
    });
    fs.writeFileSync(process.argv[2], JSON.stringify({ casos, pulo: [0, .05, .1, .15, .2].map(t => Object.values(quadroGiro(4, 2, t)).join(' ')), indice: indice.map(g => g.paginas.map(p => p.itens.length)) }));
}
