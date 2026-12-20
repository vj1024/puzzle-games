import { describe, it, expect } from 'vitest';
import {
  checkedKing, createXiangqi, fromCells, legalTargets, perft, piecesOf, xiangqiRules, type XiangqiPosition,
} from './engine';

/** 测试用：10 行 9 字符的文本，第一行是第 10 横线（黑方底线），'.' 为空；大写红、小写黑 */
function fromBoard(rows: string[], turn: 0 | 1 = 0, quiet = 0): XiangqiPosition {
  expect(rows).toHaveLength(10);
  return fromCells(rows.join('').split('').map(c => (c === '.' ? '' : c)), turn, quiet);
}

function playAll(p: XiangqiPosition, moves: string[]): XiangqiPosition {
  for (const m of moves) {
    const next = xiangqiRules.play(p, m);
    expect(next, m).not.toBeNull();
    p = next!;
  }
  return p;
}
const targets = (p: XiangqiPosition, sq: string) => legalTargets(p, sq).map(t => t.to).sort();

describe('中国象棋规则', () => {
  it('初始局面 perft 1–3 为 44 / 1920 / 79666', () => {
    const p = createXiangqi();
    expect(perft(p, 1)).toBe(44);
    expect(perft(p, 2)).toBe(1920);
    expect(perft(p, 3)).toBe(79666);
  });

  it('红先；合法着法可走，非法与乱码返回 null', () => {
    const p = createXiangqi();
    expect(xiangqiRules.toMove(p)).toBe(0);
    expect(xiangqiRules.play(p, 'h3e3')).not.toBeNull();
    expect(xiangqiRules.play(p, 'h10g8')).toBeNull(); // 不是黑方走
    expect(xiangqiRules.play(p, 'a1a1')).toBeNull();
    expect(xiangqiRules.play(p, '')).toBeNull();
    expect(xiangqiRules.play(p, 'z9z9')).toBeNull();
    const next = xiangqiRules.play(p, 'h3e3')!;
    expect(xiangqiRules.toMove(next)).toBe(1);
    expect(next.moves).toEqual(['h3e3']);
    expect(xiangqiRules.moveCount!(next)).toBe(1);
    expect(xiangqiRules.play(next, 'h10g8')).not.toBeNull();
  });

  it('马蹩腿', () => {
    const p = fromBoard([
      '....k....', '.........', '.........', '.........',
      '....P....', // e6：挡住 e5 马往 d7、f7
      '....N....', '.........', '.........', '.........', '...K.....',
    ]);
    expect(targets(p, 'e5')).toEqual(['c4', 'c6', 'd3', 'f3', 'g4', 'g6']);
  });

  it('象不过河、塞象眼', () => {
    const rows = ['....k....', '.........', '.........', '.........', '.........',
      '..B......', '.........', '.........', '.........', '...K.....'];
    expect(targets(fromBoard(rows), 'c5')).toEqual(['a3', 'e3']);
    rows[6] = '.P.......'; // b4 塞住去 a3 的象眼
    expect(targets(fromBoard(rows), 'c5')).toEqual(['e3']);
  });

  it('士、将不出九宫', () => {
    const p = fromBoard(['.....k...', '.........', '.........', '.........', '.........',
      '.........', '.........', '.........', '....A....', '...K.....']);
    expect(targets(p, 'e2')).toEqual(['d3', 'f1', 'f3']);
    expect(targets(p, 'd1')).toEqual(['d2', 'e1']);
  });

  it('炮隔一子吃子，不隔子不能吃', () => {
    const p = fromBoard(['.....k...', '.........', '.........', '.........', '.........',
      '.........', '.........', 'C.p.p....', '.........', '...K.....']);
    const t = legalTargets(p, 'a3');
    expect(t).toContainEqual({ to: 'b3', capture: false });
    expect(t).toContainEqual({ to: 'e3', capture: true });
    expect(t.map(x => x.to)).not.toContain('c3');
    expect(t.map(x => x.to)).not.toContain('d3');
  });

  it('兵过河前只能前进，过河后可横走，不能后退', () => {
    const p = fromBoard(['.....k...', '.........', '.........', '.........',
      '....P....', // e6 已过河
      '.........',
      '..P......', // c4 未过河
      '.........', '.........', '...K.....']);
    expect(targets(p, 'c4')).toEqual(['c5']);
    expect(targets(p, 'e6')).toEqual(['d6', 'e7', 'f6']);
  });

  it('将帅不能照面：移开两将之间唯一的子是非法着法', () => {
    const p = fromBoard(['....k....', '.........', '.........', '.........', '.........',
      '....R....', '.........', '.........', '.........', '....K....']);
    expect(xiangqiRules.play(p, 'e5a5')).toBeNull();
    expect(xiangqiRules.play(p, 'e5e6')).not.toBeNull();
  });

  it('将死：黑将无处可走，红胜', () => {
    const p = fromBoard(['R..k.....', 'R........', '.........', '.........', '.........',
      '.........', '.........', '.........', '.........', '....K....'], 1);
    expect(xiangqiRules.outcome(p)).toEqual({ winner: 0, reason: 'checkmate' });
    expect(checkedKing(p)).toBe('d10');
    expect(checkedKing(createXiangqi())).toBeNull();
  });

  it('困毙判负：未被将军但无子可走', () => {
    const p = fromBoard(['....k....', '.........', '....P....', '.........', '.........',
      '...R.R...', '.........', '.........', '.........', '....K....'], 1);
    expect(checkedKing(p)).toBeNull();
    expect(xiangqiRules.outcome(p)).toEqual({ winner: 0, reason: 'stalemate' });
  });

  it('长将判负：红车每步都将军，循环出现第三次时红负', () => {
    const start = fromBoard(['...k.....', 'R........', '.........', '.........', '.........',
      '.........', '.........', '.........', '.........', '....K....'], 0);
    const cycle = ['a9a10', 'd10d9', 'a10a9', 'd9d10'];
    const twice = playAll(start, cycle);
    expect(xiangqiRules.outcome(twice)).toBeNull();
    expect(twice.checks).toEqual([true, false, true, false]);
    expect(xiangqiRules.outcome(playAll(twice, cycle))).toEqual({ winner: 1, reason: 'perpetual-check' });
  });

  it('不是每步将军的三次重复判和', () => {
    const start = fromBoard(['...k.....', '.........', '.........', '.........', '.........',
      '.........', '.........', '.........', '.........', 'R...K....'], 0);
    const cycle = ['a1a2', 'd10d9', 'a2a1', 'd9d10'];
    expect(xiangqiRules.outcome(playAll(start, [...cycle, ...cycle]))).toEqual({ winner: null, reason: 'repetition' });
  });

  it('先闲着重复、再长将：按最近一轮循环判长将方负', () => {
    const start = fromBoard(['...k.....', 'R...a....', '.........', '.........', '.........',
      '.........', '.........', '.........', '.........', '....K....'], 0);
    const idle = ['e1e2', 'e9f10', 'e2e1', 'f10e9'];
    const perpetual = ['a9a10', 'd10d9', 'a10a9', 'd9d10'];
    expect(xiangqiRules.outcome(playAll(start, [...idle, ...perpetual]))).toEqual({ winner: 1, reason: 'perpetual-check' });
  });

  it('循环里只有部分着法是将军：三次重复判和', () => {
    const start = fromBoard(['...k.a...', 'R........', '.........', '.........', '.........',
      '.........', '.........', '.........', '.........', '....K....'], 0);
    const cycle = ['a9a8', 'd10d9', 'a8a9', 'd9d10']; // 红方一步不将、一步将军
    const end = playAll(start, [...cycle, ...cycle]);
    expect(end.checks.filter((_, i) => i % 2 === 0)).toEqual([false, true, false, true]);
    expect(xiangqiRules.outcome(end)).toEqual({ winner: null, reason: 'repetition' });
  });

  it('60 回合（120 步）无吃子判和；吃子后计数清零', () => {
    const rows = ['.....k...', '.........', '.........', '.........', '.........',
      '.........', '.........', '.........', '.........', 'R..K.....'];
    const p = fromBoard(rows, 0, 119);
    expect(xiangqiRules.outcome(p)).toBeNull();
    expect(xiangqiRules.outcome(xiangqiRules.play(p, 'a1a2')!)).toEqual({ winner: null, reason: 'sixty-move' });
    const start = xiangqiRules.play(createXiangqi(), 'b3b10')!; // 炮打马
    expect(start.quiet).toBe(0);
    expect(xiangqiRules.play(createXiangqi(), 'h3e3')!.quiet).toBe(1);
  });

  it('棋子与位置', () => {
    const pieces = piecesOf(createXiangqi());
    expect(pieces.size).toBe(32);
    expect(pieces.get('e1')).toEqual({ type: 'k', color: 'r' });
    expect(pieces.get('b10')).toEqual({ type: 'n', color: 'b' });
    expect(pieces.get('h3')).toEqual({ type: 'c', color: 'r' });
  });
});
