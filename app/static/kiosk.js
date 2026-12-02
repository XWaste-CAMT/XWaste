/* Kiosk: camera -> classifier -> result screen + QR points. No staff controls except the small gear menu. */
import { createClassifier } from '/ai.js';

const $ = s => document.querySelector(s);
const { icon, esc, api, store, qrSvg, tr } = RS;
const STR = {
  ready_h: { en: 'Hold your item up to the camera', th: 'ถือขยะให้กล้องเห็น', zh: '把垃圾举到摄像头前', ko: '쓰레기를 카메라에 보여주세요' },
  ready_sub: { en: 'The right bin lights up. +{n} points.', th: 'ถังที่ถูกต้องจะสว่างขึ้น +{n} คะแนน', zh: '正确的垃圾桶会亮起。+{n} 积分', ko: '맞는 통에 불이 켜져요. +{n} 포인트' },
  hold_h: { en: 'Hold still…', th: 'ถือไว้นิ่ง ๆ', zh: '请保持不动…', ko: '잠시 멈춰 주세요…' },
  looks: { en: 'Looks like', th: 'ดูเหมือน', zh: '看起来像', ko: '아마도' },
  loading_h: { en: 'Starting the AI…', th: 'กำลังเปิดระบบ AI…', zh: '正在启动 AI…', ko: 'AI 시작 중…' },
  loading_sub: { en: 'Ready in a few seconds.', th: 'อีกไม่กี่วินาที', zh: '几秒后就绪', ko: '몇 초만 기다려 주세요' },
  saving_h: { en: 'Got it!', th: 'เรียบร้อย!', zh: '识别成功！', ko: '확인했어요!' },
  camstart_h: { en: 'Starting the camera…', th: 'กำลังเปิดกล้อง…', zh: '正在打开摄像头…', ko: '카메라를 켜는 중…' },
  nocam_h: { en: 'Camera is off', th: 'กล้องปิดอยู่', zh: '摄像头已关闭', ko: '카메라가 꺼져 있어요' },
  nocam_sub: { en: 'Tap the screen to turn it on.', th: 'แตะหน้าจอเพื่อเปิดกล้อง', zh: '点按屏幕打开摄像头', ko: '화면을 눌러 카메라를 켜세요' },
  put: { en: 'Put it in the {c} bin', th: 'ทิ้งลงถัง{c}', zh: '请投入{c}垃圾桶', ko: '{c} 통에 버려 주세요' },
  this_bin: { en: 'THIS BIN', th: 'ถังนี้', zh: '这个桶', ko: '이 통' },
  points: { en: '+{n} points', th: '+{n} คะแนน', zh: '+{n} 积分', ko: '+{n} 포인트' },
  visit_items: { en: '{n} items sorted', th: 'แยกขยะแล้ว {n} ชิ้น', zh: '已分类 {n} 件', ko: '{n}개 분리배출' },
  visit_scan: { en: 'Done? Scan with your phone to collect. No app needed.', th: 'เสร็จแล้ว? สแกนด้วยมือถือเพื่อรับคะแนน ไม่ต้องลงแอป', zh: '完成了吗？用手机扫码领取积分，无需下载应用', ko: '다 하셨나요? 휴대폰으로 스캔해 포인트를 받으세요. 앱 필요 없음' },
  visit_done: { en: 'Points collected!', th: 'รับคะแนนแล้ว!', zh: '积分已领取！', ko: '포인트를 받았어요!' },
  this_visit: { en: 'This visit: {n} items · {p} points', th: 'ครั้งนี้: {n} ชิ้น · {p} คะแนน', zh: '本次：{n} 件 · {p} 积分', ko: '이번 방문: {n}개 · {p}포인트' },
  qr_after: { en: 'One QR for all your items when you’re done', th: 'ทิ้งครบแล้วสแกน QR ครั้งเดียว', zh: '全部投完后扫一次二维码', ko: '다 버린 뒤 QR 한 번만 스캔하세요' },
  cap: { en: 'Points limit reached for this visit', th: 'ครั้งนี้รับคะแนนครบแล้ว', zh: '本次积分已达上限', ko: '이번 방문 포인트 한도에 도달했어요' },
  sure: { en: '{n}% sure', th: 'มั่นใจ {n}%', zh: '把握 {n}%', ko: '확신도 {n}%' },
  learned: { en: 'Recognised from a taught example', th: 'จำได้จากตัวอย่างที่สอนไว้', zh: '根据已学习的样本识别', ko: '학습한 예시로 인식' },
  unsure_h: { en: 'Not sure. Which bin is it?', th: 'ไม่แน่ใจ ช่วยเลือกถังให้หน่อย', zh: '无法确定，属于哪个垃圾桶？', ko: '잘 모르겠어요. 어느 통인가요?' },
  likely: { en: 'Likely: {i}', th: 'น่าจะเป็น: {i}', zh: '可能是：{i}', ko: '아마도: {i}' },
  retry: { en: 'Try the camera again', th: 'ลองสแกนใหม่', zh: '重新扫描', ko: '다시 스캔하기' },
  general_hint: { en: 'Anything else, or dirty items', th: 'อื่น ๆ หรือของที่สกปรก', zh: '其他或脏污物品', ko: '그 외 또는 더러운 물건' }
};
const HAND = '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 4h6v5l3 4v15a3 3 0 0 1-3 3h-6a3 3 0 0 1-3-3V13l3-4z"/><path d="M18 19h12"/><path d="M12 30l6-2h12c2 0 3 2 2 3l-7 3"/><path d="M8 33l6 9h16l10-12c1-1.5-.5-3.5-2.5-2.5L30 32"/></svg>';

let visit = null, visitEnd = null, visitPoll = null;   // the current visitor's items: one QR collects them all
let camError = '', cfg, ai = null, stream = null, camStarting = false, lang = store.get('rs.lang', 'en'), state = 'loading';
// States in which the camera keeps classifying. 'result' is included so the next item switches straight over.
const SCANNING = new Set(['ready', 'detecting', 'result']);
let loopGen = 0, busy = false, streak = { item: null, n: 0 }, blockItem = null, unsureSince = null, presentSince = null, timer = null, exVersion = '', lastBest = null;
const t = (k, vars = {}) => Object.entries(vars).reduce((s, [a, b]) => s.replace('{' + a + '}', b), tr(STR[k], lang));
const t2 = (k, l, vars = {}) => Object.entries(vars).reduce((s, [a, b]) => s.replace('{' + a + '}', b), tr(STR[k], l));
const otherLang = () => lang === 'th' ? 'en' : 'th';
const iname = (item, l = lang) => tr(cfg.items[item]?.name, l);

function toast(msg, err) {
  const el = $('#toast'); el.textContent = msg; el.classList.toggle('err', !!err); el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 3500);
}

/* ---------- rendering ---------- */
function setState(s) { state = s; $('#app').dataset.state = s; renderCopy(); }
function renderCopy() {
  if (!cfg) return;
  const n = cfg.points_per_scan, live = !!stream;
  $('.k-cam').classList.toggle('live', live);
  const pill = $('#camPill'); pill.classList.toggle('off', !live); pill.querySelector('span').textContent = live ? 'Camera on' : 'Camera off';
  let h, sub = '', second = '';
  if (state === 'loading') { h = t('loading_h'); sub = t('loading_sub'); }
  else if (!live && camStarting) { h = t('camstart_h'); }
  else if (!live && state !== 'saving') { h = t('nocam_h'); sub = t('nocam_sub'); second = t2('nocam_h', otherLang()); }
  else if (state === 'detecting') { h = t('hold_h'); second = t2('hold_h', otherLang()); }
  else if (state === 'saving') { h = t('saving_h'); }
  else { h = t('ready_h'); second = t2('ready_h', otherLang()); sub = t('ready_sub', { n }); }
  $('#headline').textContent = h; $('#second').textContent = second; $('#sub').textContent = sub;
  const g = $('#guess');
  if (state === 'detecting' && lastBest) { g.hidden = false; g.innerHTML = `<span>${esc(t('looks'))}</span> ${esc(iname(lastBest.item))}`; } else g.hidden = true;
  const ring = $('#ring .fill');
  ring.style.strokeDashoffset = 239 * (1 - (state === 'saving' ? 1 : Math.min(streak.n / cfg.auto_scan_frames, 1)));
  document.querySelectorAll('.k-bin').forEach(b => b.classList.toggle('dim', !!lastBest && state === 'detecting' && b.dataset.bin !== cfg.items[lastBest.item]?.bin));
}
function renderChrome() {
  document.documentElement.lang = lang;
  $('#logo').innerHTML = icon('logo', '', 2.2);
  $('#hand').innerHTML = HAND;
  $('#gear').innerHTML = icon('gear');
  $('#staffClose').innerHTML = icon('close', '', 2.4);
  $('#langs').innerHTML = cfg.languages.map(l => `<button data-l="${l}" aria-pressed="${l === lang}" lang="${l}">${esc(cfg.language_names[l])}</button>`).join('');
  $('#bins').innerHTML = Object.entries(cfg.bins).map(([k, b]) => `<div class="k-bin" data-bin="${k}" style="background:${b.color};color:${b.ink}">
      <div class="ic">${b.icons.map(i => icon(i)).join('')}</div><div><b>${esc(tr(b.name, lang))}</b><span>${esc(tr(b.hint, lang))}</span></div></div>`).join('');
  $('#where').textContent = `${cfg.settings.location} · ${cfg.settings.station_name}`;
  renderCopy(); renderVisit();
}

/* ---------- visit: one QR for all items ---------- */
function renderVisit() {
  const el = $('#visit');
  if (!visit) { el.hidden = true; return; }
  el.hidden = false; el.classList.toggle('claimed', visit.claimed);
  el.innerHTML = visit.claimed
    ? `<div class="ok">${icon('check', '', 3)}</div><div><b>${esc(t('visit_done'))}</b></div>`
    : `<div class="qr">${qrSvg(`${cfg.lan_url}/claim/${visit.token}`, 'QR code to collect points')}</div>
       <div><b>${esc(t('points', { n: visit.points }))}</b><span>${esc(t('visit_items', { n: visit.items }))}</span><small>${esc(t('visit_scan'))}</small></div>`;
}
function endVisit() { clearTimeout(visitEnd); clearInterval(visitPoll); visit = null; renderVisit(); }
function trackVisit(v) {
  if (!v) return;
  const isNew = !visit || visit.token !== v.token;
  visit = { ...v, claimed: false };
  clearTimeout(visitEnd); visitEnd = setTimeout(endVisit, (cfg.visit_gap_seconds ?? 45) * 1000);   // same gap the server uses
  if (isNew) {
    clearInterval(visitPoll);
    visitPoll = setInterval(async () => {   // notice when the phone has collected the points
      if (!visit) return;
      try {
        const s = await api('/api/visits/' + encodeURIComponent(visit.token));
        if (s.claimed && !visit.claimed) { visit.claimed = true; renderVisit(); clearTimeout(visitEnd); visitEnd = setTimeout(endVisit, 4000); }
      } catch { /* try again next tick */ }
    }, 2000);
  }
  renderVisit();
}

/* ---------- camera loop ---------- */
async function startCam() {
  camStarting = true; renderCopy();
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    const v = $('#video'); v.srcObject = stream; await v.play();
    $('#camBtn').textContent = 'Turn camera off'; store.set('rs.cam', '1');
    camError = ''; kick();
  } catch (e) {
    stream = null; camError = e.name;
    toast(e.name === 'NotAllowedError' ? 'Camera blocked. Click aA in the address bar, or Safari > Settings > Websites > Camera, allow localhost, then tap the screen.' : e.name === 'NotReadableError' ? 'The camera is in use by another app. Close it, then tap the screen.' : 'No camera found (' + e.name + ').', true);
  }
  camStarting = false; renderCopy(); beat();
}
function stopCam() {
  loopGen++; stream?.getTracks().forEach(tk => tk.stop()); stream = null; $('#video').srcObject = null;
  $('#camBtn').textContent = 'Turn camera on'; store.set('rs.cam', '0'); streak = { item: null, n: 0 }; lastBest = null;
  if (state === 'detecting') setState('ready'); else renderCopy(); beat();
}
function kick() { loop(++loopGen); }
async function loop(gen) {
  if (gen !== loopGen || !stream || !ai) return;
  const v = $('#video');
  if (v.readyState >= 2 && !busy && SCANNING.has(state)) {
    const t0 = performance.now();   // when this frame was taken, for the time-to-bin measurement
    try { const r = await ai.classify(v, 0.8); if (gen === loopGen) onFrame(r, t0); } catch (e) { console.error(e); }
  }
  if (gen === loopGen) setTimeout(() => loop(gen), cfg.loop_ms ?? 60);
}
function showDebug(r) {
  const d = $('#debug'); if (d.hidden) return;
  d.innerHTML = r.ranked.map(x => `<li><span>${esc(iname(x.item, 'en'))}</span><b>${Math.round(x.p * 100)}%</b></li>`).join('') +
    `<li><span>nothing / background</span><b>${Math.round(r.none * 100)}%</b></li>` +
    (r.taught ? `<li><span>closest taught example</span><b>${r.taught.sim.toFixed(2)}</b></li>` : '');
}
function onFrame(r, t0 = performance.now()) {
  showDebug(r);
  if (!SCANNING.has(state) || busy) return;
  const inResult = state === 'result';                                           // result stays up; only a new item replaces it
  const best = r.best, strong = best && best.p >= cfg.auto_scan_threshold;
  if (!best || best.p < cfg.auto_scan_threshold / 2) { blockItem = null; unsureSince = null; presentSince = null; }   // item left the frame
  if (best && best.p >= cfg.manual_scan_min && best.item !== blockItem) presentSince ??= t0;   // a new item came into view
  if (!strong || best.item === blockItem) {
    streak = { item: null, n: 0 };
    if (inResult) return;
    // Something is in view but the AI can't decide: after a short wait, ask the visitor instead of leaving them stuck.
    if (best && best.p >= cfg.manual_scan_min && best.item !== blockItem) {
      unsureSince ??= performance.now();
      if (performance.now() - unsureSince >= (cfg.unsure_after_ms ?? 1500)) { unsureSince = null; lastBest = null; showUnsure(r, 'camera'); return; }
      lastBest = best; setState('detecting');
      return;
    }
    lastBest = null; if (state === 'detecting') setState('ready');
    return;
  }
  streak = streak.item === best.item ? { item: best.item, n: streak.n + 1 } : { item: best.item, n: 1 };
  if (streak.n >= cfg.auto_scan_frames) {
    const ms = Math.round(performance.now() - (presentSince ?? t0));   // item first seen -> result about to show
    blockItem = best.item; unsureSince = null; presentSince = null; streak = { item: null, n: 0 }; lastBest = null;
    save(best, r, 'camera', undefined, ms);
  }
  else if (!inResult) { lastBest = best; setState('detecting'); }
}

/* ---------- saving + result ---------- */
async function save(best, r, source, chosenBin, scanMs) {
  busy = true; clearTimeout(timer); setState('saving');   // stop the old result's timer from closing the new one
  const item = best ? best.item : 'unknown';
  // Privacy: send a photo only when staff will need to review this scan. Confident scans keep just the item and the AI's numbers.
  const review = !best || best.p < cfg.review_below;
  try {
    const res = await api('/api/scans', { method: 'POST', body: {
      item, label: best?.label, confidence: best ? best.p : null, source, bin: chosenBin, scan_ms: scanMs, visit: visit?.token,
      thumb: r && review ? ai.thumb(r.canvas) : undefined, embedding: r ? r.embedding : undefined } });
    busy = false; trackVisit(res.visit); showResult(item, best, res);
  } catch (e) { toast('Could not save the scan: ' + e.message, true); busy = false; setState('ready'); }
}
function showResult(item, best, res) {
  const b = cfg.bins[res.bin], keys = Object.keys(cfg.bins), n = res.points, v = res.visit;
  const el = $('#result');
  el.style.background = b.color; el.style.color = b.ink;
  const sure = best ? (best.taught ? t('learned') : t('sure', { n: Math.round(best.p * 100) })) : '';
  const other = otherLang();
  el.innerHTML = `
    <div class="r-top"><div>${icon('logo', '', 2.2)} Recycle Smart</div><span>${esc(sure)}</span></div>
    <div class="r-main">
      <div class="r-what">
        <div class="r-icon" style="background:${b.ink};color:${b.color}">${icon(cfg.items[item].icon, '', 1.8)}</div>
        <div class="r-text">
          <div class="r-item">${esc(iname(item))}</div>
          <h1 class="r-bin">${esc(tr(b.name, lang))}</h1>
          <div class="r-put">${esc(t('put', { c: tr(b.colour_name, lang) }))}</div>
          <div class="r-second" lang="${other}">${esc(t2('put', other, { c: tr(b.colour_name, other) }))} · ${esc(tr(b.name, other))}</div>
        </div>
      </div>
      <div class="r-pts">${n ? `<b>${esc(t('points', { n }))}</b>` : `<b class="cap">${esc(t('cap'))}</b>`}
        ${v ? `<span>${esc(t('this_visit', { n: v.items, p: v.points }))}</span><small>${esc(t('qr_after'))}</small>` : ''}</div>
    </div>
    <div class="r-slots">${keys.map(k => k === res.bin
      ? `<div class="r-target"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9 2h6v10h5l-8 10-8-10h5z"/></svg><div style="background:${b.ink};color:${b.color}">${esc(t('this_bin'))}</div></div>`
      : `<div class="r-slot">${esc(tr(cfg.bins[k].name, lang))}</div>`).join('')}</div>
    <div class="r-bar"><i style="animation-duration:${cfg.result_seconds}s"></i></div>`;
  el.hidden = true; void el.offsetWidth; el.hidden = false; $('#unsure').hidden = true; setState('result');
  clearTimeout(timer); timer = setTimeout(backToReady, cfg.result_seconds * 1000);
}
function showUnsure(r, source) {
  busy = true; clearTimeout(timer);
  if (source === 'camera') blockItem = r.best?.item ?? blockItem;   // don't ask again about the same item until it leaves the frame (or "Try again")
  // The two likeliest bins, from the AI's top guesses. Bins keep their on-screen order so they still match the real bins.
  const binP = {}, topItem = {};
  for (const x of r.ranked || []) {
    const b = cfg.items[x.item]?.bin; if (!b) continue;
    binP[b] = (binP[b] || 0) + x.p; if (!topItem[b]) topItem[b] = x.item;
  }
  const likely = Object.entries(binP).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([b]) => b);
  const el = $('#unsure');
  el.innerHTML = `
    <div class="u-top"><div>${icon('logo', '', 2.2)} Recycle Smart</div><button id="retry">${esc(t('retry'))}</button></div>
    <div class="u-ask"><div class="q">${icon('unknown', '', 2.2)}</div><div><h1>${esc(t('unsure_h'))}</h1><p lang="${otherLang()}">${esc(t2('unsure_h', otherLang()))}</p></div></div>
    <div class="u-pick">${Object.entries(cfg.bins).map(([k, b]) => `<button data-bin="${k}" class="${likely.length && !likely.includes(k) ? 'dim' : ''}" style="background:${b.color};color:${b.ink}">
      <div class="ic">${b.icons.slice(0, 2).map(i => icon(i, '', 1.8)).join('')}</div>
      <div><b>${esc(tr(b.name, lang))}</b><span>${esc(k === 'general' ? t('general_hint') : tr(b.hint, lang))}</span>${likely.includes(k) ? `<i class="u-tag">${esc(t('likely', { i: iname(topItem[k]) }))}</i>` : ''}</div></button>`).join('')}</div>`;
  el.hidden = false; setState('unsure');
  $('#retry').onclick = () => { blockItem = null; backToReady(); };
  el.querySelector('.u-pick').onclick = e => { const b = e.target.closest('button[data-bin]'); if (b) { el.hidden = true; save(null, r, 'manual', b.dataset.bin); } };
  timer = setTimeout(backToReady, (cfg.unsure_seconds ?? 8) * 1000);
}
function backToReady() {
  clearTimeout(timer); $('#result').hidden = true; $('#unsure').hidden = true;
  busy = false; streak = { item: null, n: 0 }; lastBest = null; setState('ready');
}
$('#result').onclick = backToReady;

/* photo path (staff menu) */
$('#photoBtn').onclick = () => $('#photoIn').click();
$('#photoIn').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f || !ai) return;
  if (busy) { toast('Busy with the previous scan.', true); return; }
  const img = new Image(); img.src = URL.createObjectURL(f);
  try {
    await img.decode(); $('#staff').hidden = true;
    const r = await ai.classify(img, 1); showDebug(r);
    if (r.best && r.best.p >= cfg.manual_scan_min) save(r.best, r, 'photo'); else showUnsure(r, 'photo');
  } catch (err) { toast('Could not read that image.', true); } finally { URL.revokeObjectURL(img.src); }
};

/* staff menu + language */
$('#gear').onclick = () => { $('#staff').hidden = !$('#staff').hidden; };
$('.k-cam').addEventListener('click', e => { if (!stream && !camStarting && !e.target.closest('#gear')) startCam(); });
$('#staffClose').onclick = () => { $('#staff').hidden = true; };
$('#camBtn').onclick = () => stream ? stopCam() : startCam();
$('#dbgBox').onchange = e => { $('#debug').hidden = !e.target.checked; store.set('rs.dbg', e.target.checked ? '1' : '0'); };
$('#langs').onclick = e => {
  const b = e.target.closest('button[data-l]'); if (!b) return;
  lang = b.dataset.l; store.set('rs.lang', lang); renderChrome();
};

/* heartbeat: tells the console we are alive, picks up settings + taught examples */
async function beat() {
  try {
    const r = await api('/api/heartbeat', { method: 'POST', body: { camera_on: !!stream, model_ready: !!ai, model: cfg.model, backend: ai?.backend } });
    if (r.settings.location !== cfg.settings.location || r.settings.station_name !== cfg.settings.station_name) { cfg.settings = r.settings; renderChrome(); }
    if (ai && r.examples_version !== exVersion) { ai.setExamples(await api('/api/examples')); exVersion = r.examples_version; updateModelLine(); }
  } catch { /* server briefly down; try again next beat */ }
}
function updateModelLine() {
  $('#modelLine').textContent = ai ? `AI ready: MobileCLIP-S0 in this browser · ${ai.exampleCount} taught examples` : 'AI model loading…';
}

(async () => {
  try { cfg = await api('/api/config'); }
  catch { document.body.innerHTML = '<p style="padding:40px;font-size:24px">Cannot reach the station server. Start it with: python3 app/server.py</p>'; return; }
  if (!cfg.languages.includes(lang)) lang = 'en';
  if (store.get('rs.dbg', '0') === '1') { $('#dbgBox').checked = true; $('#debug').hidden = false; }
  renderChrome();
  if (store.get('rs.cam', '1') === '1') startCam();
  setInterval(beat, 15000);
  try {
    const t0 = performance.now();
    ai = await createClassifier(cfg);
    console.log(`[RecycleSmart] model ready in ${Math.round(performance.now() - t0)} ms`);
    setState('ready'); await beat(); updateModelLine(); kick();
  } catch (e) {
    console.error(e); $('#headline').textContent = 'AI failed to load'; $('#sub').textContent = String(e.message || e);
  }
})();
