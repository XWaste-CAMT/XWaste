/* Full-screen overlays: the result (which bin, points) and the "which bin?" question when the AI is unsure. */
import { $, S } from './state.js';
import { iname, otherLang, t, t2 } from './i18n.js';
import { setState } from './render.js';
import { save } from './scan.js';
import { icon, esc, tr } from '../common.js';

export function showResult(item, best, res) {
  const cfg = S.cfg, lang = S.lang;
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
  clearTimeout(S.timer); S.timer = setTimeout(backToReady, cfg.result_seconds * 1000);
}
export function showUnsure(r, source) {
  const cfg = S.cfg, lang = S.lang;
  S.busy = true; clearTimeout(S.timer);
  if (source === 'camera') S.blockItem = r.best?.item ?? S.blockItem;   // don't ask again about the same item until it leaves the frame (or "Try again")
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
  $('#retry').onclick = () => { S.blockItem = null; backToReady(); };
  el.querySelector('.u-pick').onclick = e => { const b = e.target.closest('button[data-bin]'); if (b) { el.hidden = true; save(null, r, 'manual', b.dataset.bin); } };
  S.timer = setTimeout(backToReady, (cfg.unsure_seconds ?? 8) * 1000);
}
export function backToReady() {
  clearTimeout(S.timer); $('#result').hidden = true; $('#unsure').hidden = true;
  S.busy = false; S.streak = { item: null, n: 0 }; S.lastBest = null; setState('ready');
}
