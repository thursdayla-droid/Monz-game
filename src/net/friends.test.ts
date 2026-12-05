import { describe, expect, it } from 'vitest';
import { fixFriends } from './friends';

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
});
