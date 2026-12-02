/* Recycle Smart mobile app (v2): Scan -> Find bin -> Report. This file wires the screens together.
   The work is in mobile/:
     state.js  shared state + helpers      strings.js  text in every language    geo.js     the user's location
     scan.js   photo -> AI -> bin           map.js      Leaflet + OpenStreetMap map, nearest bin
     report.js bin problem reports */
import { createClassifier } from './ai.js';
import { api, esc, icon, store } from './common.js';
import { $, S, t } from './mobile/state.js';
import { initScan, renderScan, refreshAiLine, leaveScan } from './mobile/scan.js';
import { initMap, enterMap, leaveMap, renderMapText } from './mobile/map.js';
import { initReport, enterReport, renderReport } from './mobile/report.js';

const SCREENS = ['scan', 'map', 'report'];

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
  if (s === 'report') enterReport();
}

$('#lang').onchange = e => {
  S.lang = e.target.value; store.set('rs.lang', S.lang); chrome();
  if (S.screen === 'scan') renderScan();
  renderMapText();
  if (S.screen === 'report') renderReport();
};

(async () => {
  $('#logo').innerHTML = icon('logo', '', 2.2);
  document.querySelectorAll('[data-i]').forEach(el => { el.innerHTML = icon(el.dataset.i); });
  try { S.cfg = await api('/api/config'); }
  catch { document.body.innerHTML = '<p style="padding:32px;font:18px system-ui">Cannot reach the Recycle Smart server. Start it with: npm start</p>'; return; }
  if (!S.cfg.languages.includes(S.lang)) S.lang = 'en';
  chrome();
  initScan(); initMap(); initReport();
  // Load the AI in the background; the scan screen waits for it only when a photo is taken.
  S.aiReady = createClassifier(S.cfg).then(ai => { S.ai = ai; return ai; })
    .catch(e => { console.error(e); S.ai = false; return null; })
    .finally(refreshAiLine);
  // Taught examples from staff (console > Review & teach) help the AI too.
  S.aiReady.then(ai => ai && api('/api/examples').then(ex => ai.setExamples(ex)).catch(() => {}));
  addEventListener('hashchange', route);
  route();
})();
