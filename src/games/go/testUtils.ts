import { type GoPosition, type GoSize, type GoStone } from './engine';
import { zobristKey } from './zobrist';

export const pt = (r: number, c: number, size: GoSize) => r * size + c;

/** 用行字符串造局面：'X' 黑、'O' 白、'.' 空；行数不足时其余为空。默认轮到黑，toMove=1 时轮到白 */
export function positionFrom(size: GoSize, rows: string[], toMove: 0 | 1 = 0): GoPosition {
  const cells: GoStone[] = Array(size * size).fill(0);
  rows.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === 'X') cells[pt(r, c, size)] = 1;
    if (ch === 'O') cells[pt(r, c, size)] = 2;
  }));
  return {
    size, cells, moves: toMove ? [{ type: 'pass' }] : [], captures: [0, 0], passes: 0,
    hashes: [zobristKey(cells, size)], phase: 'play', dead: [], score: null,
  };
}
