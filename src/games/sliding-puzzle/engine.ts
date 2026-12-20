export type SlidingState = {
  size: number;
  tiles: number[]; // 0 = empty
  emptyIndex: number;
  steps: number;
};

// Create solved state: [1, 2, 3, ..., n*n-1, 0]
function createSolved(size: number): number[] {
  const total = size * size;
  const tiles: number[] = [];
  for (let i = 1; i < total; i++) tiles.push(i);
  tiles.push(0);
  return tiles;
}

// Shuffle by making random valid moves (guarantees solvability)
function shuffle(tiles: number[], size: number, moves: number): { tiles: number[]; emptyIndex: number } {
  let emptyIndex = tiles.indexOf(0);
  let lastMove = -1;

  for (let i = 0; i < moves; i++) {
    const neighbors = getNeighbors(emptyIndex, size);
    // Avoid immediately undoing the last move
    const candidates = neighbors.filter(n => n !== lastMove);
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    lastMove = emptyIndex;
    [tiles[emptyIndex], tiles[pick]] = [tiles[pick], tiles[emptyIndex]];
    emptyIndex = pick;
  }

  return { tiles: [...tiles], emptyIndex };
}

function getNeighbors(index: number, size: number): number[] {
  const row = Math.floor(index / size);
  const col = index % size;
  const neighbors: number[] = [];
  if (row > 0) neighbors.push(index - size);
  if (row < size - 1) neighbors.push(index + size);
  if (col > 0) neighbors.push(index - 1);
  if (col < size - 1) neighbors.push(index + 1);
  return neighbors;
}

export function initSlidingPuzzle(size: number): SlidingState {
  const tiles = createSolved(size);
  const moveCount = size * size * 20; // more moves for larger puzzles
  const result = shuffle(tiles, size, moveCount);
  return { size, tiles: result.tiles, emptyIndex: result.emptyIndex, steps: 0 };
}

export function moveTile(state: SlidingState, tileIndex: number): SlidingState | null {
  const { size, tiles, emptyIndex, steps } = state;
  const neighbors = getNeighbors(emptyIndex, size);
  if (!neighbors.includes(tileIndex)) return null;

  const newTiles = [...tiles];
  [newTiles[emptyIndex], newTiles[tileIndex]] = [newTiles[tileIndex], newTiles[emptyIndex]];
  return { size, tiles: newTiles, emptyIndex: tileIndex, steps: steps + 1 };
}

/**
 * Move multiple tiles at once.
 * If tileIndex is in the same row/column as the empty space (but not adjacent),
 * slide all tiles between them toward the empty space.
 * Returns new state with updated steps = steps + number of tiles moved.
 */
export function moveTiles(state: SlidingState, tileIndex: number): SlidingState | null {
  const { size, tiles, emptyIndex, steps } = state;

  if (tiles[tileIndex] === 0) return null;

  const tileRow = Math.floor(tileIndex / size);
  const tileCol = tileIndex % size;
  const emptyRow = Math.floor(emptyIndex / size);
  const emptyCol = emptyIndex % size;

  // Same row: slide horizontally
  if (tileRow === emptyRow && tileCol !== emptyCol) {
    const newTiles = [...tiles];
    const row = tileRow;
    if (tileCol > emptyCol) {
      // Tiles are to the right of empty, slide left
      for (let c = emptyCol; c < tileCol; c++) {
        newTiles[row * size + c] = newTiles[row * size + c + 1];
      }
    } else {
      // Tiles are to the left of empty, slide right
      for (let c = emptyCol; c > tileCol; c--) {
        newTiles[row * size + c] = newTiles[row * size + c - 1];
      }
    }
    newTiles[tileIndex] = 0;
    const movedCount = Math.abs(tileCol - emptyCol);
    return { size, tiles: newTiles, emptyIndex: tileIndex, steps: steps + movedCount };
  }

  // Same column: slide vertically
  if (tileCol === emptyCol && tileRow !== emptyRow) {
    const newTiles = [...tiles];
    const col = tileCol;
    if (tileRow > emptyRow) {
      // Tiles are below empty, slide up
      for (let r = emptyRow; r < tileRow; r++) {
        newTiles[r * size + col] = newTiles[(r + 1) * size + col];
      }
    } else {
      // Tiles are above empty, slide down
      for (let r = emptyRow; r > tileRow; r--) {
        newTiles[r * size + col] = newTiles[(r - 1) * size + col];
      }
    }
    newTiles[tileIndex] = 0;
    const movedCount = Math.abs(tileRow - emptyRow);
    return { size, tiles: newTiles, emptyIndex: tileIndex, steps: steps + movedCount };
  }

  // Not in same row/column, or adjacent — fall back to single move
  return moveTile(state, tileIndex);
}

// Direction-based move for keyboard: move tile INTO empty space
// ArrowUp means the tile below the empty space moves up
export function moveByDirection(state: SlidingState, direction: 'up' | 'down' | 'left' | 'right'): SlidingState | null {
  const { size, emptyIndex } = state;
  const row = Math.floor(emptyIndex / size);
  const col = emptyIndex % size;

  let tileIndex: number;
  switch (direction) {
    case 'up':    tileIndex = row < size - 1 ? emptyIndex + size : -1; break;
    case 'down':  tileIndex = row > 0 ? emptyIndex - size : -1; break;
    case 'left':  tileIndex = col < size - 1 ? emptyIndex + 1 : -1; break;
    case 'right': tileIndex = col > 0 ? emptyIndex - 1 : -1; break;
  }

  if (tileIndex < 0) return null;
  return moveTile(state, tileIndex);
}

export function isComplete(state: SlidingState): boolean {
  const solved = createSolved(state.size);
  return state.tiles.every((tile, i) => tile === solved[i]);
}

export function serialize(state: SlidingState): string {
  return JSON.stringify(state);
}

export function deserialize(data: string): SlidingState {
  return JSON.parse(data);
}
