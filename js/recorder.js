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
    this.rec = rec; this.chunks = []; this.error = '';
    rec.ondataavailable = e => { if (e.data && e.data.size) this.chunks.push(e.data); };
    rec.onerror = e => { this.error = String(e?.error?.message || e?.error?.name || 'recorder error'); };
    this.startPerf = performance.now();
    return new Promise(res => {
      rec.onstart = () => { this.startPerf = performance.now(); res(this.startPerf); };
      // data every second: iPhone Safari can lose the end of an MP4 that is only written at stop()
      try { rec.start(1000); } catch (e) { this.error = String(e.message || e); res(this.startPerf); return; }
      setTimeout(() => res(this.startPerf), 400); // some browsers never fire onstart
    });
  }
  // Never hangs: iPhone Safari sometimes never fires "stop"; then the data received so far is used.
  stop() {
    const rec = this.rec;
    if (!rec) return Promise.resolve(null);
    const type = () => rec.mimeType || this.mime || 'video/mp4';
    if (rec.state === 'inactive') { const b = this.chunks.length ? new Blob(this.chunks, { type: type() }) : null; this.rec = null; this.chunks = []; return Promise.resolve(b); }
    return new Promise(res => {
      let done = false;
      const finish = () => { if (done) return; done = true; const b = this.chunks.length ? new Blob(this.chunks, { type: type() }) : null; this.rec = null; this.chunks = []; res(b); };
      rec.onstop = () => setTimeout(finish, 50); // let a last dataavailable arrive
      try { rec.stop(); } catch (e) { this.error = String(e.message || e); }
      setTimeout(finish, 2500);
    });
  }
  discard() {
    if (this.rec && this.rec.state !== 'inactive') { this.rec.ondataavailable = null; this.rec.onstop = null; try { this.rec.stop(); } catch {} }
    this.rec = null; this.chunks = [];
  }
}
