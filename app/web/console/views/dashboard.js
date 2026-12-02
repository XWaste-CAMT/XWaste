/* The admin dashboard data (/api/dashboard): loads it, draws the KPI row, then tells the views that show it
   (districts map + table, alerts) to redraw. They register with onDash(). Shown on Overview; Alerts reuses it. */
import { api, esc } from '../../shared/api.js';
import { $, C } from '../state.js';

const listeners = [];
export const onDash = fn => listeners.push(fn);
let geo = null, geoErr = null, dashSeq = 0;
export const getGeo = () => ({ geo, geoErr });
export const drows = () => C.dash ? C.dash.districts : [];

export async function loadDash() {
  const seq = ++dashSeq;
  try {
    if (!geo && !geoErr) {
      try { geo = await api('/api/geo/districts'); } catch (e) { geoErr = e.status === 404 ? 'District boundaries are not installed on the server yet.' : e.message; }
    }
    const d = await api(`/api/dashboard?days=${C.days}&sim=${$('#incSim').checked ? 1 : 0}`);
    if (seq !== dashSeq) return;
    C.dash = d; renderDash();
  } catch (e) {
    if (e.status === 401) return;
    $('#adminKpis').innerHTML = `<p class="bad">Could not load the dashboard: ${esc(e.message)}</p>`;
  }
}

function renderDash() {
  const k = C.dash.kpis, period = { 1: 'today', 7: 'last 7 days', 30: 'last 30 days' }[C.days];
  $('#simTag2').hidden = !C.dash.includes_simulated;
  if (C.dash.includes_simulated) $('#simTag').hidden = false;
  const problems = drows().filter(d => d.reports_open > 0 || d.blocked_bins > 0).length;
  $('#adminKpis').innerHTML = [
    ['Items sorted', k.items_sorted.toLocaleString(), period],
    ['Bin-check accuracy', k.bin_checks ? k.correct_pct + '%' : '–', k.bin_checks ? `${k.bin_checks_correct} of ${k.bin_checks} checks right` : 'no bin checks yet'],
    ['CO₂ saved', k.co2_saved_kg.toLocaleString(undefined, { maximumFractionDigits: 1 }) + ' kg', 'estimate'],
    ['Open reports', k.open_reports, k.open_reports ? 'see Alerts' : 'all clear', '#alerts', k.open_reports ? 'warn' : ''],
    ['Bins blocked', k.bins_blocked, `of ${k.bins_total} bins`, null, k.bins_blocked ? 'warn' : ''],
    ['Districts with problems', problems, 'open reports or blocked bins', null, problems ? 'warn' : '']
  ].map(([l, v, n, href, cls]) => `<${href ? `a href="${href}"` : 'div'} class="kpi ${cls || ''}"><span>${esc(l)}</span><b>${esc(v)}</b><small>${esc(n)}</small></${href ? 'a' : 'div'}>`).join('');
  const open = k.open_reports;
  const ab = $('#alertBadge'); ab.hidden = !open; ab.textContent = open;
  listeners.forEach(f => f());
}
