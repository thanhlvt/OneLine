import { describe, expect, it } from 'vitest';
import { hasHamiltonianPath, solve, solveDetailed } from '../solver.ts';
import { isSolution } from '../validator.ts';
import { fullLevel, makeLevel } from './helpers.ts';

describe('solve', () => {
  it('5×5 đầy, start ở góc => path đủ 25 ô', () => {
    const lv = fullLevel(5, 5, 0);
    const path = solve(lv);
    expect(path).not.toBeNull();
    expect(path).toHaveLength(25);
    expect(isSolution(lv, path as number[])).toBe(true);
  });

  it('tôn trọng end cố định', () => {
    const lv = fullLevel(5, 5, 0, 24);
    const path = solve(lv);
    expect(path).not.toBeNull();
    expect(path?.at(-1)).toBe(24);
    expect(isSolution(lv, path as number[])).toBe(true);
  });

  it('giải được board có lỗ khoét', () => {
    const lv = makeLevel(['#####', '#####', '##.##', '#####', '#####'], 0);
    const path = solve(lv);
    expect(path).not.toBeNull();
    expect(isSolution(lv, path as number[])).toBe(true);
  });

  it('board 8×8 đầy giải xong dưới 200ms', () => {
    const t0 = performance.now();
    const path = solve(fullLevel(8, 8, 0));
    const dt = performance.now() - t0;
    expect(path).toHaveLength(64);
    expect(dt).toBeLessThan(200);
  });
});

describe('fast-reject bằng parity', () => {
  it('4×4 đầy với start/end cùng màu => null gần như tức thì', () => {
    const t0 = performance.now();
    const detail = solveDetailed(fullLevel(4, 4, 0, 5));
    expect(detail.path).toBeNull();
    expect(detail.reason).toBe('parity');
    expect(performance.now() - t0).toBeLessThan(50);
  });

  it('3×3 đầy, start ở ô màu thiểu số => vô nghiệm', () => {
    const detail = solveDetailed(fullLevel(3, 3, 1));
    expect(detail.path).toBeNull();
    expect(detail.reason).toBe('parity');
  });

  it('board lệch parity quá 1 ô => vô nghiệm', () => {
    const lv = makeLevel(['###', '.#.', '###'], 0);
    expect(hasHamiltonianPath(lv)).toBe(false);
  });
});

describe('vô nghiệm nhưng parity vẫn cân', () => {
  it('ba ô ngõ cụt => DFS vét cạn, trả null', () => {
    // Hành lang ngang + một nhánh thò xuống: 3 ô bậc 1, path chỉ có 2 đầu.
    const lv = makeLevel(['#####', '..#..', '..#..'], 0);
    const detail = solveDetailed(lv);
    expect(detail.path).toBeNull();
    expect(detail.reason).toBe('exhausted');
  });

  it('start bị cô lập khỏi phần còn lại', () => {
    const lv = makeLevel(['##.', '...', '.##'], 0);
    expect(solve(lv)).toBeNull();
  });
});

describe('nodeLimit', () => {
  it('vượt trần thì dừng và báo node-limit', () => {
    const detail = solveDetailed(fullLevel(8, 8, 0), { nodeLimit: 3 });
    expect(detail.path).toBeNull();
    expect(detail.timedOut).toBe(true);
    expect(detail.reason).toBe('node-limit');
  });
});

describe('trường hợp biên', () => {
  it('board 1 ô active với end tự do', () => {
    const lv = makeLevel(['#..', '...', '...'], 0);
    expect(solve(lv)).toEqual([0]);
  });

  it('start nằm trên ô void => invalid', () => {
    const lv = makeLevel(['.##', '###', '###'], 0);
    expect(solveDetailed(lv).reason).toBe('invalid');
  });
});
