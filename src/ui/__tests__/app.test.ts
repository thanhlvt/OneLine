// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { xOf, yOf } from '../../core/grid.ts';
import type { Level } from '../../core/types.ts';
import { BUILTIN_LEVELS } from '../../levels/builtin.ts';
import { tierOf } from '../../levels/tiers.ts';
import { Repo } from '../../storage/repo.ts';
import { startApp } from '../bootstrap.ts';
import type { AppHandle } from '../bootstrap.ts';

const SHELL = `
  <div id="app">
    <header id="app-header">
      <button id="btn-back" hidden></button>
      <h1 id="app-title"></h1>
    </header>
    <main id="screen"></main>
    <canvas id="board" hidden></canvas>
  </div>
`;

function stubCanvas(): void {
  const proto = HTMLCanvasElement.prototype as unknown as Record<string, unknown>;
  proto.getContext = () =>
    new Proxy(
      { lineWidth: 0, strokeStyle: '', fillStyle: '', lineJoin: '', lineCap: '' },
      {
        get: (t: Record<string, unknown>, k: string) => (k in t ? t[k] : () => undefined),
        set: (t: Record<string, unknown>, k: string, v: unknown) => {
          t[k] = v;
          return true;
        },
      },
    );
  proto.getBoundingClientRect = () => ({ width: 400, height: 400, left: 0, top: 0 });
}

class FakeResizeObserver {
  observe(): void {
    /* không cần theo dõi trong test */
  }
  disconnect(): void {
    /* không cần theo dõi trong test */
  }
}

/** Chuỗi phím mũi tên đi hết nghiệm của level. */
function arrowKeysFor(level: Level): string[] {
  const sol = level.solution as number[];
  const keys: string[] = [];
  for (let i = 1; i < sol.length; i += 1) {
    const a = sol[i - 1] as number;
    const b = sol[i] as number;
    const dx = xOf(b, level.cols) - xOf(a, level.cols);
    const dy = yOf(b, level.cols) - yOf(a, level.cols);
    keys.push(dx === 1 ? 'ArrowRight' : dx === -1 ? 'ArrowLeft' : dy === 1 ? 'ArrowDown' : 'ArrowUp');
  }
  return keys;
}

const press = (key: string): void => {
  window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
};

const $ = <T extends Element>(sel: string): T | null => document.querySelector<T>(sel);
const $$ = <T extends Element>(sel: string): T[] => [...document.querySelectorAll<T>(sel)];

const byText = (sel: string, text: string): HTMLElement | undefined =>
  $$<HTMLElement>(sel).find((n) => n.textContent?.includes(text));

let repo: Repo;
let app: AppHandle;

beforeEach(() => {
  document.body.innerHTML = SHELL;
  stubCanvas();
  (globalThis as unknown as Record<string, unknown>).ResizeObserver = FakeResizeObserver;
  window.confirm = () => true;
  repo = Repo.inMemory();
  app = startApp(document, repo);
});

describe('điều hướng', () => {
  it('khởi động ở menu', () => {
    expect($('#app-title')?.textContent).toBe('One Line');
    expect(byText('.btn', 'Chơi')).toBeDefined();
    expect(byText('.btn', 'Chọn màn')).toBeDefined();
    expect(byText('.btn', 'Tạo màn chơi')).toBeDefined();
  });

  it('Chọn màn hiện menu 5 cấp độ + màn tự tạo, chưa hiện level nào', () => {
    byText('.btn', 'Chọn màn')?.click();
    const names = $$<HTMLElement>('.tier-card__name').map((n) => n.textContent);
    expect(names).toEqual(['Beginner', 'Easy', 'Medium', 'Hard', 'Expert', 'Màn tự tạo']);
    expect($$('.level-tile')).toHaveLength(0);
  });

  it('click một cấp độ mới hiện grid level của cấp đó, tuần tự theo campaign', () => {
    byText('.btn', 'Chọn màn')?.click();
    byText('.tier-card', 'Beginner')?.click();
    expect($('#app-title')?.textContent).toBe('Beginner');

    const beginnerCount = BUILTIN_LEVELS.filter((l) => tierOf(l).id === 'beginner').length;
    const tiles = $$<HTMLButtonElement>('.level-tile');
    expect(tiles).toHaveLength(beginnerCount);
    expect(tiles[0]?.disabled).toBe(false);
    expect(tiles[1]?.disabled).toBe(true);
    expect(tiles[1]?.classList.contains('level-tile--locked')).toBe(true);
  });

  it('ô đã khoá vẫn hiện số hiệu màn', () => {
    byText('.btn', 'Chọn màn')?.click();
    byText('.tier-card', 'Beginner')?.click();
    const locked = $$<HTMLElement>('.level-tile--locked')[0];
    expect(locked?.querySelector('.level-tile__num')?.textContent).toBe('2');
  });

  it('grid cấp độ hiện khoảng kích thước và số màn', () => {
    const beginnerCount = BUILTIN_LEVELS.filter((l) => tierOf(l).id === 'beginner').length;
    byText('.btn', 'Chọn màn')?.click();
    byText('.tier-card', 'Beginner')?.click();
    expect($('.tier-levels__meta')?.textContent).toBe(`3×3 – 4×5 · ${beginnerCount} màn`);
  });

  it('nút back từ grid cấp độ quay về menu cấp độ, từ menu cấp độ quay về menu chính', () => {
    byText('.btn', 'Chọn màn')?.click();
    byText('.tier-card', 'Beginner')?.click();
    expect($('#app-title')?.textContent).toBe('Beginner');

    $<HTMLButtonElement>('#btn-back')?.click();
    expect($('#app-title')?.textContent).toBe('Chọn màn');

    $<HTMLButtonElement>('#btn-back')?.click();
    expect($('#app-title')?.textContent).toBe('One Line');
  });
});

describe('chơi một màn tới thắng', () => {
  it('bàn phím đi hết nghiệm => overlay Level Complete + lưu tiến độ', () => {
    const level = BUILTIN_LEVELS[0] as Level;
    byText('.btn', 'Chọn màn')?.click();
    byText('.tier-card', 'Beginner')?.click();
    $$<HTMLButtonElement>('.level-tile')[0]?.click();
    expect($('#app-title')?.textContent).toBe(level.name);
    expect($('.board-wrap')).not.toBeNull();

    for (const key of arrowKeysFor(level)) press(key);

    expect($('.overlay__title')?.textContent).toBe('Level Complete');
    expect(repo.isCompleted(level.id)).toBe(true);
    expect(repo.getProgress().completed[level.id]?.moves).toBe((level.solution as number[]).length - 1);
  });

  it('thắng xong thì level kế tiếp được mở khoá, overlay "Chọn màn" quay về đúng cấp độ', () => {
    const level = BUILTIN_LEVELS[0] as Level;
    app.navigate({
      name: 'play',
      level,
      campaignIndex: 0,
      record: true,
      back: { name: 'tierLevels', tierId: tierOf(level).id },
    });
    for (const key of arrowKeysFor(level)) press(key);

    byText('.overlay .btn', 'Chọn màn')?.click();
    expect($('#app-title')?.textContent).toBe('Beginner');
    const tiles = $$<HTMLButtonElement>('.level-tile');
    expect(tiles[0]?.classList.contains('level-tile--done')).toBe(true);
    expect(tiles[1]?.disabled).toBe(false);
  });

  it('Backspace hoàn tác, R làm lại', () => {
    const level = BUILTIN_LEVELS[0] as Level;
    app.navigate({
      name: 'play',
      level,
      campaignIndex: 0,
      record: true,
      back: { name: 'tierLevels', tierId: tierOf(level).id },
    });
    const keys = arrowKeysFor(level);
    press(keys[0] as string);
    press(keys[1] as string);
    const left = () => Number($$<HTMLElement>('.play__meta strong')[1]?.textContent);
    const afterTwo = left();
    press('Backspace');
    expect(left()).toBe(afterTwo + 1);
    press('r');
    expect(left()).toBe(afterTwo + 2);
  });
});

describe('editor', () => {
  it('tạo → lưu → quay lại → level tự tạo xuất hiện và chơi được', () => {
    byText('.btn', 'Tạo màn chơi')?.click();
    expect($('#app-title')?.textContent).toBe('Level editor');

    const nameInput = $<HTMLInputElement>('.editor__name');
    expect(nameInput).not.toBeNull();
    if (nameInput) {
      nameInput.value = 'Màn của tôi';
      nameInput.dispatchEvent(new Event('input'));
    }

    byText('.editor__tools .btn', 'Lưu')?.click();
    expect($('.editor__status')?.textContent).toContain('Đã lưu');
    expect(repo.listCustomLevels()).toHaveLength(1);
    expect(repo.listCustomLevels()[0]?.name).toBe('Màn của tôi');

    // Khởi động lại app trên cùng repo = giống reload trang.
    document.body.innerHTML = SHELL;
    app = startApp(document, repo);
    byText('.btn', 'Chọn màn')?.click();
    byText('.tier-card', 'Màn tự tạo')?.click();
    expect($('#app-title')?.textContent).toBe('Màn tự tạo');
    const customTiles = $$<HTMLButtonElement>('.level-tile');
    expect(customTiles).toHaveLength(1);

    customTiles[0]?.click();
    expect($('#app-title')?.textContent).toBe('Màn của tôi');
    expect($('.board-wrap')).not.toBeNull();
  });

  it('đổi kích thước board cập nhật lại draft', () => {
    byText('.btn', 'Tạo màn chơi')?.click();
    const inputs = $$<HTMLInputElement>('.editor__size input');
    if (inputs[0]) inputs[0].value = '7';
    if (inputs[1]) inputs[1].value = '6';
    byText('.editor__tools .btn', 'Đổi kích thước')?.click();

    byText('.editor__tools .btn', 'Lưu')?.click();
    const saved = repo.listCustomLevels()[0];
    expect(saved?.cols).toBe(7);
    expect(saved?.rows).toBe(6);
  });

  it('Validate báo có nghiệm và vẽ nghiệm đè lên board', async () => {
    byText('.btn', 'Tạo màn chơi')?.click();
    byText('.editor__tools .btn', 'Validate')?.click();
    await new Promise((r) => setTimeout(r, 120));
    expect($('.editor__status')?.textContent).toContain('Có nghiệm');
    expect($('.editor__status')?.classList.contains('editor__status--ok')).toBe(true);
  });

  it('bản nháp được giữ nguyên khi đi Chơi thử rồi quay lại', () => {
    byText('.btn', 'Tạo màn chơi')?.click();
    const nameInput = $<HTMLInputElement>('.editor__name');
    if (nameInput) {
      nameInput.value = 'Nháp giữ lại';
      nameInput.dispatchEvent(new Event('input'));
    }
    byText('.editor__tools .btn', 'Chơi thử')?.click();
    expect($('#app-title')?.textContent).toBe('Nháp giữ lại');

    $<HTMLButtonElement>('#btn-back')?.click();
    expect($('#app-title')?.textContent).toBe('Level editor');
    expect($<HTMLInputElement>('.editor__name')?.value).toBe('Nháp giữ lại');
  });

  it('chơi thử không ghi vào tiến độ', () => {
    byText('.btn', 'Tạo màn chơi')?.click();
    byText('.editor__tools .btn', 'Chơi thử')?.click();
    expect(Object.keys(repo.getProgress().completed)).toHaveLength(0);
  });
});
