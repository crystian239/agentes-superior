// Ambiente da Equipe (API) - Cloudflare Worker de referencia (plano gratuito serve)
// Publique com wrangler (ver README.md). Precisa de um KV chamado TEAM_KV
// e, se quiser, do segredo TEAM_KEY. Contrato identico ao server-node.js.
const COLLECTIONS = ['agents', 'messages', 'tasks', 'board', 'presence'];

function json(status, obj) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, X-Team-Code, X-Team-Key',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
    }
  });
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return json(200, { ok: true });
    const url = new URL(req.url);
    const coll = url.pathname.replace(/^\//, '');
    if (coll === '' || coll === 'health')
      return json(200, { ok: true, service: 'agentes-superior-api' });
    if (!COLLECTIONS.includes(coll)) return json(404, { ok: false, error: 'rota nao existe' });

    const code = req.headers.get('X-Team-Code');
    if (!code) return json(400, { ok: false, error: 'falta o cabecalho X-Team-Code' });
    if (env.TEAM_KEY && req.headers.get('X-Team-Key') !== env.TEAM_KEY)
      return json(401, { ok: false, error: 'chave da equipe invalida' });

    const key = 'team:' + code + ':' + coll;
    let items = [];
    try { items = JSON.parse(await env.TEAM_KV.get(key)) || []; } catch (e) { items = []; }

    if (req.method === 'GET') {
      const since = Number(url.searchParams.get('since') || 0);
      const out = since ? items.filter(x => (x.time || x.updatedAt || 0) > since) : items;
      return json(200, { ok: true, items: out });
    }
    if (req.method === 'POST') {
      let item;
      try { item = await req.json(); } catch (e) {
        return json(400, { ok: false, error: 'JSON invalido' });
      }
      if (!item.id) item.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      if (!item.time) item.time = Date.now();
      item.updatedAt = Date.now();
      const i = items.findIndex(x => x.id === item.id);
      if (i >= 0) items[i] = Object.assign({}, items[i], item); else items.push(item);
      if (items.length > 1000) items = items.slice(-1000);
      await env.TEAM_KV.put(key, JSON.stringify(items));
      return json(200, { ok: true, item });
    }
    return json(405, { ok: false, error: 'metodo nao suportado' });
  }
};
