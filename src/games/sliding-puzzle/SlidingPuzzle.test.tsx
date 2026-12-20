import { describe, it, expect } from 'vitest';
import { render, renderHook, act, fireEvent, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '../../i18n';
import { RecordsProvider } from '../../store/RecordsContext';
import { useSlidingPuzzle } from './hooks';
import { SlidingPuzzle } from './SlidingPuzzle';

// 空格左侧（或右侧）同行相邻的方块下标
function sideNeighbor(emptyIndex: number, size: number): number {
  return emptyIndex % size > 0 ? emptyIndex - 1 : emptyIndex + 1;
}

describe('useSlidingPuzzle pause', () => {
  it('暂停时不能走子，继续后恢复', () => {
    const { result } = renderHook(() => useSlidingPuzzle(), { wrapper: RecordsProvider });
    const first = result.current.state;
    act(() => result.current.handleMove(sideNeighbor(first.emptyIndex, first.size)));
    expect(result.current.timer.running).toBe(true);

    act(() => result.current.pause());
    expect(result.current.paused).toBe(true);
    const frozen = result.current.state;
    act(() => result.current.handleMove(sideNeighbor(frozen.emptyIndex, frozen.size)));
    act(() => result.current.handleDirection('up'));
    act(() => result.current.handleDirection('left'));
    expect(result.current.state).toBe(frozen);
    expect(result.current.timer.running).toBe(false);

    act(() => result.current.resume());
    expect(result.current.paused).toBe(false);
    act(() => result.current.handleMove(sideNeighbor(frozen.emptyIndex, frozen.size)));
    expect(result.current.state.steps).toBe(frozen.steps + 1);
  });
});

describe('SlidingPuzzle drag', () => {
  function setup() {
    render(
      <MemoryRouter>
        <RecordsProvider><SlidingPuzzle /></RecordsProvider>
      </MemoryRouter>,
    );
    const tiles = Array.from(document.querySelectorAll<HTMLElement>('[data-tile-index]'));
    const size = Math.sqrt(tiles.length);
    const emptyIndex = tiles.findIndex(t => t.textContent === '');
    const idx = sideNeighbor(emptyIndex, size);
    // 指向空格的方向为正确方向
    const towardEmpty = emptyIndex > idx ? 1 : -1;
    return { tile: tiles[idx], towardEmpty };
  }
  const steps = () => screen.getByText(/步数|Steps/).querySelector('span')!.textContent;

  it('反方向拖动后补发的 click 不走子', () => {
    const { tile, towardEmpty } = setup();
    fireEvent.mouseDown(tile, { button: 0, clientX: 100, clientY: 100 });
    fireEvent.mouseUp(tile, { clientX: 100 - 40 * towardEmpty, clientY: 100 });
    fireEvent.click(tile);
    expect(steps()).toBe('0');
  });

  it('正确方向拖动只走一步', () => {
    const { tile, towardEmpty } = setup();
    fireEvent.mouseDown(tile, { button: 0, clientX: 100, clientY: 100 });
    fireEvent.mouseUp(tile, { clientX: 100 + 40 * towardEmpty, clientY: 100 });
    fireEvent.click(tile);
    expect(steps()).toBe('1');
  });

  it('普通点击仍能走子', () => {
    const { tile } = setup();
    fireEvent.mouseDown(tile, { button: 0, clientX: 100, clientY: 100 });
    fireEvent.mouseUp(tile, { clientX: 100, clientY: 100 });
    fireEvent.click(tile);
    expect(steps()).toBe('1');
  });
});
