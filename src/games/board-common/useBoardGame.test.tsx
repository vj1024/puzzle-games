import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { RecordsProvider, useRecords } from '../../store/RecordsContext';
import { useBoardGame } from './useBoardGame';
import { AI_CANCELLED } from './aiClient';
import type { GameConfig, Level, MoveSource, Rules } from './types';

type P = number[];

const fakeRules: Rules<P, number> = {
  toMove: p => (p.length % 2) as 0 | 1,
  play: (p, m) => (m < 0 || p.includes(m) ? null : [...p, m]),
  outcome: p => (p.length >= 5 ? { winner: ((p.length - 1) % 2) as 0 | 1, reason: 'five' } : null),
};

class FakeAi implements MoveSource<P, number> {
  calls: [P, Level][] = [];
  cancels = 0;
  disposes = 0;
  private pending: { resolve: (m: number) => void; reject: (e: Error) => void }[] = [];
  request(p: P, level: Level) {
    this.calls.push([p, level]);
    return new Promise<number>((resolve, reject) => this.pending.push({ resolve, reject }));
  }
  cancel() { this.cancels++; }
  dispose() { this.disposes++; }
  async resolve(m: number, i = this.pending.length - 1) { await act(async () => this.pending[i].resolve(m)); }
  async reject(e: Error) { await act(async () => this.pending[this.pending.length - 1].reject(e)); }
}

const PVP: GameConfig = { mode: 'pvp', humanPlayer: 0, level: 1 };
const PVE: GameConfig = { mode: 'pve', humanPlayer: 0, level: 3 };

function setup(rules: Rules<P, number> = fakeRules) {
  const ai = new FakeAi();
  const hook = renderHook(
    () => ({ game: useBoardGame<P, number>({ game: 'gomoku', rules, createAi: () => ai }), records: useRecords() }),
    { wrapper: RecordsProvider },
  );
  const g = () => hook.result.current.game;
  const play = (m: number) => { let ok = false; act(() => { ok = g().move(m); }); return ok; };
  const start = (c: GameConfig, initial: P = []) => act(() => g().start(c, initial));
  return { ai, hook, g, play, start, history: () => hook.result.current.records.history };
}

describe('useBoardGame', () => {
  beforeEach(() => localStorage.clear());

  it('同屏：轮流落子，悔棋退一步', () => {
    const { g, play, start } = setup();
    start(PVP);
    expect(g().canUndo).toBe(false);
    play(1); play(2);
    expect(g().position).toEqual([1, 2]);
    act(() => g().undo());
    expect(g().position).toEqual([1]);
  });

  it('非法着法被拒绝', () => {
    const { g, play, start } = setup();
    start(PVP);
    play(1);
    expect(play(1)).toBe(false);
    expect(g().position).toEqual([1]);
  });

  it('没开局时不能落子', () => {
    const { g, play } = setup();
    expect(play(1)).toBe(false);
    expect(g().position).toBeNull();
  });

  it('人执先手：人走后 AI 立即应着', async () => {
    const { ai, g, play, start } = setup();
    start(PVE);
    play(1);
    expect(g().aiThinking).toBe(true);
    expect(ai.calls[0]).toEqual([[1], 3]);
    await ai.resolve(2);
    expect(g().position).toEqual([1, 2]);
    expect(g().aiThinking).toBe(false);
  });

  it('人执后手：开局即由 AI 走第一步', () => {
    const { ai, start } = setup();
    start({ mode: 'pve', humanPlayer: 1, level: 2 });
    expect(ai.calls).toEqual([[[], 2]]);
  });

  it('AI 思考中不能落子', () => {
    const { play, start } = setup();
    start(PVE);
    play(1);
    expect(play(5)).toBe(false);
  });

  it('AI 思考中悔棋：取消计算，迟到结果被丢弃', async () => {
    const { ai, g, play, start } = setup();
    start(PVE);
    play(1);
    act(() => g().undo());
    expect(ai.cancels).toBe(1);
    expect(g().position).toEqual([]);
    await ai.resolve(2, 0);
    expect(g().position).toEqual([]);
  });

  it('AI 应着后悔棋退两步', async () => {
    const { ai, g, play, start } = setup();
    start(PVE);
    play(1);
    await ai.resolve(2);
    act(() => g().undo());
    expect(g().position).toEqual([]);
  });

  it('AI 先手且人还没下时不能悔棋', async () => {
    const { ai, g, start } = setup();
    start({ mode: 'pve', humanPlayer: 1, level: 1 });
    await ai.resolve(7);
    expect(g().position).toEqual([7]);
    expect(g().canUndo).toBe(false);
    act(() => g().undo());
    expect(g().position).toEqual([7]);
  });

  it('规则提供 moveCount 时战绩步数用它（如围棋不计点目操作）', () => {
    const { play, start, history } = setup({ ...fakeRules, moveCount: p => p.length - 2 });
    start(PVP);
    [1, 2, 3, 4, 5].forEach(play);
    expect(history().filter(h => h.game === 'gomoku')[0]).toMatchObject({ moves: 3 });
  });

  it('variant 由开局局面决定并记入战绩', () => {
    const ai = new FakeAi();
    const hook = renderHook(
      () => ({
        game: useBoardGame<P, number>({ game: 'gomoku', rules: fakeRules, createAi: () => ai, variant: p => `v${p.length}` }),
        records: useRecords(),
      }),
      { wrapper: RecordsProvider },
    );
    act(() => hook.result.current.game.start(PVP, [100]));
    for (const m of [1, 2, 3, 4]) act(() => { hook.result.current.game.move(m); });
    expect(hook.result.current.records.history[0]).toMatchObject({ variant: 'v1' });
  });

  it('终局只记一次战绩（同屏）', () => {
    const { g, play, start, history } = setup();
    start(PVP);
    [1, 2, 3, 4, 5].forEach(play);
    expect(g().outcome).toEqual({ winner: 0, reason: 'five' });
    const entries = history().filter(h => h.game === 'gomoku');
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ mode: 'pvp', moves: 5, winner: 0 });
    expect(g().canUndo).toBe(false);
    expect(play(6)).toBe(false);
  });

  it('终局只记一次战绩（人机带难度和执子）', async () => {
    const { ai, g, play, start, history } = setup();
    start(PVE);
    play(1); await ai.resolve(2);
    play(3); await ai.resolve(4);
    play(5);
    expect(g().outcome).toEqual({ winner: 0, reason: 'five' });
    expect(ai.calls).toHaveLength(2);
    const entries = history().filter(h => h.game === 'gomoku');
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ mode: 'pve', level: 3, humanPlayer: 0, moves: 5 });
  });

  it('认输：人机模式胜方为 AI', () => {
    const { g, start } = setup();
    start(PVE);
    act(() => g().resign());
    expect(g().outcome).toEqual({ winner: 1, reason: 'resign' });
  });

  it('认输：同屏模式胜方为不走棋的一方', () => {
    const { g, play, start } = setup();
    start(PVP);
    play(1); // 轮到 1
    act(() => g().resign());
    expect(g().outcome).toEqual({ winner: 0, reason: 'resign' });
  });

  it('AI 非法着法与报错，可重试', async () => {
    const { ai, g, play, start } = setup();
    start(PVE);
    play(1);
    await ai.resolve(1);
    expect(g().aiError).toBe('illegal');
    expect(g().aiThinking).toBe(false);
    act(() => g().retryAi());
    expect(ai.calls).toHaveLength(2);
    expect(g().aiError).toBeNull();
    await ai.reject(new Error('boom'));
    expect(g().aiError).toBe('boom');
  });

  it('取消导致的拒绝不算错误', async () => {
    const { ai, g, play, start } = setup();
    start(PVE);
    play(1);
    await ai.reject(new Error(AI_CANCELLED));
    expect(g().aiError).toBeNull();
  });

  it('卸载时释放 AI', () => {
    const { ai, hook, play, start } = setup();
    start(PVE);
    play(1);
    hook.unmount();
    expect(ai.disposes).toBe(1);
  });

  describe('awaitingHumans', () => {
    // 着法 0 切换"由人操作"阶段（类似围棋进入/退出点目），不换手；其余着法同 fakeRules
    const pauseRules: Rules<P, number> = {
      toMove: p => (p.filter(m => m !== 0).length % 2) as 0 | 1,
      play: (p, m) => {
        const waiting = p.filter(x => x === 0).length % 2 === 1;
        if (m === 0) return [...p, 0];
        return waiting || m < 0 || p.includes(m) ? null : [...p, m];
      },
      outcome: () => null,
      awaitingHumans: p => p.filter(m => m === 0).length % 2 === 1,
    };
    function setupPause() {
      const ai = new FakeAi();
      const hook = renderHook(() => useBoardGame<P, number>({ game: 'go', rules: pauseRules, createAi: () => ai }), { wrapper: RecordsProvider });
      const g = () => hook.result.current;
      act(() => g().start(PVE, []));
      return { ai, g };
    }

    it('awaitingHumans 时不请求 AI', async () => {
      const { ai, g } = setupPause();
      act(() => { g().move(1); });
      await ai.resolve(0); // AI 的着法让局面进入由人操作的阶段，此时轮到 AI
      expect(g().aiThinking).toBe(false);
      expect(g().isHumanTurn).toBe(true);
      expect(ai.calls).toHaveLength(1);
    });

    it('awaitingHumans 时人机模式也能由人走', async () => {
      const { ai, g } = setupPause();
      act(() => { g().move(1); });
      await ai.resolve(0);
      let ok = false;
      act(() => { ok = g().move(0); });
      expect(ok).toBe(true);
    });

    it('离开 awaitingHumans 后轮到 AI 会继续请求', async () => {
      const { ai, g } = setupPause();
      act(() => { g().move(1); });
      await ai.resolve(0);
      act(() => { g().move(0); });
      expect(g().aiThinking).toBe(true);
      expect(ai.calls).toHaveLength(2);
      expect(ai.calls[1][0]).toEqual([1, 0, 0]);
    });
  });

  it('start 新局会取消进行中的 AI', () => {
    const { ai, g, play, start } = setup();
    start(PVE);
    play(1);
    start(PVE);
    expect(ai.cancels).toBeGreaterThan(0);
    expect(g().positions).toEqual([[]]);
  });
});

describe('useBoardGame 自动存档', () => {
  beforeEach(() => localStorage.clear());
  const KEY = 'boardGameSave:test';

  function mount(ai = new FakeAi()) {
    const hook = renderHook(
      () => useBoardGame<P, number>({ game: 'gomoku', rules: fakeRules, createAi: () => ai, saveKey: KEY }),
      { wrapper: RecordsProvider },
    );
    return { ai, hook, g: () => hook.result.current };
  }

  it('进行中的对局自动保存，重新进入后恢复', () => {
    const a = mount();
    act(() => a.g().start(PVP, [100]));
    act(() => { a.g().move(1); });
    act(() => { a.g().move(2); });
    a.hook.unmount();
    const b = mount();
    expect(b.g().config).toEqual(PVP);
    expect(b.g().positions).toEqual([[100], [100, 1], [100, 1, 2]]);
    act(() => { b.g().undo(); });
    expect(b.g().position).toEqual([100, 1]);
  });

  it('人机对局恢复后轮到 AI 会继续请求', () => {
    const a = mount();
    act(() => a.g().start(PVE, []));
    act(() => { a.g().move(1); });
    a.hook.unmount();
    const b = mount();
    expect(b.g().aiThinking).toBe(true);
    expect(b.ai.calls[0][0]).toEqual([1]);
  });

  it('终局、回到设置面板后清除存档', () => {
    const a = mount();
    act(() => a.g().start(PVP, []));
    act(() => { a.g().move(1); });
    expect(localStorage.getItem(KEY)).not.toBeNull();
    act(() => a.g().reset());
    expect(localStorage.getItem(KEY)).toBeNull();
    act(() => a.g().start(PVP, []));
    for (const m of [1, 2, 3, 4, 5]) act(() => { a.g().move(m); });
    expect(a.g().outcome).not.toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('存档损坏或无法重放时丢弃', () => {
    localStorage.setItem(KEY, JSON.stringify({ config: PVP, initial: [], moves: [1, 1], startedAt: 0 })); // 第二手非法
    expect(mount().g().config).toBeNull();
    localStorage.setItem(KEY, '{not json');
    expect(mount().g().config).toBeNull();
    localStorage.setItem(KEY, JSON.stringify({ config: { mode: 'x' }, initial: [], moves: [], startedAt: 0 }));
    expect(mount().g().config).toBeNull();
  });
});

describe('useBoardGame aiDelay', () => {
  beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); });
  afterEach(() => vi.useRealTimers());

  function mount(delay: number) {
    const ai = new FakeAi();
    const aiDelay = vi.fn(() => delay);
    const hook = renderHook(
      () => useBoardGame<P, number>({ game: 'gomoku', rules: fakeRules, createAi: () => ai, aiDelay }),
      { wrapper: RecordsProvider },
    );
    const g = () => hook.result.current;
    act(() => g().start(PVE, []));
    return { ai, g, aiDelay };
  }

  it('AI 结果先到也要等局面展示满 aiDelay 才落子', async () => {
    const { ai, g, aiDelay } = mount(1000);
    act(() => { g().move(1); });
    expect(aiDelay).toHaveBeenLastCalledWith([], [1]);
    await ai.resolve(2);
    expect(g().position).toEqual([1]);
    expect(g().aiThinking).toBe(true);
    act(() => vi.advanceTimersByTime(999));
    expect(g().position).toEqual([1]);
    act(() => vi.advanceTimersByTime(1));
    expect(g().position).toEqual([1, 2]);
  });

  it('AI 思考比 aiDelay 久时不额外等待', async () => {
    const { ai, g } = mount(1000);
    act(() => { g().move(1); });
    act(() => vi.advanceTimersByTime(1500));
    await ai.resolve(2);
    expect(g().position).toEqual([1, 2]);
  });

  it('等待期间开新局，迟到的着法被丢弃', async () => {
    const { ai, g } = mount(1000);
    act(() => { g().move(1); });
    await ai.resolve(2);
    act(() => g().start(PVP, []));
    act(() => vi.advanceTimersByTime(2000));
    expect(g().positions).toEqual([[]]);
  });
});
