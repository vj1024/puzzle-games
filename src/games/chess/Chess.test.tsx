import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import i18n from '../../i18n';
import { RecordsProvider } from '../../store/RecordsContext';
import { HistoryPage } from '../../pages/HistoryPage';
import type { MoveSource } from '../board-common/types';
import { Chess } from './Chess';
import { createChess, type ChessPosition } from './engine';

const PX = 400;
const CELL = PX / 8;

function setIsolated(v: boolean) {
  Object.defineProperty(window, 'crossOriginIsolated', { value: v, configurable: true });
}

function renderChess(createAi?: () => MoveSource<ChessPosition, string>) {
  return render(<MemoryRouter><RecordsProvider><Chess createAi={createAi} /></RecordsProvider></MemoryRouter>);
}

/** 按屏幕位置点格子（白方在下） */
function click(sq: string) {
  const svg = document.querySelector('svg[role="img"]')!;
  fireEvent.click(svg, { clientX: (sq.charCodeAt(0) - 97 + 0.5) * CELL, clientY: (8 - Number(sq[1]) + 0.5) * CELL });
}
const move = (uci: string) => { click(uci.slice(0, 2)); click(uci.slice(2, 4)); };
const pieceAt = (sq: string) => {
  const x = sq.charCodeAt(0) - 97;
  const y = 8 - Number(sq[1]);
  return document.querySelector(`[data-piece][x="${x}"][y="${y}"]`)?.getAttribute('data-piece') ?? null;
};

function startPvp() {
  renderChess();
  fireEvent.click(screen.getByRole('button', { name: '双人对战' }));
  fireEvent.click(screen.getByRole('button', { name: '开始对局' }));
}

/** 假 AI：按顺序回预置着法 */
function fakeAi(replies: string[]): MoveSource<ChessPosition, string> {
  return { request: vi.fn(async () => replies.shift() ?? 'a7a6'), cancel: () => {}, dispose: () => {} };
}

describe('国际象棋页面', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    void i18n.changeLanguage('zh');
    setIsolated(false);
    vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockReturnValue(
      { left: 0, top: 0, width: PX, height: PX, right: PX, bottom: PX, x: 0, y: 0, toJSON: () => ({}) } as DOMRect,
    );
  });

  it('同屏愚人将死：黑方胜并记入历史', () => {
    startPvp();
    for (const m of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) move(m);
    expect(screen.getByText('黑方胜')).toBeTruthy();
    expect(screen.getByText('将死')).toBeTruthy();
    cleanup();
    render(<MemoryRouter><RecordsProvider><HistoryPage /></RecordsProvider></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: '国际象棋' }));
    const rows = document.querySelectorAll('[data-testid="history-row"]');
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('黑方胜');
  });

  it('被将军时提示', () => {
    startPvp();
    for (const m of ['e2e4', 'f7f6', 'd1h5']) move(m);
    expect(screen.getByText('将军！')).toBeTruthy();
  });

  it('从存档恢复后升变：选后，g8 出现白后', () => {
    localStorage.setItem('boardGameSave:chess', JSON.stringify({
      config: { mode: 'pvp', humanPlayer: 0, level: 2 },
      initial: createChess(),
      moves: ['h2h4', 'g7g5', 'h4g5', 'h7h6', 'g5h6', 'a7a6', 'h6h7', 'a6a5'],
      startedAt: Date.now(),
    }));
    renderChess();
    move('h7g8');
    fireEvent.click(screen.getByRole('button', { name: '后' }));
    expect(pieceAt('g8')).toBe('wq');
    expect(pieceAt('h7')).toBeNull();
  });

  it('没有跨源隔离时人机不能开局，双人可以', () => {
    renderChess();
    expect((screen.getByRole('button', { name: '开始对局' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/跨源隔离/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '双人对战' }));
    expect((screen.getByRole('button', { name: '开始对局' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('人执黑：AI 先走，棋盘翻转', async () => {
    setIsolated(true);
    const ai = fakeAi(['e2e4']);
    renderChess(() => ai);
    fireEvent.click(screen.getByRole('button', { name: '黑方' }));
    fireEvent.click(screen.getByRole('button', { name: '开始对局' }));
    await act(async () => {});
    expect(ai.request).toHaveBeenCalledTimes(1);
    // 翻转后第 1 横排在最上：e4 在屏幕上 x=3（h g f e）、y=3
    expect(document.querySelector('[data-piece="wp"][x="3"][y="3"]')).toBeTruthy();
  });

  it('AI 回非法着法时显示 AI 出错', async () => {
    setIsolated(true);
    renderChess(() => fakeAi(['e2e5']));
    fireEvent.click(screen.getByRole('button', { name: '开始对局' }));
    move('e2e4');
    await act(async () => {});
    expect(screen.getByText('AI 出错：illegal')).toBeTruthy();
  });

  it('离开页面后回来继续上局', () => {
    startPvp();
    move('e2e4');
    cleanup();
    renderChess();
    expect(pieceAt('e4')).toBe('wp');
    expect(pieceAt('e2')).toBeNull();
  });
});
