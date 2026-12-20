import { describe, it, expect } from 'vitest';
import { captureInfo, createGo, goRules, playError, type GoMove, type GoPosition } from './engine';
import { zobristKey } from './zobrist';
import { positionFrom, pt } from './testUtils';

const S = 9;
const play = (p: GoPosition, r: number, c: number) => goRules.play(p, { type: 'play', index: pt(r, c, S) });
const pass: GoMove = { type: 'pass' };

describe('围棋规则', () => {
  it('提子', () => {
    const p = positionFrom(S, ['', '', '', '....X', '...XO', '....X']);
    const next = play(p, 4, 5)!;
    expect(next.cells[pt(4, 4, S)]).toBe(0);
    expect(next.captures).toEqual([1, 0]);
  });

  it('边角提子', () => {
    const next = play(positionFrom(S, ['OX']), 1, 0)!;
    expect(next.cells[pt(0, 0, S)]).toBe(0);
  });

  it('一次提两块', () => {
    const next = play(positionFrom(S, ['.OX', 'OX', 'X']), 0, 0)!;
    expect(next.cells[pt(0, 1, S)]).toBe(0);
    expect(next.cells[pt(1, 0, S)]).toBe(0);
    expect(next.captures).toEqual([2, 0]);
  });

  it('自杀非法', () => {
    expect(play(positionFrom(S, ['.O', 'OO']), 0, 0)).toBeNull();
  });

  it('看似自杀但能提子合法', () => {
    const next = play(positionFrom(S, ['.O', 'OX', 'X']), 0, 0);
    expect(next).not.toBeNull();
    expect(next!.cells[pt(1, 0, S)]).toBe(0);
  });

  it('打劫：不能立即回提，隔一手后可以', () => {
    const p = positionFrom(S, ['.XO', 'XO.O', '.XO']);
    const afterTake = play(p, 1, 2)!;
    expect(afterTake.cells[pt(1, 1, S)]).toBe(0);
    expect(play(afterTake, 1, 1)).toBeNull();
    const later = play(play(afterTake, 8, 8)!, 8, 0)!;
    const retake = play(later, 1, 1);
    expect(retake).not.toBeNull();
    expect(retake!.cells[pt(1, 2, S)]).toBe(0);
  });

  it('超级劫：重现以前出现过的全局局面的着法非法', () => {
    const p = positionFrom(S, ['', '', '', '....X', '...XO', '....X']);
    const after = play(p, 4, 5)!;
    const key = zobristKey(after.cells, S);
    const seen: GoPosition = { ...p, hashes: [...p.hashes, key] };
    expect(seen.hashes).toContain(key);
    expect(play(seen, 4, 5)).toBeNull();
  });

  it('playError 给出不能落子的原因', () => {
    expect(playError(positionFrom(S, ['.O', 'OO']), 0)).toBe('suicide');
    const p = positionFrom(S, ['.XO', 'XO.O', '.XO']);
    const afterTake = play(p, 1, 2)!;
    expect(playError(afterTake, pt(1, 1, S))).toBe('ko');
    expect(playError(afterTake, pt(0, 1, S))).toBe('occupied');
    expect(playError(afterTake, pt(8, 8, S))).toBeNull();
  });

  it('不能下在已有棋子上或越界', () => {
    const p = play(createGo(S), 4, 4)!;
    expect(play(p, 4, 4)).toBeNull();
    expect(goRules.play(p, { type: 'play', index: 81 })).toBeNull();
    expect(goRules.play(p, { type: 'play', index: -1 })).toBeNull();
  });

  it('toMove：停一手也换手', () => {
    const p = createGo(S);
    expect(goRules.toMove(p)).toBe(0);
    expect(goRules.toMove(goRules.play(p, pass)!)).toBe(1);
  });

  it('连续两次停一手进入点目，点目阶段不能落子', () => {
    const p = goRules.play(goRules.play(createGo(S), pass)!, pass)!;
    expect(p.phase).toBe('scoring');
    expect(play(p, 4, 4)).toBeNull();
    expect(goRules.play(p, pass)).toBeNull();
    expect(goRules.outcome(p)).toBeNull();
  });

  it('停一手后落子会清零连续停手计数', () => {
    const p = goRules.play(play(goRules.play(createGo(S), pass)!, 4, 4)!, pass)!;
    expect(p.phase).toBe('play');
    expect(p.passes).toBe(1);
  });

  it('resume 回到对局且 passes 清零', () => {
    const p = goRules.play(goRules.play(goRules.play(createGo(S), pass)!, pass)!, { type: 'resume' })!;
    expect(p.phase).toBe('play');
    expect(p.passes).toBe(0);
    expect(play(p, 4, 4)).not.toBeNull();
  });

  it('moveCount 只计落子和停一手，不计点目操作', () => {
    let p = play(createGo(S), 4, 4)!;
    p = goRules.play(goRules.play(p, pass)!, pass)!;
    p = goRules.play(p, { type: 'toggleDead', index: pt(4, 4, S) })!;
    p = goRules.play(p, { type: 'score' })!;
    expect(goRules.moveCount!(p)).toBe(3);
  });

  it('captureInfo：被提的子与围住它们的子', () => {
    const before = positionFrom(S, ['OX']);
    const after = play(before, 1, 0)!;
    expect(captureInfo(before, after)).toEqual({ captured: [0], attackers: [pt(0, 1, S), pt(1, 0, S)] });
    expect(captureInfo(createGo(S), play(createGo(S), 4, 4)!)).toBeNull();
  });

  it('点目阶段 awaitingHumans 为 true', () => {
    const p = createGo(S);
    expect(goRules.awaitingHumans!(p)).toBe(false);
    expect(goRules.awaitingHumans!(goRules.play(goRules.play(p, pass)!, pass)!)).toBe(true);
  });

  it('点目着法在对局阶段非法', () => {
    const p = createGo(S);
    expect(goRules.play(p, { type: 'score' })).toBeNull();
    expect(goRules.play(p, { type: 'resume' })).toBeNull();
    expect(goRules.play(p, { type: 'toggleDead', index: 0 })).toBeNull();
  });
});
