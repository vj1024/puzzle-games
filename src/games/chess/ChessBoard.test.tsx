import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, screen, cleanup } from '@testing-library/react';
import i18n from '../../i18n';
import { ChessBoard } from './ChessBoard';
import { chessRules, createChess, type ChessPosition } from './engine';

const PX = 400;
const CELL = PX / 8;

function fromFen(fen: string): ChessPosition {
  return { fen, moves: [], keys: [fen.split(' ').slice(0, 4).join(' ')] };
}

function setup(position: ChessPosition, props: Partial<Parameters<typeof ChessBoard>[0]> = {}) {
  const onMove = vi.fn();
  render(<ChessBoard position={position} orientation="white" disabled={false} label="棋盘" announce="" onMove={onMove} {...props} />);
  const svg = document.querySelector('svg[role="img"]')!;
  /** 按屏幕位置点格子：col 0 在左，row 0 在上 */
  const clickAt = (col: number, row: number) => fireEvent.click(svg, { clientX: (col + 0.5) * CELL, clientY: (row + 0.5) * CELL });
  /** 白方在下时按坐标点格子 */
  const click = (sq: string) => clickAt(sq.charCodeAt(0) - 97, 8 - Number(sq[1]));
  return { onMove, click, clickAt };
}
const targets = () => [...document.querySelectorAll('[data-target]')].map(e => e.getAttribute('data-target'));

describe('国际象棋棋盘', () => {
  beforeEach(() => {
    void i18n.changeLanguage('zh');
    vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockReturnValue(
      { left: 0, top: 0, width: PX, height: PX, right: PX, bottom: PX, x: 0, y: 0, toJSON: () => ({}) } as DOMRect,
    );
  });

  it('点己方棋子显示可走点，点可走点回调 UCI', () => {
    const { click, onMove } = setup(createChess());
    click('e2');
    expect(targets().sort()).toEqual(['e3', 'e4']);
    click('e4');
    expect(onMove).toHaveBeenCalledWith('e2e4');
  });

  it('点对方棋子不选中；点别处取消选中；点另一个己方棋子换选中', () => {
    const { click, onMove } = setup(createChess());
    click('e7');
    expect(targets()).toEqual([]);
    click('g1');
    expect(targets().sort()).toEqual(['f3', 'h3']);
    click('b1');
    expect(targets().sort()).toEqual(['a3', 'c3']);
    click('e5');
    expect(targets()).toEqual([]);
    expect(onMove).not.toHaveBeenCalled();
  });

  it('升变弹出选子，选马回调 e7e8n；取消则不回调', () => {
    const { click, onMove } = setup(fromFen('k7/4P3/8/8/8/8/8/K7 w - - 0 1'));
    click('e7');
    click('e8');
    expect(onMove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '取消' }));
    expect(screen.queryByRole('button', { name: '马' })).toBeNull();
    expect(onMove).not.toHaveBeenCalled();
    click('e7');
    click('e8');
    fireEvent.click(screen.getByRole('button', { name: '马' }));
    expect(onMove).toHaveBeenCalledWith('e7e8n');
  });

  it('王车易位：点 e1 再点 g1', () => {
    const { click, onMove } = setup(fromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'));
    click('e1');
    click('g1');
    expect(onMove).toHaveBeenCalledWith('e1g1');
  });

  it('黑方在下时棋盘翻转：右上角是 a1，左下角是 h8', () => {
    const p = chessRules.play(createChess(), 'e2e4')!;
    const { clickAt, onMove } = setup(p, { orientation: 'black' });
    clickAt(3, 6); // 黑方视角左数第 4 列、下数第 2 行 = e7
    expect(targets().sort()).toEqual(['e5', 'e6']);
    clickAt(3, 4); // e5
    expect(onMove).toHaveBeenCalledWith('e7e5');
    expect(document.querySelector('[data-square="a1"]')!.getAttribute('x')).toBe('7');
    expect(document.querySelector('[data-square="a1"]')!.getAttribute('y')).toBe('0');
  });

  it('被将军的王所在格高亮，上一手起止格高亮', () => {
    let p = createChess();
    for (const m of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) p = chessRules.play(p, m)!;
    setup(p);
    expect(document.querySelector('[data-check]')!.getAttribute('data-check')).toBe('e1');
    expect([...document.querySelectorAll('[data-last]')].map(e => e.getAttribute('data-last')).sort()).toEqual(['d8', 'h4']);
    expect(document.querySelector('[data-moved]')!.getAttribute('data-piece')).toBe('bq');
  });

  it('坐标画在棋盘外：白方在下时左侧 8→1、下方 a→h，黑方在下时反过来', () => {
    setup(createChess());
    expect(document.querySelector('svg text')).toBeNull();
    const ranks = () => [...document.querySelectorAll('[data-coord="rank"] span')].map(e => e.textContent).join('');
    const files = () => [...document.querySelectorAll('[data-coord="file"] span')].map(e => e.textContent).join('');
    expect([ranks(), files()]).toEqual(['87654321', 'abcdefgh']);
    cleanup();
    setup(createChess(), { orientation: 'black' });
    expect([ranks(), files()]).toEqual(['12345678', 'hgfedcba']);
  });

  it('disabled 时点击无反应', () => {
    const { click, onMove } = setup(createChess(), { disabled: true });
    click('e2');
    expect(targets()).toEqual([]);
    click('e4');
    expect(onMove).not.toHaveBeenCalled();
  });
});
