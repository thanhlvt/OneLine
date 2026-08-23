import type { Level, PlayStatus } from '../core/types.ts';
import { computeLayout } from './layout.ts';
import type { BoardLayout } from './layout.ts';
import { THEME } from './theme.ts';

export interface BoardModel {
  level: Level;
  path: readonly number[];
  status: PlayStatus;
  /** Đang giữ pointer -> vẽ vòng glow dưới ngón tay. */
  pointerDown: boolean;
  /** Ô gợi ý (hint), vẽ chấm mờ. */
  hintCell: number | null;
  /** Nghiệm vẽ đè mờ — dùng ở editor sau khi Validate. */
  overlayPath: readonly number[] | null;
  /** Editor: vẽ ô void thành khung mờ để còn bấm được. */
  ghostVoid: boolean;
}

export function emptyModel(level: Level): BoardModel {
  return {
    level,
    path: [level.start],
    status: 'idle',
    pointerDown: false,
    hintCell: null,
    overlayPath: null,
    ghostVoid: false,
  };
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/**
 * Vẽ board lên một canvas. Chỉ ĐỌC model, không bao giờ mutate.
 * Không vẽ mỗi frame vô điều kiện: dirty flag + rAF, rAF liên tục chỉ khi có animation.
 */
export class BoardRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private model: BoardModel | null = null;
  private layout: BoardLayout | null = null;
  private dirty = false;
  private rafId = 0;
  private winStartedAt = 0;
  private lastStatus: PlayStatus = 'idle';
  private cssW = 0;
  private cssH = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context không khả dụng');
    this.ctx = ctx;
  }

  getLayout(): BoardLayout | null {
    return this.layout;
  }

  setModel(model: BoardModel): void {
    if (model.status === 'won' && this.lastStatus !== 'won') {
      this.winStartedAt = performance.now();
    }
    if (model.status !== 'won') this.winStartedAt = 0;
    this.lastStatus = model.status;
    this.model = model;
    this.requestDraw();
  }

  /** Đồng bộ kích thước canvas với box CSS + devicePixelRatio. */
  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width));
    const cssH = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = Math.round(cssW * dpr);
    const h = Math.round(cssH * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.cssW = cssW;
    this.cssH = cssH;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.layout = null;
    this.requestDraw();
  }

  requestDraw(): void {
    if (this.dirty) return;
    this.dirty = true;
    this.rafId = requestAnimationFrame(() => {
      this.dirty = false;
      this.draw();
    });
  }

  destroy(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    this.dirty = false;
    this.model = null;
  }

  private ensureLayout(level: Level): BoardLayout {
    if (!this.layout || this.layout.cols !== level.cols || this.layout.rows !== level.rows) {
      this.layout = computeLayout(this.cssW, this.cssH, level.cols, level.rows);
    }
    return this.layout;
  }

  private draw(): void {
    const model = this.model;
    if (!model || this.cssW === 0) return;
    const { ctx } = this;
    const lay = this.ensureLayout(model.level);
    const { cell } = lay;
    const radius = cell * THEME.ratio.cellRadius;

    ctx.clearRect(0, 0, this.cssW, this.cssH);

    // 1. Nền vùng board
    ctx.fillStyle = THEME.color.bgBoard;
    ctx.fillRect(0, 0, this.cssW, this.cssH);

    const inPath = new Set(model.path);

    // 2. Ô trống (active, chưa đi qua). Ô void không vẽ gì — trừ khi ở editor.
    for (let i = 0; i < model.level.cells.length; i += 1) {
      const active = model.level.cells[i] === 1;
      if (active && inPath.has(i)) continue;
      const c = lay.centerOf(i);
      if (active) {
        ctx.fillStyle = THEME.color.cellEmpty;
        roundRectPath(ctx, c.x - cell / 2, c.y - cell / 2, cell, cell, radius);
        ctx.fill();
      } else if (model.ghostVoid) {
        ctx.strokeStyle = THEME.color.editorGrid;
        ctx.lineWidth = 1;
        roundRectPath(ctx, c.x - cell / 2, c.y - cell / 2, cell, cell, radius);
        ctx.stroke();
      }
    }

    // 2b. Nghiệm vẽ đè mờ (editor)
    if (model.overlayPath && model.overlayPath.length > 1) {
      ctx.save();
      ctx.strokeStyle = THEME.color.solutionOverlay;
      ctx.lineWidth = cell * 0.4;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      this.tracePolyline(lay, model.overlayPath);
      ctx.stroke();
      ctx.restore();
    }

    // 3–4. Thân path + lõi sáng: một polyline duy nhất, không ghép từng ô.
    if (model.path.length === 1) {
      const c = lay.centerOf(model.path[0] as number);
      ctx.fillStyle = THEME.color.pathBody;
      roundRectPath(ctx, c.x - cell / 2, c.y - cell / 2, cell, cell, radius);
      ctx.fill();
    } else if (model.path.length > 1) {
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      ctx.strokeStyle = THEME.color.pathBody;
      ctx.lineWidth = cell * THEME.ratio.pathWidth;
      this.tracePolyline(lay, model.path);
      ctx.stroke();

      ctx.strokeStyle = THEME.color.pathCore;
      ctx.lineWidth = cell * this.coreRatio();
      this.tracePolyline(lay, model.path);
      ctx.stroke();
    }

    // 5. Start node, end marker, hint, head glow
    // (editor có thể chưa đặt start — khi đó không vẽ chấm nào cả)
    if (model.level.cells[model.level.start] === 1) {
      const startC = lay.centerOf(model.level.start);
      ctx.fillStyle = THEME.color.startDot;
      ctx.beginPath();
      ctx.arc(startC.x, startC.y, cell * THEME.ratio.startRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    if (model.level.end !== null && model.level.cells[model.level.end] === 1) {
      const endC = lay.centerOf(model.level.end);
      ctx.strokeStyle = THEME.color.editorEnd;
      ctx.lineWidth = Math.max(2, cell * 0.08);
      ctx.beginPath();
      ctx.arc(endC.x, endC.y, cell * THEME.ratio.endRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (model.hintCell !== null && !inPath.has(model.hintCell)) {
      const h = lay.centerOf(model.hintCell);
      ctx.fillStyle = THEME.color.hint;
      ctx.beginPath();
      ctx.arc(h.x, h.y, cell * THEME.ratio.hintRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    if (model.pointerDown && model.path.length > 0) {
      const h = lay.centerOf(model.path[model.path.length - 1] as number);
      ctx.fillStyle = THEME.color.touchGlow;
      ctx.beginPath();
      ctx.arc(h.x, h.y, cell * THEME.ratio.touchRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Chỉ chạy rAF liên tục khi đang có animation.
    if (this.isPulsing()) this.requestDraw();
  }

  private tracePolyline(lay: BoardLayout, path: readonly number[]): void {
    const { ctx } = this;
    ctx.beginPath();
    const first = lay.centerOf(path[0] as number);
    ctx.moveTo(first.x, first.y);
    for (let i = 1; i < path.length; i += 1) {
      const p = lay.centerOf(path[i] as number);
      ctx.lineTo(p.x, p.y);
    }
  }

  private isPulsing(): boolean {
    return this.winStartedAt > 0 && performance.now() - this.winStartedAt < THEME.winPulseMs;
  }

  /** Lõi sáng pulse 0.30 ↔ 0.38 trong ~800ms sau khi thắng. */
  private coreRatio(): number {
    if (!this.isPulsing()) return THEME.ratio.coreWidth;
    const t = (performance.now() - this.winStartedAt) / THEME.winPulseMs;
    const k = Math.sin(t * Math.PI * 3) * 0.5 + 0.5;
    return THEME.ratio.coreWidth + (THEME.ratio.coreWidthPulse - THEME.ratio.coreWidth) * k;
  }
}
