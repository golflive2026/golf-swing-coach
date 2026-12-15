// "Share video + advice": the swing clip in slow motion with the skeleton, the key lines and
// captions burnt in, then an advice card at the end. Encoded on the phone (WebCodecs + mp4-muxer).
import { Muxer, ArrayBufferTarget } from '../vendor/mp4-muxer/mp4-muxer.mjs';
import { frameCaptureSupported } from './framecap.js';

function wrap(ctx, text, maxW) {
  const words = String(text).split(/\s+/), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur);
  return lines;
}
// card: { title, lines: [string], foot }
export function drawCard(ctx, w, h, card) {
  ctx.fillStyle = '#0B1F17'; ctx.fillRect(0, 0, w, h);
  const pad = Math.round(w * 0.06); let y = pad + w * 0.07;
  ctx.fillStyle = '#3DDC84'; ctx.font = `bold ${Math.round(w * 0.06)}px -apple-system, system-ui, sans-serif`;
  for (const l of wrap(ctx, card.title, w - 2 * pad)) { ctx.fillText(l, pad, y); y += w * 0.075; }
  y += w * 0.02;
  ctx.font = `${Math.round(w * 0.042)}px -apple-system, system-ui, sans-serif`;
  for (const para of card.lines) {
    ctx.fillStyle = para.startsWith('•') ? '#FFFFFF' : '#CFE9DA';
    for (const l of wrap(ctx, para, w - 2 * pad)) { if (y > h - pad * 2) break; ctx.fillText(l, pad, y); y += w * 0.056; }
    y += w * 0.02;
  }
  if (card.foot) { ctx.fillStyle = '#7FA190'; ctx.font = `${Math.round(w * 0.032)}px -apple-system, system-ui, sans-serif`; ctx.fillText(card.foot, pad, h - pad); }
}
export function drawBar(ctx, w, h, top, bottom) {
  const fs = Math.round(w * 0.042), bh = fs * 1.8;
  ctx.font = `bold ${fs}px -apple-system, system-ui, sans-serif`;
  if (top) { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(0, 0, w, bh); ctx.fillStyle = '#fff'; ctx.fillText(top, fs * 0.6, bh * 0.68); }
  if (bottom) {
    const lines = wrap(ctx, bottom, w - fs * 1.2).slice(0, 2), H = bh + (lines.length - 1) * fs * 1.25;
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(0, h - H, w, H); ctx.fillStyle = '#FFD166';
    lines.forEach((l, i) => ctx.fillText(l, fs * 0.6, h - H + bh * 0.68 + i * fs * 1.25));
  }
}

// video: a loaded <video> of the clip. draw(ctx, t, w, h) adds overlays for media time t.
export async function renderShareVideo({ video, t0, t1, slow = 2, draw, card, cardSec = 4, maxW = 720, onProgress }) {
  const sc = Math.min(1, maxW / Math.max(video.videoWidth, video.videoHeight));
  const w = Math.round(video.videoWidth * sc / 2) * 2, h = Math.round(video.videoHeight * sc / 2) * 2;
  const codec = await frameCaptureSupported(w, h);
  if (!codec) throw new Error('no video encoder on this device');
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), ctx = canvas.getContext('2d');
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({ target, video: { codec: 'avc', width: w, height: h, frameRate: 30 }, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
  let err = null, n = 0, lastTs = -1;
  const enc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: e => { err = e; } });
  enc.configure({ codec, width: w, height: h, bitrate: 2_000_000, framerate: 30, avc: { format: 'avc' } });
  const put = (ts, key) => {
    ts = Math.max(lastTs + 1000, Math.round(ts)); lastTs = ts;
    const vf = new VideoFrame(canvas, { timestamp: ts, duration: 33333 });
    enc.encode(vf, { keyFrame: key || n % 30 === 0 }); vf.close(); n++;
  };
  // play the clip slowly and grab every frame the phone shows
  await new Promise((resolve, reject) => {
    let done = false, got = false;
    const finish = () => { if (done) return; done = true; video.pause(); resolve(); };
    const step = (now, meta) => {
      if (done) return;
      const t = meta ? meta.mediaTime : video.currentTime;
      if (t > t1 || video.ended) return finish();
      got = true;
      ctx.drawImage(video, 0, 0, w, h); draw(ctx, t, w, h);
      put((t - t0) * slow * 1e6);
      onProgress && onProgress(Math.min(1, (t - t0) / Math.max(0.1, t1 - t0)));
      if (err) { done = true; reject(err); return; }
      video.requestVideoFrameCallback ? video.requestVideoFrameCallback(step) : requestAnimationFrame(() => step());
    };
    video.addEventListener('ended', finish, { once: true });
    setTimeout(() => { if (!got) reject(new Error('the video did not play')); }, 6000);
    video.currentTime = t0; video.playbackRate = 1 / slow; video.muted = true;
    video.requestVideoFrameCallback ? video.requestVideoFrameCallback(step) : requestAnimationFrame(() => step());
    video.play().catch(reject);
  });
  // advice card at the end
  if (card) {
    drawCard(ctx, w, h, card);
    const start = lastTs + 33333;
    for (let i = 0; i < cardSec * 10; i++) put(start + i * 100000, i === 0);
  }
  await enc.flush(); enc.close();
  if (err) throw err;
  muxer.finalize();
  return new Blob([target.buffer], { type: 'video/mp4' });
}
