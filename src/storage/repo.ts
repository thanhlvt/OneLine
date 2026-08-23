import { err, ok } from '../core/types.ts';
import type { Level, Result } from '../core/types.ts';
import { validateLevel } from '../core/validator.ts';
import { detectStorage, memoryStore } from './safeStorage.ts';
import type { KeyValueStore, SafeStorage } from './safeStorage.ts';
import {
  KEYS,
  NAMESPACE,
  SCHEMA_VERSION,
  defaultLevelsBlob,
  defaultProgress,
  defaultSettings,
  parseLevel,
  parseLevelsBlob,
  parseProgress,
  parseSettings,
} from './schema.ts';
import type { LevelsBlob, Progress, Settings } from './schema.ts';

export interface ExportBlob {
  version: number;
  levels: Level[];
}

/**
 * Toàn bộ truy cập localStorage đi qua đây. Không bao giờ throw ra ngoài:
 * dữ liệu hỏng => backup rồi trả mặc định; ghi lỗi => Result.ok === false.
 */
export class Repo {
  private readonly store: KeyValueStore;
  readonly persistent: boolean;

  constructor(safe: SafeStorage = detectStorage()) {
    this.store = safe.store;
    this.persistent = safe.persistent;
  }

  static inMemory(): Repo {
    return new Repo({ store: memoryStore(), persistent: false });
  }

  // ---------- low level ----------

  private readJson(key: string): unknown {
    let raw: string | null = null;
    try {
      raw = this.store.getItem(key);
    } catch {
      return null;
    }
    if (raw === null) return null;
    try {
      return JSON.parse(raw);
    } catch {
      this.backupCorrupt(key, raw);
      return null;
    }
  }

  private backupCorrupt(key: string, raw: string): void {
    const name = key.startsWith(NAMESPACE) ? key.slice(NAMESPACE.length) : key;
    try {
      this.store.setItem(`${NAMESPACE}${name}:corrupt-${Date.now()}`, raw);
    } catch {
      // Không cứu được thì thôi, quan trọng là không làm sập game.
    }
    console.warn(`[oneline] blob hỏng ở "${key}", đã backup và dùng giá trị mặc định`);
  }

  private writeJson(key: string, value: unknown): Result<void> {
    try {
      this.store.setItem(key, JSON.stringify(value));
      return ok(undefined);
    } catch (e) {
      const name = e instanceof Error ? e.name : '';
      if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') {
        return err('Bộ nhớ trình duyệt đã đầy. Hãy Export level ra file rồi xoá bớt level cũ.');
      }
      return err('Không ghi được vào bộ nhớ trình duyệt.');
    }
  }

  // ---------- custom levels ----------

  private readLevelsBlob(): LevelsBlob {
    const raw = this.readJson(KEYS.levels);
    if (raw === null) return defaultLevelsBlob();
    return parseLevelsBlob(raw);
  }

  listCustomLevels(): Level[] {
    return this.readLevelsBlob().levels;
  }

  getCustomLevel(id: string): Level | null {
    return this.listCustomLevels().find((l) => l.id === id) ?? null;
  }

  /** Upsert theo id. Level phải pass validateLevel. */
  saveCustomLevel(level: Level): Result<Level> {
    const report = validateLevel(level);
    if (!report.ok) return err(report.errors.join('; '));

    const blob = this.readLevelsBlob();
    const stored: Level = { ...level, source: 'custom' };
    const at = blob.levels.findIndex((l) => l.id === stored.id);
    if (at >= 0) blob.levels[at] = stored;
    else blob.levels.push(stored);

    const w = this.writeJson(KEYS.levels, blob);
    return w.ok ? ok(stored) : err(w.error);
  }

  deleteCustomLevel(id: string): Result<void> {
    const blob = this.readLevelsBlob();
    const next = blob.levels.filter((l) => l.id !== id);
    if (next.length === blob.levels.length) return err('Không tìm thấy level.');
    return this.writeJson(KEYS.levels, { ...blob, levels: next });
  }

  duplicateLevel(id: string): Result<Level> {
    const src = this.getCustomLevel(id);
    if (!src) return err('Không tìm thấy level.');
    const copy: Level = {
      ...src,
      id: newCustomId(),
      name: `${src.name} (bản sao)`,
      source: 'custom',
      createdAt: Date.now(),
    };
    return this.saveCustomLevel(copy);
  }

  // ---------- progress ----------

  getProgress(): Progress {
    const raw = this.readJson(KEYS.progress);
    if (raw === null) return defaultProgress();
    return parseProgress(raw);
  }

  markCompleted(levelId: string, moves: number): void {
    const p = this.getProgress();
    const prev = p.completed[levelId];
    // Giữ lại kỷ lục tốt nhất.
    if (!prev || moves < prev.moves) p.completed[levelId] = { moves, at: Date.now() };
    p.lastPlayed = levelId;
    this.writeJson(KEYS.progress, p);
  }

  setLastPlayed(levelId: string): void {
    const p = this.getProgress();
    p.lastPlayed = levelId;
    this.writeJson(KEYS.progress, p);
  }

  isCompleted(levelId: string): boolean {
    return this.getProgress().completed[levelId] !== undefined;
  }

  /** Mở khoá tuần tự: level đầu luôn mở, level n mở khi level n-1 đã xong. */
  isUnlocked(levelId: string, builtinOrder: readonly string[]): boolean {
    const at = builtinOrder.indexOf(levelId);
    if (at <= 0) return true;
    const progress = this.getProgress();
    const prev = builtinOrder[at - 1];
    return prev !== undefined && progress.completed[prev] !== undefined;
  }

  // ---------- settings ----------

  getSettings(): Settings {
    const raw = this.readJson(KEYS.settings);
    if (raw === null) return defaultSettings();
    return parseSettings(raw);
  }

  saveSettings(patch: Partial<Settings>): void {
    const next: Settings = { ...this.getSettings(), ...patch, version: SCHEMA_VERSION, theme: 'dark' };
    this.writeJson(KEYS.settings, next);
  }

  // ---------- export / import ----------

  exportLevels(ids?: readonly string[]): string {
    const all = this.listCustomLevels();
    const levels = ids ? all.filter((l) => ids.includes(l.id)) : all;
    const blob: ExportBlob = { version: SCHEMA_VERSION, levels };
    return JSON.stringify(blob, null, 2);
  }

  /**
   * Nhận cả `{ version, levels: [...] }` lẫn một Level đơn lẻ.
   * Level trùng id => cấp id mới, KHÔNG ghi đè.
   */
  importLevels(json: string): Result<{ imported: number; skipped: number }> {
    let raw: unknown;
    try {
      raw = JSON.parse(json);
    } catch {
      return err('File không phải JSON hợp lệ.');
    }

    const candidates: unknown[] = Array.isArray(raw)
      ? raw
      : typeof raw === 'object' && raw !== null && Array.isArray((raw as ExportBlob).levels)
        ? (raw as ExportBlob).levels
        : [raw];

    const blob = this.readLevelsBlob();
    const existing = new Set(blob.levels.map((l) => l.id));
    let imported = 0;
    let skipped = 0;

    for (const c of candidates) {
      const parsed = parseLevel(c);
      if (!parsed || !validateLevel(parsed).ok) {
        skipped += 1;
        continue;
      }
      const level: Level = { ...parsed, source: 'custom' };
      // Trùng id, hoặc id của builtin, đều được cấp id custom mới.
      if (existing.has(level.id) || !level.id.startsWith('custom-')) {
        level.id = newCustomId();
      }
      existing.add(level.id);
      blob.levels.push(level);
      imported += 1;
    }

    if (imported === 0 && skipped === 0) return err('File không chứa level nào.');
    const w = this.writeJson(KEYS.levels, blob);
    if (!w.ok) return err(w.error);
    return ok({ imported, skipped });
  }

  clearAll(): void {
    for (const key of Object.values(KEYS)) {
      try {
        this.store.removeItem(key);
      } catch {
        // bỏ qua
      }
    }
  }
}

let idCounter = 0;

/** uuid nếu có, không thì fallback deterministic-ish cho môi trường cũ. */
export function newCustomId(): string {
  const c = typeof crypto !== 'undefined' ? crypto : undefined;
  if (c && typeof c.randomUUID === 'function') return `custom-${c.randomUUID()}`;
  idCounter += 1;
  return `custom-${Date.now().toString(36)}-${idCounter}`;
}
