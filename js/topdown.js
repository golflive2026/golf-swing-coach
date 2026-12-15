// Overhead (top-down) putting tracker: works on plain video pixels, so it reads our own overhead
// camera and exported videos from other apps (e.g. PuttrLab). Pure functions on grayscale frames
// (Uint8Array, w x h) so it can be tested in Node.
//  - ball: bright round blob in the first frame -> position, radius -> scale (ball = 42.67 mm)
//  - putter head: frame-to-frame motion near the ball line (no background ghost)
//  - impact: the ball starts to move; ball start line + speed from the following frames
//  - optional printed marker (face angle) is added by the browser wrapper (marker.js)

export const BALL_MM = 42.67;

function components(mask, w, h, minArea = 4) {
  const lab = new Int32Array(w * h).fill(-1), comps = [];
  const qx = new Int32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] || lab[i] >= 0) continue;
    let head = 0, tail = 0; qx[tail++] = i; lab[i] = comps.length;
    let n = 0, sx = 0, sy = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    while (head < tail) {
      const p = qx[head++], x = p % w, y = (p / w) | 0;
      n++; sx += x; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      const nb = [p - 1, p + 1, p - w, p + w];
      for (const q of nb) {
        if (q < 0 || q >= w * h || lab[q] >= 0 || !mask[q]) continue;
        if ((q === p - 1 && x === 0) || (q === p + 1 && x === w - 1)) continue;
        lab[q] = comps.length; qx[tail++] = q;
      }
    }
    if (n >= minArea) comps.push({ n, cx: sx / n, cy: sy / n, x0, x1, y0, y1 });
    else comps.push(null);
  }
  return comps.filter(Boolean);
}

// Bright, round blob = golf ball. Returns {x, y, r} in pixels or null.
// Works when the ball touches other bright things: a drawn aim line through it (other apps' replays),
// the putter head at address, a white mat line. Method: distance to the nearest dark pixel inside
// the bright mask; the ball centre is a local peak of that distance (= its radius), and the ball
// must be bright all round at 0.7 r and mostly dark just outside it.
// opts.expect = radius seen before (px): other sizes are not this ball (white shoes, logos).
export function findBallCandidates(gray, w, h, { expect = null, max = 8, strict = true, roi = null } = {}) {
  let sum = 0, sum2 = 0;
  for (let i = 0; i < gray.length; i++) { sum += gray[i]; sum2 += gray[i] * gray[i]; }
  const mean = sum / gray.length, sd = Math.sqrt(Math.max(0, sum2 / gray.length - mean * mean));
  const thr = Math.max(165, Math.min(245, mean + 2.0 * sd));
  // a ball in shade or a pale-blue drawn ball (other apps) is less bright: try lower levels too
  const all = [];
  for (const th of [thr, thr - 25, thr - 45]) {
    if (th < 125) break;
    for (const c of ballsAt(gray, w, h, th, { expect, strict, roi })) if (!all.some(q => Math.hypot(q.x - c.x, q.y - c.y) < Math.max(q.r, c.r))) all.push(c);
    if (all.length && all[0].score > 2.6) break; // a clean ball already
  }
  all.sort((p, q) => q.score - p.score);
  return all.slice(0, max);
}
function ballsAt(gray, w, h, thr, { expect, strict, roi }) {
  const N = w * h, mask = new Uint8Array(N);
  for (let i = 0; i < N; i++) mask[i] = gray[i] >= thr ? 1 : 0;
  // chamfer 3-4 distance to the nearest dark pixel (outside the image counts as dark)
  const BIG = 30000, d = new Uint16Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (!mask[i]) { d[i] = 0; continue; }
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) { d[i] = 3; continue; }
    d[i] = Math.min(BIG, d[i - 1] + 3, d[i - w] + 3, d[i - w - 1] + 4, d[i - w + 1] + 4);
  }
  for (let y = h - 2; y > 0; y--) for (let x = w - 2; x > 0; x--) {
    const i = y * w + x; if (!mask[i]) continue;
    d[i] = Math.min(d[i], d[i + 1] + 3, d[i + w] + 3, d[i + w + 1] + 4, d[i + w - 1] + 4);
  }
  const maxR = Math.min(w, h) * 0.125, at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 0 : mask[Math.round(y) * w + Math.round(x)];
  const cands = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, v = d[i];
    if (v < 6) continue; // radius below 2 px: too small to be sure
    if (v < d[i - 1] || v < d[i + 1] || v < d[i - w] || v < d[i + w] || v < d[i - w - 1] || v < d[i - w + 1] || v < d[i + w - 1] || v < d[i + w + 1]) continue;
    const r = v / 3 + 0.5;
    if (r > maxR) continue;
    if (roi && Math.hypot(x - roi.x, y - roi.y) > roi.r) continue; // only where the ball is placed
    if (expect && (r < expect * 0.6 || r > expect * 1.6)) continue;
    if (cands.some(c => Math.abs(c.x - x) <= c.r && Math.abs(c.y - y) <= c.r)) continue; // same plateau
    // round: bright at 0.7 r in all 16 directions; dark just outside in at least 11 of 16
    // (the putter, a drawn line or a mat line may touch the ball on a few sides)
    const ro = r * 1.3 + 1;
    if (x - ro < 0 || y - ro < 0 || x + ro >= w || y + ro >= h) continue; // cut by the picture edge
    let inside = 0, outside = 0; const lit = [];
    for (let j = 0; j < 16; j++) {
      const ang = j * Math.PI / 8, ca = Math.cos(ang), sa = Math.sin(ang);
      if (at(x + ca * r * 0.7, y + sa * r * 0.7)) inside++;
      const b = at(x + ca * ro, y + sa * ro); lit.push(b); if (!b) outside++;
    }
    // bright on two opposite sides more than once = a long shape (shoe, sock, club grip), not a ball
    // with a thin line through it (that is one opposite pair)
    let pairs = 0; for (let j = 0; j < 8; j++) if (lit[j] && lit[j + 8]) pairs++;
    if (inside < (strict ? 15 : 13) || outside < (strict ? 11 : 9) || (strict && pairs >= 2)) continue;
    // a ball's distance peak is a cone; a long shape has a ridge: the distance stays high on BOTH
    // sides along its length
    const dAt = (a) => { const xx = Math.round(x + Math.cos(a) * r * 0.5), yy = Math.round(y + Math.sin(a) * r * 0.5); return xx < 0 || yy < 0 || xx >= w || yy >= h ? 0 : d[yy * w + xx]; };
    let ridge = false; for (let j = 0; j < 8 && !ridge; j++) { const a = j * Math.PI / 8; if (dAt(a) >= v * 0.7 && dAt(a + Math.PI) >= v * 0.7) ridge = true; }
    if (ridge && strict) continue; // (a rolling ball can be a short streak: allowed when following it)
    // centre: centroid of the bright pixels within r (sub-pixel; lines through the ball cancel out)
    let n = 0, sx = 0, sy = 0, na = 0; const R = Math.ceil(r + 1.5);
    for (let yy = y - R; yy <= y + R; yy++) for (let xx = x - R; xx <= x + R; xx++) {
      if (xx < 0 || yy < 0 || xx >= w || yy >= h || !mask[yy * w + xx]) continue;
      const q = (xx - x) ** 2 + (yy - y) ** 2;
      if (q <= (r + 1.5) ** 2) na++;
      if (q <= r * r) { n++; sx += xx; sy += yy; }
    }
    // radius from the bright area (finer than the distance steps); a line through the ball adds a little, so cap it
    const ra = Math.min(r * 1.2, Math.max(r * 0.85, Math.sqrt(na / Math.PI)));
    cands.push({ x: n ? sx / n : x, y: n ? sy / n : y, r: ra, n: na, score: 2 * outside / 16 + inside / 16 + Math.log(na + 1) * 0.1 }); // round and free first, size counts little
  }
  return cands;
}
export function findBall(gray, w, h, near = null, opts = {}) {
  const c = findBallCandidates(gray, w, h, { expect: opts.expect || (near && near.r) || null, strict: !near, roi: near ? null : opts.roi || null });
  if (!c.length) return null;
  let best = c[0];
  if (near) { let bs = -Infinity; for (const b of c) { const sc = b.score - Math.hypot(b.x - near.x, b.y - near.y) / (near.r * 4); if (sc > bs) { bs = sc; best = b; } } }
  return { x: best.x, y: best.y, r: best.r, n: best.n };
}

const median = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };

// frames: [{t, gray}] all w x h. Returns tracking + putt segmentation + metrics.
export function analyzeOverhead(frames, w, h, { ts = 1, hand = 'R', stimp = 10, marker = null, ball: known = null } = {}) {
  const n = frames.length;
  if (n < 8) return { ok: false, reason: 'too few frames' };
  const ball = known || findBall(frames[0].gray, w, h);
  const r = ball ? ball.r : Math.min(w, h) / 40;
  const cx0 = ball ? ball.x : w / 2, cy0 = ball ? ball.y : h / 2;
  const R = Math.min(Math.max(w, h), r * 30); // region of interest around the ball
  const thr = 28;
  const t = frames.map(f => f.t);
  // compare with a frame ~1/60 s of real time earlier (slow-motion files have tiny steps)
  const realDt = median(t.slice(1).map((x, i) => (x - t[i]) / ts)) || 1 / 30;
  const L = Math.max(1, Math.round(1 / 60 / realDt));
  const tc = t; // head positions come from single frames (background difference)
  const xa = Math.max(0, Math.floor(cx0 - R)), xb = Math.min(w - 1, Math.ceil(cx0 + R));
  const ya = Math.max(0, Math.floor(cy0 - R)), yb = Math.min(h - 1, Math.ceil(cy0 + R));
  // 1) impact = the ball leaves its rest position. Compare the ball area with the first frame,
  // then follow the ball and project its path back to distance 0 (exact impact time, any frame rate).
  let impactK = -1, impactT = NaN;
  const ballAt = new Array(n).fill(null), track = [];
  if (ball) {
    const ref = frames[0].gray, rr = r * 0.6;
    let k1 = -1;
    for (let k = 1; k < n && k1 < 0; k++) {
      const a = frames[k].gray, dd = [];
      for (let y = Math.floor(cy0 - rr); y <= cy0 + rr; y++) for (let x = Math.floor(cx0 - rr); x <= cx0 + rr; x++) {
        if (x < 0 || y < 0 || x >= w || y >= h) continue; const i = y * w + x; dd.push(Math.abs(a[i] - ref[i]));
      }
      dd.sort((p, q) => p - q);
      if (dd.length && dd[dd.length >> 1] > 40) k1 = k; // median: a drawn line over the ball is not the ball moving
    }
    if (k1 > 0) {
      let last = { x: cx0, y: cy0, r };
      for (let k = k1; k < n && t[k] - t[k1] <= 0.7 * ts; k++) {
        const b2 = findBall(frames[k].gray, w, h, last);
        if (!b2 || Math.hypot(b2.x - last.x, b2.y - last.y) > r * 12) continue;
        last = { ...b2, r }; ballAt[k] = last; track.push({ t: t[k], x: b2.x, y: b2.y });
      }
      const pts = track.map(p => ({ t: p.t, d: Math.hypot(p.x - cx0, p.y - cy0) })).filter(p => p.d > r * 0.4 && p.d < r * 15).slice(0, 6);
      let T0 = NaN;
      if (pts.length >= 2) { // least squares d = v (t - T0)
        const mt = pts.reduce((q, p) => q + p.t, 0) / pts.length, md = pts.reduce((q, p) => q + p.d, 0) / pts.length;
        let num = 0, den = 0; for (const p of pts) { num += (p.t - mt) * (p.d - md); den += (p.t - mt) ** 2; }
        const v = den ? num / den : 0; if (v > 0) T0 = mt - md / v;
      }
      const lo = t[Math.max(0, k1 - 1)] - (t[k1] - t[k1 - 1]) * 2;
      impactT = Number.isFinite(T0) ? Math.min(t[k1], Math.max(lo, T0)) : t[k1] - 0.5 * (t[k1] - t[k1 - 1]);
      impactK = t.findIndex(x => x >= impactT); if (impactK < 1) impactK = k1;
    }
  }
  const nearBall = (x, y, k) => Math.hypot(x - cx0, y - cy0) <= r * 1.15 ||
    (ballAt[k] && Math.hypot(x - ballAt[k].x, y - ballAt[k].y) <= r * 1.4) || (k >= L && ballAt[k - L] && Math.hypot(x - ballAt[k - L].x, y - ballAt[k - L].y) <= r * 1.4);
  // 3) moving pixels (not the ball) per frame
  const cnt = new Float32Array(n), mx = new Float32Array(n), my = new Float32Array(n);
  const diffAt = k => { const a = frames[k].gray, b = frames[k - L].gray; const list = [];
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) { const i = y * w + x; if (Math.abs(a[i] - b[i]) >= thr && !nearBall(x, y, k)) list.push(x, y); }
    return list; };
  const diffs = new Array(n).fill(null);
  for (let k = L; k < n; k++) {
    const d = diffs[k] = diffAt(k); let sx = 0, sy = 0; const c = d.length / 2;
    for (let j = 0; j < d.length; j += 2) { sx += d[j]; sy += d[j + 1]; }
    cnt[k] = c; mx[k] = c ? sx / c : NaN; my[k] = c ? sy / c : NaN;
  }
  const minCnt = Math.max(4, r * r * 0.15);
  const endPre = impactK > 0 ? impactK : n;
  // 4) stroke axis = main direction of moving centroids before impact (PCA)
  const pts = []; for (let k = L; k < endPre; k++) if (cnt[k] >= minCnt) pts.push([mx[k], my[k]]);
  if (pts.length < 4) return { ok: false, reason: 'no putter motion found', ball };
  const mxm = pts.reduce((q, p) => q + p[0], 0) / pts.length, mym = pts.reduce((q, p) => q + p[1], 0) / pts.length;
  let sxx = 0, syy = 0, sxy = 0;
  for (const [x, y] of pts) { sxx += (x - mxm) ** 2; syy += (y - mym) ** 2; sxy += (x - mxm) * (y - mym); }
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  let ax = Math.cos(ang), ay = Math.sin(ang);
  // a rolling ball gives a cleaner first guess than the moving hands and shaft
  const roll = track.filter(p => Math.hypot(p.x - cx0, p.y - cy0) > r * 3);
  if (roll.length) { const l = roll[roll.length - 1], d = Math.hypot(l.x - cx0, l.y - cy0); ax = (l.x - cx0) / d; ay = (l.y - cy0) / d; }
  // 5) putter head. Background = per-pixel median over the clip; foreground = solid putter head
  // (a thin shaft adds only a few pixels). Head = median of foreground pixels in a band along the axis.
  // sample only the stroke itself: before it the putter rests at address, after it at the finish,
  // and a resting putter would become "background" and leave a ghost.
  const firstMove = Math.max(0, cnt.findIndex((c, k) => k >= L && c >= minCnt));
  const kb0 = firstMove, kb1 = Math.min(n - 1, Math.max(kb0 + 4, endPre + 1));
  const step = Math.max(1, Math.floor((kb1 - kb0 + 1) / 31)), sampleK = []; for (let k = kb0; k <= kb1; k += step) sampleK.push(k);
  const bg = new Uint8Array(w * h), col = new Uint8Array(sampleK.length);
  for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
    const i = y * w + x; for (let j = 0; j < sampleK.length; j++) col[j] = frames[sampleK[j]].gray[i];
    col.sort(); bg[i] = col[col.length >> 1];
  }
  const fgs = new Array(n);
  for (let k = 0; k < n; k++) {
    const a = frames[k].gray, list = [];
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) { const i = y * w + x; if (Math.abs(a[i] - bg[i]) >= thr && !nearBall(x, y, k)) list.push(x, y); }
    fgs[k] = list;
  }
  let golferSide = 0, golferN = 0;
  const band = r * 3.2;
  const headPass = () => {
    const out = new Array(n).fill(null);
    for (let k = 0; k < n; k++) {
      const d = fgs[k], al = [], pe = [];
      for (let j = 0; j < d.length; j += 2) {
        const dx = d[j] - cx0, dy = d[j + 1] - cy0, perp = -dx * ay + dy * ax;
        if (Math.abs(perp) <= band && Math.abs(dx * ax + dy * ay) <= R) { al.push(dx * ax + dy * ay); pe.push(perp); }
      }
      if (al.length >= minCnt) { const A = median(al), P = median(pe); out[k] = { x: cx0 + A * ax - P * ay, y: cy0 + A * ay + P * ax, n: al.length }; }
    }
    return out;
  };
  let head;
  for (let pass = 0; pass < 8; pass++) {
    head = headPass();
    const hp = head.slice(0, endPre).filter(Boolean);
    if (hp.length < 4) break;
    const hx = hp.reduce((q, p) => q + p.x, 0) / hp.length, hy = hp.reduce((q, p) => q + p.y, 0) / hp.length;
    let qxx = 0, qyy = 0, qxy = 0;
    for (const p of hp) { qxx += (p.x - hx) ** 2; qyy += (p.y - hy) ** 2; qxy += (p.x - hx) * (p.y - hy); }
    const a2 = 0.5 * Math.atan2(2 * qxy, qxx - qyy), nx = Math.cos(a2), ny = Math.sin(a2);
    const before = Math.atan2(ay, ax);
    if (nx * ax + ny * ay < 0) { ax = -nx; ay = -ny; } else { ax = nx; ay = ny; }
    let dA = Math.abs(Math.atan2(ay, ax) - before); if (dA > Math.PI) dA = 2 * Math.PI - dA;
    if (dA < 0.002) { head = headPass(); break; }
  }
  // moving pixels away from the line = hands and shaft -> which side the golfer stands
  for (let k = L; k < n; k++) { const d = diffs[k]; for (let j = 0; j < d.length; j += 2) { const perp = -(d[j] - cx0) * ay + (d[j + 1] - cy0) * ax; if (Math.abs(perp) > band) { golferSide += Math.sign(perp); golferN++; } } }
  let S = head.map(p => p ? ((p.x - cx0) * ax + (p.y - cy0) * ay) / r : NaN);
  if (!S.some(Number.isFinite)) return { ok: false, reason: 'no putter head found', ball };
  // orientation: the ball rolls forward (+); without a ball, the bigger excursion before impact is the backstroke (-)
  let flip = false;
  if (track.length >= 2) { const l = track[track.length - 1]; flip = ((l.x - cx0) * ax + (l.y - cy0) * ay) < 0; }
  else { const pre = S.slice(firstMove, endPre).filter(Number.isFinite); const s0 = pre[0]; flip = Math.max(...pre) - s0 > s0 - Math.min(...pre); }
  if (flip) { ax = -ax; ay = -ay; S = S.map(v => -v); }
  // fill gaps: before the head is seen it rests at address; later gaps hold the last position
  const firstSeen = S.findIndex(Number.isFinite);
  for (let k = 0; k < firstSeen; k++) S[k] = S[firstSeen];
  for (let k = 1; k < n; k++) if (!Number.isFinite(S[k])) S[k] = S[k - 1];
  const addrList = S.slice(0, Math.max(1, firstMove)).filter(Number.isFinite);
  const sAddr = addrList.length ? median(addrList) : S[firstMove];
  let top = firstMove;
  for (let k = firstMove; k < endPre; k++) if (S[k] < S[top]) top = k;
  let a = top, b = top; const tol = 0.015 * Math.abs(S[top] - sAddr) + 0.03;
  while (a > firstMove && S[a - 1] <= S[top] + tol) a--;
  while (b < endPre - 1 && S[b + 1] <= S[top] + tol) b++;
  top = Math.round((a + b) / 2);
  const eps = Math.max(0.08, 0.015 * (sAddr - S[top]));
  let takeaway = top; while (takeaway > 0 && S[takeaway - 1] < sAddr - eps) takeaway--;
  takeaway = Math.max(0, takeaway - 1);
  // interpolate the moment the head leaves address
  const k1 = takeaway + 1, startT = (k1 < n && S[takeaway] !== S[k1]) ? tc[takeaway] + (tc[k1] - tc[takeaway]) * Math.min(1, Math.max(0, (S[takeaway] - (sAddr - eps * 0.5)) / (S[takeaway] - S[k1]))) : tc[takeaway];
  if (!(impactK > 0)) { // no ball: impact = head passes its address position
    let k = top + 1; while (k < n && !(S[k] >= sAddr)) k++;
    if (k >= n) return { ok: false, reason: 'no impact found', ball };
    impactK = k; impactT = tc[k];
  }
  let finish = impactK;
  for (let k = impactK; k < n && t[k] - impactT <= 1.2 * ts; k++) if (Number.isFinite(S[k]) && S[k] > S[finish]) finish = k;
  const m = {};
  m.backTime = (tc[top] - startT) / ts;
  m.fwdTime = (impactT - tc[top]) / ts;
  m.rhythm = m.backTime / m.fwdTime;
  m.totalTime = m.backTime + m.fwdTime;
  const mmPerPx = ball ? BALL_MM / (2 * r) : NaN;
  const cmPerRadius = ball ? r * mmPerPx / 10 : NaN;
  m.strokeLen = (sAddr - S[top]) * cmPerRadius;
  m.throughCm = (S[finish] - sAddr) * cmPerRadius;
  m.lenRatio = (S[finish] - sAddr) / Math.max(1e-6, sAddr - S[top]);
  // head speed (real time), smoothed over ~40 ms: fastest before impact vs just before impact
  const real = []; for (let k = top; k < impactK; k++) if (head[k] && S[k] < sAddr - 0.3) real.push(k);
  const W = 0.04 * ts, velAt = j => { let i = j; while (i > 0 && tc[real[j]] - tc[real[i - 1]] <= W) i--; const k0 = real[i], k1 = real[j]; return tc[k1] > tc[k0] ? (S[k1] - S[k0]) / ((tc[k1] - tc[k0]) / ts) : NaN; };
  let peak = 0, vImp = NaN;
  for (let j = 1; j < real.length; j++) { const v = velAt(j); if (v > peak) peak = v; }
  if (real.length >= 2) vImp = velAt(real.length - 1);
  if (peak > 0 && Number.isFinite(vImp)) m.accel = Math.max(0, Math.min(1.5, vImp / peak));
  // right-hand side of the target line, seen from behind the ball. Mirrored video: golfer side tells.
  let rx = -ay, ry = ax;
  const expectGolfer = hand === 'R' ? 1 : -1; // in image coords, golfer on the "+perp" side for a right-hander
  if (golferN > 20 && Math.sign(golferSide) === -expectGolfer) { rx = -rx; ry = -ry; }
  const rightSign = (vx, vy) => -(vx * rx + vy * ry);
  // path at impact: head direction over ~60 ms before impact, vs the stroke axis
  const pk = real.filter(k => tc[k] >= impactT - 0.07 * ts);
  if (pk.length >= 2) {
    const p0 = head[pk[0]], p1 = head[pk[pk.length - 1]];
    if (Math.hypot(p1.x - p0.x, p1.y - p0.y) > r * 0.3) { const vx = p1.x - p0.x, vy = p1.y - p0.y; m.pathAngle = Math.atan2(rightSign(vx, vy), vx * ax + vy * ay) * 180 / Math.PI; }
  }
  // ball start line + speed
  if (track.length) {
    const moved = track.filter(p => Math.hypot(p.x - cx0, p.y - cy0) > r * 1.2 && p.t - impactT <= 0.5 * ts && Math.hypot(p.x - cx0, p.y - cy0) < r * 25);
    if (moved.length >= 2) {
      const f = moved[0], l = moved[moved.length - 1];
      const vx = l.x - cx0, vy = l.y - cy0;
      m.startDir = Math.atan2(rightSign(vx, vy), vx * ax + vy * ay) * 180 / Math.PI; // vs the stroke line
      const dpx = Math.hypot(l.x - f.x, l.y - f.y), dt = (l.t - f.t) / ts;
      if (dt > 0) {
        m.ballSpeed = dpx * mmPerPx / 1000 / dt;
        const dec = 1.83 ** 2 / (2 * stimp * 0.3048); // Stimpmeter ball: 1.83 m/s rolls `stimp` feet
        m.estDistance = m.ballSpeed ** 2 / (2 * dec);
      }
    }
  }
  if (marker && Number.isFinite(marker.address) && Number.isFinite(marker.impact)) m.faceAngle = marker.impact - marker.address;
  for (const k of Object.keys(m)) if (!Number.isFinite(m[k])) delete m[k];
  const seg = { takeaway, top, impact: impactK, finish, ts, times: { address: startT, takeaway: startT, top: tc[top], impact: impactT, finish: t[finish] } };
  return { ok: true, view: 'overhead', kind: 'putt', ball: ball ? { x: cx0 / w, y: cy0 / h, r: r / w } : null, axis: { x: ax, y: ay }, right: { x: rx, y: ry },
    head: head.map((p, k) => p ? { t: tc[k], x: p.x / w, y: p.y / h } : null).filter(Boolean), headPx: head.map(p => p ? [p.x, p.y] : null), r, ballTrack: track.map(p => ({ t: p.t, x: p.x / w, y: p.y / h })), seg, metrics: m, scale: { mmPerPx, w, h } };
}

// Several putts in one long overhead video: split on quiet periods, analyse each part.
export function findOverheadPutts(frames, w, h, opts = {}) {
  const n = frames.length, out = [];
  if (n < 10) return out;
  // motion energy per frame over the whole image (cheap)
  const e = new Float32Array(n);
  for (let k = 1; k < n; k++) {
    const a = frames[k].gray, b = frames[k - 1].gray; let c = 0;
    for (let i = 0; i < a.length; i += 3) if (Math.abs(a[i] - b[i]) > 28) c++;
    e[k] = c;
  }
  const quiet = Math.max(3, median(Array.from(e).slice(1)) * 1.5 + 2);
  let start = 0;
  const ts = opts.ts || 1;
  for (let k = 1; k <= n; k++) {
    const endHere = k === n || (e[k] <= quiet && frames[k].t - frames[start].t > 1.5 * ts && (() => { // 0.6 s of quiet
      let q = k; while (q < n && e[q] <= quiet && frames[q].t - frames[k].t < 0.6 * ts) q++; return q < n && frames[q].t - frames[k].t >= 0.6 * ts || q === n;
    })());
    if (!endHere) continue;
    const part = frames.slice(start, k);
    const a = analyzeOverhead(part, w, h, opts);
    if (a.ok) out.push({ ...a, from: start, to: k - 1 });
    start = k;
  }
  return out;
}

// Face angle from a printed marker on the putter head: rotation from address to just before impact.
// reader(gray) -> {angle, cx, cy} | null (see marker.js). + = open (face points right of the stroke line).
export function addMarkerFace(res, frames, reader) {
  if (!res || !res.ok || !reader) return res;
  const { seg, axis, right } = res;
  const { w, h } = res.scale, half = res.r * 6;
  const near = k => { for (let d = 0; d < 6; d++) for (const kk of [k - d, k + d]) if (res.headPx[kk]) return res.headPx[kk]; return null; };
  const look = (from, to) => { const out = []; for (let k = Math.max(0, from); k <= Math.min(frames.length - 1, to); k++) {
    const p = near(k); const m = reader(frames[k].gray, w, h, p ? { x: p[0], y: p[1], half } : null); if (m) out.push({ k, ...m }); } return out; };
  const addr = look(seg.takeaway - 6, seg.takeaway);
  let imp = [];
  for (let k = seg.impact - 1; k >= Math.max(seg.top, seg.impact - 4) && !imp.length; k--) imp = look(k, k);
  // the face is still turning: extend the last two readings to the exact impact time (at most one frame ahead)
  if (imp.length) {
    const k1 = imp[0].k, prev = look(k1 - 1, k1 - 1)[0], tImp = seg.times.impact, t1 = frames[k1].t;
    if (prev) {
      const dt = t1 - frames[prev.k].t, da = Math.atan2(Math.sin(imp[0].angle - prev.angle), Math.cos(imp[0].angle - prev.angle));
      if (dt > 0 && Math.abs(da) < 0.05) imp[0] = { ...imp[0], angle: imp[0].angle + da * Math.min(1, (tImp - t1) / dt) };
    }
  }
  res.marker = { seenAddress: addr.length, seenImpact: imp.length };
  if (!addr.length || !imp.length) return res;
  const circMean = a => Math.atan2(a.reduce((s, x) => s + Math.sin(x), 0), a.reduce((s, x) => s + Math.cos(x), 0));
  // a square marker looks the same every 90°: take the smallest rotation
  let d = imp[0].angle - circMean(addr.map(x => x.angle));
  d = ((d + Math.PI / 4) % (Math.PI / 2) + Math.PI / 2) % (Math.PI / 2) - Math.PI / 4;
  const nx = axis.x * Math.cos(d) - axis.y * Math.sin(d), ny = axis.x * Math.sin(d) + axis.y * Math.cos(d);
  const face = Math.atan2(-(nx * right.x + ny * right.y), nx * axis.x + ny * axis.y) * 180 / Math.PI;
  res.metrics.faceAngle = face;
  const k1 = imp[0].k, dtReal = (frames[k1].t - frames[Math.max(0, k1 - 1)].t) / (seg.ts || 1);
  res.marker.fps = dtReal > 0 ? Math.round(1 / dtReal) : null; // under ~100 fps the face is still turning between frames: approximate
  res.marker.address = circMean(addr.map(x => x.angle)); res.marker.impact = imp[0].angle; res.marker.k = imp[0].k; res.marker.rot = d * 180 / Math.PI;
  return res;
}

// Real time of a putt stroke is about 0.6–1.4 s. For slow-motion files pick the speed that makes it so.
export function pickOverheadTs(videoTotal, prefer = null) {
  if (!(videoTotal > 0)) return prefer || 1;
  if (prefer && videoTotal / prefer >= 0.5 && videoTotal / prefer <= 1.6) return prefer;
  let best = 1, err = Infinity;
  for (const s of [1, 2, 4, 8]) { const e = Math.abs(Math.log(videoTotal / s / 0.9)); if (e < err) { err = e; best = s; } }
  return best;
}

// Streaming putt finder for the overhead view (live camera and imported videos, incl. PuttrLab exports).
// push(t, gray, crop) for each frame. A putt is analysed ~1 s (real) after the ball starts to roll.
// crop (optional) = {gray, w, h, x0, y0, s}: a sharper cut-out near the ball for the marker reader.
const medDiff = (a, b) => { const d = new Array(a.length); for (let i = 0; i < a.length; i++) d[i] = Math.abs(a[i] - b[i]); d.sort((x, y) => x - y); return d[d.length >> 1]; };

export class OverheadStream {
  constructor({ w, h, ts = null, preferTs = null, hand = 'R', stimp = 10, maxFrames = 600, reader = null, onPutt = null, onBall = null, alts = false, roi = null, stillLooks = 5, rollLooks = 1, canRoll = null }) {
    Object.assign(this, { w, h, fixedTs: ts, preferTs, hand, stimp, maxFrames, reader, onPutt, onBall, alts, roi, stillLooks, rollLooks, canRoll, roiMiss: 0 });
    this.frames = []; this.ball = null; this.cand = null; this.lastCheck = -1e9; this.ref = null; this.pending = null; this.putts = [];
  }
  _region(gray, b) {
    const rr = b.r * 0.6, out = [];
    for (let y = Math.floor(b.y - rr); y <= b.y + rr; y++) for (let x = Math.floor(b.x - rr); x <= b.x + rr; x++)
      if (x >= 0 && y >= 0 && x < this.w && y < this.h) out.push(gray[y * this.w + x]);
    return out;
  }
  push(t, gray, crop = null) {
    const F = this.frames; F.push({ t, gray, crop });
    if (!this.t0Seen) { this.t0Seen = true; (this.log ||= []).push(['first', +t.toFixed(2)]); }
    if (F.length > this.maxFrames && !this.pending) F.shift();
    const tsGuess = this.fixedTs || this.preferTs || 1;
    if (!this.ball) {
      if (t - this.lastCheck < 0.08 * tsGuess) return;
      if (this.cooldown && t < this.cooldown) return; // right after a putt the last ball may still be rolling
      this.lastCheck = t;
      // every ball-like spot is followed; the first that lies still for 5 looks (~0.4 s) is the ball.
      // (Following only the best one fails when two spots take turns being "best": ball and putter.)
      let cs = findBallCandidates(gray, this.w, this.h, { expect: this.expectR, roi: this.roi, max: 6 });
      // the ball spot is a preference, not a wall: after ~2 s with no ball in it, look everywhere
      if (this.roi) { if (cs.length) this.roiMiss = 0; else if (++this.roiMiss > 25) cs = findBallCandidates(gray, this.w, this.h, { expect: this.expectR, max: 6 }); }
      const next = [], used = new Set();
      for (const c of cs) {
        const o = (this.cands || []).find(q => !used.has(q.id) && Math.hypot(q.x - c.x, q.y - c.y) < Math.max(q.r, c.r) * 0.5);
        if (o) used.add(o.id);
        next.push(o ? { x: c.x, y: c.y, r: (o.r * o.n + c.r) / (o.n + 1), n: o.n + 1, sc: (o.sc * o.n + c.score) / (o.n + 1), id: o.id } : { x: c.x, y: c.y, r: c.r, n: 1, sc: c.score, id: Math.random() });
      }
      for (const q of this.cands || []) if (q.n >= 2 && !next.some(z => z.id === q.id) && (q.miss || 0) < 2) next.push({ ...q, miss: (q.miss || 0) + 1 }); // one missed look is OK
      for (const q of next) if (cs.some(c => Math.hypot(q.x - c.x, q.y - c.y) < q.r * 0.5)) q.miss = 0;
      this.cands = next;
      const ok = next.filter(q => q.n >= (this.stillLooks || 5) && !q.miss).sort((p, q) => q.sc - p.sc);
      if (ok.length) {
        const b = ok[0];
        this.ball = { x: b.x, y: b.y, r: b.r, since: t }; (this.log ||= []).push(['ball', +t.toFixed(2)]); this.ref = this._region(gray, this.ball); this.cands = [];
        if (this.alts) this.altList = ok.slice(1).map(q => ({ x: q.x, y: q.y, r: q.r, n: q.n, since: t, ref: this._region(gray, q) }));
        this.onBall && this.onBall(this.ball, gray);
      }
      return;
    }
    if (!this.pending) {
      // median change: a drawn line through the ball that changes colour is not the ball moving
      // the ball area must stay changed for 3 looks in a row (a putter or a foot passing by is brief)
      const cur = this._region(gray, this.ball);
      this.chg = cur.length && medDiff(cur, this.ref) > 40 ? (this.chg || 0) + 1 : 0;
      if (this.chg === 1) this.chgK = { t, k: F.length - 1 };
      if (this.chg >= (this.rollLooks || 1)) {
        this.chg = 0;
        // live: a change at the ball counts only after the putter was set at the ball (see canRoll).
        // Otherwise it was the ball being placed or moved by hand / foot: take it as a new ball.
        if (this.canRoll && !this.canRoll(t)) { (this.log ||= []).push(['moved', +t.toFixed(2)]); this.ball = null; this.cands = []; return; }
        this.pending = { ...this.chgK }; (this.log ||= []).push(['roll', +this.chgK.t.toFixed(2)]); return;
      }
      // imports: other round, still, bright things may be the real ball (app logos, mat dots, a
      // second ball). Watch them too; the one that rolls away is the ball.
      if (this.alts) {
        if (t - (this.altT ?? -1e9) >= 0.25 * tsGuess) {
          this.altT = t;
          const seen = findBallCandidates(gray, this.w, this.h, { expect: this.expectR, max: 6 }).filter(c => Math.hypot(c.x - this.ball.x, c.y - this.ball.y) > this.ball.r * 2);
          const next = [];
          for (const c of seen) {
            const old = (this.altList || []).find(a => Math.hypot(a.x - c.x, a.y - c.y) < c.r * 0.4);
            next.push(old ? { ...old, n: old.n + 1 } : { x: c.x, y: c.y, r: c.r, n: 1, since: t, ref: this._region(gray, c) });
          }
          // keep a watched one that is covered or gone right now: that may be the stroke
          for (const a of this.altList || []) if (a.n >= 3 && !next.includes(a) && !next.some(q => q.since === a.since)) next.push({ ...a, miss: (a.miss || 0) + 1 });
          this.altList = next.filter(a => (a.miss || 0) < 8).slice(0, 8);
        }
        for (const a of this.altList || []) {
          if (a.n < 3) continue;
          const cur2 = this._region(gray, a);
          if (cur2.length && medDiff(cur2, a.ref) > 40) {
            this.ball = { x: a.x, y: a.y, r: a.r, since: a.since }; this.ref = a.ref; this.altList = [];
            this.pending = { t, k: F.length - 1 }; (this.log ||= []).push(['roll*', +t.toFixed(2)]); return;
          }
        }
      }
      return;
    }
    if (t - this.pending.t >= 1.0 * tsGuess) this._finish();
  }
  flush() { if (this.pending) this._finish(); }
  _finish() {
    const F = this.frames, pk = this.pending.k, b = this.ball;
    const keepAlts = (this.altList || []).filter(a => Math.hypot(a.x - b.x, a.y - b.y) > b.r * 2);
    this.pending = null; this.ball = null; this.cand = null; this.cands = []; this.altList = [];
    // start of the slice: the last frame where the ball was confirmed at rest, minus a little,
    // then back to the last quiet moment with the putter near the ball (address)
    let s0 = 0;
    for (let k = pk - 1; k > 0; k--) if (F[k].t < b.since - 1e-9) { s0 = k; break; }
    const slice = F.slice(Math.max(0, s0 - 2));
    const known = { x: b.x, y: b.y, r: b.r };
    let res = analyzeOverhead(slice, this.w, this.h, { ts: 1, hand: this.hand, stimp: this.stimp, ball: known });
    let ts = this.fixedTs || 1;
    if (res.ok && !this.fixedTs) { ts = pickOverheadTs(res.metrics.totalTime, this.preferTs); if (ts !== 1) res = analyzeOverhead(slice, this.w, this.h, { ts, hand: this.hand, stimp: this.stimp, ball: known }); }
    if (res.ok && this.reader) {
      const rd = this.reader;
      addMarkerFace(res, slice, (g, w, h, roi) => {
        const f = slice.find(x => x.gray === g); const c = f && f.crop;
                if (!c) return rd(g, w, h, roi);
        return rd(c.gray, c.w, c.h, roi ? { x: (roi.x - c.x0) * c.s, y: (roi.y - c.y0) * c.s, half: roi.half * c.s } : null);
      });
    }
    // the ball must really have left its spot: something only passed over it (a foot, the putter
    // at address, a shadow) when the ball is still there at the end
    if (res.ok) {
      const last = slice[slice.length - 1].gray, still = findBall(last, this.w, this.h, b);
      const rolled = (res.ballTrack || []).some(p => Math.hypot(p.x * this.w - b.x, p.y * this.h - b.y) > b.r * 1.5);
      if (still && Math.hypot(still.x - b.x, still.y - b.y) < b.r * 0.5 && !rolled) {
        res = { ok: false, reason: 'ball did not move' };
        // keep watching the same ball
        this.ball = { ...b, since: slice[slice.length - 1].t }; this.ref = this._region(last, this.ball);
      }
    }
    if (!res.ok) (this.fails ||= []).push({ t: this.frames[pk]?.t, reason: res.reason, n: slice.length });
    // imports: the spot we watched was not the ball (it was the putter head: it "moved" but nothing
    // rolled). Keep watching the other still spots; the real ball rolls later.
    if (!res.ok && this.alts && keepAlts.length && !this.ball) {
      const a = keepAlts.shift();
      this.ball = { x: a.x, y: a.y, r: a.r, since: a.since }; this.ref = a.ref; this.altList = keepAlts;
      (this.log ||= []).push(['ball*', +F[F.length - 1].t.toFixed(2)]);
      return; // keep the frames: the stroke is still to come
    }
    if (res.ok) this.expectR = this.expectR ? this.expectR * 0.7 + b.r * 0.3 : b.r;
    if (res.ok) {
      res.ts = ts; res.t0 = slice[0].t; res.t1 = slice[slice.length - 1].t;
      this.putts.push(res); this.onPutt && this.onPutt(res, slice);
      this.cooldown = slice[slice.length - 1].t + 0.5 * ts;
      if (!this.fixedTs) this.preferTs = this.preferTs || ts;
    }
    // keep only the newest frames
    this.frames = F.slice(-3);
  }
}

// Putting mats have printed straight lines (aim lines, edges). Find the strongest straight line near
// the ball: it gives the target line without any tapping. Hough transform on edge pixels.
// Returns { ux, uy, votes } (unit direction in pixels) or null.
export function findMatLine(gray, w, h, ball = null) {
  const T = 180, dr = 2, R = Math.ceil(Math.hypot(w, h) / dr), acc = new Uint32Array(T * (2 * R + 1));
  const cs = new Float32Array(T), sn = new Float32Array(T);
  for (let a = 0; a < T; a++) { cs[a] = Math.cos(a * Math.PI / T); sn[a] = Math.sin(a * Math.PI / T); }
  // strong edges (Sobel); each edge votes only near its own orientation
  let n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const gx = (gray[i - w + 1] + 2 * gray[i + 1] + gray[i + w + 1]) - (gray[i - w - 1] + 2 * gray[i - 1] + gray[i + w - 1]);
    const gy = (gray[i + w - 1] + 2 * gray[i + w] + gray[i + w + 1]) - (gray[i - w - 1] + 2 * gray[i - w] + gray[i - w + 1]);
    if (gx * gx + gy * gy < 200 * 200) continue;
    if (ball && Math.hypot(x - ball.x, y - ball.y) < ball.r * 2.5) continue; // not the ball's own edge
    n++;
    const a0 = Math.round(((Math.atan2(gy, gx) + 2 * Math.PI) % Math.PI) / Math.PI * T);
    for (let d = -6; d <= 6; d++) { const a = ((a0 + d) % T + T) % T, r = Math.round((x * cs[a] + y * sn[a]) / dr) + R; acc[a * (2 * R + 1) + r]++; }
  }
  if (n < 50) return null;
  let best = null;
  for (let a = 0; a < T; a++) for (let r = 0; r <= 2 * R; r++) {
    const o = a * (2 * R + 1), v = acc[o + r] + (r > 0 ? acc[o + r - 1] : 0) + (r < 2 * R ? acc[o + r + 1] : 0); if (v < 40) continue;
    const rho = (r - R) * dr;
    // near the ball counts double: the aim line under the ball is the one we want
    const dBall = ball ? Math.abs(ball.x * cs[a] + ball.y * sn[a] - rho) : 0;
    const score = v * (ball ? (dBall < ball.r * 4 ? 2 : dBall < Math.min(w, h) * 0.25 ? 1 : 0.3) : 1);
    if (!best || score > best.score) best = { a, rho, v, score };
  }
  if (!best) return null;
  let ang = best.a * Math.PI / T; // normal direction; the line runs at ang + 90°
  // refine (3 rounds): straight-line fit (PCA) through the edge pixels close to the line
  let rho = best.rho, fit = null;
  for (let round = 0; round < 5; round++) {
    let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, m = 0;
    const nx0 = Math.cos(ang), ny0 = Math.sin(ang), band = [12, 8, 5, 3, 3][round];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      if (Math.abs(x * nx0 + y * ny0 - rho) > band) continue;
      const i = y * w + x, gx = gray[i + 1] - gray[i - 1], gy = gray[i + w] - gray[i - w];
      if (gx * gx + gy * gy < 50 * 50) continue;
      if (ball && Math.hypot(x - ball.x, y - ball.y) < ball.r * 2.5) continue;
      m++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
    }
    if (m <= 20) break;
    const mx = sx / m, my = sy / m, cxx = sxx / m - mx * mx, cyy = syy / m - my * my, cxy = sxy / m - mx * my;
    const dir = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
    ang = dir + Math.PI / 2; rho = mx * Math.cos(ang) + my * Math.sin(ang);
    fit = { ux: Math.cos(dir), uy: Math.sin(dir), votes: best.v, rho, nx: Math.cos(ang), ny: Math.sin(ang) };
  }
  if (fit) return fit;
  return { ux: -Math.sin(ang), uy: Math.cos(ang), votes: best.v, rho: best.rho, nx: Math.cos(ang), ny: Math.sin(ang) };
}
