/* Camera: start/stop the webcam and run the classify loop, one frame at a time. */
import { $, S, SCANNING } from './state.js';
import { renderCopy, setState, toast } from './render.js';
import { onFrame } from './scan.js';
import { beat } from './staff.js';
import { store } from '../common.js';

export async function startCam() {
  S.camStarting = true; renderCopy();
  try {
    S.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    const v = $('#video'); v.srcObject = S.stream; await v.play();
    $('#camBtn').textContent = 'Turn camera off'; store.set('rs.cam', '1');
    S.camError = ''; kick();
  } catch (e) {
    S.stream = null; S.camError = e.name;
    toast(e.name === 'NotAllowedError' ? 'Camera blocked. Click aA in the address bar, or Safari > Settings > Websites > Camera, allow localhost, then tap the screen.' : e.name === 'NotReadableError' ? 'The camera is in use by another app. Close it, then tap the screen.' : 'No camera found (' + e.name + ').', true);
  }
  S.camStarting = false; renderCopy(); beat();
}
export function stopCam() {
  S.loopGen++; S.stream?.getTracks().forEach(tk => tk.stop()); S.stream = null; $('#video').srcObject = null;
  $('#camBtn').textContent = 'Turn camera on'; store.set('rs.cam', '0'); S.streak = { item: null, n: 0 }; S.lastBest = null;
  if (S.state === 'detecting') setState('ready'); else renderCopy(); beat();
}
export function kick() { loop(++S.loopGen); }
async function loop(gen) {
  if (gen !== S.loopGen || !S.stream || !S.ai) return;
  const v = $('#video');
  if (v.readyState >= 2 && !S.busy && SCANNING.has(S.state)) {
    const t0 = performance.now();   // when this frame was taken, for the time-to-bin measurement
    try { const r = await S.ai.classify(v, 0.8); if (gen === S.loopGen) onFrame(r, t0); } catch (e) { console.error(e); }
  }
  if (gen === S.loopGen) setTimeout(() => loop(gen), S.cfg.loop_ms ?? 60);
}
