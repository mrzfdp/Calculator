/* داشبورد شخصی برنامه روزانه — LocalStorage، بدون نیاز به سرور */
'use strict';

/* ---------- ابزارهای کمکی ---------- */
const LS_KEY = 'dailyPlanner.v1';
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const toFa = (s) => String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
const faNum = (n) => toFa(Number(n || 0).toLocaleString('en-US'));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad2 = (n) => String(n).padStart(2, '0');

function isoOf(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function addDays(date, delta) {
  const d = new Date(date);
  d.setDate(d.getDate() + delta);
  return d;
}
const todayISO = () => isoOf(new Date());
function weekdayFa(date) {
  return new Intl.DateTimeFormat('fa-IR', { weekday: 'short' }).format(new Date(date));
}

/* ---------- داده نمونه (برای اولین اجرا) ---------- */
function seedState() {
  const now = new Date();
  const dayStats = {};
  const seeds = [
    { done: 4, focus: 90, sessions: 3 },
    { done: 6, focus: 120, sessions: 4 },
    { done: 5, focus: 75, sessions: 3 },
    { done: 7, focus: 150, sessions: 5 },
    { done: 6, focus: 110, sessions: 4 },
    { done: 8, focus: 135, sessions: 5 },
  ];
  seeds.forEach((s, i) => { dayStats[isoOf(addDays(now, i - 6))] = { ...s }; });
  dayStats[todayISO()] = { done: 0, focus: 50, sessions: 2 };

  const mkTask = (title, category, priority, minutes, time, done, hourAgo) => ({
    id: uid() + Math.random(), title, category, priority, minutes: minutes || '', time: time || '',
    done, createdAt: todayISO(),
    doneAt: done ? Date.now() - (hourAgo || 1) * 3600e3 : null,
  });

  const tasks = [
    mkTask('ورزش صبحگاهی — پیاده‌روی تند', 'ورزش', 'عادی', 20, '07:30', true, 5),
    mkTask('مرور برنامه امروز و نوشتن ۳ هدف اصلی', 'شخصی', 'مهم', 15, '08:00', true, 4),
    mkTask('پاسخ به ایمیل‌ها و پیام‌های کاری', 'کار', 'عادی', 30, '09:00', true, 3),
    mkTask('جلسه تمرکز عمیق روی پروژه اصلی', 'کار', 'فوری', 90, '10:00', false),
    mkTask('مطالعه زبان — درس جدید', 'درس', 'مهم', 40, '19:30', false),
    mkTask('خواندن ۱۰ صفحه کتاب', 'درس', 'عادی', 25, '21:00', false),
    mkTask('خرید هفتگی خانه', 'خرید', 'عادی', 45, '', false),
  ];

  const schedule = [
    { id: uid() + 'a', time: '07:00', title: 'بیدار شدن و نور صبح', done: true },
    { id: uid() + 'b', time: '07:30', title: 'ورزش صبحگاهی', done: true },
    { id: uid() + 'c', time: '08:30', title: 'صبحانه و برنامه‌ریزی روز', done: true },
    { id: uid() + 'd', time: '10:00', title: 'جلسه تمرکز عمیق', done: false },
    { id: uid() + 'e', time: '13:00', title: 'ناهار و استراحت', done: false },
    { id: uid() + 'f', time: '17:00', title: 'کارهای اداری و تماس‌ها', done: false },
    { id: uid() + 'g', time: '19:30', title: 'مطالعه زبان', done: false },
    { id: uid() + 'h', time: '21:00', title: 'خواندن کتاب و مرور روز', done: false },
  ];

  const mkHabit = (name, emoji, pattern) => {
    const checks = {};
    pattern.forEach((on, i) => { if (on) checks[isoOf(addDays(now, i - 6))] = true; });
    return { id: uid() + Math.random(), name, emoji, checks };
  };
  const habits = [
    mkHabit('ورزش روزانه', '🏃', [1, 1, 0, 1, 1, 1, 1]),
    mkHabit('مطالعه زبان', '📚', [1, 0, 1, 1, 1, 0, 1]),
    mkHabit('نوشتن یادداشت روزانه', '✍️', [1, 1, 1, 0, 1, 1, 0]),
    mkHabit('مدیتیشن ۱۰ دقیقه', '🧘', [0, 1, 1, 1, 0, 1, 1]),
  ];

  const activities = [
    { icon: '✅', text: 'کار «پاسخ به ایمیل‌ها و پیام‌های کاری» انجام شد', ts: Date.now() - 2 * 3600e3 },
    { icon: '⏱️', text: 'یک جلسه تمرکز ۲۵ دقیقه‌ای کامل شد', ts: Date.now() - 3 * 3600e3 },
    { icon: '🔥', text: 'عادت «ورزش روزانه» امروز ثبت شد', ts: Date.now() - 5 * 3600e3 },
    { icon: '🎯', text: 'برنامه امروز تنظیم شد', ts: Date.now() - 6 * 3600e3 },
  ];

  return { name: '', tasks, schedule, habits, notes: '', dayStats, activities };
}

/* ---------- بارگذاری و ذخیره ---------- */
function sanitize(raw) {
  const base = seedState();
  if (!raw || typeof raw !== 'object') return raw || base;
  return {
    name: typeof raw.name === 'string' ? raw.name : '',
    tasks: Array.isArray(raw.tasks) ? raw.tasks : base.tasks,
    schedule: Array.isArray(raw.schedule) ? raw.schedule : base.schedule,
    habits: Array.isArray(raw.habits) ? raw.habits : base.habits,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    dayStats: raw.dayStats && typeof raw.dayStats === 'object' ? raw.dayStats : base.dayStats,
    activities: Array.isArray(raw.activities) ? raw.activities : base.activities,
  };
}
let state;
try {
  const saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
  state = saved ? sanitize(saved) : seedState();
} catch (e) { state = seedState(); }
function save() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { /* پر بودن فضا */ }
}
function ensureDay(iso) {
  if (!state.dayStats[iso]) state.dayStats[iso] = { done: 0, focus: 0, sessions: 0 };
  return state.dayStats[iso];
}
ensureDay(todayISO());

/* ---------- محاسبه شاخص‌ها ---------- */
function taskDoneOn(task, iso) {
  if (!task.done) return false;
  const ref = task.doneAt || task.createdAt;
  return ref && isoOf(new Date(ref).toString() === 'Invalid Date' ? ref : ref) === iso;
}
function last7(mode) {
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const d = addDays(new Date(), -i);
    const iso = isoOf(d);
    let v = 0;
    if (i === 0) {
      v = mode === 'done' ? state.tasks.filter((t) => taskDoneOn(t, iso)).length : (ensureDay(iso).focus || 0);
    } else {
      v = (state.dayStats[iso] && state.dayStats[iso][mode]) || 0;
    }
    out.push({ iso, label: weekdayFa(d), value: Number(v) || 0 });
  }
  return out;
}
function habitStreak(h) {
  let d = new Date();
  if (!h.checks[isoOf(d)]) d = addDays(d, -1);
  let n = 0;
  while (h.checks[isoOf(d)]) { n++; d = addDays(d, -1); }
  return n;
}
function addActivity(icon, text) {
  state.activities.unshift({ icon, text, ts: Date.now() });
  state.activities = state.activities.slice(0, 30);
}

/* ---------- اعلان شناور ---------- */
function toast(msg) {
  const box = $('#toastBox');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .4s'; }, 2600);
  setTimeout(() => el.remove(), 3100);
}

/* ---------- هدر ---------- */
function renderHeader() {
  const now = new Date();
  const h = now.getHours();
  $('#greetingText').textContent = h < 5 ? 'نیمه‌شب بخیر 🌙' : h < 12 ? 'صبح بخیر ☀️' : h < 15 ? 'ظهر بخیر 👋' : h < 19 ? 'عصر بخیر 👋' : 'شب بخیر 🌙';
  const dateFa = new Intl.DateTimeFormat('fa-IR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now);
  $('#todayDate').textContent = `${dateFa} • ساعت ${toFa(pad2(now.getHours()) + ':' + pad2(now.getMinutes()))}`;
}

/* ---------- اسپارک‌لاین ---------- */
function sparkline(data, color) {
  const max = Math.max(...data, 1), min = Math.min(...data, 0);
  const w = 68, h = 24, pad = 3;
  const pts = data.map((v, i) => {
    const x = pad + (i * (w - pad * 2)) / Math.max(data.length - 1, 1);
    const y = h - pad - ((v - min) / Math.max(max - min, 1)) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

/* ---------- کارت‌های آماری و حلقه سایدبار ---------- */
const RING_C = 2 * Math.PI * 36;
function renderKPIs() {
  const total = state.tasks.length;
  const done = state.tasks.filter((t) => t.done).length;
  const rate = total ? Math.round((done / total) * 100) : 0;
  const series = last7('done');
  const focusSeries = last7('focus');
  const yDone = series[5].value, yFocus = focusSeries[5].value;
  const todayFocus = ensureDay(todayISO()).focus || 0;
  const habitsToday = state.habits.filter((h) => h.checks[todayISO()]).length;
  const bestStreak = state.habits.reduce((m, h) => Math.max(m, habitStreak(h)), 0);
  const habitSeries = series.map((s) => state.habits.filter((h) => h.checks[s.iso]).length);

  $('#kpiTasksNum').textContent = faNum(total);
  $('#kpiTasksSub').textContent = `${faNum(done)} تا انجام شده`;
  $('#kpiRateNum').textContent = faNum(rate) + '٪';
  $('#kpiRateSub').textContent = `دیروز: ${faNum(yDone)} کار`;
  $('#kpiFocusNum').textContent = faNum(todayFocus);
  $('#kpiFocusSub').textContent = `دیروز: ${faNum(yFocus)} دقیقه`;
  $('#kpiHabitNum').textContent = `${faNum(bestStreak)} روز`;
  $('#kpiHabitSub').textContent = `${faNum(habitsToday)} از ${faNum(state.habits.length)} عادت امروز`;

  $('#kpiTasksSpark').innerHTML = sparkline(series.map((s) => s.value), '#6c5ce7');
  $('#kpiRateSpark').innerHTML = sparkline(series.map((s) => s.value), '#00bfa6');
  $('#kpiFocusSpark').innerHTML = sparkline(focusSeries.map((s) => s.value), '#f5a623');
  $('#kpiHabitSpark').innerHTML = sparkline(habitSeries, '#f0557d');

  const ring = $('#sideRingProgress');
  ring.style.strokeDasharray = RING_C.toFixed(1);
  ring.style.strokeDashoffset = (RING_C * (1 - rate / 100)).toFixed(1);
  $('#sideRingPercent').textContent = faNum(rate) + '٪';
  $('#sideTodaySummary').textContent = `${faNum(done)} از ${faNum(total)} کار انجام شده • ${faNum(todayFocus)} دقیقه تمرکز`;
}

/* ---------- نمودار روند ---------- */
let chartMode = 'done';
function fitCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w: rect.width, h: rect.height };
}
function drawMainChart(progress) {
  const canvas = $('#mainChart');
  const fit = fitCanvas(canvas);
  if (!fit) return;
  const { ctx, w, h } = fit;
  const data = last7(chartMode);
  const values = data.map((d) => d.value);
  const color = chartMode === 'done' ? '#6c5ce7' : '#00bfa6';
  const maxV = Math.max(...values, 1);
  const niceMax = Math.ceil(maxV * 1.25);
  const padL = 44, padR = 10, padT = 16, padB = 30;
  const cw = w - padL - padR, ch = h - padT - padB;
  const X = (i) => padL + (i * cw) / (data.length - 1);
  const Y = (v) => padT + ch - (v / niceMax) * ch;

  ctx.clearRect(0, 0, w, h);
  ctx.font = '11px Vazirmatn, Tahoma, sans-serif';
  // خطوط شبکه
  for (let g = 0; g <= 4; g++) {
    const v = (niceMax / 4) * g;
    const y = Y(v);
    ctx.strokeStyle = '#eef0f8';
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
    ctx.fillStyle = '#9aa0bd';
    ctx.textAlign = 'right';
    ctx.fillText(faNum(Math.round(v)), padL - 8, y + 4);
  }
  // برچسب روزها
  ctx.textAlign = 'center';
  data.forEach((d, i) => {
    ctx.fillStyle = i === data.length - 1 ? color : '#9aa0bd';
    ctx.font = (i === data.length - 1 ? 'bold ' : '') + '11px Vazirmatn, Tahoma, sans-serif';
    ctx.fillText(d.label, X(i), h - 8);
  });

  const upto = Math.max(1, Math.floor((data.length - 1) * progress));
  const frac = ((data.length - 1) * progress) - upto;
  const pts = [];
  for (let i = 0; i <= upto; i++) pts.push([X(i), Y(values[i])]);
  if (frac > 0 && upto < data.length - 1) {
    pts.push([X(upto) + (X(upto + 1) - X(upto)) * frac, Y(values[upto]) + (Y(values[upto + 1]) - Y(values[upto])) * frac]);
  }
  if (pts.length < 2) return;

  const smoothPath = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
    }
    const last = pts[pts.length - 1], prev = pts[pts.length - 2];
    ctx.quadraticCurveTo(prev[0], prev[1], last[0], last[1]);
  };
  // سطح زیر نمودار
  const grad = ctx.createLinearGradient(0, padT, 0, padT + ch);
  grad.addColorStop(0, color + '45');
  grad.addColorStop(1, color + '05');
  smoothPath();
  ctx.lineTo(pts[pts.length - 1][0], padT + ch);
  ctx.lineTo(pts[0][0], padT + ch);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  // خط نمودار
  smoothPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // نقاط
  for (let i = 0; i <= upto; i++) {
    ctx.beginPath();
    ctx.arc(X(i), Y(values[i]), i === data.length - 1 ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    if (i === data.length - 1 && progress >= 1) {
      ctx.fillStyle = color;
      ctx.font = 'bold 13px Vazirmatn, Tahoma, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(faNum(values[i]), X(i), Y(values[i]) - 13);
    }
  }
}
function animateChart() {
  const start = performance.now();
  const tick = (t) => {
    const p = Math.min((t - start) / 700, 1);
    drawMainChart(1 - Math.pow(1 - p, 3));
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
function renderChartMeta() {
  const data = last7(chartMode);
  const total = data.reduce((s, d) => s + d.value, 0);
  const last = data[6].value, prev = data[5].value;
  const deltaEl = $('#chartDelta');
  $('#chartTitle').textContent = chartMode === 'done' ? 'روند انجام کارها' : 'روند دقیقه‌های تمرکز';
  $('#chartTotalValue').textContent = faNum(total);
  if (prev > 0) {
    const pct = Math.round(((last - prev) / prev) * 100);
    deltaEl.textContent = pct >= 0 ? `▲ ${faNum(pct)}٪ نسبت به دیروز` : `▼ ${faNum(Math.abs(pct))}٪ نسبت به دیروز`;
    deltaEl.className = 'delta' + (pct < 0 ? ' down' : '');
  } else {
    deltaEl.textContent = last > 0 ? '▲ شروع خوب!' : '—';
    deltaEl.className = 'delta';
  }
}

/* ---------- نمودار دونات ---------- */
const CAT_COLORS = { 'کار': '#3b82f6', 'درس': '#6c5ce7', 'ورزش': '#00bfa6', 'شخصی': '#f0557d', 'خرید': '#f5a623', 'سلامت': '#ff7a59' };
function categoryCounts() {
  const counts = {};
  state.tasks.forEach((t) => { counts[t.category] = (counts[t.category] || 0) + 1; });
  return Object.entries(counts).sort((a, b) => b[1] - a[1]);
}
function drawDonut() {
  const canvas = $('#donutChart');
  const fit = fitCanvas(canvas);
  if (!fit) return;
  const { ctx, w, h } = fit;
  const entries = categoryCounts();
  const total = entries.reduce((s, [, c]) => s + c, 0);
  $('#donutCenterNum').textContent = faNum(total);
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2 - 8;
  if (!total) {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#eef0f8'; ctx.lineWidth = 26; ctx.stroke();
    $('#donutLegend').innerHTML = '<li class="muted">کاری ثبت نشده است.</li>';
    return;
  }
  let a = -Math.PI / 2;
  const gap = 0.035;
  entries.forEach(([cat, count]) => {
    const sweep = (count / total) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, a + gap / 2, a + sweep - gap / 2);
    ctx.strokeStyle = CAT_COLORS[cat] || '#94a3b8';
    ctx.lineWidth = 26;
    ctx.stroke();
    a += sweep;
  });
  $('#donutLegend').innerHTML = entries.map(([cat, count]) => {
    const pct = Math.round((count / total) * 100);
    return `<li><span class="dot" style="background:${CAT_COLORS[cat] || '#94a3b8'}"></span>${esc(cat)}<span class="lg-val">${faNum(count)} کار • ${faNum(pct)}٪</span></li>`;
  }).join('');
}

/* ---------- کارها ---------- */
let currentFilter = 'all';
let searchQuery = '';
function renderTasks() {
  const list = $('#taskList');
  const q = searchQuery.trim();
  const filtered = state.tasks.filter((t) => {
    if (currentFilter === 'open' && t.done) return false;
    if (currentFilter === 'done' && !t.done) return false;
    if (q && !t.title.includes(q)) return false;
    return true;
  });
  list.innerHTML = filtered.map((t) => {
    const meta = [`<span class="chip cat-${esc(t.category)}">${esc(t.category)}</span>`];
    if (t.priority && t.priority !== 'عادی') meta.push(`<span class="chip pri-${esc(t.priority)}">${esc(t.priority)}</span>`);
    if (t.minutes) meta.push(`<span class="chip">⏱ ${faNum(t.minutes)} دقیقه</span>`);
    if (t.time) meta.push(`<span class="chip">🕐 ${toFa(t.time)}</span>`);
    return `<li class="task-item ${t.done ? 'done' : ''}" data-id="${t.id}">
      <button type="button" class="check-btn act-toggle" title="${t.done ? 'انجام‌نشده کن' : 'انجام شد'}">${t.done ? '✓' : ''}</button>
      <div class="task-body">
        <div class="task-title">${esc(t.title)}</div>
        <div class="task-meta">${meta.join('')}</div>
      </div>
      <button type="button" class="icon-btn act-del" title="حذف کار">🗑</button>
    </li>`;
  }).join('');
  $('#taskEmpty').hidden = filtered.length > 0;
  $('#taskEmpty').textContent = state.tasks.length
    ? 'با فیلتر/جستجوی فعلی کاری پیدا نشد.'
    : 'کاری پیدا نشد. اولین کارت رو اضافه کن 💪';

  const total = state.tasks.length;
  const done = state.tasks.filter((t) => t.done).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  $('#todoProgressBar').style.width = pct + '%';
  $('#todoProgressText').textContent = total ? `${faNum(done)} از ${faNum(total)} کار انجام شده (${faNum(pct)}٪)` : 'هنوز کاری ثبت نشده است.';
  $('#taskCountLabel').textContent = `${faNum(total)} کار • ${faNum(done)} انجام‌شده • ${faNum(total - done)} باقی‌مانده`;
}
function toggleTask(id) {
  const t = state.tasks.find((x) => x.id === id);
  if (!t) return;
  t.done = !t.done;
  t.doneAt = t.done ? Date.now() : null;
  if (t.done) addActivity('✅', `کار «${t.title}» انجام شد`);
  save(); refreshDynamic();
  if (t.done) toast('آفرین! یک کار انجام شد 🎉');
}
function deleteTask(id) {
  state.tasks = state.tasks.filter((x) => x.id !== id);
  save(); refreshDynamic();
  toast('کار حذف شد.');
}
$('#taskList').addEventListener('click', (e) => {
  const li = e.target.closest('.task-item');
  if (!li) return;
  if (e.target.closest('.act-toggle')) toggleTask(li.dataset.id);
  else if (e.target.closest('.act-del')) deleteTask(li.dataset.id);
});
$('#taskForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const title = $('#taskTitle').value.trim();
  if (!title) return;
  state.tasks.unshift({
    id: uid(), title,
    category: $('#taskCategory').value,
    priority: $('#taskPriority').value,
    minutes: $('#taskMinutes').value ? Number($('#taskMinutes').value) : '',
    time: $('#taskTime').value || '',
    done: false, createdAt: todayISO(), doneAt: null,
  });
  e.target.reset();
  $('#taskTitle').focus();
  save(); refreshDynamic();
  toast('کار جدید اضافه شد ✅');
});
$$('.filter-chip').forEach((chip) => chip.addEventListener('click', () => {
  $$('.filter-chip').forEach((c) => c.classList.remove('active'));
  chip.classList.add('active');
  currentFilter = chip.dataset.filter;
  renderTasks();
}));
$('#searchInput').addEventListener('input', (e) => { searchQuery = e.target.value; renderTasks(); });

/* ---------- برنامه ساعت‌به‌ساعت ---------- */
function renderSchedule() {
  const sorted = [...state.schedule].sort((a, b) => a.time.localeCompare(b.time));
  $('#scheduleList').innerHTML = sorted.map((s) => `<li class="timeline-item ${s.done ? 'done' : ''}" data-id="${s.id}">
    <div class="tl-time">${toFa(s.time)}</div>
    <div class="tl-body">
      <div class="tl-title">${esc(s.title)}</div>
      <div class="tl-check"><button type="button" class="check-btn act-toggle" title="${s.done ? 'انجام‌نشده کن' : 'انجام شد'}">${s.done ? '✓' : ''}</button></div>
    </div>
    <button type="button" class="icon-btn act-del" title="حذف">🗑</button>
  </li>`).join('');
  $('#scheduleEmpty').hidden = state.schedule.length > 0;
}
$('#scheduleList').addEventListener('click', (e) => {
  const li = e.target.closest('.timeline-item');
  if (!li) return;
  const item = state.schedule.find((x) => x.id === li.dataset.id);
  if (!item) return;
  if (e.target.closest('.act-toggle')) { item.done = !item.done; save(); renderSchedule(); }
  else if (e.target.closest('.act-del')) { state.schedule = state.schedule.filter((x) => x.id !== item.id); save(); renderSchedule(); }
});
$('#scheduleForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const time = $('#schTime').value, title = $('#schTitle').value.trim();
  if (!time || !title) return;
  state.schedule.push({ id: uid(), time, title, done: false });
  e.target.reset();
  save(); renderSchedule();
  toast('به برنامه امروز اضافه شد 🗓️');
});

/* ---------- عادت‌ها ---------- */
function renderHabits() {
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = addDays(new Date(), -i);
    days.push({ iso: isoOf(d), label: weekdayFa(d), isToday: i === 0 });
  }
  $('#habitList').innerHTML = state.habits.map((h) => {
    const streak = habitStreak(h);
    const todayOn = !!h.checks[todayISO()];
    const dayBtns = days.map((d) => `<div class="hday ${d.isToday ? 'today' : ''}">
      <button type="button" data-habit="${h.id}" data-day="${d.iso}" class="${h.checks[d.iso] ? 'on' : ''}" title="${d.label}">${h.checks[d.iso] ? '✓' : ''}</button>
      <span>${esc(d.label)}</span>
    </div>`).join('');
    return `<li class="habit-item" data-id="${h.id}">
      <div class="habit-head">
        <span class="habit-emoji">${esc(h.emoji || '🌱')}</span>
        <span class="habit-name">${esc(h.name)}</span>
        <span class="streak">🔥 ${faNum(streak)} روز</span>
        <button type="button" class="icon-btn act-del-habit" title="حذف عادت">🗑</button>
      </div>
      <div class="habit-days">${dayBtns}</div>
      <button type="button" class="habit-today-btn ${todayOn ? 'on' : ''}" data-habit="${h.id}">${todayOn ? '✓ امروز انجام شد' : 'امروز انجامش دادم'}</button>
    </li>`;
  }).join('');
  $('#habitEmpty').hidden = state.habits.length > 0;
}
$('#habitList').addEventListener('click', (e) => {
  const dayBtn = e.target.closest('.hday button');
  const todayBtn = e.target.closest('.habit-today-btn');
  const delBtn = e.target.closest('.act-del-habit');
  if (dayBtn) {
    const h = state.habits.find((x) => x.id === dayBtn.dataset.habit);
    if (!h) return;
    const day = dayBtn.dataset.day;
    if (h.checks[day]) delete h.checks[day]; else h.checks[day] = true;
    if (day === todayISO() && h.checks[day]) addActivity('🔥', `عادت «${h.name}» امروز ثبت شد`);
    save(); renderHabits(); renderKPIs();
    return;
  }
  if (todayBtn) {
    const h = state.habits.find((x) => x.id === todayBtn.dataset.habit);
    if (!h) return;
    if (h.checks[todayISO()]) delete h.checks[todayISO()];
    else { h.checks[todayISO()] = true; addActivity('🔥', `عادت «${h.name}» امروز ثبت شد`); toast('زنجیره عادت‌ها ادامه داره 🔥'); }
    save(); renderHabits(); renderKPIs(); renderActivity();
    return;
  }
  if (delBtn) {
    const li = delBtn.closest('.habit-item');
    state.habits = state.habits.filter((x) => x.id !== li.dataset.id);
    save(); renderHabits(); renderKPIs();
    toast('عادت حذف شد.');
  }
});
$('#habitForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#habitName').value.trim();
  if (!name) return;
  state.habits.push({ id: uid(), name, emoji: $('#habitEmoji').value.trim() || '🌱', checks: {} });
  e.target.reset();
  $('#habitEmoji').placeholder = '🏃';
  save(); renderHabits(); renderKPIs();
  toast('عادت جدید اضافه شد 🌱');
});

/* ---------- فعالیت‌ها ---------- */
function renderActivity() {
  const items = state.activities.slice(0, 6);
  $('#activityList').innerHTML = items.map((a) => `<li class="activity-item">
    <div class="activity-icon">${esc(a.icon)}</div>
    <div><div class="activity-text">${esc(a.text)}</div>
    <div class="activity-time">${toFa(new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(new Date(a.ts)))}</div></div>
  </li>`).join('');
  $('#activityEmpty').hidden = items.length > 0;
}

/* ---------- تایمر تمرکز (پومودورو) ---------- */
const POMO_C = 2 * Math.PI * 70;
let pomo = { totalSec: 25 * 60, remaining: 25 * 60, endAt: null, timerId: null };
const pomoRingEl = $('#pomoRing');
pomoRingEl.style.strokeDasharray = POMO_C.toFixed(1);
function fmtClock(sec) {
  const m = Math.floor(sec / 60), s = sec % 60;
  return toFa(pad2(m) + ':' + pad2(s));
}
function renderPomo() {
  $('#pomoTime').textContent = fmtClock(Math.ceil(pomo.remaining));
  const frac = pomo.totalSec ? pomo.remaining / pomo.totalSec : 0;
  pomoRingEl.style.strokeDashoffset = (POMO_C * (1 - frac)).toFixed(1);
  const st = ensureDay(todayISO());
  $('#pomoSessions').textContent = `${faNum(st.sessions || 0)} جلسه امروز`;
  $('#pomoFocusToday').textContent = `تمرکز امروز: ${faNum(st.focus || 0)} دقیقه`;
  $('#pomoStartBtn').textContent = pomo.timerId ? '⏸ توقف' : (pomo.remaining < pomo.totalSec ? '▶ ادامه' : '▶ شروع');
}
function stopPomo() {
  if (pomo.timerId) { clearInterval(pomo.timerId); pomo.timerId = null; }
  document.title = 'برنامه روزانه من | داشبورد شخصی';
}
function beep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ac = new Ctx();
    [0, 0.25].forEach((off) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = 880;
      g.gain.setValueAtTime(0.18, ac.currentTime + off);
      g.gain.exponentialRampToValueAtTime(0.01, ac.currentTime + off + 0.22);
      o.connect(g); g.connect(ac.destination);
      o.start(ac.currentTime + off); o.stop(ac.currentTime + off + 0.25);
    });
  } catch (e) { /* بدون صدا */ }
}
function finishPomo() {
  stopPomo();
  const mins = Math.round(pomo.totalSec / 60);
  const st = ensureDay(todayISO());
  if (mins >= 15) {
    st.focus = (st.focus || 0) + mins;
    st.sessions = (st.sessions || 0) + 1;
    addActivity('⏱️', `یک جلسه تمرکز ${faNum(mins)} دقیقه‌ای کامل شد`);
    toast(`جلسه تمرکز ${faNum(mins)} دقیقه‌ای کامل شد 🎉`);
  } else {
    toast('استراحت تمام شد 🌿 برگرد سر کار!');
  }
  beep();
  pomo.remaining = pomo.totalSec;
  save(); renderPomo(); renderKPIs(); renderActivity(); renderChartMeta(); drawMainChart(1);
}
$('#pomoStartBtn').addEventListener('click', () => {
  if (pomo.timerId) {
    pomo.remaining = Math.max(0, (pomo.endAt - Date.now()) / 1000);
    stopPomo(); renderPomo();
    return;
  }
  if (pomo.remaining <= 0) pomo.remaining = pomo.totalSec;
  pomo.endAt = Date.now() + pomo.remaining * 1000;
  pomo.timerId = setInterval(() => {
    pomo.remaining = Math.max(0, (pomo.endAt - Date.now()) / 1000);
    renderPomo();
    document.title = `(${fmtClock(Math.ceil(pomo.remaining))}) ⏱️ تایمر تمرکز`;
    if (pomo.remaining <= 0) finishPomo();
  }, 250);
  renderPomo();
});
$('#pomoResetBtn').addEventListener('click', () => {
  stopPomo();
  pomo.remaining = pomo.totalSec;
  renderPomo();
});
$$('.preset').forEach((b) => b.addEventListener('click', () => {
  $$('.preset').forEach((x) => x.classList.remove('active'));
  b.classList.add('active');
  stopPomo();
  pomo.totalSec = Number(b.dataset.min) * 60;
  pomo.remaining = pomo.totalSec;
  renderPomo();
}));

/* ---------- یادداشت ---------- */
let notesTimer = null;
$('#notesArea').addEventListener('input', (e) => {
  state.notes = e.target.value;
  clearTimeout(notesTimer);
  notesTimer = setTimeout(() => {
    save();
    const flag = $('#notesSaved');
    flag.classList.add('show');
    setTimeout(() => flag.classList.remove('show'), 1600);
  }, 450);
});

/* ---------- نام کاربر ---------- */
let nameTimer = null;
$('#userNameInput').addEventListener('input', (e) => {
  clearTimeout(nameTimer);
  nameTimer = setTimeout(() => { state.name = e.target.value.trim(); save(); }, 400);
});

/* ---------- خروجی / ورودی / شروع تازه ---------- */
function exportData() {
  const payload = { app: 'daily-planner', version: 1, exportedAt: new Date().toISOString(), state };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `daily-backup-${todayISO()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  toast('بکاپ دانلود شد ⬇️');
}
$('#exportBtn').addEventListener('click', exportData);
$('#exportBtnTop').addEventListener('click', exportData);
$('#importBtn').addEventListener('click', () => $('#importFile').click());
$('#importFile').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      const raw = parsed && parsed.state ? parsed.state : parsed;
      if (!raw || !Array.isArray(raw.tasks)) throw new Error('invalid');
      state = sanitize(raw);
      ensureDay(todayISO());
      save(); renderAll();
      $('#notesArea').value = state.notes || '';
      $('#userNameInput').value = state.name || '';
      toast('بکاپ با موفقیت وارد شد ✅');
    } catch (err) {
      toast('فایل بکاپ معتبر نیست ❌');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});
$('#resetBtn').addEventListener('click', () => {
  if (!confirm('همه داده‌های فعلی پاک شود و داده نمونه برگردد؟ (اگر بکاپ نگرفته‌ای، اول خروجی بگیر)')) return;
  state = seedState();
  save();
  stopPomo();
  pomo.totalSec = 25 * 60; pomo.remaining = 25 * 60;
  $$('.preset').forEach((x) => x.classList.toggle('active', x.dataset.min === '25'));
  renderAll();
  $('#notesArea').value = state.notes || '';
  $('#userNameInput').value = state.name || '';
  toast('شروع تازه انجام شد ↺');
});

/* ---------- تب‌های نمودار و ناوبری ---------- */
$$('.tab').forEach((tab) => tab.addEventListener('click', () => {
  $$('.tab').forEach((t) => t.classList.remove('active'));
  tab.classList.add('active');
  chartMode = tab.dataset.mode;
  renderChartMeta();
  animateChart();
}));
$$('.nav-item').forEach((n) => n.addEventListener('click', () => {
  $$('.nav-item').forEach((x) => x.classList.remove('active'));
  n.classList.add('active');
}));

/* ---------- رندر کلی ---------- */
function refreshDynamic() {
  renderKPIs();
  renderTasks();
  drawDonut();
  renderActivity();
  renderChartMeta();
  drawMainChart(1);
  renderPomo();
}
function renderAll() {
  renderHeader();
  $('#userNameInput').value = state.name || '';
  $('#notesArea').value = state.notes || '';
  renderKPIs();
  renderChartMeta();
  animateChart();
  drawDonut();
  renderTasks();
  renderSchedule();
  renderHabits();
  renderActivity();
  renderPomo();
}

let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { drawMainChart(1); drawDonut(); }, 150);
});
setInterval(renderHeader, 30000);

/* اجرا */
save();
requestAnimationFrame(renderAll);
