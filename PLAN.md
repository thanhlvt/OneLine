# Roadmap

Mỗi milestone kết thúc bằng một build chạy được. Không nhảy cóc.

---

## M0 — Scaffold (0.5 ngày)

- `npm create vite@latest . -- --template vanilla-ts`, thêm vitest, eslint.
- Dựng cây thư mục theo `CLAUDE.md`.
- `index.html` với `<canvas id="board">` + shell layout dark theme.
- Commit: "chore: scaffold".

**Done khi:** `npm run dev` mở ra trang nền tối trống, `npm run test` chạy (0 test).

---

## M1 — Core logic + test (1 ngày)

`src/core/`: `types.ts`, `grid.ts`, `engine.ts`, `validator.ts`.

- `idx(x,y,cols)`, `xy(i,cols)`, `neighbors(i, level)`.
- `createPlayState(level)`, `tryMove(state, cell)`, `undo(state)`, `reset(state)`, `isSolved(state)`.
- `validateLevel(level)` → `{ ok: boolean; errors: string[] }`.

**Done khi:** ≥ 15 test pass, bao gồm: đi ô không kề, đi lại ô đã qua, đi vào ô void, undo về đúng ô trước, thắng khi phủ hết ô, không thắng khi kết thúc sai `end`.

---

## M2 — Render + input (1.5 ngày)

`render/theme.ts`, `render/layout.ts`, `render/boardRenderer.ts`, `input/pointer.ts`.

- Vẽ đúng theo design token trong skill `oneline-render` (so sánh mắt thường với ảnh mẫu).
- Kéo liên tục để vẽ path; kéo ngược để undo; hỗ trợ pointer events (chuột + touch).
- HiDPI: scale canvas theo `devicePixelRatio`.

**Done khi:** chơi tay được 1 level hardcode, thắng thì hiện overlay "Level Complete".

---

## M3 — Campaign + storage (1 ngày)

`levels/builtin.ts` (≥ 25 level), `storage/repo.ts`, màn hình level-select.

- Progress lưu localStorage, mở khoá tuần tự, nút next/prev/replay.
- Level dựng sẵn sinh bằng generator rồi **freeze thành JSON tĩnh** (không sinh runtime).

**Done khi:** reload trang vẫn giữ tiến độ; đi hết 25 level không gặp level vô nghiệm.

---

## M4 — Solver + generator (1 ngày)

`core/solver.ts`, `core/generator.ts` + CLI `scripts/gen-levels.ts`.

- Solver: DFS + pruning (degree, connectivity, dead-end). Phải giải được board 8×8 đầy trong < 200ms.
- Generator: random Hamiltonian path → carve mask → gán start/end → verify bằng solver.

**Done khi:** `npm run gen -- --count 30 --size 6x7` in ra JSON level đã verify.

---

## M5 — Level editor (1.5 ngày)

Màn hình editor: toggle ô active/void, đặt start, đặt end, resize board, clear.

- Nút **Validate** → chạy solver, báo "có nghiệm / vô nghiệm" + highlight nghiệm.
- **Save** vào localStorage, **Load** danh sách custom, **Delete**, **Duplicate**.
- **Export** ra file `.json`, **Import** từ file (validate trước khi nhận).
- Chơi thử ngay trong editor (Play test).

**Done khi:** tạo → save → reload trang → load → chơi được level tự tạo.

---

## M6 — Polish (tuỳ chọn)

Animation vẽ path, particle khi thắng, sound toggle, hint (dùng `solution`), dark/light, đếm thời gian, share level qua URL base64.
