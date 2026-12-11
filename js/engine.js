// Swing engine: pure functions (no DOM) so it can be unit-tested in Node.
// Frames: [{ t: seconds, lm: [x0,y0,v0, x1,y1,v1, ... 33 landmarks] }] with
// x,y normalised 0..1 (MediaPipe image coords, y down). `ar` = width/height.

export const LM = {
  nose: 0, ls: 11, rs: 12, le: 13, re: 14, lw: 15, rw: 16,
  lh: 23, rh: 24, lk: 25, rk: 26, la: 27, ra: 28, lheel: 29, rheel: 30,
};
const DEG = 180 / Math.PI;

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export function median(arr) {
  const a = arr.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return NaN;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
function angle(a, b, c) { // angle at b, degrees
  const v1 = { x: a.x - b.x, y: a.y - b.y }, v2 = { x: c.x - b.x, y: c.y - b.y };
  const d = Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y);
  if (!d) return NaN;
  return Math.acos(clamp((v1.x * v2.x + v1.y * v2.y) / d, -1, 1)) * DEG;
}

// ---------- signal preparation ----------
// Median filter kills single-frame glitches (wrists jumping during the fast downswing),
// then a light moving average removes jitter.
function medianFilter(arr, w = 2) {
  const n = arr.length, out = new Array(n);
  for (let i = 0; i < n; i++) {
    const xs = [], ys = [];
    for (let k = Math.max(0, i - w); k <= Math.min(n - 1, i + w); k++) { xs.push(arr[k].x); ys.push(arr[k].y); }
    xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
    out[i] = { x: xs[xs.length >> 1], y: ys[ys.length >> 1] };
  }
  return out;
}
function movingAvg(arr) {
  const n = arr.length;
  return arr.map((_, i) => {
    let x = 0, y = 0, c = 0;
    for (let k = Math.max(0, i - 1); k <= Math.min(n - 1, i + 1); k++) { x += arr[k].x; y += arr[k].y; c++; }
    return { x: x / c, y: y / c };
  });
}

export function prepare(frames, ar = 9 / 16) {
  const n = frames.length;
  const pt = (f, i) => ({ x: f.lm[i * 3] * ar, y: f.lm[i * 3 + 1], v: f.lm[i * 3 + 2] });
  const t = frames.map(f => f.t);
  const handsRaw = [], hpRaw = [], shRaw = [], torso = [];
  for (const f of frames) {
    const sh = mid(pt(f, LM.ls), pt(f, LM.rs));
    const hp = mid(pt(f, LM.lh), pt(f, LM.rh));
    shRaw.push(sh); hpRaw.push(hp);
    handsRaw.push(mid(pt(f, LM.lw), pt(f, LM.rw)));
    torso.push(dist(sh, hp));
  }
  const T = median(torso) || 0.25;
  // filter strength adapts to the pose frame rate: at low fps the downswing is only 3-4 frames
  const dts = []; for (let i = 1; i < n; i++) dts.push(t[i] - t[i - 1]);
  const fps = 1 / (median(dts) || 1 / 30);
  const filt = fps >= 24 ? a => movingAvg(medianFilter(a, 2)) : fps >= 16 ? a => medianFilter(a, 1).map((p, i, arr) => i && i < arr.length - 1 ? { x: (arr[i - 1].x + 2 * p.x + arr[i + 1].x) / 4, y: (arr[i - 1].y + 2 * p.y + arr[i + 1].y) / 4 } : p) : a => medianFilter(a, 1);
  const hands = filt(handsRaw), hp = movingAvg(medianFilter(hpRaw, 2)), sh = filt(shRaw);
  const h = hands.map((p, i) => (hp[i].y - p.y) / T); // hand height in torso units (0 = hip level)
  const spd = hands.map((p, i) => { // hand speed, torso lengths per second, over a ~5-frame window
    const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2);
    const dt = t[b] - t[a];
    return dt > 0 ? dist(hands[b], hands[a]) / T / dt : 0;
  });
  const at = (i, lm) => { // landmark averaged over i-1..i+1
    let x = 0, y = 0, v = 0, c = 0;
    for (let k = Math.max(0, i - 1); k <= Math.min(n - 1, i + 1); k++) {
      const p = pt(frames[k], lm); x += p.x; y += p.y; v += p.v; c++;
    }
    return { x: x / c, y: y / c, v: v / c };
  };
  return { n, t, T, h, spd, hands, hp, sh, at, ar, fps };
}

// ---------- swing finding ----------
// A swing = hands rise from a low, fairly still address to a high top, then drop fast to impact.
// All thresholds are relative to the swing's own range, so body size, camera distance and
// angle don't matter. ts = time scale (1 real-time, 4/8 for slowed Slo-Mo exports).
export function findSwings(frames, ar, { ts = 1 } = {}) {
  if (frames.length < 8) return [];
  const S = prepare(frames, ar);
  const { t, h, n } = S;
  const swings = [];
  let skipUntil = -Infinity;
  for (let i = 1; i < n - 1; i++) {
    if (t[i] < skipUntil || h[i] < 0.15) continue;
    let isMax = true;
    for (let k = i - 1; k >= 0 && t[i] - t[k] <= 0.3 * ts; k--) if (h[k] > h[i]) { isMax = false; break; }
    if (isMax) for (let k = i + 1; k < n && t[k] - t[i] <= 0.3 * ts; k++) if (h[k] > h[i]) { isMax = false; break; }
    if (!isMax) continue;
    let lowB = Infinity, lowA = Infinity;
    for (let k = i - 1; k >= 0 && t[i] - t[k] <= 3 * ts; k--) lowB = Math.min(lowB, h[k]);
    for (let k = i + 1; k < n && t[k] - t[i] <= 1.0 * ts; k++) lowA = Math.min(lowA, h[k]);
    const range = h[i] - lowB;
    if (!(range >= 0.8) || !(h[i] - lowA >= 0.45 * range)) continue;
    const seg = segment(S, i, ts);
    if (!seg) continue;
    swings.push(seg);
    let e = seg.finish;
    const hiLevel = h[seg.impact] + 0.4 * (h[seg.finish] - h[seg.impact]);
    while (e < n - 1 && h[e] > hiLevel) e++;
    skipUntil = t[e] + 0.3 * ts;
  }
  return swings;
}

// Sub-frame time where h crosses `level` between frames k-1 and k.
function crossTime(t, h, k, level) {
  if (k <= 0) return t[k];
  const a = h[k - 1], b = h[k];
  if (a === b) return t[k];
  const u = clamp((level - a) / (b - a), 0, 1);
  return t[k - 1] + u * (t[k] - t[k - 1]);
}

// Locate the 9 key positions around a backswing top index.
export function segment(S, topGuess, ts = 1) {
  const { t, h, spd, hands, T, n } = S;
  let top = topGuess;
  // low level in the 3 s before the top
  let lowB = Infinity;
  for (let k = topGuess - 1; k >= 0 && t[topGuess] - t[k] <= 3 * ts; k--) lowB = Math.min(lowB, h[k]);
  const range = h[top] - lowB;
  const lowZone = lowB + 0.3 * range;
  // end of the low run right before the backswing
  let k1 = -1;
  for (let k = top - 1; k >= 0 && t[top] - t[k] <= 3 * ts; k--) if (h[k] < lowZone) { k1 = k; break; }
  if (k1 < 0) return null;
  // address reference = median hand position over the stillest frames of the low run
  const lowRun = [];
  for (let k = k1; k >= 0 && t[k1] - t[k] <= 1.5 * ts && h[k] < lowZone; k--) lowRun.push(k);
  const spdCut = median(lowRun.map(k => spd[k])) * 1.1;
  const still = lowRun.filter(k => spd[k] <= spdCut);
  const A = { x: median(still.map(k => hands[k].x)), y: median(still.map(k => hands[k].y)) };
  // takeaway = last moment the hands were still at the address position before leaving for good
  let takeaway = -1;
  for (let k = top - 1; k >= 0 && t[top] - t[k] <= 3 * ts; k--) if (dist(hands[k], A) / T < 0.1) { takeaway = k; break; }
  if (takeaway < 0) return null;
  let address = takeaway;
  for (let k = takeaway; k >= 0 && t[takeaway] - t[k] <= 0.5 * ts; k--) if (spd[k] <= spdCut && dist(hands[k], A) / T < 0.1) { address = k; if (t[takeaway] - t[k] >= 0.15 * ts) break; }
  for (let k = takeaway; k < n && t[k] <= t[topGuess] + 0.3 * ts; k++) if (h[k] > h[top]) top = k;
  // The top = where the downswing starts: the last slow frame on the high plateau before the
  // hands accelerate down (the club is still setting while the hands hover, so this matches the
  // club's top better than the hands' highest point). Hover time is reported as "pause at top".
  let topArrive = top;
  {
    const hi = h[top] - 0.15 * (h[top] - lowB);
    let a = top, b = top;
    while (a > takeaway && h[a - 1] >= hi) a--;
    while (b < n - 1 && h[b + 1] >= hi) b++;
    let peak = 0, minS = Infinity;
    for (let k = b; k < n && t[k] - t[b] <= 1.0 * ts; k++) peak = Math.max(peak, spd[k]);
    for (let k = a; k <= b; k++) minS = Math.min(minS, spd[k]);
    const thr = Math.max(2 * minS, 0.15 * peak);
    let last = -1, first = -1;
    for (let k = a; k <= b; k++) if (spd[k] <= thr) { if (first < 0) first = k; last = k; }
    if (last >= 0) { top = last; topArrive = first; }
  }
  if (t[top] - t[k1] > 1.5 * ts) return null; // hands sat high for long: a held finish, not a backswing
  const hA = h[address];
  const rng = h[top] - hA;
  if (rng < 0.8) return null;
  // impact: hands back down to address height (sub-frame timing by interpolation)
  const win = k => k < n && t[k] - t[top] <= 1.0 * ts;
  let impact = -1, impLevel = hA + 0.05 * rng;
  for (let k = top + 1; win(k); k++) if (h[k] <= impLevel) { impact = k; break; }
  if (impact < 0) { impLevel = hA + 0.2 * rng; for (let k = top + 1; win(k); k++) if (h[k] <= impLevel) { impact = k; break; } }
  if (impact < 0) {
    let b = -1;
    for (let k = top + 1; win(k); k++) if (b < 0 || h[k] < h[b]) b = k;
    if (b < 0 || h[b] > hA + 0.6 * rng) return null;
    impact = b; impLevel = h[b];
  }
  // lowest hand point just after the impact crossing: best frame for impact body measurements
  let impactLow = impact;
  for (let k = impact + 1; k < n && t[k] - t[impact] <= 0.12 * ts; k++) if (h[k] < h[impactLow]) impactLow = k;
  let finish = impact;
  for (let k = impact + 1; k < n && t[k] - t[impact] <= 1.5 * ts; k++) if (h[k] > h[finish]) finish = k;
  const firstAfter = (from, to, pred) => { for (let k = from; k <= to; k++) if (pred(k)) return k; return -1; };
  const fix = (v, a, b) => (v < 0 ? Math.round((a + b) / 2) : v);
  const pos = {
    address, takeaway,
    halfBack: fix(firstAfter(takeaway, top, k => h[k] >= hA + 0.35 * rng), takeaway, top),
    armParallel: fix(firstAfter(takeaway, top, k => h[k] >= hA + 0.65 * rng), takeaway, top),
    top,
    halfDown: fix(firstAfter(top, impact, k => h[k] <= hA + 0.45 * rng), top, impact),
    impact,
    followThrough: fix(firstAfter(impact, finish, k => h[k] >= hA + 0.35 * rng), impact, finish),
    finish,
  };
  const times = Object.fromEntries(Object.entries(pos).map(([k, v]) => [k, t[v]]));
  // sub-frame timing for tempo (matters at low pose frame rates)
  if (top > 0 && top < n - 1) {
    const a = h[top - 1], b = h[top], c = h[top + 1], den = a - 2 * b + c;
    const off = den ? clamp(0.5 * (a - c) / den, -0.5, 0.5) : 0;
    times.top = t[top] + off * ((t[top + 1] - t[top - 1]) / 2);
  }
  if (h[impact] <= impLevel) times.impact = crossTime(t, h.map(v => -v), impact, -impLevel);
  const backswing = (times.top - times.takeaway) / ts;
  const downswing = (times.impact - times.top) / ts;
  if (downswing <= 0.06 || downswing > 0.8 || backswing < 0.2 || backswing > 3.5) return null;
  if (downswing > backswing * 1.1) return null; // fast-up / slow-down = follow-through, not a swing
  times.topArrive = t[topArrive];
  return { ...pos, impactLow, ts, times };
}

// ---------- metrics ----------
export const POSITIONS = [
  ['address', 'Address'], ['takeaway', 'Takeaway'], ['halfBack', 'Halfway back'],
  ['armParallel', 'Lead arm parallel'], ['top', 'Top'], ['halfDown', 'Delivery'],
  ['impact', 'Impact'], ['followThrough', 'Follow-through'], ['finish', 'Finish'],
];

export function analyze(frames, ar, seg, { hand = 'R' } = {}) {
  const S = prepare(frames, ar);
  const { at, T, t, h } = S;
  const lead = hand === 'R' ? { s: LM.ls, e: LM.le, w: LM.lw, h: LM.lh, k: LM.lk, a: LM.la }
                            : { s: LM.rs, e: LM.re, w: LM.rw, h: LM.rh, k: LM.rk, a: LM.ra };
  const trail = hand === 'R' ? { s: LM.rs, e: LM.re, w: LM.rw, h: LM.rh, k: LM.rk, a: LM.ra }
                             : { s: LM.ls, e: LM.le, w: LM.lw, h: LM.lh, k: LM.lk, a: LM.la };
  const P = (i, lm) => at(i, lm);
  const mids = i => ({
    sh: mid(P(i, LM.ls), P(i, LM.rs)), hp: mid(P(i, LM.lh), P(i, LM.rh)),
    hands: mid(P(i, LM.lw), P(i, LM.rw)), nose: P(i, LM.nose),
  });
  const a = seg.address, top = seg.top, imp = seg.impactLow ?? seg.impact, fin = seg.finish;
  const A = mids(a), TP = mids(top), I = mids(imp), F = mids(fin);
  const swA = Math.abs(P(a, LM.ls).x - P(a, LM.rs).x);
  const view = swA / T > 0.5 ? 'face-on' : 'down-the-line';
  const m = {};
  m.backswingTime = (seg.times.top - seg.times.takeaway) / seg.ts;
  m.downswingTime = (seg.times.impact - seg.times.top) / seg.ts;
  m.tempo = m.backswingTime / m.downswingTime;
  let hi = top; // highest hand point of the backswing
  for (let k = seg.takeaway; k <= top; k++) if (h[k] > h[hi]) hi = k;
  const HI = mids(hi);
  m.backswingLength = (HI.sh.y - HI.hands.y) / T; // hands above shoulder line at the top
  if (seg.times.topArrive != null) m.pauseTop = (seg.times.top - seg.times.topArrive) / seg.ts;

  if (view === 'face-on') {
    const SW = swA || T * 0.8;
    const dir = Math.sign(P(a, lead.a).x - P(a, trail.a).x) || 1; // +1 = toward target
    m.stanceWidth = Math.abs(P(a, LM.la).x - P(a, LM.ra).x) / SW;
    m.headSwayTop = (TP.nose.x - A.nose.x) * dir / SW;
    m.hipSwayTop = (TP.hp.x - A.hp.x) * dir / SW;
    const shW = i => Math.abs(P(i, LM.ls).x - P(i, LM.rs).x);
    const hpW = i => Math.abs(P(i, LM.lh).x - P(i, LM.rh).x);
    m.shoulderTurn = Math.acos(clamp(shW(top) / shW(a), 0, 1)) * DEG;
    m.hipTurn = Math.acos(clamp(hpW(top) / (hpW(a) || 1e-6), 0, 1)) * DEG;
    m.xFactor = m.shoulderTurn - m.hipTurn;
    m.hipShiftImpact = (I.hp.x - A.hp.x) * dir / SW;
    m.headImpact = (I.nose.x - A.nose.x) * dir / SW;
    m.headHeightImpact = (I.nose.y - A.nose.y) / T; // + = moved down
    m.finishBalance = (F.hp.x - P(a, lead.a).x) * dir / SW; // 0 = hips over lead foot
  } else {
    const bdir = Math.sign(A.hands.x - A.hp.x) || 1; // +1 = toward ball
    const spine = M => Math.atan2(Math.abs(M.sh.x - M.hp.x), M.hp.y - M.sh.y) * DEG;
    m.spineAddress = spine(A);
    m.spineImpact = spine(I);
    m.postureLoss = m.spineAddress - m.spineImpact; // + = stood up
    m.handsReach = (A.hands.x - A.sh.x) * bdir / T; // hands ahead of shoulders toward ball
    const knee = (i, s) => angle(P(i, s.h), P(i, s.k), P(i, s.a));
    m.kneeFlex = median([knee(a, lead), knee(a, trail)]);
    m.trailKneeTop = knee(top, trail);
    m.hipsTowardBall = (I.hp.x - A.hp.x) * bdir / T;
    m.handsOutImpact = (I.hands.x - A.hands.x) * bdir / T;
    m.headTowardBall = (I.nose.x - A.nose.x) * bdir / T;
    m.headHeightTop = (TP.nose.y - A.nose.y) / T;
  }
  for (const k of Object.keys(m)) if (!Number.isFinite(m[k])) delete m[k];
  return { view, metrics: m };
}

// ---------- metric meta: label, unit, ideal range ----------
export const METRICS = {
  tempo: { label: 'Tempo (back : down)', unit: ':1', ideal: [2.7, 3.6], dp: 1 },
  backswingTime: { label: 'Backswing time', unit: 's', ideal: [0.7, 1.0], dp: 2 },
  downswingTime: { label: 'Downswing time', unit: 's', ideal: [0.22, 0.35], dp: 2 },
  backswingLength: { label: 'Hands above shoulders at top', unit: 'torso', ideal: [0.3, 1.0], dp: 2 },
  pauseTop: { label: 'Pause at the top', unit: 's', ideal: [0.0, 0.25], dp: 2 },
  stanceWidth: { label: 'Stance width', unit: '× shoulders', ideal: [0.9, 1.4], dp: 2 },
  headSwayTop: { label: 'Head move at top', unit: '× shoulders', ideal: [-0.15, 0.1], dp: 2 },
  hipSwayTop: { label: 'Hip sway at top', unit: '× shoulders', ideal: [-0.15, 0.08], dp: 2 },
  shoulderTurn: { label: 'Shoulder turn (est., 2D)', unit: '°', ideal: [60, 100], dp: 0 },
  hipTurn: { label: 'Hip turn (est., 2D)', unit: '°', ideal: [25, 55], dp: 0 },
  xFactor: { label: 'X-factor (est., 2D)', unit: '°', ideal: [15, 60], dp: 0 },
  hipShiftImpact: { label: 'Hip shift to target at impact', unit: '× shoulders', ideal: [0.1, 0.4], dp: 2 },
  headImpact: { label: 'Head at impact (+ = ahead)', unit: '× shoulders', ideal: [-0.3, 0.1], dp: 2 },
  headHeightImpact: { label: 'Head drop at impact', unit: 'torso', ideal: [-0.08, 0.1], dp: 2 },
  finishBalance: { label: 'Finish over lead foot', unit: '× shoulders', ideal: [-0.2, 0.3], dp: 2 },
  spineAddress: { label: 'Spine tilt at address', unit: '°', ideal: [24, 45], dp: 0 },
  spineImpact: { label: 'Spine tilt at impact', unit: '°', ideal: [25, 45], dp: 0 },
  postureLoss: { label: 'Posture lost (stood up)', unit: '°', ideal: [-5, 6], dp: 0 },
  handsReach: { label: 'Hands vs shoulders (reach)', unit: 'torso', ideal: [-0.05, 0.22], dp: 2 },
  kneeFlex: { label: 'Knee angle at address', unit: '°', ideal: [145, 166], dp: 0 },
  trailKneeTop: { label: 'Trail knee at top', unit: '°', ideal: [140, 170], dp: 0 },
  hipsTowardBall: { label: 'Hips toward ball at impact', unit: 'torso', ideal: [-0.1, 0.07], dp: 2 },
  handsOutImpact: { label: 'Hands out toward ball', unit: 'torso', ideal: [-0.1, 0.18], dp: 2 },
  headTowardBall: { label: 'Head toward ball at impact', unit: 'torso', ideal: [-0.1, 0.08], dp: 2 },
  headHeightTop: { label: 'Head drop at top', unit: 'torso', ideal: [-0.08, 0.1], dp: 2 },
};

export function metricStatus(key, v) {
  const meta = METRICS[key];
  if (!meta || !Number.isFinite(v)) return 'na';
  const [lo, hi] = meta.ideal, span = hi - lo || 1;
  if (v >= lo && v <= hi) return 'good';
  const off = v < lo ? (lo - v) / span : (v - hi) / span;
  return off < 0.5 ? 'warn' : 'bad';
}
