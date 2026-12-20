import { GOMOKU_SIZE } from './engine';

const N = GOMOKU_SIZE;

/** 坐标记法：列 A–O，行 1–15（自下而上） */
export function coordName(index: number): string {
  return String.fromCharCode(65 + (index % N)) + (N - Math.floor(index / N));
}
