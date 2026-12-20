import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/react';
import i18n from '../../i18n';
import { XiangqiBoard } from './XiangqiBoard';
import { createXiangqi, fromCells, xiangqiRules, type XiangqiPosition } from './engine';

const CELL = 40;

function setup(position: XiangqiPosition, props: Partial<Parameters<typeof XiangqiBoard>[0]> = {}) {
  const onMove = vi.fn();
  render(<XiangqiBoard position={position} orientation="red" disabled={false} label="棋盘" announce="" onMove={onMove} {...props} />);
  const svg = document.querySelector('svg[role="img"]')!;
  const clickAt = (col: number, row: number) => fireEvent.click(svg, { clientX: (col + 0.5) * CELL, clientY: (row + 0.5) * CELL });
  /** 红方在下时按坐标点 */
  const click = (sq: string) => clickAt(sq.charCodeAt(0) - 97, 10 - Number(sq.slice(1)));
  return { onMove, click, clickAt };
}
const targets = () => [...document.querySelectorAll('[data-target]')].map(e => e.getAttribute('data-target')).sort();

describe('中国象棋棋盘', () => {
  beforeEach(() => {
    void i18n.changeLanguage('zh');
    vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockReturnValue(
      { left: 0, top: 0, width: 9 * CELL, height: 10 * CELL, right: 9 * CELL, bottom: 10 * CELL, x: 0, y: 0, toJSON: () => ({}) } as DOMRect,
    );
  });

  it('点红车显示可走点，点可走点回调 UCI', () => {
    const { click, onMove } = setup(createXiangqi());
    click('i1');
    expect(targets()).toEqual(['i2', 'i3']);
    click('i2');
    expect(onMove).toHaveBeenCalledWith('i1i2');
  });

  it('点黑子不选中；马蹩腿的点不出现', () => {
    const { click } = setup(createXiangqi());
    click('a10');
    expect(targets()).toEqual([]);
    click('b1');
    expect(targets()).toEqual(['a3', 'c3']); // d2 被 c1 的相蹩腿
  });

  it('黑方在下时棋盘翻转：a1 在右上角', () => {
    const p = fromCells(createXiangqi().cells, 1);
    const { clickAt, onMove } = setup(p, { orientation: 'black' });
    const a1 = document.querySelector('[data-square="a1"] circle')!;
    expect([a1.getAttribute('cx'), a1.getAttribute('cy')]).toEqual(['8.5', '0.5']);
    clickAt(0, 9); // 黑方视角左下角 = i10 黑车
    expect(targets()).toEqual(['i8', 'i9']);
    clickAt(0, 8);
    expect(onMove).toHaveBeenCalledWith('i10i9');
  });

  it('被将军的帅有 data-check', () => {
    const rows = ['...k.....', '.........', '.........', '.........', '.........',
      '....r....', '.........', '.........', '.........', '....K....'];
    setup(fromCells(rows.join('').split('').map(c => (c === '.' ? '' : c)), 0));
    expect(document.querySelector('[data-check]')!.getAttribute('data-check')).toBe('e1');
  });

  it('上一手起止点高亮', () => {
    setup(xiangqiRules.play(createXiangqi(), 'h3e3')!);
    expect([...document.querySelectorAll('[data-last]')].map(e => e.getAttribute('data-last')).sort()).toEqual(['e3', 'h3']);
    expect(document.querySelector('[data-moved]')!.getAttribute('data-square')).toBe('e3');
  });

  it('disabled 时点击无反应', () => {
    const { click, onMove } = setup(createXiangqi(), { disabled: true });
    click('i1');
    expect(targets()).toEqual([]);
    click('i2');
    expect(onMove).not.toHaveBeenCalled();
  });

  it('棋子用汉字：红兵、黑卒、红帅、黑将', () => {
    setup(createXiangqi());
    expect(screen.getAllByText('兵')).toHaveLength(5);
    expect(screen.getAllByText('卒')).toHaveLength(5);
    expect(screen.getAllByText('帅')).toHaveLength(1);
    expect(screen.getAllByText('将')).toHaveLength(1);
  });
});
