import { describe, expect, it } from 'vitest';
import { canonicalKey, findDuplicates, isSameLevel } from '../identity.ts';
import { fullLevel, makeLevel } from './helpers.ts';

describe('canonicalKey — bất biến qua đối xứng', () => {
  it('board xoay 90° là cùng một câu đố', () => {
    //   ###.        ##
    //   ####   ->   ##   (xoay 90°: ô void ở góc phải-trên xuống góc phải-dưới)
    //               ##
    //               #.
    const a = makeLevel(['###.', '####'], 0, 7);
    const b = makeLevel(['##', '##', '##', '#.'], 1, 6);
    expect(isSameLevel(a, b)).toBe(true);
  });

  it('board lật ngang là cùng một câu đố', () => {
    const a = makeLevel(['###', '#..'], 0, 3);
    const b = makeLevel(['###', '..#'], 2, 5);
    expect(isSameLevel(a, b)).toBe(true);
  });

  it('đảo chiều start ↔ end là cùng một câu đố', () => {
    const a = makeLevel(['###', '###'], 0, 5);
    const b = makeLevel(['###', '###'], 5, 0);
    expect(isSameLevel(a, b)).toBe(true);
  });

  it('cùng mask nhưng start khác nhau => KHÁC nhau', () => {
    const a = makeLevel(['###', '###', '###'], 0, 8);
    const b = makeLevel(['###', '###', '###'], 4, 8);
    expect(isSameLevel(a, b)).toBe(false);
  });

  it('cùng mask, cùng start, nhưng một bên end tự do => KHÁC nhau', () => {
    const a = makeLevel(['###', '###', '###'], 0, 8);
    const b = makeLevel(['###', '###', '###'], 0, null);
    expect(isSameLevel(a, b)).toBe(false);
  });

  it('mask khác nhau => khác nhau', () => {
    const a = makeLevel(['###', '###', '###'], 0, null);
    const b = makeLevel(['###', '#.#', '###'], 0, null);
    expect(isSameLevel(a, b)).toBe(false);
  });

  it('board vuông đầy: mọi góc quy về cùng một khoá', () => {
    const corners = [0, 4, 20, 24].map((s) => canonicalKey(fullLevel(5, 5, s)));
    expect(new Set(corners).size).toBe(1);
    // nhưng tâm thì khác góc
    expect(canonicalKey(fullLevel(5, 5, 12))).not.toBe(corners[0]);
  });

  it('khoá ổn định: gọi nhiều lần cho cùng kết quả', () => {
    const lv = makeLevel(['####', '#..#', '####'], 0, 11);
    expect(canonicalKey(lv)).toBe(canonicalKey(lv));
  });

  it('không mutate level đầu vào', () => {
    const lv = makeLevel(['####', '#..#', '####'], 0, 11);
    const before = JSON.stringify(lv);
    canonicalKey(lv);
    expect(JSON.stringify(lv)).toBe(before);
  });
});

describe('findDuplicates', () => {
  it('danh sách không trùng => rỗng', () => {
    const levels = [
      makeLevel(['###', '###', '###'], 0, 8),
      makeLevel(['###', '#.#', '###'], 0, 8),
    ];
    expect(findDuplicates(levels)).toEqual([]);
  });

  it('gom đúng nhóm trùng nhau kể cả khi đã xoay', () => {
    const a = { ...makeLevel(['###', '#..'], 0, 3), id: 'a' };
    const b = { ...makeLevel(['###', '..#'], 2, 5), id: 'b' };
    const c = { ...makeLevel(['###', '###'], 0, 5), id: 'c' };
    const groups = findDuplicates([a, b, c]);
    expect(groups).toHaveLength(1);
    expect((groups[0] as typeof groups[number]).map((l) => l.id).sort()).toEqual(['a', 'b']);
  });
});
