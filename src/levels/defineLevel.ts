import { fromAscii } from '../core/grid.ts';
import type { Difficulty, Level } from '../core/types.ts';

export interface LevelSpec {
  id: string;
  name: string;
  /** '#' = active, '.' = void */
  rows: readonly string[];
  start: number;
  end: number | null;
  difficulty: Difficulty;
  solution: readonly number[];
}

/** Dựng Level từ mô tả ASCII đọc được bằng mắt. */
export function defineLevel(spec: LevelSpec): Level {
  const shape = fromAscii(spec.rows);
  return {
    id: spec.id,
    name: spec.name,
    cols: shape.cols,
    rows: shape.rows,
    cells: shape.cells,
    start: spec.start,
    end: spec.end,
    difficulty: spec.difficulty,
    source: 'builtin',
    createdAt: 0,
    solution: [...spec.solution],
  };
}
