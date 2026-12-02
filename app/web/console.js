/* Staff console: overview dashboard, review & teach, taught examples, rewards. */
import { icon, esc, api, qrSvg, time, ago } from './common.js';

{
  const $ = s => document.querySelector(s);
  const VIEWS = ['overview', 'review', 'field', 'station', 'rewards'];
  let cfg, days = 1, data = null, filter = 'review', rows = [], sel = null, pick = null, refresh = null;

  const toast = (msg, err) => { const t = $('#toast'); t.textContent = msg; t.classList.toggle('err', !!err); t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => t.hidden = true, 3200); };
  const binOf = item => cfg.items[item]?.bin;
  const iname = item => cfg.items[item]?.name.en || item;
  const chip = b => b && cfg.bins[b] ? `<span class="chip" style="background:${cfg.bins[b].tint};color:${cfg.bins[b].tint_ink}">${esc(cfg.bins[b].name.en)}</span>` : '';
  const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '–';

  /* ---------- routing ---------- */
  function route() {
    const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
    VIEWS.forEach(x => $('#v-' + x).hidden = x !== v);
    document.querySelectorAll('.side a[data-v]').forEach(a => { if (a.dataset.v === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    clearInterval(refresh);
    if (v === 'overview') { loadStats(); refresh = setInterval(loadStats, 5000); }
    if (v === 'review') { loadRows(); refresh = setInterval(() => { if (!sel) loadRows(); }, 8000); }
    if (v === 'field') { loadField(); refresh = setInterval(loadReports, 8000); }
    if (v === 'station') loadStation();
    if (v === 'rewards') loadRewards();
  }
  addEventListener('hashchange', route);

  /* ---------- overview ---------- */
  async function loadStats() {
    try { data = await api(`/api/stats?days=${days}&sim=${$('#incSim').checked ? 1 : 0}`); renderOverview(); badge(data.needs_review); }
    catch (e) { $('#kpis').innerHTML = `<p class="bad">Could not load stats: ${esc(e.message)}</p>`; }
  }
  function badge(n) { const b = $('#navBadge'); b.hidden = !n; b.textContent = n; $('#fCount').textContent = n ? '· ' + n : ''; }
  function bars(el, cols, max) {
    const keys = Object.keys(cfg.bins);
    el.innerHTML = cols.map(c => `<div class="col" title="${esc(c.label)}: ${keys.reduce((a, k) => a + (c.v[k] || 0), 0)}">${keys.map(k => `<i style="height:${(c.v[k] || 0) / max * 100}%;background:${cfg.bins[k].color}"></i>`).join('')}</div>`).join('');
  }
  function renderOverview() {
    const d = data, keys = Object.keys(cfg.bins), period = { 1: 'Today', 7: 'Last 7 days', 30: 'Last 30 days' }[days];
    $('#ovSub').textContent = `All areas · ${period}`;
    $('#simTag').hidden = !(d.simulated_count && d.include_simulated);
    $('#kpis').innerHTML = [
      ['Scans', d.total.toLocaleString(), period.toLowerCase()],
      ['Recycle share', pct(d.by_bin.recycle || 0, d.total), 'of sorted items'],
      ['Points claimed', d.points_claimed.toLocaleString(), `of ${d.points_issued.toLocaleString()} issued`],
      ['Time to bin', d.time_to_bin.n ? (d.time_to_bin.median_ms / 1000).toFixed(1) + ' s' : '–',
        d.time_to_bin.n ? `median of ${d.time_to_bin.n} real camera scans` : 'no real camera scans yet'],
      ['Needs review', d.needs_review, d.needs_review ? 'tap to review' : 'all clear', '#review']
    ].map(([l, v, n, href]) => `<${href ? `a href="${href}"` : 'div'} class="kpi"><span>${esc(l)}</span><b>${esc(v)}</b><small>${esc(n)}</small></${href ? 'a' : 'div'}>`).join('');
    // hours
    const tot = h => keys.reduce((a, k) => a + (h[k] || 0), 0);
    const hmax = Math.max(1, ...d.by_hour.map(tot));
    bars($('#hourBars'), d.by_hour.map((v, i) => ({ label: String(i).padStart(2, '0') + ':00', v })), hmax);
    const busiest = d.by_hour.reduce((b, h, i) => tot(h) > tot(d.by_hour[b]) ? i : b, 0);
    $('#hourTitle').textContent = d.total ? `Busiest hour: ${String(busiest).padStart(2, '0')}:00` : 'No scans in this period yet';
    $('#legend').innerHTML = keys.map(k => `<span><i style="background:${cfg.bins[k].color}"></i>${esc(cfg.bins[k].name.en[0] + cfg.bins[k].name.en.slice(1).toLowerCase())}</span>`).join('');
    // locations
    const locs = Object.entries(d.by_location).map(([l, v]) => [l, v, tot(v)]).sort((a, b) => b[2] - a[2]);
    $('#byLoc').innerHTML = locs.length ? locs.map(([l, v, n]) => `<div class="row3"><span>${esc(l)}</span><div class="stack">${keys.map(k => `<i style="width:${(v[k] || 0) / n * 100}%;background:${cfg.bins[k].color}"></i>`).join('')}</div><b>${n}</b></div>`).join('') : '<p class="empty">No scans yet.</p>';
    $('#byItem').innerHTML = d.by_item.length ? d.by_item.slice(0, 6).map(r => `<div class="dotrow"><i style="background:${cfg.bins[binOf(r.item)]?.color || '#9BA59F'}"></i><span>${esc(iname(r.item))}</span><b>${r.n}</b></div>`).join('') : '<p class="empty">No scans yet.</p>';
    // days
    $('#dayCard').hidden = days === 1;
    if (days > 1) {
      const dmax = Math.max(1, ...d.by_day.map(tot));
      bars($('#dayBars'), d.by_day.map(x => ({ label: x.date, v: x })), dmax);
      const step = days === 7 ? 1 : 7;
      $('#dayAxis').innerHTML = d.by_day.filter((_, i) => i % step === 0).map(x => `<span>${x.date.slice(5).replace('-', '/')}</span>`).join('');
      $('#dayNote').textContent = `Scans per day, ${period.toLowerCase()}`;
    }
    renderInsights(d);
  }
  function renderInsights(d) {
    const ins = d.insights, li = (html, color) => `<li><i style="${color ? `background:${color}` : ''}"></i><span>${html}</span></li>`, out = [];
    for (const t of ins.top_by_location.sort((a, b) => b.total - a.total)) {
      const bin = binOf(t.item);
      out.push(li(`<b>${esc(t.location)}</b>: most common item is <b>${esc(iname(t.item))}</b>${chip(bin)} — ${t.n} of ${t.total} scans (${pct(t.n, t.total)})`, cfg.bins[bin]?.color));
    }
    if (d.total) {
      out.push(li(`The AI was unsure on <b>${pct(ins.unsure, d.total)}</b> of scans (${ins.unsure} of ${d.total}): the visitor picked the bin or confidence was low.${ins.unsure ? ' <a href="#review">Review &amp; teach</a> these to improve it.' : ''}`, 'var(--warn)'));
      out.push(li(ins.reviewed ? `Staff checked <b>${ins.reviewed}</b> scans and corrected <b>${d.corrections}</b> (${pct(d.corrections, ins.reviewed)}).` : 'No scans checked by staff yet.'));
    }
    const v = ins.visits;
    out.push(li(v.n ? `<b>${v.n}</b> visits, <b>${v.avg_items.toFixed(1)}</b> items per visit on average; <b>${pct(v.claimed, v.n)}</b> collected their points. <span class="sub">Real visits only.</span>`
      : 'No real visits yet. Visits are counted from real scans only (sample data has none).', 'var(--brand)'));
    $('#insights').innerHTML = d.total || v.n ? out.join('') : '<li><span class="empty">No scans in this period yet.</span></li>';
  }
  $('#period').onclick = e => { const b = e.target.closest('button'); if (!b) return; days = +b.dataset.d; document.querySelectorAll('#period button').forEach(x => x.setAttribute('aria-pressed', x === b)); loadStats(); };
  $('#incSim').onchange = loadStats;
  $('#addDemo').onclick = async e => { e.target.disabled = true; try { const r = await api('/api/demo-data', { method: 'POST' }); toast(`Added ${r.added} sample scans`); await loadStats(); } finally { e.target.disabled = false; } };
  $('#rmDemo').onclick = async e => { e.target.disabled = true; try { const r = await api('/api/demo-data', { method: 'DELETE' }); toast(`Removed ${r.removed} sample scans`); await loadStats(); } finally { e.target.disabled = false; } };

  /* ---------- review & teach ---------- */
  async function loadRows() {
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
      const th = r.thumb ? `<img class="thumb" src="${esc(r.thumb)}" alt="">` : `<div class="thumb">${icon(cfg.items[item]?.icon || 'unknown')}</div>`;
      return `<div class="srow ${sel && sel.id === r.id ? 'sel' : ''}">
        ${th}
        <div><div class="t">${esc(what)}${chip(bin)}</div><div class="m">${esc(r.location)} · ${esc(time(r.ts))}${r.corrected_item ? ' · corrected' : r.reviewed ? ' · checked' : ''}${r.simulated ? ' · sample' : ''}</div></div>
        <div class="conf">${conf == null ? '<b>Visitor</b>' : `<b>${conf}% sure</b><div class="tr"><i style="width:${conf}%;background:${conf < cfg.review_below * 100 ? 'var(--warn)' : 'var(--org)'}"></i></div>`}</div>
        <button data-id="${r.id}">${r.reviewed ? 'Edit' : 'Fix'}</button></div>`;
    }).join('');
  }
  $('#rows').onclick = e => { const b = e.target.closest('button[data-id]'); if (!b) return; sel = rows.find(r => r.id === +b.dataset.id); pick = sel.corrected_item || (sel.item !== 'unknown' ? sel.item : null); renderRows(); renderTeach(); };
  $('#filters').onclick = e => { const b = e.target.closest('button'); if (!b) return; filter = b.dataset.f; sel = null; document.querySelectorAll('#filters button').forEach(x => x.setAttribute('aria-pressed', x === b)); loadRows(); };

  function renderTeach() {
    const el = $('#teach');
    if (!sel) {
      el.innerHTML = `<h2>Teach the model</h2><p class="sub">Pick a scan on the left. If the AI got it wrong, choose what it really is and press <b>Save and teach</b>. The app will recognise that object from then on.</p>`;
      return;
    }
    const conf = sel.confidence == null ? null : Math.round(sel.confidence * 100);
    const said = sel.item === 'unknown' ? 'The AI was not sure, so the visitor chose a bin.' : `The AI said <b>${esc(iname(sel.item))}</b> (${conf}% sure).`;
    const b = pick ? cfg.bins[binOf(pick)] : null;
    el.innerHTML = `<h2>Teach the model</h2>
      ${sel.thumb ? `<img class="photo" src="${esc(sel.thumb)}" alt="Photo from the scan">` : `<div class="photo">${sel.simulated ? 'No photo (sample data)' : 'No photo kept'}</div>`}
      <div class="sub" style="color:var(--ink)">${said} <span style="color:var(--mute)">What is it really?</span></div>
      <div class="choices">${Object.entries(cfg.items).filter(([k]) => k !== 'unknown').map(([k, it]) =>
        `<button data-k="${k}" aria-pressed="${pick === k}">${icon(it.icon)}<span>${esc(it.name.en)}</span></button>`).join('')}</div>
      ${b ? `<div class="goes" style="background:${b.tint};color:${b.tint_ink}"><span>Goes in</span><b>${esc(b.name.en)} bin</b></div>` : ''}
      <div class="actions">
        <button class="btn" id="saveTeach" ${pick && sel.learnable ? '' : 'disabled'}>Save and teach</button>
        <button class="btn ghost" id="saveOnly" ${pick ? '' : 'disabled'}>Save only</button>
      </div>
      ${sel.item !== 'unknown' && !sel.reviewed ? `<button class="btn ghost" id="looksRight">The AI was right</button>` : ''}
      <p class="sub">${sel.learnable ? 'Teaching stores this photo’s AI fingerprint so the app recognises the same object next time. The photo itself is kept with the example, so don’t teach photos that show a person.' : 'This scan has no photo data, so it can be corrected but not taught.'}</p>
      <p class="sub">Privacy: photos are kept only for scans that need review, and are deleted once reviewed or after ${cfg.photo_retention_days ?? 7} days.</p>`;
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

  /* ---------- bins & reports (mobile app) ---------- */
  const PROBLEMS = { full: 'Full', broken: 'Broken', missing: 'Missing', dirty: 'Dirty / smelly', wrong_type: 'Wrong bin type', other: 'Other' };
  const STATUS = { open: 'Open', in_progress: 'In progress', resolved: 'Resolved' };
  let repFilter = 'open', binsAll = [];
  const mapLink = (lat, lng) => lat == null ? '' : ` · <a href="https://www.google.com/maps/search/?api=1&query=${lat},${lng}" target="_blank" rel="noopener">map</a>`;
  async function loadField() { loadReports(); loadBins(); }
  async function loadReports() {
    try {
      const [rows, open] = await Promise.all([api('/api/reports?limit=200' + (repFilter ? '&status=' + repFilter : '')), api('/api/reports?status=open&limit=500')]);
      repBadge(open.length);
      $('#repRows').innerHTML = rows.length ? rows.map(r => `<div class="rrow">
        ${r.has_photo ? `<a href="/api/reports/${r.id}/photo" target="_blank"><img src="/api/reports/${r.id}/photo" alt="Photo of report ${r.id}" loading="lazy"></a>` : `<div class="noph">${icon(r.type in PROBLEMS ? r.type : 'other')}</div>`}
        <div><div class="t">#${r.id} · ${esc(PROBLEMS[r.type] || r.type)} · ${esc(r.bin_name || 'No bin / not on the map')}</div>
          <div class="m">${esc(r.ts.replace('T', ' ').slice(0, 16))}${r.accuracy_m != null ? ` · ±${r.accuracy_m} m` : ''}${mapLink(r.lat, r.lng)}</div>
          ${r.note ? `<div>${esc(r.note)}</div>` : ''}</div>
        <select data-id="${r.id}" aria-label="Status of report ${r.id}">${Object.entries(STATUS).map(([k, l]) => `<option value="${k}" ${k === r.status ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`).join('')
        : `<p class="empty" style="padding:14px">${repFilter === 'open' ? 'No open reports.' : 'No reports.'} Reports sent from the mobile app appear here.</p>`;
    } catch (e) { $('#repRows').innerHTML = `<p class="bad" style="padding:14px">${esc(e.message)}</p>`; }
  }
  function repBadge(n) { const b = $('#repBadge'); b.hidden = !n; b.textContent = n; }
  $('#repRows').onchange = async e => {
    const s = e.target.closest('select[data-id]'); if (!s) return;
    try { await api(`/api/reports/${s.dataset.id}/status`, { method: 'POST', body: { status: s.value } }); toast(`Report #${s.dataset.id}: ${STATUS[s.value]}`); loadReports(); loadBins(); }
    catch (err) { toast(err.message, true); }
  };
  $('#repFilters').onclick = e => { const b = e.target.closest('button'); if (!b) return; repFilter = b.dataset.s; document.querySelectorAll('#repFilters button').forEach(x => x.setAttribute('aria-pressed', x === b)); loadReports(); };
  async function loadBins() {
    try { binsAll = await api('/api/bins?all=1&limit=500'); } catch (e) { $('#binRows').innerHTML = `<p class="bad">${esc(e.message)}</p>`; return; }
    const active = binsAll.filter(b => b.active).length;
    $('#binCount').textContent = `· ${active} active${binsAll.length > active ? `, ${binsAll.length - active} hidden` : ''}`;
    $('#binRows').innerHTML = binsAll.length ? binsAll.map(b => `<div class="brow ${b.active ? '' : 'off'}">
      <div><b>${esc(b.name)}</b><div class="m">#${b.id} · ${b.source === 'osm' ? 'OpenStreetMap' : 'staff'}${b.open_issues.length ? ` · <span class="bad">${esc(b.open_issues.map(i => PROBLEMS[i] || i).join(', '))}</span>` : ''}${mapLink(b.lat, b.lng)}</div></div>
      <div class="tps">${Object.entries(cfg.bins).map(([k, x]) => `<button data-id="${b.id}" data-t="${k}" aria-pressed="${b.types.includes(k)}" style="background:${x.color};color:${x.ink}" title="Toggle ${esc(x.name.en)}">${esc(x.name.en)}</button>`).join('')}</div>
      <button class="btn ghost" data-act="${b.id}">${b.active ? 'Hide' : 'Show'}</button></div>`).join('')
      : '<p class="empty" style="padding:14px">No bins yet. Import them from OpenStreetMap or add them on the right.</p>';
  }
  $('#binRows').onclick = async e => {
    const tb = e.target.closest('button[data-t]'), ab = e.target.closest('button[data-act]');
    try {
      if (tb) {
        const b = binsAll.find(x => x.id === +tb.dataset.id), k = tb.dataset.t;
        const types = b.types.includes(k) ? b.types.filter(x => x !== k) : [...b.types, k];
        if (!types.length) return toast('A bin must take at least one type.', true);
        await api('/api/bins/' + b.id, { method: 'POST', body: { types } }); loadBins();
      }
      if (ab) { const b = binsAll.find(x => x.id === +ab.dataset.act); await api('/api/bins/' + b.id, { method: 'POST', body: { active: !b.active } }); loadBins(); }
    } catch (err) { toast(err.message, true); }
  };
  $('#bHere').onclick = () => {
    if (!navigator.geolocation) return toast('This browser has no location.', true);
    navigator.geolocation.getCurrentPosition(p => { $('#bLat').value = p.coords.latitude.toFixed(6); $('#bLng').value = p.coords.longitude.toFixed(6); },
      err => toast('Location not available: ' + err.message, true), { enableHighAccuracy: true, timeout: 10000 });
  };
  $('#binForm').onsubmit = async e => {
    e.preventDefault();
    const types = [...document.querySelectorAll('#bTypes input:checked')].map(x => x.value);
    try {
      const b = await api('/api/bins', { method: 'POST', body: { name: $('#bName').value, lat: $('#bLat').value, lng: $('#bLng').value, types } });
      $('#binMsg').textContent = `Added bin #${b.id}.`; $('#bName').value = ''; loadBins();
    } catch (err) { $('#binMsg').textContent = err.message; }
  };

  /* ---------- AI (taught examples) ---------- */
  async function loadStation() {
    const ex = await api('/api/examples?meta=1');
    $('#examples').innerHTML = ex.length ? ex.map(e => `<div class="ex">${e.thumb ? `<img src="${esc(e.thumb)}" alt="">` : '<img alt="">'}<div><span><b>${esc(iname(e.item))}</b><br><small style="color:var(--mute)">${esc(e.ts.slice(0, 16).replace('T', ' '))}</small></span><button data-id="${e.id}" aria-label="Remove example">${icon('trash')}</button></div></div>`).join('')
      : '<p class="empty">Nothing taught yet. Use Review &amp; teach to correct a scan.</p>';
  }
  $('#examples').onclick = async e => {
    const b = e.target.closest('button[data-id]'); if (!b) return;
    b.disabled = true;
    try { await api('/api/examples/' + b.dataset.id, { method: 'DELETE' }); toast('Example removed.'); loadStation(); } catch (err) { toast(err.message, true); b.disabled = false; }
  };

  /* ---------- rewards ---------- */
  async function loadRewards() {
    const url = `${cfg.lan_url}/wallet`;
    $('#walletQr').innerHTML = qrSvg(url, 'QR code for the visitor wallet'); $('#walletUrl').textContent = url;
    $('#shopSample').hidden = !cfg.shops_are_samples;
    $('#shops').innerHTML = cfg.shops.map(s => `<div class="shop"><b>${esc(s.name)}</b><b>${s.cost} pts</b><span>${esc(s.reward)}</span></div>`).join('');
    try {
      const d = await api('/api/stats?days=30&sim=0');
      $('#pointStats').innerHTML = `<div class="kv"><span>Issued (30 days, real scans)</span><b>${d.points_issued}</b></div><div class="kv"><span>Claimed by phones</span><b>${d.points_claimed}</b></div><div class="kv"><span>Rewards redeemed (all time)</span><b>${d.redemptions}</b></div>`;
    } catch { /* ignore */ }
  }

  (async () => {
    $('#logo').innerHTML = icon('logo', '', 2.2); $('#extIcon2').innerHTML = icon('external');
    try { cfg = await api('/api/config'); } catch { document.body.innerHTML = '<p style="padding:40px">Cannot reach the server. Start it with python3 app/server.py</p>'; return; }
    $('#bTypes').innerHTML = Object.entries(cfg.bins).map(([k, b]) => `<label><input type="checkbox" value="${k}" ${k === 'general' ? 'checked' : ''}> ${esc(b.name.en)}</label>`).join('');
    api('/api/reports?status=open&limit=500').then(r => repBadge(r.length)).catch(() => {});
    route();
  })();
}
