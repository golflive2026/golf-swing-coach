// Ball flight start (down-the-line). Run: node tests/ballflight.test.mjs
import { findStartBall, trackLaunch, flightLabel } from '../js/ballflight.js';
let fails = 0;
const check = (n, c, i = '') => { console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); if (!c) fails++; };
// synthetic DTL picture: dark-green ground, a grey golfer block, a white ball; after impact the ball flies
// up the picture with a side angle; the club (bright shaft) swings through too
function scene({ w = 360, h = 640, ang = 0, n = 10, ball = { x: 210, y: 520, r: 4 } } = {}) {
  const frames = [];
  for (let k = 0; k < n; k++) {
    const g = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[y * w + x] = y < 250 ? 120 : 60 + ((x * 7 + y * 13) % 9);
    for (let y = 200; y < 560; y++) for (let x = 60; x < 150; x++) g[y * w + x] = 90; // golfer
    const t = k / 30;
    // club shaft: a bright thin line that moves left after impact
    const cx = 200 - k * 14; for (let y = 380; y < 520; y++) { const x = Math.round(cx + (y - 380) * 0.1); if (x > 0 && x < w) g[y * w + x] = 200; }
    let bx = ball.x, by = ball.y;
    if (k >= 2) { const d = (k - 1) * 45 * Math.pow(0.9, k); bx = ball.x + Math.sin(ang * Math.PI / 180) * d * (k - 1) / (k - 1); by = ball.y - Math.cos(ang * Math.PI / 180) * d; }
    const rr = k >= 2 ? Math.max(1.6, ball.r - (k - 1) * 0.4) : ball.r;
    for (let y = Math.floor(by - rr - 1); y <= by + rr + 1; y++) for (let x = Math.floor(bx - rr - 1); x <= bx + rr + 1; x++) if ((x - bx) ** 2 + (y - by) ** 2 <= rr * rr && x >= 0 && y >= 0 && x < w && y < h) g[y * w + x] = 240;
    frames.push({ t, gray: g });
  }
  return { frames, w, h, ball };
}
for (const ang of [0, 8, -8, 20]) {
  const S = scene({ ang });
  const st = findStartBall(S.frames[0].gray, S.w, S.h, { x0: 150, y0: 440, x1: 330, y1: 600 }, { x: 220, y: 520 });
  check(`start ball found (${ang}°)`, st && Math.hypot(st.x - S.ball.x, st.y - S.ball.y) < 2, st && `${st.x.toFixed(1)},${st.y.toFixed(1)} r ${st.r.toFixed(1)}`);
  const tr = trackLaunch(S.frames.slice(1), S.w, S.h, st || S.ball);
  check(`launch direction ${ang}°`, tr.ok && Math.abs(tr.dirDeg - ang) < 3, tr.ok ? `${tr.dirDeg.toFixed(1)}° · ${tr.n} points · ${flightLabel(tr.dirDeg, 'bg')}` : tr.reason);
}
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
