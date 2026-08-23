import { activeCount, neighbors, xOf, yOf } from './grid.ts';
import type { Level } from './types.ts';

export interface SolveOptions {
  /** Trần số node DFS để không treo browser. */
  nodeLimit?: number;
  /** Thứ tự thử láng giềng khi bằng bậc tự do — dùng cho generator. */
  tieBreak?: (candidates: readonly number[]) => number[];
}

export type SolveFailReason =
  | 'invalid'
  | 'parity'
  | 'disconnected'
  | 'exhausted'
  | 'node-limit';

export interface SolveDetail {
  path: number[] | null;
  /** Số node DFS đã mở. */
  nodes: number;
  /** Số lần quay lui — dùng để ước lượng độ khó. */
  backtracks: number;
  timedOut: boolean;
  reason: SolveFailReason | null;
}

const DEFAULT_NODE_LIMIT = 2_000_000;

/** Màu bàn cờ của ô — grid graph là đồ thị hai phía, parity luôn đúng. */
const colorOf = (i: number, cols: number): 0 | 1 => (((xOf(i, cols) + yOf(i, cols)) % 2) as 0 | 1);

/** DFS tìm Hamiltonian path từ `start` (tới `end` nếu có). Trả path hoặc null. */
export function solve(level: Level, opts: SolveOptions = {}): number[] | null {
  return solveDetailed(level, opts).path;
}

export function hasHamiltonianPath(level: Level, opts: SolveOptions = {}): boolean {
  return solveDetailed(level, opts).path !== null;
}

export function solveDetailed(level: Level, opts: SolveOptions = {}): SolveDetail {
  const nodeLimit = opts.nodeLimit ?? DEFAULT_NODE_LIMIT;
  const { cols, cells, start, end } = level;
  const size = cells.length;
  const total = activeCount(level);

  const fail = (reason: SolveFailReason): SolveDetail => ({
    path: null,
    nodes: 0,
    backtracks: 0,
    timedOut: false,
    reason,
  });

  if (total === 0 || cells[start] !== 1) return fail('invalid');
  if (end !== null && cells[end] !== 1) return fail('invalid');
  if (total === 1) {
    return end === null || end === start
      ? { path: [start], nodes: 1, backtracks: 0, timedOut: false, reason: null }
      : fail('invalid');
  }

  const adj: number[][] = new Array<number[]>(size);
  for (let i = 0; i < size; i += 1) adj[i] = cells[i] === 1 ? neighbors(i, level) : [];

  const visited = new Uint8Array(size);
  const path: number[] = [start];
  visited[start] = 1;

  // Đếm ô chưa thăm theo màu, để kiểm parity tăng dần (rẻ và rất mạnh).
  const remByColor: [number, number] = [0, 0];
  for (let i = 0; i < size; i += 1) {
    if (cells[i] === 1 && visited[i] === 0) remByColor[colorOf(i, cols)] += 1;
  }

  // Bộ nhớ tái dùng cho flood fill (stamp thay vì cấp phát Set mỗi node).
  const stamp = new Int32Array(size);
  let stampId = 0;
  const floodStack: number[] = [];

  let nodes = 0;
  let backtracks = 0;
  let timedOut = false;

  /** Parity: sau head còn `n` ô, màu phải xen kẽ ⇒ số ô mỗi màu là cố định. */
  function parityOk(headCell: number): boolean {
    const n = remByColor[0] + remByColor[1];
    if (n === 0) return true;
    const h = colorOf(headCell, cols);
    const other = (1 - h) as 0 | 1;
    if (remByColor[other] !== Math.ceil(n / 2)) return false;
    if (remByColor[h] !== Math.floor(n / 2)) return false;
    if (end !== null && colorOf(end, cols) !== (((h + n) % 2) as 0 | 1)) return false;
    return true;
  }

  /** Connectivity + degree check trên tập ô chưa thăm. */
  function feasible(headCell: number): boolean {
    const remaining = remByColor[0] + remByColor[1];
    if (remaining === 0) return true;

    // Flood fill từ head trên ô chưa thăm.
    stampId += 1;
    let reached = 0;
    floodStack.length = 0;
    for (const nb of adj[headCell] as number[]) {
      if (visited[nb] === 0 && stamp[nb] !== stampId) {
        stamp[nb] = stampId;
        reached += 1;
        floodStack.push(nb);
      }
    }
    while (floodStack.length > 0) {
      const cur = floodStack.pop() as number;
      for (const nb of adj[cur] as number[]) {
        if (visited[nb] === 0 && stamp[nb] !== stampId) {
          stamp[nb] = stampId;
          reached += 1;
          floodStack.push(nb);
        }
      }
    }
    if (reached !== remaining) return false;
    if (end !== null && stamp[end] !== stampId) return false;

    // Degree check: ô chưa thăm có bậc < 2 chỉ được phép là điểm kết thúc.
    const allowedDeadEnds = end === null ? 1 : 0;
    let deadEnds = 0;
    for (let i = 0; i < size; i += 1) {
      if (cells[i] !== 1 || visited[i] === 1) continue;
      let deg = 0;
      for (const nb of adj[i] as number[]) {
        if (visited[nb] === 0 || nb === headCell) deg += 1;
        if (deg >= 2) break;
      }
      if (deg === 0) return false;
      if (deg === 1 && i !== end) {
        deadEnds += 1;
        if (deadEnds > allowedDeadEnds) return false;
      }
    }
    return true;
  }

  /** Bậc tự do của ô (số láng giềng chưa thăm) — dùng cho Warnsdorff. */
  function freeDegree(cell: number): number {
    let d = 0;
    for (const nb of adj[cell] as number[]) if (visited[nb] === 0) d += 1;
    return d;
  }

  function dfs(cur: number): boolean {
    nodes += 1;
    if (nodes > nodeLimit) {
      timedOut = true;
      return false;
    }
    if (path.length === total) {
      return end === null || cur === end;
    }
    if (!parityOk(cur) || !feasible(cur)) return false;

    let candidates = (adj[cur] as number[]).filter((nb) => visited[nb] === 0);
    // Chạm `end` sớm là ngõ cụt: end phải là ô cuối cùng.
    if (end !== null && path.length + 1 < total) {
      candidates = candidates.filter((nb) => nb !== end);
    }
    if (candidates.length === 0) return false;

    if (opts.tieBreak) candidates = opts.tieBreak(candidates);
    // Warnsdorff: thử ô ít lối thoát nhất trước (sort ổn định, giữ tieBreak).
    candidates = candidates
      .map((nb, order) => ({ nb, order, deg: freeDegree(nb) }))
      .sort((a, b) => a.deg - b.deg || a.order - b.order)
      .map((c) => c.nb);

    for (const nb of candidates) {
      visited[nb] = 1;
      remByColor[colorOf(nb, cols)] -= 1;
      path.push(nb);
      if (dfs(nb)) return true;
      path.pop();
      remByColor[colorOf(nb, cols)] += 1;
      visited[nb] = 0;
      backtracks += 1;
      if (timedOut) return false;
    }
    return false;
  }

  if (!parityOk(start)) return fail('parity');

  const solved = dfs(start);
  if (solved) return { path: [...path], nodes, backtracks, timedOut: false, reason: null };
  return {
    path: null,
    nodes,
    backtracks,
    timedOut,
    reason: timedOut ? 'node-limit' : 'exhausted',
  };
}
