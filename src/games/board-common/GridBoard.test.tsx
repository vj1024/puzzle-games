import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { GridBoard } from './GridBoard';

const SIZE = 9;
const PX = 180;
const CELL = PX / SIZE;

function setup(props: Partial<Parameters<typeof GridBoard>[0]> = {}) {
  const cells: (0 | 1 | 2)[] = Array(SIZE * SIZE).fill(0);
  cells[0] = 1;
  const onPoint = vi.fn();
  render(<GridBoard size={SIZE} cells={cells} disabled={false} label="棋盘" announce="" onPoint={onPoint} hoverColor={2} {...props} />);
  const svg = document.querySelector('svg[role="img"]')!;
  const move = (r: number, c: number, pointerType = 'mouse') =>
    fireEvent.pointerMove(svg, { clientX: (c + 0.5) * CELL, clientY: (r + 0.5) * CELL, pointerType });
  return { svg, move, onPoint };
}
const ghosts = () => document.querySelectorAll('[data-ghost]');

describe('GridBoard 落子预览', () => {
  beforeEach(() => {
    vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockReturnValue(
      { left: 0, top: 0, width: PX, height: PX, right: PX, bottom: PX, x: 0, y: 0, toJSON: () => ({}) } as DOMRect,
    );
  });

  it('鼠标悬停空点显示预览棋子', () => {
    const { move } = setup();
    move(4, 4);
    expect(ghosts()).toHaveLength(1);
    expect(ghosts()[0].getAttribute('data-ghost')).toBe('2');
    expect(ghosts()[0].getAttribute('cx')).toBe('4.5');
  });

  it('悬停已有棋子不显示预览', () => {
    const { move } = setup();
    move(0, 0);
    expect(ghosts()).toHaveLength(0);
  });

  it('disabled 或未传 hoverColor 不显示', () => {
    setup({ disabled: true }).move(4, 4);
    expect(ghosts()).toHaveLength(0);
    document.body.innerHTML = '';
    setup({ hoverColor: undefined }).move(4, 4);
    expect(ghosts()).toHaveLength(0);
  });

  it('移出棋盘后预览消失', () => {
    const { svg, move } = setup();
    move(4, 4);
    fireEvent.pointerLeave(svg, { pointerType: 'mouse' });
    expect(ghosts()).toHaveLength(0);
  });

  it('触屏 pointer 不显示预览', () => {
    setup().move(4, 4, 'touch');
    expect(ghosts()).toHaveLength(0);
  });

  it('点击回调交叉点下标（空点和棋子都回调）', () => {
    const { svg, onPoint } = setup();
    fireEvent.click(svg, { clientX: 4.5 * CELL, clientY: 2.5 * CELL });
    fireEvent.click(svg, { clientX: 0.5 * CELL, clientY: 0.5 * CELL });
    expect(onPoint.mock.calls).toEqual([[2 * SIZE + 4], [0]]);
  });
});

describe('GridBoard 标记', () => {
  it('forbidden 画成叉', () => {
    setup({ marks: new Map([[5, 'forbidden']]) });
    expect(document.querySelectorAll('[data-mark="forbidden"]')).toHaveLength(1);
    expect(document.querySelector('[data-mark="forbidden"]')!.tagName).toBe('path');
  });
});

describe('GridBoard 提示动画', () => {
  it('按步骤画光晕，后一步延迟开始', () => {
    setup({ flash: { key: 1, steps: [{ points: [0, 1] }, { points: [2], vanish: 1 }] } });
    const step0 = document.querySelectorAll('[data-flash-step="0"]');
    const step1 = document.querySelectorAll('[data-flash-step="1"]');
    expect(step0).toHaveLength(2);
    expect(step1).toHaveLength(1);
    expect((step0[0] as SVGElement).style.animationDelay).toBe('0s');
    expect((step1[0] as SVGElement).style.animationDelay).not.toBe('0s');
  });

  it('vanish 在已被提走的点画临时棋子', () => {
    setup({ flash: { key: 1, steps: [{ points: [0] }, { points: [2, 3], vanish: 1 }] } });
    const ghosts = document.querySelectorAll('[data-vanish]');
    expect(ghosts).toHaveLength(2);
    expect(ghosts[0].getAttribute('data-vanish')).toBe('1');
    expect(document.querySelectorAll('[data-stone]')).toHaveLength(1); // 正式棋子不变
  });

  it('hold 的光晕闪完保持', () => {
    setup({ flash: { key: 1, steps: [{ points: [0], hold: true }] } });
    expect(document.querySelector('[data-flash-step="0"]')!.getAttribute('data-hold')).toBe('true');
  });
});

describe('GridBoard 触屏确认落子', () => {
  function mockRect(px: number) {
    vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockReturnValue(
      { left: 0, top: 0, width: px, height: px, right: px, bottom: px, x: 0, y: 0, toJSON: () => ({}) } as DOMRect,
    );
  }
  const tap = (svg: Element, r: number, c: number, cell: number, pointerType = 'touch') => {
    fireEvent.pointerDown(svg, { clientX: (c + 0.5) * cell, clientY: (r + 0.5) * cell, pointerType });
    fireEvent.click(svg, { clientX: (c + 0.5) * cell, clientY: (r + 0.5) * cell });
  };

  it('格子小于 32px 时：第一次点放预览，再点同一点才落子', () => {
    mockRect(180); // 每格 20px
    const { svg, onPoint } = setup();
    tap(svg, 4, 4, 20);
    expect(onPoint).not.toHaveBeenCalled();
    expect(ghosts()).toHaveLength(1);
    expect(ghosts()[0].getAttribute('cx')).toBe('4.5');
    tap(svg, 4, 5, 20); // 点别处：预览移过去
    expect(onPoint).not.toHaveBeenCalled();
    expect(ghosts()[0].getAttribute('cx')).toBe('5.5');
    tap(svg, 4, 5, 20);
    expect(onPoint).toHaveBeenCalledWith(4 * SIZE + 5);
  });

  it('格子够大、用鼠标或点到已有棋子时直接回调', () => {
    mockRect(540); // 每格 60px
    const big = setup();
    tap(big.svg, 4, 4, 60);
    expect(big.onPoint).toHaveBeenCalledTimes(1);
    document.body.innerHTML = '';
    mockRect(180);
    const small = setup();
    tap(small.svg, 4, 4, 20, 'mouse');
    tap(small.svg, 0, 0, 20); // 已有棋子（如点目切换死活）
    expect(small.onPoint.mock.calls).toEqual([[4 * SIZE + 4], [0]]);
  });
});
