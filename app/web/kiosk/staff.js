/* Staff side of the kiosk: the gear menu (classify a photo, camera on/off, AI debug) and the heartbeat to the console. */
import { $, S } from './state.js';
import { renderChrome, showDebug, toast } from './render.js';
import { showUnsure } from './overlays.js';
import { save } from './scan.js';
import { startCam, stopCam } from './camera.js';
import { api, store } from '../common.js';

export function bindStaffControls() {
  /* photo path (staff menu) */
  $('#photoBtn').onclick = () => $('#photoIn').click();
  $('#photoIn').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f || !S.ai) return;
    if (S.busy) { toast('Busy with the previous scan.', true); return; }
    const img = new Image(); img.src = URL.createObjectURL(f);
    try {
      await img.decode(); $('#staff').hidden = true;
      const r = await S.ai.classify(img, 1); showDebug(r);
      if (r.best && r.best.p >= S.cfg.manual_scan_min) save(r.best, r, 'photo'); else showUnsure(r, 'photo');
    } catch (err) { toast('Could not read that image.', true); } finally { URL.revokeObjectURL(img.src); }
  };

  /* staff menu */
  $('#gear').onclick = () => { $('#staff').hidden = !$('#staff').hidden; };
  $('#staffClose').onclick = () => { $('#staff').hidden = true; };
  $('#camBtn').onclick = () => S.stream ? stopCam() : startCam();
  $('#dbgBox').onchange = e => { $('#debug').hidden = !e.target.checked; store.set('rs.dbg', e.target.checked ? '1' : '0'); };
}

/* heartbeat: tells the console we are alive, picks up settings + taught examples */
export async function beat() {
  try {
    const r = await api('/api/heartbeat', { method: 'POST', body: { camera_on: !!S.stream, model_ready: !!S.ai, model: S.cfg.model, backend: S.ai?.backend } });
    if (r.settings.location !== S.cfg.settings.location || r.settings.station_name !== S.cfg.settings.station_name) { S.cfg.settings = r.settings; renderChrome(); }
    if (S.ai && r.examples_version !== S.exVersion) { S.ai.setExamples(await api('/api/examples')); S.exVersion = r.examples_version; updateModelLine(); }
  } catch { /* server briefly down; try again next beat */ }
}
export function updateModelLine() {
  $('#modelLine').textContent = S.ai ? `AI ready: MobileCLIP-S0 in this browser · ${S.ai.exampleCount} taught examples` : 'AI model loading…';
}
