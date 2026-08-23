import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeLevel } from '../../core/__tests__/helpers.ts';
import type { Level } from '../../core/types.ts';
import { Repo, newCustomId } from '../repo.ts';
import { KEYS, NAMESPACE } from '../schema.ts';
import { memoryStore } from '../safeStorage.ts';
import type { KeyValueStore } from '../safeStorage.ts';

function customLevel(id: string, name = 'Level'): Level {
  return { ...makeLevel(['###', '###', '###'], 0, 8), id, name, source: 'custom' };
}

function repoOn(store: KeyValueStore): Repo {
  return new Repo({ store, persistent: true });
}

describe('custom levels', () => {
  let repo: Repo;
  beforeEach(() => {
    repo = Repo.inMemory();
  });

  it('save rồi list trả về đúng level', () => {
    const r = repo.saveCustomLevel(customLevel('custom-a', 'Alpha'));
    expect(r.ok).toBe(true);
    const list = repo.listCustomLevels();
    expect(list).toHaveLength(1);
    expect(list[0]?.name).toBe('Alpha');
    expect(repo.getCustomLevel('custom-a')?.id).toBe('custom-a');
  });

  it('save 2 lần cùng id => upsert, không nhân đôi', () => {
    repo.saveCustomLevel(customLevel('custom-a', 'Alpha'));
    repo.saveCustomLevel(customLevel('custom-a', 'Alpha v2'));
    const list = repo.listCustomLevels();
    expect(list).toHaveLength(1);
    expect(list[0]?.name).toBe('Alpha v2');
  });

  it('từ chối level không hợp lệ', () => {
    const bad = { ...customLevel('custom-bad'), start: 99 };
    const r = repo.saveCustomLevel(bad);
    expect(r.ok).toBe(false);
    expect(repo.listCustomLevels()).toHaveLength(0);
  });

  it('delete xoá đúng level, delete id lạ trả lỗi', () => {
    repo.saveCustomLevel(customLevel('custom-a'));
    repo.saveCustomLevel(customLevel('custom-b'));
    expect(repo.deleteCustomLevel('custom-a').ok).toBe(true);
    expect(repo.listCustomLevels().map((l) => l.id)).toEqual(['custom-b']);
    expect(repo.deleteCustomLevel('custom-zzz').ok).toBe(false);
  });

  it('duplicate tạo id mới, giữ nguyên nội dung', () => {
    repo.saveCustomLevel(customLevel('custom-a', 'Alpha'));
    const dup = repo.duplicateLevel('custom-a');
    expect(dup.ok).toBe(true);
    if (!dup.ok) return;
    expect(dup.value.id).not.toBe('custom-a');
    expect(dup.value.cells).toEqual(customLevel('custom-a').cells);
    expect(repo.listCustomLevels()).toHaveLength(2);
  });
});

describe('dữ liệu hỏng', () => {
  it('blob rác => trả mặc định và backup sang key :corrupt-*', () => {
    const store = memoryStore();
    store.setItem(KEYS.levels, '{{{');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const repo = repoOn(store);
    expect(repo.listCustomLevels()).toEqual([]);

    const keys: string[] = [];
    for (let i = 0; i < store.length; i += 1) {
      const k = store.key(i);
      if (k) keys.push(k);
    }
    expect(keys.some((k) => k.startsWith(`${NAMESPACE}levels:corrupt-`))).toBe(true);
    warn.mockRestore();
  });

  it('blob thiếu field / sai kiểu => bỏ qua level hỏng, giữ level tốt', () => {
    const store = memoryStore();
    store.setItem(
      KEYS.levels,
      JSON.stringify({
        version: 1,
        levels: [{ id: 'custom-ok', cols: 3, rows: 3, cells: [1, 1, 1, 1, 1, 1, 1, 1, 1], start: 0, end: null }, { id: 42 }, null],
      }),
    );
    const repo = repoOn(store);
    const list = repo.listCustomLevels();
    expect(list).toHaveLength(1);
    expect(list[0]?.id).toBe('custom-ok');
  });

  it('progress hỏng => trả mặc định, không crash', () => {
    const store = memoryStore();
    store.setItem(KEYS.progress, '[]');
    const repo = repoOn(store);
    expect(repo.getProgress().completed).toEqual({});
  });
});

describe('lỗi ghi', () => {
  it('QuotaExceededError => Result.ok false, không throw', () => {
    const store: KeyValueStore = {
      ...memoryStore(),
      setItem() {
        const e = new Error('full');
        e.name = 'QuotaExceededError';
        throw e;
      },
    };
    const repo = repoOn(store);
    const r = repo.saveCustomLevel(customLevel('custom-a'));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('đầy');
  });
});

describe('progress', () => {
  let repo: Repo;
  beforeEach(() => {
    repo = Repo.inMemory();
  });

  it('markCompleted lưu theo id và giữ kỷ lục tốt nhất', () => {
    repo.markCompleted('builtin-001', 20);
    repo.markCompleted('builtin-001', 12);
    repo.markCompleted('builtin-001', 30);
    expect(repo.getProgress().completed['builtin-001']?.moves).toBe(12);
    expect(repo.getProgress().lastPlayed).toBe('builtin-001');
  });

  it('mở khoá tuần tự theo id, không theo index', () => {
    const order = ['builtin-001', 'builtin-002', 'builtin-003'];
    expect(repo.isUnlocked('builtin-001', order)).toBe(true);
    expect(repo.isUnlocked('builtin-002', order)).toBe(false);
    repo.markCompleted('builtin-001', 10);
    expect(repo.isUnlocked('builtin-002', order)).toBe(true);
    expect(repo.isUnlocked('builtin-003', order)).toBe(false);
  });

  it('thêm level mới vào đầu danh sách không làm mất tiến độ cũ', () => {
    repo.markCompleted('builtin-002', 10);
    const order = ['builtin-000', 'builtin-001', 'builtin-002'];
    expect(repo.isCompleted('builtin-002')).toBe(true);
    expect(repo.isUnlocked('builtin-000', order)).toBe(true);
  });
});

describe('settings', () => {
  it('patch giữ nguyên field khác', () => {
    const repo = Repo.inMemory();
    repo.saveSettings({ sound: false });
    expect(repo.getSettings().sound).toBe(false);
    expect(repo.getSettings().haptics).toBe(true);
  });

  it('đọc được key haptics viết sai chính tả của bản cũ', () => {
    const store = memoryStore();
    store.setItem(KEYS.settings, JSON.stringify({ version: 1, sound: true, theme: 'dark', hapticsl: false }));
    expect(repoOn(store).getSettings().haptics).toBe(false);
  });
});

describe('export / import', () => {
  it('export rồi import vào store rỗng => số level khớp', () => {
    const src = Repo.inMemory();
    src.saveCustomLevel(customLevel('custom-a', 'A'));
    src.saveCustomLevel(customLevel('custom-b', 'B'));
    const json = src.exportLevels();

    const dst = Repo.inMemory();
    const r = dst.importLevels(json);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toEqual({ imported: 2, skipped: 0 });
    expect(dst.listCustomLevels()).toHaveLength(2);
  });

  it('export theo ids chỉ lấy đúng level được chọn', () => {
    const src = Repo.inMemory();
    src.saveCustomLevel(customLevel('custom-a', 'A'));
    src.saveCustomLevel(customLevel('custom-b', 'B'));
    const json = src.exportLevels(['custom-b']);
    expect(JSON.parse(json).levels).toHaveLength(1);
  });

  it('import level trùng id => cấp id mới, không ghi đè', () => {
    const repo = Repo.inMemory();
    repo.saveCustomLevel(customLevel('custom-a', 'A'));
    const json = repo.exportLevels();
    const r = repo.importLevels(json);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.skipped).toBe(0);
    const list = repo.listCustomLevels();
    expect(list).toHaveLength(2);
    expect(new Set(list.map((l) => l.id)).size).toBe(2);
  });

  it('import một Level đơn lẻ (không bọc blob)', () => {
    const repo = Repo.inMemory();
    const r = repo.importLevels(JSON.stringify(customLevel('custom-solo')));
    expect(r.ok).toBe(true);
    expect(repo.listCustomLevels()).toHaveLength(1);
  });

  it('file hỏng => báo lỗi, không crash', () => {
    const repo = Repo.inMemory();
    const r = repo.importLevels('không phải json');
    expect(r.ok).toBe(false);
    expect(repo.listCustomLevels()).toHaveLength(0);
  });

  it('level vô lệ trong file => skipped, không nhận', () => {
    const repo = Repo.inMemory();
    const bad = { ...customLevel('custom-bad'), cells: [1, 1, 1, 1, 1, 1, 1, 1, 0], start: 8 };
    const r = repo.importLevels(JSON.stringify({ version: 1, levels: [bad] }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toEqual({ imported: 0, skipped: 1 });
  });
});

describe('clearAll', () => {
  it('xoá sạch level và progress', () => {
    const repo = Repo.inMemory();
    repo.saveCustomLevel(customLevel('custom-a'));
    repo.markCompleted('builtin-001', 5);
    repo.clearAll();
    expect(repo.listCustomLevels()).toEqual([]);
    expect(repo.getProgress().completed).toEqual({});
  });
});

describe('newCustomId', () => {
  it('luôn có tiền tố custom- và không trùng nhau', () => {
    const ids = new Set(Array.from({ length: 50 }, () => newCustomId()));
    expect(ids.size).toBe(50);
    for (const id of ids) expect(id.startsWith('custom-')).toBe(true);
  });
});
