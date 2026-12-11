// Synthetic top-down putting video (grayscale frames). Target is to the right (+x) unless `angle` rotates it.
export function overheadPutt(o = {}) {
  const { w = 320, h = 240, fps = 60, r = 7, back = 0.6, fwd = 0.3, len = 10, thr = 1.0, decel = false, startDir = 0, path = 0,
    speed = 1.5, pre = 0.6, post = 0.8, noise = 4, mirror = false, golfer = true, stimp = 10, marker = null, face = 0, marker0 = 0.3 } = o;
  const bx = w * 0.45, by = h * 0.5;
  const mmPerPx = 42.67 / (2 * r);
  const T = pre + back + fwd + post, n = Math.round(T * fps), frames = [];
  let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const bg = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) bg[i] = 80 + Math.round(rnd() * 20);
  const pathRad = path * Math.PI / 180, dirRad = (startDir) * Math.PI / 180;
  const headAt = t => { // signed position along the line (radii), relative to address (ball - 2r)
    const tb = t - pre;
    if (tb <= 0) return 0;
    if (tb <= back) return -len * (1 - Math.cos(Math.PI * tb / back)) / 2;
    const tf = tb - back;
    if (tf <= fwd) { const u = tf / fwd; const prof = decel ? Math.sin(u * Math.PI / 2) : u * u; return -len + (len + 2) * prof; }
    const ta = tf - fwd; const vImp = decel ? 0.2 : 2 * (len + 2) / fwd; // radii/s
    return 2 + Math.min(len * thr, vImp * ta * (1 - ta / 0.8));
  };
  const impT = pre + back + fwd;
  for (let k = 0; k < n; k++) {
    const t = k / fps, g = new Uint8Array(bg);
    for (let i = 0; i < g.length; i++) g[i] = Math.max(0, Math.min(255, g[i] + Math.round((rnd() - 0.5) * 2 * noise)));
    const ys = y => mirror ? h - 1 - y : y;
    // golfer feet + body (static with a little hand motion) on the near side (below the line for a right-hander)
    if (golfer) for (let y = by + 40; y < by + 90; y++) for (let x = bx - 60; x < bx + 40; x++) if (y < h) g[ys(y) * w + x] = 40;
    // putter head: dark rectangle 2r wide (along line), 6r tall
    const s = headAt(t) - 2; // relative to the ball centre
    const hx = bx + s * r * Math.cos(pathRad), hy = by + s * r * Math.sin(pathRad) * (mirror ? -1 : 1) * 0 + s * r * Math.sin(pathRad);
    for (let y = Math.round(hy - 3 * r); y <= hy + 3 * r; y++) for (let x = Math.round(hx - r * 1.2); x <= hx + r * 0.3; x++)
      if (x >= 0 && x < w && y >= 0 && y < h) g[ys(y) * w + x] = 25;
    // printed marker on top of the head (bits = 4x4 code, rotated by the face angle)
    if (marker) {
      const fu = Math.min(1, Math.max(0, (t - pre - back) / fwd));
      const rot = marker0 + (face * Math.PI / 180) * fu * (mirror ? -1 : 1) * -1;
      const cell = marker.cellPx, half = cell * 3, mxc = hx - r * 1.2 - half - cell, myc = hy;
      for (let y = Math.floor(myc - half * 1.5); y <= myc + half * 1.5; y++) for (let x = Math.floor(mxc - half * 1.5); x <= mxc + half * 1.5; x++) {
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const dx = x - mxc, dy = y - myc, u = dx * Math.cos(-rot) - dy * Math.sin(-rot), v = dx * Math.sin(-rot) + dy * Math.cos(-rot);
        const ci = Math.floor((u + half) / cell), cj = Math.floor((v + half) / cell);
        if (ci < -1 || cj < -1 || ci > 6 || cj > 6) continue;
        let val = 245;
        if (ci >= 0 && cj >= 0 && ci <= 5 && cj <= 5) val = (ci === 0 || cj === 0 || ci === 5 || cj === 5) ? 15 : (marker.bits[(cj - 1) * 4 + (ci - 1)] === '1' ? 245 : 15);
        g[ys(y) * w + x] = val;
      }
    }
    // shaft toward the golfer
    for (let y = Math.round(hy + 3 * r); y < hy + 3 * r + 30 && y < h; y++) { const x = Math.round(hx - r * 0.5); if (x >= 0 && x < w) g[ys(y) * w + x] = 30; }
    // ball
    let cx = bx, cy = by;
    if (t > impT) { const ta = t - impT; const d = speed * ta / (mmPerPx / 1000); cx = bx + d * Math.cos(dirRad); cy = by + d * Math.sin(dirRad); }
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++)
      if (x >= 0 && x < w && y >= 0 && y < h && (x - cx) ** 2 + (y - cy) ** 2 <= r * r) g[ys(y) * w + x] = 235;
    frames.push({ t, gray: g });
  }
  return { frames, w, h };
}
