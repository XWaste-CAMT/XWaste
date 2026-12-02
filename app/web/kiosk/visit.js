/* Visit: one QR collects all of a visitor's items. Shown next to the instructions; never blocks the next scan. */
import { $, S } from './state.js';
import { t } from './i18n.js';
import { icon, esc, api, qrSvg } from '../common.js';

export function renderVisit() {
  const el = $('#visit'), visit = S.visit;
  if (!visit) { el.hidden = true; return; }
  el.hidden = false; el.classList.toggle('claimed', visit.claimed);
  el.innerHTML = visit.claimed
    ? `<div class="ok">${icon('check', '', 3)}</div><div><b>${esc(t('visit_done'))}</b></div>`
    : `<div class="qr">${qrSvg(`${S.cfg.lan_url}/claim/${visit.token}`, 'QR code to collect points')}</div>
       <div><b>${esc(t('points', { n: visit.points }))}</b><span>${esc(t('visit_items', { n: visit.items }))}</span><small>${esc(t('visit_scan'))}</small></div>`;
}
export function endVisit() { clearTimeout(S.visitEnd); clearInterval(S.visitPoll); S.visit = null; renderVisit(); }
export function trackVisit(v) {
  if (!v) return;
  const isNew = !S.visit || S.visit.token !== v.token;
  S.visit = { ...v, claimed: false };
  clearTimeout(S.visitEnd); S.visitEnd = setTimeout(endVisit, (S.cfg.visit_gap_seconds ?? 45) * 1000);   // same gap the server uses
  if (isNew) {
    clearInterval(S.visitPoll);
    S.visitPoll = setInterval(async () => {   // notice when the phone has collected the points
      if (!S.visit) return;
      try {
        const s = await api('/api/visits/' + encodeURIComponent(S.visit.token));
        if (s.claimed && !S.visit.claimed) { S.visit.claimed = true; renderVisit(); clearTimeout(S.visitEnd); S.visitEnd = setTimeout(endVisit, 4000); }
      } catch { /* try again next tick */ }
    }, 2000);
  }
  renderVisit();
}
