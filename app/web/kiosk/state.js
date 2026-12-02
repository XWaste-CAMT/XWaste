/* Kiosk state shared by all kiosk modules. One object, so every module sees the same values. */
import { store } from '../common.js';

export const $ = s => document.querySelector(s);

// States in which the camera keeps classifying. 'result' is included so the next item switches straight over.
export const SCANNING = new Set(['ready', 'detecting', 'result']);

export const S = {
  cfg: undefined,               // /api/config
  ai: null,                     // the in-browser classifier (ai.js)
  stream: null, camStarting: false, camError: '',
  lang: store.get('rs.lang', 'en'),
  state: 'loading',             // loading | ready | detecting | saving | result | unsure
  // camera loop + scan logic
  loopGen: 0, busy: false, streak: { item: null, n: 0 }, blockItem: null, unsureSince: null, presentSince: null,
  timer: null, exVersion: '', lastBest: null,
  // the current visitor's items: one QR collects them all
  visit: null, visitEnd: null, visitPoll: null
};
