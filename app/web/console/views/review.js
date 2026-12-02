/* Review & teach view: list of scans (unsure / all / corrected) and the panel to correct one and teach the model. */
import './review.css';
import { api, esc, time } from '../../shared/api.js';
import { icon } from '../../shared/icons.js';
import { $, C, toast, binOf, iname, chip, badge } from '../state.js';

let filter = 'review', rows = [], sel = null, pick = null;

export async function loadRows() {
  try {
    rows = await api(`/api/scans?filter=${filter}&limit=60&full=1`);
    if (sel && !rows.find(r => r.id === sel.id)) sel = null;
    renderRows(); renderTeach();
    api('/api/stats?days=1').then(d => badge(d.needs_review)).catch(() => {});
  } catch (e) { $('#rows').innerHTML = `<p class="empty bad" style="padding:16px">${esc(e.message)}</p>`; }
}
function renderRows() {
  if (!rows.length) {
    $('#rows').innerHTML = `<p class="empty" style="padding:18px">${filter === 'review' ? 'Nothing to review. Unsure scans and visitor-chosen bins appear here.' : 'No scans yet.'}</p>`;
    return;
  }
  $('#rows').innerHTML = rows.map(r => {
    const item = r.corrected_item || r.item, bin = r.corrected_bin || r.bin;
    const conf = r.confidence == null ? null : Math.round(r.confidence * 100);
    const what = r.item === 'unknown' && !r.corrected_item ? 'Not sure · visitor chose' : iname(item);
    const th = r.thumb ? `<img class="thumb" src="${esc(r.thumb)}" alt="">` : `<div class="thumb">${icon(C.cfg.items[item]?.icon || 'unknown')}</div>`;
    return `<div class="srow ${sel && sel.id === r.id ? 'sel' : ''}">
      ${th}
      <div><div class="t">${esc(what)}${chip(bin)}</div><div class="m">${esc(r.location)} · ${esc(time(r.ts))}${r.corrected_item ? ' · corrected' : r.reviewed ? ' · checked' : ''}${r.simulated ? ' · sample' : ''}</div></div>
      <div class="conf">${conf == null ? '<b>Visitor</b>' : `<b>${conf}% sure</b><div class="tr"><i style="width:${conf}%;background:${conf < C.cfg.review_below * 100 ? 'var(--warn)' : 'var(--org)'}"></i></div>`}</div>
      <button data-id="${r.id}">${r.reviewed ? 'Edit' : 'Fix'}</button></div>`;
  }).join('');
}
function renderTeach() {
  const el = $('#teach');
  if (!sel) {
    el.innerHTML = `<h2>Teach the model</h2><p class="sub">Pick a scan on the left. If the AI got it wrong, choose what it really is and press <b>Save and teach</b>. The app will recognise that object from then on.</p>`;
    return;
  }
  const conf = sel.confidence == null ? null : Math.round(sel.confidence * 100);
  const said = sel.item === 'unknown' ? 'The AI was not sure, so the visitor chose a bin.' : `The AI said <b>${esc(iname(sel.item))}</b> (${conf}% sure).`;
  const b = pick ? C.cfg.bins[binOf(pick)] : null;
  el.innerHTML = `<h2>Teach the model</h2>
    ${sel.thumb ? `<img class="photo" src="${esc(sel.thumb)}" alt="Photo from the scan">` : `<div class="photo">${sel.simulated ? 'No photo (sample data)' : 'No photo kept'}</div>`}
    <div class="sub" style="color:var(--ink)">${said} <span style="color:var(--mute)">What is it really?</span></div>
    <div class="choices">${Object.entries(C.cfg.items).filter(([k]) => k !== 'unknown').map(([k, it]) =>
      `<button data-k="${k}" aria-pressed="${pick === k}">${icon(it.icon)}<span>${esc(it.name.en)}</span></button>`).join('')}</div>
    ${b ? `<div class="goes" style="background:${b.tint};color:${b.tint_ink}"><span>Goes in</span><b>${esc(b.name.en)} bin</b></div>` : ''}
    <div class="actions">
      <button class="btn" id="saveTeach" ${pick && sel.learnable ? '' : 'disabled'}>Save and teach</button>
      <button class="btn ghost" id="saveOnly" ${pick ? '' : 'disabled'}>Save only</button>
    </div>
    ${sel.item !== 'unknown' && !sel.reviewed ? `<button class="btn ghost" id="looksRight">The AI was right</button>` : ''}
    <p class="sub">${sel.learnable ? 'Teaching stores this photo’s AI fingerprint so the app recognises the same object next time. The photo itself is kept with the example, so don’t teach photos that show a person.' : 'This scan has no photo data, so it can be corrected but not taught.'}</p>
    <p class="sub">Privacy: photos are kept only for scans that need review, and are deleted once reviewed or after ${C.cfg.photo_retention_days ?? 7} days.</p>`;
  el.querySelector('.choices').onclick = e => { const x = e.target.closest('button[data-k]'); if (x) { pick = x.dataset.k; renderTeach(); } };
  const send = async (teach) => {
    try {
      const r = await api(`/api/scans/${sel.id}/correct`, { method: 'POST', body: { item: pick, teach } });
      toast(teach ? `Saved. The model learned this ${iname(r.item).toLowerCase()} (example #${r.example_id}).` : 'Correction saved.');
      sel = null; pick = null; loadRows();
    } catch (e) { toast(e.message, true); }
  };
  $('#saveTeach').onclick = () => send(true);
  $('#saveOnly').onclick = () => send(false);
  const lr = $('#looksRight');
  if (lr) lr.onclick = async () => { try { await api(`/api/scans/${sel.id}/confirm`, { method: 'POST', body: {} }); toast('Marked as correct.'); sel = null; loadRows(); } catch (e) { toast(e.message, true); } };
}
/** Called by the 8 s refresh: reload the list unless staff are in the middle of correcting a scan. */
export const refreshRows = () => { if (!sel) loadRows(); };

export function initReview() {
  $('#rows').onclick = e => { const b = e.target.closest('button[data-id]'); if (!b) return; sel = rows.find(r => r.id === +b.dataset.id); pick = sel.corrected_item || (sel.item !== 'unknown' ? sel.item : null); renderRows(); renderTeach(); };
  $('#filters').onclick = e => { const b = e.target.closest('button'); if (!b) return; filter = b.dataset.f; sel = null; document.querySelectorAll('#filters button').forEach(x => x.setAttribute('aria-pressed', x === b)); loadRows(); };
}
