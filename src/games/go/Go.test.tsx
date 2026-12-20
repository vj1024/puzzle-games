import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '../../i18n';
import i18n from '../../i18n';
import { RecordsProvider } from '../../store/RecordsContext';
import { HistoryPage } from '../../pages/HistoryPage';
import { Go, type GoEngine } from './Go';
import type { GoMove } from './engine';

const PX = 540;
const cell = PX / 9;

function setIsolated(v: boolean) {
  Object.defineProperty(window, 'crossOriginIsolated', { value: v, configurable: true });
}

function renderGo(createAi?: () => GoEngine) {
  return render(
    <MemoryRouter>
      <RecordsProvider><Go createAi={createAi} /></RecordsProvider>
    </MemoryRouter>,
  );
}

function startPvp() {
  renderGo();
  fireEvent.click(screen.getByRole('button', { name: '双人对战' }));
  fireEvent.click(screen.getByRole('button', { name: '开始对局' }));
}

const clickPoint = (r: number, c: number) =>
  fireEvent.click(document.querySelector('svg[role="img"]')!, { clientX: (c + 0.5) * cell, clientY: (r + 0.5) * cell });
const pass = () => fireEvent.click(screen.getByRole('button', { name: '停一手' }));
const stones = () => document.querySelectorAll('[data-stone]').length;

/** 假引擎：走子总是停一手；死子判断由测试手动给结果 */
function fakeEngine() {
  let resolveDead: (d: number[]) => void = () => {};
  const engine: GoEngine = {
    request: () => Promise.resolve<GoMove>({ type: 'pass' }),
    deadStones: vi.fn(() => new Promise<number[]>(r => { resolveDead = r; })),
    cancel: () => {},
    dispose: () => {},
  };
  return { engine, resolveDead: (d: number[]) => act(async () => { resolveDead(d); }) };
}

async function startPveToScoring(engine: GoEngine) {
  setIsolated(true);
  renderGo(() => engine);
  fireEvent.click(screen.getByRole('button', { name: '人机对战' }));
  fireEvent.click(screen.getByRole('button', { name: '开始对局' }));
  clickPoint(4, 4);
  await act(async () => {}); // AI 停一手
  pass();
  await act(async () => {});
}

describe('围棋页面', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    i18n.changeLanguage('zh');
    setIsolated(false);
    vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockReturnValue(
      { left: 0, top: 0, width: PX, height: PX, right: PX, bottom: PX, x: 0, y: 0, toJSON: () => ({}) } as DOMRect,
    );
  });

  it('同屏落子并提子', () => {
    startPvp();
    clickPoint(0, 1);
    clickPoint(0, 0);
    clickPoint(1, 0);
    expect(stones()).toBe(2);
    expect(screen.getByText('提子 黑 1 白 0')).toBeTruthy();
    // 先闪围住对方的两颗黑子，再闪被提的白子后消失
    expect(document.querySelectorAll('[data-flash-step="0"]')).toHaveLength(2);
    expect(document.querySelectorAll('[data-vanish="2"]')).toHaveLength(1);
  });

  it('点到不能落子的点给出原因，正常落子后提示消失', () => {
    startPvp();
    clickPoint(0, 1);
    clickPoint(8, 8);
    clickPoint(1, 0);
    clickPoint(0, 0); // 白自杀
    expect(screen.getByText('此处不能落子：自杀')).toBeTruthy();
    clickPoint(5, 5);
    expect(screen.queryByText('此处不能落子：自杀')).toBeNull();
  });

  it('离开页面后回来继续上局', () => {
    startPvp();
    clickPoint(0, 1);
    clickPoint(0, 0);
    clickPoint(1, 0);
    cleanup();
    renderGo();
    expect(stones()).toBe(2);
    expect(screen.getByText('提子 黑 1 白 0')).toBeTruthy();
  });

  it('双方停一手进入点目', () => {
    startPvp();
    pass();
    expect(screen.getByText('黑棋停一手')).toBeTruthy();
    pass();
    expect(screen.getByRole('button', { name: '确认结果' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '继续对局' })).toBeTruthy();
  });

  it('点目切换死子并确认', () => {
    startPvp();
    clickPoint(4, 4);
    clickPoint(0, 0);
    pass();
    pass();
    expect(screen.getByText('黑 1 · 白 8.5（含贴目 7.5）')).toBeTruthy();
    clickPoint(0, 0);
    expect(screen.getByText('黑 81 · 白 7.5（含贴目 7.5）')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '确认结果' }));
    expect(screen.getByText('黑棋胜')).toBeTruthy();
    expect(screen.getByText(/数子/)).toBeTruthy();
    cleanup();
    render(<MemoryRouter><RecordsProvider><HistoryPage /></RecordsProvider></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: '围棋' }));
    expect(document.querySelectorAll('[data-testid="history-row"]').length).toBe(1);
  });

  it('继续对局', () => {
    startPvp();
    pass();
    pass();
    fireEvent.click(screen.getByRole('button', { name: '继续对局' }));
    expect(screen.queryByRole('button', { name: '确认结果' })).toBeNull();
    clickPoint(4, 4);
    expect(stones()).toBe(1);
  });

  it('没有跨源隔离时人机不能开局', () => {
    renderGo();
    fireEvent.click(screen.getByRole('button', { name: '人机对战' }));
    expect(screen.getByText(/跨源隔离/)).toBeTruthy();
    expect((screen.getByRole('button', { name: '开始对局' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '双人对战' }));
    expect((screen.getByRole('button', { name: '开始对局' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('人机模式：人吃子后 AI 等提示播完才落子', async () => {
    const replies: GoMove[] = [{ type: 'play', index: 0 }, { type: 'play', index: 80 }]; // 白 (0,0)，再 (8,8)
    const engine: GoEngine = {
      request: () => Promise.resolve(replies.shift()!),
      deadStones: () => Promise.resolve([]),
      cancel: () => {},
      dispose: () => {},
    };
    setIsolated(true);
    renderGo(() => engine);
    fireEvent.click(screen.getByRole('button', { name: '人机对战' }));
    fireEvent.click(screen.getByRole('button', { name: '开始对局' }));
    clickPoint(0, 1);
    await act(async () => {});
    clickPoint(1, 0); // 提掉 (0,0) 的白子
    await act(async () => {}); // AI 已算出 (8,8)，但要等提示播完才落子
    expect(stones()).toBe(2);
    expect(document.querySelectorAll('[data-flash-step="0"]')).toHaveLength(2);
    expect(document.querySelectorAll('[data-vanish="2"]')).toHaveLength(1);
    await act(async () => { await new Promise(r => setTimeout(r, 1700)); });
    expect(stones()).toBe(3);
    expect(document.querySelectorAll('[data-flash-step="0"]')).toHaveLength(2); // 仍是同一个提示（不重播）
  });

  it('减少动态效果时 AI 吃子后不等待', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce') }));
    try {
      const replies: GoMove[] = [{ type: 'play', index: 0 }, { type: 'play', index: 80 }];
      const engine: GoEngine = { request: () => Promise.resolve(replies.shift()!), deadStones: () => Promise.resolve([]), cancel: () => {}, dispose: () => {} };
      setIsolated(true);
      renderGo(() => engine);
      fireEvent.click(screen.getByRole('button', { name: '人机对战' }));
      fireEvent.click(screen.getByRole('button', { name: '开始对局' }));
      clickPoint(0, 1);
      await act(async () => {});
      clickPoint(1, 0);
      await act(async () => {});
      expect(stones()).toBe(3);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('人机模式进入点目自动判断死子', async () => {
    const { engine, resolveDead } = fakeEngine();
    await startPveToScoring(engine);
    expect(engine.deadStones).toHaveBeenCalledTimes(1);
    await resolveDead([4 * 9 + 4]);
    expect(screen.getByText('黑 0 · 白 7.5（含贴目 7.5）')).toBeTruthy();
  });

  it('点目自动判断的迟到结果被丢弃：已继续对局', async () => {
    const { engine, resolveDead } = fakeEngine();
    await startPveToScoring(engine);
    fireEvent.click(screen.getByRole('button', { name: '继续对局' }));
    await resolveDead([4 * 9 + 4]);
    expect(screen.queryByRole('button', { name: '确认结果' })).toBeNull();
    expect(stones()).toBe(1);
  });

  it('悔棋回到刚进入点目的局面不会再自动判一次死子', async () => {
    const { engine, resolveDead } = fakeEngine();
    setIsolated(true);
    renderGo(() => engine);
    fireEvent.click(screen.getByRole('button', { name: '人机对战' }));
    fireEvent.click(screen.getByRole('button', { name: '开始对局' }));
    pass();
    await act(async () => {}); // AI 停一手 → 点目，此时轮到人（黑）
    await resolveDead([]);
    fireEvent.click(screen.getByRole('button', { name: '悔棋' }));
    await act(async () => {});
    expect(screen.getByRole('button', { name: '确认结果' })).toBeTruthy();
    expect(engine.deadStones).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('AI 思考中…')).toBeNull();
  });

  it('点目自动判断的迟到结果被丢弃：已手动标记', async () => {
    const { engine, resolveDead } = fakeEngine();
    await startPveToScoring(engine);
    clickPoint(4, 4);
    await resolveDead([]);
    expect(screen.getByText('黑 0 · 白 7.5（含贴目 7.5）')).toBeTruthy();
  });
});
