import { describe, it, expect } from 'vitest';
import {
  initSudoku, setCellValue, toggleNote, eraseCell,
  isComplete, getConflicts, checkSolution, countSolutions,
  type CellValue,
} from './engine';

describe('Sudoku Engine', () => {
  describe('initSudoku', () => {
    it('creates a valid easy puzzle', () => {
      const state = initSudoku('easy');
      expect(state.difficulty).toBe('easy');
      expect(state.board).toHaveLength(9);
      expect(state.board[0]).toHaveLength(9);
      expect(state.solution).toHaveLength(9);

      // Count given cells
      let givenCount = 0;
      for (const row of state.board) {
        for (const cell of row) {
          if (cell.given) givenCount++;
        }
      }
      expect(givenCount).toBeGreaterThanOrEqual(38);
      expect(givenCount).toBeLessThanOrEqual(45);
    });

    it('creates a valid medium puzzle', () => {
      const state = initSudoku('medium');
      let givenCount = 0;
      for (const row of state.board) {
        for (const cell of row) {
          if (cell.given) givenCount++;
        }
      }
      expect(givenCount).toBeGreaterThanOrEqual(30);
      expect(givenCount).toBeLessThanOrEqual(37);
    });

    it('creates a valid hard puzzle', () => {
      const state = initSudoku('hard');
      let givenCount = 0;
      for (const row of state.board) {
        for (const cell of row) {
          if (cell.given) givenCount++;
        }
      }
      expect(givenCount).toBeGreaterThanOrEqual(24);
      expect(givenCount).toBeLessThanOrEqual(29);
    });

    it('solution has all values 1-9 in every row', () => {
      const state = initSudoku('easy');
      for (const row of state.solution) {
        const sorted = [...row].sort();
        expect(sorted).toEqual([1,2,3,4,5,6,7,8,9]);
      }
    });

    it('solution has all values 1-9 in every column', () => {
      const state = initSudoku('easy');
      for (let c = 0; c < 9; c++) {
        const col = state.solution.map(row => row[c]).sort();
        expect(col).toEqual([1,2,3,4,5,6,7,8,9]);
      }
    });

    it('given cells match solution', () => {
      const state = initSudoku('easy');
      for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) {
          if (state.board[r][c].given) {
            expect(state.board[r][c].value).toBe(state.solution[r][c]);
          }
        }
      }
    });
  });

  describe('setCellValue', () => {
    it('sets a value on a non-given cell', () => {
      const state = initSudoku('easy');
      // Find a non-given cell
      let r = -1, c = -1;
      for (let i = 0; i < 9; i++) {
        for (let j = 0; j < 9; j++) {
          if (!state.board[i][j].given) { r = i; c = j; break; }
        }
        if (r >= 0) break;
      }
      const next = setCellValue(state, r, c, 5);
      expect(next.board[r][c].value).toBe(5);
      expect(next.board[r][c].given).toBe(false);
    });

    it('cannot change a given cell', () => {
      const state = initSudoku('easy');
      let r = -1, c = -1;
      for (let i = 0; i < 9; i++) {
        for (let j = 0; j < 9; j++) {
          if (state.board[i][j].given) { r = i; c = j; break; }
        }
        if (r >= 0) break;
      }
      const next = setCellValue(state, r, c, 9);
      // Should return same state
      expect(next).toBe(state);
    });
  });

  describe('toggleNote', () => {
    it('adds and removes notes', () => {
      const state = initSudoku('easy');
      let r = -1, c = -1;
      for (let i = 0; i < 9; i++) {
        for (let j = 0; j < 9; j++) {
          if (!state.board[i][j].given && state.board[i][j].value === 0) { r = i; c = j; break; }
        }
        if (r >= 0) break;
      }
      const s1 = toggleNote(state, r, c, 3);
      expect(s1.board[r][c].notes.has(3)).toBe(true);
      const s2 = toggleNote(s1, r, c, 3);
      expect(s2.board[r][c].notes.has(3)).toBe(false);
    });
  });

  describe('eraseCell', () => {
    it('clears a user-entered value', () => {
      const state = initSudoku('easy');
      let r = -1, c = -1;
      for (let i = 0; i < 9; i++) {
        for (let j = 0; j < 9; j++) {
          if (!state.board[i][j].given) { r = i; c = j; break; }
        }
        if (r >= 0) break;
      }
      const withValue = setCellValue(state, r, c, 5);
      const erased = eraseCell(withValue, r, c);
      expect(erased.board[r][c].value).toBe(0);
    });
  });

  describe('getConflicts', () => {
    it('detects row conflicts', () => {
      const state = initSudoku('easy');
      // Find an empty row and create a conflict
      let r = -1, c1 = -1, c2 = -1;
      for (let i = 0; i < 9; i++) {
        const empties: number[] = [];
        for (let j = 0; j < 9; j++) {
          if (!state.board[i][j].given) empties.push(j);
        }
        if (empties.length >= 2) {
          r = i; c1 = empties[0]; c2 = empties[1]; break;
        }
      }
      let s = setCellValue(state, r, c1, 5);
      s = setCellValue(s, r, c2, 5);
      const conflicts = getConflicts(s.board, r, c1);
      expect(conflicts.size).toBeGreaterThan(0);
      expect(conflicts.has(`${r}-${c2}`)).toBe(true);
    });
  });

  describe('isComplete', () => {
    it('returns false for incomplete board', () => {
      const state = initSudoku('easy');
      expect(isComplete(state)).toBe(false);
    });

    it('returns true when board matches solution', () => {
      const state = initSudoku('easy');
      // Fill all cells with solution
      let current = state;
      for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) {
          if (!current.board[r][c].given) {
            current = setCellValue(current, r, c, state.solution[r][c] as CellValue);
          }
        }
      }
      expect(isComplete(current)).toBe(true);
    });

    it('accepts any valid solution, not just the stored one', () => {
      // Create a known valid board that is different from any generated solution
      const validBoard: number[][] = [
        [5,3,4,6,7,8,9,1,2],
        [6,7,2,1,9,5,3,4,8],
        [1,9,8,3,4,2,5,6,7],
        [8,5,9,7,6,1,4,2,3],
        [4,2,6,8,5,3,7,9,1],
        [7,1,3,9,2,4,8,5,6],
        [9,6,1,5,3,7,2,8,4],
        [2,8,7,4,1,9,6,3,5],
        [3,4,5,2,8,6,1,7,9],
      ];
      // Build a state with this board (use it as both board and solution)
      const state = initSudoku('easy');
      const current = { ...state, board: state.board.map((row, r) =>
        row.map((cell, c) => ({
          ...cell,
          value: validBoard[r][c] as CellValue,
          given: true,
          notes: new Set<number>(),
        }))
      )};
      // isComplete should return true because it's a valid Sudoku
      expect(isComplete(current)).toBe(true);
    });
  });

  describe('checkSolution', () => {
    it('returns empty set when all user values match solution', () => {
      const state = initSudoku('easy');
      let current = state;
      for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) {
          if (!current.board[r][c].given) {
            current = setCellValue(current, r, c, state.solution[r][c] as CellValue);
          }
        }
      }
      expect(checkSolution(current).size).toBe(0);
    });

    it('identifies cells that differ from solution', () => {
      const state = initSudoku('easy');
      // Find a non-given cell and set a wrong value
      let r = -1, c = -1;
      for (let i = 0; i < 9; i++) {
        for (let j = 0; j < 9; j++) {
          if (!state.board[i][j].given) { r = i; c = j; break; }
        }
        if (r >= 0) break;
      }
      const correctVal = state.solution[r][c];
      const wrongVal = (correctVal % 9) + 1;
      const withWrong = setCellValue(state, r, c, wrongVal as CellValue);
      const errors = checkSolution(withWrong);
      expect(errors.has(`${r}-${c}`)).toBe(true);
    });
  });

  describe('puzzle generation', () => {
    it.each(['easy', 'medium', 'hard'] as const)('%s 题目有唯一解', (d) => {
      for (let i = 0; i < 10; i++) {
        const board = initSudoku(d).board.map(row => row.map(cell => cell.value as number));
        expect(countSolutions(board)).toBe(1);
      }
    });
  });
});
