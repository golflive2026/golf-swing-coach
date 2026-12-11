// Tiny SVG charts (no library) for the Progress tab.
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function lineChart({ title, values, ideal, unit = '', dp = 1 }) {
  const W = 340, H = 130, pl = 34, pr = 12, pt = 14, pb = 20;
  const vals = values.filter(v => Number.isFinite(v.y));
  if (vals.length < 2) return `<div class="chart empty"><div class="chart-title">${esc(title)}</div><p class="muted">Need at least 2 swings from this angle.</p></div>`;
  const ys = vals.map(v => v.y).concat(ideal || []);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  const pad = (hi - lo) * 0.12 || 1; lo -= pad; hi += pad;
  const x = i => pl + (i / (vals.length - 1)) * (W - pl - pr);
  const y = v => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  const band = ideal ? `<rect x="${pl}" y="${y(ideal[1])}" width="${W - pl - pr}" height="${Math.max(1, y(ideal[0]) - y(ideal[1]))}" class="band"/>` : '';
  const pts = vals.map((v, i) => `${x(i).toFixed(1)},${y(v.y).toFixed(1)}`).join(' ');
  // rolling average (5)
  const avg = vals.map((_, i) => { const s = vals.slice(Math.max(0, i - 4), i + 1); return s.reduce((a, b) => a + b.y, 0) / s.length; });
  const apts = avg.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const dots = vals.map((v, i) => {
    const ok = !ideal || (v.y >= ideal[0] && v.y <= ideal[1]);
    return `<circle cx="${x(i).toFixed(1)}" cy="${y(v.y).toFixed(1)}" r="3" class="${ok ? 'dot-ok' : 'dot-bad'}"/>`;
  }).join('');
  const last = vals[vals.length - 1].y;
  const ticks = [lo + pad, hi - pad].map(v => `<text x="${pl - 4}" y="${y(v) + 4}" class="tick" text-anchor="end">${v.toFixed(dp)}</text>`).join('');
  return `<div class="chart"><div class="chart-title">${esc(title)} <span class="chart-last">${last.toFixed(dp)}${esc(unit)}</span></div>
  <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">${band}${ticks}
  <polyline points="${pts}" class="line-raw"/><polyline points="${apts}" class="line-avg"/>${dots}
  <text x="${pl}" y="${H - 4}" class="tick">oldest</text><text x="${W - pr}" y="${H - 4}" class="tick" text-anchor="end">latest</text></svg></div>`;
}

export function barList(items) {
  if (!items.length) return '<p class="muted">No recurring faults yet. Keep swinging.</p>';
  const max = Math.max(...items.map(i => i.value), 1);
  return `<div class="bars">${items.map(i => `<div class="bar-row"><span class="bar-label">${esc(i.label)}</span>
    <span class="bar-track"><span class="bar-fill" style="width:${(i.value / max * 100).toFixed(0)}%"></span></span>
    <span class="bar-val">${esc(i.text)}</span></div>`).join('')}</div>`;
}
