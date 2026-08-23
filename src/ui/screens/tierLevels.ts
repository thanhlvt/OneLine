import { activeCount } from '../../core/grid.ts';
import { BUILTIN_LEVELS, BUILTIN_ORDER } from '../../levels/builtin.ts';
import { getTier, levelsForTier } from '../../levels/tiers.ts';
import type { LevelEntry, TierId } from '../../levels/tiers.ts';
import type { AppContext, Screen } from '../app.ts';
import { el } from '../dom.ts';

export interface TierLevelsOptions {
  tierId: TierId;
}

/** Grid các màn thuộc một cấp độ, liệt kê tuần tự theo campaign — không gom theo kích thước. */
export function tierLevelsScreen({ tierId }: TierLevelsOptions): Screen {
  return {
    mount(root, ctx: AppContext) {
      const tier = getTier(tierId);
      ctx.setHeader(tier.name, true);

      const entries = levelsForTier(BUILTIN_LEVELS, tierId);
      const grid = el('div', { class: 'levels__grid' });
      for (const entry of entries) grid.append(tile(entry, tierId, ctx));

      root.append(
        el('div', { class: 'levels' }, [
          el('p', { class: 'tier-levels__meta', text: `${tier.sizeRange} · ${entries.length} màn` }),
          grid,
        ]),
      );
    },
    unmount() {
      /* không giữ tài nguyên gì */
    },
  };
}

function tile(entry: LevelEntry, tierId: TierId, ctx: AppContext): HTMLElement {
  const { level, index } = entry;
  const completed = ctx.repo.getProgress().completed[level.id];
  const unlocked = ctx.repo.isUnlocked(level.id, BUILTIN_ORDER);
  const cls = [
    'level-tile',
    completed ? 'level-tile--done' : '',
    unlocked ? '' : 'level-tile--locked',
  ]
    .filter(Boolean)
    .join(' ');

  return el(
    'button',
    {
      class: cls,
      title: unlocked
        ? `${level.name} — ${activeCount(level)} ô`
        : `${level.name} — hoàn thành màn ${index} để mở khoá`,
      disabled: !unlocked,
      onClick: () => {
        if (!unlocked) return;
        ctx.navigate({
          name: 'play',
          level,
          campaignIndex: index,
          record: true,
          back: { name: 'tierLevels', tierId },
        });
      },
    },
    [
      el('span', { class: 'level-tile__num', text: String(index + 1) }),
      el('span', {
        class: 'level-tile__sub',
        text: completed ? `${completed.moves} nước` : unlocked ? `${activeCount(level)} ô` : '🔒',
      }),
    ],
  );
}
