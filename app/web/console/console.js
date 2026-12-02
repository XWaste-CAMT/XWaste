/* Staff console: boot, sign-in and routing between the views in views/. Shared state and helpers: state.js.
   Views: overview (+ dashboard, districts), alerts, review, bins ("field"), ai ("station"), rewards. */
import { api } from '../shared/api.js';
import { icon } from '../shared/icons.js';
import { $, C } from './state.js';
import { loadStats, initOverview } from './views/overview.js';
import { loadDash } from './views/dashboard.js';
import { initDistricts } from './views/districts.js';
import { initAlerts } from './views/alerts.js';
import { loadRows, refreshRows, initReview } from './views/review.js';
import { loadField, loadReports, renderBinTypes, initBins } from './views/bins.js';
import { loadStation, initAi } from './views/ai.js';
import { loadRewards } from './views/rewards.js';
import { isSignedIn, initAuth } from './views/auth.js';

const VIEWS = ['overview', 'alerts', 'review', 'field', 'station', 'rewards'];
let refresh = null;

/* ---------- routing ---------- */
function route() {
  if (!isSignedIn()) return;
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
  VIEWS.forEach(x => $('#v-' + x).hidden = x !== v);
  document.querySelectorAll('.side a[data-v]').forEach(a => { if (a.dataset.v === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  clearInterval(refresh);
  if (v === 'overview') { loadStats(); loadDash(); refresh = setInterval(() => { loadStats(); loadDash(); }, 5000); }
  if (v === 'alerts') { loadDash(); refresh = setInterval(loadDash, 8000); }
  if (v === 'review') { loadRows(); refresh = setInterval(refreshRows, 8000); }
  if (v === 'field') { loadField(); refresh = setInterval(loadReports, 8000); }
  if (v === 'station') loadStation();
  if (v === 'rewards') loadRewards();
}
addEventListener('hashchange', route);

initOverview(); initDistricts(); initAlerts(); initReview(); initBins(); initAi();

(async () => {
  $('#logo').innerHTML = icon('logo', '', 2.2); $('#extIcon2').innerHTML = icon('external');
  try { C.cfg = await api('/api/config'); } catch { document.body.innerHTML = '<p style="padding:40px">Cannot reach the server. Start it with python3 app/server.py</p>'; return; }
  renderBinTypes();
  const checkSession = initAuth({ onSignedOut: () => clearInterval(refresh), onSignedIn: route });
  await checkSession();
})();
