import { describe, it, expect, vi, afterEach } from 'vitest';
import { serveFairy } from './fairyWorker';
import type { FairySearch, FairySession } from './fairySession';

const search: FairySearch = { variant: 'xiangqi', moves: [], skill: 0, movetimeMs: 100 };

function fakeScope() {
  const posted: unknown[] = [];
  const scope = { onmessage: null as ((e: { data: unknown }) => void) | null, postMessage: (m: unknown) => posted.push(m) };
  const send = (data: unknown) => scope.onmessage!({ data });
  return { scope, posted, send };
}
const tick = () => new Promise(r => setTimeout(r, 0));
const session = (move = 'h3e3'): FairySession => ({
  bestMove: (_s, signal) => (signal?.aborted ? Promise.reject(new Error('cancelled')) : Promise.resolve(move)),
});

afterEach(() => vi.useRealTimers());

describe('Fairy worker 消息处理', () => {
  it('下载中被取消的请求不回消息，下一请求正常返回', async () => {
    const { scope, posted, send } = fakeScope();
    let finish: (s: FairySession) => void = () => {};
    serveFairy(scope, () => new Promise(r => { finish = r; }));
    send({ id: 1, position: search, level: 1 });
    send({ id: 1, cancel: true });
    send({ id: 2, position: search, level: 1 });
    finish(session());
    await tick();
    await tick();
    expect(posted).toEqual([{ id: 2, move: 'h3e3' }]);
  });

  it('加载失败回 error，下一请求重新加载', async () => {
    const { scope, posted, send } = fakeScope();
    const load = vi.fn()
      .mockRejectedValueOnce(new Error('download failed'))
      .mockResolvedValueOnce(session('b1c3'));
    serveFairy(scope, load);
    send({ id: 1, position: search, level: 1 });
    await tick();
    expect(posted).toEqual([{ id: 1, error: 'download failed' }]);
    send({ id: 2, position: search, level: 1 });
    await tick();
    await tick();
    expect(load).toHaveBeenCalledTimes(2);
    expect(posted[1]).toEqual({ id: 2, move: 'b1c3' });
  });

  it('下载期间每秒最多回一次保活', async () => {
    vi.useFakeTimers();
    const { scope, posted, send } = fakeScope();
    let alive: () => void = () => {};
    serveFairy(scope, a => { alive = a; return new Promise(() => {}); });
    send({ id: 7, position: search, level: 1 });
    alive();
    alive();
    vi.advanceTimersByTime(1000);
    alive();
    expect(posted).toEqual([{ id: 7, alive: true }, { id: 7, alive: true }]);
  });
});
