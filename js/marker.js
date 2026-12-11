// Optional printed marker (ArUco 4x4, id 7) stuck on top of the putter head -> face angle.
// Uses vendored js-aruco2 (MIT) + OpenCV 4x4 dictionary (BSD). Loaded only when needed.
export const MARKER_DICT = 'ARUCO_4X4_1000';
export const MARKER_ID = 7;
let loading = null;
export function loadAruco(base = 'vendor/aruco/') {
  if (globalThis.AR && globalThis.AR.DICTIONARIES && globalThis.AR.DICTIONARIES[MARKER_DICT]) return Promise.resolve(globalThis.AR);
  if (loading) return loading;
  const add = src => new Promise((ok, bad) => { const s = document.createElement('script'); s.src = base + src; s.onload = ok; s.onerror = () => bad(new Error('marker library did not load')); document.head.appendChild(s); });
  loading = add('cv.js').then(() => add('aruco.js')).then(() => add('aruco_4x4_1000.js')).then(() => globalThis.AR);
  return loading;
}
// returns reader(gray, w, h, roi?) -> {angle (radians, image coords), cx, cy, size} | null.
// roi = {x, y, half} in pixels: the area around the putter head is cut out and enlarged 3x,
// so a small marker (about 4 px per cell) is still read.
export function makeMarkerReader(AR, { zooms = [2, 3, 1.4, 1] } = {}) {
  const det = new AR.Detector({ dictionaryName: MARKER_DICT, maxHammingDistance: 1 });
  // the detector's threshold window is small (~5 px): cells of about 5-10 px read best, so try a few zooms
  const tryZoom = (gray, w, h, x0, y0, cw, ch, z) => {
    const W = Math.round(cw * z), H = Math.round(ch * z), rgba = new Uint8ClampedArray(W * H * 4);
    for (let Y = 0; Y < H; Y++) {
      const sy = Math.min(ch - 1.001, Math.max(0, (Y + 0.5) / z - 0.5)), iy = Math.floor(sy), fy = sy - iy;
      for (let X = 0; X < W; X++) {
        const sx = Math.min(cw - 1.001, Math.max(0, (X + 0.5) / z - 0.5)), ix = Math.floor(sx), fx = sx - ix;
        const i = (y0 + iy) * w + x0 + ix;
        const v = (gray[i] * (1 - fx) + gray[i + 1] * fx) * (1 - fy) + (gray[i + w] * (1 - fx) + gray[i + w + 1] * fx) * fy;
        const j = (Y * W + X) * 4; rgba[j] = rgba[j + 1] = rgba[j + 2] = v; rgba[j + 3] = 255;
      }
    }
    let list; try { list = det.detect({ width: W, height: H, data: rgba }); } catch { return null; }
    return (list || []).find(x => x.id === MARKER_ID) || null;
  };
  let lastZ = zooms[0];
  return (gray, w, h, roi = null) => {
    let x0 = 0, y0 = 0, cw = w, ch = h;
    if (roi) { const hf = Math.round(roi.half); x0 = Math.max(0, Math.round(roi.x - hf)); y0 = Math.max(0, Math.round(roi.y - hf)); cw = Math.min(w - 1, Math.round(roi.x + hf)) - x0; ch = Math.min(h - 1, Math.round(roi.y + hf)) - y0; }
    if (cw < 8 || ch < 8) return null;
    let m = null, z = 1;
    for (const zz of roi ? [lastZ, ...zooms.filter(q => q !== lastZ)] : [1]) { m = tryZoom(gray, w, h, x0, y0, cw, ch, zz); if (m) { z = zz; lastZ = zz; break; } }
    if (!m) return null;
    const c = m.corners.map(p => ({ x: x0 + (p.x + 0.5) / z - 0.5, y: y0 + (p.y + 0.5) / z - 0.5 }));
    const raw = Math.atan2(c[1].y - c[0].y, c[1].x - c[0].x);
    const angle = refineAngle(gray, w, h, c, raw);
    const cx = c.reduce((s, p) => s + p.x, 0) / 4, cy = c.reduce((s, p) => s + p.y, 0) / 4;
    return { angle, raw, cx, cy, size: Math.hypot(c[1].x - c[0].x, c[1].y - c[0].y), id: m.id };
  };
}
// Sub-pixel angle: find the outer black/white edge along each side, fit lines, average (mod 90°).
function refineAngle(gray, w, h, c, raw) {
  const at = (x, y) => { if (x < 0 || y < 0 || x >= w - 1 || y >= h - 1) return NaN; const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, i = iy * w + ix;
    return (gray[i] * (1 - fx) + gray[i + 1] * fx) * (1 - fy) + (gray[i + w] * (1 - fx) + gray[i + w + 1] * fx) * fy; };
  let sx = 0, sy = 0, used = 0;
  for (let i = 0; i < 4; i++) {
    const p = c[i], q = c[(i + 1) % 4], L = Math.hypot(q.x - p.x, q.y - p.y); if (L < 6) return raw;
    const ux = (q.x - p.x) / L, uy = (q.y - p.y) / L, nx = -uy, ny = ux, pts = [];
    for (let s = 0.15; s <= 0.851; s += 0.05) {
      const bx = p.x + (q.x - p.x) * s, by = p.y + (q.y - p.y) * s, prof = [];
      for (let o = -2.5; o <= 2.501; o += 0.25) prof.push(at(bx + nx * o, by + ny * o));
      let best = -1, bi = -1;
      for (let j = 1; j < prof.length - 1; j++) { const g = Math.abs(prof[j + 1] - prof[j - 1]); if (g > best) { best = g; bi = j; } }
      if (bi < 2 || bi > prof.length - 3 || !(best > 20)) continue;
      const g0 = Math.abs(prof[bi] - prof[bi - 2]), g1 = best, g2 = Math.abs(prof[bi + 2] - prof[bi]);
      const den = g0 - 2 * g1 + g2, off = den ? 0.5 * (g0 - g2) / den : 0;
      const o = -2.5 + (bi + Math.max(-1, Math.min(1, off))) * 0.25;
      pts.push([bx + nx * o, by + ny * o]);
    }
    if (pts.length < 5) continue;
    const mx = pts.reduce((a, p) => a + p[0], 0) / pts.length, my = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    let xx = 0, yy = 0, xy = 0; for (const [x, y] of pts) { xx += (x - mx) ** 2; yy += (y - my) ** 2; xy += (x - mx) * (y - my); }
    const th = 0.5 * Math.atan2(2 * xy, xx - yy);
    sx += Math.cos(4 * th); sy += Math.sin(4 * th); used++;
  }
  if (used < 2) return raw;
  const m90 = Math.atan2(sy, sx) / 4; // angle mod 90°
  let best = m90; for (const k of [-2, -1, 0, 1, 2]) { const a = m90 + k * Math.PI / 2; if (Math.abs(Math.atan2(Math.sin(a - raw), Math.cos(a - raw))) < Math.abs(Math.atan2(Math.sin(best - raw), Math.cos(best - raw)))) best = a; }
  return best;
}
// printable marker as SVG text; mm = side of the BLACK square (a white edge is added around it)
export function markerSVG(AR, mm = 40) {
  const d = new AR.Dictionary(MARKER_DICT), n = d.markSize; // cells incl. black border
  const svg = d.generateSVG(MARKER_ID), full = mm * (n + 2) / n;
  return svg.replace('<svg ', `<svg width="${full.toFixed(2)}mm" height="${full.toFixed(2)}mm" shape-rendering="crispEdges" `);
}
