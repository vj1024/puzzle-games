export type Difficulty = 'easy' | 'medium' | 'hard';
export type CellValue = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export type Notes = Set<number>;

export interface SudokuCell {
  value: CellValue;
  given: boolean;  // pre-filled clue
  notes: Notes;
}

export interface SudokuState {
  board: SudokuCell[][];  // 9x9
  solution: number[][];   // complete solution
  difficulty: Difficulty;
}

function createEmptyBoard(): SudokuCell[][] {
  return Array.from({ length: 9 }, () =>
    Array.from({ length: 9 }, () => ({ value: 0, given: false, notes: new Set<number>() }))
  );
}

// Check if placing num at (row, col) is valid
function isValid(board: number[][], row: number, col: number, num: number): boolean {
  for (let c = 0; c < 9; c++) {
    if (board[row][c] === num) return false;
  }
  for (let r = 0; r < 9; r++) {
    if (board[r][col] === num) return false;
  }
  const boxRow = Math.floor(row / 3) * 3;
  const boxCol = Math.floor(col / 3) * 3;
  for (let r = boxRow; r < boxRow + 3; r++) {
    for (let c = boxCol; c < boxCol + 3; c++) {
      if (board[r][c] === num) return false;
    }
  }
  return true;
}

// Solve using backtracking with randomization for generation
function solve(board: number[][], randomize = false): boolean {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (board[r][c] !== 0) continue;
      const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9];
      if (randomize) {
        for (let i = nums.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [nums[i], nums[j]] = [nums[j], nums[i]];
        }
      }
      for (const num of nums) {
        if (isValid(board, r, c, num)) {
          board[r][c] = num;
          if (solve(board, randomize)) return true;
          board[r][c] = 0;
        }
      }
      return false;
    }
  }
  return true;
}

function cloneBoard(board: number[][]): number[][] {
  return board.map(row => [...row]);
}

// Count solutions (stop at 2 to check uniqueness). Mutates board.
export function countSolutions(board: number[][]): number {
  let count = 0;
  function solveCount(): boolean {
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (board[r][c] !== 0) continue;
        for (let num = 1; num <= 9; num++) {
          if (isValid(board, r, c, num)) {
            board[r][c] = num;
            if (solveCount()) return true;
            board[r][c] = 0;
          }
        }
        return false;
      }
    }
    count++;
    return count >= 2;
  }
  solveCount();
  return count;
}

// Generate a Sudoku puzzle
function generatePuzzle(difficulty: Difficulty): { puzzle: number[][]; solution: number[][] } {
  // Generate a complete valid board
  const solution = Array.from({ length: 9 }, () => Array(9).fill(0));
  solve(solution, true);

  const puzzle = cloneBoard(solution);

  // Determine number of cells to remove
  const removeCounts: Record<Difficulty, [number, number]> = {
    easy: [36, 43],    // leave 38-45 clues
    medium: [44, 51],  // leave 30-37 clues
    hard: [52, 57],    // leave 24-29 clues
  };

  const [minRemove, maxRemove] = removeCounts[difficulty];
  const toRemove = minRemove + Math.floor(Math.random() * (maxRemove - minRemove + 1));

  // Create list of all positions and shuffle
  const positions: [number, number][] = [];
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      positions.push([r, c]);
    }
  }
  for (let i = positions.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [positions[i], positions[j]] = [positions[j], positions[i]];
  }

  let removed = 0;
  for (const [r, c] of positions) {
    if (removed >= toRemove) break;
    const backup = puzzle[r][c];
    puzzle[r][c] = 0;

    // 挖掉后不再唯一解就放回，保证题目可纯逻辑推出、且"检查"与标准答案一致
    if (countSolutions(cloneBoard(puzzle)) !== 1) {
      puzzle[r][c] = backup;
      continue;
    }
    removed++;
  }

  return { puzzle, solution };
}

export function initSudoku(difficulty: Difficulty): SudokuState {
  const { puzzle, solution } = generatePuzzle(difficulty);
  const board = createEmptyBoard();
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (puzzle[r][c] !== 0) {
        board[r][c] = { value: puzzle[r][c] as CellValue, given: true, notes: new Set() };
      }
    }
  }
  return { board, solution, difficulty };
}

export function setCellValue(
  state: SudokuState, row: number, col: number, value: CellValue
): SudokuState {
  const cell = state.board[row][col];
  if (cell.given) return state;

  const newBoard = state.board.map(r =>
    r.map(c => ({ ...c, notes: new Set(c.notes) }))
  );
  newBoard[row][col] = { value, given: false, notes: new Set() };
  return { ...state, board: newBoard };
}

export function toggleNote(
  state: SudokuState, row: number, col: number, note: number
): SudokuState {
  const cell = state.board[row][col];
  if (cell.given || cell.value !== 0) return state;

  const newBoard = state.board.map(r =>
    r.map(c => ({ ...c, notes: new Set(c.notes) }))
  );
  const newNotes = new Set(cell.notes);
  if (newNotes.has(note)) newNotes.delete(note);
  else newNotes.add(note);
  newBoard[row][col] = { ...cell, notes: newNotes };
  return { ...state, board: newBoard };
}

export function getConflicts(board: SudokuCell[][], row: number, col: number): Set<string> {
  const conflicts = new Set<string>();
  const val = board[row][col].value;
  if (val === 0) return conflicts;

  // Row
  for (let c = 0; c < 9; c++) {
    if (c !== col && board[row][c].value === val) {
      conflicts.add(`${row}-${c}`);
    }
  }
  // Column
  for (let r = 0; r < 9; r++) {
    if (r !== row && board[r][col].value === val) {
      conflicts.add(`${r}-${col}`);
    }
  }
  // Box
  const boxRow = Math.floor(row / 3) * 3;
  const boxCol = Math.floor(col / 3) * 3;
  for (let r = boxRow; r < boxRow + 3; r++) {
    for (let c = boxCol; c < boxCol + 3; c++) {
      if (r !== row && c !== col && board[r][c].value === val) {
        conflicts.add(`${r}-${c}`);
      }
    }
  }
  return conflicts;
}

// Check if the board is a complete valid Sudoku (rule-based, not solution-based)
export function isComplete(state: SudokuState): boolean {
  const board = state.board;
  for (let r = 0; r < 9; r++) {
    const rowSet = new Set<number>();
    for (let c = 0; c < 9; c++) {
      const v = board[r][c].value;
      if (v === 0 || rowSet.has(v)) return false;
      rowSet.add(v);
    }
  }
  for (let c = 0; c < 9; c++) {
    const colSet = new Set<number>();
    for (let r = 0; r < 9; r++) {
      const v = board[r][c].value;
      if (colSet.has(v)) return false;
      colSet.add(v);
    }
  }
  for (let br = 0; br < 3; br++) {
    for (let bc = 0; bc < 3; bc++) {
      const boxSet = new Set<number>();
      for (let r = br * 3; r < br * 3 + 3; r++) {
        for (let c = bc * 3; c < bc * 3 + 3; c++) {
          const v = board[r][c].value;
          if (boxSet.has(v)) return false;
          boxSet.add(v);
        }
      }
    }
  }
  return true;
}

// Check filled cells against the solution, return keys of incorrect cells
export function checkSolution(state: SudokuState): Set<string> {
  const errors = new Set<string>();
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const cell = state.board[r][c];
      if (!cell.given && cell.value !== 0 && cell.value !== state.solution[r][c]) {
        errors.add(`${r}-${c}`);
      }
    }
  }
  return errors;
}

export function eraseCell(state: SudokuState, row: number, col: number): SudokuState {
  const cell = state.board[row][col];
  if (cell.given) return state;
  const newBoard = state.board.map(r =>
    r.map(c => ({ ...c, notes: new Set(c.notes) }))
  );
  newBoard[row][col] = { value: 0, given: false, notes: new Set() };
  return { ...state, board: newBoard };
}
