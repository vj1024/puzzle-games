import { DIRECTIONS, runLength, step, type Stone } from './engine';

export type ForbiddenKind = 'double-three' | 'double-four' | 'overline';

const MAX_DEPTH = 4;

/**
 * 黑在 p 已落子的 cells 上，沿 dir 找"再下一子就恰好成五且五连包含 p"的空点，
 * 返回这些点相对 p 的偏移 k。
 */
function fivePoints(cells: Stone[], p: number, dr: number, dc: number): number[] {
  const ks: number[] = [];
  for (let k = -4; k <= 4; k++) {
    const q = step(p, dr, dc, k);
    if (k === 0 || q < 0 || cells[q] !== 0) continue;
    cells[q] = 1;
    if (runLength(cells, q, dr, dc) === 5 && runLength(cells, p, dr, dc) === 5) ks.push(k);
    cells[q] = 0;
  }
  return ks;
}

/** 该方向四的个数：活四（两个成五点相距 5）只算 1 个 */
function fourCount(ks: number[]): number {
  return ks.length === 2 && Math.abs(ks[0] - ks[1]) === 5 ? 1 : ks.length;
}

const isOpenFour = (ks: number[]) => ks.length === 2 && Math.abs(ks[0] - ks[1]) === 5;

/** 该方向是否为活三：存在空点 q，补上后成活四，且 q 本身不是禁手 */
function isThree(cells: Stone[], p: number, dr: number, dc: number, depth: number): boolean {
  for (let k = -4; k <= 4; k++) {
    const q = step(p, dr, dc, k);
    if (k === 0 || q < 0 || cells[q] !== 0) continue;
    cells[q] = 1;
    const open = isOpenFour(fivePoints(cells, p, dr, dc));
    cells[q] = 0;
    if (open && (depth >= MAX_DEPTH || check(cells, q, depth + 1) === null)) return true;
  }
  return false;
}

/** cells 中 p 已放黑子；判断顺序：五连 → 长连 → 四四 → 三三 */
function check(cells: Stone[], p: number, depth: number): ForbiddenKind | null {
  cells[p] = 1;
  try {
    const runs = DIRECTIONS.map(([dr, dc]) => runLength(cells, p, dr, dc));
    if (runs.includes(5)) return null;
    if (runs.some(n => n >= 6)) return 'overline';
    const fours = DIRECTIONS.map(([dr, dc]) => fourCount(fivePoints(cells, p, dr, dc)));
    if (fours.reduce((a, b) => a + b, 0) >= 2) return 'double-four';
    let threes = 0;
    for (let d = 0; d < DIRECTIONS.length; d++) {
      if (fours[d] === 0 && isThree(cells, p, DIRECTIONS[d][0], DIRECTIONS[d][1], depth)) threes++;
    }
    return threes >= 2 ? 'double-three' : null;
  } finally {
    cells[p] = 0;
  }
}

/** 判断黑棋下在空点 index 是否为禁手（cells 里 index 处为空，不会修改 cells） */
export function forbiddenKind(cells: Stone[], index: number): ForbiddenKind | null {
  return check(cells.slice(), index, 0);
}
