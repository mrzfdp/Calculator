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
  function todayISO() {
    try {
      const tz = (typeof S !== 'undefined' && S && S.settings && S.settings.tz) || '';
      if (tz) {
        const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
        const g = t => (parts.find(x => x.type === t) || {}).value;
        if (g('year')) return g('year') + '-' + g('month') + '-' + g('day');
      }
    } catch (e) {}
    return isoDay(new Date());
  }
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
  const weekdayFaShort = date => ({ 0: 'ی', 1: 'د', 2: 'س', 3: 'چ', 4: 'پ', 5: 'ج', 6: 'ش' })[(date instanceof Date ? date : parseISO(date)).getDay()];

  /* ---------- اولویت‌ها ---------- */
  const PRIOS = {
    1: { label: 'فوری و مهم', cls: 'p1', weight: 4 },
    2: { label: 'مهم، غیرفوری', cls: 'p2', weight: 3 },
    3: { label: 'فوری، غیرمهم', cls: 'p3', weight: 2 },
    4: { label: 'عادی', cls: 'p4', weight: 1 },
  };

  /* ---------- Seed ---------- */
  function seedState() {
    // شروع کاملاً خالی — هیچ داده نمونه‌ای از پیش وارد نمی‌شود؛ کاربر خودش همه‌چیز را می‌سازد
    return {
      v: 1,
      settings: {
        theme: 'system', fontSize: 'm', accent: 'blue', defaultView: 'today', user: '',
        workStart: '08:00', workEnd: '18:00', tz: 'Asia/Tehran', pinHash: null,
        wakeTime: '07:00', sleepTime: '23:30', calGoal: 2000, gender: '', genderSet: false, sb: { url: '', key: '', on: false },
        onboarded: false, morningSummary: true, notifications: false, dayTemplate: '', hiddenTips: [],
        age: null, heightCm: null, weightKg: null, targetWeightKg: null, activity: 'moderate', burnGoalKcal: 300, stDailyMin: 0,
      },
      projects: [], tasks: [], goals: [], habits: [], habitLog: {}, routines: [],
      routineDays: {}, journal: {}, focusSessions: [],
      doneMap: {}, notified: {}, activity: [], backups: [], snoozedAlerts: {},
      meals: [], workouts: [], calls: [], emails: [], transactions: [], books: [], customFoods: [], suppLog: {}, water: {}, steps: {}, sleepLog: {}, weightLog: [], fruitStickers: {}, subjects: [], studySessions: [], studyExams: [],
    };
  }
  function nextSaturdayISO() {
    const d = parseISO(todayISO());
    let off = (6 - d.getDay() + 7) % 7;
    if (off === 0) off = 7;
    return addDaysISO(todayISO(), off);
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
    let rest = ' ' + fa2en(text || '').replace(/‌/g, ' ').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ه') + ' ';
    const out = { title: '', date: '', start: '', end: '', estimateMin: 0, priority: 4, tags: [], projectId: '', recurrence: { type: 'none', every: 1, weekdays: [] } };
    const today = parseISO(todayISO());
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
    else if (m = rest.match(/ماهانه|ماهی\s+(یک|دو|سه|چهار|پنج|\d+)\s*بار?/)) { out.recurrence = { type: 'monthly', every: 1, weekdays: [] }; rest = rest.replace(m[0], ' '); }
    // روزهای هفته
    const WD = [['چهارشنبه', 3], ['پنجشنبه', 4], ['سه‌شنبه', 2], ['سه شنبه', 2], ['یکشنبه', 0], ['دوشنبه', 1], ['شنبه', 6], ['جمعه', 5]];
    for (const [name, wd] of WD) {
      const mm = rest.match(new RegExp('(^|\\s)(هر\\s+)?' + name + '(\\s*ها)?(\\s+آینده)?(\\s|$)'));
      if (mm) {
        if (mm[2] || mm[3]) { out.recurrence = { type: 'weekly', every: 1, weekdays: [wd] }; }
        else { let off = (wd - today.getDay() + 7) % 7; if (mm[4]) off += 7; setDate(off); }
        rest = rest.replace(mm[0], ' ');
        break;
      }
    }
    if (/پس[‌ ]فردا/.test(rest)) { setDate(2); rest = rest.replace(/پس[‌ ]فردا/g, ' '); }
    else if (/فردا/.test(rest)) { setDate(1); rest = rest.replace(/فردا/g, ' '); }
    else if (/دیروز/.test(rest)) { setDate(-1); rest = rest.replace(/دیروز/g, ' '); }
    else if (/امشب/.test(rest)) { setDate(0); rest = rest.replace(/امشب/g, ' '); }
    else if (/امروز/.test(rest)) { setDate(0); rest = rest.replace(/امروز/g, ' '); }
    // ساعت
    const to24 = (h, mer) => { h = +h; if ((mer === 'شب' || mer === 'عصر') && h < 12) h += 12; if (mer === 'صبح' && h === 12) h = 0; return (h >= 0 && h <= 23) ? h : -1; };
    const validHM = (h, mi) => h >= 0 && h <= 23 && mi >= 0 && mi <= 59;
    const range = rest.match(/ساعت\s*(\d{1,2})(?::(\d{2}))?\s*(صبح|ظهر|عصر|شب)?\s*تا\s*(\d{1,2})(?::(\d{2}))?\s*(صبح|ظهر|عصر|شب)?/);
    if (range) {
      const _h1 = to24(range[1], range[3] || range[6]), _m1 = +(range[2] || 0), _h2 = to24(range[4], range[6] || range[3]), _m2 = +(range[5] || 0);
      if (validHM(_h1, _m1)) out.start = pad(_h1) + ':' + pad(_m1);
      if (validHM(_h2, _m2)) out.end = pad(_h2) + ':' + pad(_m2);
      rest = rest.replace(range[0], ' ');
    } else if (m = rest.match(/ساعت\s*(\d{1,2})(?::(\d{2}))?\s*(صبح|ظهر|عصر|شب)?/)) {
      const _h = to24(m[1], m[3]), _mi = +(m[2] || 0);
      if (validHM(_h, _mi)) out.start = pad(_h) + ':' + pad(_mi);
      rest = rest.replace(m[0], ' ');
    }
    // مدت
    const mhDur = rest.match(/(\d+(?:\.\d+)?)\s*ساعت(?!ی)/); const mmDur = rest.match(/(\d+)\s*دقیقه/);
    if (mhDur || mmDur) {
      out.estimateMin = Math.round((mhDur ? parseFloat(mhDur[1]) * 60 : 0) + (mmDur ? parseInt(mmDur[1], 10) : 0));
      if (mhDur) rest = rest.replace(mhDur[0], ' ');
      if (mmDur) rest = rest.replace(mmDur[0], ' ');
    }
    if (out.start && out.estimateMin && !out.end) {
      const [h, mi] = out.start.split(':').map(Number);
      const tot = h * 60 + mi + out.estimateMin;
      out.end = pad(Math.floor(tot / 60) % 24) + ':' + pad(tot % 60);
    }
    out.title = rest.replace(/\s+/g, ' ').trim().replace(/^[‌،؛:+\-–—\s]+/, '').replace(/[‌،؛:+\-–—\s]+$/, '').replace(/\s+و\s*$/, '').replace(/(\s+به\s*مدت\s*)+$/, '').replace(/\s+!+\s*$/, '').trim();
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
  let KEY = 'nimbra.planner.v2';
  let userEmail = '';
  let S = seedState();
  let storageOK = true;
  let restoredBak = false;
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
        try { localStorage.setItem(KEY + '.bak', JSON.stringify(Object.assign({}, S, { backups: [] }))); } catch (e) {}
      }
    } catch (e) { storageOK = false; }
  }
  function refill(obj) {
    Object.keys(S).forEach(k => { delete S[k]; });
    Object.assign(S, obj);
  }
  function normalizeState(p) {
    if (!p || typeof p !== 'object' || p.v !== 1 || !Array.isArray(p.tasks)) return false;
    const seed = seedState();
    ['projects','tasks','goals','habits','routines','focusSessions','activity','backups','meals','workouts','calls','emails','transactions','books','customFoods','subjects','studySessions','studyExams']
      .forEach(k => { if (!Array.isArray(p[k])) p[k] = seed[k]; });
    ['habitLog','routineDays','journal','doneMap','notified','water','suppLog','snoozedAlerts']
      .forEach(k => { if (!p[k] || typeof p[k] !== 'object' || Array.isArray(p[k])) p[k] = seed[k] || {}; });
    p.settings = Object.assign({}, seed.settings, (p.settings && typeof p.settings === 'object' && !Array.isArray(p.settings)) ? p.settings : {});
    refill(p);
    return true;
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw && normalizeState(JSON.parse(raw))) return;
    } catch (e) { storageOK = false; }
    try {
      const bakRaw = localStorage.getItem(KEY + '.bak');
      if (bakRaw && normalizeState(JSON.parse(bakRaw))) { restoredBak = true; save(); return; }
    } catch (e) {}
    refill(seedState());
    save();
  }
  function resetAll() {
    try { localStorage.removeItem(KEY); } catch (e) {}
    refill(seedState());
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


  /* ---------- حساب کاربری (روی همین دستگاه) ---------- */
  const ACC_KEY = 'nimbra.planner.accounts';
  function hashPass(p) {
    let h = 0x811c9dc5; const str = 'nimbra-planner-user:' + p;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(16);
  }
  function userKey(email) { return 'nimbra.planner.v2.u.' + String(email).toLowerCase().replace(/[^a-z0-9@._-]/g, '_'); }
  let memAcc = null;
  function loadAccounts() {
    try { const a = JSON.parse(localStorage.getItem(ACC_KEY) || 'null'); if (a && Array.isArray(a.users)) return a; } catch (e) {}
    return memAcc || { users: [], session: null };
  }
  function saveAccounts(a) { memAcc = a; try { localStorage.setItem(ACC_KEY, JSON.stringify(a)); } catch (e) {} }
  function currentUser() {
    const a = loadAccounts();
    if (!a.session) return null;
    return a.users.find(u => u.email === a.session) || null;
  }
  function useUser(email) {
    userEmail = email ? String(email).toLowerCase() : '';
    KEY = userEmail ? userKey(userEmail) : 'nimbra.planner.v2';
    load();
    return S;
  }
  function signup(name, email, pass, phone, gender) {
    name = String(name || '').trim();
    email = String(email || '').trim().toLowerCase();
    pass = String(pass || '');
    phone = String(phone || '').trim();
    if (name.length < 2) return { error: 'نام را کامل بنویس' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'ایمیل معتبر نیست؛ مثلاً you@gmail.com' };
    if (pass.length < 4) return { error: 'رمز عبور باید حداقل ۴ کاراکتر باشد' };
    const a = loadAccounts();
    if (a.users.some(u => u.email === email)) return { error: 'با این ایمیل قبلاً ثبت‌نام شده؛ از بخش ورود وارد شو' };
    const firstEver = a.users.length === 0;
    a.users.push({ name, email, phone, gender: (gender === 'male' ? 'male' : (gender === 'female' ? 'female' : '')), passHash: hashPass(pass), verified: false, created: Date.now() });
    saveAccounts(a);
    if (firstEver) {
      try {
        const legacy = localStorage.getItem('nimbra.planner.v2');
        const uk = userKey(email);
        if (legacy && !localStorage.getItem(uk)) {
          const p = JSON.parse(legacy);
          if (p && ((p.tasks && p.tasks.length) || (p.projects && p.projects.length) || (p.settings && p.settings.onboarded)))
            localStorage.setItem(uk, legacy);
        }
      } catch (e) {}
    }
    return { ok: true, needVerify: true, user: { name, email, phone, gender: (gender === 'male' ? 'male' : (gender === 'female' ? 'female' : '')) } };
  }
  function login(email, pass) {
    email = String(email || '').trim().toLowerCase();
    pass = String(pass || '');
    const a = loadAccounts();
    const u = a.users.find(x => x.email === email);
    if (!u) return { error: 'حسابی با این ایمیل پیدا نشد؛ اول ثبت‌نام کن' };
    if (u.passHash !== hashPass(pass)) return { error: 'رمز عبور اشتباه است' };
    if (!u.verified) return { error: 'این حساب هنوز تأیید نشده؛ کد تأیید را وارد کن', needVerify: true, user: { name: u.name, email: u.email, phone: u.phone || '' } };
    a.session = email;
    saveAccounts(a);
    useUser(email);
    if (S.settings.user !== u.name) { S.settings.user = u.name; save(); }
    return { ok: true, user: { name: u.name, email: u.email } };
  }

  /* ---------- کد تأیید ایمیل/پیامک ---------- */
  const VFY_KEY = 'nimbra.planner.verify';
  let memPending = null;
  function loadPending() { try { const v = JSON.parse(localStorage.getItem(VFY_KEY) || 'null'); if (v) return v; } catch (e) {} return memPending; }
  function savePending(p) { memPending = p; try { if (p) localStorage.setItem(VFY_KEY, JSON.stringify(p)); else localStorage.removeItem(VFY_KEY); } catch (e) {} }
  function sendCode(email) {
    email = String(email || '').trim().toLowerCase();
    const now = Date.now();
    const prev = loadPending();
    if (prev && prev.email === email && now - prev.lastSent < 60000)
      return { error: 'کد جدید تا ' + fn(Math.ceil((60000 - (now - prev.lastSent)) / 1000)) + ' ثانیه دیگر قابل ارسال است', cooldown: Math.ceil((60000 - (now - prev.lastSent)) / 1000) };
    const code = String(Math.floor(100000 + Math.random() * 900000));
    savePending({ email, code, expires: now + 120000, lastSent: now, tries: 5 });
    return { ok: true, code, expiresIn: 120 };
  }
  function verifyCode(email, code) {
    email = String(email || '').trim().toLowerCase();
    code = String(code || '').trim();
    const a = loadAccounts();
    const u = a.users.find(x => x.email === email);
    if (!u) return { error: 'کاربری با این ایمیل پیدا نشد' };
    const p = loadPending();
    if (!p || p.email !== email) return { error: 'کدی برای این ایمیل صادر نشده؛ کد جدید بگیر' };
    if (Date.now() > p.expires) { savePending(null); return { error: 'کد منقضی شده؛ کد جدید بگیر', expired: true }; }
    if (p.tries <= 0) return { error: 'تعداد تلاش‌ها تمام شد؛ کد جدید بگیر' };
    if (code !== p.code) { p.tries--; savePending(p); return { error: 'کد درست نیست؛ ' + fn(Math.max(0, p.tries)) + ' تلاش باقی مانده' }; }
    u.verified = true;
    savePending(null);
    a.session = email;
    saveAccounts(a);
    useUser(email);
    if (S.settings.user !== u.name) { S.settings.user = u.name; save(); }
    return { ok: true, user: { name: u.name, email: u.email, phone: u.phone || '' } };
  }
  function logout() {
    const a = loadAccounts();
    a.session = null;
    saveAccounts(a);
    userEmail = '';
    KEY = 'nimbra.planner.v2';
    refill(seedState());
  }
  useUser((currentUser() || {}).email || null);

  window.Store = {
    get state() { return S; },
    seedState,
    save, resetAll, logActivity, pushHistory,
    fn, faDigits, fmtTime, pad, uid, clamp,
    isoDay, todayISO, parseISO, addDaysISO, dayDiff,
    faDateFull, faDateShort, faMonthNameOf, jalaliParts, jalaliMonthGrid, gregorianFromJalali,
    relFromISO, weekdayFa, weekdayFaShort, WEEKDAY_NAMES_FA, startOfWeekSat,
    PRIOS, occursOn, isRecurring, isDoneOn, isCancelled, setDone, occurrencesInRange, taskScore,
    parseQuickAdd, toICS, parseICS,
    currentUser, signup, login, logout, useUser, loadAccounts, sendCode, verifyCode, loadPending,
    get storageOK() { return storageOK; },
    get restoredBak() { return restoredBak; },
  };
})();
