import { BoardRenderer } from '../render/boardRenderer.ts';
import type { BoardModel } from '../render/boardRenderer.ts';
import { attachPointer } from '../input/pointer.ts';
import type { PointerHandlers } from '../input/pointer.ts';

/**
 * Một canvas duy nhất dùng chung cho màn chơi và editor: màn nào cần thì
 * mượn về container của mình, trả lại khi rời màn.
 */
export class BoardHost {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: BoardRenderer;
  private readonly home: HTMLElement;
  private observer: ResizeObserver | null = null;
  private detachPointer: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement, home: HTMLElement) {
    this.canvas = canvas;
    this.home = home;
    this.renderer = new BoardRenderer(canvas);
  }

  attach(container: HTMLElement, handlers?: PointerHandlers): void {
    this.canvas.hidden = false;
    container.append(this.canvas);
    this.renderer.resize();

    this.observer = new ResizeObserver(() => this.renderer.resize());
    this.observer.observe(container);

    if (handlers) {
      this.detachPointer = attachPointer(
        { canvas: this.canvas, getLayout: () => this.renderer.getLayout() },
        handlers,
      );
    }
  }

  detach(): void {
    this.detachPointer?.();
    this.detachPointer = null;
    this.observer?.disconnect();
    this.observer = null;
    this.renderer.destroy();
    this.canvas.hidden = true;
    this.home.append(this.canvas);
  }

  render(model: BoardModel): void {
    this.renderer.setModel(model);
  }

  resize(): void {
    this.renderer.resize();
  }
}
