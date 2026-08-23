# One Line — Puzzle Game

Game puzzle "một nét" chạy hoàn toàn trên browser. Không backend, mọi dữ liệu lưu ở `localStorage`.

## Luật game (chuẩn hoá — không được diễn giải khác)

- Board là lưới `cols × rows` cố định. Mỗi ô ở trạng thái **active** (chơi được) hoặc **void** (không tồn tại, không vẽ).
- Người chơi bắt đầu ở ô `start`, di chuyển sang ô kề cạnh (4 hướng: lên/xuống/trái/phải). **Không đi chéo.**
- Mỗi ô active chỉ được đi qua **đúng một lần**.
- Thắng khi: đã đi qua **toàn bộ** ô active, **và** ô cuối trùng `end` (nếu level có định nghĩa `end`; nếu `end === null` thì kết thúc ở đâu cũng được).
- Undo: kéo/chạm ngược lại ô liền trước sẽ pop đầu path. Không có giới hạn undo.
- ⇒ Về mặt toán học: mỗi level là một **Hamiltonian path** trên grid graph của các ô active.

## Tính năng

1. **Level campaign** — danh sách level dựng sẵn, mở khoá tuần tự, lưu tiến độ.
2. **Chơi level** — vẽ path bằng chuột/cảm ứng, undo, reset, hint (tuỳ chọn), chuyển level.
3. **Level editor** — vẽ mask ô active/void, đặt start/end, validate bằng solver, save/load/export/import JSON.

## Tech stack

- **Vite + TypeScript (strict)**, không framework, không dependency runtime.
- Render bằng **Canvas 2D** (một canvas duy nhất cho board).
- Test: **Vitest** cho toàn bộ logic thuần.
- Deploy: static build, chạy được bằng `file://` hoặc bất kỳ static host nào.

```bash
npm run dev      # dev server
npm run build    # build production
npm run test     # vitest
npm run lint     # eslint + tsc --noEmit
```

## Cấu trúc thư mục

```
src/
  core/            # LOGIC THUẦN — không import DOM, không side effect
    types.ts       # Level, PlayState, Result...
    grid.ts        # index <-> (x,y), neighbors, connectivity
    engine.ts      # tryMove, undo, reset, isSolved
    solver.ts      # hasHamiltonianPath, solve (DFS + pruning)
    generator.ts   # sinh level ngẫu nhiên có nghiệm
    validator.ts   # kiểm tra tính hợp lệ của Level
  render/
    theme.ts       # design tokens (màu, tỉ lệ)
    boardRenderer.ts
    layout.ts      # tính pitch/cell/origin theo kích thước canvas
  input/
    pointer.ts     # pointer events -> cell index
  storage/
    repo.ts        # localStorage: custom levels, progress, settings
    schema.ts      # versioning + migration
  levels/
    builtin.ts     # level dựng sẵn (JSON tĩnh)
  ui/
    screens/       # menu, level-select, play, editor
  main.ts
```

## Quy tắc kiến trúc (bắt buộc)

- `src/core/**` **không** được import từ `render/`, `input/`, `storage/`, `ui/`, và không được đụng `window`/`document`. Mọi hàm là pure, nhận state trả state mới.
- `render/` chỉ đọc state, không mutate.
- UI gọi `engine` → nhận state mới → gọi `renderer.draw(state)`. Một chiều, không hai chiều.
- Không dùng `any`. Không dùng magic number trong render — mọi tỉ lệ lấy từ `theme.ts`.
- Mọi thay đổi trong `core/` phải kèm test trong `src/core/__tests__/`.

## Data model

```ts
type CellState = 0 | 1;            // 0 = void, 1 = active

interface Level {
  id: string;                      // "builtin-001" | "custom-<uuid>"
  name: string;
  cols: number;                    // 3..12
  rows: number;                    // 3..14
  cells: CellState[];              // length = cols*rows, row-major
  start: number;                   // cell index, cells[start] === 1
  end: number | null;              // null = kết thúc tự do
  difficulty?: 'easy' | 'medium' | 'hard';
  source: 'builtin' | 'custom';
  createdAt: number;
  solution?: number[];             // optional, dùng cho hint
}

interface PlayState {
  level: Level;
  path: number[];                  // path[0] === level.start
  status: 'idle' | 'playing' | 'won';
  moves: number;
}
```

Chi tiết index math, invariants và edge case: xem skill `oneline-engine`.

## Skills — đọc trước khi code

| Khi làm việc với | Đọc skill |
|---|---|
| luật đi, path state, undo, solver, generator | `.claude/skills/oneline-engine/SKILL.md` |
| vẽ board, màu sắc, animation, khớp giao diện mẫu | `.claude/skills/oneline-render/SKILL.md` |
| format level, level dựng sẵn, editor, validate | `.claude/skills/oneline-levels/SKILL.md` |
| localStorage, save/load, export/import, migration | `.claude/skills/oneline-storage/SKILL.md` |

## Roadmap

Xem `docs/PLAN.md`. Làm tuần tự M0 → M5, mỗi milestone phải chạy được mới sang bước tiếp.

## Definition of Done cho mỗi task

- `npm run test` và `npm run lint` pass.
- Không có `console.log` sót lại.
- Tính năng chạy được trên cả chuột và cảm ứng.
- Nếu chạm vào `core/`: có test cho happy path + ít nhất 1 edge case.
