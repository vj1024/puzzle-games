import { describe, it, expect } from 'vitest';
import { goRules, type GoPosition } from './engine';
import { scoreArea } from './scoring';
import { positionFrom, pt } from './testUtils';

const S = 9;
const walls = Array(9).fill('...X.O...');

function toScoring(p: GoPosition): GoPosition {
  return goRules.play(goRules.play(p, { type: 'pass' })!, { type: 'pass' })!;
}

describe('数子', () => {
  it('9 路简单终局：黑 = 子 + 地，白 = 子 + 地 + 7.5', () => {
    const p = positionFrom(S, walls);
    const { score, owner } = scoreArea(p.cells, S, []);
    expect(score).toEqual({ black: 36, white: 43.5 });
    expect(owner[pt(0, 4, S)]).toBe(0); // 中间一列是单官
  });

  it('死子算对方的地', () => {
    const rows = [...walls];
    rows[0] = '...X.O.X.';
    const p = positionFrom(S, rows);
    expect(scoreArea(p.cells, S, []).score).toEqual({ black: 37, white: 16.5 });
    const { score, owner } = scoreArea(p.cells, S, [pt(0, 7, S)]);
    expect(score).toEqual({ black: 36, white: 43.5 });
    expect(owner[pt(0, 7, S)]).toBe(2);
    expect(owner[pt(0, 8, S)]).toBe(2);
  });

  it('双活单官不计', () => {
    const p = positionFrom(S, ['X.O']);
    expect(scoreArea(p.cells, S, []).owner[pt(0, 1, S)]).toBe(0);
  });

  it('点目：toggleDead 切换整块死活', () => {
    const rows = [...walls];
    rows[0] = '...X.O.XX';
    let p = toScoring(positionFrom(S, rows));
    p = goRules.play(p, { type: 'toggleDead', index: pt(0, 7, S) })!;
    expect([...p.dead].sort()).toEqual([pt(0, 7, S), pt(0, 8, S)].sort());
    p = goRules.play(p, { type: 'toggleDead', index: pt(0, 8, S) })!;
    expect(p.dead).toEqual([]);
    expect(goRules.play(p, { type: 'toggleDead', index: pt(0, 6, S) })).toBeNull(); // 空点
  });

  it('点目：setDead 只保留有子的点', () => {
    const p = toScoring(positionFrom(S, walls));
    expect(goRules.play(p, { type: 'setDead', dead: [pt(0, 3, S), pt(0, 0, S)] })!.dead).toEqual([pt(0, 3, S)]);
  });

  it('score 着法结束对局', () => {
    const rows = [...walls];
    rows[0] = '...X.O.X.';
    let p = toScoring(positionFrom(S, rows));
    p = goRules.play(p, { type: 'setDead', dead: [pt(0, 7, S)] })!;
    p = goRules.play(p, { type: 'score' })!;
    expect(p.phase).toBe('ended');
    expect(p.score).toEqual({ black: 36, white: 43.5 });
    expect(goRules.outcome(p)).toEqual({ winner: 1, reason: 'score' });
    expect(goRules.play(p, { type: 'pass' })).toBeNull();
  });
});
