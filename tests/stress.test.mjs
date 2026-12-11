// Real-world-ish conditions: low pose fps, jitter, wrist glitches, dropped frames,
// different body proportions, slowed exports. Run: node tests/stress.test.mjs
import { findSwings } from '../js/engine.js';
import * as LIVE from '../js/live.js'; const AutoCapture = LIVE.AutoCapture;
import { AR, faceOnSwing, dtlSwing, session } from './synth.mjs';

let seed = 3;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
function degrade(frames, { fps = 30, glitch = 0, drop = 0, jitter = 0 } = {}) {
  const out = [];
  let next = 0;
  for (const f of frames) {
    if (f.t + 1e-6 < next) continue;
    next = f.t + 1 / fps * (0.8 + rnd() * 0.4);
    if (rnd() < drop) continue;
    const lm = f.lm.slice();
    if (jitter) for (let i = 0; i < 99; i += 3) { lm[i] += (rnd() - 0.5) * 2 * jitter; lm[i + 1] += (rnd() - 0.5) * 2 * jitter; }
    if (rnd() < glitch) { const w = rnd() < 0.5 ? 15 : 16; lm[w * 3] += (rnd() - 0.5) * 0.4; lm[w * 3 + 1] += (rnd() - 0.5) * 0.4; }
    out.push({ t: f.t, lm });
  }
  return out;
}
let fails = 0, total = 0;
const expect = (name, got, want) => { total++; const ok = got === want; if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: found ${got}/${want}`); };

const swings = () => [faceOnSwing(), dtlSwing(), faceOnSwing({ B: 0.65, D: 0.32 }), dtlSwing({ earlyExt: 0.04, handsOut: 0.04 }),
  faceOnSwing({ B: 1.1, sway: 0.05 }), dtlSwing({ B: 0.7, D: 0.25 })];
const sess = (stretch = 1) => session(swings(), stretch);
for (const [name, opt] of [
  ['clean 30fps', {}], ['20fps jitter', { fps: 20, jitter: 0.006 }], ['12fps jitter', { fps: 12, jitter: 0.006 }],
  ['10fps', { fps: 10, jitter: 0.004 }], ['glitches 8%', { fps: 20, jitter: 0.005, glitch: 0.08 }],
  ['dropped 25%', { fps: 24, jitter: 0.005, drop: 0.25 }], ['heavy jitter', { fps: 25, jitter: 0.012 }],
]) expect(name, findSwings(degrade(sess(), opt), AR, { ts: 1 }).length, 6);

// slowed exports: best ts chosen by caller trying several
const best = (fr) => Math.max(...[1, 2, 4, 8].map(ts => findSwings(fr, AR, { ts }).length));
expect('slo-mo 8x @20fps', best(degrade(sess(8), { fps: 20, jitter: 0.005 })), 6);
expect('slo-mo 4x @15fps', best(degrade(sess(4), { fps: 15, jitter: 0.005 })), 6);

// single swing clips (like one video per swing) at low fps
let single = 0;
for (const s of swings()) single += findSwings(degrade(s, { fps: 12, jitter: 0.006, glitch: 0.05 }), AR).length;
expect('6 single-swing videos @12fps', single, 6);

// Live auto-capture over a long session at 15 fps with jitter
if (AutoCapture) {
  const ev = [];
  const cap = new AutoCapture({ ar: AR, onArm: t => ev.push('arm'), onRearm: () => ev.push('rearm'), onCancel: () => ev.push('cancel'), onComplete: () => ev.push('done') });
  for (const f of degrade(sess(), { fps: 15, jitter: 0.006, glitch: 0.03 })) cap.push(f.t, f.lm);
  expect('live capture @15fps', ev.filter(e => e === 'done').length, 6);
}
// long address (20 s of waggling/standing) then a swing; plus 3 practice waggles
if (AutoCapture) {
  const ev = [];
  const cap = new AutoCapture({ ar: AR, onArm: () => ev.push('arm'), onRearm: () => ev.push('rearm'), onCancel: () => ev.push('cancel'), onComplete: () => ev.push('done') });
  const fr = session([faceOnSwing({ start: 20 }), faceOnSwing({ topH: 0.55 }), dtlSwing({ start: 14 })]);
  for (const f of degrade(fr, { fps: 18, jitter: 0.006 })) cap.push(f.t, f.lm);
  expect('live: long address + waggle', ev.filter(e => e === 'done').length, 2);
  console.log('   ', ev.join(' '));
}
console.log(fails ? `\n${fails}/${total} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
