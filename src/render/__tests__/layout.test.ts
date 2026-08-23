import { describe, expect, it } from 'vitest';
import { computeLayout } from '../layout.ts';
import { THEME } from '../theme.ts';

describe('computeLayout', () => {
  it('board vuông trong canvas vuông: căn giữa, pitch vừa khít', () => {
    const lay = computeLayout(400, 400, 4, 4);
    const inner = 400 - 2 * THEME.boardPaddingPx;
    expect(lay.pitch).toBeCloseTo(inner / 4);
    expect(lay.cell).toBeCloseTo(lay.pitch * (1 - THEME.ratio.gap));
    expect(lay.originX).toBeCloseTo((400 - 4 * lay.pitch) / 2);
    expect(lay.originY).toBeCloseTo(lay.originX);
  });

  it('lấy chiều bó hẹp hơn làm chuẩn', () => {
    const lay = computeLayout(1000, 300, 5, 4);
    expect(lay.pitch).toBeCloseTo((300 - 2 * THEME.boardPaddingPx) / 4);
  });

  it('centerOf trả tâm ô đúng vị trí', () => {
    const lay = computeLayout(400, 400, 4, 4);
    const c = lay.centerOf(5); // (1,1)
    expect(c.x).toBeCloseTo(lay.originX + 1.5 * lay.pitch);
    expect(c.y).toBeCloseTo(lay.originY + 1.5 * lay.pitch);
  });

  it('cellAt là nghịch đảo của centerOf', () => {
    const lay = computeLayout(500, 380, 6, 5);
    for (let i = 0; i < 30; i += 1) {
      const c = lay.centerOf(i);
      expect(lay.cellAt(c.x, c.y)).toBe(i);
    }
  });

  it('cellAt vẫn bắt được điểm rơi vào khe giữa hai ô', () => {
    const lay = computeLayout(400, 400, 4, 4);
    const c = lay.centerOf(0);
    // ngay mép phải của ô 0, vẫn nằm trong pitch của ô 0
    expect(lay.cellAt(c.x + lay.pitch * 0.49, c.y)).toBe(0);
    expect(lay.cellAt(c.x + lay.pitch * 0.51, c.y)).toBe(1);
  });

  it('cellAt trả null khi ra ngoài board', () => {
    const lay = computeLayout(400, 400, 4, 4);
    expect(lay.cellAt(-50, 200)).toBeNull();
    expect(lay.cellAt(200, 9999)).toBeNull();
  });
});
