// Camera-free measures from the tracker's 3D points ("world landmarks": metres, origin between the hips,
// axes of the camera). The golfer's own frame is built at address: target line from the feet and hips,
// up = against the picture's down, toward-ball = across. Every measure is then in the golfer's frame,
// so it is (nearly) the same whether the camera stands behind, in front, to the side, high or low.
// The feet do not move in a swing, so the hips' movement = minus the feet's movement in these points.
// Accuracy: the depth of single-camera 3D is an estimate (a few cm, turns ± ~10°).

const L = { nose: 0, ls: 11, rs: 12, lh: 23, rh: 24, lk: 25, rk: 26, la: 27, ra: 28, lw: 15, rw: 16 };
const DEG = 180 / Math.PI;
const v = (w, i) => [w[i * 3], w[i * 3 + 1], w[i * 3 + 2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const unit = a => { const l = len(a); return l > 1e-6 ? mul(a, 1 / l) : null; };
const mid = (a, b) => mul(add(a, b), 0.5);

// average the 3D points over a few frames around i (single frames are noisy)
function avgW(frames, i, r = 1) {
  const out = new Array(99).fill(0); let n = 0;
  for (let k = Math.max(0, i - r); k <= Math.min(frames.length - 1, i + r); k++) {
    const w = frames[k] && frames[k].w; if (!w) continue;
    for (let j = 0; j < 99; j++) out[j] += w[j]; n++;
  }
  if (!n) return null;
  for (let j = 0; j < 99; j++) out[j] /= n;
  return out;
}

/**
 * frames: [{t, lm, w}], seg: frame indexes of the positions, hand: 'R' | 'L'.
 * Returns {metrics, frame} or null when there are no 3D points.
 */
export function analyze3d(frames, seg, { hand = 'R' } = {}) {
  const a0 = seg.takeaway != null && seg.address != null ? Math.max(seg.address, seg.takeaway - 2) : seg.address;
  if (a0 == null || !frames[a0] || !frames[a0].w) return null;
  const A = avgW(frames, a0, 2); if (!A) return null;
  const lead = hand === 'L' ? { s: L.rs, h: L.rh, k: L.rk, a: L.ra, w: L.rw } : { s: L.ls, h: L.lh, k: L.lk, a: L.la, w: L.lw };
  const trail = hand === 'L' ? { s: L.ls, h: L.lh, k: L.lk, a: L.la, w: L.lw } : { s: L.rs, h: L.rh, k: L.rk, a: L.ra, w: L.rw };
  const up = [0, -1, 0];
  const flat = x => unit([x[0], 0, x[2]]);
  // target line: lead side minus trail side (feet and hips), level with the ground
  const tl = flat(add(sub(v(A, lead.a), v(A, trail.a)), sub(v(A, lead.h), v(A, trail.h))));
  if (!tl) return null;
  let tb = unit(cross(up, tl));
  const handsA = mid(v(A, L.lw), v(A, L.rw));
  if (dot(tb, flat(handsA) || tb) < 0) tb = mul(tb, -1); // toward the ball = the side the hands hang on
  const feet = W => mid(v(W, L.la), v(W, L.ra));
  const m = {};
  const at = k => seg[k] != null && frames[seg[k]] && frames[seg[k]].w ? avgW(frames, seg[k], 1) : null;
  const TOP = at('top'), IMP = at(seg.impactLow != null ? 'impactLow' : 'impact') || at('impact'), P6 = at('halfDown');
  const cm = x => Math.round(x * 1000) / 10;
  // hips relative to the (still) feet
  const hips = W => mul(feet(W), -1);
  const hA = hips(A);
  if (IMP) { const d = sub(hips(IMP), hA); m.hipToBall3d = cm(dot(d, tb)); m.hipSwayImpact3d = cm(dot(d, tl)); }
  if (TOP) { const d = sub(hips(TOP), hA); m.hipSwayTop3d = cm(dot(d, tl)); }
  // head relative to the feet
  const head = W => sub(v(W, L.nose), feet(W));
  if (TOP) { const d = sub(head(TOP), head(A)); m.headSwayTop3d = cm(dot(d, tl)); m.headDropTop3d = cm(-dot(d, up)); }
  if (IMP) { const d = sub(head(IMP), head(A)); m.headToBall3d = cm(dot(d, tb)); m.headDropImpact3d = cm(-dot(d, up)); }
  // forward bend of the spine (hips → shoulders vs up), in the up / toward-ball plane
  const bend = W => { const s = mid(v(W, L.ls), v(W, L.rs)); return Math.atan2(dot(s, tb), dot(s, up)) * DEG; };
  m.spineAddress3d = Math.round(bend(A));
  if (IMP) { m.spineImpact3d = Math.round(bend(IMP)); m.postureLoss3d = m.spineAddress3d - m.spineImpact3d; }
  // turns at the top: hip line and shoulder line, level with the ground, vs address
  const turn = (W, i, j) => { const a = flat(sub(v(A, i), v(A, j))), b = flat(sub(v(W, i), v(W, j))); return a && b ? Math.round(Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) * DEG) : null; };
  if (TOP) { m.hipTurnTop3d = turn(TOP, lead.h, trail.h); m.shoulderTurnTop3d = turn(TOP, lead.s, trail.s); if (m.hipTurnTop3d != null && m.shoulderTurnTop3d != null) m.xFactor3d = m.shoulderTurnTop3d - m.hipTurnTop3d; }
  // hands toward the ball halfway down compared with address (hands vs the feet): + = out toward the ball
  const hands = W => sub(mid(v(W, L.lw), v(W, L.rw)), feet(W));
  if (P6) m.handsOutP63d = cm(dot(sub(hands(P6), hands(A)), tb));
  if (IMP) m.handsOutImpact3d = cm(dot(sub(hands(IMP), hands(A)), tb));
  // knees
  const ang = (W, h, k, an) => { const p = sub(v(W, h), v(W, k)), q = sub(v(W, an), v(W, k)); return Math.round(Math.acos(Math.max(-1, Math.min(1, dot(p, q) / (len(p) * len(q))))) * DEG); };
  m.kneeFlex3d = Math.round((ang(A, lead.h, lead.k, lead.a) + ang(A, trail.h, trail.k, trail.a)) / 2);
  if (TOP) m.trailKneeTop3d = ang(TOP, trail.h, trail.k, trail.a);
  m.stanceWidth3d = cm(len(sub(v(A, lead.a), v(A, trail.a))));
  // where the camera looks from, in the golfer's frame: 0° = from behind the hands (down the line), 90° = face-on
  const camDir = [0, 0, -1]; // the camera looks along +z; seen from the golfer, the camera is at −z
  const cx = dot(camDir, tl), cb = dot(camDir, tb);
  const camAz = Math.round(Math.atan2(Math.abs(cb), Math.abs(cx)) * DEG);
  return { metrics: m, camera3d: { offLine: camAz } };
}
