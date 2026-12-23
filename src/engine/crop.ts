export interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * Detect non-white content bounds in RGBA image data so PDF white margins
 * can be cropped cleanly on narrow phone screens.
 */
export function detectContentBounds(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  options: { whiteThreshold?: number; marginRatio?: number; stride?: number } = {},
): CropRect {
  const fullRect: CropRect = { sx: 0, sy: 0, sw: width, sh: height };
  if (width <= 0 || height <= 0 || data.length < width * height * 4) {
    return fullRect;
  }

  const threshold = options.whiteThreshold ?? 242;
  const marginRatio = options.marginRatio ?? 0.025;
  const stride = Math.max(1, options.stride ?? 2);

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += stride) {
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x += stride) {
      const idx = rowOffset + x * 4;
      const a = data[idx + 3];
      if (a < 16) continue;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      if (r < threshold || g < threshold || b < threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return fullRect;
  }

  const padX = Math.round(width * marginRatio);
  const padY = Math.round(height * marginRatio);

  const sx = Math.max(0, minX - padX);
  const sy = Math.max(0, minY - padY);
  const ex = Math.min(width, maxX + padX + stride);
  const ey = Math.min(height, maxY + padY + stride);

  const sw = ex - sx;
  const sh = ey - sy;

  // Avoid over-cropping tiny artifacts (e.g., blank page with only a page number)
  if (sw < width * 0.2 || sh < height * 0.1) {
    return fullRect;
  }

  return { sx, sy, sw, sh };
}
