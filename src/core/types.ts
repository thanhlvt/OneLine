/** 0 = void (ô không tồn tại), 1 = active (ô chơi được) */
export type CellState = 0 | 1;

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface Level {
  /** "builtin-001" | "custom-<uuid>" */
  id: string;
  name: string;
  /** 3..12 */
  cols: number;
  /** 3..14 */
  rows: number;
  /** length = cols*rows, row-major */
  cells: CellState[];
  /** cell index, cells[start] === 1 */
  start: number;
  /** null = kết thúc tự do */
  end: number | null;
  difficulty?: Difficulty;
  source: 'builtin' | 'custom';
  createdAt: number;
  /** optional, dùng cho hint */
  solution?: number[];
}

export type PlayStatus = 'idle' | 'playing' | 'won';

export interface PlayState {
  level: Level;
  /** path[0] === level.start */
  path: number[];
  status: PlayStatus;
  moves: number;
}

/**
 * Bản sao không kèm `solution` — dùng khi cần bắt solver giải lại từ đầu
 * thay vì tin vào nghiệm đã lưu.
 */
export function withoutSolution(level: Level): Level {
  const copy: Level = { ...level };
  delete copy.solution;
  return copy;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const err = <T = never>(error: string): Result<T> => ({ ok: false, error });

/** Giới hạn kích thước board, dùng chung cho validator và editor. */
export const BOARD_LIMITS = {
  minCols: 3,
  maxCols: 12,
  minRows: 3,
  maxRows: 14,
} as const;
