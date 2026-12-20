import { describe, it, expect, vi, afterEach } from 'vitest';
import { AIClient, AI_CANCELLED, AI_TIMEOUT, serveAI, type WorkerLike } from './aiClient';

class FakeWorker implements WorkerLike {
  posted: { id: number; position: unknown; level: number }[] = [];
  terminated = 0;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  postMessage(message: unknown) { this.posted.push(message as FakeWorker['posted'][number]); }
  terminate() { this.terminated++; }
  reply(data: unknown) { this.onmessage?.({ data }); }
  lastId() { return this.posted[this.posted.length - 1].id; }
}

function setup(timeoutMs?: number) {
  const workers: FakeWorker[] = [];
  const factory = vi.fn(() => { const w = new FakeWorker(); workers.push(w); return w; });
  const client = new AIClient<string, number>(factory, timeoutMs);
  return { client, factory, workers };
}

afterEach(() => vi.useRealTimers());

describe('AIClient', () => {
  it('首次 request 时才创建 worker', () => {
    const { client, factory } = setup();
    expect(factory).toHaveBeenCalledTimes(0);
    client.request('p', 1).catch(() => {});
    expect(factory).toHaveBeenCalledTimes(1);
    client.request('p', 1).catch(() => {});
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('按 id 返回着法', async () => {
    const { client, workers } = setup();
    const p = client.request('pos', 3);
    const w = workers[0];
    expect(w.posted[0]).toEqual({ id: w.posted[0].id, position: 'pos', level: 3 });
    w.reply({ id: w.lastId(), move: 42 });
    await expect(p).resolves.toBe(42);
  });

  it('cancel 拒绝当前请求并丢弃迟到的响应', async () => {
    const { client, workers } = setup();
    const p = client.request('p', 1);
    const oldId = workers[0].lastId();
    client.cancel();
    await expect(p).rejects.toThrow(AI_CANCELLED);
    expect(() => workers[0].reply({ id: oldId, move: 1 })).not.toThrow();
    const p2 = client.request('p', 1);
    workers[0].reply({ id: oldId, move: 1 }); // 迟到的旧响应
    workers[0].reply({ id: workers[0].lastId(), move: 2 });
    await expect(p2).resolves.toBe(2);
  });

  it('新请求取代旧请求', async () => {
    const { client, workers } = setup();
    const p1 = client.request('a', 1);
    const p2 = client.request('b', 1);
    await expect(p1).rejects.toThrow(AI_CANCELLED);
    workers[0].reply({ id: workers[0].lastId(), move: 5 });
    await expect(p2).resolves.toBe(5);
  });

  it('超时', async () => {
    vi.useFakeTimers();
    const { client } = setup(1000);
    const p = client.request('p', 1);
    const check = expect(p).rejects.toThrow(AI_TIMEOUT);
    vi.advanceTimersByTime(1000);
    await check;
  });

  it('worker 回传错误', async () => {
    const { client, workers } = setup();
    const p = client.request('p', 1);
    workers[0].reply({ id: workers[0].lastId(), error: 'boom' });
    await expect(p).rejects.toThrow('boom');
  });

  it('worker onerror', async () => {
    const { client, workers, factory } = setup();
    const p = client.request('p', 1);
    workers[0].onerror?.(new Event('error'));
    await expect(p).rejects.toThrow();
    expect(workers[0].terminated).toBe(1);
    client.request('p', 1).catch(() => {});
    expect(factory).toHaveBeenCalledTimes(2);
  });

  it('dispose 终止 worker', async () => {
    const { client, workers } = setup();
    const p = client.request('p', 1);
    client.dispose();
    expect(workers[0].terminated).toBe(1);
    await expect(p).rejects.toThrow(AI_CANCELLED);
  });
});

describe('serveAI', () => {
  it('serveAI 回传结果与错误', async () => {
    const out: unknown[] = [];
    const scope = { onmessage: null as ((e: { data: unknown }) => void) | null, postMessage: (m: unknown) => out.push(m) };
    let fail = false;
    serveAI<string, number>(() => { if (fail) throw new Error('bad'); return 7; }, scope);
    scope.onmessage!({ data: { id: 1, position: 'p', level: 1 } });
    await vi.waitFor(() => expect(out).toHaveLength(1));
    fail = true;
    scope.onmessage!({ data: { id: 2, position: 'p', level: 1 } });
    await vi.waitFor(() => expect(out).toHaveLength(2));
    expect(out).toEqual([{ id: 1, move: 7 }, { id: 2, error: 'bad' }]);
  });
});
