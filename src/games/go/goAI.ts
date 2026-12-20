import { AIClient } from '../board-common/aiClient';
import type { Level, MoveSource } from '../board-common/types';
import type { GoMove, GoPosition } from './engine';

export type GoTask = { task: 'move' | 'ownership'; position: GoPosition };

/** 首次加载的无进展超时：下载引擎时 worker 持续报告进度，只要还在收数据就不超时 */
const TIMEOUT_MS = 30_000;
/** 引擎就绪后的超时：每个查询最多算 5 秒（katagoQuery 的 maxTime），留 1 秒余量；超时自动换新引擎重试一次 */
const READY_TIMEOUT_MS = 6_000;

/** 主线程侧的 KataGo：走子与点目共用一个 worker，后来的请求取代前一个 */
export class GoAI implements MoveSource<GoPosition, GoMove> {
  private client = new AIClient<GoTask, GoMove | number[]>(
    () => new Worker(new URL('./katago.worker.ts', import.meta.url), { type: 'module' }),
    { timeoutMs: TIMEOUT_MS, readyTimeoutMs: READY_TIMEOUT_MS, cancelByMessage: true, retryOnTimeout: true },
  );

  request(position: GoPosition, level: Level): Promise<GoMove> {
    return this.client.request({ task: 'move', position }, level) as Promise<GoMove>;
  }

  /** 用 KataGo 的 ownership 判断死子 */
  deadStones(position: GoPosition): Promise<number[]> {
    return this.client.request({ task: 'ownership', position }, 1) as Promise<number[]>;
  }

  cancel(): void { this.client.cancel(); }
  dispose(): void { this.client.dispose(); }
}
