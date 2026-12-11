import { analyzeOverhead, findBall, findOverheadPutts, OverheadStream } from '../js/topdown.js';
import { overheadPutt } from './synth-overhead.mjs';
let fails = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${info}`); if (!ok) fails++; };
const f = (m, k, d = 2) => Number.isFinite(m[k]) ? m[k].toFixed(d) : '–';
const show = m => Object.keys(m).map(k => `${k}=${f(m, k)}`).join(' ');

const v = overheadPutt();
const b = findBall(v.frames[0].gray, v.w, v.h);
check('ball found', b && Math.abs(b.x - 144) < 2 && Math.abs(b.r - 7) < 1.5, JSON.stringify(b));
let a = analyzeOverhead(v.frames, v.w, v.h);
check('good putt ok', a.ok, a.reason || ''); console.log('   ', show(a.metrics));
check('rhythm ~2', Math.abs(a.metrics.rhythm - 2) < 0.35, f(a.metrics, 'rhythm'));
check('total ~0.9', Math.abs(a.metrics.totalTime - 0.9) < 0.1, f(a.metrics, 'totalTime'));
check('ball speed ~1.5', Math.abs(a.metrics.ballSpeed - 1.5) < 0.2, f(a.metrics, 'ballSpeed'));
check('start dir ~0', Math.abs(a.metrics.startDir) < 1, f(a.metrics, 'startDir'));
check('stroke length ~ 10 radii = 21 cm', Math.abs(a.metrics.strokeLen - 21.3) < 4, f(a.metrics, 'strokeLen'));
check('accelerating', a.metrics.accel > 0.9, f(a.metrics, 'accel'));
// synthetic golfer (shaft/hands) is on the +y side; toward the golfer = left for a right-hander = negative
for (const sd of [3, -3]) {
  a = analyzeOverhead(overheadPutt({ startDir: sd }).frames, 320, 240);
  check(`start dir ${sd} -> ${-sd}`, a.ok && Math.abs(a.metrics.startDir + sd) < 1, f(a.metrics, 'startDir'));
}
a = analyzeOverhead(overheadPutt({ startDir: 3 }).frames, 320, 240, { hand: 'L' });
check('left-hander flips the side', a.ok && Math.abs(a.metrics.startDir - 3) < 1, f(a.metrics, 'startDir'));
a = analyzeOverhead(overheadPutt({ path: 3 }).frames, 320, 240);
check('stroke tilted 3° toward the golfer, ball straight -> starts 3° right of the stroke', a.ok && Math.abs(a.metrics.startDir - 3) < 1.2, `${f(a.metrics, 'startDir')} path=${f(a.metrics, 'pathAngle')}`);
const sR = analyzeOverhead(overheadPutt({ startDir: 3 }).frames, 320, 240).metrics.startDir;
const sRm = analyzeOverhead(overheadPutt({ startDir: 3, mirror: true }).frames, 320, 240).metrics.startDir;
check('mirrored video gives the same sign (golfer side detection)', Math.sign(sR) === Math.sign(sRm), `${sR?.toFixed(2)} vs ${sRm?.toFixed(2)}`);
a = analyzeOverhead(overheadPutt({ decel: true }).frames, 320, 240);
check('decel detected', a.ok && a.metrics.accel < 0.8, f(a.metrics, 'accel'));
a = analyzeOverhead(overheadPutt({ back: 0.3, fwd: 0.3 }).frames, 320, 240);
check('quick back rhythm ~1', a.ok && Math.abs(a.metrics.rhythm - 1) < 0.3, f(a.metrics, 'rhythm'));
a = analyzeOverhead(overheadPutt({ fps: 30 }).frames, 320, 240);
check('30 fps works', a.ok && Math.abs(a.metrics.rhythm - 2) < 0.5, f(a.metrics, 'rhythm'));
a = analyzeOverhead(overheadPutt({ fps: 240, speed: 2 }).frames.map(x => ({ ...x, t: x.t * 8 })), 320, 240, { ts: 8 });
check('8x slow motion (240fps exported at 30)', a.ok && Math.abs(a.metrics.rhythm - 2) < 0.35 && Math.abs(a.metrics.ballSpeed - 2) < 0.3, `${f(a.metrics, 'rhythm')} ${f(a.metrics, 'ballSpeed')}`);
a = analyzeOverhead(overheadPutt({ speed: 1.83 }).frames, 320, 240, { stimp: 10 });
check('stimp distance: 1.83 m/s -> ~3 m on stimp 10', a.ok && Math.abs(a.metrics.estDistance - 3.05) < 0.5, f(a.metrics, 'estDistance'));
// two putts in one video
const p1 = overheadPutt({ post: 1.2 }), p2 = overheadPutt({ post: 1.2, back: 0.5 });
const both = [...p1.frames, ...p2.frames.map(x => ({ ...x, t: x.t + p1.frames.at(-1).t + 1 / 60 }))];
const many = findOverheadPutts(both, 320, 240);
check('two putts in one video', many.length === 2, `${many.length}`);
a = analyzeOverhead(overheadPutt({ golfer: false, noise: 10 }).frames, 320, 240);
check('noisy, no golfer', a.ok && Math.abs(a.metrics.rhythm - 2) < 0.4, f(a.metrics, 'rhythm'));
// streaming: 3 putts at normal speed, then a 4x slow-motion session
function session(list, slow = 1) {
  let T = 0; const out = [];
  for (const o of list) { const v = overheadPutt({ post: 1.6, pre: 1.0, fps: 60 * slow, ...o }); for (const f of v.frames) out.push({ t: T + f.t * slow, gray: f.gray }); T = out.at(-1).t + 1 / 30; }
  return out;
}
for (const slow of [1, 4]) {
  const fr = session([{}, { back: 0.45, fwd: 0.3 }, { decel: true }], slow);
  const st = new OverheadStream({ w: 320, h: 240 });
  // a real import samples ~30 frames per video second
  let lastT = -1; for (const f of fr) { if (f.t - lastT < 1 / 31) continue; lastT = f.t; st.push(f.t, f.gray); }
  st.flush();
  const P = st.putts;
  check(`stream ${slow}x: 3 putts`, P.length === 3, `${P.length} ts=${P.map(p => p.ts).join(',')}`); for (const p of P) console.log("   ", Object.entries(p.metrics).map(([k, v]) => k + "=" + v.toFixed(2)).join(" "));
  if (P.length === 3) {
    check(`stream ${slow}x: rhythms`, Math.abs(P[0].metrics.rhythm - 2) < 0.4 && Math.abs(P[1].metrics.rhythm - 1.5) < 0.35, P.map(p => p.metrics.rhythm.toFixed(2)).join(','));
    check(`stream ${slow}x: decel on the 3rd`, P[2].metrics.accel < 0.8 && P[0].metrics.accel > 0.9, P.map(p => p.metrics.accel?.toFixed(2)).join(','));
    check(`stream ${slow}x: ball speed`, Math.abs(P[0].metrics.ballSpeed - 1.5) < 0.25, P[0].metrics.ballSpeed?.toFixed(2));
  }
}
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
