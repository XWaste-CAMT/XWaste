/* Districts of Chiang Mai (on Overview): the choropleth map and the sortable table. Data comes from dashboard.js. */
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './districts.css';
import { esc } from '../../shared/api.js';
import { $, C } from '../state.js';
import { onDash, drows, getGeo } from './dashboard.js';

const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';
const RAMP = ['#E3F1E8', '#B5DCC4', '#7FC09A', '#3F9C6B', '#0E6B3C']; // light to dark green
const METRICS = {
  items: { label: 'Items sorted', get: d => d.items, fmt: v => v.toLocaleString() },
  reports: { label: 'Open reports', get: d => d.reports_open, fmt: v => String(v) },
  wrong: { label: 'Wrong-bin %', get: d => d.correct_pct == null ? null : 100 - d.correct_pct, fmt: v => v + '%' }
};
let metric = 'items', hl = null, sortKey = 'items', sortDir = -1;
let dmap = null, dlayer = null, layerByName = {}, mapFitted = false;
const distOf = name => drows().find(d => d.name === name);
const wrongPct = d => METRICS.wrong.get(d);

/* map */
function breaks() {
  if (metric === 'wrong') return [0, 10, 25, 50, 75];
  const max = Math.max(0, ...drows().map(METRICS[metric].get));
  if (max <= 5) return [1, 2, 3, 4, 5];
  const br = [1]; for (const f of [.2, .4, .6, .8]) br.push(Math.max(br[br.length - 1] + 1, Math.ceil(max * f)));
  return br;
}
function colorFor(v, br) {
  if (v == null) return '#E4E7E2';
  if (metric !== 'wrong' && v <= 0) return '#F1F3EF';
  let i = 0; br.forEach((b, j) => { if (v >= b) i = j; });
  return RAMP[i];
}
function ensureMap() {
  const { geo } = getGeo();
  if (dmap || !geo) return;
  dmap = L.map('distMap', { zoomControl: true, attributionControl: false, scrollWheelZoom: false }).setView([18.79, 98.98], 10);
  L.control.attribution({ position: 'bottomright', prefix: '<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>' }).addTo(dmap);
  let warned = false;
  L.tileLayer(TILES, { maxZoom: 18, attribution: ATTRIBUTION + (geo.attribution ? ' · ' + esc(geo.attribution) : ''), opacity: .85 })
    .on('tileerror', () => { if (!warned) { warned = true; $('#distNote').textContent = 'Map tiles could not load (offline?). District colours still work.'; } }).addTo(dmap);
}
function tipHtml(name) {
  const d = distOf(name);
  if (!d) return `<b>${esc(name)}</b>`;
  const w = wrongPct(d);
  return `<b>${esc(d.name)}</b>${d.name_th ? ` <span class="th">${esc(d.name_th)}</span>` : ''}<br>${d.items.toLocaleString()} items · ${d.reports_open} open reports<br>Wrong-bin: ${w == null ? 'no checks' : w + '% of ' + d.checks}`;
}
function renderMap() {
  const { geo, geoErr } = getGeo();
  const box = $('#distMap');
  if (!geo) { box.classList.add('nomap'); box.textContent = geoErr || 'Loading district map…'; $('#distLegend').innerHTML = ''; return; }
  if (box.classList.contains('nomap')) { box.classList.remove('nomap'); box.textContent = ''; }
  ensureMap();
  const br = breaks(), m = METRICS[metric];
  if (dlayer) dlayer.remove();
  layerByName = {};
  dlayer = L.geoJSON(geo, {
    style: f => { const d = distOf(f.properties.name_en), v = d ? m.get(d) : null, on = hl === f.properties.name_en;
      return { fillColor: colorFor(v, br), fillOpacity: .78, color: on ? '#121514' : '#fff', weight: on ? 3 : 1.2 }; },
    onEachFeature: (f, layer) => {
      const n = f.properties.name_en; layerByName[n] = layer;
      layer.bindTooltip(() => tipHtml(n), { sticky: true, className: 'dtip' });
      layer.on('click', () => pickDistrict(n, 'map'));
    }
  }).addTo(dmap);
  if (!mapFitted) { const b = dlayer.getBounds(); if (b.isValid()) { dmap.invalidateSize(); dmap.fitBounds(b, { padding: [10, 10] }); mapFitted = true; } }
  if (hl && layerByName[hl]) layerByName[hl].bringToFront();
  // legend
  const lab = br.map((b, i) => { const hi = br[i + 1]; const u = metric === 'wrong' ? '%' : ''; return hi == null ? `${b}${u}+` : hi - 1 === b ? `${b}${u}` : `${b}–${hi - 1}${u}`; });
  $('#distLegend').innerHTML = `<span class="lt">${esc(m.label)}</span>` + (metric !== 'wrong' ? `<span><i style="background:#F1F3EF;border:1px solid var(--line)"></i>0</span>` : '')
    + RAMP.map((c, i) => `<span><i style="background:${c}"></i>${esc(lab[i])}</span>`).join('') + (metric === 'wrong' ? '<span><i style="background:#E4E7E2"></i>no checks</span>' : '');
  setTimeout(() => dmap && dmap.invalidateSize(), 0);
}
function pickDistrict(name, from) {
  hl = hl === name ? null : name;
  renderMap(); renderTable();
  if (hl && from === 'table' && layerByName[hl] && dmap) dmap.fitBounds(layerByName[hl].getBounds(), { maxZoom: 12, padding: [30, 30] });
  if (hl && from === 'map') document.querySelector('#distTable tr.hl')?.scrollIntoView({ block: 'nearest' });
}

/* table */
const COLS = [
  ['name', 'District', d => d.name], ['items', 'Items', d => d.items], ['recycle', 'Recycle', d => d.by_bin.recycle || 0],
  ['organic', 'Organic', d => d.by_bin.organic || 0], ['general', 'General', d => d.by_bin.general || 0], ['hazardous', 'Hazardous', d => d.by_bin.hazardous || 0],
  ['reports', 'Open reports', d => d.reports_open], ['wrong', 'Wrong-bin', d => wrongPct(d)]
];
function renderTable() {
  const col = COLS.find(c => c[0] === sortKey) || COLS[1];
  const rows = [...drows()].sort((a, b) => {
    const x = col[2](a), y = col[2](b);
    if (x == null && y == null) return a.name.localeCompare(b.name);
    if (x == null) return 1; if (y == null) return -1; // empty values always last
    return (typeof x === 'string' ? x.localeCompare(y) : x - y) * sortDir || a.name.localeCompare(b.name);
  });
  $('#distTable').innerHTML = rows.length ? `<table><thead><tr>${COLS.map(([k, l]) => `<th scope="col" aria-sort="${k === sortKey ? (sortDir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" data-k="${k}" class="${k === 'name' ? '' : 'num'}">${esc(l)}<span aria-hidden="true">${k === sortKey ? (sortDir > 0 ? ' ▲' : ' ▼') : ''}</span></button></th>`).join('')}</tr></thead><tbody>${rows.map(d => {
    const w = wrongPct(d);
    return `<tr data-n="${esc(d.name)}" class="${hl === d.name ? 'hl' : ''}" tabindex="0" aria-selected="${hl === d.name}"><th scope="row">${esc(d.name)}${d.name_th ? `<small>${esc(d.name_th)}</small>` : ''}</th><td>${d.items.toLocaleString()}</td><td>${d.by_bin.recycle || 0}</td><td>${d.by_bin.organic || 0}</td><td>${d.by_bin.general || 0}</td><td>${d.by_bin.hazardous || 0}</td><td class="${d.reports_open ? 'bad' : ''}">${d.reports_open}</td><td>${w == null ? '<span class="mute">–</span>' : w + '%'}</td></tr>`;
  }).join('')}</tbody></table>` : '<p class="empty">No districts loaded.</p>';
  const total = drows().reduce((a, d) => a + d.items, 0);
  $('#distSub').textContent = total ? `${total.toLocaleString()} items sorted across ${drows().length} districts. Click a district to highlight it.` : 'No items sorted in this period yet. Click a district to highlight it.';
}

export function initDistricts() {
  onDash(() => { renderMap(); renderTable(); });
  $('#metric').onclick = e => { const b = e.target.closest('button'); if (!b) return; metric = b.dataset.m; document.querySelectorAll('#metric button').forEach(x => x.setAttribute('aria-pressed', x === b)); if (C.dash) renderMap(); };
  $('#distTable').onclick = e => {
    const sb = e.target.closest('button[data-k]');
    if (sb) { if (sortKey === sb.dataset.k) sortDir = -sortDir; else { sortKey = sb.dataset.k; sortDir = sortKey === 'name' ? 1 : -1; } return renderTable(); }
    const tr = e.target.closest('tr[data-n]'); if (tr) pickDistrict(tr.dataset.n, 'table');
  };
  $('#distTable').onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr[data-n]')) { e.preventDefault(); pickDistrict(e.target.dataset.n, 'table'); } };
}
