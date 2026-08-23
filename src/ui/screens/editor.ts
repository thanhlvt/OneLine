import { activeCount } from '../../core/grid.ts';
import type { CellState, Level } from '../../core/types.ts';
import { validateLevel } from '../../core/validator.ts';
import {
  clampCols,
  clampRows,
  clearAll,
  createDraft,
  draftFromLevel,
  fillAll,
  resizeDraft,
  setCell,
  setStart,
  toLevel,
  toggleEnd,
} from '../../levels/draft.ts';
import type { Draft } from '../../levels/draft.ts';
import type { BoardModel } from '../../render/boardRenderer.ts';
import { newCustomId } from '../../storage/repo.ts';
import type { AppContext, Screen } from '../app.ts';
import { button, clear, downloadText, el, pickTextFile } from '../dom.ts';
import { solveAsync } from '../solveAsync.ts';

type Tool = 'paint' | 'start' | 'end';

/** Board lớn hơn ngưỡng này thì bắt buộc phải chạy solver bất đồng bộ. */
const BIG_BOARD = 7 * 7;

/**
 * Giữ nguyên bản nháp khi rời editor (ví dụ đi Play test rồi quay lại).
 * Chỉ sống trong phiên, không lưu xuống localStorage.
 */
let persistedDraft: Draft | null = null;

export function editorScreen(): Screen {
  let draft: Draft = persistedDraft ?? createDraft();
  let tool: Tool = 'paint';
  let paintValue: CellState = 1;
  let painting = false;
  let solutionOverlay: number[] | null = null;
  let validating = false;

  let ctxRef: AppContext | null = null;
  let boardWrap: HTMLElement | null = null;
  let statusEl: HTMLElement | null = null;
  let nameInput: HTMLInputElement | null = null;
  let colsInput: HTMLInputElement | null = null;
  let rowsInput: HTMLInputElement | null = null;
  let savedList: HTMLElement | null = null;
  let toolButtons: Partial<Record<Tool, HTMLButtonElement>> = {};
  let validateBtn: HTMLButtonElement | null = null;

  const draw = (): void => {
    if (!ctxRef) return;
    // Board tạm để renderer vẽ được cả khi start chưa đặt.
    const shown: Level = {
      id: draft.id ?? 'draft',
      name: draft.name,
      cols: draft.cols,
      rows: draft.rows,
      cells: draft.cells,
      start: draft.start ?? -1,
      end: draft.end,
      source: 'custom',
      createdAt: 0,
    };
    const model: BoardModel = {
      level: shown,
      path: draft.start === null ? [] : [draft.start],
      status: 'idle',
      pointerDown: false,
      hintCell: null,
      overlayPath: solutionOverlay,
      ghostVoid: true,
    };
    ctxRef.board.render(model);
  };

  const setStatus = (text: string, kind: 'ok' | 'bad' | 'info' = 'info'): void => {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.className =
      kind === 'ok' ? 'editor__status editor__status--ok'
      : kind === 'bad' ? 'editor__status editor__status--bad'
      : 'editor__status';
  };

  const update = (next: Draft): void => {
    if (next === draft) return;
    draft = next;
    solutionOverlay = null;
    draw();
  };

  const selectTool = (t: Tool): void => {
    tool = t;
    for (const [key, btn] of Object.entries(toolButtons)) {
      if (btn) btn.className = key === t ? 'btn btn--on' : 'btn';
    }
  };

  const onCellEvent = (cell: number | null, phase: 'down' | 'drag' | 'up' | 'cancel'): void => {
    if (phase === 'up' || phase === 'cancel') {
      painting = false;
      return;
    }
    if (cell === null) return;

    if (tool === 'start') {
      if (phase === 'down') update(setStart(draft, cell));
      return;
    }
    if (tool === 'end') {
      if (phase === 'down') update(toggleEnd(draft, cell));
      return;
    }

    // Paint: chiều bật/tắt quyết định bởi ô đầu tiên chạm vào.
    if (phase === 'down') {
      paintValue = draft.cells[cell] === 1 ? 0 : 1;
      painting = true;
    }
    if (!painting) return;
    update(setCell(draft, cell, paintValue));
  };

  const currentLevel = (id?: string): Level | null =>
    toLevel(draft, id ?? draft.id ?? newCustomId(), Date.now());

  async function runValidate(): Promise<boolean> {
    const level = currentLevel();
    if (!level) {
      setStatus('❌ Chưa đặt điểm bắt đầu.', 'bad');
      return false;
    }
    const report = validateLevel(level);
    if (!report.ok) {
      setStatus(`❌ ${report.errors.join(' · ')}`, 'bad');
      return false;
    }

    validating = true;
    if (validateBtn) validateBtn.disabled = true;
    const big = activeCount(level) > BIG_BOARD;
    setStatus(big ? '⏳ Đang giải… board lớn, chờ một chút.' : '⏳ Đang giải…');

    try {
      const outcome = await solveAsync(level);
      if (outcome.path) {
        solutionOverlay = outcome.path;
        draw();
        setStatus(`✅ Có nghiệm (${outcome.path.length} ô). Nghiệm được vẽ mờ trên board.`, 'ok');
        return true;
      }
      if (outcome.timedOut) {
        setStatus('⏱ Quá phức tạp — solver vượt giới hạn. Thử giảm kích thước board.', 'bad');
        return false;
      }
      setStatus(`❌ Vô nghiệm (${explain(outcome.reason)}).`, 'bad');
      return false;
    } finally {
      validating = false;
      if (validateBtn) validateBtn.disabled = false;
    }
  }

  function explain(reason: string | null): string {
    switch (reason) {
      case 'parity':
        return 'lệch parity: số ô hai màu bàn cờ không khớp';
      case 'disconnected':
        return 'board bị chia mảnh';
      case 'invalid':
        return 'start/end không hợp lệ';
      default:
        return 'DFS vét cạn không tìm ra đường đi';
    }
  }

  function refreshSavedList(): void {
    const ctx = ctxRef;
    if (!savedList || !ctx) return;
    clear(savedList);
    const levels = ctx.repo.listCustomLevels();
    if (levels.length === 0) {
      savedList.append(el('p', { class: 'empty-note', text: 'Chưa lưu màn nào.' }));
      return;
    }
    for (const lv of levels) {
      savedList.append(
        el('div', { class: 'saved-row' }, [
          el('span', { class: 'saved-row__name', text: `${lv.name} · ${lv.cols}×${lv.rows}` }),
          button('Mở', () => {
            update(draftFromLevel(lv));
            syncInputs();
            setStatus(`Đã mở "${lv.name}".`);
          }),
          button('Nhân bản', () => {
            const r = ctx.repo.duplicateLevel(lv.id);
            setStatus(r.ok ? 'Đã nhân bản.' : `❌ ${r.error}`, r.ok ? 'ok' : 'bad');
            refreshSavedList();
          }),
          button('Xuất', () => downloadText(`${safeName(lv.name)}.oneline.json`, ctx.repo.exportLevels([lv.id]))),
          button(
            'Xoá',
            () => {
              if (!window.confirm(`Xoá "${lv.name}"?`)) return;
              const r = ctx.repo.deleteCustomLevel(lv.id);
              if (r.ok && draft.id === lv.id) draft = { ...draft, id: null };
              setStatus(r.ok ? 'Đã xoá.' : `❌ ${r.error}`, r.ok ? 'ok' : 'bad');
              refreshSavedList();
            },
            'btn btn--danger',
          ),
        ]),
      );
    }
  }

  function syncInputs(): void {
    if (nameInput) nameInput.value = draft.name;
    if (colsInput) colsInput.value = String(draft.cols);
    if (rowsInput) rowsInput.value = String(draft.rows);
  }

  function applyResize(): void {
    if (!colsInput || !rowsInput) return;
    const { draft: next, warnings } = resizeDraft(
      draft,
      clampCols(Number(colsInput.value)),
      clampRows(Number(rowsInput.value)),
    );
    update(next);
    syncInputs();
    if (warnings.length > 0) setStatus(`⚠ ${warnings.join(' ')}`, 'bad');
  }

  async function doSave(): Promise<void> {
    const ctx = ctxRef;
    if (!ctx) return;
    if (nameInput) draft = { ...draft, name: nameInput.value };

    const level = currentLevel(draft.id ?? newCustomId());
    if (!level) {
      setStatus('❌ Chưa đặt điểm bắt đầu.', 'bad');
      return;
    }
    const report = validateLevel(level);
    if (!report.ok) {
      setStatus(`❌ ${report.errors.join(' · ')}`, 'bad');
      return;
    }
    if (
      solutionOverlay === null &&
      !window.confirm('Chưa verify là màn này có nghiệm. Vẫn lưu?')
    ) {
      return;
    }

    const saved = ctx.repo.saveCustomLevel(level);
    if (!saved.ok) {
      setStatus(`❌ ${saved.error}`, 'bad');
      return;
    }
    draft = { ...draft, id: saved.value.id };
    setStatus(`✅ Đã lưu "${saved.value.name}".`, 'ok');
    refreshSavedList();
  }

  return {
    mount(root, ctx) {
      ctxRef = ctx;
      ctx.setHeader('Level editor', true);
      toolButtons = {};

      nameInput = el('input', {
        class: 'editor__name',
        value: draft.name,
        placeholder: 'Tên màn chơi',
        onInput: () => {
          if (nameInput) draft = { ...draft, name: nameInput.value };
        },
      });

      colsInput = el('input', { type: 'number', value: String(draft.cols), min: '3', max: '12' });
      rowsInput = el('input', { type: 'number', value: String(draft.rows), min: '3', max: '14' });

      toolButtons.paint = button('Vẽ ô', () => selectTool('paint'));
      toolButtons.start = button('Đặt start', () => selectTool('start'));
      toolButtons.end = button('Đặt end', () => selectTool('end'));
      validateBtn = button('Validate', () => void runValidate(), 'btn btn--primary');

      const tools = el('div', { class: 'editor__tools' }, [
        toolButtons.paint,
        toolButtons.start,
        toolButtons.end,
        button('Xoá hết', () => update(clearAll(draft))),
        button('Tô hết', () => update(fillAll(draft))),
      ]);

      const sizeRow = el('div', { class: 'editor__tools' }, [
        el('label', { class: 'editor__size' }, ['Cột', colsInput]),
        el('label', { class: 'editor__size' }, ['Hàng', rowsInput]),
        button('Đổi kích thước', applyResize),
      ]);

      statusEl = el('div', { class: 'editor__status' });
      boardWrap = el('div', { class: 'board-wrap' });

      const actions = el('div', { class: 'editor__tools' }, [
        validateBtn,
        button('Lưu', () => void doSave()),
        button('Màn mới', () => {
          update(createDraft(draft.cols, draft.rows));
          draft = { ...draft, id: null };
          syncInputs();
          setStatus('Đã tạo màn mới.');
        }),
        button('Chơi thử', () => {
          if (validating) return;
          const level = currentLevel(draft.id ?? 'custom-playtest');
          if (!level) {
            setStatus('❌ Chưa đặt điểm bắt đầu.', 'bad');
            return;
          }
          const report = validateLevel(level);
          if (!report.ok) {
            setStatus(`❌ ${report.errors.join(' · ')}`, 'bad');
            return;
          }
          ctx.navigate({
            name: 'play',
            level,
            campaignIndex: null,
            record: false,
            back: { name: 'editor' },
          });
        }),
        button('Nhập file', () => {
          void (async () => {
            const text = await pickTextFile();
            if (text === null) return;
            const r = ctx.repo.importLevels(text);
            if (!r.ok) {
              setStatus(`❌ ${r.error}`, 'bad');
              return;
            }
            setStatus(
              `✅ Đã nhập ${r.value.imported} màn${r.value.skipped > 0 ? `, bỏ qua ${r.value.skipped} màn hỏng` : ''}.`,
              'ok',
            );
            refreshSavedList();
          })();
        }),
        button('Xuất tất cả', () => {
          const levels = ctx.repo.listCustomLevels();
          if (levels.length === 0) {
            setStatus('Chưa có màn nào để xuất.', 'bad');
            return;
          }
          downloadText('levels.oneline.json', ctx.repo.exportLevels());
        }),
      ]);

      savedList = el('div', { class: 'saved-list' });

      root.append(
        el('div', { class: 'editor' }, [
          nameInput,
          tools,
          sizeRow,
          boardWrap,
          statusEl,
          actions,
          el('h2', { class: 'section-title', text: 'Màn đã lưu' }),
          savedList,
        ]),
      );

      selectTool('paint');
      refreshSavedList();
      ctx.board.attach(boardWrap, { onCell: onCellEvent });
      draw();
      setStatus('Kéo để bật/tắt ô. Đặt start (và end nếu muốn) rồi bấm Validate.');
    },

    unmount() {
      persistedDraft = draft;
      ctxRef?.board.detach();
      ctxRef = null;
      boardWrap = null;
      statusEl = null;
      nameInput = null;
      colsInput = null;
      rowsInput = null;
      savedList = null;
      validateBtn = null;
      toolButtons = {};
    },
  };
}

const safeName = (name: string): string =>
  name.replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || 'level';
