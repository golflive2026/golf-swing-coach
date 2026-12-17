// Skeleton + coaching reference lines drawn over video.
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32], [27, 29], [28, 30]];

export function drawSkeleton(ctx, lm, w, h, { color = '#7CFFB2', width = 3, highlight = [] } = {}) {
  if (!lm) return;
  const X = i => lm[i * 3] * w, Y = i => lm[i * 3 + 1] * h;
  ctx.lineCap = 'round'; ctx.lineWidth = width;
  for (const [a, b] of BONES) {
    if (lm[a * 3 + 2] < 0.2 && lm[b * 3 + 2] < 0.2) continue;
    ctx.strokeStyle = highlight.includes(a) || highlight.includes(b) ? '#FF5A5A' : color;
    ctx.beginPath(); ctx.moveTo(X(a), Y(a)); ctx.lineTo(X(b), Y(b)); ctx.stroke();
  }
  // hands + head
  ctx.fillStyle = '#FFD166';
  const hx = (X(15) + X(16)) / 2, hy = (Y(15) + Y(16)) / 2;
  ctx.beginPath(); ctx.arc(hx, hy, width * 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = highlight.includes(0) ? '#FF5A5A' : color;
  const r = Math.max(8, Math.hypot(X(11) - X(12), Y(11) - Y(12)) * 0.28);
  ctx.beginPath(); ctx.arc(X(0), Y(0), r, 0, Math.PI * 2); ctx.stroke();
}

// Reference lines frozen at address: what a coach draws on the screen.
// edges (optional, from the picture): {back} seat line x / {left,right} outside of the hips, in 0..1 of the width.
// Without edges the lines are put where the body outline usually is: hip joints sit inside the body.
export function drawRefs(ctx, lm, w, h, view, edges = null) {
  if (!lm) return;
  const X = i => lm[i * 3] * w, Y = i => lm[i * 3 + 1] * h;
  ctx.save();
  ctx.setLineDash([8, 7]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  const line = (x1, y1, x2, y2) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
  const r = Math.max(8, Math.hypot(X(11) - X(12), Y(11) - Y(12)) * 0.28);
  const T = Math.hypot((X(11) + X(12)) / 2 - (X(23) + X(24)) / 2, (Y(11) + Y(12)) / 2 - (Y(23) + Y(24)) / 2);
  const hy = (Y(23) + Y(24)) / 2, ankY = Math.max(Y(27), Y(28));
  if (view === 'face-on') {
    // head box and hip lines (outside of each hip): sway check
    ctx.strokeRect(X(0) - r * 1.3, Y(0) - r * 1.4, r * 2.6, r * 2.8);
    const l = Math.min(X(23), X(24)), rr = Math.max(X(23), X(24));
    const xl = edges && edges.left != null ? edges.left * w : l - 0.18 * T, xr = edges && edges.right != null ? edges.right * w : rr + 0.18 * T;
    line(xl, hy - 0.45 * T, xl, ankY); line(xr, hy - 0.45 * T, xr, ankY);
  } else {
    // spine angle line + "tush line" (touching the seat) + head box: early-extension check
    const hx = (X(23) + X(24)) / 2, sx = (X(11) + X(12)) / 2, sy = (Y(11) + Y(12)) / 2;
    const dx = sx - hx, dy = sy - hy;
    line(hx - dx * 0.3, hy - dy * 0.3, sx + dx * 0.6, sy + dy * 0.6);
    const ballSide = Math.sign(((X(15) + X(16)) / 2) - hx) || 1;
    const rear = ballSide > 0 ? Math.min(X(23), X(24)) : Math.max(X(23), X(24));
    const back = edges && edges.back != null ? edges.back * w : rear - ballSide * 0.22 * T;
    line(back, hy - 0.5 * T, back, ankY);
    ctx.strokeRect(X(0) - r * 1.3, Y(0) - r * 1.4, r * 2.6, r * 2.8);
  }
  ctx.restore();
}

// Club shaft: the address shaft line (dashed, long, like coaches draw it) and the shaft found at this moment.
export function drawShaft(ctx, w, h, plane, now) {
  ctx.save(); const lw = Math.max(2.5, w / 260); ctx.lineCap = 'round';
  if (plane) {
    const [, hx, hy, ex, ey] = plane, ax = ex * w, ay = ey * h, bx = hx * w, by = hy * h, k = 2.6;
    ctx.setLineDash([lw * 3, lw * 2]); ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(80,220,255,.85)';
    ctx.beginPath(); ctx.moveTo(ax - (bx - ax) * 0.15, ay - (by - ay) * 0.15); ctx.lineTo(ax + (bx - ax) * k, ay + (by - ay) * k); ctx.stroke();
  }
  if (now) {
    const [, hx, hy, ex, ey] = now;
    ctx.setLineDash([]); ctx.lineWidth = lw * 1.2; ctx.strokeStyle = 'rgba(255,80,220,.95)';
    ctx.beginPath(); ctx.moveTo(hx * w, hy * h); ctx.lineTo(ex * w, ey * h); ctx.stroke();
  }
  ctx.restore();
}

// Landmarks to highlight for a fault id.
export const FAULT_PARTS = {
  sway: [23, 24, 0], reverse_pivot: [23, 24, 0], restricted_turn: [11, 12], restricted_hips: [23, 24],
  short_backswing: [15, 16, 13, 14], early_extension: [23, 24, 11, 12],
  hands_out: [15, 16, 13, 14], hands_away: [15, 16, 13, 14], heel_strike: [15, 16], toe_strike: [15, 16], face_closed: [15, 16], face_open: [15, 16], path_out_in: [15, 16, 13, 14], steep_shaft: [15, 16, 13, 14], little_hinge: [15, 16, 13, 14], cast: [15, 16, 13, 14], flip: [15, 16], over_the_top: [15, 16, 11, 12], head_toward_ball: [0], stand_up: [11, 12, 23, 24], head_dip: [0], head_lift: [0],
  hanging_back: [23, 24], lunging: [0], poor_finish: [23, 24, 27, 28], too_close: [15, 16], too_far: [15, 16],
  locked_knees: [25, 26], too_upright: [11, 12, 23, 24], too_bent: [11, 12, 23, 24],
  stance_narrow: [27, 28], stance_wide: [27, 28], rushed_transition: [15, 16], stop_start: [15, 16], rushed_backswing: [15, 16],
};

export function nearestFrame(frames, t) {
  let lo = 0, hi = frames.length - 1;
  if (hi < 0) return null;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (frames[m].t < t) lo = m; else hi = m; }
  return Math.abs(frames[lo].t - t) <= Math.abs(frames[hi].t - t) ? lo : hi;
}
