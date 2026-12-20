import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { RecordsProvider, useRecords, type BoardGameHistoryEntry } from './RecordsContext';

const base: Omit<BoardGameHistoryEntry, 'completedAt'> = {
  game: 'gomoku', mode: 'pve', level: 3, humanPlayer: 0, winner: 0, reason: 'five', moves: 9, time: 1000,
};
const zero = { win: 0, loss: 0, draw: 0 };

function setup() {
  return renderHook(() => useRecords(), { wrapper: RecordsProvider });
}

describe('棋类战绩', () => {
  beforeEach(() => localStorage.clear());

  it('pve 胜负和分别计入对应难度', () => {
    const { result } = setup();
    act(() => result.current.saveBoardGameResult({ ...base, winner: 0 }));
    act(() => result.current.saveBoardGameResult({ ...base, winner: 1 }));
    act(() => result.current.saveBoardGameResult({ ...base, winner: null, reason: 'board-full' }));
    expect(result.current.getBoardGameStats('gomoku', 3)).toEqual({ win: 1, loss: 1, draw: 1 });
    expect(result.current.getBoardGameStats('gomoku', 2)).toEqual(zero);
  });

  it('variant 不同的战绩分开统计（如围棋棋盘大小）', () => {
    const { result } = setup();
    act(() => result.current.saveBoardGameResult({ ...base, game: 'go', variant: '9', winner: 0 }));
    act(() => result.current.saveBoardGameResult({ ...base, game: 'go', variant: '19', winner: 1 }));
    expect(result.current.getBoardGameStats('go', 3, '9')).toEqual({ win: 1, loss: 0, draw: 0 });
    expect(result.current.getBoardGameStats('go', 3, '19')).toEqual({ win: 0, loss: 1, draw: 0 });
    expect(result.current.getBoardGameStats('go', 3, '13')).toEqual(zero);
    expect(result.current.history[0]).toMatchObject({ game: 'go', variant: '19' });
  });

  it('人执后手时 winner===humanPlayer 才算胜', () => {
    const { result } = setup();
    act(() => result.current.saveBoardGameResult({ ...base, humanPlayer: 1, winner: 1 }));
    expect(result.current.getBoardGameStats('gomoku', 3)).toEqual({ win: 1, loss: 0, draw: 0 });
  });

  it('pvp 只记历史不计战绩', () => {
    const { result } = setup();
    act(() => result.current.saveBoardGameResult({ ...base, mode: 'pvp', level: undefined, humanPlayer: undefined }));
    const h = result.current.history[0];
    expect(h.game).toBe('gomoku');
    expect(typeof h.completedAt).toBe('number');
    for (const lv of [1, 2, 3, 4, 5] as const) {
      expect(result.current.getBoardGameStats('gomoku', lv)).toEqual(zero);
    }
  });

  it('旧数据没有 boardGames 字段时不崩溃', () => {
    localStorage.setItem('records', JSON.stringify({ slidingPuzzle: {}, sudoku: {} }));
    const { result } = setup();
    expect(result.current.getBoardGameStats('gomoku', 1)).toEqual(zero);
    act(() => result.current.saveBoardGameResult({ ...base, level: 1 }));
    expect(result.current.getBoardGameStats('gomoku', 1)).toEqual({ win: 1, loss: 0, draw: 0 });
  });
});
