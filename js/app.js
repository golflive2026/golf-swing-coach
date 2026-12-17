import { findSwings, analyze, METRICS, metricStatus, POSITIONS } from './engine.js';
import { lessonsFor, LESSONS } from './lessons.js';
import { detectFaults, SHOTS, shotFromSwing, clubGroup, swingScore, sessionPriority, FAULT_BY_ID } from './faults.js';
import { faultText, say, swingCue, narrate, coachSummary, fmtMetric, fmtIdeal, metricName, metricWhat, POS_NAMES, FAULT_LINK, coachReport, medianMetrics, personalInsights } from './coachtext.js';
import { AutoCapture } from './live.js';
import { ClipRecorder, BITRATES, pickMime } from './recorder.js';
import * as store from './store.js';
import { drawSkeleton, drawRefs, drawShaft, FAULT_PARTS, nearestFrame } from './draw.js';
import { trackShaft, bodyEdges, clubMetrics } from './club.js';
import { speak, stopSpeaking, unlockVoice, configureVoice, voices, hasVoice, rankedVoices, voiceStatus } from './voice.js';
import { lineChart, barList } from './charts.js';
import { makeVideo, loaded, grabFrame, toBlob, scanVideo, cutClip, pickTimeScale, estimateTs } from './media.js';
import { initPutting, PUTT_APP_VERSION } from './putt-app.js';
import { FrameCapture, frameCaptureSupported } from './framecap.js';
import { CLUBS, TYPICAL_CARRY, RESULTS, RESULT_TEXT, clubName, toggleResult, shankRisk as shankRiskBase, shankRiskText, missPatterns, resultStats, fitShankModel } from './shotlog.js';
import { renderShareVideo, drawBar } from './sharevideo.js';
import { findStartBall, trackLaunch, flightLabel, grayFrames } from './ballflight.js';
import { parseReview, noteCard, noteSpeech, noteLines, sessionCard, sessionSpeech } from './claudenotes.js';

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
  early_extension: 'impact', decel: 'impact', short_rush: 'top', hands_away: 'halfDown', over_the_top: 'halfDown', hands_out: 'impact', head_toward_ball: 'impact', stand_up: 'impact', head_dip: 'impact', head_lift: 'impact',
  hanging_back: 'impact', lunging: 'impact', steep_shaft: 'halfDown', heel_strike: 'impact', toe_strike: 'impact', face_closed: 'impact', face_open: 'impact', path_out_in: 'impact', little_hinge: 'armParallel', cast: 'halfDown', flip: 'impact', poor_finish: 'finish', rushed_transition: 'top', stop_start: 'top', rushed_backswing: 'halfBack',
  too_close: 'address', too_far: 'address', locked_knees: 'address', too_upright: 'address', too_bent: 'address', stance_narrow: 'address', stance_wide: 'address',
};

// ---------------- settings ----------------
const APP_VERSION = '2.14';
let putting = null; // 🎯 Putting tab (js/putt-app.js), set up at boot
// every error goes into the report for Claude
const appErrors = [];
const keepErr = (kind, msg) => { appErrors.push({ t: new Date().toISOString(), kind, msg: String(msg).slice(0, 300) }); while (appErrors.length > 50) appErrors.shift(); };
window.addEventListener('error', e => keepErr('error', `${e.message} @ ${(e.filename || '').split('/').pop()}:${e.lineno}`));
window.addEventListener('unhandledrejection', e => keepErr('promise', e.reason && (e.reason.stack || e.reason.message) || e.reason));
const _warn = console.warn.bind(console); console.warn = (...a) => { keepErr('warn', a.map(x => (x && x.message) || x).join(' ')); _warn(...a); };
const DEFAULTS = { lang: 'en', heightCm: 178, hand: 'R', voiceOn: true, cue: 'short', voiceName: '', rate: 0.95, camera: 'environment', fps: 60, quality: 'med', model: 'lite', focus: '' };
let settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem('gsc-settings') || '{}') };
const saveSettings = () => { localStorage.setItem('gsc-settings', JSON.stringify(settings)); if (typeof saveProfiles === 'function' && profiles) saveProfiles(); configureVoice({ on: settings.voiceOn, rate: settings.rate, voiceName: settings.voiceName, lang: settings.lang }); };
const LG = () => settings.lang || 'en';

// ---------------- golfer profiles ----------------
// Each golfer has own swings (rec.profileId) and own hand / height / practice focus.
const PERSONAL = ['hand', 'heightCm', 'focus'];
let profiles = JSON.parse(localStorage.getItem('gsc-profiles') || 'null');
if (!profiles || !profiles.length) profiles = [{ id: 'p0', name: settings.lang === 'bg' ? 'Аз' : 'Me', hand: settings.hand, heightCm: settings.heightCm, focus: settings.focus || '' }];
let activeId = localStorage.getItem('gsc-active') || profiles[0].id;
if (!profiles.some(p => p.id === activeId)) activeId = profiles[0].id;
const me = () => profiles.find(p => p.id === activeId);
for (const k of PERSONAL) if (me()[k] !== undefined) settings[k] = me()[k];
function saveProfiles() {
  const p = me(); for (const k of PERSONAL) p[k] = settings[k];
  localStorage.setItem('gsc-profiles', JSON.stringify(profiles)); localStorage.setItem('gsc-active', activeId);
}
const mine = s => (s.profileId || 'p0') === activeId;
// personal shank model (learned from the golfer's own tagged shots), one per profile
const modelKey = () => `gsc-shank-model-${activeId}`;
let shankModel = (() => { try { return JSON.parse(localStorage.getItem(modelKey())) || null; } catch { return null; } })();
// camera spot of a swing: how far off the ideal line, and how big the golfer is in the picture (camera distance)
function camSig(r) {
  const a = r?.frames?.[r.seg?.address]?.lm; if (!a) return null;
  return { off: r.camera?.offDeg ?? null, size: Math.max(a[82], a[85]) - a[1] };
}
const sameCamera = (sig, M) => !M?.cam || !sig || ((sig.off == null || M.cam.off == null || Math.abs(sig.off - M.cam.off) <= 6) && sig.size / M.cam.size > 0.8 && sig.size / M.cam.size < 1.25);
const shankRisk = (view, m, rec) => {
  // measured by the launch monitor: the strike on the face is the real shank risk
  const h = rec?.launch?.heel;
  if (Number.isFinite(h)) { const score = Math.round(100 * Math.max(0, Math.min(1, (h - 5) / 25))); return { score, level: score >= 60 ? 'high' : score >= 40 ? 'medium' : 'low', parts: [], measured: true, heel: h }; }
  const useModel = shankModel?.ok && sameCamera(camSig(rec), shankModel);
  return shankRiskBase(view, { ...m, ...(rec?.clubM || {}) }, useModel ? shankModel : null);
};
let refitT = 0;
// learn again from all tagged shots, then judge every swing again with what was learned
async function refitShanks({ quiet = false } = {}) {
  const all = (await mySwings()).filter(r => r.kind !== 'putt');
  const before = JSON.stringify(shankModel?.parts || null);
  shankModel = fitShankModel(all);
  if (shankModel.ok) { // where the camera stood for the swings it learned from
    const sigs = all.filter(r => r.view === 'down-the-line' && r.result && r.result.length).map(camSig).filter(Boolean);
    const md = a => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); return v.length ? v[v.length >> 1] : null; };
    shankModel.cam = sigs.length ? { off: md(sigs.map(x => x.off)), size: md(sigs.map(x => x.size)) } : null;
  }
  try { localStorage.setItem(modelKey(), JSON.stringify(shankModel)); } catch {}
  let n = 0;
  for (const r of all) {
    const risk = shankRisk(r.view, r.metrics, r);
    const score = r.partial && r.partial.address === true ? null : swingScore(r.faults, risk, r.launch);
    if (JSON.stringify(risk) !== JSON.stringify(r.shankRisk) || score !== r.score) { r.shankRisk = risk; r.score = score; await store.updateSwing(r); n++; }
  }
  if (!quiet && shankModel.ok && JSON.stringify(shankModel.parts) !== before) {
    const bg = LG() === 'bg', c = shankModel.check;
    toast(bg ? `Научих от вашите удари (${shankModel.shanks} шанка). Преоцених ${n} замаха.` : `Learned from your shots (${shankModel.shanks} shanks). Re-judged ${n} swings.`, 3500);
  }
  return n;
}
const refitSoon = () => { clearTimeout(refitT); refitT = setTimeout(() => refitShanks().then(() => { renderLibrary(); if (V.rec) renderViewerInfo(); }).catch(() => {}), 1200); };
async function mySwings() { return (await store.listSwings()).filter(s => s.kind !== 'putt' && mine(s)); }
const FT = id => ({ ...(FAULT_BY_ID[id] || {}), ...faultText(id, LG()), id });
const U = () => ({ lang: LG(), heightCm: +settings.heightCm || 178 });
const UI = {
  en: { tRecord: 'Record', tLibrary: 'Library', tProgress: 'Progress', tCoach: 'Coach', tPutt: 'Putting', hLibrary: 'Swing library', hProgress: 'Progress', hCoach: 'Your coach',
    import: 'Import video', howFilm: 'How to film (1–3 angles)', whatFix: 'What to fix', measure: 'Measurements', share: 'Send to Claude for a deep review', del: 'Delete swing',
    diag: '📤 Problem or missed swing? Send a report to Claude', back: '◀︎ Back', repeat: '↻ Repeat', practice: 'Practice now: record with this focus',
    sendAll: '📤 Send all swings to Claude (again)', start: 'Start camera', stop: 'Stop camera', play: 'Play', pause: 'Pause', next: 'Next ▶︎', done: 'Done ✓', auto: '▶︎ Talk me through all steps', stopV: '■ Stop' },
  bg: { tRecord: 'Запис', tLibrary: 'Библиотека', tProgress: 'Напредък', tCoach: 'Треньор', tPutt: 'Пат', hLibrary: 'Библиотека с замахи', hProgress: 'Напредък', hCoach: 'Вашият треньор',
    import: 'Внеси видео', howFilm: 'Как да снимате (1–3 ъгъла)', whatFix: 'Какво да поправите', measure: 'Измервания', share: 'Изпрати на Claude за подробен анализ', del: 'Изтрий замаха',
    diag: '📤 Проблем или пропуснат замах? Изпрати доклад на Claude', back: '◀︎ Назад', repeat: '↻ Повтори', practice: 'Тренирай сега с тази цел',
    sendAll: '📤 Изпрати всички замахи на Claude (отново)', start: 'Пусни камерата', stop: 'Спри камерата', play: 'Пусни', pause: 'Пауза', next: 'Напред ▶︎', done: 'Готово ✓', auto: '▶︎ Преведи ме през всички стъпки', stopV: '■ Спри' },
};
const ui = k => (UI[LG()] || UI.en)[k] ?? UI.en[k];
// How the coaches film (Golf Digest, GOLF.com Top-100, Titleist, GolfWRX): camera at HAND height,
// straight down the HAND line (not the ball line: that hides an over-the-top move), level, ~3 m away.
const FILM = {
  en: `<ol>
    <li><b>Down-the-line (the coaches' main view)</b>: phone on a tripod at the height of your <b>hands</b> at address, level, about 3 m behind you, pointing <b>along the line of your hands</b> to the target, parallel to your toes. Not on the ball line and not up at chest height: those angles hide an over-the-top move and the hand path. Shows: posture, <b>hand path</b> (do the hands pass the right front pocket?), early extension, shanks, ball start.</li>
    <li><b>Face-on</b>: phone at hand height, about 3 m in front of you, square to the target line, centred on the <b>middle of your stance</b> (lay a stick from the middle of your stance to the phone). Shows: sway, slide, head, turn, weight shift, ball position.</li>
    <li>Head, feet <i>and</i> the whole club must be in the picture, also at the top. Good light, no back light.</li>
    <li>Just hit balls. Recording starts when you settle at address and stops after your finish.</li>
    <li>For real slow motion: iPhone <b>Slo-Mo</b> (120 or 240 fps), then <b>Import video</b>.</li>
    <li>Tag every shot (Good / Shank / Right…). Then the app learns which moves make your misses.</li>
  </ol>`,
  bg: `<ol>
    <li><b>Отзад по линията (главният изглед на треньорите)</b>: телефонът на статив на височината на <b>ръцете</b> в стойката, хоризонтално, на около 3 м зад вас, насочен <b>по линията на ръцете</b> към целта, успоредно на пръстите на краката. Не по линията на топката и не високо на гърдите: така се скрива движението отгоре-навън и пътят на ръцете. Показва: стойката, <b>пътя на ръцете</b> (минават ли покрай десния преден джоб?), ранното изправяне, шанка, тръгването на топката.</li>
    <li><b>Отпред</b>: телефонът на височината на ръцете, на около 3 м пред вас, под прав ъгъл на линията на целта, точно срещу <b>средата на стойката</b> (сложете пръчка от средата на стойката към телефона). Показва: плъзгане назад и напред, главата, завъртането, преноса на тежестта, мястото на топката.</li>
    <li>Главата, краката <i>и</i> целият стик трябва да се виждат, и горе. Добра светлина, без светлина в гръб.</li>
    <li>Просто удряйте. Записът започва, когато застанете в стойка, и спира след финала.</li>
    <li>За истинско забавяне: iPhone <b>Slo-Mo</b> (120 или 240 кадъра), после <b>Внеси видео</b>.</li>
    <li>Отбелязвайте всеки удар (Добър / Шанк / Надясно…). Тогава приложението учи кои движения дават вашите грешки.</li>
  </ol>`,
};
function applyUI() { const fg = document.getElementById('filmGuide'); if (fg) fg.innerHTML = FILM[LG()] || FILM.en; if (putting) putting.applyText(); renderClubChips(); const av = document.getElementById('appVer'); if (av) av.textContent = 'v' + APP_VERSION; $$('[data-t]').forEach(el => { el.textContent = ui(el.dataset.t); }); $('#btnCam').textContent = L && L.on ? ui('stop') : ui('start'); $('#lAuto').textContent = ui('auto'); $('#libDeep').textContent = LG() === 'bg' ? '🔬 Задълбочен анализ: данни + снимки до Claude' : '🔬 Deep review: data + pictures to Claude'; $('#libClaudeT').textContent = LG() === 'bg' ? '📥 Добави анализа на Claude (файл от Claude)' : '📥 Add Claude’s analysis (file from Claude)'; document.documentElement.lang = LG(); }
const posName = k => (POS_NAMES[LG()] || POS_NAMES.en)[k] || k;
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
  if (name === 'putt') putting.onShow();
  else if (putting && putting.isOn()) putting.stop();
  window.scrollTo(0, 0);
}
$$('.tabbar button').forEach(b => b.onclick = () => showTab(b.dataset.tab));

// ---------------- pose model ----------------
let pose = null, poseModel = null, posePromise = null;
let worldOf = new WeakMap(); // 2D point array -> 3D points (set when the tracker loads)
async function getPose() {
  if (pose && poseModel === settings.model) return pose;
  if (posePromise) return posePromise;
  busy('Loading body-tracking AI… (first time can take ~20 s)');
  const mod = await import('./pose.js'), { createPose } = mod; worldOf = mod.worldOf;
  posePromise = createPose(settings.model).then(p => {
    if (pose) pose.close();
    pose = p; poseModel = settings.model; return p;
  }).finally(() => { posePromise = null; unbusy(); });
  return posePromise;
}

// ---------------- live capture ----------------
const cam = $('#cam'), camCanvas = $('#camOverlay'), camCtx = camCanvas.getContext('2d');
const L = { on: false, stream: null, rec: null, cap: null, recStart: 0, ar: 9 / 16, count: 0, queue: Promise.resolve(),
  frameIssueSince: null, frameTipSpoken: 0, wake: null, sessionSwings: [], diag: [], events: [], fpsT: [], starting: false, lastProc: 0 };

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
  unlockVoice(); putting?.stop();
  if (!navigator.mediaDevices?.getUserMedia) { toast('Camera not available. Open the app over https in Safari or Chrome.'); return; }
  if (pickMime() === null) { toast('This browser cannot record video. Update iOS / use Safari or Chrome.'); return; }
  try { L.stream = await openStream(); } catch (e) { toast('Camera permission needed: ' + e.message, 4000); return; }
  cam.srcObject = L.stream;
  cam.style.transform = camCanvas.style.transform = settings.camera === 'user' ? 'scaleX(-1)' : '';
  await cam.play().catch(() => {});
  if (!cam.videoWidth) await new Promise(r => cam.addEventListener('loadedmetadata', r, { once: true }));
  try { await getPose(); } catch (e) { toast('Could not load the AI model. Check your connection. ' + e.message, 5000); stopCamera(true); return; }
  L.ar = cam.videoWidth / cam.videoHeight;
  $('#stage').style.aspectRatio = `${cam.videoWidth} / ${cam.videoHeight}`; $('#stage').style.setProperty('--ar', cam.videoWidth / cam.videoHeight);
  camCanvas.width = cam.videoWidth; camCanvas.height = cam.videoHeight;
  L.events = [];
  L.rec = new ClipRecorder(L.stream, { bitrate: BITRATES[settings.quality] });
  // clips from the camera frames + WebCodecs when the phone can (iPhone MediaRecorder is unreliable)
  L.fc = null;
  try { if (await frameCaptureSupported()) L.fc = new FrameCapture(cam, { fps: 30, bitrate: Math.min(1_200_000, BITRATES[settings.quality]) }); } catch (e) { logEv('framecap-error', { err: String(e.message || e) }); }
  logEv('recorder', { kind: L.fc ? 'frames+webcodecs' : 'mediarecorder', mime: L.fc ? 'video/mp4' : L.rec.mime });
  const startClip = t => { if (L.fc) return; enqueue(() => L.rec.start().then(p => { L.recStart = p / 1000; })); L.recStart = t; };
  L.cap = new AutoCapture({
    ar: L.ar,
    onArm: t => { startClip(t); $('#recDot').classList.remove('hidden'); logEv('arm'); },
    onRearm: t => { startClip(t); logEv('rearm'); },
    onCancel: () => { if (!L.fc) enqueue(async () => L.rec.discard()); $('#recDot').classList.add('hidden'); logEv('cancel'); },
    onComplete: (t, frames, sw) => {
      $('#recDot').classList.add('hidden');
      logEv('swing', { n: frames.length });
      const thumb = snapCamera(); // the finish position, in case the video is lost
      // the simulator shows this shot's numbers only after the ball lands: take a sharp picture then
      const resultPic = new Promise(res => setTimeout(() => res(L.on ? snapCamera(1280, 0.85) : null), (settings.resultDelay ?? 8) * 1000));
      if (L.fc) { // cut just the swing out of the frame buffer
        const T = sw && sw.times || {};
        const tA = T.address ?? T.takeaway ?? T.top ?? frames[0].t, tE = T.finish ?? frames[frames.length - 1].t;
        const c0 = Math.max(frames[0].t, tA - 1.0), c1 = Math.min(t, tE + 1.0);
        const fc = L.fc, taken = fc.take(c0, c1);
        // thumbnail: the camera frame at the top of the backswing
        const topT = T.top ?? T.impact ?? c0;
        const near = taken.reduce((a, f) => (!a || Math.abs(f.t - topT) < Math.abs(a.t - topT) ? f : a), null);
        enqueue(async () => {
          let blob = null, start = c0;
          try { const c = await fc.clip(c0, c1, taken); blob = c.blob; start = c.start; logEv('clip', { size: blob.size, frames: c.frames, enc: 'webcodecs', dropped: fc.dropped }); }
          catch (e) { logEv('clip-error', { err: String(e.message || e) }); }
          const rel = frames.filter(f => f.t >= c0 - 0.05 && f.t <= c1 + 0.05).map(f => ({ t: +(f.t - start).toFixed(4), lm: f.lm }));
          await processLiveClip(blob, rel, near && near.blob ? Promise.resolve(near.blob) : thumb, { trusted: !!blob, resultPic });
        });
        return;
      }
      const r0 = L.recStart; // read now: the next recording may start before this one is processed
      enqueue(async () => {
        const blob = await L.rec.stop();
        logEv('clip', { size: blob ? blob.size : 0, type: blob ? blob.type : '', err: L.rec.error || '' });
        const rel = frames.map(f => ({ t: +(f.t - r0).toFixed(4), lm: f.lm }));
        await processLiveClip(blob, rel, thumb, { resultPic });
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
  L.on = true; L.count = 0; L.sessionSwings = []; L.lastBodyT = null; $('#liveReport').innerHTML = '';
  $('#stageEmpty').classList.add('hidden'); $('#swingCounter').classList.remove('hidden'); $('#swingCounter').textContent = '0';
  $('#btnCam').textContent = ui('stop'); $('#btnCam').classList.remove('primary');
  setPill('Step into frame: head to feet');
  try { L.wake = await navigator.wakeLock?.request('screen'); } catch {}
  if (!L.spokeIntro) {
    L.spokeIntro = true;
    const focus = settings.focus && FAULT_BY_ID[settings.focus];
    speak(focus ? say(LG(), 'practice', FT(settings.focus).cue) : say(LG(), 'cameraReady'));
  }
  loop();
}

function enqueue(fn) { L.queue = L.queue.then(fn).catch(e => console.warn(e)); return L.queue; }

function stopCamera(silent = false) {
  L.on = false;
  if (L.rec) L.rec.discard();
  if (L.fc) { L.fc.clear(); L.fc = null; }
  L.stream?.getTracks().forEach(t => t.stop());
  L.stream = null; cam.srcObject = null;
  camCtx.clearRect(0, 0, camCanvas.width, camCanvas.height);
  try { L.wake?.release(); } catch {}
  $('#stageEmpty').classList.remove('hidden'); $('#recDot').classList.add('hidden'); $('#trackInfo').textContent = '';
  $('#btnCam').textContent = ui('start'); $('#btnCam').classList.add('primary');
  setPill('Camera off');
  if (!silent && L.sessionSwings.length >= 3) speakSessionSummary(L.sessionSwings);
  if (L.count === 0 && (L.diag.length || L.events.length)) {
    const bg = LG() === 'bg';
    $('#liveReport').innerHTML = `<div class="card"><b>${bg ? 'Няма записан замах в тази сесия.' : 'No swing was saved in this session.'}</b>
      <p class="small">${bg ? 'Изпратете доклада на Claude: в него е всичко, което камерата видя, за да оправя грешката.' : 'Send the report to Claude: it holds what the camera saw, so the problem can be fixed.'}</p>
      <button class="btn primary wide" id="btnDiag3">📤 ${bg ? 'Изпрати доклад на Claude' : 'Send report to Claude'}</button></div>`;
    $('#btnDiag3').onclick = () => exportDiagnostics();
  }
}

// the app goes to the background (another app, screen locked): stop the camera, it only uses battery
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (L.on) stopCamera(true); putting?.stop?.(); } });

$('#btnFlip').onclick = async () => {
  settings.camera = settings.camera === 'user' ? 'environment' : 'user'; saveSettings();
  toast(settings.camera === 'user' ? 'Front camera' : 'Back camera');
  if (L.on) { stopCamera(true); await startCamera(); }
};

function loop() {
  if (!L.on) return;
  // the screen can refresh faster than the camera (120 Hz): track at most ~75 frames a second.
  // (Not by the frame's media time: on iPhone a live camera keeps the same media time.)
  const now = performance.now();
  if (now - L.lastProc < 1000 / 75) { if (cam.requestVideoFrameCallback) cam.requestVideoFrameCallback(loop); else requestAnimationFrame(loop); return; }
  // battery saver: nobody in the picture for 4 s -> look only 4 times a second, keep no video frames.
  // The first frame that shows a body brings back the full rate (you need ~1 s still at address anyway).
  L.lastBodyT ??= now;
  const idle = now - L.lastBodyT > 4000 && L.cap.state !== 'rec';
  if (idle && now - L.lastProc < 250) { if (cam.requestVideoFrameCallback) cam.requestVideoFrameCallback(loop); else requestAnimationFrame(loop); return; }
  if (idle && now - L.lastBodyT > 180000) { // 3 minutes with nobody: stop the camera
    stopCamera(true); setPill(LG() === 'bg' ? 'Камерата спря: 3 мин без никого (пести батерията)' : 'Camera paused: 3 min with nobody (saves battery)', 'warn');
    toast(LG() === 'bg' ? 'Камерата спря, за да пести батерията. Натиснете „Пусни камерата“.' : 'Camera paused to save battery. Tap Start camera.', 5000);
    return;
  }
  L.lastProc = now;
  let lm = null;
  if (cam.readyState >= 2) lm = pose.detect(cam, now);
  if (lm) L.lastBodyT = now;
  const t = now / 1000;
  // tracking rate shown on screen (helps when the phone is too slow)
  L.fpsT.push(now); while (L.fpsT.length && now - L.fpsT[0] > 1000) L.fpsT.shift();
  camCtx.clearRect(0, 0, camCanvas.width, camCanvas.height);
  if (lm) {
    const recording = L.cap.state === 'rec';
    drawSkeleton(camCtx, lm, camCanvas.width, camCanvas.height, { color: recording ? '#3DDC84' : '#FFFFFF', width: Math.max(3, camCanvas.width / 220) });
    const feet = Math.min(lm[27 * 3 + 2], lm[28 * 3 + 2]) > 0.25, head = lm[2] > 0.3;
    framingCheck(feet && head, say(LG(), feet ? 'head' : 'feet'));
  } else framingCheck(false, say(LG(), 'nobody'));
  L.cap.push(t, lm);
  if (L.fc && !idle) L.fc.push(t);
  L.diag.push({ t, lm }); while (L.diag.length && t - L.diag[0].t > 60) L.diag.shift();
  $('#trackInfo').textContent = idle ? (LG() === 'bg' ? '💤 пести батерията · влезте в кадъра' : '💤 battery saver · step into the picture') : `AI ${L.fpsT.length} fps${L.fpsT.length < 12 ? ' · slow: try Fast model' : ''}`;
  if (cam.requestVideoFrameCallback) cam.requestVideoFrameCallback(loop); else requestAnimationFrame(loop);
}

function framingCheck(ok, msg) {
  if (ok || L.cap.state === 'rec') { L.frameIssueSince = null; return; }
  const t = performance.now();
  if (L.frameIssueSince == null) L.frameIssueSince = t;
  if (t - L.frameIssueSince > 2500) {
    setPill(msg, 'warn');
    if (t - L.frameTipSpoken > 20000) { L.frameTipSpoken = t; speak(msg); }
  }
}

// what happened in live capture (sent with "Send tracking data to Claude")
function logEv(ev, info = {}) { L.events.push({ t: +(performance.now() / 1000).toFixed(2), ev, ...info }); while (L.events.length > 200) L.events.shift(); }
function snapCamera(maxW = 300, q) {
  try {
    const sc = Math.min(1, maxW / cam.videoWidth), c = document.createElement('canvas');
    c.width = Math.round(cam.videoWidth * sc); c.height = Math.round(cam.videoHeight * sc);
    c.getContext('2d').drawImage(cam, 0, 0, c.width, c.height);
    return toBlob(c, 'image/jpeg', q ?? 0.72);
  } catch { return Promise.resolve(null); }
}
// Is the recorded clip playable and long enough to hold the swing? (iPhone Safari can cut MP4s short)
async function clipOk(blob, needEnd) {
  if (!blob || blob.size < 2000) return false;
  const url = URL.createObjectURL(blob), v = makeVideo(url);
  try {
    await loaded(v);
    if (!(v.videoWidth > 0) || v.readyState < 1) return false;
    return !Number.isFinite(v.duration) || v.duration >= needEnd - 0.3;
  } catch { return false; } finally { v.remove(); URL.revokeObjectURL(url); }
}
async function blankVideo(ar) {
  const r = await fetch(ar < 1 ? 'assets/blank-portrait.mp4' : 'assets/blank-landscape.mp4');
  return r.blob();
}
async function processLiveClip(blob, frames, thumbP, { trusted = false, resultPic = null } = {}) {
  const bg = LG() === 'bg';
  let noVideo = false;
  try {
    const end = frames.length ? frames[frames.length - 1].t - 0.6 : 0;
    if (!trusted && !(await clipOk(blob, end))) { noVideo = true; logEv('clip-bad', { size: blob ? blob.size : 0 }); blob = await blankVideo(L.ar); }
  } catch (e) { logEv('clip-check-error', { err: String(e.message || e) }); }
  let rec = null;
  try { rec = await buildSwing({ blob, frames, ar: L.ar, ts: 1, source: 'live', noVideo, thumb: noVideo || trusted ? await thumbP : null, skipThumb: trusted }); }
  catch (e) { logEv('save-error', { err: String(e.message || e) }); setPill(bg ? 'Замахът не се записа: грешка' : 'Swing not saved: error', 'warn'); return; }
  logEv(rec ? 'saved' : 'not-a-swing', { noVideo });
  if (!rec) { setPill(bg ? 'Не е пълен замах · не е записан' : 'Not a full swing · not saved'); return; }
  if (noVideo) toast(bg ? 'iPhone не запази видеото: замахът е записан само със скелета' : 'iPhone did not save the video: swing saved with the skeleton only', 4000);
  L.count++; L.sessionSwings.push(rec);
  $('#swingCounter').textContent = L.count;
  if (resultPic) resultPic.then(async b => { if (!b) return; const r = await store.getSwing(rec.id); if (!r) return; r.resultPic = b; await store.updateSwing(r); logEv('result-pic', { size: b.size }); }).catch(() => {});
  setPill(`Swing ${L.count} saved${rec.score != null ? ' · score ' + rec.score : ' · partial'}`, 'armed');
  renderLastSwing(rec);
  if (settings.cue !== 'off') {
    await speak(swingCue(rec, L.count, { lang: LG(), level: settings.cue, focus: settings.focus }));
    if (L.sessionSwings.length % 6 === 0) speakSessionSummary(L.sessionSwings.slice(-6), true);
  }
}

function speakSessionSummary(swings, short = false) {
  const pr = sessionPriority(swings);
  if (!pr.length) return speak(say(LG(), 'noPattern', swings.length));
  const f = FT(pr[0].id);
  speak(`${say(LG(), short ? 'quickCheck' : 'sessionSummary')} ${say(LG(), 'summary', pr[0].count, swings.length, f.title, short ? f.cue : say(LG(), 'summaryEnd'))}`);
}

$('#btnCam').onclick = () => (L.on ? stopCamera() : startCamera());
$('#btnDiag').onclick = () => exportDiagnostics();
$('#btnDiagS').onclick = () => exportDiagnostics();

// ---------------- build + save a swing ----------------
async function buildSwing({ blob, frames, ar, ts, source, fileName = '', fileDate = null, noVideo = false, thumb: thumbIn = null, skipThumb = false }) {
  const swings = findSwings(frames, ar, { ts });
  if (!swings.length) return null;
  const seg = swings[0];
  const iStart = seg.address ?? seg.firstFrame ?? seg.top, iEnd = seg.finish ?? seg.lastFrame ?? seg.impactLow;
  const t0 = frames[iStart].t - 0.6 * ts, t1 = frames[iEnd].t + 0.7 * ts;
  const first = frames.findIndex(f => f.t >= t0);
  // keep the 3D points of each frame (camera-free measures)
  const kept = frames.filter(f => f.t >= t0 && f.t <= t1).map(f => f.w || !f.lm || !worldOf.has(f.lm) ? f : { ...f, w: worldOf.get(f.lm) });
  const seg2 = { ...seg };
  for (const k of [...POSITIONS.map(p => p[0]), 'impactLow', 'firstFrame', 'lastFrame']) if (seg[k] != null) seg2[k] = seg[k] - first;
  const { view, camera, metrics, partial, skipped } = analyze(kept, ar, seg2, { hand: settings.hand });
  const shot = shotOf(metrics);
  const faults = detectFaults(view, metrics, { shot, club: settings.club, camera });
  // no overall score when the start of the swing is missing (too many checks can't be made)
  const score = partial.address === true ? null : swingScore(faults, shankRisk(view, metrics));
  let thumb = thumbIn;
  if (!noVideo && !skipThumb) try {
    const url = URL.createObjectURL(blob); const v = makeVideo(url);
    await loaded(v); thumb = await toBlob(await grabFrame(v, seg.times.top, 300));
    v.remove(); URL.revokeObjectURL(url);
  } catch (e) { console.warn('thumb', e); }
  const rec = {
    id: uid(), createdAt: Date.now(), day: dayKey(), source, ar, ts, hand: settings.hand, view, camera, profileId: activeId,
    frames: kept, seg: seg2, metrics, faults, score, mime: blob.type, size: blob.size, start: Math.max(0, t0), fav: false,
    partial: (partial.address || partial.finish) ? partial : null, skipped, fileName, fileDate,
    focus: settings.focus || '', noVideo: noVideo || undefined,
    club: settings.club || null, shot, shotPick: settings.shot || 'auto', result: [], shankRisk: shankRisk(view, metrics),
  };
  await store.saveSwing(rec, blob, thumb);
  return rec;
}

// ---- clubs and shot results (the camera cannot see the ball: the golfer taps what happened) ----
settings.club ||= '7i';
const SHOT_TEXT = { en: { auto: 'Auto', full: 'Full', pitch: 'Pitch', chip: 'Chip', bunker: 'Bunker' }, bg: { auto: 'Авто', full: 'Пълен', pitch: 'Пич', chip: 'Чип', bunker: 'Бункер' } };
const shotName = k => (SHOT_TEXT[LG()] || SHOT_TEXT.en)[k] || k;
// the shot type of a swing: what you picked, or (Auto) from how high your hands went
const shotOf = (metrics, pick = settings.shot || 'auto') => pick === 'auto' ? shotFromSwing(metrics) : pick;
const faultsFor = (view, metrics, rec) => detectFaults(view, { ...metrics, ...(rec?.clubM || {}) }, { launch: rec?.launch || null, camera: rec?.camera || null, shot: rec ? rec.shot || 'full' : shotOf(metrics), club: rec ? rec.club : settings.club });
function renderClubChips() {
  $('#clubL').textContent = LG() === 'bg' ? 'Стик' : 'Club';
  $('#clubChips').innerHTML = CLUBS.map(c => `<button class="chip ${settings.club === c ? 'active' : ''}" data-c="${c}">${c}</button>`).join('');
  $$('#clubChips .chip').forEach(b => b.onclick = () => { settings.club = b.dataset.c; saveSettings(); renderClubChips(); });
  $('#shotL').textContent = LG() === 'bg' ? 'Удар' : 'Shot';
  const sp = settings.shot || 'auto';
  $('#shotChips').innerHTML = SHOTS.map(k => `<button class="chip ${sp === k ? 'active' : ''}" data-s="${k}">${shotName(k)}</button>`).join('');
  $$('#shotChips .chip').forEach(b => b.onclick = () => { settings.shot = b.dataset.s; saveSettings(); renderClubChips(); });
}
function resultChips(host, rec, after) {
  const RT = RESULT_TEXT[LG()] || RESULT_TEXT.en, cur = rec.result || [];
  host.innerHTML = RESULTS.map(k => `<button class="chip ${k === 'good' ? 'res-made' : 'res-miss'} ${cur.includes(k) ? 'active' : ''}" data-r="${k}">${RT[k]}</button>`).join('');
  host.querySelectorAll('.chip').forEach(b => b.onclick = async e => {
    e.stopPropagation();
    rec.result = toggleResult(rec.result, b.dataset.r);
    await store.updateSwing(rec); refitSoon();
    resultChips(host, rec, after); after && after(rec);
  });
}
async function renderLastSwing(rec) {
  const thumb = await store.getThumb(rec.id);
  const top = rec.faults[0] && FT(rec.faults[0].id);
  $('#lastSwing').innerHTML = `<div class="card last-swing" data-id="${rec.id}">
    ${thumb ? `<img src="${URL.createObjectURL(thumb)}" alt="">` : ''}
    <div><div><span class="score ${scoreClass(rec.score)}" style="position:static">${scoreTxt(rec.score)}</span> <b>Last swing</b> · ${viewShort(rec.view)}</div>
    <div class="muted small">Tempo ${rec.metrics.tempo?.toFixed(1) ?? '–'}:1 · ${top ? esc(top.title) : 'no big faults'}</div>
    <div class="small" style="color:var(--accent)">Tap to review in slow motion ›</div></div></div>
    <div class="card pu-session"><div class="pu-row"><span class="muted small">${LG() === 'bg' ? 'Как тръгна топката?' : 'How did the shot go?'} · ${esc(rec.club || '')}</span></div><div class="filters tight" id="lastRes"></div></div>`;
  $('#lastSwing .card').onclick = () => openViewer(rec.id);
  resultChips($('#lastRes'), rec);
}

// ---------------- import ----------------
const lastScans = []; // pose data from recent imports, for troubleshooting
$('#fileImport').onchange = async e => {
  const files = [...e.target.files]; e.target.value = '';
  if (files.length) importSwingFiles(files);
};
async function importSwingFiles(files) {
  unlockVoice();
  if (L.on) stopCamera(true);
  let p;
  try { p = await getPose(); } catch (err) { toast('Could not load the AI model: ' + err.message, 5000); return; }
  const results = [];
  const state = { cancelled: false, video: null };
  const cancel = () => { state.cancelled = true; state.video?.pause(); };
  const tsVotes = {};
  const have = await mySwings();
  const histTs = typicalTs(have);
  for (let fi = 0; fi < files.length && !state.cancelled; fi++) {
    const label = files.length > 1 ? `Video ${fi + 1} of ${files.length}: ` : '';
    state.preferTs = +Object.entries(tsVotes).sort((a, b) => b[1] - a[1])[0]?.[0] || histTs; // most common speed so far
    const f = files[fi];
    if (f.name && have.some(s => s.fileName === f.name && (s.fileDate == null || s.fileDate === f.lastModified))) {
      results.push({ name: f.name, saved: 0, found: 0, ts: 1, coverage: 100, dup: true }); continue;
    }
    const r = await importOne(f, p, label, state, cancel);
    if (r.found) tsVotes[r.ts] = (tsVotes[r.ts] || 0) + 1;
    results.push(r);
  }
  unbusy();
  const saved = results.reduce((a, r) => a + r.saved, 0), found = results.reduce((a, r) => a + r.found, 0);
  const missed = results.filter(r => !r.found && !r.dup).length;
  $('#importReport').innerHTML = `<div class="card"><b>Import: ${saved} swing${saved === 1 ? '' : 's'} saved from ${files.length} video${files.length > 1 ? 's' : ''}</b>
    ${results.map(r => `<div class="small muted">${esc(r.name)}: ${r.dup ? (LG() === 'bg' ? 'вече е в библиотеката' : 'already in your library') : r.error ? 'error: ' + esc(r.error) : r.coverage < 20 ? '<b style="color:var(--bad)">could not see your body in this video</b>' : r.found ? `${r.saved} swing${r.saved === 1 ? '' : 's'}${r.ts > 1 ? ` (slow-mo ${r.ts}×)` : ''}` : 'no swing found'}${r.dup ? '' : ` · tracked ${r.coverage}% of frames`}</div>`).join('')}
    ${missed ? `<p class="small">Missed some? Tap below and send the file to Claude, so I can tune the detector to your swings.</p><button class="btn small secondary" id="btnDiag2">Send tracking data to Claude</button>` : ''}</div>`;
  $('#btnDiag2')?.addEventListener('click', () => exportDiagnostics());
  toast(saved ? `Saved ${saved} swing${saved > 1 ? 's' : ''}` : results.every(r => r.dup) ? (LG() === 'bg' ? 'Вече са в библиотеката' : 'Already in your library') : 'No swings found', 3000);
  if (saved && !missed) showTab('library');
}

async function importOne(file, p, label, state, cancel) {
  const r = { name: file.name || 'video', saved: 0, found: 0, ts: 1, coverage: 0 };
  const host = $('#busyVideo');
  const ov = $('#busyOverlay'), octx = ov.getContext('2d');
  let scan;
  try {
    busy(`${label}finding swings…`, 0, cancel);
    host.classList.remove('hidden');
    scan = await scanVideo(file, p, {
      host, cancelled: () => state.cancelled, preferTs: state.preferTs,
      onVideo: v => { state.video = v; ov.width = v.videoWidth; ov.height = v.videoHeight; host.style.width = `min(100%, ${(42 * v.videoWidth / v.videoHeight).toFixed(1)}vh)`; },
      onProgress: pr => busy(`${label}finding swings… ${Math.round(pr * 100)}%`, pr, cancel),
      onFrame: lm => { octx.clearRect(0, 0, ov.width, ov.height); if (lm) drawSkeleton(octx, lm, ov.width, ov.height, { width: Math.max(3, ov.width / 200) }); },
      needTap: fn => new Promise((res, rej) => {
        const b = $('#busyTap'); b.textContent = LG() === 'bg' ? 'Натиснете за старт' : 'Tap to start'; b.classList.remove('hidden');
        b.onclick = () => { b.classList.add('hidden'); Promise.resolve(fn()).then(res, rej); };
      }),
    });
    r.coverage = scan.coverage; r.ts = scan.ts; r.found = scan.swings.length;
    r.fileDate = file.lastModified || null;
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
      const rec = await buildSwing({ blob: clip.blob, frames: fr, ar: scan.ar, ts, source: 'import', fileName: file.name, fileDate: file.lastModified });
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
    live: L.diag.length || L.events.length ? { ar: L.ar, mime: L.rec ? L.rec.mime : pickMime(), events: L.events, frames: round(L.diag) } : null,
    imports: lastScans.map(s => ({ ...s, frames: round(s.frames) })),
  };
  data.errors = appErrors;
  data.claude = claudeLast;
  data.screen = { w: innerWidth, h: innerHeight, standalone: !!navigator.standalone };
  data.camera = L.stream ? L.stream.getVideoTracks().map(tr => ({ label: tr.label, settings: tr.getSettings ? tr.getSettings() : null })) : null;
  data.liveStats = { on: L.on, swingsThisSession: L.count, frames: L.diag.length, withBody: L.diag.filter(f => f.lm).length };
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const file = new File([blob], `swing-tracking-${dayKey()}.json`, { type: 'application/json' });
  shareFileWithTap(file, blob);
}

// ---------------- Claude's analysis back into the app ----------------
const claudeKey = () => `gsc-claude-session-${activeId}`;
function claudeSession() { try { return JSON.parse(localStorage.getItem(claudeKey()) || 'null'); } catch { return null; } }
async function importClaude(file) {
  const bg = LG() === 'bg';
  try {
    const { items, session } = parseReview(await file.text());
    let n = 0, p = 0;
    let byTime = null;
    for (const [id, note] of Object.entries(items)) {
      let r = await store.getSwing(id);
      if (!r && note.at) { byTime ||= new Map((await store.listSwings()).map(x => [x.createdAt, x])); r = byTime.get(note.at) || null; }
      if (!r) continue;
      r.claude = note;
      // launch monitor numbers and the real club / shot from Claude's reading of the simulator screen
      if (note.launch) r.launch = note.launch;
      if (note.club) r.club = note.club;
      if (note.shot && r.kind !== 'putt') { r.shot = note.shot; r.shotPick = note.shot; }
      if (r.kind !== 'putt' && (note.launch || note.club || note.shot)) await rejudge(r, { quiet: true });
      else await store.updateSwing(r);
      n++; if (r.kind === 'putt') p++;
    }
    if (session) localStorage.setItem(claudeKey(), JSON.stringify(session));
    const miss = Object.keys(items).length - n;
    claudeLast = { at: new Date().toISOString(), file: file.name, items: Object.keys(items).length, added: n, putts: p, session: !!session };
    localStorage.setItem('gsc-claude-last', JSON.stringify(claudeLast));
    toast(bg ? `Анализът на Claude е добавен към ${n - p} замаха${p ? ` и ${p} пата` : ''}${session ? ' + преглед в Треньор' : ''}${miss ? ` (${miss} не са на този телефон)` : ''}.`
             : `Claude's analysis added to ${n - p} swing${n - p === 1 ? '' : 's'}${p ? ` and ${p} putt${p === 1 ? '' : 's'}` : ''}${session ? ' + a review on the Coach tab' : ''}${miss ? ` (${miss} not on this phone)` : ''}.`, 5000);
    thumbUrls.clear(); renderLibrary(); putting?.onShow?.();
  } catch (e) {
    claudeLast = { at: new Date().toISOString(), file: file.name, error: e.message }; localStorage.setItem('gsc-claude-last', JSON.stringify(claudeLast));
    toast((bg ? 'Файлът не е анализ от Claude: ' : 'This is not a Claude analysis file: ') + e.message, 6000); renderLibrary();
  }
}
let claudeLast = (() => { try { return JSON.parse(localStorage.getItem('gsc-claude-last') || 'null'); } catch { return null; } })();
// what the last import did, shown under the button (a toast is easy to miss)
function claudeStatusHtml() {
  const c = claudeLast; if (!c) return '';
  const bg = LG() === 'bg', when = new Date(c.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  if (c.error) return `<div class="small" style="color:#ff8a8a;margin:6px 0">${when} · ${esc(c.file)}: ${bg ? 'не е прочетен' : 'not read'} (${esc(c.error)})</div>`;
  return `<div class="small muted" style="margin:6px 0">🧠 ${when} · ${bg ? `анализ на Claude: ${c.added} от ${c.items} записа са на този телефон${c.added ? ' (знак 🧠 до номера)' : ''}` : `Claude's analysis: ${c.added} of ${c.items} records are on this phone${c.added ? ' (🧠 next to the number)' : ''}`}</div>`;
}
$('#libClaude').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importClaude(f); };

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
// every swing keeps a number: 1 = the first one saved (it does not change when you filter)
const swingNumbers = all => { const m = new Map(); [...all].sort((a, b) => a.createdAt - b.createdAt).forEach((s, i) => m.set(s.id, i + 1)); return m; };
let libOrder = [], lastSeen = localStorage.getItem('gsc-last-swing') || null;
async function renderLibrary() {
  const all = await mySwings();
  const list = all.filter(s => libFilter === 'all' || (libFilter === 'fav' ? s.fav : s.view === libFilter));
  const nums = swingNumbers(all);
  for (const s of all) s.num = nums.get(s.id);
  libOrder = list.map(s => s.id);
  const size = all.reduce((a, s) => a + (s.size || 0), 0);
  $('#libStats').textContent = `${all.length} swings · ${fmtBytes(size)}`;
  const fresh = all.filter(s => !s.sentAt).length, bgl = LG() === 'bg';
  const lastAt = Math.max(0, ...all.map(s => s.sentAt || 0)), lastN = all.filter(s => s.sentAt && Math.abs(s.sentAt - lastAt) < 120000).length;
  $('#libSend').textContent = fresh ? (bgl ? `📤 Изпрати ${fresh} нови замаха на Claude` : `📤 Send ${fresh} new swing${fresh === 1 ? '' : 's'} to Claude`) : lastN ? (bgl ? `↻ Изпрати пак последните ${lastN} (ако не са стигнали)` : `↻ Send the last ${lastN} again (if they did not arrive)`) : (bgl ? '✓ Всички замахи са изпратени' : '✓ All swings sent');
  $('#libSend').classList.toggle('primary', !!fresh);
  $('#libClaudeS').innerHTML = claudeStatusHtml();
  if (!list.length) { $('#libList').innerHTML = `<div class="card muted">No swings yet. Start the camera on the Record tab, or import a Slo-Mo video.</div>`; return; }
  const days = {};
  for (const s of list) (days[s.day] ||= []).push(s);
  let html = '';
  for (const [day, ss] of Object.entries(days)) {
    const av = avgScore(ss), avg = av == null ? '–' : Math.round(av);
    const d = new Date(day + 'T12:00:00');
    const dayClub = ss.every(x => x.club === ss[0].club) ? ss[0].club || '' : '*';
    html += `<div class="day-head"><span>${d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · ${ss.length} swings</span><span><select class="day-club" data-day="${day}" title="club">${dayClub === '*' ? `<option value="*" selected>${bgl ? 'разни' : 'mixed'}</option>` : ''}${['', ...CLUBS].map(c => `<option value="${c}" ${dayClub === c ? 'selected' : ''}>${c ? esc(clubName(c, LG())) : (bgl ? 'стик –' : 'club –')}</option>`).join('')}</select> avg ${avg}</span></div><div class="grid">`;
    for (const s of ss) {
      const top = s.faults[0] && FT(s.faults[0].id);
      html += `<div class="sw-card${s.id === lastSeen ? ' last-seen' : ''}" data-id="${s.id}"><img data-thumb="${s.id}" alt="">
        <span class="score ${scoreClass(s.score)}">${scoreTxt(s.score)}</span><span class="tag">${viewShort(s.view)}${s.partial ? ' · PART' : ''}${s.club ? ' · ' + esc(s.club) : ''}${s.shot && s.shot !== 'full' ? ' · ' + esc(shotName(s.shot)) : ''}${s.shankRisk && s.shankRisk.level !== 'low' ? ` · <span class="shank-${s.shankRisk.level}">⚠︎${s.shankRisk.score}</span>` : ''}${s.result && s.result.length ? ' · ' + s.result.map(k => (RESULT_TEXT[LG()] || RESULT_TEXT.en)[k]).join(' ') : ''}</span>${s.fav ? '<span class="fav-star">★</span>' : ''}
        <div class="meta"><b><span class="num">#${s.num}</span>${s.claude ? '<span class="cl-tag">🧠</span>' : ''}${top ? esc(top.title) : s.partial && s.partial.address === true ? 'Partial swing' : 'Solid swing'}</b>
        <span class="muted">${new Date(s.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · tempo ${s.metrics.tempo?.toFixed(1) ?? '–'}:1</span></div></div>`;
    }
    html += '</div>';
  }
  $('#libList').innerHTML = html;
  $$('#libList .sw-card').forEach(c => c.onclick = () => openViewer(c.dataset.id));
  // one club for a whole day (sessions are usually one club): every swing of that day is judged again with its limits
  $$('#libList .day-club').forEach(sel => { sel.onclick = e => e.stopPropagation(); sel.onchange = async () => {
    if (sel.value === '*') return;
    for (const r of list.filter(x => x.day === sel.dataset.day)) { r.club = sel.value || null; await rejudge(r, { quiet: true }); }
    toast(bgl ? 'Стикът е сменен и замахите са преоценени' : 'Club set and swings judged again'); renderLibrary();
  }; });
  const ls = lastSeen && $(`#libList .sw-card[data-id="${lastSeen}"]`); if (ls && V.scrollBack) { V.scrollBack = false; ls.scrollIntoView({ block: 'center' }); }
  for (const img of $$('#libList img[data-thumb]')) thumbUrl(img.dataset.thumb).then(u => { if (u) img.src = u; });
}

// ---------------- viewer ----------------
const vv = $('#vVideo'), vc = $('#vOverlay'), vctx = vc.getContext('2d');
const V = { rec: null, url: null, raf: 0, fault: null, speed: 0.25 };

function updateNav() {
  const order = libOrder.length && libOrder.includes(V.rec.id) ? libOrder : [V.rec.id], i = order.indexOf(V.rec.id), bg = LG() === 'bg';
  $('#vNavTxt').textContent = `#${V.rec.num ?? '?'} · ${i + 1} ${bg ? 'от' : 'of'} ${order.length}`;
  $('#vPrevSw').disabled = i <= 0; $('#vNextSw').disabled = i >= order.length - 1;
  V.order = order; V.idx = i;
}
const stepViewer = async d => { if (!V.rec || !V.order) return; const id = V.order[V.idx + d]; if (!id) return; stopWalk(); vv.pause(); $('#vPlay').textContent = ui('play'); await openViewer(id); $('#viewer .sheet-body').scrollTop = 0; };
$('#vPrevSw').onclick = () => stepViewer(-1);
$('#vNextSw').onclick = () => stepViewer(1);
async function openViewer(id) {
  const rec = await store.getSwing(id); const blob = await store.getVideo(id);
  if (!rec || !blob) return toast('Swing not found');
  if (rec.num == null || !libOrder.includes(id)) {
    const all = await mySwings(); rec.num = swingNumbers(all).get(rec.id);
    if (!libOrder.includes(id)) libOrder = all.map(s => s.id); // opened from Record / Coach: step through all swings
  }
  V.rec = rec; V.fault = null; V.dirty = (V.dirty || 0) + 1;
  lastSeen = id; localStorage.setItem('gsc-last-swing', id);
  if (V.url) URL.revokeObjectURL(V.url);
  V.url = URL.createObjectURL(blob);
  vv.src = V.url;
  $('#viewer').classList.remove('hidden');
  updateNav();
  $('#vTitle').textContent = `#${rec.num ?? ''} · ${viewShort(rec.view)} · ${new Date(rec.createdAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${rec.noVideo ? (LG() === 'bg' ? ' · 🦴 само скелет' : ' · 🦴 skeleton only') : ''}`;
  if (rec.noVideo) $('#vSkel').checked = true;
  $('#vFav').textContent = rec.fav ? '★' : '☆';
  await loaded(vv);
  if (vv.error || !vv.videoWidth) { // the phone saved a broken video: show the skeleton on a blank timeline
    URL.revokeObjectURL(V.url); V.url = URL.createObjectURL(await blankVideo(rec.ar || 0.5625)); vv.src = V.url;
    await loaded(vv); rec.noVideo = true; $('#vSkel').checked = true;
    toast(LG() === 'bg' ? 'Видеото на този замах е повредено: показвам само скелета' : 'This swing\'s video is broken: showing the skeleton only', 3500);
  }
  $('#vStage').style.aspectRatio = `${vv.videoWidth} / ${vv.videoHeight}`; $('#vStage').style.setProperty('--ar', vv.videoWidth / vv.videoHeight);
  vc.width = vv.videoWidth; vc.height = vv.videoHeight;
  vv.currentTime = rec.start || 0;
  vv.playbackRate = V.speed;
  renderViewerInfo();
  cancelAnimationFrame(V.raf); clearTimeout(V.idleT);
  // redraw only when something changes (saves battery while the video is paused)
  let lastKey = '';
  const draw = () => {
    const key = `${vv.currentTime}|${vv.paused}|${V.dirty}|${C.rec ? v2.currentTime : ''}`;
    if (key !== lastKey || !vv.paused) { lastKey = key; drawViewer(); }
    if (vv.paused && key === lastKey) V.idleT = setTimeout(() => { V.raf = requestAnimationFrame(draw); }, 120);
    else V.raf = requestAnimationFrame(draw);
  };
  draw();
}
// any tap or toggle in the viewer may change what is drawn
['input', 'change', 'click', 'pointermove'].forEach(ev => $('#viewer').addEventListener(ev, () => { V.dirty = (V.dirty || 0) + 1; }, { passive: true }));

function seekTo(t) { vv.pause(); v2.pause(); $('#vPlay').textContent = ui('play'); vv.currentTime = Math.max(0, t); }

function drawStage(rec, video, canvas, ctx, { main = true } = {}) {
  const t = video.currentTime;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const lw = Math.max(3, canvas.width / 200);
  if ($('#vRefs').checked && rec.seg.address != null) drawRefs(ctx, rec.frames[p1(rec)].lm, canvas.width, canvas.height, rec.view, rec.shaft?.edges);
  if ($('#vRefs').checked && rec.shaft) drawShaft(ctx, canvas.width, canvas.height, rec.view === 'down-the-line' ? shaftPlane(rec) : null, shaftAt(rec, t));
  drawUserLines(rec, ctx, canvas.width, canvas.height);
  if ($('#vRefs').checked && rec.view === 'down-the-line') drawHandPath(rec, ctx, canvas.width, canvas.height, t);
  if (main) drawFlight(rec, ctx, canvas.width, canvas.height, t);
  const i = nearestFrame(rec.frames, t);
  if ($('#vSkel').checked && i != null && Math.abs(rec.frames[i].t - t) < 0.15 * (rec.ts || 1)) {
    drawSkeleton(ctx, rec.frames[i].lm, canvas.width, canvas.height, { width: lw, highlight: main && V.fault ? FAULT_PARTS[V.fault] || [] : [] });
  }
  let label = '';
  for (const [k] of POSITIONS) if (rec.seg.times[k] != null && Math.abs(rec.seg.times[k] - t) < 0.05 * (rec.ts || 1)) label = posName(k);
  return label;
}
// Swing Profile-style lines: shaft plane (ball -> hands at address, extended) and free lines
function drawUserLines(rec, ctx, w, h) {
  ctx.save(); ctx.lineWidth = Math.max(3, w / 220); ctx.lineCap = 'round';
  if (rec.ball && rec.seg.address != null) {
    const lm = rec.frames[rec.seg.address].lm;
    const hx = (lm[15 * 3] + lm[16 * 3]) / 2 * w, hy = (lm[15 * 3 + 1] + lm[16 * 3 + 1]) / 2 * h;
    const bx = rec.ball.x * w, by = rec.ball.y * h;
    const dx = hx - bx, dy = hy - by, k = 4;
    ctx.strokeStyle = '#FFD166';
    ctx.beginPath(); ctx.moveTo(bx - dx * 0.2, by - dy * 0.2); ctx.lineTo(bx + dx * k, by + dy * k); ctx.stroke();
    ctx.fillStyle = '#FFD166'; ctx.beginPath(); ctx.arc(bx, by, ctx.lineWidth * 1.6, 0, 7); ctx.fill();
  }
  ctx.strokeStyle = '#FF6BD6';
  for (const L of rec.lines || []) { ctx.beginPath(); ctx.moveTo(L[0] * w, L[1] * h); ctx.lineTo(L[2] * w, L[3] * h); ctx.stroke(); }
  if (D.pending) { ctx.fillStyle = '#FF6BD6'; ctx.beginPath(); ctx.arc(D.pending.x * w, D.pending.y * h, ctx.lineWidth * 1.6, 0, 7); ctx.fill(); }
  ctx.restore();
}
function drawViewer() {
  const rec = V.rec; if (!rec) return;
  const t = vv.currentTime;
  const end = rec.frames[rec.frames.length - 1].t;
  if (!vv.paused && t > end + 0.2 && !W.on) { vv.currentTime = rec.start || 0; if (C.rec) v2.currentTime = C.rec.start || 0; }
  const dur = Math.max(0.01, end + 0.2 - (rec.start || 0));
  $('#vScrub').value = Math.round(((t - (rec.start || 0)) / dur) * 1000);
  const label = drawStage(rec, vv, vc, vctx);
  $('#vPos').textContent = label; $('#vPos').style.display = label ? '' : 'none';
  if (C.rec) {
    const e2 = C.rec.frames[C.rec.frames.length - 1].t;
    if (!v2.paused && v2.currentTime > e2 + 0.2) v2.currentTime = C.rec.start || 0;
    const l2 = drawStage(C.rec, v2, vc2, vctx2, { main: false });
    $('#vTag2').textContent = l2 || C.label;
  }
}

// ---- hand path (down-the-line): up = blue, down = orange; the ring is the right front pocket at address.
// Coaches want the hands to come down close and pass in front of the right front pocket.
function drawHandPath(rec, ctx, w, h, t) {
  const g = rec.seg, fr = rec.frames; if (g.address == null || g.top == null) return;
  const H = f => [(f.lm[45] + f.lm[48]) / 2 * w, (f.lm[46] + f.lm[49]) / 2 * h];
  const lw = Math.max(2.5, w / 260), imp = g.impact ?? fr.length - 1;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = lw;
  const seg = (k0, k1, color) => { ctx.strokeStyle = color; ctx.beginPath(); let n = 0; for (let k = k0; k <= k1; k++) { if (fr[k].t > t + 1e-3) break; const [x, y] = H(fr[k]); n++ ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); };
  seg(g.takeaway ?? g.address, g.top, 'rgba(120,190,255,.9)');
  seg(g.top, imp, 'rgba(255,150,60,.95)');
  const a = fr[g.address].lm, trailHip = (rec.hand || 'R') === 'L' ? 23 : 24;
  const px = a[trailHip * 3] * w, py = a[trailHip * 3 + 1] * h, r = Math.max(10, Math.abs(a[33] - a[36]) * w * 0.35);
  // the pocket is a little in front of the hip, toward the ball
  const ball = Math.sign((a[45] + a[48]) / 2 * w - px) || 1;
  ctx.setLineDash([lw * 2, lw * 2]); ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(px + ball * r * 0.6, py + r * 0.4, r, 0, 7); ctx.stroke();
  ctx.restore();
}

// ---- ball flight start (down-the-line) ----
// the club or the shot type changed: judge the same body numbers again with that club's / shot's limits
async function rejudge(rec, { quiet = false } = {}) {
  rec.faults = faultsFor(rec.view, rec.metrics, rec);
  rec.shankRisk = shankRisk(rec.view, rec.metrics, rec);
  rec.score = rec.partial && rec.partial.address === true ? null : swingScore(rec.faults, shankRisk(rec.view, rec.metrics, rec), rec.launch);
  await store.updateSwing(rec); if (quiet) return; if (V.rec === rec) renderViewerInfo(); renderLibrary();
}
// ---- club shaft (found in the video pictures) ----
const SHAFT_V = 2;
// P1: the still moment just before the club moves (same as the engine's baseline)
const p1 = rec => rec.seg.takeaway != null && rec.seg.address != null ? Math.max(rec.seg.address, rec.seg.takeaway - 2) : rec.seg.address;
// the address shaft line: the first frames where the shaft was found (the club still rests at the ball)
function shaftPlane(rec) { const f = rec.shaft?.f, a = rec.seg.address; if (!f || a == null) return null; for (let i = a; i <= a + 12; i++) if (f[i]) return f[i]; return null; }
function shaftAt(rec, t) {
  const f = rec.shaft?.f; if (!f) return null;
  const i = nearestFrame(rec.frames, t); if (i == null || Math.abs(rec.frames[i].t - t) > 0.1 * (rec.ts || 1)) return null;
  for (const d of [0, -1, 1]) if (f[i + d]) return f[i + d];
  return null;
}
async function runClub(rec, { quiet = false } = {}) {
  if (rec.noVideo || rec.seg.address == null || V.clubBusy) return;
  const bg = LG() === 'bg', g = rec.seg, fr = rec.frames, st = $('#vClubS');
  const i0 = g.address, i1 = Math.min(fr.length - 1, (g.impactLow ?? g.impact ?? fr.length - 1) + 2);
  const stride = Math.max(1, Math.ceil((i1 - i0 + 1) / 90));
  const was = vv.currentTime; V.clubBusy = true; vv.pause();
  const k = Math.min(1, 480 / vv.videoWidth), w = Math.round(vv.videoWidth * k), h = Math.round(vv.videoHeight * k);
  const cv = Object.assign(document.createElement('canvas'), { width: w, height: h }), cx = cv.getContext('2d', { willReadFrequently: true });
  const grab = async t => {
    await new Promise(res => { const done = () => { vv.removeEventListener('seeked', done); res(); }; vv.addEventListener('seeked', done); vv.currentTime = Math.max(0, t); setTimeout(done, 1500); });
    cx.drawImage(vv, 0, 0, w, h);
    const d = cx.getImageData(0, 0, w, h).data, data = new Uint8Array(w * h);
    for (let i = 0, j = 0; i < data.length; i++, j += 4) data[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
    return { data, w, h };
  };
  try {
    if (st) st.textContent = bg ? '🏌️ Търся стика…' : '🏌️ Finding the club…';
    const lms = fr.map(f => f.lm);
    const ip = p1(rec), edImg = await grab(fr[ip].t);
    const ed = bodyEdges(edImg, lms[ip], rec.view);
    const addrImg = await grab(fr[i0].t);
    const tr = await trackShaft(async i => {
      if ((i - i0) % stride) return null;
      if (st) st.textContent = `🏌️ ${Math.round(100 * (i - i0) / (i1 - i0 + 1))}%`;
      return i === i0 ? addrImg : grab(fr[i].t);
    }, lms, i0, i1);
    const f = {}; let n = 0;
    tr.forEach((r, i) => { if (r && r.ok) { n++; f[i] = [Math.round(r.ang), +(r.hands.x / w).toFixed(4), +(r.hands.y / h).toFixed(4), +(r.head.x / w).toFixed(4), +(r.head.y / h).toFixed(4)]; } });
    const edges = ed ? (rec.view === 'face-on' ? { left: ed.left != null ? +(ed.left / w).toFixed(4) : null, right: ed.right != null ? +(ed.right / w).toFixed(4) : null } : { back: ed.back != null ? +(ed.back / w).toFixed(4) : null }) : null;
    rec.shaft = { v: SHAFT_V, at: Date.now(), n, stride, f, edges };
    // shaft at the swing positions (closest found frame, within 2 steps)
    const near = idx => { if (idx == null) return null; for (let d = 0; d <= 2 * stride; d++) for (const s2 of [idx - d, idx + d]) if (tr[s2]?.ok) return { r: tr[s2], i: s2 }; return null; };
    const shafts = { hand: rec.hand || 'R' }, lmK = {};
    const a = lms[i0], X = j => a[j * 3];
    shafts.bdir = Math.sign((X(15) + X(16)) / 2 - (X(23) + X(24)) / 2) || 1;
    shafts.tdir = (rec.hand || 'R') === 'L' ? -1 : 1;
    for (const key of ['address', 'takeaway', 'armParallel', 'top', 'halfDown', 'impact']) { const hit = near(g[key]); if (hit) { shafts[key] = hit.r; lmK[key] = lms[hit.i]; } }
    const cm = clubMetrics(shafts, lmK, rec.view, w, h);
    if (rec.view !== 'face-on') for (const key of Object.keys(cm)) if (key.startsWith('armShaft_')) delete cm[key]; // the lead arm is hidden / shortened from behind
    rec.clubM = cm;
    await rejudge(rec);
    if (st) st.textContent = n ? (bg ? `🏌️ Стикът е намерен в ${n} кадъра` : `🏌️ Club found in ${n} frames`) : (bg ? '🏌️ Стикът не се вижда ясно' : '🏌️ Club not clear in the video');
  } catch (e) { console.warn('club', e); if (st) st.textContent = ''; if (!quiet) toast(e.message); }
  finally { V.clubBusy = false; vv.currentTime = was; V.dirty = (V.dirty || 0) + 1; }
}
async function runFlight(rec, opts = {}) { if (V.flightBusy || V.clubBusy) return; V.flightBusy = true; try { return await runFlight0(rec, opts); } finally { V.flightBusy = false; } }
async function runFlight0(rec, { quiet = false } = {}) {
  const bg = LG() === 'bg';
  if (rec.view !== 'down-the-line' || rec.seg.times.impact == null || rec.seg.address == null) return;
  const was = vv.currentTime, ts = rec.ts || 1;
  try {
    const a = rec.frames[rec.seg.address].lm, hand = rec.hand || settings.hand || 'R', sgn = hand === 'L' ? -1 : 1;
    const hx = (a[45] + a[48]) / 2, ankY = Math.max(a[82], a[85]);
    // read frames: address (ball at rest) + just before impact .. 0.35 s (real time) after
    const tI = rec.seg.times.impact, step = Math.max(1 / 60, 0.35 * ts / 12);
    const times = [rec.seg.times.address]; for (let t = tI - 2 * step; t <= tI + 0.35 * ts; t += step) times.push(t);
    const { frames, w, h } = await grayFrames(vv, times, 720);
    let start = rec.ball ? { x: rec.ball.x * w, y: rec.ball.y * h, r: Math.max(2, w * 0.006) } : null;
    if (!start) {
      const ex = { x: (hx + sgn * 0.04) * w, y: (ankY - 0.01) * h };
      const roi = sgn > 0 ? { x0: (hx - 0.12) * w, x1: (hx + 0.22) * w, y0: (ankY - 0.1) * h, y1: (ankY + 0.06) * h } : { x0: (hx - 0.22) * w, x1: (hx + 0.12) * w, y0: (ankY - 0.1) * h, y1: (ankY + 0.06) * h };
      start = findStartBall(frames[0].gray, w, h, roi, ex);
    }
    if (!start) { rec.flight = { ok: false, reason: 'start', at: Date.now() }; await store.updateSwing(rec); if (!quiet) toast(bg ? 'Не намерих топката при стойката. Натиснете „👆 Покажи топката“.' : 'Ball not found at address. Tap “👆 Show the ball”.', 4000); renderFlight(); return; }
    const tg = settings.dtlTarget ? { x: settings.dtlTarget.x * w, y: settings.dtlTarget.y * h } : { x: w / 2, y: h * 0.4 };
    const tr = trackLaunch(frames.slice(1), w, h, start, { target: tg, impactT: tI });
    rec.flight = { ok: tr.ok, src: 'auto', at: Date.now(), start: { x: start.x / w, y: start.y / h }, target: { x: tg.x / w, y: tg.y / h }, targetSet: !!settings.dtlTarget,
      pts: (tr.pts || []).map(p => ({ t: +p.t.toFixed(3), x: +(p.x / w).toFixed(4), y: +(p.y / h).toFixed(4) })), dirDeg: tr.ok ? +tr.dirDeg.toFixed(1) : null, reason: tr.reason || '' };
    await store.updateSwing(rec);
    if (!tr.ok && !quiet) toast(bg ? 'Топката не се вижда след удара (камерата е твърде бавна или топката е малка). Натиснете „👆 Покажи топката“.' : 'The ball is not seen after impact. Tap “👆 Show the ball”.', 4500);
  } catch (e) { console.warn('flight', e); }
  finally { vv.currentTime = was; renderFlight(); V.dirty = (V.dirty || 0) + 1; }
}
async function flightFromTap(rec, p, t) {
  const f = rec.flight || {};
  const start = f.start || rec.ball || (() => { const a = rec.frames[rec.seg.address].lm; return { x: (a[45] + a[48]) / 2 + 0.04, y: Math.max(a[82], a[85]) - 0.01 }; })();
  const tg = settings.dtlTarget || f.target || { x: 0.5, y: 0.4 };
  const ar = vv.videoWidth / vv.videoHeight;
  const tx = (tg.x - start.x) * ar, ty = tg.y - start.y, L = Math.hypot(tx, ty) || 1, ux = tx / L, uy = ty / L;
  const dx = (p.x - start.x) * ar, dy = p.y - start.y;
  const dir = Math.atan2(dx * -uy + dy * ux, dx * ux + dy * uy) * 180 / Math.PI;
  rec.flight = { ok: true, src: 'tap', at: Date.now(), start, target: tg, targetSet: !!settings.dtlTarget, pts: [{ t: +t.toFixed(3), x: p.x, y: p.y }], dirDeg: +dir.toFixed(1) };
  await store.updateSwing(rec); renderFlight(); V.dirty = (V.dirty || 0) + 1;
}
function renderFlight() {
  const rec = V.rec, el = $('#vFlight'); if (!rec || !el) return;
  if (rec.view !== 'down-the-line') { el.innerHTML = ''; return; }
  const bg = LG() === 'bg', f = rec.flight;
  const txt = !f ? (bg ? 'Полет на топката: натиснете „⛳ Намери“, за да видя накъде тръгва топката.' : 'Ball flight: tap “⛳ Find” to see where the ball starts.')
    : f.ok ? `<b>${bg ? 'Топката' : 'The ball'} ${esc(flightLabel(f.dirDeg, LG()))}</b> · ${Math.abs(f.dirDeg).toFixed(0)}°${f.src === 'tap' ? (bg ? ' (по вашето натискане)' : ' (from your tap)') : ''}${f.targetSet ? '' : (bg ? ' · целта е приета в средата на кадъра: задайте я с 🎯' : ' · target taken as the picture centre: set it with 🎯')}`
    : (bg ? 'Топката не се видя след удара. Натиснете „👆 Покажи топката“ и докоснете топката в полет.' : 'The ball was not seen after impact. Tap “👆 Show the ball” and touch the flying ball.');
  el.innerHTML = `<div class="card small"><div>${txt}</div><div class="filters tight" style="margin-top:6px">
    <button class="chip" id="fFind">⛳ ${bg ? 'Намери' : 'Find'}</button><button class="chip" id="fTap">👆 ${bg ? 'Покажи топката' : 'Show the ball'}</button><button class="chip ${settings.dtlTarget ? 'active' : ''}" id="fTarget">🎯 ${bg ? 'Цел' : 'Target'}</button></div>
    <div class="muted" style="margin-top:4px">${bg ? 'Камерата вижда топката само няколко кадъра: това е посоката на тръгване, не целият полет.' : 'The camera sees the ball for a few frames only: this is the start direction, not the whole flight.'}</div></div>`;
  $('#fFind').onclick = () => runFlight(V.rec);
  $('#fTap').onclick = () => setDrawMode('flightTap');
  $('#fTarget').onclick = () => setDrawMode('flightTarget');
}
function drawFlight(rec, ctx, w, h, t) {
  const f = rec.flight; if (!f || !f.ok || !f.start || t < rec.seg.times.impact - 0.01) return;
  const lw = Math.max(3, w / 180), sx = f.start.x * w, sy = f.start.y * h;
  const last = f.pts[f.pts.length - 1], ex = last.x * w - sx, ey = last.y * h - sy, L = Math.hypot(ex, ey) || 1;
  const far = Math.max(w, h) * 0.8, k = Math.min(1, (t - rec.seg.times.impact) / (0.25 * (rec.ts || 1)));
  ctx.save(); ctx.lineCap = 'round';
  ctx.strokeStyle = Math.abs(f.dirDeg) <= 3 ? '#3DDC84' : f.dirDeg > 10 ? '#FF5C5C' : '#FFD166'; ctx.lineWidth = lw;
  ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = lw;
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + ex / L * far * k, sy + ey / L * far * k); ctx.stroke();
  if (f.target) { ctx.setLineDash([lw * 2, lw * 2]); ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = lw / 2; ctx.shadowBlur = 0; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(f.target.x * w, f.target.y * h); ctx.stroke(); }
  ctx.restore();
}

// ---- drawing tools ----
const D = { mode: null, pending: null };
function setDrawMode(mode) {
  D.mode = mode; D.pending = null;
  vc.classList.toggle('drawing', !!mode);
  const bg = LG() === 'bg';
  const hint = mode === 'ball' ? (bg ? 'Натиснете топката на кадъра (при стойката).' : 'Tap the ball on the picture (at address).')
    : mode === 'flightTap' ? (bg ? 'Натиснете топката в полет на този кадър (след удара).' : 'Tap the flying ball in this picture (after impact).')
    : mode === 'flightTarget' ? (bg ? 'Натиснете целта: флагчето или точка далеч по линията на целта.' : 'Tap the target: the flag, or a far point on the target line.')
    : mode === 'line' ? (bg ? 'Натиснете две точки, за да начертаете линия.' : 'Tap two points to draw a line.') : '';
  $('#vDrawHint').textContent = hint; $('#vDrawHint').classList.toggle('hidden', !mode);
  if (mode === 'ball' && V.rec.seg.address != null) seekTo(V.rec.seg.times.address);
  if (mode === 'flightTap') seekTo(V.rec.seg.times.impact + 0.1 * (V.rec.ts || 1));
}
vc.addEventListener('pointerdown', async e => {
  if (!D.mode || !V.rec) return;
  e.preventDefault();
  const r = vc.getBoundingClientRect();
  const p = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  if (D.mode === 'ball') { V.rec.ball = p; setDrawMode(null); }
  else if (D.mode === 'flightTarget') { settings.dtlTarget = p; saveSettings(); setDrawMode(null); await runFlight(V.rec, { quiet: true }); return; }
  else if (D.mode === 'flightTap') { setDrawMode(null); await flightFromTap(V.rec, p, vv.currentTime); return; }
  else if (!D.pending) { D.pending = p; return; }
  else { (V.rec.lines ||= []).push([D.pending.x, D.pending.y, p.x, p.y]); setDrawMode(null); }
  await store.updateSwing(V.rec);
});
$('#vPlane').onclick = () => setDrawMode(D.mode === 'ball' ? null : 'ball');
$('#vLine').onclick = () => setDrawMode(D.mode === 'line' ? null : 'line');
$('#vClear').onclick = async () => { V.rec.ball = null; V.rec.lines = []; setDrawMode(null); await store.updateSwing(V.rec); };

// ---- compare two swings side by side, synced by position ----
const v2 = $('#vVideo2'), vc2 = $('#vOverlay2'), vctx2 = vc2.getContext('2d');
const C = { rec: null, url: null, label: '' };
$('#vCompare').onclick = async () => {
  const all = (await mySwings()).filter(s => s.id !== V.rec.id);
  all.sort((a, b) => (b.view === V.rec.view) - (a.view === V.rec.view) || b.createdAt - a.createdAt);
  $('#pTitle').textContent = LG() === 'bg' ? 'Сравни с…' : 'Compare with…';
  $('#pList').innerHTML = all.length ? all.map(s => `<div class="sw-card" data-id="${s.id}"><img data-thumb="${s.id}" alt=""><span class="score ${scoreClass(s.score)}">${scoreTxt(s.score)}</span><span class="tag">${viewShort(s.view)}${s.fav ? ' ★' : ''}</span>
    <div class="meta"><b>${new Date(s.createdAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</b><span class="muted">${s.faults[0] ? esc(FT(s.faults[0].id).title) : ''}</span></div></div>`).join('')
    : `<p class="muted">${LG() === 'bg' ? 'Няма други замахи.' : 'No other swings yet.'}</p>`;
  $('#picker').classList.remove('hidden');
  for (const img of $$('#pList img[data-thumb]')) thumbUrl(img.dataset.thumb).then(u => { if (u) img.src = u; });
  $$('#pList .sw-card').forEach(c => c.onclick = () => { $('#picker').classList.add('hidden'); openCompare(c.dataset.id); });
};
$('#pClose').onclick = () => $('#picker').classList.add('hidden');
async function openCompare(id) {
  const rec = await store.getSwing(id), blob = await store.getVideo(id);
  if (!rec || !blob) return;
  if (C.url) URL.revokeObjectURL(C.url);
  C.rec = rec; C.url = URL.createObjectURL(blob);
  C.label = new Date(rec.createdAt).toLocaleDateString([], { day: 'numeric', month: 'short' });
  v2.src = C.url; await loaded(v2);
  $('#vStage2').style.aspectRatio = `${v2.videoWidth} / ${v2.videoHeight}`; $('#vStage2').style.setProperty('--ar', v2.videoWidth / v2.videoHeight);
  vc2.width = v2.videoWidth; vc2.height = v2.videoHeight;
  $('#vStage2').classList.remove('hidden'); $('#vStages').classList.add('cmp');
  const key = POSITIONS.map(p => p[0]).find(k => rec.seg.times[k] != null && V.rec.seg.times[k] != null) || 'impact';
  seekTo(V.rec.seg.times[key]); v2.currentTime = rec.seg.times[key] ?? rec.start ?? 0;
}
function closeCompare() {
  C.rec = null; v2.pause(); v2.removeAttribute('src'); v2.load(); if (C.url) URL.revokeObjectURL(C.url); C.url = null;
  $('#vStage2').classList.add('hidden'); $('#vStages').classList.remove('cmp');
}
$('#vCmpClose').onclick = closeCompare;

const GROUPS = [
  ['address', ['stanceWidth', 'spineAddress', 'kneeFlex', 'handsReach', 'shaftPlaneAddress', 'shaftLeanAddress']],
  ['armParallel', ['armShaft_armParallel', 'buttVsBallP3']],
  ['top', ['shaftTop', 'armShaft_top', 'backswingLength', 'headSwayTop', 'hipSwayTop', 'shoulderTurn', 'hipTurn', 'xFactor', 'pauseTop', 'trailKneeTop', 'headHeightTop']],
  ['halfDown', ['handsBodyDelivery', 'handPathGap', 'transitionShare', 'shaftP6vsPlane', 'armShaft_halfDown']],
  ['impact', ['shaftLeanImpact', 'hipsTowardBall', 'hipMidTowardBall', 'postureLoss', 'handsOutImpact', 'headTowardBall', 'hipShiftImpact', 'headImpact', 'headHeightImpact', 'spineImpact']],
  ['finish', ['finishBalance']],
  ['rhythm', ['tempo', 'backswingTime', 'downswingTime']],
];

function renderViewerInfo() {
  const rec = V.rec, m = { ...rec.metrics, ...(rec.clubM || {}) }, u = U();
  $('#vPositions').innerHTML = POSITIONS.map(([k], i) => rec.seg.times[k] != null ? `<button class="chip" data-k="${k}">${i + 1}. ${esc(posName(k))}</button>` : `<button class="chip" disabled style="opacity:.35">${i + 1}. ${esc(posName(k))}</button>`).join('');
  $$('#vPositions .chip[data-k]').forEach(c => c.onclick = () => {
    seekTo(rec.seg.times[c.dataset.k]);
    if (C.rec && C.rec.seg.times[c.dataset.k] != null) { v2.pause(); v2.currentTime = C.rec.seg.times[c.dataset.k]; }
    $$('#vPositions .chip').forEach(x => x.classList.toggle('active', x === c));
  });
  renderFlight();
  { // camera direction and how good it is for the checks
    const c = rec.camera, bg = LG() === 'bg';
    const vt = rec.view === 'face-on' ? (bg ? 'отпред (лице към камерата)' : 'face-on (front)') : c?.side === 'target' ? (bg ? 'отстрани, откъм целта' : 'from the target side') : (bg ? 'отзад, по линията (зад ръцете)' : 'down the line (from behind)');
    const q = c?.offDeg == null ? '' : bg ? ` · камерата е ~${c.offDeg}° встрани от идеалната линия${c.quality === 'good' ? ' ✓' : c.quality === 'ok' ? ' (става)' : ' (много: числата са по-неточни)'}` : ` · camera ~${c.offDeg}° off the ideal line${c.quality === 'good' ? ' ✓' : c.quality === 'ok' ? ' (OK)' : ' (a lot: numbers are less exact)'}`;
    const skipNote = c?.quality === 'poor' ? (bg ? ' От това място приложението не съди за разстоянията в стойката (стоиш близо/далеч, ръцете навън): те се виждат вярно само от правилната линия. Движенията (ритъм, таз, глава, път на ръцете) се мерят нормално.' : ' From this spot the app does not judge setup distances (too close/far, hands out): they read right only from the proper line. Motions (rhythm, hips, head, hand path) are measured as usual.') : '';
    const tip = c?.quality === 'poor' || c?.side === 'target' ? (rec.view === 'face-on' ? (bg ? ' Поставете камерата срещу гърдите, на височината на ръцете.' : ' Put the camera in front of your chest, at hand height.') : (bg ? ' Поставете камерата зад ръцете, по линията към целта, така че краката да са един зад друг.' : ' Put the camera behind your hands, on the target line, so your feet are one behind the other.')) : '';
    const moved = shankModel?.ok && shankModel.cam && !rec.launch && !sameCamera(camSig(rec), shankModel) ? (bg ? ' Камерата е на друго място спрямо ударите, от които моделът за шанк е учил: стойката и разстоянията не са пряко сравними, затова рискът е по общата формула. Дръжте камерата на едно и също място (маркирайте го с тиксо).' : ' The camera stands elsewhere than for the shots the shank model learned from: setup distances are not directly comparable, so the risk uses the general formula. Keep the camera on one spot (mark it with tape).') : '';
    $('#vCam').textContent = `📷 ${vt}${q}.${tip}${skipNote}${moved}`;
  }
  if (!V.clubBusy) $('#vClubS').textContent = rec.shaft ? (rec.shaft.n ? (LG() === 'bg' ? `🏌️ Стикът е намерен в ${rec.shaft.n} кадъра · 🔁` : `🏌️ Club found in ${rec.shaft.n} frames · 🔁`) : (LG() === 'bg' ? '🏌️ Стикът не се вижда ясно · 🔁' : '🏌️ Club not clear · 🔁')) : '';
  $('#vClubS').onclick = () => { if (!V.clubBusy && !V.flightBusy) runClub(rec); };
  if (rec.view === 'down-the-line' && !rec.flight && !rec.noVideo) setTimeout(() => { if (V.rec === rec) runFlight(rec, { quiet: true }); }, 400);
  if ((!rec.shaft || rec.shaft.v !== SHAFT_V) && !rec.noVideo) setTimeout(async () => { while (V.flightBusy) await new Promise(r => setTimeout(r, 200)); if (V.rec === rec) runClub(rec, { quiet: true }); }, 900);
  // Claude's deep analysis (imported from a claude-review file), above the app's own coach card
  $('#vClaude').innerHTML = noteCard(rec.claude, LG());
  $('#vNavTxt').textContent = $('#vNavTxt').textContent.replace(/ 🧠$/, '') + (rec.claude ? ' 🧠' : '');
  $$('#vClaude .cl-marks .chip').forEach(b => b.onclick = () => seekTo(rec.claude.marks[+b.dataset.i].t));
  $('#vClaude .cl-say')?.addEventListener('click', () => { unlockVoice(); speak(noteSpeech(rec.claude), { interrupt: true, force: true }); });
  // coach card: good news, the one fix, the swing thought
  const cs = coachSummary(rec, u);
  const bg = LG() === 'bg';
  $('#vCoach').innerHTML = `<div class="card coach-card">
    <div class="cc-row"><span class="cc-score ${scoreClass(rec.score)}">${scoreTxt(rec.score)}</span>
      <div class="cc-meta"><b>${rec.score == null ? (bg ? 'Частичен замах' : 'Partial swing') : (bg ? 'Оценка на движението' : 'Body-motion score')}</b>
      <span class="muted small">${m.tempo != null ? (bg ? `Замахът назад трае ${Math.round(m.tempo)} пъти колкото замахът надолу. Добре е ${['chip', 'pitch', 'bunker'].includes(rec.shot) ? 2 : 3} пъти.` : `Your backswing takes ${Math.round(m.tempo)} times as long as your downswing. Good is ${['chip', 'pitch', 'bunker'].includes(rec.shot) ? 2 : 3} times.`) : ''}</span></div></div>
    ${cs.good.length ? `<div class="cc-good">${cs.good.map(g => `<div>✅ ${esc(g)}</div>`).join('')}</div>` : ''}
    ${cs.fix ? `<div class="cc-fix"><div class="cc-k">${bg ? 'Поправете първо' : 'Fix this first'}</div><b>${esc(cs.fix.title)}</b><div class="small">${esc(cs.fix.line)}</div>
      <div class="fault-cue">“${esc(cs.fix.cue)}”</div></div>` : `<div class="cc-good">👏 ${esc(say(LG(), rec.partial && rec.partial.address === true ? 'walkPartial' : 'walkGood'))}</div>`}
    ${(() => { const r = rec.shankRisk || shankRisk(rec.view, m, rec); return r ? `<div class="small shank-${r.level}" style="margin:6px 0">⚠︎ ${esc(shankRiskText(r, u))}</div>` : ''; })()}
    <div class="small muted">${bg ? 'Камерата вижда тялото, не лицето на стика и топката. Отбележете как тръгна топката: така научавам какво причинява вашите пропуски.' : 'The camera sees your body, not the club face or the ball. Tap how the shot went: that is how I learn what causes your misses.'}</div>
    <div class="pu-row" style="margin-top:6px"><span class="muted small">${bg ? 'Стик' : 'Club'}</span><select id="vClub">${['', ...CLUBS].map(c => `<option value="${c}" ${rec.club === c ? 'selected' : ''}>${c ? esc(clubName(c, LG())) : '–'}</option>`).join('')}</select>
      <span class="muted small" id="vCarry">${rec.club ? `${bg ? 'обичайно за 20 хендикап' : 'usual for a 20 handicap'} ≈ ${TYPICAL_CARRY[rec.club]} m` : ''}</span>
      <span class="muted small">${bg ? 'Удар' : 'Shot'}</span><select id="vShot">${SHOTS.filter(k => k !== 'auto').map(k => `<option value="${k}" ${(rec.shot || 'full') === k ? 'selected' : ''}>${esc(shotName(k))}</option>`).join('')}</select></div>
    <div class="filters tight" id="vRes" style="margin:6px 0"></div>
    <button class="btn primary wide" id="vWalk">🎙 ${bg ? 'Обясни ми замаха с глас' : 'Coach me through this swing'}</button>
    <button class="btn secondary wide" id="vReport">📋 ${bg ? 'Пълен доклад от треньора' : 'Full coach report'}</button>
    ${cs.fix ? `<button class="btn wide" id="vLesson">${bg ? 'Урок: как да го поправя' : 'Lesson: how to fix it'}</button>` : ''}
  </div>`;
  resultChips($('#vRes'), rec);
  // lessons from top teachers for this swing's faults, shot type and club
  const ls = lessonsFor(rec, { group: clubGroup(rec.club) });
  if (ls.length) {
    const lg = LG(), wrap = document.createElement('details'); wrap.className = 'card lessons';
    wrap.innerHTML = `<summary>📚 ${bg ? `Уроци от топ треньори (${ls.length})` : `Lessons from top teachers (${ls.length})`}</summary>` + ls.map((l, i) => { const T = l[lg] || l.en; return `<div class="lesson"><b>${esc(T.title)}</b> <span class="muted small">· ${esc(l.coach)}, ${esc(l.src)}</span><ol class="small">${T.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol><button class="btn small" data-say="${i}">🔊 ${bg ? 'Чуй' : 'Listen'}</button></div>`; }).join('')
      + `<div class="muted small">${bg ? 'Уроците са преразказани с прости думи. Търсете оригиналите по името на треньора.' : 'Lessons retold in plain words. Look up the originals by the teacher’s name.'}</div>`;
    $('#vCoach').appendChild(wrap);
    wrap.querySelectorAll('[data-say]').forEach(b => b.onclick = () => { const l = ls[+b.dataset.say], T = l[lg] || l.en; unlockVoice(); speak([T.title, ...T.steps].join(' '), { interrupt: true, force: true }); });
  }
  $('#vShot').onchange = async e => { rec.shot = e.target.value; rec.shotPick = rec.shot; await rejudge(rec); };
  $('#vClub').onchange = async e => { rec.club = e.target.value || null; await rejudge(rec); $('#vCarry').textContent = rec.club ? `${bg ? 'обичайно за 20 хендикап' : 'usual for a 20 handicap'} ≈ ${TYPICAL_CARRY[rec.club]} m` : ''; };
  $('#vReport').onclick = () => openReport({ metrics: rec.metrics, faults: rec.faults, n: 1 }, false);
  $('#vWalk').onclick = () => (W.on ? stopWalk() : coachWalk());
  $('#vLesson')?.addEventListener('click', () => openLesson(cs.fix.id));
  // partial / skipped
  $('#vSummary').innerHTML = rec.partial || (rec.skipped && rec.skipped.length) ? `<div class="card alert small"><b>${rec.partial ? (bg ? 'Частичен замах' : 'Partial swing') : (bg ? 'Някои проверки са пропуснати' : 'Some checks skipped')}</b>${rec.partial ? `: ${[rec.partial.address === 'approx' ? (bg ? 'снимането започна при началото на замаха' : 'filming started at the takeaway (first frame used as address)') : rec.partial.address ? (bg ? 'стойката не е заснета' : 'the address / start of the backswing was not filmed') : '', rec.partial.finish ? (bg ? 'финалът не е заснет' : 'the finish was not filmed') : ''].filter(Boolean).join(', ')}.` : ''}
      ${rec.skipped && rec.skipped.length ? `<div class="muted">${bg ? 'Не е проверено' : 'Not checked'}: ${rec.skipped.map(esc).join('; ')}.</div>` : ''}
      <div class="muted">${bg ? 'Съвет: пуснете записа преди стойката и го оставете до финала, с цялото тяло в кадър.' : 'Tip: start filming before you settle at address and keep it running through the finish, with your whole body in view.'}</div></div>` : '';
  // all faults
  if (!rec.faults.length) $('#vFaults').innerHTML = `<div class="card muted">${bg ? 'Няма грешки в заснетата част.' : 'No faults in the part that was filmed.'}</div>`;
  else $('#vFaults').innerHTML = rec.faults.map((f, i) => {
    const F = FT(f.id);
    const cls = f.severity > 0.6 ? 'sev-high' : f.severity < 0.25 ? 'sev-low' : '';
    return `<div class="fault ${cls}" data-id="${f.id}">
      <div class="fault-title"><span>${i === 0 ? '① ' : ''}${esc(F.title)}</span>${F.shank ? `<span class="badge-shank">${bg ? 'РИСК ОТ ШАНК' : 'SHANK RISK'}</span>` : ''}</div>
      <div class="fault-cue">“${esc(F.cue)}”</div>
      <div class="why">${esc(F.why)}</div>
      <div class="fault-actions"><button class="btn small" data-act="show">${bg ? 'Покажи' : 'Show me'}</button><button class="btn small primary" data-act="coach">🎙 ${bg ? 'Урок' : 'Lesson'}</button></div></div>`;
  }).join('');
  $$('#vFaults .fault').forEach(el => {
    el.querySelector('[data-act=show]').onclick = () => {
      V.fault = el.dataset.id; seekTo(rec.seg.times[FAULT_PHASE[el.dataset.id]] ?? rec.seg.times.impact);
      $('#vStage').scrollIntoView({ behavior: 'smooth' });
      speak(FT(el.dataset.id).why, { interrupt: true, force: true });
    };
    el.querySelector('[data-act=coach]').onclick = () => openLesson(el.dataset.id);
  });
  // measurements grouped by position, in real units; tap a row for the plain explanation
  const faultKeys = new Set(rec.faults.flatMap(f => (FAULT_LINK[f.id] || [0, []])[1]));
  let html = '';
  for (const [g, keys] of GROUPS) {
    const ks = keys.filter(k => Number.isFinite(m[k]));
    if (!ks.length) continue;
    html += `<div class="mgroup">${esc(posName(g))}</div><table class="mtable">` + ks.map(k => {
      const ms = metricStatus(k, m[k]), st = faultKeys.has(k) && ms !== 'good' ? 'bad' : ms;
      return `<tr data-k="${k}"><td><span class="dot ${st}"></span>${esc(metricName(k, LG()))}</td><td class="v">${esc(fmtMetric(k, m[k], u))}</td><td class="i">${esc(fmtIdeal(k, u))}</td></tr>
        <tr class="mexp hidden" data-exp="${k}"><td colspan="3">${esc(metricWhat(k, LG()))}</td></tr>`;
    }).join('') + '</table>';
  }
  $('#vMetrics').innerHTML = html + `<p class="muted small">${bg ? 'Натиснете ред за обяснение. Сантиметрите са изчислени от ръста ви' : 'Tap a row for a plain explanation. Centimetres are worked out from your height'} (${u.heightCm} cm). ${rec.view === 'face-on' ? (bg ? 'Снимайте и отзад (по линията), за да проверя причините за шанк.' : 'Film down-the-line too, to check the shank causes.') : (bg ? 'Снимайте и отпред, за да проверя плъзгането и завъртането.' : 'Film face-on too, to check sway and turn.')}</p>`;
  $$('#vMetrics tr[data-k]').forEach(tr => tr.onclick = () => {
    const ex = $(`#vMetrics tr[data-exp="${tr.dataset.k}"]`); ex.classList.toggle('hidden');
    if (!ex.classList.contains('hidden')) speak(`${metricName(tr.dataset.k, LG())}. ${fmtMetric(tr.dataset.k, m[tr.dataset.k], { ...u, speech: true })}. ${metricWhat(tr.dataset.k, LG())}`, { interrupt: true, force: true });
  });
}

// ---- voice health check: tell the golfer what to change if no sound comes out ----
const VTIP = {
  en: 'I can not play the voice. Check: 1) silent mode is off (ring switch or Action button), 2) the volume is up, 3) iPhone Settings > Accessibility > Spoken Content > Voices: download a voice. Enhanced or Premium voices sound much more natural.',
  bg: 'Не мога да пусна гласа. Проверете: 1) тихият режим е изключен (бутона отстрани), 2) звукът е усилен, 3) Настройки на iPhone > Достъпност > Изговорено съдържание > Гласове: изтеглете глас. Подобрените (Enhanced/Premium) гласове звучат много по-естествено.',
};
let vtipShown = 0;
function voiceCheck(force = false) {
  const st = voiceStatus();
  if ((st.ok === false || force) && Date.now() - vtipShown > 60000) { vtipShown = Date.now(); toast(VTIP[LG()] || VTIP.en, 9000); }
  return st;
}
document.addEventListener('pointerdown', () => unlockVoice(), { once: true, capture: true });

// ---- voice walkthrough: stop at each position, show + say what happens there ----
const W = { on: false, token: 0 };
function caption(text) { const c = $('#vCaption'); c.textContent = text || ''; c.classList.toggle('hidden', !text); }
function playTo(t) {
  return new Promise(res => {
    if (vv.currentTime >= t - 0.02) { seekTo(t); return res(); }
    const rate = Math.max(0.1, Math.min(1, (t - vv.currentTime) / 2.5)); // each move takes ~2.5 s, in slow motion
    const from = vv.currentTime;
    let done = false;
    const finish = () => { if (done) return; done = true; vv.pause(); res(); };
    vv.playbackRate = rate; vv.play().catch(finish);
    const tick = () => {
      if (done) return;
      if (!W.on || vv.currentTime >= t - 0.02 || vv.ended) return finish();
      if (vv.paused && vv.currentTime > from + 0.01) return finish(); // stopped by something else
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    setTimeout(finish, (t - from) / rate * 1000 + 1500);
  });
}
// speak a line and keep it on screen long enough to read, even if the voice is off or fails
async function sayLine(text) {
  const t0 = performance.now();
  await speak(text, { force: true });
  const minMs = text.split(/\s+/).length * 300 + 600;
  const left = minMs - (performance.now() - t0);
  if (left > 0) await new Promise(r => setTimeout(r, left));
}
async function coachWalk() {
  const rec = V.rec; if (!rec) return;
  stopSpeaking(); unlockVoice();
  const my = ++W.token; W.on = true;
  $('#vWalk').textContent = LG() === 'bg' ? '■ Спри' : '■ Stop';
  $('#vStage').scrollIntoView({ behavior: 'smooth' });
  const steps = narrate(rec, U());
  const alive = () => W.on && W.token === my && V.rec === rec;
  seekTo(rec.start || 0);
  caption(say(LG(), 'walkIntro'));
  await sayLine(say(LG(), rec.partial && rec.partial.address === true ? 'walkPartial' : 'walkIntro'));
  voiceCheck();
  for (const st of steps) {
    if (!alive()) break;
    const t = st.pos === 'rhythm' ? null : rec.seg.times[st.pos];
    if (t != null) { V.fault = null; await playTo(t); if (!alive()) break; seekTo(t); }
    for (const line of st.lines) {
      if (!alive()) break;
      caption(`${posName(st.pos)}: ${line}`);
      await sayLine(line);
    }
  }
  if (alive()) {
    const cs = coachSummary(rec, U());
    const end = cs.fix ? say(LG(), 'walkFix', cs.fix.title, cs.fix.cue) : say(LG(), 'walkGood');
    caption(end);
    await sayLine(end);
  }
  if (W.token === my) stopWalk();
}
function stopWalk() { W.on = false; W.token++; stopSpeaking(); caption(''); try { vv.pause(); vv.playbackRate = V.speed; } catch {} if ($('#vWalk')) $('#vWalk').textContent = `🎙 ${LG() === 'bg' ? 'Обясни ми замаха с глас' : 'Coach me through this swing'}`; }

$('#vClose').onclick = () => { stopWalk(); closeCompare(); setDrawMode(null); cancelAnimationFrame(V.raf); clearTimeout(V.idleT); V.scrollBack = true; if ($('#tab-library').classList.contains('active')) setTimeout(() => renderLibrary(), 0); vv.pause(); vv.removeAttribute('src'); vv.load(); if (V.url) URL.revokeObjectURL(V.url); V.rec = null; $('#viewer').classList.add('hidden'); stopSpeaking(); };
$('#vPlay').onclick = () => {
  if (vv.paused) { vv.playbackRate = V.speed; vv.play(); if (C.rec) { v2.playbackRate = V.speed; v2.play().catch(() => {}); } $('#vPlay').textContent = ui('pause'); }
  else { vv.pause(); v2.pause(); $('#vPlay').textContent = ui('play'); }
};
$('#vPrev').onclick = () => { seekTo(vv.currentTime - 1 / 30); if (C.rec) v2.currentTime = Math.max(0, v2.currentTime - 1 / 30); };
$('#vNext').onclick = () => { seekTo(vv.currentTime + 1 / 30); if (C.rec) v2.currentTime += 1 / 30; };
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
$('#vShareVid').onclick = () => shareVideoAdvice(V.rec);
// slow-motion clip with the skeleton, lines and the coach's advice burnt in, plus an advice card

// A plain-text sheet that goes WITH the shared video, so a coach (or a friend) sees everything
// the app measured and said, and can score the analysis and send it back.
function swingAnalysisText(rec) {
  const bg = LG() === 'bg', u = U(), m = rec.metrics || {}, L = [];
  const RT = RESULT_TEXT[LG()] || RESULT_TEXT.en;
  const r = rec.shankRisk ?? shankRisk(rec.view, m, rec);
  const sec = v => v == null ? '–' : (bg ? v.toFixed(2).replace('.', ',') : v.toFixed(2));
  const rule = '────────────────────────────────';
  L.push(bg ? 'АНАЛИЗ НА ЗАМАХА · Swing Coach' : 'GOLF SWING ANALYSIS · Swing Coach', rule);
  L.push(`${bg ? 'Голфър' : 'Golfer'}: ${me().name} · ${settings.hand === 'L' ? (bg ? 'ляв' : 'left-handed') : (bg ? 'десен' : 'right-handed')} · ${settings.heightCm} cm`);
  L.push(`${bg ? 'Дата' : 'Date'}: ${new Date(rec.createdAt).toLocaleString()} · ${bg ? 'Камера' : 'Camera'}: ${rec.view === 'face-on' ? (bg ? 'отпред (face-on)' : 'face-on') : (bg ? 'отзад по линията (DTL)' : 'down-the-line (DTL)')}${rec.ts > 1 ? ` · slow-mo ${rec.ts}×` : ''}${rec.partial ? (bg ? ' · частичен запис' : ' · part of the swing only') : ''}`);
  L.push(`${bg ? 'Стик' : 'Club'}: ${rec.club || '–'} · ${bg ? 'Резултат от удара (от голфъра)' : 'Shot result (tagged by the golfer)'}: ${rec.result && rec.result.length ? rec.result.map(k => RT[k]).join(', ') : '–'}`);
  L.push(`${bg ? 'Оценка на движението на тялото' : 'Body-motion score'}: ${scoreTxt(rec.score)}/100 ${bg ? '(само как се движи тялото, не полета на топката)' : '(how the body moves only, not the ball flight)'}`);
  if (r != null) L.push(shankRiskText(r, u));
  L.push('', bg ? 'ПОЗИЦИИ (секунди във видеото)' : 'KEY POSITIONS (seconds in the video)');
  L.push('  ' + POSITIONS.filter(([k]) => rec.seg.times[k] != null).map(([k]) => `${posName(k)} ${sec(rec.seg.times[k])}`).join(' · '));
  L.push('', bg ? 'ГРЕШКИ (най-важната първа)' : 'FAULTS FOUND (most important first)');
  if (!rec.faults.length) L.push(bg ? '  Няма големи грешки.' : '  No big faults.');
  rec.faults.forEach((f, i) => {
    const F = FT(f.id);
    L.push(`  ${i + 1}. ${F.title} · ${bg ? 'сила' : 'severity'} ${Math.round(f.severity * 100)}%`);
    L.push(`     ${bg ? 'Защо' : 'Why'}: ${F.why}`);
    L.push(`     ${bg ? 'Мисъл' : 'Cue'}: “${F.cue}”`);
    if (i < 3 && F.steps) F.steps.forEach(st => L.push(`     – ${st}`));
    if (i < 3 && F.drill) L.push(`     ${bg ? 'Упражнение' : 'Drill'}: ${F.drill}`);
  });
  const cs = coachSummary(rec, u);
  if (cs.good.length) { L.push('', bg ? 'КАКВО Е ДОБРЕ' : 'WHAT IS GOOD'); cs.good.forEach(g => L.push(`  ✓ ${g}`)); }
  L.push('', bg ? 'ВСИЧКИ ИЗМЕРВАНИЯ (стойност · идеално · оценка)' : 'ALL MEASUREMENTS (value · ideal · status)');
  const mark = { good: bg ? 'добре' : 'OK', warn: bg ? 'близо' : 'close', bad: bg ? 'извън' : 'OUT', na: '' };
  for (const [g, keys] of GROUPS) {
    const ks = keys.filter(k => Number.isFinite(m[k])); if (!ks.length) continue;
    L.push(`  ${posName(g).toUpperCase()}`);
    for (const k of ks) L.push(`    ${metricName(k, LG())}: ${fmtMetric(k, m[k], u)} · ${fmtIdeal(k, u) || '–'} · ${mark[metricStatus(k, m[k])] || ''}`);
  }
  if (rec.flight && rec.flight.ok) L.push('', `${bg ? 'Полет на топката (начало)' : 'Ball flight (start)'}: ${flightLabel(rec.flight.dirDeg, LG())} · ${Math.abs(rec.flight.dirDeg).toFixed(0)}°${rec.flight.src === 'tap' ? (bg ? ' (отбелязано ръчно)' : ' (marked by hand)') : ''}`);
  if (rec.claude) L.push('', ...noteLines(rec.claude, LG()));
  L.push('', bg ? 'КАК Е ИЗМЕРЕНО' : 'HOW THIS WAS MEASURED');
  L.push(bg ? '  AI проследява 33 точки на тялото от едно видео (2D). Стикът и топката не се проследяват. Сантиметрите са от ръста. Ъглите от една камера са приблизителни.'
            : '  AI tracks 33 body points in one video (2D). The club and the ball are not tracked. Centimetres come from the golfer\'s height. Angles from one camera are approximate.');
  L.push('', rule, bg ? 'ОЦЕНКА ОТ ТРЕНЬОР (попълнете и върнете)' : 'COACH REVIEW (please fill in and send back)');
  L.push(bg ? '  Съгласен ли сте с грешка №1? Да / Не / Отчасти:' : '  Do you agree with fault #1? Yes / No / Partly:');
  L.push(bg ? '  Коя е истинската главна грешка?' : '  What is the real main fault?');
  L.push(bg ? '  Пропусната грешка?' : '  Any fault the app missed?');
  L.push(bg ? '  Вашата оценка на замаха (0–100):' : '  Your score for this swing (0–100):');
  L.push(bg ? '  Оценка на този анализ (1–10):' : '  Rate this analysis (1–10):');
  L.push(bg ? '  Бележки:' : '  Notes:');
  L.push('', `Swing Coach ${APP_VERSION} · engine ${ENGINE_VERSION}`);
  return L.join('\n');
}

async function shareVideoAdvice(rec) {
  const bg = LG() === 'bg', u = U();
  busy(bg ? 'Правя видеото…' : 'Making the video…', 0);
  let v, url;
  try {
    const blob = await store.getVideo(rec.id);
    // the source video must be ON SCREEN: iPhone Safari does not draw frames of a hidden video
    // (the shared file then had only the skeleton and text)
    const host = $('#busyVideo'); host.classList.remove('hidden');
    url = URL.createObjectURL(blob); v = makeVideo(url, host); await loaded(v);
    host.style.width = `min(100%, ${(42 * v.videoWidth / v.videoHeight).toFixed(1)}vh)`;
    $('#busyOverlay').getContext('2d').clearRect(0, 0, $('#busyOverlay').width, $('#busyOverlay').height);
    const cs = coachSummary(rec, u), r = rec.shankRisk || shankRisk(rec.view, rec.metrics, rec);
    const tops = rec.faults.slice(0, 3).map(f => FT(f.id));
    const top = `${scoreTxt(rec.score)} · ${viewShort(rec.view)}${rec.club ? ' · ' + rec.club : ''} · ${bg ? 'ритъм' : 'rhythm'} ${rec.metrics.tempo != null ? fmtMetric('tempo', rec.metrics.tempo, u) : '–'}`;
    const t0 = rec.start || 0, t1 = rec.frames[rec.frames.length - 1].t + 0.1;
    const lwOf = w => Math.max(3, w / 200);
    const out = await renderShareVideo({
      video: v, t0, t1, slow: 2,
      draw: (ctx, t, w, h) => {
        if (rec.seg.address != null) drawRefs(ctx, rec.frames[p1(rec)].lm, w, h, rec.view, rec.shaft?.edges);
        const i = nearestFrame(rec.frames, t);
        if (i != null && Math.abs(rec.frames[i].t - t) < 0.15 * (rec.ts || 1)) drawSkeleton(ctx, rec.frames[i].lm, w, h, { width: lwOf(w), highlight: tops[0] ? FAULT_PARTS[rec.faults[0].id] || [] : [] });
        let pos = ''; for (const [k] of POSITIONS) if (rec.seg.times[k] != null && Math.abs(rec.seg.times[k] - t) < 0.06 * (rec.ts || 1)) pos = posName(k);
        drawBar(ctx, w, h, pos ? `${top} · ${pos}` : top, cs.fix ? `${cs.fix.title}: “${cs.fix.cue}”` : (bg ? 'Без големи грешки' : 'No big faults'));
      },
      card: {
        title: cs.fix ? cs.fix.title : (bg ? 'Добър замах' : 'Good swing'),
        lines: [
          ...(cs.fix ? [cs.fix.line, `“${cs.fix.cue}”`] : []),
          ...tops.slice(cs.fix ? 1 : 0).map(F => `• ${F.title}: ${F.cue}`),
          ...(r ? [shankRiskText(r, u)] : []),
          ...(cs.good.slice(0, 2).map(g => `✓ ${g}`)),
        ],
        foot: `Swing Coach · ${new Date(rec.createdAt).toLocaleDateString()}`,
      },
      onProgress: p => busy(bg ? `Правя видеото… ${Math.round(p * 100)}%` : `Making the video… ${Math.round(p * 100)}%`, p),
    });
    const text = [top, cs.fix ? `${cs.fix.title}. ${cs.fix.line} “${cs.fix.cue}”` : '', ...tops.slice(1).map(F => `• ${F.title}: ${F.cue}`), r ? shankRiskText(r, u) : ''].filter(Boolean).join('\n');
    const stem = `swing-${new Date(rec.createdAt).toISOString().slice(0, 16).replace(/[:T]/g, '-')}`;
    const file = new File([out], `${stem}.mp4`, { type: 'video/mp4' });
    const sheet = new File([swingAnalysisText(rec)], `${stem}-analysis.txt`, { type: 'text/plain' });
    shareFileWithTap(file, out, null, { text, extra: [sheet], msg: bg ? `Видеото и пълният анализ са готови (${fmtBytes(out.size)}). Натиснете „Изпрати“.` : `Video and full analysis ready (${fmtBytes(out.size)}). Tap Send.` });
  } catch (e) { unbusy(); toast((bg ? 'Видеото не стана: ' : 'Could not make the video: ') + e.message, 4000); }
  finally { try { v?.remove(); } catch {} $('#busyVideo').classList.add('hidden'); if (url) setTimeout(() => URL.revokeObjectURL(url), 60000); }
}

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
      if (rec.seg.address != null) drawRefs(ctx, rec.frames[p1(rec)].lm, c.width, c.height, rec.view, rec.shaft?.edges);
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
  lines.push('', 'Detected faults: ' + (rec.faults.map(f => `${faultText(f.id, 'en').title} (severity ${f.severity})`).join('; ') || 'none'));
  if (rec.skipped && rec.skipped.length) lines.push('Not measured (not in the video): ' + rec.skipped.join('; '));
  return lines.join('\n');
}

// ---------------- full coach report ----------------
const RP = { rep: null };
function openReport(input, session) {
  const u = U(), bg = LG() === 'bg';
  const rep = coachReport(input, { ...u, session });
  RP.rep = rep;
  $('#rTitle').textContent = rep.title;
  $('#rRead').textContent = bg ? '🔊 Прочети ми го' : '🔊 Read it to me';
  let h = '<div class="rep">';
  if (rep.insights) h += `<h3>${esc(rep.insights.heading)}</h3><div class="root" style="background:#10261b;border-color:#1f5a3a">${rep.insights.lines.map(l => `<p style="margin:4px 0">${esc(l)}</p>`).join('')}</div>
    ${rep.insights.bestIds.length ? `<div class="fault-actions">${rep.insights.bestIds.map((id, i) => `<button class="btn small" data-best="${id}">${esc(rep.insights.modelLabel)}${rep.insights.bestIds.length > 1 ? ' ' + (i + 1) : ''}</button>`).join('')}</div>` : ''}`;
  if (rep.chain.length) h += `<h3>${esc(rep.headings.chain)}</h3><ol>${rep.chain.map(c => `<li>${esc(c)}</li>`).join('')}</ol>`;
  h += `<h3>${esc(rep.headings.root)}</h3><div class="root">${esc(rep.root)}</div>`;
  if (rep.plan.length) h += `<h3>${esc(rep.headings.plan)}</h3>` + rep.plan.map(p => `<div class="week"><span class="wk">${esc(p.week)}</span><b>${esc(p.title)}</b><ul>${p.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>
    ${p.id ? `<button class="btn small" data-lesson="${p.id}">🎙 ${bg ? 'Урок' : 'Lesson'}</button>` : ''}</div>`).join('');
  if (rep.targets.length) h += `<h3>${esc(rep.headings.targets)}</h3><table><tr><th></th><th>${bg ? 'Сега' : 'Now'}</th><th>${bg ? 'Цел' : 'Target'}</th></tr>${rep.targets.map(t => `<tr><td>${esc(t.name)}</td><td><b>${esc(t.now)}</b></td><td>${esc(t.target)}</td></tr>`).join('')}</table>`;
  $('#rBody').innerHTML = h + '</div>';
  $$('#rBody [data-lesson]').forEach(b => b.onclick = () => openLesson(b.dataset.lesson));
  $$('#rBody [data-best]').forEach(b => b.onclick = () => { stopSpeaking(); $('#report').classList.add('hidden'); openViewer(b.dataset.best); });
  const w1 = rep.plan.find(p => p.id);
  $('#rPractice').style.display = w1 ? '' : 'none';
  $('#rPractice').textContent = bg ? 'Тренирай седмица 1 сега' : 'Practice week 1 now';
  $('#rPractice').onclick = () => { settings.focus = w1.id; saveSettings(); $('#rClose').onclick(); $('#vClose').onclick(); showTab('record'); if (!L.on) startCamera(); };
  $('#report').classList.remove('hidden'); $('#report .sheet-body').scrollTop = 0;
}
$('#rRead').onclick = () => { stopSpeaking(); unlockVoice(); if (RP.rep) speak(RP.rep.speech, { force: true }).then(() => voiceCheck()); };
$('#rClose').onclick = () => { stopSpeaking(); $('#report').classList.add('hidden'); };

// ---------------- voice lesson ----------------
const LS = { items: [], i: 0, auto: false, fault: null };
function openLesson(id) {
  stopSpeaking();
  const F = FT(id);
  LS.fault = F; LS.i = 0; LS.auto = false;
  LS.items = [
    { h: say(LG(), 'whatHappens'), t: F.why },
    ...(F.steps || []).map((x, i) => ({ h: say(LG(), 'stepLabel', i + 1, F.steps.length), t: x })),
    { h: say(LG(), 'drill'), t: F.drill },
    ...(F.cue ? [{ h: say(LG(), 'thought'), t: say(LG(), 'hitFive', F.cue) }] : []),
  ];
  $('#lTitle').textContent = F.title;
  $('#lPractice').style.display = FAULT_BY_ID[id] ? '' : 'none';
  $('#lesson').classList.remove('hidden');
  renderLesson(true);
}
function renderLesson(doSay) {
  const it = LS.items[LS.i];
  $('#lProg').innerHTML = LS.items.map((_, i) => `<i class="${i <= LS.i ? 'on' : ''}"></i>`).join('');
  $('#lHead').textContent = it.h; $('#lText').textContent = it.t;
  $('#lNext').textContent = LS.i === LS.items.length - 1 ? ui('done') : ui('next');
  if (doSay) speak((LS.i === 0 ? say(LG(), 'lessonIntro', LS.fault.title) + ' ' : '') + it.t, { interrupt: true, force: true }).then(() => {
    if (LS.auto && LS.i < LS.items.length - 1 && !$('#lesson').classList.contains('hidden')) setTimeout(() => { if (LS.auto) { LS.i++; renderLesson(true); } }, 900);
    else LS.auto = false, $('#lAuto').textContent = ui('auto');
  });
}
$('#lNext').onclick = () => { LS.auto = false; if (LS.i < LS.items.length - 1) { LS.i++; renderLesson(true); } else $('#lClose').onclick(); };
$('#lBack').onclick = () => { LS.auto = false; if (LS.i > 0) { LS.i--; renderLesson(true); } };
$('#lRepeat').onclick = () => { LS.auto = false; renderLesson(true); };
$('#lAuto').onclick = () => {
  if (LS.auto) { LS.auto = false; stopSpeaking(); $('#lAuto').textContent = ui('auto'); return; }
  LS.auto = true; $('#lAuto').textContent = ui('stopV'); renderLesson(true);
};
$('#lClose').onclick = () => { LS.auto = false; stopSpeaking(); $('#lesson').classList.add('hidden'); };
$('#lPractice').onclick = () => {
  settings.focus = LS.fault.id; saveSettings();
  $('#lClose').onclick(); $('#vClose').onclick(); showTab('record');
  toast(`Practice focus: ${LS.fault.title}. I'll tell you when you get it right.`, 4000);
  if (!L.on) startCamera();
};

// ---------------- coach tab ----------------
const CT = {
  en: { focus: 'Current practice focus', fixed: (a, b) => `Fixed in ${a} of your last ${b} focus swings`, noFocus: 'No focus swings recorded yet', clear: 'Clear focus',
    welcome: 'Welcome', firstTitle: "Let's see your swing first", firstText: 'Record 5–10 swings from <b>face-on</b> and 5–10 from <b>down-the-line</b>. Then I pick the one thing that helps you most, and I talk you through the fix, step by step.', start: 'Start recording',
    good: 'Looking good', noRec: n => `No repeating faults in your last ${n} swings`, keep: 'Keep recording. Try the other camera angle to check more things.',
    prio: 'Your #1 priority', seen: (a, b) => `Seen in ${a} of your last ${b} swings`, shank: 'SHANK CAUSE', talk: '🎙 Talk me through the fix', next: 'Next on the list', of: (a, b) => `${a} of ${b} swings`, lesson: '🎙 Lesson',
    dtlT: 'To find the shank cause, I need the down-the-line view.', dtlP: 'A shank happens when the neck of the club gets closer to the ball. The causes are: you stand too close or too far, your hips move toward the ball, or your hands move out. I see these best from behind. Put the phone behind your hands, pointing at the target, and record a few swings.',
    always: 'Always useful', grip: 'Grip check', gripT: 'The camera cannot see your fingers well. So we check the grip together.', gripB: '🎙 Grip lesson', play: '▶ Play your last swing with voice' },
  bg: { focus: 'Текуща цел на тренировката', fixed: (a, b) => `Поправено в ${a} от последните ${b} замаха`, noFocus: 'Още няма записани замахи с тази цел', clear: 'Изчисти целта',
    welcome: 'Добре дошли', firstTitle: 'Първо да видим замаха ви', firstText: 'Запишете 5–10 замаха <b>отпред</b> и 5–10 <b>отзад (по линията)</b>. После ще избера едно нещо, което ще ви помогне най-много, и ще ви преведа през поправката стъпка по стъпка.', start: 'Започни запис',
    good: 'Изглежда добре', noRec: n => `Няма повтарящи се грешки в последните ${n} замаха`, keep: 'Продължете да записвате. Опитайте и другия ъгъл на камерата.',
    prio: 'Приоритет №1', seen: (a, b) => `Видяно в ${a} от последните ${b} замаха`, shank: 'ПРИЧИНА ЗА ШАНК', talk: '🎙 Преведи ме през поправката', next: 'Следващо в списъка', of: (a, b) => `${a} от ${b} замаха`, lesson: '🎙 Урок',
    dtlT: 'За да намеря причината за шанка, ми трябва изглед отзад (по линията).', dtlP: 'Шанк се получава, когато шийката на стика се приближи до топката. Причините са: стоите твърде близо или твърде далече, тазът тръгва към топката, или ръцете излизат навън. Виждам ги най-добре отзад. Сложете телефона зад ръцете си, насочен към целта, и запишете няколко замаха.',
    always: 'Винаги полезно', grip: 'Проверка на хвата', gripT: 'Камерата не вижда добре пръстите. Затова ще проверим хвата заедно.', gripB: '🎙 Урок за хвата', play: '▶ Пусни последния замах с глас' },
};
async function renderCoach() {
  const c = CT[LG()] || CT.en;
  const all = await mySwings();
  const recentDay = all[0]?.day;
  let pool = all.filter(s => s.day === recentDay);
  if (pool.length < 5) pool = all.slice(0, 20);
  const pr = sessionPriority(pool);
  let html = '';
  if (settings.focus && FAULT_BY_ID[settings.focus]) {
    const F = FT(settings.focus);
    const withFocus = all.filter(s => s.focus === settings.focus).slice(0, 10);
    const fixed = withFocus.filter(s => !s.faults.some(f => f.id === settings.focus)).length;
    html += `<div class="card"><div class="kicker muted small">${c.focus}</div><b>${esc(F.title)}</b>
      <div class="muted small">${withFocus.length ? c.fixed(fixed, withFocus.length) : c.noFocus}</div>
      <button class="btn small" id="clearFocus" style="margin-top:8px">${c.clear}</button></div>`;
  }
  if (!all.length) {
    html += `<div class="card priority"><div class="kicker">${c.welcome}</div><h3>${c.firstTitle}</h3><p>${c.firstText}</p>
      <button class="btn primary" id="goRecord">${c.start}</button></div>`;
  } else if (!pr.length) {
    html += `<div class="card priority"><div class="kicker">${c.good}</div><h3>${esc(c.noRec(pool.length))}</h3><p>${c.keep}</p></div>`;
  } else {
    const F = FT(pr[0].id);
    html += `<div class="card priority"><div class="kicker">${c.prio}</div><h3>${esc(F.title)}</h3>
      <p class="muted">${esc(c.seen(pr[0].count, pool.length))}${F.shank ? ` · <span class="badge-shank">${c.shank}</span>` : ''}</p>
      <p>${esc(F.why)}</p><p class="fault-cue">“${esc(F.cue)}”</p>
      <button class="btn primary wide" data-lesson="${F.id}">${c.talk}</button></div>`;
    if (pr.length > 1) {
      html += `<h3>${c.next}</h3>` + pr.slice(1, 5).map(p => {
        const G = FT(p.id);
        return `<div class="fault"><div class="fault-title"><span>${esc(G.title)}</span>${G.shank ? `<span class="badge-shank">${c.shank}</span>` : ''}</div>
        <div class="muted small">${esc(c.of(p.count, pool.length))}</div><div class="fault-actions"><button class="btn small" data-lesson="${G.id}">${c.lesson}</button></div></div>`;
      }).join('');
    }
  }
  if (all.length) html += `<button class="btn primary wide" id="sessReport">📋 ${LG() === 'bg' ? `Пълен доклад: последните ${pool.length} замаха` : `Full coach report: your last ${pool.length} swings`}</button>
    <button class="btn secondary wide" id="playLast">${c.play}</button>`;
  const dtl = all.filter(s => s.view === 'down-the-line').length;
  if (all.length && dtl < 3) html += `<div class="card alert"><b>${c.dtlT}</b><p class="small">${c.dtlP}</p></div>`;
  // your real shots: results tapped after each swing, and what the misses have in common
  if (all.length) {
    const bg = LG() === 'bg', RT = RESULT_TEXT[LG()] || RESULT_TEXT.en, st = resultStats(all);
    const mp = missPatterns(all, ['shank', 'right'], U());
    html += `<div class="card"><div class="kicker muted small">${bg ? 'Вашите удари' : 'Your shots'}</div>`;
    if (!st.n) html += `<p class="small">${bg ? 'След всеки замах натиснете как тръгна топката (Добър, Шанк, Надясно…). След 3 добри и 3 шанка/надясно ще ви покажа какво е различно в тялото ви при пропуските.' : 'After each swing, tap how the shot went (Good, Shank, Right…). After 3 good shots and 3 shanks/rights I show what your body does differently on the misses.'}</p>`;
    else {
      html += `<p class="small">${Object.entries(st.counts).map(([k, n]) => `${RT[k]} ${n}`).join(' · ')} (${st.n})</p>`;
      if (mp.diffs.length) html += `<b>${bg ? 'При шанк/надясно тялото ви прави друго:' : 'On your shanks / shots right, your body is different:'}</b>` + mp.diffs.slice(0, 4).map(d => `<div class="small">• ${esc(d.name)}: ${esc(d.badTxt)} ${bg ? 'при пропуск, срещу' : 'on misses vs'} ${esc(d.goodTxt)} ${bg ? 'при добър удар' : 'on good shots'}</div>`).join('');
      else if (mp.good >= 3 && mp.bad >= 3) html += `<p class="small">${bg ? 'Тялото ви се движи еднакво при добрите удари и при пропуските. Причината тогава е в ръцете и лицето на стика (хватка, отворено лице, удар с петата), а камерата не вижда стика. Пробвайте урока за хватката по-долу.' : 'Your body moves the same on good shots and on misses. Then the cause is in the hands and the club face (grip, open face, heel strike), which the camera cannot see. Try the grip lesson below.'}</p>`;
      else html += `<p class="small muted">${bg ? `Още: ${Math.max(0, 3 - mp.good)} добри и ${Math.max(0, 3 - mp.bad)} шанка/надясно.` : `Still needed: ${Math.max(0, 3 - mp.good)} good and ${Math.max(0, 3 - mp.bad)} shank/right shots.`}</p>`;
    }
    // what the app learned from the tagged shots
    const M = shankModel;
    if (M && M.ok) {
      const ck = M.check || {};
      html += `<div class="small" style="margin-top:8px"><b>🧠 ${bg ? 'Вашият модел за шанк' : 'Your shank model'}</b> · ${bg ? `научен от ${M.shanks} шанка и ${M.others} други удара` : `learned from ${M.shanks} shanks and ${M.others} other shots`}</div>`
        + M.parts.map(p => `<div class="small">• ${esc(metricName(p.k, LG()))}: ${esc(fmtMetric(p.k, p.mb, U()))} ${bg ? 'при шанк, срещу' : 'on shanks vs'} ${esc(fmtMetric(p.k, p.mg, U()))}</div>`).join('')
        + `<div class="small muted">${bg ? `Проверка (всеки удар оценен с модел без него): позна ${ck.hit} от ${ck.shanks} шанка; ${ck.falseAlarms} от ${ck.others} други удара също получиха среден или висок риск. Неотбелязаните удари в ден с отбелязани шанкове се смятат за не-шанк. Рискът на всички замахи се преоценява при всяка нова отметка.` : `Check (each shot scored by a model learned without it): caught ${ck.hit} of ${ck.shanks} shanks; ${ck.falseAlarms} of ${ck.others} other shots also got medium or high risk. Untagged swings on a day with tagged shanks count as not-shank. All swings are judged again after every new tag.`}</div>`;
    } else if (M && !M.ok && M.shanks) html += `<div class="small muted" style="margin-top:8px">${bg ? `Моделът за шанк се учи от 5 шанка и 8 други удара (сега: ${M.shanks} и ${M.others}).` : `The shank model learns from 5 shanks and 8 other shots (now: ${M.shanks} and ${M.others}).`}</div>`;
    html += `</div>`;
  }
  html += `<h3>${c.always}</h3>
    <div class="fault"><div class="fault-title">${c.grip}</div><div class="muted small">${c.gripT}</div>
    <div class="fault-actions"><button class="btn small" data-lesson="grip">${c.gripB}</button></div></div>`;
  const cls = claudeSession();
  // all the lessons from top teachers, by topic
  const TOP = { en: { hands_away: 'Hands close to the body (shank)', shank: 'Shanks', early_extension: 'Early extension', stop_start: 'Rhythm and the top', rushed_transition: 'Transition', too_close: 'Setup distance', decel: 'Chipping and pitching', 'basics:bunker': 'Bunker', 'basics:driver': 'Driver' },
    bg: { hands_away: 'Ръцете близо до тялото (шанк)', shank: 'Шанкове', early_extension: 'Ранно изправяне', stop_start: 'Ритъм и горната точка', rushed_transition: 'Началото надолу', too_close: 'Разстояние до топката', decel: 'Чип и пич', 'basics:bunker': 'Бункер', 'basics:driver': 'Драйвър' } };
  const tl = TOP[LG()] || TOP.en, lg = LG();
  const lib = `<details class="card lessons"><summary>📚 ${lg === 'bg' ? 'Уроци от топ треньори (по теми)' : 'Lessons from top teachers (by topic)'}</summary>${Object.keys(tl).map(k => `<div class="lesson"><b>${esc(tl[k])}</b>${(LESSONS[k] || []).map(l => { const T = l[lg] || l.en; return `<div class="small" style="margin-top:4px"><b>${esc(T.title)}</b> <span class="muted">· ${esc(l.coach)}</span><ol>${T.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>`; }).join('')}</div>`).join('')}</details>`;
  $('#coachBody').innerHTML = sessionCard(cls, LG()) + html + lib;
  $('#coachBody .cl-say-s')?.addEventListener('click', () => { unlockVoice(); speak(sessionSpeech(cls), { interrupt: true, force: true }); });
  $$('#coachBody [data-lesson]').forEach(b => b.onclick = () => openLesson(b.dataset.lesson));
  $('#goRecord')?.addEventListener('click', () => showTab('record'));
  $('#playLast')?.addEventListener('click', async () => { await openViewer(all[0].id); coachWalk(); });
  $('#sessReport')?.addEventListener('click', () => {
    const recent = all.slice(0, 40).map(s => ({ ...s, label: new Date(s.fileDate || s.createdAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) }));
    const ins = personalInsights(recent, { lang: LG() });
    openReport({ metrics: medianMetrics(pool), faults: pr.map(p => ({ id: p.id, severity: p.avg, count: p.count })), n: pool.length, insights: ins }, true);
  });
  $('#clearFocus')?.addEventListener('click', () => { settings.focus = ''; saveSettings(); renderCoach(); });
}

// ---------------- progress tab ----------------
async function renderProgress() {
  const all = (await mySwings()).slice(0, 60).reverse();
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
  const bars = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([id, n]) => ({ label: FT(id).title, value: n, text: `${n}/${recent.length}` }));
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
  $('#setLang').value = LG(); $('#setHeight').value = settings.heightCm;
  $('#setHand').value = settings.hand; $('#setVoiceOn').value = settings.voiceOn ? '1' : '0'; $('#setCue').value = settings.cue;
  $('#setRate').value = settings.rate; $('#setCamera').value = settings.camera; $('#setFps').value = String(settings.fps);
  $('#setQuality').value = settings.quality; $('#setModel').value = settings.model;
  const vs = rankedVoices(LG());
  $('#setVoice').innerHTML = `<option value="">${LG() === 'bg' ? 'Автоматично (най-добрият)' : 'Automatic (best available)'}</option>` + vs.map(v => `<option value="${esc(v.name)}" ${v.name === settings.voiceName ? 'selected' : ''}>${esc(v.name)} · ${esc(v.lang)}</option>`).join('');
  const st = voiceStatus();
  $('#voiceInfo').textContent = (LG() === 'bg' ? `Гласове на телефона: ${vs.length}` : `Voices on this phone for this language: ${vs.length}`) + (st.voice ? ` · ${LG() === 'bg' ? 'последен' : 'last used'}: ${st.voice}` : '');
  store.storageInfo().then(i => { $('#storageInfo').textContent = `Storage used: ${fmtBytes(i.used)}${i.quota ? ' of ' + fmtBytes(i.quota) : ''}`; });
  $('#settings').classList.remove('hidden');
}
$('#btnSettings').onclick = openSettings;
$('#sClose').onclick = () => $('#settings').classList.add('hidden');
const bind = (sel, key, conv = x => x) => $(sel).onchange = e => { settings[key] = conv(e.target.value); saveSettings(); };
bind('#setLang', 'lang'); bind('#setHeight', 'heightCm', v => Math.max(120, Math.min(220, +v || 178)));
$('#setLang').addEventListener('change', () => {
  unlockVoice(); openSettings(); applyUI();
  if (LG() === 'bg' && !hasVoice('bg')) toast(say('bg', 'noVoice'), 7000);
  speak(say(LG(), 'voiceTest'), { interrupt: true, force: true });
});
bind('#setHand', 'hand'); bind('#setVoiceOn', 'voiceOn', v => v === '1'); bind('#setCue', 'cue'); bind('#setVoice', 'voiceName');
bind('#setRate', 'rate', Number); bind('#setCamera', 'camera'); bind('#setFps', 'fps', Number); bind('#setQuality', 'quality'); bind('#setModel', 'model');
$('#setVoice').addEventListener('change', () => { unlockVoice(); speak(say(LG(), 'voiceTest'), { interrupt: true, force: true }); });
$('#btnVoiceTest').onclick = async () => {
  unlockVoice();
  await speak(LG() === 'bg' ? 'Здравейте. Аз съм вашият треньор по голф. Ако ме чувате, гласът работи.' : 'Hello. I am your golf coach. If you can hear me, the voice works.', { interrupt: true, force: true });
  const st = voiceStatus(); openSettings();
  if (st.ok === false) voiceCheck(true);
};
// iPhone only opens the share menu straight after a tap, so: prepare first, then a "Send" tap.
function shareFileWithTap(file, blob, onSent, { msg = null, text = '', extra = [] } = {}) {
  const bg = LG() === 'bg';
  busy(msg || (bg ? `Готово: ${fmtBytes(blob.size)}. Натиснете „Изпрати“ и изберете Claude.` : `Ready: ${fmtBytes(blob.size)}. Tap Send, then choose Claude.`), null, () => { unbusy(); $('#busyTap').classList.add('hidden'); });
  const b = $('#busyTap'); b.textContent = bg ? '📤 Изпрати' : '📤 Send'; b.classList.remove('hidden');
  b.onclick = () => {
    b.classList.add('hidden'); unbusy();
    // the video and its analysis sheet go together when the phone allows it
    const all = extra.length && navigator.canShare && navigator.canShare({ files: [file, ...extra] }) ? [file, ...extra] : [file];
    if (navigator.canShare && navigator.canShare({ files: all })) {
      navigator.share(text ? { files: all, title: file.name, text } : { files: all, title: file.name }).then(() => onSent && onSent()).catch(e => { if (e.name !== 'AbortError') download(); });
    } else download();
  };
  function download() {
    for (const x of extra) { const a = document.createElement('a'); a.href = URL.createObjectURL(x); a.download = x.name; a.click(); }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
    toast(bg ? 'Файлът е изтеглен. Прикачете го в Claude.' : 'File downloaded. Attach it in Claude.', 4000);
    onSent && onSent();
  }
}
// Sends only swings that were not sent before (each swing keeps a sentAt date). all=true sends everything.
// mode: false = only new swings, true = all, 'last' = the last batch again (e.g. it went to the wrong chat)
async function sendToClaude(all = false) {
  const bg = LG() === 'bg';
  const every = await mySwings();
  if (!every.length) return toast(bg ? 'Още няма замахи' : 'No swings yet');
  let list = all === true ? every : every.filter(s => !s.sentAt);
  if (all === 'last' || (!all && !list.length)) {
    const lastAt = Math.max(0, ...every.map(s => s.sentAt || 0));
    list = every.filter(s => s.sentAt && Math.abs(s.sentAt - lastAt) < 120000);
  }
  if (!list.length) return toast(bg ? 'Няма какво да се изпрати.' : 'Nothing to send.', 4000);
  busy(bg ? 'Подготвям замахите за Claude…' : 'Preparing your swings for Claude…');
  const r3 = v => Math.round(v * 1000) / 1000;
  const data = { app: 'golf-swing-coach', version: APP_VERSION, created: new Date().toISOString(), ua: navigator.userAgent,
    golfer: { name: me().name, hand: settings.hand, heightCm: settings.heightCm, lang: LG() }, pose: pose ? { ...pose.stats } : null,
    note: all === true ? 'all swings' : `${list.length} of ${every.length} swings`,
    swings: list.map(({ frames, resultPic, ...r }) => ({ ...r, frames: frames.map(f => ({ t: r3(f.t), lm: f.lm.map(r3) })) })) };
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const file = new File([blob], `${me().name.replace(/[^\p{L}\p{N}]+/gu, '-')}-${all === true ? 'all' : list.every(s => s.sentAt) ? 'again' : 'new'}-swings-${list.length}-${dayKey()}.json`, { type: 'application/json' });
  shareFileWithTap(file, blob, async () => {
    const now = Date.now();
    for (const s of list) { s.sentAt = now; await store.updateSwing(s); }
    renderLibrary();
  });
}
$('#btnExportAll').onclick = () => sendToClaude(true);
// Deep review: the same data + 8 pictures per swing (address, top, transition, impact, 2 frames after
// impact for the ball, finish). With the pictures Claude also sees the club, the grip and the ball.
async function sendDeep() {
  const bg = LG() === 'bg';
  const every = await mySwings();
  let list = every.filter(s => !s.sentDeepAt);
  if (!list.length) { const lastAt = Math.max(0, ...every.map(s => s.sentDeepAt || 0)); list = every.filter(s => s.sentDeepAt && Math.abs(s.sentDeepAt - lastAt) < 120000); }
  list = list.slice(0, 40);
  if (!list.length) return toast(bg ? 'Още няма замахи' : 'No swings yet');
  const r3 = v => Math.round(v * 1000) / 1000, host = $('#busyVideo');
  const out = []; let blackPics = 0;
  try {
    for (let i = 0; i < list.length; i++) {
      const rec = list[i];
      busy(bg ? `Снимки за Claude: замах ${i + 1} от ${list.length}…` : `Pictures for Claude: swing ${i + 1} of ${list.length}…`, i / list.length);
      const pics = {};
      if (!rec.noVideo) {
        let v, url;
        try {
          const blob = await store.getVideo(rec.id); url = URL.createObjectURL(blob);
          host.classList.remove('hidden'); v = makeVideo(url, host); await loaded(v); // on screen: iPhone draws only visible videos
          const T = rec.seg.times, ts = rec.ts || 1, d = 1 / 30 * ts;
          const want = { address: T.address, top: T.top, transition: T.halfDown ?? (T.top + T.impact) / 2, impact: T.impact, after1: T.impact + 2 * d, after2: T.impact + 4 * d, finish: T.finish };
          want.halfBack = T.halfBack; want.armParallel = T.armParallel; // P2 and P3: club face and wrist checks
          // iPhone sometimes hands back an empty (black) picture right after a video opens: wait and take it again
          const dark = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let m = 0, n = 0; for (let i = 0; i < d.length; i += 4 * 97) { m += d[i] + d[i + 1] + d[i + 2]; n++; } return m / (3 * n) < 6; };
          const grabOK = async (t, w) => { let c; for (let k = 0; k < 4; k++) { c = await grabFrame(v, t + k * 0.001, w); if (!dark(c)) return c; await new Promise(r => setTimeout(r, 250 + k * 250)); } blackPics++; return c; };
          for (const [k, t] of Object.entries(want)) { if (t == null) continue; const c = await grabOK(t, 480); pics[k] = c.toDataURL('image/jpeg', 0.7); }
          // close-ups of the hands and club (sharper): club face at P2 and at the top
          for (const k of ['halfBack', 'top']) {
            const t = T[k]; if (t == null) continue;
            const big = await grabOK(t, 1080), lm = rec.frames[nearestFrame(rec.frames, t)].lm;
            const hx = (lm[45] + lm[48]) / 2 * big.width, hy = (lm[46] + lm[49]) / 2 * big.height, side = Math.round(big.width * 0.42);
            const cc = Object.assign(document.createElement('canvas'), { width: side, height: side });
            cc.getContext('2d').drawImage(big, Math.round(hx - side / 2), Math.round(hy - side / 2), side, side, 0, 0, side, side);
            pics['zoom_' + k] = cc.toDataURL('image/jpeg', 0.75);
          }
          // the screen after the ball landed (simulator numbers of THIS shot)
          if (rec.resultPic) pics.result = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => res(null); fr.readAsDataURL(rec.resultPic); });
        } catch (e) { pics.error = e.message; }
        finally { try { v?.remove(); } catch {} if (url) URL.revokeObjectURL(url); }
      }
      const { frames, resultPic, ...r } = rec;
      out.push({ ...r, clubM: rec.clubM || null, shaft: rec.shaft ? { n: rec.shaft.n, edges: rec.shaft.edges } : null, frames: frames.map(f => ({ t: r3(f.t), lm: f.lm.map(r3) })), pics });
    }
  } finally { host.classList.add('hidden'); }
  const data = { app: 'golf-swing-coach', kind: 'deep', version: APP_VERSION, created: new Date().toISOString(), ua: navigator.userAgent,
    golfer: { name: me().name, hand: settings.hand, heightCm: settings.heightCm, lang: LG() }, note: `${list.length} swings with pictures`, blackPics, swings: out };
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const file = new File([blob], `${me().name.replace(/[^\p{L}\p{N}]+/gu, '-')}-deep-${list.length}-${dayKey()}.json`, { type: 'application/json' });
  shareFileWithTap(file, blob, async () => { const now = Date.now(); for (const s of list) { s.sentDeepAt = now; s.sentAt ||= now; await store.updateSwing(s); } renderLibrary(); },
    { msg: bg ? `Готово: ${list.length} замаха със снимки (${fmtBytes(blob.size)}). Натиснете „Изпрати“ и изберете чата за голф в Claude.` : `Ready: ${list.length} swings with pictures (${fmtBytes(blob.size)}). Tap Send and pick the golf chat in Claude.` });
}
$('#libDeep').onclick = () => sendDeep();
$('#libSend').onclick = () => sendToClaude(false);
$('#btnExport').onclick = async () => {
  const all = await mySwings();
  const data = all.map(({ frames, ...r }) => r);
  const blob = new Blob([JSON.stringify({ exported: new Date().toISOString(), swings: data }, null, 1)], { type: 'application/json' });
  const file = new File([blob], `golf-swings-${dayKey()}.json`, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file] }).catch(() => {});
  else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); }
};
$('#btnReanalyse').onclick = async () => { busy(LG() === 'bg' ? 'Преанализирам…' : 'Re-analysing…'); await reanalyseAll(true); unbusy(); };
$('#btnClear').onclick = async () => {
  if (!confirm('Delete ALL swings and videos? This cannot be undone.')) return;
  await store.clearAll(); thumbUrls.clear(); toast('All swings deleted'); openSettings();
};

// ---------------- golfer switcher ----------------
const PT = {
  en: { title: 'Golfers', add: 'Add a golfer', name: 'Name', plays: 'Plays', height: 'Height (cm)', addBtn: '+ Add golfer', note: 'Each golfer has their own swings, settings, progress, coach plan and send-to-Claude file. Switch golfer before they hit balls.',
    swings: n => `${n} swings`, using: 'Active', use: 'Use', rename: 'Rename', del: 'Delete', right: 'right-handed', left: 'left-handed',
    confirmDel: n => `Delete ${n} and ALL their swings? This cannot be undone.`, needName: 'Type a name first', switched: n => `Now recording for ${n}` },
  bg: { title: 'Голфъри', add: 'Добави голфър', name: 'Име', plays: 'Играе', height: 'Ръст (см)', addBtn: '+ Добави голфър', note: 'Всеки голфър има свои замахи, настройки, напредък, план и файл за Claude. Сменете голфъра, преди да започне да удря.',
    swings: n => `${n} замаха`, using: 'Активен', use: 'Избери', rename: 'Преименувай', del: 'Изтрий', right: 'дясна ръка', left: 'лява ръка',
    confirmDel: n => `Да изтрия ли ${n} и ВСИЧКИ негови замахи? Това не може да се върне.`, needName: 'Първо напишете име', switched: n => `Записвам за ${n}` },
};
const pt = k => (PT[LG()] || PT.en)[k];
function renderProfileChip() { $('#btnProfile').textContent = `👤 ${me().name} ▾`; }
async function openProfiles() {
  const all = await store.listSwings();
  $('#prTitle').textContent = pt('title'); $('#prAddT').textContent = pt('add'); $('#prNameL').textContent = pt('name');
  $('#prHandL').textContent = pt('plays'); $('#prHeightL').textContent = pt('height'); $('#prAdd').textContent = pt('addBtn'); $('#prNote').textContent = pt('note');
  $('#prList').innerHTML = profiles.map(p => {
    const n = all.filter(s => (s.profileId || 'p0') === p.id).length;
    return `<div class="golfer ${p.id === activeId ? 'active' : ''}" data-id="${p.id}"><div class="avatar">${esc((p.name[0] || '?').toUpperCase())}</div>
      <div class="gname"><b>${esc(p.name)}</b><span class="muted small">${esc(pt('swings')(n))} · ${p.hand === 'L' ? pt('left') : pt('right')} · ${p.heightCm} cm</span></div>
      ${p.id === activeId ? `<span class="chip active">${pt('using')}</span>` : `<button class="btn small primary" data-act="use">${pt('use')}</button>`}
      <button class="icon-btn" data-act="ren" aria-label="${pt('rename')}">✎</button>${profiles.length > 1 ? `<button class="icon-btn" data-act="del" aria-label="${pt('del')}">🗑</button>` : ''}</div>`;
  }).join('');
  $$('#prList .golfer').forEach(el => {
    const id = el.dataset.id;
    el.querySelector('[data-act=use]')?.addEventListener('click', () => switchProfile(id));
    el.querySelector('[data-act=ren]').onclick = () => {
      const p = profiles.find(x => x.id === id); const nm = prompt(pt('rename'), p.name);
      if (nm && nm.trim()) { p.name = nm.trim().slice(0, 24); saveProfiles(); renderProfileChip(); openProfiles(); }
    };
    el.querySelector('[data-act=del]')?.addEventListener('click', async () => {
      const p = profiles.find(x => x.id === id);
      if (!confirm(pt('confirmDel')(p.name))) return;
      for (const s of (await store.listSwings()).filter(s => (s.profileId || 'p0') === id)) await store.deleteSwing(s.id);
      profiles = profiles.filter(x => x.id !== id);
      if (activeId === id) activeId = profiles[0].id;
      localStorage.setItem('gsc-profiles', JSON.stringify(profiles)); switchProfile(activeId, true);
    });
  });
  $('#profiles').classList.remove('hidden');
}
function switchProfile(id, quiet = false) {
  saveProfiles();
  activeId = id;
  try { shankModel = JSON.parse(localStorage.getItem(modelKey())) || null; } catch { shankModel = null; }
  const p = me(); for (const k of PERSONAL) if (p[k] !== undefined) settings[k] = p[k];
  saveSettings(); renderProfileChip();
  L.sessionSwings = []; L.count = 0; $('#swingCounter').textContent = '0'; $('#lastSwing').innerHTML = ''; $('#importReport').innerHTML = '';
  putting?.onProfile();
  thumbUrls.clear();
  const tab = ($$('.tabbar button').find(b => b.classList.contains('active')) || {}).dataset?.tab || 'record';
  showTab(tab); openProfiles();
  if (!quiet) toast(pt('switched')(p.name));
}
$('#btnProfile').onclick = openProfiles;
$('#prClose').onclick = () => $('#profiles').classList.add('hidden');
$('#prAdd').onclick = () => {
  const name = $('#prName').value.trim();
  if (!name) return toast(pt('needName'));
  const p = { id: 'p' + uid(), name: name.slice(0, 24), hand: $('#prHand').value, heightCm: Math.max(120, Math.min(220, +$('#prHeight').value || 178)), focus: '' };
  profiles.push(p); $('#prName').value = '';
  localStorage.setItem('gsc-profiles', JSON.stringify(profiles));
  switchProfile(p.id);
};

// ---------------- re-analyse saved swings when the engine improves ----------------
const ENGINE_VERSION = '1.18';
// the slow-motion speed of the golfer's imported videos (from hand speed, so one wrong guess cannot spread)
function typicalTs(recs) {
  const e = recs.filter(r => r.source === 'import' && r.frames?.length).map(r => estimateTs(r.frames, r.ar)).filter(Number.isFinite).sort((a, b) => a - b);
  if (e.length < 3) return null;
  const m = e[e.length >> 1];
  return [1, 2, 4, 8].sort((a, b) => Math.abs(Math.log(a / m)) - Math.abs(Math.log(b / m)))[0];
}
async function reanalyseAll(showToast = false) {
  const all = (await store.listSwings()).filter(r => r.kind !== 'putt');
  const prefer = typicalTs(all);
  let changed = 0;
  for (const r of all) {
    try {
      const pick = r.source === 'live' ? { swings: findSwings(r.frames, r.ar, { ts: 1 }), ts: 1 } : pickTimeScale(r.frames, r.ar, prefer);
      const sw = pick.swings[0]; if (!sw) continue;
      const hand = (profiles.find(p => p.id === (r.profileId || 'p0')) || {}).hand || r.hand || 'R';
      const { view, camera, metrics, partial, skipped } = analyze(r.frames, r.ar, sw, { hand });
      if (!r.shotPick || r.shotPick === 'auto') r.shot = shotFromSwing(metrics);
      const faults = detectFaults(view, { ...metrics, ...(r.clubM || {}) }, { shot: r.shot || 'full', club: r.club, launch: r.launch || null, camera });
      Object.assign(r, { seg: sw, ts: pick.ts, view, camera, metrics, faults, partial: (partial.address || partial.finish) ? partial : null, skipped,
        score: partial.address === true ? null : swingScore(faults, shankRisk(view, metrics, r), r.launch), engine: ENGINE_VERSION, shankRisk: shankRisk(view, metrics, r) });
      await store.updateSwing(r); changed++;
    } catch (e) { console.warn('reanalyse', r.id, e); }
  }
  localStorage.setItem('gsc-engine', ENGINE_VERSION);
  if (showToast) { await refitShanks({ quiet: true }); renderLibrary(); toast(LG() === 'bg' ? `Преанализирани ${changed} замаха` : `Re-analysed ${changed} swings`); }
  return changed;
}

// ---------------- putting ----------------
try { // the putting tab must never stop the swing coach from working
  putting = initPutting({
    store, settings, saveSettings, getPose, busy, unbusy, toast, esc, uid, dayKey, scoreClass, shareFileWithTap, APP_VERSION,
    errors: () => appErrors, poseStats: () => (pose ? { ...pose.stats } : null), importClaude: f => importClaude(f),
    activeId: () => activeId, me, stopSwingCamera: () => { if (L.on) stopCamera(true); },
    importSwings: files => { showTab('record'); return importSwingFiles(files); },
  });
} catch (e) { console.warn('putting tab failed to start', e); putting = null; }

// ---------------- boot ----------------
if (localStorage.getItem('gsc-engine') !== ENGINE_VERSION) (async () => {
  const n = await reanalyseAll(); await refitShanks({ quiet: true }); renderLibrary();
  if (n) toast(LG() === 'bg' ? `Нов анализ ${ENGINE_VERSION}: преоцених ${n} замаха (тип удар, грешки, риск от шанк).` : `New analysis ${ENGINE_VERSION}: re-judged ${n} swings (shot type, faults, shank risk).`, 4500);
})().catch(() => {});
else refitShanks({ quiet: true }).catch(() => {});
renderProfileChip(); saveProfiles();
applyUI();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
// Self-repair: after an update the phone can mix old and new files (the web server caches for some
// minutes). If the page and the code are not the same version, clear the caches and load again (once).
(() => {
  const pageV = document.querySelector('meta[name="app-version"]')?.content;
  if (pageV === APP_VERSION && PUTT_APP_VERSION === APP_VERSION) { sessionStorage.removeItem('gsc-heal'); return; }
  if (sessionStorage.getItem('gsc-heal')) { toast(LG() === 'bg' ? 'Обновяването още не е готово. Затворете приложението и го отворете след 5 минути.' : 'The update is not complete yet. Close the app and open it again in 5 minutes.', 6000); return; }
  sessionStorage.setItem('gsc-heal', String(Date.now()));
  const go = () => location.reload();
  try { (window.caches ? caches.keys().then(ks => Promise.all(ks.filter(k => k !== 'gsc-heavy').map(k => caches.delete(k)))) : Promise.resolve()).finally(go); } catch { go(); }
})();
if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => {};
document.addEventListener('visibilitychange', () => { if (document.hidden && L.on) stopCamera(); if (document.hidden && putting?.isOn()) putting.stop(); });
window.__gsc = { store, buildSwing, putting: () => putting, openViewer, renderLibrary, showTab, setPose: p => { pose = p; poseModel = settings.model; }, diag: () => lastScans.map(x => ({ name: x.name, n: x.frames.length, ts: x.ts, info: x.info, pose: x.pose })) }; // test/debug hook
