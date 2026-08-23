import { idx, xOf, yOf } from '../core/grid.ts';
import { BOARD_LIMITS } from '../core/types.ts';
import type { CellState, Level } from '../core/types.ts';

/** Level đang được sửa trong editor: start/end có thể chưa đặt. */
export interface Draft {
  id: string | null;
  name: string;
  cols: number;
  rows: number;
  cells: CellState[];
  start: number | null;
  end: number | null;
}

export const clampCols = (n: number): number =>
  Math.min(BOARD_LIMITS.maxCols, Math.max(BOARD_LIMITS.minCols, Math.round(n) || BOARD_LIMITS.minCols));

export const clampRows = (n: number): number =>
  Math.min(BOARD_LIMITS.maxRows, Math.max(BOARD_LIMITS.minRows, Math.round(n) || BOARD_LIMITS.minRows));

export function createDraft(cols = 5, rows = 5, name = 'Màn mới'): Draft {
  const c = clampCols(cols);
  const r = clampRows(rows);
  return {
    id: null,
    name,
    cols: c,
    rows: r,
    cells: new Array<CellState>(c * r).fill(1),
    start: 0,
    end: null,
  };
}

export function draftFromLevel(level: Level): Draft {
  return {
    id: level.id,
    name: level.name,
    cols: level.cols,
    rows: level.rows,
    cells: [...level.cells],
    start: level.start,
    end: level.end,
  };
}

/** Draft -> Level. Trả null nếu chưa đặt start hoặc start rơi vào ô void. */
export function toLevel(draft: Draft, id: string, createdAt: number): Level | null {
  if (draft.start === null || draft.cells[draft.start] !== 1) return null;
  return {
    id,
    name: draft.name.trim() || 'Không tên',
    cols: draft.cols,
    rows: draft.rows,
    cells: [...draft.cells],
    start: draft.start,
    end: draft.end,
    source: 'custom',
    createdAt,
  };
}

/** Bật/tắt một ô. Ô đang là start/end mà bị tắt thì nhả luôn vai trò đó. */
export function setCell(draft: Draft, i: number, value: CellState): Draft {
  if (i < 0 || i >= draft.cells.length || draft.cells[i] === value) return draft;
  const cells = [...draft.cells];
  cells[i] = value;
  return {
    ...draft,
    cells,
    start: value === 0 && draft.start === i ? null : draft.start,
    end: value === 0 && draft.end === i ? null : draft.end,
  };
}

export function setStart(draft: Draft, i: number): Draft {
  if (draft.cells[i] !== 1) return draft;
  return { ...draft, start: i, end: draft.end === i ? null : draft.end };
}

/** Click ô đang là end => bỏ end (kết thúc tự do). */
export function toggleEnd(draft: Draft, i: number): Draft {
  if (draft.cells[i] !== 1) return draft;
  if (draft.end === i) return { ...draft, end: null };
  if (draft.start === i) return draft;
  return { ...draft, end: i };
}

export const fillAll = (draft: Draft): Draft => ({
  ...draft,
  cells: new Array<CellState>(draft.cols * draft.rows).fill(1),
});

export const clearAll = (draft: Draft): Draft => ({
  ...draft,
  cells: new Array<CellState>(draft.cols * draft.rows).fill(0),
  start: null,
  end: null,
});

export interface ResizeResult {
  draft: Draft;
  /** Thông báo cho user khi start/end bị rơi ra ngoài board mới. */
  warnings: string[];
}

/**
 * Đổi kích thước: giữ nguyên phần cells trùng, phần mới mặc định active.
 * start/end được dời theo toạ độ (x,y); rơi ra ngoài thì bỏ và báo cho user.
 */
export function resizeDraft(draft: Draft, cols: number, rows: number): ResizeResult {
  const nc = clampCols(cols);
  const nr = clampRows(rows);
  if (nc === draft.cols && nr === draft.rows) return { draft, warnings: [] };

  const cells = new Array<CellState>(nc * nr).fill(1);
  for (let y = 0; y < Math.min(nr, draft.rows); y += 1) {
    for (let x = 0; x < Math.min(nc, draft.cols); x += 1) {
      cells[idx(x, y, nc)] = draft.cells[idx(x, y, draft.cols)] as CellState;
    }
  }

  const warnings: string[] = [];
  const remap = (i: number | null, label: string): number | null => {
    if (i === null) return null;
    const x = xOf(i, draft.cols);
    const y = yOf(i, draft.cols);
    if (x >= nc || y >= nr) {
      warnings.push(`${label} rơi ra ngoài board mới nên đã bị bỏ.`);
      return null;
    }
    const next = idx(x, y, nc);
    if (cells[next] !== 1) {
      warnings.push(`${label} rơi vào ô trống nên đã bị bỏ.`);
      return null;
    }
    return next;
  };

  return {
    draft: {
      ...draft,
      cols: nc,
      rows: nr,
      cells,
      start: remap(draft.start, 'Điểm bắt đầu'),
      end: remap(draft.end, 'Điểm kết thúc'),
    },
    warnings,
  };
}
