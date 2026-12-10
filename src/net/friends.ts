/**
 * フレンド(2026-12-05 企画者「フレンド機能。お世話画面から。部屋を 作ったら フレンドを 招待。オンラインか 分かる。
 * 招待すると その人の 画面に 招待されました。行くか 行かないか 選べる」)。
 * - 1人 1つの 番号(8けた)。相手の 番号を 入れて 申請 → 相手が「OK」で フレンド
 * - アプリを 開いて いる 間は 受付(server/worker.js の Hub)に つなぐ = オンライン
 * - 保存は 'monz:friends'(お世話の 保存とは べつ。「最初から」でも 番号と フレンドは のこる)
 */
import { ONLINE_URL } from './online';
import { loadLife } from '../core/lifeSave';

export type Friend = { id: string; name: string };
/** name = 自分で 決めた 名前(2026-12-07 企画者「フレンドの 画面で 自分の 名前 変えられる ように。モンスターの 名前だと みんな 分かりにくい」)。なければ 相棒の MONZ の 名前 */
export type FriendData = { id: string; list: Friend[]; reqs: Friend[]; sent: string[]; name?: string };
/** 名前の 長さ(文字) */
export const NAME_MAX = 12;
/** 招待の 種類: adv = 冒険・rumble = MONZ RUMBLE */
export type InviteMode = 'adv' | 'rumble';
export type Invite = { from: string; name: string; mode: InviteMode; code: string };

const KEY = 'monz:friends';
export const FRIEND_MAX = 50;

const newId = (): string => {
  let s = String(1 + Math.floor(Math.random() * 9));
  for (let i = 0; i < 7; i++) s += Math.floor(Math.random() * 10);
  return s;
};
const isId = (x: unknown): x is string => typeof x === 'string' && /^\d{8}$/.test(x);
const fixF = (x: unknown): Friend | null => {
  const o = x as Friend | null;
  return o && isId(o.id) ? { id: o.id, name: String(o.name ?? '').slice(0, 24) } : null;
};

/** 古い 保存・こわれた 保存も 読める */
export function fixFriends(raw: unknown): FriendData {
  const d = (raw ?? {}) as Partial<FriendData>;
  const arr = (a: unknown) => (Array.isArray(a) ? a.map(fixF).filter((x): x is Friend => !!x) : []);
  return {
    id: isId(d.id) ? d.id : newId(),
    list: arr(d.list).slice(0, FRIEND_MAX),
    reqs: arr(d.reqs).slice(0, 20),
    sent: Array.isArray(d.sent) ? d.sent.filter(isId).slice(-20) : [],
    ...(cleanName(d.name) ? { name: cleanName(d.name) } : {}),
  };
}

let data: FriendData | null = null;
export function friends(): FriendData {
  if (data) return data;
  let raw: unknown = null;
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    raw = null;
  }
  data = fixFriends(raw);
  save();
  return data;
}
function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* 保存 できない 時は その場 だけ */
  }
}

/** 名前を ととのえる(前後の 空白・改行を とる。長すぎる 分は 切る) */
export function cleanName(x: unknown): string {
  return typeof x === 'string' ? [...x.replace(/[\u0000-\u001f]/g, '').trim()].slice(0, NAME_MAX).join('') : '';
}

/** 自分の 名前を 決める(空 = 相棒の MONZ の 名前に もどす)。つなぎ直して フレンド・ランキングにも 新しい 名前を 出す */
export function setMyName(n: string): void {
  const d = friends();
  const v = cleanName(n);
  if (v) d.name = v;
  else delete d.name;
  save();
  if (ws) {
    const old = ws;
    ws = null;
    ready = false;
    old.close();
    connect();
  }
  changed();
}

/** フレンドの 名前を 新しく する(ランキングで 届いた 名前。相手が 名前を かえた 時) */
export function updateFriendNames(list: Friend[]): void {
  const d = friends();
  let ch = false;
  for (const e of list) {
    const f = d.list.find((x) => x.id === e.id);
    const n = String(e.name ?? '').slice(0, 24);
    if (f && n && n !== '???' && f.name !== n) (f.name = n), (ch = true);
  }
  if (ch) (save(), changed());
}

/** 自分の 名前(決めた 名前。なければ 相棒の MONZ の 名前) */
export function myName(): string {
  const own = friends().name;
  if (own) return own;
  try {
    const life = loadLife();
    const m = life.monz.find((x) => x.uid === life.activeMonz) ?? life.monz[0];
    return (m?.name || 'MONZ').slice(0, 24);
  } catch {
    return 'MONZ';
  }
}

// ---------------- 受付と つなぐ ----------------
let ws: WebSocket | null = null;
let ready = false;
let retry = 0;
let started = false;
const onlineIds = new Set<string>();
const changes = new Set<() => void>();
const inviteListeners = new Set<(v: Invite) => void>();
const notes = new Set<(text: string) => void>();
const changed = () => changes.forEach((f) => f());
/** つながった 時(ランキングの 記録を 送る など) */
const opens = new Set<() => void>();
/** 受付から とどいた ほかの 知らせ(ランキング など) */
const others = new Set<(m: Record<string, unknown>) => void>();
export function onHubOpen(f: () => void): () => void {
  opens.add(f);
  return () => opens.delete(f);
}
export function onHubMessage(f: (m: Record<string, unknown>) => void): () => void {
  others.add(f);
  return () => others.delete(f);
}
/** 受付へ 送る(つながって いなければ false) */
export function hubSend(m: Record<string, unknown>): boolean {
  return send(m);
}

/** 画面を 書きなおす 合図(フレンド・申請・オンライン が 変わった) */
export function onFriends(f: () => void): () => void {
  changes.add(f);
  return () => changes.delete(f);
}
/** 招待が とどいた */
export function onInvite(f: (v: Invite) => void): () => void {
  inviteListeners.add(f);
  return () => inviteListeners.delete(f);
}
/** 小さい お知らせ(「〇〇と フレンドに なった」など) */
export function onFriendNote(f: (text: string) => void): () => void {
  notes.add(f);
  return () => notes.delete(f);
}
const note = (t: string) => notes.forEach((f) => f(t));

export const isOnline = (id: string): boolean => onlineIds.has(id);
export const hubReady = (): boolean => ready;

/** アプリを 開いた 時に 1回(つなぎ直しは 自動) */
export function startFriends(): void {
  if (started) return;
  started = true;
  friends();
  connect();
  // 30秒 ごとに フレンドの オンラインを 聞く
  window.setInterval(() => ask(), 30000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !ws) connect();
  });
}

function connect(): void {
  if (ws) return;
  const base = (window as { __MONZ_NET?: string }).__MONZ_NET ?? ONLINE_URL;
  const d = friends();
  let s: WebSocket;
  try {
    s = new WebSocket(`${base}/hub?id=${d.id}&name=${encodeURIComponent(myName())}`);
  } catch {
    return later();
  }
  ws = s;
  s.onopen = () => {
    ready = true;
    retry = 0;
    ask();
    changed();
    opens.forEach((f) => f());
  };
  s.onmessage = (ev) => {
    let m: Record<string, unknown>;
    try {
      m = JSON.parse(String(ev.data));
    } catch {
      return;
    }
    got(m);
  };
  s.onclose = () => {
    if (ws === s) {
      ws = null;
      ready = false;
      onlineIds.clear();
      changed();
      later();
    }
  };
  s.onerror = () => s.close();
}
function later(): void {
  retry = Math.min(retry + 1, 6);
  window.setTimeout(() => {
    if (!ws && document.visibilityState !== 'hidden') connect();
  }, 2000 * retry);
}
function send(m: Record<string, unknown>): boolean {
  if (!ws || !ready) return false;
  ws.send(JSON.stringify(m));
  return true;
}
const to = (id: string, d: Record<string, unknown>) => send({ t: 'to', to: id, d });

/** フレンドの オンラインを 聞く */
export function ask(): void {
  const ids = friends().list.map((f) => f.id);
  if (ids.length) send({ t: 'ask', ids });
}

function got(m: Record<string, unknown>): void {
  const d = friends();
  if (m.t === 'on' && Array.isArray(m.ids)) {
    onlineIds.clear();
    for (const x of m.ids) if (isId(x)) onlineIds.add(x);
    // 2026-12-10 フレンドの 今の 名前(相手が 名前を かえた 時。企画者「フレンドの 名前が 更新されて ない」)
    if (m.names && typeof m.names === 'object') updateFriendNames(Object.entries(m.names as Record<string, unknown>).map(([id, name]) => ({ id, name: String(name ?? '') })));
    return changed();
  }
  if (m.t === 'off') {
    if (isId(m.to)) onlineIds.delete(m.to);
    changed();
    if (m.k === 'inv') note('フレンドが オフラインに なった');
    return;
  }
  if (m.t !== 'from' || !isId(m.from)) {
    others.forEach((f) => f(m));
    return;
  }
  const from: Friend = { id: m.from, name: String(m.name ?? '').slice(0, 24) || '???' };
  const k = (m.d as Record<string, unknown> | undefined)?.k;
  const body = (m.d ?? {}) as Record<string, unknown>;
  onlineIds.add(from.id);
  const known = d.list.find((f) => f.id === from.id);
  if (known && from.name !== '???' && known.name !== from.name) known.name = from.name;
  if (k === 'req') {
    // 申請: もう フレンド なら そのまま OK を 返す・こちらも 申請して いたら すぐ フレンド
    if (known) to(from.id, { k: 'ok' });
    else if (d.sent.includes(from.id)) {
      addFriend(from);
      to(from.id, { k: 'ok' });
    } else if (!d.reqs.some((f) => f.id === from.id)) {
      d.reqs.push(from);
      note(`${from.name} から フレンド申請`);
    }
  } else if (k === 'ok') {
    if (d.sent.includes(from.id) || known) {
      addFriend(from);
      note(`${from.name} と フレンドに なった！`);
    }
  } else if (k === 'no') {
    d.sent = d.sent.filter((x) => x !== from.id);
  } else if (k === 'del') {
    d.list = d.list.filter((f) => f.id !== from.id);
  } else if (k === 'inv' && known && (body.mode === 'adv' || body.mode === 'rumble') && /^\d{4}$/.test(String(body.code))) {
    const v: Invite = { from: from.id, name: from.name, mode: body.mode, code: String(body.code) };
    inviteListeners.forEach((f) => f(v));
  } else if (k === 'invNo') note(`${from.name} は 今は 行けない みたい`);
  else if (k === 'invBusy') note(`${from.name} は 今 あそんで いる ところ`);
  save();
  changed();
}

function addFriend(f: Friend): void {
  const d = friends();
  d.sent = d.sent.filter((x) => x !== f.id);
  d.reqs = d.reqs.filter((x) => x.id !== f.id);
  if (!d.list.some((x) => x.id === f.id) && d.list.length < FRIEND_MAX) d.list.push(f);
  save();
}

// ---------------- 画面から 使う ----------------
/** 番号を 入れて 申請。返す 文字 = 結果の 説明 */
export function requestFriend(id: string): string {
  const d = friends();
  if (!isId(id)) return '番号は 8けた';
  if (id === d.id) return 'それは 自分の 番号';
  if (d.list.some((f) => f.id === id)) return 'もう フレンド だよ';
  if (d.list.length >= FRIEND_MAX) return `フレンドは ${FRIEND_MAX}人 まで`;
  // 相手から 申請が 来て いれば その まま フレンド
  const r = d.reqs.find((f) => f.id === id);
  if (r) {
    acceptFriend(id);
    return `${r.name} と フレンドに なった！`;
  }
  if (!to(id, { k: 'req' })) return 'つながって いない。少し 待ってね';
  if (!d.sent.includes(id)) d.sent.push(id);
  save();
  return '申請を 送った！ 相手が OK すると フレンドに なるよ';
}
export function acceptFriend(id: string): void {
  const d = friends();
  const r = d.reqs.find((f) => f.id === id);
  if (!r) return;
  addFriend(r);
  to(id, { k: 'ok' });
  ask();
  changed();
}
export function declineFriend(id: string): void {
  const d = friends();
  d.reqs = d.reqs.filter((f) => f.id !== id);
  to(id, { k: 'no' });
  save();
  changed();
}
export function removeFriend(id: string): void {
  const d = friends();
  d.list = d.list.filter((f) => f.id !== id);
  to(id, { k: 'del' });
  save();
  changed();
}
/** 部屋に 招待 */
export function inviteFriend(id: string, mode: InviteMode, code: string): boolean {
  return to(id, { k: 'inv', mode, code });
}
/** 招待への 返事(行かない・今は あそび中) */
export function answerInvite(v: Invite, k: 'invNo' | 'invBusy'): void {
  to(v.from, { k });
}
