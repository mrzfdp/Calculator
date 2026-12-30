/* ===== Nimbra — revenue analytics dashboard (reel clone, live demo data) ===== */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

/* ---------- formatting helpers ---------- */
const fmtInt = v => Math.round(v).toLocaleString('en-US');
const money = v => '$' + fmtInt(v);
function fmtK(v){
  if (v >= 10000){ const k = Math.round(v / 1000); return k + 'k'; }
  if (v >= 1000){ const k = Math.round(v / 100) / 10; return (Number.isInteger(k) ? k : k.toFixed(1)) + 'k'; }
  return String(Math.round(v));
}
const trim1 = v => (Number.isInteger(Math.round(v * 10) / 10) ? String(Math.round(v)) : (Math.round(v * 10) / 10).toFixed(1));
function fmtAxis(v){ return v >= 1000 ? '$' + (v / 1000) + 'k' : '$' + v; }
function compactNum(v){
  if (v >= 1e6) return (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
  if (v >= 1e3) return Math.round(v / 1e3) + 'k';
  return String(Math.round(v));
}
function mulberry(seed){
  let a = seed >>> 0;
  return function(){
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

function toast(msg, ms = 4200){
  const box = $('#toasts');
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = msg;
  box.appendChild(el);
  setTimeout(() => { el.classList.add('hide'); setTimeout(() => el.remove(), 320); }, ms);
}
function download(name, text){
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], {type: 'text/csv;charset=utf-8'}));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 800);
}
function loadJSON(key, fallback){
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch(e){ return fallback; }
}
function saveJSON(key, val){ try { localStorage.setItem(key, JSON.stringify(val)); } catch(e){} }

/* ---------- canvas helpers ---------- */
function fitCanvas(cv){
  if (!cv || !cv.clientWidth) return null;
  const dpr = window.devicePixelRatio || 1;
  const w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)){
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  }
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return {ctx, w, h};
}
function smoothPath(ctx, pts){
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 0; i < pts.length - 1; i++){
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    ctx.bezierCurveTo(
      p1.x + (p2.x - p0.x) / 6, p1.y + (p2.y - p0.y) / 6,
      p2.x - (p3.x - p1.x) / 6, p2.y - (p3.y - p1.y) / 6,
      p2.x, p2.y
    );
  }
}
function drawSpark(cv, values, color){
  const f = fitCanvas(cv); if (!f) return;
  const {ctx, w, h} = f;
  ctx.clearRect(0, 0, w, h);
  const min = Math.min(...values), max = Math.max(...values), span = (max - min) || 1;
  const pad = span * 0.18;
  const pts = values.map((v, i) => ({
    x: (i / (values.length - 1)) * (w - 4) + 2,
    y: h - 4 - ((v - (min - pad)) / (span + pad * 2)) * (h - 8)
  }));
  ctx.beginPath(); smoothPath(ctx, pts);
  ctx.lineTo(pts[pts.length - 1].x, h); ctx.lineTo(pts[0].x, h); ctx.closePath();
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, color + '3d'); g.addColorStop(1, color + '00');
  ctx.fillStyle = g; ctx.fill();
  ctx.beginPath(); smoothPath(ctx, pts);
  ctx.strokeStyle = color; ctx.lineWidth = 1.8; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
  const last = pts[pts.length - 1];
  ctx.beginPath(); ctx.arc(last.x, last.y, 2.6, 0, Math.PI * 2);
  ctx.fillStyle = color; ctx.fill();
}
function setRing(fgEl, frac){
  if (!fgEl) return;
  const r = +fgEl.getAttribute('r');
  const c = 2 * Math.PI * r;
  fgEl.style.strokeDasharray = c;
  fgEl.style.strokeDashoffset = c * (1 - Math.max(0, Math.min(1, frac)));
}
function countUp(el, end, fmt, dur = 950){
  if (!el) return;
  const start = performance.now();
  const step = now => {
    const t = Math.min(1, (now - start) / dur);
    el.textContent = fmt(end * easeOutCubic(t));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* Generic line chart: opts {lines:[{data,color,dashed,width,fill}], yMin,yMax,yTicks,xLabels,hover} */
function drawLineChart(cv, opts){
  const f = fitCanvas(cv); if (!f) return;
  const {ctx, w, h} = f;
  ctx.clearRect(0, 0, w, h);
  const L = opts.padL ?? 46, R = 14, T = 10, B = 26;
  const iw = w - L - R, ih = h - T - B;
  const yMin = opts.yMin, yMax = opts.yMax;
  const X = i => L + (i / (opts.xLabels.length - 1)) * iw;
  const Y = v => T + (1 - (v - yMin) / (yMax - yMin)) * ih;
  ctx.font = '11px Inter, sans-serif';
  opts.yTicks.forEach(t => {
    ctx.strokeStyle = 'rgba(147,183,255,.08)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(L, Y(t)); ctx.lineTo(L + iw, Y(t)); ctx.stroke();
    ctx.fillStyle = '#5d7597'; ctx.textAlign = 'right';
    ctx.fillText(opts.yFmt ? opts.yFmt(t) : t, L - 9, Y(t) + 4);
  });
  ctx.textAlign = 'center'; ctx.fillStyle = '#5d7597';
  opts.xLabels.forEach((lb, i) => { if (opts.skipX && i % opts.skipX) return; ctx.fillText(lb, X(i), h - 8); });
  const clipP = opts.progress ?? 1;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, L + iw * clipP + 2, h); ctx.clip();
  opts.lines.forEach(ln => {
    const pts = ln.data.map((v, i) => ({x: X(i), y: Y(v)}));
    if (ln.fill){
      ctx.beginPath(); smoothPath(ctx, pts);
      ctx.lineTo(pts[pts.length - 1].x, Y(yMin)); ctx.lineTo(pts[0].x, Y(yMin)); ctx.closePath();
      const g = ctx.createLinearGradient(0, T, 0, T + ih);
      g.addColorStop(0, ln.fill); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fill();
    }
    ctx.beginPath(); smoothPath(ctx, pts);
    ctx.strokeStyle = ln.color; ctx.lineWidth = ln.width || 2;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (ln.dashed) ctx.setLineDash([5, 5]);
    ctx.stroke(); ctx.setLineDash([]);
    if (ln.fill){
      const last = pts[pts.length - 1];
      ctx.beginPath(); ctx.arc(last.x, last.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = ln.color; ctx.fill();
      ctx.beginPath(); ctx.arc(last.x, last.y, 3, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.2; ctx.stroke();
    }
  });
  if (opts.hoverIdx != null && opts.hoverIdx >= 0){
    const hx = X(opts.hoverIdx);
    ctx.strokeStyle = 'rgba(190,215,255,.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(hx, T); ctx.lineTo(hx, T + ih); ctx.stroke();
    opts.lines.forEach(ln => {
      if (ln.dashed) return;
      ctx.beginPath(); ctx.arc(hx, Y(ln.data[opts.hoverIdx]), 4, 0, Math.PI * 2);
      ctx.fillStyle = ln.color; ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4; ctx.stroke();
    });
  }
  ctx.restore();
}

/* ---------- state ---------- */
const state = {
  heroMetric: 'mrr', heroProgress: 1, heroHover: -1,
  ovFunnelTab: 'all',
  fnId: 'trial', fnChannel: 'all', fnStep: 1, fnGhost: true,
  campView: 'board', resId: 'recall',
  cohortMode: 'clinics', cohortSel: 3,
  accView: 'all', accShown: 25, usersShown: 25,
  actCat: 'all', actLimit: 40,
  segEditId: null, segDraft: [],
  rbId: null,
  currentPage: 'overview'
};

/* ---------- datasets (from the live demo) ---------- */
const MONTHS12 = ['Nov','Dec','Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct'];
const PLAN_COLORS = {Solo:'#34d399', Practice:'#5b8cff', Group:'#2dd4bf', Enterprise:'#f5a623'};
const HERO = {
  mrr: {
    Solo:       [3900,4050,4200,4350,4500,4650,4800,4950,5100,5250,5400,5478],
    Practice:   [11800,12250,12700,13100,13550,13950,14400,14850,15300,15800,16650,17500],
    Group:      [9200,9550,9900,10200,10550,10900,11250,11600,11950,12300,12550,12781],
    Enterprise: [9800,10100,10450,10800,11150,11500,11850,12200,12550,12900,13000,13026]
  },
  new:     [410,455,520,480,560,610,540,590,640,585,620,645],
  churned: [300,340,290,360,310,395,340,370,350,410,380,435]
};
const BY_CHANNEL = [
  {key:'referrals', label:'Clinic referrals', started:8678, finished:442, conv:5.09},
  {key:'suppliers', label:'Dental suppliers', started:5303, finished:230, conv:4.34},
  {key:'direct', label:'Direct', started:4339, finished:176, conv:4.06},
  {key:'organic', label:'Organic search', started:18320, finished:686, conv:3.74},
  {key:'paid', label:'Paid search', started:11570, finished:312, conv:2.70}
];

/* ---------- slide-pill navigation (mirrors the reel's src/motion.ts) ---------- */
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
  let leadK;
  if (vertical){ leadK = dy >= 0 ? 'b' : 't'; }
  else { leadK = dx >= 0 ? 'r' : 'l'; }
  const trailK = {l:'r', r:'l', t:'b', b:'t'}[leadK];
  const DUR_LEAD = 360, DUR_TRAIL = 550; /* gsap lead .36 power3.out · trail .55 power3.inOut */
  const start = performance.now();
  cancelAnimationFrame(pillRaf);
  const step = now => {
    const elapsed = now - start;
    const tLead = easeOutCubic(Math.min(1, elapsed / DUR_LEAD));
    const tTrail = easeInOutCubic(Math.min(1, elapsed / DUR_TRAIL));
    const cur = {};
    for (const k of ['l','t','r','b']){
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
function placePillInstant(){
  const act = $('#sideNav .nav-item.active');
  if (act) slidePill(act, true);
}

/* ---------- router ---------- */
const NAVMAP = {overview:'overview', reports:'reports', repbuilder:'reports', funnels:'funnels', cohorts:'cohorts',
  insights:'insights', users:'users', accounts:'accounts', segments:'segments', segbuilder:'segments', segdetail:'segments',
  activity:'activity', integrations:'integrations', automations:'automations', autodetail:'automations',
  campaigns:'campaigns', teams:'teams', settings:'settings', billing:'billing'};
const PAGE_TITLES = {overview:'Overview', reports:'Reports', repbuilder:'Report builder', funnels:'Funnels', cohorts:'Cohorts',
  insights:'Insights', users:'Users', accounts:'Accounts', segments:'Segments', segbuilder:'Segment builder', segdetail:'Segment',
  activity:'Activity', integrations:'Integrations', automations:'Automations', autodetail:'Automation',
  campaigns:'Campaigns', teams:'Teams', settings:'Settings', billing:'Billing'};
const CRUMBS = {
  overview:['Overview'], reports:['Reports'], repbuilder:['Reports','Builder'],
  funnels:['Analytics','Funnels'], cohorts:['Analytics','Cohorts'], insights:['Analytics','Insights'],
  users:['Engagement','Users'], accounts:['Engagement','Accounts'],
  segments:['Engagement','Segments'], segbuilder:['Engagement','Segments','Builder'], segdetail:['Engagement','Segments'],
  activity:['Engagement','Activity'], integrations:['Operations','Integrations'],
  automations:['Operations','Automations'], autodetail:['Operations','Automations'],
  campaigns:['Operations','Campaigns'], teams:['Workspace','Teams'], settings:['Workspace','Settings'], billing:['Workspace','Billing']
};
function setCrumb(parts){
  $('#crumb').innerHTML = parts.map((p, i, a) =>
    (i === a.length - 1 ? '<strong>' + p + '</strong>' : '<span>' + p + '</span>')
  ).join('<svg class="ic ic-sm"><use href="#i-chevr"/></svg>');
}
function closeMenus(){
  $('#bellPanel').classList.remove('open');
  $('#newMenu').classList.remove('open');
}
const pageHooks = {};
function showPage(page, param){
  state.currentPage = page;
  const navKey = NAVMAP[page] || page;
  const btn = document.querySelector('#sideNav .nav-item[data-nav="' + navKey + '"]');
  $$('#sideNav .nav-item').forEach(b => b.classList.toggle('active', b === btn));
  if (btn) slidePill(btn);
  $$('.page').forEach(p => p.classList.remove('active'));
  const sec = document.querySelector('.page[data-page="' + page + '"]');
  if (sec) sec.classList.add('active');
  let crumbs = (CRUMBS[page] || ['Overview']).slice();
  if (page === 'campaigns') crumbs.push(state.campView === 'results' ? 'Results' : 'Board');
  if (page === 'accounts') crumbs.push(state.accView === 'risk' ? 'At risk' : 'All clinics');
  setCrumb(crumbs);
  document.title = 'Nimbra — ' + (PAGE_TITLES[page] || 'Overview');
  window.scrollTo({top: 0, behavior: 'auto'});
  closeMenus();
  requestAnimationFrame(() => { if (pageHooks[page]) pageHooks[page](param); });
}
function routeFromHash(){
  const h = (location.hash || '#/').replace(/^#\/?/, '');
  const parts = h.split('/').filter(Boolean);
  if (parts[0] === 'funnels'){ state.fnId = parts[1] || 'trial'; return showPage('funnels'); }
  if (parts[0] === 'campaigns'){
    state.campView = parts[1] === 'results' ? 'results' : 'board';
    return showPage('campaigns');
  }
  if (parts[0] === 'insights'){ return showPage('insights', parts[1] || null); }
  if (parts[0] === 'accounts'){
    state.accView = parts[1] === 'risk' ? 'risk' : 'all';
    renderAccountsTab();
    return showPage('accounts');
  }
  if (parts[0] === 'segments'){
    if (parts[1] === 'new') return showPage('segbuilder', null);
    if (parts[1] && parts[2] === 'edit') return showPage('segbuilder', parts[1]);
    if (parts[1]) return showPage('segdetail', parts[1]);
    return showPage('segments');
  }
  if (parts[0] === 'reports'){
    if (parts[1] === 'builder') return showPage('repbuilder', parts[2] || 'new');
    return showPage('reports');
  }
  if (parts[0] === 'automations'){
    if (parts[1]) return showPage('autodetail', parts[1]);
    return showPage('automations');
  }
  const valid = ['cohorts','users','activity','integrations','teams','settings','billing'];
  if (valid.includes(parts[0])) return showPage(parts[0]);
  return showPage('overview');
}

/* ---------- shared funnel widgets ---------- */
function renderSteps(container, steps, selected){
  container.innerHTML = steps.map((s, i) =>
    `<div class="fstep${i === selected ? ' sel' : ''}" data-i="${i}">
       <div class="flabel">${i + 1}. ${s.label}</div>
       <div class="fval">${s.display}</div>
       <div class="fof">${s.ofStart}</div>
     </div>`).join('');
}
function convChips(pcts){
  return pcts.slice(1).map((p, i) => {
    const prev = pcts[i];
    return {text: trim1(prev ? p / prev * 100 : 0) + '%', bottom: Math.min(prev, p) + 5};
  });
}
function renderBars(container, pcts, ghostPcts, opts = {}){
  container.classList.toggle('no-ghost', !opts.ghost);
  const chips = opts.chips === false ? [] : convChips(pcts);
  container.innerHTML = pcts.map((p, i) =>
    `<div class="fcol${opts.selected === i ? ' sel' : ''}" data-i="${i}">
       ${ghostPcts ? `<div class="fbar-ghost" style="height:${ghostPcts[i]}%"></div>` : ''}
       <div class="fbar" data-h="${p}" style="height:6px"></div>
     </div>`).join('') +
    chips.map((c, i) =>
      `<div class="conv-chip" style="left:${((i + 1) / pcts.length * 100).toFixed(2)}%;bottom:${c.bottom.toFixed(1)}%">${c.text}</div>`).join('');
}
function animateBarsIn(container){
  requestAnimationFrame(() => setTimeout(() => {
    container.querySelectorAll('.fbar').forEach(b => { b.style.height = b.dataset.h + '%'; });
  }, 40));
}
function stepsFromCounts(labels, counts, ofLabel = 'of start'){
  const base = counts[0];
  return labels.map((label, i) => ({
    label,
    display: fmtK(counts[i]),
    ofStart: trim1(counts[i] / base * 100) + '% ' + ofLabel
  }));
}
function pctsFromCounts(counts){
  const base = counts[0];
  return counts.map(c => Math.max(2.2, c / base * 100));
}

/* ---------- OVERVIEW ---------- */
function renderHeroLegend(){
  const el = $('#heroLegend');
  if (state.heroMetric === 'mrr'){
    el.innerHTML = Object.keys(PLAN_COLORS).map(k =>
      `<span class="legend-item"><span class="swatch" style="background:${PLAN_COLORS[k]}"></span>${k}<strong>${money(HERO.mrr[k][11])}</strong></span>`).join('');
  } else if (state.heroMetric === 'new'){
    el.innerHTML = `<span class="legend-item"><span class="swatch" style="background:#34d399"></span>New MRR<strong>${money(HERO.new[11])} in October</strong></span>
      <span class="legend-item">Total new this year<strong>${money(HERO.new.reduce((a, b) => a + b, 0))}</strong></span>`;
  } else {
    el.innerHTML = `<span class="legend-item"><span class="swatch" style="background:#f87171"></span>Churned MRR<strong>${money(HERO.churned[11])} in October</strong></span>
      <span class="legend-item">Total churned this year<strong>${money(HERO.churned.reduce((a, b) => a + b, 0))}</strong></span>`;
  }
}
function drawHero(progress){
  const cv = $('#heroChart'); const f = fitCanvas(cv); if (!f) return;
  const {ctx, w, h} = f;
  const metric = state.heroMetric;
  const L = 46, R = 14, T = 12, B = 26;
  const iw = w - L - R, ih = h - T - B;
  const X = i => L + (i / 11) * iw;
  let yMax, ticks;
  if (metric === 'mrr'){ yMax = 80000; ticks = [0, 20000, 40000, 60000, 80000]; }
  else { yMax = 800; ticks = [0, 200, 400, 600, 800]; }
  const Y = v => T + (1 - v / yMax) * ih;
  ctx.clearRect(0, 0, w, h);
  ctx.font = '11px Inter, sans-serif';
  ctx.textAlign = 'right'; ctx.fillStyle = '#5d7597';
  ticks.forEach(t => {
    ctx.strokeStyle = 'rgba(147,183,255,.07)';
    ctx.beginPath(); ctx.moveTo(L, Y(t)); ctx.lineTo(L + iw, Y(t)); ctx.stroke();
    ctx.fillText(fmtAxis(t), L - 9, Y(t) + 4);
  });
  ctx.textAlign = 'center';
  MONTHS12.forEach((m, i) => ctx.fillText(m, X(i), h - 8));
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, L + iw * progress + 2, h); ctx.clip();
  if (metric === 'mrr'){
    const keys = Object.keys(PLAN_COLORS);
    const cum = keys.map(() => new Array(12).fill(0));
    for (let i = 0; i < 12; i++){
      let s = 0;
      keys.forEach((k, ki) => { s += HERO.mrr[k][i]; cum[ki][i] = s; });
    }
    for (let ki = keys.length - 1; ki >= 0; ki--){
      const k = keys[ki];
      const topPts = HERO.mrr[k].map((v, i) => ({x: X(i), y: Y(cum[ki][i])}));
      const botVals = ki === 0 ? HERO.mrr[k].map(() => 0) : cum[ki - 1];
      ctx.beginPath(); smoothPath(ctx, topPts);
      for (let i = 11; i >= 0; i--) ctx.lineTo(X(i), Y(botVals[i]));
      ctx.closePath();
      const g = ctx.createLinearGradient(0, T, 0, T + ih);
      g.addColorStop(0, PLAN_COLORS[k] + 'f2'); g.addColorStop(1, PLAN_COLORS[k] + 'b3');
      ctx.fillStyle = g; ctx.fill();
      ctx.beginPath(); smoothPath(ctx, topPts);
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.1; ctx.stroke();
    }
  } else {
    const data = HERO[metric];
    const color = metric === 'new' ? '#34d399' : '#f87171';
    drawLineChart(cv, {
      padL: L, yMin: 0, yMax, yTicks: ticks, yFmt: fmtAxis, xLabels: MONTHS12,
      progress, hoverIdx: state.heroHover,
      lines: [{data, color, width: 2.4, fill: metric === 'new' ? 'rgba(52,211,153,.28)' : 'rgba(248,113,113,.24)'}]
    });
    ctx.restore(); return;
  }
  if (state.heroHover >= 0){
    const hx = X(state.heroHover);
    ctx.strokeStyle = 'rgba(190,215,255,.35)';
    ctx.beginPath(); ctx.moveTo(hx, T); ctx.lineTo(hx, T + ih); ctx.stroke();
  }
  ctx.restore();
}
function animateHero(){
  const start = performance.now();
  const step = now => {
    const t = Math.min(1, (now - start) / 900);
    state.heroProgress = easeOutCubic(t);
    if (state.currentPage === 'overview') drawHero(state.heroProgress);
    if (t < 1) requestAnimationFrame(step);
    else state.heroProgress = 1;
  };
  requestAnimationFrame(step);
}
let heroTip = null;
function heroHoverHandler(e, leave){
  const cv = $('#heroChart'); const f = fitCanvas(cv); if (!f) return;
  const box = $('#chartBox');
  box.style.position = 'relative';
  if (!heroTip){
    heroTip = document.createElement('div');
    heroTip.style.cssText = 'position:absolute;pointer-events:none;background:rgba(8,20,38,.95);border:1px solid rgba(147,183,255,.25);border-radius:11px;padding:10px 13px;font-size:12px;color:#c9d8ee;z-index:5;opacity:0;transition:opacity .15s;box-shadow:0 14px 30px rgba(2,6,16,.5);white-space:nowrap';
    box.appendChild(heroTip);
  }
  if (leave){ state.heroHover = -1; heroTip.style.opacity = '0'; drawHero(1); return; }
  const rect = cv.getBoundingClientRect();
  const L = 46, R = 14, iw = rect.width - L - R;
  const rel = e.clientX - rect.left - L;
  const idx = Math.max(0, Math.min(11, Math.round(rel / iw * 11)));
  state.heroHover = idx;
  drawHero(1);
  let html = '<strong style="color:#fff">' + MONTHS12[idx] + '</strong>';
  if (state.heroMetric === 'mrr'){
    Object.keys(PLAN_COLORS).forEach(k => {
      html += `<div style="display:flex;justify-content:space-between;gap:18px;margin-top:3px"><span><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${PLAN_COLORS[k]};margin-right:7px"></span>${k}</span><strong style="color:#fff">${money(HERO.mrr[k][idx])}</strong></div>`;
    });
    html += `<div style="margin-top:5px;padding-top:5px;border-top:1px solid rgba(255,255,255,.08)">Total <strong style="color:#fff">${money(Object.keys(PLAN_COLORS).reduce((s, k) => s + HERO.mrr[k][idx], 0))}</strong></div>`;
  } else {
    const data = HERO[state.heroMetric];
    html += `<div style="margin-top:3px">${state.heroMetric === 'new' ? 'New MRR' : 'Churned MRR'} <strong style="color:#fff">${money(data[idx])}</strong></div>`;
  }
  heroTip.innerHTML = html;
  heroTip.style.opacity = '1';
  const hx = L + idx / 11 * iw;
  heroTip.style.left = Math.min(rect.width - 170, Math.max(0, hx - 60)) + 'px';
  heroTip.style.top = '6px';
}

/* overview funnel */
const OV_BASE = [8500, 3885, 2470, 1633];
const OV_LABELS = ['Started trial', 'Booked a patient', 'Invited the team', 'Paid'];
function ovFunnelCounts(tab){
  if (tab === 'all') return OV_BASE.slice();
  const cfg = {organic:{share:306 / 849, f:1.0}, paid:{share:229 / 849, f:0.78}, referral:{share:144 / 849, f:1.25}}[tab];
  const rates = [0.457, 0.636, 0.661].map(r => Math.min(0.97, r * cfg.f));
  const out = [Math.round(OV_BASE[0] * cfg.share)];
  rates.forEach(r => out.push(Math.round(out[out.length - 1] * r)));
  return out;
}
function renderOvFunnel(animate = true){
  const counts = ovFunnelCounts(state.ovFunnelTab);
  renderSteps($('#funnelSteps'), stepsFromCounts(OV_LABELS, counts), -1);
  const pcts = pctsFromCounts(counts);
  const ghost = pcts.map((p, i) => Math.max(2.2, p * [0.97, 0.965, 0.98, 0.96][i]));
  renderBars($('#funnelBars'), pcts, ghost, {ghost: true});
  $('#funnelTotal').textContent = trim1(counts[3] / counts[0] * 100) + '%';
  if (animate) animateBarsIn($('#funnelBars'));
}
const CHANNEL_BARS = [
  {label:'Organic search', color:'#5b8cff', cur:306, prev:288},
  {label:'Paid search', color:'#2dd4bf', cur:229, prev:214},
  {label:'Clinic referrals', color:'#34d399', cur:144, prev:139},
  {label:'Dental suppliers', color:'#f5a623', cur:102, prev:97},
  {label:'Direct', color:'#f87171', cur:68, prev:71}
];
function renderChannels(){
  const max = Math.max(...CHANNEL_BARS.map(c => c.cur)) * 1.12;
  $('#channelRows').innerHTML = CHANNEL_BARS.map(c =>
    `<div class="channel-row">
       <div class="ch-head"><span class="ch-name">${c.label}</span><span class="ch-val">${c.cur}<small>vs ${c.prev} in Sep</small></span></div>
       <div class="ch-track">
         <div class="ch-prev" style="width:${c.prev / max * 100}%"></div>
         <div class="ch-cur" style="width:${c.cur / max * 100}%;background:linear-gradient(90deg,${c.color}b3,${c.color})"></div>
       </div>
     </div>`).join('');
}
function trendSVG(vals, color){
  const w = 84, h = 26, min = Math.min(...vals), max = Math.max(...vals), span = (max - min) || 1;
  const pts = vals.map((v, i) => `${(i / (vals.length - 1) * (w - 4) + 2).toFixed(1)},${(h - 3 - (v - min) / span * (h - 8)).toFixed(1)}`).join(' ');
  return `<svg class="trend-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
function healthCls(h){ return h < 45 ? 'danger' : h < 65 ? 'warn' : 'ok'; }
function healthColor(h){ return h < 45 ? '#f87171' : h < 65 ? '#fbbf24' : '#3dd68c'; }

/* ---------- accounts dataset (212 clinics) ---------- */
const FETCHED_25 = [
  ['Harbourview Dental Group','Bristol, United Kingdom','Enterprise',71,41,'Sat, 21:50','Leila','Active',1890],
  ['Pebble Bay Orthodontics','Norwich, United Kingdom','Enterprise',79,84,'9 h ago','Oscar','Active',1822],
  ['Bayside Dental Group','Cardiff, United Kingdom','Enterprise',51,85,'Yesterday, 22:06','Priya','Active',1588],
  ['Elmwood Family Dentistry','Glasgow, United Kingdom','Enterprise',93,86,'9 h ago','Oscar','Active',1449],
  ['Juniper Oral Health','Norwich, United Kingdom','Enterprise',102,88,'4 h ago','Leila','Active',1340],
  ['Thistle Dental','Halifax, Canada','Enterprise',100,76,'Yesterday, 8:44','Kwame','Active',1312],
  ['Brightwater Family Dentistry','Brisbane, Australia','Enterprise',65,79,'Yesterday, 16:34','Oscar','Active',1245],
  ['Thistle Dental Group','Geelong, Australia','Enterprise',115,71,'Mon, 21:33','Kwame','Active',1234],
  ['Copperleaf Dental Care','Glasgow, United Kingdom','Enterprise',59,57,'Sat, 21:16','Leila','Active',1146],
  ['Granite Dental Group','Glasgow, United Kingdom','Group',35,67,'Mon, 9:01','Kwame','Active',610],
  ['Larkspur Dental Group','Halifax, Canada','Group',20,59,'Sun, 4:20','Leila','Active',589],
  ['Lumen Dental Group','Brighton, United Kingdom','Group',30,67,'Mon, 10:30','Priya','Active',567],
  ['Thistle Smile Studio','Halifax, Canada','Group',26,67,'Mon, 13:12','Kwame','Active',534],
  ['Highland Dental Group','Victoria, Canada','Group',18,60,'Sun, 8:09','Oscar','Active',532],
  ['Summit Dental Care','York, United Kingdom','Group',34,65,'Mon, 6:36','Oscar','Active',520],
  ['Maple Oral Health','Cardiff, United Kingdom','Group',23,95,'1 h ago','Priya','Active',519],
  ['Harbourview Dental Group','Haarlem, Netherlands','Group',17,83,'9 h ago','Kwame','Active',516],
  ['Kestrel Orthodontics','Dublin, Ireland','Group',1,33,'4 Aug','Oscar','Past due',512],
  ['Highland Dental Clinic','Leeds, United Kingdom','Group',15,69,'Mon, 18:18','Oscar','Active',509],
  ['Lumen Family Dentistry','Cardiff, United Kingdom','Group',22,32,'17 Oct','Oscar','Active',504],
  ['Harbourview Dental','Glasgow, United Kingdom','Group',39,44,'21 Oct','Priya','Active',504],
  ['Larkspur Family Dentistry','Belfast, United Kingdom','Group',28,82,'Yesterday, 20:13','Priya','Active',502],
  ['Northgate Dental','Galway, Ireland','Group',35,84,'Yesterday, 22:25','Oscar','Active',482],
  ['Pebble Bay Dental Care','Galway, Ireland','Group',21,80,'Yesterday, 17:40','Leila','Active',480],
  ['Bayside Dental','York, United Kingdom','Group',18,90,'5 h ago','Leila','Active',477]
];
const OWNERS = ['Leila','Oscar','Priya','Kwame'];
const SOURCES = ['Organic search','Paid search','Clinic referrals','Dental suppliers','Direct'];
const NAME_A = ['Harbourview','Pebble Bay','Bayside','Elmwood','Juniper','Thistle','Brightwater','Copperleaf','Granite','Larkspur','Lumen','Highland','Summit','Maple','Kestrel','Northgate','Willow','Riverbend','Stonebridge','Fairview','Oakfield','Sunnyvale','Clifton','Ashford'];
const NAME_B = ['Dental Group','Dental Care','Family Dentistry','Oral Health','Smile Studio','Orthodontics','Dental Clinic','Dental'];
const CITY_POOL = [['Bristol','United Kingdom'],['Cardiff','United Kingdom'],['Glasgow','United Kingdom'],['York','United Kingdom'],['Leeds','United Kingdom'],['Norwich','United Kingdom'],['Edinburgh','United Kingdom'],['Manchester','United Kingdom'],['Belfast','United Kingdom'],['Halifax','Canada'],['Toronto','Canada'],['Victoria','Canada'],['Brisbane','Australia'],['Geelong','Australia'],['Haarlem','Netherlands']];
const IRISH_CITIES = [['Dublin','Ireland'],['Galway','Ireland'],['Cork','Ireland'],['Limerick','Ireland']];
const LAST_ACTIVES = ['1 h ago','3 h ago','5 h ago','9 h ago','Yesterday, 20:13','Yesterday, 8:44','Mon, 9:01','Mon, 18:18','Sat, 21:50','Sun, 4:20','12 Oct','9 Oct'];
function initials(name){ return name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase(); }
function avatarBg(seed){
  const hues = [['#3d8bff','#2563eb'],['#9b6bff','#6d28d9'],['#14b8a6','#0f766e'],['#f59e0b','#b45309'],['#ec4899','#be185d'],['#0ea5e9','#0369a1']];
  const g = hues[Math.abs(seed) % hues.length];
  return `linear-gradient(145deg,${g[0]},${g[1]})`;
}

let ACCOUNTS = [];
function buildAccounts(){
  if (ACCOUNTS.length) return ACCOUNTS;
  const rng = mulberry(20261028);
  const used = new Set();
  const mkName = () => {
    for (let tries = 0; tries < 40; tries++){
      const n = NAME_A[Math.floor(rng() * NAME_A.length)] + ' ' + NAME_B[Math.floor(rng() * NAME_B.length)];
      const c = rng() < 0.045 ? IRISH_CITIES[Math.floor(rng() * IRISH_CITIES.length)] : CITY_POOL[Math.floor(rng() * CITY_POOL.length)];
      const key = n + '|' + c[0];
      if (!used.has(key)){ used.add(key); return {name: n, city: c[0], country: c[1]}; }
    }
    return {name: 'Willow Dental', city: 'York', country: 'United Kingdom'};
  };
  const srcPick = () => { const r = rng(); return r < 0.34 ? 'Organic search' : r < 0.55 ? 'Paid search' : r < 0.73 ? 'Clinic referrals' : r < 0.88 ? 'Dental suppliers' : 'Direct'; };
  const addonPick = () => { const r = rng(); return r < 0.44 ? 'SMS reminders' : r < 0.62 ? 'Recall add-on' : 'None'; };
  const lastPick = () => LAST_ACTIVES[Math.floor(rng() * LAST_ACTIVES.length)];
  const ownerPick = () => OWNERS[Math.floor(rng() * OWNERS.length)];

  ACCOUNTS = FETCHED_25.map((r, i) => ({
    name: r[0], city: r[1].split(', ')[0], country: r[1].split(', ')[1], plan: r[2], seats: r[3],
    health: r[4], last: r[5], owner: r[6], status: r[7], mrr: r[8],
    source: SOURCES[i % SOURCES.length], addon: addonPick(), fixed: true
  }));
  FETCHED_25.forEach(r => used.add(r[0] + '|' + r[1].split(', ')[0]));

  /* named at-risk clinics from the demo risk page (counted in plan quotas) */
  const named = [
    {name:'Lumen Dental Group', city:'Glasgow', country:'United Kingdom', plan:'Group', seats:14, health:24, last:'19 Oct', owner:'Leila', status:'Active', mrr:464, source:'Paid search', addon:'None', fixed:true, riskReasons:['A payment failed and is still unpaid','Nobody signed in for 21 days']},
    {name:'Northgate Orthodontics', city:'Bristol', country:'United Kingdom', plan:'Practice', seats:9, health:40, last:'Yesterday, 9:12', owner:'Oscar', status:'Active', mrr:277, source:'Organic search', addon:'SMS reminders', fixed:true, riskReasons:['Only one active user','Bookings down 17% in 10 weeks']},
    {name:'Pebble Bay Dental', city:'York', country:'United Kingdom', plan:'Solo', seats:3, health:44, last:'18 Oct', owner:'Priya', status:'Active', mrr:59, source:'Direct', addon:'None', fixed:true, riskReasons:['Bookings down 12% in 10 weeks']}
  ];
  named.forEach(a => { used.add(a.name + '|' + a.city); ACCOUNTS.push(a); });

  const planTargets = {Solo: 5478, Practice: 17500, Group: 12781};
  const genForPlan = (plan, count, quotaMrr) => {
    const list = [];
    for (let i = 0; i < count; i++){
      const nm = mkName();
      const hBase = {Solo:[34,97], Practice:[38,88]}[plan];
      list.push({
        name: nm.name, city: nm.city, country: nm.country, plan,
        seats: plan === 'Solo' ? 1 + Math.floor(rng() * 4) : 3 + Math.floor(rng() * 10),
        health: hBase[0] + Math.floor(rng() * (hBase[1] - hBase[0])),
        last: lastPick(), owner: ownerPick(), status: 'Active',
        mrr: 0,
        source: srcPick(), addon: addonPick(), weight: 0.5 + rng()
      });
    }
    const sumFixed = ACCOUNTS.filter(a => a.plan === plan && a.fixed).reduce((s, a) => s + (a.mrr || 0), 0);
    const remaining = quotaMrr - sumFixed;
    const wSum = list.reduce((s, a) => s + a.weight, 0);
    let acc = 0;
    list.forEach((a, i) => {
      if (i === list.length - 1) a.mrr = remaining - acc;
      else { a.mrr = Math.round(remaining * a.weight / wSum); acc += a.mrr; }
      a.mrr = Math.max(29, a.mrr);
      ACCOUNTS.push(a);
    });
  };
  genForPlan('Solo', 65, planTargets.Solo);         /* +1 named = 66 */
  genForPlan('Practice', 83, planTargets.Practice); /* +1 named = 84 */
  /* nine more Group clinics to reach the quota (16 fetched + 1 named + 9 = 26), normalised to the remainder */
  (() => {
    const fixedSum = ACCOUNTS.filter(a => a.plan === 'Group').reduce((s, a) => s + a.mrr, 0);
    const remaining = planTargets.Group - fixedSum;
    const list = [];
    for (let i = 0; i < 9; i++){
      const nm = mkName();
      list.push({name:nm.name, city:nm.city, country:nm.country, plan:'Group', seats:12 + Math.floor(rng() * 24), health:52 + Math.floor(rng() * 44), last:lastPick(), owner:ownerPick(), status:'Active', mrr:0, source:srcPick(), addon:addonPick(), weight:0.5 + rng()});
    }
    const wSum = list.reduce((s, a) => s + a.weight, 0);
    let acc = 0;
    list.forEach((a, i) => {
      if (i === list.length - 1) a.mrr = remaining - acc;
      else { a.mrr = Math.round(remaining * a.weight / wSum); acc += a.mrr; }
      a.mrr = Math.max(150, a.mrr);
      ACCOUNTS.push(a);
    });
  })();

  /* exactly 5 more past-due clinics (6 total with Kestrel); donors keep plan totals exact */
  const pastDueMrrs = [310, 286, 244, 198, 184];
  const candidates = ACCOUNTS.filter(a => !a.fixed && (a.plan === 'Practice' || a.plan === 'Group'));
  const chosenPD = new Set();
  pastDueMrrs.forEach(m => {
    const idx = Math.floor(rng() * candidates.length);
    const c = candidates.splice(idx, 1)[0];
    chosenPD.add(c);
    const delta = m - c.mrr;
    c.status = 'Past due'; c.mrr = m;
    const donor = ACCOUNTS.find(x => x.plan === c.plan && x.status === 'Active' && !x.fixed && !chosenPD.has(x) && x.mrr + delta >= 120);
    if (donor) donor.mrr += delta;
  });

  /* rebalance each plan to its exact October total (absorbs clamp/rounding drift) */
  const planExact = {Solo:5478, Practice:17500, Group:12781, Enterprise:13026};
  Object.keys(planExact).forEach(plan => {
    const list = ACCOUNTS.filter(a => a.plan === plan && isPaying(a));
    const diff = planExact[plan] - list.reduce((s, a) => s + a.mrr, 0);
    if (!diff) return;
    const donor = list.filter(a => !a.fixed).sort((x, y) => y.mrr - x.mrr)[0];
    if (donor) donor.mrr = Math.max(29, donor.mrr + diff);
  });

  /* trials (19) and cancelled (8) round out the 212 */
  for (let i = 0; i < 19; i++){
    const nm = mkName();
    ACCOUNTS.push({name:nm.name, city:nm.city, country:nm.country, plan: i % 3 ? 'Practice' : 'Solo', seats:2 + Math.floor(rng() * 7), health:55 + Math.floor(rng() * 40), last:lastPick(), owner:ownerPick(), status:'Trial', mrr:0, source:srcPick(), addon:'None'});
  }
  for (let i = 0; i < 8; i++){
    const nm = mkName();
    ACCOUNTS.push({name:nm.name, city:nm.city, country:nm.country, plan:'Solo', seats:1 + Math.floor(rng() * 3), health:8 + Math.floor(rng() * 25), last:'3 Sep', owner:ownerPick(), status:'Cancelled', mrr:0, source:srcPick(), addon:'None'});
  }

  /* exactly 24 paying clinics under health 50 → the at-risk set */
  const paying = ACCOUNTS.filter(a => a.status === 'Active' || a.status === 'Past due');
  let riskNow = paying.filter(a => a.health < 50);
  if (riskNow.length > 24){
    const raisable = riskNow.filter(a => !a.fixed).sort((x, y) => x.mrr - y.mrr);
    let toRaise = riskNow.length - 24;
    for (const a of raisable){ if (toRaise <= 0) break; a.health = 52 + Math.floor(rng() * 6); toRaise--; }
    riskNow = paying.filter(a => a.health < 50);
  }
  if (riskNow.length < 24){
    const pool = paying.filter(a => a.health >= 50 && !a.fixed).sort((x, y) => x.mrr - y.mrr);
    let need = 24 - riskNow.length;
    for (const a of pool){ if (need <= 0) break; a.health = 26 + Math.floor(rng() * 19); need--; }
  }

  /* risk reasons for the at-risk set */
  const reasonPool = () => {
    const out = [];
    const r = rng();
    if (r < 0.4) out.push('Nobody signed in for ' + (3 + Math.floor(rng() * 80)) + ' days');
    else if (r < 0.65) out.push('Bookings down ' + (12 + Math.floor(rng() * 27)) + '% in 10 weeks');
    else out.push('Only one active user');
    if (rng() < 0.3) out.push('Only one active user');
    if (rng() < 0.2) out.push('Nobody signed in for ' + (4 + Math.floor(rng() * 30)) + ' days');
    return [...new Set(out)];
  };
  ACCOUNTS.forEach(a => {
    if ((a.status === 'Active' || a.status === 'Past due') && a.health < 50 && !a.riskReasons){
      a.riskReasons = reasonPool();
    }
  });
  ACCOUNTS.find(a => a.name === 'Harbourview Dental Group' && a.city === 'Bristol').riskReasons = ['Nobody signed in for 3 days'];
  ACCOUNTS.find(a => a.name === 'Kestrel Orthodontics').riskReasons = ['A payment failed and is still unpaid','Bookings down 38% in 10 weeks','Nobody signed in for 85 days'];
  ACCOUNTS.find(a => a.name === 'Lumen Family Dentistry').riskReasons = ['Bookings down 24% in 10 weeks','Only one active user'];
  ACCOUNTS.find(a => a.name === 'Harbourview Dental').riskReasons = ['Nobody signed in for 12 days'];
  return ACCOUNTS;
}
const isPaying = a => a.status === 'Active' || a.status === 'Past due';
const atRiskList = () => buildAccounts().filter(a => isPaying(a) && a.health < 50).sort((x, y) => y.mrr - x.mrr);
const statusCls = s => ({'Active':'st-active','Past due':'st-pastdue','Trial':'st-trial','Cancelled':'st-cancelled'}[s] || 'st-away');

function usageSpark(a){
  const seed = [...a.name + a.city].reduce((s, ch) => s + ch.charCodeAt(0), 0);
  const r = mulberry(seed);
  const vals = [];
  let v = 40 + r() * 30;
  for (let i = 0; i < 9; i++){ v = Math.max(8, Math.min(100, v + (r() - 0.46) * 18)); vals.push(v); }
  vals[8] = Math.max(6, Math.min(100, a.health + (r() - 0.4) * 12));
  return vals;
}

/* ---------- activity events ---------- */
let EVENTS = null;
function buildEvents(){
  if (EVENTS) return EVENTS;
  buildAccounts();
  const rng = mulberry(77003);
  const clinics = ACCOUNTS.filter(isPaying);
  const pick = () => clinics[Math.floor(rng() * clinics.length)];
  const pad2 = n => String(n).padStart(2, '0');
  const todayTimes = [...Array(24)].map((_, i) => {
    const mins = 9 * 60 + 41 - i * 17 - Math.floor(rng() * 9);
    return pad2(Math.floor(mins / 60)) + ':' + pad2(mins % 60);
  });
  const yDayTimes = [...Array(58)].map(() => pad2(8 + Math.floor(rng() * 13)) + ':' + pad2(Math.floor(rng() * 60)));
  const wkTimes = [...Array(58)].map(() => 'Mon, ' + pad2(8 + Math.floor(rng() * 13)) + ':' + pad2(Math.floor(rng() * 60)));
  const mk = (time, group) => {
    const c = pick();
    const cat = ['Payments','Payments','Trials started','Invites','Upgrades','Bookings','Failed payments','Cancellations'][Math.floor(rng() * 8)];
    let lead, amt = null, amtCls = '';
    if (cat === 'Payments'){ lead = `Payment received from <b>${c.name}</b>`; amt = '+' + money(c.mrr); amtCls = 'c-green'; }
    else if (cat === 'Failed payments'){ lead = `Payment failed — <b>${c.name}</b> is still unpaid`; }
    else if (cat === 'Trials started'){ lead = `<b>${c.name}</b> started a trial`; }
    else if (cat === 'Invites'){ lead = `<b>${c.name}</b> invited new teammates`; }
    else if (cat === 'Upgrades'){ lead = `<b>${c.name}</b> upgraded to ${c.plan}`; amt = '+' + money(Math.round(c.mrr * 0.3)); amtCls = 'c-green'; }
    else if (cat === 'Cancellations'){ lead = `<b>${c.name}</b> cancelled their plan`; amt = '−' + money(c.mrr); amtCls = 'c-red'; }
    else { lead = `<b>${c.name}</b> booked a first patient`; }
    return {time, group, cat, lead, meta: `${cat} · ${c.plan} · ${c.city}`, amt, amtCls, clinic: c.name};
  };
  EVENTS = [
    ...todayTimes.map(t => mk(t, 'TODAY')),
    ...yDayTimes.map(t => mk(t, 'YESTERDAY')),
    ...wkTimes.map(t => mk(t, 'EARLIER THIS WEEK'))
  ];
  return EVENTS;
}

/* ---------- OVERVIEW renders ---------- */
function renderRiskTop(){
  const top = atRiskList().slice(0, 6);
  const rng = mulberry(5150);
  $('#riskBody').innerHTML = top.map(a => {
    const vals = []; let v = Math.min(95, a.health + 26 + rng() * 10);
    for (let i = 0; i < 7; i++){ vals.push(Math.round(v)); v = Math.max(a.health - 2, v - rng() * 9); }
    vals[6] = a.health;
    return `<tr data-clinic="${a.name}|${a.city}">
      <td class="risk-clinic"><b>${a.name}</b><small>${a.city}, ${a.country}</small></td>
      <td><span class="plan-chip"><span class="cdot" style="background:${PLAN_COLORS[a.plan]}"></span>${a.plan}</span></td>
      <td><span class="health-num health-hi">${a.health}</span></td>
      <td>${trendSVG(vals, '#f87171')}</td>
      <td>${a.last}</td>
      <td><b>${money(a.mrr)}</b></td>
    </tr>`;
  }).join('');
}
function renderOvActivity(){
  const evs = buildEvents().slice(0, 8);
  const dotColor = cat => ({'Payments':'#34d399','Failed payments':'#f87171','Trials started':'#5b8cff','Invites':'#a78bfa','Cancellations':'#f87171','Upgrades':'#2dd4bf','Bookings':'#f5a623'}[cat] || '#8ea3c0');
  $('#ovActivityList').innerHTML = evs.map(e =>
    `<li class="activity-item"><span class="a-dot" style="background:${dotColor(e.cat)}"></span>
       <div class="a-body"><div class="a-text">${e.lead}</div><div class="a-meta">${e.time} · ${e.meta}${e.amt ? ' · <span class="' + e.amtCls + '">' + e.amt + '</span>' : ''}</div></div>
     </li>`).join('');
}
function animateOverviewNumbers(){
  countUp($('#heroBig'), 48785, v => money(Math.round(v)));
  countUp($('#kpiClinics'), 185, v => String(Math.round(v)));
  countUp($('#kpiNrr'), 110.5, v => (Math.round(v * 10) / 10).toFixed(1) + '%');
  countUp($('#kpiVisit'), 3.83, v => (Math.round(v * 100) / 100).toFixed(2) + '%');
}
function drawOverviewSparks(){
  drawSpark($('#sparkClinics'), [172,174,175,177,178,180,181,182,184,185], '#5b8cff');
  drawSpark($('#sparkVisit'), [3.41,3.48,3.55,3.58,3.63,3.69,3.72,3.77,3.8,3.83], '#34d399');
}

/* ---------- FUNNELS page ---------- */
const FUNNELS = [
  {id:'trial', name:'Visit to paid', sub:'From the first visit to the pricing page to a paid plan',
   labels:['Visited pricing','Started trial','Booked a patient','Invited the team','Paid'],
   counts:[48210,9605,4389,2791,1845], ghostCounts:[47400,9210,4240,2680,1798]},
  {id:'onboarding', name:'Onboarding activation', sub:'From signup to a fully set-up clinic',
   labels:['Signed up','Connected calendar','Invited the team','Went live'],
   counts:[9605,7961,5190,3980], ghostCounts:[9410,7820,5040,3865]},
  {id:'demo', name:'Demo to trial', sub:'From a requested demo to a paying clinic',
   labels:['Requested demo','Attended call','Started trial','Paid'],
   counts:[1240,655,402,88], ghostCounts:[1180,612,388,84]},
  {id:'upgrade', name:'Self-serve upgrade', sub:'Existing clinics upgrading in place',
   labels:['Viewed pricing','Started upgrade','Added seats','Paid'],
   counts:[3120,884,512,431], ghostCounts:[2980,845,486,402]}
];
function funnelById(id){ return FUNNELS.find(f => f.id === id) || FUNNELS[0]; }
function funnelCountsFor(f, chKey){
  if (chKey === 'all') return f.counts.slice();
  const bc = BY_CHANNEL.find(b => b.key === chKey);
  const share = bc.started / 48210;
  const overallF = f.counts[f.counts.length - 1] / f.counts[0];
  const convF = (bc.conv / 100) / overallF;
  const rates = [];
  for (let i = 1; i < f.counts.length; i++) rates.push(f.counts[i] / f.counts[i - 1]);
  const out = [Math.round(f.counts[0] * share)];
  rates.forEach(r => out.push(Math.round(out[out.length - 1] * Math.min(0.97, r * convF))));
  if (f.id === 'trial') out[out.length - 1] = bc.finished;
  return out;
}
const EXACT_DETAIL = {
  1: {left: 38605, kept: [['Organic search',3629,20,'#5b8cff'],['Paid search',2132,18,'#2dd4bf'],['Clinic referrals',1874,22,'#34d399'],['Dental suppliers',1093,21,'#f5a623'],['Direct',877,20,'#f87171']]},
  2: {left: 5216, kept: [['Organic search',1820,19,'#5b8cff'],['Paid search',782,17,'#2dd4bf'],['Clinic referrals',938,22,'#34d399'],['Dental suppliers',508,20,'#f5a623'],['Direct',341,20,'#f87171']]},
  3: {left: 1598, kept: [['Organic search',1241,20,'#5b8cff'],['Paid search',481,19,'#2dd4bf'],['Clinic referrals',618,22,'#34d399'],['Dental suppliers',289,21,'#f5a623'],['Direct',162,19,'#f87171']]},
  4: {left: 946, kept: [['Organic search',791,21,'#5b8cff'],['Paid search',302,19,'#2dd4bf'],['Clinic referrals',428,23,'#34d399'],['Dental suppliers',201,21,'#f5a623'],['Direct',123,20,'#f87171']]}
};
const CH_SHARES = [['Organic search',0.38,'#5b8cff'],['Paid search',0.24,'#2dd4bf'],['Clinic referrals',0.18,'#34d399'],['Dental suppliers',0.11,'#f5a623'],['Direct',0.09,'#f87171']];
function renderSavedFunnels(){
  $('#savedList').innerHTML = FUNNELS.map(f => {
    const overall = f.counts[f.counts.length - 1] / f.counts[0] * 100;
    const max = f.counts[0];
    return `<button type="button" class="saved-item${f.id === state.fnId ? ' active' : ''}" data-fid="${f.id}">
      <span class="saved-top"><span class="saved-name">${f.name}</span><span class="saved-rate">${trim1(overall)}%</span></span>
      <span class="saved-sub">${f.labels.length} steps · last 30 days</span>
      <span class="mini-bars">${f.counts.map(c => `<i style="height:${Math.max(12, c / max * 100)}%"></i>`).join('')}</span>
    </button>`;
  }).join('');
}
function renderFunnelPage(animate = true){
  renderSavedFunnels();
  const f = funnelById(state.fnId);
  const counts = funnelCountsFor(f, state.fnChannel);
  $('#fnTitle').textContent = f.name;
  $('#fnSub').textContent = f.sub;
  if (state.fnStep > counts.length - 1) state.fnStep = counts.length - 1;
  renderSteps($('#fnSteps'), stepsFromCounts(f.labels, counts), state.fnStep);
  const pcts = pctsFromCounts(counts);
  const ghostCounts = f.ghostCounts.map(g => g * counts[0] / f.counts[0]);
  const ghostPcts = pctsFromCounts(ghostCounts);
  renderBars($('#fnBars'), pcts, ghostPcts, {ghost: state.fnGhost, selected: state.fnStep});
  const overall = counts[counts.length - 1] / counts[0] * 100;
  $('#fnOverall').textContent = trim1(overall) + '%';
  const lastOverall = f.ghostCounts[f.ghostCounts.length - 1] / f.ghostCounts[0] * 100;
  $('#fnLastNote').textContent = 'Last period ' + trim1(lastOverall) + '% · Dashed ticks: last period';
  renderStepDetail(f, counts);
  if (animate) animateBarsIn($('#fnBars'));
}
function renderStepDetail(f, counts){
  const i = state.fnStep;
  const chKey = state.fnChannel;
  let rows, left;
  if (f.id === 'trial' && i >= 1 && chKey === 'all'){
    const d = EXACT_DETAIL[i];
    left = d.left;
    rows = d.kept.map(([label, c, pct, color]) => ({label, c, pct, color}));
  } else {
    left = counts[i - 1] - counts[i];
    rows = CH_SHARES.map(([label, share, color]) => {
      const c = Math.round(counts[i] * share);
      return {label, c, pct: Math.round(c / counts[i - 1] * 100), color};
    });
    if (chKey !== 'all'){
      const bc = BY_CHANNEL.find(b => b.key === chKey);
      rows = rows.filter(r => r.label === bc.label);
    }
  }
  $('#stepDetailTitle').textContent = `${i + 1}. ${f.labels[i]}`;
  $('#stepDetailSub').textContent = `${fmtInt(left)} left after “${f.labels[i - 1]}”`;
  const maxPct = Math.max(...rows.map(r => r.pct), 1);
  $('#stepChannelRows').innerHTML = rows.map(r =>
    `<div class="step-detail-row">
       <span class="sd-name">${r.label}</span>
       <div class="ch-track big-track"><div class="ch-cur" style="width:${r.pct / maxPct * 100}%;background:linear-gradient(90deg,${r.color}b3,${r.color})"></div></div>
       <strong>${r.pct}%</strong><span class="sd-count">${fmtInt(r.c)} kept</span>
     </div>`).join('') +
    `<p class="faint-note">${state.fnChannel === 'all' ? 'Share of each channel that carried on from the step before.' : 'Kept from the step before, this channel only.'}</p>`;
  /* biggest leak = largest absolute drop */
  let li = 1, ldrop = -1;
  for (let j = 1; j < f.counts.length; j++){
    const d = f.counts[j - 1] - f.counts[j];
    if (d > ldrop){ ldrop = d; li = j; }
  }
  const carry = f.counts[li] / f.counts[li - 1] * 100;
  const add = Math.round(f.counts[li - 1] * 0.05 * (f.counts[f.counts.length - 1] / f.counts[li]));
  $('#leakTitle').textContent = `${f.labels[li - 1]} → ${f.labels[li]}`;
  $('#leakText').innerHTML = `<strong>${fmtInt(ldrop)}</strong> drop out here — only ${trim1(carry)}% carry on. Lifting it by five points would add about <strong>${fmtInt(add)}</strong> at the end.`;
}
function renderByChannel(){
  $('#byChannelBody').innerHTML = BY_CHANNEL.map(b =>
    `<tr><td><b>${b.label}</b></td><td>${fmtInt(b.started)} started</td><td>${fmtInt(b.finished)}</td><td><b>${b.conv.toFixed(2)}%</b></td></tr>`).join('');
}

/* ---------- CAMPAIGNS ---------- */
let BOARD = [
  {status:'Draft', icon:'i-pencil', cards:[
    {name:'Online deposits launch', chip:'In-app', chipIcon:'i-app', sub:'No SMS reminders · 448 people', foot:'Planned 6 Nov', action:'Turn on deposits'},
    {name:'Enterprise renewal check-in', chip:'Enterprise at risk', chipIcon:'i-building', sub:'4 people', foot:'Planned 2 Nov', action:'Book a review'}
  ]},
  {status:'Scheduled', icon:'i-clock', cards:[
    {name:'Group plan for two-site practices', chip:'Upgrade candidates', chipIcon:'i-users', sub:'28 clinics', foot:'Sends 30 Oct', action:'Upgrade to Group'}
  ]},
  {status:'Live', icon:'i-pulse', cards:[
    {name:'Recall season: winter check-ups', chip:'Email', chipIcon:'i-mail', open:58, click:15, amt:'$1,102', action:'Turn on recall add-on'},
    {name:'Connect your diary', chip:'In-app', chipIcon:'i-app', open:82, click:27, action:'Connect calendar'},
    {name:'Card update reminder', chip:'SMS', chipIcon:'i-chat', sub:'Past due · 24', open:100, click:56, amt:'$3,216', action:'Recover payment'}
  ]},
  {status:'Done', icon:'i-check', cards:[
    {name:'Autumn referral bonus', chip:'Email', chipIcon:'i-mail', open:66, click:15, amt:'$6,840', action:'Refer a clinic'},
    {name:'Irish VAT change notice', chip:'Email', chipIcon:'i-mail', open:79, click:23, action:'Inform'}
  ]}
];
function renderBoard(){
  $('#boardGrid').innerHTML = BOARD.map(col =>
    `<div class="board-col">
       <div class="board-col-head"><svg class="ic"><use href="#${col.icon}"/></svg><h4>${col.status}</h4><span class="col-count">${col.cards.length}</span></div>
       ${col.cards.map(c =>
         `<div class="camp-card">
            <div class="camp-card-top"><span class="camp-chip"><svg class="ic"><use href="#${c.chipIcon}"/></svg>${c.chip}</span></div>
            <h5>${c.name}</h5>
            ${c.sub ? `<p class="camp-sub">${c.sub}</p>` : ''}
            ${c.open != null ? `<div class="camp-metrics">
               <div class="camp-metric"><span>Opened</span><b>${c.open}%</b><div class="cm-bar"><i style="width:${c.open}%;background:#5b8cff"></i></div></div>
               <div class="camp-metric"><span>Clicked</span><b>${c.click}%</b><div class="cm-bar"><i style="width:${c.click}%;background:#2dd4bf"></i></div></div>
             </div>` : ''}
            <div class="camp-foot">
              ${c.amt ? `<span class="camp-amt">${c.amt}</span>` : ''}
              ${c.foot ? `<span>${c.foot}</span>` : ''}
              <span class="camp-action">${c.action}</span>
            </div>
          </div>`).join('')}
     </div>`).join('');
}
const RESULTS = [
  {id:'recall', name:'Recall season: winter check-ups', short:'Recall season', channel:'Email', sentLabel:'22 Oct', goal:'turn on recall add-on', status:'Live', sent:4120, openPct:58.0, clickPct:14.8, converted:38, revenue:1102},
  {id:'connect', name:'Connect your diary', short:'Connect your diary', channel:'In-app', sentLabel:'8 Oct', goal:'connect calendar', status:'Live', sent:1860, openPct:82, clickPct:26.8, converted:211, revenue:0},
  {id:'card', name:'Card update reminder', short:'Card update reminder', channel:'SMS', sentLabel:'15 Oct', goal:'recover payment', status:'Done', sent:41, openPct:100, clickPct:56.1, converted:14, revenue:3216},
  {id:'autumn', name:'Autumn referral bonus', short:'Autumn referral bonus', channel:'Email', sentLabel:'3 Oct', goal:'refer a clinic', status:'Done', sent:2740, openPct:66, clickPct:14.7, converted:57, revenue:6840},
  {id:'vat', name:'Irish VAT change notice', short:'Irish VAT notice', channel:'Email', sentLabel:'28 Sep', goal:'inform practices of the VAT change', status:'Done', sent:380, openPct:79, clickPct:23.2, converted:0, revenue:0}
];
function resultCounts(r){
  return [r.sent, Math.round(r.sent * r.openPct / 100), Math.round(r.sent * r.clickPct / 100), r.converted];
}
function renderResults(animate = true){
  const r = RESULTS.find(x => x.id === state.resId) || RESULTS[0];
  const counts = resultCounts(r);
  $('#resTitle').textContent = r.name;
  $('#resSub').textContent = `${r.channel} · sent ${r.sentLabel} · goal: ${r.goal}`;
  const pill = $('#campResults .card-head .live-pill');
  if (pill){
    pill.innerHTML = `<i class="dot"></i>${r.status}`;
    pill.style.opacity = r.status === 'Live' ? '1' : '.55';
  }
  renderSteps($('#resSteps'), stepsFromCounts(['Sent','Opened','Clicked','Converted'], counts, 'of sent'), -1);
  const pcts = pctsFromCounts(counts);
  renderBars($('#resBars'), pcts, null, {ghost: false});
  $('#everyBody').innerHTML = RESULTS.map(x =>
    `<tr data-id="${x.id}" class="${x.id === r.id ? 'sel' : ''}">
       <td><b>${x.name}</b></td><td>${x.channel}</td><td>${fmtInt(x.sent)}</td>
       <td>${trim1(x.openPct)}%</td><td>${trim1(x.clickPct)}%</td><td>${fmtInt(x.converted)}</td>
       <td>${x.revenue ? '<b>' + money(x.revenue) + '</b>' : '$0'}</td>
     </tr>`).join('');
  const max = Math.max(...RESULTS.map(x => x.revenue));
  $('#revBars').innerHTML = RESULTS.map(x =>
    `<div class="rev-col">
       <span class="rev-val">${money(x.revenue)}</span>
       <div class="rev-bar" data-h="${max ? x.revenue / max * 100 : 0}" style="height:4px"></div>
       <span class="rev-label">${x.short}</span>
     </div>`).join('');
  if (animate){
    animateBarsIn($('#resBars'));
    requestAnimationFrame(() => setTimeout(() => {
      $$('#revBars .rev-bar').forEach(b => { b.style.height = Math.max(2, +b.dataset.h) + '%'; });
    }, 60));
  }
}
function placeCampUnderline(instant){
  const tab = $('#campTabs .text-tab[data-view="' + state.campView + '"]');
  const u = $('#campUnderline');
  if (!tab || !u) return;
  if (instant) u.style.transition = 'none';
  u.style.left = tab.offsetLeft + 'px';
  u.style.width = tab.offsetWidth + 'px';
  if (instant) requestAnimationFrame(() => { u.style.transition = ''; });
}
function showCampView(view, instant){
  state.campView = view;
  $$('#campTabs .text-tab').forEach(t => t.classList.toggle('active', t.dataset.view === view));
  $('#campBoard').classList.toggle('active', view === 'board');
  $('#campResults').classList.toggle('active', view === 'results');
  placeCampUnderline(instant);
  setCrumb(['Operations','Campaigns', view === 'results' ? 'Results' : 'Board']);
  if (view === 'results') requestAnimationFrame(() => renderResults(true));
}

/* ---------- COHORTS ---------- */
const COHORTS = [
  {label:'Nov 2025', clinics:118, vals:[100,91,86,85,83,82,79,78,79,78,75,75]},
  {label:'Dec 2025', clinics:104, vals:[100,91,86,86,84,82,79,79,79,76,76]},
  {label:'Jan 2026', clinics:131, vals:[100,90,88,85,81,82,81,80,80,77]},
  {label:'Feb 2026', clinics:126, vals:[100,91,88,85,83,83,80,78,77], lp:77.3},
  {label:'Mar 2026', clinics:142, vals:[100,90,86,84,82,81,82,80]},
  {label:'Apr 2026', clinics:137, vals:[100,90,88,86,83,81,82]},
  {label:'May 2026', clinics:156, vals:[100,91,87,86,84,81]},
  {label:'Jun 2026', clinics:149, vals:[100,91,87,86,83]},
  {label:'Jul 2026', clinics:163, vals:[100,91,88,86]},
  {label:'Aug 2026', clinics:171, vals:[100,91,88]},
  {label:'Sep 2026', clinics:158, vals:[100,92]},
  {label:'Oct 2026', clinics:176, vals:[100]}
];
const COHORT_AVG = [100,91,87,85,83,81,81,79,79,77,75,75];
const COHORT_AVG_PRECISE = [100,90.7,87.3,85.1,83.2,81.4,80.6,79.2,78.7,77.1,75.9,75.1];
function heatAlpha(v){ return (0.14 + Math.max(0, Math.min(1, (v - 70) / 30)) * 0.86).toFixed(2); }
function renderHeatmap(){
  const head = ['Cohort','Clinics',...Array.from({length:12}, (_, i) => 'M' + (i + 1))];
  $('#heatHead').innerHTML = head.map(h => `<th>${h}</th>`).join('');
  const revMode = state.cohortMode === 'revenue';
  const rows = COHORTS.map((c, ci) => {
    const cells = [];
    for (let m = 0; m < 12; m++){
      if (m < c.vals.length){
        const v = c.vals[m];
        const txt = revMode ? '$' + ((c.clinics * v / 100 * 264) / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(v);
        cells.push(`<td><span class="heat-cell${revMode ? ' rev' : ''}" style="--a:${heatAlpha(v)}">${txt}</span></td>`);
      } else cells.push('<td></td>');
    }
    return `<tr data-ci="${ci}" class="${ci === state.cohortSel ? 'sel' : ''}"><td class="heat-label">${c.label}</td><td class="heat-clinics">${c.clinics}</td>${cells.join('')}</tr>`;
  }).join('');
  const avgCells = COHORT_AVG.map(v => {
    const txt = revMode ? '$' + ((1731 * v / 100 * 264 / 12) / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : v;
    return `<td><span class="heat-cell${revMode ? ' rev' : ''}">${txt}</span></td>`;
  }).join('');
  $('#heatBody').innerHTML = rows +
    `<tr class="avg-row"><td class="heat-label">Weighted avg</td><td class="heat-clinics">1,731</td>${avgCells}</tr>`;
  $('#heatTable').classList.add('traced');
}
function renderTrace(){
  const c = COHORTS[state.cohortSel];
  const labels = c.vals.map((_, i) => 'M' + (i + 1));
  drawLineChart($('#traceChart'), {
    yMin: 70, yMax: 100, yTicks: [70,80,90,100], yFmt: v => v + '%', xLabels: labels,
    lines: [
      {data: c.vals, color: '#5b8cff', width: 2.4, fill: 'rgba(91,140,255,.16)'},
      {data: COHORT_AVG.slice(0, c.vals.length), color: '#8ea3c0', width: 1.8, dashed: true}
    ]
  });
  $('#traceTitle').textContent = `${c.label} against the average`;
  $('#traceLegendName').textContent = c.label;
  $('#readingTitle').textContent = `Reading ${c.label}`;
  $('#readingCount').textContent = `${c.clinics} clinics signed up`;
  const idx = c.vals.length - 1;
  const latest = c.vals[idx];
  const avgAt = COHORT_AVG[idx];
  const lp = c.lp ?? latest;
  const gap = lp - COHORT_AVG_PRECISE[idx];
  $('#readingMonths').textContent = idx;
  $('#readingLatest').textContent = latest + '%';
  $('#readingAvg').textContent = avgAt + '%';
  const gapEl = $('#readingGap');
  gapEl.textContent = (gap > 0 ? '+' : gap < 0 ? '−' : '') + Math.abs(gap).toFixed(1) + ' pts';
  gapEl.style.color = gap < -0.05 ? '#f87171' : gap > 0.05 ? '#3dd68c' : '#fff';
}
function renderCohorts(){
  renderHeatmap();
  requestAnimationFrame(renderTrace);
}

/* ---------- INSIGHTS ---------- */
const INSIGHTS = [
  {id:'in1', type:'Risk', time:'50 min ago', title:'Harbourview Dental Group is going quiet',
   body:'Bookings at Brightfold’s largest account fell 31% in four weeks, mostly at the Clifton site. Their renewal is on 14 January and it carries $1,890 of MRR.',
   metricLabel:'Weekly bookings', metric:'−31%', metricCls:'c-red',
   action:{label:'Open account', icon:'i-building', clinic:{name:'Harbourview Dental Group', city:'Bristol'}},
   ghost:{label:'View segment', route:'#/segments/sg1'}},
  {id:'in2', type:'Opportunity', time:'3 h ago', title:'23 Practice clinics run a second site',
   body:'They book from two addresses but pay for one. On the Group plan they would add about $5,400 of MRR. Recent upgrades of this kind closed in 11 days on average.',
   metricLabel:'Practice accounts with 2 sites', metric:'+18%', metricCls:'c-green',
   action:{label:'View segment', icon:'i-layers', route:'#/segments/sg2'},
   ghost:{label:'Open campaigns', route:'#/campaigns'}},
  {id:'in3', type:'Anomaly', time:'Yesterday, 13:24', title:'Paid search trials doubled on Monday',
   body:'Paid search brought 64 trials on 26 October against a usual 30. Only 9 of them booked a patient, so the extra spend is not turning into active clinics yet.',
   metricLabel:'Trials from paid search', metric:'+113%', metricCls:'c-amber',
   action:{label:'Open funnel', icon:'i-filter', route:'#/funnels/trial'},
   ghost:{label:'View activity', route:'#/activity'}},
  {id:'in5', type:'Risk', time:'6 h ago', title:'Four failed payments in Ireland',
   body:'Four Irish clinics have a failed payment this month, $1,142 of MRR. Three use the same card issuer, so it may be the issuer, not the clinics.',
   metricLabel:'Failed payments', metric:'+33%', metricCls:'c-red',
   action:{label:'View at-risk clinics', icon:'i-building', route:'#/accounts/risk'},
   ghost:{label:'View past-due segment', route:'#/segments/sg4'}},
  {id:'in6', type:'Opportunity', time:'Yesterday, 4:24', title:'Onboarding stalls at the calendar step',
   body:'17% of new clinics never connect their calendar, and almost none of those convert. A nudge email on day 2 is the cheapest fix to test.',
   metricLabel:'Drop-off at calendar', metric:'−17%', metricCls:'c-amber',
   action:{label:'Open funnel', icon:'i-filter', route:'#/funnels/onboarding'},
   ghost:{label:'See automations', route:'#/automations'}}
];
let dismissedInsights = new Set();
function updateInsightCount(){
  const left = INSIGHTS.filter(i => !dismissedInsights.has(i.id)).length;
  const badge = document.querySelector('#sideNav .nav-item[data-nav="insights"] .nav-badge');
  if (badge){ badge.textContent = left; badge.style.display = left ? '' : 'none'; }
  const btn = $('#insightsBtn span');
  if (btn) btn.textContent = left ? `${left} new insight${left === 1 ? '' : 's'}` : 'No new insights';
  const sub = document.querySelector('[data-page="insights"] .pagehead p');
  if (sub) sub.innerHTML = `Rule-based checks over your live numbers · <b>${left} new</b> since yesterday`;
}
function renderInsights(){
  const list = INSIGHTS.filter(i => !dismissedInsights.has(i.id));
  $('#insightsList').innerHTML = list.length ? list.map((ins, ix) => {
    const tp = ins.type === 'Risk' ? 'tp-risk' : ins.type === 'Opportunity' ? 'tp-opportunity' : 'tp-anomaly';
    return `<div class="card insight-card" data-id="${ins.id}" style="animation-delay:${ix * 0.06}s">
      <div class="insight-top">
        <span class="type-pill ${tp}">${ins.type}</span>
        <span class="insight-time">${ins.time}</span>
        <span class="insight-metric">${ins.metricLabel} <strong class="${ins.metricCls}">${ins.metric}</strong></span>
      </div>
      <h3>${ins.title}</h3>
      <p class="insight-body">${ins.body}</p>
      <div class="insight-actions">
        <button type="button" class="btn-blue btn-sm" ${ins.action.route ? `data-route="${ins.action.route}"` : ''} ${ins.action.clinic ? `data-clinic="${ins.action.clinic.name}|${ins.action.clinic.city}"` : ''}><svg class="ic"><use href="#${ins.action.icon}"/></svg><span>${ins.action.label}</span></button>
        ${ins.ghost ? `<button type="button" class="btn-glass btn-sm" data-route="${ins.ghost.route}"><span>${ins.ghost.label}</span></button>` : ''}
        <button type="button" class="btn-glass btn-sm" data-dismiss="${ins.id}"><svg class="ic"><use href="#i-x"/></svg><span>Dismiss</span></button>
      </div>
    </div>`;
  }).join('') : '<div class="card"><p class="empty-state">All caught up — no new insights right now.</p></div>';
  updateInsightCount();
}

/* ---------- USERS ---------- */
const FIRST = ['Amara','Tomás','Priya','Jonas','Mei','Kwame','Sofia','Ravi','Leila','Oscar','Emma','Liam','Olivia','Noah','Ava','Sophia','Mason','Isabella','James','Mia','Benjamin','Lucas','Charlotte','Henry','Amelia','Alexander','Evelyn','Daniel','Harper','Michael'];
const LASTN = ['Okafor','Herrera','Raman','Lindqvist','Tanaka','Asante','Brennan','Menon','Haddad','Nyberg','Smith','Johnson','Brown','Taylor','Miller','Davis','Garcia','Wilson','Moore','Anderson','Thomas','Jackson','White','Harris','Martin','Clark','Lewis','Robinson','Walker','Hall'];
const ROLES = ['Owner','Admin','Admin','Dentist','Dentist','Dentist','Hygienist','Receptionist','Manager'];
function userAt(i){
  const r = mulberry(9000 + i * 37);
  const fn = FIRST[Math.floor(r() * FIRST.length)], ln = LASTN[Math.floor(r() * LASTN.length)];
  const accts = buildAccounts();
  const clinic = accts[Math.floor(r() * accts.length)];
  const domain = clinic.name.split(' ')[0].toLowerCase().replace(/[^a-z]/g, '') + 'dental.com';
  const status = i % 9 === 0 ? 'Invited' : i % 13 === 0 ? 'Away' : 'Active';
  return {
    name: fn + ' ' + ln,
    email: (fn + '.' + ln).toLowerCase().replace('á', 'a') + '@' + domain,
    clinic: clinic.name, city: clinic.city,
    role: ROLES[Math.floor(r() * ROLES.length)],
    status,
    last: LAST_ACTIVES[Math.floor(r() * LAST_ACTIVES.length)],
    sessions: 1 + Math.floor(r() * 47),
    seed: i
  };
}
function userRow(u){
  const stCls = {'Active':'st-active','Invited':'st-invited','Away':'st-away'}[u.status];
  return `<tr>
    <td><span class="cell-main" data-clinic="${u.clinic}|${u.city}"><span class="u-av" style="background:${avatarBg(u.seed)}">${initials(u.name)}</span><span class="cell-name"><b>${u.name}</b><small>${u.email}</small></span></span></td>
    <td>${u.clinic}</td><td>${u.role}</td>
    <td><span class="status-pill ${stCls}">${u.status}</span></td>
    <td>${u.last}</td><td><b>${u.sessions}</b></td>
  </tr>`;
}
function renderUsers(reset){
  if (reset) state.usersShown = 25;
  $('#usersTable thead tr').innerHTML = '<th>Person</th><th>Clinic</th><th>Role</th><th>Status</th><th>Last active</th><th>Sessions</th>';
  let html = '';
  for (let i = 0; i < state.usersShown; i++) html += userRow(userAt(i));
  $('#usersBody').innerHTML = html;
  $('#usersCount').textContent = `${state.usersShown} of 664 people`;
  $('#usersMore').style.display = state.usersShown >= 664 ? 'none' : '';
}

/* ---------- ACCOUNTS page ---------- */
function sortAccounts(list){
  return list.slice().sort((a, b) => b.mrr - a.mrr);
}
function accountRow(a){
  const hc = healthCls(a.health);
  const mrrTxt = a.mrr ? `<b>${money(a.mrr)}</b>` : '<span class="faint-note">—</span>';
  return `<tr>
    <td><span class="cell-main" data-clinic="${a.name}|${a.city}"><span class="u-av" style="background:${avatarBg([...a.name].reduce((s, c) => s + c.charCodeAt(0), 0))}">${initials(a.name)}</span><span class="cell-name"><b>${a.name}</b><small>${a.city}, ${a.country}</small></span></span></td>
    <td><span class="plan-chip"><span class="cdot" style="background:${PLAN_COLORS[a.plan]}"></span>${a.plan}</span></td>
    <td>${a.seats}</td>
    <td><span class="health-num h-${hc}">${a.health}</span></td>
    <td><canvas class="acc-spark" width="84" height="26" style="width:84px;height:26px" data-spark="${a.name}|${a.city}"></canvas></td>
    <td>${a.last}</td><td>${a.owner}</td>
    <td><span class="status-pill ${statusCls(a.status)}">${a.status}</span></td>
    <td>${mrrTxt}</td>
  </tr>`;
}
function drawAccountSparks(){
  $$('#accBody .acc-spark').forEach(cv => {
    const [name, city] = cv.dataset.spark.split('|');
    const a = ACCOUNTS.find(x => x.name === name && x.city === city);
    if (!a) return;
    const vals = usageSpark(a);
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 84, 26);
    const min = Math.min(...vals), max = Math.max(...vals), span = (max - min) || 1;
    const pts = vals.map((v, i) => ({x: i / (vals.length - 1) * 80 + 2, y: 23 - (v - min) / span * 19}));
    ctx.beginPath(); smoothPath(ctx, pts);
    ctx.strokeStyle = healthColor(a.health); ctx.lineWidth = 1.7; ctx.lineJoin = 'round'; ctx.stroke();
  });
}
function renderAccStats(){
  const accs = buildAccounts();
  const paying = accs.filter(isPaying);
  const mrr = paying.reduce((s, a) => s + a.mrr, 0);
  const avgHealth = Math.round(paying.reduce((s, a) => s + a.health, 0) / paying.length);
  const healthy = paying.filter(a => a.health >= 50).length;
  const risk = paying.filter(a => a.health < 50).length;
  const pastdue = accs.filter(a => a.status === 'Past due');
  const pastMrr = pastdue.reduce((s, a) => s + a.mrr, 0);
  const trials = accs.filter(a => a.status === 'Trial').length;
  $('#accStats').innerHTML = [
    ['i-building','Paying clinics', fmtInt(paying.length), `${trials} on trial`],
    ['i-card','MRR', money(mrr), money(Math.round(mrr / paying.length)) + ' per clinic'],
    ['i-pulse','Average health', String(avgHealth), `${healthy} healthy · ${risk} at risk`],
    ['i-bell','Past due', money(pastMrr), `${pastdue.length} clinics with a failed payment`]
  ].map(([icon, label, val, sub]) =>
    `<div class="card kpi-card stat-card"><div class="kpi-head"><svg class="ic"><use href="#${icon}"/></svg><h4>${label}</h4></div><div class="kpi-big">${val}</div><span class="stat-sub">${sub}</span></div>`).join('');
}
function renderAccountsAll(reset){
  const accs = sortAccounts(buildAccounts());
  $('#accTable thead tr').innerHTML = '<th>Clinic</th><th>Plan</th><th>Seats</th><th>Health</th><th>Usage</th><th>Last active</th><th>Owner</th><th>Status</th><th>MRR</th>';
  if (reset) state.accShown = 25;
  $('#accBody').innerHTML = accs.slice(0, state.accShown).map(accountRow).join('');
  $('#accCount').textContent = `${Math.min(state.accShown, accs.length)} of ${accs.length} clinics`;
  $('#accMore').style.display = state.accShown >= accs.length ? 'none' : '';
  drawAccountSparks();
}
function healthTrendVals(a){
  const r = mulberry([...a.name + a.city].reduce((s, c) => s + c.charCodeAt(0), 0) + 7);
  const vals = [];
  let v = Math.min(96, a.health + 18 + r() * 14);
  for (let i = 0; i < 7; i++){ vals.push(Math.round(v)); v = Math.max(a.health - 2, v - r() * 8); }
  vals[6] = a.health;
  return vals;
}
function renderRiskCardsPage(){
  const risk = atRiskList();
  const total = risk.reduce((s, a) => s + a.mrr, 0);
  const sumEl = document.querySelector('.risk-summary-big');
  if (sumEl) sumEl.textContent = money(total);
  $('#riskCards').innerHTML = risk.map(a =>
    `<div class="risk-item" data-clinic="${a.name}|${a.city}">
       <div class="risk-item-top">
         <div><h5>${a.name}</h5><p class="rmeta">${a.city} · ${a.plan}</p></div>
         <div class="risk-amt">${money(a.mrr)}<small>per month</small></div>
       </div>
       <div class="risk-health">
         ${trendSVG(healthTrendVals(a), healthColor(a.health))}
         <span class="health-num h-${healthCls(a.health)}">${a.health}</span>
         <span class="hh">health</span>
       </div>
       <ul class="risk-reasons">${(a.riskReasons || []).map(r => `<li>${r}</li>`).join('')}</ul>
     </div>`).join('');
}
function renderAccountsTab(){
  const risk = state.accView === 'risk';
  $$('#accTabs .seg-tab').forEach(t => t.classList.toggle('active', t.dataset.view === state.accView));
  $('#accAllWrap').hidden = risk;
  $('#accRiskWrap').hidden = !risk;
  $('#accTitle').textContent = risk ? 'At risk' : 'All clinics';
  if (risk) renderRiskCardsPage();
  else renderAccountsAll(false);
}

/* ---------- SEGMENTS ---------- */
const SEG_FIELDS = [
  {key:'plan', label:'Plan', ops:['is','is-not'], values:['Solo','Practice','Group','Enterprise']},
  {key:'health', label:'Health', ops:['lt','gt'], values:null},
  {key:'seats', label:'Seats', ops:['gt','lt'], values:null},
  {key:'status', label:'Status', ops:['is','is-not'], values:['Active','Past due','Trial','Cancelled']},
  {key:'country', label:'Country', ops:['is','is-not'], values:['United Kingdom','Ireland','Canada','Australia','Netherlands']},
  {key:'source', label:'Came from', ops:['is','is-not'], values:['Organic search','Paid search','Clinic referrals','Dental suppliers','Direct']},
  {key:'addon', label:'Add-on', ops:['is','is-not'], values:['SMS reminders','Recall add-on','None']}
];
const OP_LABEL = {is:'is', 'is-not':'is not', lt:'less than', gt:'greater than'};
function ruleText(r){
  const f = SEG_FIELDS.find(x => x.key === r.f);
  const label = r.f === 'source' ? 'Came from' : f.label;
  return `${label} ${OP_LABEL[r.o]} ${r.v}`;
}
function matchRule(a, r){
  const val = a[r.f];
  if (r.o === 'is') return String(val) === String(r.v);
  if (r.o === 'is-not') return String(val) !== String(r.v);
  if (r.o === 'lt') return Number(val) < Number(r.v);
  if (r.o === 'gt') return Number(val) > Number(r.v);
  return true;
}
const matchRules = (a, rules) => rules.every(r => matchRule(a, r));
const SEG_DEFAULTS = [
  {id:'sg1', name:'Enterprise at risk', desc:'Big accounts whose health has dropped under 50.', owner:'Priya Raman', rules:[{f:'plan',o:'is',v:'Enterprise'},{f:'health',o:'lt',v:'50'}]},
  {id:'sg2', name:'Upgrade candidates', desc:'Practice clinics with room to grow.', owner:'Amara Okafor', rules:[{f:'plan',o:'is',v:'Practice'},{f:'seats',o:'gt',v:'8'},{f:'health',o:'gt',v:'70'}]},
  {id:'sg3', name:'No SMS reminders', desc:'Active clinics not using the SMS add-on.', owner:'Mei Tanaka', rules:[{f:'status',o:'is',v:'Active'},{f:'addon',o:'is-not',v:'SMS reminders'}]},
  {id:'sg4', name:'Past due', desc:'Clinics with a failed payment right now.', owner:'Priya Raman', rules:[{f:'status',o:'is',v:'Past due'}]},
  {id:'sg5', name:'Irish clinics', desc:'Clinics based in Ireland.', owner:'Oscar Nyberg', rules:[{f:'country',o:'is',v:'Ireland'}]},
  {id:'sg6', name:'Referral champions', desc:'Came from clinic referrals and thriving.', owner:'Tomás Herrera', rules:[{f:'source',o:'is',v:'Clinic referrals'},{f:'health',o:'gt',v:'80'}]}
];
let SEGMENTS = loadJSON('nimbra.segments.v1', null) || SEG_DEFAULTS.map(s => ({...s, rules: s.rules.map(r => ({...r}))}));
function segMatched(seg){ return buildAccounts().filter(a => matchRules(a, seg.rules)); }
function renderSegmentsGrid(){
  $('#segmentsGrid').innerHTML = SEGMENTS.map(seg => {
    const matched = segMatched(seg);
    const mrr = matched.filter(isPaying).reduce((s, a) => s + a.mrr, 0);
    return `<div class="card segment-card" data-seg="${seg.id}" role="button" tabindex="0">
      <h3>${seg.name}</h3>
      <p class="card-sub">${seg.desc}</p>
      <ul class="seg-rules-mini">${seg.rules.map(r => `<li><span class="cdot"></span>${ruleText(r)}</li>`).join('')}</ul>
      <div class="seg-card-foot"><strong>${matched.length} clinic${matched.length === 1 ? '' : 's'}</strong><span>${money(mrr)} MRR</span></div>
    </div>`;
  }).join('');
}
function renderSegBuilder(){
  const rows = state.segDraft.map((r, i) => {
    const fd = SEG_FIELDS.find(x => x.key === r.f);
    const fieldOpts = SEG_FIELDS.map(x => `<option value="${x.key}"${x.key === r.f ? ' selected' : ''}>${x.label}</option>`).join('');
    const opOpts = fd.ops.map(o => `<option value="${o}"${o === r.o ? ' selected' : ''}>${OP_LABEL[o]}</option>`).join('');
    const valCtl = fd.values
      ? `<select data-rf="v">${fd.values.map(v => `<option${String(v) === String(r.v) ? ' selected' : ''}>${v}</option>`).join('')}</select>`
      : `<input type="number" data-rf="v" value="${r.v}">`;
    return `${i === 0 ? '<div class="rule-conn"><span class="and-tag">where</span></div>' : '<div class="rule-conn"><span class="and-tag">and</span></div>'}
      <div class="rule-row" data-ri="${i}">
        <select data-rf="f">${fieldOpts}</select>
        <select data-rf="o">${opOpts}</select>
        ${valCtl}
        <button type="button" class="icon-btn rm" data-rm="${i}" title="Remove rule" ${state.segDraft.length === 1 ? 'disabled style="opacity:.35"' : ''}><svg class="ic"><use href="#i-x"/></svg></button>
      </div>`;
  }).join('');
  $('#segRules').innerHTML = rows;
  segBuilderPreview();
}
function segBuilderPreview(){
  const matched = buildAccounts().filter(a => matchRules(a, state.segDraft));
  const mrr = matched.filter(isPaying).reduce((s, a) => s + a.mrr, 0);
  $('#segLiveCount').textContent = matched.length;
  $('#segLiveMrr').textContent = money(mrr) + ' MRR';
  $('#segSummary').innerHTML = state.segDraft.map(r => `<div class="rule-line"><span class="cdot"></span>${ruleText(r)}</div>`).join('');
}
function openSegBuilder(param){
  if (param && param !== 'new'){
    const seg = SEGMENTS.find(s => s.id === param);
    if (seg){
      state.segEditId = seg.id;
      state.segDraft = seg.rules.map(r => ({...r}));
      $('#segName').value = seg.name;
      $('#segDesc').value = seg.desc || '';
      $('#segBuilderTitle').textContent = 'Edit segment';
      renderSegBuilder();
      return;
    }
  }
  state.segEditId = null;
  state.segDraft = [{f:'plan', o:'is', v:'Enterprise'}, {f:'health', o:'lt', v:'50'}];
  $('#segName').value = '';
  $('#segDesc').value = '';
  $('#segBuilderTitle').textContent = 'New segment';
  renderSegBuilder();
}
function saveSegBuilder(){
  const name = $('#segName').value.trim() || 'Untitled segment';
  const desc = $('#segDesc').value.trim();
  if (state.segEditId){
    const seg = SEGMENTS.find(s => s.id === state.segEditId);
    Object.assign(seg, {name, desc, rules: state.segDraft.map(r => ({...r}))});
    toast(`Segment <b>${name}</b> updated.`);
  } else {
    const maxN = SEGMENTS.reduce((m, s) => Math.max(m, parseInt((s.id || 'sg0').replace('sg', '')) || 0), 0);
    const seg = {id: 'sg' + (maxN + 1), name, desc, owner: 'Amara Okafor', rules: state.segDraft.map(r => ({...r}))};
    SEGMENTS.push(seg);
    state.segEditId = seg.id;
    toast(`Segment <b>${name}</b> saved.`);
  }
  saveJSON('nimbra.segments.v1', SEGMENTS);
  location.hash = '#/segments/' + state.segEditId;
}
function renderSegDetail(id){
  const seg = SEGMENTS.find(s => s.id === id) || SEGMENTS[0];
  const matched = segMatched(seg).sort((a, b) => b.mrr - a.mrr);
  const mrr = matched.filter(isPaying).reduce((s, a) => s + a.mrr, 0);
  const avg = matched.length ? Math.round(matched.reduce((s, a) => s + a.health, 0) / matched.length) : 0;
  $('#segDetailName').textContent = seg.name;
  $('#segDetailDesc').textContent = seg.desc || '';
  $('#segDetailStats').innerHTML = [
    ['i-layers','Matching clinics', String(matched.length)],
    ['i-card','MRR', money(mrr)],
    ['i-pulse','Average health', String(avg)],
    ['i-user','Owner', seg.owner || 'Amara Okafor']
  ].map(([icon, label, val]) =>
    `<div class="card kpi-card stat-card"><div class="kpi-head"><svg class="ic"><use href="#${icon}"/></svg><h4>${label}</h4></div><div class="kpi-big">${val}</div></div>`).join('');
  $('#segDetailRules').innerHTML = seg.rules.map(r => `<div class="rule-line"><span class="cdot"></span>${ruleText(r)}</div>`).join('');
  const growth = MONTHS12.map((_, i) => Math.max(1, Math.round(matched.length * (0.72 + i * 0.026))));
  growth[11] = matched.length;
  requestAnimationFrame(() => drawLineChart($('#segSizeChart'), {
    yMin: 0, yMax: Math.max(10, Math.ceil(matched.length * 1.2)), yTicks: [0, Math.round(matched.length / 2), matched.length],
    xLabels: MONTHS12, lines: [{data: growth, color: '#5b8cff', width: 2.2, fill: 'rgba(91,140,255,.18)'}]
  }));
  $('#segClinicsBody').innerHTML = matched.length ? matched.slice(0, 25).map(a =>
    `<tr><td><b>${a.name}</b><span class="sub">${a.city}, ${a.country}</span></td><td>${a.plan}</td><td><span class="health-num h-${healthCls(a.health)}">${a.health}</span></td><td><b>${money(a.mrr)}</b></td></tr>`).join('')
    : '<tr><td colspan="4" style="text-align:center;color:var(--faint);padding:22px">No clinics match these rules.</td></tr>';
  state.segDetailId = seg.id;
}

/* ---------- REPORTS ---------- */
const REPORT_DATA = {
  mrr: {title:'MRR', label:'Monthly recurring revenue', fmt: v => money(v), additive: true, groups:{
    plan:[['Solo',5478,'#34d399'],['Practice',17500,'#5b8cff'],['Group',12781,'#2dd4bf'],['Enterprise',13026,'#f5a623']],
    country:[['United Kingdom',29840,'#5b8cff'],['Canada',7320,'#2dd4bf'],['Ireland',4120,'#34d399'],['Australia',4860,'#f5a623'],['Netherlands',2645,'#a78bfa']],
    channel:[['Organic search',20240,'#5b8cff'],['Paid search',9840,'#2dd4bf'],['Clinic referrals',8920,'#34d399'],['Dental suppliers',5210,'#f5a623'],['Direct',4575,'#f87171']]
  }},
  nrr: {title:'Net revenue retention', label:'Net revenue retention', fmt: v => v.toFixed(1) + '%', additive: false, overall:'106.4%', groups:{
    plan:[['Solo',98.2,'#34d399'],['Practice',108.4,'#5b8cff'],['Group',112.1,'#2dd4bf'],['Enterprise',118.6,'#f5a623']],
    country:[['United Kingdom',107.9,'#5b8cff'],['Canada',104.2,'#2dd4bf'],['Ireland',102.8,'#34d399'],['Australia',105.5,'#f5a623'],['Netherlands',101.4,'#a78bfa']],
    channel:[['Organic search',104.8,'#5b8cff'],['Paid search',101.9,'#2dd4bf'],['Clinic referrals',111.3,'#34d399'],['Dental suppliers',106.7,'#f5a623'],['Direct',103.4,'#f87171']]
  }},
  trials: {title:'New trials', label:'New trials', fmt: v => fmtInt(v), additive: true, groups:{
    plan:[['Solo',402,'#34d399'],['Practice',388,'#5b8cff'],['Group',121,'#2dd4bf'],['Enterprise',50,'#f5a623']],
    country:[['United Kingdom',614,'#5b8cff'],['Canada',142,'#2dd4bf'],['Ireland',71,'#34d399'],['Australia',89,'#f5a623'],['Netherlands',45,'#a78bfa']],
    channel:[['Organic search',47,'#5b8cff'],['Paid search',110,'#2dd4bf'],['Clinic referrals',63,'#34d399'],['Dental suppliers',31,'#f5a623'],['Direct',47,'#f87171']]
  }},
  churned: {title:'Churned MRR', label:'Churned MRR', fmt: v => money(v), additive: true, groups:{
    plan:[['Solo',96,'#34d399'],['Practice',188,'#5b8cff'],['Group',141,'#2dd4bf'],['Enterprise',167,'#f5a623']],
    country:[['United Kingdom',352,'#5b8cff'],['Canada',98,'#2dd4bf'],['Ireland',54,'#34d399'],['Australia',61,'#f5a623'],['Netherlands',27,'#a78bfa']],
    channel:[['Organic search',214,'#5b8cff'],['Paid search',171,'#2dd4bf'],['Clinic referrals',88,'#34d399'],['Dental suppliers',66,'#f5a623'],['Direct',53,'#f87171']]
  }},
  arpa: {title:'Average revenue per account', label:'Average revenue per account', fmt: v => money(v), additive: false, overall:'$264', groups:{
    plan:[['Solo',83,'#34d399'],['Practice',208,'#5b8cff'],['Group',492,'#2dd4bf'],['Enterprise',1447,'#f5a623']],
    country:[['United Kingdom',271,'#5b8cff'],['Canada',238,'#2dd4bf'],['Ireland',244,'#34d399'],['Australia',256,'#f5a623'],['Netherlands',229,'#a78bfa']],
    channel:[['Organic search',241,'#5b8cff'],['Paid search',198,'#2dd4bf'],['Clinic referrals',312,'#34d399'],['Dental suppliers',276,'#f5a623'],['Direct',219,'#f87171']]
  }},
  clinics: {title:'Paying clinics', label:'Paying clinics', fmt: v => fmtInt(v), additive: true, groups:{
    plan:[['Solo',66,'#34d399'],['Practice',84,'#5b8cff'],['Group',26,'#2dd4bf'],['Enterprise',9,'#f5a623']],
    country:[['United Kingdom',110,'#5b8cff'],['Canada',31,'#2dd4bf'],['Ireland',17,'#34d399'],['Australia',19,'#f5a623'],['Netherlands',8,'#a78bfa']],
    channel:[['Organic search',79,'#5b8cff'],['Paid search',44,'#2dd4bf'],['Clinic referrals',31,'#34d399'],['Dental suppliers',19,'#f5a623'],['Direct',12,'#f87171']]
  }}
};
let REPORTS = [
  {id:'rp1', name:'MRR by plan', desc:'Monthly recurring revenue grouped by plan', value:'$48,785', delta:'↑ 2.7%', cls:'up', author:'Amara', time:'2h ago', schedule:'weekly', metric:'mrr', group:'plan'},
  {id:'rp2', name:'Net revenue retention', desc:'Expansion net of contraction and churn, trailing 12 months', value:'106.4%', delta:'↑ 2.1%', cls:'up', author:'Tomás', time:'Yesterday, 8:24', schedule:'monthly', metric:'nrr', group:'plan'},
  {id:'rp3', name:'New trials by channel', desc:'Trials started in October, by the channel that brought them', value:'961', delta:'↑ 6.5%', cls:'up', author:'Jonas', time:'Sun, 10:24', schedule:'', metric:'trials', group:'channel'},
  {id:'rp4', name:'Churned MRR', desc:'Recurring revenue lost to cancellations this month', value:'$592', delta:'→ 0.0%', cls:'flat', author:'Priya', time:'5h ago', schedule:'weekly', metric:'churned', group:'plan'},
  {id:'rp5', name:'Revenue by country', desc:'Monthly recurring revenue grouped by clinic country', value:'$48,785', delta:'↑ 2.7%', cls:'up', author:'Ravi', time:'20 Oct', schedule:'monthly', metric:'mrr', group:'country'},
  {id:'rp6', name:'Average revenue per account', desc:'MRR divided by paying clinics', value:'$264', delta:'↓ 0.4%', cls:'down', author:'Tomás', time:'17 Oct', schedule:'', metric:'arpa', group:'plan'},
  {id:'rp7', name:'Active clinics', desc:'Clinics paying at the end of October', value:'185', delta:'↑ 3.4%', cls:'up', author:'Priya', time:'Sat, 10:24', schedule:'daily', metric:'clinics', group:'plan'}
];
const savedCustom = loadJSON('nimbra.reports.v1', []);
if (Array.isArray(savedCustom)) savedCustom.forEach(r => { if (!REPORTS.find(x => x.id === r.id)) REPORTS.push(r); });
function reportSparkData(id){
  const r = mulberry([...id].reduce((s, c) => s + c.charCodeAt(0) * 31, 7));
  const vals = []; let v = 50 + r() * 20;
  for (let i = 0; i < 12; i++){ vals.push(v); v = Math.max(8, v + (r() - 0.44) * 12); }
  return vals;
}
function renderReports(){
  $('#reportsGrid').innerHTML = REPORTS.map(r =>
    `<div class="card report-card" data-report="${r.id}">
       <h3>${r.name}</h3>
       <p class="card-sub">${r.desc}</p>
       <div class="report-value">${r.value}</div>
       <span class="delta-pill ${r.cls}" style="margin-top:8px">${r.delta}</span>
       <canvas class="spark spark-cv" data-spark="${r.id}"></canvas>
       <div class="report-meta">
         <span>${r.author} · ${r.time}</span>
         ${r.schedule ? `<span class="sched-chip"><svg class="ic"><use href="#${'i-clock'}"/></svg>${r.schedule[0].toUpperCase() + r.schedule.slice(1)}</span>` : '<span class="sched-chip">Not scheduled</span>'}
       </div>
     </div>`).join('');
  requestAnimationFrame(() => {
    $$('#reportsGrid .spark-cv').forEach(cv => drawSpark(cv, reportSparkData(cv.dataset.spark), '#5b8cff'));
  });
}
function rbDataset(){
  const metric = $('#rbMetric').value, group = $('#rbGroup').value;
  return {metric, group, md: REPORT_DATA[metric], rows: REPORT_DATA[metric].groups[group]};
}
function renderRbPreview(){
  const {metric, group, md, rows} = rbDataset();
  const total = rows.reduce((s, r) => s + r[1], 0);
  const big = md.overall || md.fmt(total);
  $('#rbBig').textContent = (metric === 'trials' && group === 'channel' && state.rbId === 'rp3') ? '297' : big;
  $('#rbPreviewTitle').textContent = `${md.title} · October by ${group}`;
  const maxV = Math.max(...rows.map(r => r[1]));
  $('#rbBreakdown').innerHTML = rows.map(([label, v, color]) => {
    const pct = md.additive ? (v / total * 100) : null;
    return `<div class="rb-row">
      <div class="rb-row-top"><span>${label}</span><span>${pct != null ? `<span class="faint-note" style="margin-right:10px">${trim1(pct)}%</span>` : ''}<strong>${md.fmt(v)}</strong></span></div>
      <div class="rb-bar"><i style="width:${v / maxV * 100}%;background:${color}"></i></div>
    </div>`;
  }).join('');
}
function openRbBuilder(id){
  state.rbId = (id && id !== 'new') ? id : null;
  const r = state.rbId ? REPORTS.find(x => x.id === state.rbId) : null;
  $('#rbName').value = r ? r.name : '';
  $('#rbMetric').value = r ? r.metric : 'mrr';
  $('#rbGroup').value = r ? r.group : 'plan';
  $('#rbSchedule').value = r ? r.schedule : '';
  renderRbPreview();
}
function persistCustomReports(){
  saveJSON('nimbra.reports.v1', REPORTS.filter(r => !['rp1','rp2','rp3','rp4','rp5','rp6','rp7'].includes(r.id)));
}
function saveRbReport(){
  const {metric, group, md, rows} = rbDataset();
  const total = rows.reduce((s, r) => s + r[1], 0);
  const value = md.overall || md.fmt(total);
  const name = $('#rbName').value.trim() || `${md.title} by ${group}`;
  const schedule = $('#rbSchedule').value;
  if (state.rbId){
    const r = REPORTS.find(x => x.id === state.rbId);
    if (r) Object.assign(r, {name, metric, group, schedule, value});
    toast(`Report <b>${name}</b> saved.`);
  } else {
    const maxN = REPORTS.reduce((m, x) => Math.max(m, parseInt((x.id || 'rp0').replace('rp', '')) || 0), 0);
    REPORTS.push({id:'rp' + (maxN + 1), name, desc: `${md.label} grouped by ${group}`, value, delta:'New', cls:'flat', author:'Amara', time:'just now', schedule, metric, group});
    toast(`Report <b>${name}</b> created.`);
  }
  persistCustomReports();
  location.hash = '#/reports';
}

/* ---------- ACTIVITY page ---------- */
function renderActivityPage(){
  const evs = buildEvents();
  const filtered = state.actCat === 'all' ? evs : evs.filter(e => e.cat === state.actCat);
  const shown = filtered.slice(0, state.actLimit);
  const groups = [];
  shown.forEach(e => {
    if (!groups.length || groups[groups.length - 1].label !== e.group) groups.push({label: e.group, items: []});
    groups[groups.length - 1].items.push(e);
  });
  $('#activityGroups').innerHTML = groups.length ? groups.map(g =>
    `<div class="act-group"><h4>${g.label}</h4>${g.items.map(e =>
      `<div class="act-item"><span class="act-time">${e.time}</span>
         <div class="a-body"><div class="a-text">${e.lead}</div><div class="a-meta">${e.meta}</div></div>
         ${e.amt ? `<span class="act-amt ${e.amtCls}">${e.amt}</span>` : ''}
       </div>`).join('')}</div>`).join('')
    : '<p class="empty-state">No events in this category.</p>';
  $('#actCount').textContent = `${shown.length} of ${filtered.length}`;
  $('#actMore').style.display = shown.length >= filtered.length ? 'none' : '';
}

/* ---------- INTEGRATIONS ---------- */
let INTEGRATIONS = [
  {name:'Ledgerline', cat:'Billing', desc:'Subscriptions, invoices and failed payments.', sync:'4 min ago', mins:4, records:18420, schedule:'Every 5 min', bg:'linear-gradient(145deg,#3d8bff,#2563eb)', connected:true},
  {name:'Pipewise', cat:'CRM', desc:'Deals, owners and renewal dates.', sync:'22 min ago', mins:22, records:6310, schedule:'Every 15 min', bg:'linear-gradient(145deg,#9b6bff,#6d28d9)', connected:true},
  {name:'Chatterbox', cat:'Messaging', desc:'Alerts and the weekly digest in your channels.', sync:'1 h ago', mins:60, records:412, schedule:'On event', bg:'linear-gradient(145deg,#14b8a6,#0f766e)', connected:true},
  {name:'Deepwell', cat:'Warehouse', desc:'Sends every metric to your data warehouse nightly.', sync:'9 h ago', mins:540, records:2904118, schedule:'Nightly', bg:'linear-gradient(145deg,#0ea5e9,#0369a1)', connected:true, stale:true},
  {name:'Postmark Bay', cat:'Marketing', desc:'Sends lifecycle and campaign email.', sync:'40 min ago', mins:40, records:88612, schedule:'On event', bg:'linear-gradient(145deg,#f59e0b,#b45309)', connected:true},
  {name:'Trailmark', cat:'Product', desc:'In-app events from the Brightfold web app.', sync:'1 min ago', mins:1, records:1240966, schedule:'Live', bg:'linear-gradient(145deg,#ec4899,#be185d)', connected:true},
  {name:'Helpdock', cat:'Support', desc:'Ticket volume per account feeds the health score.', available:true, bg:'linear-gradient(145deg,#64748b,#334155)', schedule:'On event'},
  {name:'Signal SMS', cat:'Messaging', desc:'Text messages for SMS campaigns.', available:true, bg:'linear-gradient(145deg,#22c55e,#15803d)', schedule:'On event'},
  {name:'Formstack Lane', cat:'Marketing', desc:'Website forms and demo requests.', available:true, bg:'linear-gradient(145deg,#f97316,#c2410c)', schedule:'On event'}
];
function intCard(it){
  if (it.connected){
    return `<div class="card int-card">
      <div class="int-top">
        <span class="int-logo" style="background:${it.bg}">${initials(it.name)}</span>
        <span><span class="int-name">${it.name}</span><span class="int-cat" style="display:block">${it.cat}</span></span>
        ${it.stale ? '<span class="warn-chip" style="margin-left:auto">Needs a look</span>' : '<span class="live-pill" style="margin-left:auto"><i class="dot"></i>Live</span>'}
      </div>
      <p class="int-desc">${it.desc}</p>
      <div class="int-stats">
        <div><span>Last sync</span><strong>${it.sync}</strong></div>
        <div><span>Records</span><strong>${fmtInt(it.records)}</strong></div>
        <div><span>Schedule</span><strong>${it.schedule}</strong></div>
      </div>
      ${it.stale ? `<button type="button" class="btn-glass btn-sm connect-btn" data-retry="${it.name}"><svg class="ic"><use href="#i-refresh"/></svg><span>Retry sync now</span></button>` : ''}
    </div>`;
  }
  return `<div class="card int-card">
    <div class="int-top">
      <span class="int-logo" style="background:${it.bg}">${initials(it.name)}</span>
      <span><span class="int-name">${it.name}</span><span class="int-cat" style="display:block">${it.cat}</span></span>
    </div>
    <p class="int-desc">${it.desc}</p>
    <button type="button" class="btn-blue btn-sm connect-btn" data-connect="${it.name}"><svg class="ic"><use href="#i-plus"/></svg><span>Connect</span></button>
  </div>`;
}
function renderIntegrations(){
  const conn = INTEGRATIONS.filter(i => i.connected);
  const avail = INTEGRATIONS.filter(i => i.available);
  const totalRecs = conn.reduce((s, i) => s + i.records, 0);
  const fresh = conn.reduce((m, i) => Math.min(m, i.mins), 1e9);
  const staleN = conn.filter(i => i.stale).length;
  $('#intStats').innerHTML = [
    ['i-grid','Connected', `${conn.length} of 9 available`, ''],
    ['i-pulse','Records synced', compactNum(totalRecs), 'all time'],
    ['i-clock','Freshest sync', fresh === 0 ? 'just now' : fresh < 60 ? `${fresh} min ago` : '1 h ago', 'Trailmark streams live'],
    ['i-bell','Needs a look', String(staleN), staleN ? 'Deepwell is overdue' : 'everything current']
  ].map(([icon, label, val, sub]) =>
    `<div class="card kpi-card stat-card"><div class="kpi-head"><svg class="ic"><use href="#${icon}"/></svg><h4>${label}</h4></div><div class="kpi-big">${val}</div>${sub ? `<span class="stat-sub">${sub}</span>` : ''}</div>`).join('');
  const head = document.querySelector('[data-page="integrations"] .pagehead p');
  if (head) head.innerHTML = `${conn.length} tools connected · ${compactNum(totalRecs)} records flowing into Nimbra${staleN ? ` · <b>${staleN} needs a look</b>` : ''}`;
  $('#intConnectedGrid').innerHTML = conn.map(intCard).join('');
  $('#intAvailableGrid').innerHTML = avail.map(intCard).join('');
}

/* ---------- AUTOMATIONS ---------- */
let AUTOMATIONS = [
  {id:'au1', name:'Rescue failed payments', trigger:'When a payment fails', icon:'i-card', runs:214, success:71, last:'6 h ago', running:true,
   steps:[['i-clock','Wait','Wait 2 hours before the first nudge, so a bank retry can land first.'],['i-mail','Send email','Send “Your card didn’t go through” with a secure update link and the amount due.'],['i-filter','If / else','If the payment clears within 48 hours the workflow stops. Otherwise it continues.'],['i-check','Create task','Create a task for Customer success with the clinic, amount and failure reason.']]},
  {id:'au2', name:'Health drop alert', trigger:'When health falls under 45', icon:'i-pulse', runs:96, success:88, last:'50 min ago', running:true,
   steps:[['i-bell','Send alert','Post to #account-health in Chatterbox with the clinic and what changed.'],['i-filter','If / else','If health is still under 45 after 3 days, escalate to the account owner.'],['i-check','Create task','Create a follow-up task for the account owner.']]},
  {id:'au3', name:'Trial day-2 nudge', trigger:'When a trial starts', icon:'i-mail', runs:1382, success:43, last:'12 min ago', running:true,
   steps:[['i-clock','Wait','Wait 1 day after the trial starts.'],['i-mail','Send email','“Connect your calendar to book your first patient” with a 2-minute setup link.'],['i-filter','If / else','If the calendar is connected, mark the goal as reached.']]},
  {id:'au4', name:'Second-site upgrade', trigger:'When a practice adds a 2nd site', icon:'i-building', runs:31, success:58, last:'16 Oct', running:false,
   steps:[['i-mail','Send email','Show the Group-plan upgrade with the second site priced in.'],['i-check','Create task','Create a task for Sales to follow up within a week.']]},
  {id:'au5', name:'Weekly revenue digest', trigger:'When every monday 08:00', icon:'i-doc', runs:52, success:100, last:'Mon, 8:00', running:true,
   steps:[['i-chart','Collect report','Pull MRR, month movement and at-risk clinics for the week just ended.'],['i-mail','Send digest','Email the digest to Revenue and post a summary in Chatterbox.']]},
  {id:'au6', name:'Sync churn reasons', trigger:'When an account cancels', icon:'i-refresh', runs:74, success:97, last:'Yesterday, 4:24', running:true,
   steps:[['i-refresh','Update fields','Write the churn reason and final MRR onto the Pipewise deal.'],['i-bell','Notify team','Post to #churn-signals with the reason and the account owner.']]}
];
function renderAutoStats(){
  const running = AUTOMATIONS.filter(a => a.running);
  const totalRuns = AUTOMATIONS.reduce((s, a) => s + a.runs, 0);
  const goalPct = running.length ? Math.round(running.reduce((s, a) => s + a.runs * a.success, 0) / running.reduce((s, a) => s + a.runs, 0)) : 0;
  const wrap = $('#autoStats');
  wrap.style.gridTemplateColumns = 'repeat(3,1fr)';
  wrap.innerHTML = [
    ['i-zap','Running', String(running.length), `${AUTOMATIONS.length} workflows switched on`],
    ['i-refresh','Runs', fmtInt(totalRuns), 'since they were created'],
    ['i-check','Reached the goal', goalPct + '%', 'of runs, weighted']
  ].map(([icon, label, val, sub]) =>
    `<div class="card kpi-card stat-card"><div class="kpi-head"><svg class="ic"><use href="#${icon}"/></svg><h4>${label}</h4></div><div class="kpi-big">${val}</div><span class="stat-sub">${sub}</span></div>`).join('');
  const head = document.querySelector('[data-page="automations"] .pagehead p');
  if (head) head.innerHTML = `${running.length} of ${AUTOMATIONS.length} workflows running · <b>${fmtInt(totalRuns)} runs</b> so far`;
}
function renderAutoList(){
  renderAutoStats();
  $('#autoList').innerHTML = AUTOMATIONS.map(a =>
    `<div class="card auto-row" data-auto="${a.id}">
       <span class="auto-ic"><svg class="ic"><use href="#${a.icon}"/></svg></span>
       <span class="a-main"><h4>${a.name}</h4><p class="a-trig">${a.trigger} → ${a.steps.length} steps</p></span>
       <span class="a-nums">
         <span><strong>${fmtInt(a.runs)}</strong>Runs</span>
         <span><strong>${a.success}%</strong>Success</span>
         <span><strong>${a.last}</strong>Last run</span>
       </span>
       <button type="button" class="switch${a.running ? ' on' : ''}" data-autotoggle="${a.id}" role="switch" aria-checked="${a.running}" title="${a.running ? 'Pause' : 'Resume'}"><span class="knob"></span></button>
     </div>`).join('');
}
function renderAutoDetail(id){
  const a = AUTOMATIONS.find(x => x.id === id) || AUTOMATIONS[0];
  $('#autoDetailTitle').textContent = a.name;
  $('#autoDetailSub').textContent = `${fmtInt(a.runs)} runs · ${a.success}% reached the goal · last ${a.last}`;
  const tg = $('#autoDetailToggle');
  tg.classList.toggle('on', a.running);
  tg.setAttribute('aria-checked', a.running);
  $('#autoDetailState').textContent = a.running ? 'Running' : 'Paused';
  $('#autoFlow').innerHTML = a.steps.map((s, i) =>
    `<div class="flow-step">
       <span class="flow-ic"><span class="flow-num">${i + 1}</span><svg class="ic ic-lg"><use href="#${s[0]}"/></svg></span>
       <span><h5>${s[1]}</h5><p>${s[2]}</p></span>
     </div>`).join('');
  state.autoDetailId = a.id;
}
function setAutoRunning(id, val){
  const a = AUTOMATIONS.find(x => x.id === id);
  if (!a) return;
  a.running = val;
  renderAutoStats();
  if (state.currentPage === 'automations') renderAutoList();
  if (state.currentPage === 'autodetail' && state.autoDetailId === id){
    const tg = $('#autoDetailToggle');
    tg.classList.toggle('on', val);
    tg.setAttribute('aria-checked', val);
    $('#autoDetailState').textContent = val ? 'Running' : 'Paused';
  }
  toast(val ? `<b>${a.name}</b> is running.` : `<b>${a.name}</b> paused.`);
}

/* ---------- TEAMS ---------- */
let TEAM = [
  {name:'Amara Okafor', you:true, role:'Head of Revenue', email:'amara@brightfold.io', access:'Owner', team:'Revenue', last:'1 min ago'},
  {name:'Tomás Herrera', role:'Revenue analyst', email:'tomas@brightfold.io', access:'', team:'Revenue', last:'14 min ago'},
  {name:'Priya Raman', role:'Customer success lead', email:'priya@brightfold.io', access:'', team:'Customer success', last:'42 min ago'},
  {name:'Jonas Lindqvist', role:'Growth marketer', email:'jonas@brightfold.io', access:'', team:'Growth', last:'3 h ago'},
  {name:'Mei Tanaka', role:'Lifecycle marketer', email:'mei@brightfold.io', access:'', team:'Growth', last:'Yesterday, 8:24'},
  {name:'Kwame Asante', role:'Account manager', email:'kwame@brightfold.io', access:'', team:'Customer success', last:'5 h ago'},
  {name:'Sofia Brennan', role:'Data engineer', email:'sofia@brightfold.io', access:'', team:'Data', last:'2 h ago'},
  {name:'Ravi Menon', role:'Finance partner', email:'ravi@brightfold.io', access:'', team:'Revenue', last:'Sun, 10:24'},
  {name:'Leila Haddad', role:'Onboarding specialist', email:'leila@brightfold.io', access:'', team:'Customer success', last:'7 h ago'},
  {name:'Oscar Nyberg', role:'Sales lead', email:'oscar@brightfold.io', access:'', team:'Growth', last:'9 Oct', away:true}
];
function renderTeams(){
  $('#teamsBody').innerHTML = TEAM.map((m, i) =>
    `<tr>
       <td><span class="cell-main"><span class="u-av" style="background:${avatarBg(i * 2 + 1)}">${initials(m.name)}</span><span class="cell-name"><b>${m.name}${m.you ? ' (you)' : ''}</b><small>${m.role} · ${m.email}</small></span></span></td>
       <td>${m.access ? `<span class="status-pill st-trial">${m.access}</span>` : '<span class="faint-note">Member</span>'}</td>
       <td>${m.team}</td>
       <td>${m.last}${m.last === 'Invited' ? ' <span class="status-pill st-invited">Invited</span>' : ''}</td>
       <td><button type="button" class="icon-btn" title="More"><svg class="ic"><use href="#i-dots"/></svg></button></td>
     </tr>`).join('');
  $('#teamCount').textContent = TEAM.length + ' people';
  const invited = TEAM.filter(m => m.last === 'Invited' || m.away).length;
  const head = document.querySelector('[data-page="teams"] .pagehead p');
  if (head) head.innerHTML = `<b>${TEAM.length} people</b> in 4 teams${invited ? ` · ${invited} invited or away` : ''}`;
}

/* ---------- SETTINGS & goal ---------- */
const DEF_SETTINGS = {workspace:'Brightfold', legal:'Brightfold Software Ltd', website:'brightfold.io', currency:'$', fiscal:'January', tz:'Europe/London (GMT)', goal:60000};
let SETTINGS = {...DEF_SETTINGS, ...loadJSON('nimbra.settings.v1', {})};
function goalTitleText(goal){
  return 'Road to ' + (goal % 1000 === 0 ? SETTINGS.currency + (goal / 1000) + 'k' : SETTINGS.currency + fmtInt(goal)) + ' MRR';
}
function applyGoal(){
  const goal = Number(SETTINGS.goal) || 60000;
  const cur = SETTINGS.currency;
  const pct = Math.min(1, 48785 / goal);
  setRing($('#goalRingFg'), pct);
  $('#goalPct').textContent = Math.round(pct * 100) + '%';
  $('#goalTitle').textContent = goalTitleText(goal);
  $('#goalNow').textContent = cur + '48,785';
  $('#goalRemain').textContent = goal > 48785 ? cur + fmtInt(goal - 48785) : cur + '0';
  if (goal > 48785){
    const months = Math.ceil(Math.log(goal / 48785) / Math.log(1.025));
    const d = new Date(2026, 9 + months, 1);
    $('#goalEta').textContent = d.toLocaleString('en-US', {month: 'long'}) + ' ' + d.getFullYear();
  } else {
    $('#goalEta').textContent = 'Reached';
  }
}
function applySettingsToForm(){
  $('#setWorkspace').value = SETTINGS.workspace;
  $('#setLegal').value = SETTINGS.legal;
  $('#setWebsite').value = SETTINGS.website;
  $('#setCurrency').value = SETTINGS.currency;
  $('#setFiscal').value = SETTINGS.fiscal;
  $('#setTz').value = SETTINGS.tz;
  $('#setGoal').value = SETTINGS.goal;
  $('#setGoalSymbol').textContent = SETTINGS.currency;
  $('#setGoalNow').textContent = SETTINGS.currency + fmtInt(SETTINGS.goal);
}
function applyWorkspaceBrand(){
  const small = document.querySelector('.brand-text small');
  if (small) small.textContent = 'Revenue · ' + SETTINGS.workspace;
}

/* ---------- account drawer ---------- */
function findAccount(name, city){
  return buildAccounts().find(a => a.name === name && a.city === city);
}
function openAccountDrawer(a){
  if (!a) return;
  $('#drawerAvatar').textContent = initials(a.name);
  $('#drawerAvatar').style.background = avatarBg([...a.name].reduce((s, c) => s + c.charCodeAt(0), 0));
  $('#drawerName').textContent = a.name;
  $('#drawerLoc').textContent = `${a.city}, ${a.country}`;
  $('#drawerChips').innerHTML =
    `<span class="plan-chip"><span class="cdot" style="background:${PLAN_COLORS[a.plan]}"></span>${a.plan}</span>
     <span class="status-pill ${statusCls(a.status)}">${a.status}</span>` +
    (isPaying(a) && a.health < 50 ? '<span class="warn-chip">At risk</span>' : '');
  $('#drawerStats').innerHTML = [
    ['MRR', a.mrr ? money(a.mrr) : '—'],
    ['Health', `${a.health} / 100`],
    ['Seats', String(a.seats)],
    ['Owner', a.owner],
    ['Came from', a.source],
    ['Last active', a.last]
  ].map(([k, v]) => `<div class="dstat"><span>${k}</span><strong>${v}</strong></div>`).join('');
  const reasons = a.riskReasons || [];
  $('#drawerReasonsWrap').style.display = reasons.length ? '' : 'none';
  $('#drawerReasons').innerHTML = reasons.map(r => `<li>${r}</li>`).join('');
  const evs = buildEvents().filter(e => e.clinic === a.name).slice(0, 3);
  const r = mulberry([...a.name].reduce((s, c) => s + c.charCodeAt(0), 0));
  const synth = [];
  const synthOpts = [`<b>${a.name}</b> updated their billing details`, `<b>${a.name}</b> exported a report`, `<b>${a.name}</b> connected their calendar`];
  const synthTimes = ['2 h ago','Yesterday','Mon'];
  while (synth.length < Math.max(0, 3 - evs.length)){
    synth.push({lead: synthOpts[Math.floor(r() * synthOpts.length)], meta: 'Product · ' + a.plan + ' · ' + a.city, time: synthTimes[synth.length]});
  }
  $('#drawerActivity').innerHTML = [...evs.map(e => ({lead: e.lead, meta: e.meta, time: e.time})), ...synth].map(e =>
    `<li class="activity-item"><span class="a-dot" style="background:#5b8cff"></span><div class="a-body"><div class="a-text">${e.lead}</div><div class="a-meta">${e.time} · ${e.meta}</div></div></li>`).join('');
  $('#accountDrawer').classList.add('open');
  $('#drawerScrim').classList.add('open');
  $('#accountDrawer').setAttribute('aria-hidden', 'false');
  requestAnimationFrame(() => {
    const vals = usageSpark(a);
    const series = vals.concat(vals.slice(-3).map(v => Math.max(5, v + (a.health - vals[8]) * 0.3)));
    drawLineChart($('#drawerTrend'), {
      yMin: 0, yMax: 100, yTicks: [0, 50, 100], yFmt: v => v, xLabels: MONTHS12, skipX: 2,
      lines: [{data: series, color: healthColor(a.health), width: 2.2, fill: 'rgba(91,140,255,.15)'}]
    });
  });
}
function closeDrawer(){
  $('#accountDrawer').classList.remove('open');
  $('#drawerScrim').classList.remove('open');
  $('#accountDrawer').setAttribute('aria-hidden', 'true');
}

/* ---------- exports ---------- */
function exportOverviewCSV(){
  const lines = ['Nimbra overview — October 2026'];
  lines.push('metric,value');
  lines.push('Monthly recurring revenue,48785');
  Object.keys(PLAN_COLORS).forEach(k => lines.push(`${k} MRR,${HERO.mrr[k][11]}`));
  lines.push('New MRR,645'); lines.push('Expansion MRR,996'); lines.push('Contraction MRR,-88'); lines.push('Churned MRR,-435');
  lines.push('Paying clinics,185'); lines.push('Net revenue retention,110.5%'); lines.push('Visit to paid,3.83%');
  download('nimbra-overview.csv', lines.join('\n'));
  toast('Overview exported as <b>nimbra-overview.csv</b>.');
}
function exportFunnelCSV(){
  const f = funnelById(state.fnId);
  const counts = funnelCountsFor(f, state.fnChannel);
  const lines = ['step,count,pct_of_start'];
  f.labels.forEach((lb, i) => lines.push(`"${lb}",${counts[i]},${(counts[i] / counts[0] * 100).toFixed(2)}%`));
  download('nimbra-funnel.csv', lines.join('\n'));
  toast('Funnel exported as <b>nimbra-funnel.csv</b>.');
}
function exportCohortsCSV(){
  const head = ['cohort','clinics',...Array.from({length:12}, (_, i) => 'M' + (i + 1))];
  const lines = [head.join(',')];
  COHORTS.forEach(c => lines.push([c.label, c.clinics, ...c.vals, ...Array(12 - c.vals.length).fill('')].join(',')));
  lines.push(['Weighted avg', 1731, ...COHORT_AVG].join(','));
  download('nimbra-cohorts.csv', lines.join('\n'));
  toast('Cohorts exported as <b>nimbra-cohorts.csv</b>.');
}
function exportSegmentCSV(seg){
  const matched = segMatched(seg).sort((a, b) => b.mrr - a.mrr);
  const lines = ['clinic,city,country,plan,seats,health,owner,status,mrr'];
  matched.forEach(a => lines.push([`"${a.name}"`, a.city, a.country, a.plan, a.seats, a.health, a.owner, a.status, a.mrr].join(',')));
  download('nimbra-segment.csv', lines.join('\n'));
  toast(`Segment <b>${seg.name}</b> exported (${matched.length} clinics).`);
}

/* ---------- topbar: search filter ---------- */
function filterCurrentPage(q){
  q = q.trim().toLowerCase();
  const map = {overview:'#riskBody', accounts:'#accBody', users:'#usersBody', teams:'#teamsBody', activity:'#activityGroups'};
  const sel = map[state.currentPage];
  if (!sel) return;
  $$(sel + ' tr, ' + sel + ' .act-item').forEach(row => {
    row.style.display = !q || row.textContent.toLowerCase().includes(q) ? '' : 'none';
  });
  if (state.currentPage === 'overview'){
    const anyVisible = $$('#riskBody tr').some(r => r.style.display !== 'none');
    $('#riskEmpty').hidden = anyVisible || !q;
  }
}

/* ---------- events ---------- */
function bindEvents(){
  /* sidebar */
  $$('#sideNav .nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const route = btn.dataset.route;
      if (location.hash === route) routeFromHash();
      else location.hash = route;
    });
  });
  /* notifications */
  const NOTIFICATIONS = [
    {icon:'i-pulse', title:'Four failed payments in Ireland', sub:'Insight · 6 h ago', route:'#/accounts/risk'},
    {icon:'i-doc', title:'MRR by plan delivered', sub:'Weekly report · Amara · 2 h ago', route:'#/reports'},
    {icon:'i-zap', title:'Weekly revenue digest sent', sub:'Automation · Mon, 8:00', route:'#/automations/au5'}
  ];
  $('#bellPanel').innerHTML = '<h4>NOTIFICATIONS</h4>' + NOTIFICATIONS.map(n =>
    `<button type="button" class="bell-item" data-goto="${n.route}"><svg class="ic"><use href="#${n.icon}"/></svg><span><strong>${n.title}</strong><small>${n.sub}</small></span></button>`).join('');
  let bellCleared = false;
  $('#bellBtn').addEventListener('click', e => {
    e.stopPropagation();
    const p = $('#bellPanel');
    const opening = !p.classList.contains('open');
    closeMenus();
    if (opening){
      p.classList.add('open');
      if (!bellCleared){ bellCleared = true; const b = $('.bell-badge'); if (b) b.style.display = 'none'; }
    }
  });
  $('#newBtn').addEventListener('click', e => {
    e.stopPropagation();
    const m = $('#newMenu');
    const opening = !m.classList.contains('open');
    closeMenus();
    if (opening) m.classList.add('open');
  });
  document.addEventListener('click', e => { if (!e.target.closest('.bell-wrap,.new-wrap')) closeMenus(); });
  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k'){ e.preventDefault(); $('#searchInput').focus(); }
    if (e.key === 'Escape'){ closeMenus(); closeDrawer(); }
  });
  $('#searchInput').addEventListener('input', e => filterCurrentPage(e.target.value));
  $('#searchInput').addEventListener('keydown', e => {
    if (e.key === 'Enter'){
      const q = e.target.value.trim().toLowerCase();
      const btn = $$('#sideNav .nav-item').find(b => b.querySelector('.nav-label').textContent.toLowerCase().includes(q));
      if (btn){ location.hash = btn.dataset.route; e.target.value = ''; filterCurrentPage(''); }
    }
  });
  const accents = ['blue', 'violet', 'teal'];
  $('#accentBtn').addEventListener('click', () => {
    const cur = document.documentElement.dataset.accent || 'blue';
    const next = accents[(accents.indexOf(cur) + 1) % accents.length];
    document.documentElement.dataset.accent = next;
    toast(`Theme glow: <b>${next}</b>.`);
  });
  /* delegated [data-goto] */
  document.addEventListener('click', e => {
    const g = e.target.closest('[data-goto]');
    if (g){ closeMenus(); location.hash = g.dataset.goto; }
  });

  /* overview */
  $$('#heroTabs .seg-tab').forEach(t => t.addEventListener('click', () => {
    $$('#heroTabs .seg-tab').forEach(x => x.classList.toggle('active', x === t));
    state.heroMetric = t.dataset.metric;
    state.heroHover = -1;
    renderHeroLegend();
    animateHero();
  }));
  const chartCv = $('#heroChart');
  chartCv.addEventListener('mousemove', e => heroHoverHandler(e, false));
  chartCv.addEventListener('mouseleave', e => heroHoverHandler(e, true));
  $$('#funnelTabs .seg-tab').forEach(t => t.addEventListener('click', () => {
    $$('#funnelTabs .seg-tab').forEach(x => x.classList.toggle('active', x === t));
    state.ovFunnelTab = t.dataset.fn;
    renderOvFunnel(true);
  }));
  $('#openFunnelBtn').addEventListener('click', () => { location.hash = '#/funnels/trial'; });
  $('#exportBtn').addEventListener('click', exportOverviewCSV);
  $('#insightsBtn').addEventListener('click', () => { location.hash = '#/insights'; });
  $('#viewAllBtn').addEventListener('click', () => { location.hash = '#/accounts/risk'; });
  $('#streamBtn').addEventListener('click', () => { location.hash = '#/activity'; });
  $('#reportBtn').addEventListener('click', () => { location.hash = '#/reports/builder/rp3'; });
  $('#riskBody').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-clinic]');
    if (!tr) return;
    const [name, city] = tr.dataset.clinic.split('|');
    openAccountDrawer(findAccount(name, city));
  });

  /* funnels page */
  $('#savedList').addEventListener('click', e => {
    const it = e.target.closest('[data-fid]');
    if (!it) return;
    state.fnId = it.dataset.fid;
    state.fnStep = 1;
    renderFunnelPage(true);
  });
  $('#fnChips').addEventListener('click', e => {
    const chip = e.target.closest('[data-ch]');
    if (!chip) return;
    $$('#fnChips .chip-filter').forEach(c => c.classList.toggle('active', c === chip));
    state.fnChannel = chip.dataset.ch;
    renderFunnelPage(true);
  });
  $('#ghostToggle').addEventListener('click', () => {
    state.fnGhost = !state.fnGhost;
    const tg = $('#ghostToggle');
    tg.classList.toggle('on', state.fnGhost);
    tg.setAttribute('aria-checked', state.fnGhost);
    $('#fnBars').classList.toggle('no-ghost', !state.fnGhost);
    $('#fnLastNote').style.opacity = state.fnGhost ? '1' : '.4';
  });
  const pickStep = i => { state.fnStep = i; renderFunnelPage(false); };
  $('#fnSteps').addEventListener('click', e => {
    const s = e.target.closest('.fstep'); if (s) pickStep(+s.dataset.i);
  });
  $('#fnBars').addEventListener('click', e => {
    const col = e.target.closest('.fcol'); if (col) pickStep(+col.dataset.i);
  });
  $('#funnelsExportBtn').addEventListener('click', exportFunnelCSV);
  $('#headlineBtn').addEventListener('click', () => {
    state.fnId = 'trial'; state.fnChannel = 'all'; state.fnStep = 1;
    $$('#fnChips .chip-filter').forEach(c => c.classList.toggle('active', c.dataset.ch === 'all'));
    renderFunnelPage(true);
    toast('Showing the headline funnel — <b>Visit to paid</b>.');
  });

  /* campaigns */
  $('#campTabs').addEventListener('click', e => {
    const tab = e.target.closest('.text-tab'); if (!tab) return;
    location.hash = tab.dataset.view === 'results' ? '#/campaigns/results' : '#/campaigns';
  });
  $('#everyBody').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-id]'); if (!tr) return;
    state.resId = tr.dataset.id;
    renderResults(true);
  });
  $('#newCampaignBtn').addEventListener('click', () => {
    BOARD[0].cards.unshift({name:'Untitled campaign', chip:'Draft', chipIcon:'i-pencil', sub:'Pick an audience to get started', foot:'Just now', action:'Finish setup'});
    const badge = document.querySelector('.text-tab[data-view="board"] .tab-badge');
    if (badge) badge.textContent = BOARD.reduce((s, c) => s + c.cards.length, 0);
    renderBoard();
    toast('New draft campaign created — finish it from the <b>Board</b>.');
  });

  /* cohorts */
  $('#heatBody').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-ci]'); if (!tr) return;
    state.cohortSel = +tr.dataset.ci;
    renderHeatmap();
    renderTrace();
  });
  $$('#cohortMode .seg-tab').forEach(t => t.addEventListener('click', () => {
    $$('#cohortMode .seg-tab').forEach(x => x.classList.toggle('active', x === t));
    state.cohortMode = t.dataset.mode;
    renderHeatmap();
  }));
  $('#csvBtn').addEventListener('click', exportCohortsCSV);
  $('#saveReportsBtn').addEventListener('click', () => {
    if (!REPORTS.find(r => r.id === 'rp-cohorts')){
      REPORTS.push({id:'rp-cohorts', name:'Cohorts — clinics still paying', desc:'Share of each signup month still paying, month by month', value:'75.1%', delta:'M12 · Nov 2025', cls:'flat', author:'Amara', time:'just now', schedule:'', metric:'clinics', group:'plan'});
      persistCustomReports();
    }
    toast('Saved to <b>Reports</b> — find “Cohorts — clinics still paying” in the library.');
  });

  /* insights */
  $('#insightsList').addEventListener('click', e => {
    const dis = e.target.closest('[data-dismiss]');
    if (dis){
      dismissedInsights.add(dis.dataset.dismiss);
      renderInsights();
      toast('Insight dismissed.');
      return;
    }
    const btn = e.target.closest('button[data-route], button[data-clinic]');
    if (!btn) return;
    if (btn.dataset.clinic){
      const [name, city] = btn.dataset.clinic.split('|');
      openAccountDrawer(findAccount(name, city));
    } else if (btn.dataset.route){
      location.hash = btn.dataset.route;
    }
  });

  /* users */
  $('#usersMore').addEventListener('click', () => { state.usersShown += 25; renderUsers(false); });
  $('#usersBody').addEventListener('click', e => {
    const c = e.target.closest('[data-clinic]'); if (!c) return;
    const [name, city] = c.dataset.clinic.split('|');
    openAccountDrawer(findAccount(name, city));
  });

  /* accounts */
  $('#accTabs').addEventListener('click', e => {
    const t = e.target.closest('.seg-tab'); if (!t) return;
    location.hash = t.dataset.view === 'risk' ? '#/accounts/risk' : '#/accounts/all';
  });
  $('#accMore').addEventListener('click', () => { state.accShown += 25; renderAccountsAll(false); });
  $('#accBody').addEventListener('click', e => {
    const c = e.target.closest('[data-clinic]'); if (!c) return;
    const [name, city] = c.dataset.clinic.split('|');
    openAccountDrawer(findAccount(name, city));
  });
  $('#accRiskWrap').addEventListener('click', e => {
    const c = e.target.closest('[data-clinic]'); if (!c) return;
    const [name, city] = c.dataset.clinic.split('|');
    openAccountDrawer(findAccount(name, city));
  });
  const goNewSegment = () => { location.hash = '#/segments/new'; };
  $('#newSegmentBtn').addEventListener('click', goNewSegment);
  $('#newSegmentBtn2').addEventListener('click', goNewSegment);

  /* segments grid + builder + detail */
  $('#segmentsGrid').addEventListener('click', e => {
    const card = e.target.closest('[data-seg]'); if (!card) return;
    location.hash = '#/segments/' + card.dataset.seg;
  });
  $('#segRules').addEventListener('change', e => {
    const row = e.target.closest('.rule-row'); if (!row) return;
    const i = +row.dataset.ri;
    const f = row.querySelector('[data-rf="f"]').value;
    const old = state.segDraft[i];
    if (e.target.dataset.rf === 'f' && f !== old.f){
      const fd = SEG_FIELDS.find(x => x.key === f);
      state.segDraft[i] = {f, o: fd.ops[0], v: fd.values ? fd.values[0] : (f === 'health' ? '50' : '5')};
    } else {
      old[e.target.dataset.rf] = e.target.value;
    }
    renderSegBuilder();
  });
  $('#segRules').addEventListener('input', e => {
    const row = e.target.closest('.rule-row'); if (!row) return;
    if (e.target.dataset.rf !== 'v') return;
    state.segDraft[+row.dataset.ri].v = e.target.value;
    segBuilderPreview();
  });
  $('#segRules').addEventListener('click', e => {
    const rm = e.target.closest('[data-rm]'); if (!rm) return;
    state.segDraft.splice(+rm.dataset.rm, 1);
    renderSegBuilder();
  });
  $('#segAddRule').addEventListener('click', () => {
    state.segDraft.push({f:'health', o:'gt', v:'70'});
    renderSegBuilder();
  });
  $('#segCancelBtn').addEventListener('click', () => { location.hash = '#/segments'; });
  $('#segSaveBtn').addEventListener('click', saveSegBuilder);
  $('#segEditBtn').addEventListener('click', () => { location.hash = '#/segments/' + state.segDetailId + '/edit'; });
  $('#segCsvBtn').addEventListener('click', () => {
    const seg = SEGMENTS.find(s => s.id === state.segDetailId);
    if (seg) exportSegmentCSV(seg);
  });

  /* reports */
  $('#reportsGrid').addEventListener('click', e => {
    const card = e.target.closest('[data-report]'); if (!card) return;
    location.hash = '#/reports/builder/' + card.dataset.report;
  });
  $('#newReportBtn').addEventListener('click', () => { location.hash = '#/reports/builder/new'; });
  ['rbMetric','rbGroup'].forEach(id => $('#' + id).addEventListener('change', renderRbPreview));
  $('#rbSaveBtn').addEventListener('click', saveRbReport);
  $('#rbBackBtn').addEventListener('click', () => { location.hash = '#/reports'; });

  /* activity */
  $('#actFilters').addEventListener('click', e => {
    const t = e.target.closest('.seg-tab'); if (!t) return;
    $$('#actFilters .seg-tab').forEach(x => x.classList.toggle('active', x === t));
    state.actCat = t.dataset.cat;
    state.actLimit = 40;
    renderActivityPage();
  });
  $('#actMore').addEventListener('click', () => { state.actLimit += 40; renderActivityPage(); });

  /* integrations */
  document.addEventListener('click', e => {
    const conn = e.target.closest('[data-connect]');
    if (conn){
      const it = INTEGRATIONS.find(i => i.name === conn.dataset.connect);
      if (it){ it.connected = true; delete it.available; it.sync = 'just now'; it.mins = 0; it.records = 0; renderIntegrations(); toast(`<b>${it.name}</b> connected — first sync running.`); }
      return;
    }
    const ret = e.target.closest('[data-retry]');
    if (ret){
      const it = INTEGRATIONS.find(i => i.name === ret.dataset.retry);
      if (it){ it.stale = false; it.sync = 'just now'; it.mins = 0; renderIntegrations(); toast(`<b>${it.name}</b> sync restarted.`); }
    }
  });

  /* automations */
  $('#autoList').addEventListener('click', e => {
    const tg = e.target.closest('[data-autotoggle]');
    if (tg){ e.stopPropagation(); const a = AUTOMATIONS.find(x => x.id === tg.dataset.autotoggle); setAutoRunning(a.id, !a.running); renderAutoList(); return; }
    const row = e.target.closest('[data-auto]');
    if (row) location.hash = '#/automations/' + row.dataset.auto;
  });
  $('#autoBackBtn').addEventListener('click', () => { location.hash = '#/automations'; });
  $('#autoDetailToggle').addEventListener('click', () => {
    const a = AUTOMATIONS.find(x => x.id === state.autoDetailId);
    if (a) setAutoRunning(a.id, !a.running);
  });
  $('#newAutoBtn').addEventListener('click', () => {
    const maxN = AUTOMATIONS.reduce((m, a) => Math.max(m, parseInt(a.id.replace('au', '')) || 0), 0);
    const draft = {id:'au' + (maxN + 1), name:'New automation', trigger:'When an event happens', icon:'i-zap', runs:0, success:0, last:'never', running:false,
      steps:[['i-zap','Trigger','Runs when the event you pick happens.'],['i-mail','Send email','Describe the message this step sends.'],['i-check','Create task','Follow up with a task for the owner.']]};
    AUTOMATIONS.unshift(draft);
    location.hash = '#/automations/' + draft.id;
    toast('Draft automation created — switch it on when it is ready.');
  });

  /* teams invite */
  $('#inviteForm').addEventListener('submit', e => {
    e.preventDefault();
    const name = $('#inviteName').value.trim();
    const email = $('#inviteEmail').value.trim();
    if (!name || !email){ toast('Add a name and an email to send the invite.'); return; }
    TEAM.splice(1, 0, {name, role:'Member', email, access:'', team:$('#inviteTeam').value, last:'Invited'});
    renderTeams();
    e.target.reset();
    toast(`Invite sent to <b>${email}</b>.`);
  });

  /* settings */
  $('#setCurrency').addEventListener('change', e => {
    $('#setGoalSymbol').textContent = e.target.value;
    $('#setGoalNow').textContent = e.target.value + fmtInt(+$('#setGoal').value || 0);
  });
  $('#setGoal').addEventListener('input', e => {
    $('#setGoalNow').textContent = $('#setCurrency').value + fmtInt(+e.target.value || 0);
  });
  $('#settingsSaveBtn').addEventListener('click', () => {
    SETTINGS = {
      workspace: $('#setWorkspace').value.trim() || 'Brightfold',
      legal: $('#setLegal').value.trim(),
      website: $('#setWebsite').value.trim(),
      currency: $('#setCurrency').value,
      fiscal: $('#setFiscal').value,
      tz: $('#setTz').value,
      goal: Math.max(1000, +$('#setGoal').value || 60000)
    };
    saveJSON('nimbra.settings.v1', SETTINGS);
    applyWorkspaceBrand();
    applyGoal();
    toast('Settings saved — the Overview goal ring now tracks <b>' + SETTINGS.currency + fmtInt(SETTINGS.goal) + '</b>.');
  });

  /* drawer */
  $('#drawerClose').addEventListener('click', closeDrawer);
  $('#drawerScrim').addEventListener('click', closeDrawer);

  window.addEventListener('hashchange', routeFromHash);
  let rzT;
  window.addEventListener('resize', () => {
    clearTimeout(rzT);
    rzT = setTimeout(() => {
      placePillInstant();
      if (state.currentPage === 'overview'){ drawHero(1); drawOverviewSparks(); }
      if (state.currentPage === 'cohorts') renderTrace();
      if (state.currentPage === 'campaigns' && state.campView === 'results') placeCampUnderline(true);
    }, 140);
  });
}

/* ---------- page hooks ---------- */
pageHooks.overview = () => {
  animateOverviewNumbers();
  requestAnimationFrame(() => { animateHero(); drawOverviewSparks(); });
};
pageHooks.funnels = () => { renderFunnelPage(true); };
pageHooks.campaigns = () => { showCampView(state.campView, true); };
pageHooks.cohorts = () => { renderCohorts(); };
pageHooks.insights = () => { renderInsights(); };
pageHooks.users = () => { renderUsers(false); };
pageHooks.accounts = () => { renderAccountsTab(); };
pageHooks.segments = () => { renderSegmentsGrid(); };
pageHooks.segbuilder = param => { openSegBuilder(param); };
pageHooks.segdetail = id => { renderSegDetail(id); };
pageHooks.reports = () => { renderReports(); };
pageHooks.repbuilder = id => { openRbBuilder(id); };
pageHooks.activity = () => { renderActivityPage(); };
pageHooks.integrations = () => { renderIntegrations(); };
pageHooks.automations = () => { renderAutoList(); };
pageHooks.autodetail = id => { renderAutoDetail(id); };
pageHooks.teams = () => { renderTeams(); };
pageHooks.settings = () => { applySettingsToForm(); };
pageHooks.billing = () => {};

/* ---------- init ---------- */
(function init(){
  buildAccounts();
  buildEvents();
  renderHeroLegend();
  renderOvFunnel(false);
  renderChannels();
  renderRiskTop();
  renderOvActivity();
  applyGoal();
  applyWorkspaceBrand();
  applySettingsToForm();
  setRing($('#ringNrr'), 0.105);
  $('#ringNrrText').textContent = '10%';
  renderSavedFunnels();
  renderByChannel();
  renderBoard();
  renderResults(false);
  renderHeatmap();
  renderInsights();
  renderUsers(true);
  renderAccStats();
  renderAccountsAll(true);
  renderRiskCardsPage();
  renderSegmentsGrid();
  renderReports();
  renderActivityPage();
  renderIntegrations();
  renderAutoList();
  renderTeams();
  bindEvents();
  routeFromHash();
  requestAnimationFrame(() => {
    placePillInstant();
    if (state.currentPage === 'overview'){ drawOverviewSparks(); }
    if (state.currentPage === 'campaigns') placeCampUnderline(true);
  });
})();
