'use strict';
/* ===== Nimbra SPA clone — slide-pill navigation, as in the reel ===== */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const fmt$ = v => '$' + Math.round(v).toLocaleString('en-US');
const trim1 = v => (Math.round(v * 10) / 10).toString().replace(/\.0$/, '');
function fmtK(v){
  if (v >= 10000) return '$' + Math.round(v / 1000) + 'k';
  if (v >= 1000) return '$' + trim1(v / 1000) + 'k';
  return '$' + Math.round(v);
}
function fmtAxis(v){
  if (v === 0) return '$0';
  if (v >= 1000) return '$' + trim1(v / 1000) + 'k';
  return '$' + Math.round(v);
}
const fmtStep = v => v >= 1000 ? trim1(v / 1000) + 'k' : String(Math.round(v));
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
const OVERVIEW_FUNNELS = {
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

/* --- Funnels page data --- */
const SAVED_FUNNELS = [
  {key:'visit',      name:'Visit to paid',     rate:'3.83%', pill:'↑ 2.6%', meta:'5 steps · 30 days', steps:[48000, 9600, 4400, 2800, 1800]},
  {key:'onboarding', name:'Onboarding',        rate:'41%',   pill:'↑ 9.9%', meta:'5 steps · 14 days', steps:[12400, 9800, 7100, 5900, 5084]},
  {key:'practice',   name:'Practice to Group', rate:'4.7%',  pill:'↑ 0.8%', meta:'3 steps · 90 days', steps:[2140, 620, 101]},
  {key:'recall',     name:'Recall campaign',   rate:'17%',   pill:'↑ 3.1%', meta:'4 steps · 30 days', steps:[8900, 5200, 3100, 1513]},
];
const FUNNEL_PAGES = {
  visit: {
    title:'Visit to paid', sub:'From the first visit to the pricing page to a paid plan',
    labels:['Visited pricing', 'Started trial', 'Booked a patient', 'Invited the team', 'Paid'],
    descs:['Clinics that viewed a pricing page in the last 30 days', 'Clinics that started a trial, any channel', 'Clinics whose first patient booking came through the trial', 'Clinics that invited at least one teammate', 'Clinics that converted to a paid plan'],
    overall:'18.9%', lastNote:'Last period 17.3% · Started 50.2k last period', factors:[0.98, 1.04, 0.95, 1.02, 0.97],
  },
  onboarding: {
    title:'Onboarding', sub:'From signup to a fully set-up practice',
    labels:['Signed up', 'Verified practice', 'Added team', 'Connected diary', 'Went live'],
    descs:['Clinics that created an account', 'Clinics that completed identity checks', 'Clinics that invited at least one teammate', 'Clinics that connected their diary', 'Clinics fully set up and seeing patients'],
    overall:'41.0%', lastNote:'Last period 36.8% · Started 13.1k last period', factors:[1.02, 0.99, 1.03, 0.97, 1.0],
  },
  practice: {
    title:'Practice to Group', sub:'From a single-site plan to a multi-site group',
    labels:['Practice plan', 'Multi-site', 'Group activated'],
    descs:['Clinics on a Practice plan', 'Clinics that added a second site', 'Clinics upgraded to a Group plan'],
    overall:'4.7%', lastNote:'Last period 4.1% · Started 2.3k last period', factors:[1.01, 0.96, 0.94],
  },
  recall: {
    title:'Recall campaign', sub:'From email send to a reactivated patient',
    labels:['Sent', 'Opened', 'Booked', 'Returned'],
    descs:['Recall emails sent to patients due a check-up', 'Emails opened at least once', 'Patients who booked after the email', 'Patients who attended their appointment'],
    overall:'17.0%', lastNote:'Last period 15.2% · Sent 8.1k last period', factors:[0.97, 1.02, 0.99, 1.01],
  },
};
const CHANNEL_FACTORS = {
  organic:   [0.44, 0.48, 0.48, 0.46, 0.46],
  paid:      [0.29, 0.28, 0.27, 0.26, 0.26],
  referrals: [0.13, 0.16, 0.16, 0.16, 0.17],
  suppliers: [0.09, 0.06, 0.06, 0.07, 0.07],
  direct:    [0.05, 0.02, 0.03, 0.05, 0.04],
};

/* --- Campaigns results data --- */
const RES_STEPS = [
  {label:'Sent', val:4100, show:'4.1k', of:'100% of start'},
  {label:'Opened', val:2400, show:'2.4k', of:'58% of start'},
  {label:'Clicked', val:610, show:'610', of:'15% of start'},
  {label:'Converted', val:38, show:'38', of:'0.9% of start'},
];
const RES_FACTORS = [0.95, 0.93, 0.90, 0.88];
const REV_CAMPAIGNS = [
  {label:'Autumn referral bonus', v:8940},
  {label:'VAT change notice', v:1720},
  {label:'Recall season', v:1122},
  {label:'Card update reminder', v:640},
  {label:'Connect diary', v:486},
  {label:'Deposits launch', v:0},
];

/* --- Cohorts data --- */
const COHORTS = [
  {label:'Nov 2025', clinics:181, rate:1.80}, {label:'Dec 2025', clinics:104, rate:2.00},
  {label:'Jan 2026', clinics:98,  rate:2.15}, {label:'Feb 2026', clinics:117, rate:1.95},
  {label:'Mar 2026', clinics:143, rate:2.10}, {label:'Apr 2026', clinics:131, rate:2.25},
  {label:'May 2026', clinics:162, rate:1.70}, {label:'Jun 2026', clinics:124, rate:1.90},
  {label:'Jul 2026', clinics:136, rate:2.05}, {label:'Aug 2026', clinics:149, rate:2.20},
  {label:'Sep 2026', clinics:171, rate:2.35}, {label:'Oct 2026', clinics:205, rate:2.50},
];
function cohortValue(ci, m){
  if (m === 0) return 100;
  const c = COHORTS[ci];
  let v = 100 - 8.2 - (m - 1) * c.rate - (m > 5 ? (m - 5) * 0.3 : 0);
  v += Math.round(Math.sin(ci * 12.9898 + m * 78.233) * 2);
  return Math.max(70, Math.min(97, Math.round(v)));
}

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
function drawSparks(){
  drawSpark($('#sparkClinics'), [152, 155, 158, 160, 164, 166, 170, 172, 175, 178, 181, 185], '#3dd68c');
  drawSpark($('#sparkVisit'), [2.9, 3.1, 3.0, 3.3, 3.2, 3.5, 3.4, 3.6, 3.7, 3.65, 3.75, 3.83], '#5b8cff');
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
function countUp(el, end, fmt, dur = 950){
  if (!el) return;
  const t0 = performance.now();
  const step = now => {
    const t = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - t, 3);
    el.textContent = fmt(end * e);
    if (t < 1) requestAnimationFrame(step);
    else el.textContent = fmt(end);
  };
  requestAnimationFrame(step);
}
function animateOverviewNumbers(){
  countUp($('#heroBig'), 48785, v => '$' + Math.round(v).toLocaleString('en-US'));
  countUp($('#kpiClinics'), 185, v => String(Math.round(v)));
  countUp($('#kpiNrr'), 110.5, v => v.toFixed(1) + '%');
  countUp($('#kpiVisit'), 3.83, v => v.toFixed(2) + '%');
}

/* ===== Overview funnel ===== */
let funnelKey = 'all';
function renderFunnel(){
  const f = OVERVIEW_FUNNELS[funnelKey];
  const s1 = f.steps[0];
  $('#funnelSteps').innerHTML = FUNNEL_LABELS_ALL.map((label, i) =>
    '<div class="fstep"><div class="flabel">' + (i + 1) + '. ' + label + '</div>' +
    '<div class="fval">' + fmtStep(f.steps[i]) + '</div>' +
    '<div class="fof">' + Math.round(f.steps[i] / s1 * 100) + '% of start</div></div>'
  ).join('');
  const plotH = 148;
  const heights = f.steps.map(s => Math.max(8, plotH * s / s1));
  const ghostFactors = [0.93, 0.89, 0.92, 0.90];
  let html = f.steps.map((s, i) =>
    '<div class="fcol"><div class="fbar-ghost" style="height:' + Math.round(heights[i] * ghostFactors[i]) + 'px"></div>' +
    '<div class="fbar" data-h="' + Math.round(heights[i]) + '" style="height:6px"></div></div>'
  ).join('');
  const chips = f.chips || [1, 2, 3].map(i => (f.steps[i] / f.steps[i - 1] * 100).toFixed(1) + '%');
  for (let i = 0; i < 3; i++){
    const bottom = Math.round((heights[i] + heights[i + 1]) / 2 * 0.55 + 14);
    html += '<span class="conv-chip" style="left:' + (25 + i * 25) + '%;bottom:' + bottom + 'px">' + chips[i] + '</span>';
  }
  $('#funnelBars').innerHTML = html;
  $('#funnelTotal').textContent = f.total || (f.steps[3] / s1 * 100).toFixed(1) + '%';
  $$('#funnelTabs .seg-tab').forEach(b => b.classList.toggle('active', b.dataset.fn === funnelKey));
  animateBars('#funnelBars .fbar');
}
const FUNNEL_LABELS_ALL = ['Started trial', 'Booked a patient', 'Invited the team', 'Paid'];
function animateBars(sel){
  $$(sel).forEach(el => {
    const target = el.dataset.h;
    if (!target) return;
    requestAnimationFrame(() => requestAnimationFrame(() => { el.style.height = target + 'px'; }));
  });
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

/* ===== Channels (overview) ===== */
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

/* ===== Funnels page ===== */
let fnKey = 'visit', fnChannel = 'all', fnGhost = true, fnStep = 1;
function fnStepsData(){
  const base = SAVED_FUNNELS.find(f => f.key === fnKey).steps;
  const fac = CHANNEL_FACTORS[fnChannel];
  if (!fac) return [...base];
  return base.map((v, i) => Math.max(1, Math.round(v * fac[Math.min(i, fac.length - 1)])));
}
function renderSavedList(){
  $('#savedList').innerHTML = SAVED_FUNNELS.map(f => {
    const bars = f.steps.map((s, i) => {
      const hgt = Math.max(18, Math.round(100 * s / f.steps[0]));
      return '<i style="height:' + hgt + '%"></i>';
    }).join('');
    return '<button type="button" class="saved-item' + (f.key === fnKey ? ' active' : '') + '" data-funnel="' + f.key + '">' +
      '<span class="saved-top"><span class="saved-name">' + f.name + '</span><span class="saved-rate">' + f.rate + '</span></span>' +
      '<span class="saved-sub">' + f.meta + ' <span class="delta-pill up sm">' + f.pill + '</span></span>' +
      '<span class="mini-bars">' + bars + '</span>' +
    '</button>';
  }).join('');
}
function renderStepDetail(steps){
  const pg = FUNNEL_PAGES[fnKey];
  const i = Math.min(fnStep, steps.length - 1);
  const s1 = steps[0];
  $('#stepDetailTitle').textContent = (i + 1) + '. ' + pg.labels[i];
  $('#stepDetailSub').textContent = pg.descs[i];
  $('#stepDetailVal').textContent = fmtStep(steps[i]);
  $('#stepDetailFill').style.width = (s1 ? steps[i] / s1 * 100 : 0) + '%';
  $('#stepDetailNote').textContent = (s1 ? (steps[i] / s1 * 100).toFixed(1) : '0.0') + '% of the ' + fmtStep(s1) + ' at the start';
  $$('#fnBars .fcol').forEach((c, ci) => c.classList.toggle('sel', ci === i));
}
function renderFunnelPage(animate = true){
  const pg = FUNNEL_PAGES[fnKey];
  const steps = fnStepsData();
  const s1 = steps[0];
  $('#fnTitle').textContent = pg.title;
  $('#fnSub').textContent = pg.sub;
  $('#fnOverall').textContent = fnChannel === 'all' ? pg.overall : (steps[steps.length - 1] / Math.max(1, steps[1] || steps[0]) * 100).toFixed(1) + '%';
  $('#fnLastNote').textContent = pg.lastNote;
  $('#fnSteps').innerHTML = pg.labels.map((label, i) =>
    '<div class="fstep"><div class="flabel">' + (i + 1) + '. ' + label + '</div>' +
    '<div class="fval">' + fmtStep(steps[i]) + '</div>' +
    '<div class="fof">' + (s1 ? Math.round(steps[i] / s1 * 100) : 0) + '% of start</div></div>'
  ).join('');
  $('#fnSteps').style.gridTemplateColumns = 'repeat(' + steps.length + ',1fr)';
  const plotH = 178;
  const heights = steps.map(s => Math.max(9, plotH * s / s1));
  let html = steps.map((s, i) => {
    const gh = Math.round(heights[i] * (pg.factors[i] || 0.95));
    return '<div class="fcol" data-step="' + i + '"><div class="fbar-ghost" style="height:' + gh + 'px"></div>' +
      '<div class="fbar" data-h="' + Math.round(heights[i]) + '" style="height:' + (animate ? 6 : Math.round(heights[i])) + 'px"></div></div>';
  }).join('');
  const n = steps.length;
  for (let i = 0; i < n - 1; i++){
    const conv = steps[i] ? (steps[i + 1] / steps[i] * 100).toFixed(1) + '%' : '0.0%';
    const centers = 100 / n;
    const leftPct = centers * (i + 1);
    const bottom = Math.round((heights[i] + heights[i + 1]) / 2 * 0.5 + 12);
    html += '<span class="conv-chip" style="left:' + leftPct + '%;bottom:' + bottom + 'px">' + conv + '</span>';
  }
  const barsEl = $('#fnBars');
  barsEl.style.gridTemplateColumns = 'repeat(' + n + ',1fr)';
  barsEl.innerHTML = html;
  barsEl.classList.toggle('no-ghost', !fnGhost);
  if (animate) animateBars('#fnBars .fbar');
  renderStepDetail(steps);
  $$('#savedList .saved-item').forEach(b => b.classList.toggle('active', b.dataset.funnel === fnKey));
  $$('#fnChips .chip-filter').forEach(b => b.classList.toggle('active', b.dataset.ch === fnChannel));
}

/* ===== Campaigns results ===== */
function renderResSteps(){
  $('#resSteps').innerHTML = RES_STEPS.map((s, i) =>
    '<div class="fstep"><div class="flabel">' + (i + 1) + '. ' + s.label + '</div>' +
    '<div class="fval">' + s.show + '</div>' +
    '<div class="fof">' + s.of + '</div></div>'
  ).join('');
}
function renderResBars(animate = true){
  const plotH = 178, s1 = RES_STEPS[0].val;
  const heights = RES_STEPS.map(s => Math.max(8, plotH * s.val / s1));
  let html = RES_STEPS.map((s, i) =>
    '<div class="fcol"><div class="fbar-ghost" style="height:' + Math.round(heights[i] * RES_FACTORS[i]) + 'px"></div>' +
    '<div class="fbar" data-h="' + Math.round(heights[i]) + '" style="height:' + (animate ? 6 : Math.round(heights[i])) + 'px"></div></div>'
  ).join('');
  for (let i = 0; i < 3; i++){
    const conv = (RES_STEPS[i + 1].val / RES_STEPS[i].val * 100).toFixed(1) + '%';
    const bottom = Math.round((heights[i] + heights[i + 1]) / 2 * 0.5 + 12);
    html += '<span class="conv-chip" style="left:' + (25 + i * 25) + '%;bottom:' + bottom + 'px">' + conv + '</span>';
  }
  $('#resBars').innerHTML = html;
  if (animate) animateBars('#resBars .fbar');
}
function renderRevBars(animate = true){
  const maxV = Math.max(...REV_CAMPAIGNS.map(c => c.v));
  $('#revBars').innerHTML = REV_CAMPAIGNS.map(c =>
    '<div class="rev-col">' +
      '<span class="rev-val">' + (c.v ? fmt$(c.v) : '—') + '</span>' +
      '<div class="rev-bar" data-h="' + (c.v / maxV * 100) + '" style="height:' + (animate ? 1 : c.v / maxV * 100) + '%"></div>' +
      '<span class="rev-label">' + c.label + '</span>' +
    '</div>'
  ).join('');
  if (animate){
    requestAnimationFrame(() => requestAnimationFrame(() => {
      $$('#revBars .rev-bar').forEach(el => { el.style.height = el.dataset.h + '%'; });
    }));
  }
}

/* ===== Cohorts heatmap ===== */
let cohortMode = 'clinics';
function renderCohorts(){
  const head = ['Cohort', 'Clinics'];
  for (let m = 0; m < 12; m++) head.push('M' + m);
  $('#heatHead').innerHTML = head.map(h => '<th>' + h + '</th>').join('');
  $('#heatBody').innerHTML = COHORTS.map((c, ci) => {
    const cells = [];
    const n = 12 - ci;
    for (let m = 0; m < n; m++){
      const v = cohortValue(ci, m);
      const alpha = (0.22 + 0.78 * Math.max(0, Math.min(1, (v - 70) / 30))).toFixed(2);
      const text = cohortMode === 'clinics'
        ? v
        : fmtK(c.clinics * (v / 100) * 83);
      cells.push('<td><span class="heat-cell" style="--a:' + alpha + '">' + text + '</span></td>');
    }
    return '<tr data-row="' + ci + '">' +
      '<td class="heat-label">' + c.label + '</td>' +
      '<td class="heat-clinics">' + c.clinics + '</td>' +
      cells.join('') +
    '</tr>';
  }).join('');
}

/* ===== Slide-pill navigation (mirrors the reel's motion.ts) ===== */
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const navEl = $('#sideNav'), pillEl = $('#navPill');
let pillRect = null, pillRaf = null;
function edgesOf(el){
  return {l: el.offsetLeft, t: el.offsetTop, r: el.offsetLeft + el.offsetWidth, b: el.offsetTop + el.offsetHeight};
}
function placePill(e){
  pillEl.style.opacity = '1';
  pillEl.style.left = e.l + 'px';
  pillEl.style.top = e.t + 'px';
  pillEl.style.width = Math.max(0, e.r - e.l) + 'px';
  pillEl.style.height = Math.max(0, e.b - e.t) + 'px';
}
function slidePill(target, instant){
  if (!target) return;
  const to = edgesOf(target);
  if (instant || !pillRect){ pillRect = {...to}; placePill(pillRect); return; }
  const from = {...pillRect};
  const dy = to.t - from.t, dx = to.l - from.l;
  const vertical = Math.abs(dy) >= Math.abs(dx);
  let leadK, trailK;
  if (vertical){ leadK = dy >= 0 ? 'b' : 't'; }
  else { leadK = dx >= 0 ? 'r' : 'l'; }
  trailK = {l:'r', r:'l', t:'b', b:'t'}[leadK];
  const DUR_LEAD = 360, DUR_TRAIL = 550; /* gsap.to lead .36 power3.out · trail .55 power3.inOut */
  const start = performance.now();
  cancelAnimationFrame(pillRaf);
  const step = now => {
    const elapsed = now - start;
    const tLead = easeOutCubic(Math.min(1, elapsed / DUR_LEAD));
    const tTrail = easeInOutCubic(Math.min(1, elapsed / DUR_TRAIL));
    const cur = {};
    for (const k of ['l', 't', 'r', 'b']){
      const tt = k === leadK ? tLead : tTrail;
      cur[k] = from[k] + (to[k] - from[k]) * tt;
    }
    pillRect = cur;
    placePill(cur);
    if (elapsed < DUR_TRAIL) pillRaf = requestAnimationFrame(step);
    else { pillRect = {...to}; placePill(pillRect); }
  };
  pillRaf = requestAnimationFrame(step);
}
function setCrumb(parts){
  $('#crumb').innerHTML = parts.map((p, i, a) =>
    (i === a.length - 1 ? '<strong>' + p + '</strong>' : '<span>' + p + '</span>')
  ).join('<svg class="ic ic-sm"><use href="#i-chevr"/></svg>');
}
function crumbFor(btn, campSub){
  const page = btn.dataset.page;
  if (page === 'campaigns') return ['Operations', 'Campaigns', campSub === 'results' ? 'Results' : 'Board'];
  if (btn.dataset.crumb) return btn.dataset.crumb.split('|');
  return [btn.dataset.parent || '', btn.dataset.stub || ''];
}

/* ===== Page navigation ===== */
let currentPage = 'overview';
let campView = 'board';
function placeCampUnderline(animate = true){
  const tab = $('#campTabs .text-tab[data-view="' + campView + '"]');
  const u = $('#campUnderline');
  if (!tab || !u) return;
  if (!animate) u.style.transition = 'none';
  u.style.left = tab.offsetLeft + 'px';
  u.style.width = tab.offsetWidth + 'px';
  if (!animate) requestAnimationFrame(() => { u.style.transition = ''; });
}
function showCampView(view){
  campView = view;
  $$('#campTabs .text-tab').forEach(t => t.classList.toggle('active', t.dataset.view === view));
  $('#campBoard').classList.toggle('active', view === 'board');
  $('#campResults').classList.toggle('active', view === 'results');
  placeCampUnderline();
  const btn = $$('#sideNav .nav-item').find(b => b.dataset.page === 'campaigns');
  if (btn) setCrumb(crumbFor(btn, view));
  if (view === 'results') requestAnimationFrame(() => { renderResBars(true); renderRevBars(true); });
}
function navigate(btn){
  const page = btn.dataset.page;
  slidePill(btn);
  $$('#sideNav .nav-item').forEach(b => b.classList.toggle('active', b === btn));
  if (page === 'stub'){
    $('#stubTitle').textContent = btn.dataset.stub;
    $('#stubCardTitle').textContent = btn.dataset.stub;
    $('#stubSub').textContent = btn.dataset.parent;
  }
  $$('.page').forEach(p => p.classList.remove('active'));
  document.querySelector('.page[data-page="' + page + '"]').classList.add('active');
  currentPage = page;
  setCrumb(crumbFor(btn, campView));
  if (page === 'campaigns') requestAnimationFrame(() => placeCampUnderline(false));
  window.scrollTo({top: 0, behavior: 'auto'});
  if (page === 'overview'){
    animateOverviewNumbers();
    requestAnimationFrame(() => { drawHero(true); drawSparks(); });
  }
  if (page === 'funnels') requestAnimationFrame(() => {
    $$('#fnBars .fbar').forEach(el => { el.style.height = '6px'; });
    animateBars('#fnBars .fbar');
  });
  if (page === 'campaigns' && campView === 'results') requestAnimationFrame(() => { renderResBars(true); renderRevBars(true); });
}
function navToPage(page){
  const btn = $$('#sideNav .nav-item').find(b => b.dataset.page === page);
  if (btn) navigate(btn);
}

/* ===== Export ===== */
function doExport(){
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
}
function insightToast(){
  toast('5 new insights — 24 clinics need a look · Trial-to-paid is up 6.0% · Enterprise expansion is lifting retention');
}

/* ===== Events ===== */
function bindEvents(){
  /* Sidebar navigation */
  $$('#sideNav .nav-item').forEach(btn => {
    btn.addEventListener('click', () => navigate(btn));
  });
  /* Overview */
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
  $('#exportBtn').addEventListener('click', doExport);
  $('#insightsBtn').addEventListener('click', insightToast);
  $('#openFunnelBtn').addEventListener('click', () => navToPage('funnels'));
  $('#viewAllBtn').addEventListener('click', () => toast('Showing the 6 highest-risk clinics of 24'));
  $('#streamBtn').addEventListener('click', () => toast('Live stream is illustrative in this demo clone'));
  $('#reportBtn').addEventListener('click', () => toast('The full report builder is part of the full template'));
  /* Search */
  const search = $('#searchInput');
  search.addEventListener('input', () => renderRisk(search.value));
  search.addEventListener('keydown', e => {
    if (e.key === 'Enter'){
      e.preventDefault();
      if (currentPage !== 'overview') navToPage('overview');
      setTimeout(() => $('#riskCard').scrollIntoView({behavior: 'smooth'}), 60);
    }
  });
  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k'){ e.preventDefault(); search.focus(); search.select(); }
  });
  /* Topbar */
  $('#newBtn').addEventListener('click', () => toast('Creation flows are part of the full template — this page is the demo clone'));
  $('#bellBtn').addEventListener('click', () => {
    if (currentPage !== 'overview') navToPage('overview');
    setTimeout(() => $('#riskCard').scrollIntoView({behavior: 'smooth'}), 60);
  });
  const accents = ['blue', 'violet', 'teal'];
  $('#accentBtn').addEventListener('click', () => {
    const cur = document.documentElement.dataset.accent || 'blue';
    const next = accents[(accents.indexOf(cur) + 1) % accents.length];
    document.documentElement.dataset.accent = next;
    toast('Background glow: ' + next);
  });
  /* Funnels page */
  $('#funnelsExportBtn').addEventListener('click', doExport);
  $('#headlineBtn').addEventListener('click', () => toast('Visit to paid is the headline funnel — 3.83% over 30 days'));
  $('#savedList').addEventListener('click', e => {
    const item = e.target.closest('.saved-item'); if (!item) return;
    fnKey = item.dataset.funnel;
    fnChannel = 'all';
    fnStep = 1;
    renderSavedList();
    renderFunnelPage(true);
  });
  $('#fnChips').addEventListener('click', e => {
    const chip = e.target.closest('.chip-filter'); if (!chip) return;
    fnChannel = chip.dataset.ch;
    renderFunnelPage(true);
  });
  $('#ghostToggle').addEventListener('click', function(){
    fnGhost = !fnGhost;
    this.classList.toggle('on', fnGhost);
    this.setAttribute('aria-checked', fnGhost);
    $('#fnBars').classList.toggle('no-ghost', !fnGhost);
  });
  $('#fnBars').addEventListener('click', e => {
    const col = e.target.closest('.fcol'); if (!col) return;
    fnStep = +col.dataset.step;
    renderStepDetail(fnStepsData());
  });
  /* Campaigns */
  $('#campTabs').addEventListener('click', e => {
    const tab = e.target.closest('.text-tab'); if (!tab) return;
    showCampView(tab.dataset.view);
  });
  $('#newCampaignBtn').addEventListener('click', () => toast('Campaign creation is part of the full template'));
  /* Cohorts */
  $('#cohortMode').addEventListener('click', e => {
    const b = e.target.closest('.seg-tab'); if (!b) return;
    cohortMode = b.dataset.mode;
    $$('#cohortMode .seg-tab').forEach(x => x.classList.toggle('active', x === b));
    renderCohorts();
  });
  $('#heatBody').addEventListener('click', e => {
    const row = e.target.closest('tr[data-row]'); if (!row) return;
    const table = $('#heatTable');
    const wasSel = row.classList.contains('sel');
    $$('#heatBody tr').forEach(r => r.classList.remove('sel'));
    table.classList.toggle('traced', !wasSel);
    if (!wasSel) row.classList.add('sel');
  });
  $('#csvBtn').addEventListener('click', () => {
    const rows = [['Cohort', 'Clinics', ...Array.from({length: 12}, (_, m) => 'M' + m)]];
    COHORTS.forEach((c, ci) => {
      const cells = [];
      for (let m = 0; m < 12 - ci; m++) cells.push(cohortValue(ci, m));
      rows.push([c.label, c.clinics, ...cells]);
    });
    const csv = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], {type: 'text/csv'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'nimbra-cohorts.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Cohorts exported as CSV');
  });
  $('#saveReportsBtn').addEventListener('click', () => toast('Saved to Reports (demo clone)'));
  /* Resize */
  let rzTimer = null;
  const onResize = () => {
    const active = $('#sideNav .nav-item.active');
    if (active) slidePill(active, true);
    placeCampUnderline(false);
    drawHero(false);
    drawSparks();
  };
  window.addEventListener('resize', () => { clearTimeout(rzTimer); rzTimer = setTimeout(onResize, 160); });
  if ('ResizeObserver' in window){
    const ro = new ResizeObserver(() => { clearTimeout(rzTimer); rzTimer = setTimeout(onResize, 120); });
    const box = $('#chartBox');
    if (box) ro.observe(box);
  }
}

/* ===== Init ===== */
(function init(){
  /* staggered card entrances per page */
  $$('.page').forEach(pg => {
    pg.querySelectorAll('.card, .camp-card, .saved-item, .cohort-kpi').forEach((el, i) => {
      el.style.animationDelay = Math.min(420, i * 55) + 'ms';
    });
  });
  bindEvents();
  setCrumb(['Nimbra', 'Overview']);
  renderLegend();
  renderFunnel();
  renderRisk('');
  renderChannels();
  renderSavedList();
  renderFunnelPage(false);
  renderResSteps();
  renderResBars(false);
  renderRevBars(false);
  renderCohorts();
  setRing($('#ringNrr'), 10);
  setRing($('#goalRingFg'), 81);
  const startDraws = () => {
    const active = $('#sideNav .nav-item.active');
    if (active) slidePill(active, true);
    animateOverviewNumbers();
    drawHero(true);
    drawSparks();
    placeCampUnderline(false);
  };
  requestAnimationFrame(() => requestAnimationFrame(startDraws));
  window.addEventListener('load', () => setTimeout(startDraws, 50));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => setTimeout(() => drawHero(false), 60));
})();
