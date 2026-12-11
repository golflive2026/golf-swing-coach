// Live swing detector: decides when to start/stop the recorder.
// Push one pose frame at a time; it emits events through callbacks.
// States: wait -> armed (golfer at address, recording) -> swing -> follow -> complete

export class LiveDetector {
  constructor({ ar = 9 / 16, onArm, onRearm, onCancel, onComplete, onStatus } = {}) {
    Object.assign(this, { ar, onArm, onRearm, onCancel, onComplete, onStatus });
    this.reset();
  }
  reset() {
    this.state = 'wait';
    this.T = null; this.prev = null; this.stillSince = null;
    this.armT = 0; this.addrH = 0; this.maxH = -9; this.swingT = 0; this.impactT = 0;
    this.cooldownUntil = 0; this.midSince = null;
  }
  _status(s, extra) { if (this.onStatus) this.onStatus(s, extra); }

  push(t, lm) {
    const ar = this.ar;
    const P = i => ({ x: lm[i * 3] * ar, y: lm[i * 3 + 1], v: lm[i * 3 + 2] });
    const sh = mid(P(11), P(12)), hp = mid(P(23), P(24)), hands = mid(P(15), P(16));
    const torso = Math.hypot(sh.x - hp.x, sh.y - hp.y);
    this.T = this.T == null ? torso : this.T * 0.95 + torso * 0.05;
    const T = this.T;
    const h = (hp.y - hands.y) / T;
    let spd = 0;
    if (this.prev && t > this.prev.t) spd = Math.hypot(hands.x - this.prev.hands.x, hands.y - this.prev.hands.y) / T / (t - this.prev.t);
    this.prev = { t, hands };
    const feetVisible = Math.min(P(27).v, P(28).v) > 0.4;
    const headVisible = P(0).v > 0.4;

    switch (this.state) {
      case 'wait': {
        if (t < this.cooldownUntil) break;
        if (!feetVisible || !headVisible) { this.stillSince = null; this._status('frame', { feet: feetVisible, head: headVisible }); break; }
        if (h < -0.2 && spd < 1.0) {
          if (this.stillSince == null) this.stillSince = t;
          if (t - this.stillSince >= 0.4) {
            this.state = 'armed'; this.armT = t; this.addrH = h; this.midSince = null;
            this._status('armed');
            this.onArm && this.onArm(t);
          }
        } else { this.stillSince = null; this._status('ready'); }
        break;
      }
      case 'armed': {
        if (h < -0.2) this.addrH = this.addrH * 0.9 + h * 0.1;
        if (h > this.addrH + 1.0) {
          this.state = 'swing'; this.swingT = t; this.maxH = h; this._status('swing');
        } else if (t - this.armT > 10) {
          // long address / waggles: restart the clip so it stays short
          this.armT = t; this.onRearm && this.onRearm(t);
        } else if (h > -0.1) {
          if (this.midSince == null) this.midSince = t;
          if (t - this.midSince > 2) this._cancel(t); // walked away / not swinging
        } else this.midSince = null;
        break;
      }
      case 'swing': {
        this.maxH = Math.max(this.maxH, h);
        if (this.maxH - h > 0.5 && h < this.addrH + 0.3) { this.state = 'follow'; this.impactT = t; }
        else if (t - this.swingT > 3) this._cancel(t);
        break;
      }
      case 'follow': {
        if (t - this.impactT >= 1.3) {
          this.state = 'wait'; this.stillSince = null; this.cooldownUntil = t + 0.8;
          this._status('saving');
          this.onComplete && this.onComplete(t);
        }
        break;
      }
    }
    return { h, spd, state: this.state };
  }
  _cancel(t) {
    this.state = 'wait'; this.stillSince = null; this.cooldownUntil = t + 0.3;
    this._status('ready');
    this.onCancel && this.onCancel(t);
  }
}
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
