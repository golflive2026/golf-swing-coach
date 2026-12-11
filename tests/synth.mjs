// Synthetic stick-figure swings for testing the engine (portrait 9:16 camera).
export const AR = 9 / 16;

const lerp = (a, b, u) => a + (b - a) * u;
const ease = u => u * u * (3 - 2 * u);

// Build one pose (height units) for a given phase description.
function poseFaceOn(p) {
  // p: { hx, hy, swayHip, swayHead, shTurn, hipTurn, headDy }
  const cx = 0.28 + p.swayHip;
  const hip = { x: cx, y: 0.55 };
  const sh = { x: 0.28 + p.swayHip * 0.7, y: 0.35 };
  const shW = 0.08 * Math.cos(p.shTurn * Math.PI / 180);
  const hpW = 0.05 * Math.cos(p.hipTurn * Math.PI / 180);
  const pts = {};
  pts[0] = { x: 0.28 + p.swayHead, y: 0.28 + (p.headDy || 0) };
  // lead side (left landmark) is toward target = +x for a right-hander filmed face-on
  pts[11] = { x: sh.x + shW, y: sh.y }; pts[12] = { x: sh.x - shW, y: sh.y };
  pts[23] = { x: hip.x + hpW, y: hip.y }; pts[24] = { x: hip.x - hpW, y: hip.y };
  pts[25] = { x: 0.28 + 0.07, y: 0.7 }; pts[26] = { x: 0.28 - 0.07, y: 0.7 };
  pts[27] = { x: 0.28 + 0.08, y: 0.85 }; pts[28] = { x: 0.28 - 0.08, y: 0.85 };
  pts[15] = { x: p.hx + 0.01, y: p.hy }; pts[16] = { x: p.hx - 0.01, y: p.hy + 0.01 };
  const lw = pts[15];
  pts[13] = { x: (pts[11].x + lw.x) / 2 + (p.elbowOut || 0), y: (pts[11].y + lw.y) / 2 };
  pts[14] = { x: (pts[12].x + pts[16].x) / 2, y: (pts[12].y + pts[16].y) / 2 };
  return pts;
}

function poseDTL(p) {
  // golfer faces +x (ball to the right). p: { hx, hy, hipX, spine, headDx }
  const T = 0.2;
  const hip = { x: 0.22 + p.hipX, y: 0.55 };
  const a = p.spine * Math.PI / 180;
  const sh = { x: hip.x + T * Math.sin(a), y: hip.y - T * Math.cos(a) };
  const pts = {};
  pts[0] = { x: sh.x + 0.05 + (p.headDx || 0), y: sh.y - 0.06 };
  pts[11] = { x: sh.x + 0.01, y: sh.y }; pts[12] = { x: sh.x - 0.01, y: sh.y };
  pts[23] = { x: hip.x + 0.01, y: hip.y }; pts[24] = { x: hip.x - 0.01, y: hip.y };
  const kneeBend = p.knee ?? 0.04;
  pts[25] = { x: 0.22 + 0.02 + kneeBend, y: 0.70 }; pts[26] = { x: 0.22 + kneeBend, y: 0.70 };
  pts[27] = { x: 0.24, y: 0.86 }; pts[28] = { x: 0.22, y: 0.86 };
  pts[15] = { x: p.hx, y: p.hy }; pts[16] = { x: p.hx - 0.005, y: p.hy + 0.01 };
  pts[13] = { x: (pts[11].x + p.hx) / 2, y: (pts[11].y + p.hy) / 2 };
  pts[14] = { x: (pts[12].x + p.hx) / 2, y: (pts[12].y + p.hy) / 2 };
  return pts;
}

function toLm(pts) {
  const lm = new Array(99).fill(0);
  for (let i = 0; i < 33; i++) {
    const p = pts[i] || { x: 0.28, y: 0.5 };
    lm[i * 3] = p.x / AR; lm[i * 3 + 1] = p.y; lm[i * 3 + 2] = 0.95;
  }
  return lm;
}

// keyframes: [{t, ...params}] ; params interpolated with easing
function sample(keys, fps, build, noise = 0) {
  const frames = [];
  const end = keys[keys.length - 1].t;
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 - 0.5) * 2; };
  for (let t = 0; t <= end; t += 1 / fps) {
    let k = 0;
    while (k < keys.length - 2 && keys[k + 1].t < t) k++;
    const A = keys[k], B = keys[k + 1];
    const u = ease(Math.min(1, Math.max(0, (t - A.t) / (B.t - A.t))));
    const p = {};
    for (const key of Object.keys(A)) if (key !== 't') p[key] = lerp(A[key], B[key] ?? A[key], u);
    const lm = toLm(build(p));
    if (noise) for (let i = 0; i < 99; i += 3) { lm[i] += rnd() * noise; lm[i + 1] += rnd() * noise; }
    frames.push({ t: +t.toFixed(4), lm });
  }
  return frames;
}

export function faceOnSwing(o = {}) {
  const { B = 0.85, D = 0.28, sway = 0, topH = 0.16, turn = 90, hipTurn = 45, start = 1.0, fps = 30, noise = 0.0015, headDy = 0, elbowOut = 0 } = o;
  const base = { swayHip: 0, swayHead: 0, shTurn: 0, hipTurn: 0, headDy: 0, elbowOut: 0 };
  const keys = [
    { t: 0, hx: 0.29, hy: 0.65, ...base },
    { t: start, hx: 0.29, hy: 0.65, ...base },
    { t: start + B * 0.5, hx: 0.12, hy: 0.52, ...base, swayHip: -sway * 0.6, swayHead: -sway * 0.5, shTurn: turn * 0.6, hipTurn: hipTurn * 0.6 },
    { t: start + B, hx: 0.17, hy: topH, ...base, swayHip: -sway, swayHead: -sway * 0.8, shTurn: turn, hipTurn, elbowOut },
    { t: start + B + D * 0.6, hx: 0.20, hy: 0.50, ...base, swayHip: 0.02, shTurn: 20, hipTurn: 20, headDy: headDy * 0.6 },
    { t: start + B + D, hx: 0.30, hy: 0.65, ...base, swayHip: 0.04, shTurn: 10, hipTurn: 30, headDy },
    { t: start + B + D + 0.15, hx: 0.42, hy: 0.45, ...base, swayHip: 0.06, shTurn: 40, hipTurn: 50 },
    { t: start + B + D + 0.45, hx: 0.36, hy: 0.15, ...base, swayHip: 0.08, swayHead: 0.06, shTurn: 80, hipTurn: 80 },
    { t: start + B + D + 1.8, hx: 0.36, hy: 0.15, ...base, swayHip: 0.08, swayHead: 0.06, shTurn: 80, hipTurn: 80 },
  ];
  return sample(keys, fps, poseFaceOn, noise);
}

export function dtlSwing(o = {}) {
  const { B = 0.85, D = 0.28, start = 1.0, fps = 30, noise = 0.0015, earlyExt = 0, handsOut = 0, reach = 0, spine = 36, standUp = 0, headDx = 0 } = o;
  const hx0 = 0.22 + 0.2 * Math.sin(spine * Math.PI / 180) + 0.02 + reach;
  const keys = [
    { t: 0, hx: hx0, hy: 0.66, hipX: 0, spine, headDx: 0 },
    { t: start, hx: hx0, hy: 0.66, hipX: 0, spine, headDx: 0 },
    { t: start + B * 0.5, hx: hx0 - 0.15, hy: 0.50, hipX: 0, spine, headDx: 0 },
    { t: start + B, hx: hx0 - 0.12, hy: 0.18, hipX: 0, spine, headDx: 0 },
    { t: start + B + D * 0.6, hx: hx0 - 0.08, hy: 0.50, hipX: earlyExt * 0.6, spine: spine - standUp * 0.6, headDx: headDx * 0.6 },
    { t: start + B + D, hx: hx0 + handsOut, hy: 0.66, hipX: earlyExt, spine: spine - standUp, headDx },
    { t: start + B + D + 0.15, hx: hx0 + 0.08, hy: 0.45, hipX: earlyExt, spine: spine - standUp - 5, headDx },
    { t: start + B + D + 0.45, hx: hx0 - 0.05, hy: 0.15, hipX: earlyExt, spine: 10, headDx },
    { t: start + B + D + 1.8, hx: hx0 - 0.05, hy: 0.15, hipX: earlyExt, spine: 10, headDx },
  ];
  return sample(keys, fps, poseDTL, noise);
}

// Several swings in one long recording (for import tests), with time stretch.
export function session(swings, stretch = 1, gap = 2.0) {
  const out = [];
  let offset = 0;
  for (const s of swings) {
    for (const f of s) out.push({ t: +((f.t + offset) * stretch).toFixed(4), lm: f.lm });
    offset += s[s.length - 1].t + gap;
    // idle walking between swings: hands low, moving
    const last = s[s.length - 1];
    for (let t = 1 / 30; t < gap; t += 1 / 30) {
      const lm = last.lm.slice();
      for (let i = 0; i < 99; i += 3) { lm[i + 1] = lm[i + 1] + 0.0; }
      lm[15 * 3 + 1] = 0.66; lm[16 * 3 + 1] = 0.67; // hands dropped
      out.push({ t: +((offset - gap + t) * stretch).toFixed(4), lm });
    }
  }
  return out;
}
