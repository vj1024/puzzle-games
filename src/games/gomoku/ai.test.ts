import { describe, it, expect } from 'vitest';
import { chooseGomokuMove } from './ai';
import { createGomoku, gomokuRules, type GomokuPosition, type GomokuRule } from './engine';
import { forbiddenKind } from './renju';
import { at, positionOf } from './testUtils';
import type { Level } from '../board-common/types';

const LEVELS: Level[] = [1, 2, 3, 4, 5];
const fixed = { random: () => 0 };

/** 固定种子的伪随机（mulberry32） */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 每次调用推进 stepMs 的假时钟 */
function clock(stepMs: number) {
  let t = 0;
  return () => (t += stepMs);
}

describe('五子棋 AI', () => {
  it('空盘下天元', () => {
    for (const lv of LEVELS) expect(chooseGomokuMove(createGomoku('freestyle'), lv, fixed)).toBe(at(7, 7));
  });

  it('能成五就成五', () => {
    const p = positionOf('freestyle', [[7, 3], [7, 4], [7, 5], [7, 6]], [[0, 0], [0, 2], [2, 0], [14, 14]]);
    for (const lv of LEVELS) {
      const next = gomokuRules.play(p, chooseGomokuMove(p, lv, fixed))!;
      expect(gomokuRules.outcome(next)).toEqual({ winner: 0, reason: 'five' });
    }
  });

  it('必须挡住对方冲四', () => {
    const p = positionOf('freestyle', [[3, 2], [12, 0], [12, 4], [14, 8]], [[3, 3], [3, 4], [3, 5], [3, 6]]);
    for (const lv of [2, 3, 4, 5] as Level[]) {
      expect(chooseGomokuMove(p, lv, { ...fixed, now: clock(10) })).toBe(at(3, 7));
    }
  });

  it('连珠模式执黑不走禁手', () => {
    const p = positionOf('renju', [[7, 5], [7, 6], [5, 7], [6, 7]], [[0, 0], [0, 14], [14, 0], [14, 14]]);
    for (const lv of LEVELS) {
      const m = chooseGomokuMove(p, lv, { ...fixed, now: clock(10) });
      expect(m).not.toBe(at(7, 7));
      expect(forbiddenKind(p.cells, m)).toBeNull();
    }
  });

  it('5 档找到双四取胜点', () => {
    const p = positionOf(
      'freestyle',
      [[7, 4], [7, 5], [7, 6], [4, 7], [5, 7], [6, 7]],
      [[7, 3], [3, 7], [0, 0], [0, 14], [14, 0], [14, 14]],
    );
    expect(chooseGomokuMove(p, 5, fixed)).toBe(at(7, 7));
  });

  it('高档自对弈胜低档', () => {
    for (const strongPlays of [0, 1]) {
      const random = seeded(42 + strongPlays);
      let p: GomokuPosition = createGomoku('freestyle');
      while (!gomokuRules.outcome(p)) {
        const lv: Level = p.moves.length % 2 === strongPlays ? 3 : 1;
        p = gomokuRules.play(p, chooseGomokuMove(p, lv, { random }))!;
        expect(p).not.toBeNull();
      }
      expect(gomokuRules.outcome(p)?.winner).toBe(strongPlays);
    }
  }, 60_000);

  it('时限内返回', () => {
    const p = positionOf('freestyle', [[7, 7], [8, 8], [6, 8]], [[7, 8], [8, 7], [6, 6]]);
    const m = chooseGomokuMove(p, 4, { ...fixed, now: clock(200) });
    expect(gomokuRules.play(p, m)).not.toBeNull();
  });

  it('返回的永远是合法点', () => {
    for (const rule of ['freestyle', 'renju'] as GomokuRule[]) {
      const random = seeded(7);
      let p = createGomoku(rule);
      while (p.moves.length < 20) {
        const next = gomokuRules.play(p, Math.floor(random() * 225));
        if (next && !gomokuRules.outcome(next)) p = next;
      }
      for (const lv of LEVELS) {
        const m = chooseGomokuMove(p, lv, { random, now: clock(50) });
        expect(gomokuRules.play(p, m)).not.toBeNull();
      }
    }
  });

  it('中盘实际耗时（只打印）', () => {
    const p = positionOf(
      'freestyle',
      [[7, 7], [8, 8], [6, 8], [9, 7], [7, 9], [5, 6]],
      [[7, 8], [8, 7], [6, 6], [9, 9], [8, 6], [10, 8]],
    );
    for (const lv of LEVELS) {
      const t0 = performance.now();
      chooseGomokuMove(p, lv);
      console.log(`level ${lv}: ${(performance.now() - t0).toFixed(0)} ms`);
    }
  }, 20_000);
});
