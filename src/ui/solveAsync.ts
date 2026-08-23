import { solveDetailed } from '../core/solver.ts';
import type { Level } from '../core/types.ts';
import type { SolveRequest, SolveResponse } from './solverWorker.ts';

export interface SolveOutcome {
  path: number[] | null;
  timedOut: boolean;
  reason: string | null;
  /** true nếu chạy trên main thread (worker không dùng được, ví dụ file://). */
  blocking: boolean;
}

let worker: Worker | null = null;
let workerBroken = false;
let seq = 0;

function getWorker(): Worker | null {
  if (workerBroken) return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./solverWorker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('error', () => {
      workerBroken = true;
      worker?.terminate();
      worker = null;
    });
    return worker;
  } catch {
    // Chạy từ file:// hoặc trình duyệt không hỗ trợ module worker.
    workerBroken = true;
    return null;
  }
}

/**
 * Giải level ngoài main thread khi có thể. Board lớn mà không có worker thì
 * vẫn chạy đồng bộ — caller phải chặn nút và hiện spinner trước khi gọi.
 */
export function solveAsync(level: Level, nodeLimit = 1_500_000): Promise<SolveOutcome> {
  const w = getWorker();
  if (!w) {
    return new Promise((resolve) => {
      // Nhường một frame để spinner kịp hiện trước khi block main thread.
      setTimeout(() => {
        const d = solveDetailed(level, { nodeLimit });
        resolve({ path: d.path, timedOut: d.timedOut, reason: d.reason, blocking: true });
      }, 30);
    });
  }

  seq += 1;
  const id = seq;
  return new Promise((resolve) => {
    const onMessage = (ev: MessageEvent<SolveResponse>): void => {
      if (ev.data.id !== id) return;
      w.removeEventListener('message', onMessage);
      resolve({
        path: ev.data.path,
        timedOut: ev.data.timedOut,
        reason: ev.data.reason,
        blocking: false,
      });
    };
    const onError = (): void => {
      w.removeEventListener('message', onMessage);
      const d = solveDetailed(level, { nodeLimit });
      resolve({ path: d.path, timedOut: d.timedOut, reason: d.reason, blocking: true });
    };
    w.addEventListener('message', onMessage);
    w.addEventListener('error', onError, { once: true });
    const req: SolveRequest = { id, level, nodeLimit };
    w.postMessage(req);
  });
}
