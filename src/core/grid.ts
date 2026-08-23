import type { CellState } from './types.ts';

/** i = y * cols + x */
export const idx = (x: number, y: number, cols: number): number => y * cols + x;
export const xOf = (i: number, cols: number): number => i % cols;
export const yOf = (i: number, cols: number): number => Math.floor(i / cols);

export interface GridShape {
  cols: number;
  rows: number;
  cells: readonly CellState[];
}

export const inBounds = (i: number, g: GridShape): boolean =>
  Number.isInteger(i) && i >= 0 && i < g.cols * g.rows;

export const isActive = (i: number, g: GridShape): boolean => inBounds(i, g) && g.cells[i] === 1;

/**
 * 4 ô kề cạnh, đã lọc biên và ô void.
 * Luôn tính x/y trước rồi mới cộng trừ index — không kiểm biên bằng `i % cols`.
 */
export function neighbors(i: number, g: GridShape): number[] {
  const x = xOf(i, g.cols);
  const y = yOf(i, g.cols);
  const out: number[] = [];
  if (x > 0) out.push(i - 1);
  if (x < g.cols - 1) out.push(i + 1);
  if (y > 0) out.push(i - g.cols);
  if (y < g.rows - 1) out.push(i + g.cols);
  return out.filter((n) => g.cells[n] === 1);
}

/** Hai ô có kề cạnh nhau không (bỏ qua void). */
export function isAdjacent(a: number, b: number, cols: number): boolean {
  const ax = xOf(a, cols);
  const ay = yOf(a, cols);
  const bx = xOf(b, cols);
  const by = yOf(b, cols);
  return Math.abs(ax - bx) + Math.abs(ay - by) === 1;
}

export function activeCount(g: GridShape): number {
  let n = 0;
  for (const c of g.cells) if (c === 1) n += 1;
  return n;
}

export function activeCells(g: GridShape): number[] {
  const out: number[] = [];
  for (let i = 0; i < g.cells.length; i += 1) if (g.cells[i] === 1) out.push(i);
  return out;
}

/** BFS trên ô active, trả tập ô tới được từ `from`. */
export function reachableFrom(from: number, g: GridShape, blocked?: ReadonlySet<number>): Set<number> {
  const seen = new Set<number>();
  if (!isActive(from, g) || blocked?.has(from)) return seen;
  const queue: number[] = [from];
  seen.add(from);
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head] as number;
    for (const n of neighbors(cur, g)) {
      if (seen.has(n) || blocked?.has(n)) continue;
      seen.add(n);
      queue.push(n);
    }
  }
  return seen;
}

/** Tập ô active có liên thông không (tính từ ô active đầu tiên). */
export function isConnected(g: GridShape): boolean {
  const cells = activeCells(g);
  const first = cells[0];
  if (first === undefined) return true;
  return reachableFrom(first, g).size === cells.length;
}

/**
 * Đường đi ngắn nhất giữa hai ô active, chỉ qua ô chưa thăm (`blocked` = đã thăm).
 * Trả mảng các bước KHÔNG gồm `from`, hoặc null nếu không tới được / dài quá `maxSteps`.
 * Dùng để nội suy khi pointer nhảy nhiều ô — engine không bao giờ cho nhảy.
 */
export function shortestPath(
  from: number,
  to: number,
  g: GridShape,
  blocked: ReadonlySet<number>,
  maxSteps = 6,
): number[] | null {
  if (from === to) return [];
  if (!isActive(to, g) || blocked.has(to)) return null;

  const prev = new Map<number, number>();
  const seen = new Set<number>([from]);
  let frontier: number[] = [from];

  for (let depth = 1; depth <= maxSteps; depth += 1) {
    const next: number[] = [];
    for (const cur of frontier) {
      for (const n of neighbors(cur, g)) {
        if (seen.has(n) || blocked.has(n)) continue;
        seen.add(n);
        prev.set(n, cur);
        if (n === to) {
          const out: number[] = [];
          let node = to;
          while (node !== from) {
            out.push(node);
            node = prev.get(node) as number;
          }
          return out.reverse();
        }
        next.push(n);
      }
    }
    if (next.length === 0) return null;
    frontier = next;
  }
  return null;
}

/** `#` = active, `.` = void. Dùng cho level viết tay và test. */
export function fromAscii(rows: readonly string[]): { cols: number; rows: number; cells: CellState[] } {
  const first = rows[0] ?? '';
  const cols = first.length;
  if (cols === 0) throw new Error('fromAscii: hàng đầu rỗng');
  const cells: CellState[] = [];
  for (const line of rows) {
    if (line.length !== cols) throw new Error(`fromAscii: các hàng phải cùng độ dài (${line})`);
    for (const ch of line) cells.push(ch === '#' ? 1 : 0);
  }
  return { cols, rows: rows.length, cells };
}

/** Ngược lại của fromAscii — tiện để debug và in level trong CLI. */
export function toAscii(g: GridShape): string[] {
  const out: string[] = [];
  for (let y = 0; y < g.rows; y += 1) {
    let line = '';
    for (let x = 0; x < g.cols; x += 1) line += g.cells[idx(x, y, g.cols)] === 1 ? '#' : '.';
    out.push(line);
  }
  return out;
}
