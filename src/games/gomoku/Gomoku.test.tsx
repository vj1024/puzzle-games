import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '../../i18n';
import i18n from '../../i18n';
import { RecordsProvider } from '../../store/RecordsContext';
import { HistoryPage } from '../../pages/HistoryPage';
import { Gomoku } from './Gomoku';
import { pointToIndex } from '../board-common/gridCoords';
import { GOMOKU_SIZE } from './engine';

const PX = 560;
const cell = PX / 15;

function renderGomoku() {
  return render(
    <MemoryRouter>
      <RecordsProvider><Gomoku /></RecordsProvider>
    </MemoryRouter>,
  );
}

function startPvp() {
  renderGomoku();
  fireEvent.click(screen.getByRole('button', { name: '双人对战' }));
  fireEvent.click(screen.getByRole('button', { name: '开始对局' }));
}

function clickPoint(r: number, c: number) {
  fireEvent.click(document.querySelector('svg[role="img"]')!, { clientX: (c + 0.5) * cell, clientY: (r + 0.5) * cell });
}

const stones = (color: 1 | 2) => document.querySelectorAll(`[data-stone="${color}"]`).length;

describe('五子棋页面', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    i18n.changeLanguage('zh');
    vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockReturnValue(
      { left: 0, top: 0, width: PX, height: PX, right: PX, bottom: PX, x: 0, y: 0, toJSON: () => ({}) } as DOMRect,
    );
  });

  it('pointToIndex 把坐标换算成最近的交叉点', () => {
    expect(pointToIndex(7.5 * cell, 7.5 * cell, PX, GOMOKU_SIZE)).toBe(7 * 15 + 7);
    expect(pointToIndex(0.1, 0.1, PX, GOMOKU_SIZE)).toBe(0);
    expect(pointToIndex(PX + 1, 10, PX, GOMOKU_SIZE)).toBeNull();
    expect(pointToIndex(-1, 10, PX, GOMOKU_SIZE)).toBeNull();
  });

  it('同屏：点击两次落下黑白两子', () => {
    startPvp();
    clickPoint(7, 7);
    clickPoint(7, 8);
    expect(stones(1)).toBe(1);
    expect(stones(2)).toBe(1);
  });

  it('点已有棋子不生效', () => {
    startPvp();
    clickPoint(7, 7);
    clickPoint(7, 7);
    expect(stones(1) + stones(2)).toBe(1);
  });

  it('连五弹出结果并记入历史', () => {
    startPvp();
    for (let i = 0; i < 4; i++) { clickPoint(7, 3 + i); clickPoint(9, 3 + i); }
    clickPoint(7, 7);
    expect(screen.getByText('黑棋胜')).toBeTruthy();
    expect(screen.getByText('连成五子')).toBeTruthy();
    expect(document.querySelectorAll('[data-flash-step="0"][data-hold="true"]')).toHaveLength(5);
    cleanup();
    render(<MemoryRouter><RecordsProvider><HistoryPage /></RecordsProvider></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: '五子棋' }));
    expect(document.querySelectorAll('[data-testid="history-row"]').length).toBe(1);
  });

  it('连珠：标出禁手点，点了不落子并提示', () => {
    renderGomoku();
    fireEvent.click(screen.getByRole('button', { name: '双人对战' }));
    fireEvent.click(screen.getByRole('button', { name: '连珠禁手' }));
    fireEvent.click(screen.getByRole('button', { name: '开始对局' }));
    for (const [r, c] of [[7, 6], [0, 0], [7, 8], [0, 2], [6, 7], [0, 4], [8, 7], [0, 6]]) clickPoint(r, c);
    expect(document.querySelectorAll('[data-mark="forbidden"]')).toHaveLength(1);
    clickPoint(7, 7);
    expect(stones(1)).toBe(4);
    expect(screen.getByText('禁手（三三），不能落子')).toBeTruthy();
    expect(screen.queryByText('黑棋禁手')).toBeNull();
    clickPoint(10, 10);
    expect(stones(1)).toBe(5);
    expect(screen.queryByText('禁手（三三），不能落子')).toBeNull();
  });

  it('悔棋', () => {
    startPvp();
    clickPoint(7, 7);
    clickPoint(7, 8);
    fireEvent.click(screen.getByRole('button', { name: '悔棋' }));
    expect(stones(1) + stones(2)).toBe(1);
  });

  it('设置被记住', () => {
    startPvp();
    cleanup();
    renderGomoku();
    fireEvent.click(screen.getByRole('button', { name: '连珠禁手' }));
    fireEvent.click(screen.getByRole('button', { name: '开始对局' }));
    cleanup();
    renderGomoku();
    expect(screen.getByRole('button', { name: '连珠禁手' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: '双人对战' }).getAttribute('aria-pressed')).toBe('true');
  });
});
