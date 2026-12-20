import { describe, it, expect } from 'vitest';
import { GOMOKU_SIZE, createGomoku, forbiddenPoints, gomokuRules, winningLine, type GomokuPosition, type Stone } from './engine';
import { at, playAll } from './testUtils';

const { play, outcome, toMove } = gomokuRules;

/** 黑按 blacks 走，白在远处随便走，最后一手是黑 */
function blackLine(rule: 'freestyle' | 'renju', blacks: number[]) {
  const whites = [at(0, 0), at(0, 2), at(0, 4), at(0, 6), at(0, 8), at(0, 10), at(0, 12), at(14, 0), at(14, 2)];
  const seq: number[] = [];
  blacks.forEach((b, i) => { seq.push(b); if (i < blacks.length - 1) seq.push(whites[i]); });
  return playAll(rule, seq);
}

describe('forbiddenPoints', () => {
  // 黑 (7,6)(7,8)(6,7)(8,7)：(7,7) 是三三
  const moves = [at(7, 6), at(0, 0), at(7, 8), at(0, 2), at(6, 7), at(0, 4), at(8, 7), at(0, 6)];

  it('连珠规则轮到黑棋时列出禁手点及种类', () => {
    expect(forbiddenPoints(playAll('renju', moves))).toEqual(new Map([[at(7, 7), 'double-three']]));
  });

  it('无禁手规则或轮到白棋时为空', () => {
    expect(forbiddenPoints(playAll('freestyle', moves)).size).toBe(0);
    expect(forbiddenPoints(playAll('renju', [...moves, at(14, 14)])).size).toBe(0);
  });
});

describe('winningLine', () => {
  it('返回最后一手所在的五连（含长连）', () => {
    // 黑 (7,3)~(7,7)，白下在第 9 行
    const p = playAll('freestyle', [at(7, 3), at(9, 3), at(7, 4), at(9, 4), at(7, 5), at(9, 5), at(7, 6), at(9, 6), at(7, 7)]);
    expect(winningLine(p)).toEqual([at(7, 3), at(7, 4), at(7, 5), at(7, 6), at(7, 7)]);
    expect(winningLine(createGomoku('freestyle'))).toEqual([]);
    const notYet = playAll('freestyle', [at(7, 3), at(9, 3)]);
    expect(winningLine(notYet)).toEqual([]);
  });

  it('连珠规则下黑棋长连不是获胜线', () => {
    // 黑 (7,2)(7,3)(7,4) + (7,6)(7,7)，最后下 (7,5) 成六连
    const p = playAll('renju', [at(7, 2), at(0, 0), at(7, 3), at(0, 2), at(7, 4), at(0, 4), at(7, 6), at(0, 6), at(7, 7), at(0, 8), at(7, 5)]);
    expect(gomokuRules.outcome(p)?.reason).toBe('forbidden');
    expect(winningLine(p)).toEqual([]);
  });
});

describe('五子棋规则', () => {
  it('落在已有棋子上或越界返回 null', () => {
    const p = playAll('freestyle', [at(7, 7)]);
    expect(play(p, at(7, 7))).toBeNull();
    expect(play(p, -1)).toBeNull();
    expect(play(p, GOMOKU_SIZE * GOMOKU_SIZE)).toBeNull();
    expect(play(p, 1.5)).toBeNull();
  });

  it('终局后再落子返回 null', () => {
    const p = blackLine('freestyle', [at(7, 3), at(7, 4), at(7, 5), at(7, 6), at(7, 7)]);
    expect(outcome(p)).not.toBeNull();
    expect(play(p, at(10, 10))).toBeNull();
  });

  it('四个方向连五获胜', () => {
    const lines = [
      [0, 1, 2, 3, 4].map(i => at(7, 3 + i)),
      [0, 1, 2, 3, 4].map(i => at(3 + i, 7)),
      [0, 1, 2, 3, 4].map(i => at(3 + i, 3 + i)),
      [0, 1, 2, 3, 4].map(i => at(3 + i, 11 - i)),
    ];
    for (const line of lines) {
      expect(outcome(blackLine('freestyle', line))).toEqual({ winner: 0, reason: 'five' });
    }
  });

  it('未成五时没有结果', () => {
    expect(outcome(blackLine('freestyle', [at(7, 3), at(7, 4), at(7, 5), at(7, 6)]))).toBeNull();
  });

  it('无禁手：黑长连也算胜', () => {
    const p = blackLine('freestyle', [at(7, 2), at(7, 3), at(7, 4), at(7, 6), at(7, 7), at(7, 5)]);
    expect(outcome(p)).toEqual({ winner: 0, reason: 'five' });
  });

  it('连珠：黑长连判负', () => {
    const p = blackLine('renju', [at(7, 2), at(7, 3), at(7, 4), at(7, 6), at(7, 7), at(7, 5)]);
    expect(outcome(p)).toEqual({ winner: 1, reason: 'forbidden' });
  });

  it('连珠：白长连获胜', () => {
    const blacks = [at(1, 1), at(1, 3), at(1, 5), at(1, 7), at(1, 9), at(3, 1), at(3, 3)];
    const whites = [at(7, 2), at(7, 3), at(7, 4), at(7, 6), at(7, 7), at(7, 5)];
    const seq: number[] = [];
    whites.forEach((w, i) => seq.push(blacks[i], w));
    expect(outcome(playAll('renju', seq))).toEqual({ winner: 1, reason: 'five' });
  });

  it('连珠：黑走三三判负；无禁手下同样的三三不判负', () => {
    const blacks = [at(7, 5), at(7, 6), at(5, 7), at(6, 7), at(7, 7)];
    expect(outcome(blackLine('renju', blacks))).toEqual({ winner: 1, reason: 'forbidden' });
    expect(outcome(blackLine('freestyle', blacks))).toBeNull();
  });

  it('下满无五连判和', () => {
    const cells: Stone[] = Array(GOMOKU_SIZE * GOMOKU_SIZE).fill(0);
    const blacks: number[] = [];
    const whites: number[] = [];
    for (let r = 0; r < GOMOKU_SIZE; r++) {
      for (let c = 0; c < GOMOKU_SIZE; c++) {
        const s = ((c >> 1) + r) % 2 === 0 ? 1 : 2;
        cells[at(r, c)] = s;
        (s === 1 ? blacks : whites).push(at(r, c));
      }
    }
    expect([blacks.length, whites.length]).toEqual([113, 112]);
    const moves: number[] = [];
    blacks.forEach((b, i) => { moves.push(b); if (i < whites.length) moves.push(whites[i]); });
    const p: GomokuPosition = { rule: 'freestyle', cells, moves };
    expect(outcome(p)).toEqual({ winner: null, reason: 'board-full' });
  });

  it('toMove：空盘为 0，下一手后为 1', () => {
    expect(toMove(createGomoku('freestyle'))).toBe(0);
    expect(toMove(playAll('freestyle', [at(7, 7)]))).toBe(1);
  });
});
