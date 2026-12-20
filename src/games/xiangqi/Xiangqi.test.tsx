import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import i18n from '../../i18n';
import { RecordsProvider } from '../../store/RecordsContext';
import { HistoryPage } from '../../pages/HistoryPage';
import type { MoveSource } from '../board-common/types';
import { Xiangqi } from './Xiangqi';
import { createXiangqi, type XiangqiPosition } from './engine';

const CELL = 40;
/** 引擎自对弈得到的一局：最后一步 f1f10 红方将死 */
const MATE = ['b1c3', 'h10g8', 'g1e3', 'h8h4', 'c4c5', 'd10e9', 'h1g3', 'i7i6', 'c3d5', 'a7a6', 'b3d3', 'g10e8', 'f1e2',
  'g7g6', 'a1b1', 'a10a8', 'd5c7', 'b8b6', 'b1b6', 'a8a10', 'i1f1', 'h4h10', 'd3d9', 'c10a8', 'c7e8', 'a6a5', 'e8g9',
  'e10d10', 'd9d5', 'i10i9', 'b6d6', 'e9d8', 'd6d8', 'b10d9', 'f1f10'];

function setIsolated(v: boolean) {
  Object.defineProperty(window, 'crossOriginIsolated', { value: v, configurable: true });
}
function renderXiangqi(createAi?: () => MoveSource<XiangqiPosition, string>) {
  return render(<MemoryRouter><RecordsProvider><Xiangqi createAi={createAi} /></RecordsProvider></MemoryRouter>);
}
/** 红方在下时按坐标点 */
function click(sq: string) {
  const svg = document.querySelector('svg[role="img"]')!;
  fireEvent.click(svg, { clientX: (sq.charCodeAt(0) - 97 + 0.5) * CELL, clientY: (10 - Number(sq.slice(1)) + 0.5) * CELL });
}
const move = (uci: string) => { const [, a, b] = /^([a-i]\d+)([a-i]\d+)$/.exec(uci)!; click(a); click(b); };
const pieceAt = (sq: string) => document.querySelector(`[data-square="${sq}"]`)?.getAttribute('data-piece') ?? null;
function fakeAi(replies: string[]): MoveSource<XiangqiPosition, string> {
  return { request: vi.fn(async () => replies.shift() ?? 'a10a9'), cancel: () => {}, dispose: () => {} };
}
function saveGame(moves: string[], mode: 'pvp' | 'pve' = 'pvp') {
  localStorage.setItem('boardGameSave:xiangqi', JSON.stringify({
    config: { mode, humanPlayer: 0, level: 2 }, initial: createXiangqi(), moves, startedAt: Date.now(),
  }));
}

describe('中国象棋页面', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    void i18n.changeLanguage('zh');
    setIsolated(false);
    vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockReturnValue(
      { left: 0, top: 0, width: 9 * CELL, height: 10 * CELL, right: 9 * CELL, bottom: 10 * CELL, x: 0, y: 0, toJSON: () => ({}) } as DOMRect,
    );
  });

  it('从存档继续，走出将死：红方胜并记入历史', () => {
    saveGame(MATE.slice(0, -1));
    renderXiangqi();
    move('f1f10');
    expect(screen.getByText('红方胜')).toBeTruthy();
    expect(screen.getByText('将死')).toBeTruthy();
    cleanup();
    render(<MemoryRouter><RecordsProvider><HistoryPage /></RecordsProvider></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: '中国象棋' }));
    const rows = document.querySelectorAll('[data-testid="history-row"]');
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('红方胜');
  });

  it('同屏走子，被将军时提示', () => {
    renderXiangqi();
    fireEvent.click(screen.getByRole('button', { name: '双人对战' }));
    fireEvent.click(screen.getByRole('button', { name: '开始对局' }));
    move('a4a5');
    expect(pieceAt('a5')).toBe('rP');
    move('c10e8');
    move('b3b10'); // 炮打马，隔着士将军
    expect(screen.getByText('将军！')).toBeTruthy();
  });

  it('没有跨源隔离时人机不能开局，双人可以', () => {
    renderXiangqi();
    expect((screen.getByRole('button', { name: '开始对局' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/跨源隔离/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '双人对战' }));
    expect((screen.getByRole('button', { name: '开始对局' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('人执黑：AI 先走，棋盘翻转', async () => {
    setIsolated(true);
    const ai = fakeAi(['h3e3']);
    renderXiangqi(() => ai);
    fireEvent.click(screen.getByRole('button', { name: '黑方' }));
    fireEvent.click(screen.getByRole('button', { name: '开始对局' }));
    await act(async () => {});
    expect(ai.request).toHaveBeenCalledTimes(1);
    // 翻转后 e3 在屏幕上 x = 8 - 4 = 4、y = 3 - 1 = 2
    const e3 = document.querySelector('[data-square="e3"] circle')!;
    expect([e3.getAttribute('cx'), e3.getAttribute('cy')]).toEqual(['4.5', '2.5']);
  });

  it('AI 回非法着法时显示 AI 出错', async () => {
    setIsolated(true);
    renderXiangqi(() => fakeAi(['e1e2']));
    fireEvent.click(screen.getByRole('button', { name: '开始对局' }));
    move('h3e3');
    await act(async () => {});
    expect(screen.getByText('AI 出错：illegal')).toBeTruthy();
  });

  it('离开页面后回来继续上局', () => {
    renderXiangqi();
    fireEvent.click(screen.getByRole('button', { name: '双人对战' }));
    fireEvent.click(screen.getByRole('button', { name: '开始对局' }));
    move('h3e3');
    cleanup();
    renderXiangqi();
    expect(pieceAt('e3')).toBe('rC');
    expect(pieceAt('h3')).toBeNull();
  });
});
