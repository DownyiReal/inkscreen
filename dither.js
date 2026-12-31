/**
 * Turn one channel of luminance (0–255) into a two-tone mask (0 or 255).
 * Usage: Inkscreen.dither(gray, width, { method: 'bayer', contrast: 20 })
 * The source buffer is never mutated. No DOM required.
 */
(function (root) {
  'use strict';
  const bayer = [
     0, 32,  8, 40,  2, 34, 10, 42,
    48, 16, 56, 24, 50, 18, 58, 26,
    12, 44,  4, 36, 14, 46,  6, 38,
    60, 28, 52, 20, 62, 30, 54, 22,
     3, 35, 11, 43,  1, 33,  9, 41,
    51, 19, 59, 27, 49, 17, 57, 25,
    15, 47,  7, 39, 13, 45,  5, 37,
    63, 31, 55, 23, 61, 29, 53, 21
  ];

  function dither(gray, width, options = {}) {
    const { method = 'bayer', brightness = 0, contrast = 0 } = options;
    if (!Number.isInteger(width) || width < 1 || !gray.length || gray.length % width) {
      throw new RangeError('Expected a non-empty rectangular array.');
    }
    if (!['bayer', 'floyd', 'atkinson'].includes(method)) {
      throw new RangeError('Unknown dither method.');
    }
    const mask = new Uint8Array(gray.length);
    const gain = Math.pow(2, contrast / 50);
    const bias = 127.5 * (1 - gain) + 2.55 * brightness;
    // Keep only the rows of error needed for propagation, with two guard
    // columns on each side so diffusion never wraps around a row boundary.
    const stride = width + 4;
    const err = new Float32Array(3 * stride);
    const rows = gray.length / width;
    for (let y = 0, i = 0; y < rows; y++) {
      for (let x = 0; x < width; x++, i++) {
        const value = Math.min(255, Math.max(0, gray[i] * gain + bias));
        if (method === 'bayer') {
          const threshold = (bayer[(y % 8) * 8 + x % 8] + 0.5) * 255 / 64;
          mask[i] = value >= threshold ? 255 : 0;
          continue;
        }
        const col = x + 2;
        const v = value + err[col];
        mask[i] = v >= 127.5 ? 255 : 0;
        const delta = v - mask[i];
        if (method === 'floyd') {
          err[col + 1]          += delta * 7 / 16;
          err[col + stride - 1] += delta * 3 / 16;
          err[col + stride]     += delta * 5 / 16;
          err[col + stride + 1] += delta / 16;
        } else {
          const part = delta / 8;
          err[col + 1]          += part;
          err[col + 2]          += part;
          err[col + stride - 1] += part;
          err[col + stride]     += part;
          err[col + stride + 1] += part;
          err[col + 2 * stride] += part;
        }
      }
      if (method !== 'bayer') {
        err.copyWithin(0, stride);
        err.fill(0, 2 * stride);
      }
    }
    return mask;
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { dither };
  else root.Inkscreen = { dither };
})(globalThis);
