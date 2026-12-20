// KataGo analysis 协议的纯函数部分：坐标换算、组查询、按难度选着法、ownership → 死子。
import type { Level } from '../board-common/types';
import { groupAt, goRules, KOMI, type GoMove, type GoPosition, type GoSize } from './engine';

// ---- 难度参数（按试玩调整）----
/** 1~3 档只用策略网络（1 次访问） */
const POLICY_VISITS = 1;
/** 1 档：在策略前 20 名里按 p^(1/3) 加权随机（接近均匀） */
const LEVEL1_TOP = 20;
const LEVEL1_TEMPERATURE = 3;
/** 2 档：前 10 名、p^(1/1.5) */
const LEVEL2_TOP = 10;
const LEVEL2_TEMPERATURE = 1.5;
/** 4、5 档搜索：访问数上限与时间上限（秒，照顾手机） */
const SEARCH: Partial<Record<Level, { visits: number; maxTime: number }>> = {
  4: { visits: 50, maxTime: 2 },
  5: { visits: 300, maxTime: 5 },
};
/** 点目：取 50 次访问的 ownership，最多 3 秒（所有查询都要有时间上限，见 goAI 的就绪超时） */
const OWNERSHIP_VISITS = 50;
const OWNERSHIP_MAX_TIME = 3;
/** 块的 ownership 均值（黑方视角）越过该阈值即判死 */
const DEAD_THRESHOLD = 0.5;

const COLUMNS = 'ABCDEFGHJKLMNOPQRST'; // GTP 坐标跳过 I

export function toGtp(index: number, size: GoSize): string {
  return COLUMNS[index % size] + (size - Math.floor(index / size));
}

export function fromGtp(v: string, size: GoSize): GoMove {
  if (v.toLowerCase() === 'pass') return { type: 'pass' };
  const c = COLUMNS.indexOf(v[0].toUpperCase());
  const r = size - Number(v.slice(1));
  return { type: 'play', index: r * size + c };
}

export interface KataGoQuery {
  id: string;
  moves: [string, string][];
  rules: 'chinese';
  komi: number;
  boardXSize: number;
  boardYSize: number;
  maxVisits: number;
  includePolicy?: boolean;
  includeOwnership?: boolean;
  overrideSettings?: { maxTime?: number };
}

export interface KataGoResponse {
  id: string;
  error?: string;
  isDuringSearch?: boolean;
  moveInfos?: { move: string; order: number; visits?: number }[];
  policy?: number[];     // 长 size*size+1，自左上角按行排列，最后一位是停一手；-1 表示非法
  ownership?: number[];  // 长 size*size，黑方视角 [-1, 1]
}

function baseQuery(id: string, p: GoPosition): Omit<KataGoQuery, 'maxVisits'> {
  const moves = p.moves.flatMap((m, i): [string, string][] => {
    const color = i % 2 === 0 ? 'B' : 'W';
    if (m.type === 'play') return [[color, toGtp(m.index, p.size)]];
    if (m.type === 'pass') return [[color, 'pass']];
    return [];
  });
  return { id, moves, rules: 'chinese', komi: KOMI, boardXSize: p.size, boardYSize: p.size };
}

export function moveQuery(id: string, p: GoPosition, level: Level): KataGoQuery {
  const search = SEARCH[level];
  if (search) return { ...baseQuery(id, p), maxVisits: search.visits, overrideSettings: { maxTime: search.maxTime } };
  return { ...baseQuery(id, p), maxVisits: POLICY_VISITS, includePolicy: true };
}

export function ownershipQuery(id: string, p: GoPosition): KataGoQuery {
  return { ...baseQuery(id, p), maxVisits: OWNERSHIP_VISITS, includeOwnership: true, overrideSettings: { maxTime: OWNERSHIP_MAX_TIME } };
}

/** 从 top 里按 p^(1/temperature) 加权抽一个放到最前，其余按原顺序作为后备 */
function sampleFirst(top: number[], policy: number[], temperature: number, random: () => number): number[] {
  const weights = top.map(i => Math.pow(policy[i], 1 / temperature));
  const total = weights.reduce((a, b) => a + b, 0);
  let x = random() * total;
  let pick = top.length - 1;
  for (let k = 0; k < top.length; k++) {
    x -= weights[k];
    if (x < 0) { pick = k; break; }
  }
  return [top[pick], ...top.filter((_, k) => k !== pick)];
}

/** 按偏好顺序给出候选着法（policy 下标；size*size 表示停一手） */
function preferences(res: KataGoResponse, p: GoPosition, level: Level, random: () => number): GoMove[] {
  const n = p.size * p.size;
  if (SEARCH[level]) {
    return [...(res.moveInfos ?? [])].sort((a, b) => a.order - b.order).map(m => fromGtp(m.move, p.size));
  }
  const policy = res.policy ?? [];
  const order = policy.map((_, i) => i).filter(i => policy[i] > 0).sort((a, b) => policy[b] - policy[a]);
  // 停一手只在它是策略最大值时才考虑，而且此时直接停（否则低档在终局迟迟不停、乱填自己的眼）
  if (order[0] === n) return order.map(i => (i === n ? { type: 'pass' } : { type: 'play', index: i }));
  let ranked = order.filter(i => i !== n);
  if (level === 1) ranked = [...sampleFirst(ranked.slice(0, LEVEL1_TOP), policy, LEVEL1_TEMPERATURE, random), ...ranked.slice(LEVEL1_TOP)];
  if (level === 2) ranked = [...sampleFirst(ranked.slice(0, LEVEL2_TOP), policy, LEVEL2_TEMPERATURE, random), ...ranked.slice(LEVEL2_TOP)];
  return ranked.map(i => (i === n ? { type: 'pass' } : { type: 'play', index: i }));
}

/** 按难度选着法；跳过本项目规则下的非法点（超级劫、自杀等与 KataGo 规则的差异），全部非法则停一手 */
export function pickMove(res: KataGoResponse, p: GoPosition, level: Level, random: () => number): GoMove {
  for (const m of preferences(res, p, level, random)) {
    if (goRules.play(p, m)) return m;
  }
  return { type: 'pass' };
}

/** 按块取 ownership 均值：黑块明显归白、白块明显归黑即判死 */
export function deadFromOwnership(p: GoPosition, ownership: number[]): number[] {
  const seen = new Set<number>();
  const dead: number[] = [];
  for (let i = 0; i < p.cells.length; i++) {
    if (!p.cells[i] || seen.has(i)) continue;
    const { stones } = groupAt(p.cells, p.size, i);
    for (const s of stones) seen.add(s);
    const mean = stones.reduce((a, s) => a + (ownership[s] ?? 0), 0) / stones.length;
    if ((p.cells[i] === 1 && mean < -DEAD_THRESHOLD) || (p.cells[i] === 2 && mean > DEAD_THRESHOLD)) dead.push(...stones);
  }
  return dead;
}
