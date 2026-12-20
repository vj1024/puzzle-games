import { GOMOKU_SIZE } from './engine';

const N = GOMOKU_SIZE;

/** 屏幕坐标（相对棋盘左上角）→ 最近交叉点下标；交叉点位于每格中心 */
export function pointToIndex(x: number, y: number, boardPx: number): number | null {
  const c = Math.floor((x / boardPx) * N);
  const r = Math.floor((y / boardPx) * N);
  return r < 0 || r >= N || c < 0 || c >= N ? null : r * N + c;
}

/** 坐标记法：列 A–O，行 1–15（自下而上） */
export function coordName(index: number): string {
  return String.fromCharCode(65 + (index % N)) + (N - Math.floor(index / N));
}
