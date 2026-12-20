import { describe, it, expect } from 'vitest';
import {
  initSlidingPuzzle, moveTile, moveTiles, moveByDirection, isComplete,
} from './engine';

describe('Sliding Puzzle Engine', () => {
  describe('initSlidingPuzzle', () => {
    it('creates a 3x3 puzzle', () => {
      const state = initSlidingPuzzle(3);
      expect(state.size).toBe(3);
      expect(state.tiles).toHaveLength(9);
      expect(state.tiles.filter(t => t === 0)).toHaveLength(1);
      expect(state.steps).toBe(0);
    });

    it('creates a 10x10 puzzle', () => {
      const state = initSlidingPuzzle(10);
      expect(state.size).toBe(10);
      expect(state.tiles).toHaveLength(100);
      expect(state.tiles.filter(t => t === 0)).toHaveLength(1);
    });

    it('shuffles the tiles (not in solved order)', () => {
      const state = initSlidingPuzzle(4);
      // It's theoretically possible but astronomically unlikely
      // that a shuffle produces the solved state
      const solved = [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,0];
      const isShuffled = state.tiles.some((t, i) => t !== solved[i]);
      expect(isShuffled).toBe(true);
    });
  });

  describe('moveTile', () => {
    it('moves a tile adjacent to the empty space', () => {
      // Set up: empty at index 0, tile 1 at index 1
      const tiles = [0, 1, 2, 3, 4, 5, 6, 7, 8];
      const state = { size: 3, tiles, emptyIndex: 0, steps: 0 };
      const result = moveTile(state, 1);
      expect(result).not.toBeNull();
      expect(result!.tiles[0]).toBe(1);
      expect(result!.tiles[1]).toBe(0);
      expect(result!.steps).toBe(1);
    });

    it('rejects non-adjacent tile moves', () => {
      const tiles = [0, 1, 2, 3, 4, 5, 6, 7, 8];
      const state = { size: 3, tiles, emptyIndex: 0, steps: 0 };
      const result = moveTile(state, 4);
      expect(result).toBeNull();
    });
  });

  describe('moveByDirection', () => {
    it('moves tile up (tile below empty moves up)', () => {
      const tiles = [1, 2, 3, 0, 4, 5, 6, 7, 8];
      const state = { size: 3, tiles, emptyIndex: 3, steps: 0 };
      const result = moveByDirection(state, 'up');
      expect(result).not.toBeNull();
      expect(result!.tiles[3]).toBe(6);
      expect(result!.tiles[6]).toBe(0);
    });

    it('returns null at boundary', () => {
      const tiles = [0, 1, 2, 3, 4, 5, 6, 7, 8];
      const state = { size: 3, tiles, emptyIndex: 0, steps: 0 };
      expect(moveByDirection(state, 'down')).toBeNull();
      expect(moveByDirection(state, 'right')).toBeNull();
    });
  });

  describe('moveTiles (multi-tile slide)', () => {
    it('slides 2 tiles in same row to the left', () => {
      // 4x4 row 0: [_, 1, 2, 3] → click 3 → [1, 2, 3, _]
      const tiles = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
      const state = { size: 4, tiles, emptyIndex: 0, steps: 0 };
      const result = moveTiles(state, 3); // click tile at index 3 (value 3)
      expect(result).not.toBeNull();
      expect(result!.tiles.slice(0, 4)).toEqual([1, 2, 3, 0]);
      expect(result!.emptyIndex).toBe(3);
      expect(result!.steps).toBe(3); // 3 tiles moved
    });

    it('slides 2 tiles in same row to the right', () => {
      // 4x4 row 0: [1, 2, 3, _,] → click 1 → [_, 1, 2, 3]
      const tiles = [1, 2, 3, 0, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
      const state = { size: 4, tiles, emptyIndex: 3, steps: 0 };
      const result = moveTiles(state, 0); // click tile at index 0 (value 1)
      expect(result).not.toBeNull();
      expect(result!.tiles.slice(0, 4)).toEqual([0, 1, 2, 3]);
      expect(result!.emptyIndex).toBe(0);
      expect(result!.steps).toBe(3);
    });

    it('slides tiles in same column upward', () => {
      // 3x3 col 0: top=empty, middle=4, bottom=7 → click 7
      // indices: 0=empty, 3=4, 6=7
      const tiles = [0, 1, 2, 4, 5, 6, 7, 8, 3];
      const state = { size: 3, tiles, emptyIndex: 0, steps: 0 };
      const result = moveTiles(state, 6); // click tile 7 at index 6
      expect(result).not.toBeNull();
      expect(result!.tiles[0]).toBe(4);
      expect(result!.tiles[3]).toBe(7);
      expect(result!.tiles[6]).toBe(0);
      expect(result!.steps).toBe(2);
    });

    it('falls back to single move for adjacent tile', () => {
      const tiles = [0, 1, 2, 3, 4, 5, 6, 7, 8];
      const state = { size: 3, tiles, emptyIndex: 0, steps: 5 };
      const result = moveTiles(state, 1); // adjacent, single move
      expect(result).not.toBeNull();
      expect(result!.tiles[0]).toBe(1);
      expect(result!.tiles[1]).toBe(0);
      expect(result!.steps).toBe(6);
    });

    it('returns null for diagonal tile', () => {
      const tiles = [0, 1, 2, 3, 4, 5, 6, 7, 8];
      const state = { size: 3, tiles, emptyIndex: 0, steps: 0 };
      const result = moveTiles(state, 4); // not same row/col
      expect(result).toBeNull();
    });
  });

  describe('isComplete', () => {
    it('detects solved state', () => {
      const state = {
        size: 3,
        tiles: [1, 2, 3, 4, 5, 6, 7, 8, 0],
        emptyIndex: 8,
        steps: 10,
      };
      expect(isComplete(state)).toBe(true);
    });

    it('detects unsolved state', () => {
      const state = {
        size: 3,
        tiles: [1, 2, 3, 4, 5, 0, 7, 8, 6],
        emptyIndex: 5,
        steps: 3,
      };
      expect(isComplete(state)).toBe(false);
    });
  });
});
