/* Districts tab: a Chiang Mai map (district colours by the metric picked, tourist zones as circles) and a short table.
   The map opens on Mueang Chiang Mai and the tourist zones and only pans over the city and the districts around it;
   the outer districts of the province stay out of the way. Data: C.dash (district rows) and C.ins (zones), via loadData(). */
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './districts.css';
import { esc } from '../../shared/api.js';
import { $, C, periodSeg, onData, loadData, PERIOD, skelRows, clearSkel } from '../state.js';

const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';
const RAMP = ['#FFF3B0', '#FDBE5C', '#F26B38', '#C2185B', '#4A0F6B']; // low to high: yellow, orange, red-orange, magenta, deep purple
const CITY = 'Mueang Chiang Mai';
// The city and the districts around it: the map may pan over these, and they are drawn in full colour.
const NEAR = [CITY, 'Mae Rim', 'Hang Dong', 'San Sai', 'San Kamphaeng', 'Saraphi', 'Doi Saket', 'San Pa Tong', 'Mae On', 'Samoeng'];
const METRICS = {
  items: { label: 'Items sorted', short: 'Items', get: d => d.items },
  reports: { label: 'Open reports', short: 'Reports', get: d => d.reports_open },
  wrong: { label: 'Wrong-bin %', short: 'Wrong bin', get: d => d.correct_pct == null ? null : 100 - d.correct_pct }
};
let metric = 'items', hl = null, sortKey = 'items', sortDir = -1, showAll = false;
let map = null, layer = null, zoneLayer = null, byName = {}, home = null;
const rows = () => C.dash ? C.dash.districts : [];
const distOf = name => rows().find(d => d.name === name);
const visible = () => !$('#v-districts').hidden;

const html = () => `
  <div class="head">
    <div><h1>Districts</h1><p class="sub" id="dSub">Waste sorted and problems, by district</p></div>
    ${periodSeg()}
  </div>
  <section class="card">
    <div class="head">
      <div class="seg" role="group" aria-label="Map colour" id="dMetric">${Object.entries(METRICS).map(([k, m]) => `<button data-m="${k}" aria-pressed="${k === metric}" aria-label="${m.label}"><span class="l-long">${m.label}</span><span class="l-short" aria-hidden="true">${m.short}</span></button>`).join('')}</div>
      <button type="button" class="btn ghost" id="dHome">Zoom to Chiang Mai</button>
    </div>
    <div class="dist">
      <div class="mapwrap"><div id="dMap" role="img" aria-label="Map of Chiang Mai districts and tourist zones"></div><div class="mlegend" id="dLegend"></div></div>
      <div>
        <div class="dtable" id="dTable">${skelRows(6, 24)}</div>
        <label class="hint showall"><input type="checkbox" id="dAll"> Show districts with no activity</label>
      </div>
    </div>
    <p class="hint" id="dNote">Weight is an estimate from typical item weights. Dashed circles are the tourist zones (zoom in to see their names).</p>
  </section>`;

/* ---------- map ---------- */
function breaks() {
  if (metric === 'wrong') return [0, 10, 25, 40, 60];
  // quantile steps over the districts with activity, so a few busy city districts don't wash out the rest
  const vals = rows().map(METRICS[metric].get).filter(v => v > 0).sort((a, b) => a - b);
  if (!vals.length || vals[vals.length - 1] <= 5) return [1, 2, 3, 4, 5];
  const br = [1];
  for (const q of [.3, .55, .8]) br.push(Math.max(br[br.length - 1] + 1, vals[Math.min(vals.length - 1, Math.floor(q * vals.length))]));
  br.push(Math.max(br[br.length - 1] + 1, Math.ceil(vals[vals.length - 1] / 2)));   // darkest step: the busiest districts only
  return br;
}
function colorFor(v, br) {
  if (v == null) return '#E4E7E2';
  if (metric !== 'wrong' && v <= 0) return '#F1F3EF';
  let i = 0; br.forEach((b, j) => { if (v >= b) i = j; });
  return RAMP[i];
}
function ensureMap() {
  if (map || !C.geo) return;
  const box = $('#dMap');
  map = L.map('dMap', { zoomControl: true, attributionControl: false, scrollWheelZoom: false, minZoom: 9, zoomSnap: 0.25 });
  const labels = () => box.classList.toggle('far', map.getZoom() < 12.5);   // zone names only once they no longer overlap
  map.on('zoomend', labels);
  L.control.attribution({ position: 'bottomright', prefix: '<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>' }).addTo(map);
  // Key for the dashed circles. Display-only: pointer events pass through to the map.
  const key = L.control({ position: 'topright' });
  key.onAdd = () => { const el = L.DomUtil.create('div', 'zkey'); el.innerHTML = '<i class="zkey-sw"></i>Tourist zone'; return el; };
  key.addTo(map);
  let warned = false;
  L.tileLayer(TILES, { maxZoom: 18, attribution: ATTRIBUTION + (C.geo.attribution ? ' · ' + esc(C.geo.attribution) : ''), opacity: .85 })
    .on('tileerror', () => { if (!warned) { warned = true; $('#dNote').textContent = 'Map tiles could not load (offline?). District colours still work.'; } }).addTo(map);
  map.setView([18.79, 98.98], 12);
  labels();
}
function tipHtml(name) {
  const d = distOf(name);
  if (!d) return `<b>${esc(name)}</b>`;
  const w = METRICS.wrong.get(d);
  return `<b>${esc(d.name)}</b>${d.name_th ? ` <span class="th">${esc(d.name_th)}</span>` : ''}<br>${d.items.toLocaleString()} items · ≈ ${d.weight_kg} kg<br>${d.reports_open} open reports · wrong bin: ${w == null ? 'no checks' : w + '%'}`;
}
/** Where "Zoom to Chiang Mai" goes: the city district plus the tourist zones. Also sets how far the map may pan. */
function setHome() {
  const city = byName[CITY]?.getBounds();
  if (!city) { home = layer.getBounds(); return; }
  home = L.latLngBounds(city.getSouthWest(), city.getNorthEast());
  zoneLayer?.eachLayer(z => home.extend(z.getBounds()));
  const near = L.latLngBounds(home.getSouthWest(), home.getNorthEast());
  NEAR.forEach(n => byName[n] && near.extend(byName[n].getBounds()));
  map.setMaxBounds(near.pad(0.05));
  map.fitBounds(home, { padding: [12, 12] });
}
function renderMap() {
  const box = $('#dMap');
  if (!C.geo) { box.classList.add('nomap'); box.textContent = C.geoErr || 'Loading district map…'; $('#dLegend').innerHTML = ''; return; }
  if (box.classList.contains('nomap')) { box.classList.remove('nomap'); box.textContent = ''; }
  ensureMap();
  map.invalidateSize();
  const br = breaks(), m = METRICS[metric];
  layer?.remove(); zoneLayer?.remove();
  byName = {};
  layer = L.geoJSON(C.geo, {
    style: f => {
      const n = f.properties.name_en, d = distOf(n), near = NEAR.includes(n), on = hl === n;
      return { fillColor: colorFor(d ? m.get(d) : null, br), fillOpacity: near ? .85 : .25, color: on ? '#121514' : '#fff', weight: on ? 3 : 1.2 };
    },
    onEachFeature: (f, l) => {
      const n = f.properties.name_en; byName[n] = l;
      l.bindTooltip(() => tipHtml(n), { sticky: true, className: 'dtip' });
      l.on('click', () => pick(n, 'map'));
    }
  }).addTo(map);
  zoneLayer = L.layerGroup((C.ins?.zones || []).map(z => L.circle([z.lat, z.lng], { radius: z.radius_m, color: '#121514', weight: 1.5, dashArray: '4 4', fill: false, interactive: false })
    .bindTooltip(`${esc(z.name)} · ${z.items}`, { permanent: true, direction: 'center', className: 'zlabel' }))).addTo(map);
  if (!home) setHome();
  if (hl && byName[hl]) byName[hl].bringToFront();
  const lab = br.map((b, i) => { const hi = br[i + 1], u = metric === 'wrong' ? '%' : ''; return hi == null ? `${b}${u}+` : hi - 1 === b ? `${b}${u}` : `${b}–${hi - 1}${u}`; });
  $('#dLegend').innerHTML = `<span class="lt">${esc(m.label)}</span>` + (metric !== 'wrong' ? '<span><i style="background:#F1F3EF;border:1px solid var(--line)"></i>0</span>' : '')
    + RAMP.map((c, i) => `<span><i style="background:${c}"></i>${esc(lab[i])}</span>`).join('') + (metric === 'wrong' ? '<span><i style="background:#E4E7E2"></i>no checks</span>' : '');
}
function pick(name, from) {
  hl = hl === name ? null : name;
  if (hl && !showAll && !active(distOf(hl))) { showAll = true; $('#dAll').checked = true; }
  renderMap(); renderTable();
  if (hl && from === 'table' && byName[hl]) map.fitBounds(byName[hl].getBounds(), { maxZoom: 12, padding: [30, 30] });
  if (hl && from === 'map') document.querySelector('#dTable tr.hl')?.scrollIntoView({ block: 'nearest' });
}

/* ---------- table ---------- */
const active = d => d && (d.items > 0 || d.reports_total > 0);
const COLS = [
  ['name', 'District', d => d.name], ['items', 'Items', d => d.items], ['kg', 'Est. kg', d => d.weight_kg],
  ['div', 'Kept out of general', d => d.diverted_pct], ['ok', 'Sorted right', d => d.correct_pct], ['reports', 'Open reports', d => d.reports_open]
];
const cell = (v, suffix = '') => v == null ? '<span class="mute">–</span>' : v.toLocaleString() + suffix;
function renderTable() {
  const col = COLS.find(c => c[0] === sortKey) || COLS[1];
  const all = rows(), shown = showAll ? all : all.filter(active);
  const sorted = [...shown].sort((a, b) => {
    const x = col[2](a), y = col[2](b);
    if (x == null && y == null) return a.name.localeCompare(b.name);
    if (x == null) return 1; if (y == null) return -1;   // empty values always last
    return (typeof x === 'string' ? x.localeCompare(y) : x - y) * sortDir || a.name.localeCompare(b.name);
  });
  $('#dTable').innerHTML = sorted.length ? `<table><thead><tr>${COLS.map(([k, l]) => `<th scope="col" aria-sort="${k === sortKey ? (sortDir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" data-k="${k}">${esc(l)}<span aria-hidden="true">${k === sortKey ? (sortDir > 0 ? ' ▲' : ' ▼') : ''}</span></button></th>`).join('')}</tr></thead><tbody>${sorted.map(d =>
    `<tr data-n="${esc(d.name)}" class="${hl === d.name ? 'hl' : ''}" tabindex="0" aria-selected="${hl === d.name}"><th scope="row">${esc(d.name)}${d.name_th ? `<small>${esc(d.name_th)}</small>` : ''}</th><td>${cell(d.items)}</td><td>${cell(d.weight_kg)}</td><td>${cell(d.diverted_pct, '%')}</td><td class="${d.correct_pct != null && d.correct_pct < 60 ? 'bad' : ''}">${cell(d.correct_pct, '%')}</td><td class="${d.reports_open ? 'bad' : ''}">${d.reports_open}</td></tr>`).join('')}</tbody></table>`
    : `<p class="empty" style="padding:12px">${all.length ? 'No activity in any district in this period.' : 'No districts loaded.'}</p>`;
  const total = all.reduce((a, d) => a + d.items, 0), city = distOf(CITY);
  $('#dSub').textContent = total ? `${total.toLocaleString()} items sorted ${PERIOD[C.days]} in ${all.filter(active).length} districts${city ? `, ${Math.round(city.items / total * 100)}% of them in the city` : ''}.`
    : `No items sorted ${PERIOD[C.days]}.`;
}

function render() { if (visible() && C.dash) { renderMap(); renderTable(); } }
async function show() { try { await loadData(); } catch (e) { if (e.status !== 401) { clearSkel('districts'); $('#dNote').textContent = 'Could not load: ' + e.message; } } }

function init() {
  onData(render);
  $('#dMetric').onclick = e => { const b = e.target.closest('button'); if (!b) return; metric = b.dataset.m; document.querySelectorAll('#dMetric button').forEach(x => x.setAttribute('aria-pressed', x === b)); render(); };
  $('#dHome').onclick = () => { hl = null; if (map && home) map.fitBounds(home, { padding: [12, 12] }); render(); };
  $('#dAll').onchange = e => { showAll = e.target.checked; renderTable(); };
  $('#dTable').onclick = e => {
    const sb = e.target.closest('button[data-k]');
    if (sb) { if (sortKey === sb.dataset.k) sortDir = -sortDir; else { sortKey = sb.dataset.k; sortDir = sortKey === 'name' ? 1 : -1; } return renderTable(); }
    const tr = e.target.closest('tr[data-n]'); if (tr) pick(tr.dataset.n, 'table');
  };
  $('#dTable').onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr[data-n]')) { e.preventDefault(); pick(e.target.dataset.n, 'table'); } };
}

export default { id: 'districts', label: 'Districts', html, init, show, refresh: { ms: 15000, run: show } };
