import { describe, expect, it } from 'vitest';
import { cleanName, fixFriends, friends, NAME_MAX, updateFriendNames } from './friends';

describe('フレンドの 保存(2026-12-05)', () => {
  it('はじめは 8けたの 番号を 作る', () => {
    const d = fixFriends(null);
    expect(d.id).toMatch(/^[1-9]\d{7}$/);
    expect(d.list).toEqual([]);
  });
  it('こわれた ものは すてて 読める', () => {
    const d = fixFriends({ id: '12345678', list: [{ id: '87654321', name: 'A' }, { id: 'x' }, null], reqs: 'bad', sent: ['11112222', 3] });
    expect(d.id).toBe('12345678');
    expect(d.list).toEqual([{ id: '87654321', name: 'A' }]);
    expect(d.reqs).toEqual([]);
    expect(d.sent).toEqual(['11112222']);
  });
  it('自分で 決めた 名前(2026-12-07)。古い 保存は 名前 なし・長い 名前は 切る', () => {
    expect(fixFriends({ id: '12345678' }).name).toBeUndefined();
    expect(fixFriends({ id: '12345678', name: '  たろう ' }).name).toBe('たろう');
    expect(fixFriends({ id: '12345678', name: '   ' }).name).toBeUndefined();
    expect([...cleanName('あ'.repeat(30))].length).toBe(NAME_MAX);
    expect(cleanName(5)).toBe('');
  });
  it('フレンドが 名前を かえたら 新しく なる(2026-12-10)。??? や 空 では かえない', () => {
    const d = friends();
    d.list.push({ id: '22223333', name: 'SNEK' });
    updateFriendNames([{ id: '22223333', name: 'たろう' }, { id: '99998888', name: 'しらない' }]);
    expect(d.list.find((f) => f.id === '22223333')?.name).toBe('たろう');
    expect(d.list.some((f) => f.id === '99998888')).toBe(false);
    updateFriendNames([{ id: '22223333', name: '???' }, { id: '22223333', name: '' }]);
    expect(d.list.find((f) => f.id === '22223333')?.name).toBe('たろう');
  });
});
