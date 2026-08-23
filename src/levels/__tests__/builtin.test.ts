import { describe, expect, it } from 'vitest';
import { createPlayState, tryMove } from '../../core/engine.ts';
import { activeCount } from '../../core/grid.ts';
import { canonicalKey, findDuplicates } from '../../core/identity.ts';
import { solve } from '../../core/solver.ts';
import { withoutSolution } from '../../core/types.ts';
import { isSolution, validateLevel } from '../../core/validator.ts';
import { BUILTIN_LEVELS, BUILTIN_ORDER, getBuiltinLevel } from '../builtin.ts';

describe('bộ level dựng sẵn', () => {
  it('có ít nhất 25 level', () => {
    expect(BUILTIN_LEVELS.length).toBeGreaterThanOrEqual(25);
  });

  it('id duy nhất và đúng định dạng', () => {
    // Id KHÔNG suy ra từ vị trí: màn chèn vào giữa campaign vẫn giữ id riêng
    // để progress (lưu theo id) không bị lệch. Chỉ ràng buộc duy nhất + định dạng.
    const ids = BUILTIN_LEVELS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^builtin-\d{3}$/);
    expect(BUILTIN_ORDER).toEqual(ids);
  });

  it('mỗi id chỉ trỏ tới đúng một màn (progress không bị lẫn)', () => {
    for (const level of BUILTIN_LEVELS) {
      expect(getBuiltinLevel(level.id)).toBe(level);
    }
  });

  it('độ khó không giảm dần theo thứ tự (số ô tăng dần theo nhóm)', () => {
    const sizes = BUILTIN_LEVELS.map((l) => activeCount(l));
    const firstFive = sizes.slice(0, 5);
    const lastFive = sizes.slice(-5);
    const avg = (a: number[]) => a.reduce((s, n) => s + n, 0) / a.length;
    expect(avg(lastFive)).toBeGreaterThan(avg(firstFive) * 2);
  });

  it('không có hai màn nào trùng nhau (kể cả sau khi xoay/lật/đảo chiều)', () => {
    const groups = findDuplicates([...BUILTIN_LEVELS]);
    const report = groups.map((g) => g.map((l) => `${l.id} (${l.name})`).join(' = '));
    expect(report).toEqual([]);
    expect(new Set(BUILTIN_LEVELS.map(canonicalKey)).size).toBe(BUILTIN_LEVELS.length);
  });

  it('getBuiltinLevel tra đúng id, trả null với id lạ', () => {
    expect(getBuiltinLevel('builtin-001')?.id).toBe('builtin-001');
    expect(getBuiltinLevel('builtin-999')).toBeNull();
  });

  // Test này chạy cho TOÀN BỘ bộ level — không được skip.
  for (const level of BUILTIN_LEVELS) {
    describe(`${level.id} — ${level.name}`, () => {
      it('pass validateLevel', () => {
        const r = validateLevel(level);
        expect(r.errors).toEqual([]);
        expect(r.ok).toBe(true);
      });

      it('có nghiệm (solver giải lại từ đầu)', () => {
        const path = solve(withoutSolution(level));
        expect(path).not.toBeNull();
        expect(path).toHaveLength(activeCount(level));
      });

      it('solution kèm theo là nghiệm hợp lệ', () => {
        expect(level.solution).toBeDefined();
        expect(isSolution(level, level.solution as number[])).toBe(true);
      });

      it('chơi theo solution thì engine báo thắng', () => {
        const sol = level.solution as number[];
        let state = createPlayState(level);
        for (const cell of sol.slice(1)) {
          const next = tryMove(state, cell);
          expect(next).not.toBe(state);
          state = next;
        }
        expect(state.status).toBe('won');
      });
    });
  }
});
