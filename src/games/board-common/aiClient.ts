import type { Level, MoveSource } from './types';

// 方法签名的参数是双变的，这样真实的 Worker（handler 参数是 MessageEvent）也能赋给 WorkerLike
type Handler<E> = { bivarianceHack(event: E): void }['bivarianceHack'];

/** Worker 的最小接口，便于测试时替换 */
export interface WorkerLike {
  postMessage(message: unknown): void;
  onmessage: Handler<{ data: unknown }> | null;
  onerror: Handler<unknown> | null;
  terminate(): void;
}

export const AI_CANCELLED = 'cancelled';
export const AI_TIMEOUT = 'timeout';

interface Request { id: number; position: unknown; level: Level }
/** alive：worker 报告仍有进展（如引擎还在下载），重新开始计时 */
type Response = { id: number; move: unknown } | { id: number; error: string } | { id: number; alive: true };

interface Pending<M> {
  id: number;
  resolve: (move: M) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
  /** 超时后用新 worker 重发一次（retryOnTimeout 且还没重试过） */
  retry?: () => void;
}

/**
 * 主线程侧的 AI 客户端：懒创建 worker，同一时间只保留一个请求，
 * 用自增 id 丢弃被取消或被取代的请求的迟到响应。
 */
export class AIClient<P, M> implements MoveSource<P, M> {
  private worker: WorkerLike | null = null;
  private pending: Pending<M> | null = null;
  private nextId = 1;

  private createWorker: () => WorkerLike;
  private timeoutMs: number;
  private readyTimeoutMs: number;
  private cancelByMessage: boolean;
  private retryOnTimeout: boolean;
  /** 当前 worker 已成功答过一次（引擎已加载），之后用 readyTimeoutMs */
  private ready = false;

  /**
   * cancelByMessage：取消时只向 worker 发 { id, cancel: true }（由 worker 自行停止计算），
   * 不终止 worker。适用于重启代价高的引擎（如 KataGo 需要重新加载网络）。
   * readyTimeoutMs：worker 成功答过一次后改用的超时（首次加载慢，之后每步耗时有上限）。
   * retryOnTimeout：超时后丢掉 worker，用新 worker 把同一请求重发一次。
   */
  constructor(createWorker: () => WorkerLike, options: {
    timeoutMs?: number; readyTimeoutMs?: number; cancelByMessage?: boolean; retryOnTimeout?: boolean;
  } = {}) {
    this.createWorker = createWorker;
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.readyTimeoutMs = options.readyTimeoutMs ?? this.timeoutMs;
    this.cancelByMessage = options.cancelByMessage ?? false;
    this.retryOnTimeout = options.retryOnTimeout ?? false;
  }

  request(position: P, level: Level): Promise<M> {
    this.cancel();
    return new Promise<M>((resolve, reject) => this.send(position, level, resolve, reject, this.retryOnTimeout));
  }

  private send(position: P, level: Level, resolve: (move: M) => void, reject: (error: Error) => void, canRetry: boolean): void {
    let worker: WorkerLike;
    try {
      worker = this.ensureWorker();
    } catch (e) {
      // 例如 CSP 拦截时 new Worker 会同步抛错：转成被拒绝的请求，由界面显示"AI 出错"
      reject(e instanceof Error ? e : new Error(String(e)));
      return;
    }
    const id = this.nextId++;
    const retry = canRetry ? () => this.send(position, level, resolve, reject, false) : undefined;
    this.pending = { id, resolve, reject, timer: this.startTimer(id), retry };
    worker.postMessage({ id, position, level } satisfies Request);
  }

  private startTimer(id: number): ReturnType<typeof setTimeout> {
    return setTimeout(() => this.timeout(id), this.ready ? this.readyTimeoutMs : this.timeoutMs);
  }

  /** 超时：引擎可能卡住了，能重试就丢掉 worker 换新的重发，否则报错 */
  private timeout(id: number): void {
    const p = this.pending;
    if (p?.id !== id) return;
    if (!p.retry) {
      this.fail(id, new Error(AI_TIMEOUT));
      return;
    }
    this.pending = null;
    this.worker?.terminate();
    this.worker = null;
    p.retry();
  }

  /** 有计算在跑时停止它：默认直接终止 worker（单线程 worker 否则会把旧请求算完），下次请求再重建 */
  cancel(): void {
    if (!this.pending) return;
    const { id } = this.pending;
    this.settle(id, new Error(AI_CANCELLED));
    if (this.cancelByMessage) {
      this.worker?.postMessage({ id, cancel: true });
      return;
    }
    this.worker?.terminate();
    this.worker = null;
  }

  dispose(): void {
    this.cancel();
    this.worker?.terminate();
    this.worker = null;
  }

  private ensureWorker(): WorkerLike {
    if (this.worker) return this.worker;
    const worker = this.createWorker();
    this.ready = false;
    worker.onmessage = ({ data }) => {
      const res = data as Response;
      if ('alive' in res) this.keepAlive(res.id);
      else if ('error' in res) this.fail(res.id, new Error(res.error));
      else {
        if (this.worker === worker) this.ready = true;
        this.settle(res.id, null, res.move as M);
      }
    };
    worker.onerror = () => {
      // worker 崩了就丢掉，下次请求重建
      worker.terminate();
      if (this.worker === worker) this.worker = null;
      if (this.pending) this.settle(this.pending.id, new Error('worker error'));
    };
    this.worker = worker;
    return worker;
  }

  private keepAlive(id: number): void {
    const p = this.pending;
    if (!p || p.id !== id) return;
    clearTimeout(p.timer);
    p.timer = this.startTimer(id);
  }

  /** 请求出错或超时；发消息取消的引擎此时可能已崩溃或卡住，丢掉 worker，下次请求重建 */
  private fail(id: number, error: Error): void {
    if (this.pending?.id !== id) return;
    this.settle(id, error);
    if (this.cancelByMessage) {
      this.worker?.terminate();
      this.worker = null;
    }
  }

  private settle(id: number, error: Error | null, move?: M): void {
    const p = this.pending;
    if (!p || p.id !== id) return; // 过期响应
    this.pending = null;
    clearTimeout(p.timer);
    if (error) p.reject(error);
    else p.resolve(move as M);
  }
}

interface Scope {
  onmessage: ((e: { data: unknown }) => void) | null;
  postMessage(m: unknown): void;
}

/** worker 侧：处理 { id, position, level }，回 { id, move } 或 { id, error } */
export function serveAI<P, M>(
  compute: (position: P, level: Level) => M | Promise<M>,
  scope: Scope = self as unknown as Scope,
): void {
  scope.onmessage = async ({ data }) => {
    const { id, position, level } = data as Request;
    try {
      scope.postMessage({ id, move: await compute(position as P, level) });
    } catch (e) {
      scope.postMessage({ id, error: e instanceof Error ? e.message : String(e) });
    }
  };
}
