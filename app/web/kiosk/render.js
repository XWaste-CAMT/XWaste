/* Rendering of the main kiosk screen: headline copy, language buttons, bins, AI debug list, toasts. */
import { $, S } from './state.js';
import { HAND } from './strings.js';
import { iname, otherLang, t, t2 } from './i18n.js';
import { renderVisit } from './visit.js';
import { icon, esc, tr } from '../common.js';

export function toast(msg, err) {
  const el = $('#toast'); el.textContent = msg; el.classList.toggle('err', !!err); el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 3500);
}

export function setState(s) { S.state = s; $('#app').dataset.state = s; renderCopy(); }
export function renderCopy() {
  if (!S.cfg) return;
  const n = S.cfg.points_per_scan, live = !!S.stream;
  $('.k-cam').classList.toggle('live', live);
  const pill = $('#camPill'); pill.classList.toggle('off', !live); pill.querySelector('span').textContent = live ? 'Camera on' : 'Camera off';
  let h, sub = '', second = '';
  if (S.state === 'loading') { h = t('loading_h'); sub = t('loading_sub'); }
  else if (!live && S.camStarting) { h = t('camstart_h'); }
  else if (!live && S.state !== 'saving') { h = t('nocam_h'); sub = t('nocam_sub'); second = t2('nocam_h', otherLang()); }
  else if (S.state === 'detecting') { h = t('hold_h'); second = t2('hold_h', otherLang()); }
  else if (S.state === 'saving') { h = t('saving_h'); }
  else { h = t('ready_h'); second = t2('ready_h', otherLang()); sub = t('ready_sub', { n }); }
  $('#headline').textContent = h; $('#second').textContent = second; $('#sub').textContent = sub;
  const g = $('#guess');
  if (S.state === 'detecting' && S.lastBest) { g.hidden = false; g.innerHTML = `<span>${esc(t('looks'))}</span> ${esc(iname(S.lastBest.item))}`; } else g.hidden = true;
  const ring = $('#ring .fill');
  ring.style.strokeDashoffset = 239 * (1 - (S.state === 'saving' ? 1 : Math.min(S.streak.n / S.cfg.auto_scan_frames, 1)));
  document.querySelectorAll('.k-bin').forEach(b => b.classList.toggle('dim', !!S.lastBest && S.state === 'detecting' && b.dataset.bin !== S.cfg.items[S.lastBest.item]?.bin));
}
export function renderChrome() {
  const cfg = S.cfg, lang = S.lang;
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

export function showDebug(r) {
  const d = $('#debug'); if (d.hidden) return;
  d.innerHTML = r.ranked.map(x => `<li><span>${esc(iname(x.item, 'en'))}</span><b>${Math.round(x.p * 100)}%</b></li>`).join('') +
    `<li><span>nothing / background</span><b>${Math.round(r.none * 100)}%</b></li>` +
    (r.taught ? `<li><span>closest taught example</span><b>${r.taught.sim.toFixed(2)}</b></li>` : '');
}
