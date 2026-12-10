// MONZ オンライン: 部屋(4けたの 番号)ごとに 最大 4人を つなぎ、送られた 内容を ほかの 人へ くばる だけ。
// ゲームの 計算は しない(部屋を 作った 人 = ホストの スマホが する)。2026-12-03
import { DurableObject } from 'cloudflare:workers';

const MAX = 4;
const CORS = { 'Access-Control-Allow-Origin': '*' };

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/ping') return new Response('ok', { headers: CORS });
    // 2026-12-08 データの 引っ越し(新しい 住所へ): 古い 住所で 預けて コードを もらう → 新しい 住所で コードで 受け取る
    if (url.pathname === '/move' || url.pathname.startsWith('/move/')) {
      if (req.method === 'OPTIONS') return new Response(null, { headers: { ...CORS, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type' } });
      if (req.method === 'POST' && url.pathname === '/move') {
        const body = await req.text();
        if (body.length > MOVE_MAX) return new Response('too big', { status: 413, headers: CORS });
        try { if (JSON.parse(body)?.v !== 1) throw 0; } catch { return new Response('bad', { status: 400, headers: CORS }); }
        for (let i = 0; i < 5; i++) {
          let code = '';
          const r = crypto.getRandomValues(new Uint8Array(8));
          for (const b of r) code += CODE_CHARS[b % CODE_CHARS.length];
          const res = await env.MOVE.get(env.MOVE.idFromName(code)).fetch('https://m/put', { method: 'POST', body });
          if (res.ok) return new Response(JSON.stringify({ code }), { headers: { ...CORS, 'Content-Type': 'application/json' } });
        }
        return new Response('busy', { status: 503, headers: CORS });
      }
      const mc = url.pathname.match(/^\/move\/([A-Z2-9]{8})$/);
      if (req.method === 'GET' && mc) {
        const res = await env.MOVE.get(env.MOVE.idFromName(mc[1])).fetch('https://m/get');
        return new Response(res.body, { status: res.status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
      }
      return new Response('MONZ', { status: 404, headers: CORS });
    }
    // 2026-12-05 フレンド: オンラインか どうか・申請・招待を とどける(1つの 受付)
    if (url.pathname === '/hub') {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426, headers: CORS });
      return env.HUB.get(env.HUB.idFromName('hub')).fetch(req);
    }
    const m = url.pathname.match(/^\/room\/(\d{4})$/);
    if (!m) return new Response('MONZ', { status: 404, headers: CORS });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426, headers: CORS });
    return env.ROOM.get(env.ROOM.idFromName(m[1])).fetch(req);
  },
};

// ---------------- 2026-12-08 データの 引っ越し ----------------
// 1つの コード = 1つの 箱。30日 おいて 消す(その 間は 何回でも 受け取れる)
const MOVE_MAX = 1_500_000;
const MOVE_DAYS = 30;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export class Move extends DurableObject {
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/put') {
      if (await this.ctx.storage.get('d')) return new Response('used', { status: 409 });
      await this.ctx.storage.put('d', await req.text());
      await this.ctx.storage.setAlarm(Date.now() + MOVE_DAYS * 86400e3);
      return new Response('ok');
    }
    const d = await this.ctx.storage.get('d');
    return d ? new Response(d) : new Response('none', { status: 404 });
  }
  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}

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

// ---------------- 2026-12-05 フレンド ----------------
// 1人 1つの 番号(8けた)。つないで いる 間 = オンライン。とどける だけ(とどかない 申請は 少し おぼえて おく)
const FID = /^\d{8}$/;
const KEEP = new Set(['req', 'ok', 'no', 'del']);
const RANK_GAMES = ['card', 'dash', 'slugger', 'mahjong', 'slot'];
export class Hub extends DurableObject {
  async fetch(req) {
    const url = new URL(req.url);
    const id = url.searchParams.get('id') || '';
    const name = (url.searchParams.get('name') || '').slice(0, 24);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    if (!FID.test(id)) {
      server.close(4000, 'id');
      return new Response(null, { status: 101, webSocket: client });
    }
    // 同じ 番号の 古い つなぎは 切る
    for (const w of this.ctx.getWebSockets()) if (w !== server && w.deserializeAttachment()?.id === id) { w.serializeAttachment(null); try { w.close(4001, 'again'); } catch {} }
    server.serializeAttachment({ id, name });
    server.send(JSON.stringify({ t: 'hello', id }));
    // 2026-12-10 名前を おぼえて おく(オフラインの フレンドの 名前も 新しく できる ように)
    if (name && (await this.ctx.storage.get('n:' + id)) !== name) await this.ctx.storage.put('n:' + id, name);
    // おぼえて いた 申請
    const key = 'p:' + id;
    const box = (await this.ctx.storage.get(key)) || [];
    if (box.length) {
      for (const m of box) server.send(JSON.stringify(m));
      await this.ctx.storage.delete(key);
    }
    return new Response(null, { status: 101, webSocket: client });
  }
  find(id) {
    return this.ctx.getWebSockets().find((w) => w.deserializeAttachment()?.id === id);
  }
  async webSocketMessage(ws, data) {
    if (typeof data !== 'string' || data.length > 4000) return;
    const me = ws.deserializeAttachment();
    if (!me) return;
    let m;
    try { m = JSON.parse(data); } catch { return; }
    if (m.t === 'ask' && Array.isArray(m.ids)) {
      const ids = m.ids.slice(0, 100).map(String).filter((x) => FID.test(x));
      const on = new Map();
      for (const w of this.ctx.getWebSockets()) {
        const a = w.deserializeAttachment();
        if (a?.id) on.set(a.id, a.name);
      }
      // 2026-12-10 フレンドの 今の 名前も 返す(企画者「フレンドの 名前が 更新されて ない」)
      const names = {};
      const got = ids.length ? await this.ctx.storage.get(ids.map((x) => 'n:' + x)) : new Map();
      for (const x of ids) {
        const n = on.get(x) || got.get('n:' + x);
        if (n) names[x] = n;
      }
      ws.send(JSON.stringify({ t: 'on', ids: ids.filter((x) => on.has(x)), names }));
    } else if (m.t === 'to' && FID.test(String(m.to)) && m.d && typeof m.d === 'object') {
      const out = { t: 'from', from: me.id, name: me.name, d: m.d };
      const w = this.find(String(m.to));
      if (w) { try { w.send(JSON.stringify(out)); } catch {} }
      else if (KEEP.has(m.d.k)) {
        const key = 'p:' + m.to;
        const box = (await this.ctx.storage.get(key)) || [];
        box.push(out);
        await this.ctx.storage.put(key, box.slice(-20));
      } else ws.send(JSON.stringify({ t: 'off', to: String(m.to), k: m.d.k }));
    } else if (m.t === 'score' && m.s && typeof m.s === 'object') {
      // 2026-12-07 ミニゲームの ランキング(フレンド だけ・ずっとの 一番 いい 記録。スロットは 今 持って いる コイン)
      const key = 's:' + me.id;
      const old = (await this.ctx.storage.get(key)) || { s: {} };
      const s = { ...old.s };
      for (const g of RANK_GAMES) {
        const v = Math.floor(Number(m.s[g]));
        if (!Number.isFinite(v) || v < 0 || v > 1e13) continue;
        s[g] = g === 'slot' ? v : Math.max(s[g] || 0, v);
      }
      await this.ctx.storage.put(key, { name: me.name, s });
    } else if (m.t === 'rank' && Array.isArray(m.ids)) {
      const ids = [me.id, ...m.ids.map(String).filter((x) => FID.test(x) && x !== me.id)].slice(0, 60);
      const got = await this.ctx.storage.get(ids.map((x) => 's:' + x));
      const list = [];
      for (const id of ids) {
        const v = got.get('s:' + id);
        if (v) list.push({ id, name: v.name, s: v.s });
      }
      ws.send(JSON.stringify({ t: 'ranks', list }));
    }
  }
  async webSocketClose(ws) { ws.serializeAttachment(null); }
  async webSocketError(ws) { ws.serializeAttachment(null); }
}
