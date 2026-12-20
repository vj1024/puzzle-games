// 中国象棋规则（自研）。局面是不可变的普通对象；坐标与着法与 Fairy-Stockfish 一致：
// 列 a–i 从红方左手起，横线 1–10 从红方底线起，着法如 h3e3、h10g8。
import type { GameOutcome, Rules } from '../board-common/types';

export type Square = string;
export type XiangqiPiece = { type: 'k' | 'a' | 'b' | 'n' | 'r' | 'c' | 'p'; color: 'r' | 'b' };
export interface XiangqiPosition {
  /** 90 格，'' 或 Fairy FEN 字母（大写红、小写黑）；index = (10 - rank) * 9 + file */
  cells: string[];
  /** 0 红 1 黑 */
  turn: 0 | 1;
  /** 开局起的 UCI 着法 */
  moves: string[];
  /** 重复判定键（棋子布局 + 走方），含当前局面 */
  keys: string[];
  /** checks[i]：moves[i] 走完后对方被将军（长将判定用） */
  checks: boolean[];
  /** 距上次吃子的步数 */
  quiet: number;
}

const FILES = 'abcdefghi';
const START = [
  'rnbakabnr', '.........', '.c.....c.', 'p.p.p.p.p', '.........',
  '.........', 'P.P.P.P.P', '.C.....C.', '.........', 'RNBAKABNR',
];
const UCI = /^([a-i])(10|[1-9])([a-i])(10|[1-9])$/;
/** 60 回合（120 步）无吃子判和 */
const QUIET_LIMIT = 120;

const fileOf = (i: number) => i % 9;
const rankOf = (i: number) => 10 - Math.floor(i / 9);
const at = (f: number, r: number) => (10 - r) * 9 + f;
const squareName = (i: number) => FILES[fileOf(i)] + rankOf(i);
const indexOf = (file: string, rank: string) => at(FILES.indexOf(file), Number(rank));
const isRed = (c: string) => c !== '' && c === c.toUpperCase();
const own = (c: string, red: boolean) => c !== '' && isRed(c) === red;
const inPalace = (f: number, r: number, red: boolean) => f >= 3 && f <= 5 && (red ? r <= 3 : r >= 8);
const onBoard = (f: number, r: number) => f >= 0 && f < 9 && r >= 1 && r <= 10;
const keyOf = (cells: string[], turn: 0 | 1) => cells.map(c => c || '.').join('') + turn;

const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
/** 马：[df, dr, 马腿 df, 马腿 dr] */
const KNIGHT = [[1, 2, 0, 1], [-1, 2, 0, 1], [1, -2, 0, -1], [-1, -2, 0, -1], [2, 1, 1, 0], [2, -1, 1, 0], [-2, 1, -1, 0], [-2, -1, -1, 0]];

/** 一方的伪合法着法（不检查走后是否被将、两将照面），[from, to] */
function pseudoMoves(cells: string[], red: boolean): [number, number][] {
  const out: [number, number][] = [];
  const add = (from: number, f: number, r: number) => {
    if (onBoard(f, r) && !own(cells[at(f, r)], red)) out.push([from, at(f, r)]);
  };
  for (let i = 0; i < 90; i++) {
    const c = cells[i];
    if (!own(c, red)) continue;
    const f = fileOf(i);
    const r = rankOf(i);
    switch (c.toLowerCase()) {
      case 'k':
        for (const [df, dr] of ORTHO) if (inPalace(f + df, r + dr, red)) add(i, f + df, r + dr);
        break;
      case 'a':
        for (const [df, dr] of DIAG) if (inPalace(f + df, r + dr, red)) add(i, f + df, r + dr);
        break;
      case 'b':
        for (const [df, dr] of DIAG) {
          const tr = r + 2 * dr;
          const ownSide = red ? tr <= 5 : tr >= 6;
          if (ownSide && onBoard(f + 2 * df, tr) && cells[at(f + df, r + dr)] === '') add(i, f + 2 * df, tr);
        }
        break;
      case 'n':
        for (const [df, dr, lf, lr] of KNIGHT) {
          if (onBoard(f + df, r + dr) && cells[at(f + lf, r + lr)] === '') add(i, f + df, r + dr);
        }
        break;
      case 'r':
      case 'c': {
        const cannon = c.toLowerCase() === 'c';
        for (const [df, dr] of ORTHO) {
          let screened = false;
          for (let tf = f + df, tr = r + dr; onBoard(tf, tr); tf += df, tr += dr) {
            const t = cells[at(tf, tr)];
            if (!screened) {
              if (t === '') out.push([i, at(tf, tr)]);
              else if (!cannon) { if (!own(t, red)) out.push([i, at(tf, tr)]); break; }
              else screened = true;
            } else if (t !== '') {
              if (!own(t, red)) out.push([i, at(tf, tr)]);
              break;
            }
          }
        }
        break;
      }
      case 'p': {
        const fwd = red ? 1 : -1;
        add(i, f, r + fwd);
        if (red ? r >= 6 : r <= 5) { add(i, f - 1, r); add(i, f + 1, r); }
        break;
      }
    }
  }
  return out;
}

const kingIndex = (cells: string[], red: boolean) => cells.indexOf(red ? 'K' : 'k');

/** red 方的将帅是否被将军（含两将照面） */
function inCheck(cells: string[], red: boolean): boolean {
  const k = kingIndex(cells, red);
  const other = kingIndex(cells, !red);
  if (k < 0) return true;
  if (other >= 0 && fileOf(k) === fileOf(other)) {
    const [lo, hi] = k < other ? [k, other] : [other, k];
    let blocked = false;
    for (let i = lo + 9; i < hi; i += 9) if (cells[i] !== '') { blocked = true; break; }
    if (!blocked) return true;
  }
  return pseudoMoves(cells, !red).some(([, to]) => to === k);
}

/** 走完后不被将军的着法 */
function legalPairs(cells: string[], red: boolean): [number, number][] {
  return pseudoMoves(cells, red).filter(([from, to]) => {
    const next = cells.slice();
    next[to] = next[from];
    next[from] = '';
    return !inCheck(next, red);
  });
}

export function fromCells(cells: string[], turn: 0 | 1, quiet = 0): XiangqiPosition {
  return { cells, turn, moves: [], keys: [keyOf(cells, turn)], checks: [], quiet };
}

export function createXiangqi(): XiangqiPosition {
  return fromCells(START.join('').split('').map(c => (c === '.' ? '' : c)), 0);
}

export function legalMoves(p: XiangqiPosition): string[] {
  return legalPairs(p.cells, p.turn === 0).map(([from, to]) => squareName(from) + squareName(to));
}

export const xiangqiRules: Rules<XiangqiPosition, string> = {
  toMove: p => p.turn,
  play(p, uci) {
    const m = UCI.exec(uci);
    if (!m) return null;
    const from = indexOf(m[1], m[2]);
    const to = indexOf(m[3], m[4]);
    const red = p.turn === 0;
    if (!legalPairs(p.cells, red).some(([a, b]) => a === from && b === to)) return null;
    const cells = p.cells.slice();
    const captured = cells[to] !== '';
    cells[to] = cells[from];
    cells[from] = '';
    const turn = (1 - p.turn) as 0 | 1;
    return {
      cells,
      turn,
      moves: [...p.moves, uci],
      keys: [...p.keys, keyOf(cells, turn)],
      checks: [...p.checks, inCheck(cells, !red)],
      quiet: captured ? 0 : p.quiet + 1,
    };
  },
  outcome(p): GameOutcome | null {
    const red = p.turn === 0;
    if (legalPairs(p.cells, red).length === 0) {
      return { winner: (1 - p.turn) as 0 | 1, reason: inCheck(p.cells, red) ? 'checkmate' : 'stalemate' };
    }
    const key = p.keys[p.keys.length - 1];
    if (p.keys.filter(k => k === key).length >= 3) {
      // 最近一轮循环（该局面上一次出现以来）里恰有一方每步都将军：长将方判负（与 Fairy-Stockfish 口径一致）
      const first = p.keys.lastIndexOf(key, p.keys.length - 2);
      const n = p.moves.length;
      const allCheck = [true, true];
      for (let j = first; j < n; j++) {
        const mover = (n - 1 - j) % 2 === 0 ? 1 - p.turn : p.turn;
        if (!p.checks[j]) allCheck[mover] = false;
      }
      if (allCheck[0] !== allCheck[1]) return { winner: allCheck[0] ? 1 : 0, reason: 'perpetual-check' };
      return { winner: null, reason: 'repetition' };
    }
    if (p.quiet >= QUIET_LIMIT) return { winner: null, reason: 'sixty-move' };
    return null;
  },
  moveCount: p => p.moves.length,
};

export function legalTargets(p: XiangqiPosition, from: Square): { to: Square; capture: boolean }[] {
  const m = /^([a-i])(10|[1-9])$/.exec(from);
  if (!m) return [];
  const i = indexOf(m[1], m[2]);
  return legalPairs(p.cells, p.turn === 0)
    .filter(([a]) => a === i)
    .map(([, b]) => ({ to: squareName(b), capture: p.cells[b] !== '' }));
}

export function piecesOf(p: XiangqiPosition): Map<Square, XiangqiPiece> {
  const map = new Map<Square, XiangqiPiece>();
  p.cells.forEach((c, i) => {
    if (c) map.set(squareName(i), { type: c.toLowerCase() as XiangqiPiece['type'], color: isRed(c) ? 'r' : 'b' });
  });
  return map;
}

/** 被将军的将帅所在点 */
export function checkedKing(p: XiangqiPosition): Square | null {
  const red = p.turn === 0;
  return inCheck(p.cells, red) ? squareName(kingIndex(p.cells, red)) : null;
}

/** 走法生成校验用：depth 层合法着法的叶子数 */
export function perft(p: XiangqiPosition, depth: number): number {
  const walk = (cells: string[], red: boolean, d: number): number => {
    const moves = legalPairs(cells, red);
    if (d === 1) return moves.length;
    let n = 0;
    for (const [from, to] of moves) {
      const next = cells.slice();
      next[to] = next[from];
      next[from] = '';
      n += walk(next, !red, d - 1);
    }
    return n;
  };
  return walk(p.cells, p.turn === 0, depth);
}
