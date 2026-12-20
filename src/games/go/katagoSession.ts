// 包装 Emscripten 编出来的 KataGo analysis 引擎：逐行 JSON 收发。worker 与 Node 测试共用。
import type { KataGoQuery, KataGoResponse } from './katagoQuery';

interface EmscriptenModule {
  FS: { writeFile(path: string, data: Uint8Array | string): void };
  ccall(fn: string, result: null, types: string[], args: string[]): void;
}

export type EmscriptenFactory = (options: {
  arguments: string[];
  preRun: ((m: EmscriptenModule) => void)[];
  print: (line: string) => void;
  printErr: (line: string) => void;
  onAbort?: (reason: unknown) => void;
  onExit?: (code: number) => void;
  wasmBinary?: Uint8Array;
}) => Promise<EmscriptenModule>;

export interface KataGoSession {
  analyze(q: KataGoQuery): Promise<KataGoResponse>;
  /** 让该 id 的搜索立即结束（结束后仍会返回当时的结果） */
  terminate(id: string): void;
}

/** model 为 .bin.gz 原样字节（KataGo 自己解压）；wasmBinary 为预先下载好的 katago.wasm（不传则由 katago.js 自己下载） */
export async function startSession(factory: EmscriptenFactory, model: Uint8Array, threads = 2, wasmBinary?: Uint8Array): Promise<KataGoSession> {
  const config = [
    'logToStderr = true',
    'reportAnalysisWinratesAs = BLACK',
    `numSearchThreads = ${threads}`,
    `nnMaxBatchSize = ${threads}`,
    'numAnalysisThreads = 1',
    'nnCacheSizePowerOfTwo = 16',
  ].join('\n') + '\n';
  const waiters = new Map<string, { resolve(r: KataGoResponse): void; reject(e: Error): void }>();
  let lastError = '';
  // 引擎 abort 或 main 退出（如模型加载失败，KataGo 打日志后正常返回）后整个会话失效：
  // 之后的请求立即失败（AIClient 随即丢掉 worker、下次重建），不必等超时
  let dead: Error | null = null;

  const failAll = (reason: string) => {
    dead = new Error(reason);
    for (const w of waiters.values()) w.reject(new Error(reason));
    waiters.clear();
  };

  const mod = await factory({
    arguments: ['analysis', '-config', '/engine.cfg', '-model', '/model.bin.gz'],
    preRun: [m => {
      m.FS.writeFile('/engine.cfg', config);
      m.FS.writeFile('/model.bin.gz', model);
    }],
    print: line => {
      if (!line.startsWith('{')) return;
      const res = JSON.parse(line) as KataGoResponse;
      if (res.isDuringSearch || 'warning' in res) return; // warning 行之后还会有正式结果
      const w = waiters.get(res.id);
      if (!w) return; // 例如 terminate 动作本身的回执
      waiters.delete(res.id);
      if (res.error) w.reject(new Error(res.error));
      else w.resolve(res);
    },
    printErr: line => {
      if (/error|exception|failed/i.test(line)) lastError = line.slice(0, 300);
    },
    onAbort: reason => failAll(lastError || `KataGo aborted: ${String(reason)}`),
    onExit: code => failAll(lastError || `KataGo exited: ${code}`),
    ...(wasmBinary ? { wasmBinary } : {}),
  });

  const send = (obj: object) => mod.ccall('katago_input', null, ['string'], [JSON.stringify(obj)]);
  return {
    analyze: q => new Promise((resolve, reject) => {
      if (dead) return reject(dead);
      waiters.set(q.id, { resolve, reject });
      send(q);
    }),
    terminate: id => send({ id: `terminate-${id}`, action: 'terminate', terminateId: id }),
  };
}
