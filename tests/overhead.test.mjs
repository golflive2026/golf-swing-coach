import { analyzeOverhead, findBall, findBallCandidates, findOverheadPutts, OverheadStream } from '../js/topdown.js';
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

// other apps' replays: an aim line drawn through the ball, the putter head touching it, white UI,
// and a white shoe that must not be taken for the ball
{
  const w = 390, h = 180, g = new Uint8Array(w * h).fill(70);
  const disk = (cx, cy, rx, ry, v) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) g[y * w + x] = v; };
  for (let y = 0; y < 22; y++) for (let x = 0; x < w; x++) g[y * w + x] = 230;            // app bar
  disk(150, 40, 7, 7, 240);                                                                 // ball
  for (let x = 0; x < w; x++) { g[40 * w + x] = 250; g[41 * w + x] = 250; }                  // aim line through it
  for (let y = 26; y < 56; y++) for (let x = 132; x < 143; x++) g[y * w + x] = 225;          // putter head (long, across the line) touching
  disk(300, 130, 22, 9, 245);                                                               // white shoe
  const b = findBall(g, w, h);
  check('ball found with a line through it and the putter touching', b && Math.hypot(b.x - 150, b.y - 40) < 1.5 && Math.abs(b.r - 7) < 1.5, b && `${b.x.toFixed(1)},${b.y.toFixed(1)} r ${b.r.toFixed(1)}`);
  const c = findBallCandidates(g, w, h, { expect: 7 });
  check('white shoe is not a ball of this size', !c.some(q => Math.hypot(q.x - 300, q.y - 130) < 20), c.map(q => `${q.x.toFixed(0)},${q.y.toFixed(0)}`).join(' '));
}

// stream on another app's replay look (aim line through the ball, white shoe in the picture) -> 1 putt;
// a foot passing over a resting ball -> no putt
{
  const v = overheadPutt({ pre: 1.0, post: 1.2 }), W = v.w, H = v.h;
  const by = Math.round(H * 0.5), bx = W * 0.45;
  const deco = (g, shoeX) => { const o = new Uint8Array(g); for (let x = 0; x < W; x++) { o[by * W + x] = 250; o[(by + 1) * W + x] = 250; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (((x - shoeX) / 20) ** 2 + ((y - (by + 70)) / 8) ** 2 <= 1) o[y * W + x] = 245; return o; };
  const st = new OverheadStream({ w: W, h: H });
  let lastT = -1; for (const f of v.frames) { if (f.t - lastT < 1 / 31) continue; lastT = f.t; st.push(f.t, deco(f.gray, 250)); }
  st.flush();
  check('stream: aim line through the ball + white shoe -> 1 putt', st.putts.length === 1, `${st.putts.length} ${JSON.stringify(st.fails || [])}`);
  // resting ball, a dark foot slides over it and away
  const rest = overheadPutt({ pre: 4, back: 0.01, fwd: 0.01, post: 0.01, golfer: false }).frames.filter(f => f.t < 3.9);
  const st2 = new OverheadStream({ w: W, h: H });
  lastT = -1;
  for (const f of rest) {
    if (f.t - lastT < 1 / 31) continue; lastT = f.t;
    const g = new Uint8Array(f.gray), fx = bx - 60 + (f.t - 1.5) * 120; // foot crosses the ball between 1.5 s and 2.5 s
    if (f.t > 1.5 && f.t < 2.5) for (let y = by - 12; y < by + 12; y++) for (let x = Math.round(fx - 15); x < fx + 15; x++) if (x >= 0 && x < W) g[y * W + x] = 30;
    st2.push(f.t, g);
  }
  st2.flush();
  check('stream: a foot over the resting ball is not a putt', st2.putts.length === 0, `${st2.putts.length} ${JSON.stringify(st2.fails)}`);
}

// import: a perfect white dot (an app logo) looks more like a ball than the real ball with a line
// through it. The stream watches both; the one that rolls is the ball.
{
  const v = overheadPutt({ pre: 1.0, post: 1.2 }), W = v.w, H = v.h, by = Math.round(H * 0.5);
  const deco = g => { const o = new Uint8Array(g); for (let x = 0; x < W; x++) { o[by * W + x] = 250; o[(by + 1) * W + x] = 250; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x - 40) ** 2 + (y - 40) ** 2 <= 49) o[y * W + x] = 255; return o; };
  for (const alts of [false, true]) {
    const st = new OverheadStream({ w: W, h: H, alts });
    let lastT = -1; for (const f of v.frames) { if (f.t - lastT < 1 / 31) continue; lastT = f.t; st.push(f.t, deco(f.gray)); }
    st.flush();
    if (alts) check('import stream: decoy dot + real ball -> the rolling one is the ball', st.putts.length === 1 && Math.abs(st.putts[0].ball.x * W - W * 0.45) < 3, `${st.putts.length} ${JSON.stringify(st.log)}`);
    else console.log('    (without watching others:', st.putts.length, 'putts)');
  }
}

// the "best" ball-like spot takes turns (a blinking app dot vs the real ball): the ball must still be found
{
  const v = overheadPutt({ pre: 1.0, post: 1.2 }), W = v.w, H = v.h;
  const st = new OverheadStream({ w: W, h: H, alts: true });
  let lastT = -1, k = 0;
  for (const f of v.frames) {
    if (f.t - lastT < 1 / 31) continue; lastT = f.t; k++;
    const g = new Uint8Array(f.gray);
    if (k % 2) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x - 40) ** 2 + (y - 40) ** 2 <= 81) g[y * W + x] = 255;
    st.push(f.t, g);
  }
  st.flush();
  check('stream: best spot takes turns -> the ball is still found and the putt saved', st.putts.length === 1, `${st.putts.length} ${JSON.stringify(st.log)}`);
}

// import: a round bright spot by the ball (the putter head in other apps' replays) looks more like a
// ball than the real ball with a line through it, and it moves first (backstroke). The real ball rolls later.
{
  const v = overheadPutt({ pre: 1.0, post: 1.2 }), W = v.w, H = v.h, by = Math.round(H * 0.5), bx = W * 0.45;
  const st = new OverheadStream({ w: W, h: H, alts: true });
  let lastT = -1;
  for (const f of v.frames) {
    if (f.t - lastT < 1 / 31) continue; lastT = f.t;
    const g = new Uint8Array(f.gray);
    for (let x = 0; x < W; x++) { g[by * W + x] = 250; g[(by + 1) * W + x] = 250; }
    const dx = f.t < 1.05 ? 0 : -(f.t - 1.05) * 300; // leaves at the start of the backstroke
    const cx = bx - 40 + dx, cy = by - 30;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= 49) g[y * W + x] = 255;
    st.push(f.t, g);
  }
  st.flush();
  const p0 = st.putts[0];
  check('import stream: the spot that moves first is not the ball; the real ball is found after it', st.putts.length === 1 && p0 && Math.abs(p0.ball.x * W - bx) < 3, `${st.putts.length} ${JSON.stringify(st.log)}`);
}

// live settings (ball still ~1 s, the ball area changed 4 looks in a row): putts still found, at 60 fps
{
  const fr = session([{ pre: 1.5 }, { pre: 1.5, back: 0.45, fwd: 0.3 }, { pre: 1.5, decel: true }], 1);
  const st = new OverheadStream({ w: 320, h: 240, ts: 1, stillLooks: 12, rollLooks: 4 });
  for (const f of fr) st.push(f.t, f.gray);
  st.flush();
  check('live settings: 3 putts in a row still found', st.putts.length === 3, `${st.putts.length} ${JSON.stringify(st.log)}`);
}
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
