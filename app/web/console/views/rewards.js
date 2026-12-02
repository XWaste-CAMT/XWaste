/* Rewards view: the visitor wallet QR, point totals and the partner shops. */
import './rewards.css';
import { api, esc, qrSvg } from '../../shared/api.js';
import { $, C } from '../state.js';

export async function loadRewards() {
  const url = `${C.cfg.lan_url}/wallet`;
  $('#walletQr').innerHTML = qrSvg(url, 'QR code for the visitor wallet'); $('#walletUrl').textContent = url;
  $('#shopSample').hidden = !C.cfg.shops_are_samples;
  $('#shops').innerHTML = C.cfg.shops.map(s => `<div class="shop"><b>${esc(s.name)}</b><b>${s.cost} pts</b><span>${esc(s.reward)}</span></div>`).join('');
  try {
    const d = await api('/api/stats?days=30&sim=0');
    $('#pointStats').innerHTML = `<div class="kv"><span>Issued (30 days, real scans)</span><b>${d.points_issued}</b></div><div class="kv"><span>Claimed by phones</span><b>${d.points_claimed}</b></div><div class="kv"><span>Rewards redeemed (all time)</span><b>${d.redemptions}</b></div>`;
  } catch { /* ignore */ }
}
