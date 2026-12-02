/* Bins & reports view: problem reports from the mobile app (with status picker) and the bins on the app's map. */
import './bins.css';
import { api, esc } from '../../shared/api.js';
import { icon } from '../../shared/icons.js';
import { $, C, toast, repBadge, PROBLEMS, STATUS } from '../state.js';

let repFilter = 'open', binsAll = [];
const mapLink = (lat, lng) => lat == null ? '' : ` · <a href="https://www.google.com/maps/search/?api=1&query=${lat},${lng}" target="_blank" rel="noopener">map</a>`;
export async function loadField() { loadReports(); loadBins(); }
export async function loadReports() {
  try {
    const [rows, open] = await Promise.all([api('/api/reports?limit=200' + (repFilter ? '&status=' + repFilter : '')), api('/api/reports?status=open&limit=500')]);
    repBadge(open.length);
    $('#repRows').innerHTML = rows.length ? rows.map(r => `<div class="rrow">
      ${r.has_photo ? `<a href="/api/reports/${r.id}/photo" target="_blank"><img src="/api/reports/${r.id}/photo" alt="Photo of report ${r.id}" loading="lazy"></a>` : `<div class="noph">${icon(r.type in PROBLEMS ? r.type : 'other')}</div>`}
      <div><div class="t">#${r.id} · ${esc(PROBLEMS[r.type] || r.type)} · ${esc(r.bin_name || 'No bin / not on the map')}</div>
        <div class="m">${esc(r.ts.replace('T', ' ').slice(0, 16))}${r.accuracy_m != null ? ` · ±${r.accuracy_m} m` : ''}${mapLink(r.lat, r.lng)}</div>
        ${r.note ? `<div>${esc(r.note)}</div>` : ''}</div>
      <select data-id="${r.id}" aria-label="Status of report ${r.id}">${Object.entries(STATUS).map(([k, l]) => `<option value="${k}" ${k === r.status ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`).join('')
      : `<p class="empty" style="padding:14px">${repFilter === 'open' ? 'No open reports.' : 'No reports.'} Reports sent from the mobile app appear here.</p>`;
  } catch (e) { $('#repRows').innerHTML = `<p class="bad" style="padding:14px">${esc(e.message)}</p>`; }
}
async function loadBins() {
  try { binsAll = await api('/api/bins?all=1&limit=500'); } catch (e) { $('#binRows').innerHTML = `<p class="bad">${esc(e.message)}</p>`; return; }
  const active = binsAll.filter(b => b.active).length;
  $('#binCount').textContent = `· ${active} active${binsAll.length > active ? `, ${binsAll.length - active} hidden` : ''}`;
  $('#binRows').innerHTML = binsAll.length ? binsAll.map(b => `<div class="brow ${b.active ? '' : 'off'}">
    <div><b>${esc(b.name)}</b><div class="m">#${b.id} · ${b.source === 'osm' ? 'OpenStreetMap' : 'staff'}${b.open_issues.length ? ` · <span class="bad">${esc(b.open_issues.map(i => PROBLEMS[i] || i).join(', '))}</span>` : ''}${mapLink(b.lat, b.lng)}</div></div>
    <div class="tps">${Object.entries(C.cfg.bins).map(([k, x]) => `<button data-id="${b.id}" data-t="${k}" aria-pressed="${b.types.includes(k)}" style="background:${x.color};color:${x.ink}" title="Toggle ${esc(x.name.en)}">${esc(x.name.en)}</button>`).join('')}</div>
    <button class="btn ghost" data-act="${b.id}">${b.active ? 'Hide' : 'Show'}</button></div>`).join('')
    : '<p class="empty" style="padding:14px">No bins yet. Import them from OpenStreetMap or add them on the right.</p>';
}

/** The "Takes" checkboxes of the add-bin form. Needs the config. */
export function renderBinTypes() {
  $('#bTypes').innerHTML = Object.entries(C.cfg.bins).map(([k, b]) => `<label><input type="checkbox" value="${k}" ${k === 'general' ? 'checked' : ''}> ${esc(b.name.en)}</label>`).join('');
}

export function initBins() {
  $('#repRows').onchange = async e => {
    const s = e.target.closest('select[data-id]'); if (!s) return;
    try { await api(`/api/reports/${s.dataset.id}/status`, { method: 'POST', body: { status: s.value } }); toast(`Report #${s.dataset.id}: ${STATUS[s.value]}`); loadReports(); loadBins(); }
    catch (err) { toast(err.message, true); }
  };
  $('#repFilters').onclick = e => { const b = e.target.closest('button'); if (!b) return; repFilter = b.dataset.s; document.querySelectorAll('#repFilters button').forEach(x => x.setAttribute('aria-pressed', x === b)); loadReports(); };
  $('#binRows').onclick = async e => {
    const tb = e.target.closest('button[data-t]'), ab = e.target.closest('button[data-act]');
    try {
      if (tb) {
        const b = binsAll.find(x => x.id === +tb.dataset.id), k = tb.dataset.t;
        const types = b.types.includes(k) ? b.types.filter(x => x !== k) : [...b.types, k];
        if (!types.length) return toast('A bin must take at least one type.', true);
        await api('/api/bins/' + b.id, { method: 'POST', body: { types } }); loadBins();
      }
      if (ab) { const b = binsAll.find(x => x.id === +ab.dataset.act); await api('/api/bins/' + b.id, { method: 'POST', body: { active: !b.active } }); loadBins(); }
    } catch (err) { toast(err.message, true); }
  };
  $('#bHere').onclick = () => {
    if (!navigator.geolocation) return toast('This browser has no location.', true);
    navigator.geolocation.getCurrentPosition(p => { $('#bLat').value = p.coords.latitude.toFixed(6); $('#bLng').value = p.coords.longitude.toFixed(6); },
      err => toast('Location not available: ' + err.message, true), { enableHighAccuracy: true, timeout: 10000 });
  };
  $('#binForm').onsubmit = async e => {
    e.preventDefault();
    const types = [...document.querySelectorAll('#bTypes input:checked')].map(x => x.value);
    try {
      const b = await api('/api/bins', { method: 'POST', body: { name: $('#bName').value, lat: $('#bLat').value, lng: $('#bLng').value, types } });
      $('#binMsg').textContent = `Added bin #${b.id}.`; $('#bName').value = ''; loadBins();
    } catch (err) { $('#binMsg').textContent = err.message; }
  };
}
