import { idx, xOf, yOf } from './grid.ts';
import type { CellState, Level } from './types.ts';

export interface ShapeView {
  cols: number;
  rows: number;
  cells: readonly CellState[];
  start: number;
  end: number | null;
}

/**
 * 8 phép đối xứng của hình chữ nhật (nhóm nhị diện D4): 4 góc xoay × có/không lật.
 * Mỗi phép trả về ánh xạ (x, y) -> (x', y') trên board đích.
 */
const TRANSFORMS: readonly ((
  x: number,
  y: number,
  cols: number,
  rows: number,
) => readonly [number, number, number, number])[] = [
  (x, y, c, r) => [x, y, c, r], // đồng nhất
  (x, y, c, r) => [r - 1 - y, x, r, c], // xoay 90°
  (x, y, c, r) => [c - 1 - x, r - 1 - y, c, r], // xoay 180°
  (x, y, c, r) => [y, c - 1 - x, r, c], // xoay 270°
  (x, y, c, r) => [c - 1 - x, y, c, r], // lật ngang
  (x, y, c, r) => [y, x, r, c], // lật theo đường chéo chính
  (x, y, c, r) => [x, r - 1 - y, c, r], // lật dọc
  (x, y, c, r) => [r - 1 - y, c - 1 - x, r, c], // lật theo đường chéo phụ
];

function applyTransform(view: ShapeView, t: (typeof TRANSFORMS)[number]): ShapeView {
  const { cols, rows } = view;
  const [, , nc, nr] = t(0, 0, cols, rows);
  const cells = new Array<CellState>(nc * nr).fill(0);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const [nx, ny] = t(x, y, cols, rows);
      cells[idx(nx, ny, nc)] = view.cells[idx(x, y, cols)] as CellState;
    }
  }
  const map = (i: number): number => {
    const [nx, ny] = t(xOf(i, cols), yOf(i, cols), cols, rows);
    return idx(nx, ny, nc);
  };
  return {
    cols: nc,
    rows: nr,
    cells,
    start: map(view.start),
    end: view.end === null ? null : map(view.end),
  };
}

const serialize = (v: ShapeView): string =>
  `${v.cols}x${v.rows}|${v.cells.join('')}|${v.start}|${v.end ?? '-'}`;

/**
 * Khoá định danh của một level, bất biến qua xoay/lật và qua việc đổi chiều
 * đi (start ↔ end). Hai level cùng khoá là cùng một câu đố.
 */
export function canonicalKey(level: ShapeView | Level): string {
  const base: ShapeView = {
    cols: level.cols,
    rows: level.rows,
    cells: level.cells,
    start: level.start,
    end: level.end,
  };
  // Đi xuôi và đi ngược trên cùng một nét là cùng một câu đố.
  const directions: ShapeView[] =
    base.end === null ? [base] : [base, { ...base, start: base.end, end: base.start }];

  let best: string | null = null;
  for (const view of directions) {
    for (const t of TRANSFORMS) {
      const key = serialize(applyTransform(view, t));
      if (best === null || key < best) best = key;
    }
  }
  return best as string;
}

/** Hai level có phải cùng một câu đố (kể cả khi đã xoay/lật/đảo chiều)? */
export const isSameLevel = (a: ShapeView | Level, b: ShapeView | Level): boolean =>
  canonicalKey(a) === canonicalKey(b);

/** Các nhóm level trùng nhau trong một danh sách. Rỗng nghĩa là không trùng. */
export function findDuplicates(levels: readonly Level[]): Level[][] {
  const groups = new Map<string, Level[]>();
  for (const lv of levels) {
    const key = canonicalKey(lv);
    const bucket = groups.get(key);
    if (bucket) bucket.push(lv);
    else groups.set(key, [lv]);
  }
  return [...groups.values()].filter((g) => g.length > 1);
}
