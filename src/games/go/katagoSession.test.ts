import { describe, it, expect } from 'vitest';
import { startSession, type EmscriptenFactory } from './katagoSession';
import type { KataGoQuery } from './katagoQuery';

/** 假引擎：每收到一行查询，先吐出 lines 里的预置行（{{id}} 换成查询 id） */
let abortEngine: (reason: unknown) => void = () => {};

function fakeFactory(lines: string[]): EmscriptenFactory {
  return async options => {
    abortEngine = r => options.onAbort?.(r);
    options.preRun.forEach(f => f({ FS: { writeFile: () => {} }, ccall: () => {} }));
    return {
      FS: { writeFile: () => {} },
      ccall: (_fn, _r, _t, [json]) => {
        const { id } = JSON.parse(json);
        for (const l of lines) options.print(l.replace('{{id}}', id));
      },
    };
  };
}

const query = { id: 'q1' } as KataGoQuery;

describe('KataGo 会话', () => {
  it('跳过 warning 行与搜索中间结果，等最终结果', async () => {
    const s = await startSession(fakeFactory([
      'KataGo v1.15 log line',
      '{"id":"{{id}}","warning":"Unexpected or unused field","field":"foo"}',
      '{"id":"{{id}}","isDuringSearch":true,"moveInfos":[]}',
      '{"id":"{{id}}","isDuringSearch":false,"moveInfos":[{"move":"E5","order":0}]}',
    ]), new Uint8Array());
    await expect(s.analyze(query)).resolves.toMatchObject({ moveInfos: [{ move: 'E5', order: 0 }] });
  });

  it('引擎 abort 后，后续请求立即失败', async () => {
    const s = await startSession(fakeFactory([]), new Uint8Array());
    abortEngine('RuntimeError: unreachable');
    const t = performance.now();
    await expect(s.analyze(query)).rejects.toThrow(/aborted|unreachable/);
    expect(performance.now() - t).toBeLessThan(50);
  });

  it('error 行让请求失败', async () => {
    const s = await startSession(fakeFactory(['{"id":"{{id}}","error":"bad query"}']), new Uint8Array());
    await expect(s.analyze(query)).rejects.toThrow('bad query');
  });
});
