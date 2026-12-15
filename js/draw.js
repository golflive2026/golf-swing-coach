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
export function drawRefs(ctx, lm, w, h, view) {
  if (!lm) return;
  const X = i => lm[i * 3] * w, Y = i => lm[i * 3 + 1] * h;
  ctx.save();
  ctx.setLineDash([8, 7]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  const line = (x1, y1, x2, y2) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
  const r = Math.max(8, Math.hypot(X(11) - X(12), Y(11) - Y(12)) * 0.28);
  if (view === 'face-on') {
    // head box and hip lines: sway check
    ctx.strokeRect(X(0) - r * 1.3, Y(0) - r * 1.4, r * 2.6, r * 2.8);
    const hipL = Math.min(X(23), X(24)), hipR = Math.max(X(23), X(24));
    line(hipL, Y(23) - h * 0.12, hipL, h * 0.95);
    line(hipR, Y(23) - h * 0.12, hipR, h * 0.95);
  } else {
    // spine angle line + "tush line" + head box: early-extension check
    const hx = (X(23) + X(24)) / 2, hy = (Y(23) + Y(24)) / 2, sx = (X(11) + X(12)) / 2, sy = (Y(11) + Y(12)) / 2;
    const dx = sx - hx, dy = sy - hy;
    line(hx - dx * 0.3, hy - dy * 0.3, sx + dx * 0.6, sy + dy * 0.6);
    const ballSide = Math.sign(((X(15) + X(16)) / 2) - hx) || 1;
    const back = hx - ballSide * Math.abs(X(23) - X(24)) * 0.5 - ballSide * w * 0.04;
    line(back, hy - h * 0.15, back, h * 0.95);
    ctx.strokeRect(X(0) - r * 1.3, Y(0) - r * 1.4, r * 2.6, r * 2.8);
  }
  ctx.restore();
}

// Landmarks to highlight for a fault id.
export const FAULT_PARTS = {
  sway: [23, 24, 0], reverse_pivot: [23, 24, 0], restricted_turn: [11, 12], restricted_hips: [23, 24],
  short_backswing: [15, 16, 13, 14], early_extension: [23, 24, 11, 12],
  hands_out: [15, 16, 13, 14], hands_away: [15, 16, 13, 14], over_the_top: [15, 16, 11, 12], head_toward_ball: [0], stand_up: [11, 12, 23, 24], head_dip: [0], head_lift: [0],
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
