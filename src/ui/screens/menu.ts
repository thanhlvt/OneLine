import { BUILTIN_LEVELS, BUILTIN_ORDER, getBuiltinLevel } from '../../levels/builtin.ts';
import { tierOf } from '../../levels/tiers.ts';
import type { AppContext, Screen } from '../app.ts';
import { button, el } from '../dom.ts';

export function menuScreen(): Screen {
  return {
    mount(root, ctx: AppContext) {
      ctx.setHeader('One Line', false);

      const progress = ctx.repo.getProgress();
      const done = BUILTIN_ORDER.filter((id) => progress.completed[id] !== undefined).length;

      // Level tiếp theo chưa hoàn thành, hoặc level cuối nếu đã xong hết.
      const nextId = BUILTIN_ORDER.find((id) => progress.completed[id] === undefined);
      const nextIndex = nextId ? BUILTIN_ORDER.indexOf(nextId) : BUILTIN_LEVELS.length - 1;
      const nextLevel = getBuiltinLevel(BUILTIN_ORDER[nextIndex] as string);

      const box = el('div', { class: 'menu' }, [
        !ctx.repo.persistent
          ? el('div', {
              class: 'banner',
              text: 'Trình duyệt đang chặn localStorage — tiến độ sẽ không được lưu.',
            })
          : null,
        button(
          done === 0 ? 'Chơi' : 'Chơi tiếp',
          () => {
            if (!nextLevel) return;
            ctx.navigate({
              name: 'play',
              level: nextLevel,
              campaignIndex: nextIndex,
              record: true,
              back: { name: 'tierLevels', tierId: tierOf(nextLevel).id },
            });
          },
          'btn btn--primary',
        ),
        button('Chọn màn', () => ctx.navigate({ name: 'levels' })),
        button('Tạo màn chơi', () => ctx.navigate({ name: 'editor' })),
        el('p', {
          class: 'menu__hint',
          text: `Đã hoàn thành ${done}/${BUILTIN_LEVELS.length} màn. Kéo một nét đi qua tất cả các ô, mỗi ô đúng một lần.`,
        }),
      ]);

      root.append(box);
    },
    unmount() {
      /* không giữ tài nguyên gì */
    },
  };
}
