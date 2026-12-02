/* Console state and helpers shared by the views. C.cfg is /api/config, C.days the period picked on the overview,
   C.dash the last /api/dashboard answer. */
import { esc } from '../shared/api.js';

export const $ = s => document.querySelector(s);
export const C = { cfg: null, days: 1, dash: null };

export const toast = (msg, err) => { const t = $('#toast'); t.textContent = msg; t.classList.toggle('err', !!err); t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => t.hidden = true, 3200); };
export const binOf = item => C.cfg.items[item]?.bin;
export const iname = item => C.cfg.items[item]?.name.en || item;
export const chip = b => b && C.cfg.bins[b] ? `<span class="chip" style="background:${C.cfg.bins[b].tint};color:${C.cfg.bins[b].tint_ink}">${esc(C.cfg.bins[b].name.en)}</span>` : '';
export const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '–';

// nav badges
export function badge(n) { const b = $('#navBadge'); b.hidden = !n; b.textContent = n; $('#fCount').textContent = n ? '· ' + n : ''; }
export function repBadge(n) { const b = $('#repBadge'); b.hidden = !n; b.textContent = n; }

// shared by Alerts and Bins & reports
export const PROBLEMS = { full: 'Full', broken: 'Broken', missing: 'Missing', dirty: 'Dirty / smelly', wrong_type: 'Wrong bin type', other: 'Other' };
export const STATUS = { open: 'Open', in_progress: 'In progress', resolved: 'Resolved' };
