---
name: oneline-render
description: Design tokens và thuật toán vẽ board One Line trên Canvas 2D — màu sắc lấy trực tiếp từ ảnh giao diện mẫu, tỉ lệ ô/khe/bo góc, cách vẽ đường path liền mạch có bo tròn, start node, hiệu ứng chạm, HiDPI, và mapping pointer sang ô. BẮT BUỘC dùng skill này khi đụng tới src/render/**, src/input/**, hoặc khi user nhắc "vẽ", "canvas", "màu", "giao diện", "trông giống ảnh mẫu", "animation", "kéo chuột không mượt", "bị mờ trên màn retina".
---

# One Line — Render & Input

Mục tiêu: khớp ảnh giao diện mẫu. Mọi giá trị dưới đây **đo trực tiếp từ ảnh gốc**, đừng đoán lại.

## Design tokens (`render/theme.ts`)

```ts
export const THEME = {
  color: {
    bg:        '#252E35',  // nền app
    bgBoard:   '#222B3C',  // nền vùng board (xanh hơn một chút)
    cellEmpty: '#5B6B7B',  // ô chưa đi
    pathBody:  '#9CC83B',  // thân đường đi (xanh lá đậm)
    pathCore:  '#D3FB81',  // lõi sáng chạy giữa đường đi
    startDot:  '#D3FB81',
    textFill:  '#FFFFFF',
    textStroke:'#2B3340',  // viền chữ tiêu đề, dày ~4px
    touchGlow: 'rgba(255,255,255,0.10)',
  },
  ratio: {
    gap:         0.11,  // khe / pitch
    cellRadius:  0.24,  // bo góc / cạnh ô
    pathWidth:   1.00,  // độ rộng stroke thân path = 1 × cạnh ô
    coreWidth:   0.30,  // lõi sáng = 0.30 × cạnh ô
    startRadius: 0.30,  // bán kính start node = 0.30 × cạnh ô
    touchRadius: 0.62,  // vòng glow dưới ngón tay
  },
  boardPaddingPx: 16,
} as const;
```

`pitch = cellSize / (1 - gap)` — nói cách khác: `cellSize = pitch * 0.89`, `gapPx = pitch * 0.11`.
Trong ảnh gốc: pitch ≈ 66px, cell ≈ 59px, gap ≈ 7px, bo góc ≈ 14px.

## Layout (`render/layout.ts`)

```ts
computeLayout(canvasW, canvasH, cols, rows) => {
  pitch = min((canvasW - 2*pad) / cols, (canvasH - 2*pad) / rows)
  cell  = pitch * (1 - THEME.ratio.gap)
  originX = (canvasW - cols*pitch) / 2
  originY = (canvasH - rows*pitch) / 2
  centerOf(i) => { x: originX + (xOf(i)+0.5)*pitch, y: originY + (yOf(i)+0.5)*pitch }
}
```

HiDPI: `canvas.width = cssW * dpr`, `canvas.height = cssH * dpr`, `ctx.setTransform(dpr,0,0,dpr,0,0)`. Layout tính theo **CSS pixel**.

## Thứ tự vẽ (`boardRenderer.ts`)

Đúng 5 lớp, không đảo:

1. **Nền** — fill `bgBoard` (hoặc để trong suốt nếu CSS đã lo).
2. **Ô trống** — với mọi ô `active` không nằm trong path: `roundRect(center - cell/2, cell, cell, cell*0.24)` fill `cellEmpty`. Ô `void` **không vẽ gì cả**.
3. **Thân path** — một `ctx.stroke()` duy nhất qua tâm các ô trong `path`:
   ```
   ctx.lineWidth = cell;        // đúng bằng cạnh ô
   ctx.lineJoin = 'round';
   ctx.lineCap  = 'round';
   ctx.strokeStyle = pathBody;
   ctx.beginPath(); moveTo(center(path[0])); path.slice(1).forEach(lineTo);
   ctx.stroke();
   ```
   Đây là lý do đường đi liền mạch qua khe và bo tròn ở khúc cua — **không** vẽ từng ô rồi ghép, sẽ lộ mối nối.
   Nếu `path.length === 1`: vẽ một `roundRect` thay vì stroke (stroke 1 điểm không ra gì).
4. **Lõi sáng** — stroke lại đúng polyline đó với `lineWidth = cell*0.30`, `strokeStyle = pathCore`.
5. **Start node + head glow** — `arc` bán kính `cell*0.30` màu `startDot` tại tâm `path[0]`; nếu đang giữ pointer, vẽ `arc` bán kính `cell*0.62` màu `touchGlow` tại tâm head.

Khi thắng: cho lõi sáng pulse (lerp `coreWidth` 0.30 ↔ 0.38 theo `sin(t)`) trong ~800ms rồi hiện overlay.

## Vẽ lại

Không vẽ mỗi frame vô điều kiện. Dùng dirty flag: `requestDraw()` set flag + `requestAnimationFrame`; chỉ chạy rAF loop liên tục khi có animation đang chạy.

## Input (`input/pointer.ts`)

- Dùng **Pointer Events** (`pointerdown/move/up/cancel`) + `setPointerCapture`. Không dùng mouse/touch riêng.
- `touch-action: none` trên canvas để chặn scroll khi kéo.
- `hitTest(clientX, clientY)` → trừ `getBoundingClientRect()`, chia `pitch`, trả cell index hoặc `null` nếu rơi vào khe/ngoài board. Cho phép hit rộng hơn ô một chút (dùng cả pitch thay vì cell) để kéo mượt.
- **Nội suy**: pointer di chuyển nhanh có thể nhảy vài ô. Từ `head` tới `target`, dựng chuỗi ô kề bằng BFS ngắn nhất trên ô chưa thăm (giới hạn ≤ 6 bước), rồi gọi `tryMove` từng bước. Nếu không dựng được → bỏ qua, đợi pointer move tiếp.
- Hỗ trợ cả hai kiểu chơi: **kéo liên tục** (giữ và rê) và **chạm từng ô** (tap-to-extend). Cùng đi qua `tryMove`.
- Bàn phím (a11y): mũi tên = di chuyển, Backspace = undo, R = reset.

## Kiểm tra khớp giao diện

Sau khi vẽ xong, so sánh với ảnh mẫu ở các điểm: nền tối xanh, ô trống xám-xanh nhạt, path xanh lá liền mạch bo tròn, lõi sáng mảnh chạy giữa, chấm tròn ở điểm xuất phát, khe giữa các ô đều nhau. Nếu lệch, sửa `ratio` chứ đừng hardcode px trong renderer.
