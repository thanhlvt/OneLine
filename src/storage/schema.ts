import type { CellState, Level } from '../core/types.ts';

export const NAMESPACE = 'oneline:v1:';
export const SCHEMA_VERSION = 1;

export const KEYS = {
  levels: `${NAMESPACE}levels`,
  progress: `${NAMESPACE}progress`,
  settings: `${NAMESPACE}settings`,
} as const;

export interface LevelsBlob {
  version: number;
  levels: Level[];
}

export interface CompletionRecord {
  moves: number;
  at: number;
}

export interface Progress {
  version: number;
  completed: Record<string, CompletionRecord>;
  lastPlayed: string | null;
}

export interface Settings {
  version: number;
  sound: boolean;
  theme: 'dark';
  haptics: boolean;
}

export const defaultLevelsBlob = (): LevelsBlob => ({ version: SCHEMA_VERSION, levels: [] });
export const defaultProgress = (): Progress => ({
  version: SCHEMA_VERSION,
  completed: {},
  lastPlayed: null,
});
export const defaultSettings = (): Settings => ({
  version: SCHEMA_VERSION,
  sound: true,
  theme: 'dark',
  haptics: true,
});

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Parse an toàn một Level từ dữ liệu ngoài (localStorage / file import). */
export function parseLevel(raw: unknown): Level | null {
  if (!isRecord(raw)) return null;
  const { id, name, cols, rows, cells, start, end, source, createdAt } = raw;
  if (typeof id !== 'string' || id.length === 0) return null;
  if (typeof cols !== 'number' || typeof rows !== 'number') return null;
  if (!Number.isInteger(cols) || !Number.isInteger(rows)) return null;
  if (!Array.isArray(cells) || cells.length !== cols * rows) return null;
  if (!cells.every((c) => c === 0 || c === 1)) return null;
  if (typeof start !== 'number' || !Number.isInteger(start)) return null;
  if (end !== null && (typeof end !== 'number' || !Number.isInteger(end))) return null;

  const level: Level = {
    id,
    name: typeof name === 'string' && name.length > 0 ? name : 'Không tên',
    cols,
    rows,
    cells: cells as CellState[],
    start,
    end: end as number | null,
    source: source === 'builtin' ? 'builtin' : 'custom',
    createdAt: typeof createdAt === 'number' ? createdAt : Date.now(),
  };
  if (raw.difficulty === 'easy' || raw.difficulty === 'medium' || raw.difficulty === 'hard') {
    level.difficulty = raw.difficulty;
  }
  if (Array.isArray(raw.solution) && raw.solution.every((n) => Number.isInteger(n))) {
    level.solution = raw.solution as number[];
  }
  return level;
}

export function parseLevelsBlob(raw: unknown): LevelsBlob {
  if (!isRecord(raw) || typeof raw.version !== 'number' || !Array.isArray(raw.levels)) {
    return defaultLevelsBlob();
  }
  const levels = raw.levels.map(parseLevel).filter((l): l is Level => l !== null);
  return migrateLevels({ version: raw.version, levels });
}

export function parseProgress(raw: unknown): Progress {
  if (!isRecord(raw) || typeof raw.version !== 'number') return defaultProgress();
  const completed: Record<string, CompletionRecord> = {};
  if (isRecord(raw.completed)) {
    for (const [k, v] of Object.entries(raw.completed)) {
      if (!isRecord(v)) continue;
      const moves = typeof v.moves === 'number' ? v.moves : 0;
      const at = typeof v.at === 'number' ? v.at : 0;
      completed[k] = { moves, at };
    }
  }
  return migrateProgress({
    version: raw.version,
    completed,
    lastPlayed: typeof raw.lastPlayed === 'string' ? raw.lastPlayed : null,
  });
}

export function parseSettings(raw: unknown): Settings {
  if (!isRecord(raw) || typeof raw.version !== 'number') return defaultSettings();
  const base = defaultSettings();
  return migrateSettings({
    version: raw.version,
    sound: typeof raw.sound === 'boolean' ? raw.sound : base.sound,
    theme: 'dark',
    // v1 sớm có typo "hapticsl" — vẫn đọc được để không mất setting của user.
    haptics:
      typeof raw.haptics === 'boolean'
        ? raw.haptics
        : typeof raw.hapticsl === 'boolean'
          ? raw.hapticsl
          : base.haptics,
  });
}

/**
 * Migration chạy dạng chuỗi v1 -> v2 -> ... Hiện mới có v1, nhưng khung
 * phải sẵn: blob thiếu version không bao giờ được coi là version hiện tại.
 */
function migrateLevels(blob: LevelsBlob): LevelsBlob {
  let cur = blob;
  if (cur.version < 1) cur = { ...cur, version: 1 };
  return { ...cur, version: SCHEMA_VERSION };
}

function migrateProgress(blob: Progress): Progress {
  let cur = blob;
  if (cur.version < 1) cur = { ...cur, version: 1 };
  return { ...cur, version: SCHEMA_VERSION };
}

function migrateSettings(blob: Settings): Settings {
  let cur = blob;
  if (cur.version < 1) cur = { ...cur, version: 1 };
  return { ...cur, version: SCHEMA_VERSION };
}
