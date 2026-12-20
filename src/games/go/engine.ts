// 围棋规则（中国规则）：提子、禁自杀、全局同形禁着（Zobrist），连续两次停一手进入点目。
import type { GameOutcome, Rules } from '../board-common/types';
import { scoreArea } from './scoring';
import { zobristKey } from './zobrist';

export type GoSize = 9 | 13 | 19;
export const GO_SIZES: readonly GoSize[] = [9, 13, 19];
export const KOMI = 7.5;
/** 空 / 黑 / 白 */
export type GoStone = 0 | 1 | 2;
export type GoPhase = 'play' | 'scoring' | 'ended';
export type GoMove =
  | { type: 'play'; index: number }
  | { type: 'pass' }
  | { type: 'toggleDead'; index: number } // 点目：切换 index 所在整块的死活
  | { type: 'setDead'; dead: number[] }   // 点目：整体设置死子（自动判断）
  | { type: 'resume' }                    // 点目：取消点目，继续对局
  | { type: 'score' };                    // 点目：确认结果
/** white 已含贴目 */
export interface GoScore { black: number; white: number }
export interface GoPosition {
  size: GoSize;
  cells: GoStone[];           // 长 size*size，下标 = row*size+col
  moves: GoMove[];            // 只含 play / pass；toMove = moves.length % 2
  captures: [number, number]; // [黑提白子数, 白提黑子数]
  passes: number;             // 连续停一手次数（resume 后清零）
  hashes: string[];           // 开局起出现过的全局局面键（含当前）
  phase: GoPhase;
  dead: number[];             // 点目阶段被标为死子的点
  score: GoScore | null;      // phase === 'ended' 时有值
}

export function createGo(size: GoSize): GoPosition {
  const cells: GoStone[] = Array(size * size).fill(0);
  return { size, cells, moves: [], captures: [0, 0], passes: 0, hashes: [zobristKey(cells, size)], phase: 'play', dead: [], score: null };
}

export function neighbors(index: number, size: number): number[] {
  const r = Math.floor(index / size), c = index % size;
  const out: number[] = [];
  if (r > 0) out.push(index - size);
  if (r < size - 1) out.push(index + size);
  if (c > 0) out.push(index - 1);
  if (c < size - 1) out.push(index + 1);
  return out;
}

/** index 处棋子所在的整块及其气 */
export function groupAt(cells: GoStone[], size: GoSize, index: number): { stones: number[]; liberties: number[] } {
  const color = cells[index];
  const stones: number[] = [];
  const liberties = new Set<number>();
  if (!color) return { stones, liberties: [] };
  const seen = new Set([index]);
  const stack = [index];
  while (stack.length) {
    const i = stack.pop()!;
    stones.push(i);
    for (const n of neighbors(i, size)) {
      if (cells[n] === 0) liberties.add(n);
      else if (cells[n] === color && !seen.has(n)) { seen.add(n); stack.push(n); }
    }
  }
  return { stones, liberties: [...liberties] };
}

/** next 由 prev 落一子得到且提了子时：被提的点，以及与之相邻的落子方棋子（"围住它们的子"）；否则 null */
export function captureInfo(prev: GoPosition, next: GoPosition): { captured: number[]; attackers: number[] } | null {
  const last = next.moves[next.moves.length - 1];
  if (last?.type !== 'play' || next.moves.length !== prev.moves.length + 1) return null;
  const captured = prev.cells.flatMap((s, i) => (s !== 0 && next.cells[i] === 0 ? [i] : []));
  if (!captured.length) return null;
  const color = next.cells[last.index];
  const attackers = new Set<number>();
  for (const i of captured) {
    for (const n of neighbors(i, next.size)) if (next.cells[n] === color) attackers.add(n);
  }
  return { captured, attackers: [...attackers].sort((a, b) => a - b) };
}

/** 不能落子的原因：已有子（或越界）、自杀、全局同形（打劫） */
export type PlayError = 'occupied' | 'suicide' | 'ko';

/** 对局阶段在 index 落子不合法时返回原因，合法返回 null */
export function playError(p: GoPosition, index: number): PlayError | null {
  const r = tryPlace(p, index);
  return typeof r === 'string' ? r : null;
}

function placeStone(p: GoPosition, index: number): GoPosition | null {
  const r = tryPlace(p, index);
  return typeof r === 'string' ? null : r;
}

function tryPlace(p: GoPosition, index: number): GoPosition | PlayError {
  if (!Number.isInteger(index) || index < 0 || index >= p.cells.length || p.cells[index] !== 0) return 'occupied';
  const color: GoStone = p.moves.length % 2 === 0 ? 1 : 2;
  const enemy: GoStone = color === 1 ? 2 : 1;
  const cells = p.cells.slice();
  cells[index] = color;
  let captured = 0;
  for (const n of neighbors(index, p.size)) {
    if (cells[n] !== enemy) continue;
    const g = groupAt(cells, p.size, n);
    if (g.liberties.length === 0) {
      for (const s of g.stones) cells[s] = 0;
      captured += g.stones.length;
    }
  }
  if (groupAt(cells, p.size, index).liberties.length === 0) return 'suicide';
  const key = zobristKey(cells, p.size);
  if (p.hashes.includes(key)) return 'ko'; // 全局同形
  const captures: [number, number] = [...p.captures];
  captures[color - 1] += captured;
  return { ...p, cells, moves: [...p.moves, { type: 'play', index }], captures, passes: 0, hashes: [...p.hashes, key] };
}

function play(p: GoPosition, m: GoMove): GoPosition | null {
  if (p.phase === 'play') {
    if (m.type === 'play') return placeStone(p, m.index);
    if (m.type === 'pass') {
      const passes = p.passes + 1;
      return { ...p, moves: [...p.moves, m], passes, phase: passes >= 2 ? 'scoring' : 'play' };
    }
    return null;
  }
  if (p.phase !== 'scoring') return null;
  switch (m.type) {
    case 'toggleDead': {
      if (!p.cells[m.index]) return null;
      const { stones } = groupAt(p.cells, p.size, m.index);
      const dead = new Set(p.dead);
      const isDead = stones.every(s => dead.has(s));
      for (const s of stones) {
        if (isDead) dead.delete(s);
        else dead.add(s);
      }
      return { ...p, dead: [...dead] };
    }
    case 'setDead':
      return { ...p, dead: m.dead.filter(i => p.cells[i] !== 0 && p.cells[i] !== undefined) };
    case 'resume':
      return { ...p, phase: 'play', passes: 0, dead: [] };
    case 'score':
      return { ...p, phase: 'ended', score: scoreArea(p.cells, p.size, p.dead).score };
    default:
      return null;
  }
}

function outcome(p: GoPosition): GameOutcome | null {
  if (p.phase !== 'ended' || !p.score) return null;
  return { winner: p.score.black > p.score.white ? 0 : 1, reason: 'score' };
}

export const goRules: Rules<GoPosition, GoMove> = {
  toMove: p => (p.moves.length % 2) as 0 | 1,
  play,
  outcome,
  awaitingHumans: p => p.phase === 'scoring',
  moveCount: p => p.moves.length,
};
