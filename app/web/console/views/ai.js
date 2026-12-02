/* AI view: the taught examples gallery (staff corrections the mobile app matches new photos against). */
import './ai.css';
import { api, esc } from '../../shared/api.js';
import { icon } from '../../shared/icons.js';
import { $, toast, iname } from '../state.js';

export async function loadStation() {
  const ex = await api('/api/examples?meta=1');
  $('#examples').innerHTML = ex.length ? ex.map(e => `<div class="ex">${e.thumb ? `<img src="${esc(e.thumb)}" alt="">` : '<img alt="">'}<div><span><b>${esc(iname(e.item))}</b><br><small style="color:var(--mute)">${esc(e.ts.slice(0, 16).replace('T', ' '))}</small></span><button data-id="${e.id}" aria-label="Remove example">${icon('trash')}</button></div></div>`).join('')
    : '<p class="empty">Nothing taught yet. Use Review &amp; teach to correct a scan.</p>';
}

export function initAi() {
  $('#examples').onclick = async e => {
    const b = e.target.closest('button[data-id]'); if (!b) return;
    b.disabled = true;
    try { await api('/api/examples/' + b.dataset.id, { method: 'DELETE' }); toast('Example removed.'); loadStation(); } catch (err) { toast(err.message, true); b.disabled = false; }
  };
}
