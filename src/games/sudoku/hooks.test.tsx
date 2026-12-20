import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { RecordsProvider } from '../../store/RecordsContext';
import { useSudoku } from './hooks';

function emptyCells(board: ReturnType<typeof useSudoku>['state']['board']): [number, number][] {
  const cells: [number, number][] = [];
  board.forEach((row, r) => row.forEach((cell, c) => { if (!cell.given) cells.push([r, c]); }));
  return cells;
}

describe('useSudoku undo/redo', () => {
  it('undo 依次回退到上一步，直到开局盘面；redo 依次前进', () => {
    const { result } = renderHook(() => useSudoku(), { wrapper: RecordsProvider });
    const initial = result.current.state;
    const [a, b] = emptyCells(initial.board);
    expect(result.current.canUndo).toBe(false);

    act(() => result.current.setSelectedCell(a));
    act(() => result.current.handleNumber(1));
    const afterA = result.current.state;
    act(() => result.current.setSelectedCell(b));
    act(() => result.current.handleNumber(2));
    const afterB = result.current.state;

    act(() => result.current.handleUndo());
    expect(result.current.state).toBe(afterA);
    act(() => result.current.handleUndo());
    expect(result.current.state).toBe(initial);
    expect(result.current.canUndo).toBe(false);

    act(() => result.current.handleRedo());
    expect(result.current.state).toBe(afterA);
    act(() => result.current.handleRedo());
    expect(result.current.state).toBe(afterB);
    expect(result.current.canRedo).toBe(false);
  });

  it('undo 后再操作会丢弃 redo 分支', () => {
    const { result } = renderHook(() => useSudoku(), { wrapper: RecordsProvider });
    const [a] = emptyCells(result.current.state.board);
    act(() => result.current.setSelectedCell(a));
    act(() => result.current.handleNumber(1));
    act(() => result.current.handleUndo());
    act(() => result.current.handleNumber(2));
    expect(result.current.state.board[a[0]][a[1]].value).toBe(2);
    expect(result.current.canRedo).toBe(false);
    act(() => result.current.handleUndo());
    expect(result.current.state.board[a[0]][a[1]].value).toBe(0);
  });
});

describe('useSudoku pause', () => {
  it('暂停时不能输入/擦除/撤销，继续后恢复', () => {
    const { result } = renderHook(() => useSudoku(), { wrapper: RecordsProvider });
    const [a, b] = emptyCells(result.current.state.board);
    act(() => result.current.setSelectedCell(a));
    act(() => result.current.handleNumber(1));
    expect(result.current.timer.running).toBe(true);

    act(() => result.current.pause());
    expect(result.current.paused).toBe(true);
    const frozen = result.current.state;
    act(() => result.current.handleNumber(2));
    act(() => result.current.handleErase());
    act(() => result.current.handleUndo());
    act(() => result.current.setSelectedCell(b));
    act(() => result.current.handleNumber(3));
    expect(result.current.state).toBe(frozen);
    expect(result.current.timer.running).toBe(false);

    act(() => result.current.resume());
    act(() => result.current.handleNumber(3));
    expect(result.current.state.board[b[0]][b[1]].value).toBe(3);
  });
});
