import { activeCells, activeCount, isConnected, neighbors, xOf, yOf } from './grid.ts';
import type { GridShape } from './grid.ts';
import { mulberry32, shuffled } from './rng.ts';
import type { Rng } from './rng.ts';
import { solveDetailed } from './solver.ts';
import { withoutSolution } from './types.ts';
import type { CellState, Difficulty, Level } from './types.ts';
import { validateLevel } from './validator.ts';

export interface GenerateOptions {
  cols: number;
  rows: number;
  seed: number;
  /** Số ô muốn khoét thành void (xấp xỉ). Mặc định 0. */
  holes?: number;
  /** true = end cố định; false = kết thúc tự do. Mặc định true. */
  fixedEnd?: boolean;
  /** Cắt bớt tối đa bao nhiêu ô ở hai đầu nghiệm để phá hình chữ nhật. */
  trimEnds?: number;
  /** Số lần thử trước khi bỏ cuộc. */
  attempts?: number;
  id?: string;
  name?: string;
}

export interface GeneratedLevel {
  level: Level;
  /** Số lần quay lui solver cần khi giải lại từ đầu — đầu vào của ước lượng độ khó. */
  backtracks: number;
  turns: number;
}

const NODE_LIMIT = 400_000;

/** Số điểm xuất phát khác nhau được thử trước khi bỏ mask này. */
const MAX_START_TRIES = 8;

const colorAt = (i: number, cols: number): 0 | 1 =>
  (((xOf(i, cols) + yOf(i, cols)) % 2) as 0 | 1);

/** Ô bậc 1 chỉ có một lối ra nên buộc phải là đầu hoặc cuối path. */
const degreeOneCells = (shape: GridShape): number[] =>
  activeCells(shape).filter((i) => neighbors(i, shape).length === 1);

/**
 * Các ô đáng thử làm start, xếp theo mức khả thi. Trả null nếu mask không thể
 * có Hamiltonian path (quá 2 ô bậc 1, hoặc lệch parity quá 1 ô).
 *
 * Bốc start hoàn toàn ngẫu nhiên là sai: path chỉ có 2 đầu mút, nên mọi ô bậc 1
 * bắt buộc phải nằm ở một trong hai đầu. Board lớn nhiều lỗ gần như luôn có ô
 * bậc 1, và khi đó start ngẫu nhiên hầu như chắc chắn trượt.
 */
export function startCandidates(shape: GridShape, rng: Rng): number[] | null {
  const cells = activeCells(shape);
  if (cells.length === 0) return null;

  const order = shuffled(rng, cells);
  const forced = degreeOneCells(shape);
  if (forced.length > 2) return null;

  const forcedSet = new Set(forced);
  const preferred = order.filter((i) => forcedSet.has(i));
  // Đúng 2 ô bậc 1 => start bắt buộc là một trong hai.
  // Đúng 1 ô => ưu tiên nó, nhưng nó cũng có thể là đầu kia nên vẫn thử tiếp.
  const pool =
    forced.length === 2 ? preferred : [...preferred, ...order.filter((i) => !forcedSet.has(i))];

  let dark = 0;
  for (const i of cells) if (colorAt(i, shape.cols) === 0) dark += 1;
  const light = cells.length - dark;
  if (Math.abs(dark - light) > 1) return null;
  if (dark === light) return pool;

  // Lệch đúng 1 ô: cả hai đầu mút phải nằm ở màu đông hơn.
  const heavy: 0 | 1 = dark > light ? 0 : 1;
  const filtered = pool.filter((i) => colorAt(i, shape.cols) === heavy);
  return filtered.length > 0 ? filtered : null;
}

/** Một Hamiltonian path ngẫu nhiên trên mask cho trước, hoặc null. */
export function randomHamiltonianPath(
  shape: GridShape,
  rng: Rng,
  start?: number,
): number[] | null {
  const candidates = start !== undefined ? [start] : startCandidates(shape, rng);
  if (!candidates || candidates.length === 0) return null;

  for (const from of candidates.slice(0, MAX_START_TRIES)) {
    const probe: Level = {
      id: 'probe',
      name: 'probe',
      cols: shape.cols,
      rows: shape.rows,
      cells: [...shape.cells],
      start: from,
      end: null,
      source: 'custom',
      createdAt: 0,
    };
    const path = solveDetailed(probe, {
      nodeLimit: NODE_LIMIT,
      tieBreak: (c) => shuffled(rng, c),
    }).path;
    if (path) return path;
  }
  return null;
}

/** Khoét `holes` ô khỏi lưới đầy, giữ liên thông và giữ cân bằng parity. */
export function carveMask(cols: number, rows: number, holes: number, rng: Rng): CellState[] | null {
  const cells: CellState[] = new Array<CellState>(cols * rows).fill(1);
  const shape: GridShape = { cols, rows, cells };
  if (holes <= 0) return cells;

  // Ưu tiên khoét ở biên: hình dạng đẹp hơn, ít khi cắt board làm đôi.
  const order = shuffled(rng, activeCells(shape)).sort((a, b) => {
    const edge = (i: number) =>
      Math.min(xOf(i, cols), cols - 1 - xOf(i, cols), yOf(i, cols), rows - 1 - yOf(i, cols));
    return edge(a) - edge(b);
  });

  let removed = 0;
  for (const i of order) {
    if (removed >= holes) break;
    if (activeCount(shape) - 1 < 4) break;
    cells[i] = 0;
    // Quá 2 ô bậc 1 thì mask chắc chắn vô nghiệm — path chỉ có 2 đầu mút.
    if (!isConnected(shape) || hasIsolatedStub(shape) || degreeOneCells(shape).length > 2) {
      cells[i] = 1;
      continue;
    }
    removed += 1;
  }
  if (removed === 0) return null;
  return balanceParity(cells, cols, rows, rng);
}

/** Ô active chỉ có 0 láng giềng => board hỏng. (1 láng giềng thì vẫn hợp lệ nếu là đầu/cuối.) */
function hasIsolatedStub(shape: GridShape): boolean {
  for (const i of activeCells(shape)) {
    if (neighbors(i, shape).length === 0) return true;
  }
  return false;
}

/**
 * Hamiltonian path trên đồ thị hai phía cần |đen - trắng| <= 1.
 * Bỏ thêm vài ô ở màu đông hơn cho tới khi cân bằng.
 */
function balanceParity(cells: CellState[], cols: number, rows: number, rng: Rng): CellState[] | null {
  const shape: GridShape = { cols, rows, cells };
  const colorOf = (i: number) => (xOf(i, cols) + yOf(i, cols)) % 2;

  for (let guard = 0; guard < cols * rows; guard += 1) {
    let c0 = 0;
    let c1 = 0;
    for (const i of activeCells(shape)) {
      if (colorOf(i) === 0) c0 += 1;
      else c1 += 1;
    }
    if (Math.abs(c0 - c1) <= 1) return cells;

    const heavy = c0 > c1 ? 0 : 1;
    const candidates = shuffled(rng, activeCells(shape)).filter((i) => colorOf(i) === heavy);
    let dropped = false;
    for (const i of candidates) {
      cells[i] = 0;
      if (
        isConnected(shape) &&
        !hasIsolatedStub(shape) &&
        degreeOneCells(shape).length <= 2 &&
        activeCount(shape) >= 4
      ) {
        dropped = true;
        break;
      }
      cells[i] = 1;
    }
    if (!dropped) return null;
  }
  return null;
}

/** Số khúc cua trong nghiệm — proxy cho độ rối của level. */
export function countTurns(path: readonly number[], cols: number): number {
  let turns = 0;
  for (let i = 2; i < path.length; i += 1) {
    const a = path[i - 2] as number;
    const b = path[i - 1] as number;
    const c = path[i] as number;
    const dx1 = xOf(b, cols) - xOf(a, cols);
    const dy1 = yOf(b, cols) - yOf(a, cols);
    const dx2 = xOf(c, cols) - xOf(b, cols);
    const dy2 = yOf(c, cols) - yOf(b, cols);
    if (dx1 !== dx2 || dy1 !== dy2) turns += 1;
  }
  return turns;
}

export function estimateDifficulty(size: number, turns: number, backtracks: number): Difficulty {
  const score = size + turns * 0.8 + Math.min(backtracks, 400) * 0.25;
  if (score < 26) return 'easy';
  if (score < 58) return 'medium';
  return 'hard';
}

/**
 * Sinh level LUÔN có nghiệm: dựng nghiệm trước, board sau, rồi verify lại
 * bằng validateLevel + solve.
 */
export function generateLevel(opts: GenerateOptions): GeneratedLevel | null {
  const {
    cols,
    rows,
    seed,
    holes = 0,
    fixedEnd = true,
    trimEnds = 0,
    attempts = 60,
  } = opts;
  const rng = mulberry32(seed);

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const mask = holes > 0 ? carveMask(cols, rows, holes, rng) : (new Array<CellState>(cols * rows).fill(1) as CellState[]);
    if (!mask) continue;

    const shape: GridShape = { cols, rows, cells: mask };
    const full = randomHamiltonianPath(shape, rng);
    if (!full) continue;

    // Cắt bớt hai đầu nghiệm: phần bỏ đi luôn là tiền tố/hậu tố nên phần còn
    // lại vẫn là một path liền mạch, và mask mới đúng bằng tập ô còn lại.
    const maxTrim = Math.min(trimEnds, Math.max(0, full.length - 6));
    const cutFront = maxTrim > 0 ? Math.floor(rng() * (maxTrim + 1)) : 0;
    const cutBack = maxTrim - cutFront > 0 ? Math.floor(rng() * (maxTrim - cutFront + 1)) : 0;
    const path = full.slice(cutFront, full.length - cutBack);
    if (path.length < 4) continue;

    const cells: CellState[] = new Array<CellState>(cols * rows).fill(0);
    for (const i of path) cells[i] = 1;

    const start = path[0] as number;
    const end = fixedEnd ? (path[path.length - 1] as number) : null;

    const level: Level = {
      id: opts.id ?? `custom-${seed}-${attempt}`,
      name: opts.name ?? `${cols}×${rows}`,
      cols,
      rows,
      cells,
      start,
      end,
      source: 'builtin',
      createdAt: 0,
      solution: path,
    };

    if (!validateLevel(level).ok) continue;

    // Verify: giải lại từ đầu, không dùng solution có sẵn.
    const check = solveDetailed(withoutSolution(level), { nodeLimit: NODE_LIMIT });
    if (!check.path) continue;

    const turns = countTurns(path, cols);
    level.difficulty = estimateDifficulty(path.length, turns, check.backtracks);
    return { level, backtracks: check.backtracks, turns };
  }
  return null;
}

/** Sinh nhiều level khác seed, bỏ qua những lần thất bại. */
export function generateBatch(
  count: number,
  base: Omit<GenerateOptions, 'seed'> & { seed: number },
): GeneratedLevel[] {
  const out: GeneratedLevel[] = [];
  let seed = base.seed;
  let guard = 0;
  while (out.length < count && guard < count * 40) {
    guard += 1;
    seed += 1;
    const gen = generateLevel({ ...base, seed });
    if (gen) out.push(gen);
  }
  return out;
}
