/* ===== برنامه‌ریز روزانه — Store: state، seed، تکرار، زبان طبیعی، ICS ===== */
(function () {
  'use strict';

  /* ---------- ابزارهای تاریخ/عدد فارسی ---------- */
  const LOC = 'fa-IR';
  const nf = new Intl.NumberFormat(LOC);
  const rtf = new Intl.RelativeTimeFormat(LOC, { numeric: 'auto' });
  const pad = n => String(n).padStart(2, '0');
  const uid = p => p + Math.random().toString(36).slice(2, 9);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function fn(n) { return nf.format(Math.round(+n || 0)); }
  function faDigits(s) { return String(s).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]); }
  function fmtTime(t) { return t ? faDigits(t) : ''; }
  function isoDay(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function todayISO() { return isoDay(new Date()); }
  function parseISO(iso) { const [y, m, d] = String(iso).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0); }
  function addDaysISO(iso, n) { const d = parseISO(iso); d.setDate(d.getDate() + n); return isoDay(d); }
  function dayDiff(aISO, bISO) { return Math.round((parseISO(aISO) - parseISO(bISO)) / 864e5); }
  function faDateFull(d) { try { return new Intl.DateTimeFormat(LOC, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d instanceof Date ? d : parseISO(d)); } catch (e) { return ''; } }
  function faDateShort(iso) { try { return new Intl.DateTimeFormat(LOC, { day: 'numeric', month: 'short' }).format(parseISO(iso)); } catch (e) { return iso; } }
  function jalaliParts(date) {
    const o = {};
    new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(date).forEach(x => { o[x.type] = x.value; });
    return { jy: +fa2en(o.year), jm: +fa2en(o.month), jd: +fa2en(o.day) };
  }
  function gregorianFromJalali(jy, jm, jd) {
    const base = new Date(jy + 621, jm - 1, 1, 12);
    for (let off = -420; off <= 420; off++) {
      const c = new Date(base.getFullYear(), base.getMonth(), base.getDate() + off, 12);
      const p = jalaliParts(c);
      if (p.jy === jy && p.jm === jm && p.jd === jd) return c;
    }
    return base;
  }
  function jalaliMonthGrid(jy, jm) {
    const first = gregorianFromJalali(jy, jm, 1);
    const offset = (first.getDay() + 1) % 7; // شنبه=شروع هفته
    const start = new Date(first); start.setDate(first.getDate() - offset);
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12);
      const p = jalaliParts(d);
      cells.push({ iso: isoDay(d), jd: p.jd, inMonth: p.jm === jm && p.jy === jy });
    }
    return cells;
  }
  function faMonthNameOf(date) { try { return new Intl.DateTimeFormat(LOC, { month: 'long', year: 'numeric' }).format(date); } catch (e) { return ''; } }
  function relFromISO(iso) {
    const diff = dayDiff(iso, todayISO());
    if (diff === 0) return 'امروز';
    if (diff === -1) return 'دیروز';
    if (diff === 1) return 'فردا';
    return rtf.format(diff, 'day');
  }
  const WEEKDAY_NAMES_FA = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه']; // بر اساس getDay
  const weekdayFa = date => WEEKDAY_NAMES_FA[(date instanceof Date ? date : parseISO(date)).getDay()];

  /* ---------- اولویت‌ها ---------- */
  const PRIOS = {
    1: { label: 'فوری و مهم', cls: 'p1', weight: 4 },
    2: { label: 'مهم، غیرفوری', cls: 'p2', weight: 3 },
    3: { label: 'فوری، غیرمهم', cls: 'p3', weight: 2 },
    4: { label: 'عادی', cls: 'p4', weight: 1 },
  };

  /* ---------- Seed ---------- */
  function seedState() {
    const t0 = todayISO();
    const D = n => addDaysISO(t0, n);
    const projects = [
      { id: 'pr-work', title: 'کار', color: '#3b82f6', desc: 'پروژه‌ها و وظایف شغلی', createdAt: Date.now() - 864e5 * 20 },
      { id: 'pr-life', title: 'شخصی و خانواده', color: '#34d399', desc: 'زندگی شخصی و خانه', createdAt: Date.now() - 864e5 * 18 },
      { id: 'pr-learn', title: 'یادگیری و توسعه فردی', color: '#a78bfa', desc: 'مطالعه، دوره و مهارت', createdAt: Date.now() - 864e5 * 9 },
    ];
    const goals = [
      { id: 'g1', title: '۲۰ کار تکمیل‌شده در هفته', period: 'weekly', target: 20, unit: 'کار', createdAt: Date.now() - 864e5 * 6 },
      { id: 'g2', title: 'مطالعه روزانه', period: 'daily', target: 1, unit: 'جلسه', createdAt: Date.now() - 864e5 * 3 },
    ];
    const T = (o) => Object.assign({
      id: uid('t'), notes: '', projectId: '', tags: [], priority: 4, date: '', start: '', end: '',
      estimateMin: 0, reminderMin: -1, rec: { type: 'none', every: 1, weekdays: [] },
      status: 'todo', archived: false, subtasks: [], dependsOn: null, attachments: [],
      assignee: '', goalId: null, comments: [], history: [], order: 0, spentMin: 0,
      createdAt: Date.now() - 3600e3, updatedAt: Date.now() - 3600e3, doneAt: null,
    }, o);
    const tasks = [
      T({ title: 'جلسه تیمی هفتگی', projectId: 'pr-work', priority: 2, date: D(0), start: '09:00', end: '10:00', estimateMin: 60, reminderMin: 15, tags: ['جلسه'], subtasks: [{ id: uid('s'), title: 'آماده‌کردن گزارش پیشرفت', done: false }, { id: uid('s'), title: 'مرور وظایف هفته گذشته', done: true }], history: [{ ts: Date.now() - 7200e3, text: 'کار ساخته شد' }] }),
      T({ title: 'تماس با مشتری اصلی', projectId: 'pr-work', priority: 1, date: D(0), start: '11:30', end: '12:00', estimateMin: 30, reminderMin: 15, tags: ['مشتری'] }),
      T({ title: 'تکمیل گزارش ماهانه', projectId: 'pr-work', priority: 2, date: D(0), estimateMin: 120, goalId: 'g1', notes: 'داده‌های این ماه را از داشبورد بگیر و خلاصه بنویس', subtasks: [{ id: uid('s'), title: 'جمع‌آوری داده‌ها', done: true }, { id: uid('s'), title: 'نوشتن خلاصه یک‌صفحه‌ای', done: false }, { id: uid('s'), title: 'ارسال برای مدیر', done: false }] }),
      T({ title: 'پرداخت قبوض و شارژ ساختمان', projectId: 'pr-life', priority: 3, date: D(0), estimateMin: 20 }),
      T({ title: 'پاسخ به ایمیل‌های مهم', projectId: 'pr-work', priority: 2, date: D(0), status: 'done', doneAt: Date.now() - 7200e3 }),
      T({ title: 'مرور مقاله تخصصی', projectId: 'pr-learn', priority: 4, date: '', tags: ['یادگیری'], notes: 'مقاله‌ای که در هفته‌نامه ذخیره کردم' }),
      T({ title: 'جلسه با طراح محصول', projectId: 'pr-work', priority: 2, date: D(1), start: '10:00', end: '11:00', estimateMin: 60, reminderMin: 30 }),
      T({ title: 'خرید هفتگی خانه', projectId: 'pr-life', priority: 4, date: D(1), estimateMin: 45 }),
      T({ title: 'ارسال صورتحساب مشتری', projectId: 'pr-work', priority: 1, date: D(-1), estimateMin: 25, reminderMin: 60 }),
      T({ title: 'تمرین ارائه فصل', projectId: 'pr-learn', priority: 2, date: D(2), estimateMin: 90, goalId: 'g1' }),
      T({ title: 'بررسی ایمیل‌ها و برنامه‌ریزی روز', priority: 3, date: D(0), estimateMin: 20, rec: { type: 'daily', every: 1, weekdays: [] } }),
      T({ title: 'مرور هفتگی و برنامه‌ریزی هفته آینده', priority: 2, date: nextSaturdayISO(), estimateMin: 45, rec: { type: 'weekly', every: 1, weekdays: [6] } }),
    ];
    tasks.forEach((t, i) => { t.order = i; });
    const habits = [
      { id: 'h1', name: 'ورزش صبحگاهی', targetPerWeek: 5, color: '#fb923c', createdAt: Date.now() - 864e5 * 30 },
      { id: 'h2', name: 'مطالعه ۲۰ دقیقه', targetPerWeek: 7, color: '#3b82f6', createdAt: Date.now() - 864e5 * 21 },
      { id: 'h3', name: 'مدیتیشن ۱۰ دقیقه', targetPerWeek: 7, color: '#34d399', createdAt: Date.now() - 864e5 * 12 },
    ];
    const habitLog = { h1: {}, h2: {}, h3: {} };
    // چند روز گذشته نمونه
    [-1, -2, -3, -5, -6].forEach(n => { habitLog.h1[D(n)] = true; });
    [-1, -2, -3, -4, -5, -6, -7].forEach(n => { habitLog.h2[D(n)] = true; });
    [-2, -4, -6].forEach(n => { habitLog.h3[D(n)] = true; });
    const routines = [
      { id: 'r1', name: 'روتین صبح', when: 'morning', items: ['بیدار شدن و مرتب‌کردن تخت', 'یک لیوان آب و کشش ۱۰ دقیقه‌ای', 'مرور برنامه امروز', 'صبحانه سبک'] },
      { id: 'r2', name: 'روتین شب', when: 'evening', items: ['مرور کارهای امروز و نوشتن ژورنال', 'آماده‌کردن برنامه فردا', 'خاموش‌کردن اعلان‌ها', 'حداقل ۷ ساعت خواب'] },
    ];
    const focusSessions = [
      { id: uid('f'), taskId: tasks[2].id, minutes: 25, ts: Date.now() - 864e5, type: 'pomo', distractions: [] },
      { id: uid('f'), taskId: tasks[0].id, minutes: 25, ts: Date.now() - 864e5 - 3600e3, type: 'pomo', distractions: ['پیام تلگرام'] },
      { id: uid('f'), taskId: tasks[1].id, minutes: 25, ts: Date.now() - 5 * 3600e3, type: 'pomo', distractions: [] },
    ];
    tasks[2].spentMin = 25; tasks[0].spentMin = 25;
    const journal = {};
    journal[D(-1)] = { wins: 'گزارش ماهانه تقریباً تمام شد و جلسه با مشتری خوب پیش رفت.', blockers: 'حواس‌پرتی بعدازظهر بخاطر تماس‌های پی‌درپی.', notes: 'فردا صبح اول کارهای فوری را تمام کنم.', mood: 'خوب', ts: Date.now() - 864e5 * 0.8 };
    return {
      v: 1,
      settings: {
        theme: 'system', fontSize: 'm', accent: 'blue', defaultView: 'today', user: '',
        workStart: '08:00', workEnd: '18:00', tz: 'Asia/Tehran', pinHash: null,
        webhookUrl: '', onboarded: false, morningSummary: true, notifications: false, dayTemplate: 'r1',
      },
      projects, tasks, goals, habits, habitLog, routines,
      routineDays: {}, journal, focusSessions,
      doneMap: {}, notified: {}, activity: [
        { id: uid('a'), ts: Date.now() - 864e5, type: 'journal', text: 'مرور پایان روز دیروز ثبت شد' },
      ],
      backups: [],
    };
  }
  function nextSaturdayISO() {
    const d = new Date(); d.setHours(12, 0, 0, 0);
    let off = (6 - d.getDay() + 7) % 7;
    if (off === 0) off = 7;
    d.setDate(d.getDate() + off);
    return isoDay(d);
  }

  /* ---------- تکرار و رخدادها ---------- */
  function startOfWeekSat(iso) {
    const d = parseISO(iso);
    const off = (d.getDay() + 1) % 7;
    d.setDate(d.getDate() - off);
    return isoDay(d);
  }
  function occursOn(t, iso) {
    if (!t || !iso) return false;
    const rec = t.rec || { type: 'none' };
    if (rec.type === 'none') return t.date === iso;
    const anchor = t.date || todayISO();
    if (iso < anchor) return false;
    const diff = dayDiff(iso, anchor);
    if (rec.type === 'daily') return diff % (rec.every || 1) === 0;
    if (rec.type === 'weekly') {
      const wd = parseISO(iso).getDay();
      if (!(rec.weekdays || []).includes(wd)) return false;
      const weeks = Math.round((parseISO(startOfWeekSat(iso)) - parseISO(startOfWeekSat(anchor))) / (7 * 864e5));
      return weeks % (rec.every || 1) === 0;
    }
    if (rec.type === 'custom') return (rec.weekdays || []).includes(parseISO(iso).getDay());
    if (rec.type === 'monthly') {
      const a = parseISO(anchor), d = parseISO(iso);
      const dim = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      const months = (d.getFullYear() - a.getFullYear()) * 12 + (d.getMonth() - a.getMonth());
      return d.getDate() === Math.min(a.getDate(), dim) && months >= 0 && months % (rec.every || 1) === 0;
    }
    return t.date === iso;
  }
  function isRecurring(t) { return t && t.rec && t.rec.type !== 'none'; }
  function isDoneOn(t, iso) {
    if (!t) return false;
    if (isRecurring(t)) return !!S.doneMap[t.id + '@' + iso];
    return t.status === 'done';
  }
  function isCancelled(t) { return t && t.status === 'cancelled'; }
  function setDone(t, iso, val) {
    if (isRecurring(t)) {
      const k = t.id + '@' + iso;
      if (val) S.doneMap[k] = Date.now(); else delete S.doneMap[k];
    } else {
      t.status = val ? 'done' : 'todo';
      t.doneAt = val ? Date.now() : null;
    }
    t.updatedAt = Date.now();
  }
  function occurrencesInRange(t, fromISO, toISO) {
    const out = [];
    let cur = fromISO, guard = 0;
    while (cur <= toISO && guard++ < 400) {
      if (occursOn(t, cur)) out.push(cur);
      cur = addDaysISO(cur, 1);
    }
    return out;
  }
  function taskScore(t, iso) {
    let s = (PRIOS[t.priority] || PRIOS[4]).weight * 10;
    if (iso) {
      const diff = dayDiff(iso, todayISO());
      if (diff < 0) s += 40 + Math.min(30, -diff * 3);
      else if (diff === 0) s += 18;
      else if (diff === 1) s += 8;
    }
    const sub = (t.subtasks || []);
    if (sub.length) s += (sub.filter(x => x.done).length / sub.length) * 4;
    return s;
  }

  /* ---------- پارسر زبان طبیعی فارسی ---------- */
  function fa2en(s) { return String(s).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)); }
  function parseQuickAdd(text, projects) {
    let rest = ' ' + fa2en(text || '') + ' ';
    const out = { title: '', date: '', start: '', end: '', estimateMin: 0, priority: 4, tags: [], projectId: '', recurrence: { type: 'none', every: 1, weekdays: [] } };
    const today = new Date(); today.setHours(12, 0, 0, 0);
    const setDate = off => { const d = new Date(today); d.setDate(d.getDate() + off); out.date = isoDay(d); };
    rest = rest.replace(/#([^\s#]+)/g, (m, tg) => { out.tags.push(tg); return ' '; });
    rest = rest.replace(/@([^\s@]+)/g, (m, w) => {
      const p = (projects || []).find(p => p.title.includes(w) || w.includes(p.title));
      if (p) { out.projectId = p.id; return ' '; }
      return m;
    });
    // اولویت — ترتیب مهم است (کم‌اهمیت قبل از مهم)
    if (/کم[‌ ]?اهمیت|غیر[‌ ]?مهم|اهمیت[‌ ]?کم/.test(rest)) { out.priority = 4; rest = rest.replace(/کم[‌ ]?اهمیت|غیر[‌ ]?مهم|اهمیت[‌ ]?کم/g, ' '); }
    else if (/فوری و مهم|خیلی فوری|فوری‌مهم/.test(rest)) { out.priority = 1; rest = rest.replace(/فوری و مهم|خیلی فوری|فوری‌مهم/g, ' '); }
    else if (/مهم/.test(rest)) { out.priority = 2; rest = rest.replace(/مهم/g, ' '); }
    if (out.priority !== 1 && /فوری/.test(rest)) { out.priority = 3; rest = rest.replace(/فوری/g, ' '); }
    else if (out.priority === 4) rest = rest.replace(/فوری/g, ' ');
    // تکرارهای متنی
    let m;
    if (m = rest.match(/هر\s+روز/)) { out.recurrence = { type: 'daily', every: 1, weekdays: [] }; rest = rest.replace(m[0], ' '); }
    else if (m = rest.match(/هر\s+هفته/)) { out.recurrence = { type: 'weekly', every: 1, weekdays: [today.getDay()] }; rest = rest.replace(m[0], ' '); }
    else if (m = rest.match(/هر\s+ماه/)) { out.recurrence = { type: 'monthly', every: 1, weekdays: [] }; rest = rest.replace(m[0], ' '); }
    // روزهای هفته
    const WD = [['شنبه', 6], ['یکشنبه', 0], ['دوشنبه', 1], ['سه‌شنبه', 2], ['سه شنبه', 2], ['چهارشنبه', 3], ['پنجشنبه', 4], ['پنج شنبه', 4], ['جمعه', 5]];
    for (const [name, wd] of WD) {
      const mm = rest.match(new RegExp('هر\\s*' + name + '|' + name + '(\\s+آینده)?'));
      if (mm) {
        if (mm[0].indexOf('هر') === 0) { out.recurrence = { type: 'weekly', every: 1, weekdays: [wd] }; }
        else { let off = (wd - today.getDay() + 7) % 7; if (mm[0].indexOf('آینده') > -1) off += 7; setDate(off); }
        rest = rest.replace(mm[0], ' ');
        break;
      }
    }
    if (/پس[‌ ]فردا/.test(rest)) { setDate(2); rest = rest.replace(/پس[‌ ]فردا/g, ' '); }
    else if (/فردا/.test(rest)) { setDate(1); rest = rest.replace(/فردا/g, ' '); }
    else if (/امروز/.test(rest)) { setDate(0); rest = rest.replace(/امروز/g, ' '); }
    // ساعت
    const to24 = (h, mer) => { h = +h; if ((mer === 'شب' || mer === 'عصر') && h < 12) h += 12; if (mer === 'صبح' && h === 12) h = 0; return h; };
    const range = rest.match(/ساعت\s*(\d{1,2})(?::(\d{2}))?\s*(صبح|ظهر|عصر|شب)?\s*تا\s*(\d{1,2})(?::(\d{2}))?\s*(صبح|ظهر|عصر|شب)?/);
    if (range) {
      out.start = pad(to24(range[1], range[3] || range[6])) + ':' + (range[2] || '00');
      out.end = pad(to24(range[4], range[6] || range[3])) + ':' + (range[5] || '00');
      rest = rest.replace(range[0], ' ');
    } else if (m = rest.match(/ساعت\s*(\d{1,2})(?::(\d{2}))?\s*(صبح|ظهر|عصر|شب)?/)) {
      out.start = pad(to24(m[1], m[3])) + ':' + (m[2] || '00');
      rest = rest.replace(m[0], ' ');
    }
    // مدت
    if (m = rest.match(/(\d+(?:\.\d+)?)\s*ساعت(?!ی)/)) { out.estimateMin = Math.round(parseFloat(m[1]) * 60); rest = rest.replace(m[0], ' '); }
    else if (m = rest.match(/(\d+)\s*دقیقه/)) { out.estimateMin = parseInt(m[1], 10); rest = rest.replace(m[0], ' '); }
    if (out.start && out.estimateMin && !out.end) {
      const [h, mi] = out.start.split(':').map(Number);
      const tot = h * 60 + mi + out.estimateMin;
      out.end = pad(Math.floor(tot / 60) % 24) + ':' + pad(tot % 60);
    }
    out.title = rest.replace(/\s+/g, ' ').trim().replace(/^[‌،؛:+\-–—\s]+/, '').replace(/[‌،؛:+\-–—\s]+$/, '').trim();
    if (!out.date) out.date = todayISO();
    return out;
  }

  /* ---------- ICS ---------- */
  function icsEscape(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }
  function toICS() {
    const from = todayISO(), to = addDaysISO(from, 60);
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nimbra Planner//FA//1.0'];
    S.tasks.filter(t => !t.archived && t.status !== 'cancelled').forEach(t => {
      occurrencesInRange(t, from, to).forEach(iso => {
        if (isDoneOn(t, iso)) return;
        const d = iso.replace(/-/g, '');
        let dtStart, dtEnd;
        if (t.start) {
          dtStart = d + 'T' + t.start.replace(':', '') + '00';
          dtEnd = t.end ? d + 'T' + t.end.replace(':', '') + '00' : d + 'T' + pad(+t.start.slice(0, 2) + 1) + t.start.slice(3) + '00';
        } else { dtStart = d; dtEnd = addDaysISO(iso, 1).replace(/-/g, ''); }
        lines.push('BEGIN:VEVENT', 'UID:' + t.id + '@nimbra', 'DTSTART' + (t.start ? '' : ';VALUE=DATE') + ':' + dtStart, 'DTEND' + (t.start ? '' : ';VALUE=DATE') + ':' + dtEnd, 'SUMMARY:' + icsEscape(t.title), 'DESCRIPTION:' + icsEscape(t.notes || ''), 'END:VEVENT');
      });
    });
    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
  }
  function parseICS(text) {
    const out = [];
    const blocks = String(text).split(/BEGIN:VEVENT/i).slice(1);
    blocks.forEach(b => {
      const get = k => { const m = b.match(new RegExp(k + '(?:;[^:\\r\\n]*)?:([^\\r\\n]+)', 'i')); return m ? m[1].trim() : ''; };
      const summary = get('SUMMARY').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\n/g, ' ');
      const dt = get('DTSTART');
      if (!summary || !dt) return;
      const dm = dt.match(/(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
      if (!dm) return;
      const iso = dm[1] + '-' + dm[2] + '-' + dm[3];
      out.push({ title: summary, date: iso, start: dm[4] ? dm[4] + ':' + dm[5] : '', end: '' });
    });
    return out;
  }

  /* ---------- persistence ---------- */
  const KEY = 'nimbra.planner.v1';
  let S = null;
  let storageOK = true;
  let lastBackupAt = 0;
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(S));
      const now = Date.now();
      if (now - lastBackupAt > 5 * 60 * 1000) {
        lastBackupAt = now;
        S.backups = S.backups || [];
        S.backups.unshift({ ts: now, data: JSON.stringify({ ...S, backups: [] }) });
        if (S.backups.length > 5) S.backups.length = 5;
        try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
      }
    } catch (e) { storageOK = false; }
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && p.v === 1 && Array.isArray(p.tasks)) { S = p; S.backups = S.backups || []; return; }
      }
    } catch (e) { storageOK = false; }
    S = seedState();
    save();
  }
  function resetAll() {
    try { localStorage.removeItem(KEY); } catch (e) {}
    S = seedState();
    save();
  }
  function logActivity(type, text) {
    S.activity.unshift({ id: uid('a'), ts: Date.now(), type, text });
    if (S.activity.length > 300) S.activity.length = 300;
  }
  function pushHistory(t, text) {
    t.history = t.history || [];
    t.history.unshift({ ts: Date.now(), text });
    if (t.history.length > 60) t.history.length = 60;
  }

  load();

  window.Store = {
    get state() { return S; },
    save, resetAll, logActivity, pushHistory,
    fn, faDigits, fmtTime, pad, uid, clamp,
    isoDay, todayISO, parseISO, addDaysISO, dayDiff,
    faDateFull, faDateShort, faMonthNameOf, jalaliParts, jalaliMonthGrid, gregorianFromJalali,
    relFromISO, weekdayFa, WEEKDAY_NAMES_FA, startOfWeekSat,
    PRIOS, occursOn, isRecurring, isDoneOn, isCancelled, setDone, occurrencesInRange, taskScore,
    parseQuickAdd, toICS, parseICS,
    get storageOK() { return storageOK; },
  };
})();
