// Short-clip recorder around MediaRecorder. Prefers MP4/H.264 (iPhone native).
export function pickMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  const c = ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4',
    'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  return c.find(m => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';
}

export const BITRATES = { low: 1_000_000, med: 1_800_000, high: 3_500_000 };

export class ClipRecorder {
  constructor(stream, { bitrate = BITRATES.med } = {}) {
    this.stream = stream; this.bitrate = bitrate; this.mime = pickMime();
    this.rec = null; this.chunks = []; this.startPerf = 0;
  }
  get active() { return !!this.rec && this.rec.state !== 'inactive'; }
  start() {
    this.discard();
    const opts = { videoBitsPerSecond: this.bitrate };
    if (this.mime) opts.mimeType = this.mime;
    const rec = new MediaRecorder(this.stream, opts);
    this.rec = rec; this.chunks = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) this.chunks.push(e.data); };
    this.startPerf = performance.now();
    return new Promise(res => {
      rec.onstart = () => { this.startPerf = performance.now(); res(this.startPerf); };
      rec.start();
      setTimeout(() => res(this.startPerf), 400); // some browsers never fire onstart
    });
  }
  stop() {
    const rec = this.rec;
    if (!rec || rec.state === 'inactive') return Promise.resolve(null);
    return new Promise(res => {
      rec.onstop = () => {
        const type = rec.mimeType || this.mime || 'video/mp4';
        res(new Blob(this.chunks, { type }));
        this.rec = null; this.chunks = [];
      };
      try { rec.requestData && rec.requestData(); } catch {}
      rec.stop();
    });
  }
  discard() {
    if (this.rec && this.rec.state !== 'inactive') { this.rec.ondataavailable = null; this.rec.onstop = null; try { this.rec.stop(); } catch {} }
    this.rec = null; this.chunks = [];
  }
}
