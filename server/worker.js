// MONZ オンライン: 部屋(4けたの 番号)ごとに 最大 4人を つなぎ、送られた 内容を ほかの 人へ くばる だけ。
// ゲームの 計算は しない(部屋を 作った 人 = ホストの スマホが する)。2026-12-03
import { DurableObject } from 'cloudflare:workers';

const MAX = 4;
const CORS = { 'Access-Control-Allow-Origin': '*' };

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/ping') return new Response('ok', { headers: CORS });
    const m = url.pathname.match(/^\/room\/(\d{4})$/);
    if (!m) return new Response('MONZ', { status: 404, headers: CORS });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426, headers: CORS });
    return env.ROOM.get(env.ROOM.idFromName(m[1])).fetch(req);
  },
};

export class Room extends DurableObject {
  async fetch(req) {
    const url = new URL(req.url);
    const create = url.searchParams.get('create') === '1';
    const name = (url.searchParams.get('name') || '').slice(0, 24);
    const others = this.ctx.getWebSockets();
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    const fail = (why) => {
      server.send(JSON.stringify({ t: 'error', why }));
      server.close(4000, why);
      return new Response(null, { status: 101, webSocket: client });
    };
    if (create && others.length) return fail('used');
    if (!create && !others.length) return fail('none');
    if (others.length >= MAX) return fail('full');
    const used = new Set(others.map((w) => w.deserializeAttachment()?.id));
    let id = 1;
    while (used.has(id)) id++;
    const me = { id, name };
    server.serializeAttachment(me);
    const list = [...others.map((w) => w.deserializeAttachment()), me];
    const host = Math.min(...list.map((p) => p.id));
    server.send(JSON.stringify({ t: 'hello', id, host, members: list }));
    this.cast(server, { t: 'join', id, name, host });
    return new Response(null, { status: 101, webSocket: client });
  }

  cast(from, msg) {
    const s = JSON.stringify(msg);
    for (const w of this.ctx.getWebSockets()) if (w !== from) try { w.send(s); } catch {}
  }

  async webSocketMessage(ws, data) {
    if (typeof data !== 'string' || data.length > 60000) return;
    const me = ws.deserializeAttachment();
    if (!me) return;
    // to: 1人だけに 送る(なければ みんなへ)
    let to = 0;
    try { to = JSON.parse(data).to | 0; } catch { return; }
    const s = `{"from":${me.id},"d":${data}}`;
    for (const w of this.ctx.getWebSockets()) {
      if (w === ws) continue;
      if (to && w.deserializeAttachment()?.id !== to) continue;
      try { w.send(s); } catch {}
    }
  }

  leave(ws) {
    const me = ws.deserializeAttachment();
    if (!me) return;
    ws.serializeAttachment(null);
    const rest = this.ctx.getWebSockets().filter((w) => w !== ws && w.deserializeAttachment());
    const host = rest.length ? Math.min(...rest.map((w) => w.deserializeAttachment().id)) : 0;
    this.cast(ws, { t: 'leave', id: me.id, host });
  }

  async webSocketClose(ws) { this.leave(ws); }
  async webSocketError(ws) { this.leave(ws); }
}
