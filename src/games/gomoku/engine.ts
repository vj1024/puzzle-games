import type { GameOutcome, Rules } from '../board-common/types';
import { forbiddenKind, type ForbiddenKind } from './renju';

export const GOMOKU_SIZE = 15;
const CELLS = GOMOKU_SIZE * GOMOKU_SIZE;

/** 空 / 黑 / 白 */
export type Stone = 0 | 1 | 2;
export type GomokuRule = 'freestyle' | 'renju';
/** cells 长 225，下标 = row*15+col；moves 为落子顺序 */
export interface GomokuPosition { rule: GomokuRule; cells: Stone[]; moves: number[] }

/** 四个方向：横、竖、主对角、副对角 */
export const DIRECTIONS: readonly [number, number][] = [[0, 1], [1, 0], [1, 1], [1, -1]];

/** 沿 (dr, dc) 从 index 走 k 步后的下标，出界返回 -1 */
export function step(index: number, dr: number, dc: number, k: number): number {
  const r = Math.floor(index / GOMOKU_SIZE) + dr * k;
  const c = (index % GOMOKU_SIZE) + dc * k;
  return r < 0 || r >= GOMOKU_SIZE || c < 0 || c >= GOMOKU_SIZE ? -1 : r * GOMOKU_SIZE + c;
}

/** 过 index、与 index 同色、沿 (dr, dc) 双向连续的子数 */
export function runLength(cells: Stone[], index: number, dr: number, dc: number): number {
  const color = cells[index];
  if (!color) return 0;
  let n = 1;
  for (const sign of [1, -1]) {
    for (let k = 1; ; k++) {
      const i = step(index, dr * sign, dc * sign, k);
      if (i < 0 || cells[i] !== color) break;
      n++;
    }
  }
  return n;
}

/** 最后一手所在的获胜连线（五连或可算赢的长连）的全部棋子，按下标排序；没有则为空 */
export function winningLine(p: GomokuPosition): number[] {
  const last = p.moves[p.moves.length - 1];
  if (last === undefined) return [];
  const color = p.cells[last];
  // 连珠规则下黑棋只有恰好五连才算赢，长连是禁手
  const wins = (n: number) => (color === 2 || p.rule === 'freestyle' ? n >= 5 : n === 5);
  for (const [dr, dc] of DIRECTIONS) {
    const line = [last];
    for (const sign of [1, -1]) {
      for (let k = 1; ; k++) {
        const i = step(last, dr * sign, dc * sign, k);
        if (i < 0 || p.cells[i] !== color) break;
        line.push(i);
      }
    }
    if (wins(line.length)) return line.sort((a, b) => a - b);
  }
  return [];
}

/** 连珠规则下轮到黑棋时，所有禁手点及其种类；其余情况为空 */
export function forbiddenPoints(p: GomokuPosition): Map<number, ForbiddenKind> {
  const out = new Map<number, ForbiddenKind>();
  if (p.rule !== 'renju' || p.moves.length % 2 !== 0 || outcome(p)) return out;
  p.cells.forEach((s, i) => {
    const kind = s === 0 ? forbiddenKind(p.cells, i) : null;
    if (kind) out.set(i, kind);
  });
  return out;
}

export function createGomoku(rule: GomokuRule): GomokuPosition {
  return { rule, cells: Array(CELLS).fill(0), moves: [] };
}

/** 只根据最后一手判断，不扫全盘 */
function outcome(p: GomokuPosition): GameOutcome | null {
  const last = p.moves[p.moves.length - 1];
  if (last === undefined) return null;
  const color = p.cells[last];
  const runs = DIRECTIONS.map(([dr, dc]) => runLength(p.cells, last, dr, dc));
  if (color === 2 || p.rule === 'freestyle') {
    if (runs.some(n => n >= 5)) return { winner: color === 1 ? 0 : 1, reason: 'five' };
  } else {
    if (runs.includes(5)) return { winner: 0, reason: 'five' };
    const before = p.cells.slice();
    before[last] = 0;
    if (forbiddenKind(before, last)) return { winner: 1, reason: 'forbidden' };
  }
  return p.moves.length === CELLS ? { winner: null, reason: 'board-full' } : null;
}

export const gomokuRules: Rules<GomokuPosition, number> = {
  toMove: p => (p.moves.length % 2) as 0 | 1,
  play(p, m) {
    if (!Number.isInteger(m) || m < 0 || m >= CELLS || p.cells[m] !== 0 || outcome(p)) return null;
    const cells = p.cells.slice();
    cells[m] = p.moves.length % 2 === 0 ? 1 : 2;
    return { rule: p.rule, cells, moves: [...p.moves, m] };
  },
  outcome,
};
