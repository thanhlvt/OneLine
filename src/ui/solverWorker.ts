/// <reference lib="webworker" />
import { solveDetailed } from '../core/solver.ts';
import type { Level } from '../core/types.ts';

export interface SolveRequest {
  id: number;
  level: Level;
  nodeLimit: number;
}

export interface SolveResponse {
  id: number;
  path: number[] | null;
  timedOut: boolean;
  reason: string | null;
  nodes: number;
}

self.addEventListener('message', (ev: MessageEvent<SolveRequest>) => {
  const { id, level, nodeLimit } = ev.data;
  const detail = solveDetailed(level, { nodeLimit });
  const res: SolveResponse = {
    id,
    path: detail.path,
    timedOut: detail.timedOut,
    reason: detail.reason,
    nodes: detail.nodes,
  };
  (self as unknown as Worker).postMessage(res);
});
