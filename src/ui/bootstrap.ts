import { Repo } from '../storage/repo.ts';
import type { AppContext, Route, Screen } from './app.ts';
import { BoardHost } from './boardHost.ts';
import { clear, el } from './dom.ts';
import { customLevelsScreen } from './screens/customLevels.ts';
import { editorScreen } from './screens/editor.ts';
import { menuScreen } from './screens/menu.ts';
import { playScreen } from './screens/play.ts';
import { tierLevelsScreen } from './screens/tierLevels.ts';
import { tierMenuScreen } from './screens/tierMenu.ts';

export interface AppHandle {
  ctx: AppContext;
  navigate(route: Route): void;
  currentRoute(): Route;
}

function required<T extends HTMLElement>(doc: Document, id: string): T {
  const node = doc.getElementById(id);
  if (!node) throw new Error(`Thiếu phần tử #${id} trong index.html`);
  return node as T;
}

function screenFor(route: Route): Screen {
  switch (route.name) {
    case 'menu':
      return menuScreen();
    case 'levels':
      return tierMenuScreen();
    case 'tierLevels':
      return tierLevelsScreen({ tierId: route.tierId });
    case 'customLevels':
      return customLevelsScreen();
    case 'editor':
      return editorScreen();
    case 'play':
      return playScreen({ route });
  }
}

function backRouteOf(route: Route): Route {
  switch (route.name) {
    case 'play':
      return route.back;
    case 'tierLevels':
    case 'customLevels':
      return { name: 'levels' };
    default:
      return { name: 'menu' };
  }
}

export function startApp(doc: Document = document, repo: Repo = new Repo()): AppHandle {
  const app = required(doc, 'app');
  const screenRoot = required(doc, 'screen');
  const titleEl = required(doc, 'app-title');
  const backBtn = required<HTMLButtonElement>(doc, 'btn-back');
  const canvas = required<HTMLCanvasElement>(doc, 'board');

  const board = new BoardHost(canvas, app);
  const toastEl = el('div', { class: 'banner', hidden: true });

  let current: Screen | null = null;
  let route: Route = { name: 'menu' };
  let toastTimer = 0;

  const ctx: AppContext = {
    repo,
    board,
    navigate,
    setHeader(title, showBack) {
      titleEl.textContent = title;
      backBtn.hidden = !showBack;
    },
    toast(message) {
      toastEl.textContent = message;
      toastEl.hidden = false;
      if (toastTimer) window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => {
        toastEl.hidden = true;
      }, 3000);
    },
  };

  function navigate(next: Route): void {
    current?.unmount();
    clear(screenRoot);
    toastEl.hidden = true;
    screenRoot.append(toastEl);

    route = next;
    current = screenFor(next);
    current.mount(screenRoot, ctx);
  }

  backBtn.addEventListener('click', () => navigate(backRouteOf(route)));
  navigate({ name: 'menu' });

  return { ctx, navigate, currentRoute: () => route };
}
