import type { Level } from '../core/types.ts';

export type TierId = 'beginner' | 'easy' | 'medium' | 'hard' | 'expert';

export interface Tier {
  id: TierId;
  name: string;
  /** Diện tích lưới (cols × rows) lớn nhất còn thuộc cấp này. */
  maxArea: number;
  /** Khoảng kích thước, hiện ở màn chọn cấp độ. */
  sizeRange: string;
}

/**
 * Phân cấp theo diện tích lưới chứ không theo số ô active: kích thước board là
 * thứ người chơi nhìn thấy ngay, còn số ô active phụ thuộc vào việc khoét lỗ.
 * Ngưỡng chọn trùng đúng ranh giới kích thước để mỗi cấp là một khoảng gọn.
 */
export const TIERS: readonly Tier[] = [
  { id: 'beginner', name: 'Beginner', maxArea: 20, sizeRange: '3×3 – 4×5' },
  { id: 'easy', name: 'Easy', maxArea: 36, sizeRange: '3×7 – 6×6' },
  { id: 'medium', name: 'Medium', maxArea: 64, sizeRange: '6×7 – 8×8' },
  { id: 'hard', name: 'Hard', maxArea: 121, sizeRange: '8×9 – 11×11' },
  { id: 'expert', name: 'Expert', maxArea: Number.POSITIVE_INFINITY, sizeRange: '11×12 – 12×14' },
];

const LAST_TIER = TIERS[TIERS.length - 1] as Tier;

export const areaOf = (level: Pick<Level, 'cols' | 'rows'>): number => level.cols * level.rows;

export function tierOf(level: Pick<Level, 'cols' | 'rows'>): Tier {
  const area = areaOf(level);
  return TIERS.find((t) => area <= t.maxArea) ?? LAST_TIER;
}

export const getTier = (id: TierId): Tier => TIERS.find((t) => t.id === id) ?? LAST_TIER;

export interface LevelEntry {
  level: Level;
  /** Vị trí trong campaign, 0-based — dùng cho số hiệu màn và unlock. */
  index: number;
}

/** Level thuộc một cấp cụ thể, giữ nguyên thứ tự campaign. */
export function levelsForTier(levels: readonly Level[], tierId: TierId): LevelEntry[] {
  const out: LevelEntry[] = [];
  levels.forEach((level, index) => {
    if (tierOf(level).id === tierId) out.push({ level, index });
  });
  return out;
}

export interface TierSummary {
  tier: Tier;
  entries: LevelEntry[];
  done: number;
}

/** Tóm tắt từng cấp cho màn chọn cấp độ: số màn và số đã hoàn thành. Bỏ qua cấp rỗng. */
export function summarizeTiers(
  levels: readonly Level[],
  isCompleted: (levelId: string) => boolean,
): TierSummary[] {
  return TIERS.map((tier) => {
    const entries = levelsForTier(levels, tier.id);
    return { tier, entries, done: entries.filter((e) => isCompleted(e.level.id)).length };
  }).filter((s) => s.entries.length > 0);
}
