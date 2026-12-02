/* Scan screen: one still photo (phone camera, laptop viewfinder or gallery) -> in-browser AI -> bin.
   Not live video: the AI looks at a single sharp frame, at two crops, and keeps the more confident answer. */
import { api, esc, icon } from '../common.js';
import { $, S, t, iname, bname, jpeg, loadImage, toast } from './state.js';
import { getPosition, quickPosition } from './geo.js';

const root = () => $('#s-scan');
let stream = null, last = null;   // last: { photo, r, best } of the current result

/* ---------- views ---------- */
function binCards() {
  return Object.entries(S.cfg.bins).map(([k, b]) => `<div class="legend-bin" style="--c:${b.color};--ink:${b.ink};--tint:${b.tint};--tink:${b.tint_ink}">
    <span class="lb-dot">${icon(b.icons[0])}</span><b>${esc(bname(k))}</b><small>${esc(k === 'general' ? t('general_hint') : b.hint[S.lang] ?? b.hint.en)}</small></div>`).join('');
}
function aiLine() {
  if (S.ai) return `<p class="ai ok">${icon('check')}${esc(t('ai_ready'))}</p>`;
  if (S.ai === false) return `<p class="ai bad">${icon('warn')}${esc(t('ai_failed'))}</p>`;
  return `<p class="ai"><i class="spin"></i>${esc(t('ai_loading'))}</p>`;
}
function home() {
  stopCam();
  root().innerHTML = `<div class="pad scan-home">
    <h1>${esc(t('scan_h'))}</h1><p class="sub">${esc(t('scan_sub'))}</p>
    <button class="shoot" id="shoot" aria-label="${esc(t('take_photo'))}">${icon('camera', '', 1.8)}<span>${esc(t('take_photo'))}</span></button>
    <button class="btn ghost" id="gallery">${icon('photo')}${esc(t('from_gallery'))}</button>
    <div id="aiLine">${aiLine()}</div>
    <div class="legend3">${binCards()}</div></div>`;
  $('#shoot').onclick = takePhoto;
  $('#gallery').onclick = () => $('#galIn').click();
}
export function refreshAiLine() { const el = $('#aiLine'); if (el) el.innerHTML = aiLine(); }

function analysing(photo) {
  root().innerHTML = `<div class="pad"><div class="shot analysing"><img src="${photo}" alt=""><u></u></div>
    <p class="center big">${esc(t('analysing'))}</p></div>`;
}

function result(photo, best, res) {
  const item = best?.item && S.cfg.items[best.item]?.bin ? best.item : null;
  const b = S.cfg.bins[res.bin];
  const pct = best ? Math.round(best.p * 100) : null;
  S.scanType = res.bin;
  root().innerHTML = `<div class="result" style="--c:${b.color};--ink:${b.ink}">
      <div class="r-top"><img class="r-photo" src="${photo}" alt="">
        <div class="r-item">${icon(S.cfg.items[item || 'unknown']?.icon || 'unknown')}<div><b>${esc(item ? iname(item) : bname(res.bin))}</b>
        ${pct != null ? `<span>${esc(t('sure', { n: pct }))}</span>` : ''}${best?.taught ? `<span>${esc(t('learned'))}</span>` : ''}</div></div></div>
      <div class="r-bin">${icon(b.icons[0], '', 2.2)}<b>${esc(bname(res.bin))}</b></div>
      <p class="r-put">${esc(t('put', { c: b.colour_name[S.lang] ?? b.colour_name.en }))}</p>
    </div>
    <div class="pad actions">
      <button class="btn big" id="goMap">${icon('pin')}${esc(t('find_bin'))}</button>
      <button class="btn ghost" id="again">${icon('camera')}${esc(t('scan_again'))}</button>
    </div>`;
  $('#goMap').onclick = () => { location.hash = '#map'; };
  $('#again').onclick = takePhoto;
}

function unsure(photo, r) {
  const ranked = (r?.ranked || []).filter(x => S.cfg.items[x.item]?.bin);
  const likelyBins = [...new Set(ranked.map(x => S.cfg.items[x.item].bin))].slice(0, 2);
  const top = ranked[0];
  root().innerHTML = `<div class="pad"><div class="shot small"><img src="${photo}" alt=""></div>
    <h2 class="center">${esc(t('unsure_h'))}</h2>
    ${top ? `<p class="center sub">${esc(t('likely', { i: iname(top.item) }))}</p>` : ''}
    <div class="pick">${Object.entries(S.cfg.bins).map(([k, b]) => `<button data-b="${k}" class="${likelyBins.includes(k) ? 'likely' : ''}" style="--c:${b.color};--ink:${b.ink}">
      ${icon(b.icons[0], '', 2.2)}<b>${esc(bname(k))}</b><small>${esc(k === 'general' ? t('general_hint') : b.hint[S.lang] ?? b.hint.en)}</small></button>`).join('')}</div>
    <button class="btn ghost" id="retake">${icon('camera')}${esc(t('retake'))}</button></div>`;
  root().querySelector('.pick').onclick = e => {
    const x = e.target.closest('button[data-b]'); if (!x) return;
    const chosen = x.dataset.b;
    // Keep the AI's guess if it matches the chosen bin, else record "unknown" with the bin the user picked.
    const guess = ranked.find(g => S.cfg.items[g.item].bin === chosen);
    save(photo, r, guess ? { ...guess, p: null } : null, chosen);
  };
  $('#retake').onclick = takePhoto;
}

/* ---------- capture ---------- */
const coarse = () => matchMedia('(pointer: coarse)').matches;

async function takePhoto() {
  // Phones and tablets: the native camera app gives the sharpest photo. Laptops: an in-page viewfinder with a shutter.
  if (coarse() || !navigator.mediaDevices?.getUserMedia) return $('#camIn').click();
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
  } catch (e) {
    toast(t('cam_blocked'), true); return $('#galIn').click();
  }
  root().innerHTML = `<div class="finder"><video playsinline muted></video><div class="frame"></div>
    <p class="aim">${esc(t('aim'))}</p>
    <div class="finder-bar"><button class="btn ghost dark" id="fCancel">${esc(t('cancel'))}</button>
    <button class="shutter" id="fShoot" aria-label="${esc(t('shutter'))}"></button><span></span></div></div>`;
  const v = root().querySelector('video'); v.srcObject = stream; await v.play().catch(() => {});
  $('#fCancel').onclick = home;
  $('#fShoot').onclick = () => {
    if (v.readyState < 2) return;
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    stopCam(); analyse(c);
  };
}
function stopCam() { stream?.getTracks().forEach(tk => tk.stop()); stream = null; }
export const leaveScan = stopCam;

async function onFile(e) {
  const f = e.target.files?.[0]; e.target.value = '';
  if (!f) return;
  try { analyse(await loadImage(f)); } catch { toast('Could not open that picture.', true); }
}

/* ---------- AI ---------- */
async function analyse(src) {
  const photo = jpeg(src, 720, 0.82);
  analysing(photo);
  getPosition();   // start the location fix now, so it is ready when the scan is saved
  await S.aiReady;
  if (!S.ai) return unsure(photo, null);
  let r;
  try {
    // Two looks at the same still: the whole picture and the centre. Keep whichever is more confident.
    const a = await S.ai.classify(src, 1), b = await S.ai.classify(src, 0.6);
    r = (b.best?.p ?? 0) > (a.best?.p ?? 0) ? b : a;
  } catch (err) { console.error(err); return unsure(photo, null); }
  const best = r.best;
  if (!best || best.p < S.cfg.manual_scan_min || !S.cfg.items[best.item]?.bin) return unsure(photo, r);
  save(photo, r, best);
}

async function save(photo, r, best, chosenBin) {
  const bin = chosenBin || S.cfg.items[best.item].bin;
  const conf = best && best.p != null ? best.p : null;
  const review = conf == null || conf < S.cfg.review_below;   // privacy: send a photo only when staff need to check
  const pos = await quickPosition();   // location only labels the area on the dashboard; don't make the user wait
  let res = { bin };
  try {
    res = await api('/api/scans', { method: 'POST', body: {
      item: best ? best.item : 'unknown', label: best?.label, confidence: conf, source: 'app', bin: chosenBin,
      lat: pos?.lat, lng: pos?.lng,
      thumb: r && review ? S.ai.thumb(r.canvas) : undefined, embedding: r ? r.embedding : undefined } });
  } catch (e) { console.warn(e); toast(t('saved_off'), true); }
  last = { photo, best, res };
  result(photo, best, res);
}

export function renderScan() {
  if (last && S.screen === 'scan' && root().querySelector('.result')) return result(last.photo, last.best, last.res);   // language change
  home();
}

export function initScan() {
  $('#camIn').onchange = onFile;
  $('#galIn').onchange = onFile;
}
