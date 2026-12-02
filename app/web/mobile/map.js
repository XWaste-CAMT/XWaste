/* Map screen: the user's position, bins that take the chosen waste type, and the way to the nearest one.
   Map: Leaflet with OpenStreetMap tiles (no API key, no billing). Bins come from our server (OpenStreetMap
   import + staff). Turn-by-turn directions open in the user's maps app through a plain link. */
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { api, esc, icon } from '../common.js';
import { $, S, t, bname, fmtDist, walkMin, toast } from './state.js';
import { getPosition, watch, geoError } from './geo.js';

// OpenStreetMap's standard tile server. Its usage policy asks for this attribution and for light use only:
// fine for a prototype, but a real launch needs a tile provider or our own tile server.
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';

/** Opens Google Maps (app or website) with walking directions. Only a link: no key, nothing loaded here. */
const directionsUrl = b => `https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lng}&travelmode=walking`;

let map = null, userMarker = null, markers = null, line = null, tilesWarned = false;
let bins = [], selId = null, fromCenter = true, lastFetchPos = null, unwatch = null;

const root = () => $('#s-map');
const origin = () => S.pos || S.cfg.map_default_center;
const ll = p => [p.lat, p.lng];
const typeColors = types => types.map(k => S.cfg.bins[k]?.color).filter(Boolean);
const dots = types => `<span class="tdots">${typeColors(types).map(c => `<i style="background:${c}"></i>`).join('')}</span>`;

/* ---------- skeleton (built once, so the map survives re-renders) ---------- */
export function initMap() {
  root().innerHTML = `<div class="map-wrap">
    <div id="lmap" class="lmap" role="region" aria-label="Map"></div>
    <div class="chips-bar" id="mapChips" role="group"></div>
    <button class="fab" id="locate" aria-label="${esc(t('loc_retry'))}">${icon('locate')}</button>
    <div class="sheet" id="sheet"></div></div>`;
  $('#mapChips').onclick = e => {
    const b = e.target.closest('button[data-t]'); if (!b) return;
    S.scanType = b.dataset.t; selId = null; refresh();
  };
  $('#locate').onclick = async () => {
    const p = await getPosition(10000, 0);
    if (!p) toast(t('loc_off'), true);
    else { map?.panTo(ll(p)); refresh(); }
  };
}

/* Leaflet needs a visible container to measure, so the map is made the first time the screen is shown. */
function ensureMap() {
  if (map) { map.invalidateSize(); return; }
  map = L.map($('#lmap'), { center: ll(origin()), zoom: 16, zoomControl: false, attributionControl: false });
  L.control.zoom({ position: 'topright' }).addTo(map);
  L.control.attribution({ position: 'topleft', prefix: '<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>' })
    .addAttribution(ATTRIBUTION).addTo(map);
  L.tileLayer(TILES, { maxZoom: 19, attribution: ATTRIBUTION })
    .on('tileerror', () => { if (!tilesWarned) { tilesWarned = true; toast(t('tiles_offline'), true); } })
    .addTo(map);
  markers = L.layerGroup().addTo(map);
}

function chips() {
  const all = [['', t('all'), '#121514', '#fff'], ...Object.entries(S.cfg.bins).map(([k, b]) => [k, bname(k), b.color, b.ink])];
  $('#mapChips').innerHTML = all.map(([k, label, c, ink]) =>
    `<button data-t="${k}" aria-pressed="${S.scanType === k}" style="--c:${c};--ink:${ink}">${esc(label)}</button>`).join('');
}

/* ---------- data ---------- */
async function refresh() {
  chips();
  const o = origin();
  fromCenter = !S.pos;
  lastFetchPos = S.pos ? { ...S.pos } : null;
  try {
    bins = await api(`/api/bins?lat=${o.lat}&lng=${o.lng}${S.scanType ? '&type=' + S.scanType : ''}&limit=40`);
  } catch (e) { bins = []; toast(t('server_down'), true); }
  if (!bins.find(b => b.id === selId)) selId = bins[0]?.id ?? null;
  sheet(); drawMarkers(); showWay();
}

/* ---------- map drawing ---------- */
function pinIcon(b) {
  const cs = typeColors(b.types), n = cs.length, sel = b.id === selId;
  const bg = n === 1 ? cs[0] : `conic-gradient(${cs.map((c, i) => `${c} ${i / n * 360}deg ${(i + 1) / n * 360}deg`).join(',')})`;
  const s = sel ? 40 : 30;   // the pin is a square turned 45°, so its tip sits about 0.71 * diagonal below the centre
  return L.divIcon({
    className: 'rs-pin', iconSize: [s, s], iconAnchor: [s / 2, Math.round(s / 2 + s * 0.71)],
    html: `<div class="pin${sel ? ' sel' : ''}${b.blocked ? ' blocked' : ''}"><i style="background:${bg}"></i></div>`
  });
}
function drawMarkers() {
  if (!map) return;
  markers.clearLayers();
  for (const b of bins) {
    L.marker([b.lat, b.lng], { icon: pinIcon(b), title: b.name, alt: b.name, zIndexOffset: b.id === selId ? 1000 : 0, keyboard: true })
      .on('click', () => { selId = b.id; sheet(); drawMarkers(); showWay(); })
      .addTo(markers);
  }
  if (S.pos) {
    if (!userMarker) userMarker = L.marker(ll(S.pos), { icon: L.divIcon({ className: 'rs-me', iconSize: [20, 20], html: '<div class="me"></div>' }), zIndexOffset: 2000, interactive: false }).addTo(map);
    else userMarker.setLatLng(ll(S.pos));
  }
}

/* The way to the selected bin: a dashed straight line and a view that fits both ends above the bottom sheet.
   Walking turn-by-turn is the Directions link's job. */
function showWay() {
  line?.remove(); line = null;
  const b = bins.find(x => x.id === selId);
  if (!b || !map) return;
  if (!S.pos) return focus([[b.lat, b.lng]]);
  line = L.polyline([ll(S.pos), [b.lat, b.lng]], { color: '#1A73E8', weight: 4, dashArray: '2 9', lineCap: 'round', interactive: false }).addTo(map);
  focus([ll(S.pos), [b.lat, b.lng]]);
}
/* Fit points into the part of the map that is not under the filter chips or the bottom sheet. */
function focus(points) {
  const sheetH = $('#sheet').offsetHeight || root().clientHeight * 0.5;
  map.fitBounds(L.latLngBounds(points), { paddingTopLeft: [50, 120], paddingBottomRight: [60, sheetH + 30], maxZoom: 17 });
}

/* ---------- bottom sheet ---------- */
const issueText = b => b.open_issues.map(k => t('p_' + k)).join(', ');
function sheet() {
  const el = $('#sheet');
  const locNote = fromCenter
    ? `<div class="note warn">${icon('locate')}<span>${esc(geoError === 'insecure' ? t('loc_off') + ' (HTTPS)' : t('loc_off'))} ${esc(t('loc_from_center'))}</span><button class="link" id="locBtn">${esc(t('loc_retry'))}</button></div>` : '';
  if (!bins.length) {
    el.innerHTML = `${locNote}<div class="near empty">${icon('pin')}<p>${esc(t('no_bins'))}</p></div>`;
    bindSheet(); return;
  }
  const b = bins.find(x => x.id === selId) || bins[0];
  const isNearest = b.id === bins[0].id;
  const title = isNearest ? (S.scanType ? t('nearest_type', { c: bname(S.scanType) }) : t('nearest')) : '';
  const others = bins.filter(x => x.id !== b.id).slice(0, 4);
  el.innerHTML = `${locNote}
    <div class="near">
      ${title ? `<small class="eyebrow">${esc(title)}</small>` : ''}
      <h2>${esc(b.name)}</h2>
      <div class="takes">${b.types.map(k => `<span class="tchip" style="--c:${S.cfg.bins[k].color};--ink:${S.cfg.bins[k].ink}">${esc(bname(k))}</span>`).join('')}</div>
      <p class="dist">${icon('walk')}<b>${esc(t('walk', { m: walkMin(b.distance_m) }))}</b><span>· ${esc(fmtDist(b.distance_m))} · ${esc(t('approx'))}</span></p>
      ${b.open_issues.length ? `<div class="note bad">${icon('warn')}<span>${esc(t('has_issue', { p: issueText(b) }))}</span></div>` : ''}
      <div class="row2">
        <a class="btn" href="${directionsUrl(b)}" target="_blank" rel="noopener">${icon('route')}${esc(t('directions'))}</a>
        <button class="btn ghost" id="repBtn">${icon('flag')}${esc(t('report_bin'))}</button>
      </div>
    </div>
    ${others.length ? `<h3>${esc(t('others'))}</h3><ul class="blist">${others.map(x => `<li><button data-id="${x.id}">${dots(x.types)}<span>${esc(x.name)}${x.open_issues.length ? ` <em>${icon('warn')}</em>` : ''}</span><b>${esc(fmtDist(x.distance_m))}</b></button></li>`).join('')}</ul>` : ''}
    ${bins.some(x => x.source === 'osm') ? `<p class="credit">${esc(t('osm_credit'))}</p>` : ''}`;
  bindSheet(b);
}
function bindSheet(b) {
  const el = $('#sheet');
  el.querySelector('#locBtn')?.addEventListener('click', () => $('#locate').click());
  el.querySelector('#repBtn')?.addEventListener('click', () => { S.reportBin = b; location.hash = '#report'; });
  el.querySelector('.blist')?.addEventListener('click', e => {
    const x = e.target.closest('button[data-id]'); if (!x) return;
    selId = +x.dataset.id; sheet(); drawMarkers(); showWay();
  });
}

/* ---------- screen lifecycle ---------- */
export async function enterMap() {
  chips();
  ensureMap();
  refresh();   // show bins straight away (from the last known spot or the city centre); the first fix refreshes again
  unwatch?.();
  unwatch = watch(p => {
    if (!p) { sheet(); return; }   // location refused or unavailable: the sheet explains why
    userMarker?.setLatLng(ll(p));
    const moved = !lastFetchPos || Math.hypot(p.lat - lastFetchPos.lat, (p.lng - lastFetchPos.lng) * Math.cos(p.lat * Math.PI / 180)) * 111_000 > 40;
    if (moved) refresh();
  });
  getPosition(6000);
}
export function leaveMap() { unwatch?.(); unwatch = null; }
export function renderMapText() { if (S.screen === 'map') { chips(); sheet(); } }
