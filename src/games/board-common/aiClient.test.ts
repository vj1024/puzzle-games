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

function setup(options?: ConstructorParameters<typeof AIClient>[1]) {
  const workers: FakeWorker[] = [];
  const factory = vi.fn(() => { const w = new FakeWorker(); workers.push(w); return w; });
  const client = new AIClient<string, number>(factory, options);
  return { client, factory, workers };
}

afterEach(() => vi.useRealTimers());

describe('AIClient', () => {
  it('首次 request 时才创建 worker，之后复用', async () => {
    const { client, factory, workers } = setup();
    expect(factory).toHaveBeenCalledTimes(0);
    const p = client.request('p', 1);
    expect(factory).toHaveBeenCalledTimes(1);
    workers[0].reply({ id: workers[0].lastId(), move: 1 });
    await p;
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
    const w = workers[workers.length - 1];
    w.reply({ id: oldId, move: 1 }); // 迟到的旧响应
    w.reply({ id: w.lastId(), move: 2 });
    await expect(p2).resolves.toBe(2);
  });

  it('cancel 进行中的请求会终止 worker，下次请求重建（真正停止计算）', async () => {
    const { client, workers, factory } = setup();
    client.request('p', 1).catch(() => {});
    client.cancel();
    expect(workers[0].terminated).toBe(1);
    client.request('p', 1).catch(() => {});
    expect(factory).toHaveBeenCalledTimes(2);
  });

  it('没有进行中的请求时 cancel 不终止 worker', async () => {
    const { client, workers } = setup();
    const p = client.request('p', 1);
    workers[0].reply({ id: workers[0].lastId(), move: 3 });
    await p;
    client.cancel();
    expect(workers[0].terminated).toBe(0);
  });

  it('新请求取代旧请求', async () => {
    const { client, workers } = setup();
    const p1 = client.request('a', 1);
    const p2 = client.request('b', 1);
    await expect(p1).rejects.toThrow(AI_CANCELLED);
    const w = workers[workers.length - 1];
    w.reply({ id: w.lastId(), move: 5 });
    await expect(p2).resolves.toBe(5);
  });

  it('创建 worker 失败时请求被拒绝而不是同步抛错', async () => {
    const client = new AIClient<string, number>(() => { throw new Error('SecurityError'); });
    let p: Promise<number> | undefined;
    expect(() => { p = client.request('p', 1); }).not.toThrow();
    await expect(p).rejects.toThrow('SecurityError');
  });

  it('超时', async () => {
    vi.useFakeTimers();
    const { client } = setup({ timeoutMs: 1000 });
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

describe('AIClient cancelByMessage', () => {
  it('cancelByMessage 时 cancel 发取消消息且不终止 worker', async () => {
    const { client, workers, factory } = setup({ cancelByMessage: true });
    const p = client.request('p', 1);
    const id = workers[0].lastId();
    client.cancel();
    await expect(p).rejects.toThrow(AI_CANCELLED);
    expect(workers[0].posted[workers[0].posted.length - 1]).toEqual({ id, cancel: true });
    expect(workers[0].terminated).toBe(0);
    client.request('p', 1).catch(() => {});
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('cancelByMessage 时新请求取代旧请求也只发取消消息', async () => {
    const { client, workers } = setup({ cancelByMessage: true });
    const p1 = client.request('a', 1);
    const id1 = workers[0].lastId();
    const p2 = client.request('b', 1);
    await expect(p1).rejects.toThrow(AI_CANCELLED);
    expect(workers[0].posted).toContainEqual({ id: id1, cancel: true });
    expect(workers[0].terminated).toBe(0);
    workers[0].reply({ id: workers[0].lastId(), move: 9 });
    await expect(p2).resolves.toBe(9);
  });

  it('cancelByMessage 时 worker 报错或超时就丢掉 worker，下次重建（引擎可能已崩溃）', async () => {
    vi.useFakeTimers();
    const { client, workers, factory } = setup({ cancelByMessage: true, timeoutMs: 1000 });
    const p1 = client.request('a', 1);
    workers[0].reply({ id: workers[0].lastId(), error: 'KataGo aborted' });
    await expect(p1).rejects.toThrow('KataGo aborted');
    expect(workers[0].terminated).toBe(1);
    const p2 = client.request('b', 1);
    expect(factory).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1000);
    await expect(p2).rejects.toThrow(AI_TIMEOUT);
    expect(workers[1].terminated).toBe(1);
    client.request('c', 1).catch(() => {});
    expect(factory).toHaveBeenCalledTimes(3);
  });
});

describe('AIClient 保活', () => {
  it('收到 { id, alive } 就重新计时：只要有进展就不超时', async () => {
    vi.useFakeTimers();
    const { client, workers } = setup({ cancelByMessage: true, timeoutMs: 1000 });
    const p = client.request('a', 1);
    let settled = false;
    p.then(() => { settled = true; }, () => { settled = true; });
    const id = workers[0].lastId();
    for (let i = 0; i < 5; i++) {
      vi.advanceTimersByTime(900);
      workers[0].reply({ id, alive: true });
    }
    await Promise.resolve();
    expect(settled).toBe(false);
    workers[0].reply({ id: id + 99, alive: true }); // 别的 id 不算
    vi.advanceTimersByTime(1000);
    await expect(p).rejects.toThrow(AI_TIMEOUT);
  });
});

describe('AIClient 就绪超时与超时重试', () => {
  it('worker 答过一次后改用 readyTimeoutMs；换了新 worker 恢复首次加载的长超时', async () => {
    vi.useFakeTimers();
    const { client, workers } = setup({ cancelByMessage: true, timeoutMs: 30_000, readyTimeoutMs: 6000 });
    const p1 = client.request('a', 1);
    vi.advanceTimersByTime(20_000); // 首次加载慢也不超时
    workers[0].reply({ id: workers[0].lastId(), move: 1 });
    await expect(p1).resolves.toBe(1);
    const p2 = client.request('b', 1);
    vi.advanceTimersByTime(6000);
    await expect(p2).rejects.toThrow(AI_TIMEOUT);
    const p3 = client.request('c', 1); // 超时后换了新 worker，又是首次加载
    vi.advanceTimersByTime(6000);
    workers[1].reply({ id: workers[1].lastId(), move: 3 });
    await expect(p3).resolves.toBe(3);
  });

  it('retryOnTimeout：超时后丢掉 worker，用新 worker 重发同一请求', async () => {
    vi.useFakeTimers();
    const { client, workers } = setup({ cancelByMessage: true, timeoutMs: 1000, retryOnTimeout: true });
    const p = client.request('a', 2);
    vi.advanceTimersByTime(1000);
    expect(workers[0].terminated).toBe(1);
    expect(workers[1].posted[0]).toMatchObject({ position: 'a', level: 2 });
    workers[0].reply({ id: workers[0].posted[0].id, move: 7 }); // 旧 worker 的迟到结果不算
    workers[1].reply({ id: workers[1].lastId(), move: 8 });
    await expect(p).resolves.toBe(8);
  });

  it('retryOnTimeout 只重试一次，再超时就报错', async () => {
    vi.useFakeTimers();
    const { client, workers } = setup({ cancelByMessage: true, timeoutMs: 1000, retryOnTimeout: true });
    const p = client.request('a', 1);
    const check = expect(p).rejects.toThrow(AI_TIMEOUT);
    vi.advanceTimersByTime(2000);
    await check;
    expect(workers).toHaveLength(2);
  });

  it('重试中 cancel 照常取消', async () => {
    vi.useFakeTimers();
    const { client, workers } = setup({ cancelByMessage: true, timeoutMs: 1000, retryOnTimeout: true });
    const p = client.request('a', 1);
    vi.advanceTimersByTime(1000);
    client.cancel();
    await expect(p).rejects.toThrow(AI_CANCELLED);
    expect(workers[1].posted[1]).toEqual({ id: workers[1].posted[0].id, cancel: true });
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
