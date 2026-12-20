import { describe, it, expect } from 'vitest';
import { createGo, goRules, type GoPosition } from './engine';
import { deadFromOwnership, fromGtp, moveQuery, ownershipQuery, pickMove, toGtp, type KataGoResponse } from './katagoQuery';
import { positionFrom, pt } from './testUtils';

/** 策略：给定 [下标, 概率]，其余为 0，最后一位是停一手 */
function policyOf(size: number, entries: [number, number][], pass = 0): number[] {
  const p = Array(size * size + 1).fill(0);
  for (const [i, v] of entries) p[i] = v;
  p[size * size] = pass;
  return p;
}

describe('KataGo 查询', () => {
  it('toGtp/fromGtp 互逆且跳过 I', () => {
    expect(toGtp(pt(0, 8, 19), 19)).toBe('J19');
    expect(toGtp(pt(18, 0, 19), 19)).toBe('A1');
    expect(toGtp(pt(0, 7, 19), 19)).toBe('H19');
    for (const i of [0, 40, 80]) expect(fromGtp(toGtp(i, 9), 9)).toEqual({ type: 'play', index: i });
    expect(fromGtp('pass', 9)).toEqual({ type: 'pass' });
  });

  it('moveQuery 带上着法序列、规则和各档的访问数与时限', () => {
    let p = createGo(9);
    p = goRules.play(p, { type: 'play', index: pt(4, 4, 9) })!;
    p = goRules.play(p, { type: 'pass' })!;
    const q = moveQuery('a', p, 1);
    expect(q).toMatchObject({ id: 'a', moves: [['B', 'E5'], ['W', 'pass']], rules: 'chinese', komi: 7.5, boardXSize: 9, boardYSize: 9 });
    expect([1, 2, 3].map(l => moveQuery('a', p, l as 1 | 2 | 3).maxVisits)).toEqual([1, 1, 1]);
    expect(moveQuery('a', p, 1).includePolicy).toBe(true);
    expect(moveQuery('a', p, 4)).toMatchObject({ maxVisits: 50, overrideSettings: { maxTime: 2 } });
    expect(moveQuery('a', p, 5)).toMatchObject({ maxVisits: 300, overrideSettings: { maxTime: 5 } });
    // 所有查询都有时间上限，引擎就绪后的短超时才站得住
    expect(ownershipQuery('b', p)).toMatchObject({ id: 'b', maxVisits: 50, includeOwnership: true, overrideSettings: { maxTime: 3 } });
  });

  it('pickMove 3 档取策略最大', () => {
    const res: KataGoResponse = { id: 'x', policy: policyOf(9, [[10, 0.2], [40, 0.5], [70, 0.3]]) };
    expect(pickMove(res, createGo(9), 3, () => 0.99)).toEqual({ type: 'play', index: 40 });
  });

  it('pickMove 1 档只在前 20 名里选，停一手不参与采样', () => {
    const entries: [number, number][] = Array.from({ length: 30 }, (_, i) => [i, (30 - i) / 1000]);
    const res: KataGoResponse = { id: 'x', policy: policyOf(9, entries, 0.02) };
    for (const r of [0, 0.3, 0.6, 0.9999]) {
      const m = pickMove(res, createGo(9), 1, () => r);
      expect(m.type).toBe('play');
      expect(m.type === 'play' && m.index).toBeLessThan(20);
    }
  });

  it('pickMove 1、2 档：停一手是策略最大值时直接停一手', () => {
    const entries: [number, number][] = Array.from({ length: 30 }, (_, i) => [i, 0.01]);
    const res: KataGoResponse = { id: 'x', policy: policyOf(9, entries, 0.7) };
    for (const level of [1, 2] as const) {
      for (const r of [0, 0.5, 0.9999]) expect(pickMove(res, createGo(9), level, () => r)).toEqual({ type: 'pass' });
    }
  });

  it('pickMove 4/5 档按 moveInfos 顺序', () => {
    const res: KataGoResponse = { id: 'x', moveInfos: [{ move: 'C3', order: 1 }, { move: 'E5', order: 0 }] };
    expect(pickMove(res, createGo(9), 5, Math.random)).toEqual({ type: 'play', index: pt(4, 4, 9) });
  });

  it('pickMove 跳过本项目规则下的非法点', () => {
    // 劫：黑刚提劫，白在 (1,1) 立即回提非法
    const p0 = positionFrom(9, ['.XO', 'XO.O', '.XO']);
    const p = goRules.play(p0, { type: 'play', index: pt(1, 2, 9) })!;
    const res: KataGoResponse = { id: 'x', policy: policyOf(9, [[pt(1, 1, 9), 0.9], [pt(8, 8, 9), 0.1]]) };
    expect(pickMove(res, p, 3, () => 0)).toEqual({ type: 'play', index: pt(8, 8, 9) });
  });

  it('全部非法时停一手', () => {
    const p = goRules.play(createGo(9), { type: 'play', index: 0 })!;
    const res: KataGoResponse = { id: 'x', moveInfos: [{ move: 'A9', order: 0 }] };
    expect(pickMove(res, p, 4, Math.random)).toEqual({ type: 'pass' });
  });

  it('deadFromOwnership 按块判断', () => {
    const p: GoPosition = positionFrom(9, ['XX.......', '........O']);
    const own = Array(81).fill(0);
    own[0] = -0.9; own[1] = -0.9; own[pt(1, 8, 9)] = 0.2;
    expect(deadFromOwnership(p, own).sort()).toEqual([0, 1]);
    own[0] = -0.2; own[1] = -0.2;
    expect(deadFromOwnership(p, own)).toEqual([]);
    own[pt(1, 8, 9)] = -0.8; // 归白：白子活
    expect(deadFromOwnership(p, own)).toEqual([]);
    own[pt(1, 8, 9)] = 0.8;  // 归黑：白子死
    expect(deadFromOwnership(p, own)).toEqual([pt(1, 8, 9)]);
  });
});
