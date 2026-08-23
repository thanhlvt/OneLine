export const THEME = {
  color: {
    bg: '#252E35', // nền app
    bgBoard: '#222B3C', // nền vùng board (xanh hơn một chút)
    cellEmpty: '#5B6B7B', // ô chưa đi
    pathBody: '#9CC83B', // thân đường đi (xanh lá đậm)
    pathCore: '#D3FB81', // lõi sáng chạy giữa đường đi
    startDot: '#D3FB81',
    textFill: '#FFFFFF',
    textStroke: '#2B3340', // viền chữ tiêu đề, dày ~4px
    touchGlow: 'rgba(255,255,255,0.10)',
    hint: 'rgba(211,251,129,0.35)',
    solutionOverlay: 'rgba(156,200,59,0.40)',
    editorStart: '#D3FB81',
    editorEnd: '#FF8A5B',
    editorGrid: 'rgba(255,255,255,0.06)',
  },
  ratio: {
    gap: 0.11, // khe / pitch
    cellRadius: 0.24, // bo góc / cạnh ô
    pathWidth: 1.0, // độ rộng stroke thân path = 1 × cạnh ô
    coreWidth: 0.3, // lõi sáng = 0.30 × cạnh ô
    coreWidthPulse: 0.38, // đỉnh pulse khi thắng
    startRadius: 0.3, // bán kính start node = 0.30 × cạnh ô
    endRadius: 0.22, // dấu end
    touchRadius: 0.62, // vòng glow dưới ngón tay
    hintRadius: 0.34,
  },
  boardPaddingPx: 16,
  winPulseMs: 800,
} as const;

export type Theme = typeof THEME;
