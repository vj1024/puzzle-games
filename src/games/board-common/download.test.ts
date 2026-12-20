// @vitest-environment node
import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchBytes } from './download';

afterEach(() => vi.unstubAllGlobals());

function streamOf(chunks: number[][]) {
  return new ReadableStream<Uint8Array>({
    start(c) {
      for (const ch of chunks) c.enqueue(new Uint8Array(ch));
      c.close();
    },
  });
}

describe('fetchBytes', () => {
  it('拼接各块并每收到一块回调一次', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(streamOf([[1, 2], [3], [4, 5, 6]]))));
    const onChunk = vi.fn();
    const bytes = await fetchBytes('x', onChunk);
    expect([...bytes]).toEqual([1, 2, 3, 4, 5, 6]);
    expect(onChunk).toHaveBeenCalledTimes(3);
  });

  it('HTTP 错误时抛出', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 404 })));
    await expect(fetchBytes('x', () => {})).rejects.toThrow('404');
  });
});
