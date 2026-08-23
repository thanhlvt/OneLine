import { describe, expect, it } from 'vitest';
import {
  activeCount,
  fromAscii,
  idx,
  isAdjacent,
  isConnected,
  neighbors,
  reachableFrom,
  shortestPath,
  toAscii,
  xOf,
  yOf,
} from '../grid.ts';
import { makeLevel } from './helpers.ts';

describe('index math', () => {
  it('idx / xOf / yOf khứ hồi', () => {
    const cols = 5;
    for (let y = 0; y < 4; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const i = idx(x, y, cols);
        expect(xOf(i, cols)).toBe(x);
        expect(yOf(i, cols)).toBe(y);
      }
    }
  });

  it('isAdjacent chỉ chấp nhận 4 hướng, không chéo', () => {
    const cols = 4;
    expect(isAdjacent(idx(1, 1, cols), idx(1, 0, cols), cols)).toBe(true);
    expect(isAdjacent(idx(1, 1, cols), idx(2, 1, cols), cols)).toBe(true);
    expect(isAdjacent(idx(1, 1, cols), idx(2, 2, cols), cols)).toBe(false);
    expect(isAdjacent(idx(1, 1, cols), idx(1, 1, cols), cols)).toBe(false);
  });
});

describe('neighbors', () => {
  it('không vòng qua biên trái/phải', () => {
    const lv = makeLevel(['###', '###', '###'], 0);
    // ô (0,1) = index 3: không được coi index 2 (cuối hàng trên) là kề
    expect(neighbors(3, lv).sort()).toEqual([0, 4, 6]);
    // ô (2,1) = index 5
    expect(neighbors(5, lv).sort()).toEqual([2, 4, 8]);
  });

  it('lọc ô void', () => {
    const lv = makeLevel(['#.#', '###', '#.#'], 0);
    expect(neighbors(4, lv).sort()).toEqual([3, 5]);
  });
});

describe('connectivity', () => {
  it('board liền một khối', () => {
    expect(isConnected(makeLevel(['###', '#.#', '###'], 0))).toBe(true);
  });

  it('board bị chia đôi', () => {
    const lv = makeLevel(['#.#', '#.#', '#.#'], 0);
    expect(isConnected(lv)).toBe(false);
    expect(reachableFrom(0, lv).size).toBe(3);
    expect(activeCount(lv)).toBe(6);
  });
});

describe('shortestPath (nội suy pointer)', () => {
  const lv = makeLevel(['####', '####', '####'], 0);

  it('trả chuỗi ô kề, không gồm ô xuất phát', () => {
    const p = shortestPath(0, 2, lv, new Set([0]));
    expect(p).toEqual([1, 2]);
  });

  it('đi vòng khi ô ở giữa đã thăm', () => {
    const p = shortestPath(0, 2, lv, new Set([0, 1]));
    expect(p).toEqual([4, 5, 6, 2]);
  });

  it('null khi đích đã thăm', () => {
    expect(shortestPath(0, 2, lv, new Set([0, 2]))).toBeNull();
  });

  it('null khi vượt maxSteps', () => {
    expect(shortestPath(0, 2, lv, new Set([0, 1]), 3)).toBeNull();
  });
});

describe('ascii', () => {
  it('fromAscii / toAscii khứ hồi', () => {
    const rows = ['..##.', '.####', '#####', '##.##'];
    const shape = fromAscii(rows);
    expect(shape.cols).toBe(5);
    expect(shape.rows).toBe(4);
    expect(shape.cells).toHaveLength(20);
    expect(toAscii(shape)).toEqual(rows);
  });

  it('từ chối hàng lệch độ dài', () => {
    expect(() => fromAscii(['###', '##'])).toThrow();
  });
});
