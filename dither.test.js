const test = require('node:test');
const assert = require('node:assert/strict');
const { dither } = require('./dither.js');

test('Bayer distributes exactly half a tile at middle gray', () => {
  const tile = dither(new Uint8Array(64).fill(128), 8);
  assert.equal(tile.filter(n => n === 255).length, 32);
  assert.equal(tile.filter(n => n === 0).length, 32);
});

for (const method of ['bayer', 'floyd', 'atkinson']) {
  test(method + ' preserves extremes, respects brightness and keeps input intact', () => {
    const input = Uint8Array.of(0, 0, 255, 255);
    assert.deepEqual(dither(input, 2, { method }), input);
    assert.deepEqual(dither(input, 2, { method, brightness: -100 }), new Uint8Array(4));
    assert.deepEqual(dither(input, 2, { method, brightness: 100 }), new Uint8Array(4).fill(255));
    assert.deepEqual(input, Uint8Array.of(0, 0, 255, 255));
  });
}

test('diffusion at row boundaries discards out-of-bounds error', () => {
  const input = Uint8Array.of(100, 92);
  assert.deepEqual([...dither(input, 1, { method: 'floyd' })], [0, 0]);
  assert.deepEqual([...dither(input, 2, { method: 'floyd' })], [0, 255]);
  assert.deepEqual([...dither(input, 1, { method: 'atkinson' })], [0, 0]);
});

test('rejects invalid dimensions and unknown methods', () => {
  assert.throws(() => dither([12, 24], 3), RangeError);
  assert.throws(() => dither([12], 1, { method: 'invalid' }), RangeError);
});

test('turning the sculpture changes the projection and returning restores it', () => {
  const sculpture = require('./sculpture.js');
  const canvas = {
    getContext() {
      return {
        fillRect() {},
        getImageData(x, y, width, height) {
          return { data: new Uint8ClampedArray(width * height * 4) };
        },
        putImageData(image) { canvas.pixels = image.data; }
      };
    }
  };
  sculpture(canvas, 'Trefoil', 0, 0, true);
  const initial = canvas.pixels;
  assert.equal(Math.max(canvas.width, canvas.height), 480);
  assert(initial.some(value => value > 128));
  sculpture(canvas, 'Trefoil', 0.7, 0.5, true);
  assert.notDeepEqual(canvas.pixels, initial);
  sculpture(canvas, 'Trefoil', 0, 0, true);
  assert.deepEqual(canvas.pixels, initial);
});
