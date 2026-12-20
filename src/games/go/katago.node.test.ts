// @vitest-environment node
/// <reference types="node" />
// 用真实的 KataGo WASM（public/katago/）做集成测试：自对弈验证档位强弱、terminate 能停止搜索。
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { Level } from '../board-common/types';
import { createGo, goRules, type GoPosition } from './engine';
import { deadFromOwnership, moveQuery, ownershipQuery, pickMove } from './katagoQuery';
import { startSession, type EmscriptenFactory, type KataGoSession } from './katagoSession';
import { scoreArea } from './scoring';

const dir = fileURLToPath(new URL('../../../public/katago/', import.meta.url));
const available = existsSync(dir + 'katago.js');
const MAX_MOVES = 160;

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe.skipIf(!available)('KataGo WASM（Node）', () => {
  let session: KataGoSession;
  const timing: Record<number, number[]> = {};

  beforeAll(async () => {
    const factory = (await import(/* @vite-ignore */ pathToFileURL(dir + 'katago.js').href)).default as EmscriptenFactory;
    // 与浏览器 worker 一样传入预先读好的 wasm
    const wasm = new Uint8Array(readFileSync(dir + 'katago.wasm'));
    session = await startSession(factory, new Uint8Array(readFileSync(dir + 'g170-b6c96.bin.gz')), 1, wasm);
  }, 60_000);

  afterAll(() => {
    for (const [lv, ts] of Object.entries(timing)) {
      console.log(`level ${lv}: 平均每步 ${(ts.reduce((a, b) => a + b, 0) / ts.length).toFixed(0)} ms（${ts.length} 步）`);
    }
  });

  async function playGame(strongPlays: 0 | 1, strong: Level, weak: Level): Promise<0 | 1> {
    const random = seeded(7 + strongPlays);
    let p: GoPosition = createGo(9);
    let n = 0;
    while (p.phase === 'play' && p.moves.length < MAX_MOVES) {
      const level = goRules.toMove(p) === strongPlays ? strong : weak;
      const t = performance.now();
      const res = await session.analyze(moveQuery(`m${n++}`, p, level));
      (timing[level] ??= []).push(performance.now() - t);
      const next = goRules.play(p, pickMove(res, p, level, random));
      expect(next).not.toBeNull();
      p = next!;
    }
    const own = await session.analyze(ownershipQuery(`own${strongPlays}`, p));
    const { score } = scoreArea(p.cells, p.size, deadFromOwnership(p, own.ownership!));
    return score.black > score.white ? 0 : 1;
  }

  it('9 路 4 档自对弈胜 1 档', async () => {
    expect(await playGame(0, 4, 1)).toBe(0);
    expect(await playGame(1, 4, 1)).toBe(1);
  }, 240_000);

  it('terminate 能在 1 秒内结束长搜索', async () => {
    const q = { ...moveQuery('long', createGo(19), 5), maxVisits: 100_000, overrideSettings: {} };
    const t = performance.now();
    const pending = session.analyze(q);
    setTimeout(() => session.terminate('long'), 200);
    await pending;
    expect(performance.now() - t).toBeLessThan(1200);
  }, 10_000);
});
