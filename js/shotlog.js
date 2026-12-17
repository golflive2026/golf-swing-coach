// Shot results, clubs, shank risk and "what your misses have in common".
// The camera sees the body, not the club face or the ball, so the swing score is about body
// movement. The golfer's own shot results (one tap per swing) tell what really happened, and
// comparing body numbers of good shots and misses shows HIS causes.
import { metricName, fmtMetric } from './coachtext.js';

export const CLUBS = ['Dr', '3W', '5W', 'Hy', '4i', '5i', '6i', '7i', '8i', '9i', 'PW', 'GW', 'SW', 'LW'];
// typical carry (m) for a male 20-handicap golfer; only a reference, never a measurement
export const TYPICAL_CARRY = { Dr: 180, '3W': 160, '5W': 150, Hy: 140, '4i': 135, '5i': 130, '6i': 122, '7i': 115, '8i': 107, '9i': 98, PW: 88, GW: 78, SW: 65, LW: 50 };
export const RESULTS = ['good', 'shank', 'right', 'left', 'fat', 'thin'];
export const RESULT_TEXT = {
  en: { good: '✓ Good', shank: 'Shank', right: '↗ Right', left: '↖ Left', fat: 'Fat', thin: 'Thin / top' },
  bg: { good: '✓ Добър', shank: 'Шанк', right: '↗ Надясно', left: '↖ Наляво', fat: 'Земя (fat)', thin: 'Тънък / топ' },
};
export const clubName = (c, lang = 'en') => ({ Dr: lang === 'bg' ? 'Драйвер' : 'Driver', '3W': '3 wood', '5W': '5 wood', Hy: lang === 'bg' ? 'Хибрид' : 'Hybrid', PW: 'PW', GW: 'GW', SW: 'SW', LW: 'LW' }[c] || (c.endsWith('i') ? `${c.slice(0, -1)} ${lang === 'bg' ? 'айрън' : 'iron'}` : c));

// toggle logic: Good is alone; Shank alone; Right/Left exclusive; Fat/Thin exclusive; Right/Left can go with Fat/Thin
export function toggleResult(cur, k) {
  cur = (cur || []).slice();
  if (cur.includes(k)) return cur.filter(x => x !== k);
  if (k === 'good' || k === 'shank') return [k];
  cur = cur.filter(x => x !== 'good' && x !== 'shank' && x !== { right: 'left', left: 'right', fat: 'thin', thin: 'fat' }[k]);
  cur.push(k); return cur;
}

const ramp = (v, a, b) => (!Number.isFinite(v) ? 0 : Math.max(0, Math.min(1, (v - a) / (b - a))));
// Body movements that move the club toward the ball (heel / hosel contact = shank). Lower
// thresholds than the faults: this is a warning light, not a verdict.
const PARTS = [
  // from his own tagged shanks (16 Dec, 7 shanks vs 32 others) and the coaches' shank causes
  { k: 'handsBodyDelivery', w: 25, f: v => ramp(v, 0.5, 0.8) },  // hands far from the body halfway down
  { k: 'handsReach', w: 20, f: v => ramp(-v, -0.12, 0.05) },     // standing close to the ball
  { k: 'hipsTowardBall', w: 20, f: v => ramp(v, 0.03, 0.12) },
  { k: 'transitionShare', w: 15, f: v => ramp(-v, -0.78, -0.62) },// thrown from the top
  { k: 'backswingLength', w: 15, f: v => ramp(-v, -0.2, 0) },    // short backswing
  { k: 'handsOutImpact', w: 15, f: v => ramp(v, 0.1, 0.3) },
  { k: 'spineAddress', w: 10, f: v => ramp(v, 28, 33) },         // bent over the ball
  { k: 'postureLoss', w: 10, f: v => ramp(v, 5, 12) },
  { k: 'headTowardBall', w: 10, f: v => ramp(v, 0.04, 0.15) },
];
export function shankRisk(view, m, model = null) {
  if (view !== 'down-the-line') return null; // these moves are only seen from behind the ball
  if (model && model.parts && model.parts.length) return personalRisk(m, model);
  let score = 0; const parts = [];
  for (const p of PARTS) { const s = p.f(m[p.k]); if (s > 0) { score += s * p.w; parts.push({ k: p.k, s: +s.toFixed(2), pts: Math.round(s * p.w) }); } }
  score = Math.min(100, Math.round(score));
  parts.sort((a, b) => b.pts - a.pts);
  return { score, level: score >= 60 ? 'high' : score >= 40 ? 'medium' : 'low', parts };
}
export function shankRiskText(r, { lang = 'en', heightCm = 178 } = {}) {
  if (!r) return '';
  const L = lang === 'bg' ? { low: 'нисък', medium: 'среден', high: 'висок', t: 'Риск от шанк според тялото' } : { low: 'low', medium: 'medium', high: 'high', t: 'Shank risk from your body' };
  if (r.measured) return lang === 'bg' ? `Риск от шанк (измерен от симулатора): ${L[r.level]} (${r.score}/100) · удар ${Math.abs(r.heel)} мм към ${r.heel >= 0 ? 'петата' : 'върха'}` : `Shank risk (measured by the simulator): ${L[r.level]} (${r.score}/100) · strike ${Math.abs(r.heel)} mm toward the ${r.heel >= 0 ? 'heel' : 'toe'}`;
  if (r.personal) L.t += lang === 'bg' ? ' (по вашите удари)' : ' (from your own shots)';
  const why = r.parts.slice(0, 3).map(p => p.k).map(k => metricName(k, lang)).join(', ');
  return `${L.t}: ${L[r.level]} (${r.score}/100)${why ? ` · ${why}` : ''}`;
}

// What do the misses have in common? Compare body numbers of tagged misses with tagged good shots.
const CMP = ['handsBodyDelivery', 'transitionShare', 'backswingLength', 'spineAddress', 'hipsTowardBall', 'handsOutImpact', 'postureLoss', 'headTowardBall', 'trailKneeTop', 'handsReach', 'spineImpact', 'tempo', 'pauseTop', 'backswingTime', 'headSwayTop', 'hipSwayTop', 'shoulderTurn', 'headHeightTop'];
const med = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
const sd = a => { const v = a.filter(Number.isFinite); if (v.length < 2) return NaN; const m = v.reduce((p, q) => p + q, 0) / v.length; return Math.sqrt(v.reduce((p, q) => p + (q - m) ** 2, 0) / (v.length - 1)); };
export function missPatterns(recs, miss = ['shank', 'right'], { lang = 'en', heightCm = 178 } = {}) {
  recs = withAssumed(recs);
  const tagged = recs.filter(r => r.result && r.result.length);
  const good = tagged.filter(r => r.result.includes('good'));
  const bad = tagged.filter(r => r.result.some(x => miss.includes(x)));
  const out = { tagged: tagged.length, good: good.length, bad: bad.length, diffs: [] };
  if (good.length < 3 || bad.length < 3) return out;
  for (const k of CMP) {
    const g = good.map(r => r.metrics[k]), b = bad.map(r => r.metrics[k]);
    const mg = med(g), mb = med(b), s = sd(g.concat(b));
    if (!Number.isFinite(mg) || !Number.isFinite(mb) || !(s > 0)) continue;
    const eff = (mb - mg) / s; // difference in spreads
    if (Math.abs(eff) >= 0.5) out.diffs.push({ k, good: mg, bad: mb, eff: +eff.toFixed(2), name: metricName(k, lang), goodTxt: fmtMetric(k, mg, { lang, heightCm }), badTxt: fmtMetric(k, mb, { lang, heightCm }) });
  }
  out.diffs.sort((a, b) => Math.abs(b.eff) - Math.abs(a.eff));
  return out;
}
export function resultStats(recs) {
  const t = recs.filter(r => r.result && r.result.length), c = {};
  for (const r of t) for (const x of r.result) c[x] = (c[x] || 0) + 1;
  return { n: t.length, counts: c };
}

// ---- personal shank model: learned from the shots you tagged ----
// For each measure: where your other shots sit (middle value) and where your shanks sit. A swing scores 0 for that
// measure at the others' value and 1 at the shanks' value (or beyond). Measures that separate better weigh more.
// only measures with a known bad direction for shanks (+1 = more is worse): a measure that only happens to differ
// the other way (e.g. less standing up on your shanks) is a side effect, not a cause, so it is not used
const PM_DIR = { handsBodyDelivery: 1, transitionShare: -1, backswingLength: -1, spineAddress: 1, handsReach: -1, hipsTowardBall: 1, handsOutImpact: 1, postureLoss: 1, headTowardBall: 1, handPathGap: 1, shaftP6vsPlane: 1, trailKneeTop: 1 };
const PM = Object.keys(PM_DIR);
function personalRisk(m, model) {
  let sum = 0, wsum = 0; const parts = [];
  for (const p of model.parts) {
    const v = m[p.k]; if (!Number.isFinite(v)) continue;
    const s = Math.max(0, Math.min(1, (v - p.mg) / (p.mb - p.mg)));
    sum += s * p.w; wsum += p.w;
    if (s > 0) parts.push({ k: p.k, s: +s.toFixed(2), pts: Math.round(s * p.w * 100 / model.wtot) });
  }
  if (wsum < model.wtot * 0.5) return null; // too few of the measures were seen in this swing
  const score = Math.round(100 * sum / wsum);
  parts.sort((a, b) => b.pts - a.pts);
  return { score, level: score >= 60 ? 'high' : score >= 40 ? 'medium' : 'low', parts, personal: true };
}
function fitParts(shanks, others) {
  const parts = [];
  for (const k of PM) {
    const b = shanks.map(r => r.k[k]).filter(Number.isFinite), g = others.map(r => r.k[k]).filter(Number.isFinite);
    if (b.length < 4 || g.length < 6) continue;
    const mb = med(b), mg = med(g), s = sd(b.concat(g));
    if (!(s > 0)) continue;
    const eff = (mb - mg) / s;
    if (Math.abs(eff) >= 0.5 && Math.sign(eff) === PM_DIR[k]) parts.push({ k, mg: +mg.toFixed(4), mb: +mb.toFixed(4), w: +Math.abs(eff).toFixed(2) });
  }
  parts.sort((a, b) => b.w - a.w);
  return parts.slice(0, 6);
}
/** recs: swings (down-the-line, tagged). Needs 5 shanks and 8 other tagged shots. */
// Many golfers tag only the bad shots. On a day with at least one tagged shot, an untagged swing counts as "not a shank".
export const withAssumed = recs => {
  const days = new Set(recs.filter(r => r.result && r.result.length).map(r => r.day));
  return recs.map(r => (r.result && r.result.length) || !days.has(r.day) ? r : { ...r, result: ['good'], assumed: true });
};
export function fitShankModel(recs) {
  const tagged = withAssumed(recs).filter(r => r.view === 'down-the-line' && r.result && r.result.length)
    .map(r => ({ id: r.id, shank: r.result.includes('shank'), k: { ...r.metrics, ...(r.clubM || {}) } }));
  const shanks = tagged.filter(t => t.shank), others = tagged.filter(t => !t.shank);
  if (shanks.length < 5 || others.length < 8) return { ok: false, shanks: shanks.length, others: others.length };
  const parts = fitParts(shanks, others);
  if (parts.length < 2) return { ok: false, shanks: shanks.length, others: others.length, weak: true };
  const model = { ok: true, parts, wtot: parts.reduce((q, p) => q + p.w, 0), shanks: shanks.length, others: others.length, at: Date.now() };
  // honest check: leave one shot out, learn from the rest, then score the left-out shot
  let hit = 0, fa = 0;
  for (const t of tagged) {
    const ps = fitParts(shanks.filter(x => x !== t), others.filter(x => x !== t));
    if (ps.length < 2) continue;
    const r = personalRisk(t.k, { parts: ps, wtot: ps.reduce((q, p) => q + p.w, 0) });
    if (!r) continue;
    const flagged = r.score >= 40;
    if (t.shank && flagged) hit++; if (!t.shank && flagged) fa++;
  }
  model.check = { hit, shanks: shanks.length, falseAlarms: fa, others: others.length };
  return model;
}
