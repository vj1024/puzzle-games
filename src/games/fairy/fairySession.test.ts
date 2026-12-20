import { describe, it, expect } from 'vitest';
import { startFairy, type FairyFactory } from './fairySession';

/** 假引擎：记录收到的命令；uci 回 uciok，go 时按 reply 回 bestmove（reply 返回 null 表示先不回，等 stop） */
function fakeEngine(reply: (n: number) => string | null = () => 'bestmove e2e4 ponder e7e5') {
  const sent: string[] = [];
  let print: (l: string) => void = () => {};
  let abort: (reason: unknown) => void = () => {};
  let searches = 0;
  const factory: FairyFactory = async options => {
    print = options.print;
    abort = r => options.onAbort?.(r);
    return {
      ccall: (_fn, _r, _t, [cmd]) => {
        sent.push(cmd);
        if (cmd === 'uci') print('uciok');
        if (cmd.startsWith('go')) {
          const line = reply(searches++);
          if (line) queueMicrotask(() => print(line));
        }
        if (cmd === 'stop') queueMicrotask(() => print('bestmove d2d4'));
      },
    };
  };
  return { factory, sent, abort: (r: unknown) => abort(r) };
}

const search = { variant: 'chess', moves: ['e2e4'], skill: 3, movetimeMs: 500 };

describe('Fairy-Stockfish 会话', () => {
  it('返回 bestmove 的着法，并按顺序发出变体、难度、局面与搜索命令', async () => {
    const { factory, sent } = fakeEngine();
    const s = await startFairy(factory);
    await expect(s.bestMove(search)).resolves.toBe('e2e4');
    expect(sent).toEqual([
      'uci',
      'setoption name UCI_Variant value chess',
      'setoption name Skill Level value 3',
      'position startpos moves e2e4',
      'go movetime 500',
    ]);
  });

  it('变体相同时不重复发 UCI_Variant；没有着法时不带 moves', async () => {
    const { factory, sent } = fakeEngine();
    const s = await startFairy(factory);
    await s.bestMove(search);
    sent.length = 0;
    await s.bestMove({ ...search, moves: [] });
    expect(sent).toEqual(['setoption name Skill Level value 3', 'position startpos', 'go movetime 500']);
  });

  it('搜索串行：上一次 bestmove 返回前新请求排队；中止正在跑的搜索会发 stop', async () => {
    const { factory, sent } = fakeEngine(n => (n === 0 ? null : 'bestmove g1f3'));
    const s = await startFairy(factory);
    const ctl = new AbortController();
    const first = s.bestMove(search, ctl.signal);
    const second = s.bestMove({ ...search, moves: [] });
    await new Promise(r => setTimeout(r, 10));
    expect(sent.filter(c => c.startsWith('go'))).toHaveLength(1);
    ctl.abort();
    await expect(first).resolves.toBe('d2d4');
    await expect(second).resolves.toBe('g1f3');
    expect(sent.filter(c => c === 'stop')).toHaveLength(1);
    expect(sent.filter(c => c.startsWith('go'))).toHaveLength(2);
  });

  it('排队中被中止的请求不发 go，直接失败', async () => {
    const { factory, sent } = fakeEngine(n => (n === 0 ? null : 'bestmove g1f3'));
    const s = await startFairy(factory);
    const running = new AbortController();
    const first = s.bestMove(search, running.signal);
    const ctl = new AbortController();
    const queued = s.bestMove(search, ctl.signal);
    const queuedFails = expect(queued).rejects.toThrow('cancelled');
    await new Promise(r => setTimeout(r, 10)); // 等第一次搜索真正开始
    ctl.abort();
    running.abort();
    await first;
    await queuedFails;
    expect(sent.filter(c => c.startsWith('go'))).toHaveLength(1);
  });

  it('引擎 abort 后，后续请求立即失败', async () => {
    const { factory, abort, sent } = fakeEngine();
    const s = await startFairy(factory);
    abort('RuntimeError: unreachable');
    const t = performance.now();
    await expect(s.bestMove(search)).rejects.toThrow(/aborted|unreachable/);
    expect(performance.now() - t).toBeLessThan(50);
    expect(sent.filter(c => c.startsWith('go'))).toHaveLength(0);
  });

  it('bestmove (none) 时失败', async () => {
    const { factory } = fakeEngine(() => 'bestmove (none)');
    const s = await startFairy(factory);
    await expect(s.bestMove(search)).rejects.toThrow('no move');
  });
});
