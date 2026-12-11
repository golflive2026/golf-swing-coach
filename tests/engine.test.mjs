// Run: node tests/engine.test.mjs
import { findSwings, analyze } from '../js/engine.js';
import { detectFaults, swingScore } from '../js/faults.js';
import { LiveDetector } from '../js/live.js';
import { AR, faceOnSwing, dtlSwing, session } from './synth.mjs';

let fails = 0;
const check = (name, cond, info = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`);
  if (!cond) fails++;
};
const run = (frames, ts = 1) => {
  const sw = findSwings(frames, AR, { ts });
  if (!sw.length) return null;
  const a = analyze(frames, AR, sw[0], { hand: 'R' });
  const faults = detectFaults(a.view, a.metrics);
  return { sw, ...a, faults, ids: faults.map(f => f.id), score: swingScore(faults) };
};
const fmt = m => Object.entries(m).map(([k, v]) => `${k}=${v.toFixed(2)}`).join(' ');

// 1. Good face-on swing
let r = run(faceOnSwing());
check('face-on good swing detected', !!r);
if (r) {
  console.log('   ', r.view, fmt(r.metrics), r.ids);
  check('view = face-on', r.view === 'face-on');
  check('tempo ~3', Math.abs(r.metrics.tempo - 3) < 0.7, r.metrics.tempo.toFixed(2));
  check('no major faults', r.faults.filter(f => f.severity > 0.3).length === 0, r.ids.join(','));
}

// 2. Sway + rushed + short turn
r = run(faceOnSwing({ sway: 0.07, B: 0.55, D: 0.3, turn: 45, hipTurn: 15 }));
check('faulty face-on detected', !!r);
if (r) {
  console.log('   ', fmt(r.metrics), r.ids, 'score', r.score);
  check('sway flagged', r.ids.includes('sway'));
  check('rushed transition flagged', r.ids.includes('rushed_transition'));
  check('restricted turn flagged', r.ids.includes('restricted_turn'));
}

// 3. Good DTL
r = run(dtlSwing());
check('DTL good swing detected', !!r);
if (r) {
  console.log('   ', r.view, fmt(r.metrics), r.ids);
  check('view = down-the-line', r.view === 'down-the-line');
  check('no shank faults', !r.faults.some(f => ['early_extension', 'hands_out', 'too_close'].includes(f.id)), r.ids.join(','));
}

// 4. Shank pattern DTL: early extension + hands out
r = run(dtlSwing({ earlyExt: 0.04, handsOut: 0.04, standUp: 10 }));
check('shank DTL detected', !!r);
if (r) {
  console.log('   ', fmt(r.metrics), r.ids, 'score', r.score);
  check('early extension flagged', r.ids.includes('early_extension'));
  check('hands out flagged', r.ids.includes('hands_out'));
  check('shank chain ranked first', ['early_extension', 'hands_out', 'too_close', 'too_far'].includes(r.ids[0]), r.ids[0]);
}

// 5. Reaching at address
r = run(dtlSwing({ reach: 0.07 }));
check('reaching flagged', r && r.ids.includes('too_far'), r && r.ids.join(','));

// 6. Session import with 3 swings + idle
const s = session([faceOnSwing(), faceOnSwing({ B: 0.7 }), faceOnSwing({ sway: 0.05 })]);
check('3 swings found in long session', findSwings(s, AR).length === 3, String(findSwings(s, AR).length));

// 7. Slowed Slo-Mo export (8x): not found at ts=1, found at ts=8
const slow = session([faceOnSwing(), faceOnSwing()], 8);
const at1 = findSwings(slow, AR, { ts: 1 }).length, at8 = findSwings(slow, AR, { ts: 8 });
check('slowed video found with ts=8', at8.length === 2, `ts1=${at1} ts8=${at8.length}`);
if (at8.length) {
  const a = analyze(slow, AR, at8[0]);
  check('tempo correct in slowed video', Math.abs(a.metrics.tempo - 3) < 0.7, a.metrics.tempo.toFixed(2) + ' bs=' + a.metrics.backswingTime.toFixed(2));
}

// 8. Live detector: arm then complete once per swing, no cancel
const ev = [];
const det = new LiveDetector({ ar: AR, onArm: t => ev.push(['arm', t]), onCancel: t => ev.push(['cancel', t]), onComplete: t => ev.push(['done', t]), onRearm: t => ev.push(['rearm', t]) });
for (const f of session([faceOnSwing(), dtlSwing()])) det.push(f.t, f.lm);
console.log('   live events', ev.map(e => e[0] + '@' + e[1].toFixed(2)).join(' '));
check('live: 2 completes', ev.filter(e => e[0] === 'done').length === 2);

// 9. Waggle only (small motion) should not be a swing
const wag = faceOnSwing({ topH: 0.55 });
check('waggle not a swing', findSwings(wag, AR).length === 0);

console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
