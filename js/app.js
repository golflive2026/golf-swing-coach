import { findSwings, analyze, METRICS, metricStatus, POSITIONS } from './engine.js';
import { detectFaults, swingScore, sessionPriority, FAULT_BY_ID, GRIP_LESSON } from './faults.js';
import { AutoCapture } from './live.js';
import { ClipRecorder, BITRATES, pickMime } from './recorder.js';
import * as store from './store.js';
import { drawSkeleton, drawRefs, FAULT_PARTS, nearestFrame } from './draw.js';
import { speak, stopSpeaking, unlockVoice, configureVoice, voices } from './voice.js';
import { lineChart, barList } from './charts.js';
import { makeVideo, loaded, grabFrame, toBlob, scanVideo, cutClip } from './media.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fmtBytes = b => b > 1e9 ? (b / 1e9).toFixed(2) + ' GB' : b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.round(b / 1e3) + ' KB';
const scoreClass = s => s == null ? 'na' : s >= 80 ? 'good' : s >= 60 ? 'warn' : 'bad';
const scoreTxt = s => s == null ? '–' : s;
const avgScore = ss => { const v = ss.map(s => s.score).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const viewShort = v => v === 'face-on' ? 'FACE-ON' : 'DTL';
// which position best shows each fault
const FAULT_PHASE = {
  sway: 'top', reverse_pivot: 'top', restricted_turn: 'top', restricted_hips: 'top', short_backswing: 'top',
  early_extension: 'impact', hands_out: 'impact', head_toward_ball: 'impact', stand_up: 'impact', head_dip: 'impact', head_lift: 'impact',
  hanging_back: 'impact', lunging: 'impact', poor_finish: 'finish', rushed_transition: 'top', stop_start: 'top', rushed_backswing: 'halfBack',
  too_close: 'address', too_far: 'address', locked_knees: 'address', too_upright: 'address', too_bent: 'address', stance_narrow: 'address', stance_wide: 'address',
};

// ---------------- settings ----------------
const APP_VERSION = '1.4';
const DEFAULTS = { hand: 'R', voiceOn: true, cue: 'short', voiceName: '', rate: 1, camera: 'environment', fps: 60, quality: 'med', model: 'lite', focus: '' };
let settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem('gsc-settings') || '{}') };
const saveSettings = () => { localStorage.setItem('gsc-settings', JSON.stringify(settings)); configureVoice({ on: settings.voiceOn, rate: settings.rate, voiceName: settings.voiceName }); };
saveSettings();

// ---------------- ui helpers ----------------
let toastTimer;
function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}
let busyCancel = null;
function busy(text, progress = null, onCancel = null) {
  $('#busy').classList.remove('hidden'); $('#busyText').textContent = text;
  $('#busyBar').parentElement.style.display = progress == null ? 'none' : '';
  if (progress != null) $('#busyBar').style.width = (progress * 100).toFixed(0) + '%';
  busyCancel = onCancel; $('#busyCancel').style.display = onCancel ? '' : 'none';
}
const unbusy = () => $('#busy').classList.add('hidden');
$('#busyCancel').onclick = () => { if (busyCancel) busyCancel(); };

function showTab(name) {
  $$('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-' + name));
  $$('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  if (name === 'library') renderLibrary();
  if (name === 'progress') renderProgress();
  if (name === 'coach') renderCoach();
  window.scrollTo(0, 0);
}
$$('.tabbar button').forEach(b => b.onclick = () => showTab(b.dataset.tab));

// ---------------- pose model ----------------
let pose = null, poseModel = null, posePromise = null;
async function getPose() {
  if (pose && poseModel === settings.model) return pose;
  if (posePromise) return posePromise;
  busy('Loading body-tracking AI… (first time can take ~20 s)');
  const { createPose } = await import('./pose.js');
  posePromise = createPose(settings.model).then(p => {
    if (pose) pose.close();
    pose = p; poseModel = settings.model; return p;
  }).finally(() => { posePromise = null; unbusy(); });
  return posePromise;
}

// ---------------- live capture ----------------
const cam = $('#cam'), camCanvas = $('#camOverlay'), camCtx = camCanvas.getContext('2d');
const L = { on: false, stream: null, rec: null, cap: null, recStart: 0, ar: 9 / 16, count: 0, queue: Promise.resolve(),
  frameIssueSince: null, frameTipSpoken: 0, wake: null, sessionSwings: [], diag: [], fpsT: [], starting: false };

function setPill(text, cls = '') { const p = $('#statusPill'); p.textContent = text; p.className = 'pill ' + cls; }

async function openStream() {
  const want = { facingMode: settings.camera, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: +settings.fps } };
  try { return await navigator.mediaDevices.getUserMedia({ audio: false, video: want }); }
  catch (e) { // some phones reject 60 fps / exact sizes: fall back to anything
    return navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: settings.camera } });
  }
}

async function startCamera() {
  if (L.starting) return;
  L.starting = true;
  try { await startCameraInner(); } finally { L.starting = false; }
}
async function startCameraInner() {
  unlockVoice();
  if (!navigator.mediaDevices?.getUserMedia) { toast('Camera not available. Open the app over https in Safari or Chrome.'); return; }
  if (pickMime() === null) { toast('This browser cannot record video. Update iOS / use Safari or Chrome.'); return; }
  try { L.stream = await openStream(); } catch (e) { toast('Camera permission needed: ' + e.message, 4000); return; }
  cam.srcObject = L.stream;
  cam.style.transform = camCanvas.style.transform = settings.camera === 'user' ? 'scaleX(-1)' : '';
  await cam.play().catch(() => {});
  if (!cam.videoWidth) await new Promise(r => cam.addEventListener('loadedmetadata', r, { once: true }));
  try { await getPose(); } catch (e) { toast('Could not load the AI model. Check your connection. ' + e.message, 5000); stopCamera(true); return; }
  L.ar = cam.videoWidth / cam.videoHeight;
  $('#stage').style.aspectRatio = `${cam.videoWidth} / ${cam.videoHeight}`;
  camCanvas.width = cam.videoWidth; camCanvas.height = cam.videoHeight;
  L.rec = new ClipRecorder(L.stream, { bitrate: BITRATES[settings.quality] });
  const startClip = t => { enqueue(() => L.rec.start().then(p => { L.recStart = p / 1000; })); L.recStart = t; };
  L.cap = new AutoCapture({
    ar: L.ar,
    onArm: t => { startClip(t); $('#recDot').classList.remove('hidden'); },
    onRearm: t => startClip(t),
    onCancel: () => { enqueue(async () => L.rec.discard()); $('#recDot').classList.add('hidden'); },
    onComplete: (t, frames) => {
      $('#recDot').classList.add('hidden');
      enqueue(async () => {
        const blob = await L.rec.stop();
        const rel = frames.map(f => ({ t: +(f.t - L.recStart).toFixed(4), lm: f.lm }));
        if (blob && blob.size) processLiveClip(blob, rel);
      });
    },
    onStatus: st => {
      if (st === 'armed') setPill('● Recording · swing when ready', 'armed');
      else if (st === 'swing') setPill('Swing!', 'swing');
      else if (st === 'saving') setPill('Analysing swing…');
      else if (st === 'ready') setPill('I see you · settle at address');
      else if (st === 'frame') setPill('Step into the frame');
    },
  });
  L.on = true; L.count = 0; L.sessionSwings = [];
  $('#stageEmpty').classList.add('hidden'); $('#swingCounter').classList.remove('hidden'); $('#swingCounter').textContent = '0';
  $('#btnCam').textContent = 'Stop camera'; $('#btnCam').classList.remove('primary');
  setPill('Step into frame: head to feet');
  try { L.wake = await navigator.wakeLock?.request('screen'); } catch {}
  if (!L.spokeIntro) {
    L.spokeIntro = true;
    const focus = settings.focus && FAULT_BY_ID[settings.focus];
    speak(focus ? `Practice time. Focus only on this: ${focus.cue} Take your address when you are ready.`
      : 'Camera ready. Make sure I can see your whole body. Then just hit balls. I will catch every swing.');
  }
  loop();
}

function enqueue(fn) { L.queue = L.queue.then(fn).catch(e => console.warn(e)); return L.queue; }

function stopCamera(silent = false) {
  L.on = false;
  if (L.rec) L.rec.discard();
  L.stream?.getTracks().forEach(t => t.stop());
  L.stream = null; cam.srcObject = null;
  camCtx.clearRect(0, 0, camCanvas.width, camCanvas.height);
  try { L.wake?.release(); } catch {}
  $('#stageEmpty').classList.remove('hidden'); $('#recDot').classList.add('hidden'); $('#trackInfo').textContent = '';
  $('#btnCam').textContent = 'Start camera'; $('#btnCam').classList.add('primary');
  setPill('Camera off');
  if (!silent && L.sessionSwings.length >= 3) speakSessionSummary(L.sessionSwings);
}

$('#btnFlip').onclick = async () => {
  settings.camera = settings.camera === 'user' ? 'environment' : 'user'; saveSettings();
  toast(settings.camera === 'user' ? 'Front camera' : 'Back camera');
  if (L.on) { stopCamera(true); await startCamera(); }
};

function loop() {
  if (!L.on) return;
  const now = performance.now();
  let lm = null;
  if (cam.readyState >= 2) lm = pose.detect(cam, now);
  const t = now / 1000;
  // tracking rate shown on screen (helps when the phone is too slow)
  L.fpsT.push(now); while (L.fpsT.length && now - L.fpsT[0] > 1000) L.fpsT.shift();
  camCtx.clearRect(0, 0, camCanvas.width, camCanvas.height);
  if (lm) {
    const recording = L.cap.state === 'rec';
    drawSkeleton(camCtx, lm, camCanvas.width, camCanvas.height, { color: recording ? '#3DDC84' : '#FFFFFF', width: Math.max(3, camCanvas.width / 220) });
    const feet = Math.min(lm[27 * 3 + 2], lm[28 * 3 + 2]) > 0.25, head = lm[2] > 0.3;
    framingCheck(feet && head, feet ? 'Move back a little, I cannot see your head' : 'Step back, I need to see your feet');
  } else framingCheck(false, 'I cannot see you. Step into the frame');
  L.cap.push(t, lm);
  L.diag.push({ t, lm }); while (L.diag.length && t - L.diag[0].t > 60) L.diag.shift();
  $('#trackInfo').textContent = `AI ${L.fpsT.length} fps${L.fpsT.length < 12 ? ' · slow: try Fast model' : ''}`;
  if (cam.requestVideoFrameCallback) cam.requestVideoFrameCallback(loop); else requestAnimationFrame(loop);
}

function framingCheck(ok, msg) {
  if (ok || L.cap.state === 'rec') { L.frameIssueSince = null; return; }
  const t = performance.now();
  if (L.frameIssueSince == null) L.frameIssueSince = t;
  if (t - L.frameIssueSince > 2500) {
    setPill(msg, 'warn');
    if (t - L.frameTipSpoken > 20000) { L.frameTipSpoken = t; speak(msg + '.'); }
  }
}

async function processLiveClip(blob, frames) {
  const rec = await buildSwing({ blob, frames, ar: L.ar, ts: 1, source: 'live' });
  if (!rec) { setPill('Not a full swing · not saved'); return; }
  L.count++; L.sessionSwings.push(rec);
  $('#swingCounter').textContent = L.count;
  setPill(`Swing ${L.count} saved${rec.score != null ? ' · score ' + rec.score : ' · partial'}`, 'armed');
  renderLastSwing(rec);
  if (settings.cue !== 'off') {
    await speak(cueFor(rec, L.count));
    if (L.sessionSwings.length % 6 === 0) speakSessionSummary(L.sessionSwings.slice(-6), true);
  }
}

function cueFor(rec, n) {
  const tempo = rec.metrics.tempo;
  const tempoTxt = Number.isFinite(tempo) ? `Tempo ${tempo.toFixed(1)} to 1.` : '';
  const focus = settings.focus && rec.faults.find(f => f.id === settings.focus);
  const top = focus || rec.faults[0];
  if (settings.cue === 'short') {
    if (settings.focus && !focus) return 'Yes! That is it. Same again.';
    return top ? FAULT_BY_ID[top.id].cue : `Good swing. ${tempoTxt}`;
  }
  return `Swing ${n}. ${rec.score != null ? 'Score ' + rec.score + '.' : 'Partial swing.'} ${tempoTxt} ${top ? FAULT_BY_ID[top.id].title + '. ' + FAULT_BY_ID[top.id].cue : 'No big faults. Nice one.'}`;
}

function speakSessionSummary(swings, short = false) {
  const pr = sessionPriority(swings);
  if (!pr.length) return speak(`${swings.length} swings. No pattern of faults. Great session.`);
  const f = FAULT_BY_ID[pr[0].id];
  speak(`${short ? 'Quick check.' : 'Session summary.'} In ${pr[0].count} of your last ${swings.length} swings: ${f.title}. ${short ? f.cue : 'Open the Coach tab and I will walk you through the fix.'}`);
}

$('#btnCam').onclick = () => (L.on ? stopCamera() : startCamera());
$('#btnDiag').onclick = () => exportDiagnostics();

// ---------------- build + save a swing ----------------
async function buildSwing({ blob, frames, ar, ts, source }) {
  const swings = findSwings(frames, ar, { ts });
  if (!swings.length) return null;
  const seg = swings[0];
  const iStart = seg.address ?? seg.firstFrame ?? seg.top, iEnd = seg.finish ?? seg.lastFrame ?? seg.impactLow;
  const t0 = frames[iStart].t - 0.6 * ts, t1 = frames[iEnd].t + 0.7 * ts;
  const first = frames.findIndex(f => f.t >= t0);
  const kept = frames.filter(f => f.t >= t0 && f.t <= t1);
  const seg2 = { ...seg };
  for (const k of [...POSITIONS.map(p => p[0]), 'impactLow', 'firstFrame', 'lastFrame']) if (seg[k] != null) seg2[k] = seg[k] - first;
  const { view, metrics, partial, skipped } = analyze(kept, ar, seg2, { hand: settings.hand });
  const faults = detectFaults(view, metrics);
  // no overall score when the start of the swing is missing (too many checks can't be made)
  const score = partial.address === true ? null : swingScore(faults);
  let thumb = null;
  try {
    const url = URL.createObjectURL(blob); const v = makeVideo(url);
    await loaded(v); thumb = await toBlob(await grabFrame(v, seg.times.top, 300));
    v.remove(); URL.revokeObjectURL(url);
  } catch (e) { console.warn('thumb', e); }
  const rec = {
    id: uid(), createdAt: Date.now(), day: dayKey(), source, ar, ts, hand: settings.hand, view,
    frames: kept, seg: seg2, metrics, faults, score, mime: blob.type, size: blob.size, start: Math.max(0, t0), fav: false,
    partial: (partial.address || partial.finish) ? partial : null, skipped,
    focus: settings.focus || '',
  };
  await store.saveSwing(rec, blob, thumb);
  return rec;
}

async function renderLastSwing(rec) {
  const thumb = await store.getThumb(rec.id);
  const top = rec.faults[0] && FAULT_BY_ID[rec.faults[0].id];
  $('#lastSwing').innerHTML = `<div class="card last-swing" data-id="${rec.id}">
    ${thumb ? `<img src="${URL.createObjectURL(thumb)}" alt="">` : ''}
    <div><div><span class="score ${scoreClass(rec.score)}" style="position:static">${scoreTxt(rec.score)}</span> <b>Last swing</b> · ${viewShort(rec.view)}</div>
    <div class="muted small">Tempo ${rec.metrics.tempo?.toFixed(1) ?? '–'}:1 · ${top ? esc(top.title) : 'no big faults'}</div>
    <div class="small" style="color:var(--accent)">Tap to review in slow motion ›</div></div></div>`;
  $('#lastSwing .card').onclick = () => openViewer(rec.id);
}

// ---------------- import ----------------
const lastScans = []; // pose data from recent imports, for troubleshooting
$('#fileImport').onchange = async e => {
  const files = [...e.target.files]; e.target.value = '';
  if (!files.length) return;
  unlockVoice();
  if (L.on) stopCamera(true);
  let p;
  try { p = await getPose(); } catch (err) { toast('Could not load the AI model: ' + err.message, 5000); return; }
  const results = [];
  const state = { cancelled: false, video: null };
  const cancel = () => { state.cancelled = true; state.video?.pause(); };
  for (let fi = 0; fi < files.length && !state.cancelled; fi++) {
    const label = files.length > 1 ? `Video ${fi + 1} of ${files.length}: ` : '';
    results.push(await importOne(files[fi], p, label, state, cancel));
  }
  unbusy();
  const saved = results.reduce((a, r) => a + r.saved, 0), found = results.reduce((a, r) => a + r.found, 0);
  const missed = results.filter(r => !r.found).length;
  $('#importReport').innerHTML = `<div class="card"><b>Import: ${saved} swing${saved === 1 ? '' : 's'} saved from ${files.length} video${files.length > 1 ? 's' : ''}</b>
    ${results.map(r => `<div class="small muted">${esc(r.name)}: ${r.error ? 'error: ' + esc(r.error) : r.coverage < 20 ? '<b style="color:var(--bad)">could not see your body in this video</b>' : r.found ? `${r.saved} swing${r.saved === 1 ? '' : 's'}${r.ts > 1 ? ` (slow-mo ${r.ts}×)` : ''}` : 'no swing found'} · tracked ${r.coverage}% of frames</div>`).join('')}
    ${missed ? `<p class="small">Missed some? Tap below and send the file to Claude, so I can tune the detector to your swings.</p><button class="btn small secondary" id="btnDiag2">Send tracking data to Claude</button>` : ''}</div>`;
  $('#btnDiag2')?.addEventListener('click', () => exportDiagnostics());
  toast(saved ? `Saved ${saved} swing${saved > 1 ? 's' : ''}` : 'No swings found', 3000);
  if (saved && !missed) showTab('library');
};

async function importOne(file, p, label, state, cancel) {
  const r = { name: file.name || 'video', saved: 0, found: 0, ts: 1, coverage: 0 };
  const host = $('#busyVideo');
  const ov = $('#busyOverlay'), octx = ov.getContext('2d');
  let scan;
  try {
    busy(`${label}finding swings…`, 0, cancel);
    host.classList.remove('hidden');
    scan = await scanVideo(file, p, {
      host, cancelled: () => state.cancelled,
      onVideo: v => { state.video = v; ov.width = v.videoWidth; ov.height = v.videoHeight; host.style.width = `min(100%, ${(42 * v.videoWidth / v.videoHeight).toFixed(1)}vh)`; },
      onProgress: pr => busy(`${label}finding swings… ${Math.round(pr * 100)}%`, pr, cancel),
      onFrame: lm => { octx.clearRect(0, 0, ov.width, ov.height); if (lm) drawSkeleton(octx, lm, ov.width, ov.height, { width: Math.max(3, ov.width / 200) }); },
      needTap: fn => new Promise((res, rej) => {
        const b = $('#busyTap'); b.classList.remove('hidden');
        b.onclick = () => { b.classList.add('hidden'); Promise.resolve(fn()).then(res, rej); };
      }),
    });
    r.coverage = scan.coverage; r.ts = scan.ts; r.found = scan.swings.length;
    lastScans.push({ kind: 'import', name: r.name, ar: scan.ar, duration: scan.duration, frames: scan.frames, found: r.found, ts: scan.ts, info: scan.info, pose: { ...p.stats } });
    while (lastScans.length > 3) lastScans.shift();
    if (state.cancelled) return r;
    const v = scan.video, ts = scan.ts;
    for (let i = 0; i < scan.swings.length && !state.cancelled; i++) {
      const sw = scan.swings[i];
      busy(`${label}cutting swing ${i + 1} of ${scan.swings.length}…`, (i + 0.5) / scan.swings.length, cancel);
      const start = Math.max(0, scan.frames[sw.address ?? sw.firstFrame ?? sw.top].t - 0.6 * ts);
      const end = Math.min(scan.duration, scan.frames[sw.finish ?? sw.lastFrame ?? sw.impactLow].t + 0.8 * ts);
      const clip = await cutClip(v, start, end, {
        quality: settings.quality,
        onFrame: mt => {
          octx.clearRect(0, 0, ov.width, ov.height);
          const f = scan.frames[nearestFrame(scan.frames, mt)];
          if (f) drawSkeleton(octx, f.lm, ov.width, ov.height, { width: Math.max(3, ov.width / 200), color: '#3DDC84' });
        },
      });
      // analysis uses the dense frame-by-frame scan tracking, shifted onto the clip timeline
      const fr = scan.frames.filter(f => f.t >= start - 0.05 && f.t <= end + 0.05).map(f => ({ t: +(f.t - start + clip.offset).toFixed(4), lm: f.lm }));
      const rec = await buildSwing({ blob: clip.blob, frames: fr, ar: scan.ar, ts, source: 'import' });
      if (rec) r.saved++;
    }
  } catch (err) {
    if (!state.cancelled) r.error = err.message;
  } finally {
    host.classList.add('hidden'); octx.clearRect(0, 0, ov.width, ov.height);
    if (scan) { scan.video.remove(); URL.revokeObjectURL(scan.url); }
  }
  return r;
}

// Troubleshooting: export raw tracking so the detector can be tuned on real swings.
async function exportDiagnostics() {
  const round = fr => fr.map(f => ({ t: +f.t.toFixed(3), lm: f.lm ? f.lm.map(v => Math.round(v * 1000) / 1000) : null }));
  const data = {
    app: 'golf-swing-coach', version: APP_VERSION, created: new Date().toISOString(), ua: navigator.userAgent,
    settings: { hand: settings.hand, model: settings.model, fps: settings.fps, camera: settings.camera },
    pose: pose ? { ...pose.stats } : null,
    live: L.diag.length ? { ar: L.ar, frames: round(L.diag) } : null,
    imports: lastScans.map(s => ({ ...s, frames: round(s.frames) })),
  };
  if (!data.live && !data.imports.length) return toast('Nothing recorded yet: use the camera or import a video first.', 4000);
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const file = new File([blob], `swing-tracking-${dayKey()}.json`, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file], title: 'Swing tracking data' }).catch(() => {});
  else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); }
}

// ---------------- library ----------------
let libFilter = 'all';
$$('#libFilters .chip').forEach(c => c.onclick = () => {
  libFilter = c.dataset.f; $$('#libFilters .chip').forEach(x => x.classList.toggle('active', x === c)); renderLibrary();
});
const thumbUrls = new Map();
async function thumbUrl(id) {
  if (thumbUrls.has(id)) return thumbUrls.get(id);
  const b = await store.getThumb(id); const u = b ? URL.createObjectURL(b) : '';
  thumbUrls.set(id, u); return u;
}
async function renderLibrary() {
  const all = await store.listSwings();
  const list = all.filter(s => libFilter === 'all' || (libFilter === 'fav' ? s.fav : s.view === libFilter));
  const size = all.reduce((a, s) => a + (s.size || 0), 0);
  $('#libStats').textContent = `${all.length} swings · ${fmtBytes(size)}`;
  if (!list.length) { $('#libList').innerHTML = `<div class="card muted">No swings yet. Start the camera on the Record tab, or import a Slo-Mo video.</div>`; return; }
  const days = {};
  for (const s of list) (days[s.day] ||= []).push(s);
  let html = '';
  for (const [day, ss] of Object.entries(days)) {
    const av = avgScore(ss), avg = av == null ? '–' : Math.round(av);
    const d = new Date(day + 'T12:00:00');
    html += `<div class="day-head"><span>${d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · ${ss.length} swings</span><span>avg ${avg}</span></div><div class="grid">`;
    for (const s of ss) {
      const top = s.faults[0] && FAULT_BY_ID[s.faults[0].id];
      html += `<div class="sw-card" data-id="${s.id}"><img data-thumb="${s.id}" alt="">
        <span class="score ${scoreClass(s.score)}">${scoreTxt(s.score)}</span><span class="tag">${viewShort(s.view)}${s.partial ? ' · PART' : ''}</span>${s.fav ? '<span class="fav-star">★</span>' : ''}
        <div class="meta"><b>${top ? esc(top.title) : s.partial && s.partial.address === true ? 'Partial swing' : 'Solid swing'}</b>
        <span class="muted">${new Date(s.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · tempo ${s.metrics.tempo?.toFixed(1) ?? '–'}:1</span></div></div>`;
    }
    html += '</div>';
  }
  $('#libList').innerHTML = html;
  $$('#libList .sw-card').forEach(c => c.onclick = () => openViewer(c.dataset.id));
  for (const img of $$('#libList img[data-thumb]')) thumbUrl(img.dataset.thumb).then(u => { if (u) img.src = u; });
}

// ---------------- viewer ----------------
const vv = $('#vVideo'), vc = $('#vOverlay'), vctx = vc.getContext('2d');
const V = { rec: null, url: null, raf: 0, fault: null, speed: 0.25 };

async function openViewer(id) {
  const rec = await store.getSwing(id); const blob = await store.getVideo(id);
  if (!rec || !blob) return toast('Swing not found');
  V.rec = rec; V.fault = null;
  if (V.url) URL.revokeObjectURL(V.url);
  V.url = URL.createObjectURL(blob);
  vv.src = V.url;
  $('#viewer').classList.remove('hidden');
  $('#vTitle').textContent = `${viewShort(rec.view)} · ${new Date(rec.createdAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`;
  $('#vFav').textContent = rec.fav ? '★' : '☆';
  await loaded(vv);
  $('#vStage').style.aspectRatio = `${vv.videoWidth} / ${vv.videoHeight}`;
  vc.width = vv.videoWidth; vc.height = vv.videoHeight;
  vv.currentTime = rec.start || 0;
  vv.playbackRate = V.speed;
  renderViewerInfo();
  cancelAnimationFrame(V.raf);
  const draw = () => { drawViewer(); V.raf = requestAnimationFrame(draw); };
  draw();
}

function seekTo(t) { vv.pause(); $('#vPlay').textContent = 'Play'; vv.currentTime = Math.max(0, t); }

function drawViewer() {
  const rec = V.rec; if (!rec) return;
  const t = vv.currentTime;
  const end = rec.frames[rec.frames.length - 1].t;
  if (!vv.paused && t > end + 0.2) vv.currentTime = rec.start || 0;
  const dur = Math.max(0.01, end + 0.2 - (rec.start || 0));
  $('#vScrub').value = Math.round(((t - (rec.start || 0)) / dur) * 1000);
  vctx.clearRect(0, 0, vc.width, vc.height);
  const lw = Math.max(3, vc.width / 200);
  if ($('#vRefs').checked && rec.seg.address != null) drawRefs(vctx, rec.frames[rec.seg.address].lm, vc.width, vc.height, rec.view);
  const i = nearestFrame(rec.frames, t);
  if ($('#vSkel').checked && i != null && Math.abs(rec.frames[i].t - t) < 0.15 * (rec.ts || 1)) {
    drawSkeleton(vctx, rec.frames[i].lm, vc.width, vc.height, { width: lw, highlight: V.fault ? FAULT_PARTS[V.fault] || [] : [] });
  }
  // position label
  let label = '';
  for (const [k, name] of POSITIONS) if (rec.seg.times[k] != null && Math.abs(rec.seg.times[k] - t) < 0.05 * (rec.ts || 1)) label = name;
  $('#vPos').textContent = label; $('#vPos').style.display = label ? '' : 'none';
}

function renderViewerInfo() {
  const rec = V.rec;
  $('#vPositions').innerHTML = POSITIONS.map(([k, n], i) => rec.seg.times[k] != null ? `<button class="chip" data-k="${k}">${i + 1}. ${n}</button>` : `<button class="chip" disabled style="opacity:.35">${i + 1}. ${n}</button>`).join('');
  $$('#vPositions .chip[data-k]').forEach(c => c.onclick = () => {
    seekTo(rec.seg.times[c.dataset.k]);
    $$('#vPositions .chip').forEach(x => x.classList.toggle('active', x === c));
  });
  const m = rec.metrics;
  $('#vSummary').innerHTML = `<div class="summary-row">
    <div class="stat"><b style="color:var(--${scoreClass(rec.score) === 'na' ? 'muted' : scoreClass(rec.score)})">${scoreTxt(rec.score)}</b><span>${rec.score == null ? 'partial: no score' : 'score'}</span></div>
    <div class="stat"><b>${m.tempo?.toFixed(1) ?? '–'}<small>:1</small></b><span>tempo (ideal 3:1)</span></div>
    <div class="stat"><b>${m.backswingTime?.toFixed(2) ?? '–'}s</b><span>backswing</span></div></div>
    ${rec.partial || (rec.skipped && rec.skipped.length) ? `<div class="card alert small"><b>${rec.partial ? 'Partial swing' : 'Some checks skipped'}</b>${rec.partial ? `: ${[rec.partial.address === 'approx' ? 'filming started at the takeaway (first frame used as address)' : rec.partial.address ? 'the address / start of the backswing was not filmed' : '', rec.partial.finish ? 'the finish was not filmed' : ''].filter(Boolean).join(', ')}.` : ''}
      ${rec.skipped && rec.skipped.length ? `<div class="muted">Not checked: ${rec.skipped.map(esc).join('; ')}.</div>` : ''}
      <div class="muted">Tip: start filming before you settle at address and keep it running through the finish, with your whole body in view.</div></div>` : ''}`;
  if (!rec.faults.length) $('#vFaults').innerHTML = rec.partial && rec.partial.address === true
    ? `<div class="card">No faults in the part of the swing that was filmed. Film from address to check setup and the shank causes.</div>`
    : `<div class="card">No major faults in this swing. 👏 Keep this feel.</div>`;
  else $('#vFaults').innerHTML = rec.faults.map((f, i) => {
    const F = FAULT_BY_ID[f.id];
    const cls = f.severity > 0.6 ? 'sev-high' : f.severity < 0.25 ? 'sev-low' : '';
    return `<div class="fault ${cls}" data-id="${f.id}">
      <div class="fault-title"><span>${i === 0 ? '① ' : ''}${esc(F.title)}</span>${F.shank ? '<span class="badge-shank">SHANK RISK</span>' : ''}</div>
      <div class="fault-cue">“${esc(F.cue)}”</div>
      <div class="why">${esc(F.why)}</div>
      <div class="fault-actions"><button class="btn small" data-act="show">Show me</button><button class="btn small primary" data-act="coach">🎙 Coach me</button></div></div>`;
  }).join('');
  $$('#vFaults .fault').forEach(el => {
    el.querySelector('[data-act=show]').onclick = () => {
      V.fault = el.dataset.id; seekTo(rec.seg.times[FAULT_PHASE[el.dataset.id]] ?? rec.seg.times.impact);
      $('#vStage').scrollIntoView({ behavior: 'smooth' });
      speak(FAULT_BY_ID[el.dataset.id].why, { interrupt: true });
    };
    el.querySelector('[data-act=coach]').onclick = () => openLesson(FAULT_BY_ID[el.dataset.id]);
  });
  const keys = Object.keys(m).filter(k => METRICS[k]);
  $('#vMetrics').innerHTML = `<table class="mtable">${keys.map(k => {
    const M = METRICS[k], st = metricStatus(k, m[k]);
    return `<tr><td><span class="dot ${st}"></span>${esc(M.label)}</td><td class="v">${m[k].toFixed(M.dp)}${M.unit === '°' || M.unit === 's' || M.unit === ':1' ? M.unit : ''}</td>
      <td class="i">ideal ${M.ideal[0]}–${M.ideal[1]}${M.unit === '°' || M.unit === 's' ? M.unit : ''}</td></tr>`;
  }).join('')}</table>
  <p class="muted small">${rec.view === 'face-on' ? 'Face-on view: sway, turn, weight shift and tempo. Film down-the-line too to check shank causes (early extension, hands moving out).' : 'Down-the-line view: posture, distance from the ball and the shank chain. Film face-on too to check sway and turn.'} Turn values are estimated from a single camera.</p>`;
}

$('#vClose').onclick = () => { cancelAnimationFrame(V.raf); vv.pause(); vv.removeAttribute('src'); vv.load(); if (V.url) URL.revokeObjectURL(V.url); V.rec = null; $('#viewer').classList.add('hidden'); stopSpeaking(); };
$('#vPlay').onclick = () => { if (vv.paused) { vv.playbackRate = V.speed; vv.play(); $('#vPlay').textContent = 'Pause'; } else { vv.pause(); $('#vPlay').textContent = 'Play'; } };
$('#vPrev').onclick = () => seekTo(vv.currentTime - 1 / 30);
$('#vNext').onclick = () => seekTo(vv.currentTime + 1 / 30);
$('#vScrub').oninput = e => {
  const rec = V.rec; if (!rec) return;
  const end = rec.frames[rec.frames.length - 1].t + 0.2;
  seekTo((rec.start || 0) + (e.target.value / 1000) * (end - (rec.start || 0)));
};
$$('#vSpeeds .chip[data-s]').forEach(c => c.onclick = () => {
  V.speed = +c.dataset.s; try { vv.playbackRate = V.speed; } catch {}
  $$('#vSpeeds .chip[data-s]').forEach(x => x.classList.toggle('active', x === c));
});
$('#vFav').onclick = async () => { V.rec.fav = !V.rec.fav; await store.updateSwing(V.rec); $('#vFav').textContent = V.rec.fav ? '★' : '☆'; };
$('#vDelete').onclick = async () => {
  if (!confirm('Delete this swing?')) return;
  await store.deleteSwing(V.rec.id); $('#vClose').onclick(); renderLibrary(); toast('Deleted');
};
$('#vShare').onclick = () => shareSwing(V.rec);

// Composite of 4 key positions + text summary, shared to the Claude app via the share sheet.
async function shareSwing(rec) {
  busy('Preparing swing report…');
  try {
    const blob = await store.getVideo(rec.id);
    const url = URL.createObjectURL(blob); const v = makeVideo(url); await loaded(v);
    const keys = ['address', 'halfBack', 'top', 'impact', 'finish'].filter(k => rec.seg[k] != null).slice(0, 4);
    const tiles = [];
    for (const k of keys) {
      const c = await grabFrame(v, rec.seg.times[k], 480);
      const ctx = c.getContext('2d');
      if (rec.seg.address != null) drawRefs(ctx, rec.frames[rec.seg.address].lm, c.width, c.height, rec.view);
      drawSkeleton(ctx, rec.frames[rec.seg[k]].lm, c.width, c.height, { width: 3 });
      ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(0, 0, c.width, 34);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 20px sans-serif'; ctx.fillText(POSITIONS.find(p => p[0] === k)[1], 10, 24);
      tiles.push(c);
    }
    v.remove(); URL.revokeObjectURL(url);
    const tw = tiles[0].width, th = tiles[0].height;
    const out = document.createElement('canvas'); out.width = tw * Math.min(2, tiles.length); out.height = th * Math.ceil(tiles.length / 2);
    const o = out.getContext('2d'); tiles.forEach((c, i) => o.drawImage(c, (i % 2) * tw, Math.floor(i / 2) * th));
    const png = await toBlob(out, 'image/jpeg', 0.85);
    const text = swingReport(rec);
    unbusy();
    const file = new File([png], 'swing-positions.jpg', { type: 'image/jpeg' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], text, title: 'My golf swing' });
    else { await navigator.clipboard?.writeText(text).catch(() => {}); const a = document.createElement('a'); a.href = URL.createObjectURL(png); a.download = file.name; a.click(); toast('Image saved and report copied. Paste both into Claude.', 4000); }
  } catch (e) { unbusy(); if (e.name !== 'AbortError') toast('Share failed: ' + e.message); }
}
function swingReport(rec) {
  const lines = [`Golf swing analysis (${rec.view}, ${rec.hand === 'R' ? 'right' : 'left'}-handed, 20 handicap, problems: shanks, feel locked, rushing). Please act as my expert coach: review these positions (address, top, impact, finish, dashed lines = address reference) and the measurements, find the root cause and give me a step-by-step fix plan.`, '', rec.score != null ? `Score ${rec.score}/100` : 'Partial swing (start not filmed)'];
  for (const [k, v] of Object.entries(rec.metrics)) if (METRICS[k]) lines.push(`- ${METRICS[k].label}: ${v.toFixed(METRICS[k].dp)} ${METRICS[k].unit} (ideal ${METRICS[k].ideal.join('–')})`);
  lines.push('', 'Detected faults: ' + (rec.faults.map(f => `${FAULT_BY_ID[f.id].title} (severity ${f.severity})`).join('; ') || 'none'));
  if (rec.skipped && rec.skipped.length) lines.push('Not measured (not in the video): ' + rec.skipped.join('; '));
  return lines.join('\n');
}

// ---------------- voice lesson ----------------
const LS = { items: [], i: 0, auto: false, fault: null };
function openLesson(F) {
  stopSpeaking();
  LS.fault = F; LS.i = 0; LS.auto = false;
  LS.items = [
    { h: 'What is happening', t: F.why },
    ...F.steps.map((s, i) => ({ h: `Step ${i + 1} of ${F.steps.length}`, t: s })),
    { h: 'Drill', t: F.drill },
    ...(F.cue ? [{ h: 'Your one swing thought', t: `Hit five balls thinking only this: ${F.cue}` }] : []),
  ];
  $('#lTitle').textContent = F.title;
  $('#lPractice').style.display = FAULT_BY_ID[F.id] ? '' : 'none';
  $('#lesson').classList.remove('hidden');
  renderLesson(true);
}
function renderLesson(say) {
  const it = LS.items[LS.i];
  $('#lProg').innerHTML = LS.items.map((_, i) => `<i class="${i <= LS.i ? 'on' : ''}"></i>`).join('');
  $('#lHead').textContent = it.h; $('#lText').textContent = it.t;
  $('#lNext').textContent = LS.i === LS.items.length - 1 ? 'Done ✓' : 'Next ▶︎';
  if (say) speak((LS.i === 0 ? `Let's fix this: ${LS.fault.title}. ` : '') + it.t, { interrupt: true, force: true }).then(() => {
    if (LS.auto && LS.i < LS.items.length - 1 && !$('#lesson').classList.contains('hidden')) setTimeout(() => { if (LS.auto) { LS.i++; renderLesson(true); } }, 900);
    else LS.auto = false, $('#lAuto').textContent = '▶︎ Talk me through all steps';
  });
}
$('#lNext').onclick = () => { LS.auto = false; if (LS.i < LS.items.length - 1) { LS.i++; renderLesson(true); } else $('#lClose').onclick(); };
$('#lBack').onclick = () => { LS.auto = false; if (LS.i > 0) { LS.i--; renderLesson(true); } };
$('#lRepeat').onclick = () => { LS.auto = false; renderLesson(true); };
$('#lAuto').onclick = () => {
  if (LS.auto) { LS.auto = false; stopSpeaking(); $('#lAuto').textContent = '▶︎ Talk me through all steps'; return; }
  LS.auto = true; $('#lAuto').textContent = '■ Stop'; renderLesson(true);
};
$('#lClose').onclick = () => { LS.auto = false; stopSpeaking(); $('#lesson').classList.add('hidden'); };
$('#lPractice').onclick = () => {
  settings.focus = LS.fault.id; saveSettings();
  $('#lClose').onclick(); $('#vClose').onclick(); showTab('record');
  toast(`Practice focus: ${LS.fault.title}. I'll tell you when you get it right.`, 4000);
  if (!L.on) startCamera();
};

// ---------------- coach tab ----------------
async function renderCoach() {
  const all = await store.listSwings();
  const recentDay = all[0]?.day;
  let pool = all.filter(s => s.day === recentDay);
  if (pool.length < 5) pool = all.slice(0, 20);
  const pr = sessionPriority(pool);
  let html = '';
  if (settings.focus && FAULT_BY_ID[settings.focus]) {
    const F = FAULT_BY_ID[settings.focus];
    const withFocus = all.filter(s => s.focus === settings.focus).slice(0, 10);
    const fixed = withFocus.filter(s => !s.faults.some(f => f.id === settings.focus)).length;
    html += `<div class="card"><div class="kicker muted small">CURRENT PRACTICE FOCUS</div><b>${esc(F.title)}</b>
      <div class="muted small">${withFocus.length ? `Fixed in ${fixed} of your last ${withFocus.length} focus swings` : 'No focus swings recorded yet'}</div>
      <button class="btn small" id="clearFocus" style="margin-top:8px">Clear focus</button></div>`;
  }
  if (!all.length) {
    html += `<div class="card priority"><div class="kicker">Welcome</div><h3>Let's see your swing first</h3>
      <p>Record 5–10 swings from <b>face-on</b> and 5–10 from <b>down-the-line</b>. Then I'll pick the one thing that will help you most, and talk you through the fix step by step.</p>
      <button class="btn primary" id="goRecord">Start recording</button></div>`;
  } else if (!pr.length) {
    html += `<div class="card priority"><div class="kicker">Looking good</div><h3>No recurring faults in your last ${pool.length} swings</h3><p>Keep recording. Try the other camera angle to check more things.</p></div>`;
  } else {
    const F = FAULT_BY_ID[pr[0].id];
    html += `<div class="card priority"><div class="kicker">Your #1 priority</div><h3>${esc(F.title)}</h3>
      <p class="muted">Seen in ${pr[0].count} of your last ${pool.length} swings${F.shank ? ' · <span class="badge-shank">SHANK CAUSE</span>' : ''}</p>
      <p>${esc(F.why)}</p><p class="fault-cue">“${esc(F.cue)}”</p>
      <button class="btn primary wide" data-lesson="${F.id}">🎙 Talk me through the fix</button></div>`;
    if (pr.length > 1) {
      html += `<h3>Next on the list</h3>` + pr.slice(1, 5).map(p => {
        const G = FAULT_BY_ID[p.id];
        return `<div class="fault"><div class="fault-title"><span>${esc(G.title)}</span>${G.shank ? '<span class="badge-shank">SHANK</span>' : ''}</div>
        <div class="muted small">${p.count} of ${pool.length} swings</div><div class="fault-actions"><button class="btn small" data-lesson="${G.id}">🎙 Lesson</button></div></div>`;
      }).join('');
    }
  }
  const dtl = all.filter(s => s.view === 'down-the-line').length;
  if (all.length && dtl < 3) html += `<div class="card alert"><b>Shank detective needs the down-the-line angle.</b><p class="small">Shanks come from the hosel getting closer to the ball: standing too close or too far, hips moving toward the ball (early extension), or hands moving out. These show best from behind. Record a few swings with the phone behind your hands, pointing at the target.</p></div>`;
  html += `<h3>Always useful</h3>
    <div class="fault"><div class="fault-title">Grip check</div><div class="muted small">The camera can't read your fingers, so let's check it together.</div>
    <div class="fault-actions"><button class="btn small" data-lesson="grip">🎙 Grip lesson</button></div></div>`;
  $('#coachBody').innerHTML = html;
  $$('#coachBody [data-lesson]').forEach(b => b.onclick = () => openLesson(b.dataset.lesson === 'grip' ? GRIP_LESSON : FAULT_BY_ID[b.dataset.lesson]));
  $('#goRecord')?.addEventListener('click', () => showTab('record'));
  $('#clearFocus')?.addEventListener('click', () => { settings.focus = ''; saveSettings(); renderCoach(); });
}

// ---------------- progress tab ----------------
async function renderProgress() {
  const all = (await store.listSwings()).slice(0, 60).reverse();
  if (all.length < 2) { $('#progBody').innerHTML = '<div class="card muted">Record a few swings to see your trends.</div>'; $('#progStats').textContent = ''; return; }
  const days = [...new Set(all.map(s => s.day))];
  $('#progStats').textContent = `${all.length} swings · ${days.length} sessions`;
  const series = (k, view) => all.filter(s => !view || s.view === view).map(s => ({ y: s.metrics[k] }));
  const ch = (k, view, title) => lineChart({ title: title || METRICS[k].label, values: series(k, view), ideal: METRICS[k].ideal, unit: METRICS[k].unit === '°' || METRICS[k].unit === 's' || METRICS[k].unit === ':1' ? METRICS[k].unit : '', dp: METRICS[k].dp });
  const byDay = days.map(d => ({ d, avg: avgScore(all.filter(s => s.day === d)) })).filter(x => x.avg != null);
  const lastTwo = byDay.slice(-2);
  const delta = lastTwo.length === 2 ? lastTwo[1].avg - lastTwo[0].avg : 0;
  const recent = all.slice(-20);
  const freq = {};
  recent.forEach(s => s.faults.forEach(f => { freq[f.id] = (freq[f.id] || 0) + 1; }));
  const bars = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([id, n]) => ({ label: FAULT_BY_ID[id].title, value: n, text: `${n}/${recent.length}` }));
  $('#progBody').innerHTML = `
    <div class="summary-row">
      <div class="stat"><b>${byDay.length ? Math.round(byDay[byDay.length - 1].avg) : "–"}</b><span>last session avg</span></div>
      <div class="stat"><b style="color:var(--${delta >= 0 ? 'good' : 'bad'})">${byDay.length < 2 ? '–' : (delta >= 0 ? '+' : '') + delta.toFixed(0)}</b><span>vs session before</span></div>
      <div class="stat"><b>${all.length}</b><span>swings</span></div></div>
    ${lineChart({ title: 'Swing score', values: all.filter(s => s.score != null).map(s => ({ y: s.score })), ideal: [80, 100], dp: 0 })}
    ${ch('tempo')}${ch('backswingTime')}${ch('backswingLength')}
    <h3>Face-on</h3>${ch('hipSwayTop', 'face-on')}${ch('headSwayTop', 'face-on')}${ch('shoulderTurn', 'face-on')}${ch('hipShiftImpact', 'face-on')}
    <h3>Down-the-line (shank checks)</h3>${ch('hipsTowardBall', 'down-the-line')}${ch('handsOutImpact', 'down-the-line')}${ch('postureLoss', 'down-the-line')}${ch('handsReach', 'down-the-line')}
    <h3>Most common faults (last ${recent.length} swings)</h3>${barList(bars)}`;
}

// ---------------- settings ----------------
function openSettings() {
  $('#setHand').value = settings.hand; $('#setVoiceOn').value = settings.voiceOn ? '1' : '0'; $('#setCue').value = settings.cue;
  $('#setRate').value = settings.rate; $('#setCamera').value = settings.camera; $('#setFps').value = String(settings.fps);
  $('#setQuality').value = settings.quality; $('#setModel').value = settings.model;
  const vs = voices();
  $('#setVoice').innerHTML = `<option value="">Automatic</option>` + vs.map(v => `<option ${v.name === settings.voiceName ? 'selected' : ''}>${esc(v.name)}</option>`).join('');
  store.storageInfo().then(i => { $('#storageInfo').textContent = `Storage used: ${fmtBytes(i.used)}${i.quota ? ' of ' + fmtBytes(i.quota) : ''}`; });
  $('#settings').classList.remove('hidden');
}
$('#btnSettings').onclick = openSettings;
$('#sClose').onclick = () => $('#settings').classList.add('hidden');
const bind = (sel, key, conv = x => x) => $(sel).onchange = e => { settings[key] = conv(e.target.value); saveSettings(); };
bind('#setHand', 'hand'); bind('#setVoiceOn', 'voiceOn', v => v === '1'); bind('#setCue', 'cue'); bind('#setVoice', 'voiceName');
bind('#setRate', 'rate', Number); bind('#setCamera', 'camera'); bind('#setFps', 'fps', Number); bind('#setQuality', 'quality'); bind('#setModel', 'model');
$('#setVoice').addEventListener('change', () => { unlockVoice(); speak('This is how I sound.', { interrupt: true }); });
$('#btnExport').onclick = async () => {
  const all = await store.listSwings();
  const data = all.map(({ frames, ...r }) => r);
  const blob = new Blob([JSON.stringify({ exported: new Date().toISOString(), swings: data }, null, 1)], { type: 'application/json' });
  const file = new File([blob], `golf-swings-${dayKey()}.json`, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file] }).catch(() => {});
  else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); }
};
$('#btnClear').onclick = async () => {
  if (!confirm('Delete ALL swings and videos? This cannot be undone.')) return;
  await store.clearAll(); thumbUrls.clear(); toast('All swings deleted'); openSettings();
};

// ---------------- boot ----------------
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => {};
document.addEventListener('visibilitychange', () => { if (document.hidden && L.on) stopCamera(); });
window.__gsc = { store, buildSwing, openViewer, renderLibrary, showTab, setPose: p => { pose = p; poseModel = settings.model; }, diag: () => lastScans.map(x => ({ name: x.name, n: x.frames.length, ts: x.ts, info: x.info, pose: x.pose })) }; // test/debug hook
