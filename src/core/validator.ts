import { activeCount, isAdjacent, isConnected, reachableFrom } from './grid.ts';
import { BOARD_LIMITS } from './types.ts';
import type { Level } from './types.ts';

export interface ValidationReport {
  ok: boolean;
  errors: string[];
}

/**
 * Kiểm tra tính hợp lệ *cấu trúc* của level. KHÔNG chạy solver —
 * editor gọi solver riêng khi user bấm Validate (xem solver.ts).
 */
export function validateLevel(level: Level): ValidationReport {
  const errors: string[] = [];
  const { cols, rows, cells } = level;

  if (!Number.isInteger(cols) || cols < BOARD_LIMITS.minCols || cols > BOARD_LIMITS.maxCols) {
    errors.push(`cols phải là số nguyên trong ${BOARD_LIMITS.minCols}..${BOARD_LIMITS.maxCols}`);
  }
  if (!Number.isInteger(rows) || rows < BOARD_LIMITS.minRows || rows > BOARD_LIMITS.maxRows) {
    errors.push(`rows phải là số nguyên trong ${BOARD_LIMITS.minRows}..${BOARD_LIMITS.maxRows}`);
  }
  if (!Array.isArray(cells)) {
    errors.push('cells phải là mảng');
    return { ok: false, errors };
  }
  if (cells.length !== cols * rows) {
    errors.push(`cells.length (${cells.length}) phải bằng cols*rows (${cols * rows})`);
    return { ok: false, errors };
  }
  if (cells.some((c) => c !== 0 && c !== 1)) {
    errors.push('cells chỉ được chứa 0 hoặc 1');
    return { ok: false, errors };
  }
  if (errors.length > 0) return { ok: false, errors };

  const active = activeCount(level);
  if (active < 2) errors.push('board phải có ít nhất 2 ô active');

  if (!Number.isInteger(level.start) || level.start < 0 || level.start >= cells.length) {
    errors.push('start nằm ngoài board');
  } else if (cells[level.start] !== 1) {
    errors.push('start phải nằm trên ô active');
  }

  if (level.end !== null) {
    if (!Number.isInteger(level.end) || level.end < 0 || level.end >= cells.length) {
      errors.push('end nằm ngoài board');
    } else if (cells[level.end] !== 1) {
      errors.push('end phải nằm trên ô active');
    } else if (level.end === level.start) {
      errors.push('end không được trùng start');
    }
  }

  if (errors.length > 0) return { ok: false, errors };

  if (!isConnected(level)) {
    errors.push('board bị chia làm nhiều mảnh');
  } else if (reachableFrom(level.start, level).size !== active) {
    // isConnected tính từ ô active đầu tiên; kiểm lại từ start cho chắc.
    errors.push('board bị chia làm nhiều mảnh');
  }

  return { ok: errors.length === 0, errors };
}

/**
 * Path có hợp lệ theo luật không (dùng khi khôi phục state từ ngoài,
 * hoặc kiểm tra `solution` của level dựng sẵn).
 */
export function validatePath(level: Level, path: readonly number[]): ValidationReport {
  const errors: string[] = [];
  if (path.length === 0) {
    errors.push('path rỗng');
    return { ok: false, errors };
  }
  if (path[0] !== level.start) errors.push('path[0] phải là start');
  if (new Set(path).size !== path.length) errors.push('path đi qua một ô nhiều lần');
  for (const c of path) {
    if (level.cells[c] !== 1) {
      errors.push(`path đi qua ô không active (${c})`);
      break;
    }
  }
  for (let i = 1; i < path.length; i += 1) {
    if (!isAdjacent(path[i - 1] as number, path[i] as number, level.cols)) {
      errors.push(`bước ${i} không phải ô kề cạnh`);
      break;
    }
  }
  if (path.length > activeCount(level)) errors.push('path dài hơn số ô active');
  return { ok: errors.length === 0, errors };
}

/** Path đầy đủ và kết thúc đúng chỗ => là nghiệm. */
export function isSolution(level: Level, path: readonly number[]): boolean {
  if (!validatePath(level, path).ok) return false;
  if (path.length !== activeCount(level)) return false;
  const last = path[path.length - 1];
  return level.end === null || last === level.end;
}
