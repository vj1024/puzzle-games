// 国际象棋规则：包装 chess.js（BSD-2）。局面是不可变的普通对象，着法为 UCI 字符串（如 e2e4、e7e8q）。
import { Chess, type Square as ChessSquare } from 'chess.js';
import type { GameOutcome, Rules } from '../board-common/types';

export type Square = string;
export interface ChessPosition {
  fen: string;
  /** 开局起的 UCI 着法（引擎与存档用） */
  moves: string[];
  /** 重复判定键（FEN 前 4 段：棋子、走方、易位权、过路兵格），含当前局面 */
  keys: string[];
}
export type ChessPiece = { type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k'; color: 'w' | 'b' };

const UCI = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/;
const repetitionKey = (fen: string) => fen.split(' ').slice(0, 4).join(' ');

export function createChess(): ChessPosition {
  const fen = new Chess().fen();
  return { fen, moves: [], keys: [repetitionKey(fen)] };
}

/** 在局面上走 UCI 着法，返回 chess.js 的着法；非法返回 null */
function tryMove(p: ChessPosition, uci: string) {
  const m = UCI.exec(uci);
  if (!m) return null;
  const game = new Chess(p.fen);
  try {
    const move = game.move({ from: m[1], to: m[2], promotion: m[3] });
    // chess.js 会忽略普通着法多带的升变子，这里要求写法完全一致
    return move.lan === uci ? { game, move } : null;
  } catch {
    return null;
  }
}

export const chessRules: Rules<ChessPosition, string> = {
  toMove: p => (p.fen.split(' ')[1] === 'w' ? 0 : 1),
  play(p, uci) {
    const r = tryMove(p, uci);
    if (!r) return null;
    const fen = r.game.fen();
    return { fen, moves: [...p.moves, uci], keys: [...p.keys, repetitionKey(fen)] };
  },
  outcome(p): GameOutcome | null {
    const game = new Chess(p.fen);
    if (game.isCheckmate()) return { winner: game.turn() === 'w' ? 1 : 0, reason: 'checkmate' };
    if (game.isStalemate()) return { winner: null, reason: 'stalemate' };
    if (game.isInsufficientMaterial()) return { winner: null, reason: 'insufficient' };
    const key = p.keys[p.keys.length - 1];
    if (p.keys.filter(k => k === key).length >= 3) return { winner: null, reason: 'repetition' };
    if (Number(p.fen.split(' ')[4]) >= 100) return { winner: null, reason: 'fifty-move' };
    return null;
  },
  moveCount: p => p.moves.length,
};

export function piecesOf(p: ChessPosition): Map<Square, ChessPiece> {
  const map = new Map<Square, ChessPiece>();
  for (const row of new Chess(p.fen).board()) {
    for (const cell of row) if (cell) map.set(cell.square, { type: cell.type, color: cell.color });
  }
  return map;
}

/** from 上当前走方棋子的可走点；升变的四种走法合并为一个 */
export function legalTargets(p: ChessPosition, from: Square): { to: Square; capture: boolean; promotion: boolean }[] {
  const out = new Map<Square, { to: Square; capture: boolean; promotion: boolean }>();
  for (const m of new Chess(p.fen).moves({ square: from as ChessSquare, verbose: true })) {
    out.set(m.to, { to: m.to, capture: m.captured !== undefined, promotion: m.promotion !== undefined });
  }
  return [...out.values()];
}

/** 被将军的王所在格 */
export function checkedKing(p: ChessPosition): Square | null {
  const game = new Chess(p.fen);
  if (!game.isCheck()) return null;
  return game.findPiece({ type: 'k', color: game.turn() })[0] ?? null;
}

/** 在 p 上走 uci 的 SAN 写法（播报用）；非法着法返回 uci 原文 */
export function sanOf(p: ChessPosition, uci: string): string {
  return tryMove(p, uci)?.move.san ?? uci;
}
