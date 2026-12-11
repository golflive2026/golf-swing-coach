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
  const smooth = arr => arr.map((_, i) => {
    let x = 0, y = 0, c = 0;
    for (let k = Math.max(0, i - 1); k <= Math.min(n - 1, i + 1); k++) { x += arr[k].x; y += arr[k].y; c++; }
    return { x: x / c, y: y / c };
  });
  const hands = smooth(handsRaw), hp = smooth(hpRaw), sh = smooth(shRaw);
  const h = hands.map((p, i) => (hp[i].y - p.y) / T); // hand height, torso units (0 = hip level)
  const spd = hands.map((p, i) => {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    const dt = t[b] - t[a];
    return dt > 0 ? dist(hands[b], hands[a]) / T / dt : 0;
  });
  // point accessor averaged over i-1..i+1 to reduce jitter
  const at = (i, lm) => {
    let x = 0, y = 0, v = 0, c = 0;
    for (let k = Math.max(0, i - 1); k <= Math.min(n - 1, i + 1); k++) {
      const p = pt(frames[k], lm); x += p.x; y += p.y; v += p.v; c++;
    }
    return { x: x / c, y: y / c, v: v / c };
  };
  return { n, t, T, h, spd, hands, hp, sh, at, ar };
}

const idxAtTime = (t, time, from = 0) => {
  for (let i = from; i < t.length; i++) if (t[i] >= time) return i;
  return t.length - 1;
};

// ---------- swing finding ----------
// ts = time scale (1 for real-time video, 4 or 8 for slowed Slo-Mo exports)
export function findSwings(frames, ar, { ts = 1 } = {}) {
  if (frames.length < 15) return [];
  const S = prepare(frames, ar);
  const { t, h, spd, n } = S;
  const LOW = -0.2;
  const swings = [];
  let skipUntil = -Infinity;
  const win = 0.25 * ts;
  for (let i = 1; i < n - 1; i++) {
    if (t[i] < skipUntil || h[i] < 0.4) continue;
    // local max within +-win
    let isMax = true;
    for (let k = i - 1; k >= 0 && t[i] - t[k] <= win; k--) if (h[k] > h[i]) { isMax = false; break; }
    if (!isMax) continue;
    for (let k = i + 1; k < n && t[k] - t[i] <= win; k++) if (h[k] > h[i]) { isMax = false; break; }
    if (!isMax) continue;
    // hands were low before (address) and low after (impact)
    let j = -1;
    for (let k = i - 1; k >= 0 && t[i] - t[k] <= 2.5 * ts; k--) if (h[k] < LOW) { j = k; break; }
    let kk = -1;
    for (let k = i + 1; k < n && t[k] - t[i] <= 1.0 * ts; k++) if (h[k] < LOW) { kk = k; break; }
    if (j < 0 || kk < 0) continue;
    let lowBefore = Infinity;
    for (let k = j; k >= 0 && t[j] - t[k] <= 1.0 * ts; k--) lowBefore = Math.min(lowBefore, h[k]);
    if (h[i] - lowBefore < 0.9) continue; // not a full-enough motion (waggle)
    const up = t[i] - t[j], down = t[kk] - t[i];
    if (up < down * 1.2) continue; // finish/follow-through shape (fast up, slow down)
    let peak = 0;
    for (let k = i; k <= kk; k++) peak = Math.max(peak, spd[k]);
    if (peak < 3 / ts) continue;
    const seg = segment(S, i, ts);
    if (!seg) continue;
    swings.push(seg);
    let endHigh = seg.finish;
    while (endHigh < n - 1 && h[endHigh] > 0) endHigh++;
    skipUntil = t[endHigh] + 0.3 * ts;
  }
  return swings;
}

// Locate the 8 key positions around a backswing top index.
export function segment(S, topGuess, ts = 1) {
  const { t, h, spd, hands, T, n } = S;
  // address: latest still frame with low hands in the 3 s before top
  const startI = idxAtTime(t, t[topGuess] - 3 * ts);
  let address = -1;
  for (let k = topGuess - 1; k >= startI; k--) {
    if (h[k] < -0.2 && spd[k] < 1.2 / ts) { address = k; break; }
  }
  if (address < 0) {
    for (let k = startI; k < topGuess; k++) if (h[k] < -0.2) { address = k; break; }
  }
  if (address < 0) return null;
  const A = hands[address];
  let takeaway = -1;
  for (let k = address + 1; k < topGuess; k++) if (dist(hands[k], A) / T > 0.05) { takeaway = Math.max(address, k - 1); break; }
  if (takeaway < 0) return null;
  // refine top = max hand height between takeaway and +1 s after guess
  let top = topGuess;
  for (let k = takeaway; k < n && t[k] <= t[topGuess] + 0.3 * ts; k++) if (h[k] > h[top]) top = k;
  // reject if the hands came back down between takeaway and top (that was another swing's impact)
  let rose = false;
  for (let k = takeaway; k <= top; k++) { if (h[k] > 0.4) rose = true; else if (rose && h[k] < -0.1) return null; }
  const hA = h[address];
  // impact: hands back to address height
  let impact = -1;
  for (let k = top + 1; k < n && t[k] - t[top] <= 1.0 * ts; k++) if (h[k] <= hA + 0.05) { impact = k; break; }
  if (impact < 0) {
    let best = -1;
    for (let k = top + 1; k < n && t[k] - t[top] <= 1.0 * ts; k++) if (best < 0 || h[k] < h[best]) best = k;
    if (best < 0 || h[best] > hA + 0.5) return null;
    impact = best;
  }
  // finish: highest hands within 1.5 s after impact
  let finish = impact;
  for (let k = impact + 1; k < n && t[k] - t[impact] <= 1.5 * ts; k++) if (h[k] > h[finish]) finish = k;
  const firstAfter = (from, to, pred) => { for (let k = from; k <= to; k++) if (pred(k)) return k; return -1; };
  const halfBack = firstAfter(takeaway, top, k => h[k] >= 0) ; // hands hip high going back
  const armParallel = firstAfter(takeaway, top, k => h[k] >= 0.6);
  const halfDown = firstAfter(top, impact, k => h[k] <= 0.2);
  const followThrough = firstAfter(impact, finish, k => h[k] >= 0);
  const fix = (v, a, b) => (v < 0 ? Math.round((a + b) / 2) : v);
  const pos = {
    address, takeaway,
    halfBack: fix(halfBack, takeaway, top),
    armParallel: fix(armParallel, takeaway, top),
    top,
    halfDown: fix(halfDown, top, impact),
    impact,
    followThrough: fix(followThrough, impact, finish),
    finish,
  };
  const backswing = (t[top] - t[takeaway]) / ts;
  const downswing = (t[impact] - t[top]) / ts;
  if (downswing <= 0.05 || downswing > 0.9 || backswing < 0.2 || backswing > 3) return null;
  return { ...pos, ts, times: Object.fromEntries(Object.entries(pos).map(([k, v]) => [k, t[v]])) };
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
  const a = seg.address, top = seg.top, imp = seg.impact, fin = seg.finish;
  const A = mids(a), TP = mids(top), I = mids(imp), F = mids(fin);
  const swA = Math.abs(P(a, LM.ls).x - P(a, LM.rs).x);
  const view = swA / T > 0.5 ? 'face-on' : 'down-the-line';
  const m = {};
  m.backswingTime = (t[top] - t[seg.takeaway]) / seg.ts;
  m.downswingTime = (t[imp] - t[top]) / seg.ts;
  m.tempo = m.backswingTime / m.downswingTime;
  m.backswingLength = h[top] - h[a];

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
    m.leadArmTop = angle(P(top, lead.s), P(top, lead.e), P(top, lead.w));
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
  tempo: { label: 'Tempo (back : down)', unit: ':1', ideal: [2.7, 3.3], dp: 1 },
  backswingTime: { label: 'Backswing time', unit: 's', ideal: [0.7, 1.0], dp: 2 },
  downswingTime: { label: 'Downswing time', unit: 's', ideal: [0.22, 0.35], dp: 2 },
  backswingLength: { label: 'Backswing length (hand rise)', unit: 'torso', ideal: [1.7, 2.6], dp: 2 },
  stanceWidth: { label: 'Stance width', unit: '× shoulders', ideal: [0.9, 1.4], dp: 2 },
  headSwayTop: { label: 'Head move at top', unit: '× shoulders', ideal: [-0.15, 0.1], dp: 2 },
  hipSwayTop: { label: 'Hip sway at top', unit: '× shoulders', ideal: [-0.15, 0.08], dp: 2 },
  shoulderTurn: { label: 'Shoulder turn (est.)', unit: '°', ideal: [80, 110], dp: 0 },
  hipTurn: { label: 'Hip turn (est.)', unit: '°', ideal: [35, 55], dp: 0 },
  xFactor: { label: 'X-factor (est.)', unit: '°', ideal: [30, 60], dp: 0 },
  leadArmTop: { label: 'Lead arm at top', unit: '°', ideal: [155, 180], dp: 0 },
  hipShiftImpact: { label: 'Hip shift to target at impact', unit: '× shoulders', ideal: [0.1, 0.4], dp: 2 },
  headImpact: { label: 'Head at impact (+ = ahead)', unit: '× shoulders', ideal: [-0.3, 0.1], dp: 2 },
  headHeightImpact: { label: 'Head drop at impact', unit: 'torso', ideal: [-0.08, 0.1], dp: 2 },
  finishBalance: { label: 'Finish over lead foot', unit: '× shoulders', ideal: [-0.2, 0.3], dp: 2 },
  spineAddress: { label: 'Spine tilt at address', unit: '°', ideal: [28, 45], dp: 0 },
  spineImpact: { label: 'Spine tilt at impact', unit: '°', ideal: [25, 45], dp: 0 },
  postureLoss: { label: 'Posture lost (stood up)', unit: '°', ideal: [-5, 6], dp: 0 },
  handsReach: { label: 'Hands vs shoulders (reach)', unit: 'torso', ideal: [-0.05, 0.22], dp: 2 },
  kneeFlex: { label: 'Knee angle at address', unit: '°', ideal: [145, 166], dp: 0 },
  trailKneeTop: { label: 'Trail knee at top', unit: '°', ideal: [140, 170], dp: 0 },
  hipsTowardBall: { label: 'Hips toward ball at impact', unit: 'torso', ideal: [-0.1, 0.07], dp: 2 },
  handsOutImpact: { label: 'Hands out toward ball', unit: 'torso', ideal: [-0.1, 0.1], dp: 2 },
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
