import { describe, it, expect } from 'vitest';
import { forbiddenKind } from './renju';
import { at, board } from './testUtils';

type RC = [number, number];
const check = (blacks: RC[], p: RC, whites: RC[] = []) => forbiddenKind(board(blacks, whites), at(...p));

describe('连珠禁手', () => {
  it('三三', () => {
    expect(check([[7, 5], [7, 6], [5, 7], [6, 7]], [7, 7])).toBe('double-three');
  });

  it('四四（两条线）', () => {
    expect(check([[7, 4], [7, 5], [7, 6], [4, 7], [5, 7], [6, 7]], [7, 7])).toBe('double-four');
  });

  it('四四（同一条线 X.XXX.X）', () => {
    expect(check([[7, 3], [7, 5], [7, 6], [7, 9]], [7, 7])).toBe('double-four');
  });

  it('长连', () => {
    expect(check([[7, 2], [7, 3], [7, 4], [7, 5], [7, 7]], [7, 6])).toBe('overline');
  });

  it('五连优先于禁手', () => {
    expect(check([[7, 3], [7, 4], [7, 5], [7, 6], [5, 7], [6, 7], [8, 7]], [7, 7])).toBeNull();
  });

  it('四三不是禁手', () => {
    expect(check([[7, 4], [7, 5], [7, 6], [5, 7], [6, 7]], [7, 7])).toBeNull();
  });

  it('被挡住的三不算活三', () => {
    expect(check([[7, 5], [7, 6], [5, 7], [6, 7]], [7, 7], [[7, 4]])).toBeNull();
  });

  it('假禁手：成活四点本身是长连禁手时不算三', () => {
    const base: RC[] = [[7, 5], [7, 6], [5, 7], [6, 7], [2, 7]];
    const row8: RC[] = [[8, 4], [8, 5], [8, 6], [8, 8], [8, 9], [8, 10]];
    expect(check([...base, ...row8], [7, 7])).toBeNull();
    expect(check(base, [7, 7])).toBe('double-three');
  });
});
