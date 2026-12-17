import { analyze3d } from './engine3d.js';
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
  // both hands hold the club: if the camera hardly sees one wrist (hidden behind the body),
  // its guessed position only adds noise, so follow the wrist it sees
  const vis = i => frames.reduce((a, f) => a + f.lm[i * 3 + 2], 0) / Math.max(1, n);
  const vl = vis(LM.lw), vr = vis(LM.rw);
  const only = vl < 0.35 && vr > 0.6 ? LM.rw : vr < 0.35 && vl > 0.6 ? LM.lw : null;
  for (const f of frames) {
    const sh = mid(pt(f, LM.ls), pt(f, LM.rs));
    const hp = mid(pt(f, LM.lh), pt(f, LM.rh));
    shRaw.push(sh); hpRaw.push(hp);
    handsRaw.push(only != null ? pt(f, only) : mid(pt(f, LM.lw), pt(f, LM.rw)));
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
  for (let i = 0; i < n - 1; i++) {
    if (t[i] < skipUntil || h[i] < 0.15) continue;
    let isMax = true;
    for (let k = i - 1; k >= 0 && t[i] - t[k] <= 0.3 * ts; k--) if (h[k] > h[i]) { isMax = false; break; }
    if (isMax) for (let k = i + 1; k < n && t[k] - t[i] <= 0.3 * ts; k++) if (h[k] > h[i]) { isMax = false; break; }
    if (!isMax) continue;
    let lowB = Infinity, lowA = Infinity;
    for (let k = i - 1; k >= 0 && t[i] - t[k] <= 3 * ts; k--) lowB = Math.min(lowB, h[k]);
    // (up to 4 s: the hands can stop at the top for seconds before the downswing)
    for (let k = i + 1; k < n && t[k] - t[i] <= 4.0 * ts; k++) lowA = Math.min(lowA, h[k]);
    const range = h[i] - lowB;
    const full = range >= 0.8 && h[i] - lowA >= 0.45 * range;
    const partialStart = h[i] - lowA >= 0.8; // clip started after address: judge by the downswing
    if (!full && !partialStart) continue;
    const seg = segment(S, i, ts);
    if (!seg) continue;
    if (!bodySteady(frames, ar, seg)) continue;
    swings.push(seg);
    let e = seg.finish ?? seg.lastFrame ?? seg.impact;
    const hiLevel = h[seg.impact] + 0.4 * (h[e] - h[seg.impact]);
    while (e < n - 1 && h[e] > hiLevel) e++;
    skipUntil = t[e] + 0.3 * ts;
  }
  return swings;
}

// A golf swing happens in one place: the body keeps its size on screen (no walking to or from the
// camera), the hips stay over the feet and both hands stay on the club. Measured from the takeaway
// to impact. Checked on 29 real swings (size change <= 1.38x, hips <= 0.30 torso) against walking
// caught by the live camera (size change >= 1.9x, hips >= 0.6 torso).
export function bodySteady(frames, ar, seg) {
  const T = seg.times, ts = seg.ts || 1;
  const a = T.takeaway ?? T.address ?? T.top - 0.6 * ts, b = T.impact;
  const L = [];
  for (const f of frames) if (f.lm && f.t >= a - 0.05 && f.t <= b + 0.05) L.push(f.lm);
  if (L.length < 4) return true;
  const torso = L.map(l => Math.hypot(((l[33] + l[36]) - (l[69] + l[72])) / 2 * ar, ((l[34] + l[37]) - (l[70] + l[73])) / 2));
  const Tm = median(torso) || 0.2;
  const sm = torso.map((_, i) => median(torso.slice(Math.max(0, i - 2), i + 3)));
  const scale = Math.max(...sm) / Math.max(1e-6, Math.min(...sm));
  const hx = L.map(l => (l[69] + l[72]) / 2 * ar), hy = L.map(l => (l[70] + l[73]) / 2);
  const hipMove = Math.hypot(Math.max(...hx) - Math.min(...hx), Math.max(...hy) - Math.min(...hy)) / Tm;
  const wd = L.filter(l => l[47] > 0.3 && l[50] > 0.3).map(l => Math.hypot((l[45] - l[48]) * ar, l[46] - l[49]));
  const wrist = wd.length >= 3 ? median(wd) / Tm : 0;
  // a real address: the hands are still just before the takeaway (not passing through the bottom
  // of a practice swing or a follow-through). Real swings <= 0.36 torso, false catches ~1.1
  let addr = 0;
  if (T.takeaway != null) {
    const A = frames.filter(f => f.lm && f.t >= T.takeaway - 0.35 * ts && f.t <= T.takeaway);
    if (A.length >= 3) {
      const ax = A.map(f => (f.lm[45] + f.lm[48]) / 2 * ar), ay = A.map(f => (f.lm[46] + f.lm[49]) / 2);
      addr = Math.hypot(Math.max(...ax) - Math.min(...ax), Math.max(...ay) - Math.min(...ay)) / Tm;
    }
  }
  // standing right in front of the phone (body much bigger than a full-body view): not a swing view
  const near = median(torso.map((v, i) => Math.abs(((L[i][34] + L[i][37]) - (L[i][70] + L[i][73])) / 2)));
  seg.steady = { scale: +scale.toFixed(2), hipMove: +hipMove.toFixed(2), wrist: +wrist.toFixed(2), addr: +addr.toFixed(2), torsoH: +near.toFixed(2) };
  return scale <= 1.55 && hipMove <= 0.6 && wrist <= 1.35 && addr <= 0.55 && near <= 0.42;
}

// Sub-frame time where h crosses `level` between frames k-1 and k.
function crossTime(t, h, k, level) {
  if (k <= 0) return t[k];
  const a = h[k - 1], b = h[k];
  if (a === b) return t[k];
  const u = clamp((level - a) / (b - a), 0, 1);
  return t[k - 1] + u * (t[k] - t[k - 1]);
}

// Locate the key positions around a backswing top index.
// Works for complete swings and for PARTIAL ones: if the clip starts after address (late start
// or tracking gap) the swing is still analysed from the top on; if it ends soon after impact
// the finish is marked missing. Missing positions are null and listed in `partial`.
export function segment(S, topGuess, ts = 1) {
  return segmentFull(S, topGuess, ts) || segmentPartial(S, topGuess, ts);
}

// first index of the contiguous tracking run (no gap > 0.5 s) that contains i, within `span` s
function runStart(t, i, ts, span = 3) {
  let k = i;
  while (k > 0 && t[k] - t[k - 1] <= 0.5 * ts && t[i] - t[k - 1] <= span * ts) k--;
  return k;
}

function segmentFull(S, topGuess, ts) {
  const { t, h, spd, hands, T, n } = S;
  let top = topGuess;
  const r0 = runStart(t, topGuess, ts);
  let lowB = Infinity;
  for (let k = topGuess - 1; k >= r0; k--) lowB = Math.min(lowB, h[k]);
  const range = h[top] - lowB;
  if (!(range >= 0.8)) return null;
  const lowZone = lowB + 0.3 * range;
  // end of the low run right before the backswing
  let k1 = -1;
  for (let k = top - 1; k >= r0; k--) if (h[k] < lowZone) { k1 = k; break; }
  if (k1 < 0) return null;
  // address reference = median hand position over the stillest frames of the low run
  const lowRun = [];
  for (let k = k1; k >= r0 && t[k1] - t[k] <= 1.5 * ts && h[k] < lowZone; k--) lowRun.push(k);
  const spdCut = median(lowRun.map(k => spd[k])) * 1.1;
  const still = lowRun.filter(k => spd[k] <= spdCut);
  const A = { x: median(still.map(k => hands[k].x)), y: median(still.map(k => hands[k].y)) };
  // takeaway = last moment the hands were still at the address position before leaving for good
  let takeaway = -1;
  for (let k = top - 1; k >= r0; k--) if (dist(hands[k], A) / T < 0.1) { takeaway = k; break; }
  if (takeaway < 0) return null;
  let address = takeaway;
  for (let k = takeaway; k >= r0 && t[takeaway] - t[k] <= 0.5 * ts; k--) if (spd[k] <= spdCut && dist(hands[k], A) / T < 0.1) { address = k; if (t[takeaway] - t[k] >= 0.15 * ts) break; }
  for (let k = takeaway; k < n && t[k] <= t[topGuess] + 0.3 * ts; k++) if (h[k] > h[top]) top = k;
  const hA = h[address];
  const rng = h[top] - hA;
  if (rng < 0.8) return null;
  const imp = findImpact(S, top, hA, rng, ts);
  if (!imp) return null;
  const tp = transition(S, top, takeaway, imp.impactLow);
  // hands sat high for long before this point: a held finish, not a backswing. Measured to where the hands
  // ARRIVE at the top, so a long stop at the top (a real swing fault) does not hide the swing.
  if (t[tp.topArrive] - t[k1] > 1.5 * ts) return null;
  top = tp.top;
  // a real address is still and at about impact height (rejects clips that start mid-backswing)
  let peakDown = 0;
  for (let k = top; k <= imp.impactLow; k++) peakDown = Math.max(peakDown, spd[k]);
  if (hA - h[imp.impactLow] > 0.25 * rng || median(still.map(k => spd[k])) > 0.3 * peakDown) return null;
  const end = findFinish(S, imp.impact, ts);
  const firstAfter = (from, to, pred) => { for (let k = from; k <= to; k++) if (pred(k)) return k; return -1; };
  const fix = (v, a, b) => (v < 0 ? Math.round((a + b) / 2) : v);
  const pos = {
    address, takeaway,
    halfBack: fix(firstAfter(takeaway, top, k => h[k] >= hA + 0.35 * rng), takeaway, top),
    armParallel: fix(firstAfter(takeaway, top, k => h[k] >= hA + 0.65 * rng), takeaway, top),
    top,
    halfDown: fix(firstAfter(top, imp.impact, k => h[k] <= hA + 0.45 * rng), top, imp.impact),
    impact: imp.impact,
    followThrough: end.finish == null ? null : fix(firstAfter(imp.impact, end.finish, k => h[k] >= hA + 0.35 * rng), imp.impact, end.finish),
    finish: end.finish,
  };
  const times = timesOf(t, pos);
  times.impact = imp.time;
  times.topArrive = t[tp.topArrive];
  const backswing = (times.top - times.takeaway) / ts;
  const downswing = (times.impact - times.top) / ts;
  // (the hands may stop at the top for a few seconds in a pause drill: the climb itself must be < 3.5 s)
  const climb = (times.topArrive - times.takeaway) / ts;
  if (downswing <= 0.06 || downswing > 0.8 || backswing < 0.2 || climb > 3.5 || backswing > 7.5) return null;
  if (downswing > backswing * 1.1) return null; // fast-up / slow-down = follow-through, not a swing
  return { ...pos, impactLow: imp.impactLow, lastFrame: end.last, ts, times, partial: { address: false, finish: end.finish == null || end.cut } };
}

// Clip starts after the address (or mid-backswing): analyse from the top through impact.
function segmentPartial(S, topGuess, ts) {
  const { t, h, n } = S;
  const r0 = runStart(t, topGuess, ts);
  let top = topGuess;
  for (let k = r0; k < n && t[k] <= t[topGuess] + 0.3 * ts; k++) if (h[k] > h[top]) top = k;
  let lowA = Infinity;
  for (let k = top + 1; k < n && t[k] - t[top] <= 1.0 * ts; k++) lowA = Math.min(lowA, h[k]);
  const rng = h[top] - lowA;
  if (!(rng >= 0.8)) return null;
  const imp = findImpact(S, top, lowA, rng, ts);
  if (!imp) return null;
  const tp = transition(S, top, r0, imp.impactLow);
  top = tp.top;
  // the clip must really be missing the address: no low AND still hands before the top
  let peakDown = 0;
  for (let k = top; k <= imp.impactLow; k++) peakDown = Math.max(peakDown, S.spd[k]);
  for (let k = r0; k < top; k++) if (h[k] < lowA + 0.3 * rng && S.spd[k] < 0.15 * peakDown) return null;
  const downswing = (imp.time - t[top]) / ts;
  if (downswing <= 0.06 || downswing > 0.6) return null;
  const end = findFinish(S, imp.impact, ts);
  // real swings rise again into the follow-through (a club being lowered after a finish doesn't)
  const ending = t[n - 1] - t[imp.impactLow] < 0.6 * ts;
  let rises = false;
  for (let k = imp.impactLow; k < n && t[k] - t[imp.impactLow] <= 0.8 * ts; k++) if (h[k] - h[imp.impactLow] >= 0.4 * rng) { rises = true; break; }
  if (!rises && !ending) return null;
  const firstAfter = (from, to, pred) => { for (let k = from; k <= to; k++) if (pred(k)) return k; return -1; };
  const hb = h[r0] < lowA + 0.35 * rng ? firstAfter(r0, top, k => h[k] >= lowA + 0.35 * rng) : -1;
  const ap = h[r0] < lowA + 0.65 * rng ? firstAfter(r0, top, k => h[k] >= lowA + 0.65 * rng) : -1;
  const hd = firstAfter(top, imp.impact, k => h[k] <= lowA + 0.45 * rng);
  // clip starts just after the takeaway: first frame is close enough to stand in for address
  const approxA = h[r0] <= lowA + 0.15 * rng ? r0 : null;
  const pos = {
    address: approxA, takeaway: null,
    halfBack: hb < 0 ? null : hb, armParallel: ap < 0 ? null : ap,
    top, halfDown: hd < 0 ? Math.round((top + imp.impact) / 2) : hd, impact: imp.impact,
    followThrough: end.finish == null ? null : firstAfter(imp.impact, end.finish, k => h[k] >= lowA + 0.35 * rng),
    finish: end.finish,
  };
  if (pos.followThrough === -1) pos.followThrough = null;
  const times = timesOf(t, pos);
  times.impact = imp.time;
  return { ...pos, impactLow: imp.impactLow, firstFrame: r0, lastFrame: end.last, ts, times, partial: { address: approxA != null ? 'approx' : true, finish: end.finish == null || end.cut } };
}

function timesOf(t, pos) {
  const out = {};
  for (const [k, v] of Object.entries(pos)) if (v != null) out[k] = t[v];
  return out;
}

// Top = start of the downswing. Work BACK from impact along the fast downswing to the last
// moment the hands were slow and still high. This copes with hands that hover and wobble at the
// top (a long stop), and matches the club's top better than the hands' highest point.
// topArrive = when the hands first got (almost) to the top; the time between = "pause at top".
function transition(S, hiIdx, from, impactLow) {
  const { h, spd } = S;
  const hImp = h[impactLow], span = h[hiIdx] - hImp;
  let peak = 0;
  for (let k = hiIdx; k <= impactLow; k++) peak = Math.max(peak, spd[k]);
  const slow = 0.15 * peak, high = hImp + 0.5 * span;
  let top = hiIdx;
  for (let k = impactLow; k > hiIdx; k--) {
    if (h[k] < high) continue;            // still in the lower part of the downswing
    if (spd[k] <= slow) { top = k; break; } // last slow frame up high = change of direction
  }
  let topArrive = top;
  for (let k = from; k <= top; k++) if (h[k] >= hImp + 0.85 * span) { topArrive = k; break; }
  return { top, topArrive: Math.min(topArrive, top) };
}

// Impact: hands back down to address height (sub-frame timing by interpolation).
function findImpact(S, top, hA, rng, ts) {
  const { t, h, n } = S;
  // a long stop at the top (a pause drill, or his stop-start fault) can last seconds:
  // the 1 s search starts when the hands leave the top zone (at most 4 s later)
  let fall = top;
  while (fall + 1 < n && t[fall + 1] - t[top] <= 4 * ts && h[fall + 1] >= hA + 0.7 * rng) fall++;
  const win = k => k < n && t[k] - t[fall] <= 1.0 * ts;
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
  const time = h[impact] <= impLevel ? crossTime(t, h.map(v => -v), impact, -impLevel) : t[impact];
  return { impact, impactLow, time };
}

// Finish: highest hands within 1.5 s after impact. If the clip (or tracking) ends too soon
// after impact, the finish is missing (null) or cut short (cut = true).
function findFinish(S, impact, ts) {
  const { t, h, n } = S;
  let last = impact;
  while (last < n - 1 && t[last + 1] - t[last] <= 0.5 * ts && t[last + 1] - t[impact] <= 1.5 * ts) last++;
  const after = t[last] - t[impact];
  if (after < 0.25 * ts) return { finish: null, last, cut: true };
  let finish = impact;
  for (let k = impact + 1; k <= last; k++) if (h[k] > h[finish]) finish = k;
  const cut = after < 0.7 * ts && finish >= last - 1; // still rising when the clip ended
  return { finish: finish === impact ? null : finish, last, cut };
}

// ---------- metrics ----------
export const POSITIONS = [
  ['address', 'Address'], ['takeaway', 'Takeaway'], ['halfBack', 'Halfway back'],
  ['armParallel', 'Lead arm parallel'], ['top', 'Top'], ['halfDown', 'Delivery'],
  ['impact', 'Impact'], ['followThrough', 'Follow-through'], ['finish', 'Finish'],
];

export function analyze(frames, ar, seg, { hand = 'R' } = {}) {
  const S = prepare(frames, ar);
  const { at, T, h } = S;
  const lead = hand === 'R' ? { s: LM.ls, e: LM.le, w: LM.lw, h: LM.lh, k: LM.lk, a: LM.la }
                            : { s: LM.rs, e: LM.re, w: LM.rw, h: LM.rh, k: LM.rk, a: LM.ra };
  const trail = hand === 'R' ? { s: LM.rs, e: LM.re, w: LM.rw, h: LM.rh, k: LM.rk, a: LM.ra }
                             : { s: LM.ls, e: LM.le, w: LM.lw, h: LM.lh, k: LM.lk, a: LM.la };
  const P = (i, lm) => at(i, lm);
  // is a landmark really in view at frame i (not guessed off-screen / hidden)?
  const seenV = (thr, i, ...ids) => i != null && ids.every(id => { const p = P(i, id); return p.v >= thr && p.y > 0 && p.y < 1 && p.x > 0 && p.x < ar; });
  const seen = (i, ...ids) => seenV(0.45, i, ...ids);
  const mids = i => ({
    sh: mid(P(i, LM.ls), P(i, LM.rs)), hp: mid(P(i, LM.lh), P(i, LM.rh)),
    hands: mid(P(i, LM.lw), P(i, LM.rw)), nose: P(i, LM.nose),
  });
  const pa = seg.partial ? seg.partial.address : false;
  const partial = { address: seg.address == null ? true : pa, finish: !!(seg.partial && seg.partial.finish) || seg.finish == null };
  const hasA = seg.address != null;            // exact or approximate address frame
  const exactA = hasA && !pa && seg.takeaway != null, hasF = !partial.finish;
  const top = seg.top, imp = seg.impactLow ?? seg.impact, fin = seg.finish;
  // P1 = the last still moment before the club moves (just before the takeaway). The first still frame can be
  // while the golfer still shuffles the feet or settles the seat, so lines and baselines use P1.
  const a = hasA ? (exactA ? Math.max(seg.address, seg.takeaway - 2) : seg.address) : null;
  const A = hasA ? mids(a) : null, TP = mids(top), I = mids(imp), F = hasF ? mids(fin) : null;
  const shW = i => Math.abs(P(i, LM.ls).x - P(i, LM.rs).x);
  const viewFrame = hasA ? a : imp; // shoulders are square to the camera at address / impact
  // camera direction: face-on sees the feet apart and the shoulders wide; down-the-line sees the feet one behind the other
  const feetIn = seenV(0.3, viewFrame, LM.la, LM.ra);
  const ankR = feetIn ? Math.abs(P(viewFrame, LM.la).x - P(viewFrame, LM.ra).x) / T : null, shR = shW(viewFrame) / T;
  const view = ankR != null
    ? (ankR > 0.5 ? 'face-on' : ankR < 0.25 ? 'down-the-line' : shR > 0.5 ? 'face-on' : 'down-the-line')
    : (shR > (hasA ? 0.5 : 0.45) ? 'face-on' : 'down-the-line');
  // how far the camera is from the ideal line (feet in line for down-the-line, feet side by side for face-on); stance ≈ 0.87 torso
  const camera = { view, feet: ankR != null ? +ankR.toFixed(2) : null };
  if (ankR != null) {
    const k = Math.min(1, ankR / 0.87);
    camera.offDeg = Math.round(view === 'down-the-line' ? Math.asin(k) * DEG : 90 - Math.asin(k) * DEG);
    camera.quality = camera.offDeg <= 10 ? 'good' : camera.offDeg <= 25 ? 'ok' : 'poor';
  }
  // the tracker's 3D points (when kept) give the camera direction without the feet: 0° = down the line, 90° = face-on.
  // Measured on his videos: face-on 87°, down-the-line 11–27°. (Distances along the camera's depth are too short in
  // single-camera 3D, so only the direction is used.)
  try {
    const r3 = analyze3d(frames, seg, { hand });
    if (r3) {
      camera.off3d = r3.camera3d.offLine;
      const off = view === 'down-the-line' ? camera.off3d : 90 - camera.off3d;
      if (camera.offDeg == null || ankR == null) { camera.offDeg = off; camera.quality = off <= 10 ? 'good' : off <= 25 ? 'ok' : 'poor'; }
    }
  } catch {}
  {
    const R = hasA ? mids(a) : mids(imp), towardRight = R.hands.x > R.hp.x;
    // a right-handed golfer seen from behind the hands faces right; seen from the target side he faces left
    if (view === 'down-the-line') camera.side = (towardRight === (hand === 'R')) ? 'behind' : 'target';
  }
  const m = {};
  const skipped = [];
  const ok = (cond, label) => { if (!cond) skipped.push(label); return cond; };

  m.downswingTime = (seg.times.impact - seg.times.top) / seg.ts;
  if (exactA) {
    m.backswingTime = (seg.times.top - seg.times.takeaway) / seg.ts;
    m.tempo = m.backswingTime / m.downswingTime;
    if (seg.times.topArrive != null) m.pauseTop = (seg.times.top - seg.times.topArrive) / seg.ts;
  } else skipped.push('tempo and backswing timing (start of the swing not filmed)');
  let hi = top; // highest hand point of the backswing that we can see
  for (let k = hasA ? seg.takeaway : (seg.firstFrame ?? 0); k <= top; k++) if (h[k] > h[hi]) hi = k;
  if (ok(seen(hi, LM.ls, LM.rs), 'backswing length (shoulders hidden)')) { const HI = mids(hi); m.backswingLength = (HI.sh.y - HI.hands.y) / T; }

  if (view === 'face-on') {
    const SW = shW(viewFrame) || T * 0.8;
    // +1 = toward the target: from the feet if visible, otherwise from the hands (top -> impact)
    const dir = (hasA && seen(a, lead.a, trail.a) ? Math.sign(P(a, lead.a).x - P(a, trail.a).x) : 0)
      || Math.sign(I.hands.x - TP.hands.x) || 1;
    const feetA = hasA && seen(a, LM.la, LM.ra);
    const head = i => seen(i, LM.nose);
    if (hasA) {
      if (ok(feetA, 'stance width (feet not in view)')) m.stanceWidth = Math.abs(P(a, LM.la).x - P(a, LM.ra).x) / SW;
      if (ok(head(a) && head(top), 'head sway (head not in view)')) m.headSwayTop = (TP.nose.x - A.nose.x) * dir / SW;
      m.hipSwayTop = (TP.hp.x - A.hp.x) * dir / SW;
      const hpW = i => Math.abs(P(i, LM.lh).x - P(i, LM.rh).x);
      m.shoulderTurn = Math.acos(clamp(shW(top) / shW(a), 0, 1)) * DEG;
      m.hipTurn = Math.acos(clamp(hpW(top) / (hpW(a) || 1e-6), 0, 1)) * DEG;
      m.xFactor = m.shoulderTurn - m.hipTurn;
      m.hipShiftImpact = (I.hp.x - A.hp.x) * dir / SW;
    } else skipped.push('sway, turn, weight shift and head movement (address not filmed)');
    if (hasA && ok(head(a) && head(imp), 'head movement (head not in view)')) {
      m.headImpact = (I.nose.x - A.nose.x) * dir / SW;
      m.headHeightImpact = (I.nose.y - A.nose.y) / T; // + = moved down
    }
    if (ok(hasF, 'finish balance (finish not filmed)')) {
      const footI = feetA ? a : seen(fin, lead.a) ? fin : null;
      if (ok(footI != null, 'finish balance (feet not in view)')) m.finishBalance = (F.hp.x - P(footI, lead.a).x) * dir / SW;
    }
  } else {
    const ref = hasA ? A : I;
    const bdir = Math.sign(ref.hands.x - ref.hp.x) || 1; // +1 = toward ball
    const spine = M => Math.atan2(Math.abs(M.sh.x - M.hp.x), M.hp.y - M.sh.y) * DEG;
    const knee = (i, s) => angle(P(i, s.h), P(i, s.k), P(i, s.a));
    const legs = (i, s) => seenV(0.25, i, s.k, s.a); // knees/ankles often get low visibility scores even when in view
    if (hasA) {
      m.spineAddress = spine(A);
      m.handsReach = (A.hands.x - A.sh.x) * bdir / T;
      if (ok(legs(a, lead) && legs(a, trail), 'knee flex (legs not in view)')) m.kneeFlex = median([knee(a, lead), knee(a, trail)]);
      m.handsOutImpact = (I.hands.x - A.hands.x) * bdir / T;
      if (seen(a, LM.nose) && seen(top, LM.nose)) m.headHeightTop = (TP.nose.y - A.nose.y) / T;
    } else skipped.push('setup, distance from ball and hands-out check (address not filmed)');
    if (legs(top, trail)) m.trailKneeTop = knee(top, trail);
    m.spineImpact = spine(I);
    // early extension needs the address: much of the posture change can happen in the backswing
    if (hasA) {
      m.postureLoss = spine(A) - m.spineImpact; // + = stood up
      // the back-most hip (the seat side). When the hips turn, the hip middle moves toward the ball even without
      // standing up; the back-most hip only moves toward the ball when the seat really leaves the "tush line".
      const rear = i => Math.min(P(i, LM.lh).x * bdir, P(i, LM.rh).x * bdir);
      m.hipsTowardBall = (rear(imp) - rear(a)) / T;
      m.hipMidTowardBall = (I.hp.x - A.hp.x) * bdir / T;
      if (ok(seen(a, LM.nose) && seen(imp, LM.nose), 'head toward ball (head not in view)')) m.headTowardBall = (I.nose.x - A.nose.x) * bdir / T;
    } else skipped.push('early extension / shank checks (address not filmed)');
    // HAND PATH (coaches' check, P6 "delivery"): on the way down the hands must come in close to the
    // body and pass the trail pocket. Gap hands–hips at delivery vs at address: < 1 = closer.
    if (hasA && seg.halfDown != null) {
      const D = mids(seg.halfDown);
      const gapA = (A.hands.x - A.hp.x) * bdir / T, gapD = (D.hands.x - D.hp.x) * bdir / T;
      if (gapA > 0.1) m.handsBodyDelivery = gapD / gapA;
      // downswing path vs backswing path at the same hand heights (+ = outside = over the top)
      const tk = seg.takeaway ?? a, xs = [];
      const xAt = (k0, k1, y) => { for (let k = k0; k < k1; k++) { const p = mids(k).hands, q = mids(k + 1).hands; if ((p.y - y) * (q.y - y) <= 0 && p.y !== q.y) return p.x + (q.x - p.x) * (y - p.y) / (q.y - p.y); } return null; };
      const yA = A.hands.y, yT = TP.hands.y;
      for (const f of [0.3, 0.5, 0.7]) { const y = yA + (yT - yA) * f, xb = xAt(tk, top, y), xd = xAt(top, imp, y); if (xb != null && xd != null) xs.push((xd - xb) * bdir / T); }
      if (xs.length >= 2) m.handPathGap = xs.reduce((q, v) => q + v, 0) / xs.length;
    }
  }
  // transition: share of the downswing time spent from the top to the delivery position.
  // A throw from the top ("hit from the top") gets there very fast.
  if (seg.halfDown != null && seg.times.halfDown != null && seg.times.impact > seg.times.top) m.transitionShare = (seg.times.halfDown - seg.times.top) / (seg.times.impact - seg.times.top);
  for (const k of Object.keys(m)) if (!Number.isFinite(m[k])) delete m[k];
  return { view, camera, metrics: m, partial, skipped };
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
  hipsTowardBall: { label: 'Seat toward ball at impact', unit: 'torso', ideal: [-0.4, 0.07], dp: 2 },
  handsOutImpact: { label: 'Hands out toward ball', unit: 'torso', ideal: [-0.1, 0.18], dp: 2 },
  handsBodyDelivery: { label: 'Hands to body on the way down', unit: '×', ideal: [0.4, 0.85], dp: 2 },
  handPathGap: { label: 'Downswing hand path vs backswing', unit: 'torso', ideal: [-0.3, 0.05], dp: 2 },
  transitionShare: { label: 'Start of the downswing (share of time)', unit: '%', ideal: [0.55, 0.85], dp: 0 },
  headTowardBall: { label: 'Head toward ball at impact', unit: 'torso', ideal: [-0.1, 0.08], dp: 2 },
  headHeightTop: { label: 'Head drop at top', unit: 'torso', ideal: [-0.08, 0.1], dp: 2 },
  hipMidTowardBall: { label: 'Hip middle toward ball (turn included)', unit: 'torso', ideal: [-0.05, 0.14], dp: 2 },
  // club shaft (found in the video picture; only when the shaft is clear)
  shaftPlaneAddress: { label: 'Shaft angle at address (as seen)', unit: '°', ideal: [35, 70], dp: 0 },
  buttVsBallP3: { label: 'Grip end at lead arm parallel vs ball line', unit: 'torso', ideal: [-0.3, 0.3], dp: 2 },
  shaftTop: { label: 'Shaft at the top (0 = level)', unit: '°', ideal: [0, 50], dp: 0 },
  shaftP6vsPlane: { label: 'Shaft halfway down vs address shaft line', unit: '°', ideal: [-15, 6], dp: 0 },
  armShaft_armParallel: { label: 'Wrist hinge at lead arm parallel', unit: '°', ideal: [75, 110], dp: 0 },
  armShaft_top: { label: 'Wrist hinge at the top', unit: '°', ideal: [55, 105], dp: 0 },
  armShaft_halfDown: { label: 'Wrist angle kept halfway down (lag)', unit: '°', ideal: [60, 120], dp: 0 },
  shaftLeanAddress: { label: 'Shaft lean at address (+ = hands ahead)', unit: '°', ideal: [-3, 12], dp: 0 },
  shaftLeanImpact: { label: 'Shaft lean at impact (+ = hands ahead)', unit: '°', ideal: [0, 18], dp: 0 },
};

export function metricStatus(key, v) {
  const meta = METRICS[key];
  if (!meta || !Number.isFinite(v)) return 'na';
  const [lo, hi] = meta.ideal, span = hi - lo || 1;
  if (v >= lo && v <= hi) return 'good';
  const off = v < lo ? (lo - v) / span : (v - hi) / span;
  return off < 0.5 ? 'warn' : 'bad';
}
