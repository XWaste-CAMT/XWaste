/* Report screen: pick a bin (or "no bin here"), say what is wrong, optional photo and note -> POST /api/reports. */
import { api, esc, icon, store } from '../common.js';
import { $, S, t, bname, fmtDist, jpeg, loadImage, toast } from './state.js';
import { getPosition, quickPosition, geoError } from './geo.js';

const TYPES = ['full', 'broken', 'missing', 'dirty', 'wrong_type', 'other'];
const MINE = 'rs.reports';
const root = () => $('#s-report');
let F = null;          // the form being filled: { bin, noBin, type, photo, note }
let nearby = [], picking = false, sent = null, sending = false;

const myIds = () => (store.get(MINE, '') || '').split(',').filter(Boolean);

function fresh() { F = { bin: S.reportBin, noBin: false, type: null, photo: null, note: '' }; picking = !F.bin; sent = null; }

function binCard(b) {
  return `<div class="bincard">${icon('pin')}<div><b>${esc(b.name)}</b><small>${b.types.map(k => esc(bname(k))).join(' · ')}${b.distance_m != null ? ' · ' + esc(t('m_away', { d: fmtDist(b.distance_m) })) : ''}</small></div>
    <button class="link" id="chBin">${esc(t('change'))}</button></div>`;
}

function binStep() {
  if (F.bin && !picking) return binCard(F.bin);
  if (F.noBin && !picking) return `<div class="bincard">${icon('missing')}<div><b>${esc(t('no_bin_here'))}</b><small>${esc(t('at_my_location'))}${S.pos ? ` (±${Math.round(S.pos.acc)} m)` : ''}</small></div><button class="link" id="chBin">${esc(t('change'))}</button></div>`;
  const locNote = !S.pos ? `<div class="note warn">${icon('locate')}<span>${esc(t('loc_off'))}${geoError === 'insecure' ? ' (HTTPS)' : ''}</span><button class="link" id="locBtn">${esc(t('loc_retry'))}</button></div>` : '';
  return `${locNote}<ul class="choose">${nearby.slice(0, 6).map(b => `<li><button data-id="${b.id}">${icon('pin')}<span><b>${esc(b.name)}</b><small>${b.types.map(k => esc(bname(k))).join(' · ')}</small></span><em>${S.pos ? esc(fmtDist(b.distance_m)) : ''}</em></button></li>`).join('')}
    <li><button data-id="none" ${S.pos ? '' : 'disabled'}>${icon('missing')}<span><b>${esc(t('no_bin_here'))}</b><small>${esc(t('at_my_location'))}</small></span></button></li></ul>`;
}

function form() {
  const ready = (F.bin || (F.noBin && S.pos)) && F.type && !picking;
  root().innerHTML = `<form class="pad report" id="repForm" novalidate>
    <h1>${esc(t('report_h'))}</h1>
    <h3>1 · ${esc(t('which_bin'))}</h3><div id="binStep">${binStep()}</div>
    <h3>2 · ${esc(t('what_wrong'))}</h3>
    <div class="ptypes">${TYPES.map(k => `<button type="button" data-k="${k}" aria-pressed="${F.type === k}">${icon(k, '', 1.8)}<span>${esc(t('p_' + k))}</span></button>`).join('')}</div>
    <h3>3 · ${esc(t('add_photo'))}</h3>
    ${F.photo ? `<div class="pphoto"><img src="${F.photo}" alt=""><button type="button" class="link" id="rmPhoto">${esc(t('remove_photo'))}</button></div>`
      : `<button type="button" class="btn ghost" id="addPhoto">${icon('camera')}${esc(t('add_photo'))}</button>`}
    <label class="field"><span>${esc(t('note'))}</span><textarea id="note" maxlength="500" rows="3" placeholder="${esc(t('note_ph'))}">${esc(F.note)}</textarea></label>
    ${!F.bin && !F.noBin && !S.pos ? `<p class="sub">${esc(t('need_loc'))}</p>` : ''}
    <button class="btn big" type="submit" ${ready && !sending ? '' : 'disabled'}>${icon('flag')}${esc(sending ? t('sending') : t('send'))}</button>
  </form>
  <div class="pad" id="mine"></div>`;
  bind();
  renderMine();
}

function done() {
  root().innerHTML = `<div class="pad sent">
    <div class="tick">${icon('check', '', 3)}</div>
    <h1>${esc(t('sent_h'))}</h1><p>${esc(t('sent_sub', { n: sent.id }))}</p>
    <span class="status s-${sent.status}">${esc(t('s_' + sent.status))}</span>
    <button class="btn big" id="toMap">${icon('pin')}${esc(t('back_map'))}</button>
    <button class="btn ghost" id="another">${icon('flag')}${esc(t('report_another'))}</button></div>
  <div class="pad" id="mine"></div>`;
  $('#toMap').onclick = () => { location.hash = '#map'; };
  $('#another').onclick = () => { S.reportBin = null; fresh(); loadNearby(); };
  renderMine();
}

async function renderMine() {
  const ids = myIds(); const el = $('#mine');
  if (!ids.length || !el) return;
  try {
    const rows = await api('/api/reports?ids=' + ids.slice(-10).join(','));
    if (!$('#mine')) return;
    $('#mine').innerHTML = `<h3>${esc(t('your_reports'))}</h3><ul class="mine">${rows.map(r => `<li>${icon(r.type)}<span><b>${esc(t('p_' + r.type))}</b><small>#${r.id} · ${esc(r.bin_name || t('no_bin_here'))} · ${esc(r.ts.slice(5, 16).replace('T', ' '))}</small></span><em class="status s-${r.status}">${esc(t('s_' + r.status))}</em></li>`).join('')}</ul>`;
  } catch { /* offline: skip the list */ }
}

function bind() {
  const f = $('#repForm');
  f.querySelector('#chBin')?.addEventListener('click', () => { picking = true; loadNearby(); });
  f.querySelector('#locBtn')?.addEventListener('click', async () => { if (!await getPosition(10000, 0)) toast(t('loc_off'), true); loadNearby(); });
  f.querySelector('.choose')?.addEventListener('click', e => {
    const b = e.target.closest('button[data-id]'); if (!b || b.disabled) return;
    if (b.dataset.id === 'none') { F.bin = null; F.noBin = true; } else { F.bin = nearby.find(x => x.id === +b.dataset.id); F.noBin = false; }
    picking = false; form();
  });
  f.querySelector('.ptypes').onclick = e => { const b = e.target.closest('button[data-k]'); if (b) { F.type = b.dataset.k; form(); } };
  f.querySelector('#addPhoto')?.addEventListener('click', () => $('#repIn').click());
  f.querySelector('#rmPhoto')?.addEventListener('click', () => { F.photo = null; form(); });
  f.querySelector('#note').oninput = e => { F.note = e.target.value; };
  f.onsubmit = submit;
}

async function onPhoto(e) {
  const file = e.target.files?.[0]; e.target.value = '';
  if (!file) return;
  try {
    const img = await loadImage(file);
    let q = 0.8, url = jpeg(img, 1280, q);
    while (url.length > 2_500_000 && q > 0.4) { q -= 0.15; url = jpeg(img, 1024, q); }   // stay under the server's 2 MB photo limit
    F.photo = url; form();
  } catch { toast('Could not open that picture.', true); }
}

async function submit(e) {
  e.preventDefault();
  if (sending) return;
  sending = true; form();
  // With a bin picked, location is only extra detail; for "no bin here" it is the report's place, so wait for it.
  const pos = F.bin ? await quickPosition() : await getPosition(8000);
  try {
    const r = await api('/api/reports', { method: 'POST', body: {
      bin_id: F.bin ? F.bin.id : null, type: F.type, note: F.note || undefined, photo: F.photo || undefined,
      lat: pos?.lat, lng: pos?.lng, accuracy_m: pos?.acc } });
    store.set(MINE, [...myIds(), r.id].slice(-30).join(','));
    sent = r; S.reportBin = null; sending = false; done();
  } catch (err) {
    sending = false; form(); toast(t('send_failed', { e: err.message }), true);
  }
}

async function loadNearby() {
  form();
  const p = await getPosition(6000);
  const o = p || S.cfg.map_default_center;
  try { nearby = await api(`/api/bins?lat=${o.lat}&lng=${o.lng}&limit=6`); } catch { nearby = []; toast(t('server_down'), true); }
  if (!sent) form();
}

export function enterReport() {
  // Coming from the map with a bin, or the form is empty: start fresh. Otherwise keep what was typed.
  if (!F || sent || (S.reportBin && S.reportBin.id !== F.bin?.id)) fresh();
  if (picking) loadNearby(); else form();
}
export function renderReport() { if (sent) done(); else if (F) form(); }
export function initReport() { $('#repIn').onchange = onPhoto; }
