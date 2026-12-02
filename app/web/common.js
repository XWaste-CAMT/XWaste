/* Shared helpers for the mobile app, console and wallet pages. The QR encoder (qrcode) is the vendored script loaded by the page. */
const RS = (() => {
  // 24x24 stroke pictograms (stroke = currentColor).
  const P = {
    logo: '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v4h-4"/><path d="M9 12.5l2 2 4-4.5"/>',
    bottle: '<path d="M10 2h4v3l2 3v12a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V8l2-3z"/><path d="M8 12h8"/>',
    glass: '<path d="M10 2h4v6l2 3v9a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-9l2-3z"/><path d="M8 15h8"/>',
    can: '<rect x="6" y="3" width="12" height="18" rx="3"/><path d="M6 7h12M6 17h12"/>',
    carton: '<path d="M6 9l3-6h6l3 6v12H6z"/><path d="M6 9h12"/>',
    peel: '<path d="M4 5c1 9 7 15 16 14-3 3-12 2-15-5-1-3-1-6-1-9z"/>',
    food: '<path d="M3 11h18a9 9 0 0 1-18 0z"/><path d="M8 7c0-1 1-2 0-3M12 7c0-1 1-2 0-3M16 7c0-1 1-2 0-3"/>',
    bag: '<path d="M6 7h12l1 14H5z"/><path d="M9 7V6a3 3 0 0 1 6 0v1"/>',
    cup: '<path d="M5 7h14l-2 14H7z"/><path d="M4 4h16v3H4z"/>',
    foam: '<path d="M3 10h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 10l2-5h14l2 5"/>',
    straw: '<path d="M7 21l3-14h4l3 14"/><path d="M12 7l4-5"/>',
    tissue: '<path d="M5 11h14v9H5z"/><path d="M9 11c0-4 3-5 3-8 0 3 3 4 3 8"/>',
    towel: '<path d="M3 5h18"/><path d="M6 5v13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V5"/><path d="M6 14h12M6 16.5h12"/>',
    mask: '<path d="M6 8c4-2 8-2 12 0v6c-3 5-9 5-12 0z"/><path d="M6 10H3M6 13H3M18 10h3M18 13h3"/>',
    unknown: '<circle cx="12" cy="12" r="10"/><path d="M9 9.5a3 3 0 1 1 4.3 2.7c-.8.4-1.3 1.1-1.3 2v.3"/><path d="M12 17.5v.01"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    camera: '<path d="M3 8h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="13.5" r="3.5"/>',
    photo: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
    // mobile app
    pin: '<path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
    route: '<path d="M3 11l18-8-8 18-2-8z"/>',
    locate: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
    scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><circle cx="12" cy="12" r="3.5"/>',
    full: '<path d="M5 9h14l-1.5 12h-11z"/><path d="M4 9h16"/><path d="M8 9c0-3 2-5 4-5s4 2 4 5"/><path d="M10 5.5l-2-2M14 5.5l2-2"/>',
    broken: '<path d="M5 8h14l-1.5 13h-11z"/><path d="M4 8h16"/><path d="M12 8l-2 5 4 2-2 6"/>',
    missing: '<path d="M5 8h14l-1.5 13h-11z" stroke-dasharray="3 3"/><path d="M4 8h16" stroke-dasharray="3 3"/><path d="M10 13a2 2 0 1 1 2.8 1.8c-.5.3-.8.7-.8 1.2"/><path d="M12 18.5v.01"/>',
    dirty: '<path d="M5 8h14l-1.5 13h-11z"/><path d="M4 8h16"/><circle cx="9" cy="14" r="1"/><circle cx="14" cy="12" r="1"/><circle cx="13" cy="17" r="1"/><path d="M8 4c1 1 1 2 0 3M12 3c1 1 1 2 0 3M16 4c1 1 1 2 0 3"/>',
    wrong_type: '<path d="M4 7h11l-3-3M20 17H9l3 3"/>',
    other: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
    warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.01"/>',
    walk: '<circle cx="13" cy="4" r="2"/><path d="M10 21l2-6 3 3v3M8 12l2-4h4l2 4M12 8l-2 7"/>',
    refresh: '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v4h-4"/>'
  };
  const icon = (k, cls = '', sw = 2) => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[k] || P.unknown}</svg>`;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  async function api(path, opts = {}) {
    const r = await fetch(path, {
      method: opts.method || 'GET',
      headers: opts.body ? { 'Content-Type': 'application/json' } : {},
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(data.error || r.statusText); e.status = r.status; throw e; }
    return data;
  }
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } }
  };
  function qrSvg(text, label = 'QR code') {
    const q = qrcode(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount(); let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges" role="img" aria-label="${esc(label)}"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#111"/></svg>`;
  }
  const time = ts => String(ts || '').slice(11, 16);
  const tr = (obj, lang) => (obj && (obj[lang] ?? obj.en)) ?? '';
  function ago(ts) {
    if (!ts) return 'never';
    const s = (Date.now() - new Date(ts).getTime()) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    return ts.slice(0, 10);
  }
  return { icon, esc, api, store, qrSvg, time, tr, ago };
})();

export const { icon, esc, api, store, qrSvg, time, tr, ago } = RS;
