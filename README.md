# Inkscreen

A two-ink image studio for posters, album covers and web textures. Process a photo in your browser or start with one of three procedurally rendered sculptures.

[**Try Inkscreen online**](https://downyireal.github.io/DownyiReal/tools/inkscreen.html) · [Download ZIP](https://github.com/DownyiReal/inkscreen/archive/refs/heads/main.zip) · [MIT license](LICENSE) · Works offline

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="demo.webp">
  <img src="preview.png" alt="Inkscreen showing a lime trefoil on dark paper" width="100%">
</picture>

## Make a print

Open `index.html` in a modern browser. No build, server or network connection is required.

1. Drag a sculpture to turn it under the lights. With the preview focused, use arrow keys to rotate by ten degrees and Home to return to the original pose. You can also drop, paste or import a PNG, JPEG, WebP, GIF or AVIF. The browser decodes one still frame.
2. Pick **Bayer** for a repeating 8 × 8 grid, **Floyd** for Floyd–Steinberg error diffusion or **Atkinson** for bolder shapes with less detail in the shadows.
3. Set pixel size, brightness and contrast. Pick a pair of colors or edit the ink and paper independently. The swap button inverts the palette.
4. Choose **Compare** and drag the divider to wipe between the original and the print. Use Home or End on the divider to fill the screen with either version. **Export PNG** always saves the processed result at the dimensions shown below the image.

Dragging rotates the underlying 3D mesh and recalculates its lighting. A lightweight preview switches to full resolution on release. The framing follows the projected shape, so the dimensions change with its pose. **Reset** restores both the view and print settings.

Transparent pixels are composited over black. Large inputs are resized to fit 4,096 pixels on their longest side and 12 megapixels overall. Processing runs locally on the main thread. The smallest pixel setting on a large file can take a moment.

## Reuse the algorithm

Copy [dither.js](dither.js) into your project. It exposes `Inkscreen.dither` as a classic browser script and `dither` as a CommonJS export.

```js
const { dither } = require('./dither.js');
const gray = Uint8Array.of(0, 60, 170, 255);
const mask = dither(gray, 2, {
  method: 'atkinson', // 'bayer' (default), 'floyd' or 'atkinson'
  brightness: 0,
  contrast: 12
});
console.log([...mask]); // [0, 0, 255, 255]
```

Pass a row-major grayscale buffer with one value from 0 to 255 per pixel, followed by its width. The result is a new `Uint8Array` of the same length. Each 0 selects paper and each 255 selects ink. Brightness and contrast default to zero and the interface uses a range of −100 to +100.

The error-diffusion routines use three rolling rows of floating-point error, so their auxiliary memory scales with width. [sculpture.js](sculpture.js) generates the examples by sweeping a tube along a 3D curve, computing its surface normals and rasterizing shaded triangles into a depth buffer.

Run `node --test` with Node.js 20+ to check threshold coverage, row boundaries, input handling and reproducible 3D rotations.
