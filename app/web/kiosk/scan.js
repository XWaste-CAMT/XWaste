/* Scan logic: decide from each classified frame when to save a scan, ask the visitor, or wait. */
import { S, SCANNING } from './state.js';
import { setState, showDebug, toast } from './render.js';
import { showResult, showUnsure } from './overlays.js';
import { trackVisit } from './visit.js';
import { api } from '../common.js';

export function onFrame(r, t0 = performance.now()) {
  showDebug(r);
  if (!SCANNING.has(S.state) || S.busy) return;
  const cfg = S.cfg;
  const inResult = S.state === 'result';                                         // result stays up; only a new item replaces it
  const best = r.best, strong = best && best.p >= cfg.auto_scan_threshold;
  if (!best || best.p < cfg.auto_scan_threshold / 2) { S.blockItem = null; S.unsureSince = null; S.presentSince = null; }   // item left the frame
  if (best && best.p >= cfg.manual_scan_min && best.item !== S.blockItem) S.presentSince ??= t0;   // a new item came into view
  if (!strong || best.item === S.blockItem) {
    S.streak = { item: null, n: 0 };
    if (inResult) return;
    // Something is in view but the AI can't decide: after a short wait, ask the visitor instead of leaving them stuck.
    if (best && best.p >= cfg.manual_scan_min && best.item !== S.blockItem) {
      S.unsureSince ??= performance.now();
      if (performance.now() - S.unsureSince >= (cfg.unsure_after_ms ?? 1500)) { S.unsureSince = null; S.lastBest = null; showUnsure(r, 'camera'); return; }
      S.lastBest = best; setState('detecting');
      return;
    }
    S.lastBest = null; if (S.state === 'detecting') setState('ready');
    return;
  }
  S.streak = S.streak.item === best.item ? { item: best.item, n: S.streak.n + 1 } : { item: best.item, n: 1 };
  if (S.streak.n >= cfg.auto_scan_frames) {
    const ms = Math.round(performance.now() - (S.presentSince ?? t0));   // item first seen -> result about to show
    S.blockItem = best.item; S.unsureSince = null; S.presentSince = null; S.streak = { item: null, n: 0 }; S.lastBest = null;
    save(best, r, 'camera', undefined, ms);
  }
  else if (!inResult) { S.lastBest = best; setState('detecting'); }
}

export async function save(best, r, source, chosenBin, scanMs) {
  S.busy = true; clearTimeout(S.timer); setState('saving');   // stop the old result's timer from closing the new one
  const item = best ? best.item : 'unknown';
  // Privacy: send a photo only when staff will need to review this scan. Confident scans keep just the item and the AI's numbers.
  const review = !best || best.p < S.cfg.review_below;
  try {
    const res = await api('/api/scans', { method: 'POST', body: {
      item, label: best?.label, confidence: best ? best.p : null, source, bin: chosenBin, scan_ms: scanMs, visit: S.visit?.token,
      thumb: r && review ? S.ai.thumb(r.canvas) : undefined, embedding: r ? r.embedding : undefined } });
    S.busy = false; trackVisit(res.visit); showResult(item, best, res);
  } catch (e) { toast('Could not save the scan: ' + e.message, true); S.busy = false; setState('ready'); }
}
