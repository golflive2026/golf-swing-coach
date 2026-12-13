// Live auto-capture. Recording starts as soon as the golfer stands fairly still in view,
// and every ~0.35 s the SAME swing finder used for imports scans the recording so far.
// When a complete swing is found (0.8 s after the finish) the clip is handed over.
import { findSwings } from './engine.js';

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export class AutoCapture {
  constructor({ ar = 9 / 16, onArm, onRearm, onCancel, onComplete, onStatus, maxClip = 12 } = {}) {
    Object.assign(this, { ar, onArm, onRearm, onCancel, onComplete, onStatus, maxClip });
    this.reset();
  }
  reset() {
    this.state = 'idle'; this.frames = []; this.hist = []; this.T = null;
    this.armT = 0; this.lastCheck = 0; this.lostSince = null; this.cooldownUntil = 0; this.lastStatus = '';
    this.addrH = null;
  }
  _status(s) { if (s !== this.lastStatus) { this.lastStatus = s; this.onStatus && this.onStatus(s); } }

  _still(T) {
    const h = this.hist;
    if (h.length < 4 || h[h.length - 1].t - h[0].t < 0.3) return false;
    const mx = h.reduce((a, p) => a + p.x, 0) / h.length, my = h.reduce((a, p) => a + p.y, 0) / h.length;
    return h.every(p => Math.hypot(p.x - mx, p.y - my) / T < 0.25);
  }

  push(t, lm) {
    if (!lm) {
      if (this.lostSince == null) this.lostSince = t;
      // golfer walked out / tracking lost right after the swing: save what we have
      if (this.state === 'rec' && t - this.lostSince > 0.4 && this._check(t, true)) return this.state;
      if (this.state === 'rec' && t - this.lostSince > 3) this._cancel(t);
      if (this.state === 'idle') this._status('frame');
      return this.state;
    }
    this.lostSince = null;
    const ar = this.ar;
    const P = i => ({ x: lm[i * 3] * ar, y: lm[i * 3 + 1], v: lm[i * 3 + 2] });
    const sh = mid(P(11), P(12)), hp = mid(P(23), P(24)), hands = mid(P(15), P(16));
    const torso = Math.hypot(sh.x - hp.x, sh.y - hp.y);
    if (torso > 0.02) this.T = this.T == null ? torso : this.T * 0.9 + torso * 0.1;
    const T = this.T || 0.2;
    const h = (hp.y - hands.y) / T;
    this.hist.push({ t, x: hands.x, y: hands.y, h, lm });
    while (this.hist.length && t - this.hist[0].t > 0.45) this.hist.shift();
    const bodyVis = (P(11).v + P(12).v + P(23).v + P(24).v) / 4 > 0.3;

    if (this.state === 'idle') {
      if (t < this.cooldownUntil) return this.state;
      if (!bodyVis) { this._status('frame'); return this.state; }
      if (h < 0.5 && this._still(T)) {
        // keep the last ~0.45 s before recording starts: it holds the address if you swing right away
        this.state = 'rec'; this.armT = t; this.frames = this.hist.map(p => ({ t: p.t, lm: p.lm })); this.lastCheck = t; this.addrH = h;
        this._status('armed');
        this.onArm && this.onArm(t);
      } else this._status('ready');
      return this.state;
    }

    // recording
    this.frames.push({ t, lm });
    if (h < this.addrH + 0.3 && this._still(T)) this.addrH = this.addrH * 0.8 + h * 0.2;
    this._status(h > this.addrH + 0.8 ? 'swing' : 'armed');
    if (this._check(t, false)) return this.state;
    const age = t - this.armT;
    if (age > this.maxClip) {
      const recentHigh = this.hist.some(p => p.h > this.addrH + 0.6);
      if (!recentHigh && this._still(T)) { // waiting at address or idle: restart the clip to keep it short
        this.lastCheck = -1; if (this._check(t, true)) return this.state; // but first save a swing that is already in it
        this.armT = t; this.frames = []; this.lastCheck = t; this.addrH = h;
        this.onRearm && this.onRearm(t);
      } else if (age > this.maxClip * 2) { this.lastCheck = -1; if (!this._check(t, true)) this._cancel(t); }
    }
    return this.state;
  }
  // Run the swing finder on the clip so far; hand over a complete swing.
  _check(t, force) {
    if (t - this.lastCheck < 0.35 || this.frames.length < 8) return false;
    this.lastCheck = t;
    // live: only complete swings that start from a still address (practice moves and partial
    // motions are left out)
    const sw = findSwings(this.frames, this.ar, { ts: 1 }).filter(s => !s.partial.address);
    if (!sw.length) return false;
    const s = sw[0];
    // wait for the finish (unless the golfer left the frame: then keep what we have)
    // (a finish the camera cannot see counts once the golfer has been back to rest 2 s after impact)
    const waitFinish = s.finish == null || s.partial.finish ? t - s.times.impact < 2 : t - this.frames[s.finish].t < 0.8;
    if (!force && waitFinish) return false;
    const frames = this.frames;
    this.state = 'idle'; this.frames = []; this.hist = []; this.cooldownUntil = t + 0.5;
    this._status('saving');
    this.onComplete && this.onComplete(t, frames, s);
    return true;
  }
  _cancel(t) {
    this.state = 'idle'; this.frames = []; this.hist = []; this.cooldownUntil = t + 0.3;
    this._status('ready');
    this.onCancel && this.onCancel(t);
  }
}
