/* Original demo stills. Sweep a fluted tube along a closed curve, then
   rasterize its triangles in an orthographic view with a depth buffer. */
const sculpture = (() => {
  const { sin, cos, PI, hypot, min, max, pow, exp } = Math;
  const tau = 2 * PI;
  function spine(t, shape) {
    let x, y, z;
    if (shape === 'Orbit') {
      x = 2.3 * cos(t);
      y = 2.3 * sin(t);
      z = 1.6 * sin(t * 3);
    } else if (shape === 'Clover') {
      x = 2.3 * sin(3 * t) + 0.8 * sin(t);
      y = 2.3 * cos(3 * t) - 0.8 * cos(t);
      z = 1.3 * sin(t * 4);
    } else {
      x = sin(t) + 2 * sin(2 * t);
      y = cos(t) - 2 * cos(2 * t);
      z = -1.12 * sin(3 * t);
    }
    const pitch = shape === 'Orbit' ? 0.85 : 0.24;
    const roll = shape === 'Clover' ? 0.4 : -0.36;
    const v = y * cos(pitch) - z * sin(pitch);
    return [x * cos(roll) - v * sin(roll), x * sin(roll) + v * cos(roll),
      y * sin(pitch) + z * cos(pitch)];
  }

  // A ring of the sweep in the plane normal to the tangent.
  function ring(t, shape, points) {
    const [x, y, z] = spine(t, shape);
    const prev = spine(t - 0.001, shape);
    const next = spine(t + 0.001, shape);
    const dx = next[0] - prev[0], dy = next[1] - prev[1], dz = next[2] - prev[2];
    const len = hypot(dx, dy, dz), planar = hypot(dx, dy);
    const ux = -dy / planar, uy = dx / planar;
    const vx = -uy * dz / len, vy = ux * dz / len, vz = planar / len;
    const r = shape === 'Clover' ? 0.65 : shape === 'Orbit' ? 0.92 : 0.89;
    for (let k = 0; k < points; k++) {
      const a = tau * k / points;
      const flutes = a * 12 + t * 10;
      const radius = r * (1 + 0.032 * cos(flutes) + 0.07 * sin(a * 3 - t * 5));
      const u = radius * cos(a), v = radius * sin(a);
      mesh.push({ x: x + u * ux + v * vx, y: y + u * uy + v * vy, z: z + v * vz });
    }
  }

  function shade(p, a, b, c, d) {
    // Surface normal using central differences.
    const u = a.x - b.x, v = a.y - b.y, w = a.z - b.z;
    const i = c.x - d.x, j = c.y - d.y, k = c.z - d.z;
    let x = v * k - w * j, y = w * i - u * k, z = u * j - v * i;
    const l = hypot(x, y, z) || 1;
    x /= l; y /= l; z /= l;
    // Reflections of softboxes above and to the right of the object.
    const rx = 2 * z * x, ry = 2 * z * y, rz = 2 * z * z - 1;
    const strip = exp(-12 * pow(ry + 0.55 * rx + 0.72, 2));
    const rim = exp(-20 * pow(rx - 0.93, 2) - 1.9 * pow(ry, 2));
    const sheen = max(0, 0.65 * z - 0.6 * y - 0.4 * x);
    const lit = 0.045 + 0.36 * sheen + 0.8 * strip + 0.72 * rim +
      0.22 * max(0, -rz) + 0.65 * pow(1 - Math.abs(z), 6);
    return min(255, 255 * lit * min(1.05, 0.77 + 0.2 * p.z));
  }

  function triangle(a, b, c, width, depth, pixels) {
    const dx1 = b.x - a.x, dy1 = b.y - a.y;
    const dx2 = c.x - a.x, dy2 = c.y - a.y;
    const det = dx1 * dy2 - dy1 * dx2;
    if (!det) return;
    const bottom = max(a.y, b.y, c.y), right = max(a.x, b.x, c.x);
    const left = Math.ceil(min(a.x, b.x, c.x));
    for (let y = Math.ceil(min(a.y, b.y, c.y)); y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const u = ((x - a.x) * dy2 - (y - a.y) * dx2) / det;
        const v = ((y - a.y) * dx1 - (x - a.x) * dy1) / det;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const z = a.z + u * (b.z - a.z) + v * (c.z - a.z);
        const j = y * width + x;
        if (depth[j] > z) continue;
        depth[j] = z;
        const gray = a.gray + u * (b.gray - a.gray) + v * (c.gray - a.gray);
        pixels[j * 4] = pixels[j * 4 + 1] = pixels[j * 4 + 2] = gray;
      }
    }
  }

  const mesh = [];
  return function render(canvas, shape, yaw = 0, tilt = 0, draft = false) {
    const rings = draft ? 132 : 420, points = draft ? 72 : 144;
    const size = draft ? 480 : 1440, margin = Math.round(size / 36);
    const at = (i, k) => mesh[((i + rings) % rings) * points + (k + points) % points];
    for (let i = 0; i < rings; i++) ring(tau * i / rings, shape, points);
    // Rotate the geometry before projection. Shading follows its new normals
    // while the virtual studio lights stay fixed in camera space.
    const cx = cos(tilt), sx = sin(tilt), cy = cos(yaw), sy = sin(yaw);
    for (const p of mesh) {
      const { x, y, z } = p;
      const depth = z * cy - x * sy;
      p.x = x * cy + z * sy;
      p.y = y * cx - depth * sx;
      p.z = y * sx + depth * cx;
    }
    let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
    for (let i = 0; i < rings; i++) {
      for (let k = 0; k < points; k++) {
        const p = at(i, k);
        xmin = min(xmin, p.x); xmax = max(xmax, p.x);
        ymin = min(ymin, p.y); ymax = max(ymax, p.y);
        p.gray = shade(p, at(i, k + 1), at(i, k - 1), at(i + 1, k), at(i - 1, k));
      }
    }
    const scale = (size - 2 * margin) / max(xmax - xmin, ymax - ymin);
    canvas.width = Math.round((xmax - xmin) * scale) + 2 * margin;
    canvas.height = Math.round((ymax - ymin) * scale) + 2 * margin;
    for (const p of mesh) {
      p.x = (p.x - xmin) * scale + margin;
      p.y = (p.y - ymin) * scale + margin;
    }
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const depth = new Float32Array(canvas.width * canvas.height).fill(-Infinity);
    for (let i = 0; i < rings; i++) {
      for (let k = 0; k < points; k++) {
        const a = at(i, k), b = at(i + 1, k), c = at(i + 1, k + 1), d = at(i, k + 1);
        triangle(a, b, c, canvas.width, depth, img.data);
        triangle(a, c, d, canvas.width, depth, img.data);
      }
    }
    mesh.length = 0;
    ctx.putImageData(img, 0, 0);
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = sculpture;
