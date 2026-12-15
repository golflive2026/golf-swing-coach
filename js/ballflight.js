// Ball flight start (down-the-line camera): where does the ball go in the first moments after impact?
// Like the phone shot-tracer apps: find the ball at address, take the impact time, follow the ball
// frame by frame. A phone camera at 30–60 fps sees the ball only for a few frames, so this measures
// the START direction (straight / right / left) and draws a short tracer. If the ball is not found,
// the golfer can tap the ball in a picture after impact (same as the manual tracer apps).
// Pure functions on grayscale frames (Uint8Array w x h) + one browser helper to read frames.
import { findBallCandidates } from './topdown.js';

// Ball at address. In a down-the-line picture the ball lies near the ground (ankle height),
// in front of the hands. roi: {x0, y0, x1, y1} in pixels.
export function findStartBall(gray, w, h, roi, expect = null) {
  const x0 = Math.max(0, Math.floor(roi.x0)), y0 = Math.max(0, Math.floor(roi.y0)), x1 = Math.min(w, Math.ceil(roi.x1)), y1 = Math.min(h, Math.ceil(roi.y1));
  const cw = x1 - x0, ch = y1 - y0; if (cw < 8 || ch < 8) return null;
  // look at the crop twice as big: the ball is small in a full-body picture
  const W = cw * 2, H = ch * 2, g = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g[y * W + x] = gray[(y0 + (y >> 1)) * w + x0 + (x >> 1)];
  const c = findBallCandidates(g, W, H, { max: 6 }).filter(b => b.r <= Math.max(10, W * 0.06));
  if (!c.length) return null;
  const ex = expect ? { x: (expect.x - x0) * 2, y: (expect.y - y0) * 2 } : { x: W / 2, y: H / 2 };
  c.sort((a, b) => (Math.hypot(a.x - ex.x, a.y - ex.y) - a.score * 20) - (Math.hypot(b.x - ex.x, b.y - ex.y) - b.score * 20));
  const b = c[0];
  return { x: x0 + b.x / 2, y: y0 + b.y / 2, r: b.r / 2 };
}

// frames: [{t, gray}] from just before impact to ~0.3 s after. ref = a frame just before impact
// (ball still at start). Returns {pts: [{t,x,y}], dirDeg, ok} — dirDeg + = right of the target.
export function trackLaunch(frames, w, h, start, { target = null, impactT = null } = {}) {
  if (!start || frames.length < 3) return { ok: false, reason: 'no frames' };
  const ref = frames[0].gray, r = Math.max(1.5, start.r);
  // target direction in the picture: up, or towards the target the golfer marked
  let tx = 0, ty = -1;
  if (target) { const L = Math.hypot(target.x - start.x, target.y - start.y); if (L > r * 4) { tx = (target.x - start.x) / L; ty = (target.y - start.y) / L; } }
  const pts = [];
  let last = { x: start.x, y: start.y }, vel = null;
  for (let k = 1; k < frames.length; k++) {
    const f = frames[k]; if (impactT != null && f.t < impactT - 0.02) continue;
    const g = f.gray;
    // bright, new, small spots ahead of the ball (it flies away from the camera: up in the picture)
    let sum = 0; for (let i = 0; i < g.length; i += 7) sum += g[i];
    const thr = Math.max(150, sum / (g.length / 7) + 50);
    const reach = Math.max(r * 30, w * 0.35);
    const cand = [];
    const ys = Math.max(0, Math.floor(last.y - reach)), ye = Math.min(h - 1, Math.ceil(last.y + r * 2));
    const xs = Math.max(0, Math.floor(last.x - reach)), xe = Math.min(w - 1, Math.ceil(last.x + reach));
    const seen = new Uint8Array(w * h);
    for (let y = ys; y <= ye; y++) for (let x = xs; x <= xe; x++) {
      const i = y * w + x; if (seen[i] || g[i] < thr || g[i] - ref[i] < 40) continue;
      // grow a small spot
      const st = [i]; seen[i] = 1; let n = 0, sx = 0, sy = 0, big = false;
      while (st.length) { const p = st.pop(), px = p % w, py = (p / w) | 0; n++; sx += px; sy += py; if (n > r * r * 12) { big = true; break; }
        for (const q of [p - 1, p + 1, p - w, p + w]) if (q >= 0 && q < w * h && !seen[q] && g[q] >= thr && g[q] - ref[q] >= 40) { seen[q] = 1; st.push(q); } }
      if (big || n < 2) continue;
      const cx = sx / n, cy = sy / n;
      if (cy > start.y + r) continue; // the ball does not go down into the ground
      // must be in front of the ball, inside a cone around the target direction (±40°)
      const dx = cx - start.x, dy = cy - start.y, d = Math.hypot(dx, dy);
      if (d < r * 2) continue;
      const cos = (dx * tx + dy * ty) / d; if (cos < 0.75) continue;
      cand.push({ x: cx, y: cy, n, d });
    }
    if (!cand.length) continue;
    // choose the spot that continues the line best
    let best = null, bs = Infinity;
    for (const c of cand) {
      const pred = vel ? { x: last.x + vel.x, y: last.y + vel.y } : null;
      const s = pred ? Math.hypot(c.x - pred.x, c.y - pred.y) : -c.d * 0.1 + Math.abs(((c.x - start.x) * ty - (c.y - start.y) * tx));
      if (s < bs) { bs = s; best = c; }
    }
    if (pts.length && best.d <= Math.hypot(last.x - start.x, last.y - start.y)) continue; // must move away
    if (pts.length) vel = { x: best.x - last.x, y: best.y - last.y };
    pts.push({ t: f.t, x: best.x, y: best.y }); last = best;
    if (pts.length >= 6) break;
  }
  if (!pts.length) return { ok: false, reason: 'ball not seen after impact', pts };
  // a real ball flies on a straight line from where it lay: all points must point the same way.
  // (Club, hands and app drawings give spots that jump around.)
  const angs = pts.map(p => Math.atan2(p.x - start.x, -(p.y - start.y)) * 180 / Math.PI);
  if (pts.length < 2 || Math.max(...angs) - Math.min(...angs) > 8) return { ok: false, reason: 'not sure', pts };
  // direction: fit through the start and the points (weights grow with distance)
  let sx = 0, sy = 0;
  for (const p of pts) { sx += p.x - start.x; sy += p.y - start.y; }
  const along = sx * tx + sy * ty, side = sx * -ty + sy * tx; // right of the target = picture right when the target is up
  return { ok: true, pts, dirDeg: Math.atan2(side, along) * 180 / Math.PI, n: pts.length };
}

// + = right of the target. Labels for the shot.
export function flightLabel(dirDeg, lang = 'en') {
  const a = Math.abs(dirDeg), bg = lang === 'bg';
  if (!Number.isFinite(dirDeg)) return '';
  if (a <= 3) return bg ? 'тръгва право' : 'starts straight';
  const side = dirDeg > 0 ? (bg ? 'надясно' : 'right') : (bg ? 'наляво' : 'left');
  if (a <= 10) return bg ? `тръгва ${side}` : `starts ${side}`;
  return bg ? `тръгва силно ${side}${dirDeg > 0 ? ' (като шанк)' : ''}` : `starts far ${side}${dirDeg > 0 ? ' (shank-like)' : ''}`;
}

// Browser: read gray frames from a VISIBLE video (iPhone does not draw hidden videos) at times ts.
export async function grayFrames(video, ts, maxW = 720) {
  const k = Math.min(1, maxW / video.videoWidth), w = Math.round(video.videoWidth * k), h = Math.round(video.videoHeight * k);
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), ctx = c.getContext('2d', { willReadFrequently: true });
  const out = [];
  for (const t of ts) {
    await new Promise(res => { const done = () => { video.removeEventListener('seeked', done); res(); }; video.addEventListener('seeked', done); video.currentTime = Math.max(0, t); setTimeout(done, 1500); });
    ctx.drawImage(video, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h);
    for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
    out.push({ t, gray: g });
  }
  return { frames: out, w, h };
}
