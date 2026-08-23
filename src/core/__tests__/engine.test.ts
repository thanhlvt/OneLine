import { describe, expect, it } from 'vitest';
import { createPlayState, head, hintNext, isSolved, remaining, reset, tryMove, undo } from '../engine.ts';
import { activeCount, isAdjacent } from '../grid.ts';
import type { Level, PlayState } from '../types.ts';
import { makeLevel } from './helpers.ts';

/** Đi một chuỗi ô, trả state cuối. */
const walk = (state: PlayState, cells: readonly number[]): PlayState =>
  cells.reduce<PlayState>((s, c) => tryMove(s, c), state);

function assertInvariants(state: PlayState): void {
  const { level, path } = state;
  expect(path[0]).toBe(level.start);
  expect(new Set(path).size).toBe(path.length);
  expect(path.length).toBeLessThanOrEqual(activeCount(level));
  for (let i = 1; i < path.length; i += 1) {
    expect(isAdjacent(path[i - 1] as number, path[i] as number, level.cols)).toBe(true);
  }
}

describe('createPlayState', () => {
  it('bắt đầu ở start, status playing', () => {
    const lv = makeLevel(['###', '###', '###'], 4);
    const s = createPlayState(lv);
    expect(s.path).toEqual([4]);
    expect(s.status).toBe('playing');
    expect(s.moves).toBe(0);
    expect(head(s)).toBe(4);
    expect(remaining(s)).toBe(8);
  });
});

describe('tryMove', () => {
  const lv = makeLevel(['###', '#.#', '###'], 0); // ô 4 là void

  it('đi sang ô kề trống => path dài thêm 1', () => {
    const s = tryMove(createPlayState(lv), 1);
    expect(s.path).toEqual([0, 1]);
    expect(s.moves).toBe(1);
    assertInvariants(s);
  });

  it('đi sang ô chéo => state không đổi', () => {
    const s0 = createPlayState(lv);
    // 0 -> 4 là void; dùng board đầy để test đúng "chéo"
    const full = makeLevel(['###', '###', '###'], 0);
    const f0 = createPlayState(full);
    expect(tryMove(f0, 4)).toBe(f0);
    expect(tryMove(s0, 8)).toBe(s0);
  });

  it('đi vào ô void => state không đổi', () => {
    const s0 = tryMove(createPlayState(lv), 1);
    expect(tryMove(s0, 4)).toBe(s0);
  });

  it('đi sang ô không kề => state không đổi', () => {
    const s0 = createPlayState(lv);
    expect(tryMove(s0, 5)).toBe(s0);
  });

  it('đi lại chính ô đang đứng => no-op', () => {
    const s0 = createPlayState(lv);
    expect(tryMove(s0, 0)).toBe(s0);
  });

  it('đi về ô liền trước => undo, path ngắn đi 1', () => {
    const s = walk(createPlayState(lv), [1, 2]);
    expect(s.path).toEqual([0, 1, 2]);
    const back = tryMove(s, 1);
    expect(back.path).toEqual([0, 1]);
    assertInvariants(back);
  });

  it('đi về ô đã qua nhưng không liền trước => state không đổi', () => {
    const s = walk(createPlayState(lv), [1, 2, 5]);
    expect(s.path).toEqual([0, 1, 2, 5]);
    expect(tryMove(s, 1)).toBe(s);
  });

  it('không cho nhảy nhiều ô một lần', () => {
    const full = makeLevel(['###', '###', '###'], 0);
    const s0 = createPlayState(full);
    expect(tryMove(s0, 2)).toBe(s0);
    expect(tryMove(s0, 6)).toBe(s0);
  });
});

describe('thắng / thua', () => {
  it('phủ hết ô và end đúng => won', () => {
    const lv = makeLevel(['###', '#.#', '###'], 0, 3);
    const s = walk(createPlayState(lv), [1, 2, 5, 8, 7, 6, 3]);
    expect(s.path).toHaveLength(8);
    expect(s.status).toBe('won');
    assertInvariants(s);
  });

  it('phủ hết ô nhưng end sai => vẫn playing', () => {
    const lv = makeLevel(['###', '#.#', '###'], 0, 1);
    const s = walk(createPlayState(lv), [1, 2, 5, 8, 7, 6, 3]);
    expect(s.path).toHaveLength(8);
    expect(s.status).toBe('playing');
  });

  it('end === null => phủ hết ô là thắng, kết thúc ở đâu cũng được', () => {
    const lv = makeLevel(['###', '#.#', '###'], 0, null);
    const s = walk(createPlayState(lv), [1, 2, 5, 8, 7, 6, 3]);
    expect(s.status).toBe('won');
  });

  it('chưa phủ hết ô, đứng đúng end => chưa thắng', () => {
    const lv = makeLevel(['###', '###', '###'], 0, 1);
    const s = tryMove(createPlayState(lv), 1);
    expect(s.status).toBe('playing');
  });

  it('đã won thì mọi nước đi bị từ chối', () => {
    const lv = makeLevel(['##'], 0, 1);
    const s = tryMove(createPlayState(lv), 1);
    expect(s.status).toBe('won');
    expect(tryMove(s, 0)).toBe(s);
  });

  it('isSolved là hàm thuần trên (level, path)', () => {
    const lv: Level = makeLevel(['##'], 0, 1);
    expect(isSolved(lv, [0, 1])).toBe(true);
    expect(isSolved(lv, [0])).toBe(false);
  });
});

describe('undo / reset', () => {
  const lv = makeLevel(['###', '###', '###'], 0);

  it('undo pop head, quay về đúng ô trước', () => {
    const s = walk(createPlayState(lv), [1, 2]);
    const u = undo(s);
    expect(u.path).toEqual([0, 1]);
    expect(head(u)).toBe(1);
  });

  it('undo ở path 1 ô => không đổi', () => {
    const s0 = createPlayState(lv);
    expect(undo(s0)).toBe(s0);
  });

  it('undo sau khi thắng đưa status về playing', () => {
    const win = makeLevel(['##'], 0, 1);
    const s = tryMove(createPlayState(win), 1);
    expect(s.status).toBe('won');
    expect(undo(s).status).toBe('playing');
  });

  it('reset về trạng thái đầu', () => {
    const s = walk(createPlayState(lv), [1, 2, 5]);
    const r = reset(s);
    expect(r.path).toEqual([0]);
    expect(r.moves).toBe(0);
    expect(r.status).toBe('playing');
  });

  it('không mutate state cũ', () => {
    const s0 = createPlayState(lv);
    const s1 = tryMove(s0, 1);
    expect(s0.path).toEqual([0]);
    expect(s1).not.toBe(s0);
  });
});

describe('hint', () => {
  const lv = makeLevel(['###', '###', '###'], 0, null, {
    solution: [0, 1, 2, 5, 4, 3, 6, 7, 8],
  });

  it('gợi ý bước kế tiếp khi còn khớp nghiệm', () => {
    expect(hintNext(createPlayState(lv))).toBe(1);
    expect(hintNext(walk(createPlayState(lv), [1, 2]))).toBe(5);
  });

  it('trả null khi người chơi đi lệch nghiệm', () => {
    expect(hintNext(walk(createPlayState(lv), [3]))).toBeNull();
  });

  it('trả null khi level không có solution', () => {
    expect(hintNext(createPlayState(makeLevel(['###'], 0)))).toBeNull();
  });
});
