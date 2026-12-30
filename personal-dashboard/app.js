'use strict';
/* ===== Nimbra overview clone (from the reel) ===== */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const fmt$ = v => '$' + Math.round(v).toLocaleString('en-US');
const trim1 = v => (Math.round(v * 10) / 10).toString().replace(/\.0$/, '');
function fmtK(v){ /* 9500 -> $9.5k */
  if (v >= 10000) return '$' + Math.round(v / 1000) + 'k';
  if (v >= 1000) return '$' + trim1(v / 1000) + 'k';
  return '$' + Math.round(v);
}
function fmtAxis(v){
  if (v === 0) return '$0';
  if (v >= 1000) return '$' + trim1(v / 1000) + 'k';
  return '$' + Math.round(v);
}
function toast(msg){
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => { el.classList.add('hide'); setTimeout(() => el.remove(), 320); }, 3400);
}

/* ===== Data (exactly as shown in the reel / live demo) ===== */
const MONTHS = ['Nov','Dec','Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct'];
const PLANS = [
  {key:'solo',       label:'Solo',       color:'#34d399'},
  {key:'practice',   label:'Practice',   color:'#5b8cff'},
  {key:'group',      label:'Group',      color:'#2dd4bf'},
  {key:'enterprise', label:'Enterprise', color:'#f5a623'},
];
const HERO_DATA = {
  mrr: {
    solo:       [2100, 2350, 2600, 2900, 3200, 3600, 3950, 4300, 4700, 5000, 5300, 5478],
    practice:   [8500, 9800, 11000, 12400, 13600, 14800, 15600, 16300, 16900, 17200, 17400, 17500],
    group:      [5200, 5800, 6600, 7400, 8300, 9200, 10100, 11200, 12000, 12500, 12800, 12781],
    enterprise: [4900, 5600, 6400, 7300, 8200, 9100, 10200, 11400, 12300, 12700, 12900, 13026],
  },
  new: {
    solo:       [60, 72, 84, 95, 104, 112, 121, 128, 136, 141, 144, 145],
    practice:   [95, 112, 130, 148, 166, 182, 198, 212, 224, 231, 234, 235],
    group:      [55, 64, 78, 90, 102, 112, 122, 131, 139, 145, 148, 150],
    enterprise: [40, 48, 58, 70, 79, 88, 96, 103, 109, 112, 114, 115],
  },
  churned: {
    solo:       [70, 78, 85, 92, 99, 105, 110, 114, 117, 119, 120, 120],
    practice:   [82, 90, 99, 108, 116, 124, 130, 134, 137, 139, 140, 140],
    group:      [52, 58, 66, 74, 82, 88, 92, 94, 95, 95, 95, 95],
    enterprise: [45, 50, 56, 63, 69, 73, 76, 78, 79, 80, 80, 80],
  },
};
const FUNNEL_LABELS = ['Started trial', 'Booked a patient', 'Invited the team', 'Paid'];
const FUNNELS = {
  all:      {steps:[9600, 4400, 2800, 1800], chips:['45.7%', '63.6%', '66.1%'], total:'19.2%'},
  organic:  {steps:[3900, 1850, 1240, 745]},
  paid:     {steps:[3100, 1320, 815, 520]},
  referral: {steps:[2620, 1180, 720, 495]},
};
const RISK = [
  {name:'Harbourview Dental Group', city:'Bristol',  plan:'Enterprise', health:41, trend:[9,8,10,7,8,6,7],  last:'Sat, 21:50', mrr:1890},
  {name:'Kestrel Orthodontics',     city:'Dublin',   plan:'Group',      health:33, trend:[8,7,6,8,5,6,5],    last:'4 Aug',      mrr:512},
  {name:'Lumen Family Dentistry',   city:'Cardiff',  plan:'Group',      health:32, trend:[7,8,6,5,7,4,5],    last:'17 Oct',     mrr:504},
  {name:'Harbourview Dental',       city:'Glasgow',  plan:'Group',      health:44, trend:[10,9,10,8,9,10,9], last:'21 Oct',     mrr:504},
  {name:'Lumen Dental Group',       city:'Glasgow',  plan:'Practice',   health:24, trend:[6,5,4,6,3,4,3],    last:'14 Oct',     mrr:464},
  {name:'Northgate Orthodontics',   city:'Bristol',  plan:'Practice',   health:40, trend:[9,10,8,9,7,8,8],   last:'20 Oct',     mrr:277},
];
const PLAN_COLORS = {Solo:'#34d399', Practice:'#5b8cff', Group:'#2dd4bf', Enterprise:'#f5a623'};
const CHANNELS = [
  {label:'Organic search',    cur:306, prev:278},
  {label:'Paid search',       cur:229, prev:244},
  {label:'Clinic referrals',  cur:144, prev:129},
  {label:'Dental suppliers',  cur:102, prev:96},
  {label:'Direct',            cur:68,  prev:63},
];

/* ===== Canvas helpers ===== */
function fitCanvas(cv){
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !h) return null;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)){
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  }
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return {ctx, w, h};
}
function smoothPath(ctx, pts){
  if (pts.length < 2) return;
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < pts.length - 1; i++){
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    ctx.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6,
      p2[0], p2[1]
    );
  }
}
function niceCeil(v){
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const s = n <= 1 ? 1 : n <= 1.5 ? 1.5 : n <= 2 ? 2 : n <= 3 ? 3 : n <= 4 ? 4 : n <= 5 ? 5 : n <= 6 ? 6 : n <= 8 ? 8 : 10;
  return s * p;
}

let heroMetric = 'mrr';
let heroAnim = null;
function drawHero(animate){
  const cv = $('#heroChart');
  const fitted = cv && fitCanvas(cv);
  if (!fitted) return;
  const {ctx, w, h} = fitted;
  const data = HERO_DATA[heroMetric];
  const padL = 46, padR = 10, padT = 12, padB = 26;
  const plotW = w - padL - padR, plotH = h - padT - padB;
  const baseY = padT + plotH;
  const totals = MONTHS.map((_, i) => PLANS.reduce((a, p) => a + data[p.key][i], 0));
  const vmax = heroMetric === 'mrr' ? 80000 : niceCeil(Math.max(...totals) * 1.18);
  const X = i => padL + (plotW * i) / (MONTHS.length - 1);
  const Y = v => baseY - (v / vmax) * plotH;

  const render = t => {
    const e = 1 - Math.pow(1 - t, 3);
    ctx.clearRect(0, 0, w, h);
    ctx.font = '10.5px "Inter Variable", Inter, sans-serif';
    for (let g = 0; g <= 4; g++){
      const v = (vmax / 4) * g, y = Y(v);
      ctx.strokeStyle = g === 0 ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.05)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
      ctx.fillStyle = '#647b9e';
      ctx.textAlign = 'right';
      ctx.fillText(fmtAxis(v), padL - 8, y + 3);
    }
    const cum = MONTHS.map(() => 0);
    PLANS.forEach((plan, si) => {
      const series = data[plan.key];
      const topPts = MONTHS.map((_, i) => [X(i), Y((cum[i] + series[i]) * e)]);
      const grad = ctx.createLinearGradient(0, Y(vmax * 0.62 * e), 0, baseY);
      grad.addColorStop(0, plan.color + 'cc');
      grad.addColorStop(1, plan.color + '12');
      ctx.beginPath();
      smoothPath(ctx, topPts);
      MONTHS.map((_, i) => [X(i), Y(cum[i] * e)]).reverse().forEach(p => ctx.lineTo(p[0], p[1]));
      ctx.closePath();
      ctx.fillStyle = grad; ctx.fill();
      ctx.beginPath(); smoothPath(ctx, topPts);
      ctx.strokeStyle = plan.color + (si === PLANS.length - 1 ? 'e6' : '75');
      ctx.lineWidth = si === PLANS.length - 1 ? 1.8 : 1.2;
      ctx.stroke();
      for (let i = 0; i < MONTHS.length; i++) cum[i] += series[i];
    });
    ctx.textAlign = 'center';
    MONTHS.forEach((m, i) => {
      const isLast = i === MONTHS.length - 1;
      ctx.fillStyle = isLast ? '#c9d8ee' : '#647b9e';
      ctx.font = (isLast ? '600 ' : '') + '10.5px "Inter Variable", Inter, sans-serif';
      ctx.fillText(m, X(i), h - 7);
    });
  };
  if (heroAnim) cancelAnimationFrame(heroAnim);
  if (animate){
    const t0 = performance.now();
    const step = now => {
      const t = Math.min(1, (now - t0) / 750);
      render(t);
      if (t < 1) heroAnim = requestAnimationFrame(step);
      else drawHero(false);
    };
    heroAnim = requestAnimationFrame(step);
  } else render(1);
}

function renderLegend(){
  const data = HERO_DATA[heroMetric];
  $('#heroLegend').innerHTML = PLANS.map(p => {
    const v = data[p.key][MONTHS.length - 1];
    const val = heroMetric === 'mrr' ? fmtK(v) : fmt$(v);
    return '<span class="legend-item"><span class="swatch" style="background:' + p.color + '"></span>' + p.label + ' <strong>' + val + '</strong></span>';
  }).join('');
}

function drawSpark(cv, values, color){
  const fitted = cv && fitCanvas(cv);
  if (!fitted) return;
  const {ctx, w, h} = fitted;
  ctx.clearRect(0, 0, w, h);
  const min = Math.min(...values) * 0.9, max = Math.max(...values);
  const pts = values.map((v, i) => [
    3 + (i * (w - 6)) / (values.length - 1),
    h - 4 - ((v - min) / Math.max(0.0001, max - min)) * (h - 10),
  ]);
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, color + '45'); grad.addColorStop(1, color + '00');
  ctx.beginPath(); smoothPath(ctx, pts);
  ctx.lineTo(pts[pts.length - 1][0], h); ctx.lineTo(pts[0][0], h); ctx.closePath();
  ctx.fillStyle = grad; ctx.fill();
  ctx.beginPath(); smoothPath(ctx, pts);
  ctx.strokeStyle = color; ctx.lineWidth = 1.8; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.stroke();
  const last = pts[pts.length - 1];
  ctx.beginPath(); ctx.arc(last[0], last[1], 2.4, 0, Math.PI * 2);
  ctx.fillStyle = color; ctx.fill();
}
function setRing(fgEl, pct){
  if (!fgEl) return;
  const r = +fgEl.getAttribute('r');
  const C = 2 * Math.PI * r;
  fgEl.style.strokeDasharray = C;
  fgEl.style.strokeDashoffset = C;
  const target = C * (1 - Math.min(1, Math.max(0, pct / 100)));
  requestAnimationFrame(() => requestAnimationFrame(() => { fgEl.style.strokeDashoffset = target; }));
}

/* ===== Funnel ===== */
let funnelKey = 'all';
function renderFunnel(){
  const f = FUNNELS[funnelKey];
  const [s1, s2, s3, s4] = f.steps;
  const ofStart = s => Math.round(s / s1 * 100) + '% of start';
  const fmtStep = v => v >= 1000 ? trim1(v / 1000) + 'k' : String(v);
  $('#funnelSteps').innerHTML = FUNNEL_LABELS.map((label, i) =>
    '<div class="fstep"><div class="flabel">' + (i + 1) + '. ' + label + '</div>' +
    '<div class="fval">' + fmtStep(f.steps[i]) + '</div>' +
    '<div class="fof">' + ofStart(f.steps[i]) + '</div></div>'
  ).join('');
  const plotH = 148;
  const heights = f.steps.map(s => Math.max(8, plotH * s / s1));
  const ghostFactors = [0.93, 0.89, 0.92, 0.90];
  let html = f.steps.map((s, i) =>
    '<div class="fcol"><div class="fbar-ghost" style="height:' + Math.round(heights[i] * ghostFactors[i]) + 'px"></div>' +
    '<div class="fbar" style="height:' + Math.round(heights[i]) + 'px"></div></div>'
  ).join('');
  const chips = f.chips || [1, 2, 3].map(i => (f.steps[i] / f.steps[i - 1] * 100).toFixed(1) + '%');
  for (let i = 0; i < 3; i++){
    const leftPct = 25 + i * 25;
    const bottom = Math.round((heights[i] + heights[i + 1]) / 2 * 0.55 + 14);
    html += '<span class="conv-chip" style="left:' + leftPct + '%;bottom:' + bottom + 'px">' + chips[i] + '</span>';
  }
  $('#funnelBars').innerHTML = html;
  $('#funnelTotal').textContent = f.total || (s4 / s1 * 100).toFixed(1) + '%';
  $$('#funnelTabs .seg-tab').forEach(b => b.classList.toggle('active', b.dataset.fn === funnelKey));
}

/* ===== Risk table (searchable) ===== */
function trendSVG(values, color){
  const line = values.map((v, i) => Math.round(i * 8.5) + ',' + Math.round(17 - v)).join(' ');
  return '<svg class="trend-svg" width="54" height="18" viewBox="0 0 54 18"><polyline points="' + line + '" fill="none" stroke="' + color + '" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}
function renderRisk(q){
  const needle = (q || '').trim().toLowerCase();
  const rows = RISK.filter(r => !needle ||
    (r.name + ' ' + r.city + ' ' + r.plan).toLowerCase().includes(needle));
  $('#riskBody').innerHTML = rows.map(r => {
    const cls = r.health >= 45 ? 'health-lo' : r.health >= 40 ? 'health-mid' : 'health-hi';
    const col = cls === 'health-lo' ? '#3dd68c' : cls === 'health-mid' ? '#fbbf24' : '#f87171';
    return '<tr>' +
      '<td class="risk-clinic"><b>' + r.name + '</b><small>' + r.city + '</small></td>' +
      '<td><span class="plan-chip"><span class="cdot" style="background:' + PLAN_COLORS[r.plan] + '"></span>' + r.plan + '</span></td>' +
      '<td><span class="health-num ' + cls + '">' + r.health + '</span></td>' +
      '<td>' + trendSVG(r.trend, col) + '</td>' +
      '<td>' + r.last + '</td>' +
      '<td><b style="color:#fff">' + fmt$(r.mrr) + '</b></td>' +
    '</tr>';
  }).join('');
  $('#riskEmpty').hidden = rows.length > 0;
  $('.risk-table').style.display = rows.length ? '' : 'none';
}

/* ===== Channels ===== */
function renderChannels(){
  const maxV = Math.max(...CHANNELS.flatMap(c => [c.cur, c.prev]));
  $('#channelRows').innerHTML = CHANNELS.map(c => {
    const d = Math.round((c.cur - c.prev) / c.prev * 100);
    const dTxt = '(' + (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d) + '%)';
    return '<div class="channel-row">' +
      '<div class="ch-head"><span class="ch-name">' + c.label + '</span>' +
      '<span class="ch-val">' + c.cur + ' <small>' + dTxt + '</small></span></div>' +
      '<div class="ch-track">' +
        '<div class="ch-prev" style="width:' + (c.prev / maxV * 100) + '%"></div>' +
        '<div class="ch-cur" style="width:' + (c.cur / maxV * 100) + '%;background:linear-gradient(90deg,#5b8cffcc,#5b8cff)"></div>' +
      '</div></div>';
  }).join('');
}

/* ===== Events ===== */
function insightToast(){
  toast('5 new insights — 24 clinics need a look · Trial-to-paid is up 6.0% · Enterprise expansion is lifting retention');
}
function bindEvents(){
  $('#heroTabs').addEventListener('click', e => {
    const b = e.target.closest('.seg-tab'); if (!b) return;
    heroMetric = b.dataset.metric;
    $$('#heroTabs .seg-tab').forEach(x => x.classList.toggle('active', x === b));
    renderLegend();
    drawHero(true);
  });
  $('#funnelTabs').addEventListener('click', e => {
    const b = e.target.closest('.seg-tab'); if (!b) return;
    funnelKey = b.dataset.fn;
    renderFunnel();
  });
  const search = $('#searchInput');
  search.addEventListener('input', () => renderRisk(search.value));
  search.addEventListener('keydown', e => {
    if (e.key === 'Enter'){ e.preventDefault(); $('#riskCard').scrollIntoView({behavior: 'smooth'}); }
  });
  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k'){ e.preventDefault(); search.focus(); search.select(); }
  });
  $('#exportBtn').addEventListener('click', () => {
    const payload = {
      exportedAt: 'October 2026',
      mrrByPlan: PLANS.map(p => ({plan: p.label, octoberMrr: HERO_DATA.mrr[p.key].at(-1)})),
      octoberMovement: {new: 645, expansion: 996, contraction: -88, churned: -435},
      totalMrr: 48785,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'nimbra-revenue-export.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Revenue data exported');
  });
  $('#insightsBtn').addEventListener('click', insightToast);
  $('#newBtn').addEventListener('click', () => toast('Creation flows are part of the full template — this page is the demo clone'));
  $('#bellBtn').addEventListener('click', () => $('#riskCard').scrollIntoView({behavior: 'smooth'}));
  $('#streamBtn').addEventListener('click', () => toast('Live stream is illustrative in this demo clone'));
  $('#reportBtn').addEventListener('click', () => toast('The full report builder is part of the full template'));
  $('#viewAllBtn').addEventListener('click', () => toast('Showing the 6 highest-risk clinics of 24'));
  $('#openFunnelBtn').addEventListener('click', () => toast('The funnel builder is part of the full template'));
  const accents = ['blue', 'violet', 'teal'];
  const accentNames = {blue: 'blue', violet: 'violet', teal: 'teal'};
  $('#accentBtn').addEventListener('click', () => {
    const cur = document.documentElement.dataset.accent || 'blue';
    const next = accents[(accents.indexOf(cur) + 1) % accents.length];
    document.documentElement.dataset.accent = next;
    toast('Background glow: ' + accentNames[next]);
    drawHero(false);
  });
  /* Sidebar nav */
  $$('#sideNav .nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      $$('#sideNav .nav-item').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      if (btn.dataset.insights){ insightToast(); return; }
      const target = btn.dataset.target;
      if (target === 'top') window.scrollTo({top: 0, behavior: 'smooth'});
      else if (target && document.getElementById(target)) document.getElementById(target).scrollIntoView({behavior: 'smooth', block: 'start'});
      else toast((btn.querySelector('.nav-label')?.textContent || 'Section') + ' is part of the full Nimbra template');
    });
  });
  /* Redraw charts on resize / layout */
  let rzTimer = null;
  const redraw = () => { drawHero(false); drawSparks(); };
  window.addEventListener('resize', () => { clearTimeout(rzTimer); rzTimer = setTimeout(redraw, 160); });
  if ('ResizeObserver' in window){
    const ro = new ResizeObserver(() => { clearTimeout(rzTimer); rzTimer = setTimeout(redraw, 120); });
    const box = $('#chartBox');
    if (box) ro.observe(box);
  }
}
function drawSparks(){
  drawSpark($('#sparkClinics'), [152, 155, 158, 160, 164, 166, 170, 172, 175, 178, 181, 185], '#3dd68c');
  drawSpark($('#sparkVisit'), [2.9, 3.1, 3.0, 3.3, 3.2, 3.5, 3.4, 3.6, 3.7, 3.65, 3.75, 3.83], '#5b8cff');
}

/* ===== Init ===== */
(function init(){
  bindEvents();
  renderLegend();
  renderFunnel();
  renderRisk('');
  renderChannels();
  setRing($('#ringNrr'), 10);
  setRing($('#goalRingFg'), 81);
  const startDraws = () => { drawHero(true); drawSparks(); };
  requestAnimationFrame(() => requestAnimationFrame(startDraws));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => setTimeout(() => drawHero(false), 60));
})();
