import { describe, expect, it } from 'vitest';
import { isSolution, validateLevel, validatePath } from '../validator.ts';
import { fullLevel, makeLevel } from './helpers.ts';

describe('validateLevel', () => {
  it('level hợp lệ', () => {
    expect(validateLevel(makeLevel(['###', '###', '###'], 0, 8)).ok).toBe(true);
  });

  it('board bị chia làm nhiều mảnh', () => {
    const r = validateLevel(makeLevel(['#.#', '#.#', '#.#'], 0));
    expect(r.ok).toBe(false);
    expect(r.errors).toContain('board bị chia làm nhiều mảnh');
  });

  it('cells.length lệch cols*rows', () => {
    const lv = makeLevel(['###', '###', '###'], 0);
    lv.cells = lv.cells.slice(0, 8);
    expect(validateLevel(lv).ok).toBe(false);
  });

  it('start nằm trên ô void', () => {
    const r = validateLevel(makeLevel(['###', '#.#', '###'], 4));
    expect(r.ok).toBe(false);
    expect(r.errors).toContain('start phải nằm trên ô active');
  });

  it('end trùng start', () => {
    const r = validateLevel(makeLevel(['###', '###', '###'], 0, 0));
    expect(r.ok).toBe(false);
    expect(r.errors).toContain('end không được trùng start');
  });

  it('end trên ô void', () => {
    const r = validateLevel(makeLevel(['###', '#.#', '###'], 0, 4));
    expect(r.ok).toBe(false);
    expect(r.errors).toContain('end phải nằm trên ô active');
  });

  it('board quá nhỏ / quá lớn', () => {
    expect(validateLevel(fullLevel(2, 3)).ok).toBe(false);
    expect(validateLevel(fullLevel(13, 3)).ok).toBe(false);
    expect(validateLevel(fullLevel(3, 15)).ok).toBe(false);
  });

  it('ít hơn 2 ô active', () => {
    const r = validateLevel(makeLevel(['#..', '...', '...'], 0));
    expect(r.ok).toBe(false);
    expect(r.errors).toContain('board phải có ít nhất 2 ô active');
  });
});

describe('validatePath / isSolution', () => {
  const lv = makeLevel(['###', '###', '###'], 0, 8);

  it('path hợp lệ', () => {
    expect(validatePath(lv, [0, 1, 2, 5]).ok).toBe(true);
  });

  it('path không bắt đầu ở start', () => {
    expect(validatePath(lv, [1, 2]).ok).toBe(false);
  });

  it('path có bước nhảy chéo', () => {
    expect(validatePath(lv, [0, 4]).ok).toBe(false);
  });

  it('path đi trùng ô', () => {
    expect(validatePath(lv, [0, 1, 0]).ok).toBe(false);
  });

  it('isSolution đúng khi phủ hết và kết ở end', () => {
    expect(isSolution(lv, [0, 1, 2, 5, 4, 3, 6, 7, 8])).toBe(true);
    expect(isSolution(lv, [0, 3, 6, 7, 4, 1, 2, 5, 8])).toBe(true);
    expect(isSolution(lv, [0, 1, 2, 5, 4, 3, 6, 7])).toBe(false);
  });

  it('isSolution false khi kết sai end', () => {
    const other = makeLevel(['###', '###', '###'], 0, 2);
    expect(isSolution(other, [0, 1, 2, 5, 4, 3, 6, 7, 8])).toBe(false);
  });
});
