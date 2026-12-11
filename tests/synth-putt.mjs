// Synthetic face-on putting strokes (portrait 9:16 camera) for the putting engine tests.
export const AR = 9 / 16;
const ease = u => u * u * (3 - 2 * u);
const easeIn = u => u * u;           // accelerating (good: fastest at/after impact)
const easeOut = u => 1 - (1 - u) * (1 - u); // decelerating into the ball

// o: back (sec), fwd (sec to impact), len (hands backstroke, height units), thr (through/back),
// decel, rock (0..1 share of motion from the shoulders), head (head drift), sway, fps, noise
export function putt(o = {}) {
  const { start = 1.0, back = 0.6, fwd = 0.3, len = 0.03, thr = 1.1, decel = false, rock = 1, head = 0, headLift = 0, sway = 0, fps = 30, noise = 0.0008, hold = 1.2, hand = 'R' } = o;
  const frames = [];
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 - 0.5) * 2; };
  const dir = hand === 'R' ? 1 : -1; // target to the viewer's right for a right-hander
  const end = start + back + fwd * 2 + hold;
  for (let t = 0; t <= end; t += 1 / fps) {
    let d; // hand offset along the target line (+ toward target)
    if (t < start) d = 0;
    else if (t < start + back) d = -len * ease((t - start) / back);
    else if (t < start + back + fwd) { const u = (t - start - back) / fwd; d = -len + len * (decel ? easeOut(u) : easeIn(u)); }
    else { const u = Math.min(1, (t - start - back - fwd) / (fwd * 1.2)); d = len * thr * (decel ? Math.min(1, u * 0.6) : easeOut(u)); }
    const prog = Math.max(-1, Math.min(1.5, d / len)); // stroke progress for body parts
    const ang = Math.asin(Math.max(-0.9, Math.min(0.9, d / 0.3))); // arm pendulum angle (rad)
    const tilt = rock * ang; // shoulder line rocks with the pendulum
    const cx = 0.28, shY = 0.38, sw = 0.08;
    const pts = {};
    const sx = Math.cos(tilt) * sw, sy = Math.sin(tilt) * sw * dir;
    const L = hand === 'R' ? 11 : 12, T = hand === 'R' ? 12 : 11;
    pts[L] = { x: cx + dir * sx, y: shY + sy };  // lead shoulder (toward target)
    pts[T] = { x: cx - dir * sx, y: shY - sy };
    const hx = cx + dir * d, hy = 0.66 - Math.abs(d) * 0.15;
    pts[15] = { x: hx + 0.008, y: hy }; pts[16] = { x: hx - 0.008, y: hy + 0.005 };
    pts[13] = { x: (pts[11].x + hx) / 2, y: (pts[11].y + hy) / 2 }; pts[14] = { x: (pts[12].x + hx) / 2, y: (pts[12].y + hy) / 2 };
    const hipX = cx + dir * sway * Math.max(-1, Math.min(1, prog));
    pts[23] = { x: hipX + 0.05, y: 0.55 }; pts[24] = { x: hipX - 0.05, y: 0.55 };
    pts[25] = { x: cx + 0.06, y: 0.70 }; pts[26] = { x: cx - 0.06, y: 0.70 };
    pts[27] = { x: cx + 0.07, y: 0.86 }; pts[28] = { x: cx - 0.07, y: 0.86 };
    const hd = t > start ? head * Math.min(1, (t - start) / (back + fwd)) : 0;
    const hl = t > start + back + fwd ? headLift * Math.min(1, (t - start - back - fwd) / 0.2) : 0;
    pts[0] = { x: cx + 0.01 + dir * hd, y: 0.30 - hl };
    const lm = new Array(99).fill(0);
    for (let i = 0; i < 33; i++) { const q = pts[i] || { x: cx, y: 0.5 }; lm[i * 3] = q.x / AR + rnd() * noise; lm[i * 3 + 1] = q.y + rnd() * noise; lm[i * 3 + 2] = 0.95; }
    frames.push({ t: +t.toFixed(4), lm });
  }
  return frames;
}
export function puttSession(list, gap = 2.5) {
  const out = []; let off = 0;
  for (const fr of list) { for (const f of fr) out.push({ t: +(f.t + off).toFixed(4), lm: f.lm }); off += fr[fr.length - 1].t + gap; }
  return out;
}
