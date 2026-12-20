// @vitest-environment node
/// <reference types="node" />
// 用真实的 Fairy-Stockfish WASM（public/fairy-stockfish/）做集成测试：强档自对弈不输弱档、中止能停下长搜索。
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Chess } from 'chess.js';
import { describe, it, expect, beforeAll } from 'vitest';
import { startFairy, type FairyFactory, type FairySession } from './fairySession';

const dir = fileURLToPath(new URL('../../../public/fairy-stockfish/', import.meta.url));
const available = existsSync(dir + 'fairy-stockfish.js');

describe.skipIf(!available)('Fairy-Stockfish WASM（Node）', () => {
  let session: FairySession;

  beforeAll(async () => {
    const factory = (await import(/* @vite-ignore */ pathToFileURL(dir + 'fairy-stockfish.js').href)).default as FairyFactory;
    session = await startFairy(factory, new Uint8Array(readFileSync(dir + 'fairy-stockfish.wasm')));
  }, 60_000);

  /** 返回 'strong' | 'weak' | 'draw' */
  async function playGame(strongIsWhite: boolean) {
    const game = new Chess();
    const moves: string[] = [];
    while (!game.isGameOver() && moves.length < 200) {
      const strongToMove = (game.turn() === 'w') === strongIsWhite;
      const uci = await session.bestMove({ variant: 'chess', moves, skill: strongToMove ? 20 : -15, movetimeMs: 50 });
      game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      moves.push(uci);
    }
    if (!game.isCheckmate()) return 'draw';
    const loserIsWhite = game.turn() === 'w';
    return loserIsWhite === strongIsWhite ? 'weak' : 'strong';
  }

  it('Skill 20 执白执黑各一局都不输 Skill -15', async () => {
    expect(await playGame(true)).not.toBe('weak');
    expect(await playGame(false)).not.toBe('weak');
  }, 120_000);

  it('中止能在 1 秒内结束 movetime 60000 的搜索', async () => {
    const ctl = new AbortController();
    const t = performance.now();
    const pending = session.bestMove({ variant: 'chess', moves: [], skill: 20, movetimeMs: 60_000 }, ctl.signal);
    setTimeout(() => ctl.abort(), 200);
    expect(await pending).toMatch(/^[a-h][1-8][a-h][1-8]/);
    expect(performance.now() - t).toBeLessThan(1200);
  }, 10_000);
});
