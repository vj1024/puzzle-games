import { AIClient } from '../board-common/aiClient';
import type { Level, MoveSource } from '../board-common/types';
import type { FairySearch } from './fairySession';

export interface FairyLevel { skill: number; movetimeMs: number }

/** 国际象棋、象棋共用的各档 Skill Level（-20~20）与每步思考时间：取设计文档第 8 节的初始值，按试玩调整 */
export const FAIRY_LEVELS: Record<Level, FairyLevel> = {
  1: { skill: -20, movetimeMs: 100 },
  2: { skill: -10, movetimeMs: 200 },
  3: { skill: 0, movetimeMs: 500 },
  4: { skill: 10, movetimeMs: 1000 },
  5: { skill: 20, movetimeMs: 2000 },
};

/** 无进展超时：思考最长约 2 秒；首次下载引擎时 worker 持续报告进度，只要还在收数据就不超时 */
const TIMEOUT_MS = 30_000;

/** 主线程侧的 Fairy-Stockfish（变体无关）：着法为 UCI 字符串 */
export class FairyAI<P> implements MoveSource<P, string> {
  private client = new AIClient<FairySearch, string>(
    () => new Worker(new URL('./fairy.worker.ts', import.meta.url), { type: 'module' }),
    { timeoutMs: TIMEOUT_MS, cancelByMessage: true },
  );
  private variant: string;
  private movesOf: (p: P) => string[];
  private levels: Record<Level, FairyLevel>;

  constructor(variant: string, movesOf: (p: P) => string[], levels: Record<Level, FairyLevel>) {
    this.variant = variant;
    this.movesOf = movesOf;
    this.levels = levels;
  }

  request(position: P, level: Level): Promise<string> {
    return this.client.request({ variant: this.variant, moves: this.movesOf(position), ...this.levels[level] }, level);
  }

  cancel(): void { this.client.cancel(); }
  dispose(): void { this.client.dispose(); }
}
