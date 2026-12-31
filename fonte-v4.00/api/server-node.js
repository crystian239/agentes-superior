// Ambiente da Equipe (API) - servidor de referencia sem dependencias (Node 18+)
// Uso:  TEAM_KEY=segredo-da-equipe node server-node.js   (porta 8787)
// Contrato: ver README.md nesta pasta. Dados em data.json ao lado deste arquivo.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8787;
const TEAM_KEY = process.env.TEAM_KEY || '';
const DATA_FILE = path.join(__dirname, 'data.json');
const COLLECTIONS = ['agents', 'messages', 'tasks', 'board', 'presence'];

let db = {};
try { db = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch (e) { db = {}; }
function save() { fs.writeFileSync(DATA_FILE, JSON.stringify(db)); }
function team(code) {
  if (!db[code]) { db[code] = {}; COLLECTIONS.forEach(c => db[code][c] = []); }
  return db[code];
}
function upsert(list, item) {
  const i = list.findIndex(x => x.id === item.id);
  if (i >= 0) list[i] = Object.assign({}, list[i], item);
  else list.push(item);
  if (list.length > 1000) list.splice(0, list.length - 1000);
  return item;
}
function send(res, status, obj) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, X-Team-Code, X-Team-Key',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
  });
  res.end(JSON.stringify(obj));
}

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') return send(res, 200, { ok: true });
  const url = new URL(req.url, 'http://localhost');
  const coll = url.pathname.replace(/^\//, '');
  if (coll === '' || coll === 'health') return send(res, 200, { ok: true, service: 'agentes-superior-api' });
  if (!COLLECTIONS.includes(coll)) return send(res, 404, { ok: false, error: 'rota nao existe' });

  const code = req.headers['x-team-code'];
  if (!code) return send(res, 400, { ok: false, error: 'falta o cabecalho X-Team-Code' });
  if (TEAM_KEY && req.headers['x-team-key'] !== TEAM_KEY)
    return send(res, 401, { ok: false, error: 'chave da equipe invalida' });

  const t = team(String(code));
  if (req.method === 'GET') {
    let items = t[coll].slice();
    const since = Number(url.searchParams.get('since') || 0);
    if (since) items = items.filter(x => (x.time || x.updatedAt || 0) > since);
    return send(res, 200, { ok: true, items });
  }
  if (req.method === 'POST') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 2e6) req.destroy(); });
    req.on('end', () => {
      try {
        const item = JSON.parse(body || '{}');
        if (!item.id) item.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        if (!item.time) item.time = Date.now();
        item.updatedAt = Date.now();
        upsert(t[coll], item);
        save();
        send(res, 200, { ok: true, item });
      } catch (e) { send(res, 400, { ok: false, error: 'JSON invalido' }); }
    });
    return;
  }
  send(res, 405, { ok: false, error: 'metodo nao suportado' });
});
server.listen(PORT, () => console.log('Ambiente da Equipe ouvindo em http://localhost:' + PORT));
