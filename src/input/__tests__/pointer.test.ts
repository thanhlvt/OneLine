import { describe, expect, it } from 'vitest';
import { createPlayState, tryMove } from '../../core/engine.ts';
import type { PlayState } from '../../core/types.ts';
import { makeLevel } from '../../core/__tests__/helpers.ts';
import { cellInDirection, interpolate } from '../pointer.ts';

const walk = (s: PlayState, cells: readonly number[]): PlayState =>
  cells.reduce<PlayState>((acc, c) => tryMove(acc, c), s);

describe('interpolate', () => {
  const lv = makeLevel(['####', '####', '####'], 0);

  it('target là head => không có bước nào', () => {
    expect(interpolate(createPlayState(lv), 0)).toEqual([]);
  });

  it('ô kề => một bước', () => {
    expect(interpolate(createPlayState(lv), 1)).toEqual([1]);
  });

  it('pointer nhảy 2 ô => nội suy thành chuỗi ô kề', () => {
    const moves = interpolate(createPlayState(lv), 2);
    expect(moves).toEqual([1, 2]);
    const end = walk(createPlayState(lv), moves);
    expect(end.path).toEqual([0, 1, 2]);
  });

  it('nội suy đi vòng khi đường thẳng đã bị chiếm', () => {
    const s = walk(createPlayState(lv), [1]); // path [0,1]
    const moves = interpolate(s, 6);
    const end = walk(s, moves);
    expect(end.path.at(-1)).toBe(6);
    expect(end.path).toHaveLength(2 + moves.length);
  });

  it('kéo ngược về ô đã đi => lùi từng bước', () => {
    const s = walk(createPlayState(lv), [1, 2, 3]);
    expect(interpolate(s, 1)).toEqual([2, 1]);
    const end = walk(s, interpolate(s, 1));
    expect(end.path).toEqual([0, 1]);
  });

  it('bỏ qua ô void', () => {
    const holed = makeLevel(['####', '#..#', '####'], 0);
    expect(interpolate(createPlayState(holed), 5)).toEqual([]);
  });

  it('trả [] khi quá xa (vượt maxSteps)', () => {
    const big = makeLevel(['########', '########', '########'], 0);
    expect(interpolate(createPlayState(big), 7)).toEqual([]);
  });

  it('mọi bước nội suy đều được engine chấp nhận', () => {
    const s = walk(createPlayState(lv), [1, 5]);
    for (const target of [0, 2, 3, 4, 6, 7, 8, 9, 10, 11]) {
      let cur = s;
      for (const m of interpolate(s, target)) {
        const next = tryMove(cur, m);
        expect(next).not.toBe(cur);
        cur = next;
      }
    }
  });
});

describe('cellInDirection', () => {
  it('trả ô kề theo hướng', () => {
    const s = createPlayState(makeLevel(['###', '###', '###'], 4));
    expect(cellInDirection(s, 'up')).toBe(1);
    expect(cellInDirection(s, 'down')).toBe(7);
    expect(cellInDirection(s, 'left')).toBe(3);
    expect(cellInDirection(s, 'right')).toBe(5);
  });

  it('null khi ra ngoài board', () => {
    const s = createPlayState(makeLevel(['###', '###', '###'], 0));
    expect(cellInDirection(s, 'up')).toBeNull();
    expect(cellInDirection(s, 'left')).toBeNull();
  });

  it('null khi ô đích là void', () => {
    const s = createPlayState(makeLevel(['###', '#.#', '###'], 1));
    expect(cellInDirection(s, 'down')).toBeNull();
    expect(cellInDirection(s, 'left')).toBe(0);
  });
});
