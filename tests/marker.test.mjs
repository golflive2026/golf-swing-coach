import vm from 'node:vm';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { analyzeOverhead, addMarkerFace } from '../js/topdown.js';
import { makeMarkerReader, markerSVG, MARKER_DICT, MARKER_ID } from '../js/marker.js';
import { overheadPutt } from './synth-overhead.mjs';
const ctx = vm.createContext({ require: createRequire(import.meta.url), console, Math });
for (const f of ['cv.js', 'aruco.js', 'aruco_4x4_1000.js']) vm.runInContext(fs.readFileSync(new URL(`../vendor/aruco/${f}`, import.meta.url), 'utf8'), ctx, { filename: f });
const AR = ctx.AR;
let fails = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${info}`); if (!ok) fails++; };
const bits = new AR.Dictionary(MARKER_DICT).codeList[MARKER_ID];
check('svg', markerSVG(AR, 30).includes('width="40.00mm"'), markerSVG(AR, 30).slice(0, 80));
const W = 640, H = 400;
const read = makeMarkerReader(AR);
// still image test
const still = overheadPutt({ w: W, h: H, r: 14, marker: { bits, cellPx: 4 }, pre: 0.1, back: 0.1, fwd: 0.1, post: 0.1 }).frames[0].gray;
const m0 = read(still, W, H, { x: 186, y: 200, half: 84 });
check('marker detected', m0 && m0.id === MARKER_ID, JSON.stringify(m0 && { a: (m0.angle * 180 / Math.PI).toFixed(1), id: m0.id }));
for (const face of [0, 3, -3]) {
  const v = overheadPutt({ w: W, h: H, r: 14, marker: { bits, cellPx: 4 }, face, fps: 240, len: 8, noise: 3 });
  const frames = v.frames.map(x => ({ ...x, t: x.t * 8 }));
  const res = addMarkerFace(analyzeOverhead(frames, W, H, { ts: 8 }), frames, read);
  const fa = res.metrics.faceAngle;
  check(`face ${face}° (sign: + = open)`, Number.isFinite(fa) && Math.abs(fa - face) < 1, `${fa?.toFixed(2)} marker=${JSON.stringify(res.marker)} impactK=${res.seg.impact} axis=${JSON.stringify(res.axis)} rhythm=${res.metrics.rhythm?.toFixed(2)}`);
}
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
