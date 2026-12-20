import { KOMI, neighbors, type GoScore, type GoSize, type GoStone } from './engine';

/**
 * 中国规则数子：活子 + 只与一种颜色相邻的空区域（死子先移除，按空点算）。
 * owner[i] 为该点计入的一方（0 = 都不计，如单官、双活中的公气）。
 */
export function scoreArea(cells: GoStone[], size: GoSize, dead: number[]): { score: GoScore; owner: GoStone[] } {
  const board = cells.slice();
  for (const i of dead) board[i] = 0;
  const owner: GoStone[] = board.slice();
  const visited = new Uint8Array(board.length);
  for (let start = 0; start < board.length; start++) {
    if (board[start] !== 0 || visited[start]) continue;
    const region: number[] = [];
    const borders = new Set<GoStone>();
    const stack = [start];
    visited[start] = 1;
    while (stack.length) {
      const i = stack.pop()!;
      region.push(i);
      for (const n of neighbors(i, size)) {
        if (board[n] !== 0) borders.add(board[n]);
        else if (!visited[n]) { visited[n] = 1; stack.push(n); }
      }
    }
    const who: GoStone = borders.size === 1 ? [...borders][0] : 0;
    for (const i of region) owner[i] = who;
  }
  let black = 0, white = 0;
  for (const o of owner) {
    if (o === 1) black++;
    else if (o === 2) white++;
  }
  return { score: { black, white: white + KOMI }, owner };
}
