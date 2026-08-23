import { describe, expect, it } from 'vitest';
import { idx } from '../../core/grid.ts';
import { validateLevel } from '../../core/validator.ts';
import {
  clearAll,
  createDraft,
  draftFromLevel,
  fillAll,
  resizeDraft,
  setCell,
  setStart,
  toLevel,
  toggleEnd,
} from '../draft.ts';
import { makeLevel } from '../../core/__tests__/helpers.ts';

describe('createDraft', () => {
  it('board đầy, start ở ô 0', () => {
    const d = createDraft(5, 4);
    expect(d.cells).toHaveLength(20);
    expect(d.cells.every((c) => c === 1)).toBe(true);
    expect(d.start).toBe(0);
    expect(d.end).toBeNull();
  });

  it('kẹp kích thước về khoảng hợp lệ', () => {
    expect(createDraft(1, 99).cols).toBe(3);
    expect(createDraft(1, 99).rows).toBe(14);
    expect(createDraft(50, 2).cols).toBe(12);
  });
});

describe('setCell', () => {
  it('tắt ô đang là start => nhả start', () => {
    const d = setCell(createDraft(4, 4), 0, 0);
    expect(d.cells[0]).toBe(0);
    expect(d.start).toBeNull();
  });

  it('tắt ô đang là end => nhả end', () => {
    let d = toggleEnd(createDraft(4, 4), 5);
    expect(d.end).toBe(5);
    d = setCell(d, 5, 0);
    expect(d.end).toBeNull();
  });

  it('không đổi gì thì trả lại đúng object cũ', () => {
    const d = createDraft(4, 4);
    expect(setCell(d, 0, 1)).toBe(d);
    expect(setCell(d, 999, 0)).toBe(d);
  });
});

describe('setStart / toggleEnd', () => {
  it('start chỉ đặt được lên ô active', () => {
    const d = setCell(createDraft(4, 4), 5, 0);
    expect(setStart(d, 5)).toBe(d);
    expect(setStart(d, 6).start).toBe(6);
  });

  it('đặt start lên ô đang là end thì end được nhả', () => {
    const d = toggleEnd(createDraft(4, 4), 7);
    expect(setStart(d, 7).start).toBe(7);
    expect(setStart(d, 7).end).toBeNull();
  });

  it('click lại ô end => end null', () => {
    let d = toggleEnd(createDraft(4, 4), 7);
    d = toggleEnd(d, 7);
    expect(d.end).toBeNull();
  });

  it('không đặt end trùng start', () => {
    const d = createDraft(4, 4); // start = 0
    expect(toggleEnd(d, 0)).toBe(d);
  });
});

describe('fillAll / clearAll', () => {
  it('fill bật hết ô', () => {
    const d = fillAll(clearAll(createDraft(4, 4)));
    expect(d.cells.every((c) => c === 1)).toBe(true);
  });

  it('clear tắt hết và nhả start/end', () => {
    const d = clearAll(toggleEnd(createDraft(4, 4), 5));
    expect(d.cells.every((c) => c === 0)).toBe(true);
    expect(d.start).toBeNull();
    expect(d.end).toBeNull();
  });
});

describe('resizeDraft', () => {
  it('giữ phần cells trùng, phần mới mặc định active', () => {
    let d = createDraft(4, 4);
    d = setCell(d, idx(1, 1, 4), 0);
    const { draft } = resizeDraft(d, 6, 5);
    expect(draft.cols).toBe(6);
    expect(draft.rows).toBe(5);
    expect(draft.cells[idx(1, 1, 6)]).toBe(0);
    expect(draft.cells[idx(5, 4, 6)]).toBe(1);
  });

  it('thu nhỏ làm start rơi ra ngoài => bỏ start và báo', () => {
    const d = setStart(createDraft(6, 6), idx(5, 5, 6));
    const { draft, warnings } = resizeDraft(d, 4, 4);
    expect(draft.start).toBeNull();
    expect(warnings.some((w) => w.includes('bắt đầu'))).toBe(true);
  });

  it('start vẫn trong board mới thì được dời theo toạ độ', () => {
    const d = setStart(createDraft(6, 6), idx(1, 2, 6));
    const { draft, warnings } = resizeDraft(d, 4, 4);
    expect(draft.start).toBe(idx(1, 2, 4));
    expect(warnings).toEqual([]);
  });

  it('kích thước không đổi => trả nguyên draft', () => {
    const d = createDraft(5, 5);
    expect(resizeDraft(d, 5, 5).draft).toBe(d);
  });
});

describe('toLevel', () => {
  it('dựng được Level hợp lệ', () => {
    const d = createDraft(4, 4);
    const lv = toLevel(d, 'custom-x', 123);
    expect(lv).not.toBeNull();
    expect(validateLevel(lv!).ok).toBe(true);
    expect(lv?.source).toBe('custom');
    expect(lv?.createdAt).toBe(123);
  });

  it('chưa đặt start => null', () => {
    const d = clearAll(createDraft(4, 4));
    expect(toLevel(d, 'custom-x', 0)).toBeNull();
  });

  it('tên rỗng => "Không tên"', () => {
    const d = { ...createDraft(4, 4), name: '   ' };
    expect(toLevel(d, 'custom-x', 0)?.name).toBe('Không tên');
  });
});

describe('draftFromLevel', () => {
  it('khứ hồi Level -> Draft -> Level', () => {
    const lv = makeLevel(['####', '#..#', '####'], 0, 11);
    const back = toLevel(draftFromLevel(lv), lv.id, lv.createdAt);
    expect(back?.cells).toEqual(lv.cells);
    expect(back?.start).toBe(lv.start);
    expect(back?.end).toBe(lv.end);
  });

  it('không chia sẻ mảng cells với level gốc', () => {
    const lv = makeLevel(['####', '####', '####'], 0);
    const d = setCell(draftFromLevel(lv), 3, 0);
    expect(lv.cells[3]).toBe(1);
    expect(d.cells[3]).toBe(0);
  });
});
