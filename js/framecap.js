// Live clips without MediaRecorder. iPhone Safari's MediaRecorder is unreliable when it is
// started and stopped again (empty or broken MP4s), so the camera frames are kept as small JPEGs
// in memory (last ~15 s), and when a swing is found only that part is encoded to an MP4 with
// WebCodecs (VideoEncoder, H.264) and mp4-muxer (MIT). Falls back to MediaRecorder elsewhere.
import { Muxer, ArrayBufferTarget } from '../vendor/mp4-muxer/mp4-muxer.mjs';

const CODECS = ['avc1.42001f', 'avc1.4d001f', 'avc1.640028', 'avc1.42002a'];
let support = null;
export async function frameCaptureSupported(w = 480, h = 854) {
  if (support !== null) return support;
  support = false;
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined' || typeof createImageBitmap === 'undefined') return false;
  for (const codec of CODECS) {
    try { const r = await VideoEncoder.isConfigSupported({ codec, width: w, height: h, bitrate: 1_500_000, framerate: 30 }); if (r.supported) { support = codec; break; } } catch {}
  }
  return support;
}

export class FrameCapture {
  constructor(video, { maxW = 480, fps = 30, keep = 15, quality = 0.7, bitrate = 1_500_000 } = {}) {
    const s = Math.min(1, maxW / video.videoWidth);
    this.w = Math.round(video.videoWidth * s / 2) * 2; this.h = Math.round(video.videoHeight * s / 2) * 2;
    this.canvas = Object.assign(document.createElement('canvas'), { width: this.w, height: this.h });
    this.ctx = this.canvas.getContext('2d');
    Object.assign(this, { video, fps, keep, quality, bitrate });
    this.frames = []; this.last = -1e9; this.pending = 0; this.dropped = 0;
  }
  // call once per tracked camera frame (t in seconds, same clock as the pose frames)
  push(t) {
    if (t - this.last < 1 / this.fps - 0.004) return;
    if (this.pending > 4) { this.dropped++; return; } // phone busy: skip a frame rather than pile up
    this.last = t;
    this.ctx.drawImage(this.video, 0, 0, this.w, this.h);
    const item = { t, blob: null };
    this.frames.push(item); this.pending++;
    this.canvas.toBlob(b => { item.blob = b; this.pending--; }, 'image/jpeg', this.quality);
    while (this.frames.length && t - this.frames[0].t > this.keep) this.frames.shift();
  }
  clear() { this.frames = []; }
  // take the frames NOW (the buffer keeps moving while earlier swings are still being saved)
  take(t0, t1) { return this.frames.filter(f => f.t >= t0 && f.t <= t1); }
  // MP4 of the frames between t0 and t1 (or of a list from take()); times in the clip start at 0
  async clip(t0, t1, taken = null) {
    const codec = await frameCaptureSupported(this.w, this.h);
    if (!codec) throw new Error('no H.264 encoder');
    for (let i = 0; i < 50 && this.pending > 0; i++) await new Promise(r => setTimeout(r, 20));
    const list = (taken || this.frames.filter(f => f.t >= t0 && f.t <= t1)).filter(f => f.blob);
    if (list.length < 5) throw new Error(`only ${list.length} frames`);
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({ target, video: { codec: 'avc', width: this.w, height: this.h, frameRate: this.fps }, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
    let err = null;
    const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: e => { err = e; } });
    enc.configure({ codec, width: this.w, height: this.h, bitrate: this.bitrate, framerate: this.fps, avc: { format: 'avc' } });
    const start = list[0].t;
    for (let i = 0; i < list.length; i++) {
      const bmp = await createImageBitmap(list[i].blob);
      const dur = Math.round(((list[i + 1] ? list[i + 1].t : list[i].t + 1 / this.fps) - list[i].t) * 1e6);
      const vf = new VideoFrame(bmp, { timestamp: Math.round((list[i].t - start) * 1e6), duration: dur });
      enc.encode(vf, { keyFrame: i % 15 === 0 });
      vf.close(); bmp.close();
      if (enc.encodeQueueSize > 8) await new Promise(r => setTimeout(r, 5));
      if (err) throw err;
    }
    await enc.flush(); enc.close();
    if (err) throw err;
    muxer.finalize();
    return { blob: new Blob([target.buffer], { type: 'video/mp4' }), start, frames: list.length };
  }
}
