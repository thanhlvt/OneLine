---
name: oneline-storage
description: Lớp lưu trữ localStorage cho game One Line — key namespace, schema có version, migration, API của repo (custom levels, progress, settings), xử lý quota đầy và dữ liệu hỏng. BẮT BUỘC dùng skill này khi user nhắc "lưu", "save", "load", "localStorage", "mất tiến độ", "reset dữ liệu", hoặc khi đụng tới src/storage/**.
---

# One Line — Storage

Không backend. Tất cả nằm ở `localStorage`, namespace `oneline:v1:`.

## Keys

| Key | Nội dung |
|---|---|
| `oneline:v1:levels` | `{ version: 1, levels: Level[] }` — level do user tạo |
| `oneline:v1:progress` | `{ version: 1, completed: Record<levelId, { moves: number; at: number }>, lastPlayed: string \| null }` |
| `oneline:v1:settings` | `{ version: 1, sound: boolean, theme: 'dark', hapticsl: boolean }` |

Mỗi key là **một** blob JSON độc lập. Không tách mỗi level một key (dễ rác, khó dọn).

## API (`storage/repo.ts`)

```ts
listCustomLevels(): Level[]
getCustomLevel(id: string): Level | null
saveCustomLevel(level: Level): Result<Level>     // upsert theo id
deleteCustomLevel(id: string): Result<void>
duplicateLevel(id: string): Result<Level>

getProgress(): Progress
markCompleted(levelId: string, moves: number): void
isUnlocked(levelId: string, builtinOrder: string[]): boolean

getSettings(): Settings
saveSettings(patch: Partial<Settings>): void

exportLevels(ids?: string[]): string        // JSON string
importLevels(json: string): Result<{ imported: number; skipped: number }>
clearAll(): void
```

`Result<T> = { ok: true; value: T } | { ok: false; error: string }`. Không throw ra ngoài repo.

## Quy tắc bắt buộc

1. **Mọi lần đọc đều đi qua parse + validate.** JSON hỏng, thiếu field, sai kiểu → log warn, trả về giá trị mặc định, **không crash game**. Backup blob hỏng sang key `oneline:v1:<name>:corrupt-<timestamp>` trước khi ghi đè, để user còn cứu.
2. **Mọi lần ghi bọc try/catch.** `QuotaExceededError` → trả `{ ok: false, error: 'Bộ nhớ trình duyệt đã đầy...' }` và gợi ý export rồi xoá bớt.
3. **Không lưu `PlayState` đang chơi dở** ở M1–M5. Nếu sau này cần resume, thêm key riêng `oneline:v1:session`, TTL 24h, và path phải được validate lại bằng engine trước khi khôi phục.
4. **localStorage có thể bị chặn** (private mode / iframe). Bọc bằng `safeStorage` fallback về in-memory Map, và hiện banner "tiến độ sẽ không được lưu".
5. **Migration**: mỗi blob có `version`. Viết `migrate(blob)` dạng chuỗi `v1 -> v2 -> v3`, chạy khi đọc, ghi lại ngay sau khi migrate xong. Không bao giờ đọc blob thiếu `version` như thể nó là version hiện tại.
6. Progress key theo **level id**, không theo index. Thêm level mới không được làm lệch tiến độ cũ.

## Test (`src/storage/__tests__/`)

Dùng mock localStorage (`vitest` + `happy-dom` hoặc Map thủ công).

- Save → list trả về đúng level.
- Save 2 lần cùng id → upsert, không nhân đôi.
- Blob rác (`"{{{"`) → trả mặc định, có key `:corrupt-*`.
- Ghi khi storage throw quota → trả `ok: false`, không throw.
- Export → import vào store rỗng → số level khớp.
- Import level trùng id → tạo id mới, `skipped === 0`, tổng level tăng đúng.
