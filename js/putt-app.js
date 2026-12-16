// 🎯 Putting tab: live capture (face-on body or overhead putter + ball), import (iPhone Slo-Mo,
// PuttrLab or any overhead export), session (distance, results, metronome), library, viewer, coach.
import { findPutts, isUprightBody, fullSwingFrames, analyzePutt, puttConsistency, puttStatus, PUTT_METRICS, PUTT_POSITIONS } from './putt-engine.js';
import { detectPuttFaults, puttScore, puttFaultText, puttMetricName, puttMetricWhat, fmtPutt, puttIdeal, puttCue, puttSummary, puttSessionText, puttMeta, FAULT_METRIC } from './putt-coach.js';
import { OverheadStream, findBall, findMatLine } from './topdown.js';
import { PuttCapture } from './live-putt.js';
import { loadAruco, makeMarkerReader } from './marker.js';
import { drawSkeleton } from './draw.js';
import { ClipRecorder, BITRATES, pickMime } from './recorder.js';
import { makeVideo, loaded, grabFrame, toBlob, cutClip, seek } from './media.js';
import { speak, stopSpeaking, unlockVoice } from './voice.js';
import { renderShareVideo, drawBar } from './sharevideo.js';
import { noteCard, noteSpeech, noteLines } from './claudenotes.js';
import { FrameCapture, frameCaptureSupported } from './framecap.js';

export const PUTT_ENGINE = '1.0';
export const PUTT_APP_VERSION = '2.12.1'; // must match APP_VERSION in app.js and the page
// a missing element (old page still in the phone's cache) must not stop the putting tab
const NOEL = document.createElement('div');
const $ = s => document.querySelector(s) || NOEL;
const $$ = s => [...document.querySelectorAll(s)];
const DISTS = [1, 2, 3, 5, 8, 12];
const secTxt = (v, lang) => lang === 'bg' ? `${v.toFixed(2).replace('.', ',')} с` : `${v.toFixed(2)} s`;
const mTxt = (d, lang) => `${d} ${lang === 'bg' ? 'м' : 'm'}`;
const RES = ['made', 'short', 'long', 'left', 'right'];

const PU = {
  en: {
    h: 'Putting coach', tab: 'Putting', faceOn: '🧍 Face-on (body)', overhead: '⬇️ Overhead (putter + ball)', start: 'Start camera', stop: 'Stop camera', imp: 'Import video',
    off: 'Camera off', dist: 'Distance', last: 'Last putt', metro: '🎵 Metronome', stimp: 'Green speed (Stimp)', send: '📤 Send new putts to Claude', list: 'Your putts', how: 'How to film putts',
    emptyF: 'Phone in front of you at chest height, about 2 m away.<br>Whole body, putter and ball in frame.', emptyO: 'Phone about 1 m above the ball, looking straight down.<br>Ball, putter and 30 cm in front of the ball in frame.',
    res: { made: '✓ In', short: 'Short', long: 'Long', left: 'Left', right: 'Right' },
    pill: { ready: 'I see you · settle at address', frame: 'Step into the frame', ball: 'Put a ball down', ballOk: 'Ball ✓', markerOk: 'marker ✓ · putt when ready', markerNo: 'no marker (face angle off) · putt when ready', above: 'I see you from above · pick ⬇️ Overhead, or put the phone in front of you', putt: 'Putt saved', saving: 'Analysing putt…', no: 'Not a putt · not saved' },
    seen: n => `${n} putt${n === 1 ? '' : 's'}`, putt: 'Putt', score: 'Putt score', rhythmGood: 'good is about 2:1', coachMe: '🎙 Coach me through this putt', fixFirst: 'Fix this first', noFault: 'No faults in this putt. Keep this stroke.',
    fix: 'What to fix', meas: 'Measurements', del: 'Delete putt', delQ: 'Delete this putt?', result: 'Result', lines: 'lines', play: 'Play', pause: 'Pause',
    tapRow: 'Tap a row for a plain explanation.', cmNote: h => `Body sizes in cm are worked out from your height (${h} cm). Overhead sizes come from the ball (42.67 mm).`,
    sessionH: 'This session', newSession: 'New session', made: 'made', avgRhythm: 'rhythm', spread: 'time spread', coachSession: '🔊 Coach me on this session', topFault: 'Practise this', drill: 'Drill',
    noPutts: 'No putts yet. Start the camera and putt, or import a video.', nothingNew: 'All putts were already sent.', none: 'No putts yet',
    imported: (s, f) => `Import: ${s} putt${s === 1 ? '' : 's'} saved from ${f} video${f === 1 ? '' : 's'}`, found: (n, v, ts) => `${n} putt${n === 1 ? '' : 's'} · ${v}${ts > 1 ? ` · slow-mo ${ts}×` : ''}`,
    noneFound: 'no putt found', looking: 'finding putts…', cutting: (i, n) => `cutting putt ${i} of ${n}…`, viewF: 'face-on', viewO: 'overhead', marker: 'marker ✓',
    camErr: 'Camera permission needed: ', modelErr: 'Could not load the AI model: ', sessSaid: n => `Session of ${n} putts.`, again: 'Send all putts to Claude (again)',
    pos: { address: 'Address', top: 'Top', impact: 'Impact', finish: 'Finish' }, walkGood: 'Good putt.', listen: '🔊 Listen',
    tsHint: 'If the times look 2, 4 or 8 times too slow, the video is slow motion: the app finds that by itself from the stroke.',
    setZone: '⊙ Ball spot', setTarget: '🎯 Target line', setLevel: '📐 Level', setAuto: '🪄 Mat line',
    autoHint: 'I found the line printed on your mat (yellow). If the target is the other way, tap ⇄. Tap 🎯 to set it yourself.',
    tapZone: 'Tap the screen where the ball lies. I look for the ball only in this circle (not on your shoes).',
    tapTarget: 'Tap the target on the screen: the hole, or the far end of an alignment stick laid on the target line.',
    setupHint: z => z ? 'Ball spot ✓ · put the ball on the mat line: I find the line by myself (🪄), or tap 🎯.' : 'Overhead setup: 1) Level the phone (📐). 2) Put the ball on the line of the mat. I find the ball spot and the line by myself. Or tap ⊙ / 🎯.',
    levelOk: a => `Level ✓ ${a.toFixed(1)}°`, levelBad: a => `Tilted ${a.toFixed(1)}° · make the phone flat`, levelNo: 'No tilt sensor here',
    pill2: { tilt: 'Phone is tilted · make it flat (📐)', outZone: 'Put the ball in the circle', ready: '✅ Ready · putt', putterOk: 'putter ✓ · keep still', putterNo: 'set the putter behind the ball' },
    practice: '🎯 Practice', library: '▤ Putt library', shareVid: '📤 Share video + advice', diag: '📤 Problem or missed putt? Send a putting report to Claude', more: 'Show more',
    f: { all: 'All', 'face-on': '🧍 Face-on', overhead: '⬇️ Overhead', fav: '★ Saved', made: '✓ Holed', miss: '✗ Missed', today: 'Today' },
    libStats: (n, sc, holed, tagged, rh) => `${n} putt${n === 1 ? '' : 's'} · average score ${sc}${tagged ? ` · holed ${holed} of ${tagged} (${Math.round(100 * holed / tagged)}%)` : ''}${rh ? ` · rhythm ${rh}` : ''}`,
    noMatch: 'No putts match this filter.', tagHint: 'Tip: tap the result (In, Short, Long, Left, Right) after each putt. Then I can show what your holed putts do differently.',
  },
  bg: {
    h: 'Треньор по патване', tab: 'Пат', faceOn: '🧍 Отпред (тяло)', overhead: '⬇️ Отгоре (патер + топка)', start: 'Пусни камерата', stop: 'Спри камерата', imp: 'Внеси видео',
    off: 'Камерата е изключена', dist: 'Разстояние', last: 'Последен пат', metro: '🎵 Метроном', stimp: 'Скорост на грийна (Stimp)', send: '📤 Изпрати новите патове на Claude', list: 'Вашите патове', how: 'Как да снимате патове',
    emptyF: 'Телефонът е пред вас на височина на гърдите, на около 2 м.<br>Цялото тяло, патерът и топката да се виждат.', emptyO: 'Телефонът е на около 1 м над топката, гледа право надолу.<br>Топката, патерът и 30 см пред топката да се виждат.',
    res: { made: '✓ Вкаран', short: 'Къс', long: 'Дълъг', left: 'Ляво', right: 'Дясно' },
    pill: { ready: 'Виждам ви · застанете в стойка', frame: 'Влезте в кадъра', ball: 'Сложете топка', ballOk: 'Топка ✓', markerOk: 'маркер ✓ · патвайте', markerNo: 'няма маркер (без ъгъл на лицето) · патвайте', above: 'Виждам ви отгоре · изберете ⬇️ Отгоре или сложете телефона пред вас', putt: 'Патът е записан', saving: 'Анализирам пата…', no: 'Не е пат · не е записан' },
    seen: n => `${n} пата`, putt: 'Пат', score: 'Оценка на пата', rhythmGood: 'добре е около 2:1', coachMe: '🎙 Обясни ми пата с глас', fixFirst: 'Поправете първо', noFault: 'Няма грешки в този пат. Запазете този удар.',
    fix: 'Какво да поправите', meas: 'Измервания', del: 'Изтрий пата', delQ: 'Да изтрия ли този пат?', result: 'Резултат', lines: 'линии', play: 'Пусни', pause: 'Пауза',
    tapRow: 'Натиснете ред за обяснение.', cmNote: h => `Размерите на тялото в см са изчислени от ръста ви (${h} см). Размерите отгоре са от топката (42,67 мм).`,
    sessionH: 'Тази тренировка', newSession: 'Нова тренировка', made: 'вкарани', avgRhythm: 'ритъм', spread: 'разлика във времето', coachSession: '🔊 Обясни ми тренировката', topFault: 'Тренирайте това', drill: 'Упражнение',
    noPutts: 'Още няма патове. Пуснете камерата и патвайте или внесете видео.', nothingNew: 'Всички патове вече са изпратени.', none: 'Още няма патове',
    imported: (s, f) => `Внасяне: ${s} пата записани от ${f} видео`, found: (n, v, ts) => `${n} пата · ${v}${ts > 1 ? ` · забавено ${ts}×` : ''}`,
    noneFound: 'не е намерен пат', looking: 'търся патове…', cutting: (i, n) => `изрязвам пат ${i} от ${n}…`, viewF: 'отпред', viewO: 'отгоре', marker: 'маркер ✓',
    camErr: 'Нужно е разрешение за камерата: ', modelErr: 'AI моделът не се зареди: ', sessSaid: n => `Тренировка от ${n} пата.`, again: 'Изпрати всички патове на Claude (отново)',
    pos: { address: 'Стойка', top: 'Горе', impact: 'Удар', finish: 'Финал' }, walkGood: 'Добър пат.', listen: '🔊 Чуй',
    tsHint: 'Ако времената са 2, 4 или 8 пъти по-бавни, видеото е забавено: приложението само го разпознава от удара.',
    setZone: '⊙ Място на топката', setTarget: '🎯 Линия към целта', setLevel: '📐 Ниво', setAuto: '🪄 Линия от постелката',
    autoHint: 'Намерих линията, отпечатана на постелката (жълта). Ако целта е на другата страна, натиснете ⇄. С 🎯 я задавате сами.',
    tapZone: 'Докоснете екрана там, където е топката. Търся топката само в този кръг (не по обувките).',
    tapTarget: 'Докоснете целта на екрана: дупката или далечния край на пръчка, поставена по линията към целта.',
    setupHint: z => z ? 'Мястото на топката ✓ · сложете топката на линията на постелката: намирам линията сам (🪄), или натиснете 🎯.' : 'Настройка отгоре: 1) Изравнете телефона (📐). 2) Сложете топката на линията на постелката. Намирам мястото и линията сам. Или натиснете ⊙ / 🎯.',
    levelOk: a => `Ниво ✓ ${a.toFixed(1).replace('.', ',')}°`, levelBad: a => `Наклон ${a.toFixed(1).replace('.', ',')}° · изправете телефона хоризонтално`, levelNo: 'Няма сензор за наклон',
    pill2: { tilt: 'Телефонът е наклонен · изравнете го (📐)', outZone: 'Сложете топката в кръга', ready: '✅ Готово · патвайте', putterOk: 'патер ✓ · застинете', putterNo: 'сложете патера зад топката' },
    practice: '🎯 Тренировка', library: '▤ Библиотека патове', shareVid: '📤 Сподели видео + съвет', diag: '📤 Проблем или пропуснат пат? Изпрати доклад за патването на Claude', more: 'Покажи още',
    f: { all: 'Всички', 'face-on': '🧍 Отпред', overhead: '⬇️ Отгоре', fav: '★ Запазени', made: '✓ Вкарани', miss: '✗ Пропуснати', today: 'Днес' },
    libStats: (n, sc, holed, tagged, rh) => `${n} пата · средна оценка ${sc}${tagged ? ` · вкарани ${holed} от ${tagged} (${Math.round(100 * holed / tagged)}%)` : ''}${rh ? ` · ритъм ${rh}` : ''}`,
    noMatch: 'Няма патове за този филтър.', tagHint: 'Съвет: след всеки пат натиснете резултата (Вкаран, Къс, Дълъг, Ляво, Дясно). Тогава ще ви покажа какво правите различно при вкараните.',
  },
};
const HOW = {
  en: `<ol>
    <li><b>Face-on (no accessories)</b>: phone in front of your chest, about 2 m away, at chest height. Whole body, putter and ball in the picture. Gives rhythm, stroke time, length, head movement, shoulders vs hands, deceleration.</li>
    <li><b>Overhead (tripod or overhead arm)</b>: phone about 1 m above the ball, looking straight down. Set up once like the pro systems: <b>📐 Level</b> the phone, tap <b>⊙ Ball spot</b> and mark where the ball lies, lay an alignment stick (or a club) on the line to the hole, tap <b>🎯 Target line</b> and mark its far end. Then I measure aim, start line and path against your real target. Gives putter path, stroke length in cm, acceleration, ball start line and ball speed, and the roll distance from your green speed.</li>
    <li><b>Face angle</b>: print the <a href="marker.html" target="_blank">putter marker</a> and tape it on top of the putter head. Film overhead with the iPhone <b>Slo-Mo</b> camera, then Import.</li>
    <li><b>PuttrLab or other apps</b>: export the overhead video (Share › Save Video), then tap <b>Import video</b> here. I find each putt, cut it and analyse it.</li>
    <li>Tap the distance before you putt and the result after it (In, Short, Long, Left, Right). The session card shows make % and how steady your rhythm is.</li>
    <li>🎵 Metronome: three beeps = start back, top, ball. Tour players take about 0.9 s from start to impact on every putt.</li>
  </ol>`,
  bg: `<ol>
    <li><b>Отпред (без аксесоари)</b>: телефонът е пред гърдите ви, на около 2 м, на височина на гърдите. Цялото тяло, патерът и топката да се виждат. Дава ритъм, време на удара, дължина, движение на главата, рамене спрямо ръце, забавяне.</li>
    <li><b>Отгоре (статив или рамо)</b>: телефонът е на около 1 м над топката, гледа право надолу. Настройте веднъж като професионалните системи: <b>📐 Ниво</b> за телефона, <b>⊙ Място на топката</b> и докоснете топката, сложете пръчка (или стик) по линията към дупката, <b>🎯 Линия към целта</b> и докоснете далечния ѝ край. Тогава меря насочването, тръгването и пътя спрямо истинската цел. Дава пътя на патера, дължина на замаха в см, ускорение, посоката на тръгване и скоростта на топката, и колко далече би се търкаляла при вашия грийн.</li>
    <li><b>Ъгъл на лицето</b>: отпечатайте <a href="marker.html?lang=bg" target="_blank">маркера за патера</a> и го залепете отгоре на главата. Снимайте отгоре със <b>Slo-Mo</b> камерата на iPhone и после Внеси.</li>
    <li><b>PuttrLab или други приложения</b>: експортирайте видеото отгоре (Сподели › Запази видеото) и натиснете <b>Внеси видео</b> тук. Намирам всеки пат, изрязвам го и го анализирам.</li>
    <li>Изберете разстоянието преди пата и резултата след него (Вкаран, Къс, Дълъг, Ляво, Дясно). Картата на тренировката показва процент вкарани и колко постоянен е ритъмът ви.</li>
    <li>🎵 Метроном: три сигнала = тръгване назад, горе, топката. Професионалистите отделят около 0,9 с от тръгването до удара при всеки пат.</li>
  </ol>`,
};

export function initPutting(X) {
  const LG = () => X.settings.lang || 'en';
  const T = () => PU[LG()] || PU.en;
  const S = X.settings;
  S.puttSetup ||= { zone: null, target: null };
  S.puttView ||= 'face-on'; S.puttDist ||= 2; S.puttTime ||= 0.9; S.stimp ||= 10;
  const U = () => ({ lang: LG(), heightCm: +S.heightCm || 178 });
  const P = { on: false, starting: false, stream: null, rec: null, recStart: 0, cap: null, ar: 9 / 16, q: Promise.resolve(), session: [], lastId: null, gray: null, crop: null, reader: null, view: S.puttView, fpsT: [], imports: [], events: [], diag: [] };
  const cam = $('#puCam'), ov = $('#puOverlay'), octx = ov.getContext('2d');
  const enqueue = fn => (P.q = P.q.then(fn).catch(e => console.warn('putt', e)));
  const pill = (t, cls = '') => { const p = $('#puPill'); if (p.textContent !== t) { P.events.push([+(performance.now() / 1000).toFixed(1), t]); if (P.events.length > 120) P.events.shift(); } p.textContent = t; p.className = 'pill ' + cls; };
  const mine = r => r.kind === 'putt' && (r.profileId || 'p0') === X.activeId();
  // overhead putts before v2.5 kept the putter follow-through (cm) under the hands key (throughLen)
  const fixOld = r => { if (r.view === 'overhead' && r.metrics && Number.isFinite(r.metrics.throughLen) && !Number.isFinite(r.metrics.throughCm)) { r.metrics.throughCm = r.metrics.throughLen; delete r.metrics.throughLen; } return r; };
  const myPutts = async () => (await X.store.listSwings()).filter(mine).map(fixOld);

  // ---------- static texts ----------
  function applyText() {
    const t = T();
    $('#puH').textContent = t.h; $('#puVF').textContent = t.faceOn; $('#puVO').textContent = t.overhead;
    $('#puCamBtn').textContent = P.on ? t.stop : t.start; $('#puImpT').textContent = t.imp;
    $('#puDistL').textContent = t.dist; $('#puResL').textContent = t.last; $('#puMetro').textContent = t.metro; $('#puStimpL').textContent = t.stimp;
    $('#puSend').textContent = t.send; $('#puSegP').textContent = t.practice; $('#puSegL').textContent = t.library; $('#puDiag').textContent = t.diag; $('#pvShareVid').textContent = t.shareVid; $('#puMore').textContent = t.more; $('#puClaudeT').textContent = LG() === 'bg' ? '📥 Добави анализа на Claude (файл от Claude)' : '📥 Add Claude’s analysis (file from Claude)'; $('#puHowS').textContent = t.how; $('#puHowBody').innerHTML = HOW[LG()] || HOW.en;
    $('#puEmptyText').innerHTML = P.view === 'overhead' ? t.emptyO : t.emptyF; $('#puEmptyIcon').textContent = P.view === 'overhead' ? '📱 ⬇️ ⛳' : '📱 ⟶ 🧍';
    $('#puStimpRow').classList.toggle('hidden', P.view !== 'overhead');
    $('#puSetup').classList.toggle('hidden', P.view !== 'overhead'); $('#puSetupHint').classList.toggle('hidden', P.view !== 'overhead');
    $('#puSetZone').textContent = t.setZone; $('#puSetTarget').textContent = t.setTarget; $('#puSetLevel').textContent = t.setLevel; $('#puSetAuto').textContent = t.setAuto;
    $('#puSetupHint').textContent = P.tap === 'zone' ? t.tapZone : P.tap === 'target' ? t.tapTarget : !S.puttSetup.target && P.autoTarget ? t.autoHint : t.setupHint(!!(S.puttSetup.zone || P.autoZone));
    $$('#puSetup .chip').forEach(c => c.classList.toggle('active', !!(c.dataset.s === P.tap || (c.dataset.s === 'zone' && !P.tap && !!S.puttSetup.zone) || (c.dataset.s === 'target' && !P.tap && !!S.puttSetup.target) || (c.dataset.s === 'level' && P.levelOn) || (c.dataset.s === 'auto' && S.puttSetup.auto !== false))));
    if (!P.on) pill(t.off);
    $('#pvFixH').textContent = t.fix; $('#pvMeasH').textContent = t.meas; $('#pvDelete').textContent = t.del; $('#pvResL').textContent = t.result; $('#pvLinesL').textContent = t.lines;
    $('#puDist').innerHTML = DISTS.map(d => `<button class="chip ${+S.puttDist === d ? 'active' : ''}" data-d="${d}">${mTxt(d, LG())}</button>`).join('');
    $$('#puDist .chip').forEach(c => c.onclick = () => { S.puttDist = +c.dataset.d; X.saveSettings(); applyText(); });
    $('#puTime').textContent = secTxt(+S.puttTime, LG());
    $('#puStimp').value = String(S.stimp);
    renderResults($('#puRes'), null);
  }
  $$('#puView .chip').forEach(c => c.onclick = async () => {
    P.view = S.puttView = c.dataset.v; X.saveSettings();
    $$('#puView .chip').forEach(x => x.classList.toggle('active', x === c));
    applyText();
    if (P.on) { stop(true); await start(); }
  });
  $('#puStimp').onchange = e => { S.stimp = +e.target.value; X.saveSettings(); };

  // ---------- overhead setup: ball spot, target line, level (like the pro systems: a fixed ball
  // position, a target line set once with an alignment stick, and a level camera) ----------
  $$('#puSetup .chip').forEach(c => c.onclick = async () => {
    const k = c.dataset.s;
    if (k === 'reset') { S.puttSetup = { zone: null, target: null }; P.autoZone = P.autoTarget = null; if (P.cap) { P.cap.roi = null; P.cap.ball = null; P.cap.cands = []; } X.saveSettings(); P.tap = null; applyCamSetup(); applyText(); return; }
    if (k === 'auto') { S.puttSetup.auto = S.puttSetup.auto === false; X.saveSettings(); applyText(); return; }
    if (k === 'flip') { // the other way along the line
      S.puttSetup.flip = !S.puttSetup.flip;
      const tg = S.puttSetup.target, z = S.puttSetup.zone || P.autoZone;
      if (tg && z) S.puttSetup.target = { x: 2 * z.x - tg.x, y: 2 * z.y - tg.y };
      else if (P.autoTarget && z) P.autoTarget = { x: 2 * z.x - P.autoTarget.x, y: 2 * z.y - P.autoTarget.y };
      X.saveSettings(); applyText(); return;
    }
    if (k === 'level') { await levelOn(); applyText(); return; }
    P.tap = P.tap === k ? null : k; applyText();
  });
  $('#puStage').addEventListener('click', e => {
    if (!P.tap || P.view !== 'overhead' || e.target.closest('button')) return;
    const r = $('#puCam').getBoundingClientRect(), vw = cam.videoWidth || 9, vh = cam.videoHeight || 16;
    // the video is drawn "contain": find the picture inside the element
    const k = Math.min(r.width / vw, r.height / vh), pw = vw * k, ph = vh * k, ox = r.left + (r.width - pw) / 2, oy = r.top + (r.height - ph) / 2;
    let x = (e.clientX - ox) / pw; const y = (e.clientY - oy) / ph;
    if (S.camera === 'user') x = 1 - x; // the picture is shown mirrored
    if (x < 0 || y < 0 || x > 1 || y > 1) return;
    if (P.tap === 'zone') { S.puttSetup.zone = { x, y }; if (P.cap && P.cap.ball) { P.cap.ball = null; P.cap.cand = null; } }
    else S.puttSetup.target = { x, y };
    X.saveSettings(); P.tap = null; applyCamSetup(); applyText();
  });
  function applyCamSetup() {
    if (!P.cap || !P.gray) return;
    const z = S.puttSetup.zone, w = P.gray.width, h = P.gray.height;
    P.cap.roi = z ? { x: z.x * w, y: z.y * h, r: 0.22 * w } : null;
  }
  async function levelOn() {
    const t = T();
    try { if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) { const p = await DeviceOrientationEvent.requestPermission(); if (p !== 'granted') throw new Error('denied'); } }
    catch { X.toast(t.levelNo, 3000); return; }
    if (P.levelOn) return;
    P.levelOn = true;
    window.addEventListener('deviceorientation', e => {
      if (e.beta == null) return;
      const rad = Math.PI / 180, c = Math.cos(e.beta * rad) * Math.cos(e.gamma * rad);
      const a = Math.acos(Math.max(-1, Math.min(1, c))) / rad; // 0 = flat face up, 180 = flat face down
      P.tilt = Math.min(a, 180 - a);
    });
  }
  // angle (degrees, + = right of the target) of the stroke line, start line and path vs the target line
  // the target: the one you tapped, else the line printed on the mat (found by itself)
  const target = () => S.puttSetup.target || (S.puttSetup.auto !== false ? P.autoTarget : null) || null;
  function targetMetrics(res, ar) {
    const b = res.ball, tg = target();
    if (!tg || !b || !res.axis || !res.right) return;
    const tx = (tg.x - b.x) * ar, ty = tg.y - b.y, L = Math.hypot(tx, ty);
    if (L < 0.05) return;
    const rel = Math.atan2(-((tx / L) * res.right.x + (ty / L) * res.right.y), (tx / L) * res.axis.x + (ty / L) * res.axis.y) * 180 / Math.PI;
    if (Math.abs(rel) > 30) return; // the target is not along the stroke: set wrong
    const m = res.metrics;
    m.aimVsTarget = -rel;
    if (Number.isFinite(m.startDir)) m.startVsTarget = m.startDir - rel;
    if (Number.isFinite(m.pathAngle)) m.pathVsTarget = m.pathAngle - rel;
  }

  // ---------- results ----------
  function renderResults(host, rec) {
    const id = rec ? rec.id : P.lastId; const res = rec ? rec.result || [] : (P.session.find(r => r.id === P.lastId)?.result || []);
    host.innerHTML = RES.map(k => `<button class="chip ${k === 'made' ? 'res-made' : 'res-miss'} ${res.includes(k) ? 'active' : ''}" data-r="${k}" ${id ? '' : 'disabled style="opacity:.4"'}>${T().res[k]}</button>`).join('');
    host.querySelectorAll('.chip').forEach(c => c.onclick = async () => {
      if (!id) return;
      const r = await X.store.getSwing(id); if (!r) return;
      let cur = r.result || []; const k = c.dataset.r;
      if (cur.includes(k)) cur = cur.filter(x => x !== k);
      else {
        if (k === 'made') cur = ['made'];
        else { cur = cur.filter(x => x !== 'made' && x !== { short: 'long', long: 'short', left: 'right', right: 'left' }[k]); cur.push(k); }
      }
      r.result = cur; await X.store.updateSwing(r);
      const s = P.session.find(x => x.id === id); if (s) s.result = cur;
      renderResults(host, rec ? r : null); if (!rec) renderResults($('#puRes'), null); else if (id === P.lastId) renderResults($('#puRes'), null);
      renderSession(); renderList();
    });
  }

  // ---------- metronome: three beeps = start back, top (2/3), ball ----------
  const M = { ctx: null, on: false, timer: 0, next: 0 };
  function beep(at, f) {
    const o = M.ctx.createOscillator(), g = M.ctx.createGain();
    o.frequency.value = f; o.type = 'sine'; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.5, at + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.07);
    o.connect(g).connect(M.ctx.destination); o.start(at); o.stop(at + 0.09);
  }
  function metroTick() {
    const Tt = +S.puttTime, cycle = Math.max(2.6, Tt * 3);
    while (M.next < M.ctx.currentTime + 0.3) { beep(M.next, 660); beep(M.next + Tt * 2 / 3, 880); beep(M.next + Tt, 1320); M.next += cycle; }
  }
  function metro(on) {
    M.on = on; $('#puMetro').classList.toggle('on', on);
    clearInterval(M.timer);
    if (!on) return;
    M.ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    M.ctx.resume?.(); M.next = M.ctx.currentTime + 0.3; M.timer = setInterval(metroTick, 100); metroTick();
  }
  $('#puMetro').onclick = () => metro(!M.on);
  const stepTime = d => { S.puttTime = Math.max(0.6, Math.min(1.4, Math.round((+S.puttTime + d) * 100) / 100)); X.saveSettings(); $('#puTime').textContent = secTxt(+S.puttTime, LG()); };
  $('#puTimeMinus').onclick = () => stepTime(-0.05); $('#puTimePlus').onclick = () => stepTime(0.05);

  // ---------- build + save ----------
  // how much to trust the numbers of an overhead putt: frames per second on the stroke, how often the
  // putter head and the rolling ball were seen, and how big the ball is in the picture
  function puttQuality(res) {
    const h = res.head || [], n = h.length, span = n > 1 ? h[n - 1].t - h[0].t : 0;
    const fps = span > 0 ? (n - 1) / span * (res.ts || 1) : 0, balls = (res.ballTrack || []).length, rpx = res.r || 0;
    const level = fps >= 45 && balls >= 3 && rpx >= 5 ? 'high' : fps >= 25 && balls >= 2 && rpx >= 3.5 ? 'medium' : 'low';
    return { level, fps: Math.round(fps), balls, rpx: +rpx.toFixed(1) };
  }
  function finishRec(rec) {
    rec.faults = detectPuttFaults(rec.metrics);
    rec.score = puttScore(rec.faults);
    return rec;
  }
  async function thumbOf(blob, t) {
    try { const url = URL.createObjectURL(blob); const v = makeVideo(url); await loaded(v); const c = await grabFrame(v, t, 300); const b = await toBlob(c); v.remove(); URL.revokeObjectURL(url); return b; }
    catch { return null; }
  }
  async function saveFaceOn({ blob, frames, ar, ts, source, fileName = '', fileDate = null, start = 0, thumb = null, importV = 0 }) {
    const found = findPutts(frames, ar, { ts, hand: S.hand });
    if (!found.length) return null;
    // the putt nearest the clip centre
    const seg = found[0];
    const { metrics } = analyzePutt(frames, ar, seg, { hand: S.hand });
    const rec = finishRec({ id: X.uid(), kind: 'putt', createdAt: Date.now(), day: X.dayKey(), source, view: 'face-on', ar, ts, hand: S.hand, profileId: X.activeId(),
      frames, seg: { ...seg, times: seg.times }, metrics, start, distance: +S.puttDist, result: [], mime: blob.type, size: blob.size, fileName, fileDate, importV, engine: PUTT_ENGINE });
    await X.store.saveSwing(rec, blob, thumb || await thumbOf(blob, seg.times.impact));
    return rec;
  }
  async function saveOverhead({ blob, res, shift, ar, source, fileName = '', fileDate = null, thumb = null, target = null, importV = 0 }) {
    const sh = t => +(t + shift).toFixed(4);
    const times = Object.fromEntries(Object.entries(res.seg.times).map(([k, v]) => [k, sh(v)]));
    const rec = finishRec({ id: X.uid(), kind: 'putt', createdAt: Date.now(), day: X.dayKey(), source, view: 'overhead', ar, ts: res.ts || 1, hand: S.hand, profileId: X.activeId(),
      seg: { times }, metrics: res.metrics, start: Math.max(0, times.address - 0.6 * (res.ts || 1)), distance: +S.puttDist, result: [], stimp: +S.stimp,
      track: { ball: res.ball, axis: res.axis, right: res.right, head: res.head.map(p => ({ ...p, t: sh(p.t) })), ballTrack: res.ballTrack.map(p => ({ ...p, t: sh(p.t) })), marker: res.marker || null, target },
      mime: blob.type, size: blob.size, fileName, fileDate, importV, engine: PUTT_ENGINE, quality: puttQuality(res) });
    await X.store.saveSwing(rec, blob, thumb || await thumbOf(blob, times.impact));
    return rec;
  }
  async function afterPutt(rec) {
    P.session.push(rec); P.lastId = rec.id;
    $('#puCount').textContent = P.session.length;
    renderResults($('#puRes'), null); renderLast(rec); renderSession(); renderList();
    if (S.cue !== 'off') await speak(`${T().putt} ${P.session.length}. ${puttCue(rec, { lang: LG(), level: S.cue === 'detailed' ? 'detailed' : 'short' })}`);
    if (P.session.length % 10 === 0) speakSession(true);
  }

  // ---------- live camera ----------
  async function openStream() {
    const want = { facingMode: S.camera, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: +S.fps } };
    try { return await navigator.mediaDevices.getUserMedia({ audio: false, video: want }); }
    catch { return navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: S.camera } }); }
  }
  async function start() {
    if (P.starting) return; P.starting = true;
    try { await startInner(); } finally { P.starting = false; }
  }
  async function startInner() {
    unlockVoice(); X.stopSwingCamera();
    try { P.audio ||= new (window.AudioContext || window.webkitAudioContext)(); P.audio.resume?.(); } catch {}
    const t = T();
    if (!navigator.mediaDevices?.getUserMedia || pickMime() === null) return X.toast('Camera / recording not available in this browser.');
    try { P.stream = await openStream(); } catch (e) { return X.toast(t.camErr + e.message, 4000); }
    cam.srcObject = P.stream;
    cam.style.transform = ov.style.transform = S.camera === 'user' ? 'scaleX(-1)' : '';
    await cam.play().catch(() => {});
    if (!cam.videoWidth) await new Promise(r => cam.addEventListener('loadedmetadata', r, { once: true }));
    P.ar = cam.videoWidth / cam.videoHeight;
    $('#puStage').style.aspectRatio = `${cam.videoWidth} / ${cam.videoHeight}`; $('#puStage').style.setProperty('--ar', cam.videoWidth / cam.videoHeight);
    ov.width = cam.videoWidth; ov.height = cam.videoHeight;
    P.rec = new ClipRecorder(P.stream, { bitrate: BITRATES[S.quality] });
    // clips from the camera frames + WebCodecs (the iPhone video recorder fails after a restart)
    P.fc = null;
    try { if (await frameCaptureSupported()) P.fc = new FrameCapture(cam, { fps: 30, keep: 12 }); } catch {}
    const restart = () => { if (!P.fc) enqueue(async () => { const p = await P.rec.start(); P.recStart = p / 1000; }); };
    // cut [c0, c1] (camera clock) out of the frame buffer now, encode it in the queue
    const saveLive = (c0, c1, thumbT, save) => {
      pill(t.pill.saving);
      if (P.fc) {
        const fc = P.fc, taken = fc.take(c0, c1);
        const near = taken.reduce((a, f) => (!a || Math.abs(f.t - thumbT) < Math.abs(a.t - thumbT) ? f : a), null);
        enqueue(async () => {
          let blob = null, start = c0;
          try { const c = await fc.clip(c0, c1, taken); blob = c.blob; start = c.start; } catch (e) { console.warn('putt clip', e); }
          const rec = blob ? await save(blob, start, near && near.blob) : null;
          if (rec) { pill(`${t.pill.putt} · ${P.session.length + 1}`, 'armed'); await afterPutt(rec); } else pill(t.pill.no);
        });
      } else {
        const t0 = P.recStart; // read now: the next recording may start before this one is saved
        enqueue(async () => {
          const blob = await P.rec.stop(); const p = await P.rec.start(); P.recStart = p / 1000;
          const rec = blob && blob.size ? await save(blob, t0, null) : null;
          if (rec) { pill(`${t.pill.putt} · ${P.session.length + 1}`, 'armed'); await afterPutt(rec); } else pill(t.pill.no);
        });
      }
    };
    if (P.view === 'face-on') {
      try { P.pose = await X.getPose(); } catch (e) { X.toast(t.modelErr + e.message, 5000); stop(true); return; }
      P.cap = new PuttCapture({ ar: P.ar, hand: S.hand, onPutt: (seg, frames, win) => {
        saveLive(win.t0, win.t1, seg.times.impact, (blob, start, thumb) => {
          const rel = frames.map(f => ({ t: +(f.t - start).toFixed(4), lm: f.lm }));
          return saveFaceOn({ blob, frames: rel, ar: P.ar, ts: 1, source: 'live', start: Math.max(0, rel[0].t), thumb });
        });
      } });
    } else {
      const w = 320, h = Math.round(320 / P.ar);
      P.gray = Object.assign(document.createElement('canvas'), { width: w, height: h });
      P.crop = Object.assign(document.createElement('canvas'), { width: 224, height: 224 });
      try { P.reader = makeMarkerReader(await loadAruco()); } catch { P.reader = null; }
      P.markerT = 0; P.markerSeen = null;
      const z = S.puttSetup.zone;
      P.cap = new OverheadStream({ w, h, ts: 1, hand: S.hand, stimp: +S.stimp, maxFrames: 420, reader: P.reader, roi: z ? { x: z.x * w, y: z.y * h, r: 0.22 * w } : null,
        stillLooks: 12, rollLooks: 4,
        // a putt only after the putter was set at the ball and the golfer was still ("ready")
        canRoll: () => P.readyFor != null && P.cap && P.cap.ball && P.readyFor === P.cap.ball.since,
        onBall: (ball, gray) => {
          pill(t.pill.ballOk, 'armed');
          // the ball spot and the mat's printed line, found by themselves (a tap still wins)
          // the ball spot follows where you put the ball (a spot you tapped yourself is kept)
          if (!S.puttSetup.zone) { P.autoZone = { x: ball.x / w, y: ball.y / h }; P.cap.roi = { x: ball.x, y: ball.y, r: 0.3 * w }; }
          else if (Math.hypot(ball.x / w - S.puttSetup.zone.x, (ball.y - S.puttSetup.zone.y * h) / w) > 0.22) { S.puttSetup.zone = { x: ball.x / w, y: ball.y / h }; X.saveSettings(); P.cap.roi = { x: ball.x, y: ball.y, r: 0.22 * w }; }
          if (!S.puttSetup.target && S.puttSetup.auto !== false) {
            const L = findMatLine(gray, w, h, ball);
            // only a clear printed line that runs under (or right next to) the ball
            if (L && L.votes >= 80 && Math.abs(ball.x * L.nx + ball.y * L.ny - L.rho) < ball.r * 3) {
              // the target is on the side with more mat in the picture (unless flipped)
              const room = s => { let k = 0; while (k < 2000) { const x = ball.x + L.ux * s * k, y = ball.y + L.uy * s * k; if (x < 0 || y < 0 || x >= w || y >= h) break; k += 2; } return k; };
              let sgn = room(1) >= room(-1) ? 1 : -1; if (S.puttSetup.flip) sgn = -sgn;
              const D = 0.6 * Math.min(room(sgn), 400);
              P.autoTarget = { x: (ball.x + L.ux * sgn * D) / w, y: (ball.y + L.uy * sgn * D) / h };
            }
          }
          try { applyText(); } catch {}
        },
        onPutt: res => {
          const T0 = res.seg.times;
          const c0 = Math.max(res.t0, T0.address - 0.8), c1 = (T0.finish ?? T0.impact) + 1.0;
          targetMetrics(res, P.ar);
          saveLive(c0, c1, T0.impact, (blob, start, thumb) => saveOverhead({ blob, res, shift: -start, ar: P.ar, source: 'live', thumb, target: target() }));
        } });
      pill(t.pill.ball);
    }
    restart();
    P.on = true; P.activeT = null;
    $('#puEmpty').classList.add('hidden'); $('#puCount').classList.remove('hidden'); $('#puCount').textContent = P.session.length;
    $('#puCamBtn').textContent = t.stop; $('#puCamBtn').classList.remove('primary');
    try { P.wake = await navigator.wakeLock?.request('screen'); } catch {}
    loop();
  }
  function grayOf(canvas, src, sx, sy, sw, sh) {
    const c = canvas.getContext('2d', { willReadFrequently: true });
    if (sw) c.drawImage(src, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height); else c.drawImage(src, 0, 0, canvas.width, canvas.height);
    const d = c.getImageData(0, 0, canvas.width, canvas.height).data, g = new Uint8Array(canvas.width * canvas.height);
    for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
    return g;
  }
  // a sharper cut-out around the ball (for the marker), ball radius -> 16 px
  function cropOf(video, b, w) {
    if (!b) return null;
    const k = video.videoWidth / w, R = b.r * 7, s = 16 / b.r;
    const g = grayOf(P.crop, video, (b.x - R) * k, (b.y - R) * k, 2 * R * k, 2 * R * k);
    return { gray: g, w: P.crop.width, h: P.crop.height, x0: b.x - R, y0: b.y - R, s: P.crop.width / (2 * R) || s };
  }
  // a short double beep: "ready, putt now" (the audio is unlocked by the Start camera tap)
  function beep() {
    try {
      const A = P.audio || (P.audio = new (window.AudioContext || window.webkitAudioContext)());
      for (const [f, d] of [[880, 0], [1320, 0.14]]) { const o = A.createOscillator(), gn = A.createGain(); o.frequency.value = f; gn.gain.setValueAtTime(0.0001, A.currentTime + d); gn.gain.exponentialRampToValueAtTime(0.25, A.currentTime + d + 0.02); gn.gain.exponentialRampToValueAtTime(0.0001, A.currentTime + d + 0.12); o.connect(gn).connect(A.destination); o.start(A.currentTime + d); o.stop(A.currentTime + d + 0.13); }
    } catch {}
  }
  // ball spot (circle), target line (dashed, through the ball spot or the ball) on the live picture
  function drawSetup(ctx, W, H, ball) {
    const z = S.puttSetup.zone || P.autoZone, tg = target(), lw = Math.max(2, W / 260);
    ctx.save(); ctx.lineWidth = lw;
    if (z) { ctx.setLineDash([lw * 3, lw * 3]); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.arc(z.x * W, z.y * H, 0.22 * W, 0, 7); ctx.stroke(); }
    const o = ball || z;
    if (o && tg) {
      const dx = (tg.x - o.x) * W, dy = (tg.y - o.y) * H, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, E = Math.max(W, H) * 2;
      ctx.setLineDash([lw * 5, lw * 4]); ctx.strokeStyle = 'rgba(255,209,102,.9)';
      ctx.beginPath(); ctx.moveTo(o.x * W - ux * E, o.y * H - uy * E); ctx.lineTo(o.x * W + ux * E, o.y * H + uy * E); ctx.stroke();
      ctx.setLineDash([]); ctx.fillStyle = '#FFD166'; ctx.beginPath(); ctx.arc(tg.x * W, tg.y * H, lw * 4, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
  function loop() {
    if (!P.on) return;
    const now = performance.now(), t = now / 1000;
    // the screen can refresh faster than the camera: at most ~75 tracked frames a second
    if (now - (P.lastProc || 0) < 1000 / 75) { if (cam.requestVideoFrameCallback) cam.requestVideoFrameCallback(loop); else requestAnimationFrame(loop); return; }
    // battery saver: nothing to watch for 4 s (no body / no ball and nothing moving) -> 4 looks a second
    P.activeT ??= now;
    const idle = now - P.activeT > 4000 && !(P.cap && P.cap.pending);
    if (idle && now - (P.lastProc || 0) < 250) { if (cam.requestVideoFrameCallback) cam.requestVideoFrameCallback(loop); else requestAnimationFrame(loop); return; }
    if (idle && now - P.activeT > 180000) {
      stop(true); pill(LG() === 'bg' ? 'Камерата спря: 3 мин без пат (пести батерията)' : 'Camera paused: 3 min with no putt (saves battery)', 'warn');
      X.toast(LG() === 'bg' ? 'Камерата спря, за да пести батерията.' : 'Camera paused to save battery.', 4000); return;
    }
    P.lastProc = now;
    if (!idle) P.fc?.push(t);
    P.fpsT.push(now); while (P.fpsT.length && now - P.fpsT[0] > 1000) P.fpsT.shift();
    octx.clearRect(0, 0, ov.width, ov.height);
    if (cam.readyState >= 2) {
      if (P.view === 'face-on') {
        const lm = P.pose.detect(cam, now);
        if (lm) drawSkeleton(octx, lm, ov.width, ov.height, { width: Math.max(3, ov.width / 220) });
        P.cap.push(t, lm);
        if (lm) P.activeT = now;
        // last 30 s of body tracking for the putting report (every 3rd frame)
        if ((P.dk = (P.dk || 0) + 1) % 3 === 0) { P.diag.push({ t: +t.toFixed(3), lm: lm ? lm.map(x => Math.round(x * 1000) / 1000) : null }); while (P.diag.length && t - P.diag[0].t > 30) P.diag.shift(); }
        if (!lm) pill(T().pill.frame, 'warn');
        // the camera sees the golfer from above (upside-down body): face-on needs a standing golfer
        P.upr = (P.upr || 0) * 0.97 + (lm && !isUprightBody(lm) ? 0.03 : 0);
        if (P.upr > 0.6) pill(T().pill.above, 'warn');
        if (!P.fc && P.rec.active && t - P.recStart > 20 && P.cap.quiet(1.5)) enqueue(async () => { const p = await P.rec.start(); P.recStart = p / 1000; });
      } else {
        const st = P.cap, w = P.gray.width;
        drawSetup(octx, ov.width, ov.height, st.ball ? { x: st.ball.x / w, y: st.ball.y / P.gray.height } : null);
        if (P.tilt > 5) pill(T().pill2.tilt, 'warn');
        const g = grayOf(P.gray, cam);
        if (P.prevG) { let d = 0, c = 0; for (let i = 0; i < g.length; i += 7) { d += Math.abs(g[i] - P.prevG[i]) > 25; c++; } if (d / c > 0.004) P.moveT = t; }
        P.prevG = g;
        if (st.ball || st.pending || t - (P.moveT || 0) < 1) P.activeT = now;
        const crop = cropOf(cam, st.ball, w);
        try { st.push(t, g, crop); } catch (e) { console.warn('putt stream', e); }
        const k = ov.width / w, tt = T();
        // spots that may be the ball, while we wait for them to lie still (dashed, yellow)
        if (!st.ball) for (const q of st.cands || []) if (q.n >= 2 && !q.miss) {
          octx.save(); octx.setLineDash([6, 6]); octx.strokeStyle = 'rgba(255,209,102,.9)'; octx.lineWidth = Math.max(2, ov.width / 300);
          octx.beginPath(); octx.arc(q.x * k, q.y * k, q.r * k * 1.8, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * Math.min(1, q.n / (st.stillLooks || 5))); octx.stroke(); octx.restore();
        }
        if (st.ball) {
          const b = st.ball, gh = P.gray.height;
          // the putter at the ball: movement in a ring around the ball (the golfer sets the putter down)
          if (P.prevG2) {
            let d = 0, c = 0;
            for (let j = 0; j < 48; j++) { const a = j / 48 * 2 * Math.PI; for (const rr of [2.5, 4, 6, 8]) { const x = Math.round(b.x + Math.cos(a) * b.r * rr), y = Math.round(b.y + Math.sin(a) * b.r * rr); if (x < 0 || y < 0 || x >= w || y >= gh) continue; c++; if (Math.abs(g[y * w + x] - P.prevG2[y * w + x]) > 25) d++; } }
            if (c && d / c > 0.04) { P.nearMoveT = t; P.putterT = t; }
          }
          const ring = (gg, a0) => { let d = 0, c = 0; for (let j = 0; j < 48; j++) { const a = j / 48 * 2 * Math.PI; for (const rr of [2.5, 4, 6]) { const x = Math.round(b.x + Math.cos(a) * b.r * rr), y = Math.round(b.y + Math.sin(a) * b.r * rr); if (x < 0 || y < 0 || x >= w || y >= gh) continue; c++; if (Math.abs(gg[y * w + x] - a0[y * w + x]) > 30) d++; } } return c ? d / c : 0; };
          if (P.ballSince !== b.since) {
            P.ballSince = b.since; P.putterT = 0; P.readyFor = null;
            // the putter may already have been set before the ball was confirmed: compare with ~3 s ago
            const old = (st.frames || []).find(f => f.t >= t - 3.5 && f.t <= t - 2);
            if (old && ring(g, old.gray) > 0.12) P.putterT = t;
          }
          const putter = !!P.putterT; // stays for this ball
          // ready = the putter is at the ball and everything is still
          const ready = !st.pending && putter && t - (P.nearMoveT || 0) > 0.4;
          octx.strokeStyle = ready ? '#3DDC84' : 'rgba(61,220,132,.7)'; octx.lineWidth = Math.max(3, ov.width / (ready ? 150 : 300));
          octx.beginPath(); octx.arc(b.x * k, b.y * k, b.r * k * 1.6, 0, 7); octx.stroke();
          if (ready && P.readyFor !== b.since) { P.readyFor = b.since; beep(); }
          // is the putter marker visible? (checked twice a second while waiting at address)
          if (P.reader && crop && !st.pending && t - P.markerT > 0.5) {
            P.markerT = t;
            const m = P.reader(crop.gray, crop.w, crop.h, { x: crop.w / 2, y: crop.h / 2, half: crop.w / 2 - 1 });
            P.markerSeen = m ? { x: crop.x0 + m.cx / crop.s, y: crop.y0 + m.cy / crop.s, size: m.size / crop.s, t } : (P.markerSeen && t - P.markerSeen.t < 1.2 ? P.markerSeen : null);
          }
          if (!st.pending && t - (P.pillT || 0) > 0.25) {
            P.pillT = t;
            pill(ready ? `${tt.pill2.ready}${P.markerSeen ? ' · ' + tt.pill.markerOk.split(' ·')[0] : ''}` : `${tt.pill.ballOk} · ${putter ? tt.pill2.putterOk : tt.pill2.putterNo}`, ready ? 'armed' : '');
          }
          if (P.markerSeen) { const ms = P.markerSeen; octx.strokeStyle = '#FFD166'; octx.strokeRect((ms.x - ms.size * 0.7) * k, (ms.y - ms.size * 0.7) * k, ms.size * 1.4 * k, ms.size * 1.4 * k); }
        }
        P.prevG2 = g;
        if (!P.fc && P.rec.active && t - P.recStart > 20 && !st.pending && t - (P.moveT || 0) > 1.5) enqueue(async () => { const p = await P.rec.start(); P.recStart = p / 1000; });
      }
    }
    $('#puInfo').textContent = idle ? '💤' : `${P.fpsT.length} fps${P.levelOn && Number.isFinite(P.tilt) ? ' · 📐 ' + P.tilt.toFixed(1) + '°' : ''}`;
    if (cam.requestVideoFrameCallback) cam.requestVideoFrameCallback(loop); else requestAnimationFrame(loop);
  }
  function stop(silent = false) {
    if (!P.on && !P.stream) return;
    P.on = false;
    P.rec?.discard(); if (P.fc) { P.fc.clear(); P.fc = null; } P.stream?.getTracks().forEach(t => t.stop()); P.stream = null; cam.srcObject = null;
    octx.clearRect(0, 0, ov.width, ov.height);
    try { P.wake?.release(); } catch {}
    $('#puEmpty').classList.remove('hidden'); $('#puCamBtn').textContent = T().start; $('#puCamBtn').classList.add('primary'); pill(T().off);
    if (!silent && P.session.length >= 3) speakSession(false);
  }
  $('#puCamBtn').onclick = () => (P.on ? stop() : start());
  $('#puFlip').onclick = async () => { S.camera = S.camera === 'user' ? 'environment' : 'user'; X.saveSettings(); if (P.on) { stop(true); await start(); } };

  // ---------- import (Slo-Mo, PuttrLab and other exports) ----------
  $('#puImport').onchange = async e => {
    const files = [...e.target.files]; e.target.value = '';
    if (!files.length) return;
    unlockVoice(); stop(true); X.stopSwingCamera();
    const state = { cancelled: false, video: null, preferTs: null };
    const cancel = () => { state.cancelled = true; state.video?.pause(); };
    const out = [];
    // already imported (same file name and date): skip, so nothing is saved twice
    // Videos imported before v2.7.3 may be cut short: importing them again replaces them.
    const mineAll = (await myPutts()).filter(r => r.source === 'import' && r.fileName);
    const key = r => `${r.fileName}|${r.fileDate}`;
    const have = new Set(mineAll.filter(r => r.importV >= 2).map(key));
    let replaced = 0;
    for (let i = 0; i < files.length && !state.cancelled; i++) {
      const k = `${files[i].name}|${files[i].lastModified}`;
      if (have.has(k)) { out.push({ name: files[i].name, saved: 0, dup: true }); continue; }
      for (const old of mineAll.filter(r => key(r) === k)) { await X.store.deleteSwing(old.id); replaced++; }
      const r = await importOne(files[i], files.length > 1 ? `${i + 1}/${files.length}: ` : '', state, cancel);
      if (r.ts && r.saved) state.preferTs ||= r.ts;
      out.push(r);
    }
    X.unbusy();
    const dups = out.filter(r => r.dup).length;
    void replaced;
    const swings = files.filter((f, i) => out[i] && out[i].swing);
    if (swings.length && !state.cancelled) {
      X.toast(LG() === 'bg' ? `${swings.length} видео с пълен замах · внасям ги в Запис` : `${swings.length} full-swing video${swings.length > 1 ? 's' : ''} · importing in Record`, 3500);
      await X.importSwings(swings);
      if (swings.length === files.length) return;
    }
    const t = T(), saved = out.reduce((a, r) => a + r.saved, 0);
    $('#puImportReport').innerHTML = `<div class="card"><b>${X.esc(t.imported(saved, files.length))}</b>
      ${dups ? `<div class="small">${LG() === 'bg' ? `${dups} видео вече са внесени · пропуснати` : `${dups} video${dups > 1 ? 's' : ''} already imported · skipped`}</div>` : ''}
      ${replaced ? `<div class="small">${LG() === 'bg' ? `${replaced} стари пата от същите видеа са заменени с нови, цели` : `${replaced} older putt${replaced > 1 ? 's' : ''} from the same videos replaced by new, complete ones`}</div>` : ''}
      ${out.map(r => `<div class="small muted">${X.esc(r.name)}: ${r.dup ? (LG() === 'bg' ? 'вече е внесено' : 'already imported') : r.swing ? (LG() === 'bg' ? 'пълен замах → раздел Запис' : 'full swing → Record tab') : r.error ? 'error: ' + X.esc(r.error) : r.saved ? X.esc(t.found(r.saved, r.view === 'overhead' ? t.viewO : t.viewF, r.ts)) + (r.marker ? ' · ' + t.marker : '') : t.noneFound}</div>`).join('')}
      ${saved ? '' : `<p class="small muted">${X.esc(t.tsHint)}</p>`}</div>`;
    if (saved) speakSession(true);
  };

  // play the video on screen and call fn(mediaTime) for each frame; adapts speed to keep up
  function playEach(v, fn, { target = 30 } = {}) {
    return new Promise(res => {
      let done = false, ema = 10, rate = 1, lastAdj = 0, got = false;
      const finish = () => { if (done) return; done = true; v.pause(); res(); };
      v.addEventListener('ended', finish, { once: true });
      const iv = setInterval(() => { if (done) clearInterval(iv); else if (got && v.paused) { clearInterval(iv); finish(); } }, 300);
      const step = (now, meta) => {
        if (done) return; got = true;
        const t0 = performance.now(); fn(meta ? meta.mediaTime : v.currentTime); ema = ema * 0.85 + (performance.now() - t0) * 0.15;
        if (performance.now() - lastAdj > 400) {
          lastAdj = performance.now();
          const want = Math.max(0.1, Math.min(1, 1000 / (ema * 1.3) / target));
          if (Math.abs(want - rate) > 0.05) { rate = want; try { v.playbackRate = rate; } catch {} }
        }
        if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(step); else requestAnimationFrame(() => step());
      };
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(step); else requestAnimationFrame(() => step());
      v.play().catch(finish);
    });
  }
  async function importOne(file, label, state, cancel) {
    const t = T();
    const r = { name: file.name || 'video', saved: 0, ts: 1, view: null, marker: false };
    const host = $('#busyVideo'), bov = $('#busyOverlay'), bctx = bov.getContext('2d');
    const url = URL.createObjectURL(file);
    const dbg = { name: r.name, size: file.size, type: file.type, passes: [], snaps: [] };
    P.imports.push(dbg); if (P.imports.length > 6) P.imports.shift();
    let v;
    try {
      let pose = null; try { pose = await X.getPose(); } catch (e) { dbg.poseError = e.message; } // (loads once; hides the busy box when done)
      X.busy(`${label}${t.looking}`, 0, cancel);
      host.classList.remove('hidden');
      v = makeVideo(url, host); state.video = v;
      await loaded(v);
      bov.width = v.videoWidth; bov.height = v.videoHeight; host.style.width = `min(100%, ${(42 * v.videoWidth / v.videoHeight).toFixed(1)}vh)`;
      const dur = v.duration, ar = v.videoWidth / v.videoHeight;
      Object.assign(dbg, { dur, wh: [v.videoWidth, v.videoHeight] });
      await seek(v, 0);
      try { await v.play(); v.pause(); } catch {
        await new Promise((res, rej) => { const b = $('#busyTap'); b.textContent = LG() === 'bg' ? 'Натиснете за старт' : 'Tap to start'; b.classList.remove('hidden'); b.onclick = () => { b.classList.add('hidden'); v.play().then(() => { v.pause(); res(); }, rej); }; });
      }
      await seek(v, 0);
      // pixel canvas for the ball/putter tracker. Wide videos (screen recordings, landscape exports)
      // keep 180 px of height so a small ball is still a few pixels across.
      const w = ar > 1.78 ? Math.min(480, Math.round(180 * ar)) : 320, h = Math.max(2, Math.round(w / ar));
      const small = Object.assign(document.createElement('canvas'), { width: w, height: h });
      // body tracking gets its own (GPU-friendly) canvas, up to 640 px like the swing importer
      const ps = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
      const pcv = Object.assign(document.createElement('canvas'), { width: Math.round(v.videoWidth * ps), height: Math.round(v.videoHeight * ps) }), pcx = pcv.getContext('2d');
      const poseOf = () => { pcx.drawImage(v, 0, 0, pcv.width, pcv.height); try { return pose ? pose.detect(pcv, performance.now()) : null; } catch { return null; } };
      P.crop ||= Object.assign(document.createElement('canvas'), { width: 224, height: 224 });
      const snap = mt => { try { const c = Object.assign(document.createElement('canvas'), { width: 240, height: Math.round(240 / ar) }); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); dbg.snaps.push({ t: +mt.toFixed(2), jpg: c.toDataURL('image/jpeg', 0.6) }); } catch {} };
      const votes = { body: 0, ghost: 0, ball: 0, n: 0 };
      let view = null;
      const reader = await loadAruco().then(A => makeMarkerReader(A)).catch(() => null);
      // pass 1: a few frames to see which view this is.
      // Body view = an UPRIGHT golfer (hips below the shoulders). An overhead camera sees the golfer
      // from above and the AI then often finds an upside-down "ghost" body: that counts as overhead.
      await playEach(v, () => {
        if (state.cancelled || view) { v.pause(); return; }
        const g = grayOf(small, v);
        let sum = 0; for (let i = 0; i < g.length; i += 16) sum += g[i];
        if (sum / (g.length / 16) < 8) return; // not decoded yet (black frame)
        const lm = poseOf();
        const up = isUprightBody(lm), ghost = !up && lm && [11, 12, 23, 24].reduce((a, i) => a + lm[i * 3 + 2], 0) / 4 > 0.5;
        votes.n++; if (up) votes.body++; if (ghost) votes.ghost++; if (findBall(g, w, h)) votes.ball++;
        if ((votes.n >= 8 && (votes.body >= votes.n * 0.6 || (votes.ball >= votes.n * 0.6 && votes.body <= votes.n * 0.2))) || votes.n >= 15) {
          view = votes.body >= votes.n * 0.4 ? 'face-on' : votes.ball >= votes.n * 0.3 || votes.ghost >= votes.n * 0.4 ? 'overhead' : P.view;
          v.pause();
        }
      }, { target: 10 });
      if (state.cancelled) return r;
      view ||= P.view;
      dbg.votes = votes; dbg.firstView = view;
      // pass 2 (and 3): track every frame with the view we think it is; if that finds no putt,
      // try the other view before we say "no putt"
      const order = view === 'face-on' ? ['face-on', 'overhead'] : ['overhead', 'face-on'];
      for (const vw of order) {
        if (state.cancelled || r.saved || r.swing) break;
        if (vw !== order[0] && vw === 'face-on' && !votes.body) continue; // no upright body was seen at all
        const pd = { view: vw };
        dbg.passes.push(pd);
        const faceFrames = [], pend = [];
        let stream = null, nextSnap = vw === order[0] ? 0 : Infinity;
        await seek(v, 0);
        await playEach(v, mt => {
          if (state.cancelled) { v.pause(); return; }
          if (mt >= nextSnap && dbg.snaps.length < 3) { snap(mt); nextSnap = dur * (dbg.snaps.length === 1 ? 0.45 : 0.85); }
          if (vw === 'face-on') {
            const lm = poseOf();
            if (lm) faceFrames.push({ t: mt, lm });
            bctx.clearRect(0, 0, bov.width, bov.height); if (lm) drawSkeleton(bctx, lm, bov.width, bov.height, { width: Math.max(3, bov.width / 200) });
          } else {
            stream ||= new OverheadStream({ w, h, preferTs: state.preferTs, hand: S.hand, stimp: +S.stimp, reader, alts: true, onPutt: res => pend.push(res) });
            const g = grayOf(small, v);
            stream.push(mt, g, cropOf(v, stream.ball, w));
            bctx.clearRect(0, 0, bov.width, bov.height);
            if (stream.ball) { const k = bov.width / w; bctx.strokeStyle = '#3DDC84'; bctx.lineWidth = Math.max(3, bov.width / 250); bctx.beginPath(); bctx.arc(stream.ball.x * k, stream.ball.y * k, stream.ball.r * k * 1.6, 0, 7); bctx.stroke(); }
          }
          X.busy(`${label}${t.looking}${vw !== order[0] ? (LG() === 'bg' ? ' (втори опит)' : ' (2nd try)') : ''} ${Math.round(100 * mt / dur)}%`, mt / dur, cancel);
        }, { target: 25 });
        if (state.cancelled) return r;
        if (vw === 'face-on') {
          pd.frames = faceFrames.length; pd.upright = faceFrames.filter(f => isUprightBody(f.lm)).length;
          // a sample of the body tracking (every 3rd frame) for the report
          pd.sample = faceFrames.filter((f, i) => i % 3 === 0).slice(0, 80).map(f => ({ t: +f.t.toFixed(3), lm: f.lm.map(x => Math.round(x * 1000) / 1000) }));
          // hands above the shoulders of an upright body = a full swing, not a putt -> the swing importer
          pd.high = fullSwingFrames(faceFrames);
          if (pd.high >= 4) { r.view = 'face-on'; r.swing = true; break; }
          // slow-motion speed: the one that finds most putts with a believable stroke time (~0.9 s)
          let best = { list: [], ts: 1, err: Infinity };
          for (const ts of state.preferTs ? [state.preferTs, 1, 2, 4, 8] : [1, 2, 4, 8]) {
            const list = findPutts(faceFrames, ar, { ts, hand: S.hand });
            if (!list.length) continue;
            const tt = list.map(s => (s.times.impact - s.times.address) / ts).sort((a, b) => a - b)[list.length >> 1];
            const err = Math.abs(Math.log(tt / 0.9));
            if (list.length > best.list.length || (list.length === best.list.length && err < best.err - 0.2)) best = { list, ts, err };
          }
          pd.found = best.list.length; pd.ts = best.ts;
          if (!best.list.length) continue;
          r.view = 'face-on'; r.ts = best.ts;
          for (let i = 0; i < best.list.length && !state.cancelled; i++) {
            const s = best.list[i];
            X.busy(`${label}${t.cutting(i + 1, best.list.length)}`, (i + 0.5) / best.list.length, cancel);
            const whole = dur <= 12 && best.list.length === 1;
            const a = whole ? 0 : Math.max(0, s.times.address - 0.6 * r.ts), b = whole ? dur : Math.min(dur, s.times.finish + 0.6 * r.ts);
            const clip = await cutClip(v, a, b, { quality: S.quality });
            const fr = faceFrames.filter(f => f.t >= a - 0.05 && f.t <= b + 0.05).map(f => ({ t: +(f.t - a + clip.offset).toFixed(4), lm: f.lm }));
            const rec = await saveFaceOn({ blob: clip.blob, frames: fr, ar, ts: r.ts, source: 'import', fileName: file.name, fileDate: file.lastModified, start: Math.max(0, fr[0]?.t ?? 0), importV: 2 });
            if (rec) { r.saved++; P.session.push(rec); P.lastId = rec.id; }
          }
        } else {
          if (stream) stream.flush();
          if (dur <= 12 && pend.length > 1) { // one putt per short export: keep the one where the ball rolled farthest
            const roll = q => Math.max(0, ...(q.ballTrack || []).map(p => Math.hypot((p.x - q.ball.x) * w, (p.y - q.ball.y) * h)));
            pend.sort((a, b) => roll(b) - roll(a)); pd.dropped = pend.length - 1; pend.length = 1;
          }
          Object.assign(pd, { frames: stream ? stream.frames.length : 0, ball: !!(stream && (stream.ball || stream.putts.length)), found: pend.length, fails: stream && stream.fails, log: stream && stream.log, wh: [w, h] });
          if (!pend.length) continue;
          r.view = 'overhead';
          for (let i = 0; i < pend.length && !state.cancelled; i++) {
            const res = pend[i], ts = res.ts || 1; r.ts = ts;
            if (Number.isFinite(res.metrics.faceAngle)) r.marker = true;
            X.busy(`${label}${t.cutting(i + 1, pend.length)}`, (i + 0.5) / pend.length, cancel);
            // a short export (PuttMotion, PuttrLab: one putt, a few seconds) is kept whole: nothing is cut off
            const whole = dur <= 12 && pend.length === 1;
            const a = whole ? 0 : Math.max(0, res.seg.times.address - 1.0 * ts), b = whole ? dur : Math.min(dur, res.seg.times.finish + 1.2 * ts);
            const clip = await cutClip(v, a, b, { quality: S.quality });
            const rec = await saveOverhead({ blob: clip.blob, res, shift: clip.offset - a, ar, source: 'import', fileName: file.name, fileDate: file.lastModified, importV: 2 });
            if (rec) { r.saved++; P.session.push(rec); P.lastId = rec.id; }
          }
        }
      }
      r.view ||= view;
    } catch (err) { if (!state.cancelled) { r.error = err.message; dbg.error = err.message; } }
    finally {
      dbg.result = { saved: r.saved, view: r.view, swing: !!r.swing, ts: r.ts, marker: r.marker };
      (window.__puttDbg ||= []).push(dbg);
      host.classList.add('hidden'); bctx.clearRect(0, 0, bov.width, bov.height);
      v?.remove(); URL.revokeObjectURL(url);
      renderResults($('#puRes'), null); renderSession(); renderList();
    }
    return r;
  }

  // ---------- last putt, session, list ----------
  async function renderLast(rec) {
    const th = await X.store.getThumb(rec.id), f = rec.faults[0] && puttFaultText(rec.faults[0].id, LG());
    $('#puLast').innerHTML = `<div class="card last-swing" data-id="${rec.id}">${th ? `<img src="${URL.createObjectURL(th)}" alt="">` : ''}
      <div><div><span class="score ${X.scoreClass(rec.score)}" style="position:static">${rec.score}</span> <b>${T().last}</b> · ${rec.view === 'overhead' ? T().viewO : T().viewF}</div>
      <div class="muted small">${X.esc(puttLine(rec))}</div><div class="small muted">${f ? X.esc(f.title) : X.esc(T().walkGood)}</div></div></div>`;
    $('#puLast .card').onclick = () => openViewer(rec.id);
  }
  const puttLine = rec => {
    const m = rec.metrics, u = U(), bits = [];
    if (Number.isFinite(m.rhythm)) bits.push(`${LG() === 'bg' ? 'Ритъм' : 'Rhythm'} ${fmtPutt('rhythm', m.rhythm, u)}`);
    if (Number.isFinite(m.totalTime)) bits.push(fmtPutt('totalTime', m.totalTime, u));
    if (Number.isFinite(m.faceAngle)) bits.push(`${LG() === 'bg' ? 'Лице' : 'Face'} ${fmtPutt('faceAngle', m.faceAngle, u)}`);
    if (Number.isFinite(m.estDistance)) bits.push(`≈${fmtPutt('estDistance', m.estDistance, u)}`);
    return bits.join(' · ');
  };
  function sessionStats() {
    const s = P.session, c = puttConsistency(s);
    const withRes = s.filter(r => r.result && r.result.length), made = withRes.filter(r => r.result.includes('made')).length;
    const counts = {}; for (const r of s) for (const f of r.faults.slice(0, 2)) counts[f.id] = (counts[f.id] || 0) + 1;
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    return { c, withRes: withRes.length, made, top: top && top[1] >= Math.max(2, s.length * 0.3) ? top[0] : null, topN: top ? top[1] : 0 };
  }
  function renderSession() {
    const t = T(), s = P.session, bg = LG() === 'bg';
    if (!s.length) { $('#puSummary').innerHTML = ''; return; }
    const st = sessionStats(), lines = puttSessionText(st.c, { lang: LG() });
    const ft = st.top ? puttFaultText(st.top, LG()) : null;
    const f2 = v => Number.isFinite(v) ? (bg ? v.toFixed(2).replace('.', ',') : v.toFixed(2)) : '–';
    $('#puSummary').innerHTML = `<div class="card"><div class="section-head"><b>${t.sessionH} · ${X.esc(t.seen(s.length))}</b><button class="btn small" id="puNew">${t.newSession}</button></div>
      <div class="pu-stat"><div><b>${st.withRes ? Math.round(100 * st.made / st.withRes) + '%' : '–'}</b><span class="small muted">${t.made}${st.withRes ? ` (${st.made}/${st.withRes})` : ''}</span></div>
        <div><b>${f2(st.c.rhythmMean)}${Number.isFinite(st.c.rhythmMean) ? ':1' : ''}</b><span class="small muted">${t.avgRhythm}</span></div>
        <div><b>${Number.isFinite(st.c.totalTimeSd) ? '±' + f2(st.c.totalTimeSd) : '–'}</b><span class="small muted">${t.spread}</span></div></div>
      ${lines.map(l => `<div class="small">${X.esc(l)}</div>`).join('')}
      ${ft ? `<div class="cc-fix" style="margin-top:8px"><div class="cc-k">${t.topFault} (${st.topN}/${s.length})</div><b>${X.esc(ft.title)}</b><div class="fault-cue">“${X.esc(ft.cue)}”</div><div class="small"><b>${t.drill}:</b> ${X.esc(ft.drill)}</div></div>` : ''}
      <button class="btn primary wide" id="puCoachS">${t.coachSession}</button></div>`;
    $('#puNew').onclick = () => { P.session = []; P.lastId = null; $('#puCount').textContent = '0'; $('#puLast').innerHTML = ''; renderSession(); renderResults($('#puRes'), null); };
    $('#puCoachS').onclick = () => speakSession(false);
  }
  function speakSession(short) {
    const s = P.session; if (!s.length) return;
    const st = sessionStats(), lines = puttSessionText(st.c, { lang: LG() });
    const parts = [T().sessSaid(s.length), ...lines];
    if (st.withRes) parts.push(LG() === 'bg' ? `Вкарани ${st.made} от ${st.withRes}.` : `Made ${st.made} of ${st.withRes}.`);
    if (st.top) { const ft = puttFaultText(st.top, LG()); parts.push(`${T().topFault}: ${ft.title}. ${ft.cue}`); if (!short) parts.push(`${T().drill}: ${ft.drill}`); }
    speak(parts.join(' '), { force: true });
  }
  // ---------- putt library (its own page in the Putting tab) ----------
  P.page = 'practice'; P.filter = 'all'; P.limit = 40; P.lastSeen = localStorage.getItem('gsc-last-putt') || null;
  // every putt keeps a number: 1 = the first one saved
  const puttNumbers = all => { const m = new Map(); [...all].sort((a, b) => a.createdAt - b.createdAt).forEach((r, i) => m.set(r.id, i + 1)); return m; };
  function showPage(pg) {
    P.page = pg;
    $$('#puSeg button').forEach(b => b.classList.toggle('active', b.dataset.p === pg));
    $('#puPractice').classList.toggle('hidden', pg !== 'practice'); $('#puLibrary').classList.toggle('hidden', pg !== 'library');
    if (pg === 'library') { if (P.on) stop(true); renderList(); }
  }
  $$('#puSeg button').forEach(b => b.onclick = () => showPage(b.dataset.p));
  $('#puMore').onclick = () => { P.limit += 40; renderList(); };
  const FILTERS = {
    all: () => true, 'face-on': r => r.view === 'face-on', overhead: r => r.view === 'overhead', fav: r => r.fav,
    made: r => (r.result || []).includes('made'), miss: r => (r.result || []).some(k => k !== 'made') && !(r.result || []).includes('made'),
    today: r => r.day === X.dayKey(),
  };
  async function renderList() {
    if (!$('#tab-putt').classList.contains('active')) return;
    const every = await myPutts(), t = T(), u = U();
    $('#puStats').textContent = every.length ? t.seen(every.length) : '';
    $('#puSegL').textContent = every.length ? `${t.library} (${every.length})` : t.library;
    if (P.page !== 'library') return;
    $('#puFilters').innerHTML = Object.keys(FILTERS).map(k => `<button class="chip ${P.filter === k ? 'active' : ''}" data-f="${k}">${t.f[k]} <span class="muted small">${every.filter(FILTERS[k]).length}</span></button>`).join('');
    $$('#puFilters .chip').forEach(c => c.onclick = () => { P.filter = c.dataset.f; P.limit = 40; renderList(); });
    const list = every.filter(FILTERS[P.filter] || FILTERS.all);
    const nums = puttNumbers(every); for (const r of every) r.num = nums.get(r.id);
    P.order = list.map(r => r.id);
    if (!every.length) { $('#puLibStats').innerHTML = ''; $('#puList').innerHTML = `<div class="card muted">${t.noPutts}</div>`; $('#puMore').classList.add('hidden'); return; }
    const tagged = list.filter(r => r.result && r.result.length), holed = tagged.filter(r => r.result.includes('made')).length;
    const sc = list.length ? Math.round(list.reduce((a, r) => a + (r.score || 0), 0) / list.length) : 0;
    const rh = list.map(r => r.metrics?.rhythm).filter(Number.isFinite).sort((a, b) => a - b);
    $('#puLibStats').innerHTML = `<div class="card small">${X.esc(t.libStats(list.length, sc, holed, tagged.length, rh.length ? fmtPutt('rhythm', rh[rh.length >> 1], u) : ''))}${tagged.length < 5 ? `<div class="muted" style="margin-top:6px">${X.esc(t.tagHint)}</div>` : ''}</div>`;
    if (!list.length) { $('#puList').innerHTML = `<div class="card muted">${t.noMatch}</div>`; $('#puMore').classList.add('hidden'); return; }
    const shown = list.slice(0, P.limit);
    $('#puMore').classList.toggle('hidden', list.length <= P.limit);
    $('#puList').innerHTML = shown.map(r => `<div class="putt-row${r.id === P.lastSeen ? ' last-seen' : ''}" data-id="${r.id}"><img data-th="${r.id}" alt="">
      <div><div><span class="num">#${r.num}</span>${r.claude ? ' 🧠' : ''} <span class="score ${X.scoreClass(r.score)}" style="position:static">${r.score}</span> <b>${r.distance ? mTxt(r.distance, LG()) : ''}</b> ${r.result && r.result.length ? r.result.map(k => t.res[k]).join(' ') : ''} ${r.fav ? '★' : ''}</div>
      <div class="small muted">${X.esc(puttLine(r))}</div>
      <div class="tag">${r.view === 'overhead' ? t.viewO : t.viewF}${r.source === 'import' ? ' · import' : ''} · ${new Date(r.createdAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${r.sentAt ? ' · ✓ Claude' : ''}</div></div>
      <span>${r.faults[0] ? '⚠︎' : '✓'}</span></div>`).join('');
    $$('#puList .putt-row').forEach(el => el.onclick = () => openViewer(el.dataset.id));
    const ls = P.lastSeen && $(`#puList .putt-row[data-id="${P.lastSeen}"]`); if (ls && P.scrollBack) { P.scrollBack = false; ls.scrollIntoView({ block: 'center' }); }
    for (const img of $$('#puList img[data-th]')) { const b = await X.store.getThumb(img.dataset.th); if (b) img.src = URL.createObjectURL(b); }
  }

  // ---------- send to Claude ----------
  async function sendToClaude(all = false) {
    const bg = LG() === 'bg', every = await myPutts();
    if (!every.length) return X.toast(T().none);
    const list = all ? every : every.filter(s => !s.sentAt);
    if (!list.length) return X.toast(T().nothingNew, 4000);
    const r3 = v => Math.round(v * 1000) / 1000;
    const data = { app: 'golf-swing-coach', kind: 'putts', version: X.APP_VERSION, engine: PUTT_ENGINE, created: new Date().toISOString(), ua: navigator.userAgent,
      golfer: { name: X.me().name, hand: S.hand, heightCm: S.heightCm, lang: LG() }, note: all ? 'all putts' : `only putts not sent before (${list.length} of ${every.length})`,
      putts: list.map(({ frames, ...r }) => ({ ...r, frames: frames ? frames.map(f => ({ t: r3(f.t), lm: f.lm.map(r3) })) : undefined })) };
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const file = new File([blob], `${X.me().name.replace(/[^\p{L}\p{N}]+/gu, '-')}-${all ? 'all' : 'new'}-putts-${list.length}-${X.dayKey()}.json`, { type: 'application/json' });
    X.shareFileWithTap(file, blob, async () => { const now = Date.now(); for (const s of list) { s.sentAt = now; await X.store.updateSwing(s); } renderList(); });
    void bg;
  }
  $('#puSend').onclick = () => sendToClaude(false);
  $('#puClaude').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f && X.importClaude) X.importClaude(f); };


  // ---------- putting report for Claude (its own file, not the swing report) ----------
  async function puttReport() {
    const every = await myPutts();
    const data = { app: 'golf-swing-coach', kind: 'putt-report', version: X.APP_VERSION, engine: PUTT_ENGINE, created: new Date().toISOString(), ua: navigator.userAgent,
      settings: { hand: S.hand, view: P.view, stimp: S.stimp, camera: S.camera, fps: S.fps, model: S.model },
      pose: X.poseStats ? X.poseStats() : null,
      imports: P.imports, // what each imported video showed: view votes, each pass, 3 small pictures
      live: { on: P.on, view: P.view, events: P.events, session: P.session.length, frameCapture: !!P.fc, ar: P.ar,
        fps: P.fpsT.length, frames: P.diag, upright: P.diag.filter(f => isUprightBody(f.lm)).length,
        overhead: P.cap && P.cap.log ? { log: P.cap.log.slice(-60), fails: (P.cap.fails || []).slice(-20), ball: P.cap.ball } : null },
      library: { putts: every.length, faceOn: every.filter(r => r.view === 'face-on').length, overhead: every.filter(r => r.view === 'overhead').length,
        recent: every.slice(0, 12).map(r => ({ at: r.createdAt, source: r.source, view: r.view, ts: r.ts, quality: r.quality || null, result: r.result, metrics: r.metrics, times: r.seg && r.seg.times })) },
      errors: X.errors ? X.errors() : [], screen: { w: innerWidth, h: innerHeight, standalone: !!navigator.standalone } };
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const file = new File([blob], `putt-report-${X.dayKey()}.json`, { type: 'application/json' });
    X.shareFileWithTap(file, blob, null, { msg: LG() === 'bg' ? 'Докладът е готов (с 3 малки снимки от последните видеа). Натиснете „Изпрати“ и изберете Claude.' : 'Report ready (with 3 small pictures from the last videos). Tap Send and pick Claude.' });
  }
  $('#puDiag').onclick = () => puttReport();


  // plain-text sheet that goes with the shared putt video (for a coach to read, score and send back)
  function puttAnalysisText(rec) {
    const bg = LG() === 'bg', u = U(), t = T(), m = rec.metrics || {}, L = [], rule = '────────────────────────────────';
    const sec = v => v == null ? '–' : (bg ? v.toFixed(2).replace('.', ',') : v.toFixed(2));
    L.push(bg ? 'АНАЛИЗ НА ПАТ · Putting Coach' : 'PUTT ANALYSIS · Putting Coach', rule);
    L.push(`${bg ? 'Голфър' : 'Golfer'}: ${X.me().name} · ${S.hand === 'L' ? (bg ? 'ляв' : 'left-handed') : (bg ? 'десен' : 'right-handed')} · ${S.heightCm} cm`);
    L.push(`${bg ? 'Дата' : 'Date'}: ${new Date(rec.createdAt).toLocaleString()} · ${bg ? 'Камера' : 'Camera'}: ${rec.view === 'overhead' ? t.viewO : t.viewF}${rec.ts > 1 ? ` · slow-mo ${rec.ts}×` : ''}`);
    L.push(`${t.dist}: ${rec.distance ? mTxt(rec.distance, LG()) : '–'} · ${t.result}: ${rec.result && rec.result.length ? rec.result.map(k => t.res[k]).join(', ') : '–'}${rec.view === 'overhead' ? ` · Stimp ${rec.stimp ?? S.stimp}` : ''}`);
    L.push(`${t.score}: ${rec.score}/100`);
    L.push('', bg ? 'ПОЗИЦИИ (секунди във видеото)' : 'KEY POSITIONS (seconds in the video)');
    L.push('  ' + PUTT_POSITIONS.filter(([k]) => rec.seg.times[k] != null).map(([k]) => `${t.pos[k]} ${sec(rec.seg.times[k])}`).join(' · '));
    L.push('', bg ? 'ГРЕШКИ (най-важната първа)' : 'FAULTS FOUND (most important first)');
    if (!rec.faults.length) L.push('  ' + t.noFault);
    rec.faults.forEach((f, i) => {
      const F = puttFaultText(f.id, LG());
      L.push(`  ${i + 1}. ${F.title} · ${bg ? 'сила' : 'severity'} ${Math.round(f.severity * 100)}%`, `     ${bg ? 'Защо' : 'Why'}: ${F.why}`, `     ${bg ? 'Мисъл' : 'Cue'}: “${F.cue}”`);
      if (i < 3) { (F.steps || []).forEach(st => L.push(`     – ${st}`)); if (F.drill) L.push(`     ${t.drill}: ${F.drill}`); }
    });
    const cs = puttSummary(rec, u);
    if (cs.good.length) { L.push('', bg ? 'КАКВО Е ДОБРЕ' : 'WHAT IS GOOD'); cs.good.forEach(g => L.push(`  ✓ ${g}`)); }
    L.push('', bg ? 'ВСИЧКИ ИЗМЕРВАНИЯ (стойност · идеално · оценка)' : 'ALL MEASUREMENTS (value · ideal · status)');
    const mark = { good: bg ? 'добре' : 'OK', warn: bg ? 'близо' : 'close', bad: bg ? 'извън' : 'OUT', na: '' };
    for (const k of ORDER.filter(k => Number.isFinite(m[k]))) L.push(`  ${puttMetricName(k, LG())}: ${fmtPutt(k, m[k], u)} · ${puttIdeal(k, u) || '–'} · ${mark[statusOf(k, m[k])] || ''}`);
    if (rec.claude) L.push('', ...noteLines(rec.claude, LG()));
    L.push('', bg ? 'КАК Е ИЗМЕРЕНО' : 'HOW THIS WAS MEASURED');
    L.push(rec.view === 'overhead'
      ? (bg ? '  Пиксели отгоре: топката (42,67 мм) дава мащаба; патерът и топката се следят кадър по кадър. Ъгълът на лицето е само с печатния маркер.' : '  Overhead pixels: the ball (42.67 mm) gives the scale; putter and ball are followed frame by frame. Face angle only with the printed marker.')
      : (bg ? '  AI проследява 33 точки на тялото (2D). Патерът и топката не се проследяват. Сантиметрите са от ръста.' : '  AI tracks 33 body points (2D). The putter and the ball are not tracked. Centimetres come from the golfer\'s height.'));
    L.push('', rule, bg ? 'ОЦЕНКА ОТ ТРЕНЬОР (попълнете и върнете)' : 'COACH REVIEW (please fill in and send back)');
    L.push(...(bg ? ['  Съгласен ли сте с грешка №1? Да / Не / Отчасти:', '  Коя е истинската главна грешка?', '  Пропусната грешка?', '  Вашата оценка на пата (0–100):', '  Оценка на този анализ (1–10):', '  Бележки:']
      : ['  Do you agree with fault #1? Yes / No / Partly:', '  What is the real main fault?', '  Any fault the app missed?', '  Your score for this putt (0–100):', '  Rate this analysis (1–10):', '  Notes:']).map(x => x));
    L.push('', `Putting Coach ${X.APP_VERSION} · engine ${PUTT_ENGINE}`);
    return L.join('\n');
  }

  // ---------- share a putt: video in slow motion with the lines + advice ----------
  async function sharePuttVideo(rec) {
    const bg = LG() === 'bg', u = U(), t = T();
    X.busy(bg ? 'Правя видеото…' : 'Making the video…', 0);
    let v, url;
    try {
      const blob = await X.store.getVideo(rec.id);
      // the source video must be ON SCREEN: iPhone Safari does not draw frames of a hidden video
      const host = $('#busyVideo'); host.classList.remove('hidden');
      url = URL.createObjectURL(blob); v = makeVideo(url, host); await loaded(v);
      host.style.width = `min(100%, ${(42 * v.videoWidth / v.videoHeight).toFixed(1)}vh)`;
      $('#busyOverlay').getContext('2d').clearRect(0, 0, $('#busyOverlay').width, $('#busyOverlay').height);
      const m = rec.metrics, cs = puttSummary(rec, u);
      const top = [`${t.putt} ${rec.score}`, rec.distance ? mTxt(rec.distance, LG()) : '', rec.view === 'overhead' ? t.viewO : t.viewF,
        Number.isFinite(m.rhythm) ? `${bg ? 'ритъм' : 'rhythm'} ${fmtPutt('rhythm', m.rhythm, u)}` : '', (rec.result || []).map(k => t.res[k]).join(' ')].filter(Boolean).join(' · ');
      const t0 = startT(rec), t1 = Math.min(v.duration || 1e9, endT(rec));
      const out = await renderShareVideo({
        video: v, t0, t1, slow: 2,
        draw: (ctx, tt, w, h) => {
          drawPuttOverlay(ctx, rec, tt, w, h, true);
          let pos = ''; for (const [k] of PUTT_POSITIONS) if (rec.seg.times[k] != null && Math.abs(rec.seg.times[k] - tt) < 0.05 * (rec.ts || 1)) pos = t.pos[k];
          drawBar(ctx, w, h, pos ? `${top} · ${pos}` : top, cs.fix ? `${cs.fix.title}: “${cs.fix.cue}”` : t.noFault);
        },
        card: {
          title: cs.fix ? cs.fix.title : t.walkGood,
          lines: [
            ...(cs.fix ? [cs.fix.line, `“${cs.fix.cue}”`, `${t.drill}: ${puttFaultText(cs.fix.id, LG()).drill}`] : []),
            ...rec.faults.slice(1, 3).map(f => { const F = puttFaultText(f.id, LG()); return `• ${F.title}: ${F.cue}`; }),
            ...cs.good.slice(0, 2).map(g => `✓ ${g}`),
          ],
          foot: `Putting Coach · ${new Date(rec.createdAt).toLocaleDateString()}`,
        },
        onProgress: p => X.busy(bg ? `Правя видеото… ${Math.round(p * 100)}%` : `Making the video… ${Math.round(p * 100)}%`, p),
      });
      const text = [top, cs.fix ? `${cs.fix.title}. ${cs.fix.line} “${cs.fix.cue}”` : t.noFault].join('\n');
      const stem = `putt-${new Date(rec.createdAt).toISOString().slice(0, 16).replace(/[:T]/g, '-')}`;
      const file = new File([out], `${stem}.mp4`, { type: 'video/mp4' });
      const sheet = new File([puttAnalysisText(rec)], `${stem}-analysis.txt`, { type: 'text/plain' });
      X.shareFileWithTap(file, out, null, { text, extra: [sheet], msg: bg ? 'Видеото и пълният анализ са готови. Натиснете „Изпрати“.' : 'Video and full analysis ready. Tap Send.' });
    } catch (e) { X.unbusy(); X.toast((bg ? 'Видеото не стана: ' : 'Could not make the video: ') + e.message, 4000); }
    finally { try { v?.remove(); } catch {} $('#busyVideo').classList.add('hidden'); if (url) setTimeout(() => URL.revokeObjectURL(url), 60000); }
  }

  // ---------- viewer ----------
  const pv = $('#pvVideo'), pc = $('#pvOverlay'), pctx = pc.getContext('2d');
  const VW = { rec: null, url: null, raf: 0, speed: 0.5 };
  const nearest = (fr, t) => { let lo = 0, hi = fr.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (fr[m].t < t) lo = m + 1; else hi = m; } return lo > 0 && Math.abs(fr[lo - 1].t - t) < Math.abs(fr[lo].t - t) ? lo - 1 : lo; };
  function updateNav() {
    const order = P.order && P.order.includes(VW.rec.id) ? P.order : [VW.rec.id], i = order.indexOf(VW.rec.id);
    $('#pvNavTxt').textContent = `#${VW.rec.num ?? '?'} · ${i + 1} ${LG() === 'bg' ? 'от' : 'of'} ${order.length}`;
    $('#pvPrevP').disabled = i <= 0; $('#pvNextP').disabled = i >= order.length - 1;
    VW.order = order; VW.idx = i;
  }
  const stepViewer = async d => { const id = VW.order && VW.order[VW.idx + d]; if (!id) return; stopSpeaking(); pv.pause(); $('#pvPlay').textContent = T().play; await openViewer(id); $('#pviewer .sheet-body').scrollTop = 0; };
  $('#pvPrevP').onclick = () => stepViewer(-1);
  $('#pvNextP').onclick = () => stepViewer(1);
  async function openViewer(id) {
    const rec = await X.store.getSwing(id), blob = await X.store.getVideo(id);
    if (!rec || !blob) return X.toast('Putt not found');
    fixOld(rec);
    if (rec.num == null || !(P.order || []).includes(id)) {
      const every = await myPutts(); rec.num = puttNumbers(every).get(id);
      if (!(P.order || []).includes(id)) P.order = every.map(r => r.id);
    }
    P.lastSeen = id; localStorage.setItem('gsc-last-putt', id); VW.dirty = (VW.dirty || 0) + 1;
    VW.rec = rec; if (VW.url) URL.revokeObjectURL(VW.url); VW.url = URL.createObjectURL(blob); pv.src = VW.url;
    $('#pviewer').classList.remove('hidden');
    updateNav();
    $('#pvTitle').textContent = `#${rec.num ?? ''} · ${T().putt} · ${rec.view === 'overhead' ? T().viewO : T().viewF} · ${new Date(rec.createdAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`;
    $('#pvFav').textContent = rec.fav ? '★' : '☆';
    await loaded(pv);
    $('#pvStage').style.aspectRatio = `${pv.videoWidth} / ${pv.videoHeight}`; $('#pvStage').style.setProperty('--ar', pv.videoWidth / pv.videoHeight);
    pc.width = pv.videoWidth; pc.height = pv.videoHeight;
    pv.currentTime = startT(rec); pv.playbackRate = VW.speed;
    renderInfo();
    // redraw only when something changes (saves battery while paused)
    cancelAnimationFrame(VW.raf); clearTimeout(VW.idleT); let lastKey = '';
    const d = () => {
      const key = `${pv.currentTime}|${pv.paused}|${VW.dirty}`;
      if (key !== lastKey || !pv.paused) { lastKey = key; draw(); }
      if (pv.paused) VW.idleT = setTimeout(() => { VW.raf = requestAnimationFrame(d); }, 120); else VW.raf = requestAnimationFrame(d);
    };
    d();
  }
  // skeleton / putter and ball lines for time t (viewer and shared video)
  function drawPuttOverlay(ctx, rec, t, w, h, lines) {
    const lw = Math.max(3, w / 240);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (rec.view === 'face-on' && rec.frames?.length) {
      const fr = rec.frames, i = nearest(fr, t);
      const hand = f => [(f.lm[45] + f.lm[48]) / 2 * w, (f.lm[46] + f.lm[49]) / 2 * h];
      if (lines) {
        const a = fr[nearest(fr, rec.seg.times.address)];
        if (a) { const [hx] = hand(a); ctx.setLineDash([8, 7]); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(hx, 0); ctx.lineTo(hx, h); ctx.stroke(); ctx.setLineDash([]);
          const nx = a.lm[0] * w, ny = a.lm[1] * h; ctx.strokeStyle = 'rgba(255,209,102,.8)'; ctx.beginPath(); ctx.arc(nx, ny, Math.max(10, Math.abs(a.lm[33] - a.lm[36]) * w * 0.35), 0, 7); ctx.stroke(); }
        ctx.strokeStyle = '#FFD166'; ctx.lineWidth = lw; ctx.beginPath();
        for (const f of fr) { if (f.t < rec.seg.times.address || f.t > Math.min(t, rec.seg.times.finish ?? t)) continue; const [x, y] = hand(f); ctx.lineTo(x, y); }
        ctx.stroke();
      }
      if (Math.abs(fr[i].t - t) < 0.15 * (rec.ts || 1)) drawSkeleton(ctx, fr[i].lm, w, h, { width: lw });
    } else if (rec.track) {
      const tr = rec.track, b = tr.ball;
      if (b && lines) {
        const bx = b.x * w, by = b.y * h, L = Math.max(w, h);
        ctx.setLineDash([10, 8]); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(bx - tr.axis.x * L, by - tr.axis.y * L); ctx.lineTo(bx + tr.axis.x * L, by + tr.axis.y * L); ctx.stroke(); ctx.setLineDash([]);
        ctx.strokeStyle = '#3DDC84'; ctx.lineWidth = lw * 0.7; ctx.beginPath(); ctx.arc(bx, by, b.r * w * 1.5, 0, 7); ctx.stroke();
      }
      if (lines) {
        ctx.strokeStyle = '#FFD166'; ctx.lineWidth = lw; ctx.beginPath();
        for (const p of tr.head) { if (p.t > t) break; if (p.t >= rec.seg.times.address - 0.05) ctx.lineTo(p.x * w, p.y * h); }
        ctx.stroke();
        ctx.strokeStyle = '#FF6BD6'; ctx.beginPath(); if (b) ctx.moveTo(b.x * w, b.y * h);
        for (const p of tr.ballTrack) { if (p.t > t) break; ctx.lineTo(p.x * w, p.y * h); }
        ctx.stroke();
      }
    }
  }
  // a short export kept whole (PuttMotion, PuttrLab) plays from its start to its end, not only the part we found
  const wholeClip = rec => rec.source === 'import' && rec.importV >= 2 && pv.duration && pv.duration <= 12.5;
  const startT = rec => wholeClip(rec) ? 0 : rec.start || 0;
  const endT = rec => wholeClip(rec) ? pv.duration - 0.05 : (rec.seg.times.finish ?? rec.seg.times.impact) + 0.6 * (rec.ts || 1);
  function draw() {
    const rec = VW.rec; if (!rec) return;
    const t = pv.currentTime, w = pc.width, h = pc.height;
    if (!pv.paused && t > endT(rec)) pv.currentTime = startT(rec);
    $('#pvScrub').value = Math.round((t - startT(rec)) / Math.max(0.01, endT(rec) - startT(rec)) * 1000);
    pctx.clearRect(0, 0, w, h);
    drawPuttOverlay(pctx, rec, t, w, h, $('#pvLines').checked);
    let label = '';
    let bestD = 0.04 * (rec.ts || 1);
    for (const [k] of PUTT_POSITIONS) { const d = rec.seg.times[k] != null ? Math.abs(rec.seg.times[k] - t) : Infinity; if (d < bestD) { bestD = d; label = T().pos[k]; } }
    $('#pvPos').textContent = label; $('#pvPos').style.display = label ? '' : 'none';
  }
  const seekTo = t => { pv.pause(); $('#pvPlay').textContent = T().play; pv.currentTime = Math.max(0, t); };
  $('#pvPlay').onclick = () => { if (pv.paused) { pv.playbackRate = VW.speed; pv.play(); $('#pvPlay').textContent = T().pause; } else { pv.pause(); $('#pvPlay').textContent = T().play; } };
  $('#pvPrev').onclick = () => seekTo(pv.currentTime - 1 / 30);
  $('#pvNext').onclick = () => seekTo(pv.currentTime + 1 / 30);
  $('#pvScrub').oninput = e => { const r = VW.rec; if (r) seekTo(startT(r) + (+e.target.value / 1000) * (endT(r) - startT(r))); };
  $$('#pvSpeeds .chip[data-s]').forEach(c => c.onclick = () => { VW.speed = +c.dataset.s; pv.playbackRate = VW.speed; $$('#pvSpeeds .chip[data-s]').forEach(x => x.classList.toggle('active', x === c)); });
  ['input', 'change', 'click'].forEach(ev => $('#pviewer').addEventListener(ev, () => { VW.dirty = (VW.dirty || 0) + 1; }, { passive: true }));
  $('#pvClose').onclick = () => { stopSpeaking(); pv.pause(); cancelAnimationFrame(VW.raf); clearTimeout(VW.idleT); P.scrollBack = true; $('#pviewer').classList.add('hidden'); renderList(); };
  $('#pvShareVid').onclick = () => { pv.pause(); sharePuttVideo(VW.rec); };
  $('#pvFav').onclick = async () => { VW.rec.fav = !VW.rec.fav; await X.store.updateSwing(VW.rec); $('#pvFav').textContent = VW.rec.fav ? '★' : '☆'; };
  $('#pvDelete').onclick = async () => {
    if (!confirm(T().delQ)) return;
    await X.store.deleteSwing(VW.rec.id); P.session = P.session.filter(r => r.id !== VW.rec.id);
    $('#pviewer').classList.add('hidden'); renderSession(); renderList();
  };
  const statusOf = (k, v) => { if (PUTT_METRICS[k]) return puttStatus(k, v); const M = puttMeta(k); if (!M || M.ideal[1] >= 99) return 'na'; const [lo, hi] = M.ideal; if (v >= lo && v <= hi) return 'good'; return Math.abs(v < lo ? lo - v : v - hi) < (hi - lo) * 0.75 ? 'warn' : 'bad'; };
  const ORDER = ['rhythm', 'totalTime', 'backTime', 'fwdTime', 'accel', 'startVsTarget', 'aimVsTarget', 'pathVsTarget', 'faceAngle', 'pathAngle', 'startDir', 'impactPoint', 'ballSpeed', 'estDistance', 'strokeLen', 'throughCm', 'backLen', 'throughLen', 'lenRatio', 'headMove', 'headLift', 'shoulderShare', 'shoulderRock', 'hipSway'];
  function renderInfo() {
    const rec = VW.rec, m = rec.metrics, u = U(), t = T(), bg = LG() === 'bg';
    $('#pvPositions').innerHTML = PUTT_POSITIONS.map(([k], i) => rec.seg.times[k] != null ? `<button class="chip" data-k="${k}">${i + 1}. ${t.pos[k]}</button>` : '').join('');
    $$('#pvPositions .chip').forEach(c => c.onclick = () => { seekTo(rec.seg.times[c.dataset.k]); $$('#pvPositions .chip').forEach(x => x.classList.toggle('active', x === c)); });
    const cs = puttSummary(rec, u);
    $('#pvCoach').innerHTML = `<div class="card coach-card"><div class="cc-row"><span class="cc-score ${X.scoreClass(rec.score)}">${rec.score}</span>
      <div class="cc-meta"><b>${t.score}</b><span class="muted small">${bg ? 'Ритъм' : 'Rhythm'} ${Number.isFinite(m.rhythm) ? fmtPutt('rhythm', m.rhythm, u) : '–'} · ${t.rhythmGood}</span>
      ${rec.quality ? `<span class="small">${bg ? 'Точност на измерването' : 'Measurement accuracy'}: <b>${{ high: bg ? 'висока' : 'high', medium: bg ? 'средна' : 'medium', low: bg ? 'ниска' : 'low' }[rec.quality.level]}</b> <span class="muted">(${rec.quality.fps} ${bg ? 'кадъра/с' : 'fps'} · ${bg ? 'топката видяна' : 'ball seen'} ${rec.quality.balls}×)</span></span>` : ''}</div></div>
      ${cs.good.length ? `<div class="cc-good">${cs.good.map(g => `<div>✅ ${X.esc(g)}</div>`).join('')}</div>` : ''}
      ${cs.fix ? `<div class="cc-fix"><div class="cc-k">${t.fixFirst}</div><b>${X.esc(cs.fix.title)}</b><div class="small">${X.esc(cs.fix.line)}</div><div class="fault-cue">“${X.esc(cs.fix.cue)}”</div></div>` : `<div class="cc-good">👏 ${X.esc(t.noFault)}</div>`}
      <button class="btn primary wide" id="pvWalk">${t.coachMe}</button></div>`;
    $('#pvWalk').onclick = () => walk();
    renderResults($('#pvRes'), rec);
    $('#pvClaude').innerHTML = noteCard(rec.claude, LG());
    $$('#pvClaude .cl-marks .chip').forEach(b => b.onclick = () => seekTo(rec.claude.marks[+b.dataset.i].t));
    $('#pvClaude .cl-say')?.addEventListener('click', () => { unlockVoice(); speak(noteSpeech(rec.claude), { interrupt: true, force: true }); });
    $('#pvFaults').innerHTML = rec.faults.length ? rec.faults.map((f, i) => {
      const F = puttFaultText(f.id, LG()), cls = f.severity > 0.6 ? 'sev-high' : f.severity < 0.25 ? 'sev-low' : '';
      return `<div class="fault ${cls}" data-id="${f.id}"><div class="fault-title"><span>${i === 0 ? '① ' : ''}${X.esc(F.title)}</span></div>
        <div class="fault-cue">“${X.esc(F.cue)}”</div><div class="why">${X.esc(F.why)}</div>
        <ol class="small">${F.steps.map(s => `<li>${X.esc(s)}</li>`).join('')}</ol><div class="small"><b>${t.drill}:</b> ${X.esc(F.drill)}</div>
        <div class="fault-actions"><button class="btn small primary" data-act="say">${t.listen}</button></div></div>`;
    }).join('') : `<div class="card muted">${t.noFault}</div>`;
    $$('#pvFaults .fault').forEach(el => el.querySelector('[data-act=say]').onclick = () => {
      const F = puttFaultText(el.dataset.id, LG());
      seekTo(rec.seg.times.impact);
      speak(`${F.title}. ${F.why} ${F.steps.join(' ')} ${t.drill}: ${F.drill}`, { interrupt: true, force: true });
    });
    const keys = ORDER.filter(k => Number.isFinite(m[k]));
    const bad = new Set(rec.faults.flatMap(f => FAULT_METRIC[f.id] || []));
    $('#pvMetrics').innerHTML = `<table class="mtable">${keys.map(k => {
      const st0 = statusOf(k, m[k]), st = bad.has(k) && st0 !== 'good' ? 'bad' : st0;
      const approx = k === 'faceAngle' && rec.track?.marker?.fps && rec.track.marker.fps < 100 ? ` <span class="muted small">(${bg ? 'приблизително: снимайте Slo-Mo' : 'approx.: film Slo-Mo'})</span>` : '';
      return `<tr data-k="${k}"><td><span class="dot ${st}"></span>${X.esc(puttMetricName(k, LG()))}${approx}</td><td class="v">${X.esc(fmtPutt(k, m[k], u))}</td><td class="i">${X.esc(puttIdeal(k, u))}</td></tr>
        <tr class="mexp hidden" data-exp="${k}"><td colspan="3">${X.esc(puttMetricWhat(k, LG()))}</td></tr>`;
    }).join('')}</table><p class="muted small">${t.tapRow} ${X.esc(t.cmNote(u.heightCm))}</p>`;
    $$('#pvMetrics tr[data-k]').forEach(tr => tr.onclick = () => {
      const ex = $(`#pvMetrics tr[data-exp="${tr.dataset.k}"]`); ex.classList.toggle('hidden');
      if (!ex.classList.contains('hidden')) speak(`${puttMetricName(tr.dataset.k, LG())}. ${fmtPutt(tr.dataset.k, m[tr.dataset.k], { ...u, speech: true })}. ${puttMetricWhat(tr.dataset.k, LG())}`, { interrupt: true, force: true });
    });
  }
  // short voice walkthrough: top (rhythm), impact (the fix), finish (drill)
  async function walk() {
    const rec = VW.rec, m = rec.metrics, u = U(), bg = LG() === 'bg';
    stopSpeaking(); unlockVoice();
    const cap = x => { const c = $('#pvCaption'); c.textContent = x || ''; c.classList.toggle('hidden', !x); };
    const line = async (tm, text) => { if (tm != null) seekTo(tm); cap(text); const t0 = performance.now(); await speak(text, { force: true }); const left = text.split(/\s+/).length * 280 + 500 - (performance.now() - t0); if (left > 0) await new Promise(r => setTimeout(r, left)); };
    const cs = puttSummary(rec, u);
    await line(rec.seg.times.address, bg ? 'Стойка. Гледам главата, раменете и ръцете.' : 'Address. I watch your head, shoulders and hands.');
    if (Number.isFinite(m.backTime)) await line(rec.seg.times.top, bg ? `Горе. Замахът назад отне ${fmtPutt('backTime', m.backTime, { ...u, speech: true })}.` : `Top. Your backstroke took ${fmtPutt('backTime', m.backTime, { ...u, speech: true })}.`);
    if (Number.isFinite(m.rhythm)) await line(rec.seg.times.impact, bg ? `Удар. Ритъмът е ${fmtPutt('rhythm', m.rhythm, { ...u, speech: true })}. Добре е около 2 към 1.` : `Impact. Your rhythm is ${fmtPutt('rhythm', m.rhythm, { ...u, speech: true })}. Good is about 2 to 1.`);
    for (const g of cs.good) await line(null, g);
    if (cs.fix) { const F = puttFaultText(cs.fix.id, LG()); await line(rec.seg.times.impact, `${F.title}. ${F.why}`); await line(rec.seg.times.finish, `${F.steps.join(' ')} ${T().drill}: ${F.drill}`); }
    else await line(rec.seg.times.finish, T().noFault);
    cap('');
  }

  // ---------- public ----------
  function onShow() { applyText(); renderList(); renderSession(); }
  function onProfile() { P.session = []; P.lastId = null; $('#puLast').innerHTML = ''; $('#puImportReport').innerHTML = ''; $('#puCount').textContent = '0'; renderSession(); renderList(); }
  applyText();
  $$('#puView .chip').forEach(x => x.classList.toggle('active', x.dataset.v === P.view));
  return { onShow, onProfile, stop: () => stop(true), isOn: () => P.on, applyText, sendAll: () => sendToClaude(true),
    _test: { saveFaceOn: async o => { const r = await saveFaceOn(o); if (r) await afterPutt(r); return r; }, openViewer } }; // test hook
}
