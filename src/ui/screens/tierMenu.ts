import { BUILTIN_LEVELS } from '../../levels/builtin.ts';
import { summarizeTiers } from '../../levels/tiers.ts';
import type { AppContext, Screen } from '../app.ts';
import { el } from '../dom.ts';

export function tierMenuScreen(): Screen {
  return {
    mount(root, ctx: AppContext) {
      ctx.setHeader('Chọn màn', true);

      const progress = ctx.repo.getProgress();
      const summaries = summarizeTiers(
        BUILTIN_LEVELS,
        (id) => progress.completed[id] !== undefined,
      );

      const cards = summaries.map((s) =>
        el(
          'button',
          {
            class: `tier-card tier-card--${s.tier.id}`,
            onClick: () => ctx.navigate({ name: 'tierLevels', tierId: s.tier.id }),
          },
          [
            el('span', { class: 'tier-card__name', text: s.tier.name }),
            el('span', { class: 'tier-card__size', text: s.tier.sizeRange }),
            el('span', {
              class: 'tier-card__progress',
              text: `${s.done}/${s.entries.length} màn`,
            }),
          ],
        ),
      );

      const customCount = ctx.repo.listCustomLevels().length;
      const customCard = el(
        'button',
        {
          class: 'tier-card tier-card--custom',
          onClick: () => ctx.navigate({ name: 'customLevels' }),
        },
        [
          el('span', { class: 'tier-card__name', text: 'Màn tự tạo' }),
          el('span', { class: 'tier-card__progress', text: `${customCount} màn` }),
        ],
      );

      root.append(el('div', { class: 'tier-menu' }, [...cards, customCard]));
    },
    unmount() {
      /* không giữ tài nguyên gì */
    },
  };
}
