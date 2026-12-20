import type { GoSize, GoStone } from './engine';

const MAX_POINTS = 19 * 19;

/** 固定种子的 mulberry32：主线程和 worker 得到同一张表 */
function table(seed: number): Uint32Array {
  const t = new Uint32Array(MAX_POINTS * 2);
  for (let i = 0; i < t.length; i++) {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    t[i] = (x ^ (x >>> 14)) >>> 0;
  }
  return t;
}
const T1 = table(0x5eed1);
const T2 = table(0x5eed2);

/** 全局局面的 Zobrist 键：两个 32 位哈希拼成字符串（碰撞概率约 2^-64），带上棋盘大小 */
export function zobristKey(cells: GoStone[], size: GoSize): string {
  let h1 = 0, h2 = 0;
  for (let i = 0; i < cells.length; i++) {
    const s = cells[i];
    if (!s) continue;
    const k = i * 2 + s - 1;
    h1 ^= T1[k];
    h2 ^= T2[k];
  }
  return `${size}:${h1 >>> 0}:${h2 >>> 0}`;
}
