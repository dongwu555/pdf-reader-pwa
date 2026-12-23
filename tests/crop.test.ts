import { describe, expect, it } from 'vitest';
import { detectContentBounds } from '../src/engine/crop';

function makeWhiteImage(width: number, height: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  data.fill(255);
  return data;
}

function paintRect(
  data: Uint8ClampedArray,
  imgW: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
) {
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const idx = (y * imgW + x) * 4;
      data[idx] = 20;
      data[idx + 1] = 20;
      data[idx + 2] = 20;
      data[idx + 3] = 255;
    }
  }
}

describe('detectContentBounds', () => {
  it('crops surrounding white margins while preserving a breathing margin', () => {
    const w = 200;
    const h = 300;
    const data = makeWhiteImage(w, h);
    paintRect(data, w, 40, 60, 160, 240);

    const rect = detectContentBounds(data, w, h, { stride: 1, marginRatio: 0.02 });
    expect(rect.sx).toBeGreaterThan(25);
    expect(rect.sx).toBeLessThanOrEqual(40);
    expect(rect.sy).toBeGreaterThan(45);
    expect(rect.sy).toBeLessThanOrEqual(60);
    expect(rect.sw).toBeLessThan(w);
    expect(rect.sh).toBeLessThan(h);
  });

  it('falls back to full page for completely blank pages', () => {
    const w = 100;
    const h = 150;
    const data = makeWhiteImage(w, h);
    expect(detectContentBounds(data, w, h)).toEqual({
      sx: 0,
      sy: 0,
      sw: w,
      sh: h,
    });
  });

  it('guards against over-cropping tiny page-number specks', () => {
    const w = 200;
    const h = 300;
    const data = makeWhiteImage(w, h);
    paintRect(data, w, 96, 280, 104, 286);

    expect(detectContentBounds(data, w, h, { stride: 1 })).toEqual({
      sx: 0,
      sy: 0,
      sw: w,
      sh: h,
    });
  });
});
