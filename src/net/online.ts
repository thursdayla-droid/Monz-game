/**
 * オンライン(2026-12-03 企画者「オンライン できるように しようか」→ Cloudflare・冒険を 最大 4人で)。
 * 部屋(4けたの 番号)に つないで、送った 内容を 同じ 部屋の 人に くばる だけ。受付は server/worker.js。
 * 部屋は 場面が かわっても つないだ まま(ぬける を 押すか、アプリを とじるまで)
 */
export const ONLINE_URL = 'wss://monz-online.monz-39da16.workers.dev';
export const ROOM_MAX = 4;

export type Member = { id: number; name: string };
export type NetError = 'used' | 'none' | 'full' | 'net';

type Listener = (from: number, d: Record<string, unknown>) => void;

export class OnlineRoom {
  id = 0;
  host = 0;
  members = new Map<number, Member>();
  closed = false;
  private listeners = new Set<Listener>();
  private changes = new Set<() => void>();

  private constructor(
    private ws: WebSocket,
    readonly code: string,
  ) {}

  /** 部屋を 作る(create)・入る。つながったら 部屋、だめなら 理由 */
  static open(code: string, create: boolean, name: string): Promise<OnlineRoom | NetError> {
    const base = (window as { __MONZ_NET?: string }).__MONZ_NET ?? ONLINE_URL;
    return new Promise((done) => {
      let ws: WebSocket;
      try {
        ws = new WebSocket(`${base}/room/${code}?name=${encodeURIComponent(name)}${create ? '&create=1' : ''}`);
      } catch {
        done('net');
        return;
      }
      const r = new OnlineRoom(ws, code);
      let first = true;
      const timer = window.setTimeout(() => {
        if (!first) return;
        first = false;
        ws.close();
        done('net');
      }, 8000);
      ws.onmessage = (ev) => {
        let m: Record<string, unknown>;
        try {
          m = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        if (first) {
          first = false;
          window.clearTimeout(timer);
          if (m.t === 'error') return done((m.why as NetError) ?? 'net');
          if (m.t !== 'hello') return done('net');
          r.id = m.id as number;
          r.host = m.host as number;
          for (const p of m.members as Member[]) r.members.set(p.id, p);
          done(r);
          return;
        }
        if (m.t === 'join') {
          r.members.set(m.id as number, { id: m.id as number, name: String(m.name ?? '') });
          r.host = m.host as number;
          r.changes.forEach((f) => f());
        } else if (m.t === 'leave') {
          r.members.delete(m.id as number);
          r.host = m.host as number;
          r.listeners.forEach((f) => f(m.id as number, { t: 'bye' }));
          r.changes.forEach((f) => f());
        } else if (typeof m.from === 'number' && m.d && typeof m.d === 'object') {
          r.listeners.forEach((f) => f(m.from as number, m.d as Record<string, unknown>));
        }
      };
      ws.onclose = () => {
        window.clearTimeout(timer);
        if (first) {
          first = false;
          done('net');
          return;
        }
        r.closed = true;
        r.members.clear();
        if (current === r) current = null;
        r.changes.forEach((f) => f());
      };
    });
  }

  get isHost(): boolean {
    return this.id === this.host;
  }

  send(d: Record<string, unknown>, to = 0): void {
    if (this.closed || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify(to ? { ...d, to } : d));
  }

  on(f: Listener): () => void {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }

  onChange(f: () => void): () => void {
    this.changes.add(f);
    return () => this.changes.delete(f);
  }

  leave(): void {
    this.closed = true;
    try {
      this.ws.close();
    } catch {
      /* もう 切れて いる */
    }
    if (current === this) current = null;
    this.changes.forEach((f) => f());
  }
}

let current: OnlineRoom | null = null;
/** いま 入って いる 部屋(なければ null) */
export const curRoom = (): OnlineRoom | null => (current && !current.closed ? current : null);
export const setRoom = (r: OnlineRoom | null): void => {
  if (current && current !== r) current.leave();
  current = r;
};

/** 部屋の 番号(4けた。0 から 始まらない) */
export const newCode = (): string => String(1000 + Math.floor(Math.random() * 9000));

export const NET_ERROR_TEXT: Record<NetError, string> = {
  used: 'その 番号は 使われて いる',
  none: 'その 番号の 部屋は ない',
  full: '部屋が いっぱい（4人まで）',
  net: 'つながらなかった。電波を たしかめて もう一度',
};
