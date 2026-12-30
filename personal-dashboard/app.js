/* ===== Nimbra V6 — App: Router, Renders, CRUD, Charts ===== */
(function () {
  'use strict';
  const Store = window.Store;
  const S = Store.state;
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const AV_COLORS = ['#2563eb', '#059669', '#d97706', '#7c3aed', '#db2777', '#0891b2', '#65a30d', '#dc2626'];
  const avColor = name => AV_COLORS[[...String(name)].reduce((a, c) => a + c.charCodeAt(0), 0) % AV_COLORS.length];
  const crumbIcons = { overview: 'i-grid', funnels: 'i-funnel', campaigns: 'i-mega', results: 'i-doc', cohorts: 'i-layers', insights: 'i-sparkles', users: 'i-users', accounts: 'i-building', risk: 'i-heart', segments: 'i-filter', segnew: 'i-filter', segdetail: 'i-filter', reports: 'i-doc', repbuilder: 'i-doc', activity: 'i-pulse', integrations: 'i-cloud', automations: 'i-zap', autodetail: 'i-zap', teams: 'i-users', settings: 'i-gear', billing: 'i-card' };
  const ICON = id => '<svg><use href="#' + id + '"/></svg>';

  /* ---------- Toast ---------- */
  function toast(msg, type) {
    const t = document.createElement('div');
    t.className = 'toast' + (type === 'err' ? ' err' : '');
    t.innerHTML = ICON(type === 'err' ? 'i-x' : 'i-check') + '<span>' + esc(msg) + '</span>';
    $('#toasts').appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 260); }, 3400);
  }

  /* ---------- Count-up ---------- */
  function countUp(el, to, fmt) {
    if (!el) return;
    const from = 0, dur = 700, t0 = performance.now();
    (function step(t) {
      const p = Math.max(0, Math.min(1, (t - t0) / dur));
      const e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(from + (to - from) * e);
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  }

  /* ---------- Charts ---------- */
  let chartRafs = [];
  function prep(c) {
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth || 600, h = c.clientHeight || 200;
    c.width = w * dpr; c.height = h * dpr;
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }
  function drawLine(c, series, opts) {
    if (!c || !series || series.length < 2) return;
    chartRafs.forEach(cancelAnimationFrame); chartRafs = [];
    const { ctx, w, h } = prep(c);
    const color = (opts && opts.color) || '#34d399';
    const max = Math.max(...series, ...((opts && opts.second) || [])) * 1.06;
    const min = 0, pad = 10;
    const X = i => pad + i * (w - 2 * pad) / (series.length - 1);
    const Y = v => h - 16 - ((v - min) / (max - min)) * (h - 38);
    const t0 = performance.now();
    function frame(t) {
      const p = Math.max(0, Math.min(1, (t - t0) / 750));
      const e = 1 - Math.pow(1 - p, 3);
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,.06)'; ctx.lineWidth = 1; ctx.setLineDash([]);
      for (let g = 0; g <= 3; g++) { const y = 14 + g * (h - 34) / 3; ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(w - pad, y); ctx.stroke(); }
      const plot = (data, col, fillIt, dash) => {
        ctx.beginPath(); ctx.setLineDash(dash || []);
        const n = Math.max(2, Math.floor(data.length * e));
        for (let i = 0; i < n; i++) { const x = X(i), y = Y(data[i]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.strokeStyle = col; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke(); ctx.setLineDash([]);
        if (fillIt) {
          ctx.lineTo(X(n - 1), h - 12); ctx.lineTo(pad, h - 12); ctx.closePath();
          const gr = ctx.createLinearGradient(0, 0, 0, h);
          gr.addColorStop(0, col + '44'); gr.addColorStop(1, col + '00');
          ctx.fillStyle = gr; ctx.fill();
        }
      };
      if (opts && opts.second) plot(opts.second, 'rgba(148,163,184,.55)', false, [5, 5]);
      plot(series, color, true);
      const lx = X(series.length - 1), ly = Y(series[series.length - 1]);
      ctx.beginPath(); ctx.arc(lx, ly, 4.5, 0, 7); ctx.fillStyle = color; ctx.fill();
      ctx.beginPath(); ctx.arc(lx, ly, 9, 0, 7); ctx.strokeStyle = color + '66'; ctx.stroke();
      ctx.fillStyle = 'rgba(234,242,255,.85)'; ctx.font = '700 12px Vazirmatn, sans-serif'; ctx.textAlign = 'right';
      ctx.fillText(Store.fn(series[series.length - 1]), w - pad - 12, Math.max(14, ly - 10));
      if (p < 1) chartRafs.push(requestAnimationFrame(frame));
    }
    chartRafs.push(requestAnimationFrame(frame));
  }
  function drawGroupedBars(c, groups, opts) {
    if (!c || !groups.length) return;
    chartRafs.forEach(cancelAnimationFrame); chartRafs = [];
    const { ctx, w, h } = prep(c);
    const cols = (opts && opts.colors) || ['#34d399', 'rgba(148,163,184,.5)'];
    const max = Math.max(...groups.flatMap(g => [g.a, g.b || 0])) * 1.12 || 1;
    const base = h - 30, top = 14;
    const slot = (w - 24) / groups.length;
    const bw = Math.min(26, slot * 0.3);
    const t0 = performance.now();
    function frame(t) {
      const p = Math.max(0, Math.max(0, Math.min(1, (t - t0) / 750))); const e = 1 - Math.pow(1 - p, 3);
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.beginPath(); ctx.moveTo(8, base); ctx.lineTo(w - 8, base); ctx.stroke();
      groups.forEach((g, i) => {
        const cx = 12 + slot * i + slot / 2;
        [[g.a, cols[0], -bw - 3], [g.b, cols[1], 3]].forEach(([v, col, off]) => {
          if (v == null) return;
          const bh = (v / max) * (base - top) * e;
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.roundRect(cx + off, base - bh, bw, bh, [5, 5, 0, 0]); ctx.fill();
        });
        ctx.fillStyle = 'rgba(142,163,192,.95)'; ctx.font = '11px Vazirmatn, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(g.label, cx, h - 9);
        if (g.a != null) { ctx.fillStyle = 'rgba(234,242,255,.9)'; ctx.font = '700 11px Vazirmatn, sans-serif'; ctx.fillText(Store.fn(g.a), cx - bw / 2 - 3, base - (g.a / max) * (base - top) * e - 6); }
      });
      if (p < 1) chartRafs.push(requestAnimationFrame(frame));
    }
    chartRafs.push(requestAnimationFrame(frame));
  }
  function drawBars(c, items, color) {
    drawGroupedBars(c, items.map(i => ({ label: i.label, a: i.value })), { colors: [color || '#34d399', 'transparent'] });
  }

  /* ---------- Slide Pill (مشخصات موشن دموی اصلی) ---------- */
  let pillRaf = null, pillAnim = null;
  const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
  const easeInOutCubic = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  function slidePill(key, instant) {
    const pill = $('#navPill'), nav = $('#mainNav');
    const item = nav.querySelector('.nav-item[data-route="' + key + '"]');
    $$('.nav-item').forEach(a => a.classList.toggle('active', a === item));
    if (!pill || !item) return;
    if (pill.offsetParent === null || !pill.offsetParent) return; // موبایل: pill مخفی
    const toTop = item.offsetTop, toBot = item.offsetTop + item.offsetHeight;
    const curTop = parseFloat(pill.style.top) || toTop;
    const curH = parseFloat(pill.style.height) || item.offsetHeight;
    const curBot = curTop + curH;
    if (instant) { pill.style.top = toTop + 'px'; pill.style.height = item.offsetHeight + 'px'; return; }
    if (pillAnim) cancelAnimationFrame(pillAnim);
    const down = toTop >= curTop;
    const t0 = performance.now();
    function frame(t) {
      const el = t - t0;
      const lead = easeOutCubic(Math.min(1, el / 360));
      const trail = easeInOutCubic(Math.min(1, el / 550));
      let top, bot;
      if (down) { bot = curBot + (toBot - curBot) * lead; top = curTop + (toTop - curTop) * trail; }
      else { top = curTop + (toTop - curTop) * lead; bot = curBot + (toBot - curBot) * trail; }
      pill.style.top = top + 'px'; pill.style.height = Math.max(0, bot - top) + 'px';
      if (el < 560) pillAnim = requestAnimationFrame(frame);
      else { pill.style.top = toTop + 'px'; pill.style.height = item.offsetHeight + 'px'; pillAnim = null; }
    }
    pillAnim = requestAnimationFrame(frame);
  }

  /* ---------- Helpers نمایشی ---------- */
  function healthCell(c) {
    const h = c.health;
    const col = h < 50 ? '#f87171' : h < 75 ? '#fbbf24' : '#34d399';
    return '<span class="health" style="color:' + col + '"><span class="health-dot" style="background:' + col + '"></span>' + Store.fn(h) + '<span class="health-bar"><span style="width:' + h + '%;background:' + col + '"></span></span></span>';
  }
  function statusChip(st) {
    const m = Store.STATUS[st] || { label: st, cls: '' };
    return '<span class="chip ' + m.cls + '">' + m.label + '</span>';
  }
  function planChip(p) {
    return '<span class="chip"><span class="swatch" style="background:' + Store.planColor(p) + '"></span>' + esc(Store.planLabel(p)) + '</span>';
  }
  function avatar(name, size) {
    const init = (String(name || '؟').trim().split(' ').map(w => w[0]).slice(0, 2).join(''));
    return '<span class="av" style="background:' + avColor(name) + (size ? ';width:' + size + 'px;height:' + size + 'px' : '') + '">' + esc(init) + '</span>';
  }
  function evIcon(type) {
    const map = { pay: ['i-check', 'green'], trial: ['i-play', 'blue'], up: ['i-arrow', 'green'], risk: ['i-heart', 'red'], auto: ['i-zap', 'amber'], note: ['i-doc', ''], clinic: ['i-building', 'blue'], campaign: ['i-mega', 'amber'], segment: ['i-filter', 'blue'], report: ['i-doc', ''], settings: ['i-gear', ''], team: ['i-users', 'blue'], integration: ['i-cloud', 'green'], user: ['i-user', 'blue'] };
    const m = map[type] || ['i-pulse', ''];
    return '<span class="act-ic ' + m[1] + '">' + ICON(m[0]) + '</span>';
  }
  function ago(ts) {
    const d = Math.round((Date.now() - ts) / 864e5);
    return d <= 0 ? Store.relDay(0) : Store.relDay(d);
  }
  function download(name, content, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: type || 'text/plain;charset=utf-8' }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function csv(rows) {
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    return '\ufeff' + rows.map(r => r.map(q).join(',')).join('\n');
  }
  function updateBadges() {
    const ins = S.insights.filter(i => !S.dismissedInsights.includes(i.id)).length;
    const bd = $('#bdInsights'); if (bd) { bd.textContent = Store.fn(ins); bd.style.display = ins ? '' : 'none'; }
    const risk = Store.atRisk().length;
    const br = $('#bdRisk'); if (br) br.textContent = Store.fn(risk);
    const dot = $('#bellBadge'); if (dot) dot.classList.toggle('on', !S.bellRead);
  }

  /* ================= صفحات ================= */
  let ovRange = '12m';
  function renderOverview() {
    const st = S.settings;
    const hour = new Date().getHours();
    const greet = hour < 12 ? 'صبح بخیر' : hour < 18 ? 'عصر بخیر' : 'شب بخیر';
    $('#ovGreeting').textContent = greet + '، ' + (st.user || '');
    const risk = Store.atRisk();
    const total = Store.totalMRR();
    const paying = Store.payingClinics();
    $('#ovSub').textContent = Store.faDate(Date.now()) + ' · MRR این ماه ' + Store.pct(S.metrics.heroDeltaPct) + ' رشد کرده و ' + Store.fn(risk.length) + ' کلینیک نیاز به توجه دارند';
    countUp($('#heroMrr'), total, v => Store.money(v));
    $('#heroDelta').textContent = '↑ ' + Store.pct(S.metrics.heroDeltaPct);
    $('#heroArr').textContent = 'ARR ' + Store.money(total * 12) + ' · ' + Store.fn(paying.length) + ' کلینیک پرداخت‌کننده';
    const mv = S.movement;
    $('#heroLegendNew').textContent = Store.money(mv.newM[11]);
    $('#heroLegendChurn').textContent = Store.money(mv.chuM[11]);
    drawHeroChart(total);
    // KPIها
    countUp($('#kpiPaying'), paying.length, v => Store.fn(v));
    $('#kpiPayingDelta').textContent = '↑ ' + Store.pct(S.metrics.payingDeltaPct) + ' نسبت به ماه قبل';
    $('#kpiNrr').textContent = Store.pct(S.metrics.nrr);
    $('#kpiNrrNote').textContent = 'گسترش از ریزش جلوتر است';
    const tf = S.funnels.find(f => f.id === 'trial');
    const overall = tf.steps[tf.steps.length - 1].value / tf.steps[0].value * 100;
    $('#kpiFunnel').textContent = Store.pct(overall, overall < 10 ? 2 : 1);
    const trialsOpen = S.clinics.filter(c => c.status === 'trial').length;
    $('#kpiTrials').textContent = '↑ ' + Store.pct(6) + ' · ' + Store.fn(trialsOpen) + ' آزمایش باز';
    countUp($('#kpiRisk'), risk.length, v => Store.fn(v));
    const riskSum = risk.reduce((s, c) => s + c.mrr, 0);
    $('#kpiRiskNote').textContent = Store.money(riskSum) + ' MRR در معرض خطر';
    // پلن‌ها
    const plans = Store.planTotals();
    $('#planMonth').textContent = 'MRR ماه جاری: ' + Store.money(total);
    const planDelta = { Solo: -0.6, Practice: 3.2, Group: 2.6, Enterprise: 3.4 };
    $('#planBars').innerHTML = plans.map(p => {
      const share = total ? p.mrr / total * 100 : 0;
      const d = planDelta[p.key];
      return '<div class="plan-row"><div class="plan-row-top"><span><span class="swatch" style="background:' + p.color + '"></span> <b>' + esc(p.label) + '</b> <span class="muted">· ' + Store.fn(p.count) + ' کلینیک</span></span><span><b>' + Store.money(p.mrr) + '</b> <span class="muted">' + Store.pct(share) + '</span> <span class="' + (d >= 0 ? 'up-txt' : 'down-txt') + '">' + (d >= 0 ? '↑' : '↓') + ' ' + Store.pct(Math.abs(d)) + '</span></span></div><div class="plan-bar"><span data-w="' + share + '" style="background:' + p.color + '"></span></div></div>';
    }).join('');
    requestAnimationFrame(() => $$('#planBars .plan-bar span').forEach(s => s.style.width = s.dataset.w + '%'));
    $('#moveNew').textContent = '+' + Store.money(mv.newM[11]);
    $('#moveExp').textContent = '+' + Store.money(mv.expM[11]);
    $('#moveCon').textContent = Store.money(mv.conM[11]);
    $('#moveChu').textContent = Store.money(mv.chuM[11]);
    // هدف
    renderGoal(total);
    // در معرض خطر (مینی)
    $('#riskMiniMeta').textContent = Store.fn(risk.length) + ' کلینیک پرداخت‌کننده زیر ۵۰ سلامت · ' + Store.money(riskSum);
    const top5 = [...risk].sort((a, b) => a.health - b.health).slice(0, 5);
    $('#riskBody').innerHTML = top5.map(c => '<tr class="clickable" data-clinic="' + c.id + '"><td><span class="name-cell">' + avatar(c.name) + '<span>' + esc(c.name) + '</span></span></td><td>' + esc(Store.planLabel(c.plan)) + '</td><td>' + healthCell(c) + '</td><td>' + Store.relDay(c.lastActiveDays) + '</td><td><b>' + Store.money(c.mrr) + '</b></td></tr>').join('') || '<tr><td colspan="5" class="muted">کلینیکی در معرض خطر نیست</td></tr>';
    // فعالیت زنده
    $('#ovActMeta').textContent = Store.fn(S.events.filter(e => Date.now() - e.ts < 864e5).length) + ' رویداد امروز';
    $('#ovActivityList').innerHTML = S.events.slice(0, 6).map(e => '<li>' + evIcon(e.type) + '<div><p>' + esc(e.text) + '</p><small>' + ago(e.ts) + '</small></div></li>').join('');
    // کانال‌ها
    drawGroupedBars($('#ovTrialChart'), S.trialChannels.map(c => ({ label: c.label, a: c.curr, b: c.prev })), { colors: ['#34d399', 'rgba(148,163,184,.45)'] });
    $('#chanLegend').innerHTML = '<span class="legend-item"><span class="swatch" style="background:#34d399"></span>ماه جاری</span><span class="legend-item"><span class="swatch" style="background:rgba(148,163,184,.6)"></span>ماه قبل</span>';
  }
  function drawHeroChart(total) {
    const c = $('#heroChart'); if (!c) return;
    const base = 48785;
    const factor = total > 0 ? total / base : 1;
    let series;
    if (ovRange === '12m') series = S.heroSeries.slice(-12).map(v => Math.round(v * factor));
    else {
      series = []; let v = total * 0.93;
      for (let i = 0; i < 30; i++) { series.push(Math.round(v)); v += (total - v) * 0.12 + (Math.sin(i * 1.7) * total * 0.004); }
      series[29] = total;
    }
    drawLine(c, series, { color: '#34d399', second: series.map(v => Math.round(v * 0.965)) });
  }
  function renderGoal(total) {
    const goal = +S.settings.goal || 60000;
    const p = goal ? total / goal * 100 : 0;
    const circ = 2 * Math.PI * 52;
    const fg = $('#goalRingFg');
    if (fg) { fg.style.strokeDasharray = circ; fg.style.strokeDashoffset = circ * (1 - Math.min(100, p) / 100); }
    const pctEl = $('#goalPct'); if (pctEl) countUp(pctEl, Math.min(999, p), v => Store.pct(v, p < 10 ? 1 : 0));
    if ($('#goalNow')) $('#goalNow').textContent = Store.money(total);
    if ($('#goalLeft')) $('#goalLeft').textContent = Store.money(Math.max(0, goal - total));
    if ($('#goalRate')) $('#goalRate').textContent = Store.pct(S.settings.growthRate) + ' در ماه';
    if ($('#goalWhen')) {
      if (total >= goal) $('#goalWhen').textContent = 'هدف محقق شده است';
      else {
        const r = (+S.settings.growthRate || 2.5) / 100;
        const months = Math.ceil(Math.log(goal / Math.max(1, total)) / Math.log(1 + r));
        const d = new Date(); d.setMonth(d.getMonth() + months);
        $('#goalWhen').textContent = 'تا ' + Store.faMonth(d.getTime());
      }
    }
    const mp = $('#goalMiniPct'), mb = $('#goalMiniBar'), mt = $('#goalMiniText');
    if (mp) mp.textContent = Store.pct(p, 0);
    if (mb) mb.style.width = Math.min(100, p) + '%';
    if (mt) mt.textContent = Store.money(total) + ' از ' + Store.money(goal);
  }

  /* ----- قیف‌ها ----- */
  let selFunnel = 'trial', selStep = -1;
  function renderFunnels() {
    const tf = S.funnels.find(f => f.id === 'trial');
    const tOverall = tf.steps[tf.steps.length - 1].value / tf.steps[0].value * 100;
    $('#fnHeadMeta').textContent = Store.fn(S.funnels.length) + ' قیف · بازدید تا پرداخت ' + Store.pct(tOverall, 2) + ' در ۳۰ روز گذشته';
    $('#funnelList').innerHTML = S.funnels.map(f => {
      const ov = f.steps[f.steps.length - 1].value / f.steps[0].value * 100;
      return '<button class="fn-item' + (f.id === selFunnel ? ' on' : '') + '" data-funnel="' + f.id + '"><span><b>' + esc(f.title) + '</b></span><small>' + esc(f.sub) + '</small><small>تبدیل کلی: ' + Store.pct(ov, ov < 10 ? 2 : 1) + '</small></button>';
    }).join('');
    $$('#funnelList .fn-item').forEach(b => b.addEventListener('click', () => { selFunnel = b.dataset.funnel; selStep = -1; renderFunnels(); }));
    const f = S.funnels.find(x => x.id === selFunnel) || S.funnels[0];
    const first = f.steps[0].value;
    const overall = f.steps[f.steps.length - 1].value / first * 100;
    $('#fnTitle').textContent = f.title;
    $('#fnSub').textContent = f.sub;
    $('#fnOverall').textContent = 'تبدیل کلی ' + Store.pct(overall, overall < 10 ? 2 : 1);
    let biggestIdx = 1, biggestDrop = -1;
    f.steps.forEach((s, i) => { if (i > 0) { const d = f.steps[i - 1].value - s.value; if (d > biggestDrop) { biggestDrop = d; biggestIdx = i; } } });
    if (selStep < 0) selStep = biggestIdx;
    const grads = ['#60a5fa', '#38bdf8', '#2dd4bf', '#34d399', '#a3e635', '#fbbf24'];
    $('#fnSteps').innerHTML = f.steps.map((s, i) => {
      const share = s.value / first * 100;
      const conv = i === 0 ? 100 : s.value / f.steps[i - 1].value * 100;
      const drop = i === 0 ? 0 : f.steps[i - 1].value - s.value;
      return '<div class="fn-step' + (i === selStep ? ' on' : '') + '" data-step="' + i + '">' +
        '<div class="fn-step-bar"><span class="fn-step-label">' + (i + 1) + '. ' + esc(s.label) + (i === biggestIdx ? ' <span class="chip amber">بزرگ‌ترین نشت</span>' : '') + '</span>' +
        '<div class="fn-step-track"><div class="fn-step-fill" data-w="' + share + '" style="background:linear-gradient(90deg,' + grads[i % grads.length] + ',' + grads[(i + 1) % grads.length] + ')"></div></div>' +
        '<span class="fn-step-nums">' + Store.fn(s.value) + ' · ' + Store.pct(i === 0 ? 100 : conv) + (i > 0 ? '<br>' + Store.fn(drop) + ' نفر ریزش' : '') + '</span></div></div>';
    }).join('');
    requestAnimationFrame(() => $$('#fnSteps .fn-step-fill').forEach(el => el.style.width = el.dataset.w + '%'));
    $$('#fnSteps .fn-step').forEach(el => el.addEventListener('click', () => { selStep = +el.dataset.step; renderFunnels(); }));
    if (selStep === 0) {
      $('#fnLeak').innerHTML = '<strong>نقطه شروع قیف:</strong> «' + esc(f.steps[0].label) + '» با ' + Store.fn(first) + ' رکورد شروع می‌شود. روی قدم بعدی کلیک کن تا نشت را ببینی.';
    } else {
      const cur = f.steps[selStep], prev = f.steps[selStep - 1];
      const drop = prev.value - cur.value;
      const conv = cur.value / prev.value;
      const gain = Math.max(0, Math.round(prev.value * (conv + 0.05) - cur.value));
      $('#fnLeak').innerHTML = '<strong>نشت اصلی: ' + esc(prev.label) + ' ← ' + esc(cur.label) + '</strong><br>' + Store.fn(drop) + ' مورد بعد از «' + esc(prev.label) + '» خارج شدند (تبدیل ' + Store.pct(conv * 100) + '). اگر تبدیل این قدم ۵ واحد درصد بهتر شود، حدود <strong>+' + Store.fn(gain) + '</strong> مورد بیشتر به انتهای قیف می‌رسد.';
    }
    const chans = [...f.channels].sort((a, b) => (b.finished / b.started) - (a.finished / a.started));
    const maxConv = Math.max(...chans.map(c => c.finished / c.started * 100));
    $('#fnChanBody').innerHTML = chans.map(c => {
      const cv = c.finished / c.started * 100;
      return '<tr><td><b>' + esc(c.label) + '</b></td><td>' + Store.fn(c.started) + '</td><td>' + Store.fn(c.finished) + '</td><td><b>' + Store.pct(cv, 2) + '</b></td><td><div class="plan-bar" style="width:110px"><span data-w="' + (cv / maxConv * 100) + '" style="background:#34d399"></span></div></td></tr>';
    }).join('');
    requestAnimationFrame(() => $$('#fnChanBody .plan-bar span').forEach(s => s.style.width = s.dataset.w + '%'));
  }

  /* ----- کمپین‌ها ----- */
  const STAGES = [
    { key: 'draft', label: 'پیش‌نویس', next: ['scheduled', 'زمان‌بندی کن'] },
    { key: 'scheduled', label: 'زمان‌بندی‌شده', next: ['live', 'فعال کن'] },
    { key: 'live', label: 'فعال', next: ['done', 'پایان بده'] },
    { key: 'done', label: 'انجام‌شده', next: null },
  ];
  function renderCampaigns() {
    const live = S.campaigns.filter(c => c.stage === 'live').length;
    const attributed = S.campResults.reduce((s, r) => s + r.revenue, 0);
    $('#campHeadMeta').textContent = Store.fn(live) + ' کمپین فعال · ' + Store.money(attributed) + ' درآمد منتسب این فصل';
    $('#campBoard').innerHTML = STAGES.map(st => {
      const items = S.campaigns.filter(c => c.stage === st.key);
      const cards = items.map(c => {
        const rev = c.revenue > 0 ? '<span class="camp-rev">' + Store.money(c.revenue) + '</span>' : '<span class="muted small">' + Store.fn(c.sent) + ' ارسال</span>';
        const adv = st.next ? '<button class="mini-btn" data-advance="' + c.id + '">' + ICON('i-arrow') + esc(st.next[1]) + '</button>' : '';
        return '<div class="camp-card"><h4>' + esc(c.title) + '</h4><p>' + esc(c.channel) + ' · هدف: ' + esc(c.goal) + '</p><div class="camp-foot">' + rev + '<span class="camp-actions">' + adv + '<button class="mini-btn" data-delcamp="' + c.id + '" aria-label="حذف">' + ICON('i-trash') + '</button></span></div></div>';
      }).join('');
      return '<div class="board-col"><div class="board-col-head">' + esc(st.label) + '<span class="count">' + Store.fn(items.length) + '</span></div>' + (cards || '<div class="board-empty">کمپینی اینجا نیست</div>') + '</div>';
    }).join('');
    $$('#campBoard [data-advance]').forEach(b => b.addEventListener('click', () => {
      const c = S.campaigns.find(x => x.id === b.dataset.advance);
      const st = STAGES.find(s => s.key === c.stage);
      if (!st || !st.next) return;
      c.stage = st.next[0];
      if (c.stage === 'live' && !c.sent) c.sent = 800 + Math.floor(Math.random() * 3200);
      if (c.stage === 'done' && !c.revenue) c.revenue = Math.floor(Math.random() * 2400);
      c.updatedDays = 0;
      Store.logEvent('campaign', 'کمپین «' + c.title + '» به مرحله «' + (STAGES.find(s => s.key === c.stage) || {}).label + '» منتقل شد');
      Store.save(); renderCampaigns();
      toast('کمپین به مرحله بعد رفت');
    }));
    $$('#campBoard [data-delcamp]').forEach(b => b.addEventListener('click', () => {
      const c = S.campaigns.find(x => x.id === b.dataset.delcamp);
      confirmModal('حذف کمپین', 'کمپین «' + c.title + '» حذف شود؟ این کار قابل بازگشت نیست.', 'حذف کن', () => {
        S.campaigns = S.campaigns.filter(x => x.id !== c.id);
        Store.logEvent('campaign', 'کمپین «' + c.title + '» حذف شد');
        Store.save(); renderCampaigns(); toast('کمپین حذف شد');
      });
    }));
  }
  let selResult = null;
  function renderResults() {
    const rows = S.campResults;
    if (!rows.length) { $('#resBody').innerHTML = '<tr><td colspan="7" class="muted">داده‌ای نیست</td></tr>'; return; }
    if (!selResult || !rows.find(r => r.id === selResult)) selResult = rows[0].id;
    const cur = rows.find(r => r.id === selResult);
    const tSent = rows.reduce((s, r) => s + r.sent, 0);
    const tOpen = rows.reduce((s, r) => s + r.opened, 0);
    const tClick = rows.reduce((s, r) => s + r.clicked, 0);
    const tConv = rows.reduce((s, r) => s + r.converted, 0);
    const tRev = rows.reduce((s, r) => s + r.revenue, 0);
    $('#resTitle').textContent = 'همه کمپین‌های این فصل';
    $('#resStats').innerHTML =
      '<div class="res-stat"><strong>' + Store.money(tRev) + '</strong><span>درآمد منتسب</span></div>' +
      '<div class="res-stat"><strong>' + Store.fn(tSent) + '</strong><span>ارسال</span></div>' +
      '<div class="res-stat"><strong>' + Store.pct(tOpen / tSent * 100) + '</strong><span>نرخ باز شدن</span></div>' +
      '<div class="res-stat"><strong>' + Store.pct(tClick / tSent * 100) + '</strong><span>نرخ کلیک</span></div>' +
      '<div class="res-stat"><strong>' + Store.fn(tConv) + '</strong><span>تبدیل‌شده</span></div>';
    const maxV = cur.funnel[0].value || 1;
    $('#resFunnel').innerHTML = '<h4 class="sec-title" style="margin-top:4px">' + esc(cur.title) + '</h4><div class="res-funnel">' + cur.funnel.map((s, i) => {
      const share = s.value / maxV * 100;
      const pctOfSent = s.value / maxV * 100;
      const label = i === 0 ? Store.fn(s.value) : Store.fn(s.value) + ' (' + Store.pct(pctOfSent) + ')';
      return '<div class="res-step"><span class="lbl">' + esc(s.label) + '</span><div class="res-track"><div class="res-fill" data-w="' + share + '" style="background:linear-gradient(90deg,#38bdf8,#34d399)"></div></div><span class="val">' + label + '</span></div>';
    }).join('') + '</div>';
    requestAnimationFrame(() => $$('#resFunnel .res-fill').forEach(el => el.style.width = el.dataset.w + '%'));
    drawBars($('#resChart'), rows.map(r => ({ label: r.title.length > 16 ? r.title.slice(0, 16) + '…' : r.title, value: r.revenue })), '#34d399');
    $('#resBody').innerHTML = rows.map(r =>
      '<tr class="clickable' + (r.id === selResult ? ' sel-row' : '') + '" data-res="' + r.id + '"><td><b>' + esc(r.title) + '</b></td><td>' + esc(r.channel) + '</td><td>' + Store.fn(r.sent) + '</td><td>' + Store.pct(r.opened / r.sent * 100) + '</td><td>' + Store.pct(r.clicked / r.sent * 100) + '</td><td>' + Store.fn(r.converted) + '</td><td><b>' + Store.money(r.revenue) + '</b></td></tr>'
    ).join('');
    $$('#resBody tr[data-res]').forEach(tr => tr.addEventListener('click', () => { selResult = tr.dataset.res; renderResults(); }));
  }

  /* ----- کوهورت‌ها ----- */
  let selCohort = null;
  function weightedAvg(rows, monthIdx) {
    let sw = 0, sv = 0;
    rows.forEach(r => { if (r.values[monthIdx] != null) { sw += r.clinics; sv += r.values[monthIdx] * r.clinics; } });
    return sw ? sv / sw : 0;
  }
  function renderCohorts() {
    const { rows, avgCurve } = S.cohorts;
    const totalClinics = rows.reduce((s, r) => s + r.clinics, 0);
    $('#cohHeadMeta').textContent = Store.fn(totalClinics) + ' کلینیک در ' + Store.fn(rows.length) + ' کوهورت ماهانه · سهمی که هنوز پرداخت می‌کنند';
    const m1 = weightedAvg(rows, 0), m6 = weightedAvg(rows, 5), m12 = weightedAvg(rows, 11);
    countUp($('#cohM1'), m1, v => Store.pct(v));
    countUp($('#cohM6'), m6, v => Store.pct(v));
    countUp($('#cohM12'), m12, v => Store.pct(v));
    const lastRow = rows[rows.length - 1];
    $('#cohM12Note').textContent = 'کوهورت ' + Store.faMonth(Date.parse(lastRow.dateISO));
    let strong = rows[0];
    rows.forEach(r => { if (r.values[2] != null && (strong.values[2] == null || r.values[2] > strong.values[2])) strong = r; });
    $('#cohStrong').textContent = Store.faMonth(Date.parse(strong.dateISO));
    $('#cohStrongNote').textContent = Store.pct(strong.values[2]) + ' در ماه سوم';
    if (!selCohort || !rows.find(r => r.id === selCohort)) selCohort = rows[3] ? rows[3].id : rows[0].id;
    let html = '<table class="cohort-tbl"><thead><tr><th>کوهورت</th><th>کلینیک</th>';
    for (let m = 1; m <= 12; m++) html += '<th>M' + Store.fn(m) + '</th>';
    html += '</tr></thead><tbody>';
    rows.forEach(r => {
      html += '<tr><td class="rowname" data-coh="' + r.id + '">' + Store.faMonth(Date.parse(r.dateISO)) + '</td><td class="n">' + Store.fn(r.clinics) + '</td>';
      for (let m = 0; m < 12; m++) {
        const v = r.values[m];
        if (v == null) html += '<td class="empty">·</td>';
        else {
          const a = Math.max(0.05, Math.min(0.55, (v - 65) / 70));
          html += '<td style="background:rgba(52,211,153,' + a.toFixed(2) + ')" data-coh="' + r.id + '">' + Store.pct(v, 0) + '</td>';
        }
      }
      html += '</tr>';
    });
    html += '<tr><td class="rowname">میانگین وزنی</td><td class="n">—</td>';
    for (let m = 0; m < 12; m++) {
      const v = weightedAvg(rows, m);
      html += '<td style="background:rgba(96,165,250,.16);font-weight:800">' + Store.pct(v, 0) + '</td>';
    }
    html += '</tr></tbody></table>';
    $('#cohMatrix').innerHTML = html;
    $$('#cohMatrix [data-coh]').forEach(el => el.addEventListener('click', () => { selCohort = el.dataset.coh; renderCohorts(); }));
    const sel = rows.find(r => r.id === selCohort);
    const obs = sel.values.length;
    const latest = sel.values[obs - 1];
    const avgAt = weightedAvg(rows, obs - 1);
    const gap = latest - avgAt;
    const avgRow = [];
    for (let m = 0; m < obs; m++) avgRow.push(weightedAvg(rows, m));
    drawLine($('#cohChart'), sel.values, { color: '#34d399', second: avgRow });
    $('#cohRead').innerHTML = '<div class="card-head"><h3>خوانش ' + Store.faMonth(Date.parse(sel.dateISO)) + '</h3></div>' +
      '<p class="muted small">' + Store.fn(sel.clinics) + ' کلینیک ثبت‌نام کردند</p>' +
      '<div class="read-grid">' +
      '<div><span>ماه‌های مشاهده‌شده</span><b>' + Store.fn(obs) + '</b></div>' +
      '<div><span>آخرین مقدار</span><b>' + Store.pct(latest, 0) + '</b></div>' +
      '<div><span>میانگین در این ماه</span><b>' + Store.pct(avgAt, 0) + '</b></div>' +
      '<div><span>شکاف</span><b style="color:' + (gap >= 0 ? 'var(--green-t)' : 'var(--red)') + '">' + (gap >= 0 ? '+' : '−') + Store.pct(Math.abs(gap), 0).replace('٪', '') + ' واحد درصد</b></div>' +
      '</div>' +
      '<p class="muted small" style="margin-top:12px">' + (gap >= -2 ? 'این کوهورت تقریباً هم‌سطح میانگین حرکت می‌کند؛ شکاف بزرگی دیده نمی‌شود.' : 'این کوهورت پایین‌تر از میانگین افت کرده و ارزش پیگیری دارد.') + '</p>';
  }

  /* ----- بینش‌ها ----- */
  function renderInsights() {
    const visible = S.insights.filter(i => !S.dismissedInsights.includes(i.id));
    $('#insHeadMeta').textContent = 'بررسی‌های قانون‌محور روی داده‌های زنده · ' + Store.fn(visible.length) + ' بینش جدید';
    $('#insRestoreBtn').hidden = !S.dismissedInsights.length;
    const chipCls = { risk: 'red', up: 'green', warn: 'amber' };
    $('#insList').innerHTML = visible.map(i =>
      '<div class="card ins-card"><div class="ins-top"><span class="chip ' + chipCls[i.kind] + '">' + esc(i.tag) + '</span><SPAN class="muted small">' + esc(i.metric) + '</span></div><h3>' + esc(i.title) + '</h3><p>' + esc(i.body) + '</p><div class="ins-foot"><a class="ins-link" href="' + esc(i.link) + '">' + esc(i.linkLabel) + ' ' + ICON('i-arrow') + '</a><button class="mini-btn" data-dismiss="' + i.id + '">بستن</button></div></div>'
    ).join('') || '<div class="card"><p class="muted" style="margin:0">همه بینش‌ها خوانده شده‌اند.</p></div>';
    $$('#insList [data-dismiss]').forEach(b => b.addEventListener('click', () => {
      S.dismissedInsights.push(b.dataset.dismiss);
      Store.save(); updateBadges(); renderInsights();
      toast('بینش بسته شد (از تنظیمات قابل بازگردانی است)');
    }));
  }

  /* ----- کاربران ----- */
  let usersShown = 25, usersQ = '';
  function filteredUsers() {
    const clinicName = id => { const c = S.clinics.find(x => x.id === id); return c ? c.name : ''; };
    return S.users.filter(u => !usersQ || u.name.includes(usersQ) || clinicName(u.clinicId).includes(usersQ))
      .map(u => ({ ...u, clinicName: clinicName(u.clinicId) || u.clinicName }));
  }
  function renderUsers() {
    const list = filteredUsers();
    const active = S.users.filter(u => u.status === 'فعال').length;
    const avgSessions = S.users.length ? (S.users.reduce((s, u) => s + u.sessions, 0) / S.users.length) : 0;
    $('#usersMeta').textContent = Store.fn(S.users.length) + ' نفر در ' + Store.fn(S.clinics.length) + ' کلینیک · ' + Store.fn(active) + ' نفر این ماه وارد شده‌اند · میانگین ' + Store.pct(avgSessions * 100 / 100, 0).replace('٪', '') + ' جلسه به‌ازای هر کاربر فعال';
    $('#usersCount').textContent = Store.fn(Math.min(usersShown, list.length)) + ' از ' + Store.fn(list.length) + ' نفر';
    const chipCls = u => u.status === 'فعال' ? 'green' : u.status === 'دعوت‌شده' ? 'blue' : 'red';
    $('#usersBody').innerHTML = list.slice(0, usersShown).map(u =>
      '<tr><td><span class="name-cell">' + avatar(u.name) + '<span>' + esc(u.name) + '</span></span></td><td>' + esc(u.clinicName) + '</td><td>' + esc(u.role) + '</td><td><span class="chip ' + chipCls(u) + '">' + esc(u.status) + '</span></td><td>' + Store.relDay(u.lastLoginDays) + '</td><td>' + Store.fn(u.sessions) + '</td></tr>'
    ).join('') || '<tr><td colspan="6" class="muted">کاربری پیدا نشد</td></tr>';
    $('#usersMore').style.display = list.length > usersShown ? '' : 'none';
  }

  /* ----- کلینیک‌ها ----- */
  let accQ = '', accPlan = '', accStatus = '', accShown = 25, accRiskMode = false;
  function filteredClinics() {
    let list = S.clinics;
    if (accRiskMode) list = list.filter(c => Store.isPayingLike(c) && c.health < 50);
    if (accQ) list = list.filter(c => (c.name + ' ' + c.owner + ' ' + c.city).includes(accQ));
    if (accPlan) list = list.filter(c => c.plan === accPlan);
    if (accStatus) list = list.filter(c => c.status === accStatus);
    return [...list].sort((a, b) => (b.mrr || 0) - (a.mrr || 0));
  }
  function renderAccounts() {
    const risk = Store.atRisk();
    if (accRiskMode) {
      $('#accTitle').textContent = 'کلینیک‌های در معرض خطر';
      $('#accMeta').textContent = Store.fn(risk.length) + ' کلینیک پرداخت‌کننده · ' + Store.money(risk.reduce((s, c) => s + c.mrr, 0)) + ' MRR در معرض خطر';
    } else {
      $('#accTitle').textContent = 'همه کلینیک‌ها';
      $('#accMeta').textContent = Store.fn(Store.payingClinics().length) + ' پرداخت‌کننده · ' + Store.money(Store.totalMRR()) + ' MRR · ' + Store.fn(risk.length) + ' در معرض خطر';
    }
    renderAccountRows();
  }
  function renderAccountRows() {
    const list = filteredClinics();
    $('#accCount').textContent = Store.fn(Math.min(accShown, list.length)) + ' از ' + Store.fn(list.length) + ' کلینیک';
    $('#accMore').style.display = list.length > accShown ? '' : 'none';
    $('#accBody').innerHTML = list.slice(0, accShown).map(c =>
      '<tr class="clickable" data-clinic="' + c.id + '"><td><span class="name-cell">' + avatar(c.name) + '<span>' + esc(c.name) + '<span class="sub-cell">' + esc(c.city || '') + '</span></span></span></td>' +
      '<td>' + planChip(c.plan) + '</td><td>' + Store.fn(c.seats) + '</td><td>' + healthCell(c) + '</td><td>' + Store.fn(c.usage) + '٪</td><td>' + esc(c.owner || '—') + '</td><td>' + statusChip(c.status) + '</td><td><b>' + Store.money(c.mrr) + '</b></td>' +
      '<td><button class="row-btn" data-edit="' + c.id + '" aria-label="ویرایش">' + ICON('i-pencil') + '</button></td></tr>'
    ).join('') || '<tr><td colspan="9" class="muted">کلینیکی با این فیلترها پیدا نشد</td></tr>';
    $$('#accBody tr[data-clinic]').forEach(tr => tr.addEventListener('click', () => openDrawer(tr.dataset.clinic)));
    $$('#accBody [data-edit]').forEach(b => b.addEventListener('click', ev => { ev.stopPropagation(); openDrawer(b.dataset.edit); }));
  }

  /* ----- سگمنت‌ها ----- */
  function renderSegments() {
    $('#segHeadMeta').textContent = Store.fn(S.segments.length) + ' گروه ذخیره‌شده · اندازه‌ها با تغییر کلینیک‌ها به‌روز می‌شوند';
    $('#segList').innerHTML = S.segments.map(sg => {
      const m = Store.matchSeg(sg);
      const sum = m.reduce((x, c) => x + (+c.mrr || 0), 0);
      return '<div class="card seg-card" data-seg="' + sg.id + '"><h3>' + esc(sg.name) + '</h3><p>' + esc(sg.desc || '') + '</p><div class="seg-stats"><div><strong>' + Store.fn(m.length) + '</strong><span>کلینیک</span></div><div><strong>' + Store.money(sum) + '</strong><span>MRR</span></div><div><strong>' + Store.fn((sg.rules || []).length) + '</strong><span>قاعده</span></div></div></div>';
    }).join('') || '<div class="card"><p class="muted" style="margin:0">هنوز سگمنتی نیست. از دکمه «سگمنت جدید» شروع کن.</p></div>';
    $$('#segList [data-seg]').forEach(el => el.addEventListener('click', () => { location.hash = '#/segments/' + el.dataset.seg; }));
  }
  const RULE_FIELDS = [
    { key: 'plan', label: 'پلن', type: 'enum', options: () => Store.PLANS.map(p => ({ v: p.key, t: p.label })) },
    { key: 'status', label: 'وضعیت', type: 'enum', options: () => Object.entries(Store.STATUS).map(([k, v]) => ({ v: k, t: v.label })) },
    { key: 'health', label: 'سلامت', type: 'number' },
    { key: 'mrr', label: 'MRR', type: 'number' },
    { key: 'seats', label: 'صندلی', type: 'number' },
    { key: 'usage', label: 'استفاده (٪)', type: 'number' },
    { key: 'city', label: 'شهر', type: 'text' },
    { key: 'lastActiveDays', label: 'آخرین فعالیت (روز پیش)', type: 'number' },
  ];
  const RULE_OPS = {
    enum: [{ v: 'is', t: 'است' }],
    number: [{ v: 'gte', t: 'حداقل' }, { v: 'lte', t: 'حداکثر' }, { v: 'gt', t: 'بیشتر از' }, { v: 'lt', t: 'کمتر از' }, { v: 'is', t: 'دقیقاً' }],
    text: [{ v: 'is', t: 'است' }, { v: 'contains', t: 'شامل' }],
  };
  let builderRules = [{ field: 'plan', op: 'is', value: 'Practice' }, { field: 'health', op: 'gte', value: 60 }];
  function renderRuleRows() {
    $('#segRules').innerHTML = builderRules.map((r, i) => {
      const f = RULE_FIELDS.find(x => x.key === r.field) || RULE_FIELDS[0];
      const ops = RULE_OPS[f.type];
      const valCtrl = f.type === 'enum'
        ? '<select class="sel" data-rf="value" data-i="' + i + '">' + f.options().map(o => '<option value="' + o.v + '"' + (String(r.value) === o.v ? ' selected' : '') + '>' + esc(o.t) + '</option>').join('') + '</select>'
        : '<input type="' + (f.type === 'number' ? 'number' : 'text') + '" data-rf="value" data-i="' + i + '" value="' + esc(r.value) + '">';
      return '<div class="rule-row">' +
        '<select class="sel" data-rf="field" data-i="' + i + '">' + RULE_FIELDS.map(x => '<option value="' + x.key + '"' + (x.key === r.field ? ' selected' : '') + '>' + x.label + '</option>').join('') + '</select>' +
        '<select class="sel rule-op" data-rf="op" data-i="' + i + '">' + ops.map(o => '<option value="' + o.v + '"' + (o.v === r.op ? ' selected' : '') + '>' + o.t + '</option>').join('') + '</select>' +
        valCtrl +
        '<button class="rule-del" data-rdel="' + i + '" aria-label="حذف قاعده">' + ICON('i-x') + '</button></div>';
    }).join('');
    $$('#segRules [data-rf]').forEach(el => el.addEventListener('change', () => {
      const i = +el.dataset.i, k = el.dataset.rf;
      builderRules[i][k] = el.value;
      if (k === 'field') {
        const f = RULE_FIELDS.find(x => x.key === el.value);
        if (f.type === 'enum') builderRules[i].value = f.options()[0].v;
        builderRules[i].op = RULE_OPS[f.type][0].v;
        renderRuleRows(); return;
      }
      updateSegPreview();
    }));
    $$('#segRules [data-rdel]').forEach(b => b.addEventListener('click', () => {
      if (builderRules.length <= 1) { toast('حداقل یک قاعده لازم است', 'err'); return; }
      builderRules.splice(+b.dataset.rdel, 1);
      renderRuleRows();
    }));
  }
  function updateSegPreview() {
    const m = S.clinics.filter(c => builderRules.every(r => Store.matchRule(c, r)));
    countUp($('#segCount'), m.length, v => Store.fn(v));
    $('#segMrr').textContent = Store.money(m.reduce((s, c) => s + (+c.mrr || 0), 0)) + ' MRR';
    $('#segSummary').innerHTML = Store.segRulesText(builderRules).map(t => '<div class="rule-line"><span class="dot2"></span><span>' + esc(t) + '</span></div>').join('') || '<p class="muted small">قاعده‌ای تعریف نشده</p>';
  }
  function renderSegNew() { renderRuleRows(); updateSegPreview(); }
  function renderSegDetail(id) {
    const sg = S.segments.find(x => x.id === id);
    if (!sg) { location.hash = '#/segments'; return; }
    $('#segdTitle').textContent = sg.name;
    $('#segdDesc').textContent = sg.desc || '';
    $('#segdRules').innerHTML = Store.segRulesText(sg.rules).map(t => '<div class="rule-line"><span class="dot2"></span><span>' + esc(t) + '</span></div>').join('');
    const m = Store.matchSeg(sg);
    const series = (sg.series && sg.series.length === 12) ? [...sg.series] : Array.from({ length: 12 }, () => m.length);
    series[11] = m.length;
    drawLine($('#segdChart'), series, { color: '#60a5fa' });
    const top = [...m].sort((a, b) => b.mrr - a.mrr).slice(0, 25);
    $('#segdBody').innerHTML = top.map(c => '<tr class="clickable" data-clinic="' + c.id + '"><td><span class="name-cell">' + avatar(c.name) + '<span>' + esc(c.name) + '</span></span></td><td>' + esc(Store.planLabel(c.plan)) + '</td><td>' + healthCell(c) + '</td><td><b>' + Store.money(c.mrr) + '</b></td></tr>').join('') || '<tr><td colspan="4" class="muted">کلینیکی مطابق نیست</td></tr>';
    $$('#segdBody tr[data-clinic]').forEach(tr => tr.addEventListener('click', () => openDrawer(tr.dataset.clinic)));
  }

  /* ----- گزارش‌ها ----- */
  const METRICS = { mrr: 'درآمد تکرارشونده (MRR)', clinics: 'تعداد کلینیک‌ها', trials: 'آزمایش‌های جدید', risk: 'کلینیک‌های در معرض خطر' };
  const GROUPS = { plan: 'پلن', channel: 'کانال', status: 'وضعیت' };
  const SCHED = { manual: 'دستی', weekly: 'هفتگی (دوشنبه)', monthly: 'ماهانه (روز اول)' };
  function reportBreakdown(metric, group) {
    if (group === 'plan') {
      const totals = Store.planTotals();
      if (metric === 'mrr') return totals.map(p => ({ label: p.label, value: p.mrr }));
      if (metric === 'clinics') return totals.map(p => ({ label: p.label, value: p.count }));
      if (metric === 'risk') return totals.map(p => ({ label: p.label, value: Store.atRisk().filter(c => c.plan === p.key).length }));
      const w = { Solo: 0.18, Practice: 0.42, Group: 0.24, Enterprise: 0.16 };
      return totals.map(p => ({ label: p.label, value: Math.round(849 * w[p.key]) }));
    }
    if (group === 'channel') {
      if (metric === 'trials' || metric === 'clinics') return S.trialChannels.map(c => ({ label: c.label, value: c.curr }));
      const total = metric === 'mrr' ? Store.totalMRR() : Store.atRisk().reduce((s, c) => s + c.mrr, 0);
      const w = [0.30, 0.22, 0.20, 0.16, 0.12];
      return S.trialChannels.map((c, i) => ({ label: c.label, value: Math.round(total * w[i]) }));
    }
    // وضعیت
    const counts = {};
    S.clinics.forEach(c => { counts[c.status] = counts[c.status] || { n: 0, m: 0 }; counts[c.status].n++; if (Store.isPayingLike(c)) counts[c.status].m += +c.mrr || 0; });
    return Object.entries(Store.STATUS).map(([k, v]) => ({
      label: v.label,
      value: metric === 'mrr' ? (counts[k] ? counts[k].m : 0) : metric === 'risk' ? (k === 'paying' || k === 'pastdue' ? Store.atRisk().length : 0) : (counts[k] ? counts[k].n : 0),
    }));
  }
  function renderReports() {
    const scheduled = S.reports.filter(r => r.sched !== 'manual').length;
    $('#repHeadMeta').textContent = Store.fn(S.reports.length) + ' گزارش ذخیره‌شده · ' + Store.fn(scheduled) + ' با زمان‌بندی ارسال';
    $('#repBody').innerHTML = S.reports.map(r =>
      '<tr class="clickable" data-rep="' + r.id + '"><td><b>' + esc(r.name) + '</b></td><td>' + METRICS[r.metric] + '</td><td>' + GROUPS[r.group] + '</td><td>' + SCHED[r.sched] + '</td><td>' + Store.relDay(r.lastRunDays) + '</td>' +
      '<td><span class="camp-actions"><button class="mini-btn" data-runrep="' + r.id + '">' + ICON('i-play') + 'اجرا</button><button class="mini-btn" data-delrep="' + r.id + '">' + ICON('i-trash') + '</button></span></td></tr>'
    ).join('') || '<tr><td colspan="6" class="muted">گزارشی نیست</td></tr>';
    $$('#repBody tr[data-rep]').forEach(tr => tr.addEventListener('click', ev => {
      if (ev.target.closest('button')) return;
      location.hash = '#/reports/builder/' + tr.dataset.rep;
    }));
    $$('#repBody [data-runrep]').forEach(b => b.addEventListener('click', () => {
      const r = S.reports.find(x => x.id === b.dataset.runrep);
      r.lastRunDays = 0; Store.save(); renderReports(); toast('گزارش «' + r.name + '» اجرا شد');
    }));
    $$('#repBody [data-delrep]').forEach(b => b.addEventListener('click', () => {
      const r = S.reports.find(x => x.id === b.dataset.delrep);
      confirmModal('حذف گزارش', 'گزارش «' + r.name + '» حذف شود؟', 'حذف کن', () => {
        S.reports = S.reports.filter(x => x.id !== r.id);
        Store.save(); renderReports(); toast('گزارش حذف شد');
      });
    }));
  }
  let editingReport = null;
  function renderRepBuilder(id) {
    editingReport = id ? (S.reports.find(r => r.id === id) || null) : null;
    $('#repName').value = editingReport ? editingReport.name : '';
    $('#repMetric').value = editingReport ? editingReport.metric : 'mrr';
    $('#repGroup').value = editingReport ? editingReport.group : 'plan';
    $('#repSched').value = editingReport ? editingReport.sched : 'monthly';
    $('#repDeleteBtn').hidden = !editingReport;
    const totalScheduled = S.reports.filter(r => r.sched !== 'manual').length;
    $('#repBuilderMeta').textContent = Store.fn(S.reports.length) + ' گزارش ذخیره‌شده · ' + Store.fn(totalScheduled) + ' با زمان‌بندی ارسال';
    updateRepPreview();
  }
  function updateRepPreview() {
    const metric = $('#repMetric').value, group = $('#repGroup').value;
    const rows = reportBreakdown(metric, group);
    const total = rows.reduce((s, r) => s + r.value, 0);
    const name = $('#repName').value.trim();
    $('#repPreviewTitle').textContent = name || (METRICS[metric] + ' بر اساس ' + GROUPS[group]);
    countUp($('#repPreviewVal'), total, v => metric === 'mrr' ? Store.money(v) : Store.fn(v));
    drawBars($('#repChart'), rows, '#60a5fa');
    $('#repBreakdown').innerHTML = rows.map(r => '<div class="rule-line"><span class="dot2"></span><span style="flex:1">' + esc(r.label) + '</span><b>' + (metric === 'mrr' ? Store.money(r.value) : Store.fn(r.value)) + '</b></div>').join('');
  }

  /* ----- فعالیت‌ها ----- */
  const ACT_FILTERS = [
    { key: 'all', label: 'همه' }, { key: 'pay', label: 'پرداخت‌ها' }, { key: 'trial', label: 'آزمایش‌ها' },
    { key: 'up', label: 'ارتقاها' }, { key: 'risk', label: 'خطرها' }, { key: 'auto', label: 'اتوماسیون' }, { key: 'other', label: 'سایر اقدامات من' },
  ];
  let actFilter = 'all', actShown = 40;
  function renderActivity() {
    $('#actHeadMeta').textContent = 'رویدادهای اخیر فضای کاری · ' + Store.fn(S.events.filter(e => Date.now() - e.ts < 864e5).length) + ' رویداد امروز';
    $('#actFilters').innerHTML = ACT_FILTERS.map(f => '<button data-af="' + f.key + '" class="' + (actFilter === f.key ? 'on' : '') + '">' + f.label + '</button>').join('');
    $$('#actFilters [data-af]').forEach(b => b.addEventListener('click', () => { actFilter = b.dataset.af; actShown = 40; renderActivity(); }));
    const list = S.events.filter(e => actFilter === 'all' ? true : actFilter === 'other' ? !['pay', 'trial', 'up', 'risk', 'auto', 'note'].includes(e.type) : e.type === actFilter);
    $('#actCount').textContent = Store.fn(Math.min(actShown, list.length)) + ' از ' + Store.fn(list.length) + ' رویداد';
    $('#actList').innerHTML = list.slice(0, actShown).map(e => '<li>' + evIcon(e.type) + '<div><p>' + esc(e.text) + '</p><small>' + ago(e.ts) + ' · ' + new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(new Date(e.ts)) + '</small></div></li>').join('') || '<li class="muted">رویدادی نیست</li>';
    $('#actMore').style.display = list.length > actShown ? '' : 'none';
  }

  /* ----- یکپارچه‌سازی‌ها ----- */
  function syncText(it) {
    if (!it.connected) return 'متصل نیست';
    const m = it.lastSyncMin;
    if (m < 60) return Store.fn(m) + ' دقیقه پیش همگام شد';
    if (m < 1440) return Store.fn(Math.round(m / 60)) + ' ساعت پیش همگام شد';
    return Store.relDay(Math.round(m / 1440)) + ' همگام شد';
  }
  function renderIntegrations() {
    const conn = S.integrations.filter(i => i.connected);
    const avail = S.integrations.filter(i => !i.connected);
    const need = conn.filter(i => i.status !== 'سالم').length;
    $('#intHeadMeta').textContent = Store.fn(conn.length) + ' ابزار متصل · ' + (need ? Store.fn(need) + ' ابزار نیاز به توجه دارد' : 'همه سالم‌اند');
    const card = it => '<div class="card seg-card"><h3>' + esc(it.name) + '</h3><p>' + esc(it.fa) + '<br><span class="muted small">' + esc(it.records) + ' رکورد در حال جریان · ' + syncText(it) + '</span></p><div class="seg-stats"><div style="flex:1">' + (it.connected ? '<span class="chip ' + (it.status === 'سالم' ? 'green' : 'amber') + '">' + esc(it.status) + '</span>' : '<span class="chip">قطع</span>') + '</div><button class="' + (it.connected ? 'ghost-btn' : 'primary-btn') + '" data-int="' + it.id + '" style="height:34px">' + (it.connected ? 'قطع اتصال' : 'اتصال') + '</button></div></div>';
    $('#intConn').innerHTML = conn.map(card).join('') || '<div class="card"><p class="muted" style="margin:0">ابزار متصلی نیست</p></div>';
    $('#intAvail').innerHTML = avail.map(card).join('') || '<div class="card"><p class="muted" style="margin:0">همه ابزارهای در دسترس متصل شده‌اند</p></div>';
    $$('#page-integrations [data-int]').forEach(b => b.addEventListener('click', () => {
      const it = S.integrations.find(x => x.id === b.dataset.int);
      it.connected = !it.connected;
      if (it.connected) { it.status = 'سالم'; it.lastSyncMin = 1; it.records = it.records === '—' ? Store.fn(120 + Math.floor(Math.random() * 800)) + 'K' : it.records; }
      Store.logEvent('integration', 'یکپارچه‌سازی «' + it.name + '» ' + (it.connected ? 'متصل شد' : 'قطع شد'));
      Store.save(); renderIntegrations();
      toast(it.connected ? '«' + it.name + '» متصل شد' : '«' + it.name + '» قطع شد');
    }));
  }

  /* ----- اتوماسیون‌ها ----- */
  function hoursText(h) {
    if (h < 1) return 'همین الان';
    if (h < 24) return Store.fn(Math.round(h)) + ' ساعت پیش';
    return Store.relDay(Math.round(h / 24));
  }
  function renderAutomations() {
    const running = S.automations.filter(a => a.running).length;
    const runs = S.automations.reduce((s, a) => s + a.runs, 0);
    $('#autoHeadMeta').textContent = Store.fn(running) + ' از ' + Store.fn(S.automations.length) + ' ورک‌فلو در حال اجرا · مجموعاً ' + Store.fn(runs) + ' اجرا';
    $('#autoBody').innerHTML = S.automations.map(a =>
      '<tr class="clickable" data-auto="' + a.id + '"><td><b>' + esc(a.name) + '</b><span class="sub-cell">' + esc(a.desc) + '</span></td><td>' + Store.fn(a.runs) + '</td><td>' + Store.pct(a.goalPct, 0) + '</td><td>' + hoursText(a.lastRunH) + '</td><td><span class="chip ' + (a.running ? 'green' : 'red') + '">' + (a.running ? 'فعال' : 'متوقف') + '</span></td>' +
      '<td><button class="mini-btn" data-autotoggle="' + a.id + '">' + ICON(a.running ? 'i-pause' : 'i-play') + (a.running ? 'توقف' : 'اجرا') + '</button></td></tr>'
    ).join('');
    $$('#autoBody tr[data-auto]').forEach(tr => tr.addEventListener('click', ev => { if (!ev.target.closest('button')) location.hash = '#/automations/' + tr.dataset.auto; }));
    $$('#autoBody [data-autotoggle]').forEach(b => b.addEventListener('click', () => toggleAutomation(b.dataset.autotoggle)));
  }
  function toggleAutomation(id) {
    const a = S.automations.find(x => x.id === id);
    a.running = !a.running;
    if (a.running) { a.runs++; a.lastRunH = 0; }
    Store.logEvent('auto', 'اتوماسیون «' + a.name + '» ' + (a.running ? 'فعال شد' : 'متوقف شد'));
    Store.save();
    const route = currentRoute();
    if (route.page === 'autodetail') renderAutoDetail(id); else renderAutomations();
    toast('اتوماسیون «' + a.name + '» ' + (a.running ? 'فعال شد' : 'متوقف شد'));
  }
  function renderAutoDetail(id) {
    const a = S.automations.find(x => x.id === id);
    if (!a) { location.hash = '#/automations'; return; }
    $('#autoTitle').textContent = a.name;
    $('#autoMeta').textContent = Store.fn(a.runs) + ' اجرا · ' + Store.pct(a.goalPct, 0) + ' به هدف رسیدند · آخرین اجرا ' + hoursText(a.lastRunH);
    const btn = $('#autoToggleBtn');
    btn.innerHTML = ICON(a.running ? 'i-pause' : 'i-play') + (a.running ? 'توقف اتوماسیون' : 'فعال‌کردن اتوماسیون');
    btn.onclick = () => toggleAutomation(a.id);
    $('#autoFlow').innerHTML = (a.flow || []).map(s =>
      '<div class="flow-step"><span class="flow-ic">' + ICON(s.icon) + '</span><div><h4>' + esc(s.title) + '</h4><p>' + esc(s.desc) + '</p></div></div>'
    ).join('');
  }

  /* ----- تیم‌ها ----- */
  function renderTeams() {
    const active = S.team.filter(m => m.status === 'فعال').length;
    $('#teamHeadMeta').textContent = Store.fn(S.team.length) + ' نفر · ' + Store.fn(active) + ' فعال';
    const teams = [...new Set(S.team.map(m => m.team))];
    $('#teamGroups').innerHTML = teams.map(t => {
      const members = S.team.filter(m => m.team === t);
      const chipCls = s => s === 'فعال' ? 'green' : s === 'دعوت‌شده' ? 'blue' : 'amber';
      return '<div class="card"><div class="card-head"><h3>' + esc(t) + '</h3><span class="muted small">' + Store.fn(members.length) + ' نفر</span></div><div class="table-wrap"><table class="tbl"><thead><tr><th>فرد</th><th>نقش</th><th>دسترسی</th><th>آخرین فعالیت</th><th>وضعیت</th><th></th></tr></thead><tbody>' +
        members.map(m => '<tr><td><span class="name-cell">' + avatar(m.name) + '<span>' + esc(m.name) + '</span></span></td><td>' + esc(m.role) + '</td><td><span class="chip blue">' + esc(m.access) + '</span></td><td>' + Store.relDay(m.lastActiveDays) + '</td><td><span class="chip ' + chipCls(m.status) + '">' + esc(m.status) + '</span></td><td><button class="row-btn" data-delmember="' + m.id + '" aria-label="حذف عضو">' + ICON('i-trash') + '</button></td></tr>').join('') +
        '</tbody></table></div></div>';
    }).join('');
    $$('#teamGroups [data-delmember]').forEach(b => b.addEventListener('click', () => {
      const m = S.team.find(x => x.id === b.dataset.delmember);
      confirmModal('حذف عضو', '«' + m.name + '» از تیم حذف شود؟', 'حذف کن', () => {
        S.team = S.team.filter(x => x.id !== m.id);
        Store.logEvent('team', 'عضویت «' + m.name + '» حذف شد');
        Store.save(); renderTeams(); toast('عضو حذف شد');
      });
    }));
  }

  /* ----- تنظیمات و صورتحساب ----- */
  const BILL_PLANS = {
    growth: { name: 'رشد', price: 149, limit: 5, features: ['۱M رویداد رهگیری‌شده', '۵ صندلی', 'همگام‌سازی زنده', 'بینش‌های پایه'] },
    scale: { name: 'مقیاس', price: 344, limit: 10, features: ['۴M رویداد رهگیری‌شده', '۱۰ صندلی', 'همگام‌سازی زنده + انبار داده', 'بینش‌های قانون‌محور'] },
    enterprise: { name: 'سازمانی', price: 990, limit: 50, features: ['۲۰M رویداد رهگیری‌شده', '۵۰ صندلی', 'SSO و ممیزی پیشرفته', 'پشتیبانی اختصاصی'] },
  };
  function renderBilling() {
    const bp = BILL_PLANS[S.billing.plan] || BILL_PLANS.scale;
    const seatsUsed = Math.max(S.team.filter(m => m.status !== 'دعوت‌شده').length, 1);
    const seatsLimit = bp.limit;
    const over = 288;
    $('#billHeadMeta').textContent = 'پلن ' + bp.name + ' · تمدید اول ماه بعد · ' + Store.money(bp.price + over) + ' سررسید';
    $('#billPlanName').textContent = bp.name;
    $('#billPlanPrice').textContent = '— ' + Store.money(bp.price) + '/ماه';
    $('#billFeatures').innerHTML = bp.features.map(f => '<li>' + ICON('i-check') + esc(f) + '</li>').join('');
    $('#planSelect').value = S.billing.plan;
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1);
    $('#billNext').innerHTML =
      '<div class="row"><span>فاکتور بعدی · ' + Store.faMonth(d.getTime()) + ' (روز ۱)</span><b>' + Store.money(bp.price + over) + '</b></div>' +
      '<div class="row muted"><span>پلن</span><span>' + Store.money(bp.price) + '</span></div>' +
      '<div class="row muted"><span>' + Store.fn(seatsLimit) + ' صندلی × ۳۹</span><span>' + Store.money(seatsLimit * 39) + '</span></div>' +
      '<div class="row muted"><span>رویداد مازاد بر پلن</span><span>' + Store.money(over) + '</span></div>';
    const usage = [
      { label: 'رویدادهای رهگیری‌شده', val: '۳٫۵M', limit: '۴٫۰M', pctv: 87, note: '۱۶٪ بالاتر از سقف — حدود ' + Store.money(over) + ' با نرخ ۰٫۴۶۵ به‌ازای هر هزار', over: true },
      { label: 'فراخوانی API', val: '۱۴۰k', limit: '۵۰۰k', pctv: 28, note: '۲۸٪ از سهمیه ماهانه', over: false },
      { label: 'صندلی‌ها', val: Store.fn(seatsUsed), limit: Store.fn(seatsLimit), pctv: seatsUsed / seatsLimit * 100, note: seatsUsed >= seatsLimit ? 'ظرفیت تکمیل است — پلن را ارتقا بده' : 'جای خالی برای دعوت عضو جدید هست', over: seatsUsed >= seatsLimit },
    ];
    $('#billUsage').innerHTML = usage.map(u =>
      '<div class="usage-row"><div class="top"><span>' + esc(u.label) + '</span><span><b>' + u.val + '</b> / ' + u.limit + '</span></div><div class="usage-bar"><span class="' + (u.over ? 'over' : '') + '" data-w="' + Math.min(100, u.pctv) + '"></span></div><div class="muted small" style="margin-top:5px">' + esc(u.note) + '</div></div>'
    ).join('');
    requestAnimationFrame(() => $$('#billUsage .usage-bar span').forEach(s => s.style.width = s.dataset.w + '%'));
    $('#billHolder').textContent = S.settings.legal;
  }

  /* ================= دراور کلینیک ================= */
  let editingClinic = null;
  function clinicReason(c) {
    if (c.status === 'cancelled') return 'اشتراک این کلینیک لغو شده است.';
    if (c.status === 'pastdue') return 'یک پرداخت ناموفق وجود دارد و هنوز پرداخت نشده است.';
    if (c.status === 'trial') return 'این کلینیک در دوره آزمایش است.';
    if (c.health < 50) return c.lastActiveDays > 7 ? Store.fn(c.lastActiveDays) + ' روز است کسی وارد نشده است.' : 'استفاده در ۱۰ هفته اخیر پایین آمده است.';
    return 'وضعیت سلامت این کلینیک خوب است.';
  }
  function openDrawer(id) {
    editingClinic = id ? (S.clinics.find(c => c.id === id) || null) : null;
    const c = editingClinic;
    $('#drawerTitle').textContent = c ? 'ویرایش کلینیک' : 'کلینیک جدید';
    $('#dName').value = c ? c.name : '';
    $('#dPlan').value = c ? c.plan : 'Practice';
    $('#dStatus').value = c ? c.status : 'paying';
    $('#dOwner').value = c ? (c.owner || '') : '';
    $('#dSeats').value = c ? c.seats : 5;
    $('#dMrr').value = c ? (c.mrr || 0) : 150;
    $('#dHealth').value = c ? c.health : 75;
    $('#dHealthVal').textContent = Store.fn(c ? c.health : 75);
    $('#dCity').value = c ? (c.city || '') : '';
    $('#dDelete').style.display = c ? '' : 'none';
    updateDrawerHealth(c ? { ...c, health: +$('#dHealth').value } : null);
    const wrap = $('#drawerWrap');
    wrap.hidden = false;
    requestAnimationFrame(() => wrap.classList.add('open'));
    setTimeout(() => $('#dName').focus(), 120);
  }
  function updateDrawerHealth(preview) {
    const box = $('#dHealthBox');
    if (!preview) { box.innerHTML = '<span class="muted small">کلینیک جدید — سلامت اولیه ۷۵ در نظر گرفته می‌شود و با فعالیت واقعی به‌روز خواهد شد.</span>'; return; }
    const h = preview.health;
    const col = h < 50 ? 'var(--red)' : h < 75 ? 'var(--amber)' : 'var(--green-t)';
    box.innerHTML = '<span class="big" style="color:' + col + '">' + Store.fn(h) + '</span><div><b>امتیاز سلامت</b><div class="muted small">' + esc(clinicReason(preview)) + '</div></div>';
  }
  function closeDrawer() {
    const wrap = $('#drawerWrap');
    wrap.classList.remove('open');
    setTimeout(() => { wrap.hidden = true; }, 380);
  }

  /* ================= مودال ================= */
  function openModal(title, bodyHTML) {
    $('#modalTitle').textContent = title;
    $('#modalBody').innerHTML = bodyHTML;
    const wrap = $('#modalWrap');
    wrap.hidden = false;
    requestAnimationFrame(() => wrap.classList.add('open'));
  }
  function closeModal() {
    const wrap = $('#modalWrap');
    wrap.classList.remove('open');
    setTimeout(() => { wrap.hidden = true; }, 280);
  }
  function confirmModal(title, text, btnLabel, onYes) {
    openModal(title, '<p class="confirm-text">' + esc(text) + '</p><div class="modal-actions"><button class="danger-btn" id="cfYes">' + esc(btnLabel) + '</button><button class="ghost-btn" id="cfNo">انصراف</button></div>');
    $('#cfYes').addEventListener('click', () => { closeModal(); onYes(); });
    $('#cfNo').addEventListener('click', closeModal);
  }
  function openCampaignModal() {
    openModal('کمپین جدید',
      '<form id="campForm">' +
      '<label class="fld"><span>عنوان کمپین</span><input id="cpTitle" type="text" required placeholder="مثلاً: کمپین یادآوری زمستانی"></label>' +
      '<label class="fld"><span>کانال</span><select id="cpChannel" class="sel full"><option>ایمیل</option><option>پیامک</option><option>پوش</option><option>درون‌برنامه‌ای</option><option>تماس مستقیم</option></select></label>' +
      '<label class="fld"><span>مرحله شروع</span><select id="cpStage" class="sel full">' + STAGES.map(s => '<option value="' + s.key + '">' + s.label + '</option>').join('') + '</select></label>' +
      '<label class="fld"><span>هدف کمپین</span><input id="cpGoal" type="text" placeholder="این کمپین چه چیزی را باید محقق کند؟"></label>' +
      '<div class="modal-actions"><button type="submit" class="primary-btn">' + ICON('i-check') + ' ساخت کمپین</button><button type="button" class="ghost-btn" id="cpCancel">انصراف</button></div></form>');
    $('#cpCancel').addEventListener('click', closeModal);
    $('#campForm').addEventListener('submit', e => {
      e.preventDefault();
      const title = $('#cpTitle').value.trim();
      if (!title) { toast('عنوان کمپین را وارد کن', 'err'); return; }
      const stage = $('#cpStage').value;
      S.campaigns.push({ id: Store.uid('cp'), title, channel: $('#cpChannel').value, stage, goal: $('#cpGoal').value.trim() || 'بدون هدف مشخص', sent: 0, revenue: 0, updatedDays: 0 });
      Store.logEvent('campaign', 'کمپین «' + title + '» ساخته شد');
      Store.save(); closeModal();
      if (currentRoute().page !== 'campaigns') location.hash = '#/campaigns';
      renderCampaigns(); updateBadges();
      toast('کمپین «' + title + '» ساخته شد');
    });
  }
  function openMemberModal() {
    const teams = [...new Set(S.team.map(m => m.team))];
    openModal('افزودن عضو تیم',
      '<form id="memForm">' +
      '<label class="fld"><span>نام و نام خانوادگی</span><input id="mmName" type="text" required placeholder="مثلاً: سارا محمدی"></label>' +
      '<label class="fld"><span>نقش</span><input id="mmRole" type="text" placeholder="مثلاً: طراح محصول"></label>' +
      '<label class="fld"><span>تیم</span><select id="mmTeam" class="sel full">' + teams.map(t => '<option>' + esc(t) + '</option>').join('') + '<option>تیم جدید</option></select></label>' +
      '<label class="fld"><span>سطح دسترسی</span><select id="mmAccess" class="sel full"><option>ویرایشگر</option><option>مشاهده‌گر</option><option>ادمین</option></select></label>' +
      '<div class="modal-actions"><button type="submit" class="primary-btn">' + ICON('i-check') + ' افزودن عضو</button><button type="button" class="ghost-btn" id="mmCancel">انصراف</button></div></form>');
    $('#mmCancel').addEventListener('click', closeModal);
    $('#memForm').addEventListener('submit', e => {
      e.preventDefault();
      const name = $('#mmName').value.trim();
      if (!name) { toast('نام عضو را وارد کن', 'err'); return; }
      S.team.push({ id: Store.uid('m'), name, role: $('#mmRole').value.trim() || 'عضو تیم', team: $('#mmTeam').value, access: $('#mmAccess').value, lastActiveDays: 0, status: 'دعوت‌شده' });
      Store.logEvent('team', 'عضو جدید «' + name + '» به تیم دعوت شد');
      Store.save(); closeModal();
      if (currentRoute().page !== 'teams') location.hash = '#/teams';
      renderTeams(); renderBilling();
      toast('دعوت برای «' + name + '» ارسال شد');
    });
  }

  /* ================= روتر ================= */
  function parseRoute() {
    const h = (location.hash || '#/').replace(/^#\/?/, '');
    const parts = h.split('/').filter(Boolean);
    return parts;
  }
  function currentRoute() { return routeInfo(parseRoute()); }
  function routeInfo(parts) {
    if (!parts.length) return { page: 'overview', nav: '', title: 'پیشخوان' };
    const [a, b, c] = parts;
    if (a === 'funnels') return { page: 'funnels', nav: 'funnels', title: 'قیف‌ها', param: b || 'trial' };
    if (a === 'campaigns' && b === 'results') return { page: 'results', nav: 'results', title: 'نتایج کمپین' };
    if (a === 'campaigns') return { page: 'campaigns', nav: 'campaigns', title: 'کمپین‌ها' };
    if (a === 'cohorts') return { page: 'cohorts', nav: 'cohorts', title: 'کوهورت‌ها' };
    if (a === 'insights') return { page: 'insights', nav: 'insights', title: 'بینش‌ها' };
    if (a === 'users') return { page: 'users', nav: 'users', title: 'کاربران' };
    if (a === 'accounts') return b === 'risk'
      ? { page: 'accounts', nav: 'risk', title: 'در معرض خطر', risk: true }
      : { page: 'accounts', nav: 'accounts', title: 'کلینیک‌ها' };
    if (a === 'segments' && b === 'new') return { page: 'segnew', nav: 'segments', title: 'سگمنت جدید' };
    if (a === 'segments' && b) return { page: 'segdetail', nav: 'segments', title: 'جزئیات سگمنت', param: b };
    if (a === 'segments') return { page: 'segments', nav: 'segments', title: 'سگمنت‌ها' };
    if (a === 'reports' && b === 'builder') return { page: 'repbuilder', nav: 'reports', title: 'سازنده گزارش', param: c || null };
    if (a === 'reports') return { page: 'reports', nav: 'reports', title: 'گزارش‌ها' };
    if (a === 'activity') return { page: 'activity', nav: 'activity', title: 'فعالیت‌ها' };
    if (a === 'integrations') return { page: 'integrations', nav: 'integrations', title: 'یکپارچه‌سازی‌ها' };
    if (a === 'automations' && b) return { page: 'autodetail', nav: 'automations', title: 'جزئیات اتوماسیون', param: b };
    if (a === 'automations') return { page: 'automations', nav: 'automations', title: 'اتوماسیون‌ها' };
    if (a === 'teams') return { page: 'teams', nav: 'teams', title: 'تیم‌ها' };
    if (a === 'settings') return { page: 'settings', nav: 'settings', title: 'تنظیمات' };
    if (a === 'billing') return { page: 'billing', nav: 'billing', title: 'صورتحساب' };
    return { page: 'overview', nav: '', title: 'پیشخوان' };
  }
  const PAGE_EL = { overview: 'page-overview', funnels: 'page-funnels', campaigns: 'page-campaigns', results: 'page-results', cohorts: 'page-cohorts', insights: 'page-insights', users: 'page-users', accounts: 'page-accounts', segments: 'page-segments', segnew: 'page-segnew', segdetail: 'page-segdetail', reports: 'page-reports', repbuilder: 'page-repbuilder', activity: 'page-activity', integrations: 'page-integrations', automations: 'page-automations', autodetail: 'page-autodetail', teams: 'page-teams', settings: 'page-settings', billing: 'page-billing' };
  function renderRoute(r) {
    switch (r.page) {
      case 'overview': renderOverview(); break;
      case 'funnels': if (r.param && S.funnels.find(f => f.id === r.param)) selFunnel = r.param; renderFunnels(); break;
      case 'campaigns': renderCampaigns(); break;
      case 'results': renderResults(); break;
      case 'cohorts': renderCohorts(); break;
      case 'insights': renderInsights(); break;
      case 'users': renderUsers(); break;
      case 'accounts': accRiskMode = !!r.risk; accShown = 25; renderAccounts(); break;
      case 'segments': renderSegments(); break;
      case 'segnew': renderSegNew(); break;
      case 'segdetail': renderSegDetail(r.param); break;
      case 'reports': renderReports(); break;
      case 'repbuilder': renderRepBuilder(r.param); break;
      case 'activity': renderActivity(); break;
      case 'integrations': renderIntegrations(); break;
      case 'automations': renderAutomations(); break;
      case 'autodetail': renderAutoDetail(r.param); break;
      case 'teams': renderTeams(); break;
      case 'settings': break; // فرم از قبل پر شده
      case 'billing': renderBilling(); break;
    }
  }
  function navigate() {
    const r = currentRoute();
    Object.entries(PAGE_EL).forEach(([k, id]) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('active', k === r.page);
    });
    $('#crumbTitle').textContent = r.title;
    const ic = document.querySelector('.crumb-ic use');
    if (ic) ic.setAttribute('href', '#' + (crumbIcons[r.page] || 'i-grid'));
    slidePill(r.nav);
    const active = document.querySelector('.nav-item.active');
    if (active && window.innerWidth <= 760) active.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    const main = $('.main'); if (main) main.scrollTop = 0;
    renderRoute(r);
    updateBadges();
  }
  function rerenderCurrent() { renderRoute(currentRoute()); updateBadges(); }

  /* ================= تنظیمات اعمال ================= */
  function applySettingsMeta() {
    const st = S.settings;
    $('#wsName').textContent = st.workspace || 'نیم‌برا';
    $('#wsSub').textContent = 'فضای کاری ' + (st.legal || '');
    document.title = (st.workspace || 'نیم‌برا') + ' — پیشخوان';
    document.documentElement.setAttribute('data-accent', st.accent || 'blue');
    $$('.accent-dot').forEach(d => d.classList.toggle('on', d.dataset.accent === st.accent));
    $$('.cur-name').forEach(el => el.textContent = st.currency);
    renderGoal(Store.totalMRR());
  }
  function fillSettings() {
    const st = S.settings;
    $('#setWs').value = st.workspace || '';
    $('#setLegal').value = st.legal || '';
    $('#setWeb').value = st.website || '';
    $('#setUser').value = st.user || '';
    $('#setCurrency').value = st.currency;
    $('#setFiscal').value = String(st.fiscalMonth || 1);
    $('#setTz').value = st.tz || 'Asia/Tehran';
    $('#setGoal').value = st.goal;
    applySettingsMeta();
  }

  /* ================= اعلان‌ها (زنگوله) ================= */
  function alerts() {
    const risk = Store.atRisk();
    const riskSum = risk.reduce((s, c) => s + c.mrr, 0);
    const pastdue = S.clinics.filter(c => c.status === 'pastdue');
    const out = [
      { icon: 'i-heart', cls: '', text: Store.fn(risk.length) + ' کلینیک در معرض خطر است · ' + Store.money(riskSum) + ' MRR در خطر', sub: 'کمترین سلامت را اول ببین', href: '#/accounts/risk' },
      { icon: 'i-card', cls: '', text: Store.fn(pastdue.length) + ' پرداخت معوق · ' + Store.money(pastdue.reduce((s, c) => s + c.mrr, 0)), sub: 'پیگیری پرداخت‌های برگشتی', href: '#/accounts/all' },
      { icon: 'i-zap', cls: 'ok', text: 'اتوماسیون «نجات پرداخت‌ها» امروز ' + Store.fn(6) + ' پرداخت را بازیابی کرد', sub: 'آخرین اجرا چند ساعت پیش', href: '#/automations/au1' },
    ];
    const stopped = S.automations.find(a => !a.running);
    if (stopped) out.push({ icon: 'i-pause', cls: '', text: 'اتوماسیون «' + stopped.name + '» متوقف است', sub: 'برای فعال‌کردن کلیک کن', href: '#/automations/' + stopped.id });
    return out;
  }
  function renderBell() {
    $('#bellList').innerHTML = alerts().map(a =>
      '<div class="bell-item" data-href="' + a.href + '"><span class="bell-ic ' + a.cls + '">' + ICON(a.icon) + '</span><div><p>' + esc(a.text) + '</p><small>' + esc(a.sub) + '</small></div></div>'
    ).join('');
    $$('#bellList .bell-item').forEach(el => el.addEventListener('click', () => {
      closePops(); location.hash = el.dataset.href;
    }));
  }

  /* ================= جستجوی سراسری ================= */
  let searchTimer = null;
  function renderSearch(q) {
    const panel = $('#searchPanel');
    if (!q || q.length < 2) { panel.classList.remove('open'); return; }
    const items = [];
    S.clinics.filter(c => (c.name + ' ' + c.owner + ' ' + c.city).includes(q)).slice(0, 4)
      .forEach(c => items.push({ icon: 'i-building', t: c.name, s: Store.planLabel(c.plan) + ' · ' + (c.owner || ''), act: () => openDrawer(c.id) }));
    S.users.filter(u => u.name.includes(q)).slice(0, 3)
      .forEach(u => items.push({ icon: 'i-user', t: u.name, s: u.role + ' · ' + u.clinicName, act: () => { usersQ = q; const inp = $('#usersSearch'); if (inp) inp.value = q; location.hash = '#/users'; } }));
    S.segments.filter(s => s.name.includes(q)).slice(0, 2)
      .forEach(s => items.push({ icon: 'i-filter', t: s.name, s: 'سگمنت', act: () => { location.hash = '#/segments/' + s.id; } }));
    S.campaigns.filter(c => c.title.includes(q)).slice(0, 2)
      .forEach(c => items.push({ icon: 'i-mega', t: c.title, s: 'کمپین · ' + c.channel, act: () => { location.hash = '#/campaigns'; } }));
    panel.innerHTML = items.length ? items.map((it, i) => '<button class="sr-item" data-sri="' + i + '"><span class="bell-ic" style="background:color-mix(in srgb,var(--acc) 16%,transparent);color:#93c5fd">' + ICON(it.icon) + '</span><span><b>' + esc(it.t) + '</b><small>' + esc(it.s) + '</small></span></button>').join('') : '<div class="sr-empty">نتیجه‌ای پیدا نشد</div>';
    panel.classList.add('open');
    $$('#searchPanel [data-sri]').forEach((b, i) => b.addEventListener('click', () => { panel.classList.remove('open'); items[i].act(); }));
  }

  /* ================= پاپ‌اورها ================= */
  function closePops(except) {
    $$('.pop').forEach(p => { if (p !== except) p.classList.remove('open'); });
  }
  function togglePop(panel) {
    const was = panel.classList.contains('open');
    closePops(panel);
    panel.classList.toggle('open', !was);
    if (!was && panel.id === 'bellPanel') renderBell();
  }

  /* ================= اتصال رویدادها ================= */
  function bindGlobal() {
    // زنگوله و منوی جدید
    $('#bellBtn').addEventListener('click', e => { e.stopPropagation(); togglePop($('#bellPanel')); });
    $('#newBtn').addEventListener('click', e => { e.stopPropagation(); togglePop($('#newMenu')); });
    $('#bellRead').addEventListener('click', () => {
      S.bellRead = true; Store.save(); updateBadges(); toast('همه اعلان‌ها خوانده شدند');
    });
    $$('#newMenu [data-new]').forEach(b => b.addEventListener('click', () => {
      closePops();
      const k = b.dataset.new;
      if (k === 'clinic') openDrawer(null);
      else if (k === 'campaign') openCampaignModal();
      else if (k === 'segment') location.hash = '#/segments/new';
      else if (k === 'report') location.hash = '#/reports/builder';
      else if (k === 'member') openMemberModal();
    }));
    document.addEventListener('click', e => {
      if (!e.target.closest('.pop-wrap') && !e.target.closest('.searchbox')) closePops();
    });
    // جستجو
    $('#globalSearch').addEventListener('input', e => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => renderSearch(e.target.value.trim()), 140);
    });
    $('#globalSearch').addEventListener('focus', e => renderSearch(e.target.value.trim()));
    // بازه پیشخوان
    $$('#ovRange button').forEach(b => b.addEventListener('click', () => {
      ovRange = b.dataset.range;
      $$('#ovRange button').forEach(x => x.classList.toggle('on', x === b));
      drawHeroChart(Store.totalMRR());
    }));
    // دراور
    $('#dClose').addEventListener('click', closeDrawer);
    $('#drawerWrap').addEventListener('click', e => { if (e.target === e.currentTarget) closeDrawer(); });
    $('#dHealth').addEventListener('input', e => {
      $('#dHealthVal').textContent = Store.fn(e.target.value);
      const base = editingClinic || { status: 'paying', lastActiveDays: 0, health: +e.target.value };
      updateDrawerHealth({ ...base, health: +e.target.value });
    });
    $('#drawerForm').addEventListener('submit', e => {
      e.preventDefault();
      const name = $('#dName').value.trim();
      if (!name) { toast('نام کلینیک را وارد کن', 'err'); return; }
      const data = {
        name,
        plan: $('#dPlan').value,
        status: $('#dStatus').value,
        owner: $('#dOwner').value.trim(),
        city: $('#dCity').value.trim(),
        seats: Math.max(1, parseInt($('#dSeats').value, 10) || 1),
        mrr: Math.max(0, parseInt($('#dMrr').value, 10) || 0),
        health: Math.max(0, Math.min(100, parseInt($('#dHealth').value, 10) || 50)),
      };
      if (editingClinic) {
        Object.assign(editingClinic, data);
        Store.logEvent('clinic', 'کلینیک «' + name + '» ویرایش شد');
        toast('تغییرات «' + name + '» ذخیره شد');
      } else {
        const nc = { id: Store.uid('c'), ...data, usage: 50, lastActiveDays: 0, createdDays: 0 };
        S.clinics.push(nc);
        Store.logEvent('clinic', 'کلینیک جدید «' + name + '» اضافه شد');
        toast('کلینیک «' + name + '» ساخته شد');
      }
      Store.save(); closeDrawer(); rerenderCurrent();
    });
    $('#dDelete').addEventListener('click', () => {
      if (!editingClinic) return;
      const c = editingClinic;
      confirmModal('حذف کلینیک', 'کلینیک «' + c.name + '» برای همیشه حذف شود؟ همه آمارها لحظه‌ای به‌روز می‌شوند.', 'حذف کن', () => {
        S.clinics = S.clinics.filter(x => x.id !== c.id);
        Store.logEvent('clinic', 'کلینیک «' + c.name + '» حذف شد');
        Store.save(); closeDrawer(); rerenderCurrent();
        toast('کلینیک حذف شد');
      });
    });
    // مودال
    $('#mClose').addEventListener('click', closeModal);
    $('#modalWrap').addEventListener('click', e => { if (e.target === e.currentTarget) closeModal(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { closeDrawer(); closeModal(); closePops(); }
    });
    // فیلترها و دکمه‌های صفحات
    $('#accAddBtn').addEventListener('click', () => openDrawer(null));
    $('#campAddBtn').addEventListener('click', openCampaignModal);
    $('#memberAddBtn').addEventListener('click', openMemberModal);
    $('#accSearch').addEventListener('input', e => { accQ = e.target.value.trim(); accShown = 25; renderAccountRows(); });
    $('#accPlan').addEventListener('change', e => { accPlan = e.target.value; accShown = 25; renderAccountRows(); });
    $('#accStatus').addEventListener('change', e => { accStatus = e.target.value; accShown = 25; renderAccountRows(); });
    $('#accMore').addEventListener('click', () => { accShown += 25; renderAccountRows(); });
    $('#accExport').addEventListener('click', () => {
      const rows = [['نام', 'پلن', 'صندلی', 'سلامت', 'استفاده', 'مالک', 'شهر', 'وضعیت', 'MRR']];
      filteredClinics().forEach(c => rows.push([c.name, Store.planLabel(c.plan), c.seats, c.health, c.usage, c.owner, c.city, Store.STATUS[c.status].label, c.mrr]));
      download('clinics.csv', csv(rows), 'text/csv;charset=utf-8');
      toast('خروجی کلینیک‌ها دانلود شد');
    });
    $('#usersSearch').addEventListener('input', e => { usersQ = e.target.value.trim(); usersShown = 25; renderUsers(); });
    $('#usersMore').addEventListener('click', () => { usersShown += 25; renderUsers(); });
    $('#usersExport').addEventListener('click', () => {
      const rows = [['نام', 'کلینیک', 'نقش', 'وضعیت', 'آخرین ورود (روز پیش)', 'جلسات']];
      filteredUsers().forEach(u => rows.push([u.name, u.clinicName, u.role, u.status, u.lastLoginDays, u.sessions]));
      download('users.csv', csv(rows), 'text/csv;charset=utf-8');
      toast('خروجی کاربران دانلود شد');
    });
    $('#actMore').addEventListener('click', () => { actShown += 40; renderActivity(); });
    $('#actExport').addEventListener('click', () => {
      const rows = [['زمان', 'رویداد']];
      S.events.forEach(e => rows.push([new Date(e.ts).toLocaleString('fa-IR'), e.text]));
      download('activity.csv', csv(rows), 'text/csv;charset=utf-8');
      toast('خروجی فعالیت‌ها دانلود شد');
    });
    $('#insRestoreBtn').addEventListener('click', () => {
      S.dismissedInsights = [];
      Store.save(); updateBadges(); renderInsights();
      toast('بینش‌های حذف‌شده بازگردانده شدند');
    });
    // سگمنت ساز
    $('#segAddRule').addEventListener('click', () => {
      builderRules.push({ field: 'health', op: 'gte', value: 50 });
      renderRuleRows();
    });
    $('#segSaveBtn').addEventListener('click', () => {
      const name = $('#segName').value.trim();
      if (!name) { toast('نام سگمنت را وارد کن', 'err'); $('#segName').focus(); return; }
      const m = S.clinics.filter(c => builderRules.every(r => Store.matchRule(c, r)));
      const series = []; let v = Math.max(1, Math.round(m.length * 0.72));
      for (let i = 0; i < 11; i++) { series.push(v); v = Math.max(1, v + Math.round((m.length - v) * 0.25) + (Math.random() * 4 - 2)); }
      series.push(m.length);
      const sg = { id: Store.uid('sg'), name, desc: $('#segDesc').value.trim(), rules: JSON.parse(JSON.stringify(builderRules)), series };
      S.segments.push(sg);
      Store.logEvent('segment', 'سگمنت «' + name + '» ساخته شد (' + Store.fn(m.length) + ' کلینیک)');
      Store.save();
      toast('سگمنت «' + name + '» ذخیره شد');
      location.hash = '#/segments/' + sg.id;
    });
    $('#segdDelete').addEventListener('click', () => {
      const parts = parseRoute();
      const sg = S.segments.find(x => x.id === parts[1]);
      if (!sg) return;
      confirmModal('حذف سگمنت', 'سگمنت «' + sg.name + '» حذف شود؟', 'حذف کن', () => {
        S.segments = S.segments.filter(x => x.id !== sg.id);
        Store.logEvent('segment', 'سگمنت «' + sg.name + '» حذف شد');
        Store.save();
        location.hash = '#/segments';
        toast('سگمنت حذف شد');
      });
    });
    $('#segdExport').addEventListener('click', () => {
      const parts = parseRoute();
      const sg = S.segments.find(x => x.id === parts[1]);
      if (!sg) return;
      const rows = [['نام', 'پلن', 'سلامت', 'MRR']];
      Store.matchSeg(sg).forEach(c => rows.push([c.name, Store.planLabel(c.plan), c.health, c.mrr]));
      download('segment.csv', csv(rows), 'text/csv;charset=utf-8');
      toast('خروجی سگمنت دانلود شد');
    });
    // گزارش‌ساز
    ['repMetric', 'repGroup'].forEach(id => $('#' + id).addEventListener('change', updateRepPreview));
    $('#repName').addEventListener('input', updateRepPreview);
    $('#repSaveBtn').addEventListener('click', () => {
      const name = $('#repName').value.trim() || (METRICS[$('#repMetric').value] + ' بر اساس ' + GROUPS[$('#repGroup').value]);
      if (editingReport) {
        editingReport.name = name;
        editingReport.metric = $('#repMetric').value;
        editingReport.group = $('#repGroup').value;
        editingReport.sched = $('#repSched').value;
        Store.logEvent('report', 'گزارش «' + name + '» ویرایش شد');
        toast('گزارش به‌روز شد');
      } else {
        S.reports.push({ id: Store.uid('rp'), name, metric: $('#repMetric').value, group: $('#repGroup').value, sched: $('#repSched').value, lastRunDays: 0 });
        Store.logEvent('report', 'گزارش «' + name + '» ساخته شد');
        toast('گزارش «' + name + '» ذخیره شد');
      }
      Store.save();
      location.hash = '#/reports';
    });
    $('#repDeleteBtn').addEventListener('click', () => {
      if (!editingReport) return;
      const r = editingReport;
      confirmModal('حذف گزارش', 'گزارش «' + r.name + '» حذف شود؟', 'حذف کن', () => {
        S.reports = S.reports.filter(x => x.id !== r.id);
        Store.save();
        location.hash = '#/reports';
        toast('گزارش حذف شد');
      });
    });
    // تنظیمات
    const monthNames = [];
    for (let m = 0; m < 12; m++) monthNames.push(new Intl.DateTimeFormat('fa-IR', { month: 'long' }).format(new Date(2026, m, 1)));
    $('#setFiscal').innerHTML = monthNames.map((n, i) => '<option value="' + (i + 1) + '">' + n + '</option>').join('');
    $('#setFiscal').value = String(S.settings.fiscalMonth || 1);
    const bindText = (id, key, after) => {
      const el = $('#' + id);
      el.addEventListener('input', () => { S.settings[key] = el.value; Store.save(); applySettingsMeta(); if (after) after(); });
    };
    bindText('setWs', 'workspace');
    bindText('setLegal', 'legal', () => renderBilling());
    bindText('setWeb', 'website');
    bindText('setUser', 'user', () => { if (currentRoute().page === 'overview') renderOverview(); });
    $('#setGoal').addEventListener('input', e => {
      S.settings.goal = Math.max(0, parseInt(e.target.value, 10) || 0);
      Store.save(); applySettingsMeta();
      if (currentRoute().page === 'overview') renderOverview();
    });
    $('#setCurrency').addEventListener('change', e => {
      S.settings.currency = e.target.value;
      Store.save(); applySettingsMeta();
      toast('واحد پول به «' + e.target.value + '» تغییر کرد');
      rerenderCurrent();
    });
    $('#setFiscal').addEventListener('change', e => { S.settings.fiscalMonth = +e.target.value; Store.save(); toast('شروع سال مالی ذخیره شد'); });
    $('#setTz').addEventListener('change', e => { S.settings.tz = e.target.value; Store.save(); toast('منطقه زمانی ذخیره شد'); });
    $$('.accent-dot').forEach(d => d.addEventListener('click', () => {
      S.settings.accent = d.dataset.accent;
      Store.save(); applySettingsMeta();
      toast('تم رنگی اعمال شد');
    }));
    $('#dataExport').addEventListener('click', () => {
      download('nimbra-backup.json', JSON.stringify(S, null, 2), 'application/json');
      toast('نسخه پشتیبان دانلود شد');
    });
    $('#dataReset').addEventListener('click', () => {
      confirmModal('بازنشانی همه داده‌ها', 'همه کلینیک‌ها، کمپین‌ها، سگمنت‌ها و تنظیمات به حالت اولیه (داده‌های نمونه) برمی‌گردد. این کار قابل بازگشت نیست مگر اینکه نسخه پشتیبان گرفته باشی.', 'بله، بازنشانی کن', () => {
        Store.resetAll();
        toast('داده‌ها بازنشانی شدند');
        setTimeout(() => location.reload(), 500);
      });
    });
    // صورتحساب
    $('#planSelect').addEventListener('change', e => {
      S.billing.plan = e.target.value;
      Store.save(); renderBilling();
      toast('پلن به «' + BILL_PLANS[e.target.value].name + '» تغییر کرد');
    });
    // تغییر اندازه: جای pill
    let rsz;
    window.addEventListener('resize', () => {
      clearTimeout(rsz);
      rsz = setTimeout(() => slidePill(currentRoute().nav, true), 150);
    });
  }

  /* ================= شروع ================= */
  function init() {
    fillSettings();
    bindGlobal();
    updateBadges();
    window.addEventListener('hashchange', navigate);
    navigate();
    // pill بعد از چیدمان اولیه
    setTimeout(() => slidePill(currentRoute().nav, true), 60);
    if (!Store.storageOK) setTimeout(() => toast('هشدار: ذخیره‌سازی مرورگر در دسترس نیست؛ تغییرات فقط در همین نشست می‌مانند', 'err'), 800);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
