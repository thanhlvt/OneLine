import { describe, expect, it } from 'vitest';
import { makeLevel } from '../../core/__tests__/helpers.ts';
import type { Level } from '../../core/types.ts';
import { BUILTIN_LEVELS } from '../builtin.ts';
import { TIERS, getTier, levelsForTier, summarizeTiers, tierOf } from '../tiers.ts';

const sized = (cols: number, rows: number, id = 'x'): Level => ({
  ...makeLevel(['###', '###', '###'], 0),
  id,
  cols,
  rows,
  cells: new Array(cols * rows).fill(1),
});

describe('tierOf — ranh giới cấp độ', () => {
  it('xếp đúng cấp theo diện tích lưới', () => {
    expect(tierOf(sized(3, 3)).id).toBe('beginner');
    expect(tierOf(sized(4, 5)).id).toBe('beginner');
    expect(tierOf(sized(5, 5)).id).toBe('easy');
    expect(tierOf(sized(6, 6)).id).toBe('easy');
    expect(tierOf(sized(6, 7)).id).toBe('medium');
    expect(tierOf(sized(8, 8)).id).toBe('medium');
    expect(tierOf(sized(8, 9)).id).toBe('hard');
    expect(tierOf(sized(11, 11)).id).toBe('hard');
    expect(tierOf(sized(11, 12)).id).toBe('expert');
    expect(tierOf(sized(12, 14)).id).toBe('expert');
  });

  it('không phụ thuộc hướng đặt board', () => {
    expect(tierOf(sized(5, 4)).id).toBe(tierOf(sized(4, 5)).id);
    expect(tierOf(sized(12, 10)).id).toBe(tierOf(sized(10, 12)).id);
  });

  it('cấp cuối bắt hết mọi kích thước lớn', () => {
    expect(tierOf(sized(12, 14)).id).toBe('expert');
    expect(TIERS[TIERS.length - 1]?.maxArea).toBe(Number.POSITIVE_INFINITY);
  });

  it('ngưỡng tăng dần, không chồng lấn', () => {
    const areas = TIERS.map((t) => t.maxArea);
    for (let i = 1; i < areas.length; i += 1) {
      expect(areas[i] as number).toBeGreaterThan(areas[i - 1] as number);
    }
  });
});

describe('getTier', () => {
  it('tra đúng id', () => {
    expect(getTier('hard').name).toBe('Hard');
  });
});

describe('levelsForTier', () => {
  it('lọc đúng cấp, giữ nguyên thứ tự và index campaign', () => {
    const levels = [sized(3, 3, 'a'), sized(12, 14, 'b'), sized(3, 4, 'c')];
    const beginner = levelsForTier(levels, 'beginner');
    expect(beginner.map((e) => e.level.id)).toEqual(['a', 'c']);
    expect(beginner.map((e) => e.index)).toEqual([0, 2]);
    expect(levelsForTier(levels, 'expert').map((e) => e.index)).toEqual([1]);
  });

  it('cấp không có màn nào => mảng rỗng', () => {
    expect(levelsForTier([sized(3, 3, 'a')], 'expert')).toEqual([]);
  });
});

describe('summarizeTiers', () => {
  it('đếm đúng tổng và số đã hoàn thành, bỏ qua cấp rỗng', () => {
    const levels = [sized(3, 3, 'a'), sized(3, 4, 'b'), sized(6, 6, 'c')];
    const summaries = summarizeTiers(levels, (id) => id === 'b');
    expect(summaries.map((s) => s.tier.id)).toEqual(['beginner', 'easy']);
    expect(summaries[0]).toMatchObject({ done: 1 });
    expect(summaries[0]?.entries).toHaveLength(2);
    expect(summaries[1]?.done).toBe(0);
  });

  it('danh sách rỗng => không có cấp nào', () => {
    expect(summarizeTiers([], () => false)).toEqual([]);
  });
});

describe('bộ level dựng sẵn xếp vào cấp độ', () => {
  const summaries = summarizeTiers(BUILTIN_LEVELS, () => false);

  it('mọi màn đều thuộc đúng một cấp, không sót không lặp', () => {
    const total = summaries.reduce((n, s) => n + s.entries.length, 0);
    expect(total).toBe(BUILTIN_LEVELS.length);
    const ids = summaries.flatMap((s) => s.entries.map((e) => e.level.id));
    expect(new Set(ids).size).toBe(BUILTIN_LEVELS.length);
  });

  it('có đủ 5 cấp độ', () => {
    expect(summaries.map((s) => s.tier.id)).toEqual([
      'beginner',
      'easy',
      'medium',
      'hard',
      'expert',
    ]);
  });

  it('mỗi cấp là một đoạn liền mạch trong campaign', () => {
    // Bất biến quan trọng: mở khoá là tuần tự, cấp độ đứt quãng sẽ khiến
    // người chơi thấy màn đã mở nằm lẫn giữa các màn còn khoá ở cấp khác.
    for (const s of summaries) {
      const idx = s.entries.map((e) => e.index);
      for (let i = 1; i < idx.length; i += 1) {
        expect(idx[i]).toBe((idx[i - 1] as number) + 1);
      }
    }
  });

  it('cấp độ sau luôn bắt đầu sau cấp độ trước', () => {
    for (let i = 1; i < summaries.length; i += 1) {
      const prev = summaries[i - 1]?.entries.at(-1)?.index as number;
      const cur = summaries[i]?.entries[0]?.index as number;
      expect(cur).toBe(prev + 1);
    }
  });

  it('không cấp nào bị rỗng hoặc phình quá nửa bộ', () => {
    for (const s of summaries) {
      expect(s.entries.length).toBeGreaterThan(0);
      expect(s.entries.length).toBeLessThan(BUILTIN_LEVELS.length / 2);
    }
  });
});
