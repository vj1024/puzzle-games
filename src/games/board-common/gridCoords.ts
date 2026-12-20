/** 屏幕坐标（相对棋盘左上角）→ 最近交叉点下标；交叉点位于每格中心 */
export function pointToIndex(x: number, y: number, boardPx: number, size: number): number | null {
  const c = Math.floor((x / boardPx) * size);
  const r = Math.floor((y / boardPx) * size);
  return r < 0 || r >= size || c < 0 || c >= size ? null : r * size + c;
}

/** 星位：四角星 + 天元；19 路再加四个边星 */
export function starPoints(size: number): number[] {
  const e = size < 13 ? 2 : 3;
  const m = (size - 1) / 2;
  const far = size - 1 - e;
  const pts = [[e, e], [e, far], [far, e], [far, far], [m, m]];
  if (size >= 19) pts.push([e, m], [m, e], [m, far], [far, m]);
  return pts.map(([r, c]) => r * size + c).sort((a, b) => a - b);
}
