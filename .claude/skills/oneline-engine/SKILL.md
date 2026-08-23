---
name: oneline-engine
description: Core logic của game One Line — grid math, luật di chuyển, path state, undo, kiểm tra thắng, solver Hamiltonian path và generator sinh level. BẮT BUỘC dùng skill này bất cứ khi nào đụng tới src/core/**, hoặc khi user nhắc tới "luật đi", "move", "undo", "path", "solver", "giải level", "sinh level", "level có nghiệm không", "kiểm tra thắng", kể cả khi họ chỉ nói "sửa bug khi kéo chuột".
---

# One Line — Engine

Toàn bộ code trong skill này nằm ở `src/core/**`: **pure, không DOM, không side effect, không random ngoài seed truyền vào**.

## Grid math (`grid.ts`)

Index row-major: `i = y * cols + x`.

```ts
export const idx = (x: number, y: number, cols: number) => y * cols + x;
export const xOf = (i: number, cols: number) => i % cols;
export const yOf = (i: number, cols: number) => Math.floor(i / cols);

/** 4 ô kề cạnh, đã lọc biên và ô void */
export function neighbors(i: number, lv: Level): number[] {
  const x = xOf(i, lv.cols), y = yOf(i, lv.cols), out: number[] = [];
  if (x > 0)            out.push(i - 1);
  if (x < lv.cols - 1)  out.push(i + 1);
  if (y > 0)            out.push(i - lv.cols);
  if (y < lv.rows - 1)  out.push(i + lv.cols);
  return out.filter(n => lv.cells[n] === 1);
}
```

**Bẫy hay gặp:** kiểm tra biên trái/phải bằng `x` chứ không bằng `i % cols !== 0` sau khi đã cộng trừ. Luôn tính `x` trước.

## State machine (`engine.ts`)

```ts
export function createPlayState(level: Level): PlayState {
  return { level, path: [level.start], status: 'playing', moves: 0 };
}
```

`tryMove(state, cell)` — trả về state **mới** (không mutate), hoặc chính `state` nếu nước đi không hợp lệ:

1. `status === 'won'` → reject.
2. `level.cells[cell] !== 1` → reject.
3. `cell === head` → no-op, return state.
4. `cell === path[path.length - 2]` → **undo**: pop head.
5. `path.includes(cell)` (mà không phải case 4) → reject.
6. `!neighbors(head, level).includes(cell)` → reject.
7. Hợp lệ → push cell, `moves++`, rồi check win.

Check win: `path.length === activeCount(level) && (level.end === null || head === level.end)`.

> **Không** cho phép "nhảy" nhiều ô trong một lần: nếu pointer di chuyển nhanh và bỏ qua ô, UI phải nội suy đường đi theo từng ô kề rồi gọi `tryMove` lần lượt — engine luôn từ chối bước nhảy. Hàm nội suy đặt ở `input/pointer.ts`, không phải ở core.

`undo(state)` pop head nếu `path.length > 1`, reset `status` về `'playing'`.

### Invariants (assert trong test)

- `path[0] === level.start` luôn đúng.
- `new Set(path).size === path.length` — không trùng.
- Mọi cặp liên tiếp trong `path` là ô kề cạnh.
- `path.length <= activeCount(level)`.

## Validator (`validator.ts`)

`validateLevel(level)` trả `{ ok, errors }`. Kiểm tra:

- `cells.length === cols * rows`; `cols`, `rows` trong khoảng cho phép.
- `activeCount >= 2`.
- `cells[start] === 1`; nếu có `end` thì `cells[end] === 1` và `end !== start`.
- Tập ô active **liên thông** (BFS từ `start` phải phủ hết ô active). Nếu không → `"board bị chia làm nhiều mảnh"`.
- (chỉ khi user bấm Validate trong editor) gọi `solver.solve` → có nghiệm hay không.

## Solver (`solver.ts`)

`solve(level, opts?): number[] | null` — DFS tìm Hamiltonian path từ `start` (tới `end` nếu có).

Pruning **bắt buộc** (không có thì board ≥ 6×6 sẽ treo):

1. **Degree check** — mọi ô chưa thăm (trừ head và end) có < 2 láng giềng chưa thăm ⇒ nhánh chết. Nếu có > 2 ô như vậy ⇒ chết ngay.
2. **Connectivity** — flood fill từ head trên tập ô chưa thăm; nếu không phủ hết ô chưa thăm ⇒ chết.
3. **End reachable** — nếu có `end`, `end` phải nằm trong vùng flood fill đó.
4. **Warnsdorff ordering** — thử láng giềng theo thứ tự bậc tự do tăng dần.
5. **Parity (tô màu bàn cờ)** — với board đầy đủ hình chữ nhật: nếu số ô đen ≠ trắng thì start và end phải nằm ở màu đông hơn / khác nhau tương ứng. Dùng như fast-reject trước khi DFS.

Thêm `opts.nodeLimit` (mặc định 2_000_000) để không treo browser; vượt limit trả `null` kèm cờ `timedOut` qua `solveDetailed()`.

## Generator (`generator.ts`)

Sinh level **luôn có nghiệm** bằng cách đi ngược: tạo nghiệm trước, board sau.

```
1. Nhận seed (PRNG mulberry32 — deterministic, test được).
2. Random Hamiltonian path trên lưới cols×rows đầy bằng backtracking
   với Warnsdorff + random tie-break.
3. Cắt bớt: bỏ k ô ở hai đầu path (k ngẫu nhiên) => phần còn lại vẫn là
   một path liên tục; những ô bị bỏ chỉ được set void nếu chúng nằm ở
   đầu/cuối chuỗi. => mask active = đúng tập ô trong path còn lại.
4. start = path[0], end = path.at(-1) (hoặc null nếu muốn free-end).
5. Chạy validateLevel + solve để verify. Nếu fail => bỏ, sinh lại.
6. Ước lượng độ khó: activeCount, số ngã rẽ, số nhánh solver phải thử
   (đếm số lần backtrack) => easy/medium/hard.
```

Level dựng sẵn được sinh **offline** bằng `scripts/gen-levels.ts` rồi commit thành JSON tĩnh — không sinh lúc runtime.

## Test tối thiểu (`src/core/__tests__/`)

| Test | Kỳ vọng |
|---|---|
| move sang ô kề trống | path dài thêm 1 |
| move sang ô chéo | state không đổi |
| move sang ô void | state không đổi |
| move về ô liền trước | path ngắn đi 1 |
| move về ô đã qua (không liền trước) | state không đổi |
| phủ hết ô, end đúng | `status === 'won'` |
| phủ hết ô, end sai | vẫn `'playing'` |
| board bị chia 2 mảnh | `validateLevel.ok === false` |
| solver trên 5×5 đầy, start góc | trả path length 25 |
| solver trên board vô nghiệm (parity) | trả `null` nhanh (< 50ms) |
| generator với cùng seed | ra level giống hệt nhau |
