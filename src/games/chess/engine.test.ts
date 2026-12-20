import { describe, it, expect } from 'vitest';
import { checkedKing, chessRules, createChess, legalTargets, piecesOf, sanOf, type ChessPosition } from './engine';

/** 测试用：从 FEN 构造局面（真实对局总从开局开始） */
function fromFen(fen: string): ChessPosition {
  return { fen, moves: [], keys: [fen.split(' ').slice(0, 4).join(' ')] };
}

function playAll(p: ChessPosition, moves: string[]): ChessPosition {
  for (const m of moves) {
    const next = chessRules.play(p, m);
    expect(next, m).not.toBeNull();
    p = next!;
  }
  return p;
}

describe('国际象棋规则', () => {
  it('开局白方先走，合法着法可走、非法和乱码返回 null', () => {
    const p = createChess();
    expect(chessRules.toMove(p)).toBe(0);
    expect(chessRules.play(p, 'a2a3')).not.toBeNull();
    expect(chessRules.play(p, 'e2e5')).toBeNull();
    expect(chessRules.play(p, '')).toBeNull();
    expect(chessRules.play(p, 'zz99')).toBeNull();
    expect(chessRules.play(p, 'e2e4q')).toBeNull(); // 非升变着法不能带升变子
    const next = chessRules.play(p, 'e2e4')!;
    expect(chessRules.toMove(next)).toBe(1);
    expect(next.moves).toEqual(['e2e4']);
    expect(chessRules.moveCount!(next)).toBe(1);
  });

  it('王车易位', () => {
    const p = chessRules.play(fromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), 'e1g1')!;
    const pieces = piecesOf(p);
    expect(pieces.get('g1')).toEqual({ type: 'k', color: 'w' });
    expect(pieces.get('f1')).toEqual({ type: 'r', color: 'w' });
    expect(pieces.has('h1')).toBe(false);
  });

  it('吃过路兵', () => {
    const p = playAll(createChess(), ['e2e4', 'a7a6', 'e4e5', 'd7d5']);
    expect(legalTargets(p, 'e5')).toContainEqual({ to: 'd6', capture: true, promotion: false });
    const after = chessRules.play(p, 'e5d6')!;
    expect(piecesOf(after).has('d5')).toBe(false);
  });

  it('升变必须指定棋子', () => {
    const p = fromFen('k7/4P3/8/8/8/8/8/K7 w - - 0 1');
    expect(chessRules.play(p, 'e7e8')).toBeNull();
    expect(piecesOf(chessRules.play(p, 'e7e8n')!).get('e8')).toEqual({ type: 'n', color: 'w' });
    expect(legalTargets(p, 'e7')).toEqual([{ to: 'e8', capture: false, promotion: true }]);
  });

  it('将死：愚人将死黑胜，白王被将军', () => {
    const p = playAll(createChess(), ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    expect(chessRules.outcome(p)).toEqual({ winner: 1, reason: 'checkmate' });
    expect(checkedKing(p)).toBe('e1');
    expect(checkedKing(createChess())).toBeNull();
  });

  it('逼和', () => {
    expect(chessRules.outcome(fromFen('k7/8/1Q6/8/8/8/8/K7 b - - 0 1'))).toEqual({ winner: null, reason: 'stalemate' });
  });

  it('子力不足', () => {
    expect(chessRules.outcome(fromFen('k7/8/8/8/8/8/8/K6N w - - 0 1'))).toEqual({ winner: null, reason: 'insufficient' });
  });

  it('三次重复自动判和', () => {
    const cycle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
    const twice = playAll(createChess(), cycle);
    expect(chessRules.outcome(twice)).toBeNull();
    expect(chessRules.outcome(playAll(twice, cycle))).toEqual({ winner: null, reason: 'repetition' });
  });

  it('50 回合自动判和', () => {
    const p = fromFen('k7/8/8/8/8/8/8/K6R w - - 99 80');
    expect(chessRules.outcome(p)).toBeNull();
    expect(chessRules.outcome(chessRules.play(p, 'h1h2')!)).toEqual({ winner: null, reason: 'fifty-move' });
  });

  it('可走点：易位局面的王含 g1、c1；对方棋子没有可走点', () => {
    const p = fromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    const to = legalTargets(p, 'e1').map(t => t.to);
    expect(to).toEqual(expect.arrayContaining(['g1', 'c1']));
    expect(legalTargets(p, 'e8')).toEqual([]);
    expect(legalTargets(p, 'e4')).toEqual([]);
  });

  it('SAN 播报', () => {
    expect(sanOf(createChess(), 'g1f3')).toBe('Nf3');
    expect(sanOf(fromFen('k7/4P3/8/8/8/8/8/K7 w - - 0 1'), 'e7e8q')).toBe('e8=Q+');
  });
});
