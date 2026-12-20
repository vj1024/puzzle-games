import { describe, it, expect } from 'vitest';
import { pointToIndex, starPoints } from './gridCoords';

describe('gridCoords', () => {
  it.each([9, 13, 19])('%i 路：四角与中心', size => {
    const px = size * 20;
    const at = (r: number, c: number) => pointToIndex((c + 0.5) * 20, (r + 0.5) * 20, px, size);
    expect(at(0, 0)).toBe(0);
    expect(at(0, size - 1)).toBe(size - 1);
    expect(at(size - 1, 0)).toBe((size - 1) * size);
    expect(at(size - 1, size - 1)).toBe(size * size - 1);
    const mid = (size - 1) / 2;
    expect(at(mid, mid)).toBe(mid * size + mid);
    expect(pointToIndex(-1, 10, px, size)).toBeNull();
    expect(pointToIndex(px + 1, 10, px, size)).toBeNull();
  });

  it('星位', () => {
    expect(starPoints(19)).toHaveLength(9);
    expect(starPoints(19)).toContain(9 * 19 + 9);
    expect(starPoints(19)).toContain(3 * 19 + 3);
    expect(starPoints(9)).toHaveLength(5);
    expect(starPoints(9)).toContain(4 * 9 + 4);
    expect(starPoints(9)).toContain(2 * 9 + 2);
    expect(starPoints(13)).toHaveLength(5);
    expect(starPoints(13)).toContain(3 * 13 + 3);
    expect(starPoints(15)).toEqual([3 * 15 + 3, 3 * 15 + 11, 7 * 15 + 7, 11 * 15 + 3, 11 * 15 + 11].sort((a, b) => a - b));
  });
});
