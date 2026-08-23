import { createPlayState, hintNext, remaining, reset, tryMove, undo } from '../../core/engine.ts';
import { activeCount } from '../../core/grid.ts';
import type { PlayState } from '../../core/types.ts';
import { attachKeyboard, cellInDirection, interpolate } from '../../input/pointer.ts';
import { BUILTIN_ORDER, getBuiltinLevel } from '../../levels/builtin.ts';
import type { BoardModel } from '../../render/boardRenderer.ts';
import type { AppContext, Route, Screen } from '../app.ts';
import { button, el } from '../dom.ts';

export interface PlayOptions {
  route: Extract<Route, { name: 'play' }>;
}

const HINT_MS = 2500;

export function playScreen({ route }: PlayOptions): Screen {
  let state: PlayState = createPlayState(route.level);
  let pointerDown = false;
  let hintCell: number | null = null;
  let hintTimer = 0;
  let detachKeyboard: (() => void) | null = null;
  let ctxRef: AppContext | null = null;
  let overlay: HTMLElement | null = null;
  let boardWrap: HTMLElement | null = null;
  let metaMoves: HTMLElement | null = null;
  let metaLeft: HTMLElement | null = null;
  let recorded = false;

  const draw = (): void => {
    if (!ctxRef) return;
    const model: BoardModel = {
      level: state.level,
      path: state.path,
      status: state.status,
      pointerDown,
      hintCell,
      overlayPath: null,
      ghostVoid: false,
    };
    ctxRef.board.render(model);
    if (metaMoves) metaMoves.textContent = String(state.moves);
    if (metaLeft) metaLeft.textContent = String(remaining(state));
  };

  const clearHint = (): void => {
    if (hintTimer) window.clearTimeout(hintTimer);
    hintTimer = 0;
    hintCell = null;
  };

  const apply = (next: PlayState): void => {
    if (next === state) return;
    const justWon = next.status === 'won' && state.status !== 'won';
    state = next;
    if (hintCell !== null && state.path.includes(hintCell)) clearHint();
    draw();
    if (justWon) onWin();
  };

  const move = (cell: number): void => {
    for (const step of interpolate(state, cell)) apply(tryMove(state, step));
  };

  const onWin = (): void => {
    const ctx = ctxRef;
    if (!ctx) return;
    if (route.record && !recorded) {
      recorded = true;
      ctx.repo.markCompleted(state.level.id, state.moves);
    }
    showOverlay();
  };

  const nextCampaignRoute = (): Route | null => {
    if (route.campaignIndex === null) return null;
    const nextId = BUILTIN_ORDER[route.campaignIndex + 1];
    if (!nextId) return null;
    const level = getBuiltinLevel(nextId);
    if (!level) return null;
    return {
      name: 'play',
      level,
      campaignIndex: route.campaignIndex + 1,
      record: true,
      back: route.back,
    };
  };

  const prevCampaignRoute = (): Route | null => {
    if (route.campaignIndex === null || route.campaignIndex === 0) return null;
    const prevId = BUILTIN_ORDER[route.campaignIndex - 1];
    if (!prevId) return null;
    const level = getBuiltinLevel(prevId);
    if (!level) return null;
    return {
      name: 'play',
      level,
      campaignIndex: route.campaignIndex - 1,
      record: true,
      back: route.back,
    };
  };

  function showOverlay(): void {
    const ctx = ctxRef;
    if (!ctx || !boardWrap || overlay) return;
    const next = nextCampaignRoute();
    overlay = el('div', { class: 'overlay' }, [
      el('div', { class: 'overlay__title', text: 'Level Complete' }),
      el('div', { class: 'overlay__sub', text: `${state.moves} nước đi` }),
      el('div', { class: 'row row--center' }, [
        button('Chơi lại', () => {
          hideOverlay();
          apply(reset(state));
        }),
        next ? button('Màn tiếp', () => ctx.navigate(next), 'btn btn--primary') : null,
        button('Chọn màn', () => ctx.navigate(route.back)),
      ]),
    ]);
    boardWrap.append(overlay);
  }

  function hideOverlay(): void {
    overlay?.remove();
    overlay = null;
  }

  return {
    mount(root, ctx) {
      ctxRef = ctx;
      state = createPlayState(route.level);
      recorded = false;
      if (route.record) ctx.repo.setLastPlayed(route.level.id);

      ctx.setHeader(route.level.name, true);

      metaMoves = el('strong', { text: '0' });
      metaLeft = el('strong', { text: String(activeCount(route.level) - 1) });

      const meta = el('div', { class: 'play__meta' }, [
        el('span', {}, ['Nước đi: ', metaMoves]),
        el('span', {}, ['Còn lại: ', metaLeft]),
      ]);

      boardWrap = el('div', { class: 'board-wrap' });

      const controls = el('div', { class: 'play__controls' }, [
        el('div', { class: 'row row--center' }, [
          button('↺ Hoàn tác', () => {
            hideOverlay();
            apply(undo(state));
          }),
          button('Làm lại', () => {
            hideOverlay();
            apply(reset(state));
          }),
          route.level.solution
            ? button('Gợi ý', () => {
                const cell = hintNext(state);
                if (cell === null) {
                  ctx.toast('Đường đi hiện tại đã lệch khỏi nghiệm — hãy hoàn tác vài bước.');
                  return;
                }
                clearHint();
                hintCell = cell;
                hintTimer = window.setTimeout(() => {
                  hintCell = null;
                  draw();
                }, HINT_MS);
                draw();
              })
            : null,
        ]),
        el('div', { class: 'row row--center' }, [
          prevCampaignRoute()
            ? button('‹ Màn trước', () => {
                const r = prevCampaignRoute();
                if (r) ctx.navigate(r);
              })
            : null,
          nextCampaignRoute() && ctx.repo.isCompleted(route.level.id)
            ? button('Màn sau ›', () => {
                const r = nextCampaignRoute();
                if (r) ctx.navigate(r);
              })
            : null,
        ]),
      ]);

      const view = el('div', { class: 'play' }, [meta, boardWrap, controls]);
      root.append(view);

      ctx.board.attach(boardWrap, {
        onCell(cell, phase) {
          if (phase === 'up' || phase === 'cancel') {
            pointerDown = false;
            draw();
            return;
          }
          if (phase === 'down') pointerDown = true;
          if (cell !== null) move(cell);
          else draw();
        },
      });

      detachKeyboard = attachKeyboard({
        onDirection: (dir) => {
          const cell = cellInDirection(state, dir);
          if (cell !== null) apply(tryMove(state, cell));
        },
        onUndo: () => {
          hideOverlay();
          apply(undo(state));
        },
        onReset: () => {
          hideOverlay();
          apply(reset(state));
        },
      });

      draw();
    },

    unmount() {
      clearHint();
      hideOverlay();
      detachKeyboard?.();
      detachKeyboard = null;
      ctxRef?.board.detach();
      ctxRef = null;
      boardWrap = null;
      metaMoves = null;
      metaLeft = null;
    },
  };
}
