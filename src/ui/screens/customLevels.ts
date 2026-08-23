import { activeCount } from '../../core/grid.ts';
import type { Level } from '../../core/types.ts';
import type { AppContext, Screen } from '../app.ts';
import { el } from '../dom.ts';

export function customLevelsScreen(): Screen {
  return {
    mount(root, ctx: AppContext) {
      ctx.setHeader('Màn tự tạo', true);

      const customs = ctx.repo.listCustomLevels();
      const body =
        customs.length === 0
          ? el('p', { class: 'empty-note', text: 'Chưa có màn nào. Vào "Tạo màn chơi" để bắt đầu.' })
          : el(
              'div',
              { class: 'levels__grid' },
              customs.map((lv) => tile(lv, ctx)),
            );

      root.append(el('div', { class: 'levels' }, [body]));
    },
    unmount() {
      /* không giữ tài nguyên gì */
    },
  };
}

function tile(level: Level, ctx: AppContext): HTMLElement {
  const completed = ctx.repo.getProgress().completed[level.id];
  return el(
    'button',
    {
      class: `level-tile${completed ? ' level-tile--done' : ''}`,
      title: `${level.name} — ${activeCount(level)} ô`,
      onClick: () =>
        ctx.navigate({
          name: 'play',
          level,
          campaignIndex: null,
          record: true,
          back: { name: 'customLevels' },
        }),
    },
    [
      el('span', { class: 'level-tile__num', text: level.name.slice(0, 2).toUpperCase() }),
      el('span', { class: 'level-tile__sub', text: `${level.cols}×${level.rows}` }),
    ],
  );
}
