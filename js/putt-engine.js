// Putting engine (face-on camera, body tracking). Pure functions, testable in Node.
// Frames: [{ t, lm: [x,y,v]*33 }] (MediaPipe pose, normalised). ar = width/height.
// The stroke is read from the HANDS moving along the target line (left-right in a face-on view).

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const DEG = 180 / Math.PI;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function median(arr) {
  const a = arr.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return NaN;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
function med3(arr) {
  return arr.map((v, i) => i && i < arr.length - 1 ? [arr[i - 1], v, arr[i + 1]].sort((a, b) => a - b)[1] : v);
}
function smooth3(arr) {
  return arr.map((v, i) => i && i < arr.length - 1 ? (arr[i - 1] + 2 * v + arr[i + 1]) / 4 : v);
}

// signals: p = hand position along the target line (shoulder widths, + = toward the target)
export function preparePutt(frames, ar = 9 / 16, { hand = 'R' } = {}) {
  const n = frames.length;
  const P = (f, i) => ({ x: f.lm[i * 3] * ar, y: f.lm[i * 3 + 1], v: f.lm[i * 3 + 2] });
  const t = frames.map(f => f.t);
  const sw = median(frames.map(f => Math.abs(P(f, 11).x - P(f, 12).x))) || 0.08;
  const lead = hand === 'R' ? 11 : 12, trail = hand === 'R' ? 12 : 11;
  const dir = Math.sign(median(frames.map(f => P(f, lead).x - P(f, trail).x))) || 1;
  const handsRaw = frames.map(f => mid(P(f, 15), P(f, 16)));
  const dts = []; for (let i = 1; i < n; i++) dts.push(t[i] - t[i - 1]);
  const fps = 1 / (median(dts) || 1 / 30);
  let px = med3(handsRaw.map(h => h.x * dir / sw));
  if (fps >= 20) px = smooth3(px);
  const v = px.map((_, i) => {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dt = t[b] - t[a];
    return dt > 0 ? (px[b] - px[a]) / dt : 0;
  });
  const at = (i, k) => { // landmark averaged over i-1..i+1
    let x = 0, y = 0, c = 0;
    for (let j = Math.max(0, i - 1); j <= Math.min(n - 1, i + 1); j++) { const p = P(frames[j], k); x += p.x; y += p.y; c++; }
    return { x: x / c, y: y / c };
  };
  return { n, t, p: px, v, sw, dir, fps, at, ar, P: (i, k) => P(frames[i], k) };
}

// Find putting strokes: still at address -> back -> forward through the address point -> finish.
// ts = time scale for slowed videos.
export function findPutts(frames, ar, { ts = 1, hand = 'R', minBack = 0.05 } = {}) {
  if (frames.length < 10) return [];
  const S = preparePutt(frames, ar, { hand });
  const { n, t, p, v } = S;
  const out = [];
  let skipUntil = -Infinity;
  for (let i = 1; i < n - 1; i++) {
    if (t[i] < skipUntil) continue;
    // local minimum of position (end of backstroke) within +-0.15 s
    let isMin = true;
    for (let k = i - 1; k >= 0 && t[i] - t[k] <= 0.15 * ts; k--) if (p[k] < p[i]) { isMin = false; break; }
    if (isMin) for (let k = i + 1; k < n && t[k] - t[i] <= 0.15 * ts; k++) if (p[k] < p[i]) { isMin = false; break; }
    if (!isMin) continue;
    const seg = segmentPutt(S, i, ts, minBack);
    if (!seg) continue;
    out.push(seg);
    skipUntil = t[seg.finish] + 0.4 * ts;
  }
  return out;
}

export function segmentPutt(S, topGuess, ts = 1, minBack = 0.05) {
  const { n, t, p, v } = S;
  // address: the stillest stretch in the 3 s before the backstroke ends, above the top position
  let best = -1, bestScore = Infinity;
  for (let k = topGuess - 1; k >= 0 && t[topGuess] - t[k] <= 3 * ts; k--) {
    if (p[k] - p[topGuess] < minBack) continue;
    // stillness over ~0.25 s around k
    let m = 0, c = 0;
    for (let j = k; j >= 0 && t[k] - t[j] <= 0.25 * ts; j--) { m = Math.max(m, Math.abs(v[j])); c++; }
    if (c < 2) continue;
    const score = m + (t[topGuess] - t[k]) * 0.02; // prefer still, and closer to the stroke
    if (score < bestScore) { bestScore = score; best = k; }
  }
  if (best < 0) return null;
  const pA = median(Array.from({ length: Math.min(5, best + 1) }, (_, j) => p[best - j]));
  const back = pA - p[topGuess];
  if (back < minBack) return null;
  // still enough at address? (rejects random arm movement)
  let stillMax = 0;
  for (let j = best; j >= 0 && t[best] - t[j] <= 0.25 * ts; j--) stillMax = Math.max(stillMax, Math.abs(v[j]));
  // takeaway: last frame near the address position before the backstroke
  const eps = Math.max(0.006, 0.04 * back);
  let takeaway = -1;
  for (let k = topGuess - 1; k >= best; k--) if (p[k] >= pA - eps) { takeaway = k; break; }
  if (takeaway < 0) return null;
  // top: middle of the flat bottom (frames within 3% of the backstroke length of the minimum)
  let a = topGuess, b = topGuess;
  while (a > takeaway && p[a - 1] <= p[topGuess] + 0.03 * back) a--;
  while (b < n - 1 && p[b + 1] <= p[topGuess] + 0.03 * back) b++;
  const top = Math.round((a + b) / 2);
  // impact: hands back to the address position (sub-frame interpolation)
  let impact = -1;
  for (let k = top + 1; k < n && t[k] - t[top] <= 1.5 * ts; k++) if (p[k] >= pA) { impact = k; break; }
  if (impact < 0) return null;
  const u = p[impact] !== p[impact - 1] ? clamp((pA - p[impact - 1]) / (p[impact] - p[impact - 1]), 0, 1) : 1;
  const tImpact = t[impact - 1] + u * (t[impact] - t[impact - 1]);
  // finish: furthest forward point within 1.2 s
  let finish = impact;
  for (let k = impact + 1; k < n && t[k] - t[impact] <= 1.2 * ts; k++) if (p[k] > p[finish]) finish = k;
  const backTime = (t[top] - t[takeaway]) / ts, fwdTime = (tImpact - t[top]) / ts;
  if (backTime < 0.12 || backTime > 3 || fwdTime < 0.08 || fwdTime > 1.5) return null;
  let peak = 0;
  for (let k = top; k <= impact; k++) peak = Math.max(peak, v[k]);
  if (stillMax > 0.6 * peak) return null; // was not standing still at address
  const through = p[finish] - pA;
  if (through < 0.25 * back && t[n - 1] - t[impact] > 0.3 * ts) return null; // no real follow-through: not a stroke
  return { address: best, takeaway, top, impact, finish, ts, pA,
    times: { address: t[best], takeaway: t[takeaway], top: t[top], impact: tImpact, finish: t[finish] } };
}

export const PUTT_POSITIONS = [['address', 'Address'], ['top', 'Top of backstroke'], ['impact', 'Impact'], ['finish', 'Finish']];

export function analyzePutt(frames, ar, seg, { hand = 'R' } = {}) {
  const S = preparePutt(frames, ar, { hand });
  const { t, p, v, sw, at } = S;
  const m = {};
  const ts = seg.ts || 1;
  m.backTime = (seg.times.top - seg.times.takeaway) / ts;
  m.fwdTime = (seg.times.impact - seg.times.top) / ts;
  m.rhythm = m.backTime / m.fwdTime;
  m.totalTime = m.backTime + m.fwdTime;
  m.backLen = seg.pA - p[seg.top];                 // shoulder widths
  m.throughLen = p[seg.finish] - seg.pA;
  m.lenRatio = m.throughLen / m.backLen;
  // acceleration: hand speed at impact vs the fastest point of the forward stroke before impact
  let peak = 0, peakK = seg.top;
  for (let k = seg.top; k < seg.impact; k++) if (v[k] > peak) { peak = v[k]; peakK = k; }
  const vImp = Math.max(v[seg.impact - 1] || 0, v[seg.impact] || 0);
  m.accel = peak > 0 ? Math.min(1.5, vImp / peak) : 1;
  // head, hips: biggest move from address until just after impact (shoulder widths)
  const A = { nose: at(seg.address, 0), hip: mid(at(seg.address, 23), at(seg.address, 24)) };
  let head = 0, hip = 0, headY = 0;
  for (let k = seg.takeaway; k < t.length && t[k] <= seg.times.impact + 0.3 * ts; k++) {
    const nz = at(k, 0), hp = mid(at(k, 23), at(k, 24));
    head = Math.max(head, Math.hypot(nz.x - A.nose.x, nz.y - A.nose.y));
    headY = Math.min(headY, nz.y - A.nose.y); // negative = head lifted
    hip = Math.max(hip, Math.abs(hp.x - A.hip.x));
  }
  m.headMove = head / sw; m.headLift = -headY / sw; m.hipSway = hip / sw;
  // shoulder rock vs arms/hands: does the shoulder line tilt as much as the arm triangle swings?
  const wrap = d => ((d + 540) % 360) - 180;
  const tilt = i => { const a = at(i, 11), b = at(i, 12); return Math.atan2(b.y - a.y, b.x - a.x) * DEG; };
  const pend = i => { const s = mid(at(i, 11), at(i, 12)), h = mid(at(i, 15), at(i, 16)); return Math.atan2(h.x - s.x, h.y - s.y) * DEG; };
  const dTilt = Math.abs(wrap(tilt(seg.top) - tilt(seg.address))), dPend = Math.abs(wrap(pend(seg.top) - pend(seg.address)));
  m.shoulderRock = dTilt;
  if (dPend > 1.5) m.shoulderShare = clamp(dTilt / dPend, 0, 2);
  for (const k of Object.keys(m)) if (!Number.isFinite(m[k])) delete m[k];
  return { view: 'face-on', kind: 'putt', metrics: m };
}

// Good ranges (Tour references: backstroke ~0.6 s, forward ~0.3 s, ~2:1, ~0.9 s to impact)
export const PUTT_METRICS = {
  rhythm: { label: 'Rhythm (back : through)', ideal: [1.8, 2.3], unit: ':1', dp: 1 },
  totalTime: { label: 'Time to impact', ideal: [0.8, 1.0], unit: 's', dp: 2 },
  backTime: { label: 'Backstroke time', ideal: [0.5, 0.7], unit: 's', dp: 2 },
  fwdTime: { label: 'Forward stroke time', ideal: [0.26, 0.36], unit: 's', dp: 2 },
  backLen: { label: 'Backstroke length (hands)', ideal: [0.05, 1.5], unit: 'sw', dp: 0 },
  throughLen: { label: 'Through length (hands)', ideal: [0.05, 2], unit: 'sw', dp: 0 },
  lenRatio: { label: 'Through : back length', ideal: [0.8, 1.4], unit: '×', dp: 2 },
  accel: { label: 'Speed at impact (vs peak)', ideal: [0.92, 1.5], unit: '%', dp: 0 },
  headMove: { label: 'Head movement', ideal: [0, 0.06], unit: 'sw', dp: 1 },
  headLift: { label: 'Head lift (peeking)', ideal: [-0.03, 0.04], unit: 'sw', dp: 1 },
  hipSway: { label: 'Lower body sway', ideal: [0, 0.05], unit: 'sw', dp: 1 },
  shoulderRock: { label: 'Shoulder rock', ideal: [3, 30], unit: '°', dp: 0 },
  shoulderShare: { label: 'Shoulders vs hands', ideal: [0.6, 1.6], unit: '×', dp: 2 },
};
export function puttStatus(key, v) {
  const M = PUTT_METRICS[key]; if (!M || !Number.isFinite(v)) return 'na';
  const [lo, hi] = M.ideal, span = hi - lo || 1;
  if (v >= lo && v <= hi) return 'good';
  return ((v < lo ? lo - v : v - hi) / span) < 0.5 ? 'warn' : 'bad';
}

// Session consistency: the key amateur measure (Tour players keep the stroke TIME the same).
export function puttConsistency(putts) {
  const sd = arr => { const a = arr.filter(Number.isFinite); if (a.length < 2) return NaN; const m = a.reduce((x, y) => x + y) / a.length; return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
  const val = k => putts.map(p => p.metrics && p.metrics[k]);
  const mean = arr => { const a = arr.filter(Number.isFinite); return a.length ? a.reduce((x, y) => x + y) / a.length : NaN; };
  return {
    n: putts.length,
    totalTimeMean: mean(val('totalTime')), totalTimeSd: sd(val('totalTime')),
    rhythmMean: mean(val('rhythm')), rhythmSd: sd(val('rhythm')),
    startDirSd: sd(val('startDir')), faceSd: sd(val('faceAngle')),
  };
}

// A standing golfer seen from the front or from behind: shoulders and hips seen, hips BELOW the
// shoulders and the head ABOVE them. An overhead camera that sees the golfer from above often gives
// a "ghost" body that is upside down (hips above the shoulders) — that is not a body view.
export function isUprightBody(lm) {
  if (!lm) return false;
  const vis = [11, 12, 23, 24].reduce((a, i) => a + lm[i * 3 + 2], 0) / 4;
  if (vis <= 0.5) return false;
  const sh = (lm[34] + lm[37]) / 2, hip = (lm[70] + lm[73]) / 2, nose = lm[1];
  return hip - sh > 0.08 && nose < sh - 0.005;
}
// Full swing, not a putt: on an upright body both hands go above both shoulders (putts never do).
export function fullSwingFrames(frames) {
  let n = 0;
  for (const f of frames) {
    const lm = f.lm; if (!isUprightBody(lm)) continue;
    const sh = Math.min(lm[34], lm[37]);
    if (lm[46] < sh - 0.01 && lm[49] < sh - 0.01) n++;
  }
  return n;
}
