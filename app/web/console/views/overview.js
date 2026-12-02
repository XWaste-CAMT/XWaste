/* Overview view: the period switch, scan KPI tiles, scans per hour, insights, by location, top items, by day and the
   sample-data bar. The admin KPI row and the district map live in dashboard.js / districts.js. */
import './overview.css';
import { api, esc } from '../../shared/api.js';
import { $, C, toast, binOf, iname, chip, pct, badge } from '../state.js';
import { loadDash } from './dashboard.js';

let data = null;

export async function loadStats() {
  try { data = await api(`/api/stats?days=${C.days}&sim=${$('#incSim').checked ? 1 : 0}`); renderOverview(); badge(data.needs_review); }
  catch (e) { $('#kpis').innerHTML = `<p class="bad">Could not load stats: ${esc(e.message)}</p>`; }
}
function bars(el, cols, max) {
  const keys = Object.keys(C.cfg.bins);
  el.innerHTML = cols.map(c => `<div class="col" title="${esc(c.label)}: ${keys.reduce((a, k) => a + (c.v[k] || 0), 0)}">${keys.map(k => `<i style="height:${(c.v[k] || 0) / max * 100}%;background:${C.cfg.bins[k].color}"></i>`).join('')}</div>`).join('');
}
function renderOverview() {
  const d = data, keys = Object.keys(C.cfg.bins), period = { 1: 'Today', 7: 'Last 7 days', 30: 'Last 30 days' }[C.days];
  $('#ovSub').textContent = `All areas · ${period}`;
  $('#simTag').hidden = !((d.simulated_count && d.include_simulated) || (C.dash && C.dash.includes_simulated));
  $('#kpis').innerHTML = [
    ['Scans', d.total.toLocaleString(), period.toLowerCase()],
    ['Recycle share', pct(d.by_bin.recycle || 0, d.total), 'of sorted items'],
    ['Points claimed', d.points_claimed.toLocaleString(), `of ${d.points_issued.toLocaleString()} issued`],
    ['Time to bin', d.time_to_bin.n ? (d.time_to_bin.median_ms / 1000).toFixed(1) + ' s' : '–',
      d.time_to_bin.n ? `median of ${d.time_to_bin.n} real camera scans` : 'no real camera scans yet'],
    ['Needs review', d.needs_review, d.needs_review ? 'tap to review' : 'all clear', '#review']
  ].map(([l, v, n, href]) => `<${href ? `a href="${href}"` : 'div'} class="kpi"><span>${esc(l)}</span><b>${esc(v)}</b><small>${esc(n)}</small></${href ? 'a' : 'div'}>`).join('');
  // hours
  const tot = h => keys.reduce((a, k) => a + (h[k] || 0), 0);
  const hmax = Math.max(1, ...d.by_hour.map(tot));
  bars($('#hourBars'), d.by_hour.map((v, i) => ({ label: String(i).padStart(2, '0') + ':00', v })), hmax);
  const busiest = d.by_hour.reduce((b, h, i) => tot(h) > tot(d.by_hour[b]) ? i : b, 0);
  $('#hourTitle').textContent = d.total ? `Busiest hour: ${String(busiest).padStart(2, '0')}:00` : 'No scans in this period yet';
  $('#legend').innerHTML = keys.map(k => `<span><i style="background:${C.cfg.bins[k].color}"></i>${esc(C.cfg.bins[k].name.en[0] + C.cfg.bins[k].name.en.slice(1).toLowerCase())}</span>`).join('');
  // locations
  const locs = Object.entries(d.by_location).map(([l, v]) => [l, v, tot(v)]).sort((a, b) => b[2] - a[2]);
  $('#byLoc').innerHTML = locs.length ? locs.map(([l, v, n]) => `<div class="row3"><span>${esc(l)}</span><div class="stack">${keys.map(k => `<i style="width:${(v[k] || 0) / n * 100}%;background:${C.cfg.bins[k].color}"></i>`).join('')}</div><b>${n}</b></div>`).join('') : '<p class="empty">No scans yet.</p>';
  $('#byItem').innerHTML = d.by_item.length ? d.by_item.slice(0, 6).map(r => `<div class="dotrow"><i style="background:${C.cfg.bins[binOf(r.item)]?.color || '#9BA59F'}"></i><span>${esc(iname(r.item))}</span><b>${r.n}</b></div>`).join('') : '<p class="empty">No scans yet.</p>';
  // days
  $('#dayCard').hidden = C.days === 1;
  if (C.days > 1) {
    const dmax = Math.max(1, ...d.by_day.map(tot));
    bars($('#dayBars'), d.by_day.map(x => ({ label: x.date, v: x })), dmax);
    const step = C.days === 7 ? 1 : 7;
    $('#dayAxis').innerHTML = d.by_day.filter((_, i) => i % step === 0).map(x => `<span>${x.date.slice(5).replace('-', '/')}</span>`).join('');
    $('#dayNote').textContent = `Scans per day, ${period.toLowerCase()}`;
  }
  renderInsights(d);
}
function renderInsights(d) {
  const ins = d.insights, li = (html, color) => `<li><i style="${color ? `background:${color}` : ''}"></i><span>${html}</span></li>`, out = [];
  for (const t of ins.top_by_location.sort((a, b) => b.total - a.total)) {
    const bin = binOf(t.item);
    out.push(li(`<b>${esc(t.location)}</b>: most common item is <b>${esc(iname(t.item))}</b>${chip(bin)} — ${t.n} of ${t.total} scans (${pct(t.n, t.total)})`, C.cfg.bins[bin]?.color));
  }
  if (d.total) {
    out.push(li(`The AI was unsure on <b>${pct(ins.unsure, d.total)}</b> of scans (${ins.unsure} of ${d.total}): the visitor picked the bin or confidence was low.${ins.unsure ? ' <a href="#review">Review &amp; teach</a> these to improve it.' : ''}`, 'var(--warn)'));
    out.push(li(ins.reviewed ? `Staff checked <b>${ins.reviewed}</b> scans and corrected <b>${d.corrections}</b> (${pct(d.corrections, ins.reviewed)}).` : 'No scans checked by staff yet.'));
  }
  const v = ins.visits;
  out.push(li(v.n ? `<b>${v.n}</b> visits, <b>${v.avg_items.toFixed(1)}</b> items per visit on average; <b>${pct(v.claimed, v.n)}</b> collected their points. <span class="sub">Real visits only.</span>`
    : 'No real visits yet. Visits are counted from real scans only (sample data has none).', 'var(--brand)'));
  $('#insights').innerHTML = d.total || v.n ? out.join('') : '<li><span class="empty">No scans in this period yet.</span></li>';
}

export function initOverview() {
  $('#period').onclick = e => { const b = e.target.closest('button'); if (!b) return; C.days = +b.dataset.d; document.querySelectorAll('#period button').forEach(x => x.setAttribute('aria-pressed', x === b)); loadStats(); loadDash(); };
  $('#incSim').onchange = () => { loadStats(); loadDash(); };
  $('#addDemo').onclick = async e => { e.target.disabled = true; try { const r = await api('/api/demo-data', { method: 'POST' }); toast(`Added ${r.added} sample scans`); await loadStats(); loadDash(); } finally { e.target.disabled = false; } };
  $('#rmDemo').onclick = async e => { e.target.disabled = true; try { const r = await api('/api/demo-data', { method: 'DELETE' }); toast(`Removed ${r.removed} sample scans`); await loadStats(); loadDash(); } finally { e.target.disabled = false; } };
}
