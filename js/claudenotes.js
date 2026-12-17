// Claude's deep analysis, brought back into the app.
// You send swings/putts to Claude; Claude answers with a small file "claude-review-….json".
// Importing it adds Claude's notes to each swing (shown in the viewer, spoken, shared) and a
// session review on the Coach tab. Pure helpers here; the import itself is in app.js.
//
// File format (version 1):
// { app: 'golf-swing-coach', kind: 'claude-review', version: 1, created, lang: 'bg'|'en',
//   session: { title, summary: [..], priorities: [{ title, why, cue, drill }], plan: [..] },
//   items: { <swing or putt id>: { headline, points: [..], fix: { title, cue, why, drill },
//            marks: [{ t: <seconds in the video>, label }], verdict, at: <createdAt ms, used when the id is not found> } } }

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const str = (v, n = 600) => typeof v === 'string' ? v.slice(0, n) : '';
const list = (v, n = 12) => Array.isArray(v) ? v.filter(x => typeof x === 'string').slice(0, n).map(x => x.slice(0, 600)) : [];

// Only plain text and numbers are kept (the file comes from outside the app).
// launch monitor numbers for one shot (Foresight etc.), only plain numbers in sane ranges
// heel: strike from the face centre in mm (+ heel, − toe); path: club path ° (+ in-to-out); ftp: face to path ° (+ open);
// loft, carry m, offline m (+ right), ball / club speed mph, lie ° (+ toe up)
function launch(o) {
  if (!o || typeof o !== 'object') return null;
  const R = { heel: [-60, 60], low: [-40, 40], path: [-20, 20], ftp: [-30, 30], loft: [0, 70], carry: [0, 350], offline: [-150, 150], ball: [0, 220], club: [0, 160], lie: [-15, 15], aoa: [-15, 15] };
  const out = {}; let n = 0;
  for (const [k, [a, b]] of Object.entries(R)) { const v = +o[k]; if (o[k] != null && Number.isFinite(v) && v >= a && v <= b) { out[k] = v; n++; } }
  if (typeof o.src === 'string') out.src = o.src.slice(0, 40);
  return n ? out : null;
}
export function parseReview(json) {
  const d = typeof json === 'string' ? JSON.parse(json) : json;
  if (!d || d.kind !== 'claude-review') throw new Error('not a Claude review file');
  const fix = f => f && typeof f === 'object' ? { title: str(f.title, 200), cue: str(f.cue, 300), why: str(f.why), drill: str(f.drill) } : null;
  const items = {};
  for (const [id, n] of Object.entries(d.items || {})) {
    if (!n || typeof n !== 'object' || !/^[\w-]{4,40}$/.test(id)) continue;
    items[id] = {
      headline: str(n.headline, 300), points: list(n.points), fix: fix(n.fix), verdict: str(n.verdict, 300),
      marks: (Array.isArray(n.marks) ? n.marks : []).filter(m => m && Number.isFinite(+m.t)).slice(0, 8).map(m => ({ t: +m.t, label: str(m.label, 120) })),
      created: str(d.created, 40), lang: str(d.lang, 5), at: Number.isFinite(+n.at) ? +n.at : null,
      launch: launch(n.launch), club: typeof n.club === 'string' && /^(Dr|3W|5W|Hy|[3-9]i|PW|GW|SW|LW)$/.test(n.club) ? n.club : null,
      shot: ['full', 'pitch', 'chip', 'bunker'].includes(n.shot) ? n.shot : null,
    };
  }
  const s = d.session && typeof d.session === 'object' ? d.session : null;
  const session = s ? { title: str(s.title, 200), summary: list(s.summary), plan: list(s.plan),
    priorities: (Array.isArray(s.priorities) ? s.priorities : []).slice(0, 5).map(fix).filter(Boolean), created: str(d.created, 40), lang: str(d.lang, 5) } : null;
  return { items, session };
}

const L = lang => lang === 'bg'
  ? { h: '🧠 Анализ от Claude', fix: 'Поправете', drill: 'Упражнение', listen: '🔊 Чуй', marks: 'Моменти', plan: 'План', sess: '🧠 Преглед от Claude' }
  : { h: '🧠 Claude’s analysis', fix: 'Fix', drill: 'Drill', listen: '🔊 Listen', marks: 'Moments', plan: 'Plan', sess: '🧠 Claude’s review' };

export function noteCard(note, lang = 'en') {
  if (!note) return '';
  const t = L(lang);
  return `<div class="card claude-card"><div class="cl-h">${t.h}</div>
    ${note.headline ? `<b>${esc(note.headline)}</b>` : ''}
    ${note.points.length ? `<ul class="small">${note.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
    ${note.fix && note.fix.title ? `<div class="cc-fix"><div class="cc-k">${t.fix}</div><b>${esc(note.fix.title)}</b>${note.fix.why ? `<div class="small">${esc(note.fix.why)}</div>` : ''}${note.fix.cue ? `<div class="fault-cue">“${esc(note.fix.cue)}”</div>` : ''}${note.fix.drill ? `<div class="small"><b>${t.drill}:</b> ${esc(note.fix.drill)}</div>` : ''}</div>` : ''}
    ${note.marks.length ? `<div class="small muted">${t.marks}:</div><div class="filters tight cl-marks">${note.marks.map((m, i) => `<button class="chip" data-i="${i}">${m.t.toFixed(2)} s · ${esc(m.label)}</button>`).join('')}</div>` : ''}
    ${note.verdict ? `<div class="small muted" style="margin-top:6px">${esc(note.verdict)}</div>` : ''}
    <button class="btn small primary cl-say">${t.listen}</button></div>`;
}
export function noteSpeech(note) {
  if (!note) return '';
  return [note.headline, ...note.points, note.fix && note.fix.title, note.fix && note.fix.why, note.fix && note.fix.cue, note.fix && note.fix.drill].filter(Boolean).join(' ');
}
export function noteLines(note, lang = 'en') {
  if (!note) return [];
  const t = L(lang), out = [t.h.replace('🧠 ', '').toUpperCase()];
  if (note.headline) out.push('  ' + note.headline);
  for (const p of note.points) out.push('  • ' + p);
  if (note.fix && note.fix.title) { out.push(`  ${t.fix}: ${note.fix.title}`); if (note.fix.cue) out.push(`     “${note.fix.cue}”`); if (note.fix.drill) out.push(`     ${t.drill}: ${note.fix.drill}`); }
  for (const m of note.marks) out.push(`  ${m.t.toFixed(2)} s: ${m.label}`);
  return out;
}
export function sessionCard(s, lang = 'en') {
  if (!s) return '';
  const t = L(lang);
  return `<div class="card claude-card"><div class="cl-h">${t.sess}${s.created ? ` · <span class="muted small">${esc(new Date(s.created).toLocaleDateString())}</span>` : ''}</div>
    ${s.title ? `<b>${esc(s.title)}</b>` : ''}
    ${s.summary.length ? `<ul class="small">${s.summary.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
    ${s.priorities.map((f, i) => `<div class="cc-fix"><div class="cc-k">${i + 1}.</div><b>${esc(f.title)}</b>${f.why ? `<div class="small">${esc(f.why)}</div>` : ''}${f.cue ? `<div class="fault-cue">“${esc(f.cue)}”</div>` : ''}${f.drill ? `<div class="small"><b>${t.drill}:</b> ${esc(f.drill)}</div>` : ''}</div>`).join('')}
    ${s.plan.length ? `<div class="small"><b>${t.plan}:</b><ol>${s.plan.map(p => `<li>${esc(p)}</li>`).join('')}</ol></div>` : ''}
    <button class="btn small primary cl-say-s">${t.listen}</button></div>`;
}
export function sessionSpeech(s) {
  if (!s) return '';
  return [s.title, ...s.summary, ...s.priorities.flatMap(f => [f.title, f.why, f.cue, f.drill]), ...s.plan].filter(Boolean).join(' ');
}
