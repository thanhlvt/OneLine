export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
  readonly length: number;
}

/** Fallback khi localStorage bị chặn (private mode / iframe). */
export function memoryStore(): KeyValueStore {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
    key: (i) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  };
}

export interface SafeStorage {
  store: KeyValueStore;
  /** false => tiến độ sẽ không được lưu, UI nên hiện banner. */
  persistent: boolean;
}

export function detectStorage(): SafeStorage {
  try {
    if (typeof localStorage === 'undefined') return { store: memoryStore(), persistent: false };
    const probe = 'oneline:v1:__probe';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return { store: localStorage, persistent: true };
  } catch {
    return { store: memoryStore(), persistent: false };
  }
}
