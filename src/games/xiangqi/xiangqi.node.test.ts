// @vitest-environment node
/// <reference types="node" />
// 用真实的 Fairy-Stockfish WASM 交叉验证：每一步规则层的合法着法集合与引擎 perft 1 一致；强档执红执黑都赢弱档。
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, it, expect, beforeAll } from 'vitest';
import { startFairy, type FairyFactory, type FairySession } from '../fairy/fairySession';
import { createXiangqi, fromCells, legalMoves, xiangqiRules, type XiangqiPosition } from './engine';

const dir = fileURLToPath(new URL('../../../public/fairy-stockfish/', import.meta.url));
const available = existsSync(dir + 'fairy-stockfish.js');

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe.skipIf(!available)('中国象棋与 Fairy-Stockfish（Node）', () => {
  let factory: FairyFactory;
  let wasm: Uint8Array;

  beforeAll(async () => {
    factory = (await import(/* @vite-ignore */ pathToFileURL(dir + 'fairy-stockfish.js').href)).default as FairyFactory;
    wasm = new Uint8Array(readFileSync(dir + 'fairy-stockfish.wasm'));
  });

  it('随机对局中每一步的合法着法集合与引擎一致', async () => {
    // 直接收发 UCI：perft 输出是 "h3e3: 1" 这样的行
    let lines: string[] = [];
    const mod = await factory({ print: l => lines.push(l), printErr: () => {}, wasmBinary: wasm });
    const send = (c: string) => mod.ccall('fsf_input', null, ['string'], [c]);
    const until = async (pred: (l: string) => boolean) => {
      for (let i = 0; i < 500; i++) {
        const k = lines.findIndex(pred);
        if (k >= 0) { const out = lines.slice(0, k + 1); lines = lines.slice(k + 1); return out; }
        await new Promise(r => setTimeout(r, 10));
      }
      throw new Error('engine timeout');
    };
    send('uci');
    await until(l => l === 'uciok');
    send('setoption name UCI_Variant value xiangqi');
    const engineMoves = async (moves: string[]) => {
      send(moves.length ? `position startpos moves ${moves.join(' ')}` : 'position startpos');
      send('go perft 1');
      const out = await until(l => l.startsWith('Nodes searched'));
      return out.map(l => /^([a-i]\d+[a-i]\d+): 1$/.exec(l)?.[1]).filter((m): m is string => !!m).sort();
    };

    for (const seed of [1, 2, 3]) {
      const random = seeded(seed);
      let p: XiangqiPosition = createXiangqi();
      for (let ply = 0; ply < 60 && !xiangqiRules.outcome(p); ply++) {
        const ours = legalMoves(p).sort();
        expect(ours, `seed ${seed} ply ${ply} after ${p.moves.join(' ')}`).toEqual(await engineMoves(p.moves));
        p = xiangqiRules.play(p, ours[Math.floor(random() * ours.length)])!;
      }
    }
  }, 60_000);

  /** 直接收发 UCI，返回 bestmove 与最后一条分数 */
  async function analyse(position: string, movetimeMs: number) {
    let lines: string[] = [];
    const mod = await factory({ print: l => lines.push(l), printErr: () => {}, wasmBinary: wasm });
    const send = (c: string) => mod.ccall('fsf_input', null, ['string'], [c]);
    const until = async (pred: (l: string) => boolean) => {
      for (let i = 0; i < 1000; i++) {
        const k = lines.findIndex(pred);
        if (k >= 0) { const out = lines.slice(0, k + 1); lines = lines.slice(k + 1); return out; }
        await new Promise(r => setTimeout(r, 10));
      }
      throw new Error('engine timeout');
    };
    send('uci');
    await until(l => l === 'uciok');
    send('setoption name UCI_Variant value xiangqi');
    send(`position ${position}`);
    send(`go movetime ${movetimeMs}`);
    const out = await until(l => l.startsWith('bestmove'));
    send('quit');
    return { move: out.at(-1)!.split(' ')[1], score: /score (\S+ -?\d+)/.exec(out.filter(l => l.includes(' score ')).at(-1) ?? '')?.[1] };
  }

  it('引擎不按"长捉判负"计分：被单马来回捉车时，不会走成我们规则下的三次重复和棋', async () => {
    // 红双车对黑单马，黑马在 b8、d7 之间来回捉红车（审查复现的局面）
    const rows = ['...k.....', '.........', '.n.......', '.........', '.........',
      '..R......', '.........', '.........', '........R', '....K....'];
    const chased = ['b8d7', 'c5c6', 'd7b8', 'c6c5', 'b8d7', 'c5c6', 'd7b8'];
    const { move } = await analyse(`fen 3k5/9/1n7/9/9/2R6/9/9/8R/4K4 b - - 0 1 moves ${chased.join(' ')}`, 1000);
    let p = fromCells(rows.join('').split('').map(c => (c === '.' ? '' : c)), 1);
    for (const m of chased) p = xiangqiRules.play(p, m)!;
    const next = xiangqiRules.play(p, move);
    expect(next, move).not.toBeNull();
    expect(xiangqiRules.outcome(next!)?.reason).not.toBe('repetition');
  }, 30_000);

  it('引擎按 60 回合计和：无吃子 96 步时仍找得到杀棋', async () => {
    const { score } = await analyse('fen 4k4/9/9/9/9/9/9/9/9/R3K3R w - - 96 60', 1000);
    expect(score).toMatch(/^mate /);
  }, 30_000);

  describe('自对弈', () => {
    let session: FairySession;
    beforeAll(async () => { session = await startFairy(factory, wasm); });

    async function playGame(strongIsRed: boolean) {
      let p = createXiangqi();
      while (!xiangqiRules.outcome(p) && p.moves.length < 300) {
        const strongToMove = (xiangqiRules.toMove(p) === 0) === strongIsRed;
        const uci = await session.bestMove({ variant: 'xiangqi', moves: p.moves, skill: strongToMove ? 20 : -20, movetimeMs: 30 });
        const next = xiangqiRules.play(p, uci);
        expect(next, `engine move ${uci}`).not.toBeNull();
        p = next!;
      }
      return xiangqiRules.outcome(p);
    }

    it('Skill 20 执红执黑都赢 Skill -20', async () => {
      expect((await playGame(true))?.winner).toBe(0);
      expect((await playGame(false))?.winner).toBe(1);
    }, 120_000);
  });
});
