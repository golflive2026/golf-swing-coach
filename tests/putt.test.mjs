// Putting engine tests. Run: node tests/putt.test.mjs
import { findPutts, analyzePutt, puttConsistency, isUprightBody, fullSwingFrames } from '../js/putt-engine.js';
import { faceOnSwing, dtlSwing } from './synth.mjs';
import { AR, putt, puttSession } from './synth-putt.mjs';
import { detectPuttFaults, puttScore, puttFaultText, puttCue, puttSummary, PUTT_FAULTS, puttMetricName, puttSessionText } from '../js/putt-coach.js';
let fails = 0;
const check = (n, c, i = '') => { console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); if (!c) fails++; };
const fmt = m => Object.entries(m).map(([k, v]) => `${k}=${v.toFixed(2)}`).join(' ');
const one = (fr, o = {}) => { const s = findPutts(fr, AR, o); return s.length ? { s, a: analyzePutt(fr, AR, s[0], o) } : null; };

let r = one(putt());
check('good putt found', !!r);
if (r) { console.log('   ', fmt(r.a.metrics)); check('rhythm ~2:1', Math.abs(r.a.metrics.rhythm - 2) < 0.45, r.a.metrics.rhythm.toFixed(2)); check('accelerates', r.a.metrics.accel >= 0.92, r.a.metrics.accel.toFixed(2)); check('head still', r.a.metrics.headMove < 0.06); check('shoulders rock', r.a.metrics.shoulderShare > 0.6, String(r.a.metrics.shoulderShare)); }

r = one(putt({ decel: true }));
check('decel putt found', !!r);
if (r) check('deceleration detected', r.a.metrics.accel < 0.85, r.a.metrics.accel.toFixed(2));

r = one(putt({ back: 0.35, fwd: 0.35 }));
check('quick-back putt: rhythm ~1:1', r && r.a.metrics.rhythm < 1.4, r && r.a.metrics.rhythm.toFixed(2));

r = one(putt({ head: 0.02, headLift: 0.015 }));
check('head movement detected', r && r.a.metrics.headMove > 0.15, r && r.a.metrics.headMove.toFixed(2));

r = one(putt({ rock: 0.1 }));
check('hands/arms stroke detected (little shoulder rock)', r && r.a.metrics.shoulderShare < 0.5, r && String(r.a.metrics.shoulderShare?.toFixed(2)));

r = one(putt({ sway: 0.02 }));
check('lower body sway detected', r && r.a.metrics.hipSway > 0.1, r && r.a.metrics.hipSway.toFixed(2));

r = one(putt({ hand: 'L' }), { hand: 'L' });
check('left-handed putt', r && Math.abs(r.a.metrics.rhythm - 2) < 0.45);

// short putt (small hand motion) and long putt
check('short putt (~2.5 cm hands) found', findPutts(putt({ len: 0.012 }), AR).length === 1);
check('long putt found', findPutts(putt({ len: 0.07, back: 0.65 }), AR).length === 1);

// low frame rate + jitter, session of 5
const ses = puttSession([putt(), putt({ len: 0.02 }), putt({ decel: true }), putt({ back: 0.4 }), putt({ len: 0.05 })]);
for (const fps of [30, 20, 15]) {
  const fr = ses.filter((_, i) => i % Math.round(30 / fps) === 0);
  check(`session of 5 @${fps}fps`, findPutts(fr, AR).length === 5, String(findPutts(fr, AR).length));
}
const ps = findPutts(ses, AR).map(s => analyzePutt(ses, AR, s));
const c = puttConsistency(ps);
check('consistency stats', Number.isFinite(c.totalTimeSd) && c.n === 5, `time ${c.totalTimeMean.toFixed(2)}±${c.totalTimeSd.toFixed(2)}`);

// not a putt: standing still, or hands moving slowly one way
const still = putt({ len: 0.0001 });
check('standing still is not a putt', findPutts(still, AR).length === 0);
// slow 4x video
const slow = putt().map(f => ({ t: f.t * 4, lm: f.lm }));
const s4 = findPutts(slow, AR, { ts: 4 });
check('slow-motion 4x putt (ts=4)', s4.length === 1 && Math.abs(analyzePutt(slow, AR, s4[0]).metrics.rhythm - 2) < 0.45);
// coaching
const fa = m => detectPuttFaults(m).map(f => f.id);
check('decel fault', fa(analyzePutt(putt({ decel: true }), AR, findPutts(putt({ decel: true }), AR)[0]).metrics).includes('decel'));
check('head fault', fa(analyzePutt(putt({ head: 0.03 }), AR, findPutts(putt({ head: 0.03 }), AR)[0]).metrics).includes('head_move'));
check('hands fault', fa(analyzePutt(putt({ rock: 0.1 }), AR, findPutts(putt({ rock: 0.1 }), AR)[0]).metrics).includes('hands_stroke'));
check('good putt has no faults', fa(analyzePutt(putt(), AR, findPutts(putt(), AR)[0]).metrics).length === 0, fa(analyzePutt(putt(), AR, findPutts(putt(), AR)[0]).metrics).join(','));
for (const lang of ['en', 'bg']) {
  const miss = PUTT_FAULTS.filter(f => { const t = puttFaultText(f.id, lang); return !t.title || !t.cue || !t.why || !t.steps?.length || !t.drill; }).map(f => f.id);
  check(`${lang}: all putting texts`, !miss.length, miss.join(','));
  const rec = { metrics: analyzePutt(putt({ decel: true }), AR, findPutts(putt({ decel: true }), AR)[0]).metrics };
  rec.faults = detectPuttFaults(rec.metrics);
  check(`${lang}: cue + summary`, puttCue(rec, { lang }).length > 5 && puttSummary(rec, { lang }).fix?.line, puttCue(rec, { lang }));
  check(`${lang}: session text`, puttSessionText(c, { lang }).length >= 2, puttSessionText(c, { lang })[0]);
}
// live capture: push a 5-putt session frame by frame
{
  const { PuttCapture } = await import('../js/live-putt.js');
  const got = [];
  const cap = new PuttCapture({ ar: AR, onPutt: (s, fr) => got.push({ s, n: fr.length }) });
  const sess = puttSession([putt(), putt({ back: 0.5 }), putt({ decel: true }), putt(), putt({ len: 0.05 })]);
  for (const f of sess) cap.push(f.t, f.lm);
  cap.push(sess.at(-1).t + 2, null);
  check('live capture finds 5 putts', got.length === 5, `${got.length} ${got.map(g => g.n).join(',')}`);
}
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');

// view check: an upright golfer is a body view; an upside-down "ghost" body (overhead camera) is not;
// a full swing has hands above the shoulders, a putt never does
{
  const pf = putt(), up = pf.filter(f => isUprightBody(f.lm)).length;
  check('face-on putt: upright body', up >= pf.length * 0.9, `${up}/${pf.length}`);
  const flip = pf.map(f => ({ t: f.t, lm: f.lm.map((v, i) => i % 3 === 1 ? 1.4 - v : v) }));
  check('upside-down ghost body: not upright', flip.filter(f => isUprightBody(f.lm)).length === 0);
  check('putt is not a full swing', fullSwingFrames(pf) === 0 && fullSwingFrames(flip) === 0);
  check('full swing seen as a full swing (face-on, DTL)', fullSwingFrames(faceOnSwing()) >= 4 && fullSwingFrames(dtlSwing()) >= 4, `${fullSwingFrames(faceOnSwing())} ${fullSwingFrames(dtlSwing())}`);
}
process.exit(fails ? 1 : 0);
