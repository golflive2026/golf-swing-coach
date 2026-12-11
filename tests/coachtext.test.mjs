// Every fault and measurement has plain-language text in English and Bulgarian. Run: node tests/coachtext.test.mjs
import { FAULTS, detectFaults } from '../js/faults.js';
import { METRICS, findSwings, analyze } from '../js/engine.js';
import { faultText, METRIC_TEXT, narrate, coachSummary, swingCue, fmtMetric, S, FAULT_LINK } from '../js/coachtext.js';
import { AR, dtlSwing, faceOnSwing } from './synth.mjs';
let fails = 0;
const check = (n, c, i = '') => { console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); if (!c) fails++; };
for (const lang of ['en', 'bg']) {
  const miss = [];
  for (const f of [...FAULTS, { id: 'grip' }]) {
    const t = (await import('../js/coachtext-faults.js')).FAULT_TEXT[f.id]?.[lang];
    if (!t || !t.title || !t.why || !t.steps?.length || !t.drill || (f.id !== 'grip' && !t.cue)) miss.push(f.id);
  }
  check(`${lang}: all fault texts complete`, !miss.length, miss.join(','));
  const mm = Object.keys(METRICS).filter(k => !METRIC_TEXT[lang][k]);
  check(`${lang}: all measurements explained`, !mm.length, mm.join(','));
  check(`${lang}: all voice prompts`, Object.keys(S.en).every(k => k in S[lang]));
  // STE-style check: no very long sentences in the coaching steps
  const long = [];
  for (const f of FAULTS) for (const st of faultText(f.id, lang).steps) for (const sen of st.split(/(?<=[.!?])\s+/)) if (sen.split(/\s+/).length > 25) long.push(f.id + ': ' + sen.slice(0, 40));
  check(`${lang}: step sentences are short (≤25 words)`, !long.length, long.join(' | '));
  for (const fr of [dtlSwing({ earlyExt: 0.04, handsOut: 0.07, standUp: 10 }), faceOnSwing({ sway: 0.07, B: 0.55, turn: 45 })]) {
    const sw = findSwings(fr, AR)[0]; const a = analyze(fr, AR, sw);
    const rec = { metrics: a.metrics, faults: detectFaults(a.view, a.metrics), score: 70 };
    const n = narrate(rec, { lang, heightCm: 180 });
    const cs = coachSummary(rec, { lang, heightCm: 180 });
    check(`${lang} ${a.view}: walkthrough has steps`, n.length >= 2 && n.every(p => p.lines.length), n.map(p => p.pos).join(','));
    check(`${lang} ${a.view}: summary names the #1 fix`, cs.fix && cs.fix.line && cs.fix.cue);
    const linked = new Set(rec.faults.flatMap(f => (FAULT_LINK[f.id] || [0, []])[1]));
    check(`${lang} ${a.view}: no praise for a measurement that is part of a fault`, cs.good.every(g => ![...linked].some(k => g.includes('no early extension'))));
    check(`${lang} ${a.view}: live cue`, swingCue(rec, 1, { lang, level: 'detailed' }).length > 10);
  }
}
check('cm conversion', fmtMetric('headSwayTop', -0.45, { heightCm: 180 }) === '-17 cm', fmtMetric('headSwayTop', -0.45, { heightCm: 180 }));
check('bg decimal comma', fmtMetric('tempo', 3.25, { lang: 'bg' }).includes(','));
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
