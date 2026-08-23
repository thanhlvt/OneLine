import { fromAscii } from '../grid.ts';
import type { CellState, Level } from '../types.ts';

/** Dựng level từ ASCII cho test. `#` = active, `.` = void. */
export function makeLevel(
  rows: readonly string[],
  start: number,
  end: number | null = null,
  extra: Partial<Level> = {},
): Level {
  const shape = fromAscii(rows);
  return {
    id: 'test',
    name: 'test',
    cols: shape.cols,
    rows: shape.rows,
    cells: shape.cells,
    start,
    end,
    source: 'custom',
    createdAt: 0,
    ...extra,
  };
}

export function fullLevel(cols: number, rows: number, start = 0, end: number | null = null): Level {
  return {
    id: 'test-full',
    name: `full ${cols}x${rows}`,
    cols,
    rows,
    cells: new Array<CellState>(cols * rows).fill(1),
    start,
    end,
    source: 'custom',
    createdAt: 0,
  };
}
