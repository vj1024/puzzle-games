// 包装自编译的 Fairy-Stockfish（UCI 协议，逐行收发）。worker 与 Node 测试共用；变体无关（国际象棋、象棋共用）。

interface FairyModule {
  ccall(fn: string, result: null, types: string[], args: string[]): void;
}

export type FairyFactory = (options: {
  print: (line: string) => void;
  printErr: (line: string) => void;
  onAbort?: (reason: unknown) => void;
  wasmBinary?: Uint8Array;
}) => Promise<FairyModule>;

export interface FairySearch {
  variant: string;
  /** 开局起的 UCI 着法 */
  moves: string[];
  /** Skill Level，-20~20 */
  skill: number;
  movetimeMs: number;
}

export interface FairySession {
  /**
   * 返回 UCI 着法。搜索串行执行：上一次返回 bestmove 前，新请求排队。
   * signal 中止时：还在排队则直接失败（'cancelled'）；正在搜索则发 stop，并返回引擎当时的着法。
   */
  bestMove(s: FairySearch, signal?: AbortSignal): Promise<string>;
}

export async function startFairy(factory: FairyFactory, wasmBinary?: Uint8Array): Promise<FairySession> {
  // 当前等待的行（uciok 或 bestmove）
  let waiting: { match(line: string): boolean; resolve(line: string): void; reject(e: Error): void } | null = null;
  let lastError = '';
  // 引擎 abort 后整个会话失效：之后的请求立即失败（AIClient 随即丢掉 worker、下次重建），不必等超时
  let dead: Error | null = null;

  const mod = await factory({
    print: line => {
      if (waiting?.match(line)) {
        const w = waiting;
        waiting = null;
        w.resolve(line);
      }
    },
    printErr: line => { lastError = line.slice(0, 300); },
    onAbort: reason => {
      dead = new Error(lastError || `Fairy-Stockfish aborted: ${String(reason)}`);
      const w = waiting;
      waiting = null;
      w?.reject(dead);
    },
    ...(wasmBinary ? { wasmBinary } : {}),
  });

  const send = (cmd: string) => mod.ccall('fsf_input', null, ['string'], [cmd]);
  const expect = (prefix: string, cmd: string) => new Promise<string>((resolve, reject) => {
    waiting = { match: l => l.startsWith(prefix), resolve, reject };
    send(cmd);
  });

  await expect('uciok', 'uci');
  let variant = ''; // 第一次搜索总会设置变体
  let chain: Promise<unknown> = Promise.resolve();

  async function run(s: FairySearch, signal?: AbortSignal): Promise<string> {
    if (dead) throw dead;
    if (signal?.aborted) throw new Error('cancelled');
    if (s.variant !== variant) {
      send(`setoption name UCI_Variant value ${s.variant}`);
      variant = s.variant;
    }
    send(`setoption name Skill Level value ${s.skill}`);
    send(s.moves.length ? `position startpos moves ${s.moves.join(' ')}` : 'position startpos');
    const stop = () => send('stop');
    signal?.addEventListener('abort', stop, { once: true });
    try {
      const move = (await expect('bestmove', `go movetime ${s.movetimeMs}`)).split(' ')[1];
      if (!move || move === '(none)') throw new Error('no move');
      return move;
    } finally {
      signal?.removeEventListener('abort', stop);
    }
  }

  return {
    bestMove(s, signal) {
      const result = chain.then(() => run(s, signal));
      chain = result.catch(() => {});
      return result;
    },
  };
}
