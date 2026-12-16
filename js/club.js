// Club shaft finder for one camera picture (gray pixels) + the body points of the same moment.
// The shaft is a thin straight line that starts at the hands. We look along rays that start near the hands
// and keep the ray where the pixels form a thin dark (or bright) line: darker (or brighter) than both sides.
// No AI model: plain picture maths, so it runs on the phone. Motion blur (impact) hides the shaft: then ok = false.

const LM = { ls: 11, rs: 12, le: 13, re: 14, lw: 15, rw: 16, lh: 23, rh: 24 };

function sampler(img) {
  const { data, w, h } = img;
  return (x, y) => {
    if (x < 0 || y < 0 || x >= w - 1 || y >= h - 1) return NaN;
    const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * w + x0;
    return (data[i] * (1 - fx) + data[i + 1] * fx) * (1 - fy) + (data[i + w] * (1 - fx) + data[i + w + 1] * fx) * fy;
  };
}

// torso length in pixels (shoulder middle to hip middle)
export function torsoPx(lm, w, h) {
  const sx = (lm[LM.ls * 3] + lm[LM.rs * 3]) / 2 * w, sy = (lm[LM.ls * 3 + 1] + lm[LM.rs * 3 + 1]) / 2 * h;
  const hx = (lm[LM.lh * 3] + lm[LM.rh * 3]) / 2 * w, hy = (lm[LM.lh * 3 + 1] + lm[LM.rh * 3 + 1]) / 2 * h;
  return Math.hypot(sx - hx, sy - hy);
}

// score of one ray: thin-line contrast along it
function rayScore(S, ox, oy, ca, sa, r0, r1, d, step) {
  const nx = -sa, ny = ca;
  let dark = 0, bright = 0, nd = 0, nb = 0, n = 0, lastD = r0, lastB = r0, endD = r0, endB = r0;
  for (let r = r0; r <= r1; r += step) {
    const x = ox + ca * r, y = oy + sa * r;
    const c = S(x, y), a = S(x + nx * d, y + ny * d), b = S(x - nx * d, y - ny * d);
    if (Number.isNaN(c) || Number.isNaN(a) || Number.isNaN(b)) break;
    n++;
    const rd = Math.min(a, b) - c, rb = c - Math.max(a, b);
    if (rd > 3) { dark += Math.min(rd, 40); nd++; lastD = r; } else if (r - lastD < 0.12 * (r1 - r0)) endD = r;
    if (rb > 3) { bright += Math.min(rb, 40); nb++; lastB = r; } else if (r - lastB < 0.12 * (r1 - r0)) endB = r;
  }
  if (!n) return { s: 0 };
  const sD = (dark / n) * (nd / n), sB = (bright / n) * (nb / n);
  return sD >= sB ? { s: sD, cover: nd / n, pol: -1, end: Math.max(lastD, endD) } : { s: sB, cover: nb / n, pol: 1, end: Math.max(lastB, endB) };
}

/**
 * img: {data: Uint8Array gray, w, h}; lm: 33×3 normalised body points of the same moment.
 * Returns {ok, ang (degrees, picture angle from the hands toward the club head, 0 = right, 90 = down),
 *          hands:{x,y}, head:{x,y} (end of the seen shaft, px), len (px), score, cover}.
 * opts.near: {ang, tol} keeps the search close to a known angle (the frame before).
 */
export function findShaft(img, lm, opts = {}) {
  const { w, h } = img, S = sampler(img);
  const T = torsoPx(lm, w, h);
  if (!(T > 20)) return { ok: false, why: 'body too small' };
  const hx = (lm[LM.lw * 3] + lm[LM.rw * 3]) / 2 * w, hy = (lm[LM.lw * 3 + 1] + lm[LM.rw * 3 + 1]) / 2 * h;
  const d = Math.max(1.6, T / 70), step = Math.max(1, T / 60);
  const r0 = 0.22 * T, r1 = (opts.maxLen || 1.9) * T;
  const near = opts.near, angs = [];
  // at address the club rests on the ground: the shaft goes DOWN from the hands to near the feet
  for (let a = 0; a < 360; a += 1.5) if ((!near || Math.abs(((a - near.ang + 540) % 360) - 180) <= near.tol) && (!opts.address || Math.sin(a * Math.PI / 180) > 0.34)) angs.push(a);
  // keep the best ray for each angle, then the best few distinct angles
  const byAng = new Map();
  const off = 0.05 * T;
  for (let gy = -2; gy <= 2; gy++) for (let gx = -2; gx <= 2; gx++) {
    const ox = hx + gx * off, oy = hy + gy * off;
    for (const a of angs) {
      const t = a * Math.PI / 180, ca = Math.cos(t), sa = Math.sin(t);
      const sc = rayScore(S, ox, oy, ca, sa, r0, r1, d, step);
      if (!sc.s) continue;
      const o = byAng.get(a);
      if (!o || sc.s > o.s) byAng.set(a, { ...sc, a, ox, oy });
    }
  }
  const sorted = [...byAng.values()].sort((p, q) => q.s - p.s), cands = [];
  for (const c of sorted) { if (cands.every(o => angBetween(o.a, c.a) > 8)) cands.push(c); if (cands.length >= 6) break; }
  // a line that is also there in the reference picture (address, when the club was somewhere else) is part of the room
  const RS = opts.ref ? sampler(opts.ref) : null;
  const still = c => { if (!RS || (opts.refAng != null && angBetween(c.a, opts.refAng) < 25)) return false; const t = c.a * Math.PI / 180, r = rayScore(RS, c.ox, c.oy, Math.cos(t), Math.sin(t), r0, r1, d, step); return r.pol === c.pol && r.s > 0.55 * c.s; };
  const good = cands.filter(c => !still(c));
  let best = good[0] || null, second = good[1] || null;
  if (!best) return { ok: false, why: cands.length ? 'only room lines' : 'no line' };
  // refine: finer angle steps around the best ray
  for (let a = best.a - 1.5; a <= best.a + 1.5; a += 0.5) {
    const t = a * Math.PI / 180, sc = rayScore(S, best.ox, best.oy, Math.cos(t), Math.sin(t), r0, r1, d, step);
    if (sc.s > best.s) best = { ...best, ...sc, a };
  }
  const t = best.a * Math.PI / 180, len = best.end;
  const clear = second ? best.s / second.s : 3;
  // a long straight line in the room (screen edge, door, wall) goes on behind the hands too; a shaft stops at the grip
  const back = rayScore(S, best.ox, best.oy, -Math.cos(t), -Math.sin(t), 0.4 * T, 1.2 * T, d, step);
  const behind = back.pol === best.pol ? back.s / best.s : 0;
  let ok = best.s > 1.2 && best.cover > 0.35 && clear > 1.15 && len > 0.45 * T && behind < 0.5;
  if (opts.address) { // the club head must reach close to the ground (ankle height)
    const ay = Math.max(lm[27 * 3 + 1], lm[28 * 3 + 1]) * h, ey = best.oy + Math.sin(t) * len;
    if (ey < ay - 0.55 * T) ok = false;
  }
  return {
    ok, ang: (best.a + 360) % 360, score: +best.s.toFixed(2), behind: +behind.toFixed(2), cover: +best.cover.toFixed(2), clear: +clear.toFixed(2), pol: best.pol,
    hands: { x: best.ox, y: best.oy }, head: { x: best.ox + Math.cos(t) * len, y: best.oy + Math.sin(t) * len }, len, T,
  };
}

// gray pixels from a canvas / video frame (scaled so the picture is at most maxW wide)
export function grayFrom(src, sw, sh, maxW = 480) {
  const k = Math.min(1, maxW / sw), w = Math.round(sw * k), h = Math.round(sh * k);
  const c = (typeof OffscreenCanvas !== 'undefined') ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data, data = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < data.length; i++, j += 4) data[i] = (px[j] * 77 + px[j + 1] * 150 + px[j + 2] * 29) >> 8;
  return { data, w, h };
}

// ---- what the shaft angles mean (coach checks) ----
const deg = r => r * 180 / Math.PI;
const angBetween = (a, b) => { let x = Math.abs(((a - b) % 360 + 540) % 360 - 180); return x; };

// angle of a picture line (0..180, direction-free) to the ground line
export const lineTilt = a => { const x = ((a % 180) + 180) % 180; return x > 90 ? 180 - x : x; };

/**
 * Club checks from the shaft at the swing positions.
 * shafts: {address, takeaway, armParallel, top, halfDown, impact} each from findShaft (or missing)
 * lms: the same positions' body points; view: 'face-on' | 'down-the-line'; w,h picture size; bdir: +1 when the ball is to the right.
 * Returns metrics (degrees / torso units) + a list of notes.
 */
export function clubMetrics(shafts, lms, view, w, h) {
  const m = {}, P = (lm, i) => ({ x: lm[i * 3] * w, y: lm[i * 3 + 1] * h });
  const A = shafts.address, lmA = lms.address;
  const lead = (lm, hand) => hand === 'L' ? [LM.rs, LM.rw] : [LM.ls, LM.lw];
  const hand = shafts.hand || 'R';
  // lead arm angle (shoulder→wrist) vs shaft (hands→head): the wrist hinge, 180 = no hinge (straight line)
  const hinge = (k) => {
    const s = shafts[k], lm = lms[k];
    if (!s?.ok || !lm) return null;
    const [si, wi] = lead(lm, hand), S = P(lm, si), W = P(lm, wi);
    const armAng = deg(Math.atan2(W.y - S.y, W.x - S.x)); // shoulder → wrist
    return angBetween(armAng, s.ang); // 0 = shaft goes on in the arm's direction, 90 = L shape
  };
  // hinge: arm continues in the shaft direction → 0; L-shape → 90. Coaches speak of the angle between the arm and the shaft: 180 − value
  for (const k of ['address', 'armParallel', 'top', 'halfDown', 'impact']) {
    const v = hinge(k); if (v != null) m['armShaft_' + k] = Math.round(180 - v);
  }
  if (view === 'down-the-line') {
    if (A?.ok) m.shaftPlaneAddress = Math.round(lineTilt(A.ang)); // shaft steepness at address (lie as seen)
    // P2 / P6: the shaft vs the address shaft line. Above the line (+) = steep, below (−) = flat/shallow
    const plane = A?.ok ? { x: A.head.x, y: A.head.y, ang: A.ang } : null;
    const vsPlane = (k) => {
      const s = shafts[k]; if (!plane || !s?.ok) return null;
      // signed angle between this shaft (as a line) and the address plane line
      let diff = lineTilt(s.ang) - lineTilt(plane.ang);
      return Math.round(diff);
    };
    const p6 = vsPlane('halfDown'); if (p6 != null) m.shaftP6vsPlane = p6;   // + = steeper than at address (over the top), − = flatter
    // butt end at P3 (lead arm parallel) should point at the ball line: grip end position vs the address plane line
    const s3 = shafts.armParallel;
    if (plane && s3?.ok) {
      // the butt end is the other end of the shaft line from the hands; check on which side of the plane line the extended butt line passes at ball height
      const t = s3.ang * Math.PI / 180, bx = Math.cos(t + Math.PI), by = Math.sin(t + Math.PI);
      if (Math.abs(by) > 0.15) {
        const k = (plane.y - s3.hands.y) / by; const x = s3.hands.x + bx * k; // where the butt line meets the ball's height
        const T = s3.T || 100; m.buttVsBallP3 = +(((x - plane.x) * (shafts.bdir || 1)) / T).toFixed(2); // + = beyond the ball (flat), − = toward the toes (steep)
      }
    }
    const s4 = shafts.top;
    if (s4?.ok) m.shaftTop = Math.round(lineTilt(s4.ang)); // 0 = level with the ground at the top
  } else {
    // face-on: shaft lean at address and impact (+ = hands ahead of the head, toward the target)
    const lean = (k) => { const s = shafts[k]; if (!s?.ok) return null; const vx = s.head.x - s.hands.x, vy = s.head.y - s.hands.y; if (vy <= 0) return null; return Math.round(deg(Math.atan2(-vx * (shafts.tdir || 1), vy))); };
    const la = lean('address'); if (la != null) m.shaftLeanAddress = la;
    const li = lean('impact'); if (li != null) m.shaftLeanImpact = li;
    const s4 = shafts.top; if (s4?.ok) m.shaftTop = Math.round(lineTilt(s4.ang));
  }
  return m;
}

/**
 * Follow the shaft through a swing. getImg(i) gives the gray picture of frame i (or null), lms[i] its body points.
 * from/to: frame range (address … finish). Starts where the shaft is clear at address, then follows it frame by frame:
 * each frame searches only near the last angle (+ its speed), so straight lines in the room are not taken.
 * Returns an array (index = frame) of findShaft results or null.
 */
export async function trackShaft(getImg, lms, from, to, opts = {}) {
  const out = [];
  let prev = null, vel = 0, miss = 0, k = from, refImg = null;
  // start: the first clear shaft in the first frames (address), the same on 2 frames in a row
  for (; k <= Math.min(to, from + 12); k++) {
    const img = await getImg(k); if (!img || !lms[k]) continue;
    const r = findShaft(img, lms[k], { ...opts, address: true });
    if (r.ok && prev && angBetween(r.ang, prev.ang) < 6) { out[k] = r; refImg = { data: img.data.slice(), w: img.w, h: img.h }; break; }
    prev = r.ok ? r : null;
  }
  if (!out[k]) return out;
  prev = out[k];
  const refAng = prev.ang;
  // the room picture: a few frames later (the first frames of an export can fade in), club still at address
  for (let j = k + 8; j > k + 1; j--) {
    const img = j <= to ? await getImg(j) : null; if (!img || !lms[j]) continue;
    const r = findShaft(img, lms[j], { ...opts, address: true });
    if (r.ok && angBetween(r.ang, refAng) < 6) { refImg = { data: img.data.slice(), w: img.w, h: img.h }; break; }
  }
  for (let i = k + 1; i <= to; i++) {
    const img = await getImg(i); if (!img || !lms[i]) { miss++; continue; }
    const step = miss + 1, guess = prev.ang + vel * step;
    const base = { ...opts, ref: refImg, refAng };
    // near the last angle first; after a few lost frames (club pointing at the camera, blur) look everywhere
    let r = findShaft(img, lms[i], { ...base, near: { ang: guess, tol: Math.min(80, 14 + Math.abs(vel) * 0.8 * step + miss * 12) } });
    if (!r.ok && miss >= 2) r = findShaft(img, lms[i], base);
    if (r.ok) {
      const d = ((r.ang - prev.ang + 540) % 360) - 180;
      vel = miss ? d / step : 0.5 * vel + 0.5 * (d / step);
      out[i] = r; prev = r; miss = 0;
    } else { out[i] = null; miss++; }
  }
  return out;
}

/**
 * Body outline next to the hips at address, from the picture: where the body ends and the room begins.
 * Down-the-line: the back of the seat ("tush line"). Face-on: the outside of each hip (sway lines).
 * Looks along short rows from the hip joint outwards and takes the strongest light/dark step; the middle of many rows.
 * Returns x positions in pixels (or null when the rows do not agree).
 */
export function bodyEdges(img, lm, view) {
  const { w, h } = img, S = sampler(img), T = torsoPx(lm, w, h);
  if (!(T > 20)) return null;
  const X = i => lm[i * 3] * w, Y = i => lm[i * 3 + 1] * h;
  const hipY = (Y(23) + Y(24)) / 2;
  const scan = (x0, dir, y0, y1) => {
    const xs = [];
    for (let y = y0; y <= y1; y += Math.max(1, T / 40)) {
      let best = 0, bx = null; const prof = [];
      for (let r = 0.08 * T; r <= 0.4 * T; r += 1) { const x = x0 + dir * r; const v = (S(x, y - 1) + S(x, y) + S(x, y + 1)) / 3; prof.push([x, v]); }
      for (let k = 3; k < prof.length - 3; k++) {
        const g = Math.abs((prof[k + 1][1] + prof[k + 2][1] + prof[k + 3][1]) - (prof[k - 1][1] + prof[k - 2][1] + prof[k - 3][1])) / 3;
        if (g > best) { best = g; bx = prof[k][0]; }
      }
      if (bx != null && best > 8) xs.push(bx);
    }
    if (xs.length < 4) return null;
    xs.sort((a, b) => a - b);
    const med = xs[xs.length >> 1], iqr = xs[Math.floor(xs.length * 0.75)] - xs[Math.floor(xs.length * 0.25)];
    return iqr < 0.18 * T ? med : null;
  };
  if (view === 'face-on') {
    const l = X(23) < X(24) ? 23 : 24, r = l === 23 ? 24 : 23;
    return { T, left: scan(X(l), -1, hipY - 0.05 * T, hipY + 0.2 * T), right: scan(X(r), 1, hipY - 0.05 * T, hipY + 0.2 * T) };
  }
  const bdir = Math.sign((X(15) + X(16)) / 2 - (X(23) + X(24)) / 2) || 1;
  const rear = bdir > 0 ? Math.min(X(23), X(24)) : Math.max(X(23), X(24));
  return { T, bdir, back: scan(rear, -bdir, hipY, hipY + 0.3 * T), rearHip: rear };
}
