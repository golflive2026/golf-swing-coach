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
  if (v.readyState < 1) await once(v, 'loadedmetadata');
  if (!Number.isFinite(v.duration)) { // webm without duration: force-calc
    v.currentTime = 1e7; await once(v, 'seeked'); v.currentTime = 0; await once(v, 'seeked');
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
    v.addEventListener('pause', finish, { once: true }); // cancel
    if (v.requestVideoFrameCallback) {
      const step = (now, meta) => {
        if (done) return;
        cb(meta.mediaTime);
        if (meta.mediaTime >= until) return finish();
        v.requestVideoFrameCallback(step);
      };
      v.requestVideoFrameCallback(step);
    } else {
      const loop = () => {
        if (done) return;
        cb(v.currentTime);
        if (v.currentTime >= until) return finish();
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }
    v.play().catch(finish);
  });
}

// Pass 1: track the whole video at normal speed, then find swings.
// Tries real-time and slowed (2x, 4x, 8x) time scales and keeps the one that finds most swings.
export async function scanVideo(file, pose, opts = {}) {
  const { host, onProgress, onFrame, onVideo } = opts;
  const url = URL.createObjectURL(file);
  const v = makeVideo(url, host);
  try {
    await loaded(v);
    onVideo && onVideo(v);
    const dur = v.duration;
    // Step through the video frame by frame (not real-time playback), so every phone gets the
    // same dense tracking no matter how fast its AI runs. Long videos use a coarser step.
    const step = dur <= 30 ? 1 / 30 : dur <= 120 ? 1 / 20 : 1 / 12;
    const frames = [];
    let seen = 0;
    for (let t = 0; t < dur - 0.01; t += step) {
      if (opts.cancelled && opts.cancelled()) break;
      await seek(v, t);
      seen++;
      const lm = pose.detect(v, performance.now());
      if (lm) frames.push({ t: v.currentTime, lm });
      onFrame && onFrame(lm);
      if (seen % 3 === 0) { onProgress && onProgress(Math.min(0.99, t / dur)); await new Promise(r => setTimeout(r, 0)); }
    }
    const ar = v.videoWidth / v.videoHeight;
    // most swings wins; on a tie, the time scale whose downswing is closest to a real ~0.3 s
    let swings = [], ts = 1, bestErr = Infinity;
    for (const s of [1, 2, 4, 8]) {
      const found = findSwings(frames, ar, { ts: s });
      if (!found.length) continue;
      const ds = found.map(f => (f.times.impact - f.times.top) / s).sort((a, b) => a - b);
      const err = Math.abs(ds[ds.length >> 1] - 0.3);
      if (found.length > swings.length || (found.length === swings.length && err < bestErr)) { swings = found; ts = s; bestErr = err; }
    }
    return { url, video: v, ar, ts, swings, frames, duration: dur, coverage: seen ? Math.round(100 * frames.length / seen) : 0 };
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
