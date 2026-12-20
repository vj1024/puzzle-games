import { GOMOKU_SIZE, createGomoku, gomokuRules, type GomokuPosition, type GomokuRule, type Stone } from './engine';

export const at = (r: number, c: number) => r * GOMOKU_SIZE + c;

export function board(blacks: [number, number][], whites: [number, number][]): Stone[] {
  const cells: Stone[] = Array(GOMOKU_SIZE * GOMOKU_SIZE).fill(0);
  for (const [r, c] of blacks) cells[at(r, c)] = 1;
  for (const [r, c] of whites) cells[at(r, c)] = 2;
  return cells;
}

/** moves 按"黑、白、黑、白…"交替；blacks 与 whites 一样多（轮到黑）或多 1（轮到白） */
export function positionOf(rule: GomokuRule, blacks: [number, number][], whites: [number, number][]): GomokuPosition {
  if (blacks.length !== whites.length && blacks.length !== whites.length + 1) throw new Error('bad counts');
  const moves: number[] = [];
  blacks.forEach(([r, c], i) => {
    moves.push(at(r, c));
    if (whites[i]) moves.push(at(whites[i][0], whites[i][1]));
  });
  return { rule, cells: board(blacks, whites), moves };
}

/** 逐步落子，任何一步非法就抛错 */
export function playAll(rule: GomokuRule, indices: number[]): GomokuPosition {
  return indices.reduce((p, m) => {
    const next = gomokuRules.play(p, m);
    if (!next) throw new Error(`illegal move ${m}`);
    return next;
  }, createGomoku(rule));
}
