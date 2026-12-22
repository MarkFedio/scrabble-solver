import { describe, it, expect } from 'vitest';
import { computeHomographyDstToSrc } from '../homography';

describe('Homography Perspective Transform', () => {
  it('maps identity rectangle corners accurately', () => {
    const H = computeHomographyDstToSrc(100, 100, [
      { x: 10, y: 20 },
      { x: 110, y: 20 },
      { x: 110, y: 120 },
      { x: 10, y: 120 },
    ]);

    function apply(x: number, y: number) {
      const d = H[6] * x + H[7] * y + H[8];
      return {
        x: (H[0] * x + H[1] * y + H[2]) / d,
        y: (H[3] * x + H[4] * y + H[5]) / d,
      };
    }

    const tl = apply(0, 0);
    const br = apply(100, 100);
    expect(tl.x).toBeCloseTo(10, 4);
    expect(tl.y).toBeCloseTo(20, 4);
    expect(br.x).toBeCloseTo(110, 4);
    expect(br.y).toBeCloseTo(120, 4);
  });
});
