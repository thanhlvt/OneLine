import { isAdjacent, shortestPath, xOf, yOf } from '../core/grid.ts';
import type { PlayState } from '../core/types.ts';
import type { BoardLayout } from '../render/layout.ts';

export type PointerPhase = 'down' | 'drag' | 'up' | 'cancel';

export interface PointerHandlers {
  /** cell === null khi con trỏ rơi ra ngoài board. */
  onCell(cell: number | null, phase: PointerPhase): void;
}

export interface PointerTarget {
  canvas: HTMLCanvasElement;
  getLayout(): BoardLayout | null;
}

/**
 * Pointer Events + setPointerCapture cho cả chuột và cảm ứng.
 * Trả hàm detach.
 */
export function attachPointer(target: PointerTarget, handlers: PointerHandlers): () => void {
  const { canvas } = target;
  let activeId: number | null = null;
  let lastCell: number | null = null;

  const hitTest = (ev: PointerEvent): number | null => {
    const lay = target.getLayout();
    if (!lay) return null;
    const rect = canvas.getBoundingClientRect();
    return lay.cellAt(ev.clientX - rect.left, ev.clientY - rect.top);
  };

  const onDown = (ev: PointerEvent): void => {
    if (activeId !== null) return;
    activeId = ev.pointerId;
    canvas.setPointerCapture(ev.pointerId);
    lastCell = hitTest(ev);
    handlers.onCell(lastCell, 'down');
  };

  const onMove = (ev: PointerEvent): void => {
    if (activeId !== ev.pointerId) return;
    const cell = hitTest(ev);
    if (cell === lastCell) return;
    lastCell = cell;
    handlers.onCell(cell, 'drag');
  };

  const finish = (ev: PointerEvent, phase: 'up' | 'cancel'): void => {
    if (activeId !== ev.pointerId) return;
    activeId = null;
    lastCell = null;
    if (canvas.hasPointerCapture(ev.pointerId)) canvas.releasePointerCapture(ev.pointerId);
    handlers.onCell(null, phase);
  };

  const onUp = (ev: PointerEvent): void => finish(ev, 'up');
  const onCancel = (ev: PointerEvent): void => finish(ev, 'cancel');

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);

  return () => {
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onCancel);
  };
}

/**
 * Chuỗi ô cần gọi `tryMove` để đi từ head hiện tại tới `target`.
 * Engine luôn từ chối bước nhảy, nên pointer nhảy vài ô phải được nội suy ở đây.
 *
 * - target là head              -> []
 * - target nằm trên path        -> lùi từng ô về tới đó (kéo ngược = undo)
 * - target kề head              -> [target]
 * - còn lại                     -> BFS ngắn nhất qua ô chưa thăm, tối đa maxSteps
 * - không dựng được             -> [] (bỏ qua, đợi pointer move tiếp)
 */
export function interpolate(state: PlayState, target: number, maxSteps = 6): number[] {
  const { path, level } = state;
  const head = path[path.length - 1];
  if (head === undefined || target === head) return [];
  if (level.cells[target] !== 1) return [];

  const at = path.indexOf(target);
  if (at >= 0) {
    // Lùi lại dọc theo path đã vẽ.
    const out: number[] = [];
    for (let i = path.length - 2; i >= at; i -= 1) out.push(path[i] as number);
    return out;
  }

  if (isAdjacent(head, target, level.cols)) return [target];

  const visited = new Set(path);
  return shortestPath(head, target, level, visited, maxSteps) ?? [];
}

export type ArrowDirection = 'up' | 'down' | 'left' | 'right';

/** Ô kề theo hướng, hoặc null nếu ra ngoài board / rơi vào ô void. */
export function cellInDirection(state: PlayState, dir: ArrowDirection): number | null {
  const { level, path } = state;
  const head = path[path.length - 1];
  if (head === undefined) return null;
  const x = xOf(head, level.cols);
  const y = yOf(head, level.cols);
  const dx = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
  const dy = dir === 'up' ? -1 : dir === 'down' ? 1 : 0;
  const nx = x + dx;
  const ny = y + dy;
  if (nx < 0 || nx >= level.cols || ny < 0 || ny >= level.rows) return null;
  const next = ny * level.cols + nx;
  return level.cells[next] === 1 ? next : null;
}

export const ARROW_KEYS: Readonly<Record<string, ArrowDirection>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
};

export interface KeyboardHandlers {
  onDirection(dir: ArrowDirection): void;
  onUndo(): void;
  onReset(): void;
}

/** a11y: mũi tên = di chuyển, Backspace = undo, R = reset. */
export function attachKeyboard(handlers: KeyboardHandlers): () => void {
  const onKey = (ev: KeyboardEvent): void => {
    const dir = ARROW_KEYS[ev.key];
    if (dir) {
      ev.preventDefault();
      handlers.onDirection(dir);
      return;
    }
    if (ev.key === 'Backspace' || ev.key === 'z' || ev.key === 'Z') {
      ev.preventDefault();
      handlers.onUndo();
      return;
    }
    if (ev.key === 'r' || ev.key === 'R') {
      ev.preventDefault();
      handlers.onReset();
    }
  };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}
