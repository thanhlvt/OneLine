import { activeCount, neighbors } from './grid.ts';
import type { Level, PlayState } from './types.ts';

export function createPlayState(level: Level): PlayState {
  return { level, path: [level.start], status: 'playing', moves: 0 };
}

export const head = (state: PlayState): number => state.path[state.path.length - 1] as number;

/** Ô liền trước head, hoặc null nếu path chỉ có 1 ô. */
const prevOfHead = (state: PlayState): number | null =>
  state.path.length >= 2 ? (state.path[state.path.length - 2] as number) : null;

export function isSolved(level: Level, path: readonly number[]): boolean {
  if (path.length !== activeCount(level)) return false;
  const last = path[path.length - 1];
  if (last === undefined) return false;
  return level.end === null || last === level.end;
}

/**
 * Trả về state MỚI, hoặc chính `state` nếu nước đi không hợp lệ.
 * Không bao giờ cho nhảy nhiều ô — UI phải nội suy từng bước kề.
 */
export function tryMove(state: PlayState, cell: number): PlayState {
  if (state.status === 'won') return state;
  if (state.level.cells[cell] !== 1) return state;

  const cur = head(state);
  if (cell === cur) return state;

  // Đi ngược lại ô liền trước = undo
  if (cell === prevOfHead(state)) {
    return { ...state, path: state.path.slice(0, -1), status: 'playing', moves: state.moves + 1 };
  }

  if (state.path.includes(cell)) return state;
  if (!neighbors(cur, state.level).includes(cell)) return state;

  const path = [...state.path, cell];
  const status = isSolved(state.level, path) ? 'won' : 'playing';
  return { ...state, path, status, moves: state.moves + 1 };
}

export function undo(state: PlayState): PlayState {
  if (state.path.length <= 1) return state;
  return { ...state, path: state.path.slice(0, -1), status: 'playing', moves: state.moves + 1 };
}

export function reset(state: PlayState): PlayState {
  return createPlayState(state.level);
}

/** Số ô active còn lại chưa đi qua. */
export const remaining = (state: PlayState): number =>
  activeCount(state.level) - state.path.length;

/**
 * Nước đi tiếp theo gợi ý, lấy từ `level.solution` nếu path hiện tại còn khớp prefix
 * của nghiệm. Trả null nếu level không có solution hoặc người chơi đã đi lệch.
 */
export function hintNext(state: PlayState): number | null {
  const sol = state.level.solution;
  if (!sol || state.status === 'won') return null;
  if (state.path.length >= sol.length) return null;
  for (let i = 0; i < state.path.length; i += 1) {
    if (sol[i] !== state.path[i]) return null;
  }
  return sol[state.path.length] ?? null;
}
