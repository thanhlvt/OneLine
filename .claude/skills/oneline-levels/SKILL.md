---
name: oneline-levels
description: Format dữ liệu level của game One Line, bộ level dựng sẵn, và toàn bộ màn hình Level Editor — vẽ mask ô, đặt start/end, resize board, validate bằng solver, play test, export/import JSON. BẮT BUỘC dùng skill này khi user nhắc "level", "tạo level", "custom level", "editor", "màn chơi", "độ khó", "import/export level", hoặc khi đụng tới src/levels/** và màn hình editor.
---

# One Line — Levels & Editor

## Format level

Xem `Level` trong `CLAUDE.md`. Vài quy ước bổ sung:

- `cells` viết dạng mảng số 0/1 row-major. Khi cần đọc bằng mắt trong source, dùng helper:
  ```ts
  const cells = fromAscii([
    '..##.',
    '.####',
    '#####',
    '##.##',
  ]); // '#' = active, '.' = void
  ```
  `fromAscii` trả `{ cols, rows, cells }`. Dùng nó cho toàn bộ `levels/builtin.ts` — dễ đọc, dễ sửa.
- `id` của builtin: `builtin-001`, `builtin-002`... đánh số cố định, **không đổi thứ tự sau khi phát hành** (progress lưu theo id).
- `end: null` cho level dễ (kết thúc tự do), `end: <index>` cho level khó.

## Bộ level dựng sẵn

- Tối thiểu 25 level, độ khó tăng dần:
  - 1–5: 3×3 → 4×4, board đầy, `end: null`.
  - 6–15: 5×5 → 6×6, bắt đầu khoét lỗ tạo hình chữ L/T/chữ thập.
  - 16–25: 6×7 → 7×8, có `end` cố định, nhiều ngã rẽ giả.
- Sinh bằng `scripts/gen-levels.ts` (xem skill `oneline-engine`), review bằng mắt, rồi commit thành JSON tĩnh. Mỗi level phải kèm `solution` để dùng cho hint.
- Mỗi level bắt buộc pass `validateLevel` **và** `solve() !== null` trong test `builtin.test.ts` — test này chạy cho toàn bộ bộ level, không được skip.

## Level Editor

Layout: toolbar trái/trên + canvas board + panel phải (danh sách level đã lưu).

### Công cụ

| Tool | Hành vi |
|---|---|
| **Paint** | kéo để bật/tắt ô active. Bật/tắt quyết định bởi trạng thái ô **đầu tiên** chạm vào (paint mode), tránh nhấp nháy khi kéo |
| **Start** | click ô active → đặt `start` |
| **End** | click ô active → đặt `end`; click lại ô đang là end → `end = null` |
| **Resize** | đổi cols/rows; giữ nguyên phần cells trùng, phần mới mặc định active; nếu `start`/`end` rơi ra ngoài → reset về `null` và báo cho user |
| **Clear** | tất cả về void |
| **Fill** | tất cả về active |

### Validate

Nút Validate chạy: `validateLevel` → nếu ok thì `solve(level, { nodeLimit })`.

Hiển thị 3 trạng thái rõ ràng:
- ✅ **Có nghiệm** — vẽ đè nghiệm lên board bằng màu `pathBody` mờ 40%.
- ❌ **Vô nghiệm** — nêu lý do cụ thể nếu biết (board chia mảnh / lệch parity / DFS vét cạn không ra).
- ⏱ **Quá phức tạp** — vượt `nodeLimit`, gợi ý giảm kích thước board.

Chạy solver **trong Web Worker** nếu board > 7×7 để không đứng UI. Nếu chưa có worker, chặn nút và hiện spinner.

### Play test

Nút Play test mở màn chơi với level hiện tại ở chế độ tạm (không cần save). Thoát ra quay lại editor giữ nguyên trạng thái đang sửa.

### Save / Load

- **Save**: bắt buộc pass `validateLevel`; solver chưa chạy thì cảnh báo "chưa verify có nghiệm — vẫn lưu?".
- Đặt tên; trùng tên vẫn cho phép (id là uuid).
- **Load**: mở từ panel danh sách, kèm nút Duplicate / Rename / Delete (Delete có confirm).
- **Export**: tải file `<name>.oneline.json` chứa một level hoặc `{ version, levels: [...] }` cho nhiều level.
- **Import**: đọc file → validate schema → validate level → merge. Level trùng id thì tạo id mới, **không ghi đè**. File hỏng → báo lỗi, không crash.

Chi tiết localStorage: xem skill `oneline-storage`.
