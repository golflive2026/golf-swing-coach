// Live putt capture for the face-on camera. Keeps the last ~15 s of body tracking, and every
// 0.3 s runs the same putt finder used for imports. A putt is handed over 0.5 s after the finish.
import { findPutts } from './putt-engine.js';

export class PuttCapture {
  constructor({ ar = 9 / 16, hand = 'R', keep = 15, onPutt = null } = {}) {
    Object.assign(this, { ar, hand, keep, onPutt });
    this.frames = []; this.lastCheck = -1e9; this.lastImpact = -1e9;
  }
  push(t, lm) {
    if (lm) this.frames.push({ t, lm });
    while (this.frames.length && t - this.frames[0].t > this.keep) this.frames.shift();
    if (t - this.lastCheck < 0.3) return;
    this.lastCheck = t;
    const found = findPutts(this.frames, this.ar, { hand: this.hand });
    for (const s of found) {
      if (s.times.impact <= this.lastImpact + 0.3) continue;
      if (s.times.finish > t - 0.5) continue; // still swinging through
      this.lastImpact = s.times.impact;
      const t0 = s.times.address - 0.8, t1 = s.times.finish + 0.6;
      this.onPutt && this.onPutt(s, this.frames.filter(f => f.t >= t0 && f.t <= t1), { t0, t1 });
    }
  }
  // true when the hands have hardly moved for `sec` seconds (safe moment to restart a recording)
  quiet(sec = 1) {
    const F = this.frames; if (F.length < 3) return true;
    const tEnd = F[F.length - 1].t; const xs = [];
    for (let i = F.length - 1; i >= 0 && tEnd - F[i].t <= sec; i--) xs.push((F[i].lm[15 * 3] + F[i].lm[16 * 3]) / 2);
    const sw = Math.abs(F[F.length - 1].lm[11 * 3] - F[F.length - 1].lm[12 * 3]) || 0.08;
    return (Math.max(...xs) - Math.min(...xs)) / sw < 0.05;
  }
}
