import { describe, expect, it } from 'vitest';
import {
  carveMask,
  countTurns,
  generateBatch,
  generateLevel,
  randomHamiltonianPath,
  startCandidates,
} from '../generator.ts';
import { activeCells, activeCount, fromAscii, neighbors } from '../grid.ts';
import { mulberry32 } from '../rng.ts';
import { solve } from '../solver.ts';
import { isSolution, validateLevel } from '../validator.ts';
import { withoutSolution } from '../types.ts';
import type { CellState } from '../types.ts';

const fullShape = (cols: number, rows: number) => ({
  cols,
  rows,
  cells: new Array<CellState>(cols * rows).fill(1) as CellState[],
});

describe('mulberry32', () => {
  it('deterministic theo seed', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});

describe('randomHamiltonianPath', () => {
  it('phủ hết ô active của mask', () => {
    const shape = fullShape(6, 5);
    const path = randomHamiltonianPath(shape, mulberry32(7));
    expect(path).not.toBeNull();
    expect(path).toHaveLength(30);
    expect(new Set(path).size).toBe(30);
  });

  it('cùng seed cho cùng kết quả', () => {
    const shape = fullShape(5, 5);
    const a = randomHamiltonianPath(shape, mulberry32(11));
    const b = randomHamiltonianPath(shape, mulberry32(11));
    expect(a).toEqual(b);
  });
});

describe('startCandidates', () => {
  const deg1 = (shape: { cols: number; rows: number; cells: CellState[] }): number[] =>
    activeCells(shape).filter((i) => neighbors(i, shape).length === 1);

  it('đúng 2 ô bậc 1 => start bắt buộc là một trong hai', () => {
    const shape = fromAscii(['#####']);
    expect(deg1(shape)).toEqual([0, 4]);
    const got = startCandidates(shape, mulberry32(1));
    expect(got).not.toBeNull();
    expect(new Set(got as number[])).toEqual(new Set([0, 4]));
  });

  it('quá 2 ô bậc 1 => mask vô vọng, trả null', () => {
    const shape = fromAscii(['#####', '..#..', '..#..']);
    expect(deg1(shape)).toHaveLength(3);
    expect(startCandidates(shape, mulberry32(1))).toBeNull();
  });

  it('lệch parity quá 1 ô => trả null', () => {
    const shape = fromAscii(['#.#', '###', '###']);
    expect(startCandidates(shape, mulberry32(1))).toBeNull();
  });

  it('board đầy cân bằng => mọi ô đều là ứng viên', () => {
    const shape = fromAscii(['####', '####']);
    expect(startCandidates(shape, mulberry32(1))).toHaveLength(8);
  });

  it('lệch parity đúng 1 ô => chỉ nhận ô ở màu đông hơn', () => {
    const shape = fromAscii(['###', '###', '###']);
    const got = startCandidates(shape, mulberry32(1)) as number[];
    // 3×3: màu đông hơn là 4 góc + tâm
    expect(new Set(got)).toEqual(new Set([0, 2, 4, 6, 8]));
  });
});

describe('carveMask', () => {
  it('không bao giờ tạo quá 2 ô bậc 1', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const cells = carveMask(9, 9, 14, mulberry32(seed));
      expect(cells).not.toBeNull();
      const shape = { cols: 9, rows: 9, cells: cells as CellState[] };
      const stubs = activeCells(shape).filter((i) => neighbors(i, shape).length === 1);
      expect(stubs.length).toBeLessThanOrEqual(2);
      expect(neighbors(activeCells(shape)[0] as number, shape).length).toBeGreaterThan(0);
    }
  });
});

describe('generateLevel', () => {
  // Hồi quy: trước đây start được bốc ngẫu nhiên trong toàn bộ ô active, nên
  // board lớn nhiều lỗ (luôn có ô bậc 1) gần như không bao giờ sinh được.
  it('sinh được board lớn nhiều lỗ', () => {
    for (const [cols, rows, holes] of [
      [9, 9, 14],
      [10, 10, 16],
    ] as const) {
      const gen = generateLevel({ cols, rows, seed: 4242, holes, fixedEnd: true });
      expect(gen, `${cols}x${rows} holes=${holes}`).not.toBeNull();
      const lv = (gen as NonNullable<typeof gen>).level;
      expect(validateLevel(lv).ok).toBe(true);
      expect(isSolution(lv, lv.solution as number[])).toBe(true);
    }
  });

  it('level sinh ra luôn hợp lệ và có nghiệm', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const gen = generateLevel({ cols: 6, rows: 6, seed, holes: 5, trimEnds: 4 });
      expect(gen).not.toBeNull();
      const lv = (gen as NonNullable<typeof gen>).level;
      expect(validateLevel(lv).ok).toBe(true);
      const path = solve(withoutSolution(lv));
      expect(path).not.toBeNull();
      expect(isSolution(lv, lv.solution as number[])).toBe(true);
    }
  });

  it('cùng seed => level giống hệt nhau', () => {
    const opts = { cols: 6, rows: 7, seed: 1234, holes: 6, trimEnds: 3 } as const;
    const a = generateLevel({ ...opts });
    const b = generateLevel({ ...opts });
    expect(a?.level.cells).toEqual(b?.level.cells);
    expect(a?.level.start).toBe(b?.level.start);
    expect(a?.level.end).toBe(b?.level.end);
    expect(a?.level.solution).toEqual(b?.level.solution);
  });

  it('seed khác => level khác', () => {
    const a = generateLevel({ cols: 6, rows: 6, seed: 1, holes: 6 });
    const b = generateLevel({ cols: 6, rows: 6, seed: 999, holes: 6 });
    expect(a?.level.cells).not.toEqual(b?.level.cells);
  });

  it('fixedEnd: false => end null', () => {
    const gen = generateLevel({ cols: 5, rows: 5, seed: 3, fixedEnd: false });
    expect(gen?.level.end).toBeNull();
    expect(gen?.level.solution).toHaveLength(activeCount(gen!.level));
  });

  it('gán độ khó', () => {
    const gen = generateLevel({ cols: 4, rows: 4, seed: 8 });
    expect(['easy', 'medium', 'hard']).toContain(gen?.level.difficulty);
  });
});

describe('generateBatch', () => {
  it('sinh đủ số lượng yêu cầu', () => {
    const batch = generateBatch(5, { cols: 5, rows: 5, seed: 100, holes: 3 });
    expect(batch).toHaveLength(5);
    for (const g of batch) expect(validateLevel(g.level).ok).toBe(true);
  });
});

describe('countTurns', () => {
  it('đường thẳng không có khúc cua', () => {
    expect(countTurns([0, 1, 2, 3], 4)).toBe(0);
  });

  it('đếm đúng số lần đổi hướng', () => {
    // 0 -> 1 -> 5 -> 4 : phải, xuống, trái => 2 khúc cua
    expect(countTurns([0, 1, 5, 4], 4)).toBe(2);
  });
});
