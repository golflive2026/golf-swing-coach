// Video helpers: load blobs, seek, grab frames, scan imported videos, cut clips.
import { findSwings } from './engine.js';
import { pickMime, BITRATES } from './recorder.js';

export function makeVideo(src, host = null) {
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
  // iOS only decodes frames reliably for videos that are actually on screen
  if (host) { v.className = 'scan-video'; host.prepend(v); }
  else { v.style.cssText = 'position:fixed;left:0;top:0;width:4px;height:4px;opacity:0.01;pointer-events:none'; document.body.appendChild(v); }
  v.src = src;
  return v;
}
export const once = (el, ev) => new Promise(res => el.addEventListener(ev, res, { once: true }));

export async function seek(v, t) {
  if (Math.abs(v.currentTime - t) < 0.001) return;
  const p = once(v, 'seeked');
  v.currentTime = Math.max(0, t);
  await Promise.race([p, new Promise(r => setTimeout(r, 1500))]);
}

export async function loaded(v) {
  if (v.readyState < 1) await Promise.race([once(v, 'loadedmetadata'), once(v, 'error'), new Promise(r => setTimeout(r, 8000))]);
  const within = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);
  if (!Number.isFinite(v.duration)) { // webm without duration: force-calc (never hang)
    v.currentTime = 1e7; await within(once(v, 'seeked'), 2000); v.currentTime = 0; await within(once(v, 'seeked'), 2000);
  }
  if (v.readyState < 2) await Promise.race([once(v, 'loadeddata'), new Promise(r => setTimeout(r, 1500))]);
}

// Draw the frame at time t from a blob/url into a canvas, returns canvas.
export async function grabFrame(v, t, maxW = 360) {
  await seek(v, t);
  const s = Math.min(1, maxW / v.videoWidth);
  const c = document.createElement('canvas');
  c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * s);
  c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
  return c;
}
export const toBlob = (c, type = 'image/jpeg', q = 0.72) => new Promise(r => c.toBlob(r, type, q));

// Calls cb(mediaTime) for every presented frame while playing; resolves at `until` or end.
function playFrames(v, until, cb) {
  return new Promise(res => {
    let done = false;
    const finish = () => { if (done) return; done = true; v.pause(); res(); };
    v.addEventListener('ended', finish, { once: true });
    let got = false; // paused from outside (cancel) after playback started -> stop
    const iv = setInterval(() => { if (done) clearInterval(iv); else if (got && v.paused) { clearInterval(iv); finish(); } }, 300);
    if (v.requestVideoFrameCallback) {
      const step = (now, meta) => {
        if (done) return;
        got = true;
        cb(meta.mediaTime);
        if (meta.mediaTime >= until) return finish();
        v.requestVideoFrameCallback(step);
      };
      v.requestVideoFrameCallback(step);
    } else {
      const loop = () => {
        if (done) return;
        got = got || !v.paused;
        cb(v.currentTime);
        if (v.currentTime >= until) return finish();
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }
    v.play().catch(finish);
  });
}

// Slow-motion exports can be 2x, 4x or 8x. Try each and keep the one where most swings are found
// and the real downswing time is believable.
// Slow-motion speed from the fastest hand movement (it does not depend on where the swing finder
// puts the top). Real peak hand speed in the downswing is about 13 torso lengths per second
// (about 7 m/s), checked on 26 of Dimitar's Swing Profile videos.
export function estimateTs(frames, ar = 1) {
  const P = [];
  for (const f of frames) {
    const L = f.lm; if (!L) continue;
    if (L[47] < 0.3 && L[50] < 0.3) continue;
    const sx = (L[33] + L[36]) / 2 * ar, sy = (L[34] + L[37]) / 2, px = (L[69] + L[72]) / 2 * ar, py = (L[70] + L[73]) / 2;
    P.push({ t: f.t, x: (L[45] + L[48]) / 2 * ar, y: (L[46] + L[49]) / 2, T: Math.hypot(sx - px, sy - py) });
  }
  if (P.length < 12) return NaN;
  const T = P.map(p => p.T).sort((a, b) => a - b)[P.length >> 1];
  if (!(T > 0.02)) return NaN;
  const v = [];
  for (let i = 2; i < P.length; i++) { const dt = P[i].t - P[i - 2].t; if (dt > 0 && dt < 0.2) v.push(Math.hypot(P[i].x - P[i - 2].x, P[i].y - P[i - 2].y) / T / dt); }
  if (v.length < 6) return NaN;
  v.sort((a, b) => b - a);
  const peak = v[Math.min(2, v.length - 1)];
  return peak > 0.5 ? 13 / peak : NaN;
}

export function pickTimeScale(frames, ar, prefer = null) {
  // 1) speed from the hand speed; the speed used for the golfer's other videos wins when it is close
  const est = estimateTs(frames, ar);
  if (Number.isFinite(est)) {
    const order = [1, 2, 4, 8].sort((a, b) => Math.abs(Math.log(a / est)) - Math.abs(Math.log(b / est)));
    if (prefer && Math.abs(Math.log(prefer / est)) < 0.75) order.unshift(...order.splice(order.indexOf(prefer), 1));
    for (const s of order.slice(0, 2)) { const found = findSwings(frames, ar, { ts: s }); if (found.length) return { swings: found, ts: s, err: 0, est }; }
  }
  // 2) otherwise: the speed that gives a believable downswing time
  if (prefer) {
    const found = findSwings(frames, ar, { ts: prefer });
    if (found.length) {
      const ds = found.map(f => (f.times.impact - f.times.top) / prefer).sort((a, b) => a - b);
      const med = ds[ds.length >> 1];
      if (med >= 0.15 && med <= 0.5) return { swings: found, ts: prefer, err: Math.abs(med - 0.28) };
    }
  }
  let best = { swings: [], ts: 1, err: Infinity };
  for (const s of [1, 2, 4, 8]) {
    const found = findSwings(frames, ar, { ts: s });
    if (!found.length) continue;
    const ds = found.map(f => (f.times.impact - f.times.top) / s).sort((a, b) => a - b);
    const med = ds[ds.length >> 1];
    const err = Math.abs(med - 0.28) + (med < 0.18 || med > 0.45 ? 1 : 0);
    if (found.length > best.swings.length || (found.length === best.swings.length && err < best.err)) best = { swings: found, ts: s, err };
  }
  return best;
}

// Pass 1: track the whole video, then find swings.
// iPhone Safari only decodes frames for a video that is playing, so we PLAY it, slowed down
// as much as needed for the phone's tracking speed to keep up (aiming for every frame), and
// feed the tracker a small canvas copy of each frame (faster than the full-size video).
export async function scanVideo(file, pose, opts = {}) {
  const { host, onProgress, onFrame, onVideo, needTap } = opts;
  const url = URL.createObjectURL(file);
  const v = makeVideo(url, host);
  const info = { method: 'play', rates: [], playError: '' };
  try {
    await loaded(v);
    onVideo && onVideo(v);
    const dur = v.duration;
    const sc = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
    const cv = document.createElement('canvas');
    cv.width = Math.max(2, Math.round(v.videoWidth * sc)); cv.height = Math.max(2, Math.round(v.videoHeight * sc));
    const cx = cv.getContext('2d', { willReadFrequently: false });
    const target = dur <= 30 ? 20 : dur <= 120 ? 15 : 10; // tracked samples per second of video
    const frames = [];
    let seen = 0, ema = 40, rate = 0.5;
    const sample = mt => {
      const t0 = performance.now();
      cx.drawImage(v, 0, 0, cv.width, cv.height);
      const lm = pose.detect(cv, performance.now());
      ema = ema * 0.8 + (performance.now() - t0) * 0.2;
      seen++;
      if (lm) frames.push({ t: mt, lm });
      onFrame && onFrame(lm);
      return lm;
    };
    await seek(v, 0);
    let canPlay = true;
    try { v.playbackRate = rate; await v.play(); v.pause(); }
    catch (e) {
      info.playError = String(e.message || e);
      // iOS (e.g. Low Power Mode) may need a tap before a video can play
      if (needTap) { try { await needTap(() => v.play()); v.pause(); } catch (e2) { canPlay = false; } } else canPlay = false;
    }
    await seek(v, 0);
    if (canPlay) {
      let lastAdj = 0;
      await playFrames(v, dur, mt => {
        if (opts.cancelled && opts.cancelled()) { v.pause(); return; }
        sample(mt);
        // adapt speed so we get ~target samples per video-second
        const now = performance.now();
        if (now - lastAdj > 400) {
          lastAdj = now;
          const want = Math.max(0.1, Math.min(1, 1000 / (ema * 1.25) / target));
          if (Math.abs(want - rate) > 0.04) { rate = want; try { v.playbackRate = rate; } catch {} info.rates.push(+rate.toFixed(2)); }
        }
        if (seen % 4 === 0) onProgress && onProgress(Math.min(0.99, mt / dur));
      });
    } else {
      // last resort: step through by seeking, waiting for each frame to be presented
      info.method = 'seek';
      for (let t = 0; t < dur - 0.01; t += 1 / target) {
        if (opts.cancelled && opts.cancelled()) break;
        await seek(v, t);
        if (v.requestVideoFrameCallback) await Promise.race([new Promise(r => v.requestVideoFrameCallback(r)), new Promise(r => setTimeout(r, 120))]);
        sample(v.currentTime);
        if (seen % 4 === 0) { onProgress && onProgress(Math.min(0.99, t / dur)); await new Promise(r => setTimeout(r, 0)); }
      }
    }
    const ar = v.videoWidth / v.videoHeight;
    // most swings wins; on a tie, the time scale that gives a realistic downswing (0.18-0.45 s, ~0.28 typical)
    const pick = pickTimeScale(frames, ar, opts.preferTs || null);
    const swings = pick.swings, ts = pick.ts;
    Object.assign(info, { seen, tracked: frames.length, detectMs: Math.round(ema), size: [v.videoWidth, v.videoHeight], readyState: v.readyState });
    return { url, video: v, ar, ts, swings, frames, duration: dur, coverage: seen ? Math.round(100 * frames.length / seen) : 0, info };
  } catch (e) {
    v.remove(); URL.revokeObjectURL(url); throw e;
  }
}

// Pass 2: re-encode one swing window into a small clip. Returns `offset` so that
// clipTime = (mediaTime - start) + offset, letting the scan-pass tracking be reused.
export async function cutClip(v, start, end, { quality = 'med', maxSide = 720, onFrame } = {}) {
  const s = Math.min(1, maxSide / Math.max(v.videoWidth, v.videoHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(v.videoWidth * s / 2) * 2; c.height = Math.round(v.videoHeight * s / 2) * 2;
  c.style.cssText = 'position:fixed;left:0;top:0;width:4px;height:4px;opacity:0.01;pointer-events:none';
  document.body.appendChild(c);
  const ctx = c.getContext('2d');
  await seek(v, start);
  ctx.drawImage(v, 0, 0, c.width, c.height);
  const stream = c.captureStream(30);
  const mime = pickMime();
  const rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: BITRATES[quality] || BITRATES.med });
  const chunks = [];
  rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  const stopped = once(rec, 'stop');
  rec.start();
  const t0 = performance.now();
  const offs = [];
  v.playbackRate = 1;
  await playFrames(v, end, mt => {
    ctx.drawImage(v, 0, 0, c.width, c.height);
    offs.push((performance.now() - t0) / 1000 - (mt - start));
    onFrame && onFrame(mt);
  });
  rec.stop();
  await stopped;
  stream.getTracks().forEach(t => t.stop());
  c.remove();
  offs.sort((a, b) => a - b);
  const offset = offs.length ? offs[offs.length >> 1] : 0;
  return { blob: new Blob(chunks, { type: rec.mimeType || mime || 'video/mp4' }), offset, ar: c.width / c.height };
}
