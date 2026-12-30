'use strict';
/* ===== داشبورد روزانه — سبک Nimbra ===== */
const KEY = 'nimbraDailyPlanner.v1';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* اعداد فارسی */
const nf0 = new Intl.NumberFormat('fa-IR');
const nf1 = new Intl.NumberFormat('fa-IR', {maximumFractionDigits: 1});
const faNum = (n, dec) => (dec ? nf1.format(n) : nf0.format(Math.round(n)));
const faPct = n => faNum(n) + '٪';

/* دقیقه -> متن خوانا */
function fmtMin(min){
  min = Math.round(min || 0);
  if (min < 60) return faNum(min) + ' دقیقه';
  return faNum(min / 60, 1) + ' ساعت';
}
function fmtAxisMin(v){
  if (v < 60) return faNum(v) + 'د';
  const h = v / 60;
  return (h >= 10 ? faNum(h, 0) : faNum(h, 1)) + 'س';
}

/* تاریخ */
const pad2 = n => String(n).padStart(2, '0');
function isoOf(d){ return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
const todayKey = () => isoOf(new Date());
function addDays(base, n){ const d = new Date(base); d.setDate(d.getDate() + n); return d; }
function daysAgo(n){ return addDays(new Date(), -n); }
function relTime(ts){
  const diff = Date.now() - ts;
  const m = Math.floor(diff / 60000);
  if (m <= 0) return 'همین حالا';
  if (m < 60) return faNum(m) + ' دقیقه پیش';
  const h = Math.floor(m / 60);
  if (h < 24) return faNum(h) + ' ساعت پیش';
  return faNum(Math.floor(h / 24)) + ' روز پیش';
}
const WEEK_LETTERS = ['ی','د','س','چ','پ','ج','ش'];
const faDateLong = d => new Intl.DateTimeFormat('fa-IR', {weekday:'long', day:'numeric', month:'long'}).format(d);
const faDateShort = d => new Intl.DateTimeFormat('fa-IR', {day:'numeric', month:'long'}).format(d);

/* دسته‌ها و اولویت‌ها */
const CATS = [
  {key:'work',     label:'کار',   color:'#5b8cff'},
  {key:'study',    label:'درس',   color:'#2dd4bf'},
  {key:'sport',    label:'ورزش',  color:'#f5a623'},
  {key:'personal', label:'شخصی',  color:'#34d399'},
];
const CAT_MAP = Object.fromEntries(CATS.map(c => [c.key, c]));
const STACK_ORDER = ['personal', 'work', 'study', 'sport']; // از پایین چارت تا بالا
const PRIOS = {high:'اولویت بالا', med:'اولویت متوسط', low:'اولویت پایین'};

/* ===== ساخت داده‌ی نمونه ===== */
function genDayStats(date, idxFromToday){
  const ramp = Math.max(0.68, 1.03 - idxFromToday * 0.022);
  const dow = date.getDay();
  const weekend = dow === 5 ? 0.55 : dow === 6 ? 0.78 : 1;
  const bases = {work:60, study:50, sport:22, personal:30};
  const divisors = {work:27, study:25, sport:24, personal:27};
  const min = {}, done = {}, added = {};
  for (const c of CATS){
    const jitter = 0.75 + Math.random() * 0.55;
    const m = Math.round((bases[c.key] * ramp * weekend * jitter) / 5) * 5;
    min[c.key] = m;
    const dn = m > 0 ? Math.max(0, Math.round((m / divisors[c.key]) * (0.85 + Math.random() * 0.3))) : 0;
    done[c.key] = dn;
    added[c.key] = Math.max(m > 0 ? 1 : 0, dn + Math.floor(Math.random() * 4) - 1);
  }
  return {min, done, added};
}

function seedState(){
  const now = Date.now();
  const H = 3600000, M = 60000;
  const t = (title, cat, prio, minutes, time, status, o = {}) => ({
    id: uid() + Math.random().toString(36).slice(2, 5), title, cat, prio, minutes,
    time: time || null,
    due: o.due || todayKey(),
    status,
    createdAt: o.createdAt ?? now - 30 * M,
    doneAt: status === 'done' ? (o.doneAt ?? now - 30 * M) : null,
    updatedAt: o.updatedAt ?? now - 10 * M,
  });
  const yKey = isoOf(daysAgo(1));
  const tasks = [
    t('دوی صبحگاهی در پارک', 'sport', 'low', 30, '07:00', 'done', {createdAt: now - 150*M, doneAt: now - 100*M, updatedAt: now - 100*M}),
    t('تمرین مکالمه‌ی زبان', 'study', 'med', 25, '08:00', 'done', {createdAt: now - 95*M, doneAt: now - 62*M, updatedAt: now - 62*M}),
    t('آماده‌سازی گزارش هفتگی کار', 'work', 'high', 50, '09:00', 'doing', {createdAt: now - 48*M, updatedAt: now - 18*M}),
    t('مرور فصل ۴ کتاب فیزیک', 'study', 'med', 60, '10:30', 'todo', {createdAt: now - 35*M}),
    t('پرداخت قبض اینترنت', 'personal', 'high', 10, '12:00', 'todo', {createdAt: now - 28*M}),
    t('تماس با مشتری برای تمدید قرارداد', 'work', 'high', 35, '13:00', 'todo', {createdAt: now - 20*M}),
    t('خرید مواد غذایی هفته', 'personal', 'low', 40, null, 'todo', {createdAt: now - 12*M}),
    t('یوگا و کشش عصرگاهی', 'sport', 'med', 30, '18:00', 'todo', {createdAt: now - 6*M}),
    t('ارسال صورت‌جلسه‌ی جلسه‌ی دیروز', 'work', 'med', 20, null, 'todo', {due: yKey, createdAt: now - 26*H, updatedAt: now - 25*H}),
    t('رزرو بلیط قطار سفر', 'personal', 'high', 15, null, 'todo', {due: isoOf(daysAgo(2)), createdAt: now - 50*H, updatedAt: now - 30*H}),
  ];
  const act = (type, title, cat, agoMin) => ({id: uid() + Math.random(), type, title, cat, ts: now - agoMin * M});
  const activity = [
    act('add', 'یوگا و کشش عصرگاهی', 'sport', 6),
    act('add', 'تماس با مشتری برای تمدید قرارداد', 'work', 19),
    act('add', 'خرید مواد غذایی هفته', 'personal', 31),
    act('start', 'آماده‌سازی گزارش هفتگی کار', 'work', 44),
    act('done', 'تمرین مکالمه‌ی زبان', 'study', 58),
    act('done', 'دوی صبحگاهی در پارک', 'sport', 96),
  ];
  const stats = {};
  for (let i = 14; i >= 1; i--) stats[isoOf(daysAgo(i))] = genDayStats(daysAgo(i), i);
  return {name:'سارا محمدی', tasks, activity, stats, goal:45, note:'', accent:'blue'};
}

/* ===== وضعیت و ذخیره ===== */
let state = loadState();
const ui = {heroMetric:'minutes', funnelCat:'all', taskFilter:'all', q:'', activityTodayOnly:true};

function sanitize(s){
  const base = seedState();
  const out = {...base, ...(s && typeof s === 'object' ? s : {})};
  if (!Array.isArray(out.tasks)) out.tasks = base.tasks;
  out.tasks = out.tasks.map(t => ({
    id: t.id || uid(), title: String(t.title || 'بدون عنوان'),
    cat: CAT_MAP[t.cat] ? t.cat : 'personal',
    prio: PRIOS[t.prio] ? t.prio : 'med',
    minutes: Math.max(1, Number(t.minutes) || 30),
    time: t.time || null, due: t.due || todayKey(),
    status: ['todo','doing','done'].includes(t.status) ? t.status : 'todo',
    createdAt: Number(t.createdAt) || Date.now(),
    doneAt: t.doneAt ? Number(t.doneAt) : null,
    updatedAt: Number(t.updatedAt) || Date.now(),
  }));
  if (!Array.isArray(out.activity)) out.activity = base.activity;
  if (!out.stats || typeof out.stats !== 'object') out.stats = base.stats;
  out.goal = Math.min(500, Math.max(1, Number(out.goal) || 45));
  out.name = String(out.name || 'سارا محمدی').trim() || 'سارا محمدی';
  out.note = String(out.note || '');
  if (!['blue','violet','teal'].includes(out.accent)) out.accent = 'blue';
  /* روزهای غایب گذشته رو پر کن تا چارت و دلتاها درست باشن */
  for (let i = 14; i >= 1; i--){
    const k = isoOf(daysAgo(i));
    if (!out.stats[k]) out.stats[k] = genDayStats(daysAgo(i), i);
  }
  return out;
}
function loadState(){
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return sanitize(JSON.parse(raw));
  } catch(e){ /* ignore */ }
  return seedState();
}
let saveTimer = null;
function save(){
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch(e){}
  const pill = $('#savePill'), txt = $('#saveText');
  if (pill){ pill.classList.add('saving'); txt.textContent = 'در حال ذخیره…'; }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (pill){ pill.classList.remove('saving'); txt.textContent = 'ذخیره شد'; }
  }, 500);
}

/* ===== محاسبات روز ===== */
function zeroCat(){ return {work:0, study:0, sport:0, personal:0}; }
function todayComputed(){
  const tk = todayKey();
  const min = zeroCat(), done = zeroCat(), added = zeroCat();
  for (const t of state.tasks){
    if (isoOf(new Date(t.createdAt)) === tk && added[t.cat] !== undefined) added[t.cat]++;
    if (t.status === 'done' && t.doneAt && isoOf(new Date(t.doneAt)) === tk){
      done[t.cat]++; min[t.cat] += t.minutes;
    }
  }
  return {min, done, added};
}
function dayDataOf(isoDate){
  if (isoDate === todayKey()) return todayComputed();
  const s = state.stats[isoDate];
  if (s) return {min:{...zeroCat(), ...s.min}, done:{...zeroCat(), ...s.done}, added:{...zeroCat(), ...s.added}};
  return {min:zeroCat(), done:zeroCat(), added:zeroCat()};
}
function lastDays(n){
  const out = [];
  for (let i = n - 1; i >= 0; i--){
    const d = daysAgo(i), iso = isoOf(d);
    out.push({iso, date:d, ...dayDataOf(iso)});
  }
  return out;
}
const sumCat = (days, field) => days.reduce((a, d) => a + Object.values(d[field]).reduce((x, y) => x + y, 0), 0);
const sumCatKey = (days, field, cat) => days.reduce((a, d) => a + (d[field][cat] || 0), 0);

function agendaTasks(){
  const tk = todayKey();
  return state.tasks.filter(t => {
    const createdToday = isoOf(new Date(t.createdAt)) === tk;
    const doneToday = t.doneAt && isoOf(new Date(t.doneAt)) === tk;
    const overdueOpen = t.status !== 'done' && t.due && t.due < tk;
    return t.due === tk || createdToday || doneToday || overdueOpen;
  });
}
function isOverdue(t){ return t.status !== 'done' && t.due && t.due < todayKey(); }
function riskScore(t){
  let s = t.prio === 'high' ? 52 : t.prio === 'med' ? 34 : 18;
  if (t.due){
    const diff = Math.round((new Date(todayKey()) - new Date(t.due)) / 86400000);
    if (diff > 0) s += Math.min(28, diff * 9);
    else if (diff === 0) s += 6;
  }
  s += Math.min(16, Math.round(t.minutes / 6));
  return Math.min(97, s);
}
function deltaPill(cur, prev){
  if (!prev) return '<span class="delta-pill flat">—</span>';
  const d = Math.round((cur - prev) / prev * 100);
  if (d === 0) return '<span class="delta-pill flat">۰٪</span>';
  const up = d > 0;
  return '<span class="delta-pill ' + (up ? 'up' : 'down') + '">' + (up ? '↑' : '↓') + ' ' + faPct(Math.abs(d)) + '</span>';
}
function initials(name){
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '؟';
  if (parts.length === 1) return parts[0].slice(0, 1);
  return parts[0].slice(0, 1) + parts[parts.length - 1].slice(0, 1);
}
function firstName(full){ return (String(full || '').trim().split(/\s+/)[0]) || 'سارا'; }
function toast(msg, type){
  const box = $('#toasts');
  const el = document.createElement('div');
  el.className = 'toast' + (type === 'err' ? ' err' : '');
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => { el.classList.add('hide'); setTimeout(() => el.remove(), 320); }, 3400);
}
function logActivity(type, task){
  state.activity.unshift({id: uid(), type, title: task.title, cat: task.cat, ts: Date.now()});
  state.activity = state.activity.slice(0, 40);
}

/* ===== چارت‌ها ===== */
function niceCeil(v){
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const s = n <= 1 ? 1 : n <= 1.5 ? 1.5 : n <= 2 ? 2 : n <= 3 ? 3 : n <= 4 ? 4 : n <= 5 ? 5 : n <= 6 ? 6 : n <= 8 ? 8 : 10;
  return s * p;
}
function fitCanvas(cv){
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = cv.clientWidth, h = cv.clientHeight;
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
let heroAnim = null;
function drawHero(animate){
  const cv = $('#heroChart');
  if (!cv) return;
  const {ctx, w, h} = fitCanvas(cv);
  const days = lastDays(12);
  const metric = ui.heroMetric;
  const padL = 10, padR = 48, padT = 12, padB = 26;
  const plotW = w - padL - padR, plotH = h - padT - padB;
  const baseY = padT + plotH;
  /* داده‌ی هر دسته */
  const series = STACK_ORDER.map(cat => days.map(d => d[metric][cat] || 0));
  const totals = days.map((_, i) => series.reduce((a, s) => a + s[i], 0));
  const vmax = niceCeil(Math.max(...totals, 1) * 1.12);
  const X = i => { const xl = padL + (plotW * i) / (days.length - 1); return w - xl; }; /* راست‌چین: قدیمی‌ترین در راست */
  const Y = v => baseY - (v / vmax) * plotH;

  const render = t => {
    const e = 1 - Math.pow(1 - t, 3);
    ctx.clearRect(0, 0, w, h);
    ctx.font = '10.5px Vazirmatn, Tahoma';
    /* خطوط شبکه و برچسب محور */
    for (let g = 0; g <= 4; g++){
      const v = (vmax / 4) * g, y = Y(v);
      ctx.strokeStyle = g === 0 ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.05)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR + 6, y); ctx.stroke();
      ctx.fillStyle = '#647b9e';
      ctx.textAlign = 'right';
      ctx.fillText(metric === 'minutes' ? fmtAxisMin(Math.round(v)) : faNum(v), w - 8, y + 3);
    }
    /* لایه‌های انباشته */
    const cum = days.map(() => 0);
    STACK_ORDER.forEach((cat, si) => {
      const color = CAT_MAP[cat].color;
      const top = days.map((_, i) => [X(i), Y((cum[i] + series[si][i]) * e)]);
      const grad = ctx.createLinearGradient(0, Y(Math.max(...totals) * e), 0, baseY);
      grad.addColorStop(0, color + 'cc'); grad.addColorStop(1, color + '14');
      ctx.beginPath();
      smoothPath(ctx, top);
      /* برگشت در امتداد مرز پایین این لایه */
      const bot = days.map((_, i) => [X(i), Y(cum[i] * e)]).reverse();
      for (const p of bot) ctx.lineTo(p[0], p[1]);
      ctx.closePath();
      ctx.fillStyle = grad; ctx.fill();
      ctx.beginPath(); smoothPath(ctx, top);
      ctx.strokeStyle = color + (si === STACK_ORDER.length - 1 ? 'e6' : '80');
      ctx.lineWidth = si === STACK_ORDER.length - 1 ? 1.8 : 1.2;
      ctx.stroke();
      for (let i = 0; i < days.length; i++) cum[i] += series[si][i];
    });
    /* برچسب روزها */
    ctx.textAlign = 'center';
    days.forEach((d, i) => {
      const isToday = i === days.length - 1;
      ctx.fillStyle = isToday ? '#ffffff' : '#647b9e';
      ctx.font = (isToday ? '700 ' : '') + '10.5px Vazirmatn, Tahoma';
      ctx.fillText(WEEK_LETTERS[d.date.getDay()], X(i), h - 7);
    });
  };
  if (heroAnim) cancelAnimationFrame(heroAnim);
  if (animate){
    const t0 = performance.now();
    const step = now => {
      const t = Math.min(1, (now - t0) / 700);
      render(t);
      if (t < 1) heroAnim = requestAnimationFrame(step);
    };
    heroAnim = requestAnimationFrame(step);
  } else render(1);
}

function drawSpark(cv, values, color){
  if (!cv) return;
  const {ctx, w, h} = fitCanvas(cv);
  ctx.clearRect(0, 0, w, h);
  const max = Math.max(...values, 1);
  const pts = values.map((v, i) => {
    const x = w - 3 - (i * (w - 6)) / (values.length - 1); /* قدیمی‌ترین سمت راست */
    const y = h - 4 - (v / max) * (h - 10);
    return [x, y];
  });
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, color + '40'); grad.addColorStop(1, color + '00');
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
function setRing(fgEl, textEl, pct){
  if (!fgEl) return;
  const r = +fgEl.getAttribute('r');
  const C = 2 * Math.PI * r;
  fgEl.style.strokeDasharray = C;
  const target = C * (1 - Math.min(1, Math.max(0, pct / 100)));
  requestAnimationFrame(() => { fgEl.style.strokeDashoffset = target; });
  if (textEl) textEl.textContent = faPct(Math.round(pct));
}

/* ===== رندرها ===== */
function renderHeader(){
  const now = new Date(), hr = now.getHours();
  $('#greetWord').textContent = hr >= 5 && hr < 12 ? 'صبح بخیر' : hr < 15 ? 'ظهر بخیر' : hr < 19 ? 'عصر بخیر' : 'شب بخیر';
  const nameEl = $('#userName');
  if (document.activeElement !== nameEl) nameEl.textContent = firstName(state.name);
  /* جمله‌ی خلاصه مثل Nimbra */
  const doneT = Object.values(todayComputed().done).reduce((a, b) => a + b, 0);
  const yDay = dayDataOf(isoOf(daysAgo(1)));
  const doneY = Object.values(yDay.done).reduce((a, b) => a + b, 0);
  let middle;
  if (doneY > 0 && doneT !== doneY){
    const d = Math.round(Math.abs(doneT - doneY) / doneY * 100);
    middle = 'نرخ انجام وظایف امروز <b>' + faPct(d) + '</b> ' + (doneT > doneY ? 'بالاتر' : 'پایین‌تر') + ' از دیروزه';
  } else if (doneT > 0) middle = 'امروز <b>' + faNum(doneT) + ' وظیفه</b> رو انجام دادی';
  else middle = 'امروز هنوز وظیفه‌ای رو تموم نکردی';
  const riskCount = state.tasks.filter(t => t.status !== 'done' && riskScore(t) >= 40).length;
  const end = riskCount > 0
    ? ' و <b>' + faNum(riskCount) + ' وظیفه</b> نیازمند توجهه'
    : ' و فعلاً همه‌چیز تحت کنترله';
  $('#subtitleLine').innerHTML = faDateLong(now) + ' · ' + middle + end;
  /* آواتارها و بج‌ها */
  const ini = initials(state.name);
  $('#avatarSide').textContent = ini;
  $('#avatarTop').textContent = ini;
  $('#sideName').textContent = state.name;
  const overdue = state.tasks.filter(isOverdue).length;
  const bell = $('#bellBadge');
  bell.textContent = faNum(overdue);
  bell.style.display = overdue ? 'grid' : 'none';
  const bt = $('#badgeTasks'), br = $('#badgeRisk');
  const openAgenda = agendaTasks().filter(t => t.status !== 'done').length;
  bt.textContent = faNum(openAgenda); bt.style.display = openAgenda ? '' : 'none';
  br.textContent = faNum(riskCount); br.style.display = riskCount ? '' : 'none';
}

function renderHero(animate){
  $$('#heroTabs .seg-tab').forEach(b => b.classList.toggle('active', b.dataset.metric === ui.heroMetric));
  const metric = ui.heroMetric;
  const last7 = lastDays(7);
  const prev7 = [];
  for (let i = 14; i >= 8; i--) prev7.push({iso: isoOf(daysAgo(i)), date: daysAgo(i), ...dayDataOf(isoOf(daysAgo(i)))});
  const cur = sumCat(last7, metric), prev = sumCat(prev7, metric);
  const bigEl = $('#heroBig');
  if (metric === 'minutes') bigEl.textContent = fmtMin(cur);
  else bigEl.textContent = faNum(cur) + ' وظیفه';
  $('#heroDelta').innerHTML = deltaPill(cur, prev);
  const done7 = sumCat(last7, 'done');
  if (metric === 'minutes') $('#heroSub').textContent = 'هفته‌ی قبل: ' + fmtMin(prev) + ' · ' + faNum(done7) + ' وظیفه در این هفته انجام شد';
  else if (metric === 'done') $('#heroSub').textContent = 'هفته‌ی قبل: ' + faNum(prev) + ' وظیفه · میانگین روزانه ' + faNum(cur / 7, 1);
  else $('#heroSub').textContent = 'هفته‌ی قبل: ' + faNum(prev) + ' وظیفه ثبت شد · ' + faNum(done7) + ' تاش انجام شد';
  /* لجند */
  const days12 = lastDays(12);
  $('#heroLegend').innerHTML = CATS.map(c => {
    const v = sumCatKey(days12, metric, c.key);
    const val = metric === 'minutes' ? fmtMin(v) : faNum(v) + ' وظیفه';
    return '<span class="legend-item"><span class="swatch" style="background:' + c.color + '"></span>' + c.label + ' <strong>' + val + '</strong></span>';
  }).join('');
  drawHero(animate);
}

function renderKPIs(){
  const agenda = agendaTasks();
  const doneAgenda = agenda.filter(t => t.status === 'done');
  const tk = todayKey();
  const tc = todayComputed();
  const yDay = dayDataOf(isoOf(daysAgo(1)));
  const yMin = Object.values(yDay.min).reduce((a, b) => a + b, 0);
  const yAdded = Object.values(yDay.added).reduce((a, b) => a + b, 0);
  /* کارت ۱: وظایف امروز */
  $('#kpiTasksBig').textContent = faNum(agenda.length);
  $('#kpiTasksDelta').innerHTML = deltaPill(agenda.length, yAdded);
  /* کارت ۲: نرخ تکمیل + حلقه */
  const pct = agenda.length ? (doneAgenda.length / agenda.length) * 100 : 0;
  $('#kpiRateBig').textContent = faPct(pct);
  $('#kpiRateSub').textContent = agenda.length && doneAgenda.length === agenda.length
    ? 'همه‌ی وظایف امروز تموم شدن'
    : 'از وظایف امروز انجام شده';
  setRing($('#ringRate .ring-fg'), $('#ringRateText'), pct);
  /* کارت ۳: تمرکز امروز */
  const todayMin = Object.values(tc.min).reduce((a, b) => a + b, 0);
  const doneTodayCount = Object.values(tc.done).reduce((a, b) => a + b, 0);
  $('#kpiFocusBig').textContent = fmtMin(todayMin);
  $('#kpiFocusDelta').innerHTML = deltaPill(todayMin, yMin);
  $('#kpiFocusSub').textContent = 'در ' + faNum(doneTodayCount) + ' جلسه‌ی تمرکز';
  /* اسپارک‌لاین‌ها */
  const d12 = lastDays(12);
  drawSpark($('#sparkTasks'), d12.map(d => Object.values(d.done).reduce((a, b) => a + b, 0)), '#3dd68c');
  drawSpark($('#sparkFocus'), d12.map(d => Object.values(d.min).reduce((a, b) => a + b, 0)), '#5b8cff');
}

function renderFunnel(){
  $$('#funnelTabs .seg-tab').forEach(b => b.classList.toggle('active', b.dataset.cat === ui.funnelCat));
  let pop = agendaTasks();
  if (ui.funnelCat !== 'all') pop = pop.filter(t => t.cat === ui.funnelCat);
  const s1 = pop.length;
  const s2 = pop.filter(t => t.status === 'doing' || t.status === 'done').length;
  const s3 = pop.filter(t => t.status === 'done').length;
  const s4 = pop.filter(t => t.status === 'done' && (!t.due || (t.doneAt && isoOf(new Date(t.doneAt)) <= t.due))).length;
  const steps = [s1, s2, s3, s4];
  const labels = ['ثبت‌شده', 'شروع‌شده', 'انجام‌شده', 'به‌موقع انجام‌شده'];
  $('#funnelSteps').innerHTML = steps.map((s, i) =>
    '<div class="fstep"><div class="flabel">' + faNum(i + 1) + '. ' + labels[i] + '</div>' +
    '<div class="fval">' + faNum(s) + '</div>' +
    '<div class="fof">' + (s1 ? faPct(Math.round(s / s1 * 100)) : '۰٪') + ' از شروع</div></div>'
  ).join('');
  /* میله‌ها + شبح دیروز */
  const yDay = dayDataOf(isoOf(daysAgo(1)));
  const yAdded = Object.values(yDay.added).reduce((a, b) => a + b, 0);
  const yDone = Object.values(yDay.done).reduce((a, b) => a + b, 0);
  let yRate = yAdded ? yDone / yAdded : (s1 ? s3 / s1 : 0);
  yRate = Math.min(1, Math.max(0.08, yRate || 0.3));
  const plotH = 148;
  const heights = steps.map(s => s1 ? Math.max(8, plotH * s / s1) : 8);
  let html = steps.map((s, i) => {
    const gh = Math.max(6, heights[i] * yRate);
    return '<div class="fcol"><div class="fbar-ghost" style="height:' + gh + 'px"></div>' +
      '<div class="fbar" style="height:' + heights[i] + 'px"></div></div>';
  }).join('');
  /* چیپ‌های تبدیل بین مراحل (از چپ صفحه: بین ستون ۱و۲ در راست‌ترین نقطه) */
  for (let i = 0; i < 3; i++){
    const conv = steps[i] ? Math.round(steps[i + 1] / steps[i] * 100) : 0;
    const leftPct = 75 - i * 25; /* ستون اول راست است */
    const bottom = Math.round((heights[i] + heights[i + 1]) / 2 * 0.55 + 14);
    html += '<span class="conv-chip" style="left:' + leftPct + '%;bottom:' + bottom + 'px">' + faPct(conv) + '</span>';
  }
  $('#funnelBars').innerHTML = html;
  $('#funnelTotal').textContent = s1 ? faPct(Math.round(s4 / s1 * 100)) : '۰٪';
}

function renderDist(){
  const agenda = agendaTasks();
  const totalMin = agenda.reduce((a, t) => a + t.minutes, 0);
  $('#distSub').textContent = 'امروز، ' + faNum(agenda.length) + ' وظیفه · ' + fmtMin(totalMin) + ' زمان برنامه‌ریزی‌شده';
  const yDay = dayDataOf(isoOf(daysAgo(1)));
  const yAddedTotal = Math.max(1, Object.values(yDay.added).reduce((a, b) => a + b, 0));
  const rows = CATS.map(c => {
    const list = agenda.filter(t => t.cat === c.key);
    const mins = list.reduce((a, t) => a + t.minutes, 0);
    const share = agenda.length ? mins / Math.max(1, totalMin) : 0;
    const yShare = (yDay.added[c.key] || 0) / yAddedTotal;
    const dpp = Math.round((share - yShare) * 100);
    const pill = dpp === 0
      ? '<span class="delta-pill flat">۰٪</span>'
      : '<span class="delta-pill ' + (dpp > 0 ? 'up' : 'down') + '">' + (dpp > 0 ? '↑' : '↓') + ' ' + faPct(Math.abs(dpp)) + '</span>';
    return {c, count: list.length, mins, share, pill};
  });
  $('#distBar').innerHTML = rows.map(r =>
    '<div style="width:' + (r.share * 100) + '%;background:' + r.c.color + '"></div>'
  ).join('');
  $('#distRows').innerHTML = rows.map(r =>
    '<div class="dist-row">' +
      '<span class="dname"><span class="cdot" style="background:' + r.c.color + '"></span>' + r.c.label + '</span>' +
      '<span class="dcount">' + faNum(r.count) + ' وظیفه</span>' +
      '<span class="dmins">' + fmtMin(r.mins) + '</span>' +
      '<span class="dpct">' + faPct(Math.round(r.share * 100)) + '</span>' + r.pill +
    '</div>'
  ).join('');
  /* نوار تغییرات امروز */
  const tk = todayKey();
  const addedToday = state.tasks.filter(t => isoOf(new Date(t.createdAt)) === tk).length;
  const doneToday = state.tasks.filter(t => t.status === 'done' && t.doneAt && isoOf(new Date(t.doneAt)) === tk).length;
  const doing = agenda.filter(t => t.status === 'doing').length;
  const overdue = state.tasks.filter(isOverdue).length;
  $('#moveStrip').innerHTML =
    '<div class="move-item"><span>جدید</span><strong class="c-green">+' + faNum(addedToday) + '</strong></div>' +
    '<div class="move-item"><span>انجام‌شده</span><strong class="c-blue">+' + faNum(doneToday) + '</strong></div>' +
    '<div class="move-item"><span>در حال انجام</span><strong class="c-amber">' + faNum(doing) + '</strong></div>' +
    '<div class="move-item"><span>عقب‌افتاده</span><strong class="c-red">' + faNum(overdue) + '</strong></div>';
}

function sortTasks(list){
  return [...list].sort((a, b) => {
    const da = a.status === 'done' ? 1 : 0, db = b.status === 'done' ? 1 : 0;
    if (da !== db) return da - db;
    if (a.status === 'done' && b.status === 'done') return (b.doneAt || 0) - (a.doneAt || 0);
    const dueCmp = (a.due || '').localeCompare(b.due || '');
    if (dueCmp) return dueCmp;
    if (a.time && b.time) return a.time.localeCompare(b.time);
    if (a.time && !b.time) return -1;
    if (!a.time && b.time) return 1;
    return a.createdAt - b.createdAt;
  });
}
function taskRowHTML(t){
  const done = t.status === 'done', doing = t.status === 'doing';
  const icon = done ? '#i-check' : doing ? '#i-half' : '#i-check';
  const cls = done ? 'st-done' : doing ? 'st-doing' : '';
  const tip = done ? 'بازگردانی به فهرست' : doing ? 'انجام شد' : 'شروع کردن';
  const overdue = isOverdue(t);
  const timeTxt = t.time ? '<span class="meta-item"><span dir="ltr">' + String(t.time).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]) + '</span></span>' : '';
  return '<li class="task-row' + (done ? ' done' : '') + '" data-id="' + t.id + '">' +
    '<button type="button" class="status-btn ' + cls + '" data-act="cycle" title="' + tip + '"><svg class="ic"><use href="' + icon + '"/></svg></button>' +
    '<div class="task-body">' +
      '<div class="task-title">' + esc(t.title) +
        (overdue ? '<span class="chip chip-overdue">عقب‌افتاده</span>' : '') + '</div>' +
      '<div class="task-meta">' +
        '<span class="meta-item"><span class="cdot" style="width:7px;height:7px;border-radius:50%;background:' + CAT_MAP[t.cat].color + ';display:inline-block"></span>' + CAT_MAP[t.cat].label + '</span>' +
        '<span class="chip prio-' + t.prio + '">' + PRIOS[t.prio] + '</span>' +
        '<span class="meta-item"><svg class="ic"><use href="#i-clock"/></svg>' + fmtMin(t.minutes) + '</span>' +
        timeTxt +
        (doing ? '<span class="chip prio-med">در حال انجام</span>' : '') +
      '</div>' +
    '</div>' +
    '<button type="button" class="icon-btn task-del" data-act="del" title="حذف وظیفه"><svg class="ic"><use href="#i-trash"/></svg></button>' +
  '</li>';
}
function renderTasks(){
  $$('#taskFilters .seg-tab').forEach(b => b.classList.toggle('active', b.dataset.f === ui.taskFilter));
  const agenda = agendaTasks();
  const doneCount = agenda.filter(t => t.status === 'done').length;
  const doingCount = agenda.filter(t => t.status === 'doing').length;
  const openCount = agenda.length - doneCount;
  $('#taskProgressFill').style.width = (agenda.length ? doneCount / agenda.length * 100 : 0) + '%';
  $('#taskProgressText').textContent = faNum(doneCount) + ' از ' + faNum(agenda.length) + ' انجام شد';
  let list = agenda;
  if (ui.q) list = list.filter(t => t.title.includes(ui.q));
  if (ui.taskFilter === 'open') list = list.filter(t => t.status !== 'done');
  else if (ui.taskFilter === 'doing') list = list.filter(t => t.status === 'doing');
  else if (ui.taskFilter === 'done') list = list.filter(t => t.status === 'done');
  $('#taskList').innerHTML = sortTasks(list).map(taskRowHTML).join('');
  $('#tasksEmpty').hidden = list.length > 0;
  $('#tasksSub').textContent = ui.q
    ? faNum(list.length) + ' نتیجه برای «' + ui.q + '»'
    : faNum(openCount) + ' وظیفه‌ی باز · ' + faNum(doingCount) + ' در حال انجام · ' + faNum(doneCount) + ' انجام‌شده';
}

const ACT_TYPES = {
  add:   {color:'#6ea8ff', text:title => 'وظیفه‌ی جدید ثبت شد: <b>' + esc(title) + '</b>'},
  start: {color:'#fbbf24', text:title => 'شروع شد: <b>' + esc(title) + '</b>'},
  done:  {color:'#34d399', text:title => 'تکمیل شد: <b>' + esc(title) + '</b>'},
  del:   {color:'#f87171', text:title => 'حذف شد: <b>' + esc(title) + '</b>'},
  reopen:{color:'#a78bfa', text:title => 'دوباره باز شد: <b>' + esc(title) + '</b>'},
};
function renderActivity(){
  const tk = todayKey();
  const todayActs = state.activity.filter(a => isoOf(new Date(a.ts)) === tk);
  const showToday = ui.activityTodayOnly;
  const list = (showToday ? todayActs : state.activity).slice(0, 14);
  $('#activityCount').textContent = faNum(todayActs.length) + ' رویداد امروز';
  $('#activityList').innerHTML = list.length
    ? list.map(a => {
        const meta = ACT_TYPES[a.type] || ACT_TYPES.add;
        return '<li class="activity-item"><span class="a-dot" style="background:' + meta.color + '"></span>' +
          '<div class="a-body"><div class="a-text">' + meta.text(a.title) + '</div>' +
          '<div class="a-meta">' + (CAT_MAP[a.cat] ? CAT_MAP[a.cat].label : '') + ' · ' + relTime(a.ts) + '</div></div></li>';
      }).join('')
    : '<li class="empty-state">امروز هنوز فعالیتی ثبت نشده.</li>';
}

function trendSVG(task){
  let seed = 0;
  for (const ch of task.id) seed = (seed * 31 + ch.charCodeAt(0)) % 9973;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const pts = [];
  let v = 4 + rnd() * 6;
  for (let i = 0; i < 7; i++){ v = Math.max(1, Math.min(13, v + (rnd() - 0.42) * 4)); pts.push(v); }
  const line = pts.map((y, i) => [Math.round(i * 8.5), Math.round(16 - y)]).map(p => p.join(',')).join(' ');
  const col = riskScore(task) >= 65 ? '#f87171' : riskScore(task) >= 40 ? '#fbbf24' : '#34d399';
  return '<svg class="trend-svg" width="54" height="18" viewBox="0 0 54 18"><polyline points="' + line + '" fill="none" stroke="' + col + '" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}
function renderRisk(){
  const open = state.tasks.filter(t => t.status !== 'done');
  const scored = open.map(t => ({t, s: riskScore(t)})).sort((a, b) => b.s - a.s || (a.t.due || '').localeCompare(b.t.due || ''));
  const riskList = scored.filter(x => x.s >= 40);
  const totalMin = riskList.reduce((a, x) => a + x.t.minutes, 0);
  $('#riskSub').textContent = riskList.length
    ? faNum(riskList.length) + ' وظیفه نیازمند توجه · ' + fmtMin(totalMin) + ' زمان باقی‌مانده'
    : 'وظیفه‌ی پرخطری نداری';
  const top = scored.slice(0, 6);
  $('#riskTableBody').innerHTML = top.map(({t, s}) => {
    const cls = s >= 65 ? 'risk-hi' : s >= 40 ? 'risk-mid' : 'risk-lo';
    return '<tr data-id="' + t.id + '">' +
      '<td class="risk-task"><b>' + esc(t.title) + '</b>' + (isOverdue(t) ? ' <span class="chip chip-overdue">عقب‌افتاده</span>' : '') + '</td>' +
      '<td><span class="meta-item"><span class="cdot" style="width:7px;height:7px;border-radius:50%;background:' + CAT_MAP[t.cat].color + ';display:inline-block"></span>' + CAT_MAP[t.cat].label + '</span></td>' +
      '<td><span class="risk-num ' + cls + '">' + faNum(s) + '</span></td>' +
      '<td>' + trendSVG(t) + '</td>' +
      '<td>' + relTime(t.updatedAt) + '</td>' +
      '<td><b style="color:#fff">' + fmtMin(t.minutes) + '</b></td>' +
      '<td><button type="button" class="icon-btn risk-done-btn" data-act="complete" title="تکمیل کردن"><svg class="ic"><use href="#i-check"/></svg></button></td>' +
    '</tr>';
  }).join('');
  const has = top.length > 0;
  $('#riskEmpty').hidden = has;
  const scroller = $('.risk-card .table-scroll');
  if (scroller) scroller.style.display = has ? '' : 'none';
}

function renderChannels(){
  const thisWeek = [], prevWeek = [];
  for (let i = 6; i >= 0; i--) thisWeek.push(dayDataOf(isoOf(daysAgo(i))));
  for (let i = 13; i >= 7; i--) prevWeek.push(dayDataOf(isoOf(daysAgo(i))));
  let maxV = 1;
  const rows = CATS.map(c => {
    const cur = sumCatKey(thisWeek, 'min', c.key);
    const prev = sumCatKey(prevWeek, 'min', c.key);
    maxV = Math.max(maxV, cur, prev);
    return {c, cur, prev};
  });
  $('#channelRows').innerHTML = rows.map(r => {
    const d = r.prev ? Math.round((r.cur - r.prev) / r.prev * 100) : null;
    const dTxt = d === null ? '' : '<small>(' + (d > 0 ? '+' : d < 0 ? '−' : '') + faPct(Math.abs(d)) + ')</small>';
    return '<div class="channel-row">' +
      '<div class="ch-head"><span class="ch-name">' + r.c.label + '</span>' +
      '<span class="ch-val">' + fmtMin(r.cur) + dTxt + '</span></div>' +
      '<div class="ch-track">' +
        '<div class="ch-prev" style="width:' + (r.prev / maxV * 100) + '%"></div>' +
        '<div class="ch-cur" style="width:' + (r.cur / maxV * 100) + '%;background:linear-gradient(90deg,' + r.c.color + 'cc,' + r.c.color + ')"></div>' +
      '</div></div>';
  }).join('');
}

function renderGoal(){
  const last7 = lastDays(7);
  const done7 = sumCat(last7, 'done');
  const pct = Math.min(100, state.goal ? done7 / state.goal * 100 : 0);
  setRing($('#goalRingFg'), null, pct);
  $('#goalBigPct').textContent = faPct(Math.round(pct));
  const remain = Math.max(0, state.goal - done7);
  $('#goalNow').textContent = faNum(done7) + ' وظیفه';
  $('#goalRemain').textContent = faNum(remain) + ' وظیفه';
  const avg = done7 / 7;
  $('#goalAvg').textContent = faNum(avg, 1) + ' وظیفه در روز';
  if (remain === 0) $('#goalEta').textContent = 'هدف رو زدی!';
  else if (avg > 0.05) $('#goalEta').textContent = faDateShort(addDays(new Date(), Math.ceil(remain / avg)));
  else $('#goalEta').textContent = '—';
  $('#goalBar').style.width = pct + '%';
  $('#goalBarText').textContent = faNum(done7) + ' از ' + faNum(state.goal) + ' وظیفه‌ی هفته انجام شده';
}

function renderAll(animateHero){
  renderHeader();
  renderHero(animateHero);
  renderKPIs();
  renderFunnel();
  renderDist();
  renderTasks();
  renderActivity();
  renderRisk();
  renderChannels();
  renderGoal();
}

/* ===== عملیات وظایف ===== */
function findTask(id){ return state.tasks.find(t => t.id === id); }
function completeTask(t){
  t.status = 'done'; t.doneAt = Date.now(); t.updatedAt = Date.now();
  logActivity('done', t);
}
function cycleTask(t){
  if (t.status === 'todo'){ t.status = 'doing'; t.updatedAt = Date.now(); logActivity('start', t); }
  else if (t.status === 'doing'){ completeTask(t); toast('آفرین! «' + t.title + '» انجام شد'); }
  else { t.status = 'todo'; t.doneAt = null; t.updatedAt = Date.now(); logActivity('reopen', t); }
}
function deleteTask(t){
  state.tasks = state.tasks.filter(x => x.id !== t.id);
  logActivity('del', t);
  toast('«' + t.title + '» حذف شد');
}

/* ===== خروجی / ورودی / بازنشانی ===== */
function exportBackup(){
  const blob = new Blob([JSON.stringify(state, null, 2)], {type: 'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'daily-backup-' + todayKey() + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('فایل بکاپ دانلود شد');
}
function applyImported(s){
  state = sanitize(s);
  ui.heroMetric = 'minutes'; ui.funnelCat = 'all'; ui.taskFilter = 'all'; ui.q = ''; ui.activityTodayOnly = true;
  const si = $('#searchInput'); if (si) si.value = '';
  $('#noteText').value = state.note || '';
  document.documentElement.dataset.accent = state.accent;
  save(); renderAll(true);
}
function resetAll(){
  if (!confirm('همه‌ی داده‌ها پاک می‌شه و به حالت نمونه برمی‌گرده. مطمئنی؟')) return;
  localStorage.removeItem(KEY);
  applyImported(seedState());
  toast('داده‌ها بازنشانی شد');
}

/* ===== رویدادها ===== */
function bindEvents(){
  /* تب‌های کارت اصلی */
  $('#heroTabs').addEventListener('click', e => {
    const b = e.target.closest('.seg-tab'); if (!b) return;
    ui.heroMetric = b.dataset.metric; renderHero(true);
  });
  $('#funnelTabs').addEventListener('click', e => {
    const b = e.target.closest('.seg-tab'); if (!b) return;
    ui.funnelCat = b.dataset.cat; renderFunnel();
  });
  $('#taskFilters').addEventListener('click', e => {
    const b = e.target.closest('.seg-tab'); if (!b) return;
    ui.taskFilter = b.dataset.f; renderTasks();
  });
  /* فرم افزودن وظیفه */
  $('#addForm').addEventListener('submit', e => {
    e.preventDefault();
    const title = $('#taskTitle').value.trim();
    if (!title){ toast('یه عنوان برای وظیفه بنویس', 'err'); $('#taskTitle').focus(); return; }
    let minutes = parseInt($('#taskMinutes').value, 10);
    if (isNaN(minutes)) minutes = 30;
    minutes = Math.min(480, Math.max(5, minutes));
    const t = {
      id: uid(), title,
      cat: $('#taskCat').value, prio: $('#taskPrio').value,
      minutes, time: $('#taskTime').value || null,
      due: todayKey(), status: 'todo',
      createdAt: Date.now(), doneAt: null, updatedAt: Date.now(),
    };
    state.tasks.unshift(t);
    logActivity('add', t);
    save(); renderAll(false);
    $('#taskTitle').value = ''; $('#taskTime').value = '';
    $('#taskTitle').focus();
    toast('وظیفه اضافه شد');
  });
  /* کلیک روی وظیفه‌ها */
  $('#taskList').addEventListener('click', e => {
    const btn = e.target.closest('[data-act]'); if (!btn) return;
    const row = e.target.closest('.task-row'); const t = findTask(row && row.dataset.id);
    if (!t) return;
    if (btn.dataset.act === 'cycle') cycleTask(t);
    else if (btn.dataset.act === 'del') deleteTask(t);
    save(); renderAll(false);
  });
  /* کلیک روی جدول ریسک */
  $('#riskTableBody').addEventListener('click', e => {
    const btn = e.target.closest('[data-act="complete"]');
    const row = e.target.closest('tr[data-id]');
    const t = row && findTask(row.dataset.id);
    if (!t) return;
    if (btn){ completeTask(t); save(); renderAll(false); toast('«' + t.title + '» انجام شد'); return; }
    document.getElementById('tasksCard').scrollIntoView({behavior:'smooth', block:'start'});
    setTimeout(() => {
      const el = $('#taskList .task-row[data-id="' + t.id + '"]');
      if (el) el.classList.add('flash');
    }, 450);
  });
  /* جستجو */
  const search = $('#searchInput');
  search.addEventListener('input', () => { ui.q = search.value.trim(); renderTasks(); });
  search.addEventListener('keydown', e => {
    if (e.key === 'Enter'){ e.preventDefault(); document.getElementById('tasksCard').scrollIntoView({behavior:'smooth'}); }
  });
  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k'){ e.preventDefault(); search.focus(); search.select(); }
  });
  /* فانل: مشاهده همه */
  $('#funnelAllLink').addEventListener('click', () => document.getElementById('tasksCard').scrollIntoView({behavior:'smooth'}));
  $('#riskViewAll').addEventListener('click', () => {
    ui.taskFilter = 'open'; renderTasks();
    document.getElementById('tasksCard').scrollIntoView({behavior:'smooth'});
  });
  $('#channelReport').addEventListener('click', () => toast('گزارش کامل تمرکز این هفته توی کارت «تمرکز بر حسب دسته» خلاصه شده'));
  $('#activityStreamBtn').addEventListener('click', () => {
    ui.activityTodayOnly = !ui.activityTodayOnly;
    renderActivity();
    toast(ui.activityTodayOnly ? 'فقط رویدادهای امروز' : 'نمایش همه‌ی رویدادها');
  });
  /* اکسپورت / ایمپورت */
  $('#exportBtn').addEventListener('click', exportBackup);
  $('#importBtn').addEventListener('click', () => $('#importFile').click());
  $('#importFile').addEventListener('change', e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!parsed || !Array.isArray(parsed.tasks)) throw new Error('نامعتبر');
        applyImported(parsed);
        toast('بکاپ با موفقیت بازیابی شد');
      } catch(err){ toast('این فایل بکاپ معتبر نیست', 'err'); }
    };
    reader.readAsText(f);
  });
  /* تغییر رنگ پس‌زمینه */
  const accents = ['blue', 'violet', 'teal'];
  const accentNames = {blue:'آبی', violet:'بنفش', teal:'فیروزه‌ای'};
  $('#accentBtn').addEventListener('click', () => {
    const i = (accents.indexOf(state.accent) + 1) % accents.length;
    state.accent = accents[i];
    document.documentElement.dataset.accent = state.accent;
    save();
    toast('رنگ پس‌زمینه: ' + accentNames[state.accent]);
  });
  /* زنگوله و وظیفه‌ی جدید */
  $('#bellBtn').addEventListener('click', () => {
    document.getElementById('riskCard').scrollIntoView({behavior:'smooth'});
    const n = state.tasks.filter(isOverdue).length;
    if (n) toast(faNum(n) + ' وظیفه عقب افتاده و نیازمند توجهه');
  });
  $('#newBtn').addEventListener('click', () => {
    document.getElementById('tasksCard').scrollIntoView({behavior:'smooth'});
    setTimeout(() => $('#taskTitle').focus(), 450);
  });
  /* ویرایش هدف */
  $('#goalEditBtn').addEventListener('click', () => {
    const v = prompt('هدف هفتگی چند وظیفه باشه؟', state.goal);
    if (v === null) return;
    const n = parseInt(v, 10);
    if (isNaN(n) || n < 1 || n > 500){ toast('یه عدد بین ۱ تا ۵۰۰ بزن', 'err'); return; }
    state.goal = n; save(); renderGoal();
    toast('هدف هفته شد ' + faNum(n) + ' وظیفه');
  });
  /* ویرایش نام */
  const nameEl = $('#userName');
  const commitName = () => {
    const text = nameEl.textContent.replace(/\s+/g, ' ').trim();
    if (text) state.name = text;
    nameEl.textContent = firstName(state.name);
    save(); renderHeader();
  };
  nameEl.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); nameEl.blur(); } });
  nameEl.addEventListener('blur', commitName);
  nameEl.addEventListener('paste', e => {
    e.preventDefault();
    const text = (e.clipboardData || window.clipboardData).getData('text');
    document.execCommand && document.execCommand('insertText', false, text);
  });
  /* منوی پروفایل */
  const menu = $('#profileMenu');
  $('#profileMenuBtn').addEventListener('click', e => { e.stopPropagation(); menu.classList.toggle('open'); });
  document.addEventListener('click', e => { if (!menu.contains(e.target)) menu.classList.remove('open'); });
  $('#menuRename').addEventListener('click', () => {
    menu.classList.remove('open');
    nameEl.focus();
    const range = document.createRange();
    range.selectNodeContents(nameEl);
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
  });
  $('#menuExport').addEventListener('click', () => { menu.classList.remove('open'); exportBackup(); });
  $('#menuReset').addEventListener('click', () => { menu.classList.remove('open'); resetAll(); });
  /* یادداشت سریع */
  const noteTa = $('#noteText');
  let noteTimer = null;
  noteTa.addEventListener('input', () => {
    $('#noteState').textContent = 'در حال ذخیره…';
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => {
      state.note = noteTa.value; save();
      $('#noteState').textContent = 'ذخیره شد';
    }, 500);
  });
  /* ناوبری سایدبار */
  $$('#sideNav .nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.target;
      if (target === 'top') window.scrollTo({top: 0, behavior: 'smooth'});
      else document.getElementById(target)?.scrollIntoView({behavior: 'smooth', block: 'start'});
    });
  });
  /* اسکرول‌اسپای */
  const spy = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      $$('#sideNav .nav-item').forEach(b => b.classList.toggle('active', b.dataset.target === en.target.id));
    });
  }, {rootMargin: '-25% 0px -65% 0px'});
  ['top', 'tasksCard', 'riskCard', 'goalCard', 'funnelCard', 'distCard', 'channelCard', 'activityCard']
    .forEach(id => { const el = document.getElementById(id); if (el) spy.observe(el); });
  /* ریسایز چارت */
  let rzTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(rzTimer);
    rzTimer = setTimeout(() => { drawHero(false); renderKPIs(); }, 160);
  });
}

/* ===== راه‌اندازی ===== */
(function init(){
  document.documentElement.dataset.accent = state.accent || 'blue';
  $('#noteText').value = state.note || '';
  bindEvents();
  renderAll(true);
  save();
  /* تازه‌سازی زمان‌های نسبی و رول‌اور روز */
  let lastDay = todayKey();
  setInterval(() => {
    if (todayKey() !== lastDay){ lastDay = todayKey(); renderAll(true); return; }
    renderActivity();
    renderRisk();
  }, 60000);
})();
