/* Recycle Smart mobile app (v2): two tabs, Scan and Map. This file wires the screens together.
   The work is in mobile/:
     state.js  shared state + helpers      strings/  text in every language, one file per area    geo.js  the user's location
     scan/     photo -> AI -> bin           map/      Leaflet + OpenStreetMap map, bin sheet, nearest bin
     report/   the problem report form, shown in the map's sheet */
import { createClassifier } from '../ai/classifier.js';
import { api, esc, store } from '../shared/api.js';
import { icon } from '../shared/icons.js';
import { $, S, t } from './state.js';
import { initScan, renderScan, refreshAiLine, leaveScan } from './scan/scan.js';
import { initMap, enterMap, leaveMap, renderMapText } from './map/map.js';

const SCREENS = ['scan', 'map'];

function chrome() {
  document.documentElement.lang = S.lang;
  $('#lang').innerHTML = S.cfg.languages.map(l => `<option value="${l}" ${l === S.lang ? 'selected' : ''}>${esc(S.cfg.language_names[l])}</option>`).join('');
  document.querySelectorAll('[data-k]').forEach(el => { el.textContent = t(el.dataset.k); });
}

function route() {
  const s = SCREENS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'scan';
  const prev = S.screen;
  S.screen = s;
  SCREENS.forEach(x => { $('#s-' + x).hidden = x !== s; });
  document.querySelectorAll('.tabs a').forEach(a => a.toggleAttribute('aria-current', a.dataset.s === s));
  if (prev === 'map' && s !== 'map') leaveMap();
  if (prev === 'scan' && s !== 'scan') leaveScan();
  if (s === 'scan' && (prev !== 'scan' || !$('#s-scan').innerHTML)) renderScan();
  if (s === 'map') enterMap();
}

$('#lang').onchange = e => {
  S.lang = e.target.value; store.set('rs.lang', S.lang); chrome();
  if (S.screen === 'scan') renderScan();
  renderMapText();
};

(async () => {
  $('#logo').innerHTML = icon('logo', '', 2.2);
  document.querySelectorAll('[data-i]').forEach(el => { el.innerHTML = icon(el.dataset.i); });
  try { S.cfg = await api('/api/config'); }
  catch { document.body.innerHTML = '<p style="padding:32px;font:18px system-ui">Cannot reach the Recycle Smart server. Start it with: npm start</p>'; return; }
  if (!S.cfg.languages.includes(S.lang)) S.lang = 'en';
  chrome();
  initScan(); initMap();
  // Load the AI in the background; the scan screen waits for it only when a photo is taken.
  S.aiReady = createClassifier(S.cfg).then(ai => { S.ai = ai; return ai; })
    .catch(e => { console.error(e); S.ai = false; return null; })
    .finally(refreshAiLine);
  // Taught examples from staff (console > Review & teach) help the AI too.
  S.aiReady.then(ai => ai && api('/api/examples').then(ex => ai.setExamples(ex)).catch(() => {}));
  addEventListener('hashchange', route);
  route();
})();
