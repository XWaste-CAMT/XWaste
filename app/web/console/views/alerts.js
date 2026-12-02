/* Alerts view: district alert cards and the problem-report list with a status picker. Uses the dashboard data. */
import './alerts.css';
import { api, esc } from '../../shared/api.js';
import { icon } from '../../shared/icons.js';
import { $, C, toast, repBadge, PROBLEMS, STATUS } from '../state.js';
import { onDash, loadDash } from './dashboard.js';

const fmtTs = ts => ts ? ts.replace('T', ' ').slice(0, 16) : '';
const STATUS_RANK = { open: 0, in_progress: 1, resolved: 2 };
function renderAlerts() {
  const al = C.dash.alerts || [], period = { 1: 'today', 7: 'in the last 7 days', 30: 'in the last 30 days' }[C.days];
  $('#alertCards').innerHTML = al.filter(a => a.kind !== 'report').map(a => a.kind === 'wrong_bin'
    ? `<div class="acard"><span class="ak">Wrong-bin alert</span><b>${esc(a.district)}</b><p>Only ${a.correct_pct}% of ${a.checks} bin checks were sorted correctly. Visitors may need clearer signs here.</p></div>`
    : `<div class="acard prob"><span class="ak">District problems</span><b>${esc(a.district)}</b><p>${a.count} open problem reports. Check the bins in this district.</p></div>`).join('');
  $('#alertCards').hidden = !$('#alertCards').innerHTML;
  const reps = al.filter(a => a.kind === 'report').sort((a, b) => (STATUS_RANK[a.status] - STATUS_RANK[b.status]) || (a.ts < b.ts ? 1 : -1));
  $('#alertRows').innerHTML = reps.length ? reps.map(r => `<div class="rrow ${r.status === 'resolved' ? 'done' : ''}">
    ${r.has_photo ? `<a href="/api/reports/${r.id}/photo" target="_blank" rel="noopener"><img src="/api/reports/${r.id}/photo" alt="Photo of report ${r.id}" loading="lazy"></a>` : `<div class="noph">${icon(r.type in PROBLEMS ? r.type : 'other')}</div>`}
    <div><div class="t">#${r.id} · ${esc(PROBLEMS[r.type] || r.type)} · ${esc(r.bin_name || 'No bin / not on the map')}</div>
      <div class="m">${esc(r.district || 'Unknown district')} · ${esc(fmtTs(r.ts))}${r.has_photo ? ` · <a href="/api/reports/${r.id}/photo" target="_blank" rel="noopener">photo</a>` : ''}</div></div>
    <select data-id="${r.id}" aria-label="Status of report ${r.id}">${Object.entries(STATUS).map(([k, l]) => `<option value="${k}" ${k === r.status ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`).join('')
    : `<p class="empty">No reports ${period}. Reports sent from the mobile app appear here.</p>`;
  const nOpen = reps.filter(r => r.status === 'open').length;
  $('#alertSub').textContent = reps.length ? `${nOpen} open of ${reps.length} shown. Open first, then newest.` : 'Open first, then newest';
  if (!nOpen && reps.length) $('#alertRows').insertAdjacentHTML('afterbegin', `<p class="empty">No open reports ${period}.</p>`);
}
function repBadgeSoon() { api('/api/reports?status=open&limit=500').then(r => repBadge(r.length)).catch(() => {}); }

export function initAlerts() {
  onDash(renderAlerts);
  $('#alertRows').onchange = async e => {
    const s = e.target.closest('select[data-id]'); if (!s) return;
    try { await api(`/api/reports/${s.dataset.id}/status`, { method: 'POST', body: { status: s.value } }); toast(`Report #${s.dataset.id}: ${STATUS[s.value]}`); loadDash(); repBadgeSoon(); }
    catch (err) { toast(err.message, true); loadDash(); }
  };
}
