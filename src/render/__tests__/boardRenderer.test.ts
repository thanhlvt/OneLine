import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createPlayState, tryMove } from '../../core/engine.ts';
import { makeLevel } from '../../core/__tests__/helpers.ts';
import { BUILTIN_LEVELS } from '../../levels/builtin.ts';
import { BoardRenderer, emptyModel } from '../boardRenderer.ts';
import { THEME } from '../theme.ts';

interface Call {
  op: string;
  args: readonly unknown[];
  lineWidth: number;
  strokeStyle: string;
  fillStyle: string;
}

/** Canvas 2D giả: ghi lại mọi lệnh vẽ để kiểm tra thứ tự lớp. */
function fakeCanvas(cssW = 400, cssH = 400): {
  canvas: HTMLCanvasElement;
  calls: Call[];
} {
  const calls: Call[] = [];
  const state = { lineWidth: 0, strokeStyle: '', fillStyle: '' };
  const record =
    (op: string) =>
    (...args: unknown[]): void => {
      calls.push({ op, args, ...state });
    };

  const ctx = {
    get lineWidth() {
      return state.lineWidth;
    },
    set lineWidth(v: number) {
      state.lineWidth = v;
    },
    get strokeStyle() {
      return state.strokeStyle;
    },
    set strokeStyle(v: string) {
      state.strokeStyle = v;
    },
    get fillStyle() {
      return state.fillStyle;
    },
    set fillStyle(v: string) {
      state.fillStyle = v;
    },
    lineJoin: '',
    lineCap: '',
    setTransform: record('setTransform'),
    clearRect: record('clearRect'),
    fillRect: record('fillRect'),
    beginPath: record('beginPath'),
    closePath: record('closePath'),
    moveTo: record('moveTo'),
    lineTo: record('lineTo'),
    arcTo: record('arcTo'),
    arc: record('arc'),
    fill: record('fill'),
    stroke: record('stroke'),
    save: record('save'),
    restore: record('restore'),
  };

  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
    getBoundingClientRect: () => ({ width: cssW, height: cssH, left: 0, top: 0 }),
  };

  return { canvas: canvas as unknown as HTMLCanvasElement, calls };
}

let rafQueue: FrameRequestCallback[] = [];

beforeEach(() => {
  rafQueue = [];
  const g = globalThis as unknown as Record<string, unknown>;
  g.window = { devicePixelRatio: 2 };
  g.requestAnimationFrame = (cb: FrameRequestCallback): number => {
    rafQueue.push(cb);
    return rafQueue.length;
  };
  g.cancelAnimationFrame = (): void => undefined;
});

afterEach(() => {
  const g = globalThis as unknown as Record<string, unknown>;
  delete g.window;
  delete g.requestAnimationFrame;
  delete g.cancelAnimationFrame;
});

/** Chạy hết hàng đợi rAF (renderer vẽ qua dirty flag + rAF). */
function flush(): void {
  const queue = rafQueue;
  rafQueue = [];
  for (const cb of queue) cb(0);
}

describe('BoardRenderer — HiDPI', () => {
  it('scale canvas theo devicePixelRatio, layout vẫn tính theo CSS pixel', () => {
    const { canvas, calls } = fakeCanvas(300, 200);
    const r = new BoardRenderer(canvas);
    r.resize();
    expect(canvas.width).toBe(600);
    expect(canvas.height).toBe(400);
    expect(calls[0]?.args).toEqual([2, 0, 0, 2, 0, 0]);

    r.setModel(emptyModel(makeLevel(['###', '###', '###'], 0)));
    flush();
    const lay = r.getLayout();
    expect(lay?.pitch).toBeCloseTo((200 - 2 * THEME.boardPaddingPx) / 3);
  });
});

describe('BoardRenderer — thứ tự 5 lớp', () => {
  it('nền → ô trống → thân path → lõi sáng → start node', () => {
    const lv = makeLevel(['###', '###', '###'], 0);
    let state = createPlayState(lv);
    state = tryMove(state, 1);
    state = tryMove(state, 2);

    const { canvas, calls } = fakeCanvas();
    const r = new BoardRenderer(canvas);
    r.resize();
    r.setModel({
      level: lv,
      path: state.path,
      status: 'playing',
      pointerDown: false,
      hintCell: null,
      overlayPath: null,
      ghostVoid: false,
    });
    flush();

    const cell = r.getLayout()?.cell as number;

    // 1. nền
    const bg = calls.findIndex((c) => c.op === 'fillRect' && c.fillStyle === THEME.color.bgBoard);
    expect(bg).toBeGreaterThanOrEqual(0);

    // 2. ô trống: 6 ô chưa đi qua, mỗi ô một fill màu cellEmpty
    const empties = calls.filter((c) => c.op === 'fill' && c.fillStyle === THEME.color.cellEmpty);
    expect(empties).toHaveLength(6);

    // 3. thân path: MỘT stroke duy nhất, lineWidth đúng bằng cạnh ô
    const body = calls.filter((c) => c.op === 'stroke' && c.strokeStyle === THEME.color.pathBody);
    expect(body).toHaveLength(1);
    expect(body[0]?.lineWidth).toBeCloseTo(cell * THEME.ratio.pathWidth);

    // 4. lõi sáng: cùng polyline, mảnh hơn
    const core = calls.filter((c) => c.op === 'stroke' && c.strokeStyle === THEME.color.pathCore);
    expect(core).toHaveLength(1);
    expect(core[0]?.lineWidth).toBeCloseTo(cell * THEME.ratio.coreWidth);

    // 5. start node
    const startDot = calls.filter((c) => c.op === 'arc' && c.fillStyle === THEME.color.startDot);
    expect(startDot).toHaveLength(1);
    expect(startDot[0]?.args[2]).toBeCloseTo(cell * THEME.ratio.startRadius);

    // đúng thứ tự
    const idxOf = (pred: (c: Call) => boolean) => calls.findIndex(pred);
    expect(bg).toBeLessThan(idxOf((c) => c.op === 'fill' && c.fillStyle === THEME.color.cellEmpty));
    expect(idxOf((c) => c.op === 'stroke' && c.strokeStyle === THEME.color.pathBody)).toBeLessThan(
      idxOf((c) => c.op === 'stroke' && c.strokeStyle === THEME.color.pathCore),
    );
    expect(idxOf((c) => c.op === 'stroke' && c.strokeStyle === THEME.color.pathCore)).toBeLessThan(
      idxOf((c) => c.op === 'arc' && c.fillStyle === THEME.color.startDot),
    );
  });

  it('path một ô => vẽ roundRect thay vì stroke', () => {
    const lv = makeLevel(['###', '###', '###'], 0);
    const { canvas, calls } = fakeCanvas();
    const r = new BoardRenderer(canvas);
    r.resize();
    r.setModel(emptyModel(lv));
    flush();

    expect(calls.some((c) => c.op === 'stroke' && c.strokeStyle === THEME.color.pathBody)).toBe(false);
    expect(calls.some((c) => c.op === 'fill' && c.fillStyle === THEME.color.pathBody)).toBe(true);
  });

  it('ô void không được vẽ gì khi ghostVoid = false', () => {
    const lv = makeLevel(['###', '#.#', '###'], 0);
    const { canvas, calls } = fakeCanvas();
    const r = new BoardRenderer(canvas);
    r.resize();
    r.setModel(emptyModel(lv));
    flush();
    // 8 ô active, 1 ô đang là path => 7 ô trống được vẽ, ô void thứ 9 thì không
    expect(calls.filter((c) => c.op === 'fill' && c.fillStyle === THEME.color.cellEmpty)).toHaveLength(7);
    expect(calls.some((c) => c.op === 'stroke' && c.strokeStyle === THEME.color.editorGrid)).toBe(false);
  });

  it('ghostVoid = true (editor) vẽ khung mờ cho ô void', () => {
    const lv = makeLevel(['###', '#.#', '###'], 0);
    const { canvas, calls } = fakeCanvas();
    const r = new BoardRenderer(canvas);
    r.resize();
    r.setModel({ ...emptyModel(lv), ghostVoid: true });
    flush();
    expect(calls.filter((c) => c.op === 'stroke' && c.strokeStyle === THEME.color.editorGrid)).toHaveLength(1);
  });

  it('giữ pointer => vẽ vòng glow dưới head', () => {
    const lv = makeLevel(['###', '###', '###'], 0);
    const { canvas, calls } = fakeCanvas();
    const r = new BoardRenderer(canvas);
    r.resize();
    r.setModel({ ...emptyModel(lv), pointerDown: true });
    flush();
    expect(calls.some((c) => c.op === 'arc' && c.fillStyle === THEME.color.touchGlow)).toBe(true);
  });

  it('editor chưa đặt start => không vẽ chấm start', () => {
    const lv = { ...makeLevel(['###', '###', '###'], 0), start: -1 };
    const { canvas, calls } = fakeCanvas();
    const r = new BoardRenderer(canvas);
    r.resize();
    r.setModel({
      level: lv,
      path: [],
      status: 'idle',
      pointerDown: false,
      hintCell: null,
      overlayPath: null,
      ghostVoid: true,
    });
    flush();
    expect(calls.some((c) => c.op === 'arc' && c.fillStyle === THEME.color.startDot)).toBe(false);
  });
});

describe('BoardRenderer — không crash trên toàn bộ level dựng sẵn', () => {
  it('vẽ được mọi level ở trạng thái đầu và ở nghiệm đầy đủ', () => {
    const { canvas } = fakeCanvas(360, 640);
    const r = new BoardRenderer(canvas);
    r.resize();
    for (const level of BUILTIN_LEVELS) {
      r.setModel(emptyModel(level));
      flush();
      r.setModel({
        level,
        path: level.solution as number[],
        status: 'won',
        pointerDown: true,
        hintCell: level.start,
        overlayPath: level.solution as number[],
        ghostVoid: true,
      });
      flush();
    }
    expect(r.getLayout()).not.toBeNull();
  });
});
