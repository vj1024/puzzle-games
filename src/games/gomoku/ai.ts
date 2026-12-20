// 五子棋 AI（自研）：棋型评估 + Alpha-Beta（negamax）+ 迭代加深 + VCF。
// 运行在 Web Worker 中（见 ai.worker.ts），这里只有纯函数。
import type { Level } from '../board-common/types';
import { DIRECTIONS, GOMOKU_SIZE, step, type GomokuPosition, type GomokuRule, type Stone } from './engine';
import { forbiddenKind } from './renju';

// ---- 单方向棋型分 ----
const SCORE_FIVE = 10_000_000;
const SCORE_LIVE_FOUR = 100_000;
const SCORE_RUSH_FOUR = 10_000;
const SCORE_LIVE_THREE = 1_000;
const SCORE_SLEEP_THREE = 200;
const SCORE_LIVE_TWO = 100;
const SCORE_SLEEP_TWO = 20;
// ---- 组合加分 ----
const SCORE_FOUR_THREE = 50_000;   // 双冲四、冲四 + 活三
const SCORE_DOUBLE_THREE = 10_000; // 双活三
/** 评估 = 己方得分 − 对方得分 × DEFENSE_WEIGHT（偏重防守） */
const DEFENSE_WEIGHT = 1.1;

const WIN = 1_000_000_000;
const BRANCH = 12;        // 每层只展开打分前 12 名
const LEVEL1_TOP = 6;     // 1 档从前 6 名里随机
const VCF_DEPTH = 12;     // VCF 最多连续冲四次数
const VCF_BUDGET_MS = 500;
const MAX_ID_DEPTH = 10;
const SEARCH_DEPTH: Partial<Record<Level, number>> = { 2: 2, 3: 4 };
const TIME_LIMIT_MS: Partial<Record<Level, number>> = { 4: 1000, 5: 2000 };
const CANDIDATE_RADIUS = 2;

// 棋型等级（单方向）
const NONE = 0, SLEEP_TWO = 1, LIVE_TWO = 2, SLEEP_THREE = 3, LIVE_THREE = 4, RUSH_FOUR = 5, LIVE_FOUR = 6, FIVE = 7;
const SHAPE_SCORE = [0, SCORE_SLEEP_TWO, SCORE_LIVE_TWO, SCORE_SLEEP_THREE, SCORE_LIVE_THREE, SCORE_RUSH_FOUR, SCORE_LIVE_FOUR, SCORE_FIVE];
/** 补一子后达到 X，则原棋型为 DOWNGRADE[X] */
const DOWNGRADE = [NONE, NONE, NONE, SLEEP_TWO, LIVE_TWO, SLEEP_THREE, LIVE_THREE, NONE];

// ---- 单方向棋型识别：以落子点为中心的 11 格窗口，0 空 / 1 己方 / 2 对方或界外 ----
const WINDOW = 11;
const CENTER = 5;
const shapeMemo = new Int8Array(3 ** WINDOW).fill(-1);

function runThroughCenter(v: number[]): number {
  let n = 1;
  for (let i = CENTER + 1; i < WINDOW && v[i] === 1; i++) n++;
  for (let i = CENTER - 1; i >= 0 && v[i] === 1; i--) n++;
  return n;
}

function classify(v: number[]): number {
  let code = 0;
  for (const x of v) code = code * 3 + x;
  if (shapeMemo[code] >= 0) return shapeMemo[code];
  let shape = NONE;
  if (runThroughCenter(v) >= 5) {
    shape = FIVE;
  } else {
    let fives = 0; // 再下一子即成五（且五连含中心）的点数
    for (let i = 0; i < WINDOW; i++) {
      if (v[i] !== 0) continue;
      v[i] = 1;
      if (runThroughCenter(v) >= 5) fives++;
      v[i] = 0;
    }
    if (fives >= 2) shape = LIVE_FOUR;
    else if (fives === 1) shape = RUSH_FOUR;
    else {
      for (let i = 1; i < WINDOW - 1; i++) {
        if (v[i] !== 0) continue;
        v[i] = 1;
        shape = Math.max(shape, DOWNGRADE[classify(v)]);
        v[i] = 0;
      }
    }
  }
  shapeMemo[code] = shape;
  return shape;
}

/** LINES[q][d] = 以 q 为中心、方向 d 上 11 格的下标（界外为 -1） */
const LINES: number[][][] = Array.from({ length: GOMOKU_SIZE * GOMOKU_SIZE }, (_, q) =>
  DIRECTIONS.map(([dr, dc]) => Array.from({ length: WINDOW }, (_, i) => step(q, dr, dc, i - CENTER))),
);

interface PointEval { score: number; five: boolean; liveFour: boolean; fours: number; threes: number }

/** 假设 color 下在空点 q，评估四个方向的棋型 */
function evalPoint(cells: Stone[], q: number, color: Stone): PointEval {
  const v = new Array<number>(WINDOW);
  let score = 0, fours = 0, threes = 0, five = false, liveFour = false;
  for (const line of LINES[q]) {
    for (let i = 0; i < WINDOW; i++) {
      const idx = line[i];
      v[i] = i === CENTER ? 1 : idx < 0 ? 2 : cells[idx] === 0 ? 0 : cells[idx] === color ? 1 : 2;
    }
    const s = classify(v);
    score += SHAPE_SCORE[s];
    if (s === FIVE) five = true;
    if (s === LIVE_FOUR) liveFour = true;
    if (s === LIVE_FOUR || s === RUSH_FOUR) fours++;
    if (s === LIVE_THREE) threes++;
  }
  if (fours >= 2 || (fours >= 1 && threes >= 1)) score += SCORE_FOUR_THREE;
  else if (threes >= 2) score += SCORE_DOUBLE_THREE;
  return { score, five, liveFour, fours, threes };
}

interface Candidate {
  q: number;
  own: number;        // 进攻分
  opp: number;        // 防守分（对方下在这里的得分）
  ownFive: boolean;
  ownLiveFour: boolean;
  ownFour: boolean;   // 下这里能形成冲四或活四
  oppFive: boolean;
}

/** 黑在连珠规则下的禁手；只对有多重棋型的点才做（昂贵的）完整判断 */
function blackForbidden(cells: Stone[], q: number, e: PointEval): boolean {
  if (!e.five && !e.liveFour && e.fours + e.threes < 2) return false;
  return forbiddenKind(cells, q) !== null;
}

/** 生成候选点（已有棋子周围 2 格内的空点），按进攻 + 防守分降序 */
function analyze(cells: Stone[], side: Stone, rule: GomokuRule): Candidate[] {
  const other: Stone = side === 1 ? 2 : 1;
  const near = new Uint8Array(cells.length);
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i]) continue;
    const r = Math.floor(i / GOMOKU_SIZE), c = i % GOMOKU_SIZE;
    for (let dr = -CANDIDATE_RADIUS; dr <= CANDIDATE_RADIUS; dr++) {
      for (let dc = -CANDIDATE_RADIUS; dc <= CANDIDATE_RADIUS; dc++) {
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < GOMOKU_SIZE && cc >= 0 && cc < GOMOKU_SIZE) near[rr * GOMOKU_SIZE + cc] = 1;
      }
    }
  }
  const renju = rule === 'renju';
  const list: Candidate[] = [];
  for (let q = 0; q < cells.length; q++) {
    if (!near[q] || cells[q]) continue;
    const a = evalPoint(cells, q, side);
    if (renju && side === 1 && blackForbidden(cells, q, a)) continue;
    const b = evalPoint(cells, q, other);
    // 连珠里黑的"五"可能是长连，不构成威胁
    const oppFive = b.five && !(renju && other === 1 && forbiddenKind(cells, q) !== null);
    list.push({ q, own: a.score, opp: b.score, ownFive: a.five, ownLiveFour: a.liveFour, ownFour: a.fours > 0, oppFive });
  }
  return list.sort((x, y) => y.own + y.opp - (x.own + x.opp));
}

function evaluate(cands: Candidate[]): number {
  let own = 0, opp = 0;
  for (const c of cands) { own += c.own; opp += c.opp; }
  return own - opp * DEFENSE_WEIGHT;
}

const TIMEOUT = new Error('search timeout');

class Searcher {
  private cells: Stone[];
  private rule: GomokuRule;
  private now: () => number;
  private deadline: number;

  constructor(position: GomokuPosition, now: () => number, deadline: number) {
    this.cells = position.cells.slice();
    this.rule = position.rule;
    this.now = now;
    this.deadline = deadline;
  }

  private tick() {
    if (this.now() >= this.deadline) throw TIMEOUT;
  }

  /** 必走着法：自己成五 → 挡对方成五 → 自己活四；返回要展开的候选 */
  private forced(cands: Candidate[]): Candidate[] {
    const block = cands.filter(c => c.oppFive);
    return block.length ? block : cands.slice(0, BRANCH);
  }

  negamax(side: Stone, depth: number, alpha: number, beta: number, ply: number): number {
    this.tick();
    const cands = analyze(this.cells, side, this.rule);
    if (cands.length === 0) return 0;
    if (cands.some(c => c.ownFive)) return WIN - ply;
    const oppHasFive = cands.some(c => c.oppFive);
    if (!oppHasFive && cands.some(c => c.ownLiveFour)) return WIN - ply - 2;
    if (depth === 0) return evaluate(cands);
    const other: Stone = side === 1 ? 2 : 1;
    let best = -Infinity;
    for (const c of this.forced(cands)) {
      this.cells[c.q] = side;
      const v = -this.negamax(other, depth - 1, -beta, -alpha, ply + 1);
      this.cells[c.q] = 0;
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }

  /** 根节点搜索，返回最佳着法和分数 */
  root(side: Stone, cands: Candidate[], depth: number): { move: number; score: number } {
    const other: Stone = side === 1 ? 2 : 1;
    let best = { move: cands[0].q, score: -Infinity };
    let alpha = -Infinity;
    for (const c of this.forced(cands)) {
      this.cells[c.q] = side;
      const v = -this.negamax(other, depth - 1, -Infinity, -alpha, 1);
      this.cells[c.q] = 0;
      if (v > best.score) best = { move: c.q, score: v };
      if (v > alpha) alpha = v;
    }
    return best;
  }

  /** 是否恰好成五（连珠黑要求恰好 5，否则 ≥5） */
  private isFive(q: number, color: Stone): boolean {
    this.cells[q] = color;
    let five = false;
    for (const [dr, dc] of DIRECTIONS) {
      let n = 1;
      for (const sign of [1, -1]) {
        for (let k = 1; ; k++) {
          const i = step(q, dr * sign, dc * sign, k);
          if (i < 0 || this.cells[i] !== color) break;
          n++;
        }
      }
      if (n === 5 || (n > 5 && !(this.rule === 'renju' && color === 1))) five = true;
    }
    this.cells[q] = 0;
    return five;
  }

  /** VCF：只用连续冲四逼迫，找到必胜的第一手，否则返回 -1 */
  vcf(side: Stone, depth: number): number {
    this.tick();
    const cands = analyze(this.cells, side, this.rule);
    const win = cands.find(c => c.ownFive);
    if (win) return win.q;
    if (depth === 0 || cands.some(c => c.oppFive)) return -1;
    const other: Stone = side === 1 ? 2 : 1;
    for (const c of cands) {
      if (!c.ownFour) continue;
      this.cells[c.q] = side;
      const fivePoints = new Set<number>();
      for (const line of LINES[c.q]) {
        for (const i of line) if (i >= 0 && this.cells[i] === 0 && this.isFive(i, side)) fivePoints.add(i);
      }
      let ok = fivePoints.size >= 2;
      if (fivePoints.size === 1) {
        const [f] = fivePoints;
        this.cells[f] = other;
        ok = this.vcf(side, depth - 1) >= 0;
        this.cells[f] = 0;
      }
      this.cells[c.q] = 0;
      if (ok) return c.q;
    }
    return -1;
  }
}

export interface SearchOptions { now?: () => number; random?: () => number }

/** 为当前轮到的一方选一手（返回 cells 下标） */
export function chooseGomokuMove(position: GomokuPosition, level: Level, options: SearchOptions = {}): number {
  const now = options.now ?? (() => Date.now());
  const random = options.random ?? Math.random;
  const { cells, rule } = position;
  const side: Stone = position.moves.length % 2 === 0 ? 1 : 2;
  const center = Math.floor(GOMOKU_SIZE / 2) * (GOMOKU_SIZE + 1);
  if (position.moves.length === 0) return center;

  const cands = analyze(cells, side, rule);
  if (cands.length === 0) {
    // 附近没有可下的点：随便找一个合法空点
    const free = cells.findIndex((s, i) => s === 0 && !(rule === 'renju' && side === 1 && forbiddenKind(cells, i)));
    return free >= 0 ? free : cells.indexOf(0);
  }
  const five = cands.find(c => c.ownFive);
  if (five) return five.q;
  if (level === 1) {
    const top = cands.slice(0, LEVEL1_TOP);
    return top[Math.floor(random() * top.length)].q;
  }
  const block = cands.find(c => c.oppFive);
  if (block) return block.q;

  const start = now();
  const fixedDepth = SEARCH_DEPTH[level];
  if (fixedDepth) return new Searcher(position, now, Infinity).root(side, cands, fixedDepth).move;

  const deadline = start + (TIME_LIMIT_MS[level] ?? 1000);
  if (level === 5) {
    try {
      const m = new Searcher(position, now, start + VCF_BUDGET_MS).vcf(side, VCF_DEPTH);
      if (m >= 0) return m;
    } catch (e) {
      if (e !== TIMEOUT) throw e;
    }
  }
  // 迭代加深：超时则用上一个完整深度的结果
  let best = cands[0].q;
  for (let depth = 2; depth <= MAX_ID_DEPTH; depth += 2) {
    try {
      const r = new Searcher(position, now, deadline).root(side, cands, depth);
      best = r.move;
      if (Math.abs(r.score) >= WIN / 2) break;
    } catch (e) {
      if (e !== TIMEOUT) throw e;
      break;
    }
  }
  return best;
}
