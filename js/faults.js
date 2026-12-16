// Fault rules (detection logic). Texts live in coachtext-faults.js (English + Bulgarian).
// severity(m) returns 0 (no fault) .. 1 (severe).

const ramp = (v, start, full) => {
  if (!Number.isFinite(v)) return 0;
  const s = (v - start) / (full - start);
  return s <= 0 ? 0 : Math.min(1, s);
};

export const FAULTS = [
  // ---------------- SETUP ----------------
  {
    id: 'too_close', area: 'Setup', priority: 1, view: 'down-the-line',
    severity: m => ramp(-(m.handsReach ?? NaN), 0.08, 0.25),
    shank: true,
  },
  {
    id: 'too_far', area: 'Setup', priority: 1, view: 'down-the-line',
    severity: m => ramp(m.handsReach, 0.3, 0.5),
  },
  {
    id: 'locked_knees', area: 'Setup', priority: 1, view: 'down-the-line',
    severity: m => ramp(m.kneeFlex, 168, 176),
  },
  {
    id: 'too_upright', area: 'Setup', priority: 2, view: 'down-the-line',
    severity: m => ramp(-(m.spineAddress ?? NaN), -20, -12),
  },
  {
    id: 'too_bent', area: 'Setup', priority: 2, view: 'down-the-line',
    severity: m => ramp(m.spineAddress, 48, 58),
  },
  {
    id: 'stance_narrow', area: 'Setup', priority: 3, view: 'face-on',
    severity: m => ramp(-(m.stanceWidth ?? NaN), -0.85, -0.6),
  },
  {
    id: 'stance_wide', area: 'Setup', priority: 3, view: 'face-on',
    severity: m => ramp(m.stanceWidth, 1.6, 2.0),
  },

  // ---------------- BACKSWING ----------------
  {
    id: 'sway', area: 'Backswing', priority: 2, view: 'face-on',
    severity: m => Math.max(ramp(-(m.hipSwayTop ?? NaN), 0.15, 0.4), ramp(-(m.headSwayTop ?? NaN), 0.2, 0.45)),
  },
  {
    id: 'reverse_pivot', area: 'Backswing', priority: 2, view: 'face-on',
    severity: m => Math.max(ramp(m.hipSwayTop, 0.12, 0.3), ramp(m.headSwayTop, 0.15, 0.35)),
  },
  {
    id: 'restricted_turn', area: 'Backswing', priority: 3, view: 'face-on',
    severity: m => ramp(-(m.shoulderTurn ?? NaN), -55, -30),
  },
  {
    id: 'restricted_hips', area: 'Backswing', priority: 3, view: 'face-on',
    severity: m => ramp(-(m.hipTurn ?? NaN), -20, -8),
  },
  {
    id: 'short_backswing', title: "You don't finish your backswing", area: 'Backswing', priority: 3, view: 'any',
    severity: m => ramp(-(m.backswingLength ?? NaN), -0.2, 0.15),
  },
  {
    id: 'rushed_backswing', area: 'Tempo', priority: 4, view: 'any',
    severity: m => ramp(-(m.backswingTime ?? NaN), -0.62, -0.45),
  },
  {
    id: 'rushed_transition', area: 'Tempo', priority: 4, view: 'any',
    severity: m => ramp(-(m.tempo ?? NaN), -2.4, -1.7),
  },

  {
    id: 'stop_start', area: 'Tempo', priority: 4, view: 'any',
    severity: m => Math.max(ramp(m.tempo, 4.3, 6.5), ramp(m.pauseTop, 0.35, 0.7)),
  },
  // ---------------- DOWNSWING / IMPACT (shank chain) ----------------
  {
    id: 'early_extension', area: 'Downswing', priority: 1.5, view: 'down-the-line',
    severity: m => Math.max(ramp(m.hipsTowardBall, 0.07, 0.2), ramp(m.postureLoss, 7, 15)),
    shank: true,
  },
  {
    id: 'hands_out', area: 'Downswing', priority: 1.5, view: 'down-the-line',
    severity: m => ramp(m.handsOutImpact, 0.2, 0.4),
    shank: true,
  },
  {
    id: 'hands_away', area: 'Downswing', priority: 1.5, view: 'down-the-line',
    severity: m => ramp(m.handsBodyDelivery, 0.78, 1.02), // estimate; to be refined with coach-reviewed swings
    shank: true,
  },
  {
    id: 'over_the_top', area: 'Downswing', priority: 2, view: 'down-the-line',
    severity: m => ramp(m.handPathGap, 0.05, 0.2),
    shank: true,
  },
  // club shaft checks (only when the app found the shaft in the picture)
  {
    id: 'steep_shaft', area: 'Downswing', priority: 1.8, view: 'down-the-line',
    severity: m => ramp(m.shaftP6vsPlane, 6, 18),
    shank: true,
  },
  {
    id: 'little_hinge', area: 'Backswing', priority: 3,
    severity: m => ramp(m.armShaft_armParallel, 125, 150),
  },
  {
    id: 'cast', area: 'Downswing', priority: 2.2,
    severity: m => ramp(m.armShaft_halfDown, 135, 160),
  },
  {
    id: 'flip', area: 'Impact', priority: 2.5, view: 'face-on',
    severity: m => ramp(-m.shaftLeanImpact, 2, 10),
  },
  {
    id: 'head_toward_ball', area: 'Downswing', priority: 2, view: 'down-the-line',
    severity: m => ramp(m.headTowardBall, 0.08, 0.2),
    shank: true,
  },
  {
    id: 'stand_up', area: 'Downswing', priority: 2, view: 'down-the-line',
    severity: m => ramp(m.postureLoss, 8, 16) * (ramp(m.hipsTowardBall, 0.07, 0.2) > 0 ? 0 : 1),
  },
  {
    id: 'head_dip', area: 'Downswing', priority: 4, view: 'face-on',
    severity: m => ramp(m.headHeightImpact, 0.1, 0.22),
  },
  {
    id: 'head_lift', area: 'Downswing', priority: 4, view: 'face-on',
    severity: m => ramp(-(m.headHeightImpact ?? NaN), 0.1, 0.22),
  },
  {
    id: 'hanging_back', area: 'Downswing', priority: 3, view: 'face-on',
    severity: m => ramp(-(m.hipShiftImpact ?? NaN), 0.0, 0.2),
  },
  {
    id: 'lunging', area: 'Downswing', priority: 4, view: 'face-on',
    severity: m => ramp(m.headImpact, 0.12, 0.3),
  },
  {
    id: 'poor_finish', area: 'Finish', priority: 5, view: 'face-on',
    severity: m => ramp(-(m.finishBalance ?? NaN), 0.3, 0.6),
  },
];

// short game: the club must accelerate through the ball (downswing not slower than the backswing),
// and the body stays quiet
const SHORT_FAULTS = [
  { id: 'decel', area: 'Tempo', priority: 1.5, view: 'any', short: true, severity: m => ramp(-(m.tempo ?? NaN), -1.6, -1.1) },
  { id: 'short_rush', area: 'Tempo', priority: 3, view: 'any', short: true, severity: m => ramp(m.tempo, 3.2, 4.5) },
];
export const FAULT_BY_ID = Object.fromEntries([...FAULTS, ...SHORT_FAULTS].map(f => [f.id, f]));

// Shot types: a chip or a pitch is not a short full swing. Coaches (Tour Tempo: 2:1 for the short
// game; Pelz, Utley: little body, no full turn) do not want a full turn, a full backswing or 3:1 tempo there.
export const SHOTS = ['auto', 'full', 'pitch', 'chip', 'bunker'];
const NOT_SHORT = new Set(['short_backswing', 'rushed_backswing', 'rushed_transition', 'stop_start', 'restricted_turn', 'restricted_hips', 'locked_knees', 'poor_finish', 'stance_narrow', 'too_upright', 'too_close', 'hands_away', 'over_the_top', 'steep_shaft', 'little_hinge', 'cast']);
// auto: from how high the hands go (hands at the top vs the shoulders, in torso lengths)
export function shotFromSwing(m) {
  const b = m.backswingLength;
  if (!Number.isFinite(b)) return 'full';
  return b < -0.55 ? 'chip' : b < -0.2 ? 'pitch' : 'full';
}
// club groups: the driver and woods are played from a wider stance, further from the ball and more
// upright; wedges closer and narrower. Shift the numbers so the same fault limits fit each club.
export function clubGroup(club) {
  if (!club) return 'iron';
  if (club === 'Dr') return 'driver';
  if (/W$/.test(club) && club !== 'PW' && club !== 'GW' && club !== 'SW' && club !== 'LW') return 'wood';
  if (club === 'Hy') return 'hybrid';
  if (['PW', 'GW', 'SW', 'LW'].includes(club)) return 'wedge';
  return 'iron';
}
const SHIFT = {
  driver: { handsReach: -0.08, spineAddress: 4, stanceWidth: -0.15 },
  wood: { handsReach: -0.05, spineAddress: 3, stanceWidth: -0.1 },
  hybrid: { handsReach: -0.03, spineAddress: 1.5, stanceWidth: -0.05 },
  wedge: { handsReach: 0.03, spineAddress: -1, stanceWidth: 0.1 },
};
export function detectFaults(view, m0, { shot = 'full', club = null } = {}) {
  const out = [], short = shot === 'chip' || shot === 'pitch' || shot === 'bunker';
  const sh = SHIFT[clubGroup(club)];
  const m = sh ? { ...m0 } : m0;
  if (sh) for (const k in sh) if (Number.isFinite(m[k])) m[k] += sh[k];
  for (const f of [...FAULTS, ...SHORT_FAULTS]) {
    if (f.view !== 'any' && f.view !== view) continue;
    if (short && NOT_SHORT.has(f.id)) continue;
    if (f.short && !short) continue;
    const sev = f.severity(m);
    if (sev > 0.05) out.push({ id: f.id, severity: +sev.toFixed(2) });
  }
  out.sort((a, b) => rank(a) - rank(b));
  return out;
}
// lower = more important to fix first: priority first, then severity
const rank = f => FAULT_BY_ID[f.id].priority - f.severity * 1.5;

// Body-motion score. Weights: setup and shank-chain faults most, rhythm next (it drives the
// other faults for a 20 handicap), finish least. A shank-risk value (0-100, from body moves that
// push the club toward the ball) takes off up to 15 more.
export function swingScore(faults, risk = null) {
  let s = 100;
  for (const f of faults) { const p = FAULT_BY_ID[f.id].priority; s -= f.severity * (p <= 1.5 ? 22 : p <= 2 ? 16 : p <= 4 ? 14 : 6); }
  if (risk && Number.isFinite(risk.score)) s -= Math.min(15, risk.score * 0.15);
  return Math.max(0, Math.round(s));
}

// Choose the single most important fix across many swings.
export function sessionPriority(swings) {
  const agg = {};
  for (const s of swings) for (const f of s.faults || []) {
    const a = agg[f.id] || (agg[f.id] = { id: f.id, count: 0, sev: 0 });
    a.count++; a.sev += f.severity;
  }
  const n = swings.length || 1;
  const list = Object.values(agg).map(a => {
    const freq = a.count / n, avg = a.sev / a.count;
    const score = freq * (0.5 + avg) / FAULT_BY_ID[a.id].priority;
    return { ...a, freq, avg, score };
  }).filter(a => a.freq >= 0.3 || a.count >= 3).sort((x, y) => y.score - x.score);
  return list;
}

