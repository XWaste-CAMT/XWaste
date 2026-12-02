/* Kiosk: camera -> classifier -> result screen + QR points. No staff controls except the small gear menu.
   This file only wires the modules together and starts the kiosk. The work is in kiosk/:
     state.js    shared state            strings.js  text in every language    i18n.js   translation helpers
     render.js   main screen             camera.js   webcam + classify loop    scan.js   when to save / ask
     overlays.js result + "which bin?"   visit.js    one QR per visit          staff.js  gear menu + heartbeat */
import { createClassifier } from './ai.js';
import { api, store } from './common.js';
import { $, S } from './kiosk/state.js';
import { renderChrome, setState } from './kiosk/render.js';
import { backToReady } from './kiosk/overlays.js';
import { kick, startCam } from './kiosk/camera.js';
import { beat, bindStaffControls, updateModelLine } from './kiosk/staff.js';


$('#result').onclick = backToReady;
bindStaffControls();
$('.k-cam').addEventListener('click', e => { if (!S.stream && !S.camStarting && !e.target.closest('#gear')) startCam(); });
$('#langs').onclick = e => {
  const b = e.target.closest('button[data-l]'); if (!b) return;
  S.lang = b.dataset.l; store.set('rs.lang', S.lang); renderChrome();
};

(async () => {
  try { S.cfg = await api('/api/config'); }
  catch { document.body.innerHTML = '<p style="padding:40px;font-size:24px">Cannot reach the station server. Start it with: python3 app/server.py</p>'; return; }
  if (!S.cfg.languages.includes(S.lang)) S.lang = 'en';
  if (store.get('rs.dbg', '0') === '1') { $('#dbgBox').checked = true; $('#debug').hidden = false; }
  renderChrome();
  if (store.get('rs.cam', '1') === '1') startCam();
  setInterval(beat, 15000);
  try {
    const t0 = performance.now();
    S.ai = await createClassifier(S.cfg);
    console.log(`[RecycleSmart] model ready in ${Math.round(performance.now() - t0)} ms`);
    setState('ready'); await beat(); updateModelLine(); kick();
  } catch (e) {
    console.error(e); $('#headline').textContent = 'AI failed to load'; $('#sub').textContent = String(e.message || e);
  }
})();
