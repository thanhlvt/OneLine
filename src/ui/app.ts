import type { Level } from '../core/types.ts';
import type { TierId } from '../levels/tiers.ts';
import type { Repo } from '../storage/repo.ts';
import type { BoardHost } from './boardHost.ts';

export type Route =
  | { name: 'menu' }
  /** Menu chọn 1 trong 5 cấp độ. */
  | { name: 'levels' }
  /** Grid các màn thuộc một cấp độ, liệt kê tuần tự theo campaign. */
  | { name: 'tierLevels'; tierId: TierId }
  | { name: 'customLevels' }
  | { name: 'editor' }
  | {
      name: 'play';
      level: Level;
      /** Vị trí trong campaign để có next/prev, null nếu không phải campaign. */
      campaignIndex: number | null;
      /** false với play-test trong editor: không ghi vào progress. */
      record: boolean;
      back: Route;
    };

export interface AppContext {
  repo: Repo;
  board: BoardHost;
  navigate(route: Route): void;
  setHeader(title: string, showBack: boolean): void;
  toast(message: string): void;
}

export interface Screen {
  mount(root: HTMLElement, ctx: AppContext): void;
  unmount(): void;
}
