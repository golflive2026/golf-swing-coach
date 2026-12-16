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
export function shankRisk(view, m) {
  if (view !== 'down-the-line') return null; // these moves are only seen from behind the ball
  let score = 0; const parts = [];
  for (const p of PARTS) { const s = p.f(m[p.k]); if (s > 0) { score += s * p.w; parts.push({ k: p.k, s: +s.toFixed(2), pts: Math.round(s * p.w) }); } }
  score = Math.min(100, Math.round(score));
  parts.sort((a, b) => b.pts - a.pts);
  return { score, level: score >= 60 ? 'high' : score >= 40 ? 'medium' : 'low', parts };
}
export function shankRiskText(r, { lang = 'en', heightCm = 178 } = {}) {
  if (!r) return '';
  const L = lang === 'bg' ? { low: 'нисък', medium: 'среден', high: 'висок', t: 'Риск от шанк според тялото' } : { low: 'low', medium: 'medium', high: 'high', t: 'Shank risk from your body' };
  const why = r.parts.slice(0, 3).map(p => p.k).map(k => metricName(k, lang)).join(', ');
  return `${L.t}: ${L[r.level]} (${r.score}/100)${why ? ` · ${why}` : ''}`;
}

// What do the misses have in common? Compare body numbers of tagged misses with tagged good shots.
const CMP = ['handsBodyDelivery', 'transitionShare', 'backswingLength', 'spineAddress', 'hipsTowardBall', 'handsOutImpact', 'postureLoss', 'headTowardBall', 'trailKneeTop', 'handsReach', 'spineImpact', 'tempo', 'pauseTop', 'backswingTime', 'headSwayTop', 'hipSwayTop', 'shoulderTurn', 'headHeightTop'];
const med = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
const sd = a => { const v = a.filter(Number.isFinite); if (v.length < 2) return NaN; const m = v.reduce((p, q) => p + q, 0) / v.length; return Math.sqrt(v.reduce((p, q) => p + (q - m) ** 2, 0) / (v.length - 1)); };
export function missPatterns(recs, miss = ['shank', 'right'], { lang = 'en', heightCm = 178 } = {}) {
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
