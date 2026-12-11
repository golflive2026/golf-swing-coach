// Partial swings: late start, early stop, hidden body parts. Run: node tests/partial.test.mjs
import { findSwings, analyze } from '../js/engine.js';
import { AR, faceOnSwing, dtlSwing } from './synth.mjs';
let fails = 0;
const check = (name, cond, info = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); if (!cond) fails++; };
for (const [label, make] of [['face-on', () => faceOnSwing()], ['dtl', () => dtlSwing({ earlyExt: 0.04 })]]) {
  const fr = make();
  const full = findSwings(fr, AR)[0];
  const T = full.times;
  const cut = (a, b) => fr.filter(f => f.t >= a && f.t <= b);
  const hide = ids => fr.map(f => { const lm = f.lm.slice(); ids.forEach(i => { lm[i * 3 + 2] = 0.1; }); return { t: f.t, lm }; });
  const cases = [
    ['late start (halfway back)', cut(T.halfBack, 99), s => s && s.partial.address],
    ['starts at top', cut(T.top - 0.05, 99), s => s && s.partial.address === true],
    ['ends right after impact', cut(0, T.impact + 0.1), s => s && s.partial.finish],
    ['ends in follow-through', cut(0, T.impact + 0.35), s => s && s.partial.finish],
    ['feet hidden', hide([25, 26, 27, 28, 29, 30, 31, 32]), s => s && !s.partial.address],
  ];
  for (const [name, frames, okf] of cases) {
    const sw = findSwings(frames, AR);
    const s = sw[0];
    let info = '';
    if (s) { const a = analyze(frames, AR, s); info = `${Object.keys(a.metrics).length} metrics, skipped: ${a.skipped.length}`; if (name === 'feet hidden') check(`${label} ${name}: stance/knee checks skipped`, a.metrics.stanceWidth == null && a.metrics.kneeFlex == null); }
    check(`${label} ${name}`, sw.length === 1 && okf(s), info);
  }
  check(`${label} only follow-through is not a swing`, findSwings(cut(T.impact + 0.1, 99), AR).length === 0);
  check(`${label} only address is not a swing`, findSwings(cut(0, T.takeaway + 0.15), AR).length === 0);
}
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
