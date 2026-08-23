import { xOf, yOf } from '../core/grid.ts';
import { THEME } from './theme.ts';

export interface Point {
  x: number;
  y: number;
}

export interface BoardLayout {
  cols: number;
  rows: number;
  /** khoảng cách tâm-tới-tâm (CSS px) */
  pitch: number;
  /** cạnh ô vuông (CSS px) */
  cell: number;
  originX: number;
  originY: number;
  centerOf(i: number): Point;
  /** Toạ độ canvas (CSS px) -> cell index, hoặc null nếu ngoài board. */
  cellAt(px: number, py: number): number | null;
}

/** Mọi giá trị tính theo CSS pixel; HiDPI xử lý ở tầng canvas. */
export function computeLayout(
  canvasW: number,
  canvasH: number,
  cols: number,
  rows: number,
): BoardLayout {
  const pad = THEME.boardPaddingPx;
  const pitch = Math.max(
    1,
    Math.min((canvasW - 2 * pad) / cols, (canvasH - 2 * pad) / rows),
  );
  const cell = pitch * (1 - THEME.ratio.gap);
  const originX = (canvasW - cols * pitch) / 2;
  const originY = (canvasH - rows * pitch) / 2;

  return {
    cols,
    rows,
    pitch,
    cell,
    originX,
    originY,
    centerOf(i: number): Point {
      return {
        x: originX + (xOf(i, cols) + 0.5) * pitch,
        y: originY + (yOf(i, cols) + 0.5) * pitch,
      };
    },
    /**
     * Hit test rộng bằng cả pitch (kể cả khe) để kéo mượt — người chơi không
     * bị "rớt" khi ngón tay đi qua khe giữa hai ô.
     */
    cellAt(px: number, py: number): number | null {
      const gx = Math.floor((px - originX) / pitch);
      const gy = Math.floor((py - originY) / pitch);
      if (gx < 0 || gx >= cols || gy < 0 || gy >= rows) return null;
      return gy * cols + gx;
    },
  };
}
