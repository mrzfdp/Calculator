/* ===== برنامه‌ریز روزانه — App ===== */
(function () {
  'use strict';
  /* ===== بک‌اند اصلی پروژه: Supabase (Auth + Postgres + Realtime) =====
     فعال‌سازی: در supabase.com یک پروژه رایگان بساز، اسکیمای پوشه
     supabase/migrations را اجرا کن، بعد Project URL و anon key را این‌جا بگذار.
     کاربر نهایی هیچ‌چیز فنی نمی‌بیند؛ سینک و ورود ابری خودکار است.
     اگر خالی بماند برنامه روی حالت محلی کار می‌کند. */
  const SUPABASE_CONFIG = { url: '', anonKey: '' };
  const Store = window.Store;
  const S = Store.state;
  const pad = Store.pad;
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ICON = id => '<svg><use href="#' + id + '"/></svg>';
  const AV_COLORS = ['#2563eb', '#059669', '#d97706', '#7c3aed', '#db2777', '#0891b2', '#65a30d', '#dc2626'];
  const avColor = n => AV_COLORS[[...String(n)].reduce((a, c) => a + c.charCodeAt(0), 0) % AV_COLORS.length];
  const crumbIcons = { today: 'i-grid', calendar: 'i-cal', projects: 'i-folder', habits: 'i-repeat', focus: 'i-zap', goals: 'i-target', review: 'i-book', reports: 'i-chart', finance: 'i-wallet', books: 'i-openbook', study: 'i-cap', archive: 'i-archive', settings: 'i-gear', dayplan: 'i-clock', food: 'i-bowl', workout: 'i-dumbbell', calls: 'i-phone' };

  /* ---------- Toast + Undo ---------- */
  function toast(msg, opts) {
    opts = opts || {};
    const t = document.createElement('div');
    t.className = 'toast' + (opts.type === 'err' ? ' err' : '');
    t.innerHTML = ICON(opts.type === 'err' ? 'x' : 'check').replace('href="#', 'href="#i-') + '<span>' + esc(msg) + '</span>';
    if (opts.undo) {
      const b = document.createElement('button');
      b.className = 'undo-btn'; b.textContent = 'بازگردانی';
      b.addEventListener('click', () => { opts.undo(); dismiss(); });
      t.appendChild(b);
    }
    $('#toasts').appendChild(t);
    let gone = false;
    function dismiss() { if (gone) return; gone = true; t.classList.add('out'); setTimeout(() => t.remove(), 260); }
    setTimeout(dismiss, opts.undo ? 7000 : 3400);
    return dismiss;
  }

  /* ---------- Charts ---------- */
  let chartRafs = [];
  function prep(c) {
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth || 600, h = c.clientHeight || 200;
    c.width = w * dpr; c.height = h * dpr;
    const ctx = c.getContext('2d');
    if (!ctx) return { ctx: null, w, h };
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }
  function drawBars(c, items, color) {
    if (!c || !items.length) return;
    chartRafs.forEach(cancelAnimationFrame); chartRafs = [];
    const { ctx, w, h } = prep(c);
    if (!ctx) return;
    const max = Math.max(...items.map(i => i.value), 1) * 1.12;
    const base = h - 30, top = 16;
    const slot = (w - 20) / items.length;
    const bw = Math.min(34, slot * 0.55);
    const t0 = performance.now();
    (function frame(t) {
      const p = Math.max(0, Math.min(1, (t - t0) / 700));
      const e = 1 - Math.pow(1 - p, 3);
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(127,150,190,.2)'; ctx.beginPath(); ctx.moveTo(8, base); ctx.lineTo(w - 8, base); ctx.stroke();
      items.forEach((it, i) => {
        const cx = 10 + slot * i + slot / 2;
        const bh = (it.value / max) * (base - top) * e;
        ctx.fillStyle = it.color || color || '#34d399';
        ctx.beginPath(); ctx.roundRect(cx - bw / 2, base - bh, bw, Math.max(0, bh), [5, 5, 0, 0]); ctx.fill();
        ctx.fillStyle = 'rgba(142,163,192,.95)'; ctx.font = '10.5px Vazirmatn, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(it.label, cx, h - 9);
        if (it.value > 0) { ctx.fillStyle = 'rgba(234,242,255,.9)'; ctx.font = '700 10.5px Vazirmatn, sans-serif'; ctx.fillText(Store.fn(it.value), cx, base - bh - 5); }
      });
      if (p < 1) chartRafs.push(requestAnimationFrame(frame));
    })(t0);
  }

  /* ---------- Slide Pill ---------- */
  let pillAnim = null;
  const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
  const easeInOutCubic = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  function slidePill(key, instant) {
    const pill = $('#navPill'), nav = $('#mainNav');
    const item = nav.querySelector('.nav-item[data-route="' + key + '"]');
    $$('.nav-item').forEach(a => a.classList.toggle('active', a === item));
    if (!pill || !item || !pill.offsetParent) return;
    const toTop = item.offsetTop, toBot = item.offsetTop + item.offsetHeight;
    const curTop = parseFloat(pill.style.top) || toTop;
    const curH = parseFloat(pill.style.height) || item.offsetHeight;
    const curBot = curTop + curH;
    if (instant) { pill.style.top = toTop + 'px'; pill.style.height = item.offsetHeight + 'px'; return; }
    if (pillAnim) cancelAnimationFrame(pillAnim);
    const down = toTop >= curTop;
    const t0 = performance.now();
    (function frame(t) {
      const el = t - t0;
      const lead = easeOutCubic(Math.max(0, Math.min(1, el / 360)));
      const trail = easeInOutCubic(Math.max(0, Math.min(1, el / 550)));
      let top, bot;
      if (down) { bot = curBot + (toBot - curBot) * lead; top = curTop + (toTop - curTop) * trail; }
      else { top = curTop + (toTop - curTop) * lead; bot = curBot + (toBot - curBot) * trail; }
      pill.style.top = top + 'px'; pill.style.height = Math.max(0, bot - top) + 'px';
      if (el < 560) pillAnim = requestAnimationFrame(frame);
      else { pill.style.top = toTop + 'px'; pill.style.height = item.offsetHeight + 'px'; pillAnim = null; }
    })(t0);
  }

  /* ---------- دامنه کارها ---------- */
  const projById = id => S.projects.find(p => p.id === id);
  const taskById = id => S.tasks.find(t => t.id === id);
  const liveTasks = () => S.tasks.filter(t => !t.archived && t.status !== 'cancelled');
  function instancesOn(iso) {
    return liveTasks().filter(t => Store.occursOn(t, iso))
      .map(t => ({ t, iso, done: Store.isDoneOn(t, iso) }));
  }
  function lastMissed(t) {
    for (let i = 1; i <= 21; i++) {
      const iso = Store.addDaysISO(Store.todayISO(), -i);
      if (Store.occursOn(t, iso) && !Store.isDoneOn(t, iso)) return iso;
    }
    return null;
  }
  function overlaps(a, b) {
    if (!a.start || !b.start) return false;
    const toMin = x => { const [h, m] = x.split(':').map(Number); return h * 60 + m; };
    const as = toMin(a.start), ae = a.end ? toMin(a.end) : as + (a.estimateMin || 30);
    const bs = toMin(b.start), be = b.end ? toMin(b.end) : bs + (b.estimateMin || 30);
    return as < be && bs < ae;
  }
  function markComplete(t, iso, val, silent) {
    Store.setDone(t, iso, val);
    if (val && !silent) {
      Store.pushHistory(t, 'انجام شد (' + Store.faDateShort(iso) + ')');
      Store.logActivity('done', 'کار «' + t.title + '» انجام شد');
      fireWebhook(t, iso);
    }
    Store.save();
  }
  function fireWebhook(t, iso) {
    const url = S.settings.webhookUrl;
    if (!url) return;
    try {
      fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event: 'task.completed', at: new Date().toISOString(), task: { id: t.id, title: t.title, date: iso, priority: t.priority, estimateMin: t.estimateMin } }) }).catch(() => {});
    } catch (e) {}
  }

  /* ---------- ردیف کار (مشترک) ---------- */
  function prioChip(p) { const m = Store.PRIOS[p] || Store.PRIOS[4]; return '<span class="prio-chip ' + m.cls + '">' + m.label + '</span>'; }
  function taskRowHTML(item, opts) {
    opts = opts || {};
    const { t, iso, done } = item;
    const proj = projById(t.projectId);
    const subs = t.subtasks || [];
    const subDone = subs.filter(s => s.done).length;
    const timed = t.start ? '<span class="chip blue">' + ICON('i-clock') + ' ' + Store.fmtTime(t.start) + (t.end ? ' تا ' + Store.fmtTime(t.end) : '') + '</span>' : '';
    const rec = Store.isRecurring(t) ? '<span class="chip">' + ICON('i-repeat') + ' تکرارشونده</span>' : '';
    const est = t.estimateMin ? '<span class="chip">' + Store.fn(t.estimateMin) + ' دقیقه</span>' : '';
    const spent = t.spentMin ? '<span class="chip green">' + Store.fn(t.spentMin) + ' دقیقه تمرکز</span>' : '';
    const subChip = subs.length ? '<span class="chip">' + ICON('i-check') + ' ' + Store.fn(subDone) + '/' + Store.fn(subs.length) + ' زیرکار</span>' : '';
    const dep = t.dependsOn && taskById(t.dependsOn) ? '<span class="chip amber">وابسته به: ' + esc(taskById(t.dependsOn).title) + '</span>' : '';
    const conflict = opts.conflict ? '<span class="conflict-chip">تداخل زمانی</span>' : '';
    const dateChip = opts.showDate && iso ? '<span class="chip">' + Store.faDateShort(iso) + '</span>' : '';
    const tags = (t.tags || []).map(tg => '<span class="tag-chip">#' + esc(tg) + '</span>').join('');
    return '<div class="task-row' + (done ? ' done' : '') + (opts.overdue ? ' overdue' : '') + '" draggable="true" data-task="' + t.id + '" data-iso="' + (iso || '') + '">' +
      '<span class="t-grip" title="بکشید برای مرتب‌سازی">' + ICON('i-grip') + '</span>' +
      '<button class="t-check" data-complete="' + t.id + '" data-iso="' + (iso || '') + '" aria-pressed="' + (done ? 'true' : 'false') + '" aria-label="' + esc(done ? 'بازگردانی «' + t.title + '»' : 'تکمیل «' + t.title + '»') + '">' + ICON('i-check') + '</button>' +
      '<div class="t-main"><div class="t-title">' + esc(t.title) + (opts.overdue ? ' <span class="conflict-chip">عقب‌افتاده</span>' : '') + conflict + '</div>' +
      '<div class="t-meta">' +
      (proj ? '<span class="chip"><span class="proj-dot" style="background:' + proj.color + '"></span>' + esc(proj.title) + '</span>' : '') +
      prioChip(t.priority) + timed + rec + est + spent + subChip + dep + dateChip + tags +
      (t.assignee ? '<span class="chip">← ' + esc(t.assignee) + '</span>' : '') +
      '</div></div>' +
      '<div class="t-actions">' +
      '<button class="t-act" data-up="' + t.id + '" data-iso="' + (iso || '') + '" title="بالا بردن" aria-label="بالا بردن">' + ICON('i-up') + '</button>' +
      '<button class="t-act" data-down="' + t.id + '" data-iso="' + (iso || '') + '" title="پایین بردن" aria-label="پایین بردن">' + ICON('i-down') + '</button>' +
      '<button class="t-act" data-focus="' + t.id + '" title="شروع تمرکز" aria-label="شروع تمرکز">' + ICON('i-zap') + '</button>' +
      '<button class="t-act" data-edit="' + t.id + '" title="ویرایش" aria-label="ویرایش">' + ICON('i-pencil') + '</button>' +
      '</div></div>';
  }
  function bindTaskRows(container) {
    if (!container) return;
    container.querySelectorAll('[data-complete]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      const t = taskById(b.dataset.complete);
      const iso = b.dataset.iso || Store.todayISO();
      const was = Store.isDoneOn(t, iso);
      markComplete(t, iso, !was);
      toast(was ? 'کار به حالت انجام‌نشده برگشت' : 'آفرین! کار انجام شد', { undo: () => { markComplete(t, iso, was, true); rerenderCurrent(); } });
      rerenderCurrent();
    }));
    container.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); openDrawer(b.dataset.edit); }));
    container.querySelectorAll('[data-focus]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); startFocusOnTask(b.dataset.focus); }));
    container.querySelectorAll('[data-up],[data-down]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      moveTaskOrder(b.dataset.up || b.dataset.down, b.dataset.iso, (b.dataset.up ? -1 : 1));
    }));
    container.querySelectorAll('.task-row').forEach(row => {
      row.addEventListener('click', e => {
        if (e.target.closest('button') || e.target.closest('a')) return;
        openDrawer(row.dataset.task);
      });
      row.addEventListener('dragstart', e => {
        row.classList.add('dragging');
        try { e.dataTransfer.setData('text/plain', JSON.stringify({ taskId: row.dataset.task, iso: row.dataset.iso, kind: 'task' })); e.dataTransfer.effectAllowed = 'move'; } catch (err) {}
      });
      row.addEventListener('dragend', () => row.classList.remove('dragging'));
      row.addEventListener('dragover', e => { e.preventDefault(); row.classList.add('drag-over'); });
      row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
      row.addEventListener('drop', e => {
        e.preventDefault(); row.classList.remove('drag-over');
        try {
          const data = JSON.parse(e.dataTransfer.getData('text/plain'));
          if (data.taskId && data.taskId !== row.dataset.task) {
            const a = taskById(data.taskId), b2 = taskById(row.dataset.task);
            const tmp = a.order; a.order = b2.order; b2.order = tmp;
            Store.save(); rerenderCurrent();
          }
        } catch (err) {}
      });
    });
  }
  function moveTaskOrder(id, iso, dir) {
    const t = taskById(id);
    const list = instancesOn(iso || Store.todayISO()).filter(x => !x.done).sort((x, y) => x.t.order - y.t.order).map(x => x.t);
    const idx = list.indexOf(t);
    if (idx < 0) return;
    const j = idx + dir;
    if (j < 0 || j >= list.length) return;
    const tmp = list[idx].order; list[idx].order = list[j].order; list[j].order = tmp;
    Store.save(); rerenderCurrent();
  }

  /* ================= امروز ================= */
  let todayTab = 'all', todayProj = '';
  function todayInstances() {
    const iso = Store.todayISO();
    let inst = instancesOn(iso);
    if (todayProj) inst = inst.filter(x => x.t.projectId === todayProj);
    return inst;
  }
  const QUOTES = ['امروز، بهترین روز برای شروع دوباره است', 'قدم‌های کوچک هر روز، تغییرهای بزرگ می‌سازند', 'عادت‌های خوب، زندگی خوب می‌سازند', 'تمرکز امروزت، فردای تو را می‌سازد', 'هیچ روزی برای شروع دیر نیست', 'آرام و پیوسته، مثل قطره‌های آب پیش برو', 'بهانه‌ها فردا را می‌سازند، قدم‌ها امروز را', 'موفقیت یعنی جمع تلاش‌های کوچک روزانه', 'خودت را با دیروزت مقایسه کن، نه با دیگران', 'انرژی‌ات را روی چیزی بگذار که دستت است', 'هر روز یک فرصت تازه است', 'بدنت را دوست داشته باش و از آن مراقبت کن', 'یک قدم کوچک امروز، بهتر از هیچ قدم است', 'امروز را خوب زندگی کن؛ فردا از آن تشکر می‌کند'];
  function renderToday() {
    const qEl = $('#quoteText');
    if (qEl) qEl.textContent = '«' + QUOTES[Math.floor(Date.now() / 86400000) % QUOTES.length] + '»';
    const iso = Store.todayISO();
    const st = S.settings;
    autoApplyDayTemplate();
    const hour = new Date().getHours();
    const greet = hour < 12 ? 'صبح بخیر' : hour < 18 ? 'عصر بخیر' : 'شب بخیر';
    $('#todayGreeting').textContent = st.user ? greet + '، ' + st.user : greet;
    $('#todayDateLine').textContent = Store.faDateFull(new Date()) + ' · ' + Store.weekdayFa(new Date()) + ' · ' + new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(new Date());
    // فیلتر پروژه
    const pf = $('#todayProjectFilter');
    const cur = pf.value;
    pf.innerHTML = '<option value="">همه پروژه‌ها</option><option value="none">بدون پروژه</option>' + S.projects.map(p => '<option value="' + p.id + '">' + esc(p.title) + '</option>').join('');
    pf.value = cur && (cur === 'none' || projById(cur)) ? cur : '';
    todayProj = pf.value;
    // خلاصه هوشمند
    const all = instancesOn(iso);
    const open = all.filter(x => !x.done);
    const done = all.filter(x => x.done);
    const overdueTasks = liveTasks().filter(t => { const m = lastMissed(t); return m && !Store.isDoneOn(t, m); });
    const timed = open.filter(x => x.t.start).sort((a, b) => a.t.start.localeCompare(b.t.start));
    const highOpen = open.filter(x => x.t.priority <= 2).sort((a, b) => Store.taskScore(b.t, iso) - Store.taskScore(a.t, iso));
    let tip = '';
    if (overdueTasks.length) tip = Store.fn(overdueTasks.length) + ' کار عقب‌افتاده داری؛ اول آن‌ها را سر و سامان بده.';
    else if (highOpen.length) tip = 'اولویت امروز: «' + highOpen[0].t.title + '». با یک جلسه تمرکز ۲۵ دقیقه‌ای شروع کن.';
    else if (!open.length && !done.length) tip = 'امروز هنوز کاری ثبت نشده؛ با افزودن سریع اولین کار را بساز.';
    else if (!open.length) tip = 'همه کارهای امروز تمام شده‌اند. آفرین!';
    else tip = 'روز آرامی در پیش است؛ ' + Store.fn(open.length) + ' کار باز مانده است.';
    const freeSlots = freeSlotSuggestion(timed);
    const totToday = all.length, pctToday = totToday ? Math.round(done.length / totToday * 100) : 0;
    const ringOff = Math.round(276 * (1 - pctToday / 100));
    $('#todaySummary').innerHTML =
      '<div class="today-hero"><div class="today-ring-wrap"><svg class="today-ring" width="104" height="104" viewBox="0 0 104 104"><circle cx="52" cy="52" r="44" fill="none" stroke="rgba(148,163,184,.18)" stroke-width="9"/><circle class="today-ring-fg" cx="52" cy="52" r="44" fill="none" stroke="var(--acc,#38bdf8)" stroke-width="9" stroke-linecap="round" stroke-dasharray="276" stroke-dashoffset="' + ringOff + '"/></svg><div class="today-ring-pct"><span>' + Store.fn(pctToday) + '٪</span><small>کارهای امروز</small></div></div><div class="today-main"><div class="summary-row">' +
      '<span class="summary-stat"><strong>' + Store.fn(open.length) + '</strong> کار باز</span>' +
      '<span class="summary-stat"><strong>' + Store.fn(done.length) + '</strong> انجام‌شده</span>' +
      '<span class="summary-stat"><strong style="color:var(--red)">' + Store.fn(overdueTasks.length) + '</strong> عقب‌افتاده</span>' +
      '<span class="summary-stat"><strong>' + Store.fn(highOpen.length) + '</strong> فوری/مهم</span>' +
      (freeSlots ? '<span class="summary-stat"><strong>' + esc(freeSlots) + '</strong> زمان آزاد پیشنهادی</span>' : '') +
      '</div>' +
      '<div class="summary-tip">' + ICON('i-sparkles' in {} ? 'i-zap' : 'i-zap') + '<span>' + esc(tip) + '</span></div></div></div>';
    renderHealthPanel();
    // عقب‌افتاده‌ها
    const od = overdueTasks.filter(t => !todayProj || (todayProj === 'none' ? !t.projectId : t.projectId === todayProj));
    $('#overdueSec').innerHTML = od.length && todayTab !== 'done' ?
      '<div class="sec-head"><h3 style="color:var(--red)">عقب‌افتاده‌ها</h3><span class="count">' + Store.fn(od.length) + '</span><button type="button" class="ghost-btn small" id="carryAllBtn">انتقال همه به امروز</button></div>' +
      '<div class="card" style="padding:8px 12px"><div class="task-list" id="overdueList">' +
      od.map(t => { const isoM = lastMissed(t); return taskRowHTML({ t, iso: isoM, done: false }, { overdue: true, showDate: true }); }).join('') +
      '</div></div>' : '';
    bindTaskRows($('#overdueList'));
    const carryBtn = $('#carryAllBtn');
    if (carryBtn) carryBtn.addEventListener('click', () => {
      let moved = 0;
      overdueTasks.forEach(t => { if (t.rec && t.rec.type !== 'none') return; if (t.date !== iso) { t.date = iso; moved++; } });
      Store.save();
      toast(moved ? (Store.fn(moved) + ' کار عقب‌افتاده به امروز منتقل شد') : 'کارهای تکرارشونده خودکار امروز نمایش داده می‌شوند');
      renderToday();
    });
    // خط زمانی
    const conflictIds = new Set();
    const timedAll = instancesOn(iso).filter(x => x.t.start);
    timedAll.forEach((a, i) => timedAll.forEach((b, j) => { if (i < j && overlaps(a.t, b.t)) { conflictIds.add(a.t.id); conflictIds.add(b.t.id); } }));
    const tl = timed.filter(x => todayTab !== 'done' || x.done);
    $('#timelineCard').hidden = !tl.length;
    if (tl.length) {
      $('#timelineMeta').textContent = conflictIds.size ? 'هشدار: ' + Store.fn(conflictIds.size) + ' مورد تداخل زمانی' : Store.fn(tl.length) + ' بلوک زمانی';
      $('#timelineList').innerHTML = tl.map(x =>
        '<div class="tl-row"><span class="tl-time">' + Store.fmtTime(x.t.start) + (x.t.end ? ' تا ' + Store.fmtTime(x.t.end) : '') + '</span>' +
        '<div class="tl-body' + (x.done ? ' done' : '') + (conflictIds.has(x.t.id) ? ' conflict' : '') + '">' +
        '<div class="t-title">' + esc(x.t.title) + (conflictIds.has(x.t.id) ? ' <span class="conflict-chip">تداخل</span>' : '') + '</div>' +
        '<div class="muted small">' + esc(x.t.notes || (projById(x.t.projectId) || {}).title || '') + '</div></div>' +
        '<button class="t-act" data-edit="' + x.t.id + '">' + ICON('i-pencil') + '</button>' +
        '<button class="t-check" data-complete="' + x.t.id + '" data-iso="' + iso + '" aria-label="تکمیل">' + ICON('i-check') + '</button></div>'
      ).join('');
      bindTaskRows($('#timelineList'));
    }
    // فهرست اصلی امروز
    let list = todayInstances();
    if (todayTab === 'open') list = list.filter(x => !x.done);
    else if (todayTab === 'high') list = list.filter(x => !x.done && x.t.priority <= 2);
    else if (todayTab === 'done') list = list.filter(x => x.done);
    else list = list.filter(x => !x.done);
    list.sort((a, b) => (a.t.order - b.t.order) || (Store.taskScore(b.t, iso) - Store.taskScore(a.t, iso)));
    const listTitle = todayTab === 'done' ? 'انجام‌شده‌های امروز' : todayTab === 'high' ? 'فوری و مهم امروز' : 'کارهای امروز';
    $('#todayListWrap').innerHTML =
      '<div class="sec-head"><h3>' + listTitle + '</h3><span class="count">' + Store.fn(list.length) + '</span></div>' +
      (list.length ? '<div class="card" style="padding:8px 12px"><div class="task-list" id="todayMainList">' + list.map(x => taskRowHTML(x, { conflict: conflictIds.has(x.t.id) })).join('') + '</div></div>'
        : '<div class="empty-box"><svg><use href="#i-check"/></svg><strong>چیزی اینجا نیست</strong>با افزودن سریع بالا، اولین کار امروز را اضافه کن؛ مثلاً «فردا ساعت ۹ جلسه !فوری»</div>');
    bindTaskRows($('#todayMainList'));
    // انجام‌شده‌های امروز (اگر در تب همه هستیم، جمع‌شده پایین)
    const doneToday = todayInstances().filter(x => x.done);
    $('#todayDoneWrap').innerHTML = (todayTab === 'all' && doneToday.length) ?
      '<div class="sec-head"><h3>انجام‌شده‌های امروز</h3><span class="count">' + Store.fn(doneToday.length) + '</span></div>' +
      '<div class="card" style="padding:8px 12px"><div class="task-list" id="todayDoneList">' + doneToday.map(x => taskRowHTML(x)).join('') + '</div></div>' : '';
    bindTaskRows($('#todayDoneList'));
    // صندوق ورودی (بدون تاریخ)
    const inbox = liveTasks().filter(t => !t.date && !Store.isRecurring(t) && t.status !== 'done')
      .filter(t => !todayProj || (todayProj === 'none' ? !t.projectId : t.projectId === todayProj))
      .sort((a, b) => b.priority - a.priority || b.createdAt - a.createdAt);
    $('#inboxWrap').innerHTML = inbox.length && todayTab !== 'done' ?
      '<div class="sec-head"><h3>بعداً (بدون تاریخ)</h3><span class="count">' + Store.fn(inbox.length) + '</span><span class="muted small">برای برنامه‌ریزی، تاریخ بده یا بکش روی تقویم</span></div>' +
      '<div class="card" style="padding:8px 12px"><div class="task-list" id="inboxList">' + inbox.map(t => taskRowHTML({ t, iso: iso, done: false })).join('') + '</div></div>' : '';
    bindTaskRows($('#inboxList'));
    updateBadges();
    renderDayMini();
  }
  function freeSlotSuggestion(timedOpen) {
    const st = S.settings;
    const toMin = x => { const [h, m] = x.split(':').map(Number); return h * 60 + m; };
    const busy = timedOpen.map(x => [toMin(x.t.start), x.t.end ? toMin(x.t.end) : toMin(x.t.start) + (x.t.estimateMin || 30)]).sort((a, b) => a[0] - b[0]);
    let cur = toMin(st.workStart);
    const end = toMin(st.workEnd);
    for (const [s, e] of busy) {
      if (s - cur >= 45) return Store.fmtTime(pad(Math.floor(cur / 60)) + ':' + pad(cur % 60)) + ' تا ' + Store.fmtTime(pad(Math.floor(s / 60)) + ':' + pad(s % 60));
      cur = Math.max(cur, e);
    }
    if (end - cur >= 45) return 'از ' + Store.fmtTime(pad(Math.floor(cur / 60)) + ':' + pad(cur % 60));
    return '';
  }
  function renderDayMini() {
    const iso = Store.todayISO();
    const all = instancesOn(iso);
    const doneN = all.filter(x => x.done).length;
    const p = all.length ? doneN / all.length * 100 : 0;
    const pctEl = $('#dayMiniPct'), bar = $('#dayMiniBar'), txt = $('#dayMiniText');
    if (pctEl) pctEl.textContent = Store.fn(Math.round(p)) + '٪';
    if (bar) bar.style.width = p + '%';
    if (txt) txt.textContent = Store.fn(doneN) + ' از ' + Store.fn(all.length) + ' کار امروز تمام شده';
  }
  function autoApplyDayTemplate() {
    const ridId = S.settings.dayTemplate;
    if (!ridId) return;
    const key = ridId + '@' + Store.todayISO();
    if (!S.routineDays[key]) {
      S.routineDays[key] = { checks: {} };
      Store.save();
    }
  }

  /* ================= تقویم ================= */
  let calCursor = Store.todayISO();
  let calView = 'month';
  let selDay = Store.todayISO();
  function tasksOnDayCount(iso) {
    return liveTasks().filter(t => Store.occursOn(t, iso));
  }
  function renderCalendar() {
    $$('#calViewBtns button').forEach(b => b.classList.toggle('on', b.dataset.cv === calView));
    $('#calMonthWrap').hidden = calView !== 'month';
    $('#calWeekWrap').hidden = calView !== 'week';
    $('#calAgendaWrap').hidden = calView !== 'agenda';
    if (calView === 'month') renderCalMonth();
    else if (calView === 'week') renderCalWeek();
    else renderCalAgenda();
    renderCalDayPanel();
  }
  function renderCalMonth() {
    const p = Store.jalaliParts(Store.parseISO(calCursor));
    $('#calTitle').textContent = Store.faMonthNameOf(Store.parseISO(calCursor));
    const totalTasks = liveTasks().length;
    $('#calMeta').textContent = Store.fn(totalTasks) + ' کار فعال در برنامه';
    const wds = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];
    $('#calWeekdays').innerHTML = wds.map(w => '<span>' + w + '</span>').join('');
    const cells = Store.jalaliMonthGrid(p.jy, p.jm);
    const today = Store.todayISO();
    $('#calGrid').innerHTML = cells.map(c => {
      const dayTasks = tasksOnDayCount(c.iso);
      const dots = dayTasks.slice(0, 4).map(t => {
        const pr = projById(t.projectId);
        return '<span class="cal-dot" style="background:' + (pr ? pr.color : 'var(--acc)') + '"></span>';
      }).join('');
      const more = dayTasks.length > 4 ? '<span class="cal-more">+' + Store.fn(dayTasks.length - 4) + '</span>' : '';
      const doneN = dayTasks.filter(t => Store.isDoneOn(t, c.iso)).length;
      return '<button class="cal-cell' + (c.inMonth ? '' : ' outside') + (c.iso === today ? ' today' : '') + (c.iso === selDay ? ' selected' : '') + '" data-day="' + c.iso + '">' +
        '<span class="cal-num">' + Store.fn(c.jd) + (doneN && dayTasks.length ? '<span class="chip green" style="font-size:9.5px;padding:1px 7px">' + Store.fn(doneN) + '/' + Store.fn(dayTasks.length) + '</span>' : '') + '</span>' +
        '<span class="cal-dots">' + dots + more + '</span></button>';
    }).join('');
    $$('#calGrid .cal-cell').forEach(cell => {
      cell.addEventListener('click', () => { selDay = cell.dataset.day; $$('#calGrid .cal-cell').forEach(x => x.classList.toggle('selected', x === cell)); renderCalDayPanel(); });
      cell.addEventListener('dragover', e => { e.preventDefault(); cell.classList.add('drop-over'); });
      cell.addEventListener('dragleave', () => cell.classList.remove('drop-over'));
      cell.addEventListener('drop', e => {
        e.preventDefault(); cell.classList.remove('drop-over');
        try { const d = JSON.parse(e.dataTransfer.getData('text/plain')); if (d.taskId) moveTaskToDate(d.taskId, cell.dataset.day); } catch (err) {}
      });
    });
  }
  function renderCalWeek() {
    const sat = Store.startOfWeekSat(calCursor);
    const days = Array.from({ length: 7 }, (_, i) => Store.addDaysISO(sat, i));
    const today = Store.todayISO();
    $('#calWeek').innerHTML = days.map((iso, i) => {
      const d = Store.parseISO(iso);
      const list = instancesOn(iso).sort((a, b) => (a.t.start || '99').localeCompare(b.t.start || '99'));
      return '<div class="week-col' + (iso === today ? ' today' : '') + '" data-wday="' + iso + '"><h4>' + Store.weekdayFa(d) + ' ' + Store.faDateShort(iso) + '</h4>' +
        (list.length ? list.map(x => '<div class="week-task' + (x.done ? ' done' : '') + '" data-wtask="' + x.t.id + '" draggable="true" style="border-inline-start:3px solid ' + ((projById(x.t.projectId) || {}).color || 'var(--acc)') + '">' + (x.t.start ? Store.fmtTime(x.t.start) + ' · ' : '') + esc(x.t.title) + '</div>').join('') : '<p class="muted small" style="text-align:center">خالی</p>') +
        '</div>';
    }).join('');
    $$('#calWeek .week-task').forEach(el => {
      el.addEventListener('click', () => openDrawer(el.dataset.wtask));
      el.addEventListener('dragstart', e => { try { e.dataTransfer.setData('text/plain', JSON.stringify({ taskId: el.dataset.wtask, kind: 'task' })); } catch (err) {} });
    });
    $$('#calWeek .week-col').forEach(col => {
      col.addEventListener('dragover', e => e.preventDefault());
      col.addEventListener('drop', e => { e.preventDefault(); try { const d = JSON.parse(e.dataTransfer.getData('text/plain')); if (d.taskId) moveTaskToDate(d.taskId, col.dataset.wday); } catch (err) {} });
    });
  }
  function renderCalAgenda() {
    const start = Store.todayISO();
    let html = '';
    for (let i = 0; i < 21; i++) {
      const iso = Store.addDaysISO(start, i);
      const list = instancesOn(iso);
      if (!list.length) continue;
      html += '<div class="agenda-day"><h4>' + Store.weekdayFa(Store.parseISO(iso)) + ' · ' + Store.faDateShort(iso) + (i === 0 ? ' (امروز)' : i === 1 ? ' (فردا)' : '') + '</h4>' +
        '<div class="task-list">' + list.map(x => taskRowHTML(x)).join('') + '</div></div>';
    }
    $('#calAgenda').innerHTML = html || '<div class="empty-box"><strong>۲۱ روز آینده خالی است</strong>کاری برنامه‌ریزی نشده؛ از افزودن سریع شروع کن.</div>';
    bindTaskRows($('#calAgenda'));
  }
  function renderCalDayPanel() {
    const iso = selDay;
    const d = Store.parseISO(iso);
    $('#calDayTitle').textContent = Store.weekdayFa(d) + ' · ' + Store.faDateFull(d);
    const inst = instancesOn(iso);
    const timed = inst.filter(x => x.t.start).sort((a, b) => a.t.start.localeCompare(b.t.start));
    const untimed = inst.filter(x => !x.t.start);
    const conflicts = [];
    timed.forEach((a, i) => timed.forEach((b, j) => { if (i < j && overlaps(a.t, b.t)) conflicts.push([a.t, b.t]); }));
    $('#calDayMeta').textContent = Store.fn(inst.length) + ' کار · ' + Store.fn(inst.filter(x => x.done).length) + ' انجام‌شده';
    $('#calConflict').innerHTML = conflicts.length ? '<div class="leak-box" style="margin:0 0 12px;border-color:rgba(248,113,113,.4);background:rgba(248,113,113,.07)"><strong>تداخل زمانی:</strong> «' + esc(conflicts[0][0].title) + '» با «' + esc(conflicts[0][1].title) + '» هم‌پوشانی دارد.</div>' : '';
    const rowOf = x => taskRowHTML(x, { conflict: timed.length > 1 && inst.some(y => y !== x && overlaps(x.t, y.t)) });
    $('#calDayList').innerHTML =
      (timed.length ? '<div class="task-list">' + timed.map(rowOf).join('') + '</div>' : '') +
      (untimed.length ? '<h4 class="sec-title">بدون ساعت مشخص</h4><div class="task-list">' + untimed.map(rowOf).join('') + '</div>' : '') +
      (!inst.length ? '<div class="empty-box"><strong>این روز خالی است</strong><button class="primary-btn" id="calAddDay" style="margin-top:10px">افزودن کار برای این روز</button></div>' : '');
    bindTaskRows($('#calDayList'));
    const addBtn = $('#calAddDay');
    if (addBtn) addBtn.addEventListener('click', () => openDrawer(null, iso));
  }
  function moveTaskToDate(taskId, iso) {
    const t = taskById(taskId);
    if (!t) return;
    if (Store.isRecurring(t)) { toast('کار تکرارشونده است؛ تاریخ پایه آن تغییر نکرد. از ویرایش کار، الگوی تکرار را تغییر بده.', { type: 'err' }); return; }
    const old = t.date;
    t.date = iso;
    Store.pushHistory(t, 'تاریخ از ' + (old ? Store.faDateShort(old) : 'بدون تاریخ') + ' به ' + Store.faDateShort(iso) + ' منتقل شد');
    Store.save();
    rerenderCurrent();
    toast('«' + t.title + '» به ' + Store.faDateShort(iso) + ' منتقل شد', { undo: () => { t.date = old; Store.save(); rerenderCurrent(); } });
  }

  /* ================= پروژه‌ها ================= */
  let selProject = null;
  function renderProjects() {
    const totalOpen = liveTasks().filter(t => t.status !== 'done').length;
    $('#projHeadMeta').textContent = Store.fn(S.projects.length) + ' پروژه · ' + Store.fn(totalOpen) + ' کار باز در همه پروژه‌ها';
    $('#projGrid').innerHTML = S.projects.map(p => {
      const tasks = S.tasks.filter(t => t.projectId === p.id && !t.archived);
      const done = tasks.filter(t => t.status === 'done').length;
      const pctv = tasks.length ? Math.round(done / tasks.length * 100) : 0;
      return '<div class="card proj-card' + (selProject === p.id ? ' sel' : '') + '" data-proj="' + p.id + '">' +
        '<div class="proj-top"><span class="proj-ic" style="background:' + p.color + '">' + ICON('i-folder') + '</span><div><h3>' + esc(p.title) + '</h3><small class="muted">' + esc(p.desc || '') + '</small></div>' +
        '<span style="margin-inline-start:auto;display:flex;gap:5px"><button class="t-act" data-projedit="' + p.id + '" aria-label="ویرایش پروژه">' + ICON('i-pencil') + '</button><button class="t-act" data-projdel="' + p.id + '" aria-label="حذف پروژه">' + ICON('i-trash') + '</button></span></div>' +
        '<div class="proj-bar" style="margin-top:14px"><span data-w="' + pctv + '" style="width:0;background:' + p.color + '"></span></div>' +
        '<div class="proj-meta"><span>' + Store.fn(done) + ' انجام‌شده</span><span>' + Store.fn(tasks.length) + ' کار کل · ' + Store.fn(pctv) + '٪</span></div></div>';
    }).join('') || '<div class="empty-box"><strong>پروژه‌ای نیست</strong>با «پروژه جدید» اولین پروژه را بساز.</div>';
    requestAnimationFrame(() => $$('#projGrid .proj-bar span').forEach(s => s.style.width = s.dataset.w + '%'));
    $$('#projGrid [data-proj]').forEach(el => el.addEventListener('click', e => {
      if (e.target.closest('button')) return;
      selProject = selProject === el.dataset.proj ? null : el.dataset.proj;
      renderProjects();
    }));
    $$('#projGrid [data-projedit]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); openProjectModal(b.dataset.projedit); }));
    $$('#projGrid [data-projdel]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      const p = projById(b.dataset.projdel);
      confirmModal('حذف پروژه', 'پروژه «' + p.title + '» حذف شود؟ کارهایش بدون پروژه می‌مانند.', 'حذف کن', () => {
        const affected = S.tasks.filter(t => t.projectId === p.id);
        const pIdx = S.projects.indexOf(p);
        affected.forEach(t => { t.projectId = ''; });
        S.projects = S.projects.filter(x => x.id !== p.id);
        if (selProject === p.id) selProject = null;
        Store.save(); renderProjects(); fillProjectSelects();
        toast('پروژه «' + p.title + '» حذف شد', { undo: () => { S.projects.splice(Math.min(pIdx, S.projects.length), 0, p); affected.forEach(t => { t.projectId = p.id; }); Store.save(); renderProjects(); fillProjectSelects(); } });
      });
    }));
    // کارهای پروژه انتخاب‌شده
    const wrap = $('#projTasksWrap');
    if (selProject && projById(selProject)) {
      wrap.hidden = false;
      const p = projById(selProject);
      $('#projTasksTitle').textContent = 'کارهای «' + p.title + '»';
      const list = liveTasks().filter(t => t.projectId === p.id)
        .map(t => ({ t, iso: t.date || Store.todayISO(), done: Store.isDoneOn(t, t.date || Store.todayISO()) }))
        .sort((a, b) => (a.iso || '').localeCompare(b.iso || ''));
      $('#projTasksMeta').textContent = Store.fn(list.length) + ' کار';
      $('#projTasksList').innerHTML = list.length ? '<div class="task-list">' + list.map(x => taskRowHTML(x, { showDate: true })).join('') + '</div>' : '<div class="empty-box"><strong>کاری در این پروژه نیست</strong>از دکمه «کار جدید» بالا شروع کن و پروژه را انتخاب کن.</div>';
      bindTaskRows($('#projTasksList'));
    } else wrap.hidden = true;
  }
  const PROJ_COLORS = ['#3b82f6', '#34d399', '#a78bfa', '#fbbf24', '#f87171', '#38bdf8', '#fb923c', '#e879f9'];
  function openProjectModal(id) {
    const p = id ? projById(id) : null;
    openModal(p ? 'ویرایش پروژه' : 'پروژه جدید',
      '<form id="projForm">' +
      '<label class="fld"><span>عنوان پروژه</span><input id="pjTitle" type="text" required value="' + esc(p ? p.title : '') + '" placeholder="مثلاً: پروژه راه‌اندازی فروشگاه"></label>' +
      '<label class="fld"><span>توضیح</span><input id="pjDesc" type="text" value="' + esc(p ? (p.desc || '') : '') + '"></label>' +
      '<div class="fld"><span>رنگ</span><div class="accent-row" id="pjColors">' + PROJ_COLORS.map(c => '<button type="button" class="accent-dot' + (p && p.color === c ? ' on' : '') + '" data-color="' + c + '" style="background:' + c + '" aria-label="' + c + '"></button>').join('') + '</div></div>' +
      '<div class="modal-actions"><button type="submit" class="primary-btn">' + ICON('i-check') + ' ذخیره پروژه</button><button type="button" class="ghost-btn" id="pjCancel">انصراف</button></div></form>');
    let color = p ? p.color : PROJ_COLORS[0];
    $$('#pjColors .accent-dot').forEach(d => d.addEventListener('click', () => { color = d.dataset.color; $$('#pjColors .accent-dot').forEach(x => x.classList.toggle('on', x === d)); }));
    $('#pjCancel').addEventListener('click', closeModal);
    $('#projForm').addEventListener('submit', e => {
      e.preventDefault();
      const title = $('#pjTitle').value.trim();
      if (!title) return;
      if (p) { p.title = title; p.desc = $('#pjDesc').value.trim(); p.color = color; toast('پروژه به‌روز شد'); }
      else { S.projects.push({ id: Store.uid('pr'), title, desc: $('#pjDesc').value.trim(), color, createdAt: Date.now() }); toast('پروژه «' + title + '» ساخته شد'); }
      Store.save(); closeModal(); renderProjects(); fillProjectSelects();
    });
  }
  function fillProjectSelects() {
    const opts = '<option value="">بدون پروژه</option>' + S.projects.map(p => '<option value="' + p.id + '">' + esc(p.title) + '</option>').join('');
    const tp = $('#tProject'); if (tp) tp.innerHTML = opts;
  }

  /* ================= عادت‌ها و روتین‌ها ================= */
  function habitStreak(h) {
    let streak = 0;
    let cur = Store.todayISO();
    if (!S.habitLog[h.id] || !S.habitLog[h.id][cur]) cur = Store.addDaysISO(cur, -1);
    while (S.habitLog[h.id] && S.habitLog[h.id][cur]) { streak++; cur = Store.addDaysISO(cur, -1); }
    return streak;
  }
  function habitAdherence(h, days) {
    days = days || 30;
    let done = 0;
    for (let i = 0; i < days; i++) {
      if (S.habitLog[h.id] && S.habitLog[h.id][Store.addDaysISO(Store.todayISO(), -i)]) done++;
    }
    return Math.round(done / days * 100);
  }
  function renderHabits() {
    const iso = Store.todayISO();
    const active = S.habits.filter(h => !h.archived);
    const doneToday = active.filter(h => S.habitLog[h.id] && S.habitLog[h.id][iso]).length;
    $('#habitHeadMeta').textContent = Store.fn(doneToday) + ' از ' + Store.fn(active.length) + ' عادت امروز انجام شده است';
    $('#habitTodayMeta').textContent = Store.faDateShort(iso);
    renderHabitCal();
    $('#habitTodayList').innerHTML = active.map(h => {
      const done = !!(S.habitLog[h.id] && S.habitLog[h.id][iso]);
      const st = habitStreak(h);
      return '<div class="habit-row' + (done ? ' done' : '') + '"><button class="habit-check" data-habit-toggle="' + h.id + '" aria-pressed="' + (done ? 'true' : 'false') + '" aria-label="' + esc((done ? 'بازگردانی عادت ' : 'انجام عادت ') + h.name) + '">' + ICON('i-check') + '</button>' +
        '<div class="t-main"><div class="t-title">' + (h.icon ? '<span class="habit-emoji-sm" style="background:' + h.color + '">' + esc(h.icon) + '</span>' : '<span class="proj-dot" style="background:' + h.color + '"></span>') + esc(h.name) + '</div>' +
        '<div class="t-meta"><span class="chip">هدف: ' + (h.targetPerWeek >= 7 ? 'هر روز' : Store.fn(h.targetPerWeek) + ' بار در هفته') + '</span>' + (h.time ? '<span class="chip blue">ساعت ' + Store.fmtTime(h.time) + '</span>' : '') +
        (st > 0 ? '<span class="streak">' + ICON('i-flame') + ' ' + Store.fn(st) + ' روز زنجیره</span>' : '<span class="muted small">زنجیره شروع نشده</span>') + '</div></div></div>';
    }).join('') || '<div class="empty-box"><strong>عادتی ثبت نشده</strong>با «عادت جدید» اولین عادت را بساز.</div>';
    $$('#habitTodayList [data-habit-toggle]').forEach(b => b.addEventListener('click', () => {
      const h = S.habits.find(x => x.id === b.dataset.habitToggle);
      S.habitLog[h.id] = S.habitLog[h.id] || {};
      if (S.habitLog[h.id][iso]) { delete S.habitLog[h.id][iso]; toast('انجام عادت «' + h.name + '» برگردانده شد'); }
      else { S.habitLog[h.id][iso] = true; toast('آفرین! «' + h.name + '» برای امروز ثبت شد (زنجیره: ' + Store.fn(habitStreak(h)) + ' روز)'); }
      Store.save(); renderHabits();
    }));
    // روتین‌ها
    $('#routinesWrap').innerHTML = S.routines.length ? S.routines.map(r => {
      const key = r.id + '@' + iso;
      const inst = S.routineDays[key];
      const checks = (inst && inst.checks) || {};
      const doneCount = (r.items || []).filter((_, i) => checks[i]).length;
      const whenLabel = r.when === 'morning' ? 'صبح' : 'شب';
      return '<div class="card"><div class="card-head"><h3>' + esc(r.name) + ' <span class="chip blue">' + whenLabel + '</span></h3><button class="t-act" data-routine-del="' + r.id + '" aria-label="حذف روتین" style="margin-inline-start:auto">' + ICON('i-trash') + '</button>' +
        (inst ? '<span class="muted small">' + Store.fn(doneCount) + '/' + Store.fn(r.items.length) + ' انجام شده</span>' : '<button class="mini-btn" data-routine-apply="' + r.id + '">اعمال برای امروز</button>') +
        '</div>' +
        (inst ? r.items.map((it, i) => '<div class="routine-item' + (checks[i] ? ' done' : '') + '"><button class="t-check" data-routine-check="' + r.id + ':' + i + '" aria-label="تیک">' + ICON('i-check') + '</button><span class="rt-title">' + esc(it) + '</span></div>').join('')
          : '<p class="muted small" style="margin:0">' + esc(r.items.join(' · ')) + '</p>') +
        '</div>';
    }).join('') : '<div class="card" style="grid-column:1/-1;text-align:center;padding:26px 20px"><strong>روتینی نداری</strong><p class="muted small" style="margin:6px 0 0">با قالب آماده شروع کن یا روتین خودت را بساز.</p><div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px"><button class="primary-btn" data-routine-tpl="morning">روتین صبح آماده</button><button class="primary-btn" data-routine-tpl="evening">روتین شب آماده</button><button class="ghost-btn" data-routine-new>روتین جدید</button></div></div>';
    $$('#routinesWrap [data-routine-tpl]').forEach(b => b.addEventListener('click', () => addRoutineTemplate(b.dataset.routineTpl)));
    $$('#routinesWrap [data-routine-new]').forEach(b => b.addEventListener('click', () => openRoutineModal(null)));
    $$('#routinesWrap [data-routine-del]').forEach(b => b.addEventListener('click', () => { const r = S.routines.find(x => x.id === b.dataset.routineDel); if (r) confirmModal('حذف روتین', 'روتین «' + r.name + '» حذف شود؟', 'حذف کن', () => { S.routines = S.routines.filter(x => x.id !== r.id); Object.keys(S.routineDays).forEach(k => { if (k.startsWith(r.id + '@')) delete S.routineDays[k]; }); Store.save(); renderHabits(); toast('روتین حذف شد'); }); }));
    $$('#routinesWrap [data-routine-apply]').forEach(b => b.addEventListener('click', () => {
      S.routineDays[b.dataset.routineApply + '@' + iso] = { checks: {} };
      Store.save(); renderHabits();
      toast('روتین امروز فعال شد');
    }));
    $$('#routinesWrap [data-routine-check]').forEach(b => b.addEventListener('click', () => {
      const [rid, idx] = b.dataset.routineCheck.split(':');
      const key = rid + '@' + iso;
      const inst = S.routineDays[key] || { checks: {} };
      inst.checks[idx] = !inst.checks[idx];
      S.routineDays[key] = inst;
      Store.save(); renderHabits();
    }));
    // کارت‌های عادت
    $('#habitGrid').innerHTML = active.map(h => {
      const adh = habitAdherence(h, 30);
      const st = habitStreak(h);
      return '<div class="card habit-card"><div class="proj-top"><span class="proj-ic" style="background:' + h.color + '">' + (h.icon ? '<span class="habit-emoji">' + esc(h.icon) + '</span>' : ICON('i-flame')) + '</span><div><h3>' + esc(h.name) + '</h3><small class="muted">پایبندی ۳۰ روز اخیر: ' + Store.fn(adh) + '٪</small></div>' +
        '<span style="margin-inline-start:auto;display:flex;gap:5px"><button class="t-act" data-habitedit="' + h.id + '">' + ICON('i-pencil') + '</button><button class="t-act" data-habitdel="' + h.id + '">' + ICON('i-trash') + '</button></span></div>' +
        '<div class="adherence-bar"><span data-w="' + adh + '" style="width:0;background:' + h.color + '"></span></div>' +
        '<div class="proj-meta"><span>هدف هفتگی: ' + (h.targetPerWeek >= 7 ? 'هر روز' : Store.fn(h.targetPerWeek) + ' بار') + '</span><span class="streak">' + ICON('i-flame') + ' ' + Store.fn(st) + ' روز</span></div></div>';
    }).join('') || '';
    requestAnimationFrame(() => $$('#habitGrid .adherence-bar span').forEach(s => s.style.width = s.dataset.w + '%'));
    $$('#habitGrid [data-habitedit]').forEach(b => b.addEventListener('click', () => openHabitModal(b.dataset.habitedit)));
    $$('#habitGrid [data-habitdel]').forEach(b => b.addEventListener('click', () => {
      const h = S.habits.find(x => x.id === b.dataset.habitdel);
      const hIdx = S.habits.indexOf(h);
      confirmModal('حذف عادت', 'عادت «' + h.name + '» و سوابقش حذف شود؟', 'حذف کن', () => {
        const logCopy = S.habitLog[h.id];
        S.habits = S.habits.filter(x => x.id !== h.id);
        delete S.habitLog[h.id];
        Store.save(); renderHabits();
        toast('عادت «' + h.name + '» حذف شد', { undo: () => { S.habits.splice(Math.min(hIdx, S.habits.length), 0, h); if (logCopy) S.habitLog[h.id] = logCopy; Store.save(); renderHabits(); } });
      });
    }));
  }
  const ROUTINE_TEMPLATES = {
    morning: { name: 'روتین صبح', items: ['بیدار شدن و مرتب‌کردن تخت', 'یک لیوان آب و کشش ۱۰ دقیقه‌ای', 'مرور برنامه امروز', 'صبحانه سبک'] },
    evening: { name: 'روتین شب', items: ['مرور کارهای امروز و نوشتن ژورنال', 'آماده‌کردن برنامه فردا', 'خاموش‌کردن اعلان‌ها', 'حداقل ۷ ساعت خواب'] },
  };
  function addRoutineTemplate(kind) {
    const tpl = ROUTINE_TEMPLATES[kind];
    if (!tpl) return;
    if (S.routines.some(r => r.when === kind)) { toast('این روتین از قبل اضافه شده است'); return; }
    S.routines.push({ id: Store.uid('r'), name: tpl.name, when: kind, items: [...tpl.items] });
    Store.save(); renderHabits(); fillSettings();
    toast('«' + tpl.name + '» اضافه شد');
  }
  function openRoutineModal() {
    openModal('روتین جدید',
      '<form id="routineForm">' +
      '<label class="fld"><span>نام روتین</span><input id="rtName" type="text" required placeholder="مثلاً: روتین صبح من"></label>' +
      '<label class="fld"><span>زمان</span><select id="rtWhen" class="sel full"><option value="morning">صبح</option><option value="evening">شب</option></select></label>' +
      '<label class="fld"><span>مراحل (هر مرحله یک خط)</span><textarea id="rtItems" rows="5" placeholder="مثال:&#10;بیدار شدن و مرتب‌کردن تخت&#10;ورزش سبک&#10;مرور برنامه امروز"></textarea></label>' +
      '<div class="modal-actions"><button type="submit" class="primary-btn">' + ICON('i-check') + ' ذخیره روتین</button><button type="button" class="ghost-btn" id="rtCancel">انصراف</button></div></form>');
    $('#rtCancel').addEventListener('click', closeModal);
    $('#routineForm').addEventListener('submit', e => {
      e.preventDefault();
      const name = $('#rtName').value.trim();
      const items = $('#rtItems').value.split('\n').map(x => x.trim()).filter(Boolean);
      if (!name) { toast('نام روتین را وارد کن', { type: 'err' }); return; }
      if (!items.length) { toast('حداقل یک مرحله بنویس', { type: 'err' }); return; }
      S.routines.push({ id: Store.uid('r'), name, when: $('#rtWhen').value, items });
      Store.save(); closeModal(); renderHabits(); fillSettings();
      toast('روتین «' + name + '» ساخته شد');
    });
  }
  function openHabitModal(id) {
    const h = id ? S.habits.find(x => x.id === id) : null;
    openModal(h ? 'ویرایش عادت' : 'عادت جدید',
      '<form id="habitForm">' +
      '<label class="fld"><span>نام عادت</span><input id="hbName" type="text" required value="' + esc(h ? h.name : '') + '" placeholder="مثلاً: ۱۰ دقیقه کشش"></label>' +
      '<label class="fld"><span>هدف هفتگی</span><select id="hbTarget" class="sel full">' + [1, 2, 3, 4, 5, 6, 7].map(n => '<option value="' + n + '"' + (h && h.targetPerWeek === n ? ' selected' : '') + '>' + (n === 7 ? 'هر روز' : Store.fn(n) + ' بار در هفته') + '</option>').join('') + '</select></label>' +
      '<div class="fld"><span>رنگ</span><div class="accent-row" id="hbColors">' + PROJ_COLORS.map(c => '<button type="button" class="accent-dot' + (h && h.color === c ? ' on' : (!h && c === PROJ_COLORS[0] ? ' on' : '')) + '" data-color="' + c + '" style="background:' + c + '"></button>').join('') + '</div></div>' +
      '<div class="fld"><span>آیکن عادت</span><div class="icon-pick" id="hbIcons">' + ['⭐', '💪', '📚', '🧘', '💧', '🏃', '🎯', '🌙', '🍎', '✍️', '🎵', '🧹'].map(ic => '<button type="button" class="icon-pick-btn' + (h && h.icon === ic ? ' on' : '') + '" data-icon="' + ic + '" aria-label="' + ic + '">' + ic + '</button>').join('') + '</div></div>' +
      '<div class="modal-actions"><button type="submit" class="primary-btn">' + ICON('i-check') + ' ذخیره عادت</button><button type="button" class="ghost-btn" id="hbCancel">انصراف</button></div></form>');
    let color = h ? h.color : PROJ_COLORS[0];
    $$('#hbColors .accent-dot').forEach(d => d.addEventListener('click', () => { color = d.dataset.color; $$('#hbColors .accent-dot').forEach(x => x.classList.toggle('on', x === d)); }));
    let icon = h ? (h.icon || '') : '';
    $$('#hbIcons .icon-pick-btn').forEach(d => d.addEventListener('click', () => { const v = d.dataset.icon; icon = (icon === v ? '' : v); $$('#hbIcons .icon-pick-btn').forEach(x => x.classList.toggle('on', x.dataset.icon === icon)); }));
    $('#hbCancel').addEventListener('click', closeModal);
    $('#habitForm').addEventListener('submit', e => {
      e.preventDefault();
      const name = $('#hbName').value.trim();
      if (!name) return;
      if (h) { h.name = name; h.targetPerWeek = +$('#hbTarget').value; h.color = color; h.icon = icon; toast('عادت به‌روز شد'); }
      else { const nh = { id: Store.uid('h'), name, targetPerWeek: +$('#hbTarget').value, color, icon, createdAt: Date.now() }; S.habits.push(nh); S.habitLog[nh.id] = {}; toast('عادت «' + name + '» ساخته شد'); }
      Store.save(); closeModal(); renderHabits();
    });
  }

  /* ================= تمرکز / پومودورو ================= */
  const focus = { mode: 'pomo', running: false, remainingSec: 25 * 60, endAt: null, timer: null, taskId: '', distractions: [], startedAt: null };
  function focusDurationSec() {
    if (focus.mode === 'short') return 5 * 60;
    if (focus.mode === 'long') return 15 * 60;
    if (focus.mode === 'free') return 0;
    return (+$('#focusDurSel').value || 25) * 60;
  }
  function renderFocus() {
    $$('#focusModeTabs button').forEach(b => b.classList.toggle('on', b.dataset.mode === focus.mode));
    const sel = $('#focusTaskSel');
    const cur = sel.value;
    const today = Store.todayISO();
    const opts = liveTasks().filter(t => Store.occursOn(t, today) && !Store.isDoneOn(t, today))
      .sort((a, b) => Store.taskScore(b, today) - Store.taskScore(a, today));
    sel.innerHTML = '<option value="">بدون کار مشخص</option>' + opts.map(t => '<option value="' + t.id + '">' + esc(t.title) + '</option>').join('');
    if (cur && taskById(cur)) sel.value = cur;
    if (focus.taskId && taskById(focus.taskId) && !sel.value) sel.value = focus.taskId;
    const todayMin = S.focusSessions.filter(s => isoDayOfTs(s.ts) === today).reduce((x, s) => x + s.minutes, 0);
    $('#focusTodayTotal').textContent = 'مجموع تمرکز امروز: ' + Store.fn(todayMin) + ' دقیقه در ' + Store.fn(S.focusSessions.filter(s => isoDayOfTs(s.ts) === today).length) + ' جلسه';
    $('#focusHistory').innerHTML = S.focusSessions.filter(s => isoDayOfTs(s.ts) === today).slice(0, 8).map(s => {
      const t = s.taskId ? taskById(s.taskId) : null;
      return '<li>' + ICON('i-zap') + '<div><p>' + (t ? esc(t.title) : 'جلسه تمرکز آزاد') + ' — ' + Store.fn(s.minutes) + ' دقیقه</p><small>' + new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(new Date(s.ts)) + (s.distractions.length ? ' · ' + Store.fn(s.distractions.length) + ' حواس‌پرتی ثبت شد' : '') + '</small></div></li>';
    }).join('') || '<li class="muted">هنوز جلسه‌ای امروز ثبت نشده است</li>';
    $('#distractList').innerHTML = focus.distractions.map((d, i) => '<li><span>' + esc(d) + '</span><button class="mini-btn" data-distract-del="' + i + '">حذف</button></li>').join('') || '<li class="muted">حواس‌پرتی‌ای ثبت نشده — آفرین!</li>';
    $$('#distractList [data-distract-del]').forEach(b => b.addEventListener('click', () => { focus.distractions.splice(+b.dataset.distractDel, 1); renderFocus(); }));
    updateFocusDisplay();
  }
  function isoDayOfTs(ts) { return Store.isoDay(new Date(ts)); }
  function updateFocusDisplay() {
    const total = focus.mode === 'free' ? null : focusDurationSec();
    const rem = focus.mode === 'free' ? (focus.running ? Math.floor((Date.now() - (focus.startedAt || Date.now())) / 1000) : focus.remainingSec) : focus.remainingSec;
    const mm = Math.floor(rem / 60), ss = rem % 60;
    $('#focusTime').textContent = Store.faDigits(String(mm).padStart(2, '0')) + ':' + Store.faDigits(String(ss).padStart(2, '0'));
    const circ = 2 * Math.PI * 98;
    const fg = $('#focusRingFg');
    if (fg) {
      fg.style.strokeDasharray = circ;
      if (focus.mode === 'free') fg.style.strokeDashoffset = circ * 0.25;
      else fg.style.strokeDashoffset = circ * (1 - (total ? rem / total : 1));
    }
    $('#focusStateLabel').textContent = focus.running ? (focus.mode === 'free' ? 'در حال تمرکز آزاد…' : 'در حال تمرکز…') : (focus.remainingSec === (total || 0) && focus.startedAt ? 'پایان یافته' : 'آماده شروع');
    const t = focus.taskId ? taskById(focus.taskId) : null;
    $('#focusTaskLabel').textContent = t ? 'تمرکز روی: ' + t.title : '';
    $('#focusPauseBtn').hidden = !focus.running;
    $('#focusStartBtn').hidden = focus.running;
    $('#focusStartBtn').innerHTML = ICON('i-play') + (focus.remainingSec !== (total || 0) && focus.startedAt ? ' ادامه' : ' شروع تمرکز');
  }
  function startFocusTimer() {
    if (focus.running) return;
    focus.taskId = $('#focusTaskSel').value || '';
    if (!focus.startedAt) focus.startedAt = Date.now();
    const now = Date.now();
    if (focus.mode !== 'free') focus.endAt = now + focus.remainingSec * 1000;
    focus.running = true;
    focus.timer = setInterval(tickFocus, 250);
    updateFocusDisplay(); renderFocusHistOnly();
    toast('تمرکز شروع شد — موفق باشی');
  }
  function tickFocus() {
    if (focus.mode === 'free') { updateFocusDisplay(); return; }
    const rem = Math.round((focus.endAt - Date.now()) / 1000);
    if (rem <= 0) { focus.remainingSec = 0; completeFocusSession(); return; }
    focus.remainingSec = rem;
    updateFocusDisplay();
  }
  function pauseFocus() {
    if (!focus.running) return;
    clearInterval(focus.timer);
    focus.running = false;
    if (focus.mode !== 'free') focus.remainingSec = Math.max(0, Math.round((focus.endAt - Date.now()) / 1000));
    updateFocusDisplay();
  }
  function resetFocus() {
    if (focus.mode === 'free' && focus.startedAt && Date.now() - focus.startedAt >= 60000) { completeFocusSession(); return; }
    clearInterval(focus.timer);
    focus.running = false; focus.startedAt = null; focus.endAt = null;
    focus.distractions = [];
    focus.remainingSec = focusDurationSec();
    updateFocusDisplay(); renderFocus();
  }
  function completeFocusSession() {
    clearInterval(focus.timer);
    focus.running = false;
    let minutes;
    if (focus.mode === 'free') minutes = Math.max(1, Math.round((Date.now() - (focus.startedAt || Date.now())) / 60000));
    else minutes = Math.round(focusDurationSec() / 60);
    const taskId = focus.taskId || $('#focusTaskSel').value || '';
    S.focusSessions.unshift({ id: Store.uid('f'), taskId, minutes, ts: Date.now(), type: focus.mode === 'pomo' ? 'pomo' : 'free', distractions: [...focus.distractions] });
    if (taskId && taskById(taskId)) {
      const t = taskById(taskId);
      t.spentMin = (t.spentMin || 0) + minutes;
      Store.pushHistory(t, 'جلسه تمرکز ' + Store.fn(minutes) + ' دقیقه‌ای ثبت شد');
    }
    Store.logActivity('auto', 'جلسه تمرکز ' + Store.fn(minutes) + ' دقیقه‌ای تکمیل شد');
    Store.save();
    notifyBrowser('جلسه تمرکز تمام شد', minutes + ' دقیقه تمرکز ثبت شد.');
    const wasBreak = focus.mode === 'short' || focus.mode === 'long';
    toast(wasBreak ? 'استراحت تمام شد؛ آماده تمرکز بعدی هستی' : 'جلسه تمرکز کامل شد — ' + Store.fn(minutes) + ' دقیقه ثبت شد', { undo: null });
    focus.distractions = [];
    focus.startedAt = null; focus.endAt = null;
    focus.mode = wasBreak ? 'pomo' : 'short';
    focus.remainingSec = focusDurationSec();
    renderFocus();
    if (currentRoute().page === 'today') renderToday();
  }
  function renderFocusHistOnly() { /* به‌روزرسانی سبک هنگام اجرا لازم نیست */ }
  function startFocusOnTask(taskId) {
    location.hash = '#/focus';
    focus.taskId = taskId;
    setTimeout(() => {
      const sel = $('#focusTaskSel');
      if (sel) sel.value = taskId;
      startFocusTimer();
    }, 60);
  }

  /* ================= اهداف ================= */
  function periodRange(period) {
    const today = Store.todayISO();
    if (period === 'daily') return [today, today];
    if (period === 'weekly') { const s = Store.startOfWeekSat(today); return [s, Store.addDaysISO(s, 6)]; }
    const p = Store.jalaliParts(new Date());
    const first = Store.isoDay(Store.gregorianFromJalali(p.jy, p.jm, 1));
    const nextFirst = Store.isoDay(Store.gregorianFromJalali(p.jm === 12 ? p.jy + 1 : p.jy, p.jm === 12 ? 1 : p.jm + 1, 1));
    return [first, Store.addDaysISO(nextFirst, -1)];
  }
  function goalProgress(g) {
    const [from, to] = periodRange(g.period);
    let done = 0;
    S.tasks.filter(t => t.goalId === g.id && !t.archived).forEach(t => {
      if (!Store.isRecurring(t)) {
        if (t.status === 'done' && t.date && t.date >= from && t.date <= to) done++;
        else if (t.status === 'done' && t.doneAt && isoDayOfTs(t.doneAt) >= from && isoDayOfTs(t.doneAt) <= to) done++;
      } else {
        Store.occurrencesInRange(t, from, to).forEach(iso => { if (Store.isDoneOn(t, iso)) done++; });
      }
    });
    return done;
  }
  function renderGoals() {
    const gk = $('#goalKpis');
    if (gk) {
      const gstats = S.goals.map(g => { const dn = goalProgress(g); const pc = g.target ? Math.min(100, Math.round(dn / g.target * 100)) : 0; return { pc, doneAll: !!(g.target && dn >= g.target), remain: g.target ? Math.max(0, g.target - dn) : 0 }; });
      const gDoneCnt = gstats.filter(x => x.doneAll).length;
      const gAvgPc = gstats.length ? Math.round(gstats.reduce((a, x) => a + x.pc, 0) / gstats.length) : 0;
      const gRemSum = gstats.reduce((a, x) => a + x.remain, 0);
      gk.innerHTML =
        '<div class="card kpi"><div class="card-label">اهداف فعال</div><div class="kpi-val">' + Store.fn(S.goals.length) + '</div><div class="kpi-note">هدف در حال پیگیری</div></div>' +
        '<div class="card kpi"><div class="card-label">کامل‌شده</div><div class="kpi-val">' + Store.fn(gDoneCnt) + '</div><div class="kpi-note">هدف‌های به پایان رسیده</div></div>' +
        '<div class="card kpi"><div class="card-label">میانگین پیشرفت</div><div class="kpi-val">' + Store.fn(gAvgPc) + '<small style="font-size:13px">٪</small></div><div class="kpi-note">نسبت به همهٔ هدف‌ها</div></div>' +
        '<div class="card kpi"><div class="card-label">واحد مانده</div><div class="kpi-val">' + Store.fn(gRemSum) + '</div><div class="kpi-note">تا تکمیل همهٔ هدف‌ها</div></div>';
    }
    $('#goalGrid').innerHTML = S.goals.map(g => {
      const done = goalProgress(g);
      const pctv = g.target ? Math.min(100, Math.round(done / g.target * 100)) : 0;
      const remain = g.target ? Math.max(0, g.target - done) : 0;
      const circ = 2 * Math.PI * 38;
      const perLabel = { daily: 'روزانه', weekly: 'هفتگی', monthly: 'ماهانه' }[g.period];
      return '<div class="card goal-card' + (g.target && done >= g.target ? ' done' : '') + '"><div class="card-head"><h3>' + ICON('i-target') + esc(g.title) + '</h3><span class="chip blue">' + perLabel + '</span>' +
        '<button class="t-act" data-goaldel="' + g.id + '" aria-label="حذف هدف">' + ICON('i-trash') + '</button></div>' +
        '<div class="goal-ring-wrap"><span style="position:relative;width:92px;height:92px;flex:0 0 auto"><svg class="mini-ring" viewBox="0 0 92 92"><circle class="ring-bg" cx="46" cy="46" r="38"></circle><circle class="ring-fg" cx="46" cy="46" r="38" style="stroke-dasharray:' + circ + ';stroke-dashoffset:' + circ * (1 - pctv / 100) + '"></circle></svg><span style="position:absolute;inset:0;display:grid;place-items:center;font-weight:900;font-size:17px">' + Store.fn(pctv) + '٪</span></span>' +
        '<div><div style="font-size:15px;font-weight:800">' + Store.fn(done) + ' از ' + Store.fn(g.target) + ' ' + esc(g.unit || 'کار') + (done >= g.target ? ' · کامل شد' : '') + '</div><div class="muted small">کارهای مرتبط با این هدف در بازه: ' + Store.fn(S.tasks.filter(t => t.goalId === g.id).length) + ' کار</div></div></div><div class="goal-bar"><i style="width:' + pctv + '%"></i></div><div class="goal-remain">' + (remain === 0 && g.target ? 'هدف کامل شد؛ آفرین!' : 'فقط ' + Store.fn(remain) + ' ' + esc(g.unit || 'کار') + ' مانده تا هدف') + '</div><div class="goal-stats"><span>انجام‌شده <b>' + Store.fn(done) + '</b></span><span>مانده <b>' + Store.fn(remain) + '</b></span><span>پیشرفت <b>' + Store.fn(pctv) + '٪</b></span></div></div>';
    }).join('') || '<div class="empty-box goal-empty">' + ICON('i-target') + '<strong>هدفی ثبت نشده</strong>با فرم سمت راست اولین هدف را تعریف کن؛ پیشرفتت خودکار با کارهای مرتبط شمرده می‌شود.</div>';
    $$('#goalGrid [data-goaldel]').forEach(b => b.addEventListener('click', () => {
      const g = S.goals.find(x => x.id === b.dataset.goaldel);
      confirmModal('حذف هدف', 'هدف «' + g.title + '» حذف شود؟', 'حذف کن', () => {
        S.goals = S.goals.filter(x => x.id !== g.id);
        S.tasks.forEach(t => { if (t.goalId === g.id) t.goalId = null; });
        Store.save(); renderGoals(); fillGoalSelect();
        toast('هدف حذف شد');
      });
    }));
  }
  function fillGoalSelect() {
    const el = $('#tGoal');
    if (el) el.innerHTML = '<option value="">بدون هدف</option>' + S.goals.map(g => '<option value="' + g.id + '">' + esc(g.title) + '</option>').join('');
  }

  /* ================= مرور و ژورنال ================= */
  function renderReview() {
    const iso = $('#revDate').value || Store.todayISO();
    const j = S.journal[iso] || {};
    $('#revDayTitle').textContent = 'ژورنال ' + Store.faDateShort(iso) + (iso === Store.todayISO() ? ' (امروز)' : '');
    $('#revDayMeta').textContent = Store.weekdayFa(Store.parseISO(iso));
    if (document.activeElement.id !== 'revWins') $('#revWins').value = j.wins || '';
    if (document.activeElement.id !== 'revBlockers') $('#revBlockers').value = j.blockers || '';
    if (document.activeElement.id !== 'revNotes') $('#revNotes').value = j.notes || '';
    $('#revMood').value = j.mood || '';
    // آمار هفته (شنبه تا جمعه جاری)
    const sat = Store.startOfWeekSat(Store.todayISO());
    const fri = Store.addDaysISO(sat, 6);
    let doneWeek = 0;
    S.tasks.forEach(t => {
      if (Store.isRecurring(t)) Store.occurrencesInRange(t, sat, fri).forEach(x => { if (Store.isDoneOn(t, x)) doneWeek++; });
      else if (t.doneAt && isoDayOfTs(t.doneAt) >= sat && isoDayOfTs(t.doneAt) <= fri) doneWeek++;
    });
    const focusWeek = S.focusSessions.filter(s => isoDayOfTs(s.ts) >= sat && isoDayOfTs(s.ts) <= fri).reduce((x, s) => x + s.minutes, 0);
    let habitChecked = 0, habitTotal = 0;
    S.habits.filter(h => !h.archived).forEach(h => {
      for (let i = 0; i < 7; i++) { habitTotal++; if (S.habitLog[h.id] && S.habitLog[h.id][Store.addDaysISO(sat, i)]) habitChecked++; }
    });
    $('#weekStats').innerHTML =
      '<div class="read-row"><span>کارهای انجام‌شده این هفته</span><b>' + Store.fn(doneWeek) + '</b></div>' +
      '<div class="read-row"><span>دقایق تمرکز این هفته</span><b>' + Store.fn(focusWeek) + '</b></div>' +
      '<div class="read-row"><span>پایبندی عادت‌ها</span><b>' + (habitTotal ? Store.fn(Math.round(habitChecked / habitTotal * 100)) + '٪' : '—') + '</b></div>' +
      '<div class="read-row"><span>جلسات تمرکز</span><b>' + Store.fn(S.focusSessions.filter(s => isoDayOfTs(s.ts) >= sat && isoDayOfTs(s.ts) <= fri).length) + '</b></div>';
    renderMoodCal();
    const entries = Object.entries(S.journal).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 10);
    $('#revEntries').innerHTML = entries.map(([dIso, e]) =>
      '<div class="rule-line" style="align-items:flex-start"><span class="dot2" style="margin-top:7px"></span><span style="flex:1"><b>' + Store.faDateShort(dIso) + '</b>' + (e.mood ? ' · حس: ' + esc(e.mood) : '') + '<br><span class="muted small">' + esc((e.wins || '').slice(0, 110)) + '</span></span><button class="mini-btn" data-revopen="' + dIso + '">بازکردن</button></div>'
    ).join('') || '<p class="muted small">هنوز مروری ثبت نشده است</p>';
    $$('#revEntries [data-revopen]').forEach(b => b.addEventListener('click', () => { $('#revDate').value = b.dataset.revopen; renderReview(); }));
  }

  /* ================= گزارش‌ها ================= */
  function completionsOn(iso) {
    let n = 0;
    S.tasks.forEach(t => {
      if (Store.isRecurring(t)) { if (Store.isDoneOn(t, iso)) n++; }
      else if (t.status === 'done' && t.doneAt && isoDayOfTs(t.doneAt) === iso) n++;
    });
    return n;
  }
  function renderHeatmap() {
    const box = $('#heatMap'); if (!box) return;
    const today = Store.todayISO();
    const start = Store.startOfWeekSat(Store.addDaysISO(today, -363));
    const focusByDay = {}, woByDay = {}, studyByDay = {}, habitByDay = {};
    (S.focusSessions || []).forEach(s => { const d = isoDayOfTs(s.ts); focusByDay[d] = (focusByDay[d] || 0) + (+s.minutes || 0); });
    (S.workouts || []).forEach(w => { if (w.date) woByDay[w.date] = (woByDay[w.date] || 0) + (+w.mins || 0); });
    (S.studySessions || []).forEach(s => { if (s.date) studyByDay[s.date] = (studyByDay[s.date] || 0) + (+s.minutes || 0); });
    Object.values(S.habitLog || {}).forEach(log => Object.keys(log || {}).forEach(d => { habitByDay[d] = (habitByDay[d] || 0) + 1; }));
    let html = '', active = 0;
    const spanDays = Math.round((Store.parseISO(today) - Store.parseISO(start)) / 864e5);
    for (let i = 0; i <= spanDays; i++) {
      const iso = Store.addDaysISO(start, i);
      if (iso > today) { html += '<span class="heat-cell ghost"></span>'; continue; }
      const fm = focusByDay[iso] || 0, wm = woByDay[iso] || 0, dn = completionsOn(iso), sm = studyByDay[iso] || 0, hc = habitByDay[iso] || 0;
      const score = fm + wm + dn * 15 + sm + hc * 10;
      const lvl = score <= 0 ? 0 : score < 25 ? 1 : score < 60 ? 2 : score < 120 ? 3 : 4;
      if (lvl > 0) active++;
      html += '<span class="heat-cell l' + lvl + '" data-heat="' + iso + '" data-fm="' + fm + '" data-wm="' + wm + '" data-dn="' + dn + '" data-sm="' + sm + '" data-hc="' + hc + '" title="' + esc(Store.faDateShort(iso)) + '"></span>';
    }
    box.innerHTML = html;
    const hs = $('#heatStats');
    if (hs) hs.textContent = 'در ۱۲ ماه اخیر ' + Store.fn(active) + ' روز فعال داشتی؛ روی هر خانه کلیک کن تا جزئیات آن روز را ببینی.';
    box.onclick = e => {
      const c = e.target.closest ? e.target.closest('[data-heat]') : null;
      if (!c) return;
      toast(Store.faDateFull(Store.parseISO(c.dataset.heat)) + ' — تمرکز: ' + Store.fn(c.dataset.fm) + ' دقیقه · ورزش: ' + Store.fn(c.dataset.wm) + ' دقیقه · کار انجام‌شده: ' + Store.fn(c.dataset.dn) + ' · مطالعه: ' + Store.fn(c.dataset.sm) + ' دقیقه · عادت انجام‌شده: ' + Store.fn(c.dataset.hc));
    };
  }

  /* ================= مالی شخصی ================= */
  const FIN_CATS = { out: ['خوراک و خرید خانه', 'حمل‌ونقل', 'قبوض و شارژ', 'پوشاک', 'تفریح', 'سلامت و درمان', 'تحصیل', 'سایر خرج'], in: ['حقوق و دستمزد', 'کار آزاد و پروژه', 'فروش', 'هدیه', 'سایر درآمد'] };
  function finMoney(n) { return Store.fn(Math.round(n)); }
  function fillFinCats(kind) {
    const sel = $('#finCat'); if (!sel) return;
    const cats = FIN_CATS[kind === 'in' ? 'in' : 'out'];
    sel.innerHTML = cats.map(c => '<option value="' + esc(c) + '">' + esc(c) + '</option>').join('');
  }
  function renderFinance() {
    const cards = $('#finCards'); if (!cards) return;
    fillFinCats(($('#finKind') || {}).value || 'out');
    const dEl = $('#finDate'); if (dEl && !dEl.value) dEl.value = Store.todayISO();
    const txs = (S.transactions || []).slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const bal = txs.reduce((s2, t) => s2 + (t.kind === 'in' ? (+t.amount || 0) : -(+t.amount || 0)), 0);
    const isoOfD = dt => { const p2 = n => String(n).padStart(2, '0'); return dt.getFullYear() + '-' + p2(dt.getMonth() + 1) + '-' + p2(dt.getDate()); };
    const m0 = isoOfD(jalaliMonthOf(0).first), m1 = isoOfD(jalaliMonthOf(1).first);
    const mtx = txs.filter(t => t.date >= m0 && t.date < m1);
    const mIn = mtx.filter(t => t.kind === 'in').reduce((s2, t) => s2 + (+t.amount || 0), 0);
    const mOut = mtx.filter(t => t.kind === 'out').reduce((s2, t) => s2 + (+t.amount || 0), 0);
    const kpi = (label, val, note) => '<div class="card kpi"><div class="card-label">' + label + '</div><div class="kpi-val">' + val + '</div><div class="kpi-note">' + note + '</div></div>';
    cards.innerHTML =
      kpi('موجودی کل', finMoney(bal) + ' <small style="font-size:13px">تومان</small>', bal >= 0 ? 'جمع درآمد منهای خرج' : 'خرج‌ها از درآمد جلو زده‌اند') +
      kpi('درآمد این ماه', finMoney(mIn) + ' <small style="font-size:13px">تومان</small>', 'از ابتدای ماه شمسی') +
      kpi('خرج این ماه', finMoney(mOut) + ' <small style="font-size:13px">تومان</small>', 'از ابتدای ماه شمسی') +
      kpi('خالص این ماه', finMoney(mIn - mOut) + ' <small style="font-size:13px">تومان</small>', mIn - mOut >= 0 ? 'این ماه در سود هستی' : 'این ماه بیشتر از درآمد خرج کرده‌ای');
    const byCat = {};
    mtx.filter(t => t.kind === 'out').forEach(t => { const c = t.cat || 'سایر خرج'; byCat[c] = (byCat[c] || 0) + (+t.amount || 0); });
    const catRows = Object.entries(byCat).sort((x, y) => y[1] - x[1]);
    const maxC = Math.max(1, ...catRows.map(r => r[1]));
    const fc = $('#finCats');
    if (fc) fc.innerHTML = catRows.length ? catRows.map(r =>
      '<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:13px"><span><b>' + esc(r[0]) + '</b></span><span class="muted">' + finMoney(r[1]) + ' تومان</span></div><div class="bar-line" style="margin-top:4px"><span style="width:' + Math.round(r[1] / maxC * 100) + '%;background:var(--red)"></span></div></div>'
    ).join('') : '<div class="empty-box"><strong>خرجی در این ماه ثبت نشده</strong>اولین خرجت را از فرم ثبت کن تا دسته‌بندی‌اش را ببینی.</div>';
    const fl = $('#finList');
    if (fl) fl.innerHTML = txs.length ? txs.slice(0, 40).map(t =>
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--line)">' +
      '<span><b>' + esc(t.title) + '</b> <span class="chip ' + (t.kind === 'in' ? 'green' : 'red') + '">' + esc(t.cat || '') + '</span> <span class="muted small">' + Store.faDateShort(t.date) + '</span></span>' +
      '<span style="white-space:nowrap"><b style="color:' + (t.kind === 'in' ? 'var(--green-t)' : 'var(--red)') + '">' + (t.kind === 'in' ? '+' : '−') + finMoney(t.amount) + ' تومان</b> <button class="t-act" data-findel="' + t.id + '" aria-label="حذف تراکنش">' + ICON('i-trash') + '</button></span></div>'
    ).join('') : '<div class="empty-box"><strong>تراکنشی ثبت نشده</strong>خرج یا درآمد امروزت را همین حالا از فرم بالا ثبت کن.</div>';
    $$('#finList [data-findel]').forEach(b => b.addEventListener('click', () => {
      const txs = S.transactions || [];
      const idx = txs.findIndex(t => t.id === b.dataset.findel);
      if (idx < 0) return;
      const removed = txs[idx];
      txs.splice(idx, 1);
      Store.save(); renderFinance();
      toast('تراکنش حذف شد', { undo: () => { txs.splice(Math.min(idx, txs.length), 0, removed); Store.save(); renderFinance(); } });
    }));
  }

  /* ================= کتابخانه ================= */

  /* ================= سلامت امروز + پروفایل بدن و وزن ================= */
  const ACT_FACTORS = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, athlete: 1.9 };
  let lastBodyCalc = null;
  let bkCatFilter = 'all';
  function faNum1(x) { const s = (Math.round((+x || 0) * 10) / 10).toString().replace('.', '٫'); return s.replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]); }
  function bodyProfile() {
    const st = S.settings || {};
    return { age: +st.age || 0, h: +st.heightCm || 0, w: +st.weightKg || 0, tw: +st.targetWeightKg || 0, act: ACT_FACTORS[st.activity] ? st.activity : 'moderate' };
  }
  function bodyCalc() {
    const p = bodyProfile();
    if (!(p.h >= 100 && p.h <= 250 && p.w >= 25 && p.w <= 400)) return null;
    const hm = p.h / 100;
    const bmi = p.w / (hm * hm);
    const idealMin = 18.5 * hm * hm, idealMax = 24.9 * hm * hm;
    const male = S.settings.gender === 'male';
    const bmr = p.age >= 5 && p.age <= 100 ? (10 * p.w + 6.25 * p.h - 5 * p.age + (male ? 5 : -161)) : null;
    const tdee = bmr ? Math.round(bmr * ACT_FACTORS[p.act]) : null;
    let intake = null, days = null;
    if (tdee && p.tw >= 25) {
      if (p.tw < p.w) intake = Math.max(1200, tdee - 500);
      else if (p.tw > p.w) intake = tdee + 300;
      else intake = tdee;
      const delta = tdee - intake;
      if (delta) days = Math.abs((p.w - p.tw) * 7700 / delta);
    }
    return { p: p, bmi: bmi, bmiCat: bmi < 18.5 ? 'کم‌وزن' : bmi < 25 ? 'طبیعی' : bmi < 30 ? 'اضافه‌وزن' : 'چاقی', idealMin: idealMin, idealMax: idealMax, tdee: tdee, intake: intake, days: days, dist: p.tw >= 25 ? p.w - p.tw : null };
  }
  function renderTodayStats() {
    const box = $('#todayStats'); if (!box) return;
    const today = Store.todayISO();
    const ms = (S.meals || []).filter(m => m.date === today);
    const kcal = ms.reduce((s2, m) => s2 + (+m.kcal || 0), 0);
    const P = ms.reduce((s2, m) => s2 + mealMacros(m).p, 0);
    const C = ms.reduce((s2, m) => s2 + mealMacros(m).c, 0);
    const F = ms.reduce((s2, m) => s2 + mealMacros(m).f, 0);
    const gK = +S.settings.calGoal || 2000, gP = +S.settings.proteinGoal || 90, gC = +S.settings.carbGoal || 250, gF = +S.settings.fatGoal || 70;
    const row = (label, val, goal, unit) => {
      const v = Math.round(val), rem = Math.round(goal - val);
      const pct = Math.min(100, Math.round(val / Math.max(1, goal) * 100));
      const col = val > goal ? 'var(--red)' : (pct >= 85 ? 'var(--amber)' : 'var(--green)');
      return '<tr><td><b>' + label + '</b></td><td>' + Store.fn(v) + ' ' + unit + '</td><td>' + Store.fn(goal) + ' ' + unit + '</td><td>' + (rem >= 0 ? Store.fn(rem) + ' ' + unit : '<span style="color:var(--red)">' + Store.fn(Math.abs(rem)) + ' اضافه</span>') + '</td><td class="st-bar"><div class="bar-line"><span style="width:' + pct + '%;background:' + col + '"></span></div></td></tr>';
    };
    box.innerHTML = '<div class="card-head"><h3>آمار تغذیه امروز</h3><span class="chip green">' + Store.fn(Math.round(kcal)) + ' از ' + Store.fn(gK) + ' کالری</span></div>' +
      '<table class="stats-table"><thead><tr><th>شاخص</th><th>مصرف امروز</th><th>هدف</th><th>باقی‌مانده</th><th></th></tr></thead><tbody>' +
      row('کالری', kcal, gK, 'کالری') + row('پروتئین', P, gP, 'گرم') + row('کربوهیدرات', C, gC, 'گرم') + row('چربی', F, gF, 'گرم') +
      '</tbody></table>';
  }
  function renderHealthPanel() {
    renderTodayStats();
    const box = $('#healthPanel'); if (!box) return;
    const iso = Store.todayISO();
    const st = S.settings || {};
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.innerHTML = v; };
    const hd = $('#hpDate'); if (hd) hd.textContent = Store.faDateShort(iso);
    const all = instancesOn(iso);
    const doneN = all.filter(x => x.done).length;
    set('hpTasksV', Store.fn(doneN) + ' از ' + Store.fn(all.length) + ' انجام شده');
    set('hpTasksS', all.length ? (doneN === all.length ? 'همه کارهای امروز تمام است 🎉' : Store.fn(all.length - doneN) + ' کار برای امروز مانده') : 'برای امروز کاری ثبت نشده');
    const meals = (S.meals || []).filter(m => m.date === iso);
    const total = meals.reduce((s2, m) => s2 + (+m.kcal || 0), 0);
    const goal = +st.calGoal || 2000;
    const remain = goal - total;
    set('hpKcalV', Store.fn(total) + ' کالری مصرف شده');
    set('hpKcalS', remain >= 0 ? Store.fn(remain) + ' کالری تا هدف روزانه مانده' : Store.fn(-remain) + ' کالری بالاتر از هدف روزانه');
    const wn = Math.max(0, Math.min(12, +((S.water || {})[iso]) || 0));
    set('hpWaterV', Store.fn(wn) + ' از ۸ لیوان آب');
    set('hpWaterS', wn >= 8 ? 'هدف آب امروز کامل شد 💧' : Store.fn(8 - wn) + ' لیوان دیگر تا هدف امروز');
    const ws = (S.workouts || []).filter(w => w.date === iso);
    const wmins = ws.reduce((s2, w) => s2 + (+w.mins || 0), 0);
    const wkcal = ws.reduce((s2, w) => s2 + (+w.kcal || 0), 0);
    const wgoal = Math.max(10, +st.woGoalMins || 60);
    set('hpWoV', wmins ? Store.fn(wmins) + ' دقیقه · ' + Store.fn(wkcal) + ' کالری سوزاندی' : 'امروز هنوز ورزش نکردی');
    set('hpWoS', wmins ? (wmins >= wgoal ? 'هدف ورزش امروز کامل شد 🏆' : Store.fn(wgoal - wmins) + ' دقیقه تا هدف ورزش امروز مانده') : 'یادت نره! حتی ۲۰ دقیقه پیاده‌روی هم شروع خوبی است');
    const c = bodyCalc();
    if (c && c.dist !== null) {
      set('hpWeightV', 'وزن فعلی ' + faNum1(c.p.w) + ' · هدف ' + faNum1(c.p.tw) + ' کیلو');
      set('hpWeightS', c.dist > 0.05 ? faNum1(c.dist) + ' کیلو تا وزن هدف فاصله داری' : c.dist < -0.05 ? faNum1(-c.dist) + ' کیلو باید اضافه کنی' : 'به وزن هدفت رسیدی 🎉');
    } else {
      set('hpWeightV', 'وزن و هدف را ثبت کن');
      set('hpWeightS', 'در بخش اهداف، پروفایل بدن را کامل کن');
    }
    const net = total - wkcal;
    set('hpBalV', 'خالص امروز: ' + Store.fn(net) + ' کالری');
    if (c && c.intake) set('hpBalS', 'هدف مصرف روزانه تو ' + Store.fn(c.intake) + ' کالری است');
    else if (c && c.tdee) set('hpBalS', 'کالری نگهدارنده روزانه‌ات حدود ' + Store.fn(c.tdee) + ' است');
    else set('hpBalS', 'با ثبت قد و وزن در اهداف، هدف کالری‌ات محاسبه می‌شود');
    let note = '';
    if (c && c.days && c.intake) note = 'با هدف مصرف روزانه ' + Store.fn(c.intake) + ' کالری، حدود ' + Store.fn(Math.ceil(c.days)) + ' روز (≈ ' + Store.fn(Math.ceil(c.days / 7)) + ' هفته) تا وزن هدفت فاصله داری.';
    else if (c && c.tdee) note = 'کالری نگهدارنده روزانه‌ات حدود ' + Store.fn(c.tdee) + ' است؛ وزن هدفت را در پروفایل بدن ثبت کن تا زمان رسیدن محاسبه شود.';
    const burnG = +st.burnGoalKcal || 300;
    if (note) note += ' هدف سوزاندن با ورزش: ' + Store.fn(burnG) + ' کالری در روز.';
    set('hpNote', esc(note) + ' محاسبه‌ها تقریبی‌اند (هر کیلو ≈ ۷۷۰۰ کالری) و جایگزین نظر پزشک نیستند.');
  }
  const BODY_PRESETS = [
    { id: 'fatloss', t: 'کاهش چربی', d: 'کسری ۵۰۰ کالری در روز', act: 'moderate', burn: 400, adj: -500 },
    { id: 'muscle', t: 'افزایش عضله', d: 'مازاد ۳۰۰ کالری در روز', act: 'active', burn: 150, adj: 300 },
    { id: 'maintain', t: 'حفظ وزن', d: 'کالری نگهدارنده', act: 'moderate', burn: 250, adj: 0 },
    { id: 'endurance', t: 'افزایش استقامت', d: 'مازاد ۱۵۰ کالری + سوزاندن بیشتر', act: 'athlete', burn: 500, adj: 150 }
  ];
  function hubRingSvg(pct, color, r) {
    const rr = r || 30, vb = rr * 2 + 16, cc = vb / 2, c2 = 2 * Math.PI * rr;
    const p = Math.max(0, Math.min(100, pct));
    return '<svg class="mini-ring" viewBox="0 0 ' + vb + ' ' + vb + '"><circle class="ring-bg" cx="' + cc + '" cy="' + cc + '" r="' + rr + '"></circle><circle class="ring-fg" cx="' + cc + '" cy="' + cc + '" r="' + rr + '" style="stroke:' + color + ';stroke-dasharray:' + c2.toFixed(1) + ';stroke-dashoffset:' + (c2 * (1 - p / 100)).toFixed(1) + '"></circle></svg>';
  }
  function applyBodyPreset(id) {
    const P = BODY_PRESETS.find(x => x.id === id); if (!P) return;
    const c = bodyCalc();
    if (!c || !c.tdee) { toast('اول قد و وزن را در فرم پایین کامل کن و ذخیره کن', { type: 'err' }); return; }
    S.settings.activity = P.act;
    S.settings.burnGoalKcal = P.burn;
    S.settings.calGoal = Math.max(1200, c.tdee + P.adj);
    S.settings.bodyPreset = id;
    Store.save(); renderBodyCalc(); renderHealthPanel();
    toast('هدف «' + P.t + '» فعال شد؛ کالری روزانه روی ' + Store.fn(S.settings.calGoal) + ' تنظیم شد');
  }
  function drawWeightChart() {
    const cv = $('#weightChart'); if (!cv) return;
    const hint = $('#weightChartHint');
    const log = (S.weightLog || []).slice(-30);
    if (log.length < 2) { if (hint) hint.textContent = 'با هر بار ذخیرهٔ پروفایل، وزن امروزت به نمودار روند اضافه می‌شود و پیشرفتت دیده می‌شود.'; return; }
    let ctx = null;
    try { ctx = cv.getContext('2d'); } catch (e) {}
    if (!ctx) return;
    const W = cv.clientWidth || 620, H = 130;
    cv.width = W * 2; cv.height = H * 2; ctx.scale(2, 2);
    const kgs = log.map(x => x.kg);
    let mn = Math.min.apply(null, kgs), mx = Math.max.apply(null, kgs);
    if (mx - mn < 2) { mx += 1; mn -= 1; }
    const pad = 34, padB = 22;
    const X = i => pad + i * (W - pad * 2) / (log.length - 1);
    const Y = v => 12 + (1 - (v - mn) / (mx - mn)) * (H - padB - 16);
    ctx.font = '11px system-ui'; ctx.lineWidth = 1;
    [mx, (mx + mn) / 2, mn].forEach(v => {
      const y = Y(v);
      ctx.strokeStyle = 'rgba(127,150,190,.22)';
      ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(W - pad, y); ctx.stroke();
      ctx.fillStyle = 'rgba(148,176,219,.95)'; ctx.textAlign = 'right'; ctx.fillText(faNum1(v), pad - 5, y + 3);
    });
    ctx.beginPath();
    log.forEach((p, i) => { const x = X(i), y = Y(p.kg); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.strokeStyle = '#34d399'; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.lineTo(X(log.length - 1), H - padB); ctx.lineTo(X(0), H - padB); ctx.closePath();
    ctx.fillStyle = 'rgba(52,211,153,.13)'; ctx.fill();
    ctx.fillStyle = '#34d399';
    log.forEach((p, i) => { ctx.beginPath(); ctx.arc(X(i), Y(p.kg), 3, 0, 7); ctx.fill(); });
    ctx.fillStyle = 'rgba(148,176,219,.95)';
    ctx.textAlign = 'right'; ctx.fillText(Store.faDateShort(log[0].date), pad + 44, H - 6);
    ctx.textAlign = 'left'; ctx.fillText(Store.faDateShort(log[log.length - 1].date), W - pad - 44, H - 6);
    if (hint) hint.textContent = 'از ' + faNum1(log[0].kg) + ' تا ' + faNum1(log[log.length - 1].kg) + ' کیلو در ' + Store.fn(log.length) + ' ثبت اخیر';
  }
  function renderHealthHub() {
    const hub = $('#healthHub'); if (!hub) return;
    const today = Store.todayISO();
    const c = bodyCalc();
    const sleepH = Math.max(0, Math.min(14, +(((S.sleepLog || {})[today]) || 0)));
    const waterN = Math.max(0, Math.min(12, +(((S.water || {})[today]) || 0)));
    const stepsN = Math.max(0, +(((S.steps || {})[today]) || 0));
    const kcalToday = (S.meals || []).filter(m => m.date === today).reduce((a, m) => a + (+m.kcal || 0), 0);
    const kcalGoal = +S.settings.calGoal || (c && c.intake) || 2000;
    const woMins = (S.workouts || []).filter(w2 => w2.date === today).reduce((a, w2) => a + (+w2.mins || 0), 0);
    const sComp = sleepH > 0 ? Math.min(1, sleepH / 8) * 35 : 17.5;
    const aComp = Math.min(1, woMins / 30) * 30;
    const wComp = Math.min(1, waterN / 8) * 20;
    const bComp = c ? Math.max(0, 1 - Math.abs(c.bmi - 21.7) / 8.3) * 15 : 7.5;
    const score = Math.round(sComp + aComp + wComp + bComp);
    const sLabel = score >= 80 ? 'آمادهٔ عالی؛ امروز بهترین روزته' : score >= 65 ? 'آمادهٔ خوب' : score >= 45 ? 'آمادگی متوسط؛ کمی به بدنت برس' : 'کم‌خوابی یا کم‌تحرکی؛ امروز مراقب خودت باش';
    const sColor = score >= 65 ? '#34d399' : score >= 45 ? '#38bdf8' : '#f59e0b';
    const rb = (t, comp, wmax, val) => '<div class="rb-row"><span style="min-width:66px">' + t + '</span><span class="rb-bar"><i style="width:' + Math.round(comp / wmax * 100) + '%"></i></span><b>' + val + '</b></div>';
    let bmiCard;
    if (c) {
      const mp = Math.max(0, Math.min(100, (c.bmi - 15) / 25 * 100));
      bmiCard = '<div class="hub-card"><div class="hub-title">وزن و BMI</div>' +
        '<div class="hub-val">' + faNum1(c.bmi) + ' · ' + c.bmiCat + '</div>' +
        '<div class="bmi-gauge" dir="ltr"><span class="bmi-marker" style="left:' + mp.toFixed(1) + '%"></span></div>' +
        '<div class="bmi-labels"><span>کم‌وزن</span><span>طبیعی</span><span>اضافه‌وزن</span><span>چاقی</span></div>' +
        '<div class="hub-sub">بازهٔ سالم برای قد تو: ' + faNum1(c.idealMin) + ' تا ' + faNum1(c.idealMax) + ' کیلو</div></div>';
    } else {
      bmiCard = '<div class="hub-card"><div class="hub-title">وزن و BMI</div><div class="hub-val">—</div><div class="hub-sub">قد و وزن را در فرم پایین کامل کن تا شاخصت این‌جا نشان داده شود</div></div>';
    }
    const sleepCard = '<div class="hub-card"><div class="hub-title">خواب دیشب</div>' +
      '<span class="hub-ring-wrap">' + hubRingSvg(sleepH / 8 * 100, '#a78bfa') + '<span class="hub-ring-c">' + (sleepH ? faNum1(sleepH) : '۰') + '</span></span>' +
      '<div class="hub-sub">ساعت · هدف ۸ ساعت</div>' +
      '<div class="hub-quick"><button type="button" data-hub-act="sleep-" aria-label="نیم ساعت کمتر">− نیم ساعت</button><button type="button" data-hub-act="sleep+" aria-label="نیم ساعت بیشتر">+ نیم ساعت</button></div></div>';
    const waterCard = '<div class="hub-card"><div class="hub-title">آب امروز</div>' +
      '<span class="hub-ring-wrap">' + hubRingSvg(waterN / 8 * 100, '#38bdf8') + '<span class="hub-ring-c">' + Store.fn(waterN) + '</span></span>' +
      '<div class="hub-sub">از ۸ لیوان</div>' +
      '<div class="hub-quick"><button type="button" data-hub-act="water+">+ یک لیوان</button></div></div>';
    const stepsCard = '<div class="hub-card"><div class="hub-title">قدم امروز</div>' +
      '<span class="hub-ring-wrap">' + hubRingSvg(stepsN / 8000 * 100, '#34d399') + '<span class="hub-ring-c">' + (stepsN >= 1000 ? faNum1(Math.round(stepsN / 100) / 10) + 'k' : Store.fn(stepsN)) + '</span></span>' +
      '<div class="hub-sub">' + Store.fn(stepsN) + ' قدم · هدف ۸٬۰۰۰</div>' +
      '<div class="hub-quick"><button type="button" data-hub-act="steps+250">+۲۵۰</button><button type="button" data-hub-act="steps+500">+۵۰۰</button><button type="button" data-hub-act="steps+1000">+۱۰۰۰ قدم</button></div></div>';
    const kcalPct = kcalGoal ? Math.min(100, Math.round(kcalToday / kcalGoal * 100)) : 0;
    const kcalCard = '<div class="hub-card"><div class="hub-title">کالری امروز</div>' +
      '<span class="hub-ring-wrap">' + hubRingSvg(kcalPct, '#f59e0b') + '<span class="hub-ring-c">' + Store.fn(kcalPct) + '٪</span></span>' +
      '<div class="hub-sub">' + Store.fn(kcalToday) + ' از ' + Store.fn(kcalGoal) + ' کالری' + (kcalToday >= kcalGoal && kcalGoal ? ' · کامل شد' : '') + '</div>' +
      '<div class="hub-sub">فعالیت امروز: ' + Store.fn(woMins) + ' دقیقه ورزش</div></div>';
    const presets = BODY_PRESETS.map(P => '<button type="button" class="preset-btn' + (S.settings.bodyPreset === P.id ? ' on' : '') + '" data-preset="' + P.id + '"><b>' + P.t + '</b><span>' + P.d + '</span></button>').join('');
    hub.innerHTML =
      '<div class="readiness-wrap"><span class="readiness-ring">' + hubRingSvg(score, sColor, 38) + '<span class="hub-ring-c" style="font-size:21px">' + Store.fn(score) + '</span></span>' +
      '<div class="readiness-side"><div class="readiness-score">امتیاز آمادگی بدن</div><div class="muted small" style="margin-top:2px">' + sLabel + '</div>' +
      rb('خواب', sComp, 35, sleepH ? faNum1(sleepH) + ' ساعت' : 'ثبت نشده') +
      rb('فعالیت', aComp, 30, Store.fn(woMins) + ' دقیقه') +
      rb('آب', wComp, 20, Store.fn(waterN) + ' لیوان') +
      rb('وزن و BMI', bComp, 15, c ? faNum1(c.bmi) + ' · ' + c.bmiCat : 'پروفایل ناقص') +
      '</div></div>' +
      '<div class="health-grid">' + bmiCard + sleepCard + waterCard + stepsCard + kcalCard +
      '<div class="hub-card wide"><div class="hub-title">روند وزن تو</div><canvas id="weightChart"></canvas><div class="hub-sub" id="weightChartHint"></div></div></div>' +
      '<div class="hub-title" style="font-weight:800;font-size:13px;color:var(--text)">هدف بدنی من را انتخاب کن</div>' +
      '<div class="body-presets">' + presets + '</div>' +
      '<p class="muted small" style="margin:4px 0 12px">با انتخاب هر هدف، سطح فعالیت، هدف سوزاندن و کالری روزانه‌ات خودکار تنظیم می‌شود.</p>';
    hub.querySelectorAll('[data-hub-act]').forEach(b => b.addEventListener('click', () => {
      const act = b.dataset.hubAct, t2 = Store.todayISO();
      if (act === 'sleep+') { S.sleepLog = S.sleepLog || {}; S.sleepLog[t2] = Math.min(14, Math.round((((+S.sleepLog[t2]) || 0) + 0.5) * 10) / 10); }
      else if (act === 'sleep-') { S.sleepLog = S.sleepLog || {}; S.sleepLog[t2] = Math.max(0, Math.round((((+S.sleepLog[t2]) || 0) - 0.5) * 10) / 10); }
      else if (act === 'water+') { S.water = S.water || {}; S.water[t2] = Math.min(12, (+S.water[t2] || 0) + 1); }
      else if (act.indexOf('steps+') === 0) { const n = +act.slice(6) || 0; S.steps = S.steps || {}; S.steps[t2] = (+S.steps[t2] || 0) + n; }
      Store.save(); renderHealthHub();
    }));
    hub.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => applyBodyPreset(b.dataset.preset)));
    drawWeightChart();
  }
  function renderBodyCalc() {
    renderHealthHub();
    const box = $('#bodyCalc'); if (!box) return;
    const st = S.settings || {};
    const put = (id, v) => { const el = document.getElementById(id); if (el && document.activeElement !== el) el.value = v; };
    put('bdAge', st.age || ''); put('bdHeight', st.heightCm || ''); put('bdWeight', st.weightKg || ''); put('bdTarget', st.targetWeightKg || '');
    put('bdBurnGoal', st.burnGoalKcal || 300);
    const actEl = $('#bdActivity'); if (actEl) actEl.value = st.activity || 'moderate';
    const c = bodyCalc();
    lastBodyCalc = c;
    if (!c) { box.innerHTML = '<div class="empty-box"><strong>هنوز اطلاعاتی برای محاسبه نداری</strong>قد (سانتی‌متر) و وزن فعلی را وارد کن و ذخیره کن؛ شاخص توده بدنی، بازه وزن ایده‌آل و هدف کالری‌ات محاسبه می‌شود.</div>'; return; }
    const row = (k, v) => '<div class="bc-row"><span>' + k + '</span><strong>' + v + '</strong></div>';
    let hh = row('شاخص توده بدنی (BMI)', faNum1(c.bmi) + ' · ' + c.bmiCat);
    hh += row('بازه وزن ایده‌آل برای قد تو', faNum1(c.idealMin) + ' تا ' + faNum1(c.idealMax) + ' کیلو');
    hh += row('وزن فعلی', faNum1(c.p.w) + ' کیلو');
    if (c.dist !== null) hh += row('فاصله تا وزن هدف (' + faNum1(c.p.tw) + ' کیلو)', c.dist > 0.05 ? faNum1(c.dist) + ' کیلو باید کم کنی' : c.dist < -0.05 ? faNum1(-c.dist) + ' کیلو باید اضافه کنی' : 'به وزن هدفت رسیدی 🎉');
    if (c.tdee) hh += row('کالری نگهدارنده روزانه (TDEE)', Store.fn(c.tdee) + ' کالری');
    if (c.intake) hh += row('هدف مصرف روزانه پیشنهادی', Store.fn(c.intake) + ' کالری');
    hh += row('هدف سوزاندن روزانه با ورزش', Store.fn(+st.burnGoalKcal || 300) + ' کالری');
    if (c.days) hh += row('زمان تقریبی رسیدن به هدف', 'حدود ' + Store.fn(Math.ceil(c.days)) + ' روز (≈ ' + Store.fn(Math.ceil(c.days / 7)) + ' هفته)');
    hh += '<p class="muted small" style="margin-top:8px">این محاسبه بر پایه فرمول میفلین-سنت ژور و تقریب هر کیلو ≈ ۷۷۰۰ کالری است؛ تقریبی است و جایگزین نظر پزشک نیست. با دکمه «ثبت هدف کالری پیشنهادی» این عدد، هدف روزانه‌ات در بخش تغذیه می‌شود.</p>';
    box.innerHTML = hh;
  }

  /* ================= کتابخانه‌ی رشد (دسته‌بندی + مسیر قدم‌به‌قدم) ================= */
  const BOOK_CATS = {
    growth: { label: 'رشد فردی و موفقیت', img: 'img/book-growth.jpg', desc: 'عادت، تمرکز و موفقیت قدم‌به‌قدم' },
    psych: { label: 'روان‌شناسی', img: 'img/book-psych.jpg', desc: 'ذهن، رفتار و فهم انسان' },
    calm: { label: 'آرامش و ذهن‌آگاهی', img: 'img/book-calm.jpg', desc: 'آرامش ذهن و زندگی در لحظه حال' },
    self: { label: 'خودشناسی و معنای زندگی', img: 'img/book-self.jpg', desc: 'معنا، روان و شناخت خود' },
    sport: { label: 'ورزش و سلامتی', img: 'img/book-sport.jpg', desc: 'ورزش، تغذیه و بدن قوی' },
    money: { label: 'کسب‌وکار و پول', img: 'img/book-money.jpg', desc: 'ثروت، کارآفرینی و سرمایه‌گذاری' },
    focus: { label: 'بهره‌وری و تمرکز', img: 'img/book-focus.jpg', desc: 'تمرکز عمیق و مدیریت زمان' },
    relations: { label: 'روابط و ارتباط مؤثر', img: 'img/book-relations.jpg', desc: 'گفت‌وگو، مذاکره و روابط بهتر' },
    tech: { label: 'فناوری و هوش مصنوعی', img: 'img/book-tech.jpg', desc: 'آینده، هوش مصنوعی و علم' },
  };
  const BOOK_CATALOG = [
    { t: 'عادت‌های اتمی', a: 'جیمز کلیر', c: 'growth', p: 320, l: 'مبتدی', d: 'عادت‌های کوچک، نتایج بزرگ؛ به‌جای انگیزه لحظه‌ای، سیستم روزانه بساز.', s: ['هدف را به سیستم روزانه تبدیل کن', 'عادت را کوچک و مشخص کن (دو دقیقه)', 'نشانه و پاداش هر عادت را بچین', 'زنجیره روزهای موفق را ردیابی کن'] },
    { t: 'قدرت عادت', a: 'چارلز داهیگ', c: 'growth', p: 371, l: 'میانی', d: 'چرخه نشانه، روتین، پاداش؛ روتین را عوض کن، خودِ میل را نه.', s: ['نشانه عادت بد را پیدا کن', 'روتین جدید جایگزین بساز', 'پاداش فوری و روشن تعیین کن', 'در موقعیت‌های مختلف تمرین کن'] },
    { t: 'اثر مرکب', a: 'دارن هاردی', c: 'growth', p: 256, l: 'مبتدی', d: 'انتخاب‌های کوچک روزانه روی هم جمع می‌شوند و نتیجه بزرگ می‌سازند.', s: ['یک انتخاب کوچک روزانه را اصلاح کن', 'پیشرفت را هر روز ردیابی کن', 'سریع‌تر از قبل به مسیر برگرد', 'هر ماه بازبینی و تنظیم کن'] },
    { t: 'باشگاه پنج صبحی‌ها', a: 'رابین شارما', c: 'growth', p: 342, l: 'مبتدی', d: 'سحرخیزی و روتین صبحگاهی برای تمرکز، انرژی و رشد پیوسته.', s: ['خوابت را یک ساعت زودتر تنظیم کن', 'ساعت ۵ با برنامه مشخص بیدار شو', '۲۰ دقیقه ورزش، ۲۰ دقیقه برنامه‌ریزی', '۲۰ دقیقه یادگیری و مطالعه'] },
    { t: 'ذهنیت', a: 'کارول اس. دوک', c: 'growth', p: 320, l: 'میانی', d: 'باور «توانایی ثابت است» یا «قابل رشد است»؛ اثرش روی یادگیری و تلاش.', s: ['جمله «هنوز نه» را جایگزین کن', 'شکست را داده بدان، نه حکم', 'بازخورد را هدیه بدان', 'از آدم‌های قوی‌تر از خودت یاد بگیر'] },
    { t: 'عمیق کار کن', a: 'کال نیوپورت', c: 'growth', p: 296, l: 'میانی', d: 'تمرکز بدون حواس‌پرتی در دنیای شلوغ؛ مهارت کلیدی حرفه‌ای‌ها.', s: ['بلوک کار عمیق ۹۰ دقیقه‌ای بساز', 'حواس‌پرتی‌ها را از محیط حذف کن', 'بعد از کار عمیق استراحت کامل کن', 'برای هر جلسه خروجی ملموس تعریف کن'] },
    { t: 'هنر جنگ', a: 'سون تزو', c: 'growth', p: 112, l: 'میانی', d: 'استراتژی کلاسیک: شناخت خود و میدان، پیروزی بدون نبرد بی‌حاصل.', s: ['هدف و میدان نبرد را دقیق بنویس', 'قوت و ضعف خودت را فهرست کن', 'ساده‌ترین مسیر پیروزی را انتخاب کن', 'قبل از شروع، سناریوها را بچین'] },
    { t: 'قانون ۸۰/۲۰', a: 'ریچارد کخ', c: 'growth', p: 272, l: 'میانی', d: '۲۰٪ کارها ۸۰٪ نتیجه را می‌سازند؛ انرژی را همان‌جا متمرکز کن.', s: ['فهرست کارها و نتایجت را بنویس', '۲۰٪ پربازده را جدا کن', 'بقیه را حذف یا واگذار کن', 'هر فصل اولویت‌ها را تازه کن'] },
    { t: 'آناتومی تمرین قدرتی', a: 'فردریک دلاویه', c: 'sport', p: 288, l: 'میانی', d: 'شناخت عضله‌ها و فرم درست حرکت‌های قدرتی با تصویر دقیق.', s: ['با حرکت‌های چندمفصلی شروع کن', 'فرم درست را قبل از وزنه یاد بگیر', 'دفتر تمرین داشته باش و ثبت کن', 'هر هفته اضافه‌بار کوچک بده'] },
    { t: 'دایرةالمعارف پرورش اندام', a: 'آرنولد شوارتزنگر', c: 'sport', p: 784, l: 'پیشرفته', d: 'مرجع جامع بدنسازی؛ تمرین، تغذیه و ذهنیت قهرمان در یک کتاب.', s: ['برنامه ۱۲ هفته‌ای مشخص انتخاب کن', 'تغذیه پرپروتئین را تنظیم کن', 'پیشرفت را با عکس و عدد ثبت کن', 'خواب و استراحت را جدی بگیر'] },
    { t: 'متولد شده برای دویدن', a: 'کریستوفر مک‌دوگل', c: 'sport', p: 336, l: 'مبتدی', d: 'دویدن طبیعی و لذت حرکت؛ چرا بدن انسان برای دویدن ساخته شده.', s: ['با پیاده‌روی سریع شروع کن', 'ریتم تنفس را ثابت نگه دار', 'کفش مناسب و راحت بپا کن', 'هر هفته حدود ۱۰٪ بیشتر بدو'] },
    { t: 'راهنمای تغذیه ورزشکاران', a: 'نانسی کلارک', c: 'sport', p: 392, l: 'میانی', d: 'سوخت‌رسانی قبل، حین و بعد تمرین برای انرژی و ریکاوری بهتر.', s: ['وعده قبل تمرین را سبک و کربوهیدراتی بخور', 'پروتئین بعد تمرین را فراموش نکن', 'آب را قبل از تشنگی بنوش', 'دفتر غذا و تمرین را کنار هم ثبت کن'] },
    { t: 'راهنمای کامل کشش و انعطاف‌پذیری', a: 'کریستوفر نوریس', c: 'sport', p: 192, l: 'مبتدی', d: 'کشش‌های درست برای پیشگیری از آسیب و رهایی گرفتگی عضله.', s: ['هر روز ۱۰ دقیقه کشش پویا انجام بده', 'بعد تمرین کشش ایستا داشته باش', 'درد تیز را جدی بگیر و متوقف شو', 'انعطاف را هر ماه اندازه بگیر'] },
    { t: 'یوگا برای مبتدیان', a: 'راهنمای مصور دی‌کی', c: 'sport', p: 224, l: 'مبتدی', d: 'شروع آرام یوگا در خانه؛ تنفس، تعادل و انعطاف قدم‌به‌قدم.', s: ['با روزی ۱۵ دقیقه شروع کن', 'تنفس را با حرکت هماهنگ کن', 'روی مت ضدلغزش تمرین کن', 'به بدنت گوش بده، نه به سرعت'] },
    { t: 'قدرت اکنون', a: 'اکهارت توله', c: 'calm', p: 236, l: 'میانی', d: 'حضور در لحظه حال و رهایی از بند اضطراب گذشته و آینده.', s: ['هر روز سه مکث آگاهانه داشته باش', 'قضاوت را به مشاهده تبدیل کن', 'هر چند دقیقه به تنفست برگرد', 'افکار را مثل ابرهای گذرا ببین'] },
    { t: 'هرجا می‌روی، همان‌جایی', a: 'جان کابات-زین', c: 'calm', p: 290, l: 'میانی', d: 'ذهن‌آگاهی در زندگی روزمره و آرامش در دل شلوغی‌های روزانه.', s: ['روزانه ۱۰ دقیقه مراقبه نشستن', 'اسکن بدن را قبل از خواب تمرین کن', 'هنگام غذا فقط غذا بخور', 'پیاده‌روی آگاهانه را تجربه کن'] },
    { t: 'کلید آرامش', a: 'رایان هالیدی', c: 'calm', p: 272, l: 'میانی', d: 'سکون ذهن در دنیای پرهیاهو؛ درس‌هایی از رواقیون تا امروز.', s: ['صبح‌ها را بدون موبایل شروع کن', 'سکوت را در برنامه روزانه بگذار', 'واکنش فوری را به مکث تبدیل کن', 'زمانی در طبیعت را جدی بگیر'] },
    { t: 'آرامش در هر قدم', a: 'تیک نات هان', c: 'calm', p: 176, l: 'مبتدی', d: 'ذهن‌آگاهی ساده برای قدم‌زدن، غذا خوردن و کارهای روزمره.', s: ['هر قدم را آگاهانه بردار', 'لبخند ملایم را تمرین کن', 'کارهای کوچک را با حضور انجام بده', 'هنگام خشم، به تنفس برگرد'] },
    { t: 'هنر شادکامی', a: 'دالایی لاما و هاوارد کاتلر', c: 'calm', p: 312, l: 'میانی', d: 'شادی پایدار: گفتگوهایی برای زندگی آرام‌تر و مهربان‌تر.', s: ['مهربانی روزانه را تمرین کن', 'قدردانی‌ات را هر شب بنویس', 'بخشش را تمرین کن، نه کینه را', 'زندگی ساده‌تر و سبک‌تر را انتخاب کن'] },
    { t: 'مراقبه برای مبتدیان', a: 'گروه نویسندگان دی‌کی', c: 'calm', p: 176, l: 'مبتدی', d: 'شروع مراقبه با تمرین‌های کوتاه و راهنمای تصویری گام‌به‌گام.', s: ['جای ثابت و آرام انتخاب کن', 'با روزی ۵ دقیقه شروع کن', 'توجه را هر بار به تنفس برگردان', 'هر هفته دو دقیقه اضافه کن'] },
    { t: 'انسان در جستجوی معنا', a: 'ویکتور فرانکل', c: 'self', p: 184, l: 'میانی', d: 'معنای زندگی حتی در دل سختی؛ لوگوتراپی و امید در تاریکی.', s: ['«برای چه» زندگی‌ات را بنویس', 'رنج آموزنده را از بی‌معنا جدا کن', 'هر روز یک کار معنادار انجام بده', 'نگرشت را در کنترل خودت نگه دار'] },
    { t: 'تأملات', a: 'مارکوس اورلیوس', c: 'self', p: 264, l: 'پیشرفته', d: 'یادداشت‌های امپراتور رواقی برای خودکنترلی، خرد و آرامش.', s: ['صبح‌ها یک صفحه تأمل بخوان', 'موانع را به تمرین تبدیل کن', 'کنترل‌پذیرها را از بقیه جدا کن', 'شب مرور کن: امروز کجا درست رفتم؟'] },
    { t: 'وقتی نیچه گریست', a: 'اروین یالوم', c: 'self', p: 392, l: 'پیشرفته', d: 'رمان فلسفی-روانشناختی درباره اضطراب، معنا و رابطه درمانی.', s: ['با شخصیت‌ها همذات‌پنداری کن', 'اضطراب‌های وجودی خودت را نام ببر', 'گفتن حرف‌های سخت را تمرین کن', 'نتیجه‌گیری شخصی‌ات را بنویس'] },
    { t: 'خاطرات، رویاها، اندیشه‌ها', a: 'کارل گوستاو یونگ', c: 'self', p: 416, l: 'پیشرفته', d: 'سفر خودشناسی یونگ؛ رویاها، ناخودآگاه و رسیدن به خود واقعی.', s: ['رویاهایت را هر صبح ثبت کن', 'سایه‌های شخصیتی‌ات را بشناس', 'نمادهای تکرارشونده را دنبال کن', 'خود واقعی را از نقاب اجتماعی جدا کن'] },
    { t: 'تئوری انتخاب', a: 'ویلیام گلسر', c: 'self', p: 224, l: 'مبتدی', d: 'رفتارمان را انتخاب می‌کنیم؛ دنیای کیفیت و مسئولیت‌پذیری شخصی.', s: ['نیازهای اساسی‌ات را نام ببر', 'دنیای کیفی‌ات را بنویس', 'به‌جای کنترل دیگران، خودت را تغییر بده', 'پیامد انتخاب‌هایت را بپذیر'] },
    { t: 'شش ستون عزت نفس', a: 'ناتانیل براندن', c: 'self', p: 336, l: 'میانی', d: 'پایه‌های اعتمادبه‌نفس: آگاهی، پذیرش، مسئولیت، ابراز، هدف و انسجام.', s: ['هر ستون را یک هفته تمرین کن', 'جمله‌های تأکیدی روزانه بساز', 'مسئولیت انتخاب‌هایت را بپذیر', 'پیشرفت را هر ماه مرور کن'] },
    { t: 'هنر عشق ورزیدن', a: 'اریک فروم', c: 'self', p: 160, l: 'میانی', d: 'عشق هنر است نه شانس؛ آموختن بخشش، احترام و دانش در رابطه.', s: ['عشق را با «فعل» تمرین کن نه فقط حس', 'خودشناسی را مقدمه بدان', 'دادن را جای گرفتن بگذار', 'در رابطه حضور کامل داشته باش'] },
  ];
  let bkQuery = '';
  function bkNorm(s) { return String(s || '').toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ه'); }
  const FREE_STEPS = {
    growth: ['«{t}» را روزی حدود ۱۵ صفحه بخوان', 'نکته‌های کلیدی را همان‌جا علامت بزن', 'یک درس از کتاب را همان هفته اجرا کن', 'پس از اتمام، سه نکته اصلی را مرور کن'],
    self: ['«{t}» را آهسته و با مکث بخوان', 'برداشت شخصی‌ات را کنار هر فصل بنویس', 'بر اساس کتاب، یک رفتار را تغییر بده', 'بعد از پایان با خودت گفتگو کن: چه فهمیدم؟'],
    calm: ['«{t}» را در زمانی آرام باز کن', 'هر روز چند صفحه، بدون عجله بخوان', 'یک جمله آرامش‌بخش برای روزت انتخاب کن', 'خواندن را با چند نفس عمیق تمام کن'],
    sport: ['«{t}» را قبل از تمرین مرور کن', 'یک حرکت از کتاب را همان روز تمرین کن', 'پیشرفت را در دفتر تمرین ثبت کن', 'هر هفته یک گام کوچک جلو برو'],
  };
  function freeSteps(cat, t) { return (FREE_STEPS[cat] || FREE_STEPS.growth).map(s2 => s2.split('{t}').join(t)); }
  /* کتاب‌های کلاسیک — عکس و لینک کتاب از ویکی‌پدیا */
  const FREE_BOOKS = [
    { id: 3300, t: 'ثروت ملت‌ها', a: 'آدام اسمیت', c: 'growth', p: 950, d: 'کلاسیک اقتصاد؛ تقسیم کار و بازار آزاد چطور ثروت کشورها را می‌سازد.' },
    { id: 1232, t: 'شهریار', a: 'نیکولو ماکیاولی', c: 'growth', p: 160, d: 'هنر قدرت و سیاست؛ نگاهی بی‌پرده به رهبری و تصمیم‌گیری.' },
    { id: 1661, t: 'ماجراهای شرلوک هولمز', a: 'آرتور کانن دویل', c: 'growth', p: 300, d: 'کارآگاه افسانه‌ای و هنر مشاهده و استنتاج؛ تمرینی برای ذهن تحلیلی.' },
    { id: 236, t: 'کتاب جنگل', a: 'رودیارد کیپلینگ', c: 'growth', p: 180, d: 'قصه‌های پندآموز موگلی و حیوانات جنگل؛ درس زندگی در قالب داستان.' },
    { id: 74, t: 'ماجراهای تام سایر', a: 'مارک تواین', c: 'growth', p: 300, d: 'پسربچه‌ای بازیگوش و بار مسئولیت؛ آموزش از راه تجربه و بازی.' },
    { id: 76, t: 'ماجراهای هاکلبری فین', a: 'مارک تواین', c: 'growth', p: 360, d: 'سفر در رودخانه می‌سی‌سی‌پی و بلوغ اخلاقی در دل ماجراجویی.' },
    { id: 996, t: 'دن کیشوت', a: 'میگل د سروانتس', c: 'growth', p: 1050, d: 'شوالیه رویاها و واقعیت؛ رمانی برای دیدن جهان از دو چشم.' },
    { id: 514, t: 'زنان کوچک', a: 'لوئیزا مای آلکات', c: 'growth', p: 450, d: 'چهار خواهر و مسیر رشد؛ خانواده، کار و ساختن آینده.' },
    { id: 120, t: 'جزیره گنج', a: 'رابرت لویی استیونسن', c: 'growth', p: 280, d: 'ماجراجویی دریایی و جستجوی گنج؛ هیجان قدم‌به‌قدم.' },
    { id: 1184, t: 'کنت مونت کریستو', a: 'الکساندر دوما', c: 'growth', p: 1250, d: 'انتقام، صبر و برنامه‌ریزی بلندمدت؛ شاهکار ماجراجویی.' },
    { id: 1400, t: 'آرزوهای بزرگ', a: 'چارلز دیکنز', c: 'growth', p: 480, d: 'پسرکی از روستا تا شهر؛ جاه‌طلبی، هویت و بلوغ.' },
    { id: 132, t: 'هنر جنگ', a: 'سون تزو', c: 'growth', p: 90, d: '۲۵ قرن پیش؛ استراتژی پیروزی با کمترین هزینه — متن کامل رایگان.' },
    { id: 20203, t: 'زندگی‌نامه بنجامین فرانکلین', a: 'بنجامین فرانکلین', c: 'growth', p: 300, d: 'از چاپخانه تا دیپلماسی؛ الگوی خودسازی و عادت‌های روزانه.' },
    { id: 2680, t: 'تأملات', a: 'مارکوس اورلیوس', c: 'self', p: 250, d: 'یادداشت‌های روزانه امپراتور رواقی برای خودکنترلی و خرد.' },
    { id: 1497, t: 'جمهور', a: 'افلاطون', c: 'self', p: 400, d: 'گفتگوی سقراط درباره عدالت، روح و شهر آرمانی.' },
    { id: 2554, t: 'جنایت و مکافات', a: 'فیودور داستایفسکی', c: 'self', p: 670, d: 'وجدان و تاوان یک جنایت؛ ژرف‌ترین کاوش روان انسان.' },
    { id: 84, t: 'فرانکنشتاین', a: 'مری شلی', c: 'self', p: 280, d: 'آفریننده و آفریده؛ مسئولیت انسان در برابر ساخته دست خودش.' },
    { id: 174, t: 'تصویر دوریان گری', a: 'اسکار وایلد', c: 'self', p: 250, d: 'زیبایی، پیری و تاوان؛ تنها رمان اسکار وایلد.' },
    { id: 28054, t: 'برادران کارامازوف', a: 'فیودور داستایفسکی', c: 'self', p: 800, d: 'ایمان، شک و معنای رنج؛ آخرین شاهکار داستایفسکی.' },
    { id: 5200, t: 'مسخ', a: 'فرانتس کافکا', c: 'self', p: 80, d: 'مردی که یک صبح حشره بیدار شد؛ بیگانگی انسان مدرن.' },
    { id: 1727, t: 'اودیسه', a: 'هومر', c: 'self', p: 550, d: 'سفر ده‌ساله اولیس به خانه؛ اسطوره بازگشت و هویت.' },
    { id: 2435, t: 'مادام بوواری', a: 'گوستاو فلوبر', c: 'self', p: 430, d: 'رویاهای رمانتیک و واقعیت پوچ زندگی بورژوایی.' },
    { id: 25344, t: 'حرف سرخ', a: 'ناتانیل هاثورن', c: 'self', p: 380, d: 'گناه، شرم و قضاوت اجتماعی در بوستون قرن هفدهم.' },
    { id: 768, t: 'بلندی‌های بادگیر', a: 'امیلی برونته', c: 'self', p: 340, d: 'عشق سوزان و نفرت؛ تنها رمان امیلی برونته.' },
    { id: 1260, t: 'جین ایر', a: 'شارلوت برونته', c: 'self', p: 500, d: 'دختری یتیم و سرسخت در جستجوی استقلال و عشق.' },
    { id: 98, t: 'داستان دو شهر', a: 'چارلز دیکنز', c: 'self', p: 450, d: 'لندن و پاریس در آتش انقلاب؛ فداکاری و رستگاری.' },
    { id: 2701, t: 'موبی دیک', a: 'هرمان ملویل', c: 'self', p: 620, d: 'وسواس ناخدا اهب و نهنگ سفید؛ نبرد انسان با سرنوشت.' },
    { id: 1998, t: 'چنین گفت زرتشت', a: 'فریدریش نیچه', c: 'self', p: 330, d: 'ابر انسان و بازگشت ابدی؛ کتابی برای همه و هیچ‌کس.' },
    { id: 34901, t: 'درباره آزادی', a: 'جان استوارت میل', c: 'self', p: 180, d: 'دفاع کلاسیک از آزادی فرد در برابر قدرت جامعه و سنت.' },
    { id: 43, t: 'دکتر جکیل و آقای هاید', a: 'رابرت لویی استیونسن', c: 'self', p: 110, d: 'دو چهره یک انسان؛ خیر و شر درون ما.' },
    { id: 70091, t: 'شش تأمل متافیزیکی', a: 'رنه دکارت', c: 'self', p: 120, d: 'می‌اندیشم، پس هستم؛ بنیاد فلسفه مدرن.' },
    { id: 1397, t: 'ویرانه‌ها؛ تأملی بر انقلاب امپراتوری‌ها', a: 'کنستانتن ولنی', c: 'self', p: 150, d: 'چرا امپراتوری‌ها سقوط می‌کنند؟ درسی از تاریخ برای امروز.' },
    { id: 2600, t: 'جنگ و صلح', a: 'لئو تولستوی', c: 'self', p: 1300, d: 'حماسه روسیه در برابر ناپلئون؛ زندگی، جنگ و معنای تاریخ.' },
    { id: 1399, t: 'آنا کارنینا', a: 'لئو تولستوی', c: 'self', p: 850, d: 'عشق، خانواده و معنای زندگی در روسیه تزاری؛ شاهکار تولستوی.' },
    { id: 205, t: 'والدن', a: 'هنری دیوید تورو', c: 'calm', p: 330, d: 'دو سال زندگی ساده در کلبه جنگلی؛ بازگشت به طبیعت و خویشتن.' },
    { id: 7164, t: 'گیتانجالی', a: 'رابیندرانات تاگور', c: 'calm', p: 110, d: 'سرودهای شاعرانه برنده نوبل؛ دعاهایی برای آرامش روزانه.' },
    { id: 128, t: 'قصه‌های هزار و یک شب', a: 'ترجمه اندرو لنگ', c: 'calm', p: 450, d: 'شب‌های شهرزاد؛ قصه پشت قصه برای شب‌های آرام.' },
    { id: 1342, t: 'غرور و تعصب', a: 'جین آستن', c: 'calm', p: 430, d: 'عشق و غرور در انگلستان آستن؛ خواندنی آرام و لذت‌بخش.' },
    { id: 45, t: 'آنِ شرلی در گرین گیبلز', a: 'لوسی مود مونتگمری', c: 'calm', p: 420, d: 'دختری خیال‌پرداز در جزیره‌ای سبز؛ گرما و امید.' },
    { id: 113, t: 'باغ رازآلود', a: 'فرانسیس هادسن برنت', c: 'calm', p: 300, d: 'باغی بسته و دختری تنها؛ داستان التیام و رشد.' },
    { id: 1448, t: 'هایدی', a: 'یوهانا اشپیری', c: 'calm', p: 250, d: 'دختر بچه‌ای در کوه‌های آلپ؛ سادگی و مهربانی.' },
    { id: 1450, t: 'پولیانا', a: 'النور پورتر', c: 'calm', p: 280, d: 'بازی خوشحالی پولیانا؛ دیدن نیمه پر لیوان.' },
    { id: 71157, t: 'جستارهایی در بودیسم ذن', a: 'دایستسو تیتارو سوزوکی', c: 'calm', p: 250, d: 'آشنایی عمیق با ذن و آرامش ذهن شرقی.' },
    { id: 10740, t: 'راه آرامش', a: 'جیمز آلن', c: 'calm', p: 90, d: 'رساله کوتاهی برای زندگی آرام و متعادل.' },
    { id: 8105, t: 'تخیل‌ها و رؤیاها', a: 'جرج ویلیام راسل', c: 'calm', p: 140, d: 'جستارهایی شاعرانه درباره معنویت و سکوت درونی.' },
    { id: 65987, t: 'قدرت و چگونگی به‌دست‌آوردنش', a: 'اویگن ساندو', c: 'sport', p: 150, d: 'پدر بدنسازی مدرن؛ اصول تمرین قدرتی از پیشگام آن.' },
    { id: 36557, t: 'چگونه قوی شویم و قوی بمانیم', a: 'ویلیام بلایکی', c: 'sport', p: 120, d: 'راهنمای کلاسیک عضله‌سازی با وزنه در خانه.' },
    { id: 13574, t: 'همیشه متناسب بمان', a: 'والتر کمپ', c: 'sport', p: 180, d: 'حفظ سلامت، قدرت و کارایی؛ برنامه روزانه ورزشکار.' },
    { id: 56398, t: 'تمرین عملی ورزش‌ها', a: 'ویرایش جیمز', c: 'sport', p: 250, d: 'دو، پیاده‌روی، قایقرانی، کشتی، بوکس و همه رشته‌های ورزشی.' },
    { id: 56584, t: 'تمرین روزانه', a: 'ای. اف. بنسون و یوستاس مایلز', c: 'sport', p: 110, d: 'برنامه روزانه تمرین برای بدن سالم و آماده.' },
    { id: 19208, t: 'سرزندگی برتر', a: 'برنار مک‌فادن', c: 'sport', p: 200, d: 'فلسفه سلامت مک‌فادن؛ ورزش، غذا و زندگی پرنشاط.' },
    { id: 46, t: 'کریسمس کارول', a: 'چارلز دیکنز', c: 'growth', p: 110, d: 'اسکروج خسیس و شب کریسمس؛ داستان تغییر قلب در یک شب.' },
    { id: 55, t: 'جادوگر شگفت‌انگیز اوز', a: 'ال. فرانک باوم', c: 'growth', p: 160, d: 'دروتی و سه همسفرش؛ مغز، قلب و شجاعت را از قبل داشتند.' },
    { id: 164, t: 'بیست هزار فرسنگ زیر دریا', a: 'ژول ورن', c: 'growth', p: 450, d: 'کاپیتان نمو و ناتیلوس؛ علم و ماجراجویی زیر اقیانوس.' },
    { id: 1257, t: 'سه تفنگدار', a: 'الکساندر دوما', c: 'growth', p: 650, d: 'دارتانیان و سه دوستش؛ رفاقت و شعار «همه برای یکی، یکی برای همه».' },
    { id: 203, t: 'کلبه عمو تام', a: 'هریت بیچر استو', c: 'growth', p: 550, d: 'رمانی که وجدان یک ملت را بیدار کرد؛ انسانیت در برابر ستم.' },
    { id: 6133, t: 'ماجراهای لیوپن، دزد نجیب‌زاده', a: 'موریس لوبلان', c: 'growth', p: 300, d: 'دزد نجیب‌زاده‌ای که از پلیس هم زیرک‌تر است؛ بازی ذهن و حیله.' },
    { id: 139, t: 'گم‌شده جهان', a: 'آرتور کانن دویل', c: 'growth', p: 250, d: 'سفر به فلات گمشده دایناسورها؛ ماجراجویی علمی کلاسیک.' },
    { id: 558, t: 'سی‌ونه گام', a: 'جان باکن', c: 'growth', p: 130, d: 'مردی متهم به قتل، در تعقیب جاسوس‌ها در اسکاتلند؛ سرعت و هوش بقا.' },
    { id: 60, t: 'اسکارلت پیمپرنل', a: 'بارونس اموسکا اورتسی', c: 'growth', p: 350, d: 'نجات اشراف از گیوتین انقلاب فرانسه با حیله و شجاعت.' },
    { id: 1259, t: 'بیست سال بعد', a: 'الکساندر دوما', c: 'growth', p: 600, d: 'ادامه سه تفنگدار؛ چهار دوست قدیمی بار دیگر به میدان می‌آیند.' },
    { id: 829, t: 'سفرهای گالیور', a: 'جاناتان سوییفت', c: 'self', p: 330, d: 'سفر به سرزمین لی‌لی‌پوت و یاهوها؛ هجای تند جامعه و انسان.' },
    { id: 155, t: 'ماه سنگ', a: 'ویلکی کالینز', c: 'self', p: 480, d: 'الماس هندی نفرین‌شده و راز خانوادگی؛ پدرخوانده داستان‌های معمایی.' },
    { id: 35, t: 'ماشین زمان', a: 'اچ. جی. ولز', c: 'self', p: 120, d: 'مسافری به سال ۸۰۲۷۰۱؛ آینده تاریک انسان دوپاره.' },
    { id: 64317, t: 'گتسبی بزرگ', a: 'اف. اسکات فیتزجرالد', c: 'self', p: 180, d: 'رویای آمریکایی و عشق ازدست‌رفته در مهمانی‌های پرزرق‌وبرق.' },
    { id: 110, t: 'تس دوربروییل‌ها', a: 'توماس هاردی', c: 'self', p: 450, d: 'زن جوانی میان سنت، عشق و بی‌عدالتی؛ تراژدی ماندگار هاردی.' },
    { id: 5230, t: 'مرد نامرئی', a: 'اچ. جی. ولز', c: 'self', p: 130, d: 'دانشمندی نامرئی و قدرت بی‌حد؛ خطر قدرت بدون اخلاق.' },
    { id: 175, t: 'شبح اپرا', a: 'گاستون لورو', c: 'self', p: 350, d: 'شبحی در زیر اپرای پاریس؛ عشق، موسیقی و هویت پنهان.' },
    { id: 541, t: 'سن بی‌گناهی', a: 'ایدیت وارتون', c: 'self', p: 350, d: 'عشق خاموش در نیویورک اشرافی؛ هزینه سنت و سکوت.' },
    { id: 159, t: 'جزیره دکتر مورو', a: 'اچ. جی. ولز', c: 'self', p: 180, d: 'آزمایش‌های عجیب روی جزیره‌ای دورافتاده؛ مرز انسان و حیوان.' },
    { id: 284, t: 'خانه شادی', a: 'ایدیت وارتون', c: 'self', p: 400, d: 'لی‌لی بارت و سقوط اجتماعی در نیویورک؛ قیمت زیبایی و جاه‌طلبی.' },
    { id: 4517, t: 'ایتان فروم', a: 'ایدیت وارتون', c: 'self', p: 170, d: 'عشق ممنوع در زمستان نیوانگلند؛ سکوت، حسرت و انتخاب‌های تلخ.' },
    { id: 3207, t: 'لویاتان', a: 'توماس هابز', c: 'self', p: 600, d: 'قرارداد اجتماعی و چرایی دولت از دیدگاه هابز.' },
    { id: 1228, t: 'خاستگاه گونه‌ها', a: 'چارلز داروین', c: 'self', p: 550, d: 'نظریه تکامل؛ انقلابی که نگاه انسان به خودش را عوض کرد.' },
    { id: 1952, t: 'کاغذدیواری زرد', a: 'شارلوت پرکینز گیلمن', c: 'self', p: 90, d: 'زنی در اتاقی کاغذدیواری‌دار؛ روایتی تیز از روان و جامعه.' },
    { id: 2147, t: 'آثار ادگار آلن پو (جلد اول)', a: 'ادگار آلن پو', c: 'self', p: 300, d: 'داستان‌های ترسناک و معمایی پدر ژانر وحشت مدرن.' },
    { id: 10007, t: 'کارمیلا', a: 'جوزف شریدن لوفانو', c: 'self', p: 200, d: 'خون‌آشام زن و رازهای گوتیک؛ پیش از دراکولا نوشته شد.' },
    { id: 36, t: 'جنگ دنیاها', a: 'اچ. جی. ولز', c: 'self', p: 300, d: 'حمله مریخی‌ها به زمین؛ غرور بشر زیر ذره‌بین.' },
    { id: 135, t: 'بینوایان', a: 'ویکتور هوگو', c: 'self', p: 1200, d: 'ژان والژان و ژاور؛ رستگاری، فقر و عشق در پاریس انقلابی.' },
    { id: 145, t: 'میدل‌مارچ', a: 'جرج الیوت', c: 'self', p: 750, d: 'زندگی مردم یک شهر انگلیسی؛ روان‌شناسی عمیق شخصیت‌ها.' },
    { id: 7256, t: 'هدیه مغ‌ها و قصه‌های اُ. هنری', a: 'اُ. هنری', c: 'calm', p: 250, d: 'قصه‌های کوتاه نغز با پایان‌های غافلگیرکننده و شیرین.' },
    { id: 1513, t: 'رومئو و ژولیت', a: 'ویلیام شکسپیر', c: 'calm', p: 180, d: 'عشق دو نوجوان از دو خاندان دشمن؛ تراژدی ماندگار شکسپیر.' },
    { id: 41, t: 'افسانه مرد خواب‌آلود', a: 'واشینگتن اروینگ', c: 'calm', p: 60, d: 'ایکاباد کرین و سوار بی‌سر؛ قصه شب کلاسیک.' },
    { id: 146, t: 'پرنسس کوچک', a: 'فرانسیس هادسن برنت', c: 'calm', p: 200, d: 'سارا که در سختی هم پرنسس می‌ماند؛ کرامت و امید.' },
    { id: 4276, t: 'شمال و جنوب', a: 'الیزابت گسکل', c: 'calm', p: 500, d: 'برخورد جنوب اشرافی و شمال صنعتی؛ عشق و تغییر.' },
    { id: 2641, t: 'اتاقی با منظره', a: 'ای. ام. فورستر', c: 'calm', p: 300, d: 'سفر به ایتالیا و بیداری احساسات لوسی؛ رها از قالب‌های خشک.' },
    { id: 778, t: 'پنج بچه و آن', a: 'ای. نس‌بیت', c: 'calm', p: 220, d: 'بچه‌هایی که آرزوهایشان از موجود ماسه‌ای بیرون می‌آید.' },
    { id: 67979, t: 'قصر آبی', a: 'لوسی مود مونتگمری', c: 'calm', p: 320, d: 'والنسی و فرار به جزیره‌ای رویایی؛ شجاعت شروع دوباره.' },
    { id: 157, t: 'بابا لنگ‌دراز', a: 'جین وبستر', c: 'calm', p: 160, d: 'نامه‌های جودی ابوت به نیکوکار ناشناسش؛ شیرین و امیدبخش.' },
    { id: 2591, t: 'قصه‌های برادران گریم', a: 'یاکوب و ویلهلم گریم', c: 'calm', p: 300, d: 'سیندرلا و سفیدبرفی؛ قصه‌هایی که کودکی نسل‌ها را ساختند.' },
    { id: 16389, t: 'آوریل افسون‌شده', a: 'الیزابت فون آرنیم', c: 'calm', p: 250, d: 'چهار زن و یک ویلای ایتالیایی؛ تعطیلاتی برای رهایی و آرامش.' },
    { id: 7166, t: 'خانه و جهان', a: 'رابیندرانات تاگور', c: 'calm', p: 250, d: 'رمانی درباره عشق، سرزمین و هویت در بنگال استعماری.' },
    { id: 394, t: 'کرنفورد', a: 'الیزابت گسکل', c: 'calm', p: 280, d: 'زنان تنها شهری کوچک؛ طنز لطیف و گرمای انسانی.' },
    { id: 16, t: 'پیتر پن', a: 'جیمز بری', c: 'calm', p: 180, d: 'پسری که بزرگ نمی‌شود و پرواز به ناکجاآباد.' },
    { id: 1441, t: 'داستان یک مزرعه آفریقایی', a: 'الیو شراینر', c: 'calm', p: 300, d: 'دخترکی تنها در مزرعه‌ای آفریقایی؛ جستجوی معنا در سکوت دشت.' },
  ];
  const BOOK_SUMS = {
    'عادت‌های اتمی': 'کتاب با یک ایده ساده شروع می‌شود: پیشرفت یک‌درصدی روزانه، در طول یک سال شما را ده‌ها برابر به جلو می‌برد. کلیر تأکید می‌کند به‌جای هدف‌های بزرگ و دور، روی «سیستم‌های روزانه» تمرکز کنیم؛ چون هویت ما از کارهای تکراری هر روزمان ساخته می‌شود، نه از حرف‌های انگیزشی.\n\nچهار قانون ساخت عادت در کتاب: عادت را آشکار کن، جذاب کن، آسان کن و رضایت‌بخش کن. برای ترک عادت بد هم دقیقاً برعکس عمل کن: پنهانش کن، بی‌جذابیتش کن، انجامش را سخت کن و لذتش را بگیر.\n\nدر بخش‌های پایانی، نقش محیط، عادت‌های جمعی و دوره «دره ناامیدی» توضیح داده می‌شود؛ همان فاصله‌ای که با وجود تلاش هنوز نتیجه دیده نمی‌شود. پیام اصلی کتاب این است: آدم‌های موفق کارهای خسته‌کننده را بیشتر تکرار می‌کنند، نه اینکه بااستعدادتر باشند.',
    'قدرت عادت': 'داهیگ با داستان شرکت آلومینیوم و مربی فوتبال، چرخه سه‌مرحله‌ای هر عادت را نشان می‌دهد: نشانه، روتین و پاداش. مغز برای صرفه‌جویی در انرژی، رفتارها را خودکار می‌کند و ما بدون اینکه متوجه باشیم همان چرخه را هر روز تکرار می‌کنیم.\n\nخبر خوب کتاب این است که برای تغییر عادت لازم نیست «میل» را عوض کنیم؛ کافی است روتین را با رفتاری جدید جایگزین کنیم و همان نشانه و پاداش را نگه داریم. عادت‌های کلیدی مثل ورزش یا مرتب‌کردن تخت، زنجیره‌ای از عادت‌های خوب دیگر را هم با خودشان می‌آورند.\n\nفصل‌های پایانی درباره قدرت عادت‌های جمعی در سازمان‌ها و جنبش‌های اجتماعی است و اینکه چطور اراده، مثل عضله، با تمرین قوی‌تر می‌شود ولی با بی‌خوابی و خستگی تحلیل می‌رود.',
    'اثر مرکب': 'دارن هاردی نشان می‌دهد موفقیت‌های بزرگ از انتخاب‌های کوچک روزانه ساخته می‌شوند؛ همان انتخاب‌هایی که به‌تنهایی بی‌اثر به نظر می‌رسند. اگر هر روز فقط کمی بهتر شویم، اثر مرکب در چند ماه نتیجه‌ای چشمگیر می‌سازد.\n\nکتاب سه مفهوم را محور قرار می‌دهد: انتخاب‌هایت، نوسان‌ها (تلاش‌های لحظه‌ای مثبت یا منفی) و شتاب؛ وقتی تلاش‌های کوچک مدتی ادامه پیدا کند، خودبه‌خود شتاب می‌گیرد و کار آسان‌تر می‌شود.\n\nپیام عملی اثر مرکب این است: مسئولیت کامل را بپذیر، پیشرفت را ردیابی کن، و مهم‌تر از همه وقتی از مسیر خارج شدی سریع برگرد؛ چون یک لغزش کوچک اگر تکرار شود همان اثر مرکب را برعکس می‌سازد.',
    'باشگاه پنج صبحی‌ها': 'رابین شارما داستان کارآفرینی فرسوده را روایت می‌کند که با یک مربی مرموز آشنا می‌شود و یاد می‌گیرد صبح‌ها ساعت پنج بیدار شود. ایده مرکزی کتاب، «پیروزی بر صبح» است: هر کس بر صبحش پیروز شود، روزش را هم برده است.\n\nروتین مشهور کتاب ۲۰/۲۰/۲۰ است: بیست دقیقه اول حرکت و ورزش، بیست دقیقه دوم برنامه‌ریزی و تمرکز روی مهم‌ترین کارها، و بیست دقیقه سوم یادگیری و مطالعه عمیق. شارما این یک ساعت را «تاج صبح» می‌نامد.\n\nکتاب همچنین از چهار امپراتوری درونی حرف می‌زند: ذهنیت، قلب، سلامت و روح؛ و می‌گوید ساعت ۵ صبح زمانی است که هر چهارتاشان تغذیه می‌شوند. لحن کتاب داستانی و انگیزشی است و برای شروع عادت سحرخیزی بسیار الهام‌بخش است.',
    'ذهنیت': 'کارول دوک، روان‌شناس دانشگاه استنفورد، بعد از سال‌ها پژوهش روی دانش‌آموزان و ورزشکاران به دو ذهنیت رسید: ذهنیت ثابت که باور دارد توانایی یک موهبت ذاتی است، و ذهنیت رشدی که باور دارد توانایی با تلاش ساخته می‌شود.\n\nافراد با ذهنیت ثابت از چالش فرار می‌کنند، چون شکست را حکم نهایی درباره استعدادشان می‌دانند؛ اما افراد رشدی چالش را فرصت یادگیری می‌بینند و از تلاش دست نمی‌کشند. دوک نشان می‌دهد حتی تحسین‌کردن («تو باهوشی») می‌تواند ذهنیت ثابت بسازد، درحالی‌که تحسین فرایند و تلاش، ذهنیت رشدی می‌سازد.\n\nپیام کاربردی کتاب: جمله «من در این کار بد هستم» را با «هنوز در این کار بد هستم» جایگزین کن؛ همین یک کلمه، دریچه‌ای برای یادگیری باز می‌کند.',
    'عمیق کار کن': 'کال نیوپورت استدلال می‌کند توانایی تمرکز عمیق بدون حواس‌پرتی، هم کمیاب شده و هم ارزشمندتر از قبل است. او کار عمیق را «فعالیت‌های حرفه‌ای که در حالت تمرکز کامل انجام می‌شوند» می‌داند؛ کاری که خروجی‌اش را نمی‌شود به‌راحتی در شبکه‌های اجتماعی کپی کرد.\n\nکتاب چهار قاعده عملی دارد: عمیق کار کن (بلوک‌های زمانی مشخص بساز)، یکنواختی را بپذیر (حواس‌پرتی‌های کوچک را حذف کن)، به شبکه‌های اجتماعی نه بگو، و کسالت را تمرین کن تا مغزت بدون گوشی آرام بگیرد.\n\nدر نهایت نیوپورت می‌گوید کار عمیق فقط بهره‌وری نیست؛ رضایت عمیقی هم می‌آورد که کارهای سطحی و پراکنده هرگز نمی‌دهند.',
    'هنر جنگ': 'سون تزو، ژنرال چینی قرن‌ها پیش از میلاد، کتابی کوتاه اما جاودانه درباره استراتژی نوشت که تا امروز در مدیریت و کسب‌وکار هم خوانده می‌شود. اصل محوری آن ساده است: بهترین پیروزی، جنگی است که اصلاً رخ نمی‌دهد؛ چون فرمانده ماهر با کمترین هزینه به هدفش می‌رسد.\n\nفصل‌های کتاب به پنج عامل پیروزی اشاره دارد: اخلاق و فرماندهی، آسمان و زمین (زمان و مکان)، فرمانده، انضباط و روش. معروف‌ترین جمله‌اش هم همین است: «اگر خودت را بشناسی و دشمنت را بشناسی، در صد نبرد پیروز می‌شوی.»\n\nدرس امروزی کتاب برای زندگی شخصی و کاری: قبل از هر تصمیم مهم، میدان، منابع و رقیب را دقیق بشناس و ساده‌ترین مسیر پیروزی را انتخاب کن.',
    'قانون ۸۰/۲۰': 'اصل پارتو می‌گوید در بیشتر حوزه‌های زندگی، حدود ۲۰ درصد علت‌ها ۸۰ درصد نتایج را تولید می‌کنند: ۲۰ درصد مشتری‌ها ۸۰ درصد سود را می‌آورند، ۲۰ درصد تلاش‌ها ۸۰ درصد پیشرفت را می‌سازند.\n\nریچارد کخ توضیح می‌دهد که بیشتر ما انرژی‌مان را روی ۸۰ درصد کم‌اثر پخش می‌کنیم. راه‌حل او سخت است ولی ساده: آن ۲۰ درصد حیاتی را پیدا کن، بقیه را حذف یا واگذار کن، و زندگی‌ات را حول همان ۲۰ درصد بچین.\n\nکتاب پر از مثال از کسب‌وکار و زندگی شخصی است و تمرین‌های عملی برای شناسایی «۲۰ درصد خاص خودت» دارد؛ از مدیریت زمان و پول تا روابط و سلامت.',
    'آناتومی تمرین قدرتی': 'دلاویه با تصویرهای دقیق آناتومیک نشان می‌دهد هر حرکت قدرتی کدام عضله‌ها را درگیر می‌کند و فرم درست اجرا چیست. کتاب برای مبتدی و حرفه‌ای هر دو راهنما دارد: از عضلات پا و باسن تا سینه، پشت و بازو.\n\nپیام مرکزی آناتومی تمرین این است: وزنه سنگین بدون فرم درست، نه‌تنها نتیجه نمی‌دهد بلکه آسیب می‌زند. شناخت عضله هدف، دامنه حرکتی و سرعت اجرا، کیفیت تمرین را چند برابر می‌کند.\n\nبخش‌های پایانی به برنامه‌ریزی تمرین، اصل اضافه‌بار تدریجی و گرم‌کردن و سردکردن اختصاص دارد؛ یعنی همان چیزهایی که بدن‌سازی را از «ورزش‌کردن اتفاقی» به یک پیشرفت مهندسی‌شده تبدیل می‌کند.',
    'دایرةالمعارف پرورش اندام': 'آرنولد شوارتزنگر، هفت‌بار قهرمان مستر المپیا، در این کتاب مرجع جامع تجربه‌اش را از بدنسازی مدرن آورده است: تمرین، تغذیه، برنامه‌ریزی و ذهنیت یک بدن‌ساز حرفه‌ای.\n\nکتاب برای هر گروه عضلانی، حرکت‌های پایه و پیشرفته را با توضیح قدم‌به‌قدم و تصویر آموزش می‌دهد و برنامه‌های تمرینی نمونه برای سطوح مختلف ارائه می‌کند. بخش تغذیه روی پروتئین کافی و کالری متناسب با هدف تمرکز دارد.\n\nنکته مهم کتاب برای خواننده امروزی: بدن‌سازی فقط عضله نیست؛ نظم روزانه، خواب، بازیابی و تصویر ذهنی روشن از هدف، همان‌قدر مهم‌اند که وزنه‌زدن.',
    'متولد شده برای دویدن': 'کریستوفر مک‌دوگل در این کتاب ماجراجویانه به قبایل تاراهومارا در کوه‌های مکزیک سفر می‌کند؛ مردمی که بدون کفش‌های مدرن، ده‌ها کیلومتر می‌دوند و تقریباً آسیب هم نمی‌بینند.\n\nاو استدلال می‌کند بدن انسان برای دویدن استقامتی تکامل یافته: تاندون آشیل، غده‌های عرق و تعادل سر هنگام دویدن. انقلاب کفش‌های پاشنه‌دار مدرن، به‌جای کمک، الگوی فرود پا را خراب کرده و آسیب زانو و پا را بیشتر کرده است.\n\nپیام کتاب انگیزشی است: دویدن باید لذت باشد، نه شکنجه. با ریتم آرام، گام کوتاه و شادی حرکت شروع کن و بدن خودش راه را یاد می‌گیرد.',
    'راهنمای تغذیه ورزشکاران': 'نانسی کلارک، متخصص تغذیه ورزشی، سوخت‌رسانی بدن ورزشکار را به زبان ساده و عملی توضیح می‌دهد: چه چیزی، چه‌وقت و چقدر بخوریم تا انرژی تمرین کامل شود و ریکاوری سریع‌تر شود.\n\nقاعده‌های اصلی کتاب: قبل از تمرین، وعده‌ای سبک و کربوهیدراتی؛ بعد از تمرین، ترکیب پروتئین و کربوهیدرات برای بازسازی عضله؛ و در طول روز، آب کافی پیش از احساس تشنگی.\n\nکتاب برای هر ورزش (دویدن، دوچرخه، شنا، وزنه) توصیه جداگانه دارد و به اشتباه‌های رایج مثل حذف کامل کربوهیدرات یا کافی‌نخوردن پروتئین می‌پردازد.',
    'راهنمای کامل کشش و انعطاف‌پذیری': 'کریستوفر نوریس راهنمای کاملی از کشش‌های درست برای گروه‌های مختلف عضلانی ارائه می‌دهد و تفاوت کشش پویا (قبل از تمرین) و ایستا (بعد از تمرین) را روشن می‌کند.\n\nپیام اصلی کتاب پیشگیری است: بیشتر گرفتگی‌ها و آسیب‌های ورزشی از عضله‌های سفت و کوتاهی می‌آیند که نادیده گرفته شده‌اند. روزانه فقط ده دقیقه کشش اصولی می‌تواند دامنه حرکتی را بهتر و درد را کمتر کند.\n\nکتاب برای هر حرکت، مدت نگه‌داشتن کشش، اشتباه‌های رایج و نسخه تعدیل‌شده برای افراد مبتدی را هم توضیح می‌دهد.',
    'یوگا برای مبتدیان': 'این راهنمای مصور دی‌کی، یوگا را بدون شعارهای پیچیده از پایه آموزش می‌دهد: تنفس درست، گرم‌کردن، حرکات تعادلی و کششی مناسب کسی که تازه شروع کرده است.\n\nساختار کتاب قدم‌به‌قدم است؛ هر حرکت با تصویر و توضیح ساده آمده تا در خانه و بدون مربی هم بتوانی تمرین کنی. تأکید اصلی روی هماهنگی تنفس و حرکت و گوش‌دادن به بدن است، نه رقابت با دیگران.\n\nبرای شروع، روزانه ۱۵ دقیقه کافی است؛ کتاب برنامه هفته اول را هم پیشنهاد می‌دهد تا عادت به‌آرامی ساخته شود.',
    'قدرت اکنون': 'اکهارت توله می‌گوید بیشتر رنج انسان از «ذهن» می‌آید: ذهنی که مدام گذشته را مرور و آینده را پیش‌بینی می‌کند و ما را از تنها زمانی که واقعاً داریم، یعنی اکنون، جدا می‌کند.\n\nاو خواننده را دعوت می‌کند ناظر افکارش شود، نه اسیرشان؛ یعنی افکار را ببیند ولی خود را با آن‌ها یکی نداند. حضور در لحظه حال، از نظر توله، دروازه رهایی از اضطراب و نشخوار ذهنی است.\n\nتمرین‌های کتاب ساده‌اند: مکث‌های آگاهانه در روز، توجه به تنفس و حس بدن، و مشاهده بدون قضاوت. کتاب لحنی شاعرانه و آرام دارد و بیشتر از آن‌که آموزش بدهد، دعوت به تجربه می‌کند.',
    'هرجا می‌روی، همان‌جایی': 'جان کابات-زین، بنیان‌گذار برنامه معروف کاهش استرس مبتنی بر ذهن‌آگاهی، نشان می‌دهد لازم نیست برای آرامش به کوه و خلوتگاه برویم؛ ذهن‌آگاهی یعنی در هرجایی که هستیم، کاملاً حاضر باشیم.\n\nتمرین‌های کتاب از مراقبه نشستن و اسکن بدن تا غذاخوردن آگاهانه و پیاده‌روی ذهن‌آگاهانه را شامل می‌شود. کابات-زین تأکید می‌کند ذهن‌آگاهی یک تکنیک آرام‌سازی نیست؛ شیوه‌ای برای دیدن واقعیت همان‌طور که هست، بدون جنگ با آن است.\n\nاین کتاب برای کسی خوب است که زندگی شلوغ دارد و می‌خواهد در دل همان شلوغی، آرامش را تمرین کند.',
    'کلید آرامش': 'رایان هالیدی در این کتاب از فیلسوفان رواقی مثل سنکا و مارکوس اورلیوس تا هنرمندان امروز مثال می‌زند تا نشان دهد «سکون» یک مهارت است، نه یک استعداد ذاتی.\n\nاو سکون را در سه بخش بررسی می‌کند: سکون ذهن، سکون روح و سکون بدن؛ و برای هرکدام تمرین‌هایی مثل دوری صبحگاهی از گوشی، سکوت روزانه و طبیعت‌گردی پیشنهاد می‌دهد.\n\nپیام مرکزی کتاب در دنیای پرهیاهو این است: کسی که می‌تواند مکث کند و واکنش نشان ندهد، تقریباً در هر میدانی برنده است.',
    'آرامش در هر قدم': 'تیک نات هان، راهب ذن ویتنامی، ذهن‌آگاهی را به ساده‌ترین کارهای روزانه می‌آورد: قدم‌زدن، غذاخوردن، چای‌نوشیدن و حتی لبخندزدن.\n\nاو می‌گوید هر قدم می‌تواند مراقبه باشد اگر با آگاهی برداشته شود؛ لازم نیست صبر کنی تا به مقصد آرامش برسی، آرامش در خود مسیر است. جمله معروفش این است که وقتی راه می‌روی، راه برو؛ وقتی می‌خوری، بخور.\n\nکتاب پر از گاتهاها (شعرهای کوتاه تمرینی) است که می‌توانی در طول روز زیر لب تکرارشان کنی تا به لحظه حال برگردی.',
    'هنر شادکامی': 'این کتاب گفتگوهای دالایی لاما با روان‌پزشک هاوارد کاتلر است که می‌پرسد: شادی از بیرون می‌آید یا ساخته می‌شود؟ پاسخ دالایی لاما این است که شادی پایدار یک مهارت درونی است.\n\nاو عواملی مثل مهربانی، بخشش، قدردانی و زندگی ساده را ستون‌های شادکامی می‌داند و در برابر آن، از مصرف‌زدگی و مقایسه‌کردن خود با دیگران انتقاد می‌کند.\n\nکتاب برای خواننده امروزی پر از مثال‌های روزمره است و نشان می‌دهد حتی در سختی هم می‌توان با تغییر نگرش، آرامش را حفظ کرد.',
    'مراقبه برای مبتدیان': 'این راهنمای تصویری دی‌کی، مراقبه را از صفر آموزش می‌دهد: جای مناسب، وضعیت بدن، توجه به تنفس و برگرداندن ذهن حواس‌پرت، بدون هیچ عرفان پیچیده‌ای.\n\nنویسندگان تمرین‌ها را کوتاه نگه داشته‌اند؛ از پنج دقیقه شروع کن و هر هفته کمی اضافه‌اش کن. برای هر مشکل رایج مبتدی‌ها (خواب‌آلودگی، بی‌قراری، قضاوت خود) راه‌حل عملی آمده است.\n\nاگر همیشه می‌خواستی مراقبه را شروع کنی ولی نمی‌دانستی از کجا، این کتاب نقشه راه ساده و بدون استرس آن است.',
    'انسان در جستجوی معنا': 'ویکتور فرانکل، روان‌پزشک اتریشی، در اردوگاه‌های کار اجباری نازی‌ها همسر و خانواده‌اش را از دست داد، ولی زنده ماند تا معنای رنج را بفهمد. او در این کتاب تجربه اردوگاه و نظریه‌اش، لوگوتراپی (معنادرمانی) را کنار هم روایت می‌کند.\n\nفرانکل می‌گوید انسان حتی وقتی هیچ آزادی بیرونی ندارد، یک آزادی باقی می‌ماند: آزادی انتخاب نگرش نسبت به رنج. کسانی که «برای چه»ی زندگی داشتند، سختی‌ها را بیشتر تحمل کردند.\n\nبخش دوم کتاب به کاربرد لوگوتراپی در زندگی معمولی امروز می‌پردازد: کار معنادار، عشق و نگرش درست در برابر سرنوشت.',
    'تأملات': 'مارکوس اورلیوس، امپراتور فیلسوف روم، این یادداشت‌ها را برای خودش می‌نوشت، نه برای چاپ؛ و دقیقاً همین صداقت، کتاب را بعد از دو هزار سال زنده نگه داشته است.\n\nاو هر روز به خودش یادآوری می‌کند: بیشتر چیزها بیرون از کنترل ما هستند و تنها چیز واقعی، واکنش و قضاوت خودمان است. موانع در نگاه رواقی، مواد خام تمرین‌اند، نه دشمن.\n\nخواندن تأملات مثل داشتن یک مربی درونی است؛ کتابی که لازم نیست پشت سر هم خوانده شود، هر روز یک صفحه‌اش برای مرور و تمرین کافی است.',
    'وقتی نیچه گریست': 'اروین یالوم در این رمان، دیدار خیالی نیچه با یوزف برویر، پزشک وین را روایت می‌کند؛ جایی که فیلسوف بزرگ از ناامیدی و ترس از تنهایی رنج می‌برد و روان‌پزشک جوان باید درمانش کند.\n\nکتاب هم رمان است، هم کلاس فلسفه وجودی: آزادی، مسئولیت، اضطراب مرگ و ساخت معنای زندگی. گفتگوهای نیچه و برویر خواننده را وادار می‌کند به زندگی خودش نگاه کند.\n\nاگر به روان‌شناسی و فلسفه علاقه داری ولی کتاب‌های خشک دانشگاهی خسته‌ات می‌کنند، این رمان بهترین دروازه ورود است.',
    'خاطرات، رویاها، اندیشه‌ها': 'کارل یونگ در این زندگی‌نامه، سفر درونی خودش را شرح می‌دهد: کودکی، بحران‌های میانسالی، رویاها و نمادهایی که به ساختن نظریه «ناخودآگاه جمعی» و «خود» انجامیدند.\n\nیونگ می‌گوید انسان دو زندگی دارد: زندگی اجتماعی و نقاب‌هایش، و زندگی درونی و رویایی که باید شناخته شود. خودشناسی از دید او «فردیت‌یابی» است؛ یعنی شدنِ همان کسی که واقعاً هستیم.\n\nاین کتاب برای کسی است که می‌خواهد رویاهایش را جدی بگیرد و نشانه‌های ناخودآگاهش را بخواند.',
    'تئوری انتخاب': 'ویلیام گلسر می‌گوید بیشتر رفتارهای ما انتخاب‌اند، حتی وقتی فکر می‌کنیم مجبوریم. هر انسان یک «دنیای کیفیت» دارد؛ تصویری از چیزهایی که می‌خواهد و بر اساس آن رفتار می‌کند.\n\nبخش بزرگی از رنج روابط از اینجاست که می‌خواهیم دیگران را کنترل کنیم، درحالی‌که تنها چیزی که واقعاً در کنترل داریم رفتار خودمان است. گلسر به‌جای کنترل بیرونی، مسئولیت‌پذیری و انتخاب آگاهانه را پیشنهاد می‌دهد.\n\nپنج نیاز اساسی انسان در این نظریه: عشق و تعلق، قدرت، آزادی، تفریح و بقا. شناختن اینکه کدام نیاز در زندگی‌ات گرسنه مانده، نصف راه حل است.',
    'شش ستون عزت نفس': 'ناتانیل براندن عزت نفس را «اعتماد به توانایی فکرکردن و ارزشمنددانستن خود» تعریف می‌کند و می‌گوید این حس، پایه عملکرد در همه حوزه‌های زندگی است.\n\nشش ستون او: زندگی‌کردن آگاهانه، خودپذیری، خودمسئولیتی، ابراز وجود، زندگی هدفمند و انسجام شخصیت. هر ستون یک تمرین روزانه دارد، از مشاهده بدون قضاوت تا پذیرفتن پیامد انتخاب‌ها.\n\nکتاب به‌جای نصیحت کلی، برنامه عملی شش‌هفته‌ای می‌دهد تا عزت نفس را مثل یک عضله، تمرین‌به‌تمرین بسازی.',
    'هنر عشق ورزیدن': 'اریک فروم می‌گوید عشق «حس» نیست که به‌اتفاق بیفتد؛ هنر است که باید آموخته شود، مثل موسیقی یا نجاری. بیشتر آدم‌ها دنبال «دوست داشته شدن» هستند، نه یادگرفتن دوست‌داشتن.\n\nاز نظر فروم عشق بالغ چهار عنصر دارد: مراقبت، مسئولیت، احترام و شناخت. بدون شناخت واقعی طرف مقابل و بدون احترام به استقلال او، عشق به وابستگی و تملک تبدیل می‌شود.\n\nکتاب کوتاه و عمیق است و بیشتر از آن‌که درباره دیگران باشد، درباره بلوغ خودمان در رابطه حرف می‌زند.',
}
const FREE_SUMS = {
    3300: 'آدام اسمیت در شاهکار ۱۷۷۶ خود توضیح می‌دهد ثروت ملت‌ها از کجا می‌آید: تقسیم کار، که بهره‌وری را چند برابر می‌کند، و مبادله آزاد در بازار. مثال معروف سنجاق‌سازی او نشان می‌دهد حتی یک کار ساده، وقتی بین چند نفر تقسیم شود، تولید را دگرگون می‌کند.\n\nمفهوم «دست نامرئی» هم از همین کتاب است: هر کس دنبال نفع خودش است، ولی در بازار رقابتی نتیجه کارش به نفع همه تمام می‌شود. اسمیت هم‌زمان از دخالت‌های دولت در تجارت انتقاد می‌کند و پایه‌های اقتصاد مدرن را می‌نهد.',
    1232: 'ماکیاولی در «شهریار» بی‌پرده می‌نویسد فرمانروا برای حفظ قدرت چه باید بکند؛ فارغ از اخلاق‌های معمولی. مشهورترین نصیحت او این است که بهتر است مردم هم از تو بترسند و هم دوستت بدارند، ولی اگر مجبور شدی یکی را انتخاب کنی، ترس مطمئن‌تر است.\n\nکتاب در واقع راهنمای واقع‌گرایانه قدرت است: ثبات، انضباط و تصمیم سخت به‌موقع مهم‌تر از نیت خوب است. برای هر کسی که امروز رهبری، مدیریت یا مذاکره می‌کند، خواندنش آینه‌ای تکان‌دهنده است.',
    1661: 'شرلوک هولمز، کارآگاه خیابان بیکر، با مغزی تحلیلی و دوست وفادار، دکتر واتسن، پرونده‌هایی را حل می‌کند که پلیس در آن‌ها درمانده است. دوازده داستان این مجموعه، از رسوایی در بوهم تا پنج دانه پرتقال، هنر مشاهده جزئیات کوچک را آموزش می‌دهد.\n\nجان‍مایه کتاب فقط جنایت نیست؛ هولمز نشان می‌دهد داده‌های بی‌ربط در ذهن منظم به چه نتیجه‌ای می‌رسند. برای هر کسی که اهل حل مسئله است، این کتاب مدرسه‌ای کوچک از تفکر دقیق است.',
    236: 'موگلی، کودک انسان که گرگ‌ها بزرگش کرده‌اند، باید قانون جنگل را بیاموزد: احترام به بزرگ‌ترها، مراقبت از خانواده و پرهیز از شکار بی‌جا. بالو، خرس پیر دانا، و باگیرا، پلنگ سیاه باهوش، معلمان اویند.\n\nقصه‌های کتاب جنگل هرکدام پند اخلاقی روشنی دارند؛ از وفاداری تا خطر غرور. خواندن آن برای بزرگسال هم لذت‌بخش است، چون زیر پوست قصه‌های حیوانات، قوانین زندگی اجتماعی انسان آمده است.',
    74: 'تام سایر پسربچه بازیگوش شهر سنت پترزبورگ است که از مدرسه و کار فرار می‌کند، ولی دلش پاک است. مشهورترین صحنه کتاب «سفیدکاری حصار» است؛ جایی که تام به‌جای مجازات، کاری سخت را چنان جذاب نشان می‌دهد که بچه‌ها برای انجامش به او پول می‌دهند!\n\nماجراهای او با هاک، بکی تاچر و ماجرای غار، دنیای کودکی قرن نوزدهم را زنده می‌کند. مارک تواین در این کتاب همرزم ذهنی خواننده می‌شود: بچه‌ها شوخ و سرکش‌اند، ولی دنیای بزرگسال‌ها خشک و پرقانون است.',
    76: 'هاک فین، پسر ولگرد، از پدر بدترش فرار می‌کند و با جیم، برده فراری، روی رودخانه می‌سی‌سی‌پی سفر می‌کند. این سفر رودخانه‌ای، سفر بلوغ هاک هم هست: او کم‌کم یاد می‌گیرد وجدان خودش را بر قانون ناعادلانه جامعه ترجیح دهد.\n\nتواین در این رمان، جامعه جنوب آمریکا پیش از جنگ داخلی را بی‌رحمانه نقد می‌کند: نژادپرستی، خرافات و خشونت. هاک با لهجه ساده‌اش، عمیق‌ترین حرف‌های کتاب را می‌زند.',
    996: 'دن کیشوت، اشراف‌زاده‌ای که از خواندن رمان‌های جوانمردی دیوانه شده، با نیزه و زره زنگ‌زده به جنگ آسیا‌بان‌ها و غول‌های خیالی می‌رود. همسفرش سانچو پانزا، دهقانی عمل‌گرا، در کنار او واقعیت را نمایندگی می‌کند.\n\nاین رمان بزرگ را بنیان‌گذار رمان مدرن می‌دانند؛ چون هم خنده‌دار است و هم غمگین: آرمان‌خواهی دن کیشوت در برابر دنیای پراگماتیک سانچو. هر دو را دوست داریم و حق را به هیچ‌کدام کامل نمی‌دهیم.',
    514: 'زنان کوچک داستان چهار خواهر، مگ، جو، بث و ایمی است که در دوران جنگ داخلی آمریکا با مادرشان زندگی می‌کنند و هرکدام مسیر رشد خود را پیدا می‌کنند. جو، نویسنده پرشور، شخصیت محوری کتاب است.\n\nلوئیزا مای آلکات خودش را در جو گذاشته و نشان می‌دهد موفقیت با استعداد خام نمی‌آید؛ با کار روزانه، صبر و خودشناسی می‌آید. کتاب هنوز هم برای نوجوان‌ها و بزرگسال‌ها، راهنمای لطیف ساختن زندگی است.',
    120: 'جیم هاکینز، پسر نوجوان صاحب مهمانخانه، نقشه گنج جزیره را پیدا می‌کند و با کشتی «هیسپانیولا» راهی دریا می‌شود. لانگ جان سیلور، آشپز با پای چوبی و طناب سخنوری، هم راهنمای سفر اوست و هم دشمن مخفی کل ماجرا.\n\nاستیونسن با این رمان، ژانر ماجراجویی دزدان دریایی را اختراع کرد: نقشه گنج، طوطی روی شانه و «X» روی زمین، همه از این کتاب آمده‌اند.',
    1184: 'ادموند دانتس، دریانورد جوان بی‌گناه، با دسیسه رقیبان به زندان جزیره ایف فرستاده می‌شود و چهارده سال عمرش را آنجا می‌گذراند. در زندان از کشیش پیر، نقشه گنج و علم زندگی را می‌آموزد.\n\nوقتی آزاد می‌شود، با ثروتی افسانه‌ای و هویتی تازه، به‌عنوان کنت مونت‌کریستو برمی‌گردد تا تک‌تک دشمنانش را با صبر و هوش خودش مجازات کند. این رمان عظیم، مدرسه صبر و برنامه‌ریزی بلندمدت است.',
    1400: 'پیپ، پسر یتیم روستایی، از مردی ناشناس ثروتی به ارث می‌برد تا «آقا» شود. او در خانه خانم هاویشام، عروس پیر و تلخ‌کام، به استلا دل می‌بندد و خیال می‌کند این عشق و ثروت، خوشبختی است.\n\nاما کم‌کم می‌فهمد بزرگی واقعی در وفاداری و کار شرافتمندانه است، نه در لباس و عنوان. دیکنز در این رمان، از بلندپروازی تا تواضع، کامل‌ترین سفر بلوغ شخصیت در ادبیات انگلیسی را نوشته است.',
    132: 'سون تزو در سیزده فصل کوتاه، هنر جنگ را بدون خونریزی توضیح می‌دهد: بهترین فرمانده کسی است که دشمن را بدون نبرد شکست دهد. شناخت خود، دشمن، زمین و زمان، پنج ستون پیروزی اوست.\n\nجملات کتاب کوتاه و ماندگارند و تا امروز در مدیریت، ورزش و مذاکره به کار می‌روند. نسخه‌ای که این‌جا دانلود می‌کنی ترجمه کامل انگلیسی متن کلاسیک است.',
    20203: 'بنجامین فرانکلین، از چاپخانه‌چی فقیر تا چهره انقلاب آمریکا، در خودزندگی‌نامه‌اش نشان می‌دهد چطور با عادت‌های روزانه خودش را ساخت. او سیزده فضیلت مثل اعتدال، سکوت، نظم، دوراندیشی و فروتنی را فهرست کرد و هر هفته روی یکی با دفترچه تمرین می‌کرد.\n\nفرانکلین مدیریت زمان را با شعار «زمان را بکش، پول است» به سبک زندگی تبدیل کرد و حتی در زندان سیاسی هم برنامه روزانه‌اش را نگه می‌داشت. این کتاب هنوز هم بهترین نقشه خودسازی عملی از قرن هجدهم است.',
    2680: 'مارکوس اورلیوس، امپراتور روم، هر روز صبح به خودش یادآوری می‌کرد که بیشتر اتفاق‌ها بیرون از کنترل ما هستند و تنها بخش واقعی، واکنش ماست. این یادداشت‌های شخصی را هیچ‌وقت برای چاپ ننوشت؛ برای تمرین درونی خودش بود.\n\nاو در این کتاب با مرگ، شهرت، خیانت و خستگی از آدم‌ها روبه‌رو می‌شود و جوابش همیشه یکی است: کار امروزت را درست انجام بده، طبیعت را ببین، و از مردم آزرده نشو؛ چون همه در یک کشتی هستیم.',
    1497: 'سقراط در گفتگو با جوانان آتن، شهر آرمانی را می‌سازد تا عدالت را تعریف کند. از تمثیل غار افلاطون تا ایده «فیلسوف‌شاه»، کتاب جمهوری پر از تصویرهایی است که فلسفه غرب هنوز با آن‌ها فکر می‌کند.\n\nپرسش مرکزی کتاب ساده است: شهر و روح عادل چه شکلی‌اند؟ افلاطون معتقد است روح انسان سه بخش دارد و عدالت یعنی هر بخش سر جایش باشد.',
    2554: 'راسکولنیکوف، دانشجوی فقیر و مغرور، با نظریه‌ای پوچ که «آدم‌های غیرعادی حق دارند از قانون بگذرند» پیرزن رباخوار را می‌کشد؛ اما گناه، او را آرام نمی‌گذارد. بازرس پورفیری با پرسش‌های زیرکانه‌اش، او را قدم‌به‌قدم به اعتراف نزدیک می‌کند.\n\nسونیا، دختر جوانی که برای خانواده‌اش خودش را قربانی کرده، تنها کسی است که راسکولنیکوف را انسان می‌بیند. داستایفسکی در این رمان، روان آدمی را که میان غرور و وجدان گیر کرده، بی‌رحمانه و عاشقانه کالبدشکافی می‌کند.',
    84: 'ویکتور فرانکنشتاین، دانشجوی جوان ژنو، راز زندگی را پیدا می‌کند و موجودی عظیم می‌سازد؛ اما از ترس، او را رها می‌کند. هیولا که نام و خانواده‌ای ندارد، از انسان‌ها مهربانی می‌خواهد و فقط طرد و خشونت می‌گیرد.\n\nمری شلی فقط هیجده ساله بود که این رمان را نوشت؛ کتابی که هم زاد ژانر علمی‌تخیلی است و هم هشداری همیشگی درباره مسئولیت خالق در برابر ساخته‌اش.',
    174: 'دوریان گری، جوانی زیبا، آرزو می‌کند پرتره‌اش به‌جای او پیر شود. لرد هنری با حرف‌های وسوسه‌انگیزش او را به لذت پرستی می‌کشاند و دوریان کم‌کم چهره واقعی‌اش را در نقاشی می‌بیند؛ جایی که زشتی اخلاقی‌اش ثبت می‌شود.\n\nاسکار وایلد در تنها رمانش، زیبایی‌پرستی دوران ویکتوریا را به سخره می‌گیرد. پایان شوکه‌کننده کتاب هنوز هم یکی از مشهورترین پایان‌های ادبیات جهان است.',
    28054: 'در خانواده کارامازوف، پدر خودخواه و سه پسر با سه نگاه متفاوت به جهان زندگی می‌کنند: دیمیتری پرشور، ایوان روشنفکر و آلیوشا مهربان. وقتی پدر کشته می‌شود، هرکدام به‌طریقی در گناه شریک‌اند.\n\nداستایفسکی در این رمان، بزرگ‌ترین پرسش‌ها را مطرح می‌کند: خدا هست؟ اگر نیست همه‌چیز مجاز است؟ فصل «بازپرس بزرگ» از مشهورترین بخش‌های تاریخ ادبیات است.',
    5200: 'گرگور سامسا صبح یک روز از خوابی ناآرام بیدار می‌شود و خودش را حشره‌ای غول‌پیکر می‌یابد. خانواده‌اش که تا دیروز به پول او وابسته بودند، کم‌کم از او می‌ترسند و پنهانش می‌کنند.\n\nکافکا در این داستان کوتاهِ ناب، بیگانگی انسان مدرن را نشان می‌دهد: وقتی دیگر «به درد نخوری»، چقدر سریع از خانواده و جامعه حذف می‌شوی.',
    1727: 'اولیس پس از ده سال جنگ تروآ، ده سال دیگر در دریاها سرگردان است تا به خانه و همسرش پنلوپه برگردد. سیرک، غول یک‌چشم، آواز سیرن‌ها و جزیره کالپسo، ایستگاه‌های این سفر افسانه‌ای‌اند.\n\nاودیسه هومر، سرآغاز ادبیات سفر و بازگشت است؛ داستان مردی که با حیله و صبر، هم با هیولاها و هم با خودپسندی‌اش می‌جنگد.',
    2435: 'اما بوواری، دختر روستایی با رویاهای رمانتیک، از زندگی خاکستری زناشویی با شارل کسل خسته است و در خیال عشق‌های پرشور دنبال معناست. هر قدمش به سوی رهایی، او را بیشتر در باتلاق بدهی و دروغ فرو می‌برد.\n\nفلوبر با نثری بی‌نقص، پوچی میان‌مایگی و خطر زندگی بر اساس خیال‌های دیگران را نشان می‌دهد. مادام بوواری نقطه آغاز رمان واقع‌گرای مدرن است.',
    25344: 'هستر پرین در بوستون سخت‌گیر قرن هفدهم، به‌خاطر گناهی ناشناخته مجبور است حرف سرخ A را روی سینه‌اش بدوزد. او با وقار و کارش، کم‌کم احترام شهر را به دست می‌آورد؛ درحالی‌که کشیش دیمزدیل، پدر پنهان فرزندش، در عذاب وجدان می‌سوزد.\n\nهاثورن در این شاهکار گوتیک آمریکایی، شرم اجتماعی و رستگاری درونی را در تضاد می‌گذارد.',
    768: 'هیت‌کلیف کودک سرراهی‌ای است که در خانه خانواده ارنشاو بزرگ می‌شود و به کاترین دل می‌بندد. وقتی کاترین با ادگار لیتون ازدواج می‌کند، هیت‌کلیف با نفرتی سرد و بی‌پایان برمی‌گردد تا از هر دو خانواده انتقام بگیرد.\n\nامیلی برونته پیچیدگی شخصیت‌ها را در دو خانه رقیب، بادگیر و تراش‌هال، روایت می‌کند؛ رمانی از عشق سوزان تا مرز نابودی.',
    1260: 'جین ایر، دختر یتیمی سرسخت، از پرورشگاه و خانه عمه‌اش می‌گریزد و معلم خانه سررابرت روچستر می‌شود. راز وحشتناک اتاق زیرشیروانی، راز ازدواج ناتمام اوست.\n\nشارلوت برونته در این رمان، صدای زنی مستقل را می‌آورد که عاشق است ولی کرامتش را نمی‌فروشد. جمله پایانی کتاب، از ماندگارترین جمله‌های عاشقانه ادبیات است.',
    98: 'لندن و پاریس در سال‌های انقلاب فرانسه؛ چارلز دارنه و سیدنی کارتن، دو مرد شبیه به هم، عاشق لوسی مانتند. کارتن، وکیل الکلی و بی‌هدف، در پایان جانش را فدای رستگاری آن‌ها می‌کند.\n\nداستان دو شهر با جمله مشهور «بهترین و بدترین روزها» شروع می‌شود و پرتره‌ای تکان‌دهنده از انقلاب و انسانیت است.',
    2701: 'ناخدا اهب پس از ازدست‌دادن پایش در نبرد با نهنگ سفید موبی دیک، تمام کشتی پیکواد را در یک شکار وسواسی به نابودی می‌کشاند. اسماعیل، راوی جوان کشتی، شاهد این جنون و زیبایی‌های دریا است.\n\nملویل در این رمان عظیم، نهنگ‌شناسی، فلسفه و افسانه را در هم می‌آمیزد؛ کتابی که امروز از بزرگ‌ترین رمان‌های آمریکایی شمرده می‌شود.',
    1998: 'نیچه در «چنین گفت زرتشت» پیامبرش را از کوه پایین می‌فرستد تا از مرگ خدا و آمدن ابرانسان خبر دهد. کتاب پر از تمثیل و شعر است: انسان یک ریسمان میان حیوان و ابرانسان است.\n\nایده‌هایی مثل بازگشت ابدی و عشق به سرنوشت (آری، گفتن به زندگی همان‌طور که هست) از همین کتاب بیرون آمده‌اند. خواندنش سخت ولی عمیق است؛ هر فصلش یک ضربه به ذهن است.',
    34901: 'جان استوارت میل در رساله کوتاه و دقیقش، مرز آزادی فرد و قدرت جامعه را مشخص می‌کند: تا وقتی رفتار کسی به خودش آسیب می‌زند، جامعه حق دخالت ندارد؛ فقط وقتی به دیگران ضرر می‌رسد، قانون می‌تواند وارد شود.\n\nاین کتاب پایه فلسفی بسیاری از بحث‌های امروز درباره آزادی بیان، حریم خصوصی و حقوق فردی است.',
    43: 'دکتر جکیل، دانشمند محترم لندن، معجونی می‌سازد که او را به آقای هاید، موجودی خشن و بی‌رحم، تبدیل می‌کند. هاید رفته‌رفته قوی‌تر می‌شود و دیگر جدا ماندن از جکیل ممکن نیست.\n\nاستیونسن در این داستان کوتاه کلاسیک، دوگانگی هر انسان را نشان می‌دهد؛ نسخه تاریکی که همه ما درونمان داریم.',
    70091: 'دکارت در شش تأمل، با روش شک کردن به همه‌چیز شروع می‌کند تا به یقینی برسد که نمی‌شود شک کرد: «می‌اندیشم، پس هستم.» از همین‌جا بنیان فلسفه مدرن ساخته می‌شود.\n\nاین متن کوتاه ولی کلیدی، آغاز راه عقل‌گرایی است و هنوز هم در کلاس‌های فلسفه تدریس می‌شود.',
    1397: 'ولنی در قالب جستجوی ویرانه‌های امپراتوری‌های باستانی، قانون طبیعت را مطرح می‌کند: تمدن‌ها وقتی سقوط می‌کنند که از سادگی و قوانین طبیعی دور شوند. کتاب هم جستار تاریخی است، هم نقد دین و قدرت.\n\nخواندنش برای هر کسی که به تاریخ و علل سقوط تمدن‌ها علاقه دارد، تجربه‌ای روشنگر است.',
    2600: 'جنگ و صلح، حماسه تولستوی از زندگی چند خانواده اشرافی روسیه در برابر حمله ناپلئون است. پیر بزوخوف در جستجوی معنای زندگی، آندری شاهزاده در جستجوی افتخار، و ناتاشا در جستجوی عشق است.\n\nتولستوی در کنار داستان‌های عاشقانه، فلسفه تاریخ خودش را هم می‌گوید: تاریخ را فرماندهان نمی‌سازند، بلکه جریان میلیون‌ها زندگی است.',
    1399: 'آغاز مشهور کتاب می‌گوید همه خانواده‌های خوش‌بخت شبیه هم‌اند و هر خانواده ناخشنود، بدبختی خودش را دارد. آنا کارنینا زن جوان و اشرافی است که میان شوهر سرد و عشق پرشور ورونسکی گیر می‌کند.\n\nلوین، در مقابل، با ازدواج و کار در روستا دنبال زندگی درست می‌گردد. تولستوی در این شاهکار، عشق، ایمان و معنای زندگی را از هر دو سو می‌کاود.',
    205: 'تورو دو سال و دو ماه در کلبه‌ای چوبی کنار دریاچه والدن، نزدیک شهر زادگاهش، زندگی کرد تا بفهمد زندگی ضروری چیست. او هزینه لوبیای کاشته‌شده‌اش را تا سنت حساب می‌کند و می‌سنجد ساده‌زیستی چقدر ارزان‌تر از تجمل است.\n\nوالدن فقط خاطره طبیعت نیست؛ مانیفست زندگی آگاهانه است: «اگر روزت را به تأخیر بیندازی، زندگی را به تأخیر انداخته‌ای.»',
    7164: 'گیتانجالی یعنی سرودهای نیایش؛ مجموعه شعرهای کوتاه تاگور که نوبل ادبیات را برایش آورد. تاگور در این شعرها با خدا و زندگی مثل دوست و همراه حرف می‌زند، نه با ترس.\n\nتصاویر ساده‌اش، رود، روستا و نور صبح، این کتاب را به همراهی آرام برای خواندن روزانه تبدیل کرده است.',
    128: 'هزار و یک شب با قصه شهرزاد شروع می‌شود که برای نجات زنان شهر، هر شب برای شاه قصه‌ای ناتمام می‌گوید تا شاه او را نکشد. ترجمه اندرو لنگ، نسخه‌ای لطیف و مناسب خانواده از این گنج افسانه‌هاست.\n\nقصه توی قصه، غول و جن و کشتی و گنج، این کتاب را به همراهی همیشگی شب‌های آرام تبدیل می‌کند.',
    1342: 'الیزابت بنت، دختر دوم خانواده‌ای با پنج دختر و بدون ارث پسری، در برابر آقای دارسی مغرور قرار می‌گیرد. سوءبرداشت‌های اول، غرور دارسی و تعصب الیزابت، میان آن‌ها دیوار می‌سازد.\n\nجین آستن در این رمان، با طنزی ظریف طبقه اشراف انگلیس را نقد می‌کند و نشان می‌دهد شناختن آدم‌ها نیازمند کنارگذاشتن قضاوت اول است.',
    45: 'آن شرلی، دختر یتیم خیال‌پرداز با موهای سرخ، اشتباهی به خانه خواهر و برادر پیری در جزیره پرنس ادوارد فرستاده می‌شود. با شیطنت‌ها و قلب مهربانش، کم‌کم خانه سرد آن‌ها را گرم می‌کند.\n\nمونتگمری دنیایی سرسبز و پرامید ساخته که خواندنش مثل یک لیوان چای گرم در روز بارانی است.',
    113: 'مری لنوکس، دخترک بدقلق و تنها، پس از مرگ والدینش به عمارت عمویش در یورک‌شایر می‌رود. آنجا باغی رازآلود و بسته پیدا می‌کند که سال‌هاست کسی واردش نشده و پسری ناتوان به نام کالین را می‌شناسد.\n\nفرانسیس برنت داستانی از التیام می‌سازد: باغ زنده می‌شود، مری مهربان می‌شود و کالین راه می‌رود؛ همه با هم.',
    1448: 'هایدی، دختربچه‌ای شاد از یتیم‌خانه سوئیس، نزد پدربزرگ عبوسش در کوهستان آلپ فرستاده می‌شود. پیتر چوپان، بزها و هوای کوه، دنیای تازه‌ای برای او می‌سازند.\n\nوقتی هایدی برای همراهی دختری بیمار به فرانکفورت می‌رود، دلتنگی‌اش برای کوه، آموزنده‌ترین بخش کتاب است؛ داستانی از سادگی و ایمان.',
    1450: 'پولیانا، دختر یتیمی که عمه سخت‌گیرش او را بزرگ می‌کند، یک «بازی خوشحالی» دارد: در هر اتفاقی، حتی بد، چیزی برای خوشحال بودن پیدا کن. این بازی اهالی یک شهر کوچک را هم عوض می‌کند.\n\nرمان پولیانا اگرچه شیرین است، اما نشان می‌دهد نگرش مثبت یک کودک چطور می‌تواند یک شهر افسرده را نجات دهد.',
    71157: 'دایستسو سوزوکی، بزرگ‌ترین معرف ذن به غرب، در این جستارها ذن را بدون رمز و راز توضیح می‌دهد: ذن یعنی دیدن مستقیم حقیقت، فراتر از کلمات و منطق.\n\nاو با مثال‌های زندگی روزمره و داستان‌های کوتاه، نشان می‌دهد چطور ذهن خالی از قضاوت، آرامش واقعی می‌آورد. این کتاب برای شروع جدی ذن بهترین نقطه است.',
    10740: 'جیمز آلن در «راه آرامش» می‌گوید ذهن، معمار زندگی است: افکار آرام، زندگی آرام می‌سازند. این رساله کوتاه، تمرین‌های عملی برای کنترل خشم، ترس و اندیشه‌های آشفته پیشنهاد می‌دهد.\n\nسبک کتاب ساده و مستقیم است و هر فصلش یک قدم آرام‌سازی روزانه می‌سازد.',
    8105: 'جرج ویلیام راسل، شاعر و عارف ایرلندی، در این جستارها از رؤیا، تخیل و زندگی درونی می‌نویسد. او دنیای معنوی را پشت پرده زندگی عادی می‌بیند و خواننده را به سکوت و تأمل دعوت می‌کند.\n\nکتابی کوتاه و شاعرانه برای لحظه‌هایی که ذهن نیاز به نفس تازه دارد.',
    65987: 'اویگن ساندو، «پدر بدنسازی مدرن»، در اواخر قرن نوزدهم بدن ایده‌آل یونانی را الگوی تمرین قرار داد و مسابقات بدن‌سازی را پایه گذاشت. او تمرین با دمبل و طناب را برای عموم مردم آموزش داد.\n\nرساله ساندو پر از توصیه ساده است: حرکت درست، تکرار منظم و تغذیه کافی. خواندنش یعنی برگشتن به ریشه‌های ورزش قدرتی با نگاهی تازه.',
    36557: 'ویلیام بلایکی، نویسنده ورزشی قرن نوزدهم، در این کتاب کلاسیک نشان می‌دهد با تمرین روزانه و منظم در خانه، بدون باشگاه هم می‌توان قوی شد. تمرکز او روی تمرین‌های ساده و تکرارشونده است.\n\nپیام کتاب برای امروز هم تازه است: قدرت از عادت روزانه ساخته می‌شود، نه از اشتیاق مقطعی.',
    13574: 'والتر کمپ، کاپیتان افسانه‌ای فوتبال آمریکایی، در «همیشه متناسب بمان» برنامه روزانه‌اش برای سلامت و کارایی را شرح می‌دهد. او معتقد بود بدن سالم، ذهن تیز هم می‌سازد.\n\nکتاب پر از تمرین‌های ساده برای همه سنین است و هنوز بعد از صد سال، کاربردی و خواندنی مانده است.',
    56398: 'این راهنمای قدیمی، ورزش‌های گوناگون را یکی‌یکی آموزش می‌دهد: دویدن، پیاده‌روی، قایقرانی، کشتی، بوکس و پرش. روش تمرین و قوانین هر رشته با دقت توضیح داده شده است.\n\nبرای علاقه‌مند به تاریخ ورزش و اصول پایه هر رشته، گنجینه‌ای کامل است.',
    56584: 'بنسون و مایلز در «تمرین روزانه» برنامه‌ای ساده برای تحرک هر روزه پیشنهاد می‌کنند: پیاده‌روی، بازی و تمرین‌های سبک که به سبک زندگی تبدیل شوند.\n\nپیام کتاب این است که ورزش لازم نیست سنگین باشد؛ کافی است هر روز انجام شود.',
    19208: 'برنار مک‌فادن، بنیان‌گذار مجله‌های سلامت مدرن، در «سرزندگی برتر» از ورزش روزانه، غذای ساده و هوای آزاد دفاع می‌کند و زیاده‌روی در خوردن و زندگی بی‌تحرک را نقد می‌کند.\n\nاو از نخستین کسانی بود که «سلامت» را به مردمی‌ترین شکل ممکن تبلیغ کرد و میلیون‌ها خواننده به ورزش واداشت.',
}
  Object.assign(FREE_SUMS, {
    46: 'اسکروج، پیرمرد خسیس و بداخلاق، در شب کریسمس روح سه شبح گذشته، حال و آینده را می‌بیند. او زندگی خودش و خانواده کارمند وفادارش باب کراچیت را چنان می‌بیند که قلبش بیدار می‌شود.\n\nدیکنز در این قصه کوتاه و ماندگار نشان می‌دهد تغییر حتی در آخرین لحظه ممکن است؛ کافی است آدم یک شب واقعاً به دیگران نگاه کند.',
    55: 'دروتی با ترنادو به سرزمین عجیب اوز می‌رسد و برای برگشتن به خانه دنبال جادوگر بزرگ می‌رود. در راه، مترسک بی‌مغز، آدم حلبی بی‌قلب و شیر ترسو همراهش می‌شوند تا هرکدام چیزی که ندارند را بگیرند.\n\nپیام قصه این است که هر چهارتا از اول هم همان چیزی را دارند که دنبالش‌اند؛ فقط باید باورش کنند.',
    164: 'پروفسور آروناکس برای پیدا‌کردن هیولای دریایی سفر می‌کند و سر از زیردریایی ناتیلوس کاپیتان نمو درمی‌آورد. نمو با علم و ثروتش در اعماق اقیانوس، تمدن خودش را ساخته و از بشر کناره گرفته است.\n\nژول ورن در این رمان ماجراجویی، شگفتی‌های زیر دریا و پرسش قدرت علم را کنار هم می‌گذارد.',
    1257: 'دارتانیان جوان از گاسکونی به پاریس می‌رود تا تفنگدار شود و با اتوس، پورتوس و آرامیس آشنا می‌شود. چهار دوست با شعار «همه برای یکی، یکی برای همه» در فتنه‌های دربار کاردینال ری‌شلیو ماجراجویی می‌کنند.\n\nدوما رمانی از رفاقت، افتخار و شمشیر می‌سازد که هنوز هم خواندنش آتش جوانی را تازه می‌کند.',
    203: 'کلبه عمو تام داستان تام، برده‌ای مهربان و مصمم، و الیزا، مادری که برای نجات پسرش فرار می‌کند، است. این رمان در آمریکای پیش از جنگ داخلی نوشته شد و میلیون‌ها خواننده را با رنج بردگان آشنا کرد.\n\nهریت بیچر استو می‌گفت رمانش را برای بیدارکردن وجدان ملت نوشته؛ و تاریخ نشان داد موفق شد.',
    6133: 'آرسن لیوپن، دزد نجیب‌زاده فرانسوی، با تغییر قیافه و برنامه‌های زیرکانه، از پلیس و اشراف دزدی می‌کند ولی هرگز به فقرا ظلم نمی‌کند. بازرس گانیمار همیشه یک قدم پشت سر اوست.\n\nلوبلان در این قصه‌ها بازی ذهن و دست‌انداختن به قدرت را به اوج رسانده؛ خواندنی سرگرم‌کننده و باهوشانه.',
    139: 'پروفسور چلنجر ادعا می‌کند در فنلاند آمریکای جنوبی، دایناسورهای زنده مانده‌اند. یک گروه اکتشافی با او راهی می‌شوند و در فلات گمشده با میمون‌آدم‌ها و هیولاهای ماقبل تاریخ روبه‌رو می‌شوند.\n\nکانن دویل پیش از شرلوک هولمز، با این رمان ژانر «جهان گمشده» را پایه گذاشت.',
    558: 'ریچارد هنی، مردی عادی در لندن، متهم به قتل می‌شود و هم پلیس و هم جاسوس‌های خارجی دنبالش می‌کنند. او باید در ارتفاعات اسکاتلند از دست همه فرار کند و در همان حال، نقشه جاسوسی را خنثی کند.\n\n«سی‌ونه گام» الگوی رمان تعقیبی مدرن است؛ سریع، ساده و پرهیجان.',
    60: 'در روزهای وحشت انقلاب فرانسه، نجیب‌زاده‌ای انگلیسی با نام مستعار «اسکارلت پیمپرنل» با حیله و تغییر قیافه، اشراف محکوم به گیوتین را نجات می‌دهد. سر پرسی، همسر ظاهراً ساده‌لوح او، در واقع همان قهرمان است.\n\nبارونس اورتسی رمانی از شجاعت، پنهان‌کاری و عشق ساخته که ژانر قهرمان پوشیده را ماندگار کرد.',
    1259: 'بیست سال پس از ماجراهای سه تفنگدار، دارتانیان و دوستانش پیرتر شده‌اند، اما وقتی شاه جوان در خطر است، باز هم دور هم جمع می‌شوند. این بار باید با گذشته خودشان و رقیب قدیمی، موتروک، روبه‌رو شوند.\n\nدوما نشان می‌دهد رفاقت‌های واقعی حتی با گذر زمان و اختلاف‌های سیاسی، جان می‌گیرند.',
    829: 'گالیور در سفرهایش به لی‌لی‌پوت سرزمین کوتوله‌ها، بروبدینگ‌نگ غول‌ها و سرزمین یاهوها می‌رود. هر سرزمین آینه‌ای است که سوییفت در آن، سیاست و طبیعت انسان را هجو می‌کند.\n\nسفرهای گالیور هم‌زمان کتاب ماجراجویی کودکان و بی‌رحم‌ترین نقد اجتماعی ادبیات انگلیسی است.',
    155: 'ماه سنگ، الماس زرد نفرین‌شده هندی، در شب تولد راشل ورین‌در به خانه‌ای انگلیسی می‌آید و ناپدید می‌شود. هر فصل از زبان یکی از شخصیت‌ها روایت می‌شود و هر روایت، تکه‌ای از راز را دارد.\n\nویلکی کالینز با «ماه سنگ» ژانر رمان معمایی پلیسی را اختراع کرد؛ هنوز هم ساختار روایتش مدرن است.',
    35: 'مخترع ماشین زمان به سال ۸۰۲۷۰۱ می‌رود و انسانیتی دوپاره پیدا می‌کند: الوه‌های لطیف و مورلوک‌های زیرزمینی. او می‌فهمد طبقه‌بندی اجتماعی انسان در آینده، به دو گونه جدا انجامیده است.\n\nولز با این رمان کوتاه، ژانر سفر در زمان و علمی‌تخیلی اجتماعی را بنیان گذاشت.',
    64317: 'جی گتسبی ثروتمند مرموزی است که در عمارت پرزرق‌وبرقش در لانگ آیلند مهمانی‌های افسانه‌ای می‌دهد تا شاید دختری از گذشته‌اش، دیزی، به او برگردد. راوی، نیک کاراوی، شاهد این رویای پرهیاهو و فروپاشی‌اش است.\n\nفیتزجرالد در گتسبی، تب رویای آمریکاییِ دهه بیست را با نثری شاعرانه کالبدشکافی می‌کند.',
    110: 'تس، دختر روستایی ساده و پاک، میان سنت خشن روستا، عشق آنجل و شهوت الک گرفتار می‌شود. هر انتخابش در جامعه‌ای که زن را سرزنش می‌کند، بهایش را سنگین‌تر می‌کند.\n\nهاردی در این تراژدی، طبیعت بی‌تفاوت و جامعه قضاوت‌گر را محکوم می‌کند؛ تس هنوز هم از ماندگارترین قربانیان ادبیات است.',
    5230: 'گریفین، فیزیکدان نابغه، فرمول نامرئی‌شدن را پیدا می‌کند، ولی بدون اخلاق و پشتیبانی انسانی، خام و خودخواه می‌شود. او برای ماندن در قدرت، به خشونت روی می‌آورد.\n\nولز در «مرد نامرئی» می‌پرسد: اگر هیچ‌کس نمی‌توانست کارهایت را ببیند، تو چه آدمی بودی؟',
    175: 'در زیر اپرای پاریس، موجودی نقاب‌دار با صدای آسمانی زندگی می‌کند که برای خواننده جوان، کریستین دائه، آهنگ می‌سازد ولی چهره‌اش را پنهان می‌کند. رائول، معشوق کریستین، باید میان عشق و حقیقت انتخاب کند.\n\nگاستون لورو در این رمان گوتیک، عشق، حسادت و تنهایی شبح را در فضای وهم‌آلود اپرا روایت می‌کند.',
    541: 'نیولند آرچر، اشراف‌زاده نیویورک، با دختری از خانواده خوب نامزد است، ولی با آمدن کنتس اولنسکا، آن دنیای بسته ترک می‌خورد. وارتون نشان می‌دهد سنت چطور زندگی‌های آرام را در سکوت می‌کشد.\n\n«سن بی‌گناهی» پرتره‌ای دقیق و تلخ از اشرافیت آمریکاست که اسکار پولیتزر گرفت.',
    159: 'ادوارد پرندیک، کشتی‌شکسته، به جزیره دکتر مورو می‌رسد که با آزمایش‌های دردناک، حیوانات را به انسان‌نماها تبدیل کرده است. مرز انسان و حیوان در این جزیره چنان باریک می‌شود که پرندیک به خودش هم شک می‌کند.\n\nولز در این رمان هولناک می‌پرسد: تمدن چقدر از وحشتناکی فاصله دارد؟',
    284: 'لی‌لی بارت، زیباترین دختر نیویورک اشرافی، برای حفظ موقعیتش میان خواستگاران ثروتمند دست‌به‌عصا راه می‌رود، ولی یک اشتباه کوچک سقوطش را آغاز می‌کند. وارتون جامعه‌ای را نشان می‌دهد که زن را یا کالای تزئینی می‌خواهد یا هیچ.\n\n«خانه شادی» از تلخ‌ترین و دقیق‌ترین نقدهای اجتماعی ادبیات آمریکا است.',
    4517: 'ایتان فروم، کشاورز ساکت نیوانگلند، میان همسر بیمار و بی‌روح و دخترعموی پرنشاط همسرش، متی، گیر می‌کند. عشقی که نمی‌تواند انتخابش کند، در زمستانی سرد و سفید به فاجعه می‌رسد.\n\nوارتون در این رمان کوتاه، سکوت و حسرت را بهتر از هر نویسنده دیگری نوشته است.',
    3207: 'هابز در «لویاتان» از وضع طبیعی انسان شروع می‌کند: جنگ همه علیه همه. برای رهایی، انسان‌ها با قرارداد اجتماعی، قدرتی مطلق به نام لویاتان می‌سازند تا امنیت بیاورد.\n\nاین کتاب بنیان فلسفه سیاسی مدرن غرب است و هنوز هم در بحث دولت و آزادی خوانده می‌شود.',
    1228: 'داروین بعد از بیست سال جمع‌آوری مدرک، در سال ۱۸۵۹ نظریه انتخاب طبیعی را منتشر کرد: گونه‌ها در گذر زمان با سازگاری به محیط تغییر می‌کنند. این کتاب نگاه انسان به جایگاه خودش در طبیعت را برای همیشه عوض کرد.\n\nنثر داروین آرام و دقیق است و با مثال‌های فراوان، نظریه‌اش را قدم‌به‌قدم می‌سازد.',
    1952: 'راوی داستان، زنی که پزشکش برای استراحت او را در اتاقی با کاغذدیواری زرد حبس کرده، کم‌کم در نقش‌های کاغذدیواری زنانی را می‌بیند که زندانی‌اند. خط میان واقعیت و توهم باریک‌تر و باریک‌تر می‌شود.\n\nگیلمن در این رمان کوتاه و تیز، محدودیت‌های تحمیل‌شده بر زنان و درمان‌های آن دوره را نقد می‌کند.',
    2147: 'جلد اول آثار پو، داستان‌های تکان‌دهنده‌ای مثل «قلب رازگو»، «سقوط خاندان آشر» و «قتل‌های خیابان مورگ» را در بر دارد. پو هم پدر داستان ترسناک مدرن است و هم بنیان‌گذار داستان جنایی.\n\nذهن وسواسی و نثر موسیقایی‌اش، حتی بعد از نزدیک دو قرن، هنوز خواننده را مسحور می‌کند.',
    10007: 'لورا، دختر جوان اتریشی، با کارمیلا، دختری مرموز و اشرافی، دوست می‌شود؛ ولی رفتار عجیب و شب‌های وهم‌آلود کارمیلا، رازی خون‌آشامی را آشکار می‌کند. «کارمیلا» بیست‌وپنج سال پیش از «دراکولا» نوشته شد.\n\nلوفانو در فضایی گوتیک و لطیف، یکی از ماندگارترین داستان‌های خون‌آشامی را ساخت.',
    36: 'ساکنان مریخ با سفاین عظیم به زمین حمله می‌کنند و بشر مغرور را با سلاح‌های گرما و گاز سمی شکست می‌دهند. راوی معمولی، روزنامه‌نگاری لندنی، شاهد فروپاشی تمدن خودش است.\n\nولز در این رمان، استعمار بشر را وارونه می‌کند: این بار انسان، بومی مغلوب است.',
    135: 'ژان والژان، زندانی سابق، با دزدیدن نانی برای خواهرزاده‌اش هجده سال زندان می‌کشد و با بخشش اسقف، راه تازه‌ای می‌یابد. بازرس ژاور که قانون را خدای خود کرده، تا پایان او را تعقیب می‌کند.\n\nهوگو در بینوایان، فقر، انقلاب و عشق را در پاریس قرن نوزدهم روایت می‌کند؛ رمانی عظیم که هنوز هم قلب میلیون‌ها نفر را می‌لرزاند.',
    145: 'میدل‌مارچ شهری کوچک است که در آن، دوروتیا با آرمان‌های بزرگ، دکتر لایدگیت با جاه‌طلبی علمی، و ده‌ها شخصیت دیگر در جستجوی زندگی معنادارند. جرج الیوت نشان می‌دهد شکست‌های کوچک روزانه چطور یک زندگی را می‌سازند یا نابود می‌کنند.\n\nبسیاری «میدل‌مارچ» را کامل‌ترین رمان انگلیسی می‌دانند؛ پرتره‌ای از یک شهر و یک ملت.',
    7256: 'اُ. هنری استاد پایان غافلگیرکننده است؛ در «هدیه مغ‌ها» زن و شوهر فقیر، هرکدام برای خوشحال‌کردن دیگری گران‌بهاترین دارایی‌شان را می‌فروشند و نتیجه، زیباترین طنز تلخ ادبیات می‌شود.\n\nاین مجموعه، قصه‌های کوتاه شیرین و هوشمندانه نیویورک اوایل قرن بیستم را گرد می‌آورد.',
    1513: 'رومئو و ژولیت، فرزندان دو خاندان دشمن ورونا، در یک نگاه عاشق می‌شوند و در پنج روز، از پنهانی‌ترین ازدواج تا مرگ تراژیک پیش می‌روند. شکسپیر در این نمایشنامه، سرعت عشق نوجوانی و جنون خاندان‌ها را کنار هم می‌گذارد.\n\nهنوز هم مشهورترین داستان عاشقانه جهان است.',
    41: 'ایکاباد کرین، معلم تازه‌وارد روستا، برای خواستگاری کاترینا وان‌تسل با سوار بی‌سر، افسانه محلی، روبه‌رو می‌شود. واشینگتن اروینگ در این قصه کوتاه، فضای وهم‌آلود هالووین را برای همیشه ساخت.\n\n«افسانه مرد خواب‌آلود» یکی از نخستین داستان‌های کوتاه آمریکایی ماندگار است.',
    146: 'سارا کرو، دختر ثروتمندی که در مدرسه شبانه‌روزی لندن مثل پرنسس زندگی می‌کند، ناگهان همه‌چیز را از دست می‌دهد و خدمتکار دیگران می‌شود. اما کرامت و مهربانی‌اش را هرگز از دست نمی‌دهد.\n\nبرنت نشان می‌دهد بزرگی واقعی در رفتار آدم است، نه در لباس و ثروت.',
    4276: 'مارگارت هیل، دختری از جنوب آرام انگلیس، با خانواده‌اش به شهر صنعتی شمال، میلتون، می‌رود و با جان تورنتن، کارخانه‌دار سخت‌گیر، برخورد می‌کند. میان آن‌ها، عشق از دل درگیری طبقاتی و کارگری بیرون می‌آید.\n\nگسکل در «شمال و جنوب» انقلاب صنعتی را هم‌زمان از دو سوی کارخانه و کارگر روایت می‌کند.',
    2641: 'لوسی هانی‌چرچ در سفر به ایتالیا، از قالب‌های خشک زندگی انگلیسی بیرون می‌افتد و با جورج امرسن آشنا می‌شود. وقتی به انگلستان برمی‌گردد، باید میان عرف خانواده و احساس خودش انتخاب کند.\n\nفورستر در این رمان لطیف، رهایی از سنت و جسارت دوست‌داشتن را جشن می‌گیرد.',
    778: 'پنج بچه در تعطیلات، موجود ماسه‌ای کوچکی پیدا می‌کنند که هر آرزویی را برآورده می‌کند؛ ولی آرزوها همیشه آن‌طور که می‌خواهند پیش نمی‌روند. نس‌بیت در این قصه فانتزی شیرین، دنیای بچه‌ها را جدی و مهربان می‌بیند.\n\n«پنج بچه و آن» از نخستین فانتزی‌های مدرن کودکان است.',
    67979: 'والنسی، دختر بیست‌ونه‌ساله‌ای که همه او را «دختر پیر» خانه می‌دانند، می‌فهمد بیمار است و تصمیم می‌گیرد پیش از مرگ، زندگی خودش را زندگی کند. او به جزیره‌ای رویایی می‌رود و ماجرایی عاشقانه و رهاکننده آغاز می‌شود.\n\nمونتگمری، خالق آنِ شرلی، در این رمان بالغ‌تر، شجاعتِ شروع دوباره را می‌ستاید.',
    157: 'جودی ابوت، دختر پرورشگاهی، از نیکوکاری ناشناس به نام «بابا لنگ‌دراز» بورسیه دانشگاه می‌گیرد و در عوض باید هر سال نامه بنویسد. نامه‌های شوخ و پرشور جودی، مسیر رشد او تا نویسنده‌شدن را روایت می‌کند.\n\nاین رمان نامه‌ای، هنوز هم از شیرین‌ترین داستان‌های بلوغ دخترانه است.',
    2591: 'برادران گریم صدها قصه عامیانه آلمانی را گرد آوردند: سیندرلا، سفیدبرفی، راپونزل و هانسل و گرتل. قصه‌هایی که از دهان مادربزرگ‌ها آمده و فرهنگ کودکی جهان را ساخته‌اند.\n\nنسخه کامل آن‌ها، حتی با تاریکی‌های اصیل قصه‌ها، گنجینه‌ای از خیال بشری است.',
    16389: 'چهار زن انگلیسی خسته و افسرده، برای یک ماه آوریل به ویله‌ای در ایتالیا می‌روند. در آن باغ و آفتاب مدیترانه‌ای، زندگی هرکدام کم‌کم ترمیم می‌شود.\n\nفون آرنیم در این رمان آرام و طنزآمیز، استراحت را به یک درمان دلپذیر تبدیل می‌کند.',
    7166: 'بیمال، نیخیل و سندیپ، سه نفر مثلث رمان تاگورند: یک شوهر روشنفکر، یک دوست پرشور و یک زن گرفتار میان زندگی سنتی و تغییری که می‌خواهد. رمان، کشمکش هند استعماری میان سنت و مدرنیته را در قالب یک عشق پیچیده روایت می‌کند.\n\nتاگور این بار به‌جای شعر، رمانی سیاسی و انسانی نوشته است.',
    394: 'کرنفورد شهری کوچک است که زنان بیوه و تنها اداره‌اش می‌کنند. خانم گسکل با طنزی لطیف و مهربان، زندگی روزانه، مهمان‌نوازی و غرور آرام این زنان را روایت می‌کند.\n\nخواندن کرنفورد مثل نشستن کنار بخاری در یک عصر بارانی است.',
    16: 'پیتر پن، پسری که بزرگ نمی‌شود، از ناکجاآباد می‌آید تا وندی و برادرهایش را به پرواز ببرد. آنجا با کاپیتان هوک، سرخپوستان و پری‌ها روبه‌رو می‌شوند.\n\nجیمز بری در این قصه، هم جادوی کودکی را جشن می‌گیرد و هم تلخی بزرگ‌شدن را در سکوت روایت می‌کند.',
    1441: 'لایلا، دخترکی تنها در مزرعه‌ای دورافتاده در آفریقای جنوبی، میان طبیعت بی‌پایان و تنهایی بزرگ می‌شود و کم‌کم پرسش‌هایش درباره خدا، زندگی و تنهایی شکل می‌گیرد.\n\nالیو شراینر در این رمان شاعرانه و کم‌گفتگو، جستجوی معنای زندگی در دل طبیعت خام را روایت می‌کند.',
  });
  function wikiFaUrl(t) { return 'https://fa.wikipedia.org/wiki/' + encodeURIComponent(t); }
  /* عکس جلد و صفحه ویکی‌پدیا — گرفته‌شده از مقاله‌های ویکی‌پدیا (upload.wikimedia.org) */
  const WIKI_COVERS = {
    'عادت‌های اتمی': 'https://upload.wikimedia.org/wikipedia/en/2/28/Atomic_Habits_book_cover.jpg',
    'قدرت عادت': 'https://upload.wikimedia.org/wikipedia/en/7/7f/The_Power_of_Habit.jpg',
    'انسان در جستجوی معنا': 'https://upload.wikimedia.org/wikipedia/en/c/cf/Trotzdem_Ja_zum_Leben_sagen_%28Viktor_Frankl_novel%29_cover.jpg',
    'قدرت اکنون': 'https://upload.wikimedia.org/wikipedia/en/6/66/TPON_Cover_LG.jpg',
    'هنر جنگ': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/de/Bamboo_book_-_unfolded_-_UCR.jpg/960px-Bamboo_book_-_unfolded_-_UCR.jpg',
    'غرور و تعصب': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/17/PrideAndPrejudiceTitlePage.jpg/960px-PrideAndPrejudiceTitlePage.jpg',
    'فرانکنشتاین': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/53/Christie%27s_auction_scan_of_Frankenstein_1818.jpg/960px-Christie%27s_auction_scan_of_Frankenstein_1818.jpg',
    'والدن': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/25/Walden_Thoreau.jpg/960px-Walden_Thoreau.jpg',
    'تأملات': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cc/Marcus_Aurelius._De_seipso%2C_seu_vita_sua_%28Xylander%2C_1558%29.jpg/960px-Marcus_Aurelius._De_seipso%2C_seu_vita_sua_%28Xylander%2C_1558%29.jpg',
    'جین ایر': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9b/Jane_Eyre_title_page.jpg/960px-Jane_Eyre_title_page.jpg',
    'جنایت و مکافات': 'https://upload.wikimedia.org/wikipedia/en/4/4b/Crimeandpunishmentcover.png',
    'تصویر دوریان گری': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/24/Lippincott_doriangray.jpg/960px-Lippincott_doriangray.jpg',
    'انسان خردمند': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6d/Sapiens-_A_Brief_History_of_Humankind.png/330px-Sapiens-_A_Brief_History_of_Humankind.png',
    'کیمیاگر': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c4/TheAlchemist.jpg/330px-TheAlchemist.jpg',
    'مزرعه حیوانات': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fb/Animal_Farm_-_1st_edition.jpg/330px-Animal_Farm_-_1st_edition.jpg',
    'دنیای قشنگ نو': 'https://upload.wikimedia.org/wikipedia/en/6/62/BraveNewWorld_FirstEdition.jpg',
    'کشتن مرغ مقلد': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4f/To_Kill_a_Mockingbird_%28first_edition_cover%29.jpg/330px-To_Kill_a_Mockingbird_%28first_edition_cover%29.jpg',
    'ناطور دشت': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/89/The_Catcher_in_the_Rye_%281951%2C_first_edition_cover%29.jpg/330px-The_Catcher_in_the_Rye_%281951%2C_first_edition_cover%29.jpg',
    'شازده کوچولو': 'https://upload.wikimedia.org/wikipedia/en/0/05/Littleprince.JPG',
    'سیذارتا': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3e/Vorzugsausgabe_der_Erstauflage_von_1922%2C_Originalverlagseinband.JPG/330px-Vorzugsausgabe_der_Erstauflage_von_1922%2C_Originalverlagseinband.JPG',
    'سخنان کنفوسیوس': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/84/Rongo_Analects_02.jpg/330px-Rongo_Analects_02.jpg',
    'گتسبی بزرگ': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7a/The_Great_Gatsby_Cover_1925_Retouched.jpg/330px-The_Great_Gatsby_Cover_1925_Retouched.jpg',
    'عمیق کار کن': 'img/covers/cover-deep-work.jpg',
    'کار عمیق': 'img/covers/cover-deep-work.jpg',
    'تفکر، سریع و کند': 'img/covers/cover-tfs.jpg',
    'اثر مرکب': 'img/covers/cover-compound.jpg',
    'باشگاه پنج صبحی‌ها': 'img/covers/cover-5am.jpg',
    'ذهنیت': 'img/covers/cover-mindset.jpg',
    'قانون ۸۰/۲۰': 'img/covers/cover-8020.jpg',
    'متولد شده برای دویدن': 'img/covers/cover-born-to-run.jpg',
    'وقتی نیچه گریست': 'img/covers/cover-nietzsche.jpg',
    'هنر شادکامی': 'img/covers/cover-happiness.jpg',
    'هفت عادت مردمان مؤثر': 'img/covers/cover-7habits.jpg',
    'پدر پولدار پدر فقیر': 'img/covers/cover-richdad.jpg',
    'بیندیشید و ثروتمند شوید': 'img/covers/cover-thinkgrow.jpg',
    'هنر عشق ورزیدن': 'img/covers/cover-loving.jpg',
    'شش ستون عزت نفس': 'img/covers/cover-pillars.jpg',
    'چگونه دوست پیدا کنیم و بر مردم اثر بگذاریم': 'img/covers/cover-winfriends.jpg',
    'هنر ظریف بی‌خیالی': 'img/covers/cover-subtle.jpg',
    'چهار میثاق': 'img/covers/cover-four.jpg',
    'عادت‌های کوچک': 'img/covers/cover-tiny.jpg',
    'آناتومی تمرین قدرتی': 'img/covers/cover-delavier.jpg',
    'راهنمای تغذیه ورزشکاران': 'img/covers/cover-nancy.jpg',
    'هرجا می‌روی، همان‌جایی': 'img/covers/cover-kabat.jpg',
    'کلید آرامش': 'img/covers/cover-stillness.jpg',
    'خاطرات، رویاها، اندیشه‌ها': 'img/covers/cover-jung.jpg',
    'تئوری انتخاب': 'img/covers/cover-choice.jpg',
    'آرامش در هر قدم': 'img/covers/cover-peace.jpg',
    'پیامبر': 'img/covers/cover-prophet.jpg',
    'جادوی فکر بزرگ': 'img/covers/cover-magicbig.jpg',
    'قدرت ذهن ناخودآگاه': 'img/covers/cover-subconscious.jpg',
    'چه کسی پنیر مرا جابه‌جا کرد؟': 'img/covers/cover-cheese.jpg',
    'مدیر یک دقیقه‌ای': 'img/covers/cover-oneminute.jpg',
    'شجاعت کامل نبودن': 'img/covers/cover-disliked.jpg',
    'جریان': 'img/covers/cover-flow.jpg',
    'هوش هیجانی': 'img/covers/cover-emotional.jpg',
    'نفوذ': 'img/covers/cover-influence.jpg',
    'بازی‌هایی که مردم بازی می‌کنند': 'img/covers/cover-games.jpg',
    'حس خوب': 'img/covers/cover-feeling.jpg',
    'سرسختی': 'img/covers/cover-grit.jpg',
    '۱۲ قانون زندگی': 'img/covers/cover-12rules.jpg',
    'روان‌شناسی پول': 'img/covers/cover-psychmoney.jpg',
    'ثروتمندترین مرد بابل': 'img/covers/cover-babylon.jpg',
    'راز': 'img/covers/cover-secret.jpg',
    'از خوب به عالی': 'img/covers/cover-goodgreat.jpg',
    'صفر تا یک': 'img/covers/cover-zerotoone.jpg',
    'استارتاپ ناب': 'img/covers/cover-lean.jpg',
    'تنها یک چیز': 'img/covers/cover-onething.jpg',
    'چهار هزار هفته': 'img/covers/cover-4000weeks.jpg',
    'هفته کاری چهارساعته': 'img/covers/cover-4hwork.jpg',
    'پنج زبان عشق': 'img/covers/cover-lovelang.jpg',
    '۴۸ قانون قدرت': 'img/covers/cover-48laws.jpg',
    'زمین تازه': 'img/covers/cover-newearth.jpg',
    'انسان خداگونه': 'img/covers/cover-homodeus.jpg',
    'استیو جابز': 'img/covers/cover-jobs.jpg',
    'ایلان ماسک': 'img/covers/cover-musk.jpg',
    'مسئله سه جسم': 'img/covers/cover-threebody.jpg',
    'تاریخچه مختصر زمان': 'img/covers/cover-brieftime.jpg',
    'ژن خودخواه': 'img/covers/cover-selfishgene.jpg',
    'کیهان': 'img/covers/cover-cosmos.jpg',
    'زندگی ۳٫۰': 'img/covers/cover-life30.jpg',
    '۲۱ درس برای قرن بیست‌ویکم': 'img/covers/cover-lessons21.jpg',
    'هرگز سازش نکنید': 'img/covers/cover-neversplit.jpg',
    'مردان مریخی، زنان ونوسی': 'img/covers/cover-marsvenus.jpg',
    'رسیدن به آری': 'img/covers/cover-gettingyes.jpg',
    'ارتباط بدون خشونت': 'img/covers/cover-nonviolent.jpg',
    'زبان بدن': 'img/covers/cover-bodylang.jpg',
    'قدرت حضور': 'img/covers/cover-presence.jpg',
    'ضروری‌گرایی': 'img/covers/cover-essentialism.jpg',
    'به انجام رساندن کارها': 'img/covers/cover-gtd.jpg',
    'تمرکز': 'img/covers/cover-focusgol.jpg',
    'مینیمالیسم دیجیتال': 'img/covers/cover-digmin.jpg',
    'چنان خوب باش که نتوانند نادیده‌ات بگیرند': 'img/covers/cover-sogood.jpg',
    'قدرت نامحدود': 'img/covers/cover-unlimited.jpg',
    'نگرش همه‌چیز است': 'img/covers/cover-attitude.jpg',
    'یادگیری فوق‌العاده': 'img/covers/cover-ultralearn.jpg',
    'مثل یک هنرمند بدزد': 'img/covers/cover-stealartist.jpg',
    'طراحی زندگی‌ات': 'img/covers/cover-designing.jpg',
    'جادوی نظم': 'img/covers/cover-tidying.jpg',
    'معجزه شکرگزاری': 'img/covers/cover-magicgrat.jpg',
    'مدیر اثربخش': 'img/covers/cover-executive.jpg',
    'تفسیر رؤیا': 'img/covers/cover-dreams.jpg',
    'هنر تفکر روشن': 'img/covers/cover-thinkingclear.jpg',
    'شادمانی واقعی': 'img/covers/cover-authentic.jpg',
    'زیست‌شناسی باور': 'img/covers/cover-biologybelief.jpg',
    'ایکیگای': 'img/covers/cover-ikigai.jpg',
    'زندگی‌ات را شفا بده': 'img/covers/cover-healyourlife.jpg',
    'اتوبیوگرافی یک یوگی': 'img/covers/cover-yogi.jpg',
    'وقتی اوضاع از هم می‌پاشد': 'img/covers/cover-fallapart.jpg',
    'دایرةالمعارف نوین بدن‌سازی': 'img/covers/cover-schwarzenegger.jpg',
    'دایرةالمعارف پرورش اندام': 'img/covers/cover-schwarzenegger.jpg',
    'راهنمای کامل کشش و انعطاف‌پذیری': 'img/covers/cover-stretching.jpg',
    'چرا می‌خوابیم': 'img/covers/cover-whysleep.jpg',
    'قدرت خواب': 'img/covers/cover-powersleep.jpg',
    'در دفاع از غذا': 'img/covers/cover-defensefood.jpg',
    'معمای همه‌چیزخوار': 'img/covers/cover-omnivore.jpg',
    'نمک، چربی، اسید، گرما': 'img/covers/cover-saltfat.jpg',
    'زاده‌شده برای دویدن': 'img/covers/cover-born-to-run.jpg',
    'سرمایه‌گذار باهوش': 'img/covers/cover-intelligent.jpg',
    'استراتژی اقیانوس آبی': 'img/covers/cover-blueocean.jpg',
    'افسانه کارآفرینی': 'img/covers/cover-emyth.jpg',
    'شرکت یک‌نفره': 'img/covers/cover-companyone.jpg',
    'جنگ بازاریابی': 'img/covers/cover-marketingwar.jpg',
    'رازهای ذهن میلیونر': 'img/covers/cover-secretmillionaire.jpg',
    'ذهن میلیونر': 'img/covers/cover-millionairemind.jpg',
    'مبانی بازاریابی': 'img/covers/cover-marketingprinciples.jpg',
    'بازی درونی تنیس': 'img/covers/cover-innergame.jpg',
    'شش کلاه تفکر': 'img/covers/cover-sixhats.jpg',
    'تفکر جانبی': 'img/covers/cover-lateral.jpg',
    'رهبر بی‌عنوان': 'img/covers/cover-leadernotitle.jpg',
    'ساختن برای ماندن': 'img/covers/cover-builtlast.jpg',
    'اولین کارها را اول انجام بده': 'img/covers/cover-firstthings.jpg',
    'کارت را نشان بده': 'img/covers/cover-showwork.jpg',
    'توتم و تابو': 'img/covers/cover-totem.jpg',
    'گریز از آزادی': 'img/covers/cover-escapefreedom.jpg',
    'هنر بودن': 'img/covers/cover-artbeing.jpg',
    'خوش‌بینی آموخته‌شده': 'img/covers/cover-learnedoptimism.jpg',
    'شکوفایی': 'img/covers/cover-flourish.jpg',
    'فراتر از نظم': 'img/covers/cover-beyondorder.jpg',
    'تائو ته چینگ': 'img/covers/cover-tao.jpg',
    'هنر ذن و تیراندازی با کمان': 'img/covers/cover-zenarchery.jpg',
    'سکوت': 'img/covers/cover-silencekagge.jpg',
    'ذن و هنر مراقبت از موتورسیکلت': 'img/covers/cover-zenmoto.jpg',
    'دمیان': 'img/covers/cover-demian.jpg',
    'معجزه ذهن‌آگاهی': 'img/covers/cover-miraclemindfulness.jpg',
    'بینوایان': 'img/covers/cover-lesmis.jpg',
    'کنت مونت کریستو': 'img/covers/cover-montecristo.jpg',
    'سه تفنگدار': 'img/covers/cover-musketeers.jpg',
    'داستان دو شهر': 'img/covers/cover-twocities.jpg',
    'آرزوهای بزرگ': 'img/covers/cover-greatexpect.jpg',
    'بلندی‌های بادگیر': 'img/covers/cover-wuthering.jpg',
    'ماجراهای تام سایر': 'img/covers/cover-tomsawyer.jpg',
    'سفرهای گالیور': 'img/covers/cover-gulliver.jpg',
    'دن کیشوت': 'img/covers/cover-quixote.jpg',
    'اودیسه': 'img/covers/cover-odyssey.jpg',
    'جنگ و صلح': 'img/covers/cover-warpeace.jpg',
    'آنا کارنینا': 'img/covers/cover-annakarenina.jpg',
    'ربکا': 'img/covers/cover-rebecca.jpg',
    'موبی‌دیک': 'img/covers/cover-mobydick.jpg',
    'آلیس در سرزمین عجایب': 'img/covers/cover-alice.jpg',
    'ایلیاد': 'img/covers/cover-iliad.jpg',
    'کمدی الهی': 'img/covers/cover-divinecomedy.jpg',
    'گوژپشت نتردام': 'img/covers/cover-hunchback.jpg',
    'بادبادک‌باز': 'img/covers/cover-kiterunner.jpg',
    'هزار خورشید تابان': 'img/covers/cover-splendidsuns.jpg',
    'یوگا برای مبتدیان': 'img/covers/cover-yoga.jpg',
    'مراقبه برای مبتدیان': 'img/covers/cover-meditation.jpg',
    'بازگشت به عشق': 'img/covers/cover-returnlove.jpg',
    'قدرت قصد': 'img/covers/cover-powerintent.jpg',
    'قدرت تمرکز': 'img/covers/cover-powerfocus.jpg',
    'انضباط برابر آزادی': 'img/covers/cover-discipline.jpg',
    'آیین سخنرانی': 'img/covers/cover-publicspeaking.jpg',
    'سرعت اعتماد': 'img/covers/cover-speedtrust.jpg',
    'هنر اغواگری': 'img/covers/cover-seduction.jpg',
    'گاو بنفش': 'img/covers/cover-purplecow.jpg',
    'طراحی مدل کسب‌وکار': 'img/covers/cover-bmg.jpg',
    'تلنگر': 'img/covers/cover-nudge.jpg',
    'جهان تخت است': 'img/covers/cover-worldflat.jpg',
    'قانون پنجاهم': 'img/covers/cover-50law.jpg',
    'نمی‌توانی مرا بشکنی': 'img/covers/cover-canthurtme.jpg',
    'صبح معجزه‌آسا': 'img/covers/cover-miraclemorning.jpg',
    'ثروت ملت‌ها': 'img/covers/cover-wealthnations.jpg',
    'شهریار': 'img/covers/cover-prince.jpg',
    'ماجراهای شرلوک هولمز': 'img/covers/cover-sherlock.jpg',
    'کتاب جنگل': 'img/covers/cover-junglebook.jpg',
    'ماجراهای هاکلبری فین': 'img/covers/cover-huckfinn.jpg',
    'زنان کوچک': 'img/covers/cover-littlewomen.jpg',
    'جزیره گنج': 'img/covers/cover-treasureisland.jpg',
    'جمهور': 'img/covers/cover-republic.jpg',
    'برادران کارامازوف': 'img/covers/cover-karamazov.jpg',
    'مسخ': 'img/covers/cover-metamorphosis.jpg',
    'مادام بوواری': 'img/covers/cover-madamebovary.jpg',
    'حرف سرخ': 'img/covers/cover-scarletletter.jpg',
    'چنین گفت زرتشت': 'img/covers/cover-zarathustra.jpg',
    'دکتر جکیل و آقای هاید': 'img/covers/cover-jekyllhyde.jpg',
    'کریسمس کارول': 'img/covers/cover-christmascarol.jpg',
    'جادوگر شگفت‌انگیز اوز': 'img/covers/cover-oz.jpg',
    'بیست هزار فرسنگ زیر دریا': 'img/covers/cover-20000leagues.jpg',
    'ماشین زمان': 'img/covers/cover-timemachine.jpg',
    'فیزیک آینده': 'img/covers/cover-physicsfuture.jpg',
    'تکینگی نزدیک است': 'img/covers/cover-singularity.jpg',
    'انقلاب صنعتی چهارم': 'img/covers/cover-fourthindustrial.jpg',
    'جهان در پوست گردو': 'img/covers/cover-nutshell.jpg',
    'طرح بزرگ': 'img/covers/cover-granddesign.jpg',
    'اینشتین': 'img/covers/cover-einstein.jpg',
    'لئوناردو داوینچی': 'img/covers/cover-davinci.jpg',
    'دنیای پر از شیاطین': 'img/covers/cover-demonhaunted.jpg',
    'تاریخچه تقریباً همه چیز': 'img/covers/cover-shortaveraged.jpg',
    'نوآوران': 'img/covers/cover-innovators.jpg',
    'بدن سخن می‌گوید': 'img/covers/cover-bodyspeaks.jpg',
    'گفتگوهای دشوار': 'img/covers/cover-difficultconv.jpg',
    'سخنرانی عمومی به سبک تد': 'img/covers/cover-tedtalk.jpg',
    'مرزها': 'img/covers/cover-boundaries.jpg',
    'هفت اصل موفقیت در ازدواج': 'img/covers/cover-marriage7.jpg',
    'آدم‌های سمی': 'img/covers/cover-toxicpeople.jpg',
    'نه گفتن بدون احساس گناه': 'img/covers/cover-sayno.jpg',
    'بازی': 'img/covers/cover-thegame.jpg',
    'جنگ دنیاها': 'img/covers/cover-warworlds.jpg',
    'مرد نامرئی': 'img/covers/cover-invisibleman.jpg',
    'شبح اپرا': 'img/covers/cover-phantomopera.jpg',
    'جزیره دکتر مورو': 'img/covers/cover-moreau.jpg',
    'خاستگاه گونه‌ها': 'img/covers/cover-origin.jpg',
    'لویاتان': 'img/covers/cover-leviathan.jpg',
    'درباره آزادی': 'img/covers/cover-onliberty.jpg',
    'رومئو و ژولیت': 'img/covers/cover-romeojuliet.jpg',
    'پیتر پن': 'img/covers/cover-peterpan.jpg',
    'بابا لنگ‌دراز': 'img/covers/cover-longlegs.jpg',
    'قصه‌های برادران گریم': 'img/covers/cover-grimms.jpg',
    'هایدی': 'img/covers/cover-heidi.jpg',
    'آنِ شرلی در گرین گیبلز': 'img/covers/cover-anne.jpg',
    'باغ رازآلود': 'img/covers/cover-secretgarden.jpg',
    'پولیانا': 'img/covers/cover-pollyanna.jpg',
    'پرنسس کوچک': 'img/covers/cover-littleprincess.jpg',
    'تس دوربروییل‌ها': 'img/covers/cover-tess.jpg',
    'میدل‌مارچ': 'img/covers/cover-middlemarch.jpg',
    'این بازاریابی است': 'img/covers/cover-thisismarketing.jpg',
    'همه بازاریابیم': 'img/covers/cover-allliars.jpg',
    'پول: بر بازی مسلط شوید': 'img/covers/cover-moneygame.jpg',
    'سرمایه': 'img/covers/cover-kapital.jpg',
    'نظریه عمومی اشتغال': 'img/covers/cover-generaltheory.jpg',
    'سهام عادی، سودهای غیرعادی': 'img/covers/cover-commonstocks.jpg',
    'نابهنجاری قابل پیش‌بینی': 'img/covers/cover-predictably.jpg',
    'استراتژی رقابتی': 'img/covers/cover-compstrategy.jpg',
    'همسایه میلیونر': 'img/covers/cover-nextmillionaire.jpg',
    'معامله در منطقه': 'img/covers/cover-tradingzone.jpg',
    'جایگاه‌یابی': 'img/covers/cover-positioning.jpg',
    'نقشه بازاریابی یک‌صفحه‌ای': 'img/covers/cover-1page.jpg',
    'انسان و سمبول‌هایش': 'img/covers/cover-mansymbols.jpg',
    'تمدن و ناخرسندی‌های آن': 'img/covers/cover-civilization.jpg',
    'جامعه سالم': 'img/covers/cover-healthysociety.jpg',
    'انسان در جستجوی خود': 'img/covers/cover-mansearch.jpg',
    'لوح سفید': 'img/covers/cover-blankslate.jpg',
    'ذهن چگونه کار می‌کند': 'img/covers/cover-howmindworks.jpg',
    'خاطرات، رؤیاها، اندیشه‌ها': 'img/covers/cover-memories.jpg',
    'آینده یک پندار': 'img/covers/cover-futureillusion.jpg',
    'داشتن یا بودن': 'img/covers/cover-havingbeing.jpg',
    'واقعیت‌درمانی': 'img/covers/cover-realitytherapy.jpg',
    'درمان مراجع‌محور': 'img/covers/cover-clientcentered.jpg',
    'درماندگی آموخته‌شده': 'img/covers/cover-learnedhelpless.jpg',
    'خلاقیت': 'img/covers/cover-creativity.jpg',
    'عقلانیت': 'img/covers/cover-rationality.jpg',
    'هوش‌های چندگانه': 'img/covers/cover-framesmind.jpg',
    'چگونه شاد باشیم': 'img/covers/cover-howhappy.jpg',
    'روان‌شناسی اجتماعی': 'img/covers/cover-socialpsych.jpg',
    'اصول روان‌شناسی': 'img/covers/cover-principlespsych.jpg',
    'بیداری غول درون': 'img/covers/cover-awakengiant.jpg',
    'ادامه بده': 'img/covers/cover-keepgoing.jpg',
    'استادی': 'img/covers/cover-mastery.jpg',
    'محرک': 'img/covers/cover-drive.jpg',
    'وقتی': 'img/covers/cover-when.jpg',
    'ضدشکننده': 'img/covers/cover-antifragile.jpg',
    'قوی سیاه': 'img/covers/cover-blackswan.jpg',
    'پوستی در بازی': 'img/covers/cover-skininthegame.jpg',
    'جاناتان مرغ دریایی': 'img/covers/cover-seagull.jpg',
    'هرجا بروی همان‌جایی': 'img/covers/cover-wherevergo.jpg',
    'صلح در هر قدم': 'img/covers/cover-peaceis.jpg',
    'قلب آموزه‌های بودا': 'img/covers/cover-heartbuddha.jpg',
    'گفتگو با خدا': 'img/covers/cover-conversationsgod.jpg',
    'سفر به شرق': 'img/covers/cover-journeyeast.jpg',
    'نارسیس و گولدموند': 'img/covers/cover-narcissus.jpg',
    'شجاعت': 'img/covers/cover-courage.jpg',
  'زندگی‌نامه بنجامین فرانکلین': 'img/covers/cover-franklin.jpg',
  'شش تأمل متافیزیکی': 'img/covers/cover-descartes.jpg',
  'ویرانه‌ها؛ تأملی بر انقلاب امپراتوری‌ها': 'img/covers/cover-ruins.jpg',
  'گیتانجالی': 'img/covers/cover-gitanjali.jpg',
  'قصه‌های هزار و یک شب': 'img/covers/cover-arabiannights.jpg',
  'جستارهایی در بودیسم ذن': 'img/covers/cover-zenessays.jpg',
  'راه آرامش': 'img/covers/cover-waypeace.jpg',
  'تخیل‌ها و رؤیاها': 'img/covers/cover-imaginations.jpg',
  'قدرت و چگونگی به‌دست‌آوردنش': 'img/covers/cover-sandow.jpg',
  'چگونه قوی شویم و قوی بمانیم': 'img/covers/cover-blaikie.jpg',
  'همیشه متناسب بمان': 'img/covers/cover-keepingfit.jpg',
  'تمرین روزانه': 'img/covers/cover-dailytraining.jpg',
  'سرزندگی برتر': 'img/covers/cover-vitality.jpg',
  'کلبه عمو تام': 'img/covers/cover-uncletom.jpg',
  'ماجراهای لیوپن، دزد نجیب‌زاده': 'img/covers/cover-lupin.jpg',
  'گم‌شده جهان': 'img/covers/cover-lostworld.jpg',
  'سی‌ونه گام': 'img/covers/cover-39steps.jpg',
  'اسکارلت پیمپرنل': 'img/covers/cover-pimpernel.jpg',
  'بیست سال بعد': 'img/covers/cover-twentyyears.jpg',
  'ماه سنگ': 'img/covers/cover-moonstone.jpg',
  'سن بی‌گناهی': 'img/covers/cover-ageinnocence.jpg',
  'خانه شادی': 'img/covers/cover-houseofmirth.jpg',
  'ایتان فروم': 'img/covers/cover-ethanfrome.jpg',
  'کاغذدیواری زرد': 'img/covers/cover-yellowwallpaper.jpg',
  'آثار ادگار آلن پو (جلد اول)': 'img/covers/cover-poetales.jpg',
  'کارمیلا': 'img/covers/cover-carmilla.jpg',
  'هدیه مغ‌ها و قصه‌های اُ. هنری': 'img/covers/cover-giftofmagi.jpg',
  'افسانه مرد خواب‌آلود': 'img/covers/cover-sleepyhollow.jpg',
  'شمال و جنوب': 'img/covers/cover-northsouth.jpg',
  'اتاقی با منظره': 'img/covers/cover-roomview.jpg',
  'پنج بچه و آن': 'img/covers/cover-fivechildren.jpg',
  'قصر آبی': 'img/covers/cover-bluecastle.jpg',
  'آوریل افسون‌شده': 'img/covers/cover-enchantedapril.jpg',
  'خانه و جهان': 'img/covers/cover-homeworld.jpg',
  'کرنفورد': 'img/covers/cover-cranford.jpg',
  'داستان یک مزرعه آفریقایی': 'img/covers/cover-africanfarm.jpg',
  'آینده ذهن': 'img/covers/cover-futuremind.jpg',
  'جهان‌های موازی': 'img/covers/cover-parallelworlds.jpg',
  'عصر ماشین‌های معنوی': 'img/covers/cover-spiritualmachines.jpg',
  'هوش مصنوعی: رویکردی نوین': 'img/covers/cover-aimodern.jpg',
  'زندگی دیجیتال': 'img/covers/cover-beingdigital.jpg',
  'ساعت‌ساز کور': 'img/covers/cover-blindwatchmaker.jpg',
  'جهان ظریف': 'img/covers/cover-elegantuniverse.jpg',
  'پنهان‌ترین واقعیت': 'img/covers/cover-hiddenreality.jpg',
  'تا پایان زمان': 'img/covers/cover-untilendtime.jpg',
  'بافت کیهان': 'img/covers/cover-fabriccosmos.jpg',
  'نقطه آبی کمرنگ': 'img/covers/cover-palebluedot.jpg',
  'قبیله': 'img/covers/cover-tribes.jpg',
  'روش اسپین': 'img/covers/cover-spinselling.jpg',
  'حقیقت درباره ناصادقی': 'img/covers/cover-truthdishonesty.jpg',
  'فروش چالشی': 'img/covers/cover-challengersale.jpg',
  'مزیت رقابتی': 'img/covers/cover-competitiveadv.jpg',
  'اقتصاد': 'img/covers/cover-mankiwecon.jpg',
  'لکسوس و درخت زیتون': 'img/covers/cover-lexusolive.jpg',
  'مدرسه کسب‌وکار': 'img/covers/cover-richdadbiz.jpg',
  'عشق هرگز کافی نیست': 'img/covers/cover-loveneverenough.jpg',
  'اصل پیتر': 'img/covers/cover-peterprinciple.jpg',
  'اصل پارکینسون': 'img/covers/cover-parkinsonslaw.jpg',
  'بازی درونی گلف': 'img/covers/cover-innergamegolf.jpg',
  'مدل‌های ذهنی': 'img/covers/cover-greatmentalmodels.jpg',
  'قدرت': 'img/covers/cover-thepower.jpg',
  'قهرمان': 'img/covers/cover-herobyrne.jpg',
  'رهبری بر پایه اصول': 'img/covers/cover-principlecentered.jpg',
  'هفت عادت خانواده‌های مؤثر': 'img/covers/cover-7habitsfamilies.jpg',
  'قدیس، موج‌سوار و مدیر عامل': 'img/covers/cover-saintsurferceo.jpg',
  'عالی تا ابد': 'img/covers/cover-builttolast.jpg',
  'نوآوری و کارآفرینی': 'img/covers/cover-innovationent.jpg',
  'مدیریت': 'img/covers/cover-managementdrucker.jpg',
  'مدیریت آینده': 'img/covers/cover-managingfuture.jpg',
  'چالش مدیریت': 'img/covers/cover-mgmtchallenges.jpg',
  'مدیریت خود': 'img/covers/cover-managingoneself.jpg',
  'قدرت اراده': 'img/covers/cover-willpower.jpg',
  '۳۳ استراتژی جنگ': 'img/covers/cover-33strategies.jpg',
  'قوانین طبیعت انسان': 'img/covers/cover-lawshumannature.jpg',
  'قانون ده برابر': 'img/covers/cover-10xrule.jpg',
  'پنجمین فرمان': 'img/covers/cover-fifthdiscipline.jpg',
  'در جستجوی برتری': 'img/covers/cover-insearchexcellence.jpg',
  'برنده شدن': 'img/covers/cover-winningwelch.jpg',
  'آیاکوکا': 'img/covers/cover-iacocca.jpg',
  'ساخته‌شده در آمریکا': 'img/covers/cover-madeinamerica.jpg',
  'ماجرای مک‌دونالد': 'img/covers/cover-grindingitout.jpg',
  'زندگی و کار من': 'img/covers/cover-mylifeandwork.jpg',
  'طراحی برای دنیای واقعی': 'img/covers/cover-designrealworld.jpg',
  'هنر خوب زیستن': 'img/covers/cover-artgoodlife.jpg',
  'نیمه تاریک وجود': 'img/covers/cover-darkside.jpg',
  'هدیه': 'img/covers/cover-thepresent.jpg',
  'قله‌ها و دره‌ها': 'img/covers/cover-peaksvalleys.jpg',
  'سخن گفتن سکوت': 'img/covers/cover-stillnessspeaks.jpg',
  'پنجمین میثاق': 'img/covers/cover-fifthagreement.jpg',
  'هنر خوشحالی': 'img/covers/cover-arthappiness.jpg',
  'رهایی از دانسته‌ها': 'img/covers/cover-freedomknown.jpg',
  'وابی‌سابی': 'img/covers/cover-wabisabi.jpg',
  'شروع از جایی که هستی': 'img/covers/cover-startwhereyouare.jpg',
  'دوستی با خدا': 'img/covers/cover-friendshipgod.jpg',
  'قدرت درون تو': 'img/covers/cover-healyourlife.jpg',
  'قلمرو اشتباهات شما': 'img/covers/cover-erroneouszones.jpg',
  'بلوغ': 'img/covers/cover-maturityosho.jpg',
  'عشق، آزادی و تنهایی': 'img/covers/cover-lovefreedom.jpg',
  'سفر روح': 'img/covers/cover-journeyofsouls.jpg',
  'سرنوشت روح': 'img/covers/cover-destinyofsouls.jpg',
  'زندگی پس از زندگی': 'img/covers/cover-lifeafterlife.jpg',
  'منطق‌الطیر': 'img/covers/cover-conferencebirds.jpg',
  'تذکرةالاولیا': 'img/covers/cover-tazkira.jpg',
  'اسرارنامه': 'img/covers/cover-asrarnameh.jpg',
  'الهی‌نامه': 'img/covers/cover-ilahinama.jpg',
  'هفت اورنگ': 'img/covers/cover-haftawrang.jpg',
  'گلشن راز': 'img/covers/cover-golshanraz.jpg',
  'فتوحات مکیه': 'img/covers/cover-futuhatmakkiyya.jpg',
  'فصوص الحکم': 'img/covers/cover-fususlhikam.jpg',
  'کیمیای سعادت': 'img/covers/cover-kimiyasaadat.jpg',
  'احیاء علوم‌الدین': 'img/covers/cover-ihyaulum.jpg',
  'تهافت الفلاسفه': 'img/covers/cover-tahafut.jpg',
  'اخلاق ناصری': 'img/covers/cover-akhlaqnaseri.jpg',
  'هوش اجتماعی': 'img/covers/cover-socialintelligence.jpg',
  'چهار کهن‌الگو': 'img/covers/cover-fourarchetypes.jpg',
  'روان‌شناسی دین': 'img/covers/cover-psychreligion.jpg',
  'پاسخ به ایوب': 'img/covers/cover-answerjob.jpg',
  'سه مقاله در باب نظریه جنسی': 'img/covers/cover-threeessays.jpg',
  'موسی و یکتاپرستی': 'img/covers/cover-mosesmonotheism.jpg',
  'روان‌پاتولوژی زندگی روزمره': 'img/covers/cover-psychopathology.jpg',
  'شناخت طبیعت انسان': 'img/covers/cover-understandinghuman.jpg',
  'علم زندگی': 'img/covers/cover-scienceliving.jpg',
  'انسان برای خود': 'img/covers/cover-manforhimself.jpg',
  'کودکی، جوانی و جامعه': 'img/covers/cover-childhoodsociety.jpg',
  'هویت، جوانی و بحران': 'img/covers/cover-identityyouth.jpg',
  'رفتارگرایی': 'img/covers/cover-behaviorism.jpg',
  'ورای آزادی و کرامت': 'img/covers/cover-beyondfreedom.jpg',
  'والدن دو': 'img/covers/cover-waldentwo.jpg',
  'یادگیری اجتماعی': 'img/covers/cover-sociallearning.jpg',
  'خودکارآمدی': 'img/covers/cover-selfefficacy.jpg',
  'انگیزش و شخصیت': 'img/covers/cover-motivationpersonality.jpg',
  'به سوی روان‌شناسی بودن': 'img/covers/cover-towardpsychbeing.jpg',
  'عشق و اراده': 'img/covers/cover-loveandwill.jpg',
  'شجاعت خلاقیت': 'img/covers/cover-couragetocreate.jpg',
  'روان‌درمانی اگزیستانسیال': 'img/covers/cover-existentialpsych.jpg',
  'انسان شدن': 'img/covers/cover-becomingperson.jpg',
  'گشتالت‌درمانی': 'img/covers/cover-gestalttherapy.jpg',
  'سیاست خانواده': 'img/covers/cover-politicsfamily.jpg',
  'هیجان‌های آشکار': 'img/covers/cover-emotionsrevealed.jpg',
  'دروغ‌هایی که می‌گوییم': 'img/covers/cover-tellinglies.jpg',
  'فراطبیعی شدن': 'img/covers/cover-becomingsupernatural.jpg',
  'روان‌شناسی رنگ‌ها': 'img/covers/cover-psychologycolor.jpg',
  'درمان شناختی رفتاری': 'img/covers/cover-cbtbeck.jpg',
  'وقتی اضطراب حمله می‌کند': 'img/covers/cover-whenpanicattacks.jpg',
  'عقل، احساس و رفتار': 'img/covers/cover-reasonemotion.jpg',
  'درمان شناختی و اختلالات هیجانی': 'img/covers/cover-cognitivetherapyemotional.jpg',
  'انسان اجتماعی': 'img/covers/cover-socialanimal.jpg',
  'روان‌شناسی عزت نفس': 'img/covers/cover-psychselfesteem.jpg',
  'نقشه‌های معنا': 'img/covers/cover-mapsofmeaning.jpg',
  'مغز زنان': 'img/covers/cover-femalebrain.jpg',
  'مغز مردان': 'img/covers/cover-malebrain.jpg',
  'تنوع تجربه دینی': 'img/covers/cover-varietiesreligious.jpg',
  'پدیدارشناسی ادراک': 'img/covers/cover-phenomenologyperception.jpg',
  'روان‌شناسی هوش': 'img/covers/cover-psychologyintelligence.jpg',
  'بازی و واقعیت': 'img/covers/cover-playingreality.jpg',
  'روان‌شناسی تکاملی': 'img/covers/cover-evolutionarypsych.jpg',
  'بال‌های شکسته': 'img/covers/cover-brokenwings.jpg',
  'سرگردان': 'img/covers/cover-wanderergibran.jpg',
  'باغ پیامبر': 'img/covers/cover-gardenprophet.jpg',
  'باد، شن و ستاره': 'img/covers/cover-windsandstars.jpg',
  'زمین انسان‌ها': 'img/covers/cover-terredeshommes.jpg',
  'پست جنوب': 'img/covers/cover-southernmail.jpg',
  'مامان و معنای زندگی': 'img/covers/cover-mommayalom.jpg',
  'تخت روان‌پزشکی': 'img/covers/cover-lyingcouch.jpg',
  'درمان شوپنهاور': 'img/covers/cover-schopenhauercure.jpg',
  'خیره به خورشید': 'img/covers/cover-staringatthesun.jpg',
  'مسئله اسپینوزا': 'img/covers/cover-spinozaproblem.jpg',
  'هنر درمان': 'img/covers/cover-giftoftherapy.jpg',
  'بار هستی': 'img/covers/cover-unbearablelightness.jpg',
  'شوخی': 'img/covers/cover-thejokekundera.jpg',
  'زندگی جای دیگری است': 'img/covers/cover-lifeelsewhere.jpg',
  'جاودانگی': 'img/covers/cover-immortalitykundera.jpg',
  'هویت': 'img/covers/cover-identitykundera.jpg',
  'کندی': 'img/covers/cover-slowness.jpg',
  'بیگانه': 'img/covers/cover-thestranger.jpg',
  'افسانه سیزیف': 'img/covers/cover-mythofsisyphus.jpg',
  'سقوط': 'img/covers/cover-thefallcamus.jpg',
  'انسان شورشی': 'img/covers/cover-therebel.jpg',
  'مرگ خوش': 'img/covers/cover-happydeath.jpg',
  'دنیای سوفی': 'img/covers/cover-sophiesworld.jpg',
  'راز فال ورق': 'img/covers/cover-solitairemystery.jpg',
  'ورونیکا تصمیم می‌گیرد بمیرد': 'img/covers/cover-veronikadecides.jpg',
  'یازده دقیقه': 'img/covers/cover-elevenminutes.jpg',
  'بریدا': 'img/covers/cover-brida.jpg',
  'زهیر': 'img/covers/cover-thezahir.jpg',
  'آلف': 'img/covers/cover-alephcoelho.jpg',
  'شیطان و دوشیزه پریم': 'img/covers/cover-devilandmissprym.jpg',
  'کنار رودخانه پیدرا': 'img/covers/cover-riverpiedra.jpg',
  'کوه پنجم': 'img/covers/cover-fifthmountain.jpg',
  'رستاخیز': 'img/covers/cover-resurrectiontolstoy.jpg',
  'مرگ ایوان ایلیچ': 'img/covers/cover-ivanilyich.jpg',
  'سونات کرویتسر': 'img/covers/cover-kreutzersonata.jpg',
  'حاجی مراد': 'img/covers/cover-hadjimurat.jpg',
  'اعترافات': 'img/covers/cover-aconfessiontolstoy.jpg',
  'ابله': 'img/covers/cover-theidiot.jpg',
  'شیاطین': 'img/covers/cover-demonsdost.jpg',
  'یادداشت‌های زیرزمینی': 'img/covers/cover-notesunderground.jpg',
  'خاطرات خانه مردگان': 'img/covers/cover-housedead.jpg',
  'شب‌های روشن': 'img/covers/cover-whitenights.jpg',
  'قمارباز': 'img/covers/cover-thegambler.jpg',
  'بیچارگان': 'img/covers/cover-poorfolk.jpg',
  'همزاد': 'img/covers/cover-thedouble.jpg',
  'توهین‌شدگان و تحقیرشدگان': 'img/covers/cover-insultedhumiliated.jpg',
  'باغ آلبالو': 'img/covers/cover-cherryorchard.jpg',
  'سه خواهر': 'img/covers/cover-threesisters.jpg',
  'مرغ دریایی': 'img/covers/cover-theseagull.jpg',
  'دایی وانیا': 'img/covers/cover-unclevanya.jpg',
  'پیرمرد و دریا': 'img/covers/cover-oldmansea.jpg',
  'وداع با اسلحه': 'img/covers/cover-farewellarms.jpg',
  'داشتن و نداشتن': 'img/covers/cover-tohaveandhavenot.jpg',
  'زنگ‌ها برای که به صدا درمی‌آیند': 'img/covers/cover-forwhombelltolls.jpg',
  'برف‌های کیلیمانجارو': 'img/covers/cover-snowkilimanjaro.jpg',
  'خورشید همچنان طلوع می‌کند': 'img/covers/cover-sunalsorises.jpg',
  'موش‌ها و آدم‌ها': 'img/covers/cover-ofmiceandmen.jpg',
  'خوشه‌های خشم': 'img/covers/cover-grapesofwrath.jpg',
  'شرق بهشت': 'img/covers/cover-eastofeden.jpg',
  'فرنی و زویی': 'img/covers/cover-frannyzooey.jpg',
  'نه داستان': 'img/covers/cover-ninestories.jpg',
  '۱۹۸۴': 'img/covers/cover-1984orwell.jpg',
  'راه ویگان': 'img/covers/cover-wiganpier.jpg',
  'درهای ادراک': 'img/covers/cover-doorsofperception.jpg',
  'جزیره': 'img/covers/cover-islandhuxley.jpg',
  'سرچشمه': 'img/covers/cover-fountainhead.jpg',
  'خشم و هیاهو': 'img/covers/cover-soundandfury.jpg',
  'روشنایی در ماه اوت': 'img/covers/cover-lightinaugust.jpg',
  'گوربه‌گور': 'img/covers/cover-asilaydying.jpg',
  'صد سال تنهایی': 'img/covers/cover-hundredyearssolitude.jpg',
  'پاییز پدرسالار': 'img/covers/cover-autumnpatriarch.jpg',
  'عشق در زمان وبا': 'img/covers/cover-loveincholera.jpg',
  'خاطرات دلبرکان غمگین من': 'img/covers/cover-melancholywhores.jpg',
  'ژنرال در هزارتو': 'img/covers/cover-generallabyrinth.jpg',
  'کسی به سرهنگ نامه نمی‌نویسد': 'img/covers/cover-colonelwrites.jpg',
  'وقایع‌نگاری مرگ از پیش اعلام‌شده': 'img/covers/cover-chronicledeath.jpg',
  'الف': 'img/covers/cover-thealephborges.jpg',
  'فیکشن‌ها': 'img/covers/cover-collectedfictions.jpg',
  'هفت شب': 'img/covers/cover-sevennights.jpg',
  'محاکمه': 'img/covers/cover-thetrial.jpg',
  'قلعه': 'img/covers/cover-thecastle.jpg',
  'نامه به پدر': 'img/covers/cover-letterfather.jpg',
  'کرگدن‌ها': 'img/covers/cover-rhinoceros.jpg',
  'آوازخوان کله‌طاس': 'img/covers/cover-baldsoprano.jpg',
  'در انتظار گودو': 'img/covers/cover-waitingforgodot.jpg',
  'خانه عروسک': 'img/covers/cover-dollshouse.jpg',
  'اشباح': 'img/covers/cover-ghostsibsen.jpg',
  'دشمن مردم': 'img/covers/cover-enemypeople.jpg',
  'پر گینت': 'img/covers/cover-peergynt.jpg',
  'ترس و لرز': 'img/covers/cover-fearandtrembling.jpg',
  'فراسوی نیک و بد': 'img/covers/cover-beyondgoodandevil.jpg',
  'تبارشناسی اخلاق': 'img/covers/cover-genealogymorality.jpg',
  'دانش شاد': 'img/covers/cover-gayscience.jpg',
  'اراده معطوف به قدرت': 'img/covers/cover-willtopower.jpg',
  'جهان به‌منزله اراده و بازنمود': 'img/covers/cover-worldwillrepresentation.jpg',
  'حکمت زندگی': 'img/covers/cover-wisdomoflife.jpg',
  'هنر همیشه درست بودن': 'img/covers/cover-artofbeingright.jpg',
  'گفتار در روش': 'img/covers/cover-discoursemethod.jpg',
  'تأملات در فلسفه اولی': 'img/covers/cover-meditationsfirst.jpg',
  'اخلاق': 'img/covers/cover-ethicsspinoza.jpg',
  'جستارها': 'img/covers/cover-essaysmontaigne.jpg',
  'اندیشه‌ها': 'img/covers/cover-penseeapascal.jpg',
  'رساله منطقی فلسفی': 'img/covers/cover-tractatus.jpg',
  'مسائل فلسفه': 'img/covers/cover-problemsphilosophy.jpg',
  'تاریخ فلسفه غرب': 'img/covers/cover-westernphilosophy.jpg',
  'نامه به لوسیلیوس': 'img/covers/cover-lettersstoic.jpg',
  'دفترچه اپیکتتوس': 'img/covers/cover-enchiridion.jpg',
  'تهوع': 'img/covers/cover-nausea.jpg',
  'اگزیستانسیالیسم و بشرانگاری': 'img/covers/cover-existentialismhumanism.jpg',
  'دیوار': 'img/covers/cover-thewall.jpg',
  'مثنوی معنوی': 'img/covers/cover-masnavi.jpg',
  'فیه ما فیه': 'img/covers/cover-fihimafih.jpg',
  'مقالات شمس': 'img/covers/cover-maqalatshams.jpg',
  'گلستان': 'img/covers/cover-golestan.jpg',
  'بوستان': 'img/covers/cover-bustan.jpg',
  'دیوان حافظ': 'img/covers/cover-divanhafez.jpg',
  'شاهنامه': 'img/covers/cover-shahnameh.jpg',
  'بوف کور': 'img/covers/cover-blindowl.jpg',
  'سه قطره خون': 'img/covers/cover-threedropsblood.jpg',
  'زنده به گور': 'img/covers/cover-buriedalive.jpg',
  'علویه خانم': 'img/covers/cover-alaviyehkhanom.jpg',
  'سگ ولگرد': 'img/covers/cover-straydog.jpg',
  'سووشون': 'img/covers/cover-savushun.jpg',
  'جزیره سرگردانی': 'img/covers/cover-wanderingisland.jpg',
  'ساربان سرگردان': 'img/covers/cover-wanderingcaravan.jpg',
  'سمفونی مردگان': 'img/covers/cover-symphonydead.jpg',
  'کلیدر': 'img/covers/cover-kelidar.jpg',
  'جای خالی سلوچ': 'img/covers/cover-emptysoluch.jpg',
  'مدیر مدرسه': 'img/covers/cover-schoolprincipal.jpg',
  'غرب‌زدگی': 'img/covers/cover-westoxification.jpg',
  'سنگی بر گوری': 'img/covers/cover-stoneongrave.jpg',
  'نون و القلم': 'img/covers/cover-breadandink.jpg',
  'خسی در میقات': 'img/covers/cover-manofstraw.jpg',
  'کویر': 'img/covers/cover-kavir.jpg',
  'فاطمه فاطمه است': 'img/covers/cover-fatimafatima.jpg',
  'گفتگوهای تنهایی': 'img/covers/cover-conversationssolitude.jpg',
  'پدر، مادر، ما متهمیم': 'img/covers/cover-fathermotheraccused.jpg',
  'بازگشت به خویشتن': 'img/covers/cover-returntoself.jpg',
  'انسان کامل': 'img/covers/cover-perfectman.jpg',
  'عرفان حافظ': 'img/covers/cover-mysticismhafez.jpg',
  'آزادی معنوی': 'img/covers/cover-spiritualfreedom.jpg',
  'انسان و ایمان': 'img/covers/cover-manandfaith.jpg',
  'عدل الهی': 'img/covers/cover-divinejustice.jpg',
  'سیری در نهج البلاغه': 'img/covers/cover-nahjbalagha.jpg',
  'شازده احتجاب': 'img/covers/cover-princeehtjab.jpg',
  'دایی جان ناپلئون': 'img/covers/cover-unclenapoleon.jpg',
  'چراغ‌ها را من خاموش می‌کنم': 'img/covers/cover-lightsoff.jpg',
  'عادت می‌کنیم': 'img/covers/cover-wegetused.jpg',
  'طعم گس خرمالو': 'img/covers/cover-bitterpersimmon.jpg',
  'قصه‌های مجید': 'img/covers/cover-majidtales.jpg',
  'شما که غریبه نیستید': 'img/covers/cover-notstranger.jpg',
  'تنگسیر': 'img/covers/cover-tangsir.jpg',
  'همسایه‌ها': 'img/covers/cover-theneighbors.jpg',
  'داستان یک شهر': 'img/covers/cover-storyofcity.jpg',
  'مدار صفر درجه': 'img/covers/cover-zerodegree.jpg',
  'همنوایی شبانه ارکستر چوب‌ها': 'img/covers/cover-nocturnalharmony.jpg',
  'ماهی سیاه کوچولو': 'img/covers/cover-littleblackfish.jpg',
  'چشم‌هایش': 'img/covers/cover-hereyes.jpg',
  'خمسه نظامی': 'img/covers/cover-khamseh.jpg',
  'لیلی و مجنون': 'img/covers/cover-laylamajnun.jpg',
  'خسرو و شیرین': 'img/covers/cover-khosrowshirin.jpg',
  'هفت‌پیکر': 'img/covers/cover-haftpeykar.jpg',
  'ویس و رامین': 'img/covers/cover-visramin.jpg',
  'دیوان شهریار': 'img/covers/cover-divanshahriar.jpg',
  'ایمان بیاوریم به آغاز فصل سرد': 'img/covers/cover-coldseason.jpg',
  'هوای تازه': 'img/covers/cover-freshair.jpg',
  'باغ آینه': 'img/covers/cover-mirrorgarden.jpg',
  'حجم سبز': 'img/covers/cover-greenvolume.jpg',
  'هشت کتاب': 'img/covers/cover-eightbooks.jpg',
  'زمستان': 'img/covers/cover-winterakhavan.jpg',
  'آخر شاهنامه': 'img/covers/cover-endshahnameh.jpg',
  'افسانه': 'img/covers/cover-legendnima.jpg',
  'رباعیات خیام': 'img/covers/cover-rubaiyat.jpg',
  'سفرنامه': 'img/covers/cover-safarnama.jpg',
  'قابوس‌نامه': 'img/covers/cover-qabusnama.jpg',
  'سیاست‌نامه': 'img/covers/cover-siyasatnama.jpg',
  'تاریخ بیهقی': 'img/covers/cover-historybeyhaqi.jpg',
  'تاریخ جهانگشا': 'img/covers/cover-jahangusha.jpg',
  'جامع التواریخ': 'img/covers/cover-jamialtawarikh.jpg',
  'عقل و احساس': 'img/covers/cover-senseandsensibility.jpg',
  'اما': 'img/covers/cover-emmaausten.jpg',
  'منسفیلد پارک': 'img/covers/cover-mansfieldpark.jpg',
  'الیور توئیست': 'img/covers/cover-olivertwist.jpg',
  'دیوید کاپرفیلد': 'img/covers/cover-davidcopperfield.jpg',
  'تس': 'img/covers/cover-tesshardy.jpg',
  'سرخ و سیاه': 'img/covers/cover-redandblack.jpg',
  'صومعه پارما': 'img/covers/cover-charterhouse.jpg',
  'بابا گوریو': 'img/covers/cover-fathergoriot.jpg',
  'اوژنی گرانده': 'img/covers/cover-eugeniegrandet.jpg',
  'دراکولا': 'img/covers/cover-dracula.jpg',
  'سگ باسکرویل': 'img/covers/cover-houndbaskervilles.jpg',
  'قتل در قطار شرق': 'img/covers/cover-orientexpress.jpg',
  'نام گل سرخ': 'img/covers/cover-nameofrose.jpg',
  'در جستجوی زمان از دست رفته': 'img/covers/cover-losttimeproust.jpg',
  'اولیس': 'img/covers/cover-ulysses.jpg',
  'اتاقی از آن خود': 'img/covers/cover-roomonesown.jpg',
  'خانم دالووی': 'img/covers/cover-mrsdalloway.jpg',
  'به سوی فانوس دریایی': 'img/covers/cover-tothelighthouse.jpg',
  'پرتره بانویی': 'img/covers/cover-portraitlady.jpg',
  'عصر معصومیت': 'img/covers/cover-ageofinnocence.jpg',
  'باغ وحش شیشه‌ای': 'img/covers/cover-glassmenagerie.jpg',
  'تراموایی به نام هوس': 'img/covers/cover-streetcar.jpg',
  'مرگ فروشنده': 'img/covers/cover-deathsalesman.jpg',
  'سفر شبانه یک روز طولانی': 'img/covers/cover-longdayjourney.jpg',
  'دایره گچی قفقازی': 'img/covers/cover-chalkcircle.jpg',
  'مادر شجاع': 'img/covers/cover-mothercourage.jpg',
  'زندگی گالیله': 'img/covers/cover-galileo.jpg',
  'تارفه': 'img/covers/cover-tartuffe.jpg',
  'خسیس': 'img/covers/cover-miser.jpg',
  'ادیپ شهریار': 'img/covers/cover-oedipus.jpg',
  'آنتیگونه': 'img/covers/cover-antigone.jpg',
  'ابرها': 'img/covers/cover-clouds.jpg',
  'زندگی‌های موازی': 'img/covers/cover-parallellives.jpg',
  'تاریخ هرودوت': 'img/covers/cover-herodotus.jpg',
  'ضیافت': 'img/covers/cover-symposium.jpg',
  'دفاعیه سقراط': 'img/covers/cover-apology.jpg',
  'فایدون': 'img/covers/cover-phaedo.jpg',
  'اخلاق نیکوماخوس': 'img/covers/cover-nicomachean.jpg',
  'سیاست': 'img/covers/cover-politicsaristotle.jpg',
  'فن شعر': 'img/covers/cover-poetics.jpg',
  'متافیزیک': 'img/covers/cover-metaphysics.jpg',
  'طبیعت اشیا': 'img/covers/cover-naturethings.jpg',
  'تسلی فلسفه': 'img/covers/cover-consolation.jpg',
  'کوه جادو': 'img/covers/cover-magicmountain.jpg',
  'مرگ در ونیز': 'img/covers/cover-deathvenice.jpg',
  'گرسنگی': 'img/covers/cover-hunger.jpg',
  'کافکا در کرانه': 'img/covers/cover-kafkaontshore.jpg',
  'چوب نروژی': 'img/covers/cover-norwegianwood.jpg',
  '۱Q84': 'img/covers/cover-1q84.jpg',
  'تاریخ تمدن': 'img/covers/cover-orientalheritage.jpg',
  'لذت‌های فلسفه': 'img/covers/cover-pleasuresphilosophy.jpg',
  'داستان زندگی من': 'img/covers/cover-helenkeller.jpg',
  'من مالالا هستم': 'img/covers/cover-iammalala.jpg',
  'راه طولانی به سوی آزادی': 'img/covers/cover-longwalkfreedom.jpg',
  'داستان آزمایش‌هایم با حقیقت': 'img/covers/cover-myexperiments.jpg',
  'مده‌آ': 'img/covers/cover-medea.jpg',
  'دختر ناخدا': 'img/covers/cover-captainsdaughter.jpg',
  'یوگنی آنگین': 'img/covers/cover-eugeneonegin.jpg',
  'قهرمان زمان ما': 'img/covers/cover-heroourtime.jpg',
  'نفوس مرده': 'img/covers/cover-deadsouls.jpg',
  'شنل': 'img/covers/cover-overcoat.jpg',
  'پدران و پسران': 'img/covers/cover-fatherssons.jpg',
  'ابلوموف': 'img/covers/cover-oblomov.jpg',
  'مادر': 'img/covers/cover-mothergorky.jpg',
  'چرم ساغری': 'img/covers/cover-peaudechagrin.jpg',
  'خانه متروک': 'img/covers/cover-bleakhouse.jpg',
  'شاهزاده و گدا': 'img/covers/cover-princepauper.jpg',
  'خواهر کری': 'img/covers/cover-sistercarrie.jpg',
  'تراژدی آمریکایی': 'img/covers/cover-americantragedy.jpg',
  'بابیت': 'img/covers/cover-babbitt.jpg',
  'در راه': 'img/covers/cover-ontheroad.jpg',
  'سلاخ‌خانه شماره پنج': 'img/covers/cover-slaughterhouse5.jpg',
  'تبصره ۲۲': 'img/covers/cover-catch22.jpg',
  'فارنهایت ۴۵۱': 'img/covers/cover-fahrenheit451.jpg',
  'سرود': 'img/covers/cover-anthem.jpg',
  'ما': 'img/covers/cover-wezamyatin.jpg',
  'نام من سرخ': 'img/covers/cover-mynameisred.jpg',
  'برف': 'img/covers/cover-snowpamuk.jpg',
  'موزه بی‌گناهی': 'img/covers/cover-museuminnocence.jpg',
  'کوری': 'img/covers/cover-blindness.jpg',
  'بینایی': 'img/covers/cover-seeing.jpg',
  'خدای چیزهای کوچک': 'img/covers/cover-godsmallthings.jpg',
  'شوهر آهو خانم': 'img/covers/cover-ahooukhanom.jpg',
  'دکتر نون زنش را بیشتر از مصدق دوست دارد': 'img/covers/cover-drnoun.jpg',
  'من او': 'img/covers/cover-manoo.jpg',
  'قیدار': 'img/covers/cover-gheydar.jpg',
  'بامداد خمار': 'img/covers/cover-bamdadkhomar.jpg',
  'آتش بدون دود': 'img/covers/cover-atashbedoon.jpg',
  'یک عاشقانه آرام': 'img/covers/cover-aasheghane.jpg',
  'چهل نامه کوتاه به همسرم': 'img/covers/cover-fortyletters.jpg',
  'کیم': 'img/covers/cover-kimkipling.jpg',
  'رابینسون کروزوئه': 'img/covers/cover-robinsoncrusoe.jpg',
  'دون کیشوت': 'img/covers/cover-donquixote.jpg',
  'کاندید': 'img/covers/cover-candide.jpg',
  'امیل': 'img/covers/cover-emile.jpg',
  'قرارداد اجتماعی': 'img/covers/cover-socialcontract.jpg',
  'روح القوانین': 'img/covers/cover-spiritoflaws.jpg',
  'داستان فلسفه': 'img/covers/cover-storyphilosophy.jpg',
  'دو قرن سکوت': 'img/covers/cover-twocenturies.jpg',
  'کارنامه اسلام': 'img/covers/cover-karnameeslam.jpg',
  'آغاز کنید': 'img/covers/cover-startgodin.jpg',
  'تمرین عملی ورزش‌ها': 'img/covers/cover-practicaltraining.jpg',
  'موبی دیک': 'img/covers/cover-mobydick.jpg',
  };
  const WIKI_LINKS = {
    'عادت‌های اتمی': 'https://en.wikipedia.org/wiki/Atomic_Habits',
    'قدرت عادت': 'https://en.wikipedia.org/wiki/The_Power_of_Habit',
    'انسان در جستجوی معنا': 'https://en.wikipedia.org/wiki/Man%27s_Search_for_Meaning',
    'قدرت اکنون': 'https://en.wikipedia.org/wiki/The_Power_of_Now',
    'هنر جنگ': 'https://en.wikipedia.org/wiki/The_Art_of_War',
    'غرور و تعصب': 'https://en.wikipedia.org/wiki/Pride_and_Prejudice',
    'فرانکنشتاین': 'https://en.wikipedia.org/wiki/Frankenstein',
    'والدن': 'https://en.wikipedia.org/wiki/Walden',
    'تأملات': 'https://en.wikipedia.org/wiki/Meditations',
    'جین ایر': 'https://en.wikipedia.org/wiki/Jane_Eyre',
    'جنایت و مکافات': 'https://en.wikipedia.org/wiki/Crime_and_Punishment',
    'تصویر دوریان گری': 'https://en.wikipedia.org/wiki/The_Picture_of_Dorian_Gray',
    'انسان خردمند': 'https://en.wikipedia.org/wiki/Sapiens:_A_Brief_History_of_Humankind',
    'کیمیاگر': 'https://en.wikipedia.org/wiki/The_Alchemist_(novel)',
    'مزرعه حیوانات': 'https://en.wikipedia.org/wiki/Animal_Farm',
    'دنیای قشنگ نو': 'https://en.wikipedia.org/wiki/Brave_New_World',
    'گتسبی بزرگ': 'https://en.wikipedia.org/wiki/The_Great_Gatsby',
    'کشتن مرغ مقلد': 'https://en.wikipedia.org/wiki/To_Kill_a_Mockingbird',
    'ناطور دشت': 'https://en.wikipedia.org/wiki/The_Catcher_in_the_Rye',
    'شازده کوچولو': 'https://en.wikipedia.org/wiki/The_Little_Prince',
    'سیذارتا': 'https://en.wikipedia.org/wiki/Siddhartha_(novel)',
    'سخنان کنفوسیوس': 'https://en.wikipedia.org/wiki/Analects',
  };
  /* خلاصه‌ها بر پایه لید و بخش سیناپس مقاله ویکی‌پدیای هر کتاب (CC BY-SA) */
  const WIKI_SUMS = {
    'عادت‌های اتمی': '«عادت‌های اتمی» کتاب خودیاری سال ۲۰۱۸ جیمز کلیر است؛ درباره ساختن عادت خوب و ترک عادت بد. ادعای مرکزی آن، طبق مقاله ویکی‌پدیا، این است که اراده لازم برای غلبه بر یک عادت زیان‌بار با جایگزین‌کردن آرام آن با عادتی کوچک و کم‌زحمت ساخته می‌شود؛ یعنی «هر روز یک درصد بهتر شدن».\n\nکلیر می‌گوید هر عادت از چهار مرحله نشانه، اشتیاق، پاسخ و پاداش تشکیل می‌شود و مشکل اصلی ما خودِ ما نیستیم، بلکه «سیستم» ماست: شبکه موانع روانی که خودمان ساخته‌ایم. راه‌حل او تغییر هویت است، نه فقط رفتار؛ چنان‌که می‌گوید هدف دویدن ماراتن نیست، «هدف دونده شدن است». طراحی محیط درست هم بخش مهمی از روش اوست.',
    'قدرت عادت': '«قدرت عادت: چرا در زندگی و کسب‌وکار کاری را می‌کنیم که می‌کنیم» کتاب چارلز داهیگ، خبرنگار نیویورک تایمز، است که در فوریه ۲۰۱۲ منتشر شد و علم پشت ساختن و اصلاح عادت‌ها را بررسی می‌کند.\n\nدر مقاله ویکی‌پدیا، «حلقه عادت» سه عنصر دارد: نشانه، روتین و پاداش؛ و اشتیاق، محرک همه عادت‌هاست. «قانون طلایی تغییر عادت» می‌گوید اگر نشانه و پاداش را نگه داری و فقط روتین را عوض کنی، تغییر رخ می‌دهد، به شرط باور. داهیگ همچنین از «عادت‌های کلیدی» می‌گوید که مثل تمرکز بر ایمنی در شرکت آلكوا، بقیه عادت‌های سازمان را هم با خودشان می‌آورند.',
    'انسان در جستجوی معنا': 'این کتاب سال ۱۹۴۶ ویکتور فرانکل، تجربه او به‌عنوان زندانی اردوگاه‌های کار اجباری نازی در جنگ جهانی دوم را روایت می‌کند و روش روان‌درمانی او را شرح می‌دهد: پیدا‌کردن هدف در زندگی از سه راه؛ انجام یک کار، مراقبت از دیگری، یا یافتن معنا با تحمل رنج.\n\nفرانکل مشاهده کرد زندانی‌هایی که به هدفی مثبت برای آینده فکر می‌کردند و آن را در ذهنشان زنده نگه می‌داشتند، بیشتر زنده ماندند. بخش اول کتاب تحلیل تجربه او در اردوگاه است و بخش دوم نظریه‌اش، «لوگوتراپی»، را معرفی می‌کند.',
    'قدرت اکنون': '«قدرت اکنون: راهنمای روشن‌فکری معنوی» کتاب اکهارت توله است؛ گفتگویی درباره اینکه انسان‌ها با خودشان و دیگران چطور تعامل می‌کنند. مفاهیم خودآگاهی و حضور در لحظه، همراه با تمرین‌های ساده برای رسیدن به آن‌ها ارائه می‌شود.\n\nطبق مقاله ویکی‌پدیا، پیام مرکزی کتاب این است که مشکلات عاطفی انسان از یکی‌دانستن خود با ذهنش می‌آید و فقط لحظه حال واقعی است؛ گذشته و آینده ساخته فکرهای ما هستند. کتاب در سال ۱۹۹۷ منتشر شد، به ۳۳ زبان ترجمه شده و تا سال ۲۰۲۵ شانزده میلیون نسخه فروش داشته است.',
    'هنر جنگ': '«هنر جنگ» اثر سون تزو، استراتژیست چینی قرن‌ها پیش از میلاد، از مشهورترین متون نظامی جهان است. اصل محوری آن این است که بهترین پیروزی، جنگی است که اصلاً رخ نمی‌دهد؛ زیرا فرمانده ماهر دشمن را بدون نبرد و با کمترین هزینه شکست می‌دهد.\n\nعناصر پیروزی از نظر سون تزو شامل راه اخلاقی، آسمان و زمین (زمان و مکان)، فرمانده، انضباط و روش است. معروف‌ترین جمله کتاب: اگر خودت را بشناسی و دشمنت را بشناسی، در صد نبرد پیروز می‌شوی.',
    'غرور و تعصب': '«غرور و تعصب» رمان سال ۱۸۱۳ جین آستن است. الیزابت بنت، دختر دوم خانواده‌ای که پنج دختر دارد و ارث خانه فقط به پسر می‌رسد، در برابر آقای دارسی ثروتمند و مغرور قرار می‌گیرد.\n\nسوءتفاهم‌های اول، غرور دارسی و تعصب الیزابت، میان آن‌ها دیوار می‌سازد؛ حقیقت‌های پنهان به‌تدریج آشکار می‌شوند و هر دو شخصیت مجبور می‌شوند قضاوت اولشان را درباره خودشان و دیگری اصلاح کنند. آستن در این رمان، با طنزی ظریف طبقه اشراف انگلیس را نقد می‌کند.',
    'فرانکنشتاین': '«فرانکنشتاین؛ یا پرومته مدرن» رمان سال ۱۸۱۸ مری شلی است. ویکتور فرانکنشتاین، دانشجوی جوان ژنو، راز آفرینش زندگی را پیدا می‌کند و موجودی عظیم می‌سازد، اما از ترس او را رها می‌کند.\n\nهیولا که نام و خانواده‌ای ندارد، از خالقش مهربانی و پذیرش می‌خواهد و فقط طرد و خشونت می‌گیرد. این رمان را زاد ژانر علمی‌تخیلی می‌دانند و هشداری همیشگی است درباره مسئولیت خالق در برابر ساخته دست خودش.',
    'والدن': '«والدن؛ یا زندگی در جنگل» کتاب سال ۱۸۵۴ هنری دیوید تورو است. تورو دو سال و دو ماه و دو روز در کلبه‌ای که خودش کنار دریاچه والدن، میان جنگل‌های متعلق به دوستش رالف والدو امرسون نزدیک کانکورد ماساچوست، ساخته بود زندگی کرد.\n\nمتن کتاب بازتاب زندگی ساده او در طبیعت است: هم بیانیه استقلال شخصی، هم آزمایش اجتماعی، هم سفر کشف معنوی و تا اندازه‌ای راهنمای خوداتکایی. تورو مشاهدات دقیق علمی و شاعرانه‌اش از طبیعت را با هزینه دقیق زندگی ساده‌اش در هم می‌آمیزد.',
    'تأملات': '«تأملات» مجموعه نوشته‌های شخصی مارکوس اورلیوس، امپراتور روم در سال‌های ۱۶۱ تا ۱۸۰ میلادی، است که یادداشت‌های خصوصی او برای خودش و بازتاب‌هایش بر فلسفه رواقی را ثبت می‌کند.\n\nاو این دوازده کتاب را به زبان یونانی کوینه، به‌عنوان راهنمای خود و خودسازی نوشت؛ نه برای انتشار. همین صداقت شخصی است که کتاب را بعد از نزدیک دو هزار سال، هنوز یکی از خوانده‌شده‌ترین متون رواقی جهان کرده است.',
    'جین ایر': '«جین ایر» رمان سال ۱۸۴۷ شارلوت برونته است که با نام مستعار کرر بل منتشر شد. جین، دختر یتیمی سرسخت، پس از پرورشگاه و خانه عمه‌اش، معلم خانه ادوارد روچستر در تورن‌فیلد می‌شود و در آنجا راز هولناکی در اتاق زیرشیروانی پنهان است.\n\nاین رمان در ژانرهای گوتیک، بلوغ و عاشقانه قرار می‌گیرد و داستان زنی است که در جستجوی استقلال و عشق، کرامتش را با هیچ بهایی نمی‌فروشد.',
    'جنایت و مکافات': '«جنایت و مکافات» رمان فیودور داستایفسکی است. راسکولنیکوف، دانشجوی فقیر و مغرور، بر پایه نظریه‌ای پوچ که «آدم‌های غیرعادی» حق دارند از قانون بگذرند، مرتکب قتل می‌شود؛ اما وجدانش او را آرام نمی‌گذارد.\n\nبازرس پورفیری با پرسش‌های زیرکانه و روان‌شناختی‌اش او را قدم‌به‌قدم به اعتراف نزدیک می‌کند و سونیا، دختر جوانی که برای خانواده‌اش خودش را قربانی کرده، تنها کسی است که او را انسان می‌بیند. داستایفسکی در این رمان، روان آدمی را که میان غرور و وجدان گیر کرده، کالبدشکافی می‌کند.',
    'تصویر دوریان گری': '«تصویر دوریان گری» تنها رمان اسکار وایلد است. دوریان گری، جوانی فوق‌العاده زیبا، آرزو می‌کند پرتره‌اش به‌جای او پیر شود. لرد هنری با حرف‌های وسوسه‌انگیزش او را به لذت‌پرستی می‌کشاند و دوریان کم‌کم همه زشتی اخلاقی‌اش را در نقاشی می‌بیند؛ جایی که گذر زمان و گناهانش ثبت می‌شود.',
  };
  /* خلاصه‌های کامل تازه (نوشته‌شده در برنامه، بر پایه محتوای شناخته‌شده کتاب) */
  const SUMS2 = {
    'کیمیاگر': '«کیمیاگر» رمان پائولو کوئیلو است؛ داستان سانتیاگو، چوپان جوانی که رؤیایی تکراری او را در پی «افسانه شخصی»‌اش به سفری تا اهرام مصر می‌کشاند. در راه، کیمیاگری پیر را می‌بیند که یادش می‌دهد «زبان جهان» را بخواند و به نشانه‌ها اعتماد کند.\n\nسانتیاگو میان بیابان، راه‌زنان، عشق و شکست، کم‌کم می‌فهمد گنج واقعی همان چیزی است که در مسیرِ رفتن به دنبال رؤیا به دست می‌آورد. پیام مشهور کتاب این است: وقتی با تمام وجود چیزی را می‌خواهی، تمام کائنات دست‌به‌دست هم می‌دهند تا به آن برسی؛ و بزرگ‌ترین ترس انسان، ترس از شکست نیست، ترس از تحقق رؤیا است.',
    'مزرعه حیوانات': '«مزرعه حیوانات» تمثیل سیاسی جورج اورول است. حیوانات یک مزرعه علیه صاحب ظالم‌شان، آقای جونز، شورش می‌کنند و حکومت خودشان را می‌سازند؛ اما خوک‌هایی که رهبری را به دست گرفته‌اند، کم‌کم همان ظلم و دروغ حکومت قبلی را با شعار عدالت بازتولید می‌کنند.\n\nهفت فرمان انقلاب روی دیوار، یکی‌یکی به نفع قدرت‌مندان تحریف می‌شود تا سرانجام فقط یک جمله می‌ماند: «همه حیوانات برابرند، اما بعضی حیوانات برابرترند.» اورول در این رمان کوتاه نشان می‌دهد انقلاب چگونه می‌تواند توسط رهبران فاسد دزدیده شود و ایدئولوژی ابزار توجیه قدرت گردد.',
    'دنیای قشنگ نو': '«دنیای قشنگ نو» رمان آلدوس هاکسلی است و در آینده‌ای اتفاق می‌افتد که دولت جهانی با مهندسی ژنتیک، شرطی‌سازی از کودکی و داروی شادی‌بخش «سوما» جامعه‌ای کاملاً باثبات و بی‌دردسر ساخته است. در این دنیا هیچ‌کس پیر، بیمار یا ناراضی نیست؛ اما هیچ‌کس هم آزاد، عاشق یا خلاق نیست.\n\nرمان با ورود «جان وحشی» از بیرون این دنیای مصنوعی، نقدش را آشکار می‌کند: انسان شرطی‌شده نمی‌تواند میان شادی و حقیقت یکی را آزادانه انتخاب کند. هاکسلی دهه‌ها پیش مصرف‌گرایی، سرگرمی بی‌پایان و دست‌کاری روان انسان مدرن را پیش‌بینی کرد؛ کتاب همچنان یکی از هشدارهای اصلی درباره آینده تکنولوژیک است.',
    'گتسبی بزرگ': '«گتسبی بزرگ» رمان اسکات فیتزجرالد است. راوی، نیک کاراوی جوان، تابستان را در خانه‌ای کنار ویلای جی گتسبی می‌گذراند؛ مردی میلیونر و مرموز که مهمانی‌های افسانه‌ای می‌دهد و همه‌چیز را برای یک هدف می‌خواهد: برگرداندن عشق قدیمی‌اش، دیزی.\n\nگتسبی نماد رؤیای آمریکایی است: همه‌چیز را با پول می‌خرد جز گذشته را. چراغ سبز انتهای اسکله، همان آینده دست‌نیافتنی است که او عمرش را به دنبالش دوید. این رمان کوتاه مشهورترین تصویر ادبی از عصر جَز و پوچی زرق‌وبرق آن دوره است.',
    'کشتن مرغ مقلد': '«کشتن مرغ مقلد» رمان هارپر لی است و از نگاه اسکاوت، دخترکی شش‌ساله در جنوب آمریکا روایت می‌شود. پدرش آتیکوس، وکیل باوجدان شهر است که دفاع از مرد سیاه‌پوستی به نام تام رابینسون را که بی‌گناه به تجاوز متهم شده بر عهده می‌گیرد.\n\nدر دادگاه حقیقت روشن است، اما تعصب نژادی حکم می‌دهد. کتاب در کنار این تراژدی، دنیای کودکی اسکاوت و برادرش جم را نشان می‌دهد که زیر سایه همسایه گوشه‌گیر، بو رادلی، رشد می‌کنند. «کشتن مرغ مقلد» درس شجاعت اخلاقی و همدلی است: بیشتر آدم‌ها وقتی از زاویه دید دیگری نگاه کنند، بهتر می‌شوند.',
    'ناطور دشت': '«ناطور دشت» رمان جی. دی. سالینجر است و صدای هولدن کالفیلد، نوجوان شانزده‌ساله‌ای است که از مدرسه شبانه‌روزی اخراج شده و سه روز در نیویورک سرگردان می‌شود. هولدن همه بزرگ‌ترها را «فریبکار» می‌داند و تنها چیز حقیقی برایش خواهر کوچکش فوبی و دنیای بی‌آلایش کودکانه است.\n\nاو می‌خواهد «ناطور دشت» باشد؛ کسی که کنار پرتگاه دشت چاودار می‌ایستد و نمی‌گذارد بچه‌ها بیفتند. رمان با نثر بی‌پیرایه و طنز تلخ هولدن، یکی از ماندگارترین تصاویر سردرگمی نوجوانی و جستجوی اصالت در دنیای بزرگ‌سالان است.',
    'شازده کوچولو': '«شازده کوچولو» اثر آنتوان دو سنت‌اگزوپری است. خلبانی که هواپیمایش در صحرا خراب شده با پسرکی عجیب آشنا می‌شود که از سیارک کوچکی به نام B-612 آمده است. شازده از سفرش میان سیارک‌های مختلف و آدم‌های عجیبی مثل پادشاه، تاجر و جغرافی‌دان می‌گوید و از گل سرخش که در سیارکش تنها مانده دلتنگ است.\n\nهسته کتاب جمله روباه است: «آنچه اهلی کرده‌ای مسئولش هستی.» شازده کوچولو در ظاهر قصه کودکانه است، اما از دوستی، عشق، تنهایی و مسئولیت حرف می‌زند و یادمان می‌اندازد آدم‌های بزرگ چه رازهای مهمی را فراموش کرده‌اند.',
    'سیذارتا': '«سیذارتا» رمان هرمان هسه است. سیذارتا، پسر برهمن جوان، در جستجوی حقیقت و روشن‌شدن از خانه پدر می‌رود؛ سال‌ها نزد زاهدان و حتی کنار بودا می‌ایستد، اما می‌فهمد حقیقت را نمی‌توان از راه دیگری آموخت و هر کس باید راه خودش را برود.\n\nاو راه ثروت و لذت را هم امتحان می‌کند تا سرانجام کنار رودخانه نزد قایق‌ران سالخورده آرام می‌گیرد و یاد می‌گیرد به جای جنگیدن با زندگی، به آن گوش دهد. پیام کتاب این است: خرد گفتنی نیست؛ باید زندگی شود.',
    'انسان خردمند': '«انسان خردمند» تاریخ بشر به قلم یووال نوح هراری است. پرسش اصلی کتاب این است: چگونه یک میمون نسبتاً بی‌اهمیت آفریقایی توانست بر کل زمین مسلط شود؟ پاسخ هراری در سه انقلاب خلاصه می‌شود: انقلاب شناختی، انقلاب کشاورزی و انقلاب علمی.\n\nاز نظر او پول، امپراتوری، دین و شرکت‌ها «اسطوره‌های مشترک» هستند که چون همه به آن‌ها باور دارند قدرت واقعی پیدا می‌کنند. کتاب با نگاهی تند به گذشته انسان و آینده‌ای که فناوری برایش می‌سازد می‌پرسد: آیا در پایان موجودی بهتر از ما خواهد آمد؟',
    'چهار میثاق': '«چهار میثاق» اثر دون میگوئل روئیز بر پایه سنت تولتک نوشته شده است. کتاب می‌گوید انسان در کودکی با باورهای دیگران «اهلی» می‌شود و این باورها زندان ذهنش را می‌سازند؛ راه رهایی، بستن چهار پیمان شخصی است.\n\nچهار میثاق این‌هاست: بی‌نقص سخن بگو؛ چیزی را به خودت نگیر؛ حدس نزن؛ و همیشه بهترین کاری را که می‌توانی انجام بده. روئیز معتقد است اگر این چهار پیمان را نگه داری، ذهن از قضاوت، رنج و سوءتفاهم آزاد می‌شود و زندگی رنگ دیگری می‌گیرد.',
    'هنر ظریف بی‌خیالی': '«هنر ظریف بی‌خیالی» کتاب مارک منسن است و برعکس کتاب‌های مثبت‌اندیشی معمولی نوشته شده. منسن می‌گوید مشکل ما کمبود بی‌خیالی نیست؛ مشکل این است که چیزهای اشتباه برایمان مهم شده‌اند. پس پرسش درست این نیست که «چطور بیشتر لذت ببرم؟» بلکه این است: «چه رنجی را می‌خواهم تحمل کنم؟»\n\nاز نظر او زندگی سالم یعنی انتخاب ارزش‌های خوب، مثل مسئولیت و صداقت، و پذیرفتن این‌که در خیلی از موضوع‌ها باید شکست خورد و اشتباه بود. کتاب با طنز تند نشان می‌دهد خوشبختی از حل مسئله می‌آید، نه از فرار از آن.',
    'عادت‌های کوچک': '«عادت‌های کوچک» اثر بی‌جی فوگ، پژوهشگر رفتار دانشگاه استنفورد و صاحب مدل معروف FBM است. از نظر او هر رفتار وقتی رخ می‌دهد که انگیزه، توانایی و محرک هم‌زمان حاضر باشند؛ پس لازم نیست برای شروع انگیزه عظیم داشته باشی، کافی است رفتار را آن‌قدر کوچک کنی که انجامش ساده شود.\n\nروش فوگ این است: رفتار را به قدم‌های کوچک بشکن، آن را به یک عادت روزانه لنگر بینداز و پس از انجامش موفقیتت را جشن بگیر. موفقیت‌های ریز انگیزه می‌سازند و انگیزه عادت‌های بزرگ را؛ تغییرهای کوچک، همه‌چیز را عوض می‌کنند.',
    'جادوی فکر بزرگ': '«جادوی فکر بزرگ» اثر دیوید شوارتز است و می‌گوید اندازه فکر و باور انسان، سقف موفقیتش را تعیین می‌کند. شوارتز با مثال‌هایی از زندگی روزمره نشان می‌دهد آدم‌هایی که بزرگ فکر می‌کنند، فرصت‌ها را زودتر می‌بینند، اعتمادبه‌نفسشان بیشتر است و در چشم دیگران توانمندتر به نظر می‌رسند.\n\nکتاب تمرین‌های عملی هم دارد: تصویرسازی موفقیت، رهایی از بهانه‌جویی، شکستن عادت فکر کوچک و تمرین شجاعت در محیط کار و روابط. پیام اصلی‌اش ساده است: نخست فکرت را بزرگ کن، بعد عمل خودبه‌خود بزرگ می‌شود.',
    'قدرت ذهن ناخودآگاه': '«قدرت ذهن ناخودآگاه» از ژوزف مورفی می‌گوید ذهن ناخودآگاه مثل یک باغ است؛ هر باوری را که در آن بکاری، روزی همان را برداشت می‌کنی. به نظر مورفی، بخش بزرگی از سلامتی، ثروت و موفقیت ما از افکار و تلقین‌های تکرارشونده‌ای می‌آید که عمیقاً در ناخودآگاه نشسته‌اند.\n\nراه تغییر از نظر او دعا، تجسم، گفت‌وگوی درونی مثبت و تمرکز آرام پیش از خواب است؛ یعنی خواسته‌ات را چنان زنده در ذهنت ببینی که ناخودآگاه آن را مانند یک دستور تلقی کند. کتاب پر از داستان‌های واقعی تغییر زندگی با همین روش است.',
    'چه کسی پنیر مرا جابه‌جا کرد؟': 'داستان تمثیلی کتاب درباره چهار شخصیت است که در یک هزارتو به دنبال پنیر می‌گردند؛ پنیر نماد هر چیزی است که در زندگی می‌خواهیم، از شغل و ثروت تا آرامش. وقتی پنیر همیشگی ناپدید می‌شود، هر شخصیت به شیوه خودش واکنش نشان می‌دهد.\n\nدو موش کوچولو سریع خودشان را با تغییر وفق می‌دهند، اما دو آدمک مدتی درجا می‌زنند و غر می‌زنند. پیام کتاب روشن است: تغییر حتماً رخ می‌دهد؛ یا زود با آن کنار می‌آیی و پیش می‌روی، یا در گذشته‌ات می‌مانی و پنیرت را از دست می‌دهی.',
    'مدیر یک دقیقه‌ای': '«مدیر یک دقیقه‌ای» کتابی کوتاه و داستانی است درباره مدیر جوانی که به دنبال مدیری واقعی و مؤثر می‌گردد و سرانجام رازهای مدیریت را در یک کلاس یک‌دقیقه‌ای یاد می‌گیرد. روش او سه ترفند یک‌دقیقه‌ای دارد: هدف‌گذاری یک‌دقیقه‌ای، ستایش یک‌دقیقه‌ای و سرزنش یک‌دقیقه‌ای.\n\nایده اصلی کتاب این است که مدیریت خوب، نه سخت‌گیری دائمی است و نه لوس‌کردن کارکنان؛ بلکه روشن‌بودن هدف، بازخورد سریع و منصفانه و تمرکز بر رفتار است، نه شخصیت آدم‌ها. به همین دلیل هنوز یکی از پرفروش‌ترین کتاب‌های مدیریت دنیاست.',
    'شجاعت کامل نبودن': '«شجاعت کامل نبودن» گفت‌وگوی یک فیلسوف و یک جوان ناراضی است و بر پایه روان‌شناسی آلفرد آدلر نوشته شده است. جوان می‌گوید از قضاوت دیگران می‌ترسد و احساس خوشبختی نمی‌کند؛ فیلسوف پاسخ می‌دهد ریشه مشکل در هدف رفتار آدم‌هاست، نه در گذشته و ضربه‌های روانی آن.\n\nاز نظر کتاب، گذشته سرنوشت ما نیست و وقتی بدانیم دیگران چه هدفی از رفتارشان دارند، آزاد می‌شویم. خوشبختی یعنی شجاعت عادی‌بودن، نه تلاش برای کامل‌بودن و راضی‌کردن همه؛ زندگی دیگران را زندگی نکن، زندگی خودت را زندگی کن.',
    'جریان': '«جریان» اثر میهای چیک‌سنت‌میهای یکی از بنیادی‌ترین کتاب‌های روان‌شناسی مثبت است. او مفهوم جریان را معرفی می‌کند: حالتی از غرقگی کامل در کاری که در آن چالش و مهارت در تعادل‌اند؛ نه آن‌قدر سخت که اضطراب بگیری، نه آن‌قدر آسان که حوصله‌ات سر برود.\n\nچیک‌سنت‌میهای نشان می‌دهد خوشبختی پایدار از لذت‌های گذرا نمی‌آید، از درگیرشدن عمیق با هدف‌های معنادار می‌آید. راه رسیدن به جریان، هدف روشن، بازخورد فوری و تمرکز کامل روی فرایند کار است.',
    'هوش هیجانی': '«هوش هیجانی» دنیل گلمن این پرسش را مطرح می‌کند که چرا بعضی‌ها با وجود بهره هوشی معمولی در زندگی و کار موفق‌ترند؟ پاسخ او توانایی شناختن و مدیریت احساسات خود و دیگران است؛ یعنی هوش هیجانی. این توانایی پنج ستون دارد: خودآگاهی، خودکنترلی، انگیزه درونی، همدلی و مهارت اجتماعی.\n\nگلمن با پژوهش‌هایی از مغز و زندگی روزمره نشان می‌دهد هوش هیجانی آموختنی است و در موفقیت شغلی، رابطه‌ها و حتی تربیت کودک نقشی بزرگ‌تر از بهره هوشی دارد. کتاب یکی از آغازگران جنبش هوش هیجانی در جهان بود.',
    'نفوذ': '«نفوذ» رابرت چالدینی نتیجه سال‌ها پژوهش او درباره این است که چرا مردم بله می‌گویند. چالدینی شش اصل روان‌شناختی متقاعدسازی را معرفی می‌کند: تقابل، تعهد و همسانی، اثبات اجتماعی، علاقه و محبوبیت، اقتدار و کمیابی؛ و در ویرایش جدید اصل هفتم، وحدت را هم اضافه می‌کند.\n\nکتاب با مثال‌های واقعی از فروش، تبلیغات و کلاهبرداری نشان می‌دهد این اصل‌ها چطور ناخودآگاه روی تصمیم ما اثر می‌گذارند. شناختن آن‌ها هم در فروش و مذاکره به کارت می‌آید، هم سپری در برابر دست‌کاری دیگران است.',
    'بازی‌هایی که مردم بازی می‌کنند': '«بازی‌هایی که مردم بازی می‌کنند» از اریک برن، بنیان‌گذار تحلیل رفتار متقابل است. برن می‌گوید بیشتر رابطه‌های ما در سطحی پنهان جریان دارد و آدم‌ها بی‌آنکه بدانند وارد بازی‌های روانی تکراری می‌شوند؛ مثل بازی بله، ولی... یا اگر آن‌طور نبود... که آخرش دعوا و دلخوری است.\n\nاز نظر او هرکس سه حالت من دارد: والد، بالغ و کودک. شناختن این حالت‌ها و بیرون‌رفتن از بازی‌های ناسالم، راه رابطه‌های صادقانه و سالم است. کتاب هنوز یکی از پرخواننده‌ترین آثار روان‌شناسی رابطه‌هاست.',
    'حس خوب': '«حس خوب» دیوید برنز از بنیادهای درمان شناختی است و می‌گوید احساس‌های منفی ما بیشتر از خود رویدادها، از فکرهای خودکاری می‌آیند که در ذهنمان می‌گذرد. برنز این فکرهای تحریف‌شده را نام می‌برد: تفکر همه‌یا‌هیچ، بزرگ‌نمایی، شخصی‌سازی و ذهن‌خوانی.\n\nکتاب پر از تمرین است: فکرها را بنویس، شواهد موافق و مخالف را بسنج و فکر متعادل‌تری بساز. حس خوب برای افسردگی و اضطراب خفیف تا متوسط بسیار کمک‌کننده معرفی شده و هنوز از پرفروش‌ترین کتاب‌های خودیاری است.',
    'سرسختی': '«سرسختی» آنجلا داکورث می‌گوید راز موفقیت‌های بزرگ، استعداد ناب نیست؛ ترکیبی است از اشتیاق و پشتکار بلندمدت. داکورث این ترکیب را سرسختی می‌نامد و با پژوهش روی سربازها، معلم‌ها و قهرمانان نشان می‌دهد سرسختی بهتر از استعداد پیش‌بینی می‌کند که چه کسی تا آخر می‌ماند.\n\nاز نظر او سرسختی پرورده می‌شود: هدف‌های عمیق، تمرین آگاهانه، امید واقع‌بینانه و فرهنگ محیط. پیام کتاب برای والدین و مدیران این است: به‌جای ستایش استعداد، پشتکار و تلاش را پرورش بده.',
    '۱۲ قانون زندگی': '«۱۲ قانون زندگی» جردن پیترسون کتابی است که از تجربه درمانگری و پژوهش‌های او درباره معنای زندگی بیرون آمده است. هر فصل یک قانون است؛ از صاف بایست و شانه‌ها را عقب بده تا با خودت مثل یک دوست رفتار کن و هنر را دقیق و کامل انجام بده. پترسون هر قانون را با داستان، اسطوره و روان‌شناسی توضیح می‌دهد.\n\nپیام مرکزی کتاب این است که معنای زندگی در مسئولیت‌پذیری داوطلبانه پیدا می‌شود، نه در راحتی و لذت لحظه‌ای. کتاب هم ستایش فراوان گرفته و هم بحث‌برانگیز بوده است، اما میلیون‌ها خواننده آن را راهی برای نظم‌دادن به زندگی دانسته‌اند.',
    'روان‌شناسی پول': '«روان‌شناسی پول» مورگان هاوزل می‌گوید پول بیشتر از آنکه یک موضوع ریاضی باشد، یک موضوع رفتاری است؛ این‌که با پول چه می‌کنیم تقریباً همیشه مهم‌تر از آن است که بلدیم پول را چطور حساب کنیم. کتاب در نوزده درس کوتاه، خطاهای ذهنی ما درباره ثروت را نشان می‌دهد: شهوت مقایسه، کافی‌دانستن، و این فکر که موفقیت و شانس را با هم اشتباه می‌گیریم.\n\nمشهورترین ایده کتاب این است: ثروت واقعی همان چیزی است که نمی‌بینی؛ خرج‌نکردن امروز، آزادی فردا را می‌سازد. هاوزل نتیجه می‌گیرد برنده مالی کسی نیست که بیشترین درآمد را دارد، بلکه کسی است که می‌داند چه وقت کافی است و می‌تواند مدت‌ها روی مسیرش بماند.',
    'ثروتمندترین مرد بابل': '«ثروتمندترین مرد بابل» جرج کلاسون در قالب داستان‌های بابل باستان نوشته شده و رازهای ساده ثروت را از زبان آرکاد، ثروتمندترین مرد شهر، بازگو می‌کند. قانون اول آرکاد این است: دستمزدت را اول خودت را ثروتمند کن؛ یعنی دست‌کم یک‌دهم درآمد را برای خودت پس‌انداز کن، پیش از آنکه خرجش کنی.\n\nقانون‌های بعدی درباره کنترل هزینه‌ها، کارانداختن پول پس‌اندازشده، مشورت با آدم‌های داناتر و سرمایه‌گذاری در خانه است. کتاب صد سال است خوانده می‌شود، چون پیامش هنوز تازه است: ثروت از عادت‌های کوچک روزانه ساخته می‌شود، نه از شانس.',
    'راز': '«راز» راندا برن بر پایه چیزی نوشته شده که خودش آن را راز بزرگ می‌نامد: قانون جذب. بر اساس این ایده، افکار ما ارتعاشی به جهان می‌فرستند و جهان همان را به زندگی‌مان برمی‌گرداند؛ پس هرچه را با تمام وجود در ذهن داشته باشیم، کم‌کم در واقعیت هم پدیدار می‌شود.\n\nکتاب سه گام پیشنهاد می‌کند: بخواه، باور کن و دریافت کن؛ به‌علاوه تمرین‌های قدردانی و تجسم خواسته، چنانکه گویی همین حالا به دست آمده است. در کتاب معلم‌های مختلفی از قانون جذب می‌گویند و داستان آدم‌هایی را روایت می‌کنند که با همین روش زندگی‌شان را عوض کرده‌اند.',
    'از خوب به عالی': '«از خوب به عالی» جیم کالینز نتیجه پژوهشی پنج‌ساله روی شرکت‌هایی است که از خوب به عالی پریدند و مقایسه آن‌ها با شرکت‌های هم‌ردیفشان. یافته اصلی کتاب این است که جهش شرکت‌ها یک رویداد ناگهانی نیست؛ نتیجه انضباط پیوسته در انتخاب آدم درست، تمرکز و کارهای ساده و درست است.\n\nکالینز چند مفهوم ماندگار معرفی می‌کند: رهبر سطح پنج، اول چه کسی بعد چه چیزی (اول آدم‌های درست را سوار اتوبوس کن)، مواجهه با واقعیت برهنه، فرهنگ انضباط و اثر چرخ تکانه؛ یعنی هل‌دادن‌های کوچک پی‌درپی که سرانجام چرخ بزرگ را به حرکت درمی‌آورد.',
    'صفر تا یک': '«صفر تا یک» پیتر تیل، هم‌بنیان‌گذار پی‌پال، درباره یک پرسش ساده است: پیشرفت واقعی یعنی چه؟ از نظر تیل، حرکت از صفر به یک یعنی خلق چیزی کاملاً جدید که قبلاً نبوده، و حرکت از یک به n یعنی تقلید و گسترش چیزی که هست. آینده را دسته دوم نمی‌سازد.\n\nتیل می‌گوید شرکت‌های بزرگ نه با رقابت، بلکه با انحصار ساخته می‌شوند؛ باید بازاری کوچک و مشخص را کامل در دست بگیری و بعد بزرگش کنی. او هفت پرسش برای هر کسب‌وکار می‌پرسد و هشدار می‌دهد فروش و توزیع، نیمی از کار است و بدون آن بهترین محصول هم دیده نمی‌شود.',
    'استارتاپ ناب': '«استارتاپ ناب» اریک ریس روش ساخت استارتاپ در شرایط عدم قطعیت است: چرخه ساخت، اندازه‌گیری و یادگیری. به‌جای برنامه‌ریزی طولانی و ساخت محصول کامل، با حداقل محصول پذیرفتنی شروع کن، زود به دست مشتری برسان و از رفتار واقعی او یاد بگیر.\n\nریس مفاهیمی مثل یادگیری معتبر، نقطه چرخش (وقتی باید مسیر را عوض کنی) و حسابداری نوآوری را معرفی می‌کند. پیام اصلی کتاب این است: موفقیت استارتاپ، ساختن چیزی است که مردم حاضرند برایش پول بدهند، نه فقط چیزی که ساختنش را دوست داری.',
    'تنها یک چیز': '«تنها یک چیز» گری کلر و جی پاپاسان می‌گوید نتایج خارق‌العاده از انبوه کارهای هم‌زمان نمی‌آیند، از تمرکز کامل روی یک کار درست می‌آیند. پرسش محوری کتاب این است: تنها یک چیزی که اگر انجامش بدهم، بقیه کارها آسان‌تر یا غیرضروری می‌شوند، چیست؟\n\nنویسندگان نشان می‌دهند چندکاری‌بودن فقط توهم بهره‌وری است و موفقیت از کار عمیق روی مهم‌ترین هدف ساخته می‌شود. این «یک چیز» در کار و در زندگی شخصی فرق می‌کند، اما قانونش یکی است: کم‌تر، اما عمیق‌تر.',
    'چهار هزار هفته': '«چهار هزار هفته» الیور برکمن با یک واقعیت ساده شروع می‌شود: میانگین عمر انسان حدود چهار هزار هفته است. از نظر او مشکل ما کمبود وقت نیست؛ مشکل این است که می‌خواهیم همه‌چیز را انجام دهیم و فرصت‌ها را از دست ندهیم، و همین اضطراب دائمی می‌سازد.\n\nبرکمن به‌جای ترفندهای بهره‌وری، پذیرش محدودیت را پیشنهاد می‌کند: چند کار کمتر را عمیق‌تر انجام بده، از بدیع‌بودن‌های بی‌پایان دست بردار و لحظه حال را زندگی کن. کتاب دعوتی است به اینکه به‌جای جنگیدن با زمان، با آن زندگی کنی.',
    'هفته کاری چهارساعته': '«هفته کاری چهارساعته» تیموتی فریس کتابی است درباره طراحی زندگی به‌جای بازنشستگی در پایان عمر. فریس می‌گوید هدف نباید پول بیشتر برای کار بیشتر باشد؛ باید درآمد خودکار و آزادی زمانی بسازی تا بتوانی از هر جای دنیا زندگی کنی، هر وقت خواستی.\n\nروش او چند ستون دارد: حذف کارهای بی‌ارزش و آدم‌های انرژی‌گیر، اتوماسیون درآمد با محصول و سیستم، برون‌سپاری کارهای شخصی و کاری، و مینی‌بازنشستگی‌های کوتاه در طول زندگی. کتاب از پرفروش‌ترین کتاب‌های سبک زندگی و کسب‌وکار جهان شده است.',
    'پنج زبان عشق': '«پنج زبان عشق» گری چاپمن می‌گوید هر آدم عشق را به یک زبان خاص احساس و ابراز می‌کند و بیشتر دعواهای رابطه‌ها از ناهماهنگی همین زبان‌هاست. پنج زبان عشق عبارت‌اند از: کلمات تأیید و محبت‌آمیز، زمان باکیفیت با هم‌بودن، دریافت هدیه، خدمت‌کردن و تماس بدنی.\n\nچاپمن زبان مادری عشق هر شخص را تشبیه به مخزن عشق می‌کند: وقتی مخزن طرف مقابل با زبان خودش پر شود، رابطه گرم و آرام می‌شود. راهکار کتاب ساده است؛ زبان عشق همسرت را پیدا کن و به همان زبان با او حرف بزن.',
    '۴۸ قانون قدرت': '«۴۸ قانون قدرت» رابرت گرین مجموعه‌ای از ۴۸ قانون برای فهم و پیروزی در بازی قدرت است که از تاریخ، سیاست و زندگی اشخاص بزرگ بیرون کشیده شده‌اند. قانون‌هایی مثل هرگز از استادت پیشی نگیر، کمتر بگو بیشتر کن، هیچ‌کس را کامل باور نکن و دیگران را وادار به بازی با قانون‌های خودت کن.\n\nکتاب با مثال‌های تاریخی زیاد توضیح می‌دهد چرا این قانون‌ها کار می‌کنند و هزینه نادیده‌گرفتنشان چیست. گرچه بعضی‌ها آن را بدبینانه می‌دانند، از پرفروش‌ترین کتاب‌های روان‌شناسی اجتماعی و قدرت در جهان است.',
    'زمین تازه': '«زمین تازه» ادامه کتاب قدرت اکنون از اکهارت توله است و درباره بیداری انسان از خواب ایگوست. توله می‌گوید بخش بزرگی از رنج انسان از «بدن درد» می‌آید؛ انباشته‌ای از احساسات سرکوب‌شده گذشته که هر لحظه می‌تواند ما را از پا دربیاورد و واکنشی کنیم.\n\nراه رهایی از نظر او حضور در لحظه حال، مشاهده فکرها به‌جای یکی‌شدن با آن‌ها و ساختن یک زندگی آگاهانه است؛ انسانی که از درون بیدار شده، دنیایی تازه می‌سازد. کتاب پر از تمرین برای زندگی‌کردن در سکوت و حضور است.',
    'انسان خداگونه': '«انسان خداگونه» دنباله انسان خردمند از یووال نوح هراری است و به آینده بشر می‌پردازد؛ جایی که انسان در پی جاودانگی، خوشبختی و جایگاهی نزدیک به خدایی است. هراری سناریوهایی را بررسی می‌کند که در آن داده‌ها و الگوریتم‌ها تصمیم‌های ما را بهتر از خودمان می‌گیرند.\n\nکتاب هشدار می‌دهد لیبرالیسم و انسان‌گرایی که قرن‌ها بر جهان حاکم بوده‌اند، زیر فشار فناوری در خطرند. پرسش اصلی آن ساده نیست: در دنیایی که ماشین‌ها بهتر از ما می‌دانند، معنای انسان چه خواهد بود؟',
    'استیو جابز': '«استیو جابز» زندگی‌نامه رسمی بنیان‌گذار اپل به قلم والتر آیزاکسون است که بر اساس بیش از چهل مصاحبه با خود جابز و صدها گفت‌وگو با خانواده و رقبایش نوشته شده است. کتاب از کودکی در سیلیکون‌ولی تا ساخت اپل، تبعید از شرکت، پیروزی با پیکسار و بازگشت افسانه‌ای را روایت می‌کند.\n\nجابز در این روایت هم نابغه‌ای خلاق است و هم مدیری سخت‌گیر و بی‌رحم؛ کسی که باور داشت باید نقاط گذشته را به هم وصل کنی تا آینده ساخته شود. کتاب برای فهم رابطه خلاقیت، وسواس طراحی و موفقیت خواندنی است.',
    'ایلان ماسک': '«ایلان ماسک» اشلی ونس زندگی میلیاردر جنجالی دنیای فناوری را از کودکی در آفریقای جنوبی تا ساختن پی‌پال، اسپیس‌ایکس و تسلا روایت می‌کند. ماسک در کتاب مردی تصویر می‌شود که کار را به حد وسواس انجام می‌دهد و رؤیای چندسیاره‌ای شدن بشر را با پول و مهندسی دنبال می‌کند.\n\nکتاب با جزئیات نشان می‌دهد او چطور شرکت‌های فلج را یکی پس از دیگری سرپا کرد، چه هزینه شخصی و انسانی این مسیر داشت و چرا ریسک‌کردن برایش یک انتخاب نیست، یک ضرورت است.',
    'مسئله سه جسم': '«مسئله سه جسم» رمان علمی‌تخیلی لیو چیشین، نویسنده چینی و برنده جایزه هوگو، داستانش را از سال‌های انقلاب فرهنگی چین آغاز می‌کند؛ جایی که دانشمندی پس از فاجعه‌ای شخصی، پیامی به اعماق فضا می‌فرستد. پاسخ این پیام، سرنوشت سیاره‌ای با سه خورشید و مداری آشوبناک را به زمین گره می‌زند.\n\nکتاب ترکیبی است از فیزیک، تاریخ و فلسفه؛ با شخصیت‌هایی پیچیده و معمایی که حلش فیزیکِ شناخته‌شده را به چالش می‌کشد. منتقدان آن را سخت و عمیق، و یکی از مهم‌ترین رمان‌های علمی‌تخیلی قرن بیست‌ویکم دانسته‌اند.',
    'تاریخچه مختصر زمان': '«تاریخچه مختصر زمان» استیون هاوینگ مشهورترین کتاب علم عامه‌پسند جهان است. هاوینگ در آن با زبانی ساده اما دقیق، بزرگ‌ترین پرسش‌های کیهان‌شناسی را توضیح می‌دهد: انفجار بزرگ چگونه آغاز شد، سیاه‌چاله‌ها چه درونشان دارند و زمان اصلاً از کجا آمد؟\n\nکتاب نسبیت و مکانیک کوانتوم را بدون فرمول‌های سنگین شرح می‌دهد و نشان می‌دهد فیزیک مدرن چطور به مرزهای شناخت رسیده است. با مقدمه کارل سیگن منتشر شد و میلیون‌ها خواننده غیرمتخصص را به جهان‌بینی تازه‌ای رساند.',
    'ژن خودخواه': '«ژن خودخواه» ریچارد داوکینز یکی از اثرگذارترین کتاب‌های زیست‌شناسی تکاملی است. ایده مرکزی آن این است: واحد واقعی انتخاب طبیعی نه فرد و نه گونه، بلکه ژن است؛ ژن‌هایی که برای بقای خودشان، موجودات را به ماشین‌های بقا بدل کرده‌اند.\n\nداوکینز در این کتاب مفهوم میم را هم معرفی می‌کند؛ واحد فرهنگی رفتار که مثل ژن از ذهنی به ذهن دیگر می‌پرد. کتاب نگاه ما به تکامل، خانواده و حتی اخلاق را تغییر داد و هنوز از پرفروش‌ترین کتاب‌های علمی جهان است.',
    'کیهان': '«کیهان» کارل سیگن سفری است از کهکشان‌های دوردست تا پیدایش زندگی روی زمین. سیگن در این کتاب ساختار جهان، ستاره‌ها و سیاره‌ها را شرح می‌دهد و می‌پرسد انسان در این پهنه بی‌نهایت چه جایگاهی دارد.\n\nاین کتاب بر پایه سریال تلویزیونی مشهور کیهان نوشته شده و سیگن در آن علم را با شعر و فلسفه درهم می‌آمیزد. پیام ماندگارش این است که فهمیدن اندازه جهان، هم انسان را کوچک می‌کند و هم مسئول.',
        'زندگی ۳٫۰': '«زندگی ۳٫۰» مکس تگمارک، فیزیکدان MIT، درباره آینده هوش مصنوعی است. تگمارک تاریخ زندگی را سه مرحله می‌داند: زندگی ۱٫۰ که سخت‌افزارش زیست‌شناسی است و نرم‌افزارش را نمی‌تواند عوض کند، زندگی ۲٫۰ که نرم‌افزار (فرهنگ و آموزش) را هم تغییر می‌دهد، و زندگی ۳٫۰ که حتی سخت‌افزارش را هم خودش طراحی می‌کند.\n\nکتاب سناریوهای آینده هوش مصنوعی را از آرمان‌شهر تا فاجعه بررسی می‌کند و می‌پرسد هوش مصنوعی چگونه می‌تواند آینده بشریت را رقم بزند. تگمارک از بنیان‌گذاران جنبش هوش مصنوعی سودمند است.',
    '۲۱ درس برای قرن بیست‌ویکم': '«۲۱ درس برای قرن بیست‌ویکم» هراری مجموعه‌ای از بیست‌ویک فصل کوتاه درباره چالش‌های امروز جهان است؛ از تروریسم و ناسیونالیسم تا آینده کار و فروپاشی دموکراسی زیر فشار فناوری. هراری در هر فصل یک فریب فکری رایج را به چالش می‌کشد.\n\nکتاب مکمل دو کتاب قبلی اوست و به‌جای تاریخ بشر، به زمان حال و آینده نزدیک می‌پردازد. پرسش محوری‌اش این است: وقتی اخبار جعلی و الگوریتم‌ها واقعیت را شکل می‌دهند، ما با چه حقیقتی زندگی می‌کنیم؟',
    'هرگز سازش نکنید': '«هرگز سازش نکنید» کریس واس، مذاکره‌کننده گروگان‌گیری اف‌بی‌آی، روش مذاکره‌ای را آموزش می‌دهد که در سخت‌ترین موقعیت‌ها جواب داده است. واس می‌گوید هدف مذاکره برنده‌شدن در بحث نیست؛ پایین‌آوردن گارد طرف مقابل و رساندنش به بله واقعی است.\n\nتکنیک‌های کتاب شامل برچسب‌زنی احساسات، سؤال‌های باز با کلمه‌های چگونه و چه چیزی، تله بله‌گرفتن‌های کوچک و قانون آکرمن برای قیمت است. این کتاب امروز در دانشگاه‌ها و شرکت‌ها تدریس می‌شود.',
    'مردان مریخی، زنان ونوسی': '«مردان مریخی، زنان ونوسی» جان گری یکی از پرفروش‌ترین کتاب‌های رابطه در تاریخ است. ایده اصلی‌اش ساده و شاعرانه است: مردان و زنان مثل اهالی دو سیاره متفاوت‌اند؛ با سبک ارتباطی، نیاز و شیوه حل مسئله متفاوت، و بیشتر دعواها از نفهمیدن همین تفاوت می‌آید.\n\nگری نشان می‌دهد مردها هنگام مشکل به سکوت و حل‌تنهایی پناه می‌برند و زن‌ها به حرف‌زدن و همدلی نیاز دارند. راهکار کتاب یادگرفتن زبان یکدیگر است؛ شنیدن بدون قضاوت و درخواست روشن به‌جای انتظار پنهان.',
    'رسیدن به آری': '«رسیدن به آری» راجر فیشر و ویلیام یوری از پروژه مذاکره هاروارد، کلاسیک‌ترین کتاب مذاکره برد-برد است. نویسندگان می‌گویند مذاکره خوب یعنی حمله به مسئله، نه به آدم‌ها؛ روی منافع تمرکز کن، نه روی موضع‌های سرسخت.\n\nکتاب روش مذاکره اصولی را آموزش می‌دهد: آدم‌ها را از مسئله جدا کن، روی منافع متمرکز شو، گزینه‌های برد-برد بساز و از معیارهای عینی استفاده کن. این روش از میز مذاکره سیاسی تا دعوای خانوادگی به کار می‌آید.',
    'ارتباط بدون خشونت': '«ارتباط بدون خشونت» مارشال روزنبرگ روشی برای حرف‌زدن است که به‌جای سرزنش و حکم، به مشاهده، احساس، نیاز و درخواست تکیه می‌کند. روزنبرگ باور دارد خشونت در کلام از ناتوانی‌مان در نام‌بردن نیازهایمان می‌آید.\n\nبا این روش می‌شود حتی در سخت‌ترین گفتگوها هم شنیده شد و شنید؛ چون به‌جای داوری درباره طرف مقابل، از تجربه درونی خودت می‌گویی. کتاب در مدارس، زندان‌ها و مناطق جنگی هم آموزش داده شده است.',
    'زبان بدن': '«زبان بدن» آلن و باربارا پیز کتاب مشهور خواندنِ حرکات بدن است؛ از معنای دست‌های گره‌کرده و پاهای ضربدری تا نشانه‌های دروغ‌گویی و علاقه. نویسندگان نشان می‌دهند بیشتر ارتباط ما غیرکلامی است و بدن معمولاً راست‌تر از زبان حرف می‌زند.\n\nکتاب با مثال‌های روزمره آموزش می‌دهد چطور نشانه‌های دیگران را بخوانیم و برداشت بهتری از خودمان بسازیم. نسخه کامل آن زیر عنوان کتاب قطعی زبان بدن منتشر شده و از پرفروش‌ترین کتاب‌های ارتباط در جهان است.',
    'قدرت حضور': '«قدرت حضور» امی کادی درباره نیروی حضورداشتن در لحظه‌های پرفشار است. کادی که با پژوهش ژست‌های قدرت شناخته شده، می‌گوید مشکل ما کمبود اعتمادبه‌نفس نیست؛ مشکل این است که ذهنمان جاهای دیگر است و استرس ما را از بدنمان جدا می‌کند.\n\nراهکار کتاب بازگشت به بدن و لحظه حال است: تنفس، توجه به خود حقیقی و رفتارکردن از روی ارزش‌ها، نه از روی ترس. حضور یعنی در مذاکره و سخنرانی و گفتگوی سخت، واقعاً آنجا باشی.',
    'ضروری‌گرایی': '«ضروری‌گرایی» گرگ مک‌کیون می‌گوید کمتر، اما بهتر؛ یعنی به‌جای انجام‌دادن همه کارها، با انضباط فقط مهم‌ترین‌ها را انتخاب کن. مک‌کیون نشان می‌دهد بیشتر آدم‌ها نه از کمبود وقت، بلکه از ناتوانی در نه‌گفتن خسته می‌شوند.\n\nکتاب سه مرحله دارد: کاوش برای یافتن مهم‌ترین‌ها، حذف بی‌رحمانه بقیه و اجرا با آسودگی. ضروری‌گرا معامله‌گر نیست که هر فرصتی را بگیرد؛ ویراستاری است که فقط بهترین‌ها را نگه می‌دارد.',
    'به انجام رساندن کارها': '«به انجام رساندن کارها» دیوید آلن سیستم معروف GTD را معرفی می‌کند که می‌گوید ذهن برای نگه‌داشتن فکرها ساخته نشده، برای پردازش آن‌هاست. آلن روش پنج‌مرحله‌ای جمع‌آوری، پردازش، سازمان‌دهی، بازبینی و انجام را آموزش می‌دهد.\n\nایده مرکزی کتاب این است: وقتی همه کارهای باز را از ذهن بیرونت بیاوری و در سیستم مطمئن بگذاری، ذهن آزاد می‌شود و استرس کارهای ناتمام از بین می‌رود. GTD هنوز محبوب‌ترین سیستم مدیریت کار شخصی در جهان است.',
    'تمرکز': '«تمرکز» دنیل گلمن درباره توجه است؛ همان نیرویی که گلمن آن را محرک پنهان برتری می‌نامد. او سه نوع تمرکز را شرح می‌دهد: تمرکز درونی بر احساسات و شهود، تمرکز بر دیگران از راه همدلی و گوش‌دادن، و تمرکز بیرونی بر محیط و جهان پیرامون.\n\nگلمن با پژوهش‌هایی نشان می‌دهد توجه در دنیای امروز زیر حمله اعلان‌هاست و تمرکز عمیق، کمیاب و ارزشمند شده است. کتاب راه‌هایی برای پرورش توجه در کار، درس و زندگی روزمره پیشنهاد می‌کند.',
    'مینیمالیسم دیجیتال': '«مینیمالیسم دیجیتال» کال نیوپورت پیشنهاد می‌کند فناوری را نه مثل یک معتاد، بلکه مثل یک حرفه‌ای و با قصد مشخص استفاده کنیم. نیوپورت می‌گوید هر ابزاری باید ارزش روشنی به هدفی عمیق بدهد، وگرنه باید کنارش بگذاریم.\n\nکتاب سه قانون دارد: کمتر، اما هدفمند آنلاین باشیم؛ سرگرمی‌های دست‌ساز و کم‌فناوری بسازیم و بدانیم که تنهایی و سکوت برای تمرکز ضروری‌اند. مینیمالیسم دیجیتال ادامه مسیر کار عمیق نیوپورت است.',
    'چنان خوب باش که نتوانند نادیده‌ات بگیرند': '«چنان خوب باش که نتوانند نادیده‌ات بگیرند» کال نیوپورت علیه افسانه پیروی از شور و اشتیاق می‌نویسد. از نظر او کاری که دوست داری معمولاً نتیجه مهارت است، نه نقطه شروع؛ اول باید در کاری نابغه شوی، بعد شورش پیداست.\n\nنیوپورت مفهوم سرمایه مهارتی را پیشنهاد می‌کند: مهارت کمیاب بساز، بعد سه مؤلفه کار خوب را جمع کن: خودمختاری، شایستگی و ارتباط با دیگران. این کتاب مسیر شغلی هزاران نفر را عوض کرده است.',
    'قدرت نامحدود': '«قدرت نامحدود» آنتونی رابینز کتاب کلاسیک برنامه‌ریزی عصبی-زبانی و موفقیت شخصی است. رابینز می‌گوید زندگی ما محصول باورها و الگوهای ذهنی ماست و با تغییر مدل ذهنی و الگوبرداری از آدم‌های موفق، می‌شود نتایج را جهشی تغییر داد.\n\nکتاب تکنیک‌هایی برای مدیریت حالت روحی، ساختن باورهای توانمند و هدف‌گذاری مؤثر آموزش می‌دهد. این کتاب از نقطه‌های شروع محبوب دنیای رشد فردی است و میلیون‌ها خواننده داشته است.',
    'نگرش همه‌چیز است': '«نگرش همه‌چیز است» جف کلر کتابی کوتاه و عملی درباره قدرت نگرش مثبت است. کلر می‌گوید زندگی را اتفاق‌ها نمی‌سازند؛ برداشت ما از اتفاق‌هاست که حس و نتیجه‌مان را تعیین می‌کند.\n\nکتاب بر موانع ذهنی، عادت‌های روزانه و رهایی از شکایت و مقایسه تمرکز دارد و تمرین‌هایی برای ساختن نگرش سازنده می‌دهد. پیامش ساده است: نگرشت را که عوض کنی، زندگی‌ات عوض می‌شود.',
    'یادگیری فوق‌العاده': '«یادگیری فوق‌العاده» اسکات یانگ درباره یادگیری خودراهبر و سریع مهارت‌های دشوار است. یانگ که درس چهارساله MIT را در دوازده ماه تمام کرد، نه اصل یادگیری فوق‌العاده را معرفی می‌کند؛ از سرعت و بازخورد تا تمرین بازیابی و شهود.\n\nاز نظر او یادگیری درس مدرسه‌ای نیست، یک پروژه است: هدف مشخص، گام‌های کوچک، بازخورد سریع و تمرین آگاهانه. کتاب برای هر کسی که می‌خواهد مهارت تازه‌ای را سریع و عمیق یاد بگیرد، نقشه راه است.',
    'مثل یک هنرمند بدزد': '«مثل یک هنرمند بدزد» آستین کلئون کتابی کوتاه و مصور درباره خلاقیت است. کلئون می‌گوید هیچ ایده‌ای کاملاً از صفر نمی‌آید؛ خلاقیت یعنی کپی‌کردنِ درست، ترکیب‌کردن و کنار هم گذاشتن ایده‌های قدیمی به شیوه‌ای تازه.\n\nکتاب ده نکته می‌دهد، از اینکه مثل یک هنرمند بدزد و آدم درست را پیدا کن تا با محدودیت خلاقیت بساز و کار را با دیگران شریک شو. لحن ساده و طراحی کمینه آن، کتاب را برای هر هنرمند و نویسنده‌ای جذاب کرده است.',
    'طراحی زندگی‌ات': '«طراحی زندگی‌ات» بیل برنت و دیو ایوانز از دانشگاه استنفورد، زندگی را مثل یک فرایند طراحی می‌بیند. نویسندگان می‌گویند به‌جای پیدا کردن یک شغل و هویت ثابت، باید مثل طراح‌ها نمونه‌سازی کنی: گزینه‌های مختلف را امتحان کنی و از دل تجربه انتخاب کنی.\n\nکتاب تمرین‌هایی دارد: سفرهای ذهنی آینده، گفتگوهای اطلاعاتی با آدم‌های واقعی و طراحی نسخه‌های مختلف زندگی. پیامش رهایی از اضطراب انتخاب درست است؛ زندگی ساخته می‌شود، پیدا نمی‌شود.',
    'جادوی نظم': '«جادوی نظم» ماری کوندو روش ژاپنی مرتب‌کردن خانه را آموزش می‌دهد که در جهان ترکاند. قانون کوندو ساده است: هر چیزی را بردار و بپرس آیا برایم جرقه شادی می‌زند؟ اگر نه، با قدردانی دورش بینداز. اگر آری، سر جایش بگذار.\n\nنظم از نظر کوندو فقط مرتب‌کردن کشو نیست؛ وقتی خانه و ذهن سبک می‌شود، زندگی هم تغییر می‌کند و آدم‌ها جرئت می‌کنند به چیزهای مهم‌تر برسند. کتاب با روش تازدن لباس‌ها و دسته‌بندی اشیا هم مشهور است.',
    'معجزه شکرگزاری': '«معجزه شکرگزاری» راندا برن، نویسنده راز، درباره قدرت قدردانی است. برن می‌گوید شکرگزاری مثل آهن‌رباست: هرچه را بیشتر برایش سپاسگزار باشی، بیشتر همان سمت زندگی‌ات کشیده می‌شود.\n\nکتاب بیست‌وهشت تمرین روزانه دارد؛ از نوشتن قدردانی‌های صبحگاهی تا سپاسگزاری بابت پول، سلامتی و آدم‌ها. این کتاب جلد دوم مجموعه راز است و برای ساختن عادت شکرگزاری روزانه نوشته شده است.',
    'مدیر اثربخش': '«مدیر اثربخش» پیتر دراکر، پدر مدیریت نوین، درباره این است که اثربخشی آموختنی است، نه استعداد ذاتی. دراکر پنج عمل مدیر اثربخش را شرح می‌دهد: مدیریت زمان، تمرکز بر خروجی و نتیجه، ساختن روی نقاط قوت، تمرکز بر چند اولویت مهم و تصمیم‌گیری درست.\n\nکتاب می‌گوید مدیر خوب کسی است که کار درست را انجام می‌دهد، نه فقط کارها را درست انجام می‌دهد. اثربخشی یعنی تبدیل دانش به نتیجه، و این کتاب هنوز مرجع مدیریت همه‌جاست.',
    'تفسیر رؤیا': '«تفسیر رؤیا» زیگموند فروید کتاب بنیان‌گذار روان‌کاوی است که در سال ۱۹۰۰ منتشر شد. فروید در آن می‌گوید رؤیا شاهراهی به ناخودآگاه است و هر رؤیا معنایی دارد که از راه تحلیل تداعی آزاد و نمادها می‌شود آن را فهمید.\n\nاز نظر او رؤیا برآورنده آرزوهای سرکوب‌شده است که در خواب، زیر سانسور ذهن، به شکل تصاویر پنهان درمی‌آیند. کتاب اگرچه امروز نقدهای زیادی دارد، تاریخ روان‌شناسی را برای همیشه عوض کرد.',
    'هنر تفکر روشن': '«هنر تفکر روشن» رولف دوبلی کتابی سرگرم‌کننده درباره خطاهای شناختی ذهن است. دوبلی با داستان و مثال نشان می‌دهد چرا ذهن ما در تصمیم‌گیری دچار دام‌هایی مثل اثر لنگر، خطای بقا و توهم کنترل می‌شود.\n\nکتاب نودونه خطای فکری را جعبه‌ای و کوتاه شرح می‌دهد و برای هرکدام راه مقابله پیشنهاد می‌کند. پیامش این است: تصمیم‌های خوب از شناختن نقص‌های خود ذهن شروع می‌شوند.',
    'شادمانی واقعی': '«شادمانی واقعی» مارتین سلیگمن بنیاد روان‌شناسی مثبت است. سلیگمن می‌گوید روان‌شناسی بیش از حد روی بیماری تمرکز کرده و زمان آن است که روی توانایی‌ها و زندگی خوب هم کار کند.\n\nاز نظر او خوشبختی پایدار سه لایه دارد: زندگی لذت‌بخش، زندگی پرمشغله و غرق‌شده، و زندگی معنادار. کتاب با تست و تمرین نشان می‌دهد چطور با شناختن نقاط قوت شخصی می‌شود رضایت عمیق‌تری ساخت.',
    'زیست‌شناسی باور': '«زیست‌شناسی باور» بروس لیپتون، زیست‌شناس سلولی، می‌گوید ژن‌ها سرنوشت ما نیستند؛ محیط و باورها تعیین می‌کنند کدام ژن روشن یا خاموش شود. لیپتون این یافته‌ها را از اپی‌ژنتیک می‌گیرد و نتیجه می‌گیرد ذهن ما می‌تواند زیست‌شناسی بدن را تغییر دهد.\n\nکتاب پلی است میان علم سلول و ذهن و مدعی است بخش بزرگی از برنامه‌ریزی‌های زندگی در هفت سال اول کودکی شکل می‌گیرند. بعضی ادعاهایش بحث‌برانگیزند، اما در ژانر خودیاری بسیار اثرگذار بوده است.',
    'ایکیگای': '«ایکیگای» هکتور گارسیا و فرانچسک میرالس به راز عمر طولانی ژاپنی‌ها می‌پردازد. ایکیگای یعنی دلیل بودن؛ نقطه تلاقی کاری که دوست داری، در آن خوبی، دنیا به آن نیاز دارد و بابت آن پول می‌گیری.\n\nکتاب از روستای اوکیناوا می‌گوید که ساکنانش بیشترین عمر را دارند و ده فرمان زندگی طولانی شاد را شرح می‌دهد: آرام بمان، آهسته زندگی کن، با دوستان خوب باش و تا می‌توانی سرگرم بمان. ایکیگای پیدا کردن معنای روزانه زندگی است.',
    'زندگی‌ات را شفا بده': '«زندگی‌ات را شفا بده» لوئیز هی از پیشگامان جنبش خودیاری است و می‌گوید افکار ما می‌توانند بیماری بسازند یا درمان کنند. هی باور دارد هر درد جسمی ریشه در یک الگوی فکری دارد و با تغییر فکر و گفتن تأکیدات مثبت، بدن هم شفا می‌یابد.\n\nکتاب فهرستی دارد از بیماری‌های رایج و علت ذهنی فرضی هرکدام و جمله تأکیدی مقابل آن. اگرچه باورهایش از نظر پزشکی بحث‌برانگیز است، میلیون‌ها نفر آن را نقطه شروع تغییر زندگی‌شان دانسته‌اند.',
    'اتوبیوگرافی یک یوگی': '«اتوبیوگرافی یک یوگی» پاراماهانسا یوگاناندا داستان زندگی معنوی یوگی هندی است که در سال ۱۹۲۰ یوگا را به آمریکا برد. یوگاناندا از کودکی در کلکته، ملاقات با گوروهای بزرگ هیمالیا و تأسیس مراکز یوگا در غرب می‌گوید.\n\nکتاب پر از دیدارهای شگفت‌انگیز با قدیسان و توضیح ساده مفاهیمی مثل مراقبه و کرما است. از محبوب‌ترین کتاب‌های معنوی جهان است و استیو جابز آن را کتابی زندگی‌ساز می‌نامید.',
    'وقتی اوضاع از هم می‌پاشد': '«وقتی اوضاع از هم می‌پاشد» پما چودرون راهنمای مواجهه با روزهای سخت است. چودرون، راهبه بودایی غربی، می‌گوید فرار از درد آن را بزرگ‌تر می‌کند و راه رشد، روبه‌روشدن شجاعانه و مهربانانه با ناآرامی لحظه است.\n\nکتاب از آموزه‌های سنت شامبالا می‌گیرد و تمرین‌هایی برای ماندن در لحظه‌های دشوار، بدون قضاوت و بدون پناه‌بردن به عادت‌های قدیمی می‌دهد. برای هرکس که در بحران است، متنی آرام و عمیق است.',
'دایرةالمعارف نوین بدن‌سازی': 'مرجع کلاسیک آرنولد شوارتزنگر، قهرمان هفت‌بار مستر المپیا، با همکاری بیل دابینز؛ با بیش از ۸۵۰ عکس و طراحی آناتومیک، تمرین عضله‌به‌عضله، اصول تمرین، تغذیه، مسابقه و ذهنیت قهرمان را پوشش می‌دهد.\n\nاز حرکت پایه تا تکنیک‌های پیشرفته، تقسیم‌بندی عضلات، برنامه‌های تمرینی کامل و اشتباه‌های رایج قدم‌به‌قدم شرح داده شده است. برای بدنساز جدی که می‌خواهد فرم درست، اضافه‌بار تدریجی و استمرار را علمی پیش ببرد، مرجعی ماندگار است.',
    'دایرةالمعارف پرورش اندام': 'مرجع جامع بدن‌سازی آرنولد شوارتزنگر؛ تمرین، تغذیه و ذهنیت قهرمان در یک کتاب. بدن‌سازی در این نگاه فقط ساختن عضله نیست، سبک زندگی منظم با خواب، تغذیه پرپروتئین و ثبت پیشرفت است.\n\nکتاب از شناخت عضله‌ها و فرم درست حرکت‌های قدرتی با تصویر دقیق شروع می‌کند و تا برنامه‌ریزی تمرینی و آماده‌سازی مسابقه پیش می‌رود. برای کسی که دنبال مرجع کامل و مصور بدن‌سازی است، از مهم‌ترین منابع این حوزه به شمار می‌آید.',
    'راهنمای کامل کشش و انعطاف‌پذیری': 'راهنمای مصور کریستوفر نوریس برای کشش درست و ایمن؛ کشش پویا و ایستا، گرم‌کردن و سردکردن، پیشگیری از آسیب و رهایی گرفتگی عضله با تمرین‌هایی روشن و قدم‌به‌قدم.\n\nبرای هر سطح و هر ورزش، کشش‌های اختصاصی عضلات اصلی و برنامه‌های کوتاه روزانه ارائه می‌شود. پیام اصلی کتاب این است که انعطاف با تمرین منظم و بدون فشار و درد تیز ساخته می‌شود، نه با زور و عجله.',
    'چرا می‌خوابیم': 'متیو واکر، عصب‌دان و متخصص خواب، در این کتاب علم جدید خواب را روایت می‌کند؛ این‌که حافظه، یادگیری، خلاقیت، سلامت جسمی و روانی و کنترل احساسات چگونه در شب بازسازی می‌شوند.\n\nکتاب افسانه‌های رایج مانند بی‌ضرر بودن خواب کم را به چالش می‌کشد و راهکارهایی عملی برای خواب بهتر می‌دهد. نتیجه‌گیری آن هشدارآمیز اما امیدبخش است؛ خواب قدرتمندترین تقویت‌کننده طبیعی مغز و بدن انسان است.',
    'قدرت خواب': 'شاون استیونسون در «قدرت خواب» راهکارهای عملی فراوانی برای خواب عمیق‌تر ارائه می‌کند؛ بهداشت خواب، نور و صفحه‌نمایش، کافئین، محیط اتاق و روتین شبانه و نقش خواب در انرژی، وزن و موفقیت روزانه.\n\nلحن کتاب انگیزشی و کاربردی است و برنامه‌ای چهارده‌روزه برای شروع تغییر می‌دهد. ایده مرکزی آن ساده است؛ با اصلاح محیط و عادت‌ها می‌توان بدون قرص خواب، کیفیت خواب را به‌طور محسوس بهتر کرد.',
    'در دفاع از غذا': 'مایکل پولان، نویسنده «معمای همه‌چیزخوار»، در این کتاب رژیم‌های مد روز و صنعت غذا را نقد می‌کند و توصیه ساده و مشهورش را مطرح می‌کند؛ غذای واقعی بخور، نه زیاد، بیشتر گیاهان.\n\nپولان میان مواد خوراکی صنعتی و غذای واقعی تفاوت می‌گذارد و از آشپزی در خانه دفاع می‌کند. کتاب مانیفستی است علیه پیچیدگی‌های رژیمی و به نفع سنت‌های غذایی ساده و سالم که کمتر به صنعت وابسته‌اند.',
    'معمای همه‌چیزخوار': 'مایکل پولان در سفری تحقیقی از مزرعه تا میز غذا، چند وعده معمولی را ردیابی می‌کند تا نشان دهد انتخاب غذا فقط سلیقه نیست؛ زنجیره تولید، اقتصاد، سیاست و فرهنگ پشت هر وعده پنهان است.\n\nاز غذای صنعتی و فست‌فود تا غذای ارگانیک و گزینه‌های محلی، همه با هزینه واقعی‌شان برای بدن، زمین و جامعه سنجیده می‌شوند. کتاب به کلاسیک سواد غذایی و مصرف آگاهانه تبدیل شده است.',
    'نمک، چربی، اسید، گرما': 'سامین نوزرات، آشپز ایرانی‌تبار، با چهار عنصر بنیادین آشپزی، یعنی نمک، چربی، اسید و گرما، چارچوبی ساده برای پختن هر غذایی می‌سازد؛ بدون دستورهای پیچیده، فقط با فهم تعادل مزه‌ها.\n\nکتاب با تصویرسازی‌های وندی مک‌ناتن و مقدمه مایکل پولان، از مزه‌دار کردن تا تفت دادن و پخت را آموزش می‌دهد. پیام آن آزادی در آشپزخانه است؛ اصول را بفهمی و بعد خودت خلق کنی.',
    'زاده‌شده برای دویدن': 'کریستوفر مک‌دوگال به سراغ قبیله تاراهومارا در مکزیک می‌رود، دونده‌هایی افسانه‌ای که با پای برهنه صدها کیلومتر می‌دوند. کتاب داستانی علمی و ماجراجویانه از تکامل انسان به‌عنوان دونده استقامتی است.\n\nاز آناتومی پا و دویدن طبیعی تا ورزشکاران فوق‌ماراتن، روایت با هیجان پیش می‌رود و می‌پرسد چرا دویدن برای ما لذت‌بخش است. برای هر دونده، کتابی الهام‌بخش برای بازگشت به سادگی حرکت طبیعی است.',
    'سرمایه‌گذار باهوش': 'بنجامین گراهام، پدر سرمایه‌گذاری ارزشی، در کلاسیک ماندگار خود می‌آموزد سهام را مثل کسب‌وکار ارزش‌گذاری کنیم، نه مثل بلیت بخت‌آزمایی؛ با حاشیه امنیت و آرامش در برابر نوسان‌های بازار.\n\nفصل‌های کتاب درباره انتخاب سهام دفاعی و تهاجمی، روان‌شناسی بازار و اشتباه‌های سرمایه‌گذار تازه‌کار است. وارن بافت آن را بهترین کتاب سرمایه‌گذاری می‌داند و هنوز مرجع انضباط مالی و صبر در بازار است.',
    'استراتژی اقیانوس آبی': 'دبلیو. چان کیم و رنه مابورن نشان می‌دهند شرکت‌های برنده به‌جای جنگ خونین در اقیانوس قرمزِ رقابت، بازارهای بی‌رقیب و نیازنیافته می‌سازند؛ با ارزش‌آفرینی هم‌زمان در کاهش هزینه و افزایش تمایز.\n\nبوم استراتژی و مثال‌هایی مانند سیرک دو سولیل، کتاب را به نقشه‌ای عملی برای خروج از رقابت مستقیم تبدیل می‌کند. ایده مرکزی روشن است؛ رقابت را بی‌معنا کن و بازار تازه‌ای بساز که در آن رقیب نداری.',
    'افسانه کارآفرینی': 'مایکل گربر توضیح می‌دهد چرا بیشتر کسب‌وکارهای کوچک شکست می‌خورند؛ صاحب کسب‌وکار اغلب گرفتار کار تکنیکی می‌شود و کسب‌وکار مالک اوست، نه برعکس. افسانه کارآفرینی می‌گوید راه‌اندازی کسب‌وکار بدون سیستم، تله کار بی‌پایان است.\n\nراه‌حل گربر ساختن کسب‌وکار مثل یک سیستم منظم است؛ فرایندهای مستند، نقش‌های روشن و کار کردن روی کسب‌وکار، نه فقط داخل آن. کتابی کلاسیک برای صاحبان کسب‌وکار کوچک و افراد خوداشتغال است.',
    'شرکت یک‌نفره': 'پل جارویس استدلال می‌کند برای موفقیت لازم نیست شرکت بزرگ شود؛ می‌توان با یک نفر، مشتری درست، قیمت درست و تمرکز بر سود و سبک زندگی، کسب‌وکاری کوچک اما نیرومند ساخت و از رشد بی‌هدف پرهیز کرد.\n\nکتاب با مثال‌های واقعی، رشد انفجاری را نقد و ظرفیت محدود، وفاداری مشتری و خدمات شخصی را ستایش می‌کند. برای فریلنسرها و سازندگان تنها، راهی آرام‌تر و پایدارتر برای درآمد ساختن نشان می‌دهد.',
    'جنگ بازاریابی': 'ال ریس و جک تروت بازاریابی را جنگی برای تصاحب ذهن مشتری می‌دانند، نه جنگ محصول‌ها در قفسه فروشگاه. جایگاه‌یابی در ذهن و اصول حمله، دفاع، کناری و چریکی با مثال‌های تاریخی و تجاری شرح داده می‌شود.\n\nپیام کتاب این است که رهبر بازار جایگاه اول را می‌گیرد، مدعی دوم باید مسیر متفاوتی انتخاب کند و کوچک‌ها با حمله‌ای غافلگیرانه به نقطه ضعف رهبر پیش می‌روند. از کلاسیک‌های جایگاه‌یابی برند است.',
    'رازهای ذهن میلیونر': 'تی. هارو اکر می‌گوید ثروت بیرونی بازتاب طرح پول درونی ماست؛ باورها و عادت‌های آموخته‌شده درباره پول تعیین می‌کنند چقدر دریافت کنیم و چقدر نگه داریم. کتاب هفده الگوی ذهنی ثروتمندان و فقرا را مقایسه می‌کند.\n\nتمرین‌های کتاب برای بازنویسی باورهای مالی، دیدن فرصت، مدیریت پول و شجاعت در عمل طراحی شده‌اند. اثری انگیزشی و تمرینی برای تغییر رابطه ذهنی با پول و ساختن عادت‌های ثروت‌ساز است.',
    'ذهن میلیونر': 'توماس استنلی بر پایه پژوهش گسترده روی صدها میلیونر آمریکایی نشان می‌دهد ثروتمندان معمولاً چه عادت‌هایی دارند؛ پس‌انداز منظم، زندگی زیر سطح درآمد، انتخاب مسیر شغلی مالکانه و تمرکز بر ارزش خالص به‌جای نمایش مصرف.\n\nبرخلاف کلیشه‌ها، میلیونرها اغلب در محله‌های معمولی زندگی می‌کنند و ثروتشان از انضباط چند دهه‌ای ساخته می‌شود. کتاب تصویری واقعی و پژوهشی از ذهنیت سازنده سرمایه ارائه می‌دهد.',
    'مبانی بازاریابی': 'فیلیپ کاتلر و گری آرمسترانگ در یکی از پرفروش‌ترین کتاب‌های درسی بازاریابی، اصول بازاریابی مدرن را از شناخت مشتری و خلق ارزش تا جایگاه‌یابی، قیمت‌گذاری، توزیع و ارتباطات یکپارچه آموزش می‌دهند.\n\nچاپ‌های جدید کتاب با مثال‌های دیجیتال، بازاریابی شبکه‌های اجتماعی و تصمیم‌گیری داده‌محور به‌روزرسانی شده‌اند. اثری مرجع برای دانشگاه و عمل است تا بفهمیم شرکت‌ها چگونه مشتری می‌سازند و نگه می‌دارند.',
    'بازی درونی تنیس': 'تیموتی گالوی می‌گوید در هر بازی با دو حریف روبه‌رو هستیم؛ حریف بیرونی و حریف درونی در ذهن. صدای سرزنش، ترس و کمال‌خواهی مانع اجرای مهارت می‌شود و با تمرکز آرام و مشاهده بدون قضاوت، عملکرد بهتر خودبه‌خود پدیدار می‌شود.\n\nروش او به ورزش ذهنی و مربی‌گری مدرن راه یافت و بر اعتماد به بدن، هدف روشن و رها کردن کنترل افراطی تأکید دارد. کتابی کلاسیک برای عملکرد اوج، نه فقط در تنیس که در کار و زندگی.',
    'شش کلاه تفکر': 'ادوارد دو بونو شش شیوه تفکر را با کلاه‌های رنگی از هم جدا می‌کند؛ حقیقت و داده‌ها با کلاه سفید، احساسات با قرمز، احتیاط با سیاه، خوش‌بینی با زرد، خلاقیت با سبز و مدیریت فرایند با آبی.\n\nتیم با پوشیدن یک کلاه در هر لحظه، بحث را منظم و بدون جدل شخصی پیش می‌برد و هر زاویه را کامل بررسی می‌کند. کتاب به ابزار مشهور تصمیم‌گیری گروهی و فکر روشن در سازمان‌ها تبدیل شده است.',
    'تفکر جانبی': 'ادوارد دو بونو، بنیان‌گذار مفهوم تفکر جانبی، میان تفکر عمودی منطقی و تفکر جانبی خلاق تفاوت می‌گذارد؛ شکستن الگوهای کهنه، پرسش از فرض‌های پنهان و جست‌وجوی راه‌های بدیل برای مسئله‌های گره‌خورده.\n\nتکنیک‌هایی مانند تحریک تصادفی، تغییر زاویه دید و آشفته‌سازی الگوها ارائه می‌شود تا ذهن از مسیر تکراری خارج شود. کتاب سنگ‌بنای ادبیات خلاقیت مدرن و الهام‌بخش روش‌های ایده‌پردازی سازمانی است.',
    'رهبر بی‌عنوان': 'رابین شارما در قالب داستانی مدرن، رهبری بی‌عنوان را معرفی می‌کند؛ موفقیت واقعی از عنوان و سمت نمی‌آید، از اثرگذاری، صداقت، یادگیری و خدمت به دیگران می‌آید و هر فرد در هر جایگاهی می‌تواند رهبر باشد.\n\nکتاب با حکایت مسیر یک کارمند ساده تا اثرگذاری سازمانی، اصل‌های رهبری بدون سمت را در عمل نشان می‌دهد. لحنی انگیزشی و داستانی دارد و برای رشد شخصی مدیران و اعضای تیم خواندنی است.',
    'ساختن برای ماندن': 'جیم کالینز و جری پوراس در پژوهشی چندساله روی شرکت‌های رویایی و ماندگار، افسانه مدیر کاریزماتیک را کنار می‌زنند؛ شرکت‌های جاودانه با ایدئولوژی مرکزی، هدف فراتر از سود و حفظ هسته در عین پیشرفت ساخته می‌شوند.\n\nاز ساعت‌سازی فرهنگی تا آزمون و خطا، کتاب نشان می‌دهد ماندگاری از فرهنگ و نظم می‌آید، نه از شانس یا محصول موفق یک دوره. از مهم‌ترین پژوهش‌های مدیریت برای ساختن سازمانی ماندگار است.',
    'اولین کارها را اول انجام بده': 'استیون کاوی و ای. راجر مریل و ربکا مریل در ادامه عادت‌های مردمان مؤثر، مدیریت زمان را با انتخاب مهم‌ترین کارها از دل ارزش‌ها و مأموریت زندگی توضیح می‌دهند، نه با پر کردن تقویم از امور فوری و کم‌اهمیت.\n\nابزارهایی برای یافتن مرکز زندگی، تعیین نقش‌های اصلی و برنامه‌ریزی هفته‌محور ارائه می‌شود. پیام کتاب تعادل همه‌جانبه است؛ کار، خانواده، رشد و خدمت، نه فقط بهره‌وری خشک و خستگی‌آور.',
    'کارت را نشان بده': 'آستین کلئون، پس از «مثل یک هنرمند بدزد»، از هنرمندان و سازندگان می‌خواهد کارشان را علنی کنند؛ اشتراک فرایند، تمرین‌های روزانه و شکست‌های کوچک، مخاطب و فرصت می‌سازد حتی پیش از مشهور شدن.\n\nده روش عملی برای روایت کردن کار، ساختن اجتماع پیرامون آن و دیده شدن بدون تبلیغات پرسر‌و‌صدا مطرح می‌شود. کتابی کوتاه و تصویری برای خلق مداوم در دوره شبکه‌های اجتماعی است.',
    'توتم و تابو': 'زیگموند فروید در چهار مقاله بنیادین روان‌کاوی، شباهت‌های زندگی روانی انسان‌های بدوی و بیماران نوروتیک را بررسی می‌کند؛ توتم‌گرایی، تابو، جادو، همه‌توانی اندیشه و بازگشت امور سرکوب‌شده.\n\nفروید ریشه احساس گناه و قوانین اجتماعی را در روایتی اسطوره‌ای از پدر نخستین می‌جوید. کتابی جنجالی و اثرگذار در روان‌کاوی و انسان‌شناسی است که امروز با خوانش انتقادی همراه می‌شود.',
    'گریز از آزادی': 'اریش فروم در شاهکار سال هزار و نهصد و چهل و یک خود می‌پرسد چرا انسان مدرن از آزادی می‌گریزد؛ آزادی از قید سنت‌ها فرد را تنها و مضطرب می‌کند و او به اقتدارگرایی، تخریب یا همرنگی کورکورانه پناه می‌برد.\n\nتحلیل فروم زمینه روانی فاشیسم و جامعه توده‌ای را توضیح می‌دهد و راه آزادی مثبت، یعنی عشق، کار خلاق و خودشناسی را نشان می‌دهد. اثری کلاسیک در روان‌شناسی اجتماعی و نقد جامعه مدرن است.',
    'هنر بودن': 'اریش فروم در واپسین اثرش هنر بودن را در برابر هنر داشتن می‌گذارد؛ زیستن آگاهانه، دوست داشتن، گوش دادن و بودن در لحظه، به‌جای انباشتن مال، مقام و تصویر اجتماعی.\n\nاین نوشته‌ها که از سخنرانی‌ها و مقالات او گردآوری شده، تمرین حضور و رهایی از خودمحوری را دعوت می‌کند. کتابی آرام و عمیق برای رشد درونی، عشق و یافتن معنای زندگی است.',
    'خوش‌بینی آموخته‌شده': 'مارتین سلیگمن، بنیان‌گذار روان‌شناسی مثبت‌گرا، نشان می‌دهد سبک تبیین ما، یعنی این‌که رخدادهای بد را دائمی و شخصی ببینیم یا گذرا و عمومی، قابل تغییر است؛ خوش‌بینی مهارتی آموختنی است، نه سرشتی ثابت.\n\nبا تمرین تغییر فکر، گفت‌وگو با باورهای خودکار و ساختن توضیح‌های واقع‌بینانه‌تر، کتاب راه مقاومت در برابر افسردگی و شکست را آموزش می‌دهد. از پرفروش‌ترین کتاب‌های خودیاری علمی به شمار می‌آید.',
    'شکوفایی': 'مارتین سلیگمن در «شکوفایی» نظریه شادکامی را به بهزیستی کامل گسترش می‌دهد؛ هیجان مثبت، درگیری کامل، معنا، روابط انسانی و دستاورد، پنج ستون زندگی شکوفا هستند و روان‌شناسی مثبت فقط لذت لحظه‌ای نیست.\n\nبا مثال‌های آموزشی، درمانی و سازمانی، کتاب مسیر ساختن زندگی معنادار و مقاوم را نشان می‌دهد. ادامه و تکمیل «شادمانی واقعی» است و از متون بنیادین مکتب روان‌شناسی مثبت‌گرا به شمار می‌آید.',
    'فراتر از نظم': 'جردن پیترسون پس از «دوازده قانون زندگی» در «فراتر از نظم» دوازده قاعده تازه برای زیستن میان آشوب و مسئولیت می‌دهد؛ از پذیرش نقص برنامه‌ها و قدردانی از نظم خانه تا روبه‌روشدن شجاعانه با سختی‌های زندگی.\n\nلحن کتاب شخصی‌تر و تأملی‌تر از جلد پیشین است و از تجربه درمانگری و سختی‌های خانوادگی نویسنده می‌گوید. برای خواننده‌ای است که میان نظم خشک و هرج‌ومرج به دنبال مسیری متعادل و معنادار می‌گردد.',
    'تائو ته چینگ': '«تائو ته چینگ» متن کهن چینی منسوب به لائوتزو است؛ هشتاد و یک فصل کوتاه و شاعرانه درباره تائو، یعنی مسیر و اصل حاکم بر جهان، و زندگی هماهنگ با طبیعت. بی‌کنشی خردمندانه، سادگی و فروتنی راه رهایی از تکلف‌اند.\n\nترجمه‌های گوناگون آن در هر دوره خوانندگان تازه می‌یابد، از سیاست‌مدار تا هنرمند و جوینده آرامش. کتابی کم‌حجم و بی‌کران است که هر بار با خواندن یک فصل، معنای تازه‌ای آشکار می‌کند.',
    'هنر ذن و تیراندازی با کمان': 'اویگن هریگل، استاد فلسفه آلمانی که در ژاپن ذن و تیراندازی آموخت، سال‌ها تمرین را روایت می‌کند؛ تمرینی جسم و ذهن تا تیر بدون قصد آگاهانه به هدف بخورد و کماندار با تیر یکی شود.\n\nبا مقدمه دایسه‌تسو سوزوکی، کتاب پلی میان ذن و جهان غرب شد و کلاسیک تمرکز، رهایی از خود و یادگیری با تمام وجود است. برای ورزشکاران، هنرمندان و جویندگان آرامش الهام‌بخش می‌ماند.',
    'سکوت': 'ارلینگ کاگه، کاشف و نویسنده نروژی، در «سکوت در عصر هیاهو» از تجربه سفر به قطب جنوب تا زندگی روزمره، به جست‌وجوی سکوت در جهانی پرسر‌و‌صدا می‌رود و سکوت را یکی از توانایی‌های فراموش‌شده انسان می‌داند.\n\nفصل‌های کوتاه کتاب دعوتی است به خاموش کردن صفحه‌نمایش، رفتن به طبیعت و تأمل برای شنیدن صدای درون. متنی شاعرانه و کاربردی علیه شلوغی ذهن مدرن و برای بازگشت به آرامش است.',
    'ذن و هنر مراقبت از موتورسیکلت': 'رابرت پیرسیگ در سفر با موتورسیکلت همراه پسرش، داستانی فلسفی می‌بافد؛ پرسش از کیفیت، شکاف میان عقل و احساس و علم و روح. مراقبت از موتور در این سفر استعاره مراقبت از زندگی و کار است.\n\nکتاب پرفروش دهه هفتاد میلادی میان روایت سفر و فلسفه در حرکت است و هنوز برای جویندگان معنای کیفیت، حضور و زندگی آگاهانه خوانده می‌شود. از محبوب‌ترین رمان‌های فلسفی جهان به شمار می‌آید.',
    'دمیان': 'هرمان هسه در رمان «دمیان» داستان امیل سینکلر نوجوان را می‌گوید که میان دنیای روشن و مرفه خانواده و ندای درونی پرماجرا سرگردان است؛ آشنایی مرموز با دمیان او را به خودشناسی و شورش درونی می‌کشاند.\n\nنماد پرنده‌ای که از تخم بیرون می‌آید پیام کتاب است؛ برای زاده شدن باید پوسته دنیای کهنه را شکست. از محبوب‌ترین رمان‌های دوران جوانی و جست‌وجوی هویت در ادبیات جهان است.',
    'معجزه ذهن‌آگاهی': 'تیک نات هان، راهب ذن ویتنامی، معجزه ذهن‌آگاهی را در کارهای ساده روزمره نشان می‌دهد؛ شستن ظرف، راه رفتن و تنفس آگاهانه وقتی با حضور کامل انجام شوند، خودشان به مراقبه تبدیل می‌شوند.\n\nکتاب با ترجمه مابی هو، از متون مقدماتی و در عین حال عمیق ذهن‌آگاهی معاصر است و تمرین‌های کوتاه برای زندگی آرام‌تر می‌دهد. برای آغاز مراقبه روزانه و بازگشت به لحظه حال، اثری کلاسیک است.',
'بینوایان': 'ویکتور هوگو در رمان عظیم «بینوایان» زندگی ژان والژان، زندانی سابق را روایت می‌کند که با بخشش اسقف و سال‌ها تلاش می‌کوشد انسان تازه‌ای شود؛ در برابرش بازرس ژاور با وسواس قانون ایستاده است و کوزت و شورش پاریس گره داستان را می‌سازند.\n\nهوگو عدالت، فقر، قانون و عشق را در حماسه‌ای شهری و تاریخی به هم می‌بافد؛ از زندان تا سنگر شورش. رمان یکی از بزرگ‌ترین داستان‌های قرن نوزدهم درباره رستگاری و انسانیت است و شخصیت‌هایش در فرهنگ جهان ماندگار شده‌اند.',
    'کنت مونت کریستو': 'ادموند دانتس، دریانورد جوان، در روز نامزدی‌اش با نیرنگ رقبا به زندان قلعه ایف می‌افتد؛ سال‌ها بعد با گنجی افسانه‌ای بازمی‌گردد و در هیئت کنت مونت کریستو انتقامی سرد و حساب‌شده از خیانتکاران می‌گیرد.\n\nالکساندر دوما در این ماجرای پرکشش، عدالت، انتقام، عشق و صبر را در داستانی بی‌وقفه پیش می‌برد. رمان از محبوب‌ترین رمان‌های ماجراجویانه جهان است و بارها به فیلم و نمایش درآمده است.',
    'سه تفنگدار': 'دارتانیان جوان از گاسکونی به پاریس می‌آید تا تفنگدار شود و با سه یار جدایی‌ناپذیرش، آتوس و پورتوس و آرامیس، در ماجرای کاردینال ریشلیو و ملکه و نبرد شرافت و دوستی گرفتار می‌شود.\n\nدوما در این رمان شمشیرزنی، وفاداری و طنز را با ماجرای سیاسی درهم می‌آمیزد. «همه برای یکی و یکی برای همه» شعار ماندگار کتاب و نماد رفاقت در ادبیات ماجراجویی است.',
    'داستان دو شهر': 'چارلز دیکنز در آغاز انقلاب فرانسه، زندگی دو شهر لندن و پاریس را به هم می‌بافد؛ چارلز دارنی و سیدنی کارتن، دو مرد با چهره یکسان، و لوسی و پدرش، در میانه خشونت انقلاب و دادگاه‌های انقلابی گرفتار سرنوشت می‌شوند.\n\nجمله افتتاحیه کتاب درباره بهترین و بدترین زمان‌ها مشهور است و پایان آن از اوج‌های ادبیات داستانی دانسته می‌شود. رمان تصویری ماندگار از عشق، فداکاری و بهای بی‌عدالتی تاریخی است.',
    'آرزوهای بزرگ': 'پیپ، پسر یتیم روستایی، پس از کمک پنهانی به یک فراری، ناگهان از ثروتمندی ناشناس ارث می‌برد و برای مرد بزرگ شدن به لندن می‌رود؛ در این مسیر عشقی خام و غروری تازه او را از ریشه‌هایش دور می‌کند.\n\nدیکینز در این رمان بلوغ، طبقه اجتماعی و توهم خوشبختی را با طنز و احساس روایت می‌کند و ارزش واقعی انسان را در پایان تلخ و شیرینش نشان می‌دهد. از کامل‌ترین رمان‌های بلوغ در ادبیات جهان است.',
    'بلندی‌های بادگیر': 'امیلی برونته در «بلندی‌های بادگیر»، عمارت بادخیز یورک‌شایر، عشق آتشین و ویرانگر هیت‌کلیف و کاترین را روایت می‌کند؛ پیوندی از کودکی که حسادت و تحقیر و انتقام آن را به آتشی نسلی بدل می‌کند.\n\nروایت در قاب خاطرات نلی دین و آقای لاک‌وود پیش می‌رود و طبیعت وحشی دشت‌ها آینه روح شخصیت‌هاست. رمان یگانه امیلی برونته کلاسیکی از عشق وسواس‌گونه و طبیعت مهارناپذیر انسان است.',
    'ماجراهای تام سایر': 'مارک تواین شیطنت‌های تام سایر، پسر بازیگوش شهر سنت پترزبورگ، را روایت می‌کند؛ از رنگ کردن نرده تا یافتن گنج و گم‌شدن در غار با هاکلبری فین، با طنزی که کودکی آمریکایی را جاودانه کرد.\n\nکتاب میان ماجرا و نقد اجتماعی در حرکت است و دنیای بزرگسالان و ریاکاری‌هایشان را از چشم کودک به سخره می‌گیرد. از پایه‌گذاران رمان مدرن آمریکایی و محبوب‌ترین کتاب‌های کودک جهان است.',
    'سفرهای گالیور': 'جاناتان سوییفت در کلاسیک هجوآمیزش، لمویل گالیور دریانورد را در چهار سفر به سرزمین‌های عجیب می‌فرستد؛ لی‌لی‌پوت سرزمین آدم‌کوچک‌ها، بروبدینگ‌ناج سرزمین غول‌ها، جزیره دانشمندان شناور و سرزمین اسب‌های خردمند.\n\nزیر ظاهر داستان کودکانه، نقدی تند بر سیاست و علم دروغین و غرور انسان پنهان است. کتاب شاهکار هجو در ادبیات انگلیسی و الهام‌بخش آثار علمی‌تخیلی بی‌شمار است.',
    'دن کیشوت': 'میگل د سروانتس داستان پهلوان خیال‌پرداز، دن کیشوت لامانچایی، را می‌گوید که با زره کهنه و نیزه‌اش برای احیای شوالیه‌گری به راه می‌افتد و در کنار سانچو پانزا، دهقانی عمل‌گرا، در آسیاب‌های بادی غول می‌بیند.\n\nرمان که نخستین رمان مدرن جهان دانسته می‌شود، مرز رؤیا و واقعیت و طنز و تراژدی را درهم می‌آمیزد. دن کیشوت نماد ایده‌آلیسم در برابر جهان مادی و الهام‌بخش عاشقان کتاب در سراسر جهان است.',
    'اودیسه': 'هومر در حماسه «اودیسه» سرگردانی ده‌ساله اودیسئوس پس از جنگ تروآ را روایت می‌کند؛ بازگشت به ایتاکا از میان هیولاها و ساحره‌ها و غضب خدایان، در حالی که همسر وفادارش پنه‌لوپه خواستگاران را در خانه نگه داشته است.\n\n«اودیسه» سرچشمه کهن‌الگوی سفر قهرمان است و موضوعاتی چون سرنوشت و هویت و میهن و وفاداری را برای هزاران سال زنده نگه داشته است. ترجمه‌های امروزی آن از پرفروش‌ترین کلاسیک‌های جهان‌اند.',
    'جنگ و صلح': 'لئو تولستوی در حماسه «جنگ و صلح» زندگی خانواده‌های اشرافی روسیه را در سال‌های جنگ با ناپلئون به تصویر می‌کشد؛ پییر و آندری و ناتاشا و دیگران میان عشق و جاه‌طلبی و ایمان و پوچی جنگ سرگردان‌اند.\n\nتولستوی تاریخ را نه محصول تصمیم پادشاهان، که برآیند میلیون‌ها اراده می‌داند و فلسفه تاریخ خود را در پایان کتاب عرضه می‌کند. رمان از بزرگ‌ترین آثار ادبیات جهان و حماسه‌های تاریخ رمان است.',
    'آنا کارنینا': 'تولستوی در «آنا کارنینا» عشق شورانگیز آنا و کنت ورونسکی را روایت می‌کند؛ عشقی تابوشکن که هزینه‌اش را در جامعه سخت‌گیر روسیه تزاری با تنهایی و سقوط می‌پردازد، در کنار زندگی خانوادگی آرام لوین و کیتی.\n\nرمان با این جمله مشهور آغاز می‌شود که همه خانواده‌های خوشبخت شبیه هم‌اند و خانواده‌های ناخوشبخت هر یک بدبختی خود را دارند. از کامل‌ترین کاوش‌های عشق و ایمان و اجتماع در تاریخ رمان است.',
    'ربکا': 'دافنه دو موریه در «ربکا» راوی جوان و کم‌حرفی را وارد عمارت ماندرلی می‌کند، جایی که سایه همسر اول ماکسیم، ربکای افسونگر و مرده، بر هر اتاق سنگینی می‌کند و خدمتکار پیر، خانم دانورس، نگهبان خاطره اوست.\n\nپایان‌بندی غافلگیرکننده و فضای گوتیک کتاب، رمان را به کلاسیکی از راز و روان‌شناسی عشق بدل کرد و فیلم هیچکاک از آن اقتباسی مشهور ساخت. آغاز کتاب با رؤیای بازگشت به ماندرلی از ماندگارترین آغازهای رمان است.',
    'موبی‌دیک': 'هرمان ملویل راوی اسماعیل را به کشتی شکار نهنگ پی‌یی‌کوئد و ناخدا ایهاب می‌برد، ناخدایی که اسیر وسواس گرفتن موبی دیک، نهنگ سفید افسانه‌ای، است و همه خدمه را به دنبال آن می‌کشاند.\n\nرمان میان ماجرای دریایی و تأمل فلسفی درباره طبیعت و سرنوشت و وسواس حرکت می‌کند و از نمادین‌ترین متون آمریکایی است. پس از مرگ ملویل کشف شد و امروز از کلاسیک‌های بزرگ جهان خوانده می‌شود.',
    'آلیس در سرزمین عجایب': 'لوئیس کارول آلیس را در پی خرگوش سفید به سرزمین عجایب می‌برد؛ جایی که اندازه‌ها عوض می‌شوند، کلاه‌دوز دیوانه چای می‌خورد، گربه چشایر لبخندش را باقی می‌گذارد و ملکه دل‌ها حکم اعدام می‌دهد.\n\nکتاب با منطق پوچ کودکانه و بازی‌های زبانی، شاهکار ادبیات کودک و هجو منطق بزرگسالان شد و بر هنر و فرهنگ امروز اثر ماندگار گذاشت. تصویرگری جان تنیل بخشی از هویت کلاسیک این اثر است.',
    'ایلیاد': 'هومر در «ایلیاد» هفته‌های پایانی جنگ ده‌ساله تروآ را روایت می‌کند؛ خشم آشیل، پهلوان یونانی، پس از ماجرای بریزه‌ئی و کشته شدن پاتروکلوس به دست هکتور تروایی و خشم ویرانگر پس از آن.\n\nاز دوئل آشیل و هکتور تا تراژدی خانواده‌های دو سو، حماسه افتخار و مرگ و سرنوشت را در شعر کهن یونانی تصویر می‌کند و بیش از دو هزار و هفتصد سال در جهان زنده مانده است.',
    'کمدی الهی': 'دانته آلیگری در سفر خیالی سه‌بخشی خود، به راهنمایی ویرژیل و معشوقش بئاتریچه، از دوزخ و برزخ تا بهشت می‌گذرد و گناه و توبه و سرنوشت روح انسان را در منظومه‌ای کیهانی نقش می‌کند.\n\n«کمدی الهی» به زبان ایتالیایی نوین نوشته شد و زبان و ادبیات ایتالیا را بنیان گذاشت. از بزرگ‌ترین آثار شعر جهان است و تصویر دوزخ آن تا امروز در فرهنگ غرب زنده است.',
    'گوژپشت نتردام': 'ویکتور هوگو در کلیسای نوتردام پاریس، کازیمودو، ناقوس‌زن گوژپشت، و اسمرالدای آزاد را در برابر کلود فرولو، کشیش وسوسه‌زده، قرار می‌دهد و پاریس قرون وسطی را با کلیسای جامعش قهرمان داستان می‌کند.\n\nرمان میان عشق و تعصب و خرافات، دفاعی شاعرانه از زیبایی و انسانیت در چهره‌ای نازیباست. گوژپشت از ماندگارترین شخصیت‌های ادبیات جهان است و اقتباس‌هایش از محبوب‌ترین‌هاست.',
    'بادبادک‌باز': 'خالد حسینی داستان امیر و حسن، دو دوست دوران کودکی در کابل، را روایت می‌کند؛ امیر در مسابقه بادبادک‌بازی و سکوتش در برابر تجاوز به حسن گرفتار عذاب وجدان می‌شود و سال‌ها بعد برای رستگاری به کابل طالبان بازمی‌گردد.\n\nرمان تاریخ معاصر افغانستان را از کودتاها تا طالبان در تاروپود دوستی و رابطه پدر و فرزند می‌بافد. «به خاطر تو، هزار بار هم» از ماندگارترین جمله‌های ادبیات معاصر است و کتاب پرفروش جهانی شد.',
    'هزار خورشید تابان': 'حسینی در این رمان زندگی دو زن، مریم و لیلا، در کابل را روایت می‌کند؛ دو زنی که در جنگ و ازدواج اجباری و خشونت طالبان به هم پیوند می‌خورند و عشق مادرانه و مقاومت خاموششان داستان را به سوی امید می‌برد.\n\nکتاب تصویری انسانی و تکان‌دهنده از زنان افغانستان در دهه‌های جنگ است و از پرفروش‌ترین رمان‌های معاصر جهان شد. روایت آن از همبستگی زنانه در سخت‌ترین شرایط انسانی می‌گوید.',
    'یوگا برای مبتدیان': 'این راهنمای مصور دی‌کی شروعی آرام و امن برای یوگا در خانه است؛ تنفس و تعادل و انعطاف و حرکت‌های پایه قدم‌به‌قدم با عکس‌های روشن آموزش داده می‌شوند تا مبتدی بدون ترس از آسیب شروع کند.\n\nتمرین‌های کوتاه روزانه و ترتیب درست گرم کردن و سرد کردن و نکات ایمنی از ستون‌های کتاب‌اند. برای کسی که می‌خواهد یوگا را از صفر و با راهنمای تصویری مطمئن آغاز کند، انتخابی مناسب است.',
    'مراقبه برای مبتدیان': 'این راهنمای مصور دی‌کی مراقبه را ساده و عملی می‌کند؛ از یافتن جای آرام و نشستن درست تا تمرین‌های کوتاه تنفس و حضور، همه قدم‌به‌قدم و بدون پیچیدگی برای شروع‌کنندگان.\n\nکتاب نشان می‌دهد مراقبه با چند دقیقه در روز آغاز می‌شود و ذهن پراکنده را به‌تدریج آرام می‌کند. برای ساختن عادت روزانه حضور و کاهش استرس، شروعی روشن و بی‌ادعاست.',
    'بازگشت به عشق': 'ماریان ویلیامسون در «بازگشت به عشق» آموزه‌های دوره معجزات را به زبانی انسانی و روزمره بازخوانی می‌کند؛ عشق در برابر ترس و بخشش به‌جای قضاوت و بازگشت به خود حقیقی به‌عنوان راه رهایی از رنج.\n\nفصل‌های کوتاه و تأملی کتاب برای خواندن روزانه و کار روی خود طراحی شده‌اند و از پرفروش‌ترین کتاب‌های معنوی دهه نود میلادی‌اند. پیام مرکزی‌اش ساده است؛ عشق تنها پاسخ واقعی به ترس است.',
    'قدرت قصد': 'وین دایر در «قدرت قصد» می‌گوید قصد نیرویی خلاق در جهان است و زندگی ما بازتاب نیت درونی ماست؛ با هم‌سو کردن افکار و عمل با قصد، می‌توان جهانی مطلوب‌تر هم‌آفرید و از جنگیدن بیهوده با زندگی دست برداشت.\n\nکتاب با آموزه‌ها و تمرین‌های عملی، خواننده را از حالت قربانی به حالت آفریننده دعوت می‌کند. از پرفروش‌ترین آثار دایر در حوزه رشد فردی و معنویت کاربردی است.',
    'قدرت تمرکز': 'جک کنفیلد و مارک ویکتور هنسن و لس هویت در «قدرت تمرکز» نشان می‌دهند موفقیت نتیجه تمرکز روی مهم‌ترین کارهاست، نه شلوغی هم‌زمان؛ با تعیین هدف روشن و سنجش پیشرفت و حذف حواس‌پرتی‌ها می‌توان به نتایج بزرگ رسید.\n\nکتاب برنامه‌ای مرحله‌ای برای تمرکز عمیق عرضه می‌کند و داستان‌های واقعی افرادی را می‌آورد که با همین روش زندگی‌شان را تغییر دادند. برای هدف‌گذاری و نظم روزانه، راهنمای عملی و انگیزشی است.',
    'انضباط برابر آزادی': 'جاکو ویلینک، فرمانده پیشین نیروی دریایی آمریکا، در این دفترچه میدانی نظم سخت‌گیرانه را نسخه آزادی می‌داند؛ بیداری زودهنگام و تمرین روزانه و انجام کارهای ناخوشایند و مسئولیت کامل در برابر بهانه‌ها.\n\nلحن کتاب نظامی و بی‌چون‌وچراست و برای ساختن ذهنیت جنگجو در کار و ورزش و زندگی نوشته شده است. پیامش روشن است؛ آزادی واقعی از نظمی داوطلبانه می‌آید که هر روز بر خود تحمیل می‌کنی.',
    'آیین سخنرانی': 'دیل کارنگی و جوزف بی. ازنوین در کلاسیک سخنوری خود فن بیان را مهارت آموختنی می‌دانند، نه استعداد ذاتی؛ آماده‌سازی سخن و شناخت شنوندگان و ترتیب گفتار و اجرای مطمئن، ستون‌های سخنرانی اثرگذارند.\n\nکتاب با تمرین‌های عملی و مثال‌های تاریخی، ترس از صحنه را به اعتماد بدل می‌کند و هنوز در دوره‌های سخنرانی امروز تدریس می‌شود. برای مدیران و معلمان و هرکس که باید از ایده‌اش دفاع کند، راهنمایی ماندگار است.',
    'سرعت اعتماد': 'استیون ام. آر. کاوی استدلال می‌کند اعتماد در روابط و سازمان‌ها سرعت و هزینه را تعیین می‌کند؛ اعتماد بالا همکاری را سریع و ارزان و بی‌اعتمادی همه‌چیز را کند و پرهزینه می‌کند. صداقت و شایستگی و وفاداری پایه‌های اعتمادند.\n\nکتاب با مدل موج‌های اعتماد و رفتارهای اعتمادساز، راه ساختن اعتماد در خانواده و تیم و بازار را نشان می‌دهد. برای رهبران و مدیران، چارچوبی عملی برای ساختن فرهنگ اعتماد است.',
    'هنر اغواگری': 'رابرت گرین در «هنر اغواگری» روان‌شناسی جذب و نفوذ را در بیست‌وچهار راهبرد بررسی می‌کند؛ از شخصیت مرموز و بازی قدرت تا ایجاد حس کمبود و استفاده از ضعف‌های انسانی، با مثال‌هایی از تاریخ و اسطوره.\n\nکتاب ادامه «قوانین قدرت» است و اغواگری را نه فقط در عشق، که در سیاست و کسب‌وکار نیز هنر می‌داند. خواندنی تأثیرگذار و در عین حال بحث‌برانگیز درباره قدرت نرم در روابط انسانی است.',
    'گاو بنفش': 'ست گادین می‌گوید در جهانی پر از گاوهای قهوه‌ای یکسان، تنها چیزی که دیده می‌شود گاو بنفش است؛ محصول و ایده باید چنان متفاوت و قابل اشاره باشد که مردم خودشان درباره‌اش حرف بزنند و تبلیغ دهان‌به‌دهان ایجاد کنند.\n\nکتاب مانیفست بازاریابی جدید است و نشان می‌دهد دهه‌ها تبلیغات انبوه جای خود را به متمایز بودن واقعی داده است. برای سازندگان محصول و بازاریاب‌ها، ضربه‌ای برای بیداری و الهام است.',
    'طراحی مدل کسب‌وکار': 'الکساندر استروالدر و ایو پی‌نیور با بوم مدل کسب‌وکار، نه بخش اصلی یک کسب‌وکار را در یک صفحه نقشه می‌کنند؛ بخش‌های مشتری و ارزش پیشنهادی و کانال‌ها و درآمد و منابع کلیدی و فعالیت‌ها و شرکا و هزینه‌ها.\n\nکتاب که با همکاری صدها متخصص از چهل‌وپنج کشور ساخته شد، راهنمای تصویری طراحی و بازطراحی مدل‌های کسب‌وکار است. بوم آن به ابزار استاندارد استارتاپ‌ها و شرکت‌های بزرگ تبدیل شده است.',
    'تلنگر': 'ریچارد تیلر و کس سانستین در «تلنگر» نشان می‌دهند انتخاب‌های ما با معماری انتخاب دیگران شکل می‌گیرد؛ سازمان‌ها می‌توانند با طراحی هوشمندانه گزینه‌ها، بدون سلب آزادی، مردم را به پس‌انداز و سلامت و رفتار بهتر هل دهند.\n\nمثال‌های کتاب از بازنشستگی خودکار تا چیدمان غذاخوری‌ها، اقتصاد رفتاری را به سیاست روزمره می‌آورد. اثر برنده جایزه نوبل و بنیان‌گذار رویکرد حکمرانی آزادانه و مهربانانه است.',
    'جهان تخت است': 'توماس فریدمن در «جهان تخت است» استدلال می‌کند جهانی‌شدن و فناوری زمین بازی را هموار کرده است؛ امروز رقابت برای کار و نوآوری جهانی است و دانش و اتصال و سازگاری سریع، مزیت‌های اصلی کشورها و افرادند.\n\nکتاب با داستان‌های سه دهه اخیر جهانی‌شدن، از برون‌سپاری تا نرم‌افزارهای همکارانه، چالش و فرصت فرد در اقتصاد تخت را شرح می‌دهد و از پرفروش‌ترین کتاب‌های اقتصادی دهه دوهزار شد.',
    'قانون پنجاهم': 'رابرت گرین با همکاری خواننده رپ، فیفتی سنت، در «قانون پنجاهم» راهبرد پنجاهمین قانون قدرت را عرضه می‌کند؛ ترس را کنار بگذار و واقعیت را بی‌رحمانه ببین و با تمرکز عمیق بر هدفت حرکت کن و از هر مانعی درس بساز.\n\nکتاب زندگی نویسندگانش را از خیابان تا موفقیت با اصول قدرت می‌آمیزد و بر بی‌باکی حساب‌شده و انعطاف در برابر رقیب تأکید دارد. برای ساختن ذهنیت برنده در کسب‌وکار و زندگی، اثری پرشور است.',
    'نمی‌توانی مرا بشکنی': 'دیوید گاگینز، سرباز نیروی ویژه و دونده فوق‌ماراتن، در خاطراتش از کودکی سخت و فقر تا تبدیل شدن به یکی از سرسخت‌ترین انسان‌های جهان می‌گوید؛ با تمرین ذهنی و چالش چهل‌درصدی و مسئولیت کامل در برابر خود.\n\nکتاب میان زندگی‌نامه و دفتر تمرین ذهنی سرسختی دست‌به‌کار است و خواننده را به روبه‌روشدن با درد و ساختن اراده دعوت می‌کند. از تأثیرگذارترین کتاب‌های رشد فردی سال‌های اخیر به شمار می‌آید.',
    'صبح معجزه‌آسا': 'هل الرود در «صبح معجزه‌آسا» روش صبحگاهی شش‌مرحله‌ای پیشنهاد می‌کند؛ سکوت و مراقبه و جملات تأکیدی و تصویرسازی ذهنی و ورزش و خواندن و نوشتن، همه پیش از ساعت هشت صبح برای ساختن روزی پرانرژی.\n\nکتاب با داستان بهبود زندگی نویسنده پس از حادثه رانندگی و بدهی سنگین، چارچوبی ساده برای بیداری زودهنگام و نظم روزانه می‌دهد. از پرفروش‌ترین کتاب‌های عادت‌های صبحگاهی جهان است.',
    'ثروت ملت‌ها': 'آدام اسمیت در «ثروت ملت‌ها» بنیان اقتصاد مدرن را می‌نهد؛ تقسیم کار و بازار آزاد و منفعت شخصی، موتور رفاه ملت‌هاست و دولت باید در اقتصاد کمتر دخالت کند. کتاب با مثال‌های تاریخی نشان می‌دهد ثروت واقعی از تولید و کار می‌آید، نه از انباشتن طلا. از اثرگذارترین کتاب‌های تاریخ اندیشه اقتصادی و پایه مکتب لیبرالیسم اقتصادی است.',
    'شهریار': 'ماکیاولی در «شهریار» بی‌پرده هنر حکومت را آموزش می‌دهد؛ حاکم باید عمل‌گرا باشد و برای حفظ قدرت، گاهی خشن و فریبکار عمل کند و محبت و ترس را در توازن نگه دارد. کتاب در ایتالیای رنسانس برای شهریارانی نوشته شد که می‌خواستند حکومت را حفظ کنند. هنوز بحث‌برانگیزترین رساله سیاسی تاریخ است و اثری کلاسیک در اندیشه قدرت و سیاست واقع‌گرایانه به شمار می‌رود.',
    'ماجراهای شرلوک هولمز': 'دوازده داستان کوتاه کانون دویل با شرلوک هولمز و دکتر واتسون؛ کارآگاهی نابغه با روش استنتاجی که از نشانه‌های کوچک به حقیقت می‌رسد. داستان‌هایی چون ماجرای رساله مرقّع و اسکندال در بوهمیا، ژانر داستان پلیسی را برای همیشه تغییر دادند. نثر تند و معماهای هوشمندانه، هولمز را به ماندگارترین کارآگاه ادبیات جهان بدل کرده‌اند.',
    'کتاب جنگل': 'مجموعه داستان‌های کیپلینگ از زندگی موگلی، پسربچه‌ای که در جنگل و در میان گرگ‌ها و خرس بالو و پلنگ باگیرا بزرگ می‌شود. داستان‌ها با شعر و حکمت حیوانات همراه‌اند و دنیایی جادویی و آموزنده برای کودکان و بزرگسالان می‌سازند. کتاب، کلاسیک جاودانه ادبیات کودک است و الهام‌بخش آثار سینمایی بی‌شماری شده است.',
    'ماجراهای هاکلبری فین': 'مارک تواین در این رمان کلاسیک آمریکایی، هاک را روایت می‌کند که از دست پدر خشونت‌طلب فرار می‌کند و روی رود می‌سی‌سی‌پی با جیم، برده فراری، همراه می‌شود. طنز تلخ و نگاه انسانی کتاب، نقدی بر نژادپرستی و ریا در جامعه آمریکا است. ارنست همینگوی آن را بزرگ‌ترین رمان آمریکایی می‌دانست و هنوز از ستون‌های ادبیات جهان است.',
    'زنان کوچک': 'لوئیزا می الکات داستان چهار خواهر—مگ و جو و بث و امی—را در خانواده‌ای فقیر اما پرمهر روایت می‌کند. جو با قلم و بلندپروازی‌اش ستون خانواده است و خواهران هر یک مسیر خود را در زندگی می‌یابند. کتاب تصویری گرم از خانواده و بلوغ و استقلال زنان در قرن نوزدهم است و از محبوب‌ترین رمان‌های نوجوانان جهان به شمار می‌رود.',
    'جزیره گنج': 'استیونسون در این رمان ماجراجویانه کلاسیک، جیم هاوکینز نوجوان را با نقشه گنج جزیره‌ای اسرارآمیز روانه دریا می‌کند. ناخدا سیلور لنگ‌بر یک پا و اشرارش، طمع و شورش و دوستی را در دل ماجرا می‌آمیزند. «جزیره گنج» الگوی همه داستان‌های دزدان دریایی شد؛ طوطی روی شانه و پای چوبی و نقشه گنج از آن می‌آید و هنوز خواندنی و پرهیجان است.',
    'جمهور': 'افلاطون در «جمهور» بهترین حکومت ممکن را در قالب گفت‌وگوی سقراط طراحی می‌کند؛ شهری عادل با طبقات حاکمان و نگهبانان و کشاورزان. تمثیل غار و ایده مثل‌ها، راه رسیدن به حقیقت را توضیح می‌دهد و عدالت، فضیلت نفس را می‌سازد. کتاب پراثرترین رساله فلسفه سیاسی غرب است و وایت‌هد آن را پانویس‌های فلسفه غرب خوانده است.',
    'برادران کارامازوف': 'داستایوفسکی در آخرین رمان بزرگش، قتل پدر خانواده کارامازوف و سه پسر متفاوت و ناتنی او را روایت می‌کند: دیمیتری آتشین‌مزاج و ایوان روشنفکر و ملحد و آلیوشای راهب. رمان پر است از پرسش‌های دین و اخلاق و اراده آزاد و افسانه مرد بزرگ. شاهکار ادبی جهان و یکی از عمیق‌ترین رمان‌های تاریخ ادبیات و روان‌شناسی انسان است.',
    'مسخ': 'کافکا در «مسخ» داستان گرگور سامسا را روایت می‌کند که یک صبح به شکل سوسک عظیم‌الجثه‌ای بیدار می‌شود. خانواده‌اش به‌تدریج او را طرد می‌کنند و او در انزوا می‌میرد. بیگانه‌ای و پوچی زندگی مدرن و فشار خانواده، مضمون‌های اصلی این نوولا کوتاه اما کوبنده‌اند. «مسخ» از مشهورترین آثار ادبیات مدرن و سرآغاز ادبیات اگزیستانسیالیستی شناخته می‌شود.',
    'مادام بوواری': 'فلوبر در این رمان کلاسیک فرانسه، اما بوواری را به تصویر می‌کشد که از زندگی یکنواخت روستایی بیزار است و رویای عشقی رمانتیک و زندگی اشرافی در سر می‌پروراند. خیانت‌ها و بدهکاری‌ها او را به سوی تراژدی می‌کشاند. نثر دقیق فلوبر و نقد او از بورژوازی، «مادام بوواری» را سرآغاز رمان مدرن و واقع‌گرایی ادبی کرده است.',
    'حرف سرخ': 'هاثورن در «حرف سرخ» داستان هستر پرین را در بوستون قرن هفدهم روایت می‌کند؛ زنی که به‌خاطر گناهی ناشناخته محکوم می‌شود حرف سرخ اسکارلت روی سینه‌اش بدوزد. راز پدر فرزند و عذاب وجدان وزیر دین، درام روان‌شناختی رمان را می‌سازد. کتاب از بزرگ‌ترین رمان‌های آمریکایی و کندوکاوی عمیق در گناه و ریاکاری و رستگاری است.',
    'چنین گفت زرتشت': 'نیچه در «چنین گفت زرتشت» پیام ابرانسان و مرگ خدا و اراده معطوف به قدرت را در قالب سخنان شاعرانه زرتشت بازگو می‌کند. آموزه بازگشت ابدی و عشق به سرنوشت، خواننده را به آفرینش خود و فراتر رفتن از انسان دعوت می‌کند. کتابی فلسفی و ادبی و سرشار از تمثیل است و از تأثیرگذارترین آثار فلسفه مدرن و اگزیستانسیالیسم به شمار می‌رود.',
    'دکتر جکیل و آقای هاید': 'استیونسون در این نوول کلاسیک، دکتر جکیل دانشمند محترمی را روایت می‌کند که با معجون خود به آقای هاید شرور بدل می‌شود. دوگانگی انسان و کشمکش خیر و شر درون، قلب داستان است. «دکتر جکیل و آقای هاید» سرآغاز ژانر وحشت روان‌شناختی و الهام‌بخش بی‌شمار اثر درباره دوپارگی شخصیت است و هنوز پرکشش و هولناک خوانده می‌شود.',
    'کریسمس کارول': 'چارلز دیکنز در «آواز کریسمس» اسکروج خسیس را روایت می‌کند که در شب کریسمس با ارواح گذشته و حال و آینده دیدار می‌کند و دگرگون می‌شود. بخشندگی و مهربانی به روح کریسمس بدل می‌شود و قلب سنگی او نرم می‌گردد. این داستان کوتاه از محبوب‌ترین قصه‌های کریسمس جهان است و سنت بخشش در این جشن را بیش از هر اثر دیگری زنده نگه داشته است.',
    'جادوگر شگفت‌انگیز اوز': 'فرانک باوم داستان دوروتی را روایت می‌کند که با گردباد به سرزمین اوز می‌افتد و در جست‌وجوی راه بازگشت به خانه، با مترسک خواهان مغز و هیزم‌شکن خواهان قلب و شیر خواهان شجاعت همراه می‌شود. جادوگر اوز و جادوگر نیک و بد، دنیای رنگارنگ و آموزنده‌ای می‌سازند. کتاب کلاسیک ادبیات کودک آمریکا است و فیلم مشهورش هنوز الهام‌بخش است.',
    'بیست هزار فرسنگ زیر دریا': 'ژول ورن در این رمان علمی‌تخیلی کلاسیک، پروفسور آروناکس و همراهانش را با ناخدا نمو و زیردریایی ناتیلوس همراه می‌کند. زیر دریا، جنگل‌های مرجانی و آتشفشان‌های زیرآب و گنج‌های غرق‌شده روایت می‌شود. پیش‌بینی‌های ورن درباره زیردریایی و فناوری‌های آینده شگفت‌انگیز است و کتاب، ماجراجویانه‌ترین رمان او و از پرفروش‌ترین آثار علمی‌تخیلی جهان است.',
    'ماشین زمان': 'اچ. جی. ولز در این نوول پیشگام علمی‌تخیلی، مخترعی را روایت می‌کند که با ماشینش به سال ۸۰۲۷۰۱ سفر می‌کند. آنجا دو نژاد رو به زوال، الوی‌های آرام و مورلوک‌های زیرزمینی، آینده تیره بشریت را نشان می‌دهند. کتاب پرسش‌هایی درباره تکامل و ازخودبیگانگی و سرنوشت تمدن مطرح می‌کند و پایه ژانر سفر در زمان را نهاد. از کلاسیک‌های ماندگار ادبیات علمی‌تخیلی است.',
    'فیزیک آینده': 'میکیو کاکو، فیزیکدان نظری، در «فیزیک آینده» تصویر علمی از جهان سال ۲۱۰۰ می‌سازد؛ سفر فضایی و هوش مصنوعی و پزشکی ژنتیک و زندگی روزمره‌ای که امروز رؤیاست. او با گفت‌وگو با صدها دانشمند، مرزهای دانش امروز را تا آینده نزدیک پیش می‌برد. کتاب سفری هیجان‌انگیز و امیدبخش به آینده فناوری و زیست انسان در قرن بیست‌ویکم است.',
    'تکینگی نزدیک است': 'ری کرزویل در «تکینگی نزدیک است» استدلال می‌کند پیشرفت فناوری نمایی است و ماشین‌ها به‌زودی از انسان هوشمندتر می‌شوند؛ نقطه تکینگی جایی است که هوش مصنوعی از کنترل انسان بیرون می‌رود و آینده بشر دگرگون می‌شود. او از عمر جاودانه و ادغام انسان و ماشین سخن می‌گوید. کتاب از بحث‌برانگیزترین پیش‌بینی‌های آینده‌نگری و فناوری عصر دیجیتال است.',
    'انقلاب صنعتی چهارم': 'کلاوس شواب، بنیان‌گذار مجمع جهانی اقتصاد، در این کتاب موج تازه انقلاب صنعتی را شرح می‌دهد؛ هوش مصنوعی و ربات‌ها و زیست‌فناوری و اینترنت اشیا که مرزهای فیزیکی و دیجیتال و بیولوژیک را درهم می‌ریزند. او پیامدها برای کار و حکومت و جامعه را بررسی می‌کند. کتاب راهنمای سیاست‌گذاران و مدیران برای فهم و هدایت این تحول عظیم است.',
    'جهان در پوست گردو': 'استیون هاوکینگ در «جهان در پوست گردو» تازه‌ترین نظریه‌های کیهان‌شناسی—از سیاه‌چاله‌ها تا نظریه ام—را با تصویر و زبانی ساده روایت می‌کند. کتاب ادامه «تاریخچه زمان» است و سفری تصویری به لبه‌های فیزیک مدرن دارد. هاوکینگ مفاهیم پیچیده را چنان زنده توضیح می‌دهد که خواننده عام هم شگفتی جهان را حس می‌کند. از زیباترین کتاب‌های علمی عامه‌فهم معاصر است.',
    'طرح بزرگ': 'هاوکینگ و ملودینو در «طرح بزرگ» می‌پرسند جهان چگونه پدید آمد و چرا قوانین طبیعت همین‌گونه‌اند. با نظریه ام و چندجهانی، نیازی به خالق برای آغاز جهان نیست و قوانین فیزیک خود طرح بزرگ‌اند. کتاب پاسخی علمی و جسورانه به کهن‌ترین پرسش بشر است و بحث‌های فراوانی در فلسفه و دین و فیزیک برانگیخت. خواندنی برای علاقه‌مندان به راز آفرینش.',
    'اینشتین': 'والتر آیزاکسون زندگی و ذهن آلبرت اینشتین را روایت می‌کند؛ از کودکی کنجکاو و سرکش تا نظریه نسبیت و معادله معروف انرژی و جرم. نویسنده با نامه‌ها و اسناد، انسان پشت نابغه را نشان می‌دهد؛ فردی شوخ‌طبع و صلح‌طلب و عاشق آزادی. کتاب تصویری کامل و انسانی از بزرگ‌ترین دانشمند قرن بیستم است و از پرفروش‌ترین زندگی‌نامه‌های علمی جهان به شمار می‌رود.',
    'لئوناردو داوینچی': 'والتر آیزاکسون با تکیه بر یادداشت‌ها و طرح‌های خود لئوناردو، نبوغ او را روایت می‌کند؛ نقاش مونالیز و مخترع ماشین‌های پرنده و کالبدشناس پیشگام. لئوناردو میان هنر و علم و طبیعت پل می‌زد و کنجکاوی بی‌پایان داشت. کتاب پس از «استیو جابز» و «اینشتین»، سومین زندگی‌نامه بزرگ آیزاکسون است و تصویری زنده از ذهن خلاق لئوناردو ارائه می‌دهد.',
    'دنیای پر از شیاطین': 'کارل ساگان در «دنیای پر از شیاطین» از علم به‌عنوان چراغی در تاریکی خرافه و شبه‌علم دفاع می‌کند. او روش فکر نقادانه را آموزش می‌دهد و می‌گوید چگونه ادعاهای ماورایی و دروغین را بسنجیم. کتاب هشدار می‌دهد جامعه‌ای که علم را رها کند، آماده پذیرش هر فریبی است. از تأثیرگذارترین کتاب‌های ترویج علم و عقلانیت در عصر جدید به شمار می‌رود.',
    'تاریخچه تقریباً همه چیز': 'بیل برایسون در «تاریخچه تقریباً همه چیز» سفری شگفت‌انگیز در دانش جهان دارد؛ از انفجار بزرگ و شکل‌گیری زمین تا تکامل انسان و نظریه‌های علمی. او با طنز و روایت جذاب، تاریخ علم را از زبان دانشمندان بزرگ بازگو می‌کند. کتاب پرفروش‌ترین اثر علمی عامه‌فهم دهه دوهزار است و خواندن تقریباً همه چیز را لذت‌بخش می‌کند.',
    'نوآوران': 'والتر آیزاکسون در «نوآوران» داستان گروهی از هکرها و نابغه‌ها و سرزمین‌نشینان را روایت می‌کند که انقلاب دیجیتال را ساختند؛ از بیل گیتس و استیو جابز تا گریس هاپر و تیم برنرز لی. پیام کتاب این است که خلاقیت جمعی است و اینترنت و رایانه شخصی زاده همکاری‌هاست. کتابی خواندنی درباره تاریخ فناوری و روح همکاری در نوآوری است.',
    'بدن سخن می‌گوید': 'آلن و باربارا پیز در «بدن سخن می‌گوید» راهنمای خواندن زبان بدن را عرضه می‌کنند؛ حرکات دست و چشم و نشستن، حقیقت‌هایی را می‌گویند که کلمات پنهان می‌کنند. کتاب با مثال‌های روزمره از کار و عشق و سیاست، مهارت درک دیگران و ارائه خود را آموزش می‌دهد. از پرفروش‌ترین کتاب‌های زبان بدن جهان است و هنوز مرجع این حوزه خوانده می‌شود.',
    'گفتگوهای دشوار': 'داگلاس استون و بروس پاتون و شیلا هین از پروژه مذاکره هاروارد، روش گفت‌وگو درباره موضوع‌های حساس را آموزش می‌دهند؛ با رئیس و همسر و مشتری و فرزند. کتاب نشان می‌دهد چطور بدون جنگ و دفاع، حرف‌های سخت را آرام و مؤثر بزنیم و به نتیجه برسیم. راهنمای عملی ارتباط انسانی و حل اختلاف از رویارویی تا مذاکره است.',
    'سخنرانی عمومی به سبک تد': 'کریس اندرسون، رئیس تد، در راهنمای رسمی تد فن سخنرانی جذاب را آموزش می‌دهد؛ قصه بگو و کوتاه حرف بزن و مخاطب را درگیر کن و از اسلایدها درست استفاده کن. سخنرانی خوب ایده‌ای ارزشمند را به هزاران نفر منتقل می‌کند و تد آن را هنر می‌داند. کتاب برای مدیران و معلمان و سخنرانان، راهنمای قدم‌به‌قدم سخنرانی تأثیرگذار است.',
    'مرزها': 'هنری کلود و جان تاونزند در «مرزها» آموزش می‌دهند در روابط، حد سالم تعیین کنیم؛ چطور «نه» بگوییم و مسئولیت خود را بپذیریم و از سوءاستفاده دیگران جلوگیری کنیم. مرزهای روشن، کنترل زندگی را به دست خودمان برمی‌گرداند و روابط را سالم‌تر می‌کند. کتاب از پرفروش‌ترین آثار خودیاری مبتنی بر روان‌شناسی و معنویت است و هنوز برای خانواده‌ها راهنماست.',
    'هفت اصل موفقیت در ازدواج': 'جان گاتمن پس از سال‌ها پژوهش روی زوج‌ها، هفت اصل ساده برای ازدواجی پایدار و شاد را عرضه می‌کند؛ از نقشه عشق و تحسین تا تبدیل دعوا به گفت‌وگو و ساخت معنا. او می‌تواند با نشانه‌های ساده آینده رابطه را پیش‌بینی کند. کتاب از معتبرترین راهنمای‌های علمی ازدواج است و میلیون‌ها زوج از آن بهره برده‌اند.',
    'آدم‌های سمی': 'لیلیان گلاس در «آدم‌های سمی» ده راه برای کنار آمدن با آدم‌هایی را عرضه می‌کند که زندگی را سخت و تلخ می‌کنند؛ از قربانی‌نماها تا کنترل‌گرها و حسودها. او راه‌های عملی مرزبندی و رهایی از روابط مسموم را آموزش می‌دهد. کتاب از پرفروش‌ترین آثار روان‌شناسی روابط است و اصطلاح «آدم سمی» را وارد گفتار روزمره کرد.',
    'نه گفتن بدون احساس گناه': 'مانوئل اسمیت در «نه گفتن بدون احساس گناه» آموزش قاطعیت می‌دهد؛ چطور بدون ترس و احساس گناه «نه» بگوییم و حق خود را بگیریم و از دستکاری دیگران رها شویم. کتاب کلاسیک آموزش مهارت نه گفتن و قاطعیت است. از آغاز تاکنون میلیون‌ها نسخه فروخته و هنوز نخستین راهنمای قاطعیت در روابط شخصی و کاری خوانده می‌شود.',
    'بازی': 'نیل استراوس در «بازی» روایت خبرنگارانه‌اش را از ورود به دنیای زیرزمینی «هنر اغواگری» بازگو می‌کند؛ جامعه‌ای از مردان که می‌خواهند جذاب‌تر شوند و با تکنیک‌های ساخته خودشان. کتاب پرده از فرهنگی رازآلود برمی‌دارد و هم‌زمان نقدی بر آن است. «بازی» از پرفروش‌ترین کتاب‌های دهه دوهزار درباره روابط و روان‌شناسی جذب و فرهنگ عامه شد.',
    'جنگ دنیاها': 'اچ. جی. ولز در «جنگ دنیاها» حمله موجودات فضایی مریخی به زمین را روایت می‌کند؛ ماشین‌های جنگی عظیم و گاز سمی، تمدن را در چند روز نابود می‌کنند. رمان پیشگام ژانر تهاجم بیگانه و علمی‌تخیلی است و ترس انسان از نابودی خودساخته را در آن می‌توان دید. هنوز پرهیجان و هولناک خوانده می‌شود و ده‌ها فیلم از آن ساخته شده است.',
    'مرد نامرئی': 'ولز داستان گریفین، دانشمند جوانی را روایت می‌کند که نامرئی می‌شود اما به‌جای آزادی، به جنون و خشونت می‌رسد. نامرئی بودن، تنهایی و بی‌اعتمادی او به جهان را کامل می‌کند. رمان کلاسیک علمی‌تخیلی و نمونه‌ای درخشان از مضمون قدرت بی‌پاسخ علم و خطر آن است و بارها به فیلم برگردانده شده است.',
    'شبح اپرا': 'گاستون لرو در «شبح اپرا» راز اپرای پاریس را روایت می‌کند؛ شبحی مرموز که در زیرزمین‌های تئاتر زندگی می‌کند و کریستین دائِه، خواننده جوانی را شیفته خود می‌سازد. عشق وسواسی و راز هویت شبح، داستان را به تراژدی گوتیک بدل می‌کند. کتاب الهام‌بخش مشهورترین موزیکال تاریخ تئاتر شد و هنوز از محبوب‌ترین رمان‌های گوتیک است.',
    'جزیره دکتر مورو': 'ولز در «جزیره دکتر مورو» جزیره‌ای را نشان می‌دهد که دکتر مورو در آن حیوانات را با جراحی به انسان‌نما تبدیل می‌کند. راوی، پرندیک، با تمدن عجیب جزیره و قانون‌هایش روبه‌رو می‌شود و مرز انسان و حیوان فرو می‌ریزد. رمان پرسش‌هایی بی‌پاسخ درباره اخلاق علم و انسانیت دارد و از کلاسیک‌های علمی‌تخیلی هولناک به شمار می‌رود.',
    'خاستگاه گونه‌ها': 'چارلز داروین در «خاستگاه گونه‌ها» نظریه تکامل و انتخاب طبیعی را عرضه می‌کند؛ گونه‌ها در طول زمان با سازگاری با محیط، به‌تدریج دگرگون می‌شوند. کتاب با شواهد فراوان از طبیعت، نظریه‌ای بنیادین در زیست‌شناسی بنیان نهاد و نگاه بشر به جایگاه خود را تغییر داد. هنوز مهم‌ترین کتاب علم زیستی و یکی از اثرگذارترین آثار تاریخ علم است.',
    'لویاتان': 'توماس هابز در «لویاتان» قرارداد اجتماعی را بنیان می‌نهد؛ انسان‌ها برای رهایی از جنگ دائمی، قدرت مطلق را به حکومت می‌سپارند. بدون لویاتان، زندگی کوتاه و بی‌امان و پرهراس خواهد بود. کتاب از بنیادی‌ترین آثار فلسفه سیاسی مدرن است و مفهوم دولت مطلقه و حق طبیعی را به بحث‌های سیاسی جهان وارد کرد.',
    'درباره آزادی': 'جان استوارت میل در «درباره آزادی» اصل زیان را مطرح می‌کند؛ آزادی فرد فقط وقتی محدود می‌شود که به دیگران آسیب بزند. او از آزادی اندیشه و بیان و سبک زندگی دفاع می‌کند و استبداد اکثریت را هشدار می‌دهد. رساله کوچک میل هنوز مهم‌ترین دفاع از آزادی‌های فردی در فلسفه لیبرال است و در دانشکده‌های حقوق و سیاست تدریس می‌شود.',
    'رومئو و ژولیت': 'شکسپیر در این تراژدی مشهور، عشق دو جوان ورونا را روایت می‌کند که خانواده‌هایشان دشمن‌اند. رومئو و ژولیت در چند روز عاشق و ازدواج می‌کنند اما نامه نرسیده و سوءتفاهم، هر دو را به مرگ می‌کشاند. «رومئو و ژولیت» نماد عشق ناکام و جوانی و سرنوشت است و پرخواننده‌ترین نمایشنامه عاشقانه جهان به شمار می‌رود.',
    'پیتر پن': 'جیمز متیو بری داستان پیتر پن را روایت می‌کند؛ پسربچه‌ای که هرگز بزرگ نمی‌شود و دوست دارد در ناکجا آباد با کودکان گمشده زندگی کند. وندی و برادرانش با پرواز او به دنیای خیال کشیده می‌شوند؛ کاپیتان هوک و تمساح و پری دریایی در انتظارند. «پیتر پن» کلاسیک جاودانه کودکی و شور پرواز و فرار از بزرگسالی است.',
    'بابا لنگ‌دراز': 'جین وبستر در «بابا لنگ‌دراز» نامه‌های جودی ابوت، دختر پرورشگاهی شوخ و پرشور، به سرپرست ناشناس و نیکوکارش را روایت می‌کند. او سایه بلند مرد را «بابا لنگ‌دراز» می‌نامد و از او برای دانشگاه کمک می‌گیرد. نامه‌ها پرانرژی و طنز و احساس‌اند و کتاب از محبوب‌ترین رمان‌های نوجوانان جهان است که چندین بار فیلم شده است.',
    'قصه‌های برادران گریم': 'برادران گریم مجموعه‌ای از افسانه‌های کهن اروپایی را گرد آوردند؛ سفیدبرفی و سیندرلا و هانزل و گرتل و راپونزل. این قصه‌ها سال‌ها دهان‌به‌دهان گشت و آن‌ها آن‌ها را نوشتند تا برای همیشه بمانند. «قصه‌های گریم» بنیان قصه‌های پریان مدرن است و تأثیرش بر ادبیات کودک و فرهنگ عامه جهان بی‌نظیر و ماندگار است.',
    'هایدی': 'یوهانا اشپیِری داستان هایدی را روایت می‌کند؛ دخترک شاد و مهربانی که نزد پدربزرگ پیرش در کوه‌های آلپ سوئیس زندگی می‌کند و با طبیعت و بزها خو گرفته است. او به شهر می‌رود تا دوست ناتوانش کلارا را شاد کند. «هایدی» از پرخواننده‌ترین رمان‌های کودک اروپاست و نماد پاکی و زندگی ساده کوهستانی و عشق پدربزرگ‌هاست.',
    'آنِ شرلی در گرین گیبلز': 'لوئیسی مِی مونتگمری داستان آن شرلی را روایت می‌کند؛ دختر یتیم پرحرف و خیال‌پردازی که اشتباهی به خانه ماریلا و متیو کاتبرت در جزیره پرنس ادوارد می‌رسد. او با شیطنت‌ها و کتاب‌خوانی و خیال‌بافی‌اش خانه را روشن می‌کند. «آن شرلی» از محبوب‌ترین رمان‌های نوجوانان جهان است و سری‌های تلویزیونی و سینمایی فراوانی از آن ساخته شده است.',
    'باغ رازآلود': 'فرانسیس هاجسون برنت در «باغ رازآلود» ماری لنوکس لجباز را روایت می‌کند که پس از مرگ والدینش به عمارت دورافتاده عمویش در انگلستان می‌رود. او کلید باغ رازآلود و پسرعموی ناتوانش کالین را می‌یابد و هر دو با طبیعت درمان می‌شوند. کتاب کلاسیک ادبیات کودک است و پیامش قدرت شفا و امید و دوستی است.',
    'پولیانا': 'النور پورتر در «پولیانا» دختری یتیم و شاد را روایت می‌کند که با «بازی خوشحالی» زندگی همه اهالی شهر را دگرگون می‌کند؛ در هر بدبختی، نکته‌ای برای شادمانی می‌یابد. او نزد عمه پولین سختگیر می‌رود و شهر کوچک را با محبتش گرم می‌کند. «پولیانا» از محبوب‌ترین رمان‌های کودک قرن بیستم و الهام‌بخش مفهوم دید مثبت به زندگی است.',
    'پرنسس کوچک': 'فرانسیس هاجسون برنت در «پرنسس کوچک» سارا کرو را روایت می‌کند؛ دختر ثروتمند مدرسه شبانه‌روزی که پس از مرگ پدرش، به خدمتکار تبدیل می‌شود اما کرامت و مهربانی‌اش را حفظ می‌کند. او در سختی‌ها مانند شاهزاده می‌ماند و با تخیل و بخشش، دیگران را نجات می‌دهد. کتاب آموزنده و دلنشین و از کلاسیک‌های محبوب ادبیات کودک است.',
    'تس دوربروییل‌ها': 'توماس هاردی در «تس دوربروییل‌ها» دختری روستایی و پاک را روایت می‌کند که قربانی جامعه و سرنوشت می‌شود و زیر فشار اخلاق دوگانه، انتخاب‌هایش او را به تراژدی می‌کشاند. رمان نقدی تند بر ریاکاری اجتماعی و ظلم به زنان در انگلستان ویکتوریایی است. «تس» از بزرگ‌ترین رمان‌های انگلیسی و شاهکار هاردی و یکی از غم‌انگیزترین داستان‌های عاشقانه جهان است.',
    'میدل‌مارچ': 'جرج الیوت در «میدل‌مارچ» زندگی شهر کوچکی در انگلستان قرن نوزدهم را با شخصیت‌های بسیار روایت می‌کند؛ دوروتئا و دکتر لیدگیت و کشیش کازوبن در شبکه‌ای از جاه‌طلبی و عشق و اصلاح اجتماعی. رمان زندگی عادی مردم را با دقت روان‌شناختی شگفت‌انگیز می‌کاود. ویرجینیا وولف آن را از معدود رمان‌های بزرگسالان انگلیسی خوانده و هنوز شاهکار رمان واقع‌گرایانه است.',
    'این بازاریابی است': 'ست گادین در «این بازاریابی است» می‌گوید بازاریابی تقلب و تبلیغ انبوه نیست؛ کارش تغییر دادن فرهنگ و ساختن اعتماد است. نویسنده نشان می‌دهد چطور با شناخت مخاطب درست، کاری معنادار عرضه کنیم که دیگران دوستش داشته باشند. کتاب راهنمای تازه بازاریابی در جهان امروز است و برای هر سازنده محصول و صاحب کسب‌وکاری خواندن آن ضروری دانسته می‌شود.',
    'همه بازاریابیم': 'ست گادین در «همه بازاریابیم» استدلال می‌کند انسان‌ها داستان‌های باورپذیر می‌خرند، نه محصول خام؛ بازاریابی یعنی ساختن روایتی صادق که با باور مخاطب هماهنگ باشد. او قدرت قصه‌گویی در فروش و تبلیغ را بررسی می‌کند. کتاب از تأثیرگذارترین آثار بازاریابی مدرن است و نشان می‌دهد چرا برندهای بزرگ داستان می‌فروشند، نه کالا.',
    'پول: بر بازی مسلط شوید': 'تونی رابینز در «پول: بر بازی مسلط شوید» از بزرگان سرمایه‌گذاری جهان می‌آموزد چطور به آزادی مالی برسیم؛ هفت گام ساده برای ساختن آینده مالی امن. او مالیات و کارمزدهای پنهان و هزینه‌های دوران بازنشستگی را افشا می‌کند. کتاب از پرفروش‌ترین راهنماهای مالی شخصی است و برای تازه‌کارها نقشه راه روشنی از سرمایه‌گذاری می‌دهد.',
    'سرمایه': 'کارل مارکس در «سرمایه» نقد اقتصاد سیاسی سرمایه‌داری را عرضه می‌کند؛ ارزش اضافی و استثمار نیروی کار و انباشت سرمایه و بحران‌های دوره‌ای. مارکس نشان می‌دهد سود از کجا می‌آید و چرا سرمایه‌داری ناگزیر به بحران می‌رسد. کتاب پراثرترین اثر اقتصادی قرن نوزدهم است و اندیشه سیاسی و اقتصادی جهان را برای همیشه تغییر داد.',
    'نظریه عمومی اشتغال': 'جان مینارد کینز در «نظریه عمومی اشتغال، بهره و پول» انقلاب کینزی را آغاز کرد؛ دولت در رکود باید خرج کند تا تقاضا و اشتغال زنده شود. او نظریه کلاسیک‌ها را نقد کرد و مفهوم تمایل نهایی به مصرف را آورد. کتاب بنیاد اقتصاد کلان مدرن است و سیاست‌های دولت‌ها پس از جنگ جهانی آن را به کار گرفتند.',
    'سهام عادی، سودهای غیرعادی': 'فیلیپ فیشر در «سهام عادی، سودهای غیرعادی» روش سرمایه‌گذاری در شرکت‌های بزرگ را آموزش می‌دهد؛ به‌جای نمودار خواندن، خود شرکت و مدیرانش را بشناس. او پانزده نکته را برای شناسایی سهام رشد عرضه می‌کند. وارن بافت خود را شاگرد فیشر می‌داند و این کتاب از کلاسیک‌های سرمایه‌گذاری بلندمدت و تحلیل بنیادی است.',
    'نابهنجاری قابل پیش‌بینی': 'دن اریلی در «نابهنجاری قابل پیش‌بینی» آزمایش‌های رفتار اقتصادی را روایت می‌کند؛ انسان‌ها نه عقلایی‌اند و نه کاملاً بی‌منطق، بلکه خطاهایی الگودار دارند. از قیمت لنگر تا رایگانِ جذاب، او نیروهای پنهان تصمیم‌گیری را نشان می‌دهد. کتاب از پرفروش‌ترین آثار اقتصاد رفتاری است و به مدیران و سیاست‌گذاران کمک می‌کند انتخاب‌های واقعی انسان را بفهمند.',
    'استراتژی رقابتی': 'مایکل پورتر در «استراتژی رقابتی» تحلیل صنایع و رقبا را نظام‌مند می‌کند؛ پنج نیروی رقابتی و سه راهبرد عمومی—تمایز و رهبری هزینه و تمرکز—چارچوب رقابت را می‌سازند. کتاب کتاب مرجع مدیریت استراتژیک است و دانشگاه‌های بازرگانی جهان هنوز آن را تدریس می‌کنند. برای هر مدیر و کارآفرینی که می‌خواهد در بازار جایگاه بسازد، خواندنی بنیادین است.',
    'همسایه میلیونر': 'توماس استنلی و ویلیام دانکو در «همسایه میلیونر» راز ثروتمندان واقعی آمریکا را افشا می‌کنند؛ آن‌ها اغلب در خانه‌های معمولی زندگی می‌کنند و پس‌انداز و خودانضباطی، نه نمایش ثروت، آن‌ها را میلیونر کرده است. کتاب مردم‌شناسی ثروت است و سبک زندگی پرزرق‌وبرق را به چالش می‌کشد. از پرفروش‌ترین کتاب‌های مالی شخصی جهان و راهنمای ساختن ثروت آرام است.',
    'معامله در منطقه': 'مارک داگلاس در «معامله در منطقه» روان‌شناسی معامله‌گر را درمان می‌کند؛ بیشتر ضررها از ذهن می‌آید نه از بازار. او نگرش حرفه‌ای و انضباط و پذیرش ریسک را آموزش می‌دهد تا معامله‌گر مانند کازینو، با احتمال کار کند. کتاب از کلاسیک‌های روان‌شناسی بازار است و برای معامله‌گران تازه‌کار و حرفه‌ای راهنمای ذهنی ماندگار است.',
    'جایگاه‌یابی': 'ال ریس و جک تروت در «جایگاه‌یابی» می‌گویند جنگ برای محصول نیست، برای ذهن مشتری است؛ برند باید در جایگاهی روشن در ذهن مخاطب بنشیند. آن‌ها نشان می‌دهند چطور با تمرکز بر یک ویژگی، رهبر دسته خود شویم. کتاب بنیان بازاریابی مدرن و تبلیغات اثربخش است و هنوز مدیران برند آن را مرجع جایگاه‌سازی می‌دانند.',
    'نقشه بازاریابی یک‌صفحه‌ای': 'آلن دیب در «نقشه بازاریابی یک‌صفحه‌ای» برنامه بازاریابی کامل کسب‌وکار کوچک را در یک صفحه خلاصه می‌کند؛ از جذب مخاطب تا تبدیل و نگهداری مشتری در نه گام روشن. روش او ساده و عملی است و برای کارآفرینان تازه‌کار طراحی شده. کتاب از محبوب‌ترین راهنماهای بازاریابی کسب‌وکارهای کوچک است و بیش از یک میلیون نسخه فروخته است.',
    'انسان و سمبول‌هایش': 'کارل گوستاو یونگ و همکارانش در «انسان و سمبول‌هایش» دنیای نمادها و رؤیاها را معرفی می‌کنند؛ ناخودآگاه جمعی و کهن‌الگوها در اسطوره‌ها و رؤیاها ظاهر می‌شوند. کتاب با تصاویر فراوان و زبان ساده، روان‌شناسی یونگ را برای عام آورد. از آغاز تاکنون مرجع محبوب فهم نماد و رؤیاست و یونگ آن را واپسین اثر خود برای عموم خواندگان دانست.',
    'تمدن و ناخرسندی‌های آن': 'زیگموند فروید در «تمدن و ناخرسندی‌های آن» می‌گوید تمدن آزادی غریزه را محدود می‌کند و ناگزیر نارضایتی می‌آورد. میان لذت فردی و نظم اجتماعی کشمکش دائمی است و انسان برای امنیت، بخشی از شادی را می‌پردازد. رساله کوچک فروید از اثرگذارترین نقدهای فرهنگی قرن بیستم است و در روان‌کاوی و فلسفه هنوز بحث‌برانگیز خوانده می‌شود.',
    'جامعه سالم': 'اریش فروم در «جامعه سالم» می‌پرسد آیا جامعه مدرن عقل سالم دارد؟ او بیماری‌های روانی اجتماعی—ازخودبیگانگی و مصرف‌گرایی و بی‌حسی—را نقد می‌کند و جامعه‌ای انسانی و کاربردی پیشنهاد می‌دهد. فروم راه سلامت را در عشق و کار خلاق و همبستگی می‌داند. کتاب کلاسیک روان‌شناسی اجتماعی و نقد فرهنگ سرمایه‌داری مصرفی است.',
    'انسان در جستجوی خود': 'رولو می در «انسان در جستجوی خود» از اضطراب و ناامنی عصر مدرن می‌گوید و راه معنا را در شجاعت و خلاقیت و پذیرش خود جست‌وجو می‌کند. او انسان را موجودی در جستجوی مرکز درونی می‌داند که در جهان بی‌ثبات، باید خود را بیابد. کتاب بنیادی روان‌شناسی انسان‌گرایانه است و هنوز برای یافتن معنا و آرامش درونی خوانده می‌شود.',
    'لوح سفید': 'استیون پینکر در «لوح سفید» نظریه انسان بدون طبیعت ذاتی را نقد می‌کند؛ ذهن لوح سفید خالی نیست و ژن‌ها و مغز در رفتار نقش دارند. او پژوهش‌های روان‌شناسی تکاملی را عرضه می‌کند و می‌گوید انکار طبیعت انسان، به علم و جامعه آسیب می‌زند. کتاب از بحث‌برانگیزترین آثار پینکر است و بحث‌های فراوانی درباره آزادی و اراده برانگیخت.',
    'ذهن چگونه کار می‌کند': 'استیون پینکر در «ذهن چگونه کار می‌کند» با استعاره رایانه، کار ذهن و ادراک و زبان را توضیح می‌دهد؛ مغز میلیون‌ها سال تکامل یافته تا جهان را بفهمد. او از بینایی تا موسیقی را با زبانی شیرین و علمی روایت می‌کند. کتاب از پرفروش‌ترین آثار روان‌شناسی شناختی است و خواننده را با شگفتی‌های مغز آشنا می‌سازد.',
    'خاطرات، رؤیاها، اندیشه‌ها': 'کارل گوستاو یونگ در واپسین سال‌های زندگی، خاطرات و رؤیاها و اندیشه‌هایش را بازگو می‌کند؛ کودکی و رویارویی با ناخودآگاه و ساختن نظریه روان‌شناسی تحلیلی. کتاب خودزندگی‌نامه‌ای استثنایی است که در آن یونگ از رؤیاهای کودکی تا برج سنگی بولینگن سخن می‌گوید. از محبوب‌ترین آثار یونگ برای خواننده عام و پنجره‌ای به جهان درونی اوست.',
    'آینده یک پندار': 'زیگموند فروید در «آینده یک پندار» دین را پنداری انسانی می‌داند که از ترس و آرزوی حمایت پدر آسمانی زاده شده است. او می‌پرسد آیا بشر می‌تواند بدون این توهم، با عقل و علم زندگی کند. رساله کوتاه فروید از بحث‌برانگیزترین نقدهای دین در قرن بیستم است و در فلسفه و روان‌کاوی هنوز خوانده و نقد می‌شود.',
    'داشتن یا بودن': 'اریش فروم در «داشتن یا بودن» دو شیوه زندگی را رو به هم می‌نهد؛ داشتن، انباشتن دارایی و هویت، و بودن، زیستن و تجربه کردن. او جامعه مصرفی را نقد می‌کند و می‌گوید شادی در بودن است نه در انباشتن. کتاب از کلاسیک‌های روان‌شناسی اجتماعی و انسانی است و هنوز برای رهایی از اسارت مصرف خوانده می‌شود.',
    'واقعیت‌درمانی': 'ویلیام گلاسر در «واقعیت‌درمانی» روشی تازه برای روان‌درمانی عرضه می‌کند؛ مراجع باید مسئولیت رفتار امروز خود را بپذیرد و نیازهایش را به شیوه مؤثر برآورده کند. گلاسر سرزنش گذشته را کنار می‌گذارد و بر انتخاب و کنترل درونی تأکید دارد. نظریه او پایه نظریه انتخاب است و در مشاوره و آموزش مدرسه‌ها به کار می‌رود.',
    'درمان مراجع‌محور': 'کارل راجرز در «درمان مراجع‌محور» بنیان درمان انسان‌گرایانه را نهاد؛ درمانگر با پذیرش بی‌قیدوشرط و همدلی و اصالت، فضایی امن می‌سازد تا مراجع خود را بیابد. راجرز معتقد بود انسان گرایش ذاتی به رشد دارد و فقط به رابطه صادقانه نیاز دارد. این کتاب کلاسیک روان‌درمانی است و هنوز مبنای آموزش مشاوران در سراسر جهان به شمار می‌رود.',
    'درماندگی آموخته‌شده': 'مارتین سلیگمن و همکارانش در «درماندگی آموخته‌شده» نشان می‌دهند وقتی تلاش‌ها بی‌نتیجه به نظر برسند، انسان و حیوان دست از کوشش می‌کشند و افسرده می‌شوند. نظریه سبک تبیین، راه رهایی از این چرخه و ساختن خوش‌بینی آموخته‌شده را عرضه می‌کند. کتاب از بنیادی‌ترین آثار روان‌شناسی مثبت‌گرا و درمان افسردگی است و هنوز مرجع پژوهش‌های انگیزشی خوانده می‌شود.',
    'خلاقیت': 'میهای چیک‌سنت‌میهای در «خلاقیت» پس از گفت‌وگو با صدها فرد خلاق—از دانشمند تا هنرمند—می‌پرسد خلاقیت چگونه پدید می‌آید. او تجربه جریان و نقش شخصیت پیچیده و محیط را بررسی می‌کند. کتاب از جامع‌ترین پژوهش‌ها درباره خلاقیت است و نشان می‌دهد نبوغ، حاصل هم‌زیستی اضداد در یک ذهن و فرهنگی پذیراست.',
    'عقلانیت': 'استیون پینکر در «عقلانیت» می‌پرسد چرا عقل سالم کمیاب است و چرا اهمیت دارد. او خطاهای شناختی و دام‌های تصمیم‌گیری را با زبان ساده و مثال‌های تاریخی نشان می‌دهد و راه درست فکر کردن را آموزش می‌دهد. کتاب در ادامه «روشن‌فکری این روزها» از مهم‌ترین آثار او درباره خرد و تصمیم بهتر در زندگی روزمره است.',
    'هوش‌های چندگانه': 'هاوارد گاردنر در «هوش‌های چندگانه» نظریه هوش‌های چندگانه را عرضه می‌کند؛ هوش فقط ریاضی و کلام نیست، موسیقی و بدن و طبیعت و روابط اجتماعی هم هوش‌اند. او با پژوهش‌های مغز و کودکان استثنایی، آموزش را به چالش می‌کشد. کتاب از اثرگذارترین آثار روان‌شناسی تربیتی است و مدارس سراسر جهان از آن الهام گرفته‌اند.',
    'چگونه شاد باشیم': 'سونیا لیوبومیرسکی در «چگونه شاد باشیم» بر پایه پژوهش‌های روان‌شناسی مثبت‌گرا نشان می‌دهد حدود چهل درصد شادی ما در دست خودمان است. او دوازده راه عملی—از قدردانی تا مهربانی و ورزش—برای شادمانی پایدار عرضه می‌کند. کتاب از پرفروش‌ترین راهنماهای شادی است و تمرین‌هایش پژوهشی و ساده و روزانه‌اند.',
    'روان‌شناسی اجتماعی': 'الیوت آرونسون و همکارانش در «روان‌شناسی اجتماعی» کتاب مرجع این رشته را عرضه می‌کنند؛ چطور حضور دیگران بر فکر و احساس و رفتار ما اثر می‌گذارد. از همنوایی و نفوذ اجتماعی تا نگرش و عشق و پرخاشگری، همه با پژوهش‌های کلاسیک و تازه بررسی می‌شوند. کتاب در دانشگاه‌های جهان تدریس می‌شود و آرونسون آن را خواندنی‌ترین متن این رشته می‌داند.',
    'اصول روان‌شناسی': 'ویلیام جیمز در «اصول روان‌شناسی» بنیاد روان‌شناسی مدرن را نهاد؛ جریان آگاهی و عادت و خود و هیجان با نثری زیبا و استدلالی ژرف بررسی می‌شوند. جیمز پدر روان‌شناسی آمریکا خوانده می‌شود و کتابش دو جلدی، هنوز پس از بیش از یک قرن مرجع است. نظریه هیجان جیمز و لانگه و مفهوم جریان ذهن از میراث ماندگار اوست.',
    'بیداری غول درون': 'تونی رابینز در «بیداری غول درون» کلاسیک خودیاری خود را عرضه می‌کند؛ چطور با تغییر باورها و عادت‌ها، کنترل احساسات و زندگی را به دست بگیریم. او نظام عصبی و زبان اثرگذار و ارزش‌های شخصی را ابزار ساختن سرنوشت می‌داند. کتاب از پرفروش‌ترین آثار توسعه فردی جهان است و میلیون‌ها خواننده با آن زندگی‌شان را تغییر داده‌اند.',
    'ادامه بده': 'آستین کلئون در «ادامه بده» می‌گوید خلاقیت در روزهای سخت چگونه زنده می‌ماند؛ کارهای کوچک روزانه بساز و کامل کن و ناتمامی را بپذیر. نویسنده با ایده‌های ساده و تصویری، هنرمند را به ادامه دادن در زمان‌های خوب و بد دعوت می‌کند. کتاب سوم از سه‌گانه محبوب اوست و برای همه کسانی که می‌خواهند دست از ساختن نکشند، خواندنی انگیزاننده است.',
    'استادی': 'رابرت گرین در «استادی» راه رسیدن به مهارت عمیق را در زندگی بزرگان بررسی می‌کند؛ استعداد خام کافی نیست و سال‌ها تمرین آگاهانه و مشاهده و ریسک لازم است. او از لئوناردو تا چارلز داروین، الگوی مشترک استادی را نشان می‌دهد. کتاب راهنمای عملی ساختن مهارت در هر حرفه‌ای است و از پرفروش‌ترین آثار رشد حرفه‌ای به شمار می‌رود.',
    'محرک': 'دنیل پینک در «محرک» نشان می‌دهد انگیزه واقعی از درون می‌آید؛ خودمختاری و تسلط و هدف، نه پاداش و تنبیه. او پژوهش‌های روان‌شناسی را عرضه می‌کند که چرا پاداش‌های بیرونی گاهی خلاقیت را می‌کشند. کتاب از پرفروش‌ترین آثار انگیزش در مدیریت و آموزش است و برای مدیران و معلمان راهنمای تازه‌ای به شمار می‌رود.',
    'وقتی': 'دنیل پینک در «وقتی» علم زمان‌بندی را بررسی می‌کند؛ چه کاری را چه وقت انجام دهیم تا بهتر نتیجه بگیریم. او ریتم‌های بدن و اثر آغاز و میانه و پایان را با مثال‌های روزانه نشان می‌دهد. کتاب از پرفروش‌ترین آثار بهره‌وری است و خواننده را با هنر انتخاب زمان درست در کار و زندگی آشنا می‌کند.',
    'ضدشکننده': 'نسیم نیکلاس طالب در «ضدشکننده» می‌گوید بعضی چیزها از آشفتگی سود می‌برند و قوی‌تر می‌شوند؛ بدن و طبیعت و ایده‌ها ضدشکننده‌اند. او شکنندگی نظام‌های مدرن را نقد می‌کند و راه ساختن زندگی ضدشکننده را عرضه می‌کند. کتاب ادامه سه‌گانه او و از بحث‌برانگیزترین آثار فلسفه ریسک و تصمیم‌گیری در جهان نامطمئن است.',
    'قوی سیاه': 'طالب در «قوی سیاه» از رویدادهای بسیار نادر و تحول‌آفرین می‌گوید که پیش‌بینی نمی‌شوند اما جهان را تغییر می‌دهند؛ از اینترنت تا بحران مالی. مغز ما این رویدادها را پس از وقوع، قابل توضیح می‌کند و فریب می‌خورد. کتاب از پرفروش‌ترین آثار تصمیم‌گیری زیر عدم قطعیت است و خواننده را وا می‌دارد به ناشناخته‌ها احترام بگذارد.',
    'پوستی در بازی': 'طالب در «پوستی در بازی» اصل تقارن را عرضه می‌کند؛ کسی که از تصمیمش سود و زیان می‌برد، حرفش ارزشمند است. او از کارشناسان بی‌مسئولیت و سیاست‌گذاران انتقاد می‌کند و می‌گوید خطرپذیر بودن، بنیاد اخلاق و عدالت است. کتاب تازه‌ترین جلد مجموعه او و دفاعی پرشور از مسئولیت‌پذیری در جهان مدرن است.',
    'جاناتان مرغ دریایی': 'ریچارد باک در «جاناتان مرغ دریایی» داستان مرغی دریایی را روایت می‌کند که می‌خواهد فراتر از پرواز روزمره، هنر پرواز را بیاموزد. او با تمرین و عشق به یادگیری، به استاد و راهنما بدل می‌شود و دیگران را هم به سوی کمال پرواز می‌برد. رمان کوتاه باک از محبوب‌ترین داستان‌های تمثیلی خودشکوفایی است و فیلم و موسیقی معروفی هم دارد.',
    'هرجا بروی همان‌جایی': 'جان کابات-زین در «هرجا بروی همان‌جایی» ذهن‌آگاهی را به زندگی روزمره می‌آورد؛ مراقبه لازم نیست به اتاق ساکت محدود شود. او تمرین‌های ساده حضور و تنفس و توجه را برای آشفتگی‌های زندگی مدرن عرضه می‌کند. کتاب از کلاسیک‌های ذهن‌آگاهی است و میلیون‌ها خواننده با آن آرامش لحظه حاضر را آموخته‌اند.',
    'صلح در هر قدم': 'تیک نات هان، راهب بودایی ویتنامی، در «صلح در هر قدم» می‌آموزد هر قدم می‌تواند مراقبه باشد و صلح همین‌جا و اکنون یافتنی است. او تمرین‌های ساده راه رفتن آگاهانه و تنفس و لبخند را برای زندگی شلوغ امروز پیشنهاد می‌کند. کتاب از محبوب‌ترین راهنماهای ذهن‌آگاهی است و با مقدمه دالایی لاما منتشر شد.',
    'قلب آموزه‌های بودا': 'تیک نات هان در «قلب آموزه‌های بودا» آموزه‌های اصلی بودیسم را به زبانی ساده و شاعرانه برای خواننده امروز عرضه می‌کند؛ رنج و راه پایان آن و بینش ژرف و شفقت. او چهار حقیقت شریف و هشت راه را چنان زنده توضیح می‌دهد که خواننده غربی هم با آن‌ها زندگی کند. کتاب مرجع محبوب آشنایی با بودیسم است.',
    'گفتگو با خدا': 'نیل دونالد والش در «گفتگو با خدا» گفت‌وگویی خیالی با خدا را روایت می‌کند؛ پرسش‌های زندگی و عشق و رنج و معنای هستی، پاسخ‌هایی تازه و مهربانانه می‌یابند. کتاب اول از سه‌گانه‌ای است که در دهه نود جهانی شد و میلیون‌ها نسخه فروش رفت. پیام مرکزی‌اش این است که خدا عشق است و انسان، آفریننده تجربه خود.',
    'سفر به شرق': 'هرمان هسه در «سفر به شرق» راوی را در کاروانی معنوی به سوی شرق همراه می‌کند؛ جایی که زمان و مکان درهم می‌ریزد و لئو، خدمتکار گروه، راز سفر است. داستان کوتاه و رمزآمیز هسه، جست‌وجوی درونی و رهایی از خود را در قالب سفری خیال‌انگیز روایت می‌کند. از آثار ظریف و محبوب هسه برای دوستداران معنویت و ادبیات تمثیلی است.',
    'نارسیس و گولدموند': 'هرمان هسه در «نارسیس و گولدموند» دو دوست راهب و هنرمند را روایت می‌کند؛ نارسیسِ عقل‌گرا در صومعه می‌ماند و گولدموندِ هنرمند به جهان و تجربه و عشق می‌رود. دوستی آن‌ها و کشمکش روح و ماده، قلب رمان است. کتاب از محبوب‌ترین رمان‌های هسه و تصویری عمیق از دو راه زندگی و معنای انسانی است.',
    'شجاعت': 'اوشو در «شجاعت» می‌گوید زندگی شجاعانه، یعنی زیستن پرخطر و پذیرفتن ناشناخته به‌جای امنیت کاذب ترس. او ترس را بزرگ‌ترین زندان انسان می‌داند و شجاعت را لذت زندگی آزاد معرفی می‌کند. کتاب از مجموعه سخنرانی‌های اوست و برای رهایی از ترس و زندگی اصیل، خواندنی پرشور و چالش‌برانگیز است.',
    'آینده ذهن': 'میکیو کاکو پیشرفت‌های علم مغز را بررسی می‌کند؛ از تصویربرداری مغز و رابط مغز و رایانه تا خواندن افکار و تقویت حافظه. او نشان می‌دهد علم روزی شاید خاطرات را بازیابد و ذهن را از محدودیت‌های بدن رها سازد. کتاب سفری هیجان‌انگیز به آینده آگاهی انسان است.',
    'جهان‌های موازی': 'میکیو کاکو در «جهان‌های موازی» سفری به نظریه جهان‌های چندگانه می‌برد؛ جایی که کیهان‌های بی‌نهایت کنار هم وجود دارند. او از مکانیک کوانتوم و نظریه ریسمان می‌گوید و توضیح می‌دهد سفر میان جهان‌ها روزی شاید ممکن شود. کتاب برای دوستداران رازهای بنیادین جهان خواندنی شگفت است.',
    'عصر ماشین‌های معنوی': 'ری کرزویل پیش‌بینی می‌کند ماشین‌ها به‌زودی از هوش انسان پیشی می‌گیرند و مرز میان انسان و ماشین کمرنگ می‌شود. او از رشد نمایی فناوری می‌گوید و آینده‌ای را ترسیم می‌کند که در آن حتی مرگ‌پذیری بشر به چالش کشیده خواهد شد. از کتاب‌های کلاسیک آینده‌پژوهی فناوری است.',
    'هوش مصنوعی: رویکردی نوین': 'کتاب مرجع راسل و نورویگ جامع‌ترین متن دانشگاهی هوش مصنوعی است؛ از جست‌وجو و یادگیری ماشین تا پردازش زبان و رباتیک. این کتاب با مثال‌های واقعی نشان می‌دهد ماشین‌ها چگونه فکر و تصمیم می‌گیرند و چگونه می‌توان برای آن‌ها عامل‌های هوشمند ساخت که هدف‌ها را دنبال کنند.',
    'زندگی دیجیتال': 'نیکلاس نگروپونته از انتقال جهان از اتم‌ها به بیت‌ها می‌گوید؛ یعنی از چیزهای فیزیکی به داده‌های دیجیتال. او پیش‌بینی می‌کند رسانه‌ها شخصی و تعاملی می‌شوند و کتاب و روزنامه به صفحه‌های دیجیتال تبدیل خواهند شد. این کتاب از پیش‌گویانه‌ترین آثار آغاز عصر اینترنت است.',
    'ساعت‌ساز کور': 'ریچارد داوکینز توضیح می‌دهد طبیعت بدون ناظر آگاه، پیچیده‌ترین سازوکارها را پدید آورده است. او با استعاره ساعت‌ساز کور نشان می‌دهد انتخاب طبیعی چگونه از فرایندهای ساده و تدریجی، نظم شگفت‌انگیز جانداران را می‌سازد. کتاب از مهم‌ترین دفاع‌های علمی از نظریه تکامل به زبان ساده و ادبی است.',
    'جهان ظریف': 'برایان گرین نظریه ریسمان را به زبان ساده شرح می‌دهد؛ جایی که ذرات بنیادی در واقع ریسه‌های کوچکی هستند که ارتعاش می‌کنند. او نشان می‌دهد چگونه این ایده می‌تواند همه نیروهای طبیعت را در یک نظریه واحد گرد آورد. کتاب دنباله‌ای جذاب بر جهان ظریف و ظریف‌تر است.',
    'پنهان‌ترین واقعیت': 'گرین در این کتاب به اعماق نظریه ریسمان و جهان‌های موازی می‌رود و می‌پرسد واقعیت در بنیادی‌ترین سطح چیست. او با آزمایش‌های ذهنی و مثال‌های روزمره مرز میان حقیقت و فرضیه را روشن می‌کند. کتاب هر خواننده کنجکاوی را به سفری در ژرف‌ترین لایه‌های کیهان می‌برد.',
    'تا پایان زمان': 'گرین از آغاز کیهان تا پایان آن را روایت می‌کند و می‌پرسد موجودات آگاه چگونه می‌توانند در جهانی رو به سردشدن معنا بیابند. او از قوانین گرمادینامیک تا سرنوشت نهایی ماده و ذهن را بررسی می‌کند. کتاب پایانی باشکوه بر سه‌گانه جهان و زمان و ریسمان‌های کیهانی است.',
    'بافت کیهان': 'گرین در این کتاب فضا، زمان و بافت واقعیت را کاوش می‌کند و توضیح می‌دهد جهان چگونه از انفجار بزرگ پدیدار شد. او نشان می‌دهد نظریه ریسمان چگونه می‌تواند پرده از رازهای پنهان کیهان بردارد. کتاب برای هر خواننده‌ای که به معنای جهان می‌اندیشد، سفری روشن و پرشور است.',
    'نقطه آبی کمرنگ': 'کارل ساگان با الهام از عکس معروف زمین از فاصله دور، نگاهی فروتنانه و شاعرانه به جایگاه انسان در کیهان می‌اندازد. او هشدار می‌دهد این نقطه کوچک، تنها خانه همه ماست و باید از آن مراقبت کنیم. کتاب از تأثیرگذارترین آثار علمی برای صلح و آینده بشر است.',
    'قبیله': 'ست گادین می‌گوید اینترنت به هر کسی اجازه می‌دهد گروهی از علاقه‌مندان بسازد و آن‌ها را رهبری کند. راز موفقیت در ساختن قبیله‌ای وفادار و دادن ایده‌هایی است که مردم حاضرند آن‌ها را گسترش دهند. کتاب دعوتی است به رهبری بدون عنوان و مقام رسمی.',
    'روش اسپین': 'نیل راکهام پس از مطالعه هزاران تماس فروش، متوجه شد فروشندگان موفق سؤال‌های متفاوتی می‌پرسند. روش اسپین با چهار نوع سؤال، مشتری را به کشف درد خودش و رسیدن به راه‌حل می‌رساند. این کتاب همچنان معتبرترین راهنمای فروش سازمانی در جهان است و به بیش از بیست زبان ترجمه شده است.',
    'حقیقت درباره ناصادقی': 'دن اریلی با آزمایش‌های جالب نشان می‌دهد بیشتر ما بیش از آنچه فکر می‌کنیم دروغ می‌گوییم، اما خودمان را آدم‌هایی صادق می‌پنداریم. او سازوکارهای روانی دروغ‌گویی و راه‌های کاهش آن را توضیح می‌دهد. کتاب در ادامه پژوهش‌های رفتار اقتصادی او نوشته شده و پر از یافته‌های غافلگیرکننده است.',
    'فروش چالشی': 'متیو دیکسون و برنت آدامسون نشان می‌دهند بهترین فروشندگان نه خوش‌رفتارترین‌ها، بلکه چالش‌گران هستند؛ یعنی به مشتری آموزش می‌دهند، او را به چالش می‌کشند و کنترل گفت‌وگو را در دست می‌گیرند. کتاب بر پایه پژوهش روی هزاران فروشنده نوشته شده و نقشه راه فروش مدرن است.',
    'مزیت رقابتی': 'مایکل پورتر کتاب کلاسیک استراتژی را ارائه می‌دهد و نشان می‌دهد شرکت‌ها چگونه با هزینه کمتر یا تمایز بیشتر از رقبا پیشی می‌گیرند. زنجیره ارزش و پنج نیروی رقابتی از مهم‌ترین ابزارهای این کتاب هستند. برای مدیران و دانشجویان مدیریت، این کتاب همچنان مرجعی بنیادین است.',
    'اقتصاد': 'گریگوری منکیو اصول علم اقتصاد را به زبانی ساده و جذاب آموزش می‌دهد؛ از عرضه و تقاضا تا پول، تورم و سیاست‌های کلان. این کتاب پرفروش‌ترین متن درسی اقتصاد جهان است و مثال‌های روزمره را به مفاهیم بزرگ پیوند می‌زند تا خواننده جهان پیرامونش را بهتر بفهمد.',
    'لکسوس و درخت زیتون': 'توماس فریدمن تقابل دو نیروی جهانی‌شدن و ریشه‌های فرهنگی را شرح می‌دهد؛ خودروی لکسوس نماد بازار جهانی و درخت زیتون نماد هویت و سنت است. او نشان می‌دهد کشورها و شرکت‌ها چگونه میان این دو نیرو تعادل برقرار می‌کنند. کتاب از آثار ماندگار درباره جهانی‌شدن است.',
    'مدرسه کسب‌وکار': 'رابرت کیوساکی در این کتاب از فرصت‌های کسب‌وکار شبکه‌ای می‌گوید و آن را مدرسه‌ای برای یادگیری فروش، رهبری و ساختن درآمد می‌داند. او توضیح می‌دهد چرا این مدل می‌تواند مهارت‌های کارآفرینی را ارزان‌تر و عملی‌تر از دانشگاه آموزش دهد. کتاب ادامه‌ای بر پرفروش‌ترین مجموعه پدر پولدار است.',
    'عشق هرگز کافی نیست': 'آرون بک، بنیان‌گذار درمان شناختی، نشان می‌دهد بیشتر اختلاف‌های زناشویی از برداشت‌های نادرست و افکار خودکار منفی ناشی می‌شوند. او با تمرین‌های شناختی به زوج‌ها یاد می‌دهد گفت‌وگو را اصلاح و تعارض را حل کنند. کتاب راهنمایی علمی و کاربردی برای روابط سالم‌تر است.',
    'اصل پیتر': 'کتاب توضیح می‌دهد چرا در سازمان‌ها افراد تا سطح ناتوانی خود ارتقا می‌یابند و سلسله‌مراتب چگونه شایستگی را قربانی می‌کند. با مثال‌های طنزآمیز نشان می‌دهد ارتقای نادرست بهره‌وری را می‌کاهد و راه‌حل‌هایی برای گزینش درست افراد پیشنهاد می‌کند.',
    'اصل پارکینسون': 'پارکینسون می‌گوید کار به اندازه زمانی که برایش در نظر گرفته شده طول می‌کشد و شمار کارکنان بی‌ربط به حجم کار واقعی رشد می‌کند. این کتاب با نگاهی طنزآمیز سازوکار بوروکراسی و اتلاف وقت در سازمان‌ها را افشا می‌کند.',
    'بازی درونی گلف': 'گالوی نشان می‌دهد مانع اصلی عملکرد خوب، گفت‌وگوی درونی و خودانتقادی است نه تکنیک بدنی. با تمرکز و آگاهی، ذهن آرام می‌شود و بدن خودش راه درست را پیدا می‌کند؛ اصلی که به همه ورزش‌ها و زندگی تعمیم دارد.',
    'مدل‌های ذهنی': 'پریش مجموعه‌ای از مدل‌های ذهنی از علوم مختلف را گرد می‌آورد تا خواننده با آن‌ها موقعیت‌های پیچیده را بهتر بفهمد. ترکیب این مدل‌ها تصمیم‌گیری روشن‌تر و تفکر عمیق‌تر می‌آورد.',
    'قدرت': 'راندا برن در ادامه کتاب راز، قدرت عشق و احساسات خوب را کلید جذب خواسته‌ها می‌داند. او می‌گوید با قدردانی و احساس فراوانی، زندگی در همه جنبه‌ها متحول می‌شود.',
    'قهرمان': 'برن قهرمان درون هر انسان را بیدار می‌کند و نشان می‌دهد چگونه با غلبه بر ترس‌ها و محدودیت‌ها مسیر زندگی تغییر می‌کند. کتاب با تمرین‌های عملی خواننده را به ساختن زندگی قهرمانانه دعوت می‌کند.',
    'رهبری بر پایه اصول': 'کاوی رهبری اصولی را بر پایه اعتماد، صداقت و ارزش‌های مشترک بنا می‌کند. او نشان می‌دهد مدیر اصول‌گرا چگونه سازمانی سالم و بهره‌ور می‌سازد و تعادل میان اصول و نتایج را برقرار می‌کند.',
    'هفت عادت خانواده‌های مؤثر': 'کاوی هفت عادت را برای خانواده‌های موفق به کار می‌برد؛ از نگرش پیش‌گام تا همکاری و تمدید توانایی‌ها. کتاب راهی عملی برای ساختن خانواده‌ای آرام، صمیمی و رو به رشد ارائه می‌دهد.',
    'قدیس، موج‌سوار و مدیر عامل': 'شارما داستان جوانی را روایت می‌کند که از سه راهنمای عاقل درس زندگی می‌گیرد. کتاب بر هدف روشن، لذت از مسیر و میراث ماندگار تأکید دارد و خواننده را به بازنگری در موفقیت دعوت می‌کند.',
    'عالی تا ابد': 'کالینز و پوراس پس از بررسی شرکت‌های موفق و ماندگار، راز دوام آن‌ها را در ارزش‌های محوری و هدف فراتر از سود می‌دانند. کتاب نشان می‌دهد شرکت‌های بزرگ با اصول درست ساخته می‌شوند نه با یک مدیر نابغه.',
    'نوآوری و کارآفرینی': 'دراکر نوآوری را کارآفرینی نظام‌مند می‌داند نه جرقه اتفاقی. او منابع هفتگانه نوآوری و روش‌های کارآفرینی موفق را توضیح می‌دهد و بر تمرکز بر بازار و مشتری تأکید می‌کند.',
    'مدیریت': 'دراکر در این اثر بنیادین، مدیریت را فن و مسئولیت می‌داند و وظایف مدیر را در سازمان، مدیریت کارکنان و مدیریت کار تحلیل می‌کند. کتاب هنوز مرجع اصلی فهم مدیریت مدرن است.',
    'مدیریت آینده': 'دراکر روندهای آینده را در اقتصاد، جمعیت و فناوری بررسی می‌کند و مدیران را به آمادگی برای تغییرات بزرگ فرا می‌خواند. پیام او این است که آینده سازمان را با تصمیم‌های امروز باید ساخت.',
    'چالش مدیریت': 'این کتاب مهم‌ترین چالش‌های مدیر امروز را از پیدایش سازمان دانش‌بنیان تا تغییر نقش مدیر بررسی می‌کند. دراکر راهکارهایی عملی برای اداره سازمان در قرن بیست و یکم ارائه می‌دهد.',
    'مدیریت خود': 'دراکر می‌گوید در اقتصاد دانش‌بنیان، انسان باید مدیر خویشتن باشد و نقاط قوت خود را بشناسد. کتاب روش کشف استعداد، مدیریت زمان و ساختن مسیر شغلی بر پایه توانایی‌ها را آموزش می‌دهد.',
    'قدرت اراده': 'باومایستر و تیرنی قدرت اراده را منبعی محدود اما تمرین‌پذیر معرفی می‌کنند. کتاب نشان می‌دهد چگونه با مدیریت انرژی، عادت‌های خوب و تصمیم‌گیری کمتر، خودکنترلی تقویت می‌شود.',
    '۳۳ استراتژی جنگ': 'گرین ۳۳ استراتژی جنگی کلاسیک را برای موقعیت‌های رقابتی زندگی و کسب‌وکار بازگو می‌کند. هر استراتژی با نمونه تاریخی و تحلیل کاربردی همراه است تا خواننده در نبردهای روزمره پیروز شود.',
    'قوانین طبیعت انسان': 'گرین ۱۸ قانون از طبیعت انسان را بر اساس تاریخ و روان‌شناسی تشریح می‌کند. شناخت این قوانین کمک می‌کند رفتار دیگران را بهتر بفهمیم و تصمیم‌های عاقلانه‌تری بگیریم.',
    'قانون ده برابر': 'کاردون می‌گوید موفقیت بزرگ نیازمند هدف‌گذاری ده برابر و تلاش ده برابر است. کتاب خواننده را به ترک بهانه‌ها و اقدام گسترده برای رسیدن به دستاوردهای معمولی‌نشدنی فرا می‌خواند.',
    'پنجمین فرمان': 'سنگه از سازمان یادگیرنده می‌گوید که در آن پنج فرمان مهارتی شامل تفکر سیستمی، تسلط شخصی و مدل‌های ذهنی به کار گرفته می‌شود. کتاب هنر ساختن سازمانی می‌آموزد که پیوسته یاد می‌گیرد و رشد می‌کند.',
    'در جستجوی برتری': 'پیترز و واترمن پس از بررسی شرکت‌های موفق آمریکایی، هشت ویژگی برتری را استخراج کردند. تمرکز بر مشتری، کارکنان و عمل‌گرایی از پیام‌های اصلی کتاب برای مدیران است.',
    'برنده شدن': 'جک ولچ از تجربه اداره جنرال الکتریک، اصول رهبری پیروزمندانه را بیان می‌کند. کتاب درباره انتخاب افراد درست، صداقت، شجاعت و ساختن فرهنگی رقابتی راهنمایی صریح و کاربردی می‌دهد.',
    'آیاکوکا': 'لی آیاکوکا در خاطرات خود نجات کرایسلر و ساخت موستانگ را روایت می‌کند. کتاب زندگی مدیر جسوری است که با تصمیم‌های دشوار و کار تیمی یک صنعت را نجات داد.',
    'ساخته‌شده در آمریکا': 'سام والتون داستان تأسیس والمارت و فلسفه خدمت به مشتری با قیمت پایین را شرح می‌دهد. خاطرات او نشان می‌دهد چگونه احترام به کارکنان و صرفه‌جویی، امپراتوری خرده‌فروشی ساخت.',
    'ماجرای مک‌دونالد': 'ری کراک مسیر تبدیل مک‌دونالد به امپراتوری فست‌فود را از زبان خود روایت می‌کند. کتاب بر پشتکار، سلسله‌مراتب روشن و وسواس در کیفیت و سرعت خدمت تأکید دارد.',
    'زندگی و کار من': 'هنری فورد در این خودزندگینامه فلسفه تولید انبوه و خط تولید را توضیح می‌دهد. او نشان می‌دهد چگونه خودرو ارزان برای همه، صنعت و جامعه آمریکا را دگرگون کرد.',
    'طراحی برای دنیای واقعی': 'پاپانک طراحی را مسئولیتی اجتماعی می‌داند نه صرفاً زیبایی‌شناسی. کتاب بر طراحی برای نیازهای واقعی انسان، محیط زیست و محرومان تأکید می‌کند و طراحان را به پاسخگویی فرا می‌خواند.',
    'هنر خوب زیستن': 'دوبلی ۵۲ توصیه برای تفکر روشن و زندگی بهتر ارائه می‌دهد؛ از پرهیز از خطاهای شناختی تا هنر تصمیم‌گیری. کتاب راهنمای عملی ساختن ذهنی شفاف‌تر و زندگی رضایت‌بخش‌تر است.',
    'نیمه تاریک وجود': 'دبی فورد می‌گوید پذیرفتن سایه‌های پنهان شخصیت، راه رسیدن به تمامیت و قدرت درونی است. کتاب با تمرین‌هایی خواننده را به آشتی با بخش‌های انکارشده خود دعوت می‌کند.',
    'هدیه': 'اسپنسر جانسون در داستانی کوتاه از جوانی می‌گوید که هدیه‌ای به نام حال حاضر را کشف می‌کند. پیام کتاب این است که سعادت و موفقیت در همین لحظه، یعنی اکنون، یافت می‌شود.',
    'قله‌ها و دره‌ها': 'جانسون در داستانی آموزنده نشان می‌دهد روزهای خوب و بد هر دو بخشی از زندگی‌اند و نگرش ما کیفیت آن‌ها را می‌سازد. کتاب راه بهره‌برداری از سختی‌ها و لذت‌بردن از موفقیت‌ها را می‌آموزد.',
    'سخن گفتن سکوت': 'توله در این اثر کوتاه‌تر از نیروی حال، با جملات موجز به خواننده می‌آموزد در سکوت درونی آرام بگیرد. کتاب دعوتی است به رهاکردن ذهن پرهیاهو و زیستن در لحظه اکنون.',
    'پنجمین میثاق': 'دون میگوئل روئیز و پسرش پیمان پنجم تولتکی را می‌افزایند: با تردید گوش کن اما باور نکن. این میثاق راه خودشناسی عمیق‌تر و رهایی از قضاوت‌های ذهن است.',
    'هنر خوشحالی': 'دالایی لاما با روان‌پزشک هاوارد کاتلر درباره معنای شادی گفت‌وگو می‌کند. کتاب آموزش می‌دهد شادی را در درون خود بجويیم و با شفقت و بینش بر رنج‌های ذهن غلبه کنیم.',
    'رهایی از دانسته‌ها': 'کریشنامورتی می‌گوید ذهن باید از انباشته دانسته‌ها رها شود تا آزادی واقعی را تجربه کند. کتاب با پرسش‌گری عمیق خواننده را به مشاهده بی‌قضاوت زندگی دعوت می‌کند.',
    'وابی‌سابی': 'کورن زیبایی‌شناسی ژاپنی وابی‌سابی را معرفی می‌کند؛ پذیرش ناتمامی و نقص در همه چیز. کتاب راهی مینیمال برای دیدن زیبایی در سادگی و گذرایی زندگی است.',
    'شروع از جایی که هستی': 'پما چودرون زندگی شفقت‌آمیز را از همین نقطه‌ای که هستیم آغاز می‌کنیم می‌داند. آموزه‌های بودایی کتاب راه آرامش در آشوب‌های روزمره را نشان می‌دهند.',
    'دوستی با خدا': 'والش در ادامه گفت‌وگوهایش با خدا، رابطه‌ای صمیمی و دوستانه را ترسیم می‌کند. کتاب خواننده را به گفت‌وگویی باز و بی‌واسطه با الوهیت دعوت می‌کند.',
    'قدرت درون تو': 'لوئیز هی از قدرت شگفت‌انگیز افکار و باورهای درونی در ساختن زندگی می‌گوید. کتاب با جملات تأکیدی و تمرین‌های عملی، شفای ذهن و بدن را آموزش می‌دهد.',
    'قلمرو اشتباهات شما': 'دایر نشان می‌دهد بسیاری از رنج‌ها از باورهای اشتباه و عادت‌های فکری ناشی می‌شوند. کتاب گام‌به‌گام راه رهایی از تفکر منفی و گرفتن کنترل زندگی را ارائه می‌کند.',
    'بلوغ': 'اوشو بلوغ را مسئولیت بودن خویشتن می‌داند؛ پذیرش خود بدون سرزنش و تظاهر. کتاب دعوتی است به زندگی اصیل و پذیرفتن تنهایی و آزادی با هم.',
    'عشق، آزادی و تنهایی': 'اوشو رابطه را آیینه‌ای برای شناخت خود می‌داند نه زندان دو نفره. کتاب تعادل میان عشق، آزادی فردی و تنهایی سالم را در روابط انسانی بررسی می‌کند.',
    'سفر روح': 'نیوتن با هیپنوتیزم درمانی از خاطرات زندگی میان مرگ‌ها می‌گوید. کتاب روایت‌هایی از جهان روح و برنامه‌ریزی زندگی پیش از تولد را به خواننده عرضه می‌کند.',
    'سرنوشت روح': 'نیوتن در جلد دوم، مطالعات بیشتری از زندگی میان دو تولد ارائه می‌دهد. خواننده با ساختار جهان روح، راهنمایان و گروه‌های روحی آشنا می‌شود.',
    'زندگی پس از زندگی': 'مودی در این کتاب پیشگام، تجربه‌های نزدیک به مرگ را گردآوری و تحلیل می‌کند. نور، تونل و ملاقات با موجودات نوری از عناصر مشترک این تجربه‌هاست که امید تازه‌ای به زندگی می‌دهد.',
    'منطق‌الطیر': 'شاهکار عطار داستان سفر گروهی پرندگان به سوی سیمرغ است و هفت وادی سلوک را می‌پیماید. هر حکایت پرده‌ای از مسیر عرفانی انسان به سوی حقیقت را نشان می‌دهد.',
    'تذکرةالاولیا': 'عطار در این تذکره زندگی و سخنان عارفان بزرگ را با نثری دلنشین روایت می‌کند. کتاب گنجینه‌ای از احوال اولیا و آموزه‌های عرفانی فارسی است.',
    'اسرارنامه': 'منظومه عطار، اسرارنامه، با حکایت‌هایی تمثیلی باطن انسان و راه رهایی از خودپرستی را می‌کاود. غزلیات و ابیات آن از سروده‌های ماندگار عرفان فارسی‌اند.',
    'الهی‌نامه': 'عطار در الهی‌نامه گفت‌وگوی پادشاهی با شش پسرش را بهانه آموزه‌های عرفانی می‌کند. حکایت‌های فراوان کتاب، راه فهم رازهای هستی را نشان می‌دهند.',
    'هفت اورنگ': 'جامی هفت مثنوی خود را در یک مجموعه گرد آورد که از تحفةالاحرار تا یوسف و زلیخا را دربرمی‌گیرد. هفت اورنگ از شاهکارهای ادبیات منظوم فارسی و عرفانی است.',
    'گلشن راز': 'شاهکار منظوم شیخ محمود شبستری، پرسش و پاسخ‌های عمیق عرفانی را در قالب مثنوی بیان می‌کند. کتاب از مهم‌ترین متون عرفان نظری فارسی به شمار می‌رود.',
    'فتوحات مکیه': 'بزرگ‌ترین اثر ابن عربی در عرفان نظری، دریای ژرف معارف الهی و مراتب وجود است. فتوحات مکیه مرجع اصلی فهم وحدت وجود و سلوک عرفانی دانسته شده است.',
    'فصوص الحکم': 'ابن عربی در فصوص الحکم حکمت هر پیامبر را در فصی جداگانه می‌کاود. این اثر کوتاه اما ژرف از بنیادهای عرفان نظری اسلامی است.',
    'کیمیای سعادت': 'غزالی در کیمیای سعادت، خلاصه فارسی احیاءالعلوم‌الدین، راه سعادت انسان را در چهار رکن عبادت، عادت، شناخت و نجات بیان می‌کند. کتاب از محبوب‌ترین متون اخلاقی و عرفانی فارسی است.',
    'احیاء علوم‌الدین': 'غزالی در این اثر سترگ، دین را نیازمند احیای معارف و اخلاق می‌داند و آفات نفس را درمان می‌کند. احیاء علوم‌الدین از تأثیرگذارترین کتاب‌های تاریخ تفکر اسلامی است.',
    'تهافت الفلاسفه': 'غزالی در تهافت، بیست مسئله فلاسفه را نقد و ناتوانی عقل صرف در برابر ایمان را نشان می‌دهد. این کتاب یکی از مهم‌ترین جدال‌های فکری تاریخ اندیشه اسلامی است.',
    'اخلاق ناصری': 'خواجه نصیرالدین طوسی در اخلاق ناصری بنیادهای اخلاق و حکومت را بر پایه عقل و عدالت می‌نهد. کتاب از کلاسیک‌های اندیشه سیاسی و اخلاقی ایران‌زمین است.',
    'هوش اجتماعی': 'گلمن از علم تازه روابط انسانی می‌گوید و نقش همدلی و آگاهی اجتماعی را در زندگی بررسی می‌کند. کتاب نشان می‌دهد مغز ما برای پیوند با دیگران ساخته شده است.',
    'چهار کهن‌الگو': 'یونگ در این مقالات چهار کهن‌الگوی مادر، تولد دوباره، روح و خود را تحلیل می‌کند. این نوشته‌ها از منابع اصلی فهم نمادها و ناخودآگاه جمعی‌اند.',
    'روان‌شناسی دین': 'یونگ در جلد یازدهم مجموعه آثارش رابطه روان و دین را بررسی می‌کند. او نمادهای دینی را زبان ناخودآگاه و راهی به سوی تمامیت روان می‌داند.',
    'پاسخ به ایوب': 'یونگ در این رساله جسورانه، واکنش خدا به اعتراض ایوب را تحلیل روان‌شناختی می‌کند. کتاب تحول تصویر خدا و رشد آگاهی انسان را واکاوی می‌کند.',
    'سه مقاله در باب نظریه جنسی': 'فروید در این سه مقاله رشد جنسی انسان از کودکی تا بزرگسالی را تشریح می‌کند. اثر از بنیادهای نظریه روان‌کاوی درباره غریزه و رفتار جنسی است.',
    'موسی و یکتاپرستی': 'فروید در این اثر پایانی، سرگذشت موسی و پیدایش توحید را با نگاهی روان‌شناختی بازخوانی می‌کند. کتاب از بحث‌برانگیزترین آثار او در رابطه دین و تاریخ است.',
    'روان‌پاتولوژی زندگی روزمره': 'فروید خطاهای کوچک روزمره مانند فراموشی و لغزش زبان را معنادار می‌داند. کتاب نشان می‌دهد ناخودآگاه حتی در ساده‌ترین رفتارها حضور دارد.',
    'شناخت طبیعت انسان': 'آدلر شناخت طبیعت انسان را کلید فهم رفتار می‌داند و بر احساس حقارت و جبران آن تأکید می‌کند. کتاب سبک زندگی و هدف‌های ناآگاهانه انسان را آشکار می‌سازد.',
    'علم زندگی': 'آدلر در علم زندگی روش روان‌شناسی فردی را برای زندگی روزمره عرضه می‌کند. همکاری اجتماعی و جرئت زیستن از محورهای اصلی کتاب‌اند.',
    'انسان برای خود': 'فروم در جستجوی اخلاق انسانی، انسان را موجودی خودآگاه و تنها می‌داند که باید ارزش‌هایش را خود بیافریند. کتاب از مسئولیت اخلاقی انسان مدرن سخن می‌گوید.',
    'کودکی، جوانی و جامعه': 'اریکسون در این کتاب کلاسیک رشد انسان را در هشت مرحله روانی‌اجتماعی توضیح می‌دهد. بحران هویت نوجوانی از مفاهیم ماندگار اثر است.',
    'هویت، جوانی و بحران': 'اریکسون مفهوم هویت را گسترش می‌دهد و بحران جوانی را مرحله‌ای سرنوشت‌ساز می‌داند. کتاب به منابع رشد سالم شخصیت در برابر سردرگمی نقش‌ها می‌پردازد.',
    'رفتارگرایی': 'واتسون بنیان‌گذار رفتارگرایی، روان‌شناسی را علم رفتار قابل مشاهده می‌داند. کتاب محیط را سازنده شخصیت می‌خواند و بر شرطی‌شدن تأکید می‌کند.',
    'ورای آزادی و کرامت': 'اسکینر در این اثر رفتار انسان را محصول محیط و تاریخ تقویت می‌داند و آزادی و کرامت انسانی را به چالش می‌کشد. کتاب از پرنفوذترین نوشته‌های رفتارگرایی است.',
    'والدن دو': 'اسکینر در رمانی، جامعه‌ای آرمانی بر پایه تقویت مثبت و طراحی محیط را ترسیم می‌کند. والدن دو تصویر او از زندگی اجتماعی سامان‌یافته بر پایه علم رفتار است.',
    'یادگیری اجتماعی': 'بندورا یادگیری از طریق مشاهده و الگوبرداری را تشریح می‌کند. نظریه او نشان می‌دهد انسان‌ها بدون تجربه مستقیم و با دیدن رفتار دیگران می‌آموزند.',
    'خودکارآمدی': 'بندورا باور انسان به توانایی خود را عامل کلیدی رفتار می‌داند. کتاب توضیح می‌دهد خودکارآمدی بالا چگونه بر انتخاب‌ها، تلاش و سلامت روان اثر می‌گذارد.',
    'انگیزش و شخصیت': 'مزلو سلسله‌مراتب نیازهای انسان از نیازهای جسمانی تا خودشکوفایی را تشریح می‌کند. کتاب از منابع اصلی روان‌شناسی انسان‌گراست.',
    'به سوی روان‌شناسی بودن': 'مزلو در این کتاب از روان‌شناسی بودن و تجربه‌های اوج سخن می‌گوید. او مسیر رشد انسان سالم و خودشکوفا را بررسی می‌کند.',
    'عشق و اراده': 'رولو می عشق را نیازمند اراده و مسئولیت می‌داند نه صرفاً احساس گذرا. کتاب تحلیل عمیقی از عشق، اضطراب و معنای زندگی ارائه می‌دهد.',
    'شجاعت خلاقیت': 'رولو می خلاقیت را رویارویی شجاعانه با اضطراب و ابهام می‌داند. کتاب خواننده را به زیستن خلاقانه در همه عرصه‌های زندگی فرا می‌خواند.',
    'روان‌درمانی اگزیستانسیال': 'یالوم چهار دغدغه بنیادین انسان یعنی مرگ، آزادی، تنهایی و بی‌معنایی را در درمان بررسی می‌کند. کتاب از جامع‌ترین منابع روان‌درمانی وجودی است.',
    'انسان شدن': 'راجرز تجربه درمان و رشد انسان را روایت می‌کند و بر همدلی و پذیرش بی‌قیدوشرط تأکید دارد. کتاب بنیاد درمان مراجع‌محور را معرفی می‌کند.',
    'گشتالت‌درمانی': 'پرلز و همکارانش درمان گشتالت را بر پایه آگاهی از لحظه اکنون بنا می‌کنند. کتاب روش‌هایی برای یکپارچگی شخصیت و تماس اصیل با تجربه ارائه می‌دهد.',
    'سیاست خانواده': 'لائینگ الگوهای بیمارگونه خانواده را نقد می‌کند و برچسب جنون را به چالش می‌کشد. کتاب از آثار مهم ضدروان‌پزشکی و نقد نهاد خانواده است.',
    'هیجان‌های آشکار': 'اکمن چهره و هیجان‌های بنیادین انسان را بررسی می‌کند. کتاب راه شناخت حالت‌های درونی از روی نشانه‌های چهره را آموزش می‌دهد.',
    'دروغ‌هایی که می‌گوییم': 'اکمن در این کتاب نشانه‌های فریب و دروغ‌گویی را تشریح می‌کند. او با پژوهش‌های علمی روش تشخیص راست و ناراست از رفتار را عرضه می‌کند.',
    'فراطبیعی شدن': 'دیسپنزا با تکیه بر علوم اعصاب و کوانتوم، چگونگی تغییر ذهن و بدن را بررسی می‌کند. کتاب به تمرین‌های مدیتیشن برای دگرگونی زندگی می‌پردازد.',
    'روان‌شناسی رنگ‌ها': 'اوا هلر تأثیر رنگ‌ها بر احساس و رفتار انسان را با پژوهش‌های گسترده بررسی می‌کند. کتاب نشان می‌دهد رنگ‌ها چگونه بر ذهن و تصمیم‌های ما اثر می‌گذارند.',
    'درمان شناختی رفتاری': 'جودیت بک راهنمای عملی درمان شناختی را به زبان ساده و کاربردی عرضه می‌کند. کتاب از پرکاربردترین منابع آموزش مهارت‌های درمان شناختی رفتاری است.',
    'وقتی اضطراب حمله می‌کند': 'برنز در این کتاب درمان شناختی اضطراب و حملات هراس را آموزش می‌دهد. روش او بدون دارو به غلبه بر اضطراب و بازگشت آرامش کمک می‌کند.',
    'عقل، احساس و رفتار': 'الیس بنیان‌گذار درمان عقلانی هیجانی، باورهای نامعقول را عامل رنج روانی می‌داند. کتاب روش مبارزه با افکار خودویرانگر و ساختن نگرش سالم را می‌آموزد.',
    'درمان شناختی و اختلالات هیجانی': 'آرون بک بنیان‌گذار درمان شناختی، الگوهای فکری افسردگی و اضطراب را تشریح می‌کند. کتاب از متون بنیادین درمان‌های شناختی نوین است.',
    'انسان اجتماعی': 'آرونسون روان‌شناسی اجتماعی را با نگاهی جذاب و انسانی روایت می‌کند. کتاب نشان می‌دهد دیگران چگونه بر افکار و رفتار ما اثر می‌گذارند.',
    'روان‌شناسی عزت نفس': 'برندن عزت نفس را نیاز بنیادین انسان و پایه سلامت روان می‌داند. کتاب راه تقویت خودباوری و مسئولیت‌پذیری فردی را بررسی می‌کند.',
    'نقشه‌های معنا': 'پیترسون معماری باور را در اسطوره‌ها و روان انسان می‌کاود. کتاب نشان می‌دهد انسان چگونه برای زندگی خود معنا می‌سازد و نظام‌های معنایی پدید می‌آورد.',
    'مغز زنان': 'بریزندین تفاوت‌های مغز زن و مرد و اثر هورمون‌ها بر رفتار را بررسی می‌کند. کتاب با زبانی علمی و شیرین به پرسش‌های رایج درباره ذهن زنان پاسخ می‌دهد.',
    'مغز مردان': 'بریزندین در این جلد، مغز مردان و اثر تستوسترون بر رفتار و تصمیم‌ها را بررسی می‌کند. کتاب خوانش تازه‌ای از روان مردانه عرضه می‌کند.',
    'تنوع تجربه دینی': 'ویلیام جیمز سخنرانی‌های گیفورد را در تبیین تجربه دینی گرد آورد. کتاب کلاسیک بنیان‌گذار روان‌شناسی دین و مطالعه تجربه‌های عرفانی است.',
    'پدیدارشناسی ادراک': 'مرلوپونتی ادراک را از منظر بدن و تجربه زیسته تحلیل می‌کند. کتاب از منابع اصلی پدیدارشناسی معاصر و فلسفه ذهن است.',
    'روان‌شناسی هوش': 'پیاژه رشد هوش کودک را در مراحل متوالی بررسی می‌کند. نظریه مراحل رشد شناختی او بنیاد روان‌شناسی رشد نوین شد.',
    'بازی و واقعیت': 'وینیکات بازی کودک را سرچشمه خلاقیت و فرهنگ می‌داند. کتاب از آثار بنیادین روان‌کاوی کودک و نظریه فضای بالقوه است.',
    'روان‌شناسی تکاملی': 'باس علم تازه رفتار را بر پایه انتخاب طبیعی توضیح می‌دهد. کتاب نشان می‌دهد سازگاری‌های تکاملی چگونه روان و رفتار انسان را شکل داده‌اند.',
    'بال‌های شکسته': 'داستانی از جبران خلیل جبران درباره عشق، آزادی و ستم سنت‌های سخت در جامعه‌ای مردسالار که از رنج زنان و بهای سنگین سکوت آنان می‌گوید.',
    'سرگردان': 'مجموعه‌ای از تمثیل‌ها و حکایت‌های کوتاه جبران است؛ روایت روح سرگردانی که در آرزوی سرزمین دیدار، معنای عشق و رنج و جست‌وجوی درونی انسان را بازمی‌تاباند.',
    'باغ پیامبر': 'ادامه شاعرانه کتاب پیامبر که در آن پیامبر پس از یازده سال تبعید به زادگاهش بازمی‌گردد و از باغ زندگی، رهایی و بازگشت انسان به خویشتن سخن می‌گوید.',
    'باد، شن و ستاره': 'خاطرات سنت‌اگزوپری از پرواز بر فراز صحرا و بیابان است؛ روایتی از تنهایی خلبان، مرگ و معنای انسانیت در دل طبیعت بی‌کران.',
    'زمین انسان‌ها': 'خاطرات خلبانی سنت‌اگزوپری با حکایت‌هایی از رفاقت و شجاعت است؛ ستایش انسان‌هایی که در آسمان با خطر و تنهایی روبه‌رو می‌شوند و معنای همبستگی را می‌آموزند.',
    'پست جنوب': 'نخستین رمان سنت‌اگزوپری درباره خلبانی تنها است که نامه‌ها را بر فراز رمال آفریقا حمل می‌کند و در سکوت آسمان به معنای زندگی و تنهایی انسان می‌اندیشد.',
    'مامان و معنای زندگی': 'شش داستان روان‌درمانی از اروین یالوم است که در آن درمان‌گر و بیمار با ترس از مرگ و تنهایی روبه‌رو می‌شوند و مرز میان درمان و انسانیت به چالش کشیده می‌شود.',
    'تخت روان‌پزشکی': 'رمانی از یالوم درباره روان‌پزشک مشهوری است که با بیمار روان‌پریش و پرجاذبه‌ای درگیر می‌شود و مرزهای اخلاق حرفه‌ای یکی پس از دیگری فرو می‌ریزد.',
    'درمان شوپنهاور': 'رمانی از یالوم است که در کنار گروه‌درمانی، با خواندن نامه‌ها و خاطرات شوپنهاور زندگی اعضا را دگرگون می‌کند و رابطه درمان‌گر و بیمار را به پرسش می‌کشد.',
    'خیره به خورشید': 'کتابی از یالوم درباره رویارویی انسان با مرگ است؛ راه‌های رهایی از وحشت مرگ در روایت‌ها و تجربه‌های واقعی بیماران او بررسی می‌شود.',
    'مسئله اسپینوزا': 'رمانی با دو خط زمانی است که زندگی باروخ اسپینوزا و آلفرد روزنبرگ ایدئولوگ نازی را در برابر هم قرار می‌دهد و ریشه‌های فاشیسم و تعصب را واکاوی می‌کند.',
    'هنر درمان': 'مجموعه‌ای از گزین‌گویه‌ها و آموزه‌های اروین یالوم بر پایه چهار دهه تجربه روان‌درمانی است؛ نگاهی عمیق به رابطه انسان با انسان و هنر درمانگری.',
    'بار هستی': 'شاهکار میلان کوندرا درباره چهار شخصیت است که میان سبکی زندگی و سنگینی مسئولیت، عشق و سیاست در فضای پراگ سرگردان‌اند و معنای هستی را جست‌وجو می‌کنند.',
    'شوخی': 'نخستین رمان کوندرا است که سرنوشت لودویک را پس از یک شوخی سیاسی نوجوانی روایت می‌کند؛ انتقام و تاریخ، زندگی او را با گذشته‌اش گره می‌زند.',
    'زندگی جای دیگری است': 'رمانی از کوندرا درباره شاعر جوانی است که در چک کمونیستی میان شهرت، عشق و پوچی سرگردان می‌ماند و زندگی‌اش به سوی تراژدی میل می‌کند.',
    'جاودانگی': 'رمانی از کوندرا درباره عشق، شهرت و جاودانگی انسان است؛ در زمانه‌ای که تصویر آدم‌ها از واقعیت‌شان مهم‌تر شده و خاطره انسان از یادها محو می‌شود.',
    'هویت': 'داستانی از کوندرا است که در آن زنی برای شناخت بهتر همسرش نقش‌های گوناگون بازی می‌کند و مرز میان هویت شخصی و نگاه دیگری فرو می‌پاشد.',
    'کندی': 'رمانی کوتاه و طنزآمیز از کوندرا درباره وسوسه کندی در جهانی شتاب‌زده است؛ مردی که از سرعت می‌گریزد و با پیامدهای این گریز روبه‌رو می‌شود.',
    'بیگانه': 'رمان مشهور کامو درباره مورسو است؛ مردی بی‌تفاوت در برابر بی‌معنایی جهان که قتل بی‌معنایش او را به دادگاه و اعدام می‌کشاند.',
    'افسانه سیزیف': 'جستاری فلسفی از کامو درباره پوچی زندگی است؛ سیزیف نماد انسان مدرن است که با سنگ بی‌پایان سرنوشتش کنار می‌آید و معنا را در همین مبارزه می‌یابد.',
    'سقوط': 'رمانی از کامو در قالب اعترافات وکیلی است که گذشته‌اش را برای غریبه‌ای بازگو می‌کند و مرز میان گناه و بی‌گناهی در آن فرو می‌ریزد.',
    'انسان شورشی': 'جستاری از کامو درباره ماهیت شورش انسانی است؛ از متافیزیک و تاریخ تا نهیلیسم، حدود شورش بررسی می‌شود؛ نیرویی که انسان را از پوچی جدا می‌کند.',
    'مرگ خوش': 'رمانی از کامو درباره پاتریس مرسو است؛ مردی ثروتمند و در آستانه مرگ که در جست‌وجوی مرگ خوش و سعادت در برابر پوچی زندگی است.',
    'دنیای سوفی': 'رمانی فلسفی از یوستین گردر است که دختری نوجوان با دریافت نامه‌های مرموز، تاریخ فلسفه غرب را از سقراط تا سارتر تجربه می‌کند.',
    'راز فال ورق': 'رمانی از گردر است که پسری در سفر با پدرش برگ‌های ورق و معمای زندگی و سرآغاز جهان را رمزگشایی می‌کند؛ سفری میان فلسفه و خیال.',
    'ورونیکا تصمیم می‌گیرد بمیرد': 'رمانی از پائولو کوئیلو است که در آن ورونیکا پس از خودکشی ناموفق در تیمارستان، معنای تازه‌ای برای زندگی و عشق می‌یابد.',
    'یازده دقیقه': 'رمانی از کوئیلو درباره ماریا است؛ جست‌وجوی او برای عشق و خودشناسی از راه تجربه‌های جسمانی و روحانی در غربت و تنهایی.',
    'بریدا': 'رمانی از کوئیلو درباره دختری ایرلندی به نام بریدا است که در جست‌وجوی سرنوشت خود با جادوگران و آموزگارانی روبه‌رو می‌شود و راه عشق را می‌آموزد.',
    'زهیر': 'رمانی از کوئیلو است؛ استر پس از ناپدیدشدن ناگهانی همسرش درگیر وسواس زهیر می‌شود و در این جست‌وجو با گذشته و سایه‌های زندگی‌اش روبه‌رو می‌گردد.',
    'آلف': 'رمانی از کوئیلو است؛ سفر نویسنده به قلب خود برای صلح با ترس‌ها و عشق ازدست‌رفته‌اش و یافتن معنای زندگی از نو را روایت می‌کند.',
    'شیطان و دوشیزه پریم': 'رمانی از کوئیلو است که در آن دهکده‌ای کوچک با ورود غریبه‌ای ناشناس و وسوسه گنج، در آتش طمع و خشونت گرفتار می‌شود.',
    'کنار رودخانه پیدرا': 'رمانی از کوئیلو است که در آن پیلار در سفری کنار رودخانه پیدرا با عشق، ایمان و رازهای سرکوب‌شده گذشته‌اش روبه‌رو می‌شود.',
    'کوه پنجم': 'رمانی از کوئیلو درباره الیاس پیامبر است؛ پس از مرگ همسرش در کوهی بیابانی پناه می‌گیرد و میان فرشته و شیطان در کشاکش ایمان و سرنوشت می‌ماند.',
    'رستاخیز': 'رمانی از تولستوی است که در آن شاهزاده نخلیودوف پس از سال‌ها با خدمتکار اغوا‌شده‌اش ماسلووا روبه‌رو می‌شود و در جست‌وجوی رستگاری، عدالت و توبه است.',
    'مرگ ایوان ایلیچ': 'داستان مشهور تولستوی درباره قاضی‌ای است که در بستر مرگ، پوچی زندگی ظاهری و دروغینش را می‌شناسد و سرانجام به رهایی واقعی می‌رسد.',
    'سونات کرویتسر': 'داستانی از تولستوی است که در قطار و در قالب اعترافات مردی حسود روایت می‌شود؛ نقدی تند بر ازدواج، عشق و روابط مدرن در قالب حسادتی ویرانگر و قتل.',
    'حاجی مراد': 'رمان کوتاهی از تولستوی است که در آن رهبر چچنی حاجی مراد میان روس‌ها و امام شامل گرفتار می‌شود و تا لحظه مرگ بر آزادی‌اش پافشاری می‌کند.',
    'اعترافات': 'روایت خودزندگی‌نامه‌ای تولستوی از بحران معنوی و جست‌وجوی ایمان است؛ او در اوج شهرت و ثروت به پوچی زندگی پی برد و راه تازه‌ای را جست‌وجو کرد.',
    'ابله': 'رمانی از داستایوفسکی درباره شاهزاده میشکین نیک‌سرشت است که در جامعه‌ای خودخواه و ریاکار، معصومیت و ایمانش به آزمونی سخت کشیده می‌شود.',
    'شیاطین': 'رمانی از داستایوفسکی است که آشوب سیاسی در روسیه و گروهی توطئه‌گر را روایت می‌کند؛ ایدئولوژی تند و قتل، شهر را به هرج‌ومرج می‌کشد.',
    'یادداشت‌های زیرزمینی': 'تک‌گویی مرد زیرزمینی داستایوفسکی است؛ طغیانی علیه عقل‌گرایی افراطی و جامعه‌ای که آزادی انسان را قربانی نظم و رفاه می‌کند.',
    'خاطرات خانه مردگان': 'روایتی از تجربه زندان داستایوفسکی در سیبری است؛ زندگی زندانیان و رنج و کرامت پنهان انسان در اردوگاه کار اجباری را به تصویر می‌کشد.',
    'شب‌های روشن': 'داستان عاشقانه‌ای از داستایوفسکی در شب‌های سنت‌پترزبورگ است؛ جوانی خیال‌پرداز با دختری آشنا می‌شود و عشقی کوتاه و دردناک را تجربه می‌کند.',
    'قمارباز': 'رمانی از داستایوفسکی بر پایه وسواس قمار خودش است؛ آموزگار جوانی در کازینوهای اروپا میان عشق، بدهی و وسوسه قمار سرگردان است.',
    'بیچارگان': 'نخستین رمان داستایوفسکی است که در قالب نامه‌های کارمند فقیر و دختری جوان، فقر و کرامت انسانی در سنت‌پترزبورگ را روایت می‌کند.',
    'همزاد': 'رمانی از داستایوفسکی درباره کارمند دون‌پایه‌ای است که همزادش جای زندگی‌اش را می‌گیرد و او میان واقعیت و جنون سرگردان می‌ماند.',
    'توهین‌شدگان و تحقیرشدگان': 'رمانی از داستایوفسکی است که در آن دختری ربوده‌شده، پدرش و جوانی نویسنده در شبکه‌ای از عشق، انتقام و سیاه‌روزی گرفتار شده‌اند.',
    'باغ آلبالو': 'آخرین نمایشنامه چخوف است؛ فروپاشی خانواده اشرافی و فروش باغ آلبالوی خاطره‌انگیزش نماد پایان یک دوران و آغاز نظمی تازه می‌شود.',
    'سه خواهر': 'نمایشنامه چخوف درباره سه خواهر است که آرزوی بازگشت به مسکو را دارند، اما در شهر کوچک و ملال‌انگیز زندگی‌شان آرام‌آرام فرسوده می‌شود.',
    'مرغ دریایی': 'نمایشنامه چخوف است که در آن تریپلیف نویسنده جوان، نینا بازیگر و آرکادینا هنرپیشه گرفتار عشق و جاه‌طلبی‌اند و در ملکی تابستانی به تراژدی می‌رسند.',
    'دایی وانیا': 'نمایشنامه چخوف است که در آن وانیا و سونیا سال‌ها برای پروفسور خودخواهی کار می‌کنند و حسرت فرصت‌های ازدست‌رفته زندگی‌شان را می‌خورند.',
    'پیرمرد و دریا': 'مشهورترین اثر همینگوی درباره پیرماهیگیر سانتیاگو است؛ پس از هشتاد و چهار روز ناکامی با ماهی غول‌پیکری نبرد می‌کند و معنای اراده و کرامت را نشان می‌دهد.',
    'وداع با اسلحه': 'رمانی از همینگوی درباره سربازی آمریکایی و کاترین پرستار در جنگ جهانی اول است؛ عشق آنان در برابر پوچی و تباهی جنگ قرار می‌گیرد.',
    'داشتن و نداشتن': 'رمانی از همینگوی است که در آن هری مورگان ماهیگیر و قاچاقچی، میان داشتن و نداشتن و فقر و ثروت در فلوریدای فاسد گرفتار است.',
    'زنگ‌ها برای که به صدا درمی‌آیند': 'رمانی از همینگوی درباره رابرت جردن آمریکایی در جنگ داخلی اسپانیا است؛ در کنار گریلاها مأموریتی انتحاری پیش رو دارد و عشقی کوتاه را تجربه می‌کند.',
    'برف‌های کیلیمانجارو': 'داستان همینگوی درباره هری نویسنده‌ای در آفریقا است که در بستر مرگ، حسرت داستان‌های نانوشته و فرصت‌های سوخته زندگی‌اش را مرور می‌کند.',
    'خورشید همچنان طلوع می‌کند': 'نخستین رمان همینگوی درباره نسل گمشده پس از جنگ جهانی اول است؛ در پاریس و گاوبازی‌های اسپانیا، حسرت عشق و شادی در دل پوچی تجربه می‌شود.',
    'موش‌ها و آدم‌ها': 'داستان استاین‌بک درباره لنی و جرج است؛ دو کارگر مهاجر که رویای خانه و زمینی از آن خود را در سر می‌پرورانند، اما سرنوشتی تراژیک انتظارشان را می‌کشد.',
    'خوشه‌های خشم': 'شاهکار استاین‌بک است که در آن خانواده جود در دوران رکود بزرگ از اکلاهما مهاجرت می‌کند و در کالیفرنیا با فقر و ستم روبه‌رو می‌شود.',
    'شرق بهشت': 'رمانی از استاین‌بک است که داستان دو خانواده در دره سالیناس را با اسطوره قابیل و هابیل گره می‌زند و از اراده انسان برای گریز از سرنوشت می‌گوید.',
    'فرنی و زویی': 'داستانی از سالینجر است که در آن فرنی در آستانه فروپاشی معنوی است و زویی، برادرش، با گفت‌وگویی صمیمانه او را به زندگی بازمی‌گرداند.',
    'نه داستان': 'مجموعه داستان‌های کوتاه سالینجر، از جمله داستان معروف موزفیش و روایت‌های خانواده گلس است که نوجوانی، بیگانگی و جست‌وجوی معنا را ترسیم می‌کند.',
    '۱۹۸۴': 'رمان ویران‌شهری اورول است؛ وینستون اسمیت زیر سایه برادر بزرگ در جامعه‌ای تحت نظارت کامل، آزادی اندیشه و عشق را از دست می‌دهد.',
    'راه ویگان': 'گزارش مستند اورول از زندگی معدنچیان فقیر شمال انگلستان در دوران رکود بزرگ است؛ نگاهی بی‌پرده به بی‌عدالتی اجتماعی و رنج طبقه کارگر.',
    'درهای ادراک': 'روایت هاکسلی از تجربه‌ای عرفانی با ماده مخدر است که ادراک او از رنگ، نور و زیبایی جهان را دگرگون می‌کند و درهایی تازه به سوی آگاهی می‌گشاید.',
    'جزیره': 'رمان هاکسلی است که در آن جزیره‌ای آرمانی در اقیانوس آرام، جامعه‌ای آزاد و آگاه را در برابر دنیای مصرف‌زده و نظامی به تصویر می‌کشد.',
    'سرچشمه': 'رمانی از آین رند درباره هوارد روارک معمار جوانی است که با ایمان به فردیت خود در برابر جمع‌گرایی مقاومت می‌کند؛ ستایش خلاقیت و خودباوری.',
    'خشم و هیاهو': 'شاهکار فاکنر است که فروپاشی خانواده کامپسون در جنوب آمریکا را از دید راویان گوناگون و ذهن‌های درهم‌ریخته روایت می‌کند.',
    'روشنایی در ماه اوت': 'رمانی از فاکنر درباره جو کریسمس و لینا گروو در شهری کوچک در جنوب است؛ نژاد، دین و هویت انسان به چالش کشیده می‌شود.',
    'گوربه‌گور': 'رمانی از فاکنر است که سفر خانواده باندران با تابوت مادرشان را از زبان راویان متعدد روایت می‌کند؛ طنزی تلخ بر خانواده و سنت.',
    'صد سال تنهایی': 'شاهکار رئالیسم جادویی مارکز است؛ شش نسل خانواده بوئندیا در ماکوندو با جادو، عشق و جنگ بر بستر تاریخ آمریکای لاتین روایت می‌شوند.',
    'پاییز پدرسالار': 'رمانی از مارکز درباره دیکتاتوری پیر و خودکامه است که دهه‌ها بر کشوری خیالی حکومت کرده و در سکوت کاخش در انتظار مرگ است؛ هجایی بر قدرت مطلقه.',
    'عشق در زمان وبا': 'رمانی عاشقانه از مارکز است که در آن فلورنتینو آریسا بیش از پنجاه سال در انتظار عشق فرمینا می‌ماند تا عشق ابدی تحقق یابد.',
    'خاطرات دلبرکان غمگین من': 'آخرین رمان مارکز است که در آن روزنامه‌نگاری نودساله در خانه زنی پیر، عشقی تازه و وسواس‌گونه را تجربه می‌کند.',
    'ژنرال در هزارتو': 'رمانی از مارکز است که روزهای پایانی سیمون بولیوار، قهرمان آزادی آمریکای لاتین، را در سفری رودخانه‌ای به سوی مرگ و آرمان‌های ناتمامش روایت می‌کند.',
    'کسی به سرهنگ نامه نمی‌نویسد': 'داستان کوتاه مارکز درباره سرهنگی پیر و همسر بیمارش است که سال‌ها چشم‌انتظار مستمری‌شان هستند و کرامت خود را حفظ می‌کنند.',
    'وقایع‌نگاری مرگ از پیش اعلام‌شده': 'رمانی از مارکز بر پایه حادثه‌ای واقعی است؛ قتل سانتیاگو ناصر از پیش اعلام شده بود، اما هیچ‌کس جلوی آن را نگرفت.',
    'الف': 'مجموعه داستانی از بورخس است که جهان‌های موازی، بی‌نهایت و هزارتوها را با نثری فشرده و فلسفی در داستان‌های کوتاه به تصویر می‌کشد.',
    'فیکشن‌ها': 'مجموعه‌ای جامع از داستان‌های بورخس است که در آن واقعیت و خیال، کتاب‌های خیالی و جهان‌های ساختگی درهم می‌آمیزند.',
    'هفت شب': 'مجموعه سخنرانی‌های بورخس درباره هزارتو، کتاب، شعر و زیبایی‌شناسی است؛ نگاهی به جهان ادبی و فلسفی یکی از بزرگ‌ترین نویسندگان قرن بیستم.',
    'محاکمه': 'رمان ناتمام کافکا است که در آن یوزف کا بی‌دلیل دستگیر و در دادگاهی پوچ و بی‌پایان گرفتار می‌شود؛ نماد دیوان‌سالاری و بیگانگی انسان مدرن.',
    'قلعه': 'رمان کافکا است که در آن کا برای رسیدن به قلعه و دریافت سمتش در دهکده‌ای بیگانه سرگردان می‌ماند و با دیوان‌سالاری پوچ روبه‌رو می‌شود.',
    'نامه به پدر': 'نامه بلندی از کافکا به پدرش هرمان است؛ از رابطه پرتنش پدر و پسر، سرزنش و رنج کودکی می‌گوید و سندی شخصی و تکان‌دهنده است.',
    'کرگدن‌ها': 'نمایشنامه عبث یونسکو است که در آن ساکنان شهری یکی پس از دیگری به کرگدن بدل می‌شوند و برنگر تنها در برابر جنون جمعی مقاومت می‌کند.',
    'آوازخوان کله‌طاس': 'نمایشنامه ضد نمایشنامه یونسکو است؛ گفت‌وگوهای بی‌معنای آن پوچی زبان و ارتباط انسان‌ها در زندگی روزمره را به سخره می‌گیرد.',
    'در انتظار گودو': 'شاهکار عبث بکت است؛ ولادیمیر و استراگون کنار درختی منتظر گودوی ناآمده‌اند؛ نماد انتظار بی‌پایان و پوچی امید در جهان مدرن.',
    'خانه عروسک': 'نمایشنامه ایبسن است که در آن نورا پس از سال‌ها زندگی در سایه همسرش، حقیقت ازدواجش را می‌فهمد و خانه را ترک می‌کند؛ اثری بنیادین در نقد نقش‌های سنتی زن.',
    'اشباح': 'نمایشنامه ایبسن درباره خانم آلوینگ است که با رازهای پنهان شوهر مرده‌اش و سرنوشت پسرش اسوالد روبه‌رو می‌شود؛ نقدی بر سنت، ریاکاری و میراث گذشته.',
    'دشمن مردم': 'نمایشنامه ایبسن درباره دکتر توماس استاکمن است که آلودگی آب شهر را افشا می‌کند، اما شهروندان ثروتمند در برابر حقیقت می‌ایستند و او را تنها می‌گذارند.',
    'پر گینت': 'نمایشنامه منظوم ایبسن است که در آن پر گینت خودخواه و سرگردان در سفرهای گوناگون در جست‌وجوی خود و معنای زندگی آواره می‌شود.',
    'ترس و لرز': 'جستاری فلسفی از کییرکگور است که ایمان ابراهیم و قربانی‌کردن اسحاق را واکاوی می‌کند و پارادوکس‌های ایمان را به پرسش می‌گیرد.',
    'فراسوی نیک و بد': 'اثر فلسفی نیچه است که اخلاق سنتی و حقیقت‌های مطلق را نقد می‌کند و راه را برای اراده معطوف به قدرت و انسان برتر نشان می‌دهد.',
    'تبارشناسی اخلاق': 'سه رساله نیچه است که ریشه‌های تاریخی اخلاق، گناه و وجدان را می‌کاود و نقدی بنیادین بر ارزش‌های اخلاقی غرب ارائه می‌دهد.',
    'دانش شاد': 'کتابی از نیچه، آمیخته به شعر و فلسفه است که در آن مرگ خدا اعلام می‌شود و انسان به آفریدن ارزش‌های تازه و زندگی شاد فراخوانده می‌شود.',
    'اراده معطوف به قدرت': 'مجموعه یادداشت‌های پس از مرگ نیچه است که بنیاد فلسفه او، یعنی اراده معطوف به قدرت به‌مثابه نیروی بنیادین جهان، را شرح می‌دهد.',
    'جهان به‌منزله اراده و بازنمود': 'شاهکار فلسفی شوپنهاور است که جهان را نمود اراده کور و بی‌هدف می‌داند و راه رهایی از رنج را در مهار و نفی اراده نشان می‌دهد.',
    'حکمت زندگی': 'گزیده‌ای از اندیشه‌های عملی شوپنهاور است؛ درباره هنر خوشبختی، رنج‌های زندگی و راه‌های کنارآمدن با جهان و مردمان می‌گوید.',
    'هنر همیشه درست بودن': 'رساله شوپنهاور در فن جدل و مجادله است؛ سی و هشت ترفند برای اینکه درست به نظر برسیم، حتی وقتی بر حق نیستیم.',
    'گفتار در روش': 'اثر دکارت است که روش شک عقلانی را بنیان می‌گذارد و با جمله معروف می‌اندیشم، پس هستم، فلسفه مدرن را آغاز می‌کند.',
    'تأملات در فلسفه اولی': 'تأملات دکارت است که با اثبات وجود خدا و تمایز ذهن و ماده، بنیان‌های فلسفه و دانش جدید را بنا می‌نهد.',
    'اخلاق': 'شاهکار فلسفی باروخ اسپینوزا است؛ رساله‌ای هندسی برای شناخت خدا یا طبیعت به‌مثابه جوهر یگانه. اسپینوزا آزادی انسان را در شناخت علل و پذیرش ضرورت جهان می‌داند و راه رسیدن به آرامش درونی را نشان می‌دهد.',
    'جستارها': 'مجموعه جستارهای میشل دو مونتانی درباره خودشناسی، مرگ، دوستی، سفر و طبیعت انسان است. با نثری صمیمی و پرسشگرانه، تجربه زیسته و تردید را در برابر قطعیت‌های رایج قرار می‌دهد و از بنیان‌های مقاله‌نویسی مدرن است.',
    'اندیشه‌ها': 'گزین‌گویه‌ها و یادداشت‌های بلز پاسکال درباره ایمان، عقل و سرنوشت انسان است. پاسکال میان بزرگی و درماندگی انسان در برابر بی‌کرانگی جهان در نوسان است و شرط‌بندی بر ایمان را یکی از مشهورترین استدلال‌های خود می‌کند.',
    'رساله منطقی فلسفی': 'رساله لودویگ ویتگنشتاین درباره زبان و منطق است؛ جهان از واقعیت‌ها ساخته شده و گزاره‌ها تصویر واقعیت‌اند. آنچه گفته نمی‌توان شد، باید در سکوت از آن گذشت؛ جمله پایانی کتاب و مرزهای اندیشه را نشان می‌دهد.',
    'مسائل فلسفه': 'درآمدی روشن و بی‌طرفانه از برتراند راسل بر فلسفه است؛ از واقعیت جهان مادی و دانش ما از آن تا مسئله استقرا و وجود خدا. پرسش‌های بنیادین فلسفه با زبانی ساده و دقیق واکاوی می‌شود.',
    'تاریخ فلسفه غرب': 'روایت جامع راسل از تاریخ اندیشه غرب از یونان باستان تا قرن بیستم است. فیلسوفان بزرگ در پیوند با تاریخ و جامعه هر دوره معرفی می‌شوند؛ اثری آمیخته به داوری‌های تند و طنز نویسنده‌اش.',
    'نامه به لوسیلیوس': 'مجموعه نامه‌های سنکای رواقی به دوستش لوسیلیوس درباره زندگی درست است؛ چگونه ترس از مرگ و فقر را مهار کنیم، زمان را ارج نهیم و در برابر وسوسه‌های جهان آرام بمانیم. از کلاسیک‌ترین متون اخلاق رواقی.',
    'دفترچه اپیکتتوس': 'خلاصه‌ای فشرده از آموزه‌های اپیکتتوس درباره آزادی درونی است؛ چیزهایی که در اختیار ماست و چیزهایی که نیستند. بردگی بیرونی در برابر آزادی ذهن؛ کتابی کوچک با اثری بزرگ بر خواننده.',
    'تهوع': 'نخستین رمان ژان پل سارتر درباره آنتوان روکانتن، نویسنده‌ای در بندری خیالی است که در برابر اشیا و وجود بی‌معنای جهان دچار تهوع می‌شود. روایتی ژرف از دلزدگی و جست‌وجوی معنا در زندگی روزمره.',
    'اگزیستانسیالیسم و بشرانگاری': 'سخنرانی مشهور سارتر در دفاع از اگزیستانسیالیسم است؛ انسان نخست وجود دارد و سپس خود را می‌سازد. مسئولیت کامل آزادی و ساختن خویشتن، محور این اثر روشنگر است.',
    'دیوار': 'مجموعه شش داستان کوتاه سارتر، از جمله داستان مشهور دیوار، است؛ سربازی محکوم به اعدام که در آخرین شب زندگی‌اش پوچی همه چیز را تجربه می‌کند. داستان‌ها نگاهی تیره به آزادی، خشونت و مرگ دارند.',
    'مثنوی معنوی': 'شاهکار مولانا در قالب مثنوی، دریایی از حکایت و تمثیل برای آموزه‌های عرفانی و اخلاقی است. داستان در داستان، انسان را به سوی عشق الهی، خودشناسی و رهایی از نفس می‌خواند؛ از بزرگ‌ترین آثار ادبیات فارسی.',
    'فیه ما فیه': 'مجموعه سخن‌ها و گفتارهای مولانا است که شاگردانش گرد آورده‌اند؛ بی‌پیرایه و بی‌تکلف، از عشق و ایمان و رفعت انسان سخن می‌گوید. لحنی صمیمی و زنده دارد و بر خلاف مثنوی منظوم نیست و نثری روان دارد.',
    'مقالات شمس': 'گفتارها و مقالات شمس تبریزی است؛ آتشی سوزان در برابر رسم و تقلید. شمس با نثری تند و شورانگیز، حقیقت را از پس قرن‌ها تقلید بیرون می‌کشد و خواننده را به شور و رهایی فرا می‌خواند.',
    'گلستان': 'شاهکار سعدی به نظم و نثر آمیخته است؛ هشت باب در اخلاق، سیاست، عشق و قناعت با حکایت‌های کوتاه و پندهای ماندگار. از تأثیرگذارترین کتاب‌های فارسی بر ادبیات جهان و از آغازگران نثر مسجع است.',
    'بوستان': 'منظومه اخلاقی و تربیتی سعدی با داستان‌های پندآموز در ده باب است؛ از عدل و بخشش تا قناعت و شکر. بوستان همتای منظوم گلستان و از محبوب‌ترین متون کلاسیک فارسی است.',
    'دیوان حافظ': 'غزلیات حافظ شیرازی، از محبوب‌ترین دیوان‌های شعر فارسی است؛ جامی که رندان پاکباز در آن از عشق و می و رندی سخن می‌گویند و با ایهام و کنایه، نقد ریا و زهد خشک را به تصویر می‌کشند.',
    'شاهنامه': 'حماسه ملی ایران سروده فردوسی است؛ از کیومرث و ضحاک تا رستم و سهراب و فروپاشی ساسانیان. ده‌ها هزار بیت در پاسداشت زبان پارسی و رشادت و خرد، در برابر هجوم فرهنگی روزگارش سروده شد.',
    'بوف کور': 'مشهورترین اثر صادق هدایت، روایت مردی بیمار و منزوی است که زندگی‌اش را در اتاقکی تاریک بازگو می‌کند؛ داستانی وهم‌آلود از عشق و مرگ. بوف کور از پیشگامان داستان مدرن فارسی و نمادی از خودویرانگری انسان مدرن است.',
    'سه قطره خون': 'نخستین مجموعه داستان صادق هدایت است با هشت داستان کوتاه از جمله سه قطره خون و مسیح و موسی. فضای وهم، جنون و مرگ در این داستان‌ها از نخستین گام‌های نویسنده در داستان‌نویسی مدرن فارسی خبر می‌دهد.',
    'زنده به گور': 'مجموعه داستانی از صادق هدایت است که داستان بلند زنده به گور در آن آمده؛ جوانی که از زندگی گریزان است و در واپسین روزهای عمر، بی‌معنایی را لمس می‌کند. فضایی تلخ و بدبینانه، امضای هدایت آغازین است.',
    'علویه خانم': 'داستان بلند صادق هدایت درباره علویه خانم زنی روستایی و شوهرش است که نماد خرافه و جهل مردم‌اند. نثری طنزآلود و بی‌پرده، نقدی گزنده بر خرافه‌پرستی و عقب‌ماندگی اجتماعی روزگار نویسنده است.',
    'سگ ولگرد': 'مجموعه داستانی از صادق هدایت است که داستان سگ ولگرد در آن، سرنوشت سگی تنها و رانده‌شده را روایت می‌کند؛ نمادی از تنهایی و طردشدگی انسان. داستان‌ها با نثری فشرده و فضایی تیره، از رنج و بی‌پناهی می‌گویند.',
    'سووشون': 'رمان سیمین دانشور درباره زری و یوسف در شیراز دوران جنگ جهانی دوم است؛ زن و شوهری که میان ستم بیگانگان و خودکامگی داخلی، کرامت و مقاومت می‌جویند. از نخستین رمان‌های مدرن فارسی با صدای زن است.',
    'جزیره سرگردانی': 'جلد دوم سه‌گانه دانشور پس از سووشون است؛ هستی در تهران پس از کودتا سرگردان میان سنت و مدرنیته، عشق و آرمان‌های سیاسی. تصویری پرشور از نسلی جوان در دهه‌های پرآشوب میهن است.',
    'ساربان سرگردان': 'پایان سه‌گانه سووشون است؛ هستی پس از مرگ دکتر سیاوش و در روزگار کودتا، راه رهایی و هویت خود را می‌جوید. دانشور در این رمان، سرگردانی انسان ایرانی میان گذشته و آینده را روایت می‌کند.',
    'سمفونی مردگان': 'رمان عباس معروفی درباره خانواده اورخانی در اردبیلی برفی است؛ چهار برادر و خواهر و فروپاشی تدریجی خانه‌ای کهنه. روایتی چندصدا و شاعرانه از خشونت پدرسالاری و زوال سنت در ایران است.',
    'کلیدر': 'بزرگ‌ترین رمان محمود دولت‌آبادی و حماسه زندگی روستاییان خراسان است؛ گل‌محمد و خانواده‌اش در برابر اربابان و قدرت‌ها می‌ایستند. کلیدر تصویری وسیع و پرشور از منازعه بر سر زمین و کرامت انسانی است.',
    'جای خالی سلوچ': 'رمان محمود دولت‌آبادی درباره مردی روستایی است که در جست‌وجوی کار و نان، خانه را ترک می‌کند و با آوارگی و تنهایی روبه‌رو می‌شود. روایتی تلخ و کم‌گو از زندگی فرودستان روستایی ایران است.',
    'مدیر مدرسه': 'داستان جلال آل‌احمد درباره آموزگاری است که مدیر مدرسه شده و در نظام آموزشی خشک و بی‌روح، میان دستور و وجدان گرفتار است. طنزی تلخ و واقع‌گرایانه بر بوروکراسی و آموزش بیمار روزگار است.',
    'غرب‌زدگی': 'مشهورترین رساله جلال آل‌احمد و نقدی تند بر خودباختگی فرهنگی ایرانیان در برابر غرب است. آل‌احمد بیماری غرب‌زدگی را ریشه در ناتوانی تولید و وابستگی می‌داند و راه رهایی را در بازگشت به هویت می‌بیند.',
    'سنگی بر گوری': 'مجموعه داستان‌های جلال آل‌احمد است با نثری زنده و طنزی گزنده درباره مردم عادی، خرافه و رنج زندگی. از مهم‌ترین مجموعه‌های داستانی نویسنده و آیینه‌ای از جامعه ایران در دهه‌های میانی قرن است.',
    'نون و القلم': 'رمان کوتاه جلال آل‌احمد درباره معلمی روستایی است که برای باسواد کردن مردم روستا می‌کوشد، اما با جهل و منافع اهالی درگیر می‌شود. نقدی اجتماعی بر فقر فرهنگی و مقاومت در برابر آگاهی است.',
    'خسی در میقات': 'سفرنامه جلال آل‌احمد از سفر حج است؛ روایتی انتقادی و بی‌پرده از مناسک و بازار دین در سرزمین وحی. نثری تند و طنازانه که هم سفرنامه است و هم نقد اجتماعی و دینی روزگار.',
    'کویر': 'مجموعه نوشته‌های علی شریعتی شامل کویر و گفتگوهای تنهایی است؛ جست‌وجوی معنا در سکوت و تنهایی انسان. نثری شاعرانه و شورانگیز که مخاطب جوان را به خودشناسی و مسئولیت فرا می‌خواند.',
    'فاطمه فاطمه است': 'سخنرانی و کتاب علی شریعتی درباره حضرت فاطمه است؛ با نگاهی جامعه‌شناختی و انقلابی، سیمای فاطمه را از پس قرن‌ها سنت خشک بازمی‌خواند و الگویی زنده برای زن مسلمان امروز از آن می‌سازد.',
    'گفتگوهای تنهایی': 'بخش‌هایی از آثار علی شریعتی درباره تنهایی، انتظار و جست‌وجوی حقیقت است؛ گفت‌وگو با خویشتن در دل شب و سکوت. از پرخواننده‌ترین نوشته‌های او با لحنی عرفانی و اعتراف‌گونه است.',
    'پدر، مادر، ما متهمیم': 'نامه و گفتار علی شریعتی به نسل جوان است؛ اتهام نسلی که میان سنت خانواده و شور تغییر ایستاده است. متنی شورانگیز درباره مسئولیت فرزندان در برابر جامعه و تاریخ است.',
    'بازگشت به خویشتن': 'کتاب علی شریعتی درباره بازگشت به هویت اصیل اسلامی و انسانی در برابر غرب‌زدگی است. شریعتی راه رهایی را در خودشناسی تاریخی و فرهنگی جامعه خود می‌داند؛ از تأثیرگذارترین آثار فکری او است.',
    'انسان کامل': 'سلسله گفتارهای مرتضی مطهری درباره انسان آرمانی در اسلام است؛ انسانی که عقل و عشق و عمل را در هم آمیخته است. مطهری با نثری روشن، کمال انسان را در ساختن خویشتن و خدمت به دیگران می‌بیند.',
    'عرفان حافظ': 'تحلیل مرتضی مطهری از عرفان حافظ است؛ رندی و عشق حافظ را از زاویه عرفان اسلامی می‌خواند و میان حافظ و عارفان رسمی پل می‌زند. کتابی برای فهم لایه‌های عرفانی غزل‌های حافظ است.',
    'آزادی معنوی': 'مجموعه گفتارهای مرتضی مطهری درباره آزادی درونی انسان است؛ آزادی از بند هوس و تقلید، مقدمه آزادی اجتماعی است. مطهری نشان می‌دهد انسان آزاد درونی، اسیر هیچ قدرتی بیرونی نمی‌شود.',
    'انسان و ایمان': 'کتاب مرتضی مطهری درباره نقش ایمان در زندگی انسان است؛ ایمان آگاهانه و مسئولانه در برابر ایمان تقلیدی. گفتارهایی روشن در پیوند میان شناخت، عمل و آرامش روحی انسان مؤمن است.',
    'عدل الهی': 'شاهکار کلامی مرتضی مطهری درباره مسئله شر و عدالت خداوند است؛ چرا رنج و نابرابری در جهان وجود دارد؟ پاسخ‌هایی فلسفی بر پایه حکمت و عدل الهی با نثری استوار و آموزشی ارائه می‌شود.',
    'سیری در نهج البلاغه': 'شرح و تحلیل مرتضی مطهری از نهج البلاغه است؛ خطبه‌ها و نامه‌های امام علی را در بستر تاریخ و حکومت‌داری می‌خواند. از تأثیرگذارترین شرح‌های معاصر بر نهج البلاغه و راهنمای فهم عدالت علی است.',
    'شازده احتجاب': 'رمان هوشنگ گلشیری درباره خسرو، شاهزاده قاجاری در حال احتضار، است که خاطرات خاندانش را مرور می‌کند. روایتی چندلایه با تکنیک جریان سیال ذهن از زوال اشرافیت و واپسین روزهای یک دودمان است.',
    'دایی جان ناپلئون': 'رمان طنز ایرج پزشکزاد درباره دایی جان ماجراجو و خانواده‌ای در تهران دهه بیست است؛ سوءظن به انگلیسی‌ها و ماجراهای خنده‌دار دربار و محله. از محبوب‌ترین رمان‌های طنز فارسی به شمار می‌رود.',
    'چراغ‌ها را من خاموش می‌کنم': 'رمان زویا پیرزاد درباره کلاریس زنی ارمنی در آبادان دهه چهل است؛ زنی میان سنت خانواده و آرزوی رهایی. نثری لطیف و کم‌گو از روزمرگی زنانی که در سکوت فرومی‌روند.',
    'عادت می‌کنیم': 'رمان زویا پیرزاد درباره زنی در آستانه میانسالی است که زندگی روزمره‌اش را با جزئیات ریز و سکوت‌های پرمعنا روایت می‌کند. پیرزاد از عادت‌های زنانه، تنهایی و بلوغ خاموش سخن می‌گوید.',
    'طعم گس خرمالو': 'رمان زویا پیرزاد درباره زنی است که پس از سال‌ها زندگی مشترک، در آستانه جدایی و بازاندیشی خویشتن ایستاده است. نثری مینیمال و شاعرانه از رنج و رهایی زنان در جامعه معاصر است.',
    'قصه‌های مجید': 'مجموعه داستان‌های هوشنگ مرادی کرمانی درباره پسر نوجوان یتیمی به نام مجید است؛ با طنزی شیرین و مهربان، زندگی کودکانه در دل فقر و خانواده را روایت می‌کند. از محبوب‌ترین کتاب‌های نوجوانان ایران است.',
    'شما که غریبه نیستید': 'داستان بلند هوشنگ مرادی کرمانی درباره پسری است که خاطرات کودکی و یتیمی‌اش را با لحنی صمیمی بازگو می‌کند. روایتی گرم و خنده‌دار از خانواده، مدرسه و دنیای کودکان روستایی و شهری است.',
    'تنگسیر': 'رمان کوتاه صادق چوبک درباره محمد، حمال بندر تنگسیر، است که پس از سال‌ها رنج، برای گرفتن حقش دست به اسلحه می‌برد. نثری بدیع و توصیفی از خلیج فارس و انتقامی تراژیک است.',
    'همسایه‌ها': 'رمان احمد محمود درباره پسری نوجوان در اهواز دوران نفت و کودتاست؛ جهان او میان همسایگان، مدرسه و سیاست پرآشوب می‌چرخد. از مهم‌ترین رمان‌های واقع‌گرای اجتماعی معاصر ایران است.',
    'داستان یک شهر': 'رمان احمد محمود درباره نویسنده‌ای در تبعید نطنز است که خاطرات و مشاهداتش را روایت می‌کند. متنی تأملی و سیاسی درباره سانسور، تبعید و مسئولیت نویسنده در جامعه‌ای سرکوبگر است.',
    'مدار صفر درجه': 'رمان احمد محمود درباره عزیز و سارا در ایران و فرانسه پس از کودتاست؛ عشق و سیاست در دو قاره. روایتی طولانی و پرجزئیات از سرنوشت روشنفکران ایرانی در تبعید و وطن است.',
    'همنوایی شبانه ارکستر چوب‌ها': 'رمان رضا قاسمی درباره گروهی ایرانی در پاریس است؛ از راوی جوان تا پیرمرد خاطره‌گو، زندگی تبعیدی‌ها با طنزی گلوگیر روایت می‌شود. از شاخص‌ترین رمان‌های ادبیات مهاجرت است.',
    'ماهی سیاه کوچولو': 'داستان نمادین صمد بهرنگی درباره ماهی کوچکی است که به جست‌وجوی دریا، برکه را ترک می‌کند و با خطر روبه‌رو می‌شود. کتابی کودکانه که زیر ظاهر ساده‌اش، درس شجاعت و جست‌وجو را پنهان کرده است.',
    'چشم‌هایش': 'مشهورترین رمان بزرگ علوی درباره فرنگیس و عشقش به نقاش معروفی است که در ابهام زندگی و مرگ گم می‌شود. علوی با نثری روان، عشق و سیاست و ایثار را در هم می‌تند.',
    'خمسه نظامی': 'پنج گنج نظامی گنجوی شامل مخزن الاسرار، خسرو و شیرین، لیلی و مجنون، هفت‌پیکر و اسکندرنامه است. پنج منظومه عاشقانه و حماسی که از شاهکارهای بی‌بدیل شعر فارسی به شمار می‌رود.',
    'لیلی و مجنون': 'منظومه عاشقانه نظامی درباره لیلی و مجنون است؛ عشق شورانگیز و سوزان جوانی که در بیابان به جنون می‌رسد. از مشهورترین داستان‌های عاشقانه ادبیات فارسی و جهان است.',
    'خسرو و شیرین': 'منظومه نظامی درباره عشق خسرو پرویز و شیرین است؛ شاه و دختری که عشقشان با حسادت و سیاست درمی‌آمیزد. روایتی شاعرانه از عشق زمینی و کشمکش قدرت در ایران ساسانی است.',
    'هفت‌پیکر': 'منظومه نظامی درباره بهرام گور و هفت روز او در هفت گنبد با هفت دختر شاهان است؛ هر روز، رنگ و داستانی تازه دارد. اثری نمادین و پررمز و راز از سفر درونی انسان است.',
    'ویس و رامین': 'منظومه فخرالدین اسعد گرگانی درباره عشق ویس و رامین است؛ داستانی کهن از عشق ممنوع در ایران باستان. از نخستین منظومه‌های عاشقانه فارسی و سرچشمه الهام بسیاری از آثار بعدی است.',
    'دیوان شهریار': 'مجموعه شعرهای محمدحسین شهریار شامل غزل‌های معروف او و منظومه حیدربابایه سلام به ترکی است. شهریار با غزل‌های عاشقانه و میهنی‌اش از محبوب‌ترین شاعران معاصر ایران شد.',
    'ایمان بیاوریم به آغاز فصل سرد': 'دفتر شعر فروغ فرخزاد شامل شعرهای واپسین او پیش از مرگ است؛ تولدی دوباره، ایمان به آغاز و رستگاری در طبیعت. از مهم‌ترین آثار شعر نو فارسی و آیینه بلوغ شاعرانه فروغ است.',
    'هوای تازه': 'دومین دفتر شعر احمد شاملو است؛ جایی که شاعر از هوای خفقان‌زده زمانه به سوی امید و آزادی می‌رود. هوای تازه نقطه عطف گرایش شاملو به شعر اجتماعی و تصویرهای بدیع است.',
    'باغ آینه': 'دفتر شعر احمد شاملو با محوریت عشق و آزادی است؛ شعرهایی که در آن‌ها باغ و آینه نماد رویارویی با حقیقت می‌شوند. از مجموعه‌های مهم شاملو و آیینه سبک پخته او است.',
    'حجم سبز': 'دفتر شعر سهراب سپهری با شعرهایی سرشار از طبیعت و سادگی است؛ درخت و آب و نور در کنار هم جهان‌بینی شاعر را می‌سازند. از محبوب‌ترین شعرهای سپهری برای خوانندگان عام است.',
    'هشت کتاب': 'مجموعه کامل شعرهای سهراب سپهری شامل هشت دفتر او از مرگ رنگ تا زندگی خواب‌هاست. هشت کتاب گزیده‌ای یکجا از جهان شاعرانه سپهری و هم‌نشین همیشگی دوستداران شعر نو است.',
    'زمستان': 'مشهورترین دفتر شعر مهدی اخوان ثالث با شعر زمستان است؛ توصیفی یخ‌زده و تلخ از ایران پس از کودتا و سکوت و ناامیدی مردم. از ماندگارترین شعرهای اجتماعی فارسی به شمار می‌رود.',
    'آخر شاهنامه': 'دفتر شعر مهدی اخوان ثالث است که شعر بلند آخر شاهنامه را در بر دارد؛ روایتی نمادین از پایان حماسه و فروریختن آرمان‌ها. لحنی سنگین و حماسی، امضای اخوان در این مجموعه است.',
    'افسانه': 'نخستین دفتر شعر نیما یوشیج و آغاز شعر نو فارسی است؛ شعر بلند افسانه با وزن نیمایی و تصویری تازه از جهان و انسان. افسانه را آغاز رهایی شعر فارسی از قید و قالب‌های کهن می‌دانند.',
    'رباعیات خیام': 'گزیده رباعی‌های عمر خیام نیشابوری است؛ اشعاری کوتاه و ژرف درباره گذر عمر، دم غنیمت و حیرت در برابر هستی. رباعیات خیام از پرترجمه‌ترین آثار شعر فارسی در جهان است.',
    'سفرنامه': 'سفرنامه ناصرخسرو قبادیانی، گزارش سفر هفت‌ساله او در جهان اسلام است؛ از شهرها و مردمان تا آیین‌ها و کتابخانه‌ها. سندی بی‌اندازه ارزشمند از تاریخ و جغرافیای قرن پنجم هجری است.',
    'قابوس‌نامه': 'اندرزنامه عنصرالمعالی کیکاووس بن وشمگیر برای فرزندش گیلانشاه است؛ آیین کشورداری و اخلاق و هنر و زندگی را می‌آموزد. از نخستین نثرهای پخته فارسی و آیینه فرهنگ ایرانی قرن پنجم است.',
    'سیاست‌نامه': 'رساله خواجه نظام‌الملک، وزیر سلجوقیان، در آیین حکومت‌داری است؛ سیرالملوک با حکایت‌ها و پندها، شیوه اداره کشور و جلوگیری از آشوب را می‌آموزد. از مهم‌ترین متون سیاسی کلاسیک فارسی است.',
    'تاریخ بیهقی': 'تاریخ مسعودی ابوالفضل بیهقی، شرح روزگار غزنویان به‌ویژه سلطان مسعود است؛ نثری استوار و دقیق با جزئیات دربار و جنگ‌ها. بیهقی را پدر تاریخ‌نگاری فارسی می‌دانند و اثرش از شاهکارهای نثر است.',
    'تاریخ جهانگشا': 'تاریخ عطاملک جوینی از فتوحات مغول و تاریخ خوارزمشاهیان است؛ نثری مصنوع و پرآرایه با گزارش‌های هولناک از ویرانی شهرها. از منابع اصلی تاریخ مغول و دوره ایلخانی است.',
    'جامع التواریخ': 'دانشنامه تاریخی رشیدالدین فضل‌الله همدانی، وزیر ایلخانی، از تاریخ مغول و ایران و ملت‌هاست. جامع التواریخ از بزرگ‌ترین پروژه‌های تاریخ‌نگاری جهان اسلام و دارای تصاویر مینیاتوری ارزشمند است.',
    'عقل و احساس': 'نخستین رمان منتشرشده جین آستن است؛ دو خواهر داش‌وود، یکی عاقل و دیگری احساساتی، در جست‌وجوی عشق و جایگاه اجتماعی در انگلستان قرن هجدهم. نقدی ظریف و طناز بر ازدواج و مالکیت در جامعه اشرافی است.',
    'اما': 'رمان جین آستن درباره اما وودهاوس جوان و خودرأی است که در کار همسریابی دیگران دخالت می‌کند و سرانجام خود گرفتار عشق می‌شود. طنزی درخشان بر خودشیفتگی و شناخت خویشتن در جامعه روستایی انگلستان است.',
    'منسفیلد پارک': 'رمان جین آستن درباره فانی پرایس، دختری خجالتی و در حاشیه خانواده ثروتمندش، است که در برابر وسوسه‌های تازه می‌ایستد. آستن در این اثر، اخلاق و نجابت را در برابر زرق‌وبرق دنیای مدرن قرار می‌دهد.',
    'الیور توئیست': 'رمان چارلز دیکنز درباره پسر یتیمی است که از یتیم‌خانه فرار کرده و در لندن به دست دزدان می‌افتد. دیکنز در این اثر، فقر کودکان و فساد نهادها را با قلمی تلخ و دلسوزانه روایت می‌کند.',
    'دیوید کاپرفیلد': 'نیمه‌خودزندگی‌نامه دیکنز در قالب رمان رشد است؛ دیوید از کودکی یتیم تا نویسندگی، با تجربه‌های تلخ و شیرین بزرگ می‌شود. بسیاری آن را محبوب‌ترین رمان دیکنز نزد خوانندگان می‌دانند.',
    'تس': 'رمان تراژیک توماس هاردی درباره تس دوربروییل، دختر روستایی ساده، است که میان سنت و عشق و بی‌عدالتی قربانی می‌شود. هاردی در این اثر، طبیعت بی‌تفاوت و جامعه قضاوت‌گر را به‌شدت نقد می‌کند.',
    'سرخ و سیاه': 'رمان استندال درباره ژولین سورل، جوانی فقیر، است که میان ارتش سرخ و روحانیت سیاه، جاه‌طلبی‌اش را پیش می‌برد. سرخ و سیاه از نخستین رمان‌های واقع‌گرای مدرن و روایتی تکان‌دهنده از قدرت‌طلبی است.',
    'صومعه پارما': 'رمان استندال درباره فابریس دله‌موت، جوانی است که در ایتالیا میان جنگ و زندان و عشق سرگردان می‌ماند. صومعه پارما روایتی پرشور از آزادی و شور جوانی در اروپا است.',
    'بابا گوریو': 'رمان بالزاک درباره بابا گوریوی پیر است که ثروتش را خرج دخترانش می‌کند و در پیری تنها می‌ماند. در کنار او راستیگن جوان پاریسی، چهره واقعی شهرت‌طلبی و فساد پاریس قرن نوزدهم را می‌بیند.',
    'اوژنی گرانده': 'رمان بالزاک درباره اوژنی، دختر پیرمرد خسیس روستایی، است که میان پدر سختگیر و عشق پسرعمویش گرفتار می‌شود. اوژنی گرانده نمونه‌ای کامل از واقع‌گرایی بالزاک و نقد طمع و خانواده است.',
    'دراکولا': 'رمان گوتیک برام استوکر درباره کنت دراکولا، خون‌آشام، و سفر وحشتناک او از ترانسیلوانیا به انگلستان است. روایت نامه‌ای و خاطره‌نویسی، ترسی ماندگار در ادبیات وحشت جهان آفریده است.',
    'سگ باسکرویل': 'مشهورترین ماجرای شرلوک هولمز از آرتور کانن دویل است؛ سگ افسانه‌ای و نفرین‌شده در دشت‌های مرموز دارتمور و مرگ مشکوک سر چارلز. معمایی گوتیک که هولمز راز آن را می‌گشاید.',
    'قتل در قطار شرق': 'رمان جنایی آگاتا کریستی با هرکول پوآرو است؛ در قطاری گرفتار برف، سیزده مسافر و یک مقتول وجود دارد. پایانی غافلگیرکننده که این اثر را به مشهورترین معمای کریستی بدل کرده است.',
    'نام گل سرخ': 'رمان اومبرتو اکو در صومعه‌ای قرون وسطی در ایتالیا می‌گذرد؛ راهب فرانسیسکن ویلیام در پی راز قتل‌های مرموز، میان کتابخانه و ایمان سرگردان است. رمانی فلسفی و پلیسی درباره نشانه‌ها و قدرت کتاب است.',
    'در جستجوی زمان از دست رفته': 'شاهکار مارسل پروست در هفت جلد است؛ راوی خاطرات کودکی تا سال‌های بلوغش را در جست‌وجوی زمان از دست رفته بازمی‌یابد. اثری جریان سیال ذهن که از بزرگ‌ترین رمان‌های قرن بیستم به شمار می‌رود.',
    'اولیس': 'رمان جیمز جویس درباره یک روز لئوپولد بلوم در دوبلین است؛ هجده ساعت و دنیایی از حوادث و خاطرات در ذهن یک مرد. اولیس تجربه‌ای بنیادین در رمان مدرن و جریانی سیال ذهن است.',
    'اتاقی از آن خود': 'جستار ویرجینیا وولف درباره زنان و نویسندگی است؛ زن برای نوشتن به پول و اتاقی از آن خود نیاز دارد. وولف با نثری شاعرانه، تاریخ ادبیات را از دیدگاه زنان بازخوانی می‌کند.',
    'خانم دالووی': 'رمان ویرجینیا وولف درباره یک روز کلاریسا دالووی در لندن است؛ آماده‌کردن مهمانی و مرور خاطرات و عشق‌های گذشته. روایتی جریان سیال ذهن از ذهن زنی میان جنگ و آرامش ظاهری است.',
    'به سوی فانوس دریایی': 'رمان ویرجینیا وولف درباره خانواده رمزی در جزیره‌ای اسکاتلندی است؛ سفر به فانوس دریایی که سال‌ها به تعویق می‌افتد. اثری شاعرانه و تأملی از زمان و مرگ و خاطره انسان است.',
    'پرتره بانویی': 'رمان هنری جیمز درباره ایزابل آرچر، دختر جوان آمریکایی، است که با ارثیه‌ای بزرگ میان خواستگارانی خودخواه گرفتار می‌شود. پرتره بانویی از کامل‌ترین رمان‌های روان‌شناختی قرن نوزدهم به شمار می‌رود.',
    'عصر معصومیت': 'رمان ادیت وارتون از عشق ممنوع نیولند آرچر و کنتس الن در نیویورک محافظه‌کار قرن نوزدهم است. آرچر میان وفاداری به سنت و شور عشق واقعی گرفتار می‌ماند؛ اثری ظریف از فروپاشی یک دوران.',
    'باغ وحش شیشه‌ای': 'نمایشنامه تنسی ویلیامز از لورا، دختر خجالتی و رویایی، و مادرش آماندا در آپارتمانی کهنه در سنت لوئیس است. مهمان ناخوانده‌ای گذشته خانواده را زیر و رو می‌کند؛ شعر و خاطره در تئاتری ماندگار.',
    'تراموایی به نام هوس': 'نمایشنامه تنسی ویلیامز درباره بلانش دوبوآ است که با رؤیاهای پوچ به خانه خواهرش استلا و همسر خشنی به نام استنلی می‌رسد. برخورد توهم و واقعیت، تراژدی هوس و خشونت را می‌سازد.',
    'مرگ فروشنده': 'نمایشنامه آرتور میلر از ویلی لومان، فروشنده دوره‌گرد و خسته‌ای است که تمام عمر برای موفقیت دویده است. مرگ فروشنده از رؤیای آمریکایی، خانواده و شرافت کار می‌پرسد و از ماندگارترین تراژدی‌های مدرن است.',
    'سفر شبانه یک روز طولانی': 'نمایشنامه خودزندگی‌نامه‌ای یوجین اونیل از یک روز خانواده تایرون است؛ پدر خسیس، مادر معتاد به مورفین و دو پسر سرگردان. شب هنگام، رازهای پنهان یکی‌یکی آشکار می‌شود؛ اعترافی تلخ از خانواده‌ای در حال فروپاشی.',
    'دایره گچی قفقازی': 'نمایشنامه برتولت برشت از گروشه، خدمتکاری است که در آشوب جنگ کودک حاکم را نجات می‌دهد و بر سر او با مادر واقعی‌اش محاکمه می‌شود. دایره گچی نماد مادر واقعی و عدالت است.',
    'مادر شجاع': 'نمایشنامه برشت درباره آنا فیرلینگ، مادر شجاع، است که در جنگ‌های سی‌ساله با ارابه‌اش در پی سود و نجات فرزندانش است. برشت با طنز تلخ، جنگ‌طلبی حاکمان و بهای آن برای مردم عادی را نشان می‌دهد.',
    'زندگی گالیله': 'نمایشنامه برشت زندگی گالیله است؛ دانشمندی که با تلسکوپ جهان را دگرگون می‌کند اما زیر فشار کلیسا دانشش را انکار می‌کند. اثری درباره مسئولیت دانشمند و وسوسهٔ سازش با قدرت.',
    'تارفه': 'کمدی مولیر از تارتوف ریاکار است که با تظاهر به تقوا به خانه ارتگن نفوذ می‌کند و می‌خواهد مال و خانواده‌اش را تصاحب کند. تارفه از ماندگارترین نقدهای ریاکاری دینی در ادبیات جهان است.',
    'خسیس': 'کمدی مولیر از هارپاگون خسیس است که همه عمرش را صرف پنهان‌کردن پول‌هایش می‌کند و حتی ازدواج فرزندانش را به گرو می‌گذارد. خسیس تصویری فراموش‌نشدنی از طمع و بیماری پول‌پرستی است.',
    'ادیپ شهریار': 'تراژدی سوفکل از ادیپ، پادشاه تبس، است که در پی یافتن قاتل پدرش، راز هولناک سرنوشت خود را کشف می‌کند. ادیپ شهریار نمونه کامل تراژدی و غرور انسان در برابر سرنوشت است.',
    'آنتیگونه': 'تراژدی سوفکل از آنتیگونه است که برخلاف فرمان شاه، برادر کشته‌شده‌اش را دفن می‌کند و بهای نافرمانی‌اش را می‌پردازد. آنتیگونه حماسه وجدان و قانون نانوشته در برابر قدرت خودکامه است.',
    'ابرها': 'کمدی آریستوفانس با ابرهای سخنگو از سقراطی مسخره می‌کند که جوانان را به حیله‌گری و انکار بدهی‌شان می‌آموزد. ابرها کمدی برجسته یونان باستان بر ضد سوفسطاییان و فلسفهٔ تازه است.',
    'زندگی‌های موازی': 'زندگی‌نامه‌های پلوتارک از مردان بزرگ یونان و روم است؛ از اسکندر و سزار تا دموستن و سیسرون. پلوتارک با مقایسه جفت‌جفت زندگی‌ها، منش و اخلاق فرمانروایان را می‌سنجد.',
    'تاریخ هرودوت': 'تاریخ هرودوت از جنگ‌های ایران و یونان و سرزمین‌ها و مردمان جهان باستان است. پدر تاریخ با کنجکاوی و داستان‌های رنگارنگ، نخستین تاریخ‌نگاری جامع جهان را پدید آورد.',
    'ضیافت': 'رساله افلاطون از ضیافتی است که سقراط و میهمانانش درباره ماهیت عشق سخن می‌گویند. از عشق جسمانی تا عشق به زیبایی مطلق، ضیافت یکی از زیباترین گفت‌وگوهای فلسفی جهان است.',
    'دفاعیه سقراط': 'دفاعیه سقراط سخنرانی او در دادگاه آتن است؛ فیلسوفی که به افساد جوانان متهم شده و از زندگی پرسشگرانه‌اش دفاع می‌کند. دفاعیه سقراط سند شجاعت اندیشه و وجدان در تاریخ فلسفه است.',
    'فایدون': 'رساله افلاطون از آخرین روزهای سقراط پیش از مرگ است؛ گفت‌وگویی درباره جاودانگی روح و دلایل عقلانی آن. فایدون از ژرف‌ترین متون افلاطون در باب مرگ و روح است.',
    'اخلاق نیکوماخوس': 'رساله ارسطو درباره اخلاق و زندگی خوب است؛ فضیلت از راه عادت و اعتدال به دست می‌آید. اخلاق نیکوماخوس بنیان اخلاق فضیلت‌محور است و هنوز در فلسفه اخلاق زنده است.',
    'سیاست': 'رساله ارسطو درباره دولت و زندگی سیاسی انسان است؛ شهر برای زندگی خوب ساخته شده است. سیاست از بنیادی‌ترین آثار اندیشه سیاسی جهان و پایه فهم دولت یونانی است.',
    'فن شعر': 'فن شعر ارسطو نخستین نظریه ادبی جهان است؛ تراژدی و حماسه، پیرایش و وحدت و تقلید را می‌کاود. این رساله کوتاه هنوز مرجع نظریه‌پردازان ادبیات و سینما است.',
    'متافیزیک': 'رساله ارسطو درباره هستی و علل نخستین موجودات است؛ از جوهر و فعلیت تا محرک نخستین. متافیزیک ارسطو برای قرن‌ها چارچوب اندیشه فلسفی غرب را ساخت.',
    'طبیعت اشیا': 'منظومه لوکرتیوس بر پایه اپیکوریسم است؛ جهان از اتم‌ها و خلأ ساخته شده و مرگ پایان ماست. طبیعت اشیا شعر فلسفی بزرگ روم است که ترس از خدا و مرگ را می‌زداید.',
    'تسلی فلسفه': 'رساله بوئتیوس در زندان، پیش از اعدام، نوشته شده است؛ فلسفه به یاری‌اش می‌آید تا از ناپایداری بخت و رنج سخن بگوید. تسلی فلسفه از محبوب‌ترین کتاب‌های قرون وسطی است.',
    'کوه جادو': 'رمان توماس مان از هانس کاستورپ جوان است که برای دیدار اقوامش به آسایشگاه کوهستانی سوئیس می‌رود و هفت سال آنجا می‌ماند. کوه جادو تصویر اروپای بیمار پیش از جنگ جهانی اول است.',
    'مرگ در ونیز': 'نوولای توماس مان از گوستاو فن آشن‌باخ، نویسنده پیر و منظم، است که در ونیز گرفتار شیفتگی نوجوانی زیبا می‌شود. مرگ در ونیز از هوس، نظم و فروپاشی هنرمند می‌گوید.',
    'گرسنگی': 'رمان کنوت هامسون از جوان نویسنده گرسنه‌ای در کریستیانیای نروژ است که از فقر و غرور رنج می‌برد. گرسنگی از نخستین رمان‌های جریان سیال ذهن و سرشار از شور و هذیان است.',
    'کافکا در کرانه': 'رمان هارگری موراکامی کافکا تامورا پانزده‌ساله است که از خانه می‌گریزد و پیرمردی به نام ناکاتا که با گربه‌ها سخن می‌گوید. کافکا در کرانه جهانی جادویی از گربه‌ها، جنگل و پیشگویی می‌سازد.',
    'چوب نروژی': 'رمان موراکامی از واتانابه جوان در توکیوی دهه شصت است که میان نائوکو سوگوار و میدوری پرشور سرگردان است. چوب نروژی روایتی لطیف از عشق، مرگ و بلوغ در ژاپن مدرن است.',
    '۱Q84': 'رمان موراکامی با آئومامه پرستار و تنگو نویسنده آغاز می‌شود که در توکیوی سال هزار و نهصد و هشتاد و چهار به جهانی موازی می‌لغزند. دو ماه در آسمان، رازی بزرگ و عشقی دیرینه این اثر را می‌سازد.',
    'تاریخ تمدن': 'جلد نخست تاریخ تمدن ویل دورانت از میراث مشرق‌زمین است؛ از مصر و بابل و هند و چین تا ایران باستان. دورانت تاریخ را با روایتی پرشور و انسان‌دوستانه برای خواننده عام بازگو می‌کند.',
    'لذت‌های فلسفه': 'لذت‌های فلسفه درآمدی دلپذیر از ویل دورانت بر اندیشه فیلسوفان بزرگ است. دورانت نشان می‌دهد فلسفه چگونه می‌تواند زندگی روزمره را روشن و فهمیدنی کند.',
    'داستان زندگی من': 'زندگی‌نامه هلن کلر، نویسنده نابینا و ناشنوا، از کودکی تا بزرگسالی است. او با یاری معلم وفادارش آن سالیوان از تاریکی و سکوت بیرون آمد و نماد اراده انسان شد.',
    'من مالالا هستم': 'زندگی‌نامه مالالا یوسف‌زای، دختر پاکستانی‌ای است که برای تحصیل دختران جنگید و هدف گلوله طالبان شد. مالالا از الهام‌بخش‌ترین روایت‌های مقاومت و آموزش در جهان امروز است.',
    'راه طولانی به سوی آزادی': 'زندگی‌نامه نلسون ماندلا از کودکی در روستای کونو تا بیست‌وهفت سال زندان و آزادی است. راه طولانی به سوی آزادی سند ایستادگی در برابر تبعیض نژادی و بخشش بزرگ او است.',
    'داستان آزمایش‌هایم با حقیقت': 'زندگی‌نامه مهاتما گاندی به قلم خودش است؛ از جوانی خجالتی تا رهبر استقلال هند. گاندی در این کتاب راه حقیقت و تجربه‌هایش در سیاست و سادگی زندگی را بازگو می‌کند.',
    'مده‌آ': 'تراژدی اوریپید از مده‌آ است؛ همسر سابق ژاسون که پس از خیانت او انتقامی هولناک از وی می‌گیرد. مده‌آ تصویر تکان‌دهنده زنی رانده و شورشی در برابر جهان مردسالار باستان است.',
    'دختر ناخدا': 'نوولای پوشکین از پیوتر گرینیف جوان و دختر ناخدا ماریا است که در شورش پوگاچف گرفتار می‌شوند. دختر ناخدا از زیباترین داستان‌های عاشقانه و تاریخی ادبیات روسیه است.',
    'یوگنی آنگین': 'منظومه معروف پوشکین از یوگنی آنگین، جوان بی‌اعتنا و تاتیانا عاشق‌پیشه، است. آنگین با رد عشق تاتیانا زندگی‌اش را تباه می‌کند؛ اثری که رمان منظوم روسیه را بنیان گذاشت.',
    'قهرمان زمان ما': 'نخستین رمان روان‌شناختی روسیه از په‌چورین است؛ افسر جوان و بدبین که از رنج دیگران لذت می‌برد و خود تباه است. قهرمان زمان ما از شاهکارهای لرمانتوف و ادبیات روسیه است.',
    'نفوس مرده': 'رمان گوگول از چیچیکوف، شیادی است که نفوس مرده دهقانان را به نام خود می‌خرد تا ثروتمند شود. نفوس مرده طنزی تلخ بر روسیه تزاری و بوروکراسی و طمع آدمی است.',
    'شنل': 'داستان گوگول از آکاکی آکاکیویچ، کارمند فروتن و دفتردار، است که آرزویش خریدن یک شنل نو است. شنل از تأثیرگذارترین داستان‌های روسی و سرچشمه واقع‌گرایی ادبی است.',
    'پدران و پسران': 'رمان تورگنیف از بازاروف جوان نیهیلیست و نسل پدران محافظه‌کارش است. پدران و پسران برخورد دو نسل و دو جهان‌بینی در روسیه در آستانه دگرگونی را روایت می‌کند.',
    'ابلوموف': 'رمان گونچاروف از ابلوموف تنبل و رؤیایی است که از تختش برنمی‌خیزد و زندگی را از دست می‌دهد. ابلوموف نماد رکود و خمودگی انسان و جامعه روسیه است.',
    'مادر': 'رمان ماکسیم گورکی از پاولف، کارگر جوانی است که زیر تأثیر مادرش به مبارزه انقلابی می‌رود. مادر از نخستین رمان‌های رئالیسم سوسیالیستی و الهام‌بخش جنبش‌های کارگری شد.',
    'چرم ساغری': 'رمان بالزاک از رافائل جوان است که چرم ساغری جادویی به دست می‌آورد و هر آرزویش بخشی از عمرش را کم می‌کند. چرم ساغری تمثیلی ماندگار از حرص و بهای جاه‌طلبی است.',
    'خانه متروک': 'رمان دیکنز از خانواده جارندیس و دعوای ارث بی‌پایان در دادگاه است که نسل‌ها را تباه می‌کند. خانه متروک تصویری گسترده از فساد قضایی و لندن ویکتوریایی است.',
    'شاهزاده و گدا': 'رمان مارک تواین از شاهزاده ادوارد و پسر فقیر تام کنتی است که جایشان را با هم عوض می‌کنند. شاهزاده و گدا داستانی دلنشین از عدالت و انسانیت برای نوجوانان و بزرگسالان است.',
    'خواهر کری': 'رمان درایزر از کری مایدا، دختر روستایی جاه‌طلبی است که در شیکاگوی بزرگ به بازیچه هوس مردان می‌شود. خواهر کری از نخستین رمان‌های واقع‌گرایانه آمریکا است.',
    'تراژدی آمریکایی': 'رمان درایزر از کلاید گریفیث است که میان عشق رابرتا و سونیا و رؤیای ثروت، به جنایتی هولناک دست می‌زند. تراژدی آمریکایی روایتی تلخ از جاه‌طلبی و رؤیای آمریکایی است.',
    'بابیت': 'رمان سینکلر لوئیس از جرج ببیت، دلال املاک میان‌مایه شهر گمشده، است که تقلید از همسایگان زندگی‌اش را می‌سازد. بابیت واژه استاندارد نقد زندگی پوچ بورژوازی شد.',
    'در راه': 'رمان کرولک از سال پارادایز و دین موریارتی در سفرهای بی‌قرار سراسر آمریکا است. در راه منشور نسل بیت و آزادی‌خواهی جوانان دهه پنجاه میلادی است.',
    'سلاخ‌خانه شماره پنج': 'رمان ونه‌گات از بیلی پیلگریم است که در جنگ جهانی دوم به‌صورت تصادفی در شهر درسدن اسیر می‌شود. سلاخ‌خانه شماره پنج آمیزه‌ای از طنز، علمی‌تخیلی و ضدجنگ است.',
    'تبصره ۲۲': 'رمان جوزف هلر از یوساریان، خلبان آمریکایی، است که در جزیره‌ای ایتالیایی دست‌وپا می‌زند و نظام دیوانه‌وار ارتش را به سخره می‌گیرد. تبصره ۲۲ نماد تله‌های بی‌منطق بوروکراسی است.',
    'فارنهایت ۴۵۱': 'رمان ری بردبری جامعه‌ای آینده‌نگر را نشان می‌دهد که در آن کتاب‌ها سوزانده می‌شوند و خواندن جرم است. فارنهایت ۴۵۱ هشداری ماندگار درباره سانسور و رسانه‌های پوچ است.',
    'سرود': 'نوولای آین رند از جوانی به نام برابری هفت است که در جامعه‌ای برابر و بی‌هویت زندگی می‌کند و خودی را کشف می‌کند. سرود ستایش فردیت در برابر جمع‌گرایی افراطی است.',
    'ما': 'رمان زامیاتین در دولت یکپارچه آینده می‌گذرد؛ جایی که انسان‌ها شماره دارند و ریاضی بر زندگی فرمان می‌راند. ما پیشگام رمان‌های ضدآرمان‌شهری و الهام‌بخش آثار بعدی بود.',
    'نام من سرخ': 'رمان پاموک در استانبول قرن شانزدهم می‌گذرد؛ نقاشان دربار قتل یک مینیاتوریست را پی می‌گیرند. نام من سرخ با راز و هنر و عشق، تصویری افسونگر از شرق و غرب می‌سازد.',
    'برف': 'رمان پاموک از شاعری به نام کاست که در شهر برفی قارص میان اسلام‌گرایان و سکولارها گرفتار شده است. برف از تنش‌های ترکیه مدرن و جست‌وجوی هویت سخن می‌گوید.',
    'موزه بی‌گناهی': 'رمان پاموک از کمال است که عشق وسواس‌گونه‌اش به فسون را در موزه‌ای از خاطرات گرد می‌آورد. موزه بی‌گناهی رمانی عاشقانه و سندی زنده از استانبول نیم‌قرن گذشته است.',
    'کوری': 'رمان ساراماگو از شهری می‌گوید که ناگهان همه مردمش کور می‌شوند و جامعه فرو می‌پاشد. کوری تمثیلی هولناک از بی‌مسئولیتی انسان و سقوط تمدن در برابر فاجعه است.',
    'بینایی': 'رمان ساراماگو ادامه کوری است؛ رأی‌دهندگان یک روزه هنگام انتخابات نابینا می‌شوند. بینایی هشداری سیاسی درباره دموکراسی و ترس حکومت‌ها از مردم است.',
    'خدای چیزهای کوچک': 'رمان آرونداتی روی از دوقلوهای خانواده‌ای در کرالای هند است که میان سنت و عشق و خشونت کاست‌ها پرسه می‌زنند. خدای چیزهای کوچک نخستین رمان انگلیسی‌زبان هند برنده بوکر است.',
    'شوهر آهو خانم': 'رمان علی‌محمد افغانی از آهو خانم، زن روستایی ساده و پرتحملی است که پس از ازدواج دوم شوهرش، زندگی‌اش دگرگون می‌شود. شوهر آهو خانم از نخستین رمان‌های فارسی و اثری جریان‌ساز در ادبیات معاصر است.',
    'دکتر نون زنش را بیشتر از مصدق دوست دارد': 'رمان شهرام رحیمیان از دکتر نون است، پزشک و دوست نزدیک دکتر مصدق که در کودتای بیست‌وهشت مرداد میان وفاداری به مصدق و عشق به همسرش مریم گرفتار است. اثری تاریخی و عاشقانه از روزهای پرآشوب ایران.',
    'من او': 'رمان رضا امیرخانی از علی، جوانی انقلابی، و مهتاب است که در تهران دهه‌های پرتلاطم زندگی می‌کنند. من او رمانی عاشقانه و اجتماعی از نسل‌های ایران معاصر است.',
    'قیدار': 'رمان رضا امیرخانی از قیدار، راننده کامیونی مؤمن و ساده‌دل، است که در جاده‌های ایران زندگی می‌کند. قیدار روایتی گرم از ایمان، عشق و سفر در ایران است.',
    'بامداد خمار': 'رمان فتانه حاج سیدجوادی از محبوبه، دختر اشرافی تهران قدیم، است که دل به رحیم، نجار جوان، می‌بازد و با خانواده‌اش درمی‌افتد. بامداد خمار از پرفروش‌ترین رمان‌های عامه‌پسند ایران است.',
    'آتش بدون دود': 'مجموعه رمان نادر ابراهیمی از سرزمین ترکمن و گالان و سولماز است که در برابر ظلم و استعمار می‌ایستند. آتش بدون دود حماسه‌ای پرشور از عشق و مقاومت در تاریخ ایران است.',
    'یک عاشقانه آرام': 'رمان نادر ابراهیمی از عاشقی آرام و نویسنده‌ای پرشور است که در نامه‌ها و یادداشت‌ها از عشق پاکش می‌نویسد. یک عاشقانه آرام از محبوب‌ترین رمان‌های عاشقانه فارسی است.',
    'چهل نامه کوتاه به همسرم': 'چهل نامه کوتاه به همسرم مجموعه نامه‌های عاشقانه نادر ابراهیمی به همسرش است؛ نامه‌هایی کوتاه و پرشور از زندگی، عشق و اندیشه. سبک نامه‌نگاری آن در ادبیات معاصر فارسی ماندگار شد.',
    'کیم': 'رمان کیپلینگ از کیم، پسر یتیم ایرلندی در هند تحت استعمار، است که به جاسوس بدل می‌شود و با راهبی بزرگ سفر می‌کند. کیم تصویری زنده از هند رنگارنگ قرن نوزدهم است.',
    'رابینسون کروزوئه': 'رمان دنیل دفو از رابینسون کروزوئه است که پس از غرق‌شدن کشتی‌اش بیست‌وهشت سال در جزیره‌ای دورافتاده تنها زندگی می‌کند. این اثر الگوی نخستین رمان ماجراجویی مدرن است.',
    'دون کیشوت': 'رمان سروانتس از دون کیشوت پیر و سانچو پانزا است که با رؤیای جوانمردی به جنگ آسیاب‌های بادی می‌روند. دون کیشوت بنیان‌گذار رمان مدرن و بزرگ‌ترین اثر ادبیات اسپانیایی است.',
    'کاندید': 'رمان فلسفی ولتر کاندید جوانی است که خوش‌بینی ساده‌لوحانه‌اش در جهان پر از جنگ و زلزله می‌شکند. کاندید طنزی تند بر خوش‌بینی فلسفی و کلیسا و قدرت است.',
    'امیل': 'رساله تربیتی روسو از پرورش کودکی به نام امیل است که باید آزاد و دور از فساد جامعه بزرگ شود. امیل از بنیادهای آموزش مدرن و اندیشه آزادی‌خواهی است.',
    'قرارداد اجتماعی': 'رساله روسو درباره قرارداد اجتماعی و اراده عمومی است؛ انسان‌ها با قرارداد بر خود حکومت می‌کنند. قرارداد اجتماعی از مبنای دموکراسی مدرن و انقلاب فرانسه بود.',
    'روح القوانین': 'رساله منتسکیو درباره روح قوانین و جدایی قوا است؛ آزادی با توازن قدرت‌ها حفظ می‌شود. روح القوانین از پایه‌های اندیشه قانون اساسی و دموکراسی غرب است.',
    'داستان فلسفه': 'درآمد برایان مگی بر تاریخ فلسفه غرب از یونان باستان تا امروز است. داستان فلسفه با زبانی روشن، پرسش‌های بزرگ فیلسوفان را برای خواننده عام بازگو می‌کند.',
    'دو قرن سکوت': 'اثر تاریخی عبدالحسین زرین‌کوب از سرگذشت ایران در دو قرن نخست پس از حمله عرب تا ظهور طاهریان است. دو قرن سکوت نشان می‌دهد چگونه ایرانیان هویت و زبان خود را حفظ کردند.',
    'کارنامه اسلام': 'اثر عبدالحسین زرین‌کوب درباره نقش ایرانیان در تمدن اسلامی است؛ از وزیران و دانشمندان تا شاعران. کارنامه اسلام پاسداشت سهم ایران در فرهنگ جهانی اسلام است.',
    'آغاز کنید': 'کتاب ست گادین درباره جرئت شروع‌کردن و شکستن ترس از آغاز است؛ بی‌آنکه منتظر اجازه یا شرایط کامل باشیم، کاری را آغاز کنیم که همیشه می‌خواستیم. گادین نشان می‌دهد شروع واقعی، پرش به ناشناخته و پذیرش خطر است، نه برنامه‌ریزی بی‌پایان.',
    'تمرین عملی ورزش‌ها': 'راهنمای قدیمی اد جیمز برای تمرین رشته‌های گوناگون ورزشی است؛ از دو و پیاده‌روی و قایقرانی تا کشتی و بوکس و پرش. نویسنده روش تمرین، خوراک و نظم روزانه ورزشکار را با جدول اندازه‌گیری بدن توضیح می‌دهد؛ سندی از آغاز ورزش سازمان‌یافته در قرن نوزدهم.',
  };
  function catalogAll() {
    const pack = (src, isFree) => ({
      t: src.t, a: src.a || '', c: src.c, p: src.p || 0,
      l: WIKI_COVERS[src.t] ? 'عکس و خلاصه از ویکی‌پدیا' : (src.l || 'معرفی و لینک ویکی‌پدیا'),
      d: src.d || '', s: isFree ? freeSteps(src.c, src.t) : (src.s || []),
      sum: WIKI_SUMS[src.t] || SUMS2[src.t] || (isFree ? FREE_SUMS[src.id] : BOOK_SUMS[src.t]) || src.d || 'خلاصه کامل این کتاب هنوز در برنامه نوشته نشده است. معرفی و متن کامل کتاب را در صفحه ویکی‌پدیای آن بخوان.',
      cov: WIKI_COVERS[src.t] || '',
      wikipage: WIKI_LINKS[src.t] || wikiFaUrl(src.t),
    });
    const seenTitles = new Set();
    const base = BOOK_CATALOG.map(b => pack(b, false)).concat(FREE_BOOKS.map(f => pack(f, true)));
    base.forEach(b => seenTitles.add(b.t));
    return base.concat(LIGHT_BOOKS.filter(x => !seenTitles.has(x.t)).map(x => pack(x, false)));
  }
  const LIGHT_BOOKS = [{"t": "هفت عادت مردمان مؤثر", "a": "استیون کاوی", "c": "growth"}, {"t": "جادوی فکر بزرگ", "a": "دیوید شوارتز", "c": "growth"}, {"t": "قدرت ذهن ناخودآگاه", "a": "ژوزف مورفی", "c": "growth"}, {"t": "نگرش همه‌چیز است", "a": "جف کلر", "c": "growth"}, {"t": "چه کسی پنیر مرا جابه‌جا کرد؟", "a": "اسپنسر جانسون", "c": "growth"}, {"t": "مدیر یک دقیقه‌ای", "a": "کنت بلانچارد", "c": "growth"}, {"t": "هنر ظریف بی‌خیالی", "a": "مارک منسن", "c": "growth"}, {"t": "عادت‌های کوچک", "a": "بی‌جی فوگ", "c": "growth"}, {"t": "شجاعت کامل نبودن", "a": "ایچیرو کیشیمی", "c": "growth"}, {"t": "قدرت نامحدود", "a": "آنتونی رابینز", "c": "growth"}, {"t": "بیداری غول درون", "a": "آنتونی رابینز", "c": "growth"}, {"t": "قانون ۸۰/۲۰", "a": "ریچارد کخ", "c": "growth"}, {"t": "اصل پیتر", "a": "لاورنس پیتر", "c": "growth"}, {"t": "اصل پارکینسون", "a": "سیریل پارکینسون", "c": "growth"}, {"t": "بازی درونی تنیس", "a": "تیموتی گالوی", "c": "growth"}, {"t": "بازی درونی گلف", "a": "تیموتی گالوی", "c": "growth"}, {"t": "مدل‌های ذهنی", "a": "شین پریش", "c": "growth"}, {"t": "یادگیری فوق‌العاده", "a": "اسکات یانگ", "c": "growth"}, {"t": "مثل یک هنرمند بدزد", "a": "آستین کلئون", "c": "growth"}, {"t": "کارت را نشان بده", "a": "آستین کلئون", "c": "growth"}, {"t": "ادامه بده", "a": "آستین کلئون", "c": "growth"}, {"t": "تفکر جانبی", "a": "ادوارد دو بونو", "c": "growth"}, {"t": "شش کلاه تفکر", "a": "ادوارد دو بونو", "c": "growth"}, {"t": "طراحی زندگی‌ات", "a": "بیل برنت", "c": "growth"}, {"t": "جادوی نظم", "a": "ماری کوندو", "c": "growth"}, {"t": "معجزه شکرگزاری", "a": "راندا برن", "c": "growth"}, {"t": "قدرت", "a": "راندا برن", "c": "growth"}, {"t": "قهرمان", "a": "راندا برن", "c": "growth"}, {"t": "اولین کارها را اول انجام بده", "a": "استیون کاوی", "c": "growth"}, {"t": "رهبری بر پایه اصول", "a": "استیون کاوی", "c": "growth"}, {"t": "هفت عادت خانواده‌های مؤثر", "a": "استیون کاوی", "c": "growth"}, {"t": "رهبر بی‌عنوان", "a": "رابین شارما", "c": "growth"}, {"t": "قدیس، موج‌سوار و مدیر عامل", "a": "رابین شارما", "c": "growth"}, {"t": "ساختن برای ماندن", "a": "جیم کالینز", "c": "growth"}, {"t": "عالی تا ابد", "a": "جیم کالینز", "c": "growth"}, {"t": "مدیر اثربخش", "a": "پیتر دراکر", "c": "growth"}, {"t": "نوآوری و کارآفرینی", "a": "پیتر دراکر", "c": "growth"}, {"t": "مدیریت", "a": "پیتر دراکر", "c": "growth"}, {"t": "مدیریت آینده", "a": "پیتر دراکر", "c": "growth"}, {"t": "چالش مدیریت", "a": "پیتر دراکر", "c": "growth"}, {"t": "مدیریت خود", "a": "پیتر دراکر", "c": "growth"}, {"t": "قدرت اراده", "a": "روی باومایستر", "c": "growth"}, {"t": "تفکر، سریع و کند", "a": "دنیل کانمن", "c": "psych"}, {"t": "جریان", "a": "میهای چیک‌سنت‌میهای", "c": "psych"}, {"t": "هوش هیجانی", "a": "دنیل گلمن", "c": "psych"}, {"t": "هوش اجتماعی", "a": "دنیل گلمن", "c": "psych"}, {"t": "ذهنیت", "a": "کارول دوک", "c": "psych"}, {"t": "نفوذ", "a": "رابرت چالدینی", "c": "psych"}, {"t": "بازی‌هایی که مردم بازی می‌کنند", "a": "اریک برن", "c": "psych"}, {"t": "انسان و سمبول‌هایش", "a": "کارل یونگ", "c": "psych"}, {"t": "خاطرات، رؤیاها، اندیشه‌ها", "a": "کارل یونگ", "c": "psych"}, {"t": "چهار کهن‌الگو", "a": "کارل یونگ", "c": "psych"}, {"t": "روان‌شناسی دین", "a": "کارل یونگ", "c": "psych"}, {"t": "پاسخ به ایوب", "a": "کارل یونگ", "c": "psych"}, {"t": "تفسیر رؤیا", "a": "زیگموند فروید", "c": "psych"}, {"t": "توتم و تابو", "a": "زیگموند فروید", "c": "psych"}, {"t": "آینده یک پندار", "a": "زیگموند فروید", "c": "psych"}, {"t": "تمدن و ناخرسندی‌های آن", "a": "زیگموند فروید", "c": "psych"}, {"t": "سه مقاله در باب نظریه جنسی", "a": "زیگموند فروید", "c": "psych"}, {"t": "موسی و یکتاپرستی", "a": "زیگموند فروید", "c": "psych"}, {"t": "روان‌پاتولوژی زندگی روزمره", "a": "زیگموند فروید", "c": "psych"}, {"t": "شناخت طبیعت انسان", "a": "آلفرد آدلر", "c": "psych"}, {"t": "علم زندگی", "a": "آلفرد آدلر", "c": "psych"}, {"t": "هنر بودن", "a": "اریش فروم", "c": "psych"}, {"t": "هنر عشق ورزیدن", "a": "اریش فروم", "c": "psych"}, {"t": "گریز از آزادی", "a": "اریش فروم", "c": "psych"}, {"t": "جامعه سالم", "a": "اریش فروم", "c": "psych"}, {"t": "انسان برای خود", "a": "اریش فروم", "c": "psych"}, {"t": "داشتن یا بودن", "a": "اریش فروم", "c": "psych"}, {"t": "کودکی، جوانی و جامعه", "a": "اریک اریکسون", "c": "psych"}, {"t": "هویت، جوانی و بحران", "a": "اریک اریکسون", "c": "psych"}, {"t": "رفتارگرایی", "a": "جان واتسون", "c": "psych"}, {"t": "ورای آزادی و کرامت", "a": "بی. اف. اسکینر", "c": "psych"}, {"t": "والدن دو", "a": "بی. اف. اسکینر", "c": "psych"}, {"t": "یادگیری اجتماعی", "a": "آلبرت بندورا", "c": "psych"}, {"t": "خودکارآمدی", "a": "آلبرت بندورا", "c": "psych"}, {"t": "انگیزش و شخصیت", "a": "آبراهام مزلو", "c": "psych"}, {"t": "به سوی روان‌شناسی بودن", "a": "آبراهام مزلو", "c": "psych"}, {"t": "انسان در جستجوی خود", "a": "رولو می", "c": "psych"}, {"t": "عشق و اراده", "a": "رولو می", "c": "psych"}, {"t": "شجاعت خلاقیت", "a": "رولو می", "c": "psych"}, {"t": "روان‌درمانی اگزیستانسیال", "a": "اروین یالوم", "c": "psych"}, {"t": "واقعیت‌درمانی", "a": "ویلیام گلاسر", "c": "psych"}, {"t": "درمان مراجع‌محور", "a": "کارل راجرز", "c": "psych"}, {"t": "انسان شدن", "a": "کارل راجرز", "c": "psych"}, {"t": "گشتالت‌درمانی", "a": "فریتس پرلز", "c": "psych"}, {"t": "سیاست خانواده", "a": "رونالد لائینگ", "c": "psych"}, {"t": "شادمانی واقعی", "a": "مارتین سلیگمن", "c": "psych"}, {"t": "شکوفایی", "a": "مارتین سلیگمن", "c": "psych"}, {"t": "درماندگی آموخته‌شده", "a": "مارتین سلیگمن", "c": "psych"}, {"t": "خوش‌بینی آموخته‌شده", "a": "مارتین سلیگمن", "c": "psych"}, {"t": "خلاقیت", "a": "میهای چیک‌سنت‌میهای", "c": "psych"}, {"t": "هنر تفکر روشن", "a": "رولف دوبلی", "c": "psych"}, {"t": "ذهن چگونه کار می‌کند", "a": "استیون پینکر", "c": "psych"}, {"t": "لوح سفید", "a": "استیون پینکر", "c": "psych"}, {"t": "عقلانیت", "a": "استیون پینکر", "c": "psych"}, {"t": "هیجان‌های آشکار", "a": "پل اکمن", "c": "psych"}, {"t": "دروغ‌هایی که می‌گوییم", "a": "پل اکمن", "c": "psych"}, {"t": "هوش‌های چندگانه", "a": "هاوارد گاردنر", "c": "psych"}, {"t": "زیست‌شناسی باور", "a": "بروس لیپتون", "c": "psych"}, {"t": "فراطبیعی شدن", "a": "جو دیسپنزا", "c": "psych"}, {"t": "روان‌شناسی رنگ‌ها", "a": "اوا هلر", "c": "psych"}, {"t": "چگونه شاد باشیم", "a": "سونیا لیوبومیرسکی", "c": "psych"}, {"t": "درمان شناختی رفتاری", "a": "جودیت بک", "c": "psych"}, {"t": "حس خوب", "a": "دیوید برنز", "c": "psych"}, {"t": "وقتی اضطراب حمله می‌کند", "a": "دیوید برنز", "c": "psych"}, {"t": "عقل، احساس و رفتار", "a": "آلبرت الیس", "c": "psych"}, {"t": "درمان شناختی و اختلالات هیجانی", "a": "آرون بک", "c": "psych"}, {"t": "روان‌شناسی اجتماعی", "a": "الیوت آرونسون", "c": "psych"}, {"t": "انسان اجتماعی", "a": "الیوت آرونسون", "c": "psych"}, {"t": "سرسختی", "a": "آنجلا داکورث", "c": "psych"}, {"t": "شش ستون عزت نفس", "a": "ناتانیل برندن", "c": "psych"}, {"t": "روان‌شناسی عزت نفس", "a": "ناتانیل برندن", "c": "psych"}, {"t": "۱۲ قانون زندگی", "a": "جردن پیترسون", "c": "psych"}, {"t": "فراتر از نظم", "a": "جردن پیترسون", "c": "psych"}, {"t": "نقشه‌های معنا", "a": "جردن پیترسون", "c": "psych"}, {"t": "مغز زنان", "a": "لوآن بریزندین", "c": "psych"}, {"t": "مغز مردان", "a": "لوآن بریزندین", "c": "psych"}, {"t": "اصول روان‌شناسی", "a": "ویلیام جیمز", "c": "psych"}, {"t": "تنوع تجربه دینی", "a": "ویلیام جیمز", "c": "psych"}, {"t": "پدیدارشناسی ادراک", "a": "موریس مرلوپونتی", "c": "psych"}, {"t": "روان‌شناسی هوش", "a": "ژان پیاژه", "c": "psych"}, {"t": "بازی و واقعیت", "a": "دونالد وینیکات", "c": "psych"}, {"t": "روان‌شناسی تکاملی", "a": "دیوید باس", "c": "psych"}, {"t": "زمین تازه", "a": "اکهارت توله", "c": "calm"}, {"t": "سخن گفتن سکوت", "a": "اکهارت توله", "c": "calm"}, {"t": "چهار میثاق", "a": "دون میگوئل روئیز", "c": "calm"}, {"t": "پنجمین میثاق", "a": "دون خوزه روئیز", "c": "calm"}, {"t": "تائو ته چینگ", "a": "لائوتزو", "c": "calm"}, {"t": "هنر ذن و تیراندازی با کمان", "a": "اوگن هریگل", "c": "calm"}, {"t": "ذن و هنر مراقبت از موتورسیکلت", "a": "رابرت پیرسیگ", "c": "calm"}, {"t": "سیذارتا", "a": "هرمان هسه", "c": "calm"}, {"t": "دمیان", "a": "هرمان هسه", "c": "calm"}, {"t": "نارسیس و گولدموند", "a": "هرمان هسه", "c": "calm"}, {"t": "سفر به شرق", "a": "هرمان هسه", "c": "calm"}, {"t": "هرجا بروی همان‌جایی", "a": "جان کابات-زین", "c": "calm"}, {"t": "سکوت", "a": "ارلینگ کاگه", "c": "calm"}, {"t": "هنر خوشحالی", "a": "دالایی لاما", "c": "calm"}, {"t": "رهایی از دانسته‌ها", "a": "جیدو کریشنامورتی", "c": "calm"}, {"t": "ایکیگای", "a": "هکتور گارسیا", "c": "calm"}, {"t": "وابی‌سابی", "a": "لئونارد کورن", "c": "calm"}, {"t": "صلح در هر قدم", "a": "تیک نات هان", "c": "calm"}, {"t": "معجزه ذهن‌آگاهی", "a": "تیک نات هان", "c": "calm"}, {"t": "قلب آموزه‌های بودا", "a": "تیک نات هان", "c": "calm"}, {"t": "وقتی اوضاع از هم می‌پاشد", "a": "پما چودرون", "c": "calm"}, {"t": "شروع از جایی که هستی", "a": "پما چودرون", "c": "calm"}, {"t": "گفتگو با خدا", "a": "نیل دونالد والش", "c": "calm"}, {"t": "دوستی با خدا", "a": "نیل دونالد والش", "c": "calm"}, {"t": "بازگشت به عشق", "a": "مریان ویلیامسون", "c": "calm"}, {"t": "زندگی‌ات را شفا بده", "a": "لوئیز هی", "c": "calm"}, {"t": "قدرت درون تو", "a": "لوئیز هی", "c": "calm"}, {"t": "قلمرو اشتباهات شما", "a": "وین دایر", "c": "calm"}, {"t": "قدرت قصد", "a": "وین دایر", "c": "calm"}, {"t": "شجاعت", "a": "اوشو", "c": "calm"}, {"t": "بلوغ", "a": "اوشو", "c": "calm"}, {"t": "عشق، آزادی و تنهایی", "a": "اوشو", "c": "calm"}, {"t": "اتوبیوگرافی یک یوگی", "a": "پاراماهانسا یوگاناندا", "c": "calm"}, {"t": "سفر روح", "a": "مایکل نیوتن", "c": "calm"}, {"t": "سرنوشت روح", "a": "مایکل نیوتن", "c": "calm"}, {"t": "زندگی پس از زندگی", "a": "ریموند مودی", "c": "calm"}, {"t": "منطق‌الطیر", "a": "عطار نیشابوری", "c": "calm"}, {"t": "تذکرةالاولیا", "a": "عطار نیشابوری", "c": "calm"}, {"t": "اسرارنامه", "a": "عطار نیشابوری", "c": "calm"}, {"t": "الهی‌نامه", "a": "عطار نیشابوری", "c": "calm"}, {"t": "هفت اورنگ", "a": "عبدالرحمان جامی", "c": "calm"}, {"t": "گلشن راز", "a": "شیخ محمود شبستری", "c": "calm"}, {"t": "فتوحات مکیه", "a": "ابن عربی", "c": "calm"}, {"t": "فصوص الحکم", "a": "ابن عربی", "c": "calm"}, {"t": "کیمیای سعادت", "a": "ابوحامد غزالی", "c": "calm"}, {"t": "احیاء علوم‌الدین", "a": "ابوحامد غزالی", "c": "calm"}, {"t": "تهافت الفلاسفه", "a": "ابوحامد غزالی", "c": "calm"}, {"t": "اخلاق ناصری", "a": "خواجه نصیرالدین طوسی", "c": "calm"}, {"t": "جاناتان مرغ دریایی", "a": "ریچارد باخ", "c": "calm"}, {"t": "پدر پولدار پدر فقیر", "a": "رابرت کیوساکی", "c": "money"}, {"t": "بیندیشید و ثروتمند شوید", "a": "ناپلئون هیل", "c": "money"}, {"t": "ثروتمندترین مرد بابل", "a": "جرج کلاسون", "c": "money"}, {"t": "راز", "a": "راندا برن", "c": "money"}, {"t": "روان‌شناسی پول", "a": "مورگان هاوزل", "c": "money"}, {"t": "از خوب به عالی", "a": "جیم کالینز", "c": "money"}, {"t": "استارتاپ ناب", "a": "اریک ریس", "c": "money"}, {"t": "این بازاریابی است", "a": "ست گادین", "c": "money"}, {"t": "همه بازاریابیم", "a": "ست گادین", "c": "money"}, {"t": "گاو بنفش", "a": "ست گادین", "c": "money"}, {"t": "قبیله", "a": "ست گادین", "c": "money"}, {"t": "آغاز کنید", "a": "ست گادین", "c": "money"}, {"t": "روش اسپین", "a": "نیل راکهام", "c": "money"}, {"t": "ثروت ملت‌ها", "a": "آدام اسمیت", "c": "money"}, {"t": "نظریه عمومی اشتغال", "a": "جان مینارد کینز", "c": "money"}, {"t": "سرمایه", "a": "کارل مارکس", "c": "money"}, {"t": "پول: بر بازی مسلط شوید", "a": "تونی رابینز", "c": "money"}, {"t": "سرمایه‌گذار باهوش", "a": "بنجامین گراهام", "c": "money"}, {"t": "سهام عادی، سودهای غیرعادی", "a": "فیلیپ فیشر", "c": "money"}, {"t": "نابهنجاری قابل پیش‌بینی", "a": "دن اریلی", "c": "money"}, {"t": "حقیقت درباره ناصادقی", "a": "دن اریلی", "c": "money"}, {"t": "فروش چالشی", "a": "متیو دیکسون", "c": "money"}, {"t": "نقشه بازاریابی یک‌صفحه‌ای", "a": "آلن دیب", "c": "money"}, {"t": "مبانی بازاریابی", "a": "فیلیپ کاتلر", "c": "money"}, {"t": "استراتژی اقیانوس آبی", "a": "دبلیو. چان کیم", "c": "money"}, {"t": "طراحی مدل کسب‌وکار", "a": "الکساندر استروالدر", "c": "money"}, {"t": "استراتژی رقابتی", "a": "مایکل پورتر", "c": "money"}, {"t": "مزیت رقابتی", "a": "مایکل پورتر", "c": "money"}, {"t": "شرکت یک‌نفره", "a": "پل جارویس", "c": "money"}, {"t": "صفر تا یک", "a": "پیتر تیل", "c": "money"}, {"t": "جنگ بازاریابی", "a": "ال ریس و جک تروت", "c": "money"}, {"t": "جایگاه‌یابی", "a": "ال ریس و جک تروت", "c": "money"}, {"t": "افسانه کارآفرینی", "a": "مایکل گربر", "c": "money"}, {"t": "معامله در منطقه", "a": "مارک داگلاس", "c": "money"}, {"t": "ذهن میلیونر", "a": "توماس استنلی", "c": "money"}, {"t": "همسایه میلیونر", "a": "توماس استنلی", "c": "money"}, {"t": "تلنگر", "a": "ریچارد تیلر و کس سانستین", "c": "money"}, {"t": "اقتصاد", "a": "گریگوری منکیو", "c": "money"}, {"t": "جهان تخت است", "a": "توماس فریدمن", "c": "money"}, {"t": "لکسوس و درخت زیتون", "a": "توماس فریدمن", "c": "money"}, {"t": "مدرسه کسب‌وکار", "a": "رابرت کیوساکی", "c": "money"}, {"t": "کار عمیق", "a": "کال نیوپورت", "c": "focus"}, {"t": "ضروری‌گرایی", "a": "گرگ مک‌کیون", "c": "focus"}, {"t": "مینیمالیسم دیجیتال", "a": "کال نیوپورت", "c": "focus"}, {"t": "تمرکز", "a": "دنیل گلمن", "c": "focus"}, {"t": "قدرت تمرکز", "a": "جک کنفیلد", "c": "focus"}, {"t": "تنها یک چیز", "a": "گری کلر", "c": "focus"}, {"t": "چهار هزار هفته", "a": "الیور برکمن", "c": "focus"}, {"t": "هفته کاری چهارساعته", "a": "تیموتی فریس", "c": "focus"}, {"t": "انضباط برابر آزادی", "a": "جاکو ویلینک", "c": "focus"}, {"t": "به انجام رساندن کارها", "a": "دیوید آلن", "c": "focus"}, {"t": "چنان خوب باش که نتوانند نادیده‌ات بگیرند", "a": "کال نیوپورت", "c": "focus"}, {"t": "چگونه دوست پیدا کنیم و بر مردم اثر بگذاریم", "a": "دیل کارنگی", "c": "relations"}, {"t": "آیین سخنرانی", "a": "دیل کارنگی", "c": "relations"}, {"t": "ارتباط بدون خشونت", "a": "مارشال روزنبرگ", "c": "relations"}, {"t": "پنج زبان عشق", "a": "گری چاپمن", "c": "relations"}, {"t": "مردان مریخی، زنان ونوسی", "a": "جان گری", "c": "relations"}, {"t": "زبان بدن", "a": "آلن پیز", "c": "relations"}, {"t": "بدن سخن می‌گوید", "a": "آلن پیز", "c": "relations"}, {"t": "رسیدن به آری", "a": "راجر فیشر", "c": "relations"}, {"t": "هرگز سازش نکنید", "a": "کریس واس", "c": "relations"}, {"t": "گفتگوهای دشوار", "a": "داگلاس استون", "c": "relations"}, {"t": "عشق هرگز کافی نیست", "a": "آرون بک", "c": "relations"}, {"t": "سخنرانی عمومی به سبک تد", "a": "کریس اندرسون", "c": "relations"}, {"t": "قدرت حضور", "a": "امی کادی", "c": "relations"}, {"t": "سرعت اعتماد", "a": "استیون کاوی", "c": "relations"}, {"t": "۴۸ قانون قدرت", "a": "رابرت گرین", "c": "relations"}, {"t": "هنر اغواگری", "a": "رابرت گرین", "c": "relations"}, {"t": "بازی", "a": "نیل اشتراوس", "c": "relations"}, {"t": "نه گفتن بدون احساس گناه", "a": "مانوئل اسمیت", "c": "relations"}, {"t": "مرزها", "a": "هنری کلاود", "c": "relations"}, {"t": "هفت اصل موفقیت در ازدواج", "a": "جان گاتمن", "c": "relations"}, {"t": "آدم‌های سمی", "a": "لیلیان گلاس", "c": "relations"}, {"t": "۳۳ استراتژی جنگ", "a": "رابرت گرین", "c": "growth"}, {"t": "قانون پنجاهم", "a": "رابرت گرین", "c": "growth"}, {"t": "استادی", "a": "رابرت گرین", "c": "growth"}, {"t": "قوانین طبیعت انسان", "a": "رابرت گرین", "c": "growth"}, {"t": "قانون ده برابر", "a": "گرانت کاردون", "c": "growth"}, {"t": "نمی‌توانی مرا بشکنی", "a": "دیوید گاگینز", "c": "growth"}, {"t": "صبح معجزه‌آسا", "a": "حل ال‌رود", "c": "growth"}, {"t": "پنجمین فرمان", "a": "پیتر سنگه", "c": "growth"}, {"t": "محرک", "a": "دنیل پینک", "c": "growth"}, {"t": "وقتی", "a": "دنیل پینک", "c": "growth"}, {"t": "در جستجوی برتری", "a": "تام پیترز", "c": "growth"}, {"t": "برنده شدن", "a": "جک ولچ", "c": "growth"}, {"t": "آیاکوکا", "a": "لی آیاکوکا", "c": "growth"}, {"t": "ساخته‌شده در آمریکا", "a": "سام والتون", "c": "growth"}, {"t": "ماجرای مک‌دونالد", "a": "ری کراک", "c": "growth"}, {"t": "زندگی و کار من", "a": "هنری فورد", "c": "growth"}, {"t": "طراحی برای دنیای واقعی", "a": "ویکتور پاپانک", "c": "growth"}, {"t": "ضدشکننده", "a": "نسیم طالب", "c": "growth"}, {"t": "قوی سیاه", "a": "نسیم طالب", "c": "growth"}, {"t": "پوستی در بازی", "a": "نسیم طالب", "c": "growth"}, {"t": "هنر خوب زیستن", "a": "رولف دوبلی", "c": "growth"}, {"t": "نیمه تاریک وجود", "a": "دبی فورد", "c": "growth"}, {"t": "هدیه", "a": "اسپنسر جانسون", "c": "growth"}, {"t": "قله‌ها و دره‌ها", "a": "اسپنسر جانسون", "c": "growth"}, {"t": "دایرةالمعارف نوین بدن‌سازی", "a": "آرنولد شوارتزنگر", "c": "sport"}, {"t": "چرا می‌خوابیم", "a": "متیو واکر", "c": "sport"}, {"t": "قدرت خواب", "a": "شاون استیونسون", "c": "sport"}, {"t": "در دفاع از غذا", "a": "مایکل پولان", "c": "sport"}, {"t": "معمای همه‌چیزخوار", "a": "مایکل پولان", "c": "sport"}, {"t": "نمک، چربی، اسید، گرما", "a": "سامین نوزرات", "c": "sport"}, {"t": "زاده‌شده برای دویدن", "a": "کریستوفر مک‌دوگال", "c": "sport"}, {"t": "انسان خردمند", "a": "یووال نوح هراری", "c": "tech"}, {"t": "انسان خداگونه", "a": "یووال نوح هراری", "c": "tech"}, {"t": "۲۱ درس برای قرن بیست‌ویکم", "a": "یووال نوح هراری", "c": "tech"}, {"t": "زندگی ۳٫۰", "a": "مکس تگمارک", "c": "tech"}, {"t": "فیزیک آینده", "a": "میکیو کاکو", "c": "tech"}, {"t": "آینده ذهن", "a": "میکیو کاکو", "c": "tech"}, {"t": "جهان‌های موازی", "a": "میکیو کاکو", "c": "tech"}, {"t": "تکینگی نزدیک است", "a": "ری کرزویل", "c": "tech"}, {"t": "عصر ماشین‌های معنوی", "a": "ری کرزویل", "c": "tech"}, {"t": "هوش مصنوعی: رویکردی نوین", "a": "استوارت راسل", "c": "tech"}, {"t": "زندگی دیجیتال", "a": "نیکلاس نگروپونته", "c": "tech"}, {"t": "انقلاب صنعتی چهارم", "a": "کلاوس شواب", "c": "tech"}, {"t": "تاریخچه مختصر زمان", "a": "استیون هاوکینگ", "c": "tech"}, {"t": "جهان در پوست گردو", "a": "استیون هاوکینگ", "c": "tech"}, {"t": "طرح بزرگ", "a": "استیون هاوکینگ", "c": "tech"}, {"t": "ژن خودخواه", "a": "ریچارد داوکینز", "c": "tech"}, {"t": "ساعت‌ساز کور", "a": "ریچارد داوکینز", "c": "tech"}, {"t": "ایلان ماسک", "a": "اشلی ونس", "c": "tech"}, {"t": "استیو جابز", "a": "والتر آیزاکسون", "c": "tech"}, {"t": "نوآوران", "a": "والتر آیزاکسون", "c": "tech"}, {"t": "اینشتین", "a": "والتر آیزاکسون", "c": "tech"}, {"t": "لئوناردو داوینچی", "a": "والتر آیزاکسون", "c": "tech"}, {"t": "جهان ظریف", "a": "برایان گرین", "c": "tech"}, {"t": "پنهان‌ترین واقعیت", "a": "برایان گرین", "c": "tech"}, {"t": "تا پایان زمان", "a": "برایان گرین", "c": "tech"}, {"t": "بافت کیهان", "a": "برایان گرین", "c": "tech"}, {"t": "کیهان", "a": "کارل ساگان", "c": "tech"}, {"t": "دنیای پر از شیاطین", "a": "کارل ساگان", "c": "tech"}, {"t": "نقطه آبی کمرنگ", "a": "کارل ساگان", "c": "tech"}, {"t": "جنگ دنیاها", "a": "اچ. جی. ولز", "c": "tech"}, {"t": "ماشین زمان", "a": "اچ. جی. ولز", "c": "tech"}, {"t": "مرد نامرئی", "a": "اچ. جی. ولز", "c": "tech"}, {"t": "جزیره دکتر مورو", "a": "اچ. جی. ولز", "c": "tech"}, {"t": "پیامبر", "a": "جبران خلیل جبران", "c": "self"}, {"t": "بال‌های شکسته", "a": "جبران خلیل جبران", "c": "self"}, {"t": "سرگردان", "a": "جبران خلیل جبران", "c": "self"}, {"t": "باغ پیامبر", "a": "جبران خلیل جبران", "c": "self"}, {"t": "شازده کوچولو", "a": "آنتوان دو سنت اگزوپری", "c": "self"}, {"t": "باد، شن و ستاره", "a": "آنتوان دو سنت اگزوپری", "c": "self"}, {"t": "زمین انسان‌ها", "a": "آنتوان دو سنت اگزوپری", "c": "self"}, {"t": "پست جنوب", "a": "آنتوان دو سنت اگزوپری", "c": "self"}, {"t": "وقتی نیچه گریست", "a": "اروین یالوم", "c": "self"}, {"t": "مامان و معنای زندگی", "a": "اروین یالوم", "c": "self"}, {"t": "تخت روان‌پزشکی", "a": "اروین یالوم", "c": "self"}, {"t": "درمان شوپنهاور", "a": "اروین یالوم", "c": "self"}, {"t": "خیره به خورشید", "a": "اروین یالوم", "c": "self"}, {"t": "مسئله اسپینوزا", "a": "اروین یالوم", "c": "self"}, {"t": "هنر درمان", "a": "اروین یالوم", "c": "self"}, {"t": "بار هستی", "a": "میلان کوندرا", "c": "self"}, {"t": "شوخی", "a": "میلان کوندرا", "c": "self"}, {"t": "زندگی جای دیگری است", "a": "میلان کوندرا", "c": "self"}, {"t": "جاودانگی", "a": "میلان کوندرا", "c": "self"}, {"t": "هویت", "a": "میلان کوندرا", "c": "self"}, {"t": "کندی", "a": "میلان کوندرا", "c": "self"}, {"t": "بیگانه", "a": "آلبر کامو", "c": "self"}, {"t": "افسانه سیزیف", "a": "آلبر کامو", "c": "self"}, {"t": "سقوط", "a": "آلبر کامو", "c": "self"}, {"t": "انسان شورشی", "a": "آلبر کامو", "c": "self"}, {"t": "مرگ خوش", "a": "آلبر کامو", "c": "self"}, {"t": "دنیای سوفی", "a": "یوستین گوردر", "c": "self"}, {"t": "راز فال ورق", "a": "یوستین گوردر", "c": "self"}, {"t": "کیمیاگر", "a": "پائولو کوئیلو", "c": "self"}, {"t": "ورونیکا تصمیم می‌گیرد بمیرد", "a": "پائولو کوئیلو", "c": "self"}, {"t": "یازده دقیقه", "a": "پائولو کوئیلو", "c": "self"}, {"t": "بریدا", "a": "پائولو کوئیلو", "c": "self"}, {"t": "زهیر", "a": "پائولو کوئیلو", "c": "self"}, {"t": "آلف", "a": "پائولو کوئیلو", "c": "self"}, {"t": "شیطان و دوشیزه پریم", "a": "پائولو کوئیلو", "c": "self"}, {"t": "کنار رودخانه پیدرا", "a": "پائولو کوئیلو", "c": "self"}, {"t": "کوه پنجم", "a": "پائولو کوئیلو", "c": "self"}, {"t": "آنا کارنینا", "a": "لئو تولستوی", "c": "self"}, {"t": "جنگ و صلح", "a": "لئو تولستوی", "c": "self"}, {"t": "رستاخیز", "a": "لئو تولستوی", "c": "self"}, {"t": "مرگ ایوان ایلیچ", "a": "لئو تولستوی", "c": "self"}, {"t": "سونات کرویتسر", "a": "لئو تولستوی", "c": "self"}, {"t": "حاجی مراد", "a": "لئو تولستوی", "c": "self"}, {"t": "اعترافات", "a": "لئو تولستوی", "c": "self"}, {"t": "ابله", "a": "فیودور داستایفسکی", "c": "self"}, {"t": "برادران کارامازوف", "a": "فیودور داستایفسکی", "c": "self"}, {"t": "شیاطین", "a": "فیودور داستایفسکی", "c": "self"}, {"t": "یادداشت‌های زیرزمینی", "a": "فیودور داستایفسکی", "c": "self"}, {"t": "خاطرات خانه مردگان", "a": "فیودور داستایفسکی", "c": "self"}, {"t": "شب‌های روشن", "a": "فیودور داستایفسکی", "c": "self"}, {"t": "قمارباز", "a": "فیودور داستایفسکی", "c": "self"}, {"t": "بیچارگان", "a": "فیودور داستایفسکی", "c": "self"}, {"t": "همزاد", "a": "فیودور داستایفسکی", "c": "self"}, {"t": "توهین‌شدگان و تحقیرشدگان", "a": "فیودور داستایفسکی", "c": "self"}, {"t": "باغ آلبالو", "a": "آنتون چخوف", "c": "self"}, {"t": "سه خواهر", "a": "آنتون چخوف", "c": "self"}, {"t": "مرغ دریایی", "a": "آنتون چخوف", "c": "self"}, {"t": "دایی وانیا", "a": "آنتون چخوف", "c": "self"}, {"t": "پیرمرد و دریا", "a": "ارنست همینگوی", "c": "self"}, {"t": "وداع با اسلحه", "a": "ارنست همینگوی", "c": "self"}, {"t": "داشتن و نداشتن", "a": "ارنست همینگوی", "c": "self"}, {"t": "زنگ‌ها برای که به صدا درمی‌آیند", "a": "ارنست همینگوی", "c": "self"}, {"t": "برف‌های کیلیمانجارو", "a": "ارنست همینگوی", "c": "self"}, {"t": "خورشید همچنان طلوع می‌کند", "a": "ارنست همینگوی", "c": "self"}, {"t": "موش‌ها و آدم‌ها", "a": "جان اشتاین‌بک", "c": "self"}, {"t": "خوشه‌های خشم", "a": "جان اشتاین‌بک", "c": "self"}, {"t": "شرق بهشت", "a": "جان اشتاین‌بک", "c": "self"}, {"t": "گتسبی بزرگ", "a": "اسکات فیتزجرالد", "c": "self"}, {"t": "ناطور دشت", "a": "جی. دی. سالینجر", "c": "self"}, {"t": "فرنی و زویی", "a": "جی. دی. سالینجر", "c": "self"}, {"t": "نه داستان", "a": "جی. دی. سالینجر", "c": "self"}, {"t": "کشتن مرغ مقلد", "a": "هارپر لی", "c": "self"}, {"t": "۱۹۸۴", "a": "جورج اورول", "c": "self"}, {"t": "مزرعه حیوانات", "a": "جورج اورول", "c": "self"}, {"t": "راه ویگان", "a": "جورج اورول", "c": "self"}, {"t": "دنیای قشنگ نو", "a": "آلدوس هاکسلی", "c": "self"}, {"t": "درهای ادراک", "a": "آلدوس هاکسلی", "c": "self"}, {"t": "جزیره", "a": "آلدوس هاکسلی", "c": "self"}, {"t": "سرچشمه", "a": "آین رند", "c": "self"}, {"t": "خشم و هیاهو", "a": "ویلیام فاکنر", "c": "self"}, {"t": "روشنایی در ماه اوت", "a": "ویلیام فاکنر", "c": "self"}, {"t": "گوربه‌گور", "a": "ویلیام فاکنر", "c": "self"}, {"t": "صد سال تنهایی", "a": "گابریل گارسیا مارکز", "c": "self"}, {"t": "پاییز پدرسالار", "a": "گابریل گارسیا مارکز", "c": "self"}, {"t": "عشق در زمان وبا", "a": "گابریل گارسیا مارکز", "c": "self"}, {"t": "خاطرات دلبرکان غمگین من", "a": "گابریل گارسیا مارکز", "c": "self"}, {"t": "ژنرال در هزارتو", "a": "گابریل گارسیا مارکز", "c": "self"}, {"t": "کسی به سرهنگ نامه نمی‌نویسد", "a": "گابریل گارسیا مارکز", "c": "self"}, {"t": "وقایع‌نگاری مرگ از پیش اعلام‌شده", "a": "گابریل گارسیا مارکز", "c": "self"}, {"t": "الف", "a": "خورخه لوئیس بورخس", "c": "self"}, {"t": "فیکشن‌ها", "a": "خورخه لوئیس بورخس", "c": "self"}, {"t": "هفت شب", "a": "خورخه لوئیس بورخس", "c": "self"}, {"t": "مسخ", "a": "فرانتس کافکا", "c": "self"}, {"t": "محاکمه", "a": "فرانتس کافکا", "c": "self"}, {"t": "قلعه", "a": "فرانتس کافکا", "c": "self"}, {"t": "نامه به پدر", "a": "فرانتس کافکا", "c": "self"}, {"t": "کرگدن‌ها", "a": "اوژن یونسکو", "c": "self"}, {"t": "آوازخوان کله‌طاس", "a": "اوژن یونسکو", "c": "self"}, {"t": "در انتظار گودو", "a": "ساموئل بکت", "c": "self"}, {"t": "خانه عروسک", "a": "هنریک ایبسن", "c": "self"}, {"t": "اشباح", "a": "هنریک ایبسن", "c": "self"}, {"t": "دشمن مردم", "a": "هنریک ایبسن", "c": "self"}, {"t": "پر گینت", "a": "هنریک ایبسن", "c": "self"}, {"t": "مادام بوواری", "a": "گوستاو فلوبر", "c": "self"}, {"t": "ترس و لرز", "a": "سورن کییرکگور", "c": "self"}, {"t": "چنین گفت زرتشت", "a": "فریدریش نیچه", "c": "self"}, {"t": "فراسوی نیک و بد", "a": "فریدریش نیچه", "c": "self"}, {"t": "تبارشناسی اخلاق", "a": "فریدریش نیچه", "c": "self"}, {"t": "دانش شاد", "a": "فریدریش نیچه", "c": "self"}, {"t": "اراده معطوف به قدرت", "a": "فریدریش نیچه", "c": "self"}, {"t": "جهان به‌منزله اراده و بازنمود", "a": "آرتور شوپنهاور", "c": "self"}, {"t": "حکمت زندگی", "a": "آرتور شوپنهاور", "c": "self"}, {"t": "هنر همیشه درست بودن", "a": "آرتور شوپنهاور", "c": "self"}, {"t": "گفتار در روش", "a": "رنه دکارت", "c": "self"}, {"t": "تأملات در فلسفه اولی", "a": "رنه دکارت", "c": "self"}, {"t": "اخلاق", "a": "باروخ اسپینوزا", "c": "self"}, {"t": "جستارها", "a": "میشل دو مونتانی", "c": "self"}, {"t": "اندیشه‌ها", "a": "بلز پاسکال", "c": "self"}, {"t": "رساله منطقی فلسفی", "a": "لودویگ ویتگنشتاین", "c": "self"}, {"t": "مسائل فلسفه", "a": "برتراند راسل", "c": "self"}, {"t": "تاریخ فلسفه غرب", "a": "برتراند راسل", "c": "self"}, {"t": "نامه به لوسیلیوس", "a": "سنکا", "c": "self"}, {"t": "دفترچه اپیکتتوس", "a": "اپیکتتوس", "c": "self"}, {"t": "سخنان کنفوسیوس", "a": "کنفوسیوس", "c": "self"}, {"t": "تهوع", "a": "ژان پل سارتر", "c": "self"}, {"t": "اگزیستانسیالیسم و بشرانگاری", "a": "ژان پل سارتر", "c": "self"}, {"t": "دیوار", "a": "ژان پل سارتر", "c": "self"}, {"t": "مثنوی معنوی", "a": "مولانا", "c": "self"}, {"t": "فیه ما فیه", "a": "مولانا", "c": "self"}, {"t": "مقالات شمس", "a": "شمس تبریزی", "c": "self"}, {"t": "گلستان", "a": "سعدی", "c": "self"}, {"t": "بوستان", "a": "سعدی", "c": "self"}, {"t": "دیوان حافظ", "a": "حافظ", "c": "self"}, {"t": "شاهنامه", "a": "فردوسی", "c": "self"}, {"t": "بوف کور", "a": "صادق هدایت", "c": "self"}, {"t": "سه قطره خون", "a": "صادق هدایت", "c": "self"}, {"t": "زنده به گور", "a": "صادق هدایت", "c": "self"}, {"t": "علویه خانم", "a": "صادق هدایت", "c": "self"}, {"t": "سگ ولگرد", "a": "صادق هدایت", "c": "self"}, {"t": "سووشون", "a": "سیمین دانشور", "c": "self"}, {"t": "جزیره سرگردانی", "a": "سیمین دانشور", "c": "self"}, {"t": "ساربان سرگردان", "a": "سیمین دانشور", "c": "self"}, {"t": "سمفونی مردگان", "a": "عباس معروفی", "c": "self"}, {"t": "کلیدر", "a": "محمود دولت‌آبادی", "c": "self"}, {"t": "جای خالی سلوچ", "a": "محمود دولت‌آبادی", "c": "self"}, {"t": "مدیر مدرسه", "a": "جلال آل‌احمد", "c": "self"}, {"t": "غرب‌زدگی", "a": "جلال آل‌احمد", "c": "self"}, {"t": "سنگی بر گوری", "a": "جلال آل‌احمد", "c": "self"}, {"t": "نون و القلم", "a": "جلال آل‌احمد", "c": "self"}, {"t": "خسی در میقات", "a": "جلال آل‌احمد", "c": "self"}, {"t": "کویر", "a": "علی شریعتی", "c": "self"}, {"t": "فاطمه فاطمه است", "a": "علی شریعتی", "c": "self"}, {"t": "گفتگوهای تنهایی", "a": "علی شریعتی", "c": "self"}, {"t": "پدر، مادر، ما متهمیم", "a": "علی شریعتی", "c": "self"}, {"t": "بازگشت به خویشتن", "a": "علی شریعتی", "c": "self"}, {"t": "انسان کامل", "a": "مرتضی مطهری", "c": "self"}, {"t": "عرفان حافظ", "a": "مرتضی مطهری", "c": "self"}, {"t": "آزادی معنوی", "a": "مرتضی مطهری", "c": "self"}, {"t": "انسان و ایمان", "a": "مرتضی مطهری", "c": "self"}, {"t": "عدل الهی", "a": "مرتضی مطهری", "c": "self"}, {"t": "سیری در نهج البلاغه", "a": "مرتضی مطهری", "c": "self"}, {"t": "شازده احتجاب", "a": "هوشنگ گلشیری", "c": "self"}, {"t": "دایی جان ناپلئون", "a": "ایرج پزشکزاد", "c": "self"}, {"t": "چراغ‌ها را من خاموش می‌کنم", "a": "زویا پیرزاد", "c": "self"}, {"t": "عادت می‌کنیم", "a": "زویا پیرزاد", "c": "self"}, {"t": "طعم گس خرمالو", "a": "زویا پیرزاد", "c": "self"}, {"t": "قصه‌های مجید", "a": "هوشنگ مرادی کرمانی", "c": "self"}, {"t": "شما که غریبه نیستید", "a": "هوشنگ مرادی کرمانی", "c": "self"}, {"t": "تنگسیر", "a": "صادق چوبک", "c": "self"}, {"t": "همسایه‌ها", "a": "احمد محمود", "c": "self"}, {"t": "داستان یک شهر", "a": "احمد محمود", "c": "self"}, {"t": "مدار صفر درجه", "a": "احمد محمود", "c": "self"}, {"t": "همنوایی شبانه ارکستر چوب‌ها", "a": "رضا قاسمی", "c": "self"}, {"t": "خانه ادریسی‌ها", "a": "غلامحسین ساعدی", "c": "self"}, {"t": "ماهی سیاه کوچولو", "a": "صمد بهرنگی", "c": "self"}, {"t": "چشم‌هایش", "a": "بزرگ علوی", "c": "self"}, {"t": "آجر و آینه", "a": "ابراهیم گلستان", "c": "self"}, {"t": "خمسه نظامی", "a": "نظامی گنجوی", "c": "self"}, {"t": "لیلی و مجنون", "a": "نظامی گنجوی", "c": "self"}, {"t": "خسرو و شیرین", "a": "نظامی گنجوی", "c": "self"}, {"t": "هفت‌پیکر", "a": "نظامی گنجوی", "c": "self"}, {"t": "ویس و رامین", "a": "فخرالدین اسعد گرگانی", "c": "self"}, {"t": "دیوان شهریار", "a": "محمدحسین شهریار", "c": "self"}, {"t": "ایمان بیاوریم به آغاز فصل سرد", "a": "فروغ فرخزاد", "c": "self"}, {"t": "هوای تازه", "a": "احمد شاملو", "c": "self"}, {"t": "باغ آینه", "a": "احمد شاملو", "c": "self"}, {"t": "حجم سبز", "a": "سهراب سپهری", "c": "self"}, {"t": "هشت کتاب", "a": "سهراب سپهری", "c": "self"}, {"t": "زمستان", "a": "مهدی اخوان ثالث", "c": "self"}, {"t": "آخر شاهنامه", "a": "مهدی اخوان ثالث", "c": "self"}, {"t": "افسانه", "a": "نیما یوشیج", "c": "self"}, {"t": "رباعیات خیام", "a": "عمر خیام", "c": "self"}, {"t": "سفرنامه", "a": "ناصرخسرو", "c": "self"}, {"t": "قابوس‌نامه", "a": "عنصرالمعالی کیکاووس", "c": "self"}, {"t": "سیاست‌نامه", "a": "خواجه نظام‌الملک", "c": "self"}, {"t": "تاریخ بیهقی", "a": "ابوالفضل بیهقی", "c": "self"}, {"t": "تاریخ جهانگشا", "a": "عطاملک جوینی", "c": "self"}, {"t": "جامع التواریخ", "a": "رشیدالدین فضل‌الله", "c": "self"}, {"t": "عقل و احساس", "a": "جین آستن", "c": "self"}, {"t": "اما", "a": "جین آستن", "c": "self"}, {"t": "منسفیلد پارک", "a": "جین آستن", "c": "self"}, {"t": "آرزوهای بزرگ", "a": "چارلز دیکنز", "c": "self"}, {"t": "الیور توئیست", "a": "چارلز دیکنز", "c": "self"}, {"t": "داستان دو شهر", "a": "چارلز دیکنز", "c": "self"}, {"t": "دیوید کاپرفیلد", "a": "چارلز دیکنز", "c": "self"}, {"t": "تس", "a": "توماس هاردی", "c": "self"}, {"t": "سرخ و سیاه", "a": "استندال", "c": "self"}, {"t": "صومعه پارما", "a": "استندال", "c": "self"}, {"t": "بابا گوریو", "a": "اونوره دو بالزاک", "c": "self"}, {"t": "اوژنی گرانده", "a": "اونوره دو بالزاک", "c": "self"}, {"t": "بینوایان", "a": "ویکتور هوگو", "c": "self"}, {"t": "گوژپشت نتردام", "a": "ویکتور هوگو", "c": "self"}, {"t": "کنت مونت کریستو", "a": "الکساندر دوما", "c": "self"}, {"t": "سه تفنگدار", "a": "الکساندر دوما", "c": "self"}, {"t": "دراکولا", "a": "برام استوکر", "c": "self"}, {"t": "سگ باسکرویل", "a": "آرتور کانن دویل", "c": "self"}, {"t": "قتل در قطار شرق", "a": "آگاتا کریستی", "c": "self"}, {"t": "بلندی‌های بادگیر", "a": "امیلی برونته", "c": "self"}, {"t": "ربکا", "a": "دافنه دو موریه", "c": "self"}, {"t": "نام گل سرخ", "a": "اومبرتو اکو", "c": "self"}, {"t": "در جستجوی زمان از دست رفته", "a": "مارسل پروست", "c": "self"}, {"t": "اولیس", "a": "جیمز جویس", "c": "self"}, {"t": "اتاقی از آن خود", "a": "ویرجینیا وولف", "c": "self"}, {"t": "خانم دالووی", "a": "ویرجینیا وولف", "c": "self"}, {"t": "به سوی فانوس دریایی", "a": "ویرجینیا وولف", "c": "self"}, {"t": "پرتره بانویی", "a": "هنری جیمز", "c": "self"}, {"t": "عصر معصومیت", "a": "ادیت وارتون", "c": "self"}, {"t": "باغ وحش شیشه‌ای", "a": "تنسی ویلیامز", "c": "self"}, {"t": "تراموایی به نام هوس", "a": "تنسی ویلیامز", "c": "self"}, {"t": "مرگ فروشنده", "a": "آرتور میلر", "c": "self"}, {"t": "سفر شبانه یک روز طولانی", "a": "یوجین اونیل", "c": "self"}, {"t": "دایره گچی قفقازی", "a": "برتولت برشت", "c": "self"}, {"t": "مادر شجاع", "a": "برتولت برشت", "c": "self"}, {"t": "زندگی گالیله", "a": "برتولت برشت", "c": "self"}, {"t": "تارفه", "a": "مولیر", "c": "self"}, {"t": "خسیس", "a": "مولیر", "c": "self"}, {"t": "ایلیاد", "a": "هومر", "c": "self"}, {"t": "اودیسه", "a": "هومر", "c": "self"}, {"t": "ادیپ شهریار", "a": "سوفوکل", "c": "self"}, {"t": "آنتیگونه", "a": "سوفوکل", "c": "self"}, {"t": "ابرها", "a": "آریستوفانس", "c": "self"}, {"t": "زندگی‌های موازی", "a": "پلوتارک", "c": "self"}, {"t": "تاریخ هرودوت", "a": "هرودوت", "c": "self"}, {"t": "جمهور", "a": "افلاطون", "c": "self"}, {"t": "ضیافت", "a": "افلاطون", "c": "self"}, {"t": "دفاعیه سقراط", "a": "افلاطون", "c": "self"}, {"t": "فایدون", "a": "افلاطون", "c": "self"}, {"t": "اخلاق نیکوماخوس", "a": "ارسطو", "c": "self"}, {"t": "سیاست", "a": "ارسطو", "c": "self"}, {"t": "فن شعر", "a": "ارسطو", "c": "self"}, {"t": "متافیزیک", "a": "ارسطو", "c": "self"}, {"t": "طبیعت اشیا", "a": "لوکرتیوس", "c": "self"}, {"t": "تسلی فلسفه", "a": "بوئتیوس", "c": "self"}, {"t": "کمدی الهی", "a": "دانته آلیگیری", "c": "self"}, {"t": "کوه جادو", "a": "توماس مان", "c": "self"}, {"t": "مرگ در ونیز", "a": "توماس مان", "c": "self"}, {"t": "گرسنگی", "a": "کنوت هامسون", "c": "self"}, {"t": "کافکا در کرانه", "a": "هاروکی موراکامی", "c": "self"}, {"t": "چوب نروژی", "a": "هاروکی موراکامی", "c": "self"}, {"t": "۱Q84", "a": "هاروکی موراکامی", "c": "self"}, {"t": "تاریخ تمدن", "a": "ویل دورانت", "c": "self"}, {"t": "لذت‌های فلسفه", "a": "ویل دورانت", "c": "self"}, {"t": "داستان زندگی من", "a": "هلن کلر", "c": "self"}, {"t": "من مالالا هستم", "a": "مالالا یوسف‌زای", "c": "self"}, {"t": "راه طولانی به سوی آزادی", "a": "نلسون ماندلا", "c": "self"}, {"t": "داستان آزمایش‌هایم با حقیقت", "a": "مهاتما گاندی", "c": "self"}, {"t": "زندگی‌نامه بنجامین فرانکلین", "a": "بنجامین فرانکلین", "c": "self"}, {"t": "مده‌آ", "a": "اوریپید", "c": "self"}, {"t": "دختر ناخدا", "a": "الکساندر پوشکین", "c": "self"}, {"t": "یوگنی آنگین", "a": "الکساندر پوشکین", "c": "self"}, {"t": "قهرمان زمان ما", "a": "میخائیل لرمونتوف", "c": "self"}, {"t": "نفوس مرده", "a": "نیکلای گوگول", "c": "self"}, {"t": "شنل", "a": "نیکلای گوگول", "c": "self"}, {"t": "پدران و پسران", "a": "ایوان تورگنیف", "c": "self"}, {"t": "ابلوموف", "a": "ایوان گونچاروف", "c": "self"}, {"t": "مادر", "a": "ماکسیم گورکی", "c": "self"}, {"t": "چرم ساغری", "a": "اونوره دو بالزاک", "c": "self"}, {"t": "خانه متروک", "a": "چارلز دیکنز", "c": "self"}, {"t": "حرف سرخ", "a": "ناتانیل هاثورن", "c": "self"}, {"t": "موبی‌دیک", "a": "هرمان ملویل", "c": "self"}, {"t": "ماجراهای هاکلبری فین", "a": "مارک تواین", "c": "self"}, {"t": "ماجراهای تام سایر", "a": "مارک تواین", "c": "self"}, {"t": "شاهزاده و گدا", "a": "مارک تواین", "c": "self"}, {"t": "خواهر کری", "a": "تئودور درایزر", "c": "self"}, {"t": "تراژدی آمریکایی", "a": "تئودور درایزر", "c": "self"}, {"t": "بابیت", "a": "سینکلر لوئیس", "c": "self"}, {"t": "در راه", "a": "جک کروآک", "c": "self"}, {"t": "سلاخ‌خانه شماره پنج", "a": "کورت ونه‌گات", "c": "self"}, {"t": "تبصره ۲۲", "a": "جوزف هلر", "c": "self"}, {"t": "فارنهایت ۴۵۱", "a": "ری بردبری", "c": "self"}, {"t": "سرود", "a": "آین رند", "c": "self"}, {"t": "ما", "a": "یوگنی زامیاتین", "c": "self"}, {"t": "نام من سرخ", "a": "اورهان پاموک", "c": "self"}, {"t": "برف", "a": "اورهان پاموک", "c": "self"}, {"t": "موزه بی‌گناهی", "a": "اورهان پاموک", "c": "self"}, {"t": "کوری", "a": "ژوزه ساراماگو", "c": "self"}, {"t": "بینایی", "a": "ژوزه ساراماگو", "c": "self"}, {"t": "خدای چیزهای کوچک", "a": "آرونداتی روی", "c": "self"}, {"t": "بادبادک‌باز", "a": "خالد حسینی", "c": "self"}, {"t": "هزار خورشید تابان", "a": "خالد حسینی", "c": "self"}, {"t": "مسئله سه جسم", "a": "لیو چیشین", "c": "tech"}, {"t": "تاریخچه تقریباً همه چیز", "a": "بیل برایسون", "c": "tech"}, {"t": "شوهر آهو خانم", "a": "علی‌محمد افغانی", "c": "self"}, {"t": "دکتر نون زنش را بیشتر از مصدق دوست دارد", "a": "شهرام رحیمیان", "c": "self"}, {"t": "من او", "a": "رضا امیرخانی", "c": "self"}, {"t": "قیدار", "a": "رضا امیرخانی", "c": "self"}, {"t": "بامداد خمار", "a": "فتانه حاج سید جوادی", "c": "self"}, {"t": "آتش بدون دود", "a": "نادر ابراهیمی", "c": "self"}, {"t": "یک عاشقانه آرام", "a": "نادر ابراهیمی", "c": "self"}, {"t": "چهل نامه کوتاه به همسرم", "a": "نادر ابراهیمی", "c": "self"}, {"t": "آلیس در سرزمین عجایب", "a": "لوئیس کارول", "c": "self"}, {"t": "پیتر پن", "a": "جی. ام. بری", "c": "self"}, {"t": "کتاب جنگل", "a": "رادیارد کیپلینگ", "c": "self"}, {"t": "کیم", "a": "رادیارد کیپلینگ", "c": "self"}, {"t": "سفرهای گالیور", "a": "جاناتان سوییفت", "c": "self"}, {"t": "رابینسون کروزوئه", "a": "دنیل دفو", "c": "self"}, {"t": "کلبه عمو تام", "a": "هریت بیچر استو", "c": "self"}, {"t": "دون کیشوت", "a": "میگل دو سروانتس", "c": "self"}, {"t": "کاندید", "a": "ولتر", "c": "self"}, {"t": "امیل", "a": "ژان ژاک روسو", "c": "self"}, {"t": "قرارداد اجتماعی", "a": "ژان ژاک روسو", "c": "self"}, {"t": "روح القوانین", "a": "منتسکیو", "c": "self"}, {"t": "داستان فلسفه", "a": "ویل دورانت", "c": "self"}, {"t": "دو قرن سکوت", "a": "عبدالحسین زرین‌کوب", "c": "self"}, {"t": "کارنامه اسلام", "a": "عبدالحسین زرین‌کوب", "c": "self"}, {"t": "رازهای ذهن میلیونر", "a": "تی. هارو اکر", "c": "money"}];
  let catalogCache = [];
  const BK_PAGE_SIZE = 24;
  let bkPage = 1;
  function renderCatalog() {
    const strip = $('#bkCatStrip'), grid = $('#bkCatalog');
    if (!strip || !grid) return;
    catalogCache = catalogAll();
    const q = bkNorm(bkQuery);
    $$('#bkCats [data-bcat]').forEach(b => b.classList.toggle('on', b.dataset.bcat === bkCatFilter));
    strip.innerHTML = Object.keys(BOOK_CATS).map(k => {
      const n = catalogCache.filter(b => b.c === k).length;
      return '<button type="button" class="bk-cat-card' + (bkCatFilter === k ? ' on' : '') + '" data-bkcatgo="' + k + '"><img src="' + BOOK_CATS[k].img + '" alt="" loading="lazy"><span><strong>' + BOOK_CATS[k].label + '</strong><small>' + BOOK_CATS[k].desc + ' · ' + Store.fn(n) + ' کتاب</small></span></button>';
    }).join('');
    const list = catalogCache.filter(b => (bkCatFilter === 'all' || b.c === bkCatFilter) && (!q || bkNorm(b.t + ' ' + b.a).includes(q)));
    const pages = Math.max(1, Math.ceil(list.length / BK_PAGE_SIZE));
    if (bkPage > pages) bkPage = pages;
    if (bkPage < 1) bkPage = 1;
    const pageList = list.slice((bkPage - 1) * BK_PAGE_SIZE, bkPage * BK_PAGE_SIZE);
    grid.innerHTML = pageList.map(b => {
      const idx = catalogCache.indexOf(b);
      const cover = b.cov || BOOK_CATS[b.c].img;
      return '<article class="bk-card" data-bkidx="' + idx + '"><div class="bk-art"><img src="' + cover + '" alt="" loading="lazy" data-fallback="' + BOOK_CATS[b.c].img + '" onerror="this.onerror=null;this.src=this.dataset.fallback"><span class="chip blue bk-cat-chip">' + BOOK_CATS[b.c].label + '</span>' + (b.cov ? '<span class="chip green bk-free-chip">جلد واقعی کتاب</span>' : '') + '</div><div class="bk-body">' +
        '<h4>' + esc(b.t) + '</h4><p class="muted small bk-meta">' + esc(b.a) + (b.p ? ' · حدود ' + Store.fn(b.p) + ' صفحه' : '') + '</p></div></article>';
    }).join('') || '<div class="empty-box"><strong>کتابی پیدا نشد</strong>جستجو یا دسته دیگری را امتحان کن.</div>';
    const pager = $('#bkPager');
    if (pager) {
      const from = list.length ? (bkPage - 1) * BK_PAGE_SIZE + 1 : 0;
      const to = Math.min(list.length, bkPage * BK_PAGE_SIZE);
      let nums = '';
      const win = [];
      for (let p2 = 1; p2 <= pages; p2++) { if (pages <= 9 || Math.abs(p2 - bkPage) <= 3 || p2 === 1 || p2 === pages) win.push(p2); }
      let last = 0;
      win.forEach(p2 => { if (p2 - last > 1) nums += '<span class="bk-pg-dots">…</span>'; nums += '<button type="button" class="bk-pg' + (p2 === bkPage ? ' on' : '') + '" data-bkpage="' + p2 + '">' + Store.fn(p2) + '</button>'; last = p2; });
      pager.innerHTML = '<span class="muted small">نمایش ' + Store.fn(from) + ' تا ' + Store.fn(to) + ' از ' + Store.fn(list.length) + ' کتاب</span>' +
        '<div class="bk-pg-row"><button type="button" class="ghost-btn small" data-bkpage="prev"' + (bkPage <= 1 ? ' disabled' : '') + '>قبلی</button>' + nums +
        '<button type="button" class="ghost-btn small" data-bkpage="next"' + (bkPage >= pages ? ' disabled' : '') + '>بعدی</button></div>';
      $$('#bkPager [data-bkpage]').forEach(btn => btn.addEventListener('click', () => {
        const v = btn.dataset.bkpage;
        if (v === 'prev') bkPage = Math.max(1, bkPage - 1);
        else if (v === 'next') bkPage = Math.min(pages, bkPage + 1);
        else bkPage = +v;
        renderCatalog();
        const g2 = $('#bkCatalog'); if (g2 && g2.scrollIntoView) g2.scrollIntoView({ block: 'start' });
      }));
    }
  }

  function openBookModal(b) {
    const m = $('#bkModal'); if (!m || !b) return;
    const cover = b.cov || BOOK_CATS[b.c].img;
    const img = $('#bkMImg');
    img.dataset.fallback = BOOK_CATS[b.c].img;
    img.onerror = function () { this.onerror = null; this.src = this.dataset.fallback; };
    img.src = cover;
    img.alt = 'جلد کتاب «' + b.t + '» نوشتهٔ ' + b.a;
    $('#bkMTitle').textContent = b.t;
    $('#bkMMeta').textContent = [b.a, b.p ? 'حدود ' + Store.fn(b.p) + ' صفحه' : '', BOOK_CATS[b.c].label, b.cov ? (WIKI_SUMS[b.t] ? 'عکس و خلاصه از ویکی‌پدیا' : (SUMS2[b.t] ? 'جلد واقعی کتاب · خلاصه کامل' : 'جلد واقعی کتاب')) : (SUMS2[b.t] ? 'خلاصه کامل' : '')].filter(Boolean).join(' · ');
    const descEl = $('#bkMDesc'); descEl.textContent = b.d; descEl.style.display = b.d ? '' : 'none';
    $('#bkMSum').innerHTML = String(b.sum || b.d).split('\n\n').map(p2 => '<p>' + esc(p2) + '</p>').join('');
    $('#bkMSteps').innerHTML = b.s.map(s2 => '<li>' + esc(s2) + '</li>').join('');
    const stT = $('#bkMStepsT'), stO = $('#bkMSteps'); if (stT) stT.style.display = b.s.length ? '' : 'none'; stO.style.display = b.s.length ? '' : 'none';
    const inLib = (S.books || []).some(x => x.title === b.t);
    let acts = '<a class="primary-btn small" target="_blank" rel="noopener" href="' + b.wikipage + '">صفحه کتاب در ویکی‌پدیا ↗</a>';
    acts += inLib ? '<button class="ghost-btn small" disabled>در کتابخانه‌ات هست ✓</button>' : '<button class="primary-btn small" data-bkmadd="1">افزودن به کتابخانه‌ام</button>';
    const actEl = $('#bkMActions');
    actEl.innerHTML = acts;
    const addB = actEl.querySelector('[data-bkmadd]');
    if (addB) addB.addEventListener('click', () => {
      S.books = S.books || [];
      if (S.books.some(x => x.title === b.t)) return;
      const nb = { id: Store.uid('bk'), title: b.t, author: b.a, pages: b.p, read: 0, deadline: '', status: 'reading' };
      S.books.push(nb);
      Store.save(); renderBooks(); renderCatalog(); openBookModal(b);
      toast('«' + b.t + '» به کتابخانه اضافه شد');
    });
    m.hidden = false;
  }
  function closeBookModal() { const m = $('#bkModal'); if (m) m.hidden = true; }

  function renderBooks() {
    const box = $('#bookGrid'); if (!box) return;
    const list = (S.books || []).slice();
    const today = Store.todayISO();
    box.innerHTML = list.map(b => {
      const pctv = b.pages > 0 ? Math.min(100, Math.round((b.read || 0) / b.pages * 100)) : 0;
      const done = b.status === 'done' || (b.pages > 0 && (b.read || 0) >= b.pages);
      let chip = '';
      if (done) chip = '<span class="chip green">تمام شده</span>';
      else if (b.deadline) {
        const days = Math.round((Store.parseISO(b.deadline) - Store.parseISO(today)) / 86400000);
        chip = days > 0 ? '<span class="chip blue">' + Store.fn(days) + ' روز تا مهلت</span>' : days === 0 ? '<span class="chip amber">امروز مهلت است</span>' : '<span class="chip red">مهلت گذشته</span>';
      } else chip = '<span class="chip blue">در حال خواندن</span>';
      const fileBtn = b.file ? '<a class="ghost-btn small" target="_blank" rel="noopener" href="' + esc(b.file) + '">فایل کتاب 📄</a> ' : '';
      const acts = fileBtn + (done ? '' :
        '<span style="white-space:nowrap"><button class="ghost-btn small" data-bkadd="10" data-bkid="' + b.id + '">+۱۰ صفحه</button> <button class="ghost-btn small" data-bkadd="30" data-bkid="' + b.id + '">+۳۰ صفحه</button> <button class="mini-btn" data-bkdone="' + b.id + '">تمام شد</button></span>');
      return '<div class="card goal-card"><div class="card-head"><h3>' + esc(b.title) + '</h3><span>' + chip + ' <button class="t-act" data-bkdel="' + b.id + '" aria-label="حذف کتاب">' + ICON('i-trash') + '</button></span></div>' +
        (b.author ? '<p class="muted small" style="margin:2px 0 10px">نویسنده: ' + esc(b.author) + '</p>' : '') +
        '<div class="bar-line" style="margin-bottom:8px"><span style="width:' + pctv + '%;background:var(--green-t)"></span></div>' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><span class="muted small">' + Store.fn(b.read || 0) + ' از ' + Store.fn(b.pages) + ' صفحه · ' + Store.fn(pctv) + '٪</span>' + acts + '</div></div>';
    }).join('') || '<div class="empty-box"><strong>کتابی ثبت نشده</strong>با فرم سمت راست اولین کتاب و مهلت خواندنش را مشخص کن.</div>';
    $$('#bookGrid [data-bkadd]').forEach(btn => btn.addEventListener('click', () => {
      const b = (S.books || []).find(x => x.id === btn.dataset.bkid); if (!b) return;
      b.read = Math.min(b.pages, (b.read || 0) + (+btn.dataset.bkadd || 0));
      if (b.read >= b.pages) { b.status = 'done'; toast('«' + b.title + '» تمام شد؛ آفرین!'); }
      Store.save(); renderBooks();
    }));
    $$('#bookGrid [data-bkdone]').forEach(btn => btn.addEventListener('click', () => {
      const b = (S.books || []).find(x => x.id === btn.dataset.bkdone); if (!b) return;
      b.read = b.pages; b.status = 'done'; Store.save(); renderBooks(); toast('«' + b.title + '» تمام شد؛ آفرین!');
    }));
    $$('#bookGrid [data-bkdel]').forEach(btn => btn.addEventListener('click', () => {
      S.books = (S.books || []).filter(x => x.id !== btn.dataset.bkdel);
      Store.save(); renderBooks(); toast('کتاب حذف شد');
    }));
  }

  /* ================= درشت‌مغذی‌ها و غذای شخصی ================= */
  function macroBarRow(label, val, goal, color) {
    const pctv = Math.min(100, Math.round(val / Math.max(1, goal) * 100));
    return '<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;font-size:13px"><span><b>' + label + '</b></span><span class="muted">' + Store.fn(Math.round(val)) + ' از ' + Store.fn(goal) + ' گرم</span></div><div class="bar-line" style="margin-top:4px"><span style="width:' + pctv + '%;background:' + color + '"></span></div></div>';
  }
  function mealMacros(m) {
    if (m.p != null || m.c != null || m.f != null) return { p: +m.p || 0, c: +m.c || 0, f: +m.f || 0 };
    if (m.foodId && String(m.foodId).indexOf('cf_') === 0) {
      const cf = (S.customFoods || []).find(x => 'cf_' + x.id === m.foodId);
      if (cf) { const r = (+m.qty || 100) / 100; return { p: (+cf.p || 0) * r, c: (+cf.c || 0) * r, f: (+cf.f || 0) * r }; }
      return { p: 0, c: 0, f: 0 };
    }
    const f = m.foodId ? foodById(m.foodId) : null;
    if (f) { const q = +m.qty || 1; return { p: (+f.p || 0) * q, c: (+f.c || 0) * q, f: (+f.f || 0) * q }; }
    return { p: 0, c: 0, f: 0 };
  }
  function diaryMacroText(m) {
    const mm = mealMacros(m);
    if (!mm.p && !mm.c && !mm.f) return '';
    return '<span class="muted small">پروتئین ' + Store.fn(Math.round(mm.p)) + ' · کرب ' + Store.fn(Math.round(mm.c)) + ' · چربی ' + Store.fn(Math.round(mm.f)) + ' گرم</span>';
  }
  function renderMacros() {
    const box = $('#macroBox'); if (!box) return;
    const today = Store.todayISO();
    const ms = (S.meals || []).filter(m => m.date === today);
    const P = ms.reduce((s2, m) => s2 + mealMacros(m).p, 0);
    const F = ms.reduce((s2, m) => s2 + mealMacros(m).f, 0);
    const C = ms.reduce((s2, m) => s2 + mealMacros(m).c, 0);
    const gP = +S.settings.proteinGoal || 90, gF = +S.settings.fatGoal || 70, gC = +S.settings.carbGoal || 250;
    box.innerHTML = '<h4 style="margin:14px 0 8px">درشت‌مغذی‌های امروز</h4>' +
      macroBarRow('پروتئین', P, gP, 'var(--green-t)') + macroBarRow('چربی', F, gF, 'var(--amber)') + macroBarRow('کربوهیدرات', C, gC, '#60a5fa') +
      '<p class="muted small" style="margin:4px 0 0">پروتئین، چربی و کربوهیدرات همهٔ غذاها و میوه‌هایی که ثبت می‌کنی خودکار اینجا شمرده می‌شود.</p>';
    const gp = $('#mgP'), gf = $('#mgF'), gc = $('#mgC');
    if (gp && document.activeElement !== gp) gp.value = gP;
    if (gf && document.activeElement !== gf) gf.value = gF;
    if (gc && document.activeElement !== gc) gc.value = gC;
  }
  function renderCustomFoods() {
    const box = $('#cfList'); if (!box) return;
    const list = S.customFoods || [];
    box.innerHTML = list.length ? list.map(cf =>
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--line)">' +
      '<span><b>' + esc(cf.name) + '</b> <span class="muted small">' + Store.fn(cf.kcal) + ' کالری · پروتئین ' + Store.fn(cf.p) + ' · چربی ' + Store.fn(cf.f) + ' · کرب ' + Store.fn(cf.c) + ' (۱۰۰ گرم)</span></span>' +
      '<span style="white-space:nowrap"><button class="mini-btn" data-cflog="' + cf.id + '">ثبت</button> <button class="t-act" data-cfdel="' + cf.id + '" aria-label="حذف غذا">' + ICON('i-trash') + '</button></span></div>'
    ).join('') : '<p class="muted small">هنوز غذای شخصی نداری؛ اولین غذایت را با فرم بالا بساز تا درشت‌مغذی‌هایت دقیق شمرده شود.</p>';
    $$('#cfList [data-cflog]').forEach(btn => btn.addEventListener('click', () => {
      const cf = list.find(x => x.id === btn.dataset.cflog); if (!cf) return;
      const grams = Math.max(1, Math.round(parseFloat(($('#cfGrams') || {}).value) || 100));
      const meal = ($('#cfMeal') || {}).value || 'ناهار';
      const r = grams / 100;
      S.meals = S.meals || [];
      S.meals.push({ id: Store.uid('meal'), name: cf.name, kcal: Math.round(cf.kcal * r), qty: grams, unit: 'گرم', meal, foodId: 'cf_' + cf.id, date: Store.todayISO(), p: +(cf.p * r).toFixed(1), f: +(cf.f * r).toFixed(1), c: +(cf.c * r).toFixed(1) });
      Store.save(); renderNutrition();
      toast('«' + cf.name + '» ثبت شد؛ نوش جان!');
    }));
    $$('#cfList [data-cfdel]').forEach(btn => btn.addEventListener('click', () => {
      S.customFoods = (S.customFoods || []).filter(x => x.id !== btn.dataset.cfdel);
      Store.save(); renderCustomFoods(); toast('غذای شخصی حذف شد');
    }));
  }

  function renderReports() {
    renderHeatmap();
    const sat = Store.startOfWeekSat(Store.todayISO());
    let doneWeek = 0;
    for (let i = 0; i < 7; i++) doneWeek += completionsOn(Store.addDaysISO(sat, i));
    let doneMonth = 0;
    for (let i = 0; i < 30; i++) doneMonth += completionsOn(Store.addDaysISO(Store.todayISO(), -i));
    const focusWeek = S.focusSessions.filter(s => isoDayOfTs(s.ts) >= sat).reduce((x, s) => x + s.minutes, 0);
    const openNow = instancesOn(Store.todayISO()).filter(x => !x.done).length;
    $('#repCards').innerHTML =
      '<div class="card kpi"><div class="card-label">انجام‌شده امروز</div><div class="kpi-val">' + Store.fn(completionsOn(Store.todayISO())) + '</div><div class="kpi-note">' + Store.fn(openNow) + ' کار باز امروز</div></div>' +
      '<div class="card kpi"><div class="card-label">انجام‌شده این هفته</div><div class="kpi-val">' + Store.fn(doneWeek) + '</div><div class="kpi-note">از شنبه تا امروز</div></div>' +
      '<div class="card kpi"><div class="card-label">انجام‌شده ۳۰ روز اخیر</div><div class="kpi-val">' + Store.fn(doneMonth) + '</div><div class="kpi-note">روند کلی تکمیل</div></div>' +
      '<div class="card kpi"><div class="card-label">تمرکز این هفته</div><div class="kpi-val">' + Store.fn(focusWeek) + ' <small style="font-size:13px">دقیقه</small></div><div class="kpi-note">' + Store.fn(S.focusSessions.length) + ' جلسه در کل</div></div>';
    const repEmptyEl = $('#repEmptyNote'); if (repEmptyEl) repEmptyEl.hidden = !(doneMonth === 0 && S.focusSessions.length === 0 && !(S.workouts && S.workouts.length));
    const days14 = Array.from({ length: 14 }, (_, i) => Store.addDaysISO(Store.todayISO(), i - 13));
    drawBars($('#repChart'), days14.map(iso => ({ label: Store.faDateShort(iso).split(' ')[0], value: completionsOn(iso) })), '#34d399');
    const days7 = Array.from({ length: 7 }, (_, i) => Store.addDaysISO(Store.todayISO(), i - 6));
    drawBars($('#repFocusChart'), days7.map(iso => ({ label: Store.weekdayFaShort(Store.parseISO(iso)), value: S.focusSessions.filter(s => isoDayOfTs(s.ts) === iso).reduce((x, s) => x + s.minutes, 0) })), '#60a5fa');
    drawBars($('#repWoChart'), days7.map(iso => ({ label: Store.weekdayFaShort(Store.parseISO(iso)), value: (S.workouts || []).filter(wo => wo.date === iso).reduce((x, wo) => x + (+wo.mins || 0), 0) })), '#fbbf24');
    // زمان per پروژه
    const rows = S.projects.map(p => {
      const ts = S.tasks.filter(t => t.projectId === p.id);
      const mins = ts.reduce((x, t) => x + (t.spentMin || 0), 0);
      const open = ts.filter(t => t.status !== 'done' && !t.archived).length;
      return { p, mins, open, total: ts.length };
    }).sort((a, b) => b.mins - a.mins);
    const maxMin = Math.max(1, ...rows.map(r => r.mins));
    $('#repProjects').innerHTML = rows.map(r =>
      '<div style="margin-bottom:12px"><div class="plan-row-top" style="display:flex;justify-content:space-between;font-size:13px"><span><span class="proj-dot" style="background:' + r.p.color + '"></span> <b>' + esc(r.p.title) + '</b></span><span class="muted">' + Store.fn(r.mins) + ' دقیقه · ' + Store.fn(r.open) + ' کار باز</span></div><div class="bar-line"><span data-w="' + (r.mins / maxMin * 100) + '" style="width:0;background:' + r.p.color + '"></span></div></div>'
    ).join('') || '<p class="muted small">پروژه‌ای نیست</p>';
    requestAnimationFrame(() => $$('#repProjects .bar-line span').forEach(s => s.style.width = s.dataset.w + '%'));
    // ساعت‌های پربازده
    const hourCount = new Array(24).fill(0);
    S.focusSessions.forEach(s => { hourCount[new Date(s.ts).getHours()] += s.minutes; });
    S.tasks.forEach(t => { if (t.doneAt) hourCount[new Date(t.doneAt).getHours()] += 5; });
    Object.values(S.doneMap).forEach(ts => { hourCount[new Date(ts).getHours()] += 5; });
    const topHours = hourCount.map((v, h) => ({ h, v })).filter(x => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 3);
    const habitsHtml = S.habits.filter(h => !h.archived).map(h =>
      '<div class="read-row"><span>' + esc(h.name) + '</span><b>' + Store.fn(habitAdherence(h, 30)) + '٪</b></div>').join('');
    $('#repHours').innerHTML = (topHours.length ? '<p class="muted small" style="margin-top:0">پربازده‌ترین ساعت‌های تو:</p>' + topHours.map(x => '<span class="chip blue" style="margin:0 0 8px 6px">' + Store.faDigits(String(x.h).padStart(2, '0')) + ':۰۰</span>').join('') : '<p class="muted small" style="margin-top:0">داده کافی برای تحلیل ساعت‌ها نیست؛ چند جلسه تمرکز ثبت کن.</p>') +
      '<h4 class="sec-title" style="margin-top:14px">پایبندی عادت‌ها (۳۰ روز)</h4>' + (habitsHtml || '<p class="muted small">عادتی ثبت نشده است</p>');
  }

  /* ================= آرشیو ================= */
  function renderArchive() {
    const list = S.tasks.filter(t => t.archived || t.status === 'done' || t.status === 'cancelled')
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    $('#archList').innerHTML = list.length ? '<div class="task-list">' + list.map(t => {
      const st = t.archived ? '<span class="chip">بایگانی</span>' : t.status === 'done' ? '<span class="chip green">انجام‌شده</span>' : '<span class="chip red">لغوشده</span>';
      return '<div class="task-row"><div class="t-main"><div class="t-title">' + esc(t.title) + '</div><div class="t-meta">' + st + (t.date ? '<span class="chip">' + Store.faDateShort(t.date) + '</span>' : '') + '</div></div>' +
        '<div class="t-actions"><button class="mini-btn" data-restore="' + t.id + '">بازیابی</button><button class="mini-btn danger" data-archdel="' + t.id + '">حذف دائمی</button></div></div>';
    }).join('') + '</div>' : '<div class="empty-box"><svg><use href="#i-archive"/></svg><strong>آرشیو خالی است</strong>کارهای انجام‌شده و بایگانی‌شده اینجا قابل بازیابی می‌مانند.</div>';
    $$('#archList [data-restore]').forEach(b => b.addEventListener('click', () => {
      const t = taskById(b.dataset.restore);
      t.archived = false;
      if (t.status === 'done' || t.status === 'cancelled') t.status = 'todo';
      Store.save(); renderArchive();
      toast('کار بازیابی شد');
    }));
    $$('#archList [data-archdel]').forEach(b => b.addEventListener('click', () => {
      const t = taskById(b.dataset.archdel);
      confirmModal('حذف دائمی', '«' + t.title + '» برای همیشه حذف شود؟', 'حذف کن', () => {
        S.tasks = S.tasks.filter(x => x.id !== t.id);
        Store.save(); renderArchive(); toast('حذف شد');
      });
    }));
  }

  /* ================= دراور کار ================= */
  let editingTask = null;
  let draftSubs = [], draftAttach = [], draftComments = [];
  function openDrawer(taskId, presetDate) {
    const t = taskId ? taskById(taskId) : null;
    editingTask = t;
    $('#drawerTitle').textContent = t ? 'ویرایش کار' : 'کار جدید';
    fillProjectSelects();
    fillGoalSelect();
    const depSel = $('#tDepends');
    depSel.innerHTML = '<option value="">بدون وابستگی</option>' + S.tasks.filter(x => !t || x.id !== t.id).slice(0, 200).map(x => '<option value="' + x.id + '">' + esc(x.title) + '</option>').join('');
    $('#tTitle').value = t ? t.title : '';
    $('#tNotes').value = t ? (t.notes || '') : '';
    $('#tProject').value = t ? (t.projectId || '') : '';
    $('#tAssignee').value = t ? (t.assignee || '') : '';
    $('#tTags').value = t ? (t.tags || []).join('، ') : '';
    const prio = t ? t.priority : 4;
    $$('#tPriority input').forEach(r => { r.checked = +r.value === prio; });
    $('#tDate').value = t ? (t.date || '') : (presetDate || '');
    $('#tStart').value = t ? (t.start || '') : '';
    $('#tEnd').value = t ? (t.end || '') : '';
    $('#tEstimate').value = t ? (t.estimateMin || '') : '';
    $('#tReminder').value = t ? String(t.reminderMin) : '-1';
    $('#tStatus').value = t ? t.status : 'todo';
    const rec = t ? (t.rec || { type: 'none', every: 1, weekdays: [] }) : { type: 'none', every: 1, weekdays: [] };
    $('#tRecType').value = rec.type;
    $('#tRecEvery').value = rec.every || 1;
    $('#tGoal').value = t ? (t.goalId || '') : '';
    $('#tDepends').value = t ? (t.dependsOn || '') : '';
    draftSubs = t ? (t.subtasks || []).map(s => ({ ...s })) : [];
    draftAttach = t ? (t.attachments || []).map(a => ({ ...a })) : [];
    draftComments = t ? (t.comments || []).map(c => ({ ...c })) : [];
    renderDrawerSubs(); renderDrawerAttach(); renderDrawerComments(); renderRecDays(rec.weekdays || []);
    toggleRecUi();
    $('#tHistoryWrap').hidden = !(t && t.history && t.history.length);
    if (t) $('#tHistory').innerHTML = (t.history || []).slice(0, 12).map(h => '<li><span>' + esc(h.text) + '</span><small>' + new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(h.ts)) + '</small></li>').join('');
    $('#tDate').value = t ? (t.date || '') : (presetDate || '');
    $('#tDeleteBtn').style.display = t ? '' : 'none';
    $('#tArchiveBtn').style.display = t ? '' : 'none';
    const wrap = $('#drawerWrap');
    wrap.hidden = false;
    requestAnimationFrame(() => wrap.classList.add('open'));
    setTimeout(() => $('#tTitle').focus(), 120);
  }
  function renderRecDays(selected) {
    const order = [6, 0, 1, 2, 3, 4, 5];
    const names = { 6: 'ش', 0: 'ی', 1: 'د', 2: 'س', 3: 'چ', 4: 'پ', 5: 'ج' };
    const full = { 6: 'شنبه', 0: 'یکشنبه', 1: 'دوشنبه', 2: 'سه‌شنبه', 3: 'چهارشنبه', 4: 'پنجشنبه', 5: 'جمعه' };
    $('#tRecDays').innerHTML = order.map(d => '<label title="' + full[d] + '"><input type="checkbox" value="' + d + '"' + ((selected || []).includes(d) ? ' checked' : '') + '><span>' + names[d] + '</span></label>').join('');
  }
  function toggleRecUi() {
    const type = $('#tRecType').value;
    $('#tRecEveryWrap').hidden = !(type === 'daily' || type === 'weekly' || type === 'monthly');
    $('#tRecDays').hidden = !(type === 'weekly' || type === 'custom');
    if ((type === 'weekly' || type === 'custom') && !$('#tRecDays').innerHTML) renderRecDays([]);
  }
  function renderDrawerSubs() {
    $('#tSubList').innerHTML = draftSubs.map((s, i) =>
      '<div class="sub-row' + (s.done ? ' done' : '') + '"><input type="checkbox" data-subdone="' + i + '"' + (s.done ? ' checked' : '') + ' style="width:18px;height:18px;accent-color:var(--acc)"><input type="text" class="sub-title" data-subtitle="' + i + '" value="' + esc(s.title) + '"><button type="button" class="t-act" data-subdel="' + i + '">' + ICON('i-x') + '</button></div>'
    ).join('');
    $$('#tSubList [data-subdone]').forEach(c => c.addEventListener('change', () => { draftSubs[+c.dataset.subdone].done = c.checked; renderDrawerSubs(); }));
    $$('#tSubList [data-subtitle]').forEach(inp => inp.addEventListener('input', () => { draftSubs[+inp.dataset.subtitle].title = inp.value; }));
    $$('#tSubList [data-subdel]').forEach(b => b.addEventListener('click', () => { draftSubs.splice(+b.dataset.subdel, 1); renderDrawerSubs(); }));
  }
  function renderDrawerAttach() {
    $('#tAttachList').innerHTML = draftAttach.map((a, i) =>
      '<div class="attach-item">' + ICON('i-link') + '<a href="' + esc(a.url) + '" target="_blank" rel="noopener">' + esc(a.url) + '</a><button type="button" class="t-act" data-attdel="' + i + '">' + ICON('i-x') + '</button></div>'
    ).join('');
    $$('#tAttachList [data-attdel]').forEach(b => b.addEventListener('click', () => { draftAttach.splice(+b.dataset.attdel, 1); renderDrawerAttach(); }));
  }
  function renderDrawerComments() {
    $('#tComments').innerHTML = draftComments.map(c =>
      '<div class="comment">' + esc(c.text) + '<small>' + esc(c.author) + ' · ' + new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(c.ts)) + '</small></div>'
    ).join('') || '<p class="muted small" style="margin:0">نظری ثبت نشده است</p>';
  }
  function closeDrawer() {
    const wrap = $('#drawerWrap');
    wrap.classList.remove('open');
    setTimeout(() => { if (!wrap.classList.contains('open')) wrap.hidden = true; }, 380);
  }
  function saveDrawer(e) {
    e.preventDefault();
    const title = $('#tTitle').value.trim();
    if (!title) { toast('عنوان کار را وارد کن', { type: 'err' }); return; }
    const prioEl = document.querySelector('#tPriority input:checked');
    const recType = $('#tRecType').value;
    let weekdays = [];
    if (recType === 'weekly' || recType === 'custom') weekdays = $$('#tRecDays input:checked').map(i => +i.value);
    let depId = ($('#tDepends').value && (!editingTask || $('#tDepends').value !== editingTask.id)) ? $('#tDepends').value : null;
    if (depId && editingTask) {
      let _cur = S.tasks.find(x => x.id === depId), _g2 = 0;
      while (_cur && _g2++ < 1000) { if (_cur.id === editingTask.id) { depId = null; toast('این وابستگی یک چرخه می‌سازد و حذف شد', { type: 'err' }); break; } _cur = _cur.dependsOn ? S.tasks.find(x => x.id === _cur.dependsOn) : null; }
    }
    const data = {
      title,
      notes: $('#tNotes').value.trim(),
      projectId: $('#tProject').value || '',
      assignee: $('#tAssignee').value.trim(),
      tags: $('#tTags').value.split(/[،,]/).map(x => x.trim()).filter(Boolean),
      priority: prioEl ? +prioEl.value : 4,
      date: $('#tDate').value || '',
      start: $('#tStart').value || '',
      end: $('#tEnd').value || '',
      estimateMin: Math.max(0, parseInt($('#tEstimate').value, 10) || 0),
      reminderMin: parseInt($('#tReminder').value, 10),
      status: $('#tStatus').value,
      rec: { type: recType, every: Math.max(1, parseInt($('#tRecEvery').value, 10) || 1), weekdays },
      goalId: $('#tGoal').value || null,
      dependsOn: depId,
      subtasks: draftSubs.filter(s => s.title.trim()).map(s => ({ id: s.id || Store.uid('s'), title: s.title.trim(), done: !!s.done })),
      attachments: draftAttach,
      comments: draftComments,
      updatedAt: Date.now(),
    };
    if (editingTask) {
      const t = editingTask;
      const changes = [];
      if (t.title !== data.title) changes.push('عنوان تغییر کرد');
      if (t.date !== data.date) changes.push('تاریخ تغییر کرد');
      if (t.priority !== data.priority) changes.push('اولویت تغییر کرد');
      if (t.status === 'done' && data.status !== 'done') changes.push('وضعیت برگشت');
      if (t.projectId !== data.projectId) changes.push('پروژه تغییر کرد');
      const wasDone = t.status === 'done';
      Object.assign(t, data);
      if (data.status === 'done' && !wasDone) t.doneAt = Date.now();
      if (data.status !== 'done') t.doneAt = null;
      changes.forEach(c => Store.pushHistory(t, c));
      if (!changes.length) Store.pushHistory(t, 'ویرایش شد');
      Store.logActivity('edit', 'کار «' + title + '» ویرایش شد');
      toast('کار «' + title + '» ذخیره شد');
    } else {
      const nt = {
        id: Store.uid('t'), ...data,
        archived: false, order: planNextOrder(), spentMin: 0,
        history: [{ ts: Date.now(), text: 'کار ساخته شد' }],
        createdAt: Date.now(), doneAt: data.status === 'done' ? Date.now() : null,
      };
      S.tasks.push(nt);
      Store.logActivity('add', 'کار «' + title + '» اضافه شد');
      toast('کار «' + title + '» ساخته شد');
    }
    Store.save(); closeDrawer(); rerenderCurrent();
  }
  function planNextOrder() { return S.tasks.reduce((m, t) => Math.max(m, t.order || 0), 0) + 1; }

  /* ================= مودال ================= */
  let modalReturnFocus = null;
  function openModal(title, bodyHTML) {
    modalReturnFocus = document.activeElement;
    $('#modalTitle').textContent = title;
    $('#modalBody').innerHTML = bodyHTML;
    const wrap = $('#modalWrap');
    wrap.hidden = false;
    requestAnimationFrame(() => wrap.classList.add('open'));
  }
  function closeModal() {
    const wrap = $('#modalWrap');
    wrap.classList.remove('open');
    setTimeout(() => { if (!wrap.classList.contains('open')) wrap.hidden = true; }, 280);
    if (modalReturnFocus) {
      const t = modalReturnFocus; modalReturnFocus = null;
      setTimeout(() => { if (document.activeElement === document.body || wrap.contains(document.activeElement)) t.focus(); }, 300);
    }
  }
  function confirmModal(title, text, btnLabel, onYes) {
    openModal(title, '<p class="confirm-text">' + esc(text) + '</p><div class="modal-actions"><button class="danger-btn" id="cfYes">' + esc(btnLabel) + '</button><button class="ghost-btn" id="cfNo">انصراف</button></div>');
    $('#cfYes').addEventListener('click', () => { closeModal(); onYes(); });
    $('#cfNo').addEventListener('click', closeModal);
  }

  /* ================= افزودن سریع + زبان طبیعی ================= */
  function nlChips(p) {
    const chips = [];
    if (p.date) chips.push('<span class="chip blue">' + Store.faDateShort(p.date) + ' · ' + Store.weekdayFa(Store.parseISO(p.date)) + '</span>');
    if (p.start) chips.push('<span class="chip blue">' + ICON('i-clock') + ' ' + Store.fmtTime(p.start) + (p.end ? ' تا ' + Store.fmtTime(p.end) : '') + '</span>');
    if (p.priority <= 2) chips.push(prioChip(p.priority));
    else if (p.priority === 3) chips.push(prioChip(3));
    if (p.estimateMin) chips.push('<span class="chip">' + Store.fn(p.estimateMin) + ' دقیقه</span>');
    if (p.recurrence.type !== 'none') chips.push('<span class="chip">' + ICON('i-repeat') + ' ' + ({ daily: 'روزانه', weekly: 'هفتگی', monthly: 'ماهانه', custom: 'سفارشی' }[p.recurrence.type]) + '</span>');
    p.tags.forEach(tg => chips.push('<span class="tag-chip">#' + esc(tg) + '</span>'));
    if (p.projectId) { const pr = projById(p.projectId); if (pr) chips.push('<span class="chip"><span class="proj-dot" style="background:' + pr.color + '"></span>' + esc(pr.title) + '</span>'); }
    return chips.join('');
  }
  function refreshNlPreview() {
    const v = $('#quickInput').value.trim();
    $('#nlPreview').innerHTML = v ? nlChips(Store.parseQuickAdd(v, S.projects)) : '';
  }
  function quickAddSubmit() {
    const v = $('#quickInput').value.trim();
    if (!v) { toast('متن کار را بنویس', { type: 'err' }); return; }
    const p = Store.parseQuickAdd(v, S.projects);
    if (!p.title) { toast('عنوان کار را هم بنویس', { type: 'err' }); return; }
    const nt = {
      id: Store.uid('t'), title: p.title, notes: '', projectId: p.projectId, tags: p.tags,
      priority: p.priority, date: p.date, start: p.start, end: p.end, estimateMin: p.estimateMin,
      reminderMin: -1, rec: p.recurrence, status: 'todo', archived: false,
      subtasks: [], dependsOn: null, attachments: [], assignee: '', goalId: null,
      comments: [], history: [{ ts: Date.now(), text: 'از افزودن سریع ساخته شد' }],
      order: planNextOrder(), spentMin: 0, createdAt: Date.now(), updatedAt: Date.now(), doneAt: null,
    };
    S.tasks.push(nt);
    Store.logActivity('add', 'کار «' + p.title + '» اضافه شد');
    Store.save();
    $('#quickInput').value = '';
    $('#nlPreview').innerHTML = '';
    toast('کار «' + p.title + '» اضافه شد', { undo: () => { S.tasks = S.tasks.filter(x => x.id !== nt.id); Store.save(); rerenderCurrent(); } });
    if (currentRoute().page !== 'today') location.hash = '#/';
    rerenderCurrent();
  }

  /* ================= اعلان‌ها/یادآورها ================= */
  function buildAlerts() {
    const out = [];
    const today = Store.todayISO();
    const overdue = liveTasks().filter(t => lastMissed(t));
    if (overdue.length) out.push({ icon: 'i-clock', cls: '', text: Store.fn(overdue.length) + ' کار عقب‌افتاده داری', sub: overdue.slice(0, 2).map(t => t.title).join(' · '), href: '#/' });
    const soon = instancesOn(today).filter(x => !x.done && x.t.start && x.t.reminderMin >= 0);
    soon.slice(0, 3).forEach(x => out.push({
      icon: 'i-bell', cls: 'info',
      text: '«' + x.t.title + '» ساعت ' + Store.fmtTime(x.t.start),
      sub: x.t.reminderMin === 0 ? 'یادآور در زمان شروع' : Store.fn(x.t.reminderMin) + ' دقیقه قبل یادآوری می‌شود',
      href: '#/',
    }));
    S.habits.filter(h => !h.archived).forEach(h => {
      const st = habitStreak(h);
      const doneToday = S.habitLog[h.id] && S.habitLog[h.id][today];
      if (st >= 3 && !doneToday) out.push({ icon: 'i-flame', cls: '', text: 'زنجیره «' + h.name + '» در خطر است (' + Store.fn(st) + ' روز)', sub: 'امروز انجامش بده تا زنجیره قطع نشود', href: '#/habits' });
    });
    const unprocEmails = (S.emails || []).filter(m => !m.processed);
    if (unprocEmails.length) out.push({ icon: 'i-mail', cls: 'info', text: Store.fn(unprocEmails.length) + ' ایمیل بررسی‌نشده داری', sub: 'از کارت «ایمیل‌ها» در صفحه امروز کارهایشان را بساز تا چیزی جا نماند', href: '#/' });
    const pausedAuto = S.automations && S.automations.find(a => !a.running);
    const snz = S.snoozedAlerts || {};
    const nowTs = Date.now();
    return out.filter(a => !(+snz[a.text] > nowTs));
  }
  function renderBell() {
    const list = buildAlerts();
    $('#bellList').innerHTML = list.length ? list.map(a =>
      '<div class="bell-item" data-href="' + a.href + '" data-alert-text="' + esc(a.text) + '"><span class="bell-ic ' + a.cls + '">' + ICON(a.icon) + '</span><div><p>' + esc(a.text) + '</p><small>' + esc(a.sub || '') + '</small></div><span class="bell-snooze"><button type="button" class="mini-btn" data-snooze-h="1" aria-label="تعویق هشدار یک ساعت">۱ ساعت</button><button type="button" class="mini-btn" data-snooze-h="24" aria-label="تعویق هشدار تا فردا">فردا</button></span></div>'
    ).join('') : '<div class="sr-empty">هشدار فعالی نیست</div>';
    $$('#bellList .bell-item').forEach(el => el.addEventListener('click', () => { closePops(); location.hash = el.dataset.href; }));
    $$('#bellList [data-snooze-h]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      const key = b.closest('.bell-item').dataset.alertText;
      const hours = +b.dataset.snoozeH || 1;
      if (!S.snoozedAlerts) S.snoozedAlerts = {};
      S.snoozedAlerts[key] = Date.now() + hours * 3600 * 1000;
      Store.save(); renderBell(); updateBadges();
      toast(hours >= 24 ? 'هشدار تا فردا تعویق افتاد' : 'هشدار یک ساعت تعویق افتاد', { undo: () => { delete S.snoozedAlerts[key]; Store.save(); renderBell(); updateBadges(); } });
    }));
  }
  function notifyBrowser(title, body) {
    try {
      if (S.settings.notifications && 'Notification' in window && Notification.permission === 'granted') new Notification(title, { body });
    } catch (e) {}
  }
  function reminderTick() {
    const now = new Date();
    const today = Store.todayISO();
    instancesOn(today).forEach(x => {
      const t = x.t;
      if (x.done || !t.start || t.reminderMin < 0) return;
      const [h, mi] = t.start.split(':').map(Number);
      const fireAt = new Date(now); fireAt.setHours(h, mi, 0, 0); fireAt.setMinutes(fireAt.getMinutes() - t.reminderMin);
      const key = t.id + '@' + today;
      if (now >= fireAt && now < new Date(fireAt.getTime() + 3 * 60000) && !S.notified[key]) {
        S.notified[key] = Date.now();
        Store.save();
        toast('یادآور: «' + t.title + '» ساعت ' + Store.fmtTime(t.start));
        notifyBrowser('یادآور', t.title);
      }
    });
  }

  /* ================= جستجو ================= */
  let searchTimer = null;
  function renderSearch(q) {
    const panel = $('#searchPanel');
    if (!q || q.length < 2) { panel.classList.remove('open'); return; }
    const items = [];
    const sqs = s2 => saNorm(s2).replace(/ /g, '').toLowerCase();
    const qs = sqs(q);
    S.tasks.filter(t => !t.archived && (sqs(t.title).includes(qs) || sqs(t.notes || '').includes(qs) || (t.tags || []).some(x => sqs(x).includes(qs)))).slice(0, 5)
      .forEach(t => items.push({ icon: 'i-check', t: t.title, s: (projById(t.projectId) || {}).title || 'بدون پروژه', act: () => openDrawer(t.id) }));
    S.projects.filter(p => sqs(p.title).includes(qs)).slice(0, 2)
      .forEach(p => items.push({ icon: 'i-folder', t: p.title, s: 'پروژه', act: () => { selProject = p.id; location.hash = '#/projects'; } }));
    S.habits.filter(h => sqs(h.name).includes(qs)).slice(0, 2)
      .forEach(h => items.push({ icon: 'i-repeat', t: h.name, s: 'عادت', act: () => { location.hash = '#/habits'; } }));
    panel.innerHTML = items.length ? items.map((it, i) => '<button class="sr-item" data-sri="' + i + '"><span class="bell-ic info">' + ICON(it.icon) + '</span><span><b>' + esc(it.t) + '</b><small>' + esc(it.s) + '</small></span></button>').join('') : '<div class="sr-empty">نتیجه‌ای پیدا نشد</div>';
    panel.classList.add('open');
    $$('#searchPanel [data-sri]').forEach((b, i) => b.addEventListener('click', () => { panel.classList.remove('open'); items[i].act(); }));
  }

  /* ================= پاپ‌اور ================= */
  function closePops(except) { $$('.pop').forEach(p => { if (p !== except) p.classList.remove('open'); }); }
  function togglePop(panel) {
    const was = panel.classList.contains('open');
    closePops(panel);
    panel.classList.toggle('open', !was);
    if (!was && panel.id === 'bellPanel') renderBell();
  }

  /* ================= تم/فونت/قفل ================= */
  function applyTheme() {
    const mode = S.settings.theme || 'system';
    const dark = mode === 'dark' || (mode === 'system' && !window.matchMedia('(prefers-color-scheme: light)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    const ic = $('#themeIcon'); if (ic) ic.setAttribute('href', dark ? '#i-sun' : '#i-moon');
  }
  async function hashPin(pin) {
    try {
      if (window.crypto && crypto.subtle) {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('nimbra-planner:' + pin));
        return 's:' + [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (e) {}
    let h = 0x811c9dc5; const str = 'nimbra-planner:' + pin;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return 'f:' + (h >>> 0).toString(16);
  }
  let unlocked = !S.settings.pinHash;
  function showLock() {
    if (!S.settings.pinHash) return;
    unlocked = false;
    $('#lockWrap').hidden = false;
    $('#lockPin').value = '';
    $('#lockError').textContent = '';
    setTimeout(() => $('#lockPin').focus(), 80);
  }
  function hideLock() {
    unlocked = true;
    $('#lockWrap').hidden = true;
    showOnboarding();
  }
  async function tryUnlock() {
    const v = $('#lockPin').value.trim();
    const h = await hashPin(v);
    if (h === S.settings.pinHash) { hideLock(); toast('خوش آمدی'); }
    else {
      $('#lockError').textContent = 'پین اشتباه است';
      const card = document.querySelector('.lock-card');
      card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
    }
  }

  /* ================= ورود / ثبت‌نام ================= */
  function authError(msg) { const el = $('#authErr'); if (el) el.textContent = msg || ''; }
  function verifyErr(msg) { const el = $('#verifyErr'); if (el) el.textContent = msg || ''; }
  function maskEmail(email) { const p = String(email || '').split('@'); return (p[0] ? p[0].slice(0, 2) : '*') + '•••@' + (p[1] || ''); }
  function maskPhone(ph) { ph = String(ph || ''); return ph.length > 4 ? ph.slice(0, 2) + '•••' + ph.slice(-4) : ph; }
  let currentVerify = null;
  let verifyTimerInt = null;
  function stopVerifyTicker() { if (verifyTimerInt) { clearInterval(verifyTimerInt); verifyTimerInt = null; } }
  function startVerifyTicker() {
    stopVerifyTicker();
    const tick = () => {
      const p = Store.loadPending();
      const tEl = $('#verifyTimer'), rB = $('#resendBtn');
      if (!p || !currentVerify || p.email !== currentVerify.email) { if (tEl) tEl.textContent = 'کد منقضی شده؛ کد جدید بگیر.'; if (rB) rB.disabled = false; return; }
      const now = Date.now();
      const left = Math.max(0, p.expires - now);
      const mm = Math.floor(left / 60000), ss = Math.floor((left % 60000) / 1000);
      if (tEl) tEl.textContent = left > 0 ? ('کد تا ' + Store.faDigits(pad(mm) + ':' + pad(ss)) + ' معتبر است.') : 'کد منقضی شده؛ کد جدید بگیر.';
      if (rB) {
        const cool = Math.ceil((60000 - (now - p.lastSent)) / 1000);
        if (cool > 0) { rB.disabled = true; rB.textContent = 'ارسال دوباره (' + Store.fn(cool) + ')'; }
        else { rB.disabled = false; rB.textContent = 'ارسال دوباره کد'; }
      }
    };
    tick();
    verifyTimerInt = setInterval(tick, 300);
  }
  function codePreviewHtml(code, email, phone) {
    let h = '<div class="code-preview"><div class="cp-mail"><span class="cp-from">ایمیل دریافتی — برنامه‌ریز روزانه</span>کد تأیید حسابت: <b class="cp-code" dir="ltr">' + code + '</b><br><small class="muted">این کد تا ۲ دقیقه معتبر است؛ اگر خودت ثبت‌نام نکرده‌ای، نادیده بگیر.</small></div>';
    if (phone) h += '<div class="cp-sms"><span class="cp-from">پیامک — ' + maskPhone(phone) + '</span>کد تأیید شما: <b class="cp-code" dir="ltr">' + code + '</b></div>';
    return h + '</div>';
  }
  function showVerifyPanel(email, phone, code) {
    currentVerify = { email, phone: phone || '' };
    const tabs = document.querySelector('.auth-tabs'); if (tabs) tabs.hidden = true;
    const sf = $('#signupForm'), lf = $('#loginForm'), vf = $('#verifyForm');
    if (sf) sf.hidden = true;
    if (lf) lf.hidden = true;
    if (vf) vf.hidden = false;
    const dest = $('#verifyDest');
    if (dest) dest.textContent = 'کد تأیید به ایمیل ' + maskEmail(email) + (phone ? ' و پیامک ' + maskPhone(phone) : '') + ' ارسال شد.';
    const pv = $('#codePreview'); if (pv) pv.innerHTML = code ? codePreviewHtml(code, email, phone) : '';
    const vc = $('#vcCode'); if (vc) { vc.value = ''; setTimeout(() => vc.focus(), 120); }
    verifyErr('');
    startVerifyTicker();
  }
  function authTab(tab) {
    const su = tab === 'signup';
    const tabs = document.querySelector('.auth-tabs'); if (tabs) tabs.hidden = false;
    const vf = $('#verifyForm'); if (vf) vf.hidden = true;
    stopVerifyTicker();
    const bS = $('#authTabSignup'), bL = $('#authTabLogin'), fS = $('#signupForm'), fL = $('#loginForm');
    if (bS) bS.classList.toggle('on', su);
    if (bL) bL.classList.toggle('on', !su);
    if (fS) fS.hidden = !su;
    if (fL) fL.hidden = su;
    authError('');
  }
  function showAuth() {
    const wEl = $('#authWrap'); if (!wEl) return;
    const dw = $('#demoWrap'); if (dw && !dw.hidden) closeDemo(false);
    wEl.hidden = false;
    requestAnimationFrame(() => wEl.classList.add('open'));
    const hasUsers = Store.loadAccounts().users.length > 0;
    authTab(hasUsers ? 'login' : 'signup');
    setTimeout(() => { const t = hasUsers ? $('#liEmail') : $('#suName'); if (t) t.focus(); }, 150);
  }
  function hideAuth(instant) {
    const wEl = $('#authWrap'); if (!wEl) return;
    wEl.classList.remove('open');
    if (instant) { wEl.hidden = true; return; }
    setTimeout(() => { if (!wEl.classList.contains('open')) wEl.hidden = true; }, 280);
  }
  function afterAuth(user) {
    authError('');
    const cu0 = Store.currentUser();
    if (cu0 && cu0.gender && (cu0.gender === 'male' || cu0.gender === 'female') && !S.settings.genderSet) { S.settings.gender = cu0.gender; Store.save(); }
    cloudPull();
    unlocked = !S.settings.pinHash;
    hideAuth(true);
    applyVisualSettings();
    fillSettings();
    fillProjectSelects();
    fillGoalSelect();
    navigate();
    if (S.settings.pinHash) showLock(); else showOnboarding();
    toast('خوش آمدی، ' + user.name);
  }
  function bindAuth() {
    const tS = $('#authTabSignup'), tL = $('#authTabLogin');
    if (tS) tS.addEventListener('click', () => authTab('signup'));
    if (tL) tL.addEventListener('click', () => authTab('login'));
    const sf = $('#signupForm');
    if (sf) sf.addEventListener('submit', e => {
      e.preventDefault();
      const name = $('#suName').value;
      const email = $('#suEmail').value.trim().toLowerCase();
      const phone = ($('#suPhone') ? $('#suPhone').value : '').trim();
      const r0 = Store.signup(name, email, $('#suPass').value, phone, ($('#suGender') ? $('#suGender').value : ''));
      if (r0.error) { authError(r0.error); return; }
      const btn = $('#signupBtn');
      btn.disabled = true; btn.textContent = 'در حال ارسال کد تأیید…';
      setTimeout(() => {
        btn.disabled = false; btn.textContent = 'ثبت‌نام و شروع';
        const r = Store.sendCode(email);
        if (r.error && !r.code) { authError(r.error); return; }
        showVerifyPanel(email, phone, r.code);
      }, 900);
    });
    const lf = $('#loginForm');
    if (lf) lf.addEventListener('submit', e => {
      e.preventDefault();
      const r = Store.login($('#liEmail').value, $('#liPass').value);
      if (r.needVerify) {
        const sr = Store.sendCode(r.user.email);
        const code = sr.ok ? sr.code : ((Store.loadPending() || {}).code || '');
        showVerifyPanel(r.user.email, r.user.phone || '', code);
        return;
      }
      if (r.error) { authError(r.error); return; }
      afterAuth(r.user);
    });
    const vf = $('#verifyForm');
    if (vf) vf.addEventListener('submit', e => {
      e.preventDefault();
      if (!currentVerify) return;
      const r = Store.verifyCode(currentVerify.email, $('#vcCode').value);
      if (r.error) { verifyErr(r.error); return; }
      stopVerifyTicker();
      afterAuth(r.user);
    });
    const rb = $('#resendBtn');
    if (rb) rb.addEventListener('click', () => {
      if (!currentVerify) return;
      const r = Store.sendCode(currentVerify.email);
      if (r.error) { verifyErr(r.error); startVerifyTicker(); return; }
      const pv = $('#codePreview');
      if (pv) pv.innerHTML = codePreviewHtml(r.code, currentVerify.email, currentVerify.phone);
      const vc = $('#vcCode'); if (vc) vc.value = '';
      verifyErr('');
      startVerifyTicker();
      toast('کد جدید ارسال شد');
    });
    const vb = $('#verifyBack');
    if (vb) vb.addEventListener('click', () => { stopVerifyTicker(); authTab('login'); });
  }

  /* ================= آنبوردینگ ================= */
  const OB_STEPS = [
    { icon: 'i-grid', title: 'به برنامه‌ریز روزانه خوش آمدی', body: 'همه کارها، عادت‌ها و تمرکزت اینجا یکجا مدیریت می‌شه — و همه‌چیز روی همین دستگاه ذخیره می‌شه، حتی آفلاین.' },
    { icon: 'i-plus', title: 'افزودن سریع با زبان طبیعی', body: 'فقط بنویس: <code>فردا ساعت ۹ جلسه !فوری #کاری</code><br>تاریخ، ساعت، اولویت و برچسب خودکار تشخیص داده می‌شه. با میکروفون هم می‌تونی بگی.' },
    { icon: 'i-zap', title: 'تمرکز و عادت‌ها', body: 'از بخش «تمرکز» پومودورو شروع کن و زنجیره عادت‌ها رو در «عادت‌ها» بساز. آخر روز هم یک مرور کوتاه در «مرور و ژورنال» ثبت کن.' },
  ];
  let obIdx = 0;
  function renderOb() {
    const s = OB_STEPS[obIdx];
    $('#obBody').innerHTML = '<span class="ob-ic">' + ICON(s.icon) + '</span><h3>' + s.title + '</h3><p>' + s.body + '</p>';
    $('#obDots').innerHTML = OB_STEPS.map((_, i) => '<span class="' + (i === obIdx ? 'on' : '') + '"></span>').join('');
    $('#obNext').textContent = obIdx === OB_STEPS.length - 1 ? 'شروع کنیم' : 'ادامه';
  }
  function showOnboarding() {
    const aw0 = $('#authWrap'); if (aw0 && !aw0.hidden) return;
    if (S.settings.onboarded) return;
    if (S.settings.pinHash && !unlocked) return;
    obIdx = 0; renderOb();
    const wrap = $('#onboardWrap');
    wrap.hidden = false;
    requestAnimationFrame(() => wrap.classList.add('open'));
  }
  function finishOnboarding() {
    S.settings.onboarded = true;
    Store.save();
    const wrap = $('#onboardWrap');
    if (!wrap) return;
    wrap.classList.remove('open');
    setTimeout(() => { if (!wrap.classList.contains('open')) wrap.hidden = true; }, 280);
    setTimeout(() => scheduleAutoDemo(currentRoute().page), 380);
  }

  /* ================= روتر ================= */
  /* ---------- دموهای آموزشی متحرک هر بخش ---------- */
  const DEMOS = {
    finance: {
      title: 'ثبت خرج و درآمد',
      desc: 'هر هزینه و درآمد را در چند ثانیه ثبت کن؛ موجودی کل و خرج هر دسته را یک نگاه می‌بینی.',
      html: '<div class="mock-win"><div class="mock-bar"><i></i><i></i><i></i><span>مالی</span></div><div class="mock-row demo-rowin" style="--d:.3s"><span class="mock-line" style="width:52%"></span><span class="mock-chip red sm">خرج ماه</span></div><div class="mock-row demo-rowin" style="--d:.9s"><span class="mock-line" style="width:38%"></span><span class="mock-chip demo-pop" style="--d:1.5s">موجودی همین حالا</span></div></div>',
    },
    books: {
      title: 'مهلت خواندن کتاب',
      desc: 'برای هر کتاب مهلت بگذار و با دکمه‌های +۱۰ و +۳۰ صفحه پیشرفتت را ثبت کن؛ مهلت گذشته خودش هشدار می‌دهد.',
      html: '<div class="mock-win"><div class="mock-bar"><i></i><i></i><i></i><span>کتابخانه</span></div><div class="mock-row demo-rowin" style="--d:.3s"><span class="mock-line" style="width:60%"></span><span class="mock-chip demo-pop" style="--d:1.2s">٪۴۵ خوانده شده</span></div><div class="mock-row demo-rowin" style="--d:1s"><span class="mock-line" style="width:34%"></span><span class="mock-chip blue sm">تا مهلت مانده</span></div></div>',
    },
    study: {
      title: 'ساعت مطالعه و هدف هر درس',
      desc: 'با تایمر یا ثبت دستی، ساعت مطالعهٔ درسی و غیردرسی هر درس را ثبت کن؛ پیشرفت نسبت به هدف هفتگی و روند آزمون‌ها خودش تحلیل می‌شود.',
      html: '<div class="mock-win"><div class="mock-bar"><i></i><i></i><i></i><span>درس و کنکور</span></div><div class="mock-row demo-rowin" style="--d:.3s"><span class="mock-line" style="width:56%"></span><span class="mock-chip blue sm">مطالعهٔ امروز</span></div><div class="mock-row demo-rowin" style="--d:.9s"><span class="mock-line" style="width:40%"></span><span class="mock-chip demo-pop" style="--d:1.5s">فیزیک: ٪۸۰ هدف هفتگی</span></div></div>',
    },
    today: {
      title: 'افزودن سریع با زبان طبیعی',
      desc: 'کافی است بنویسی «فردا ساعت ۹ جلسه» و Enter بزنی؛ تاریخ، ساعت، اولویت و برچسب خودش تشخیص داده می‌شود.',
      html: '<div class="mock-win"><div class="mock-bar"><i></i><i></i><i></i><span>امروز</span></div>' +
        '<div class="mock-qa"><span class="mock-plus">+</span><span class="mock-type" data-typewriter="فردا ساعت ۹ جلسه با مدیر"></span><span class="mock-caret"></span></div>' +
        '<div class="mock-chips"><span class="mock-chip blue demo-pop" style="--d:2.1s">فردا</span><span class="mock-chip blue demo-pop" style="--d:2.35s">۹:۰۰</span><span class="mock-chip red demo-pop" style="--d:2.6s">فوری</span><span class="mock-chip demo-pop" style="--d:2.85s">#کاری</span></div>' +
        '<div class="mock-row demo-rowin" style="--d:3.1s"><span class="mock-check demo-tick" style="--d:4s"></span><span class="mock-line" style="width:44%"></span><span class="mock-chip red sm">فوری و مهم</span></div></div>',
    },
    calendar: {
      title: 'کشیدن کار روی روز تقویم',
      desc: 'کار را از فهرست امروز بگیر و روی روز دلخواه رها کن؛ اگر ساعت‌ها تداخل داشته باشند همین‌جا هشدار می‌دهد.',
      html: '<div class="mock-win"><div class="mock-bar"><i></i><i></i><i></i><span>تقویم</span></div>' +
        '<div class="mock-cal"><div><div class="mock-row sm"><span class="mock-check"></span><span class="mock-line" style="width:56%"></span></div><div class="mock-row sm"><span class="mock-check"></span><span class="mock-line" style="width:40%"></span></div></div>' +
        '<div class="mock-month"><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span class="hot"></span><span></span><span></span></div>' +
        '<span class="mock-taskchip">جلسه با مدیر</span></div>' +
        '<div class="mock-chips"><span class="mock-chip red demo-pop" style="--d:4.4s">تداخل ساعت!</span></div></div>',
    },
    projects: {
      title: 'پروژه‌ها و نوار پیشرفت',
      desc: 'برای هر موضوع یک پروژه بساز؛ نوار پیشرفت و کارهایش خودکار به‌روز می‌شود.',
      html: '<div class="mock-win"><div class="mock-bar"><i></i><i></i><i></i><span>پروژه‌ها</span></div>' +
        '<div class="mock-row demo-rowin" style="--d:.15s"><span class="mock-dot" style="background:#3b82f6"></span><span class="mock-line" style="width:24%"></span><span class="mock-barline"><i class="bar-fill" style="--d:.5s;width:72%;background:#3b82f6"></i></span><b data-countto="72" data-suffix="٪" style="font-size:11px">۰٪</b></div>' +
        '<div class="mock-row demo-rowin" style="--d:.45s"><span class="mock-dot" style="background:#a78bfa"></span><span class="mock-line" style="width:30%"></span><span class="mock-barline"><i class="bar-fill" style="--d:.8s;width:45%;background:#a78bfa"></i></span><b data-countto="45" data-suffix="٪" style="font-size:11px">۰٪</b></div>' +
        '<div class="mock-row sm demo-rowin" style="--d:1.15s"><span class="mock-check demo-tick" style="--d:1.8s"></span><span class="mock-line" style="width:48%"></span></div>' +
        '<div class="mock-row sm demo-rowin" style="--d:1.4s"><span class="mock-check"></span><span class="mock-line" style="width:36%"></span><span class="mock-chip demo-pop" style="--d:2s">کار</span></div></div>',
    },
    habits: {
      title: 'عادت روزانه و زنجیره',
      desc: 'عادت بساز و هر روز تیکش بزن تا زنجیره‌ات ساخته شود؛ روتین صبح و شب هم چک‌لیست ثابت توست.',
      html: '<div class="mock-win"><div class="mock-bar"><i></i><i></i><i></i><span>عادت‌های امروز</span></div>' +
        '<div class="mock-row demo-rowin" style="--d:.15s"><span class="mock-check demo-tick" style="--d:.5s"></span><span class="mock-line" style="width:38%"></span><span class="mock-chip amber demo-pop" style="--d:1s"><svg style="width:11px;height:11px;vertical-align:-1px"><use href="#i-flame"/></svg> <b data-countto="12">۰</b> روز زنجیره</span></div>' +
        '<div class="mock-row demo-rowin" style="--d:.45s"><span class="mock-check demo-tick" style="--d:.85s"></span><span class="mock-line" style="width:30%"></span><span class="mock-chip green demo-pop" style="--d:1.3s">امروز انجام شد</span></div>' +
        '<div class="mock-row demo-rowin" style="--d:.75s"><span class="mock-check"></span><span class="mock-line" style="width:34%"></span><span class="mock-barline"><i class="bar-fill" style="--d:1.1s;width:80%;background:#34d399"></i></span><b style="font-size:11px">پایبندی</b></div></div>',
    },
    focus: {
      title: 'پومودورو و تمرکز عمیق',
      desc: '۲۵ دقیقه تمرکز، بعد استراحت؛ حواس‌پرتی‌ها را همان لحظه ثبت کن تا الگوی آن‌ها را ببینی.',
      html: '<div class="mock-win"><div class="mock-bar"><i></i><i></i><i></i><span>تمرکز</span></div>' +
        '<div class="mock-flex"><div class="mock-ringwrap"><svg class="mock-ring" viewBox="0 0 86 86"><circle class="bgc" cx="43" cy="43" r="38"></circle><circle class="fgc demo-ringfg" cx="43" cy="43" r="38" style="stroke-dasharray:239;--off0:239;--off1:150"></circle></svg><div class="mock-ringc"><div><b data-countdown="1500">۲۵:۰۰</b><small>پومودورو</small></div></div></div>' +
        '<div style="flex:1"><span class="mock-btn demo-pulse">شروع تمرکز</span><div class="mock-chips"><span class="mock-chip red demo-pop" style="--d:3.2s">پیام! حواس‌پرتی ثبت شد</span></div></div></div></div>',
    },
    goals: {
      title: 'هدف و پیشرفت زنده',
      desc: 'کارها را در ویرایششان به یک هدف وصل کن؛ حلقه پیشرفت خودش پر می‌شود.',
      html: '<div class="mock-win"><div class="mock-bar"><i></i><i></i><i></i><span>اهداف</span></div>' +
        '<div class="mock-flex"><div class="mock-ringwrap" style="width:76px;height:76px"><svg class="mock-ring" style="width:76px;height:76px" viewBox="0 0 76 76"><circle class="bgc" cx="38" cy="38" r="30"></circle><circle class="fgc demo-ringfg" cx="38" cy="38" r="30" style="stroke-dasharray:188;--off0:188;--off1:56"></circle></svg><div class="mock-ringc"><b data-countto="70" data-suffix="٪">۰٪</b></div></div>' +
        '<div style="flex:1"><div style="font-size:12.5px;font-weight:800"><span data-countto="14">۰</span> از ۲۰ کار انجام شده</div><div class="mock-chips"><span class="mock-chip green demo-pop" style="--d:2.8s">هدف این هفته در دسترس است</span></div></div></div></div>',
    },
    review: {
      title: 'مرور پایان روز و ژورنال',
      desc: 'چند خط بنویس چه چیزی خوب پیش رفت؛ با یک دکمه از همان یادداشت یک کار واقعی بساز.',
      html: '<div class="mock-win"><div class="mock-bar"><i></i><i></i><i></i><span>ژورنال امروز</span></div>' +
        '<div class="mock-line demo-rowin" style="--d:.2s;width:78%;margin-top:8px;height:9px"></div>' +
        '<div class="mock-line demo-rowin" style="--d:.5s;width:92%;margin-top:7px;height:9px"></div>' +
        '<div class="mock-line demo-rowin" style="--d:.8s;width:55%;margin-top:7px;height:9px"></div>' +
        '<div style="margin-top:12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="mock-btn ghost demo-pulse">تبدیل به کار</span><span class="mock-chip green demo-pop" style="--d:2.6s">به‌عنوان کار ثبت شد ✓</span></div>' +
        '<div class="mock-row sm demo-rowin" style="--d:3s"><span class="mock-check demo-tick" style="--d:3.7s"></span><span class="mock-line" style="width:42%"></span></div></div>',
    },
    reports: {
      title: 'گزارش‌ها و ساعت‌های پربازده',
      desc: 'روند تکمیل کارها، دقایق تمرکز و بهترین ساعت‌های کاری‌ات را یک‌جا ببین.',
      html: '<div class="mock-win"><div class="mock-bar"><i></i><i></i><i></i><span>گزارش‌ها</span></div>' +
        '<div class="mock-flex"><div class="mock-cols" style="flex:1">' +
        '<div class="mock-col"><i class="bar-col" style="--d:.2s;height:45%"></i></div>' +
        '<div class="mock-col"><i class="bar-col" style="--d:.45s;height:70%"></i></div>' +
        '<div class="mock-col"><i class="bar-col" style="--d:.7s;height:55%"></i></div>' +
        '<div class="mock-col"><i class="bar-col" style="--d:.95s;height:92%"></i></div>' +
        '<div class="mock-col"><i class="bar-col" style="--d:1.2s;height:65%"></i></div></div>' +
        '<div style="text-align:center"><b style="font-size:22px" data-countto="42">۰</b><div style="font-size:10.5px;color:var(--muted)">کار انجام‌شده این هفته</div><span class="mock-chip blue demo-pop" style="--d:2.6s;margin-top:8px;display:inline-block">ساعت پربازده: ۹ صبح</span></div></div></div>',
    },
    archive: {
      title: 'آرشیو امن کارها',
      desc: 'کارهای تمام‌شده پاک نمی‌شوند؛ این‌جا می‌مانند تا هر وقت خواستی بازیابی‌شان کنی.',
      html: '<div class="mock-win"><div class="mock-bar"><i></i><i></i><i></i><span>آرشیو</span></div>' +
        '<div class="mock-row demo-rowin" style="--d:.2s"><span class="mock-check demo-tick" style="--d:.6s"></span><span class="mock-line" style="width:44%"></span><span class="mock-chip green demo-pop" style="--d:1.4s">انجام‌شده</span></div>' +
        '<div class="mock-row demo-rowin" style="--d:.55s"><span class="mock-check"></span><span class="mock-line" style="width:36%"></span><span class="mock-chip demo-pop" style="--d:1.7s">بایگانی</span></div>' +
        '<div style="margin-top:11px"><span class="mock-btn ghost demo-pulse">بازیابی کار</span></div></div>',
    },
    settings: {
      title: 'شخصی‌سازی و امنیت',
      desc: 'تم روشن و تاریک، رنگ برنامه، قفل پین و خروجی گرفتن از داده‌ها همه این‌جاست.',
      html: '<div class="mock-win"><div class="mock-bar"><i></i><i></i><i></i><span>تنظیمات</span></div>' +
        '<div class="mock-flex"><div class="mock-preview" style="flex:1"><div class="mock-line" style="width:52%;margin-bottom:7px"></div><div class="mock-line" style="width:78%"></div><div style="margin-top:9px"><span class="mock-accentbtn">دکمه اصلی</span></div></div>' +
        '<div style="display:flex;flex-direction:column;gap:10px;align-items:flex-start"><span class="mock-dots"><i style="background:#3b82f6"></i><i style="background:#14b8a6"></i><i style="background:#8b5cf6"></i></span>' +
        '<span style="display:flex;align-items:center;gap:7px;font-size:11px;color:var(--muted)"><span class="mock-switch"><i></i></span> حالت تمرکز</span></div></div></div>',
    },
    dayplan: {
      title: 'برنامه کامل روز: از بیداری تا خواب',
      desc: 'ساعت بیداری و خوابت را مشخص کن؛ روزت از صبحانه تا خواب، کنار کارها و تماس‌ها، در یک خط زمانی چیده می‌شود.',
      html: '<div class="mock-win"><div class="mock-bar"><i></i><i></i><i></i><span>برنامه روز</span></div>' +
        '<div class="mock-row sm demo-rowin" style="--d:.15s"><span class="mock-chip sm">۰۷:۰۰</span><span class="mock-line" style="width:30%"></span><span class="mock-chip green sm demo-pop" style="--d:.9s">بیداری</span></div>' +
        '<div class="mock-row sm demo-rowin" style="--d:.45s"><span class="mock-chip sm">۰۸:۰۰</span><span class="mock-line" style="width:36%"></span><span class="mock-chip blue sm demo-pop" style="--d:1.2s">شروع کار</span></div>' +
        '<div class="mock-row sm demo-rowin" style="--d:.75s"><span class="mock-chip sm">۱۱:۰۰</span><span class="mock-line" style="width:28%"></span><span class="mock-chip red sm demo-pop" style="--d:1.5s">تماس فوری</span></div>' +
        '<div class="mock-row sm demo-rowin" style="--d:1.05s"><span class="mock-chip sm">۲۳:۳۰</span><span class="mock-line" style="width:24%"></span><span class="mock-chip demo-pop" style="--d:1.9s">خواب</span></div></div>',
    },
    food: {
      title: 'کالری با چشم: اسلایس و قاشق',
      desc: 'غذا را انتخاب کن و بگو چند اسلایس یا چند قاشق خوردی؛ کالری همان لحظه با انیمیشن حساب می‌شود و دفترچه‌ات پر می‌شود.',
      html: '<div class="mock-win"><div class="mock-bar"><i></i><i></i><i></i><span>کالری و تغذیه</span></div>' +
        '<div class="mock-row sm demo-rowin" style="--d:.15s"><span class="mock-chip amber sm">پیتزا</span><span style="font-size:12px"><b data-countto="3">۰</b> اسلایس</span><span class="mock-chip red sm demo-pop" style="--d:1.4s"><b data-countto="810">۰</b> کالری</span></div>' +
        '<div class="mock-row sm demo-rowin" style="--d:.5s"><span class="mock-chip amber sm">قورمه‌سبزی</span><span style="font-size:12px"><b data-countto="2">۰</b> ملاقه</span><span class="mock-chip red sm demo-pop" style="--d:2s"><b data-countto="350">۰</b> کالری</span></div>' +
        '</div>',
    },
    workout: {
      title: 'ثبت ورزش و حلقه پیشرفت',
      desc: 'نوع ورزش را انتخاب کن و مدت را با اسلایدر تنظیم کن؛ کالری سوزانده‌شده و حلقه پیشرفت روزانه همان لحظه پر می‌شود.',
      html: '<div class="mock-win"><div class="mock-bar"><i></i><i></i><i></i><span>ورزش</span></div>' +
        '<div class="mock-chips"><span class="mock-chip blue demo-pop" style="--d:.3s">پیاده‌روی</span><span class="mock-chip demo-pop" style="--d:.6s">شنا</span><span class="mock-chip demo-pop" style="--d:.9s">دو</span></div>' +
        '<div class="mock-row sm demo-rowin" style="--d:1.3s"><span style="font-size:12px"><b data-countto="45">۰</b> دقیقه</span><span class="mock-chip green sm demo-pop" style="--d:1.9s">ثبت شد</span></div></div>',
    },
    calls: {
      title: 'تماس‌های امروز و فوری‌ها',
      desc: 'تماس کاری یا فوری را با ساعت ثبت کن؛ تماس‌های فوری بالای فهرست می‌آیند تا هیچ‌کدام جا نماند.',
      html: '<div class="mock-win"><div class="mock-bar"><i></i><i></i><i></i><span>تماس‌ها</span></div>' +
        '<div class="mock-row sm demo-rowin" style="--d:.15s"><span class="mock-chip red sm">۱۱:۰۰</span><span class="mock-line" style="width:38%"></span><span class="mock-chip red sm demo-pop" style="--d:1s">فوری</span></div>' +
        '<div class="mock-row sm demo-rowin" style="--d:.5s"><span class="mock-chip sm">۱۴:۰۰</span><span class="mock-line" style="width:30%"></span><span class="mock-chip demo-pop" style="--d:1.5s">تماس کاری</span></div>' +
        '<div class="mock-row sm demo-rowin" style="--d:.85s"><span class="mock-check demo-tick" style="--d:1.6s"></span><span class="mock-line" style="width:34%"></span><span class="mock-chip green sm demo-pop" style="--d:2.2s">انجام شد</span></div></div>',
    },
  };
  const DEMO_INFO = {
    today: { sec: 'صفحه امروز', items: [
      'افزودن سریع کار با جمله فارسی؛ تاریخ، ساعت، اولویت و برچسب خودکار تشخیص داده می‌شود',
      'تیک‌زدن کارها و دیدن پیشرفت امروز در یک نگاه',
      'فیلتر کارهای فوری، مهم و عقب‌افتاده',
      'خط زمانی امروز و پیشنهاد ساعت آزاد برای کار جدید',
      'ویرایش کامل هر کار: پروژه، برچسب، یادآور، تکرار، زیرکار و زمان تخمینی',
      'ساختن کار از متن ایمیل؛ ایمیل بررسی‌نشده در خلاصه صبحگاهی یادآوری می‌شود',
    ]},
    calendar: { sec: 'تقویم', items: [
      'دیدن کارها در نمای ماه، هفته و برنامهٔ روز',
      'کشیدن و رهاکردن کار روی روز دلخواه برای جابه‌جایی سریع',
      'بلوک‌بندی زمانی با تعیین ساعت شروع و پایان هر کار',
      'هشدار خودکار هنگام تداخل ساعت دو کار',
      'برنامه‌ریزی فردا در چند ثانیه',
    ]},
    projects: { sec: 'پروژه‌ها', items: [
      'ساختن پروژه با رنگ اختصاصی برای هر موضوع زندگی و کار',
      'نوار پیشرفت خودکار بر اساس کارهای انجام‌شدهٔ هر پروژه',
      'فیلتر کردن کارها بر اساس پروژه و برچسب',
      'مشاهدهٔ مجموع زمان صرف‌شده برای هر پروژه در گزارش‌ها',
    ]},
    habits: { sec: 'عادت‌ها و روتین‌ها', items: [
      'ساختن عادت روزانه و دیدن زنجیرهٔ روزهای پیاپی (استریک)',
      'روتین صبح و شب با چک‌لیست ثابت؛ قالب‌های آماده هم دارد',
      'یادآور جداگانه برای هر عادت',
      'گزارش درصد پایبندی به عادت‌ها',
    ]},
    focus: { sec: 'تمرکز', items: [
      'تایمر پومودورو و تایمر آزاد برای تمرکز عمیق',
      'شروع تمرکز مستقیم روی یک کار مشخص، با ثبت زمان واقعی صرف‌شده روی آن کار',
      'ثبت لحظه‌ای حواس‌پرتی‌ها تا الگویشان را ببینی',
      'حالت تمرکز: پنهان‌شدن ناوبری و اعلان‌ها تا پایان کار',
    ]},
    goals: { sec: 'اهداف', items: [
      'ساختن هدف روزانه، هفتگی یا ماهانه',
      'وصل‌کردن کارها به هدف از داخل ویرایش هر کار',
      'پیشرفت خودکار بر اساس کارهای انجام‌شده',
      'هدف عددی با واحد دلخواه؛ مثلاً ۱۰ جلسه در ماه',
    ]},
    review: { sec: 'مرور و ژورنال', items: [
      'نوشتن برده‌های روز، موانع و یادداشت شخصی پایان روز',
      'ثبت حس کلی روز و دیدن سابقهٔ مرورهای گذشته',
      'تبدیل هر یادداشت به کار واقعی با یک دکمه',
      'خلاصهٔ هفته و برنامه‌ریزی هفتهٔ آینده',
    ]},
    reports: { sec: 'گزارش‌ها', items: [
      'روند تکمیل کارها در ۱۴ روز اخیر',
      'دقایق تمرکز ۷ روز اخیر و زمان صرف‌شده به تفکیک پروژه',
      'ساعات پربازدهٔ روز و درصد پایبندی عادت‌ها',
      'خروجی گرفتن از گزارش به صورت فایل CSV',
    ]},
    archive: { sec: 'آرشیو', items: [
      'کارهای انجام‌شده و بایگانی‌شده این‌جا امن می‌مانند و پاک نمی‌شوند',
      'بازیابی هر کار بایگانی‌شده با یک دکمه',
      'حذف دائمی فقط وقتی خودت بخواهی',
    ]},
    settings: { sec: 'تنظیمات', items: [
      'تم روشن و تاریک، رنگ برنامه و اندازهٔ فونت',
      'قفل پین برای امنیت داده‌ها',
      'ساعت کاری، منطقهٔ زمانی و قالب روزانهٔ آماده',
      'حساب کاربری با نام و ایمیل، خروج امن و قفل پین',
      'پشتیبان خودکار و خروجی تقویم (ICS)',
      'بازگرداندن آموزش تصویری هر بخش',
    ]},
    dayplan: { sec: 'برنامه روز', items: [
      'تعیین ساعت بیداری و خواب و دیدن مدت خواب شبانه',
      'خط زمانی کامل روز از صبحانه و ورزش تا پایان کار و شام',
      'میان‌بُر به کالری و ورزش امروز و تماس‌های باقی‌مانده',
      'کارهای ساعت‌دار و تماس‌ها خودکار داخل خط زمانی می‌آیند',
    ]},
    food: { sec: 'کالری و تغذیه', items: [
      'جستجوی غذای ایرانی و جهانی و ثبت مقدار با چشم: چند اسلایس، چند قاشق، چند عدد',
      'حلقه کالری باقی‌مانده امروز نسبت به هدف روزانه و ثبت لیوان‌های آب',
      'دفترچه غذایی جداگانه برای صبحانه، ناهار، شام و میان‌وعده',
      'غذای شخصی با پروتئین، چربی و کربوهیدرات و نوار هدف روزانه درشت‌مغذی‌ها',
    ]},
    workout: { sec: 'ورزش', items: [
      'ثبت ورزش با نوع و مدت؛ صحنه متحرک و کالری سوزانده‌شده همان لحظه مشخص می‌شود',
      'حلقه پیشرفت روزانه نسبت به هدف دقایق ورزش',
      'نمودار میله‌های هفت روز اخیر و زنجیره روزهای ورزشی پیاپی',
      'فهرست ورزش‌های ثبت‌شده امروز با حذف سریع',
      'کتابخانه ده مکمل ورزشی با عکس سه‌بعدی: وی، کراتین، کازئین، گینر، BCAA و…',
      'ثبت مصرف روزانه مکمل‌ها با گروه‌بندی زمانی و نمودار پایبندی هفت‌روزه',
    ]},
    calls: { sec: 'تماس‌ها', items: [
      'ثبت تماس کاری با نام و ساعت',
      'علامت «فوری» برای تماس‌های اداری مهم',
      'بالا آمدن تماس‌های فوری انجام‌نشده در بالای فهرست',
      'تیک‌زدن تماس انجام‌شده و حذف سریع',
      'خلاصه تعداد تماس امروز و فوری‌های باقی‌مانده',
    ]},
  };
  const DEMO_ORDER = Object.keys(DEMOS);
  const demoReduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let demosBound = false;
  let currentDemoPage = '';
  function fillDemoFinal(stage) {
    stage.querySelectorAll('[data-typewriter]').forEach(elm => { elm.textContent = elm.dataset.typewriter; });
    stage.querySelectorAll('[data-countdown]').forEach(elm => {
      const total = +elm.dataset.countdown;
      elm.textContent = Store.faDigits(pad(Math.floor(total / 60)) + ':' + pad(total % 60));
    });
    stage.querySelectorAll('[data-countto]').forEach(elm => {
      elm.textContent = Store.fn(+elm.dataset.countto) + (elm.dataset.suffix || '');
    });
  }
  function renderDemoScene(page) {
    const demo = DEMOS[page];
    if (!demo) return;
    currentDemoPage = page;
    const stage = $('#demoStage');
    if (!stage) return;
    stage.innerHTML = demo.html;
    stage.dataset.t0 = String(Date.now());
    if (demoReduced) fillDemoFinal(stage);
    const tEl = $('#demoTitle'); if (tEl) tEl.textContent = demo.title;
    const dEl = $('#demoDesc'); if (dEl) dEl.textContent = demo.desc;
    const info = DEMO_INFO[page];
    const sEl = $('#demoStep'); if (sEl && info) sEl.textContent = 'آموزش ' + info.sec;
    const aEl = $('#demoActions');
    if (aEl && info) aEl.innerHTML = '<h4>در ' + info.sec + ' می‌توانید:</h4><ul>' + info.items.map(t => '<li>' + t + '</li>').join('') + '</ul>';
  }
  function openDemo(page) {
    if (!DEMOS[page]) page = 'today';
    const wrap = $('#demoWrap');
    if (!wrap) return;
    renderDemoScene(page);
    if (wrap.hidden) {
      wrap.hidden = false;
      requestAnimationFrame(() => wrap.classList.add('open'));
    }
  }
  function markDemoSeen(page) {
    const cur = (S.settings && S.settings.hiddenTips) || [];
    if (page && !cur.includes(page)) { S.settings.hiddenTips = [...cur, page]; Store.save(); }
  }
  function closeDemo(mark) {
    const wrap = $('#demoWrap');
    if (!wrap || wrap.hidden) return;
    if (mark) markDemoSeen(currentDemoPage);
    wrap.classList.remove('open');
    setTimeout(() => { if (!wrap.classList.contains('open')) wrap.hidden = true; }, 280);
  }
  function maybeAutoDemo(page) {
    if (!DEMOS[page]) return;
    if (((S.settings.hiddenTips) || []).includes(page)) return;
    const ow = $('#onboardWrap'); if (ow && !ow.hidden) return;
    const aw = $('#authWrap'); if (aw && !aw.hidden) return;
    const dw = $('#demoWrap'); if (!dw || !dw.hidden) return;
    if (S.settings.pinHash && !unlocked) return;
    const dr = $('#drawerWrap'), mw = $('#modalWrap');
    if ((dr && !dr.hidden) || (mw && !mw.hidden)) return;
    openDemo(page);
  }
  function scheduleAutoDemo(page) {
    setTimeout(() => {
      if (currentRoute().page !== page) return;
      maybeAutoDemo(page);
    }, 450);
  }
  function initDemoSystem() {
    Object.keys(DEMOS).forEach(page => {
      const sec = document.getElementById('page-' + page);
      const head = sec && sec.querySelector('.page-head');
      if (!head || head.querySelector('[data-demo-open="' + page + '"]')) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ghost-btn demo-open-btn';
      btn.dataset.demoOpen = page;
      btn.innerHTML = '<svg><use href="#i-play"/></svg> آموزش تصویری';
      head.appendChild(btn);
    });
    if (demosBound) return;
    demosBound = true;
    document.addEventListener('click', e => {
      const c = e.target.closest ? e.target.closest('[data-demo-open]') : null;
      if (c) openDemo(c.dataset.demoOpen);
    });
    const wrap = $('#demoWrap');
    if (wrap) {
      wrap.addEventListener('click', e => { if (e.target === wrap) closeDemo(true); });
      const cx = $('#demoCloseX'); if (cx) cx.addEventListener('click', () => closeDemo(true));
      const ok = $('#demoOk'); if (ok) ok.addEventListener('click', () => closeDemo(true));
      const na = $('#demoNeverAll'); if (na) na.addEventListener('click', () => {
        S.settings.hiddenTips = [...DEMO_ORDER];
        Store.save();
        closeDemo(false);
        toast('آموزش تصویری همه بخش‌ها خاموش شد؛ از تنظیمات می‌توانید برگردانید');
      });
    }
    if (!demoReduced) setInterval(demoTick, 120);
  }
  function demoTick() {
    if (document.hidden) return;
    const wrap = document.getElementById('demoWrap');
    if (!wrap || wrap.hidden) return;
    const stage = wrap.querySelector('.demo-stage');
    if (!stage) return;
    const now = Date.now();
    let t0 = +stage.dataset.t0 || 0;
    if (!t0 || now - t0 > 60000) { t0 = now; stage.dataset.t0 = String(now); }
    const el = (now - t0) % 7000;
    stage.querySelectorAll('[data-typewriter]').forEach(elm => {
      const full = elm.dataset.typewriter;
      const n = el < 2100 ? Math.min(full.length, Math.floor(el / 80)) : (el > 6500 ? 0 : full.length);
      const tx = full.slice(0, n);
      if (elm.textContent !== tx) elm.textContent = tx;
    });
    stage.querySelectorAll('[data-countdown]').forEach(elm => {
      const total = +elm.dataset.countdown;
      const rem = Math.max(0, total - Math.floor(el / 1000));
      const tx = Store.faDigits(pad(Math.floor(rem / 60)) + ':' + pad(rem % 60));
      if (elm.textContent !== tx) elm.textContent = tx;
    });
    stage.querySelectorAll('[data-countto]').forEach(elm => {
      const target = +elm.dataset.countto;
      const p = Math.min(1, el / 2400);
      const ez = 1 - Math.pow(1 - p, 3);
      const tx = Store.fn(Math.round(target * ez)) + (elm.dataset.suffix || '');
      if (elm.textContent !== tx) elm.textContent = tx;
    });
  }
  function parseRoute() { return (location.hash || '#/').replace(/^#\/?/, '').split('/').filter(Boolean); }
  function currentRoute() { return routeInfo(parseRoute()); }
  function routeInfo(parts) {
    const a = parts[0];
    const map = {
      '': ['today', 'امروز'], dayplan: ['dayplan', 'برنامه روز'], nutrition: ['food', 'کالری و تغذیه'], food: ['food', 'کالری و تغذیه'], workout: ['workout', 'ورزش'], calls: ['calls', 'تماس‌ها'], calendar: ['calendar', 'تقویم'], projects: ['projects', 'پروژه‌ها'],
      habits: ['habits', 'عادت‌ها و روتین‌ها'], focus: ['focus', 'تمرکز'], goals: ['goals', 'اهداف'],
      review: ['review', 'مرور و ژورنال'], reports: ['reports', 'گزارش‌ها'], finance: ['finance', 'مالی'], study: ['study', 'درس و کنکور'], books: ['books', 'کتاب‌ها'], archive: ['archive', 'آرشیو'], settings: ['settings', 'تنظیمات'],
    };
    const m = map[a || ''] || map[''];
    return { page: m[0], nav: m[0], title: m[1] };
  }
  const PAGE_EL = { today: 'page-today', dayplan: 'page-dayplan', food: 'page-food', workout: 'page-workout', calls: 'page-calls', calendar: 'page-calendar', projects: 'page-projects', habits: 'page-habits', focus: 'page-focus', goals: 'page-goals', review: 'page-review', reports: 'page-reports', finance: 'page-finance', study: 'page-study', books: 'page-books', archive: 'page-archive', settings: 'page-settings' };
  function renderRoute(r) {
    switch (r.page) {
      case 'today': renderToday(); renderTodayTop3(); renderHealthPanel(); renderEmails(); break;
      case 'dayplan': renderDayPlan(); break;
      case 'food': renderNutrition(); break;
      case 'workout': renderExercise(); renderSupplements(); break;
      case 'calls': renderCallsPage(); break;
      case 'calendar': renderCalendar(); break;
      case 'projects': renderProjects(); break;
      case 'habits': renderHabits(); break;
      case 'focus': renderFocus(); break;
      case 'goals': renderGoals(); renderBodyCalc(); break;
      case 'review': renderReview(); break;
      case 'reports': renderReports(); renderBadges(); break;
      case 'finance': renderFinance(); break;
      case 'study': renderStudy(); break;
      case 'books': renderBooks(); renderCatalog(); break;
      case 'archive': renderArchive(); break;
      case 'settings': break;
    }
  }
  function navigate() {
    if (!unlocked) return;
    const dwx = $('#demoWrap'); if (dwx && !dwx.hidden) closeDemo(true);
    const r = currentRoute();
    Object.entries(PAGE_EL).forEach(([k, id]) => { const el = document.getElementById(id); if (el) el.classList.toggle('active', k === r.page); });
    $('#crumbTitle').textContent = r.title;
    const ic = document.querySelector('.crumb-ic use'); if (ic) ic.setAttribute('href', '#' + (crumbIcons[r.page] || 'i-grid'));
    slidePill(r.nav);
    document.querySelectorAll('.nav-item').forEach(a => { if (a.dataset.route === r.nav) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const active = document.querySelector('.nav-item.active');
    if (active && window.innerWidth <= 760) active.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    const main = $('#mainCol'); if (main) main.scrollTop = 0;
    renderRoute(r);
    updateBadges();
    scheduleAutoDemo(r.page);
  }
  function rerenderCurrent() { if (!unlocked) return; renderRoute(currentRoute()); updateBadges(); }
  function updateBadges() {
    const overdue = liveTasks().filter(t => lastMissed(t)).length;
    const bd = $('#bdToday');
    if (bd) { bd.hidden = !overdue; bd.textContent = Store.fn(overdue); }
    const dot = $('#bellBadge');
    if (dot) dot.classList.toggle('on', buildAlerts().length > 0 && S.bellReadTs !== Store.todayISO());
  }

  /* ================= درس و کنکور ================= */
  const stEnsure = () => { if (!Array.isArray(S.subjects)) S.subjects = []; if (!Array.isArray(S.studySessions)) S.studySessions = []; if (!Array.isArray(S.studyExams)) S.studyExams = []; };
  const stPad2 = n => String(n).padStart(2, '0');
  const stFaDigits = s => String(s).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]);
  function stFmtDur(min) {
    min = Math.round(+min || 0);
    if (min < 60) return Store.fn(min) + ' دقیقه';
    const h = Math.floor(min / 60), m = min % 60;
    return Store.fn(h) + ' ساعت' + (m ? ' و ' + Store.fn(m) + ' دقیقه' : '');
  }
  function stSum(sessions, pred) { return sessions.reduce((a, s) => a + (pred(s) ? (+s.minutes || 0) : 0), 0); }
  function stSubjectByName(name) {
    const n = String(name || '').trim().toLowerCase();
    return (S.subjects || []).find(s => s.name.trim().toLowerCase() === n) || null;
  }
  function stEnsureSubject(name) {
    let sub = stSubjectByName(name);
    if (!sub) {
      sub = { id: Store.uid('sub'), name: String(name || '').trim(), color: PROJ_COLORS[(S.subjects || []).length % PROJ_COLORS.length], targetH: 0, createdAt: Date.now() };
      S.subjects.push(sub);
    }
    return sub;
  }
  function stAddSession(subjectName, minutes, kind, dateISO, topic) {
    stEnsure();
    const sub = stEnsureSubject(subjectName);
    const rec = { id: Store.uid('st'), subject: sub.name, minutes: Math.max(1, Math.round(+minutes || 0)), kind: kind === 'free' ? 'free' : 'edu', date: dateISO || Store.todayISO(), topic: String(topic || '').trim(), ts: Date.now() };
    S.studySessions.push(rec);
    Store.save();
    return rec;
  }
  function stWeekStart() { return Store.startOfWeekSat(Store.todayISO()); }
  function stWeekSessions() { const a = stWeekStart(), b = Store.addDaysISO(a, 6); return (S.studySessions || []).filter(s => s.date >= a && s.date <= b); }
  function stTodaySessions() { const t = Store.todayISO(); return (S.studySessions || []).filter(s => s.date === t); }
  function stAdvice() {
    const out = [];
    const td = stTodaySessions(), wk = stWeekSessions(), all = S.studySessions;
    stEnsure();
    const todayMin = stSum(td, () => true);
    const weekEdu = stSum(wk, s => s.kind !== 'free');
    const weekFree = stSum(wk, s => s.kind === 'free');
    if (!all.length) {
      out.push(['zap', 'هنوز جلسه‌ای ثبت نشده است. یک درس انتخاب کن، تایمر را بزن و اولین جلسهٔ امروز را ثبت کن؛ جلسه‌های کوتاه و منظم روزانه از مطالعهٔ طولانی و مقطعی مؤثرترند.']);
    }
    let worst = null;
    (S.subjects || []).forEach(sub => {
      const t = (+sub.targetH || 0) * 60; if (!t) return;
      const w = stSum(wk, s => s.kind !== 'free' && s.subject === sub.name);
      const deficit = t - w;
      if (deficit > 0 && (!worst || deficit > worst.deficit)) worst = { sub, deficit, w, t };
    });
    if (worst) {
      const daysLeft = 7 - ((new Date().getDay() + 1) % 7);
      const perDay = Math.ceil(worst.deficit / Math.max(1, daysLeft));
      out.push(['target', 'درس «' + worst.sub.name + '» از هدف هفتگی عقب است: ' + stFmtDur(worst.w) + ' از ' + stFmtDur(worst.t) + ' خوانده‌ای. برای جبران، روزانه حدود ' + stFmtDur(perDay) + ' برایش وقت بگذار.', worst.sub.name]);
    }
    if (all.length && todayMin < 60) {
      out.push(['clock', 'مطالعهٔ امروزت تاکنون ' + stFmtDur(todayMin) + ' بوده است. حتی یک جلسهٔ ۴۵ تا ۶۰ دقیقه‌ای امروز، زنجیرهٔ روزانه‌ات را حفظ می‌کند.']);
    }
    const dailyGoal = +S.settings.stDailyMin || 0;
    if (dailyGoal > 0 && all.length && todayMin < dailyGoal) {
      out.push(['target', 'برای رسیدن به هدف روزانه‌ات (' + stFmtDur(dailyGoal) + ')، ' + stFmtDur(dailyGoal - todayMin) + ' دیگر مطالعه مانده است.', worst ? worst.sub.name : null]);
    }
    if (weekFree > weekEdu && weekFree >= 120) {
      out.push(['book', 'این هفته مطالعهٔ غیردرسی (' + stFmtDur(weekFree) + ') از درسی (' + stFmtDur(weekEdu) + ') بیشتر شده است. در دورهٔ کنکور، سهم درسی را دست‌کم دو برابر غیردرسی نگه دار.']);
    }
    let streak = 0;
    const today = Store.todayISO();
    for (let i = 0; i < 365; i++) {
      const d = Store.addDaysISO(today, -i);
      const m = stSum(all, s => s.date === d);
      if (m >= 30) streak++;
      else if (i === 0) continue;
      else break;
    }
    if (streak >= 3) {
      out.push(['zap', Store.fn(streak) + ' روز پیاپی دست‌کم ۳۰ دقیقه مطالعه داشته‌ای؛ همین نظم روزانه عامل اصلی جهش تراز است. ادامه بده!']);
    }
    const ex = [...(S.studyExams || [])].sort((a, b) => (a.date < b.date ? -1 : 1));
    if (ex.length >= 2) {
      const last = ex[ex.length - 1], prev = ex[ex.length - 2];
      const lp = (last.score != null && +last.total > 0) ? Math.round(last.score / last.total * 100) : null;
      const pp = (prev.score != null && +prev.total > 0) ? Math.round(prev.score / prev.total * 100) : null;
      if (lp != null && pp != null) {
        out.push(['chart', 'درصد آخرین آزمایشت ' + Store.fn(lp) + '٪ بوده و نسبت به آزمون قبل (' + Store.fn(pp) + '٪) ' + (lp > pp ? 'بهبود پیدا کرده است. همین روند را حفظ کن.' : lp === pp ? 'ثابت مانده است؛ تحلیل پاسخ‌های غلط را دقیق‌تر انجام بده.' : 'پایین‌تر آمده است؛ پاسخ‌های غلط را دسته‌بندی و برایشان جلسهٔ جبرانی بگذار.')]);
      }
    } else if (ex.length === 1) {
      out.push(['chart', 'اولین آزمایشت ثبت شده است. هر دو هفته یک‌بار آزمون آزمایشی بده تا روند نمره‌ات مشخص شود و نقاط ضعف زودتر دیده شوند.']);
    }
    if (!out.length) out.push(['check', 'برنامه‌ات منظم پیش می‌رود؛ هدف‌های هفتگی درس‌ها را تنظیم کن تا پیشنهادهای دقیق‌تری بر اساس عقب‌ماندگی هر درس دریافت کنی.']);
    return out.slice(0, 4);
  }
  function stFillSubjectSelect(sel, withNew) {
    if (!sel) return;
    const cur = sel.value;
    let html = (S.subjects || []).map(s => '<option value="' + esc(s.name) + '">' + esc(s.name) + '</option>').join('');
    if (withNew) html += '<option value="__new__">درس جدید…</option>';
    sel.innerHTML = html || '<option value="">هنوز درسی ثبت نشده</option>';
    if (cur && [...sel.options].some(o => o.value === cur)) sel.value = cur;
    const nw = $('#stTimerSubjectNew');
    if (nw) nw.hidden = sel.value !== '__new__';
  }
  function renderStudy() {
    stEnsure();
    const today = Store.todayISO();
    const wk = stWeekSessions(), td = stTodaySessions(), all = S.studySessions;
    const todayMin = stSum(td, () => true), todayEdu = stSum(td, s => s.kind !== 'free');
    const weekMin = stSum(wk, () => true), weekEdu = stSum(wk, s => s.kind !== 'free');
    const totalMin = stSum(all, () => true);
    stFillSubjectSelect($('#stTimerSubject'), true);
    stPaintTimer();
    const kpi = (label, val, note) => '<div class="card kpi"><div class="card-label">' + label + '</div><div class="kpi-val">' + val + '</div><div class="kpi-note">' + note + '</div></div>';
    const elK = $('#stKpis');
    if (elK) {
      elK.innerHTML =
        kpi('مطالعهٔ امروز', stFmtDur(todayMin), 'درسی: ' + stFmtDur(todayEdu) + ((+S.settings.stDailyMin || 0) > 0 ? ' · از هدف روزانه: ' + Store.fn(Math.min(100, Math.round(todayMin / (+S.settings.stDailyMin) * 100))) + '٪' : '')) +
        kpi('این هفته (شنبه تا جمعه)', stFmtDur(weekMin), 'درسی: ' + stFmtDur(weekEdu) + ' · غیردرسی: ' + stFmtDur(weekMin - weekEdu)) +
        kpi('مجموع کل مطالعه', stFmtDur(totalMin), Store.fn(all.length) + ' جلسهٔ ثبت‌شده') +
        kpi('درس‌های فعال', Store.fn(S.subjects.length), 'مجموع هدف هفتگی: ' + stFmtDur(S.subjects.reduce((a, s) => a + (+s.targetH || 0) * 60, 0)));
    }
    const barsEl = $('#stWeekBars');
    if (barsEl) {
      const days = [];
      for (let i = 6; i >= 0; i--) days.push(Store.addDaysISO(today, -i));
      const valsEdu = days.map(d => stSum(all, s => s.date === d && s.kind !== 'free'));
      const valsFree = days.map(d => stSum(all, s => s.date === d && s.kind === 'free'));
      const vals = days.map((d, i) => valsEdu[i] + valsFree[i]);
      const mx = Math.max(...vals, 60);
      barsEl.innerHTML = days.map((d, i) => {
        const h = Math.max(3, Math.round(vals[i] / mx * 100));
        const eH = vals[i] > 0 ? Math.round(valsEdu[i] / vals[i] * 100) : 0;
        const fH = Math.max(0, 100 - eH);
        return '<div class="st-bar' + (d === today ? ' today' : '') + '"><span class="st-bar-val">' + (vals[i] >= 60 ? faNum1(vals[i] / 60) + ' س' : Store.fn(vals[i])) + '</span><div class="st-bar-col" style="height:' + h + '%">' + (fH ? '<i class="st-seg-free" style="height:' + fH + '%"></i>' : '') + (eH ? '<i class="st-seg-edu" style="height:' + eH + '%"></i>' : '') + '</div><span class="muted small">' + Store.weekdayFaShort(Store.parseISO(d)) + '</span></div>';
      }).join('');
    }
    const noteEl = $('#stWeekNote');
    if (noteEl) noteEl.textContent = 'این هفته: درسی ' + stFmtDur(weekEdu) + ' · غیردرسی ' + stFmtDur(weekMin - weekEdu) + ' — میانگین روزانه: ' + stFmtDur(Math.round(weekMin / 7));
    const subsEl = $('#stSubjects');
    if (subsEl) {
      if (!S.subjects.length) {
        subsEl.innerHTML = '<p class="muted small">هنوز درسی اضافه نشده است. با تایمر بالا یا دکمهٔ «ثبت جلسه مطالعه»، اولین درس را بساز.</p>';
      } else {
        subsEl.innerHTML = S.subjects.map(sub => {
          const wMin = stSum(wk, s => s.kind !== 'free' && s.subject === sub.name);
          const tMin = stSum(td, s => s.kind !== 'free' && s.subject === sub.name);
          const totMin = stSum(all, s => s.subject === sub.name);
          const targetMin = (+sub.targetH || 0) * 60;
          const pct = targetMin > 0 ? Math.min(100, Math.round(wMin / targetMin * 100)) : 0;
          const bar = targetMin > 0
            ? '<div class="st-progress"><i style="width:' + pct + '%;background:' + esc(sub.color) + '"></i></div><span class="muted small">' + Store.fn(pct) + '٪ از هدف</span>'
            : '<span class="muted small">بدون هدف هفتگی</span>';
          return '<div class="st-subject-row"><span class="st-subject-dot" style="background:' + esc(sub.color) + '"></span>' +
            '<b>' + esc(sub.name) + '</b>' + bar + (tMin > 0 ? '' : '<span class="chip amber">امروز نشده</span>') +
            '<span class="muted small">این هفته: ' + stFmtDur(wMin) + (targetMin ? ' از ' + stFmtDur(targetMin) : '') + ' · امروز: ' + stFmtDur(tMin) + ' · مجموع: ' + stFmtDur(totMin) + '</span>' +
            '<button class="primary-btn" data-start-subject="' + esc(sub.name) + '">شروع مطالعه</button><button class="ghost-btn st-del-subject" data-id="' + sub.id + '">حذف درس</button></div>';
        }).join('');
        subsEl.querySelectorAll('.st-del-subject').forEach(b => b.addEventListener('click', () => {
          const sub = S.subjects.find(x => x.id === b.dataset.id); if (!sub) return;
          confirmModal('حذف درس', 'درس «' + sub.name + '» حذف شود؟ جلسه‌های ثبت‌شدهٔ آن در تاریخچه باقی می‌مانند.', 'حذف درس', () => {
            S.subjects = S.subjects.filter(x => x.id !== sub.id);
            Store.save(); renderStudy(); toast('درس حذف شد');
          });
        }));
      }
    }
    const advEl = $('#stAdvice');
    if (advEl) advEl.innerHTML = stAdvice().map(pair => '<div class="st-advice-item">' + ICON('i-' + pair[0]) + '<span>' + esc(pair[1]) + '</span>' + (pair[2] ? '<button class="primary-btn st-advice-start" data-start-subject="' + esc(pair[2]) + '">شروع مطالعه</button>' : '') + '</div>').join('');
    const exEl = $('#stExams'), exMeta = $('#stExamMeta');
    const exams = [...S.studyExams].sort((a, b) => (a.date < b.date ? 1 : -1));
    if (exMeta) {
      if (exams.length) {
        const withTotal = exams.filter(e => e.score != null && +e.total > 0);
        const best = withTotal.length ? Math.max(...withTotal.map(e => Math.round(e.score / e.total * 100))) : null;
        const trend = withTotal.length >= 2 ? (Math.round(withTotal[0].score / withTotal[0].total * 100) - Math.round(withTotal[1].score / withTotal[1].total * 100)) : null;
        exMeta.textContent = Store.fn(exams.length) + ' آزمون ثبت‌شده' + (best != null ? ' · بهترین درصد: ' + Store.fn(best) + '٪' : '') + (trend != null ? ' · روند اخیر: ' + (trend > 0 ? '+' + Store.fn(trend) : Store.fn(trend)) + '٪' : '');
      } else exMeta.textContent = '';
    }
    if (exEl) {
      exEl.innerHTML = exams.length ? exams.map(e => {
        const pct = (e.score != null && +e.total > 0) ? Math.round(e.score / e.total * 100) : null;
        return '<div class="st-exam-row"><b>' + esc(e.name) + '</b>' +
          '<span class="chip blue">' + esc(Store.faDateShort(e.date)) + '</span>' +
          (pct != null ? '<span class="chip">' + Store.fn(e.score) + ' از ' + Store.fn(e.total) + ' · ' + Store.fn(pct) + '٪</span>' : (e.score != null ? '<span class="chip">' + Store.fn(e.score) + ' امتیاز</span>' : '')) +
          (e.rank != null ? '<span class="chip amber">رتبه ' + Store.fn(e.rank) + '</span>' : '') +
          (e.note ? '<span class="muted small">' + esc(e.note) + '</span>' : '') +
          '<button class="ghost-btn st-del-exam" data-id="' + e.id + '">حذف</button></div>';
      }).join('') : '<p class="muted small">هنوز آزمایشی ثبت نشده است. با دکمهٔ «ثبت آزمون آزمایشی» اولین نتیجه را وارد کن تا روندت مشخص شود.</p>';
      exEl.querySelectorAll('.st-del-exam').forEach(b => b.addEventListener('click', () => {
        const e = exams.find(x => x.id === b.dataset.id); if (!e) return;
        confirmModal('حذف آزمون', 'آزمون «' + e.name + '» حذف شود؟', 'حذف', () => {
          S.studyExams = S.studyExams.filter(x => x.id !== e.id);
          Store.save(); renderStudy(); toast('آزمون حذف شد');
        });
      }));
    }
    const sesEl = $('#stSessions');
    if (sesEl) {
      const rows = [...all].sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 12);
      sesEl.innerHTML = rows.length ? rows.map(s => {
        const sub = stSubjectByName(s.subject);
        return '<div class="st-session-row"><span class="st-subject-dot" style="background:' + esc(sub ? sub.color : '#3b82f6') + '"></span><b>' + esc(s.subject) + '</b>' +
          '<span class="chip ' + (s.kind === 'free' ? 'amber' : 'blue') + '">' + (s.kind === 'free' ? 'غیردرسی' : 'درسی') + '</span>' +
          '<span>' + stFmtDur(s.minutes) + '</span><span class="muted small">' + esc(Store.faDateShort(s.date)) + '</span>' +
          (s.topic ? '<span class="muted small">«' + esc(s.topic) + '»</span>' : '') +
          '<button class="ghost-btn st-del-session" data-id="' + s.id + '">حذف</button></div>';
      }).join('') : '<p class="muted small">جلسه‌ای ثبت نشده است.</p>';
      sesEl.querySelectorAll('.st-del-session').forEach(b => b.addEventListener('click', () => {
        const idx = S.studySessions.findIndex(x => x.id === b.dataset.id);
        if (idx < 0) return;
        const removed = S.studySessions[idx];
        S.studySessions.splice(idx, 1);
        Store.save(); renderStudy();
        toast('جلسه حذف شد', { undo: () => { S.studySessions.splice(Math.min(idx, S.studySessions.length), 0, removed); Store.save(); renderStudy(); } });
      }));
    }
  }
  /* ---------- تایمر مطالعه ---------- */
  const stTimer = { running: false, startTs: 0, subject: '', kind: 'edu', int: null };
  function stTimerElapsedSec() { return stTimer.running ? Math.max(0, Math.floor((Date.now() - stTimer.startTs) / 1000)) : 0; }
  function stTimerText(sec) {
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return (h > 0 ? stFaDigits(stPad2(h)) + ':' : '') + stFaDigits(stPad2(m)) + ':' + stFaDigits(stPad2(s));
  }
  function stPaintTimer() {
    const el = $('#stTime'); if (!el) return;
    el.textContent = stTimerText(stTimerElapsedSec());
    el.classList.toggle('running', stTimer.running);
    const chip = $('#stTimerState');
    if (chip) { chip.hidden = !stTimer.running; if (stTimer.running) chip.textContent = 'در حال مطالعه: ' + stTimer.subject; }
    const b1 = $('#stStartBtn'), b2 = $('#stStopBtn');
    if (b1) b1.disabled = stTimer.running;
    if (b2) b2.disabled = !stTimer.running;
    const sel = $('#stTimerSubject'), kindEl = $('#stTimerKind');
    if (sel) sel.disabled = stTimer.running;
    if (kindEl) kindEl.disabled = stTimer.running;
    stPaintTimerInfo();
  }
  function stTimerInfoText() {
    stEnsure();
    const selEl = $('#stTimerSubject');
    const selVal = selEl ? selEl.value : '';
    const name = stTimer.running ? stTimer.subject : (selVal && selVal !== '__new__' ? selVal : '');
    const wk = stWeekSessions(), td = stTodaySessions();
    const todayMin = stSum(td, () => true);
    const dailyGoal = +S.settings.stDailyMin || 0;
    let txt = 'مطالعهٔ امروز: ' + stFmtDur(todayMin);
    if (dailyGoal > 0) txt += ' از هدف روزانه ' + stFmtDur(dailyGoal) + (todayMin >= dailyGoal ? ' — کامل شد ✓' : ' (' + stFmtDur(dailyGoal - todayMin) + ' مانده)');
    if (name) {
      const wMin = stSum(wk, s => s.kind !== 'free' && s.subject === name);
      const sub = stSubjectByName(name);
      const targetMin = sub ? (+sub.targetH || 0) * 60 : 0;
      txt += ' · «' + name + '»: این هفته ' + stFmtDur(wMin) + (targetMin ? ' از ' + stFmtDur(targetMin) : '');
    }
    return txt;
  }
  function stPaintTimerInfo() { const el = $('#stTimerInfo'); if (el) el.textContent = stTimerInfoText(); }
  function stQuickStart(name) {
    stEnsure();
    if (!name) return;
    if (stTimer.running) { toast('تایمر در حال اجراست؛ اول جلسهٔ جاری را تمام کن', { type: 'err' }); return; }
    stEnsureSubject(name);
    Store.save();
    const sel = $('#stTimerSubject');
    if (sel) { sel.value = name; const nw = $('#stTimerSubjectNew'); if (nw) nw.hidden = true; }
    const card = $('#stTimerCard');
    if (card && card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    stStartTimer();
  }
  function stStartTimer() {
    if (stTimer.running) return;
    stEnsure();
    const sel = $('#stTimerSubject'), nw = $('#stTimerSubjectNew'), kindEl = $('#stTimerKind');
    let name = '';
    if (sel && sel.value === '__new__') name = nw ? nw.value.trim() : '';
    else if (sel) name = sel.value;
    if (!name) { toast('اول نام درس را انتخاب کن یا یک درس جدید بنویس', { type: 'err' }); return; }
    stEnsureSubject(name);
    Store.save();
    stTimer.subject = stSubjectByName(name).name;
    stTimer.kind = kindEl && kindEl.value === 'free' ? 'free' : 'edu';
    stTimer.startTs = Date.now();
    stTimer.running = true;
    if (stTimer.int) clearInterval(stTimer.int);
    stTimer.int = setInterval(stPaintTimer, 250);
    stPaintTimer();
  }
  function stStopTimer() {
    if (!stTimer.running) return;
    const sec = stTimerElapsedSec();
    if (stTimer.int) clearInterval(stTimer.int);
    stTimer.int = null;
    stTimer.running = false;
    const finish = saveIt => {
      if (saveIt) {
        const mins = Math.max(1, Math.round(sec / 60));
        stAddSession(stTimer.subject, mins, stTimer.kind, Store.todayISO(), '');
        toast('جلسهٔ مطالعه ثبت شد: ' + stFmtDur(mins) + ' برای «' + stTimer.subject + '»');
      }
      stPaintTimer();
      if (currentRoute().page === 'study') renderStudy();
    };
    if (sec < 60) {
      stPaintTimer();
      confirmModal('جلسهٔ کوتاه', 'مدت این جلسه کمتر از یک دقیقه است. ثبت شود یا دور ریخته شود؟', 'ثبت جلسه', () => finish(true));
    } else finish(true);
  }
  /* ---------- مودال‌های درس ---------- */
  function openStudyModal() {
    stEnsure();
    const opts = S.subjects.map(s => '<option value="' + esc(s.name) + '">' + esc(s.name) + '</option>').join('') + '<option value="__new__">درس جدید…</option>';
    openModal('ثبت جلسه مطالعه',
      '<label class="fld"><span>درس</span><select id="smSubject" class="sel full">' + opts + '</select></label>' +
      '<label class="fld" id="smNewWrap" hidden><span>نام درس جدید</span><input id="smNew" type="text" placeholder="مثلاً شیمی آلی"></label>' +
      '<label class="fld"><span>نوع مطالعه</span><select id="smKind" class="sel full"><option value="edu">درسی</option><option value="free">غیردرسی</option></select></label>' +
      '<div class="fld-row"><label class="fld"><span>مدت (دقیقه)</span><input id="smMin" type="number" min="1" step="1" placeholder="60"></label>' +
      '<label class="fld"><span>تاریخ</span><input id="smDate" type="date" value="' + Store.todayISO() + '"></label></div>' +
      '<label class="fld"><span>مبحث / یادداشت (اختیاری)</span><input id="smTopic" type="text" placeholder="مثلاً فصل ۳، تست‌های کنکور سال‌های اخیر"></label>' +
      '<div class="modal-actions"><button class="primary-btn" id="smSave">ثبت جلسه</button><button class="ghost-btn" id="smCancel">انصراف</button></div>');
    const sel = $('#smSubject');
    const syncNew = () => { const w = $('#smNewWrap'); if (w) w.hidden = sel.value !== '__new__'; };
    sel.addEventListener('change', syncNew);
    syncNew();
    $('#smCancel').addEventListener('click', closeModal);
    $('#smSave').addEventListener('click', () => {
      const name = sel.value === '__new__' ? $('#smNew').value.trim() : sel.value;
      const mins = +$('#smMin').value;
      if (!name) { toast('نام درس را وارد کن', { type: 'err' }); return; }
      if (!(mins > 0)) { toast('مدت مطالعه را وارد کن', { type: 'err' }); return; }
      stAddSession(name, mins, $('#smKind').value, $('#smDate').value || Store.todayISO(), $('#smTopic').value);
      closeModal();
      toast('جلسهٔ مطالعه ثبت شد: ' + stFmtDur(mins) + ' برای «' + name + '»');
      if (currentRoute().page === 'study') renderStudy();
    });
    setTimeout(() => { const m = $('#smMin'); if (m) m.focus(); }, 80);
  }
  function openExamModal() {
    stEnsure();
    openModal('ثبت آزمون آزمایشی',
      '<label class="fld"><span>نام آزمون</span><input id="exName" type="text" placeholder="مثلاً قلمچی، مرحلهٔ ۵"></label>' +
      '<div class="fld-row"><label class="fld"><span>تاریخ</span><input id="exDate" type="date" value="' + Store.todayISO() + '"></label>' +
      '<label class="fld"><span>رتبه (اختیاری)</span><input id="exRank" type="number" min="1" placeholder="—"></label></div>' +
      '<div class="fld-row"><label class="fld"><span>نمره / تعداد پاسخ درست</span><input id="exScore" type="number" step="any" placeholder="—"></label>' +
      '<label class="fld"><span>از مجموع</span><input id="exTotal" type="number" step="any" placeholder="—"></label></div>' +
      '<label class="fld"><span>یادداشت تحلیل (اختیاری)</span><input id="exNote" type="text" placeholder="مثلاً ضعف در فیزیک نوسان و موج"></label>' +
      '<div class="modal-actions"><button class="primary-btn" id="exSave">ثبت آزمون</button><button class="ghost-btn" id="exCancel">انصراف</button></div>');
    $('#exCancel').addEventListener('click', closeModal);
    $('#exSave').addEventListener('click', () => {
      const name = $('#exName').value.trim();
      if (!name) { toast('نام آزمون را وارد کن', { type: 'err' }); return; }
      const num = id => { const v = $(id).value; return v === '' ? null : +v; };
      S.studyExams.push({ id: Store.uid('ex'), name, date: $('#exDate').value || Store.todayISO(), rank: num('#exRank'), score: num('#exScore'), total: num('#exTotal'), note: $('#exNote').value.trim(), ts: Date.now() });
      Store.save(); closeModal();
      toast('نتیجهٔ آزمون ثبت شد');
      if (currentRoute().page === 'study') renderStudy();
    });
  }
  function openGoalsModal() {
    stEnsure();
    if (!S.subjects.length) { toast('هنوز درسی ثبت نشده است؛ اول یک جلسه ثبت کن', { type: 'err' }); return; }
    const rows = S.subjects.map(sub =>
      '<div class="st-subject-row"><span class="st-subject-dot" style="background:' + esc(sub.color) + '"></span><b style="min-width:120px">' + esc(sub.name) + '</b>' +
      '<label class="muted small">هدف هفتگی (ساعت) <input class="sel st-goal-in" data-id="' + sub.id + '" type="number" min="0" step="0.5" value="' + (+sub.targetH || 0) + '" style="width:90px;display:inline-block"></label></div>').join('');
    openModal('هدف‌های هفتگی درس‌ها', '<label class="fld"><span>هدف مطالعهٔ روزانه (دقیقه) — خالی یا ۰ یعنی بدون هدف</span><input id="tgDaily" type="number" min="0" step="15" value="' + (+S.settings.stDailyMin || 0) + '"></label>' + rows +
      '<p class="muted small">هدف واقع‌بینانه تعیین کن: مجموع هدف‌ها نباید از ساعت‌های مفید مطالعهٔ هفتگی‌ات بیشتر شود.</p>' +
      '<div class="modal-actions"><button class="primary-btn" id="tgSave">ذخیرهٔ هدف‌ها</button><button class="ghost-btn" id="tgCancel">انصراف</button></div>');
    $('#tgCancel').addEventListener('click', closeModal);
    $('#tgSave').addEventListener('click', () => {
      S.settings.stDailyMin = Math.max(0, Math.min(1440, +($('#tgDaily') ? $('#tgDaily').value : 0) || 0));
      document.querySelectorAll('.st-goal-in').forEach(inp => {
        const sub = S.subjects.find(x => x.id === inp.dataset.id);
        if (sub) sub.targetH = Math.max(0, Math.min(80, +inp.value || 0));
      });
      Store.save(); closeModal();
      toast('هدف‌های هفتگی ذخیره شد');
      if (currentRoute().page === 'study') renderStudy();
    });
  }
  function bindStudy() {
    const on = (id, ev, fn) => { const el = document.getElementById(id); if (el && !el.dataset.stBound) { el.dataset.stBound = '1'; el.addEventListener(ev, fn); } };
    on('stAddBtn', 'click', openStudyModal);
    on('stExamBtn', 'click', openExamModal);
    on('stGoalsBtn', 'click', openGoalsModal);
    on('stStartBtn', 'click', stStartTimer);
    on('stStopBtn', 'click', stStopTimer);
    on('stTimerSubject', 'change', () => {
      const sel = $('#stTimerSubject'), nw = $('#stTimerSubjectNew');
      if (nw && sel) nw.hidden = sel.value !== '__new__';
      stPaintTimerInfo();
    });
    const pg = document.getElementById('page-study');
    if (pg && !pg.dataset.stDelBound) {
      pg.dataset.stDelBound = '1';
      pg.addEventListener('click', e => {
        const b = e.target.closest ? e.target.closest('[data-start-subject]') : null;
        if (b) stQuickStart(b.getAttribute('data-start-subject'));
      });
    }
    stPaintTimer();
  }
  bindStudy();
  /* ================= تجربه: ۳ اولویت، دستاورد، Wrapped، دستیار ================= */
  function dayActivityMap(daysBack) {
    const today = Store.todayISO();
    const start = Store.addDaysISO(today, -daysBack);
    const map = {};
    const get = iso => map[iso] || (map[iso] = { focus: 0, study: 0, wo: 0, habits: 0, tasks: 0, score: 0 });
    (S.focusSessions || []).forEach(s => { const d = isoDayOfTs(s.ts); if (d >= start && d <= today) get(d).focus += +s.minutes || 0; });
    stEnsure();
    (S.studySessions || []).forEach(s => { if (s.date >= start && s.date <= today) get(s.date).study += +s.minutes || 0; });
    (S.workouts || []).forEach(w => { if (w.date && w.date >= start && w.date <= today) get(w.date).wo += +w.mins || 0; });
    Object.values(S.habitLog || {}).forEach(log => Object.keys(log || {}).forEach(iso => { if (iso >= start && iso <= today) get(iso).habits++; }));
    (S.tasks || []).forEach(t => {
      if (Store.isRecurring(t)) {
        for (let i = 0; i <= daysBack; i++) { const iso = Store.addDaysISO(today, -i); if (Store.isDoneOn(t, iso)) get(iso).tasks++; }
      } else if (t.status === 'done' && t.doneAt) {
        const d = isoDayOfTs(t.doneAt); if (d >= start && d <= today) get(d).tasks++;
      }
    });
    Object.values(map).forEach(v => { v.score = v.focus + v.study + v.wo + v.tasks * 15 + v.habits * 10; });
    return map;
  }
  function streakFromDays(daySet, today) {
    let cur = 0, d = today;
    if (!daySet.has(d)) d = Store.addDaysISO(d, -1);
    while (daySet.has(d)) { cur++; d = Store.addDaysISO(d, -1); }
    return cur;
  }
  function longestStreakIn(daySet, fromISO, toISO) {
    let best = 0, cur = 0, d = fromISO;
    while (d <= toISO) { if (daySet.has(d)) { cur++; if (cur > best) best = cur; } else cur = 0; d = Store.addDaysISO(d, 1); }
    return best;
  }
  function longestHabitStreak(h) {
    const days = Object.keys((S.habitLog || {})[h.id] || {}).sort();
    let best = 0, cur = 0, prev = null;
    days.forEach(d => { cur = (prev && Store.addDaysISO(prev, 1) === d) ? cur + 1 : 1; if (cur > best) best = cur; prev = d; });
    return best;
  }
  function todayInsightText() {
    stEnsure();
    const parts = [];
    const od = liveTasks().filter(t => lastMissed(t)).length;
    if (od > 0) parts.push(Store.fn(od) + ' کار عقب‌افتاده');
    let maxStreak = 0;
    (S.habits || []).filter(h => !h.archived).forEach(h => { maxStreak = Math.max(maxStreak, habitStreak(h)); });
    if (maxStreak >= 2) parts.push('زنجیرهٔ عادت ' + Store.fn(maxStreak) + ' روزه');
    const studyToday = stSum(stTodaySessions(), () => true);
    if (studyToday > 0) parts.push('مطالعهٔ امروز ' + stFmtDur(studyToday));
    const today = Store.todayISO();
    const focusToday = (S.focusSessions || []).filter(s => isoDayOfTs(s.ts) === today).reduce((a, s) => a + (+s.minutes || 0), 0);
    if (focusToday > 0) parts.push('تمرکز امروز ' + stFmtDur(focusToday));
    return parts.length ? 'وضعیت: ' + parts.join(' · ') : 'روزت تازه شروع شده؛ اولین اولویت را انتخاب کن';
  }
  function renderTodayTop3() {
    const card = $('#todayTop3Card'), list = $('#todayTop3List');
    if (!card || !list) return;
    const insight = $('#todayInsight');
    if (insight) insight.textContent = todayInsightText();
    const today = Store.todayISO();
    const cand = instancesOn(today).filter(x => !x.done);
    cand.sort((a, b) => ((a.t.priority || 3) - (b.t.priority || 3)) || String(a.t.start || '99:99').localeCompare(String(b.t.start || '99:99')));
    const top = cand.slice(0, 3);
    card.hidden = top.length === 0;
    if (!top.length) { list.innerHTML = ''; return; }
    list.innerHTML = top.map(x => taskRowHTML(x)).join('');
    bindTaskRows(list);
  }
  const BADGE_TIERS = { common: ['عادی', '#94a3b8'], rare: ['کمیاب', '#38bdf8'], epic: ['حماسی', '#a78bfa'], legendary: ['افسانه‌ای', '#f0b429'] };
  function computeBadges() {
    stEnsure();
    const tasksDone = (S.tasks || []).filter(t => t.status === 'done').length;
    const focusTot = (S.focusSessions || []).reduce((a, s) => a + (+s.minutes || 0), 0);
    const studyTot = (S.studySessions || []).reduce((a, s) => a + (+s.minutes || 0), 0);
    const woTot = (S.workouts || []).length;
    const booksDone = (S.books || []).filter(b => b.status === 'done' || (b.pages > 0 && (b.read || 0) >= b.pages)).length;
    let habitLongest = 0;
    (S.habits || []).forEach(h => { habitLongest = Math.max(habitLongest, longestHabitStreak(h)); });
    const act = dayActivityMap(364);
    const floor30 = Store.addDaysISO(Store.todayISO(), -29);
    const activeDays30 = Object.keys(act).filter(d => d >= floor30).length;
    const defs = [
      ['i-check', 'اولین گام', 'اولین کارت را انجام بده', 'common', tasksDone >= 1],
      ['i-target', 'تسک‌باز', '۵۰ کار را تمام کن', 'rare', tasksDone >= 50],
      ['i-zap', 'افسانهٔ بهره‌وری', '۲۰۰ کار انجام‌شده', 'epic', tasksDone >= 200],
      ['i-flame', 'زنجیرهٔ آتش', '۷ روز پیاپی یک عادت', 'rare', habitLongest >= 7],
      ['i-flame', 'زنجیرهٔ افسانه‌ای', '۳۰ روز پیاپی یک عادت', 'legendary', habitLongest >= 30],
      ['i-clock', 'متمرکز', '۱۰ ساعت تمرکز (۶۰۰ دقیقه)', 'rare', focusTot >= 600],
      ['i-zap', 'عمیق', '۵۰ ساعت تمرکز (۳۰۰۰ دقیقه)', 'epic', focusTot >= 3000],
      ['i-dumbbell', 'ورزشکار', '۱۰ جلسهٔ ورزش', 'rare', woTot >= 10],
      ['i-cap', 'درس‌خوان کنکوری', '۲۰ ساعت مطالعه (۱۲۰۰ دقیقه)', 'rare', studyTot >= 1200],
      ['i-openbook', 'کتاب‌خوان', '۵ کتاب کامل بخوان', 'epic', booksDone >= 5],
      ['i-cal', 'پیوستگی ماهانه', 'در ۳۰ روز اخیر، ۲۵ روز فعال', 'epic', activeDays30 >= 25],
      ['i-grid', 'همه‌فن‌حریف', 'تمرکز + مطالعه + ورزش را با هم جلو ببر', 'legendary', focusTot >= 300 && studyTot >= 300 && woTot >= 5],
    ];
    return defs.map(d0 => ({ icon: d0[0], name: d0[1], desc: d0[2], tier: d0[3], unlocked: d0[4] }));
  }
  function renderBadges() {
    const grid = $('#badgeGrid'); if (!grid) return;
    const badges = computeBadges();
    const unlocked = badges.filter(b => b.unlocked).length;
    const meta = $('#badgeMeta'); if (meta) meta.textContent = Store.fn(unlocked) + ' از ' + Store.fn(badges.length) + ' دستاورد باز شده';
    grid.innerHTML = badges.map(b => {
      const tier = BADGE_TIERS[b.tier] || BADGE_TIERS.common;
      return '<div class="badge-card' + (b.unlocked ? '' : ' locked') + '"><span class="badge-ic" style="--bt:' + tier[1] + '">' + ICON(b.icon) + '</span><b>' + esc(b.name) + '</b><small>' + esc(b.desc) + '</small><span class="chip badge-tier" style="color:' + tier[1] + ';border-color:' + tier[1] + '">' + tier[0] + '</span></div>';
    }).join('');
  }
  const wrapState = { step: 0, period: 30, steps: [] };
  function wrapCompute(days) {
    const today = Store.todayISO();
    const start = Store.addDaysISO(today, -(days - 1));
    const map = dayActivityMap(days - 1);
    let focus = 0, study = 0, wo = 0, tasks = 0, habitDays = 0;
    const daySet = new Set();
    Object.keys(map).forEach(iso => { const v = map[iso]; focus += v.focus; study += v.study; wo += v.wo; tasks += v.tasks; habitDays += v.habits; if (v.score > 0) daySet.add(iso); });
    const woCount = (S.workouts || []).filter(w => w.date >= start && w.date <= today).length;
    let bestIso = start, bestScore = -1;
    for (let i = 0; i < days; i++) { const iso = Store.addDaysISO(start, i); const sc = map[iso] ? map[iso].score : 0; if (sc > bestScore) { bestScore = sc; bestIso = iso; } }
    const actHabits = (S.habits || []).filter(h => !h.archived).length;
    const adherence = actHabits > 0 ? Math.min(100, Math.round(habitDays / (actHabits * days) * 100)) : 0;
    return { days, start, today, focus, study, wo, woCount, tasks, habitDays, adherence, activeDays: daySet.size, curStreak: streakFromDays(daySet, today), longStreak: longestStreakIn(daySet, start, today), bestIso, bestScore };
  }
  function wrapArchetype(s) {
    const cand = [
      [s.focus, 'متمرکزِ عمیق', 'جلسه‌های تمرکز، موتور اصلی پیشرفتت بوده‌اند'],
      [s.study, 'درس‌خوانِ پیگیر', 'ساعت‌های مطالعه، ستون فقرات این دوره بوده‌اند'],
      [s.wo, 'ورزشکارِ منظم', 'انرژی‌ات را از حرکت و تمرین گرفته‌ای'],
      [s.tasks * 15, 'انجام‌دهندهٔ حرفه‌ای', 'کارها را یکی‌یکی به سرانجام رسانده‌ای'],
      [s.habitDays * 10, 'سازندهٔ عادت', 'با قدم‌های کوچک روزانه ساخته‌ای‌اش'],
    ];
    cand.sort((a, b) => b[0] - a[0]);
    return cand[0][0] > 0 ? { name: cand[0][1], sub: cand[0][2] } : { name: 'در حال ساختن مسیر', sub: 'این دوره، شروع حرکت توست' };
  }
  function wrapStepsBuild() {
    const s = wrapCompute(wrapState.period);
    const arch = wrapArchetype(s);
    const badges = computeBadges();
    const unlockedCount = badges.filter(b => b.unlocked).length;
    const periodLabel = wrapState.period === 30 ? '۳۰ روز اخیر' : '۱۲ ماه اخیر';
    return [
      { html: '<div class="wrap-kicker">مرور تو</div><h2 class="wrap-big">نگاهی به مسیرت در ' + periodLabel + '</h2><p class="muted">در چند قدم، مهم‌ترین دستاوردهای این دوره را می‌بینی.</p><div class="wrap-periods"><button type="button" class="mini-btn' + (wrapState.period === 30 ? ' on' : '') + '" data-wrap-period="30">۳۰ روز اخیر</button><button type="button" class="mini-btn' + (wrapState.period === 365 ? ' on' : '') + '" data-wrap-period="365">۱۲ ماه اخیر</button></div>' },
      { html: '<div class="wrap-kicker">اعداد کلیدی</div><div class="wrap-stats">' +
          '<div class="wrap-stat"><b>' + Store.fn(s.tasks) + '</b><small>کار تمام‌شده</small></div>' +
          '<div class="wrap-stat"><b>' + stFmtDur(s.focus) + '</b><small>تمرکز عمیق</small></div>' +
          '<div class="wrap-stat"><b>' + stFmtDur(s.study) + '</b><small>ساعت مطالعه</small></div>' +
          '<div class="wrap-stat"><b>' + Store.fn(s.woCount) + '</b><small>جلسهٔ ورزش</small></div>' +
          '</div><p class="muted small">' + Store.fn(s.activeDays) + ' روز فعال از ' + Store.fn(s.days) + ' روز · زنجیرهٔ فعلی ' + Store.fn(s.curStreak) + ' روز</p>' },
      { html: '<div class="wrap-kicker">بهترین روزها</div><h3 class="wrap-mid">بهترین روزت: ' + esc(Store.faDateShort(s.bestIso)) + '</h3><p class="muted">پایبندی به عادت‌ها: ' + Store.fn(s.adherence) + '٪</p><p class="muted">طولانی‌ترین زنجیرهٔ فعالیت: ' + Store.fn(s.longStreak) + ' روز پیاپی</p><p class="muted">دستاوردهای بازشده تا امروز: ' + Store.fn(unlockedCount) + ' از ' + Store.fn(badges.length) + '</p>' },
      { html: '<div class="wrap-kicker">شخصیت این دوره</div><h2 class="wrap-big">' + esc(arch.name) + '</h2><p class="muted">' + esc(arch.sub) + '</p><canvas id="wrapCanvas" class="wrap-canvas" width="1080" height="1080" aria-label="کارت اشتراک مرور من"></canvas><div class="wrap-share"><button type="button" class="primary-btn" id="wrapDownload">دانلود کارت اشتراک</button><button type="button" class="ghost-btn" id="wrapCopyText">کپی متن خلاصه</button></div>' },
    ];
  }
  function drawWrapCard(cv) {
    const ctx = cv.getContext && cv.getContext('2d');
    if (!ctx) return;
    const s = wrapCompute(Math.max(1, wrapState.period));
    const arch = wrapArchetype(s);
    const W = cv.width, H = cv.height;
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#071426'); g.addColorStop(1, '#123a6d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9db8dd'; ctx.font = '600 44px Vazirmatn, sans-serif';
    ctx.fillText(wrapState.period === 30 ? 'مرور ۳۰ روز اخیر من' : 'مرور ۱۲ ماه اخیر من', W / 2, 150);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 92px Vazirmatn, sans-serif';
    ctx.fillText(arch.name, W / 2, 290);
    ctx.fillStyle = '#c9d9f2'; ctx.font = '500 42px Vazirmatn, sans-serif';
    ctx.fillText(arch.sub, W / 2, 368);
    const rows = [
      Store.fn(s.tasks) + ' کار تمام‌شده',
      stFmtDur(s.focus) + ' تمرکز',
      stFmtDur(s.study) + ' مطالعه',
      Store.fn(s.woCount) + ' جلسه ورزش',
      Store.fn(s.activeDays) + ' روز فعال',
    ];
    ctx.fillStyle = '#ffffff'; ctx.font = '800 56px Vazirmatn, sans-serif';
    rows.forEach((r, i) => ctx.fillText(r, W / 2, 520 + i * 100));
    ctx.fillStyle = '#f0b429'; ctx.font = '700 40px Vazirmatn, sans-serif';
    ctx.fillText('NIMBRA · برنامه‌ریز شخصی من', W / 2, H - 70);
  }
  function copyText(txt, okMsg) {
    const done = () => toast(okMsg || 'کپی شد');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done).catch(() => copyFallback(txt, done));
    } else copyFallback(txt, done);
  }
  function copyFallback(txt, done) {
    try {
      const ta = document.createElement('textarea');
      ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand && document.execCommand('copy');
      ta.remove();
      if (ok) done(); else toast('کپی خودکار ممکن نشد', { type: 'err' });
    } catch (e) { toast('کپی ممکن نشد', { type: 'err' }); }
  }
  function wrapDownload() {
    const cv = $('#wrapCanvas'); if (!cv) return;
    try {
      const url = cv.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url; a.download = 'nimbra-wrapped.png';
      document.body.appendChild(a); a.click(); a.remove();
      toast('کارت اشتراک دانلود شد');
    } catch (e) { toast('دانلود تصویر در این مرورگر ممکن نشد', { type: 'err' }); }
  }
  function wrapCopy() {
    const s = wrapCompute(wrapState.period);
    const arch = wrapArchetype(s);
    copyText('مرور من (' + (wrapState.period === 30 ? '۳۰ روز اخیر' : '۱۲ ماه اخیر') + '): ' + arch.name + ' — ' + Store.fn(s.tasks) + ' کار تمام‌شده، ' + stFmtDur(s.focus) + ' تمرکز، ' + stFmtDur(s.study) + ' مطالعه، ' + Store.fn(s.woCount) + ' جلسه ورزش، ' + Store.fn(s.activeDays) + ' روز فعال.', 'متن خلاصه کپی شد');
  }
  function wrapPaint() {
    const ov = $('#wrapOverlay'); if (!ov) return;
    wrapState.steps = wrapStepsBuild();
    const prog = $('#wrapProg');
    prog.innerHTML = wrapState.steps.map((_, i) => '<i class="' + (i <= wrapState.step ? 'on' : '') + '"></i>').join('');
    $('#wrapStep').innerHTML = wrapState.steps[wrapState.step].html;
    $('#wrapCount').textContent = Store.fn(wrapState.step + 1) + ' از ' + Store.fn(wrapState.steps.length);
    $('#wrapPrev').disabled = wrapState.step === 0;
    $('#wrapNext').textContent = wrapState.step === wrapState.steps.length - 1 ? 'تمام' : 'بعدی';
    $$('#wrapStep [data-wrap-period]').forEach(b => b.addEventListener('click', () => { wrapState.period = +b.dataset.wrapPeriod || 30; wrapPaint(); }));
    if (wrapState.step === wrapState.steps.length - 1) {
      const cv = $('#wrapCanvas');
      if (cv) drawWrapCard(cv);
      const dl = $('#wrapDownload');
      if (dl) dl.addEventListener('click', wrapDownload);
      const cp = $('#wrapCopyText');
      if (cp) cp.addEventListener('click', wrapCopy);
    }
  }
  function openWrapped() {
    const ov = $('#wrapOverlay'); if (!ov) return;
    wrapState.step = 0;
    ov.hidden = false;
    wrapPaint();
  }
  function closeWrapped() { const ov = $('#wrapOverlay'); if (ov) ov.hidden = true; }
  function wrapStepBy(d) {
    const last = wrapState.steps.length - 1;
    if (d > 0 && wrapState.step >= last) { closeWrapped(); return; }
    wrapState.step = Math.max(0, Math.min(last, wrapState.step + d));
    wrapPaint();
  }
  function bindWrapped() {
    const on = (id, ev, fn) => { const el = document.getElementById(id); if (el && !el.dataset.wBound) { el.dataset.wBound = '1'; el.addEventListener(ev, fn); } };
    on('wrapOpenBtn', 'click', openWrapped);
    on('wrapClose', 'click', closeWrapped);
    on('wrapNext', 'click', () => wrapStepBy(1));
    on('wrapPrev', 'click', () => wrapStepBy(-1));
    const ov = $('#wrapOverlay');
    if (ov && !ov.dataset.wBound) {
      ov.dataset.wBound = '1';
      ov.addEventListener('click', e => { if (e.target === ov) closeWrapped(); });
      document.addEventListener('keydown', e => {
        if (ov.hidden) return;
        if (e.key === 'Escape') closeWrapped();
        else if (e.key === 'ArrowLeft') wrapStepBy(1);
        else if (e.key === 'ArrowRight') wrapStepBy(-1);
      });
    }
  }
  function agentSummaryText() {
    stEnsure();
    const today = Store.todayISO();
    const lines = [];
    lines.push('خلاصهٔ امروز من (' + Store.faDateFull(today) + ')');
    const todays = instancesOn(today).filter(x => !x.done);
    lines.push('کارهای باز امروز (' + Store.fn(todays.length) + '):');
    todays.slice(0, 10).forEach(x => lines.push('- ' + x.t.title + (x.t.start ? ' ساعت ' + Store.fmtTime(x.t.start) : '')));
    lines.push('کارهای عقب‌افتاده: ' + Store.fn(liveTasks().filter(t => lastMissed(t)).length));
    const doneH = (S.habits || []).filter(h => !h.archived && S.habitLog[h.id] && S.habitLog[h.id][today]).length;
    const totH = (S.habits || []).filter(h => !h.archived).length;
    lines.push('عادت‌های امروز: ' + Store.fn(doneH) + ' از ' + Store.fn(totH));
    const td = stTodaySessions();
    lines.push('مطالعهٔ امروز: درسی ' + stFmtDur(stSum(td, s => s.kind !== 'free')) + '، غیردرسی ' + stFmtDur(stSum(td, s => s.kind === 'free')));
    const focusToday = (S.focusSessions || []).filter(s => isoDayOfTs(s.ts) === today).reduce((a, s) => a + (+s.minutes || 0), 0);
    lines.push('تمرکز امروز: ' + stFmtDur(focusToday));
    const woToday = (S.workouts || []).filter(w => w.date === today).reduce((a, w) => a + (+w.mins || 0), 0);
    lines.push('ورزش امروز: ' + stFmtDur(woToday));
    lines.push('بر اساس موارد بالا، ۳ اولویت امروزم را پیشنهاد بده.');
    return lines.join(String.fromCharCode(10));
  }
  function bindAgent() {
    const btn = $('#agentCopyBtn');
    if (btn && !btn.dataset.aBound) {
      btn.dataset.aBound = '1';
      btn.addEventListener('click', () => copyText(agentSummaryText(), 'خلاصهٔ امروز کپی شد؛ در دستیار هوشمند بچسبان'));
    }
    try {
      if (!window.NimbraAPI) window.NimbraAPI = { summary: agentSummaryText, stats: () => wrapCompute(30), version: 'C63' };
    } catch (e) {}
  }
  bindWrapped();
  bindAgent();

  /* ================= تنظیمات ================= */
  function fillSettings() {
    const st = S.settings;
    $('#setTheme').value = st.theme;
    $('#setFontSize').value = st.fontSize;
    $('#setDefaultView').value = st.defaultView;
    $('#setUser').value = st.user || '';
    const sgEl = $('#setGender'); if (sgEl) sgEl.value = st.gender || 'female';
    $('#setWorkStart').value = st.workStart;
    $('#setWorkEnd').value = st.workEnd;
    $('#setTz').value = st.tz;
    $('#setMorningSummary').checked = !!st.morningSummary;
    $('#setNotifications').checked = !!st.notifications;
    const cu = Store.currentUser();
    const pn = $('#profileName'), pe = $('#profileEmail');
    if (cu && pn && pe) { pn.textContent = cu.name; pe.textContent = cu.email; }
    const swEl = $('#setWake'), ssEl = $('#setSleep'), scEl = $('#setCalGoal');
    if (swEl) swEl.value = st.wakeTime || '07:00';
    if (ssEl) ssEl.value = st.sleepTime || '23:30';
    if (scEl) scEl.value = st.calGoal || 2000;
    const swgEl = $('#setWoGoal'); if (swgEl) swgEl.value = String(st.woGoalMins || 60);
    const tpl = $('#setDayTemplate');
    tpl.innerHTML = '<option value="">هیچ‌کدام</option>' + S.routines.filter(r => r.when === 'morning').map(r => '<option value="' + r.id + '">' + esc(r.name) + '</option>').join('');
    tpl.value = st.dayTemplate || '';
    $$('#setAccentRow .accent-dot').forEach(d => d.classList.toggle('on', d.dataset.accent === st.accent));
    $('#pinRemoveBtn').hidden = !st.pinHash;
    $('#pinCurWrap').hidden = !st.pinHash;
    const last = (S.backups && S.backups[0]) ? new Date(S.backups[0].ts) : null;
    $('#backupInfo').textContent = last ? 'آخرین پشتیبان خودکار: ' + new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(last) + ' (' + Store.fn(S.backups.length) + ' نسخه نگه داشته شده)' : 'هنوز پشتیبان خودکاری گرفته نشده است';
    applyTheme();
    document.documentElement.setAttribute('data-accent', st.accent || 'blue');
    document.documentElement.setAttribute('data-font', st.fontSize || 'm');
    syncTimeBtns();
  }
  function applyVisualSettings() {
    applyTheme();
    document.documentElement.setAttribute('data-accent', S.settings.accent || 'blue');
    document.documentElement.setAttribute('data-font', S.settings.fontSize || 'm');
    $$('#setAccentRow .accent-dot').forEach(d => d.classList.toggle('on', d.dataset.accent === S.settings.accent));
  }

  /* ================= اتصال رویدادها ================= */
  function bindGlobal() {
    // هدر
    $('#bellBtn').addEventListener('click', e => { e.stopPropagation(); togglePop($('#bellPanel')); });
    $('#bellRead').addEventListener('click', () => { S.bellReadTs = Store.todayISO(); Store.save(); updateBadges(); toast('همه خوانده شدند'); });
    $('#themeBtn').addEventListener('click', () => {
      S.settings.theme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      Store.save(); applyVisualSettings(); fillSettingsThemeOnly();
      toast('تم تغییر کرد');
    });
    $('#lockBtn').addEventListener('click', showLock);
    $('#quickTopBtn').addEventListener('click', () => openSmartAdd());
    document.addEventListener('click', e => { if (!e.target.closest('.pop-wrap') && !e.target.closest('.searchbox')) closePops(); });
    $('#globalSearch').addEventListener('input', e => { clearTimeout(searchTimer); searchTimer = setTimeout(() => renderSearch(e.target.value.trim()), 140); });
    $('#globalSearch').addEventListener('focus', e => renderSearch(e.target.value.trim()));
    // امروز
    $('#todayFilters').addEventListener('click', e => {
      const b = e.target.closest('[data-tf]'); if (!b) return;
      todayTab = b.dataset.tf;
      $$('#todayFilters button').forEach(x => x.classList.toggle('on', x === b));
      renderToday();
    });
    $('#todayProjectFilter').addEventListener('change', e => { todayProj = e.target.value; renderToday(); });
    $('#quickInput').addEventListener('input', refreshNlPreview);
    $('#quickInput').addEventListener('keydown', e => { if (e.key === 'Enter') quickAddSubmit(); });
    $('#quickAddBtn').addEventListener('click', quickAddSubmit);
    $('#voiceBtn').addEventListener('click', startVoice);
    $('#todayPlanBtn').addEventListener('click', smartPlanDay);
    // تقویم
    $$('#calViewBtns button').forEach(b => b.addEventListener('click', () => { calView = b.dataset.cv; renderCalendar(); }));
    $('#calPrev').addEventListener('click', () => shiftCal(-1));
    $('#calNext').addEventListener('click', () => shiftCal(1));
    $('#calTodayBtn').addEventListener('click', () => { calCursor = Store.todayISO(); selDay = Store.todayISO(); renderCalendar(); });
    // پروژه‌ها
    $('#projAddBtn').addEventListener('click', () => openProjectModal(null));
    // عادت‌ها
    $('#habitAddBtn').addEventListener('click', () => openHabitModal(null));
    $('#routineAddBtn').addEventListener('click', () => openRoutineModal(null));
    // تمرکز
    $$('#focusModeTabs button').forEach(b => b.addEventListener('click', () => {
      if (focus.running) pauseFocus();
      focus.mode = b.dataset.mode;
      focus.startedAt = null;
      focus.remainingSec = focusDurationSec();
      renderFocus();
    }));
    $('#focusDurSel').addEventListener('change', () => { if (!focus.running) { focus.remainingSec = focusDurationSec(); updateFocusDisplay(); } });
    $('#focusStartBtn').addEventListener('click', startFocusTimer);
    $('#focusPauseBtn').addEventListener('click', pauseFocus);
    $('#focusResetBtn').addEventListener('click', resetFocus);
    function exitFocusMode() {
      document.body.classList.remove('focus-mode');
      const b = $('#focusBanner'); if (b) b.hidden = true;
      const tg = $('#focusModeToggle'); if (tg) tg.checked = false;
      const ex2 = $('#focusExit2'); if (ex2) ex2.style.display = 'none';
    }
    $('#focusModeToggle').addEventListener('change', e => {
      document.body.classList.toggle('focus-mode', e.target.checked);
      $('#focusBanner').hidden = !e.target.checked;
      const ex2 = $('#focusExit2'); if (ex2) ex2.style.display = e.target.checked ? '' : 'none';
      if (e.target.checked) toast('حالت تمرکز فعال شد — برای خروج: دکمه بالای صفحه یا کلید Esc');
    });
    $('#focusExit').addEventListener('click', exitFocusMode);
    const ex2init = $('#focusExit2'); if (ex2init) ex2init.addEventListener('click', exitFocusMode);
    $('#distractAdd').addEventListener('click', addDistraction);
    $('#distractInput').addEventListener('keydown', e => { if (e.key === 'Enter') addDistraction(); });
    // اهداف
    $('#gAddBtn').addEventListener('click', () => {
      const title = $('#gTitle').value.trim();
      if (!title) { toast('عنوان هدف را بنویس', { type: 'err' }); return; }
      S.goals.push({ id: Store.uid('g'), title, period: $('#gPeriod').value, target: Math.max(1, parseInt($('#gTarget').value, 10) || 1), unit: $('#gUnit').value.trim() || 'کار', createdAt: Date.now() });
      Store.save(); fillGoalSelect();
      $('#gTitle').value = ''; $('#gUnit').value = '';
      renderGoals();
      toast('هدف ساخته شد');
    });
    // پروفایل بدن و هدف وزن
    const bdSaveEl = $('#bdSave');
    if (bdSaveEl) bdSaveEl.addEventListener('click', () => {
      const num = (id, lo, hi) => { const el = document.getElementById(id); const v = el ? parseFloat(el.value) : NaN; return (isFinite(v) && v >= lo && v <= hi) ? v : null; };
      const age = num('bdAge', 5, 100), hh2 = num('bdHeight', 100, 250), ww = num('bdWeight', 25, 400), tw2 = num('bdTarget', 25, 400), burn = num('bdBurnGoal', 0, 5000);
      if (!hh2 || !ww) { toast('قد و وزن فعلی را درست وارد کن', { type: 'err' }); return; }
      S.settings.age = age; S.settings.heightCm = hh2; S.settings.weightKg = ww; S.settings.targetWeightKg = tw2;
      S.weightLog = S.weightLog || [];
      const lastW = S.weightLog[S.weightLog.length - 1];
      if (!lastW || lastW.kg !== ww || lastW.date !== Store.todayISO()) { S.weightLog.push({ date: Store.todayISO(), kg: ww }); if (S.weightLog.length > 180) S.weightLog = S.weightLog.slice(-180); }
      const actEl = $('#bdActivity'); if (actEl) S.settings.activity = actEl.value;
      S.settings.burnGoalKcal = Math.round(burn === null ? 300 : burn);
      Store.save(); renderBodyCalc(); renderHealthPanel();
      toast('پروفایل بدن ذخیره شد');
    });
    const bdApplyEl = $('#bdApplyKcal');
    if (bdApplyEl) bdApplyEl.addEventListener('click', () => {
      const c = bodyCalc();
      if (!c || !c.intake) { toast('اول پروفایل را کامل کن و ذخیره کن', { type: 'err' }); return; }
      S.settings.calGoal = c.intake; Store.save(); renderHealthPanel(); renderNutrition();
      toast('هدف کالری روزانه روی ' + Store.fn(c.intake) + ' تنظیم شد');
    });
    // دسته‌های کتابخانه‌ی رشد
    const bkCatsEl = $('#bkCats');
    if (bkCatsEl) bkCatsEl.addEventListener('click', e => {
      const b = e.target.closest ? e.target.closest('[data-bcat]') : null; if (!b) return;
      bkCatFilter = b.dataset.bcat; bkPage = 1; renderCatalog();
    });
    const bkStripEl = $('#bkCatStrip');
    if (bkStripEl) bkStripEl.addEventListener('click', e => {
      const b = e.target.closest ? e.target.closest('[data-bkcatgo]') : null; if (!b) return;
      bkCatFilter = b.dataset.bkcatgo; bkPage = 1; renderCatalog();
    });
    const bkSearchEl = $('#bkSearch');
    if (bkSearchEl) bkSearchEl.addEventListener('input', () => { bkQuery = bkSearchEl.value.trim(); bkPage = 1; renderCatalog(); });
    const bkGridEl = $('#bkCatalog');
    if (bkGridEl) bkGridEl.addEventListener('click', e => {
      if (e.target.closest && (e.target.closest('a') || e.target.closest('[data-bkcatadd]'))) return;
      const card = e.target.closest ? e.target.closest('.bk-card') : null; if (!card) return;
      const b = catalogCache[+card.dataset.bkidx]; if (b) openBookModal(b);
    });
    const bkModalEl = $('#bkModal');
    if (bkModalEl) bkModalEl.addEventListener('click', e => {
      if (e.target.closest && e.target.closest('[data-bkclose]')) closeBookModal();
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeBookModal(); });

    // مالی
    const finKindEl = $('#finKind');
    if (finKindEl) finKindEl.addEventListener('change', () => fillFinCats(finKindEl.value));
    const finAddEl = $('#finAddBtn');
    if (finAddEl) finAddEl.addEventListener('click', () => {
      const title = $('#finTitle').value.trim();
      const amount = Math.round(parseFloat($('#finAmount').value) || 0);
      if (!title) { toast('شرح تراکنش را بنویس', { type: 'err' }); return; }
      if (!(amount > 0)) { toast('مبلغ را درست وارد کن', { type: 'err' }); return; }
      const dEl = $('#finDate'); const date = (dEl && /^\d{4}-\d{2}-\d{2}$/.test(dEl.value)) ? dEl.value : Store.todayISO();
      S.transactions = S.transactions || [];
      S.transactions.push({ id: Store.uid('tx'), title, amount, kind: $('#finKind').value, cat: $('#finCat').value || 'سایر خرج', date });
      Store.save();
      $('#finTitle').value = ''; $('#finAmount').value = '';
      renderFinance();
      toast('تراکنش ثبت شد');
    });
    const finExpEl = $('#finExport');
    if (finExpEl) finExpEl.addEventListener('click', () => {
      const rows = [['تاریخ', 'شرح', 'نوع', 'دسته', 'مبلغ (تومان)']].concat((S.transactions || []).slice().sort((a, b) => (a.date < b.date ? -1 : 1)).map(t => [t.date, t.title, t.kind === 'in' ? 'درآمد' : 'خرج', t.cat || '', t.amount]));
      const csv = '\ufeff' + rows.map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      a.download = 'finance.csv'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
    // کتابخانه
    const bkAddEl = $('#bkAddBtn');
    if (bkAddEl) bkAddEl.addEventListener('click', () => {
      const title = $('#bkTitle').value.trim();
      const pages = Math.round(parseFloat($('#bkPages').value) || 0);
      if (!title) { toast('عنوان کتاب را بنویس', { type: 'err' }); return; }
      if (!(pages > 0)) { toast('تعداد صفحه را وارد کن', { type: 'err' }); return; }
      const dEl = $('#bkDeadline');
      S.books = S.books || [];
      const fEl = $('#bkFile'); const fileUrl = fEl && /^https?:\/\//i.test(fEl.value.trim()) ? fEl.value.trim() : '';
      S.books.push({ id: Store.uid('bk'), title, author: $('#bkAuthor').value.trim(), pages, read: 0, deadline: (dEl && /^\d{4}-\d{2}-\d{2}$/.test(dEl.value)) ? dEl.value : '', status: 'reading', file: fileUrl });
      Store.save();
      $('#bkTitle').value = ''; $('#bkAuthor').value = ''; $('#bkPages').value = ''; if (dEl) dEl.value = ''; if (fEl) fEl.value = '';
      renderBooks();
      toast('کتاب به کتابخانه اضافه شد');
    });
    // غذای شخصی و هدف درشت‌مغذی‌ها
    const cfAddEl = $('#cfAddBtn');
    if (cfAddEl) cfAddEl.addEventListener('click', () => {
      const name = $('#cfName').value.trim();
      const kcal = Math.round(parseFloat($('#cfKcal').value) || 0);
      if (!name) { toast('نام غذا را بنویس', { type: 'err' }); return; }
      S.customFoods = S.customFoods || [];
      S.customFoods.push({ id: Store.uid('cf'), name, kcal, p: Math.max(0, parseFloat($('#cfP').value) || 0), f: Math.max(0, parseFloat($('#cfF').value) || 0), c: Math.max(0, parseFloat($('#cfC').value) || 0) });
      Store.save();
      $('#cfName').value = ''; $('#cfKcal').value = ''; $('#cfP').value = ''; $('#cfF').value = ''; $('#cfC').value = '';
      renderCustomFoods();
      toast('غذای شخصی ذخیره شد');
    });
    const mgSaveEl = $('#mgSave');
    if (mgSaveEl) mgSaveEl.addEventListener('click', () => {
      S.settings.proteinGoal = Math.max(1, Math.round(parseFloat($('#mgP').value) || 90));
      S.settings.fatGoal = Math.max(1, Math.round(parseFloat($('#mgF').value) || 70));
      S.settings.carbGoal = Math.max(1, Math.round(parseFloat($('#mgC').value) || 250));
      Store.save(); renderMacros();
      toast('هدف درشت‌مغذی‌ها ذخیره شد');
    });
    // مرور
    $('#revDate').addEventListener('change', renderReview);
    $('#revSave').addEventListener('click', () => {
      const iso = $('#revDate').value || Store.todayISO();
      S.journal[iso] = { wins: $('#revWins').value.trim(), blockers: $('#revBlockers').value.trim(), notes: $('#revNotes').value.trim(), mood: $('#revMood').value, ts: Date.now() };
      Store.logActivity('journal', 'مرور ' + Store.faDateShort(iso) + ' ثبت شد');
      Store.save(); renderReview();
      toast('مرور ذخیره شد');
    });
    $$('#page-review [data-nt]').forEach(b => b.addEventListener('click', () => {
      const field = b.dataset.nt;
      const el = $('#rev' + (field === 'wins' ? 'Wins' : field === 'blockers' ? 'Blockers' : 'Notes'));
      const line = (el.value.split('\n').map(x => x.trim()).find(x => x) || '').replace(/^[-•\s]+/, '');
      if (!line) { toast('اول یک خط در کادر بالا بنویس', { type: 'err' }); return; }
      const iso = $('#revDate').value || Store.todayISO();
      S.tasks.push(defaultTask({ title: line, date: iso, priority: 3 }));
      Store.save();
      toast('از یادداشت، کار ساخته شد');
    }));
    $('#planNextWeekBtn').addEventListener('click', planNextWeek);
    // گزارش‌ها
    $('#repExport').addEventListener('click', exportReportCSV);
    // آرشیو
    $('#archClear').addEventListener('click', () => {
      confirmModal('خالی‌کردن آرشیو', 'همه کارهای انجام‌شده، لغوشده و بایگانی‌شده برای همیشه حذف شوند؟', 'حذف کن', () => {
        S.tasks = S.tasks.filter(t => !(t.archived || t.status === 'done' || t.status === 'cancelled'));
        Store.save(); renderArchive(); toast('آرشیو خالی شد');
      });
    });
    // دراور
    $('#tClose').addEventListener('click', closeDrawer);
    $('#drawerWrap').addEventListener('click', e => { if (e.target === e.currentTarget) closeDrawer(); });
    $('#tRecType').addEventListener('change', toggleRecUi);
    $('#tSubAdd').addEventListener('click', addSubFromInput);
    $('#tSubNew').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addSubFromInput(); } });
    $('#tAttachAdd').addEventListener('click', () => {
      const u = $('#tAttachUrl').value.trim();
      if (!u) return;
      draftAttach.push({ url: u, name: u });
      $('#tAttachUrl').value = '';
      renderDrawerAttach();
    });
    $('#tCommentAdd').addEventListener('click', addComment);
    $('#tCommentText').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addComment(); } });
    $('#drawerForm').addEventListener('submit', saveDrawer);
    $('#tDeleteBtn').addEventListener('click', () => {
      if (!editingTask) return;
      const t = editingTask;
      const copy = JSON.parse(JSON.stringify(t));
      S.tasks = S.tasks.filter(x => x.id !== t.id);
      Store.save(); closeDrawer(); rerenderCurrent();
      toast('کار «' + t.title + '» حذف شد', { undo: () => { S.tasks.push(copy); Store.save(); rerenderCurrent(); } });
    });
    $('#tArchiveBtn').addEventListener('click', () => {
      if (!editingTask) return;
      const t = editingTask;
      t.archived = true;
      Store.save(); closeDrawer(); rerenderCurrent();
      toast('کار بایگانی شد', { undo: () => { t.archived = false; Store.save(); rerenderCurrent(); } });
    });
    $('#tFocusBtn').addEventListener('click', () => {
      if (!editingTask) { toast('اول کار را ذخیره کن', { type: 'err' }); return; }
      closeDrawer();
      startFocusOnTask(editingTask.id);
    });
    // مودال
    $('#mClose').addEventListener('click', closeModal);
    $('#modalWrap').addEventListener('click', e => { if (e.target === e.currentTarget) closeModal(); });
    // قفل
    $('#lockBtn2').addEventListener('click', tryUnlock);
    $('#lockPin').addEventListener('keydown', e => { if (e.key === 'Enter') tryUnlock(); });
    // آنبوردینگ
    $('#obNext').addEventListener('click', () => {
      if (obIdx < OB_STEPS.length - 1) { obIdx++; renderOb(); }
      else { finishOnboarding(); }
    });
    // تنظیمات
    $('#setTheme').addEventListener('change', e => { S.settings.theme = e.target.value; Store.save(); applyVisualSettings(); toast('تم ذخیره شد'); });
    $('#setFontSize').addEventListener('change', e => { S.settings.fontSize = e.target.value; Store.save(); applyVisualSettings(); });
    $$('#setAccentRow .accent-dot').forEach(d => d.addEventListener('click', () => { S.settings.accent = d.dataset.accent; Store.save(); applyVisualSettings(); toast('رنگ تم تغییر کرد'); }));
    $('#setDefaultView').addEventListener('change', e => { S.settings.defaultView = e.target.value; Store.save(); toast('نمای پیش‌فرض ذخیره شد'); });
    $('#setUser').addEventListener('input', e => { S.settings.user = e.target.value.trim(); Store.save(); });
    $('#setWorkStart').addEventListener('change', e => { S.settings.workStart = e.target.value || '08:00'; Store.save(); });
    $('#setWorkEnd').addEventListener('change', e => { S.settings.workEnd = e.target.value || '18:00'; Store.save(); });
    const swB = $('#setWake'), ssB = $('#setSleep'), scB = $('#setCalGoal');
    if (swB) swB.addEventListener('change', e => { S.settings.wakeTime = e.target.value || '07:00'; Store.save(); rerenderCurrent(); });
    if (ssB) ssB.addEventListener('change', e => { S.settings.sleepTime = e.target.value || '23:30'; Store.save(); rerenderCurrent(); });
    if (scB) scB.addEventListener('change', e => { const v = +e.target.value; if (v >= 500) { S.settings.calGoal = v; Store.save(); toast('هدف کالری ذخیره شد'); } });
    const swgB = $('#setWoGoal'); if (swgB) swgB.addEventListener('change', e => { S.settings.woGoalMins = +e.target.value || 60; Store.save(); renderExercise(); toast('هدف روزانه ورزش ذخیره شد'); });
    const sgB = $('#setGender');
    if (sgB) sgB.addEventListener('change', e => { S.settings.gender = e.target.value || 'female'; S.settings.genderSet = true; Store.save(); renderExercise(); toast('انیمیشن ورزشی مطابق شما به‌روز شد'); });
    const loB = $('#logoutBtn');
    if (loB) loB.addEventListener('click', () => { Store.logout(); location.reload(); });
    $('#setTz').addEventListener('change', e => { S.settings.tz = e.target.value; Store.save(); toast('منطقه زمانی ذخیره شد'); });
    $('#setDayTemplate').addEventListener('change', e => { S.settings.dayTemplate = e.target.value; Store.save(); toast('قالب روزانه ذخیره شد'); });
    $('#setMorningSummary').addEventListener('change', e => { S.settings.morningSummary = e.target.checked; Store.save(); });
    $('#setNotifications').addEventListener('change', async e => {
      S.settings.notifications = e.target.checked;
      Store.save();
      if (e.target.checked && 'Notification' in window) {
        const perm = await Notification.requestPermission().catch(() => 'denied');
        if (perm !== 'granted') { toast('اجازه اعلان داده نشد؛ یادآورها داخل برنامه نمایش داده می‌شوند', { type: 'err' }); }
        else toast('اعلان‌ها فعال شدند');
      }
    });
    $('#pinSetBtn').addEventListener('click', setPinFlow);
    $('#pinRemoveBtn').addEventListener('click', removePinFlow);
    $('#lockNowBtn').addEventListener('click', showLock);
    const tipsResetB = $('#tipsResetBtn');
    if (tipsResetB) tipsResetB.addEventListener('click', () => {
      S.settings.hiddenTips = [];
      Store.save();
      toast('آموزش‌های تصویری دوباره نمایش داده شدند');
    });
    $('#icsExport').addEventListener('click', () => {
      download('planner.ics', Store.toICS(), 'text/calendar;charset=utf-8');
      toast('خروجی تقویم (ICS) دانلود شد');
    });
    $('#jsonExport').addEventListener('click', () => {
      const data = Object.assign({}, S, { backups: [] });
      download('planner-backup-' + Store.todayISO() + '.json', JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
      toast('فایل پشتیبان کامل دانلود شد');
    });
    $('#jsonImport').addEventListener('change', e => {
      const file = e.target.files[0]; if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.tasks)) throw new Error('bad');
          confirmModal('ورود فایل پشتیبان', 'داده‌های فعلی با محتوای این فایل (' + Store.fn(parsed.tasks.length) + ' کار) جایگزین شوند؟', 'جایگزین کن', () => {
            const seed = Store.seedState();
            Object.keys(S).forEach(k => delete S[k]);
            Object.assign(S, seed, parsed);
            S.settings = Object.assign({}, seed.settings, parsed.settings || {});
            ['projects','tasks','goals','habits','routines','focusSessions','activity','backups','meals','workouts','calls','emails'].forEach(k => { if (!Array.isArray(S[k])) S[k] = seed[k]; });
            ['habitLog','routineDays','journal','doneMap','notified','water'].forEach(k => { if (!S[k] || typeof S[k] !== 'object' || Array.isArray(S[k])) S[k] = seed[k] || {}; });
            Store.save();
            toast('پشتیبان بازیابی شد');
            location.reload();
          });
        } catch (err) { toast('فایل پشتیبان معتبر نیست', { type: 'err' }); }
      };
      reader.readAsText(file);
      e.target.value = '';
    });
    $('#icsImport').addEventListener('change', importICS);
    $('#backupRestore').addEventListener('click', () => {
      const b = S.backups && S.backups[0];
      if (!b) { toast('پشتیبان خودکاری نیست', { type: 'err' }); return; }
      confirmModal('بازیابی پشتیبان', 'آخرین پشتیبان خودکار (' + new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(b.ts)) + ') جایگزین داده‌های فعلی شود؟', 'بازیابی کن', () => {
        try {
          const data = JSON.parse(b.data);
          const backups = S.backups;
          Object.keys(S).forEach(k => delete S[k]);
          Object.assign(S, data);
          S.backups = backups;
          Store.save();
          location.reload();
        } catch (e) { toast('بازیابی ناموفق بود', { type: 'err' }); }
      });
    });
    $('#dataDelete').addEventListener('click', () => {
      confirmModal('حذف همه داده‌ها', 'همه کارها، عادت‌ها، ژورنال‌ها و تنظیمات پاک می‌شود و برنامه به حالت اولیه برمی‌گردد. مطمئنی؟', 'بله، حذف کن', () => {
        Store.resetAll();
        toast('همه داده‌ها پاک شدند');
        setTimeout(() => location.reload(), 500);
      });
    });
    // برنامه روز و ایمیل‌ها
    const dpw = $('#dpWake'), dps = $('#dpSleep');
    if (dpw) dpw.addEventListener('change', e => { S.settings.wakeTime = e.target.value || '07:00'; Store.save(); rerenderCurrent(); });
    if (dps) dps.addEventListener('change', e => { S.settings.sleepTime = e.target.value || '23:30'; Store.save(); rerenderCurrent(); });
    const callBtn = $('#callAddBtn');
    if (callBtn) callBtn.addEventListener('click', () => {
      const name = $('#callName').value.trim();
      if (!name) { toast('نام کسی که باید زنگ بزنی را بنویس', { type: 'err' }); return; }
      S.calls = S.calls || [];
      S.calls.push({ id: Store.uid('call'), name, time: $('#callTime').value || '', urgent: $('#callUrgent').checked, done: false, date: Store.todayISO() });
      Store.save(); $('#callName').value = ''; $('#callTime').value = ''; $('#callUrgent').checked = false; rerenderCurrent();
    });
    const emailBtn = $('#emailAddBtn');
    if (emailBtn) emailBtn.addEventListener('click', () => {
      const body = $('#emailBody').value.trim();
      if (body.length < 3) { toast('متن ایمیل را بچسبان', { type: 'err' }); return; }
      const subject = (body.split('\n').map(s => s.trim()).filter(Boolean)[0] || 'ایمیل بدون عنوان').slice(0, 70);
      S.emails = S.emails || [];
      S.emails.unshift({ id: Store.uid('mail'), subject, body, date: Store.todayISO(), processed: false, made: 0 });
      Store.save(); $('#emailBody').value = ''; rerenderCurrent();
      toast('ایمیل اضافه شد؛ حالا کارهایش را استخراج کن');
    });
    document.addEventListener('click', e => {
      const cd = e.target.closest ? e.target.closest('[data-cal-del]') : null;
      if (cd) { S.meals = (S.meals || []).filter(m => m.id !== cd.dataset.calDel); Store.save(); rerenderCurrent(); return; }
      const wd = e.target.closest ? e.target.closest('[data-wo-del]') : null;
      if (wd) { S.workouts = (S.workouts || []).filter(m => m.id !== wd.dataset.woDel); Store.save(); rerenderCurrent(); return; }
      const xd = e.target.closest ? e.target.closest('[data-call-del]') : null;
      if (xd) {
        const cls = S.calls || [];
        const cIdx = cls.findIndex(m => m.id === xd.dataset.callDel);
        if (cIdx >= 0) {
          const removed = cls[cIdx];
          cls.splice(cIdx, 1);
          Store.save(); rerenderCurrent();
          toast('تماس حذف شد', { undo: () => { cls.splice(Math.min(cIdx, cls.length), 0, removed); Store.save(); rerenderCurrent(); } });
        }
        return;
      }
      const xe = e.target.closest ? e.target.closest('[data-email-extract]') : null;
      if (xe) { const em = (S.emails || []).find(m => m.id === xe.dataset.emailExtract); if (em) extractEmailTasks(em); return; }
      const xm = e.target.closest ? e.target.closest('[data-email-del]') : null;
      if (xm) {
        const ems = S.emails || [];
        const eIdx = ems.findIndex(m => m.id === xm.dataset.emailDel);
        if (eIdx >= 0) {
          const removed = ems[eIdx];
          ems.splice(eIdx, 1);
          Store.save(); rerenderCurrent();
          toast('ایمیل حذف شد', { undo: () => { ems.splice(Math.min(eIdx, ems.length), 0, removed); Store.save(); rerenderCurrent(); } });
        }
      }
    });
    document.addEventListener('change', e => {
      const ct = e.target.closest ? e.target.closest('[data-call-toggle]') : null;
      if (ct) { const c = (S.calls || []).find(x => x.id === ct.dataset.callToggle); if (c) { c.done = ct.checked; Store.save(); rerenderCurrent(); } }
    });
    // کالری و ورزش
    const fsEl = $('#foodSearch');
    if (fsEl) fsEl.addEventListener('input', e => { foodQuery = e.target.value.trim(); renderFoodResults(); });
    const frsEl = $('#fruitSearch');
    if (frsEl) frsEl.addEventListener('input', e => { fruitQuery = e.target.value.trim(); renderFruitResults(); });
    document.addEventListener('click', e => {
      const nt2 = e.target.closest ? e.target.closest('[data-nut-tab]') : null;
      if (nt2) { setNutTab(nt2.dataset.nutTab); return; }
      const fb = e.target.closest ? e.target.closest('[data-food]') : null;
      if (fb) { selectFood(fb.dataset.food); return; }
      const mc = e.target.closest ? e.target.closest('[data-meal]') : null;
      if (mc) { selMeal = mc.dataset.meal; updatePicker(); return; }
      const wmn = e.target.closest ? e.target.closest('[data-wo-min]') : null;
      if (wmn) { woSelMins = +wmn.dataset.woMin; renderExercise(); return; }
      const wc = e.target.closest ? e.target.closest('[data-wo-type]') : null;
      if (wc) { selWoType = wc.dataset.woType; renderExercise(); }
    });
    const fpM = $('#fpMinus'), fpP = $('#fpPlus'), fpQin = $('#fpQty');
    const fpQuick = $('#fpQuick');
    if (fpQuick) fpQuick.addEventListener('click', e => {
      const b = e.target.closest ? e.target.closest('[data-fp-q]') : null;
      if (!b) return;
      selQty = Math.min(30, Math.max(1, +b.dataset.fpQ || 1));
      updatePicker();
    });
    const fpRangeEl = $('#fpRange');
    if (fpRangeEl) fpRangeEl.addEventListener('input', e => { selQty = +e.target.value; updatePicker(); });
    if (fpM) fpM.addEventListener('click', () => { selQty = Math.max(1, selQty - 1); updatePicker(); });
    if (fpP) fpP.addEventListener('click', () => { selQty = Math.min(30, selQty + 1); updatePicker(); });
    if (fpQin) fpQin.addEventListener('change', e => { const v = Math.round(+String(e.target.value).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))); selQty = isNaN(v) ? 1 : Math.max(1, Math.min(30, v)); updatePicker(); });
    if (fpQin) fpQin.addEventListener('input', e => { const v = parseInt(String(e.target.value || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d]/g, ''), 10); if (!isNaN(v)) { selQty = Math.max(1, Math.min(30, v)); updatePicker(); } });
    const fpA = $('#fpAdd');
    if (fpA) fpA.addEventListener('click', () => {
      if (!selFood) return;
      const foodName = selFood.name;
      S.meals = S.meals || [];
      S.meals.push({ id: Store.uid('meal'), name: foodName, kcal: selFood.kcal * selQty, qty: selQty, unit: selFood.unit, meal: selMeal, foodId: selFood.id, date: Store.todayISO(), p: +(((+selFood.p || 0) * selQty).toFixed(1)), c: +(((+selFood.c || 0) * selQty).toFixed(1)), f: +(((+selFood.f || 0) * selQty).toFixed(1)) });
      Store.save();
      toast('«' + foodName + '» ثبت شد؛ نوش جان!');
      selFood = null;
      const pk = $('#foodPicker'); if (pk) pk.hidden = true;
      renderNutrition();
      const rw = $('#nutRingWrap'); if (rw) { rw.classList.remove('pulse'); void rw.offsetWidth; rw.classList.add('pulse'); }
    });
    const fpC = $('#fpCancel');
    if (fpC) fpC.addEventListener('click', () => { selFood = null; const pk = $('#foodPicker'); if (pk) pk.hidden = true; renderFoodResults(); });
    const wmM = $('#woMinMinus'), wmP = $('#woMinPlus');
    if (wmM) wmM.addEventListener('click', () => { woSelMins = Math.max(5, woSelMins - 5); renderExercise(); });
    if (wmP) wmP.addEventListener('click', () => { woSelMins = Math.min(300, woSelMins + 5); renderExercise(); });
    const wrEl = $('#woRange');
    if (wrEl) wrEl.addEventListener('input', e => { woSelMins = +e.target.value; renderExercise(); });
    const woS = $('#woSaveBtn');
    if (woS) woS.addEventListener('click', () => {
      const t = WO_TYPES.find(x => x.name === selWoType) || WO_TYPES[0];
      S.workouts = S.workouts || [];
      S.workouts.push({ id: Store.uid('wo'), name: selWoType, mins: woSelMins, kcal: Math.round(woSelMins * t.rate), date: Store.todayISO() });
      Store.save();
      toast(selWoType + ' ثبت شد؛ آفرین!');
      renderExercise();
    });
    // میانبرها
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { const awE = $('#authWrap'); if (awE && !awE.hidden) { return; } const ow = $('#onboardWrap'); if (ow && !ow.hidden) { finishOnboarding(); return; } const dwE = $('#demoWrap'); if (dwE && !dwE.hidden) { closeDemo(true); return; } if (document.body.classList.contains('focus-mode')) { exitFocusMode(); return; } closeDrawer(); closeModal(); closePops(); return; }
      const tag = (e.target.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
      if (typing) return;
      if (/locked/i.test(document.body.className)) return;
      if ($('#lockWrap') && !$('#lockWrap').hidden) return;
      const k = e.key.toLowerCase();
      if (k === 'n') { e.preventDefault(); if (currentRoute().page !== 'today') location.hash = '#/'; setTimeout(() => $('#quickInput').focus(), 60); }
      else if (k === '/') { e.preventDefault(); $('#globalSearch').focus(); }
      else if (k === 't') location.hash = '#/';
      else if (k === 'c') location.hash = '#/calendar';
      else if (k === 'h') location.hash = '#/habits';
      else if (k === 'f') location.hash = '#/focus';
    });
    window.addEventListener('resize', () => { setTimeout(() => slidePill(currentRoute().nav, true), 120); });
    if (window.matchMedia) window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', applyTheme);
  }
  function fillSettingsThemeOnly() { $('#setTheme').value = S.settings.theme; }
  function shiftCal(dir) {
    if (calView === 'month') {
      const p = Store.jalaliParts(Store.parseISO(calCursor));
      let jy = p.jy, jm = p.jm + dir;
      if (jm > 12) { jm = 1; jy++; } if (jm < 1) { jm = 12; jy--; }
      calCursor = Store.isoDay(Store.gregorianFromJalali(jy, jm, 15));
    } else if (calView === 'week') calCursor = Store.addDaysISO(calCursor, dir * 7);
    else calCursor = Store.addDaysISO(calCursor, dir * 7);
    renderCalendar();
  }
  function addSubFromInput() {
    const v = $('#tSubNew').value.trim();
    if (!v) return;
    draftSubs.push({ id: Store.uid('s'), title: v, done: false });
    $('#tSubNew').value = '';
    renderDrawerSubs();
  }
  function addComment() {
    const v = $('#tCommentText').value.trim();
    if (!v) return;
    draftComments.push({ id: Store.uid('cm'), author: S.settings.user || 'من', text: v, ts: Date.now() });
    $('#tCommentText').value = '';
    renderDrawerComments();
  }
  function addDistraction() {
    const v = $('#distractInput').value.trim();
    if (!v) return;
    focus.distractions.push(v);
    $('#distractInput').value = '';
    renderFocus();
  }
  function defaultTask(o) {
    return Object.assign({
      id: Store.uid('t'), title: '', notes: '', projectId: '', tags: [], priority: 4, date: Store.todayISO(),
      start: '', end: '', estimateMin: 0, reminderMin: -1, rec: { type: 'none', every: 1, weekdays: [] },
      status: 'todo', archived: false, subtasks: [], dependsOn: null, attachments: [],
      assignee: '', goalId: null, comments: [], history: [{ ts: Date.now(), text: 'ساخته شد' }],
      order: planNextOrder(), spentMin: 0, createdAt: Date.now(), updatedAt: Date.now(), doneAt: null,
    }, o || {});
  }
  function smartPlanDay() {
    const iso = Store.todayISO();
    const inbox = liveTasks().filter(t => !Store.isRecurring(t) && t.status !== 'done' && (!t.date || t.date < iso))
      .sort((a, b) => Store.taskScore(b, iso) - Store.taskScore(a, iso));
    if (!inbox.length) { toast('کار عقب‌افتاده یا بدون تاریخی برای برنامه‌ریزی نیست؛ روزت کامل است'); return; }
    let moved = 0;
    inbox.slice(0, 3).forEach(t => { t.date = iso; Store.pushHistory(t, 'با برنامه‌ریزی هوشمند به امروز منتقل شد'); moved++; });
    Store.save(); renderToday();
    toast(Store.fn(moved) + ' کار مهم از «بعداً» به امروز آورده شد');
  }
  function planNextWeek() {
    const today = Store.todayISO();
    const weekEnd = Store.addDaysISO(today, 6);
    const candidates = liveTasks().filter(t => !Store.isRecurring(t) && t.status !== 'done' && t.date && t.date >= today && t.date <= weekEnd);
    if (!candidates.length) { toast('کار بازی در هفته جاری برای مهاجرت نیست'); return; }
    candidates.forEach(t => {
      const copy = JSON.parse(JSON.stringify(t));
      copy.id = Store.uid('t');
      copy.date = Store.addDaysISO(t.date, 7);
      copy.order = planNextOrder();
      copy.createdAt = Date.now(); copy.updatedAt = Date.now();
      copy.history = [{ ts: Date.now(), text: 'کپی برای برنامه‌ریزی هفته آینده' }];
      S.tasks.push(copy);
    });
    Store.save();
    toast(Store.fn(candidates.length) + ' کار برای هفته آینده برنامه‌ریزی شد');
  }
  function download(name, content, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: type || 'text/plain;charset=utf-8' }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function csvEscape(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }
  function exportReportCSV() {
    const rows = [['عنوان', 'پروژه', 'اولویت', 'تاریخ', 'وضعیت', 'تخمین (دقیقه)', 'تمرکز (دقیقه)']];
    S.tasks.filter(t => !t.archived).forEach(t => rows.push([
      t.title, (projById(t.projectId) || {}).title || '', (Store.PRIOS[t.priority] || {}).label || '',
      t.date || '', t.status === 'done' ? 'انجام‌شده' : t.status === 'cancelled' ? 'لغوشده' : 'باز',
      t.estimateMin || 0, t.spentMin || 0,
    ]));
    download('planner-report.csv', '\ufeff' + rows.map(r => r.map(csvEscape).join(',')).join('\n'), 'text/csv;charset=utf-8');
    toast('گزارش دانلود شد');
  }
  function exportJSON() {
    download('planner-backup.json', JSON.stringify(S, null, 2), 'application/json');
    toast('خروجی کامل داده‌ها دانلود شد');
  }
  function importJSON(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        if (!data || data.v !== 1 || !Array.isArray(data.tasks)) throw new Error('invalid');
        confirmModal('ورود داده', 'داده‌های فایل (' + Store.fn(data.tasks.length) + ' کار) جایگزین داده‌های فعلی شود؟ اول یک پشتیبان خودکار گرفته می‌شود.', 'بله، جایگزین کن', () => {
          try { localStorage.setItem('nimbra.planner.v2', JSON.stringify(S)); } catch (err) {}
          Store.save();
          const backups = S.backups;
          Object.keys(S).forEach(k => delete S[k]);
          Object.assign(S, data);
          S.backups = backups;
          try { localStorage.setItem('nimbra.planner.v2', JSON.stringify(S)); } catch (err) {}
          location.reload();
        });
      } catch (err) { toast('فایل نامعتبر است', { type: 'err' }); }
    };
    reader.readAsText(file);
    e.target.value = '';
  }
  function importICS(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const items = Store.parseICS(String(reader.result));
      if (!items.length) { toast('رویدادی در فایل پیدا نشد', { type: 'err' }); return; }
      let addedN = 0, skippedN = 0;
      items.forEach(it => {
        const dup = S.tasks.some(t => !t.archived && t.title === it.title && t.date === it.date && (t.start || '') === (it.start || ''));
        if (dup) { skippedN++; return; }
        S.tasks.push(defaultTask({ title: it.title, date: it.date, start: it.start, end: it.end })); addedN++;
      });
      Store.save();
      toast(Store.fn(addedN) + ' رویداد وارد شد' + (skippedN ? ' (' + Store.fn(skippedN) + ' تکراری رد شد)' : ''));
      rerenderCurrent();
    };
    reader.readAsText(file);
    e.target.value = '';
  }
  async function setPinFlow() {
    const nv = $('#pinNew').value.trim();
    if (!/^\d{4,}$/.test(nv)) { toast('پین باید حداقل ۴ رقم باشد', { type: 'err' }); return; }
    if (S.settings.pinHash) {
      const cur = await hashPin($('#pinCurrent').value.trim());
      if (cur !== S.settings.pinHash) { toast('پین فعلی اشتباه است', { type: 'err' }); return; }
    }
    S.settings.pinHash = await hashPin(nv);
    Store.save();
    $('#pinNew').value = ''; $('#pinCurrent').value = '';
    fillSettings();
    toast('قفل پین فعال شد');
  }
  async function removePinFlow() {
    if (!S.settings.pinHash) return;
    const cur = await hashPin($('#pinCurrent').value.trim());
    if (cur !== S.settings.pinHash) { toast('پین فعلی اشتباه است', { type: 'err' }); return; }
    S.settings.pinHash = null;
    Store.save();
    $('#pinCurrent').value = '';
    fillSettings();
    toast('قفل حذف شد');
  }
  function startVoice() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { toast('ورودی صوتی در این مرورگر پشتیبانی نمی‌شود؛ تایپ کن', { type: 'err' }); return; }
    try {
      const rec = new SR();
      rec.lang = 'fa-IR';
      rec.interimResults = false;
      rec.onresult = ev => {
        const txt = ev.results[0][0].transcript;
        $('#quickInput').value = txt;
        refreshNlPreview();
        toast('گفته شد: «' + txt + '»');
      };
      rec.onerror = () => toast('خطا در تشخیص صدا', { type: 'err' });
      rec.start();
      toast('در حال گوش‌دادن… بگو!');
    } catch (e) { toast('ورودی صوتی در دسترس نیست', { type: 'err' }); }
  }

  /* ================= برنامه روز و ایمیل‌ها ================= */
  function minOf(t) { const p = String(t || '').split(':'); return ((+p[0] || 0) * 60) + (+p[1] || 0); }
  function fmtMin(m) { m = ((Math.round(m) % 1440) + 1440) % 1440; return Store.faDigits(pad(Math.floor(m / 60)) + ':' + pad(m % 60)); }
  function sleepText() {
    const wake = minOf(S.settings.wakeTime), sleep = minOf(S.settings.sleepTime);
    let mins = wake - sleep; if (mins <= 0) mins += 1440;
    const h = Math.floor(mins / 60), m = mins % 60;
    let txt = 'مدت خواب شبانه: ' + Store.fn(h) + ' ساعت' + (m ? ' و ' + Store.fn(m) + ' دقیقه' : '');
    if (mins < 420) txt += ' — کمتر از ۷ ساعت؛ خواب کوتاه تمرکز فردا را کم می‌کند.';
    else if (mins >= 480 && mins <= 540) txt += ' — بازه‌ای مناسب برای بیشتر آدم‌ها.';
    return txt;
  }
  function renderDayPlan() {
    const today = Store.todayISO();
    const wakeEl = $('#dpWake'), sleepEl = $('#dpSleep');
    if (!wakeEl) return;
    wakeEl.value = S.settings.wakeTime || '07:00';
    sleepEl.value = S.settings.sleepTime || '23:30';
    const si = $('#sleepInfo'); if (si) si.textContent = sleepText();
    const wake = minOf(S.settings.wakeTime), workS = minOf(S.settings.workStart), workE = minOf(S.settings.workEnd), sleep = minOf(S.settings.sleepTime);
    const blocks = [
      { t: wake, label: 'بیداری', icon: 'i-sun' },
      { t: wake + 45, label: 'صبحانه', icon: 'i-bowl' },
      { t: workS, label: 'شروع کار', icon: 'i-grid' },
      { t: workS + Math.round((workE - workS) * 0.45), label: 'ناهار و استراحت', icon: 'i-bowl' },
      { t: workE, label: 'پایان کار', icon: 'i-check' },
      { t: workE + 90, label: 'شام', icon: 'i-bowl' },
      { t: sleep, label: 'خواب', icon: 'i-moon' },
    ];
    instancesOn(today).filter(x => x.t.start && !x.done).forEach(x => blocks.push({ t: minOf(x.t.start), label: x.t.title, icon: 'i-list' }));
    (S.calls || []).filter(c => c.date === today).forEach(c => blocks.push({ t: minOf(c.time || '12:00'), label: 'تماس: ' + c.name + (c.urgent ? ' (فوری)' : ''), icon: 'i-phone', done: c.done }));
    blocks.sort((a, b) => a.t - b.t);
    const tl = $('#dayTimeline');
    if (tl) tl.innerHTML = blocks.map(b =>
      '<div class="dp-row' + (b.done ? ' done' : '') + '"><span class="dp-time">' + fmtMin(b.t) + '</span><span class="dp-ic">' + ICON(b.icon) + '</span><span style="flex:1">' + esc(b.label) + '</span></div>'
    ).join('');
    const mealsT = (S.meals || []).filter(m => m.date === today).reduce((s2, m) => s2 + (+m.kcal || 0), 0);
    const cs = $('#dpCalSum'); if (cs) cs.textContent = Store.fn(mealsT) + ' کالری';
    const woT = (S.workouts || []).filter(w2 => w2.date === today).reduce((s2, w2) => s2 + (+w2.mins || 0), 0);
    const ws = $('#dpWoSum'); if (ws) ws.textContent = Store.fn(woT) + ' دقیقه';
    const pendC = (S.calls || []).filter(c => c.date === today && !c.done).length;
    const cs2 = $('#dpCallSum'); if (cs2) cs2.textContent = Store.fn(pendC);
  }
  /* ================= کالری و ورزش (بانک غذا + انیمیشن مقدار) ================= */
  const FOODS = [
    { id: 'rice', name: 'برنج پخته', kcal: 25, unit: 'قاشق غذاخوری', kind: 'spoon', aliases: 'rice برنج', p:0.5, c:5, f:0 },
    { id: 'ghormeh', name: 'قورمه‌سبزی', kcal: 175, unit: 'ملاقه', kind: 'bowl', aliases: 'ghormeh sabzi خورشت', p:8, c:12, f:10 },
    { id: 'gheimeh', name: 'خورشت قیمه', kcal: 160, unit: 'ملاقه', kind: 'bowl', aliases: 'gheimeh خورشت', p:9, c:14, f:7.5 },
    { id: 'fesenjan', name: 'خورشت فسنجان', kcal: 210, unit: 'ملاقه', kind: 'bowl', aliases: 'fesenjan خورشت', p:7, c:18, f:12 },
    { id: 'joojeh', name: 'جوجه‌کباب', kcal: 220, unit: 'سیخ', kind: 'piece', aliases: 'joojeh kabab جوجه', p:26, c:3, f:12 },
    { id: 'koobideh', name: 'کباب کوبیده', kcal: 300, unit: 'سیخ', kind: 'piece', aliases: 'koobideh کباب', p:22, c:4, f:22 },
    { id: 'kababBarg', name: 'کباب برگ', kcal: 320, unit: 'سیخ', kind: 'piece', aliases: 'kabab برگ کباب', p:30, c:2, f:21 },
    { id: 'friedChicken', name: 'مرغ سوخاری', kcal: 250, unit: 'عدد', kind: 'piece', aliases: 'fried chicken مرغ', p:18, c:10, f:15 },
    { id: 'fries', name: 'سیب‌زمینی سرخ‌کرده', kcal: 310, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'fries potato سیب زمینی', p:3.5, c:41, f:15 },
    { id: 'pizza', name: 'پیتزا', kcal: 270, unit: 'اسلایس', kind: 'slice', aliases: 'pizza', p:12, c:33, f:10 },
    { id: 'burger', name: 'برگر', kcal: 550, unit: 'عدد', kind: 'piece', aliases: 'burger hamburger همبرگر', p:26, c:40, f:32 },
    { id: 'chickenSand', name: 'ساندویچ مرغ', kcal: 450, unit: 'عدد', kind: 'piece', aliases: 'sandwich ساندویچ', p:24, c:48, f:18 },
    { id: 'pasta', name: 'ماکارونی پخته', kcal: 160, unit: '۱۰۰ گرم', kind: 'bowl', aliases: 'pasta spaghetti ماکارونی اسپاگتی', p:6, c:32, f:1 },
    { id: 'egg', name: 'تخم‌مرغ آب‌پز', kcal: 78, unit: 'عدد', kind: 'piece', aliases: 'egg تخم مرغ', p:6.3, c:0.6, f:5.3 },
    { id: 'nimroo', name: 'نیمرو', kcal: 90, unit: 'عدد', kind: 'piece', aliases: 'fried egg نیمرو تخم مرغ', p:6.5, c:0.5, f:7 },
    { id: 'sangak', name: 'نان سنگک', kcal: 75, unit: 'یک کف دست', kind: 'piece', aliases: 'sangak نان سنگک', p:2.5, c:15, f:0.5 },
    { id: 'lavash', name: 'نان لواش', kcal: 180, unit: 'عدد', kind: 'piece', aliases: 'lavash نان لواش', p:5, c:36, f:1.5 },
    { id: 'baguette', name: 'نان باگت', kcal: 140, unit: '۳۰ گرم', kind: 'piece', aliases: 'baguette نان باگت', p:5, c:27, f:1 },
    { id: 'apple', name: 'سیب', kcal: 95, unit: 'عدد', kind: 'piece', aliases: 'apple سیب', p:0.5, c:23, f:0.3 },
    { id: 'banana', name: 'موز', kcal: 105, unit: 'عدد', kind: 'piece', aliases: 'banana موز', p:1.3, c:23, f:0.4 },
    { id: 'orange', name: 'پرتقال', kcal: 62, unit: 'عدد', kind: 'piece', aliases: 'orange پرتقال', p:1.2, c:14, f:0.2 },
    { id: 'yogurt', name: 'ماست', kcal: 120, unit: 'لیوان', kind: 'cup', aliases: 'yogurt ماست', p:8, c:12, f:4.5 },
    { id: 'milk', name: 'شیر', kcal: 150, unit: 'لیوان', kind: 'cup', aliases: 'milk شیر', p:8, c:12, f:8 },
    { id: 'cheese', name: 'پنیر', kcal: 90, unit: '۳۰ گرم', kind: 'piece', aliases: 'cheese پنیر', p:5.5, c:0.5, f:7.5 },
    { id: 'butter', name: 'کره', kcal: 35, unit: 'قاشق چای‌خوری', kind: 'spoon', aliases: 'butter کره', p:0, c:0, f:4 },
    { id: 'honey', name: 'عسل', kcal: 64, unit: 'قاشق غذاخوری', kind: 'spoon', aliases: 'honey عسل', p:0, c:16, f:0 },
    { id: 'soda', name: 'نوشابه', kcal: 140, unit: 'لیوان', kind: 'cup', aliases: 'soda cola coke نوشابه کوکاکولا', p:0, c:35, f:0 },
    { id: 'juice', name: 'آبمیوه', kcal: 110, unit: 'لیوان', kind: 'cup', aliases: 'juice آبمیوه', p:1, c:26, f:0.5 },
    { id: 'cake', name: 'کیک و شیرینی', kcal: 250, unit: 'عدد', kind: 'piece', aliases: 'cake شیرینی کیک', p:4, c:38, f:9 },
    { id: 'choc', name: 'شکلات', kcal: 45, unit: 'یک حبه', kind: 'piece', aliases: 'chocolate شکلات', p:0.6, c:5.5, f:2.2 },
    { id: 'nuts', name: 'پسته و آجیل', kcal: 160, unit: 'یک مشت', kind: 'piece', aliases: 'nuts پسته آجیل', p:5, c:6, f:13.5 },
    { id: 'soup', name: 'سوپ', kcal: 150, unit: 'کاسه', kind: 'bowl', aliases: 'soup سوپ', p:5, c:18, f:6 },
    { id: 'ash', name: 'آش رشته', kcal: 280, unit: 'کاسه', kind: 'bowl', aliases: 'ash رشته آش', p:10, c:42, f:8 },
    { id: 'adasi', name: 'عدسی', kcal: 230, unit: 'کاسه', kind: 'bowl', aliases: 'adasi عدسی', p:12, c:34, f:5 },
    { id: 'halim', name: 'حلیم', kcal: 270, unit: 'کاسه', kind: 'bowl', aliases: 'halim حلیم', p:9, c:40, f:8 },
    { id: 'mastKhiar', name: 'ماست و خیار', kcal: 120, unit: 'کاسه', kind: 'bowl', aliases: 'ماست خیار', p:6, c:10, f:6 },
    { id: 'doogh', name: 'دوغ', kcal: 60, unit: 'لیوان', kind: 'cup', aliases: 'doogh دوغ', p:3.5, c:4.5, f:3 },
    { id: 'boiledPotato', name: 'سیب‌زمینی آب‌پز', kcal: 110, unit: 'عدد', kind: 'piece', aliases: 'potato سیب زمینی', p:2.5, c:25, f:0.2 },
    { id: 'olivieh', name: 'سالاد الویه', kcal: 90, unit: 'قاشق غذاخوری', kind: 'spoon', aliases: 'الویه سالاد', p:1.5, c:6, f:7 },
    { id: 'tea', name: 'چای بدون قند', kcal: 0, unit: 'لیوان', kind: 'cup', aliases: 'tea چای', p:0, c:0, f:0 },
    { id: 'coffee', name: 'قهوه', kcal: 2, unit: 'فنجان', kind: 'cup', aliases: 'coffee قهوه', p:0.2, c:0.3, f:0 },
    { id: 'grilledFish', name: 'ماهی کبابی', kcal: 180, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'fish ماهی', p:22, c:0, f:10 },
    { id: 'falafel', name: 'فلافل', kcal: 60, unit: 'عدد', kind: 'piece', aliases: 'falafel فلافل', p:2.5, c:6, f:3 },
    { id: 'kashk', name: 'کشک بادمجان', kcal: 150, unit: 'کاسه', kind: 'bowl', aliases: 'کشک بادمجان', p:8, c:14, f:7 },
    { id: 'tuna', name: 'تن ماهی', kcal: 200, unit: 'نصف قوطی', kind: 'piece', aliases: 'tuna تن ماهی', p:20, c:0, f:13 },
    { id: 'lasagna', name: 'لازانیا', kcal: 310, unit: 'یک برش', kind: 'piece', aliases: 'lasagna لازانیا پاستا', p:15, c:35, f:12 },
    { id: 'spaghetti', name: 'اسپاگتی بولونز', kcal: 280, unit: '۱۰۰ گرم', kind: 'bowl', aliases: 'spaghetti اسپاگتی پاستا', p:10, c:32, f:12 },
    { id: 'alfredo', name: 'پاستا آلفردو', kcal: 340, unit: '۱۰۰ گرم', kind: 'bowl', aliases: 'alfredo pasta پاستا آلفردو', p:11, c:34, f:17 },
    { id: 'risotto', name: 'ریزوتو', kcal: 220, unit: 'کاسه', kind: 'bowl', aliases: 'risotto ریزوتو', p:6, c:38, f:5 },
    { id: 'tiramisu', name: 'تیرامیسو', kcal: 340, unit: 'یک برش', kind: 'piece', aliases: 'tiramisu تیرامیسو دسر', p:7, c:42, f:16 },
    { id: 'taco', name: 'تاکو', kcal: 180, unit: 'عدد', kind: 'piece', aliases: 'taco تاکو', p:9, c:20, f:7 },
    { id: 'burrito', name: 'بوریتو', kcal: 520, unit: 'عدد', kind: 'piece', aliases: 'burrito بوریتو', p:25, c:58, f:20 },
    { id: 'nachos', name: 'ناچوز با پنیر', kcal: 350, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'nachos ناچوز', p:10, c:38, f:18 },
    { id: 'sushi', name: 'سوشی', kcal: 44, unit: 'عدد', kind: 'piece', aliases: 'sushi سوشی رول', p:2, c:7, f:0.8 },
    { id: 'ramen', name: 'رامن', kcal: 480, unit: 'کاسه', kind: 'bowl', aliases: 'ramen رامن نودل ژاپنی', p:20, c:65, f:15 },
    { id: 'noodles', name: 'نودل چینی', kcal: 320, unit: 'کاسه', kind: 'bowl', aliases: 'noodle نودل چینی', p:8, c:52, f:9 },
    { id: 'dumpling', name: 'دامپلینگ', kcal: 45, unit: 'عدد', kind: 'piece', aliases: 'dumpling دامپلینگ', p:2.5, c:6, f:1.2 },
    { id: 'friedRice', name: 'برنج سرخ‌شده چینی', kcal: 260, unit: 'کاسه', kind: 'bowl', aliases: 'fried rice برنج سرخ چینی', p:7, c:42, f:7 },
    { id: 'biryani', name: 'بریانی مرغ', kcal: 420, unit: 'یک بشقاب', kind: 'piece', aliases: 'biryani بریانی', p:20, c:55, f:13 },
    { id: 'curry', name: 'کاری مرغ', kcal: 260, unit: 'کاسه', kind: 'bowl', aliases: 'curry کاری', p:18, c:18, f:13 },
    { id: 'samosa', name: 'سمبوسه', kcal: 120, unit: 'عدد', kind: 'piece', aliases: 'samosa سمبوسه', p:3, c:13, f:6.5 },
    { id: 'hotdog', name: 'هات‌داگ', kcal: 290, unit: 'عدد', kind: 'piece', aliases: 'hot dog hotdog هات داگ', p:10, c:23, f:18 },
    { id: 'steak', name: 'استیک گوشت', kcal: 300, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'steak استیک', p:26, c:0, f:21.5 },
    { id: 'wings', name: 'بال مرغ', kcal: 90, unit: 'عدد', kind: 'piece', aliases: 'wings بال مرغ', p:6.5, c:1, f:6.5 },
    { id: 'cookie', name: 'کوکی شکلاتی', kcal: 160, unit: 'عدد', kind: 'piece', aliases: 'cookie کوکی', p:2, c:21, f:8 },
    { id: 'croissant', name: 'کروسان', kcal: 230, unit: 'عدد', kind: 'piece', aliases: 'croissant کروسان', p:5, c:26, f:12 },
    { id: 'eclair', name: 'اکلر', kcal: 260, unit: 'عدد', kind: 'piece', aliases: 'eclair اکلر', p:5, c:30, f:13.5 },
    { id: 'muffin', name: 'مافین', kcal: 300, unit: 'عدد', kind: 'piece', aliases: 'muffin مافین', p:5, c:40, f:13 },
    { id: 'waffle', name: 'وافل', kcal: 290, unit: 'عدد', kind: 'piece', aliases: 'waffle وافل', p:6, c:38, f:12 },
    { id: 'pancakes', name: 'پنکیک با عسل', kcal: 320, unit: 'یک وعده', kind: 'piece', aliases: 'pancakes pancake پنکیک', p:7, c:52, f:9 },
    { id: 'omelette', name: 'املت', kcal: 160, unit: 'عدد', kind: 'piece', aliases: 'omelette املت', p:11, c:2, f:12 },
    { id: 'hummus', name: 'حمص', kcal: 180, unit: 'کاسه کوچک', kind: 'bowl', aliases: 'hummus حمص نخود', p:7, c:20, f:8 },
    { id: 'donerwrap', name: 'کباب ترکی (دونر)', kcal: 520, unit: 'عدد', kind: 'piece', aliases: 'doner kebab دورنر دونر کباب ترکی', p:28, c:45, f:25 },
    { id: 'padthai', name: 'پد تای', kcal: 420, unit: 'یک بشقاب', kind: 'bowl', aliases: 'pad thai پدتای تایلندی', p:16, c:52, f:16 },
    { id: 'kimchi', name: 'کیمچی', kcal: 15, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'kimchi کیمچی کره‌ای', p:1, c:2.5, f:0.2 },
    { id: 'bibimbap', name: 'بیبیم‌باپ', kcal: 480, unit: 'کاسه', kind: 'bowl', aliases: 'bibimbap بیبیم باپ کره‌ای', p:18, c:68, f:15 },
    { id: 'milkshake', name: 'میلک‌شیک', kcal: 350, unit: 'لیوان', kind: 'cup', aliases: 'milkshake میلک شیک', p:8, c:52, f:12 },
    { id: 'latte', name: 'لاته', kcal: 120, unit: 'لیوان', kind: 'cup', aliases: 'latte لاته قهوه', p:6, c:10, f:6 },
    { id: 'cappuccino', name: 'کاپوچینو', kcal: 90, unit: 'لیوان', kind: 'cup', aliases: 'cappuccino کاپوچینو قهوه', p:4, c:9, f:4 },
    { id: 'smoothie', name: 'اسموتی', kcal: 180, unit: 'لیوان', kind: 'cup', aliases: 'smoothie اسموتی', p:4, c:36, f:1.5 },
    { id: 'caesar', name: 'سالاد سزار', kcal: 320, unit: 'یک بشقاب', kind: 'bowl', aliases: 'caesar salad سالاد سزار', p:20, c:12, f:21 },
    { id: 'seasonSalad', name: 'سالاد فصل', kcal: 80, unit: 'یک بشقاب', kind: 'bowl', aliases: 'salad سالاد فصل', p:2, c:12, f:3 },
    { id: 'mushroomSoup', name: 'سوپ قارچ', kcal: 160, unit: 'کاسه', kind: 'bowl', aliases: 'mushroom soup سوپ قارچ', p:5, c:16, f:8 },
    { id: 'shrimp', name: 'میگو سوخاری', kcal: 60, unit: 'عدد', kind: 'piece', aliases: 'shrimp میگو', p:4, c:4, f:3 },
    { id: 'salmon', name: 'سالمون کبابی', kcal: 185, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'salmon سالمون ماهی', p:20, c:0, f:11.5 },
    { id: 'abgoosht', name: 'آبگوشت', kcal: 380, unit: 'کاسه', kind: 'bowl', aliases: 'abgoosht آبگوشت دیزی', p:22, c:38, f:15 },
    { id: 'kallepache', name: 'کله‌پاچه', kcal: 450, unit: 'یک دست', kind: 'piece', aliases: 'کله پاچه کله‌پاچه', p:25, c:5, f:36 },
    { id: 'tahchin', name: 'ته‌چین مرغ', kcal: 350, unit: 'یک برش', kind: 'piece', aliases: 'tahchin ته چین ته‌چین', p:14, c:38, f:15 },
    { id: 'zereshk', name: 'زرشک‌پلو با مرغ', kcal: 480, unit: 'یک بشقاب', kind: 'piece', aliases: 'زرشک پلو زرشک‌پلو', p:32, c:55, f:14 },
    { id: 'istanbuli', name: 'استانبولی‌پلو', kcal: 300, unit: 'کاسه', kind: 'bowl', aliases: 'استانبولی پلو استانبولی‌پلو', p:7, c:48, f:9 },
    { id: 'adaspolo', name: 'عدس‌پلو', kcal: 320, unit: 'کاسه', kind: 'bowl', aliases: 'عدس پلو عدس‌پلو', p:10, c:50, f:9 },
    { id: 'sholezard', name: 'شله‌زرد', kcal: 180, unit: 'کاسه', kind: 'bowl', aliases: 'شله زرد شله‌زرد', p:3, c:38, f:2 },
    { id: 'faloodeh', name: 'فالوده', kcal: 220, unit: 'لیوان', kind: 'cup', aliases: 'faloodeh فالوده', p:1, c:54, f:0.5 },
    { id: 'icecream', name: 'بستنی', kcal: 150, unit: 'یک اسکوپ', kind: 'piece', aliases: 'ice cream بستنی', p:3.5, c:20, f:6.5 },
    { id: 'tempura', name: 'تمپورا میگو', kcal: 280, unit: '۶ عدد', kind: 'piece', aliases: 'tempura تمپورا', p:14, c:28, f:12 },
    { id: 'chapati', name: 'نان چاپاتی', kcal: 150, unit: 'عدد', kind: 'piece', aliases: 'chapati چاپاتی نان هندی', p:4, c:28, f:3 },
    { id: 'toast', name: 'تست کره‌ای', kcal: 140, unit: 'یک برش', kind: 'piece', aliases: 'toast تست نان تست', p:3, c:16, f:7.5 },
    { id: 'barbari', name: 'نان بربری', kcal: 190, unit: 'یک عدد', kind: 'piece', aliases: 'barbari بربری نان نانوایی', p:6, c:38, f:2 },
    { id: 'taftoon', name: 'نان تافتون', kcal: 160, unit: 'یک عدد', kind: 'piece', aliases: 'taftoon تافتون نان', p:5, c:32, f:1.5 },
    { id: 'barleyBread', name: 'نان جو', kcal: 85, unit: 'یک برش', kind: 'piece', aliases: 'barley bread جو نان رژیمی', p:3, c:16, f:1 },
    { id: 'milkBread', name: 'نان شیرمال', kcal: 170, unit: 'یک برش', kind: 'piece', aliases: 'milk bread شیرمال نان شیرینی', p:4, c:30, f:4 },
    { id: 'pita', name: 'نان پیتا', kcal: 170, unit: 'یک عدد', kind: 'piece', aliases: 'pita پیتا نان عربی', p:5.5, c:34, f:1 },
    { id: 'tortilla', name: 'تورتیلا', kcal: 140, unit: 'یک عدد', kind: 'piece', aliases: 'tortilla تورتیلا نان مکزیکی', p:4, c:24, f:3.5 },
    { id: 'paratha', name: 'پاراتی', kcal: 210, unit: 'یک عدد', kind: 'piece', aliases: 'paratha پراتا پاراتی نان هندی', p:5, c:32, f:7 },
    { id: 'butterJam', name: 'کره و مربا', kcal: 110, unit: 'یک قاشق مرباخوری', kind: 'piece', aliases: 'butter jam کره مربا صبحانه', p:0.5, c:18, f:4 },
    { id: 'creamHoney', name: 'خامه و عسل', kcal: 130, unit: 'یک قاشق غذاخوری', kind: 'piece', aliases: 'cream honey خامه عسل صبحانه', p:1, c:14, f:8 },
    { id: 'ardehShire', name: 'ارده و شیره', kcal: 120, unit: 'یک قاشق غذاخوری', kind: 'piece', aliases: 'tahini ارده شیره کنجد', p:3, c:12, f:7 },
    { id: 'halvaShekri', name: 'حلوا شکری', kcal: 110, unit: 'یک برش', kind: 'piece', aliases: 'halva shekri حلوا شکری کنجد', p:2, c:16, f:4.5 },
    { id: 'softEgg', name: 'تخم‌مرغ عسلی', kcal: 75, unit: 'عدد', kind: 'piece', aliases: 'soft boiled egg عسلی تخم مرغ آب‌پز نرم', p:6.3, c:0.6, f:5.2 },
    { id: 'shakshuka', name: 'شاکشوکا', kcal: 230, unit: 'یک بشقاب کوچک', kind: 'piece', aliases: 'shakshuka شاکشوکا املت گوجه تخم مرغ', p:13, c:12, f:14 },
    { id: 'ferni', name: 'فرنی', kcal: 150, unit: 'کاسه', kind: 'bowl', aliases: 'ferni فرنی نشاسته شیر دسر', p:4, c:26, f:3 },
    { id: 'maghoot', name: 'ماقوت', kcal: 120, unit: 'کاسه', kind: 'bowl', aliases: 'maghoot ماقوت نشاسته زعفران دسر', p:3, c:22, f:2.5 },
    { id: 'shirberenj', name: 'شیربرنج', kcal: 170, unit: 'کاسه', kind: 'bowl', aliases: 'شیربرنج شیر برنج دسر برنج شیر', p:5, c:28, f:4 },
    { id: 'lemonade', name: 'لیموناد', kcal: 110, unit: 'لیوان', kind: 'cup', aliases: 'lemonade لیموناد لیمو نوشیدنی', p:0, c:28, f:0 },
    { id: 'iceTea', name: 'چای سرد', kcal: 90, unit: 'لیوان', kind: 'cup', aliases: 'ice tea آیس تی چای سرد نوشیدنی', p:0, c:22, f:0 },
    { id: 'orangeJuice', name: 'آب‌پرتقال', kcal: 115, unit: 'لیوان', kind: 'cup', aliases: 'orange juice آب پرتقال آبمیوه', p:1.7, c:26, f:0.5 },
    { id: 'appleJuice', name: 'آب‌سیب', kcal: 120, unit: 'لیوان', kind: 'cup', aliases: 'apple juice آب سیب آبمیوه', p:0.5, c:29, f:0 },
    { id: 'carrotJuice', name: 'آب‌هویج', kcal: 95, unit: 'لیوان', kind: 'cup', aliases: 'carrot juice آب هویج آبمیوه', p:1.5, c:21, f:0.5 },
    { id: 'talebiJuice', name: 'آب‌طالبی', kcal: 125, unit: 'لیوان', kind: 'cup', aliases: 'melon juice آب طالبی آبمیوه', p:2, c:28, f:0.5 },
    { id: 'khakshir', name: 'خاکشیر', kcal: 130, unit: 'لیوان', kind: 'cup', aliases: 'khakshir خاکشیر لیمو نوشیدنی سنتی', p:1, c:30, f:1 },
    { id: 'tokhmSharbati', name: 'تخم‌شربتی', kcal: 115, unit: 'لیوان', kind: 'cup', aliases: 'تخم شربتی basil seed drink نوشیدنی', p:1, c:27, f:0.5 },
    { id: 'sekanjebin', name: 'سکنجبین', kcal: 140, unit: 'لیوان', kind: 'cup', aliases: 'sekanjebin سکنجبین سرکه شیره نوشیدنی', p:0, c:35, f:0 },
    { id: 'maltDrink', name: 'ماءالشعیر', kcal: 90, unit: 'قوطی', kind: 'cup', aliases: 'malt drink ماءالشعیر دلستر نوشیدنی جو', p:0.5, c:22, f:0 },
    { id: 'bananaMilk', name: 'شیرموز', kcal: 260, unit: 'لیوان', kind: 'cup', aliases: 'banana milk شیر موز شیرموز', p:9, c:38, f:8 },
    { id: 'majoon', name: 'معجون', kcal: 400, unit: 'لیوان', kind: 'cup', aliases: 'معجون شیر موز خرما عسل مقوی', p:12, c:52, f:16 },
    { id: 'espresso', name: 'اسپرسو', kcal: 5, unit: 'فنجان', kind: 'cup', aliases: 'espresso اسپرسو قهوه coffee', p:0.1, c:0.8, f:0.1 },
    { id: 'mocha', name: 'موکا', kcal: 180, unit: 'لیوان', kind: 'cup', aliases: 'mocha موکا قهوه شکلات', p:6, c:28, f:5 },
    { id: 'frappe', name: 'فراپه', kcal: 210, unit: 'لیوان', kind: 'cup', aliases: 'frappe فراپه قهوه سرد', p:5, c:34, f:6.5 },
    { id: 'hotChoc', name: 'هات‌چاکلت', kcal: 200, unit: 'لیوان', kind: 'cup', aliases: 'hot chocolate هات چاکلت شکلات داغ نوشیدنی', p:6, c:30, f:6 },
    { id: 'chamomileTea', name: 'دمنوش بابونه', kcal: 5, unit: 'فنجان', kind: 'cup', aliases: 'chamomile دمنوش بابونه چای گیاهی آرامبخش', p:0, c:1, f:0 },
    { id: 'mintTea', name: 'دمنوش نعناع', kcal: 5, unit: 'فنجان', kind: 'cup', aliases: 'mint tea دمنوش نعناع چای گیاهی', p:0, c:1, f:0 },
    { id: 'water', name: 'آب', kcal: 0, unit: 'لیوان', kind: 'cup', aliases: 'water آب نوشیدنی', p:0, c:0, f:0 },
    { id: 'sparklingWater', name: 'آب گازدار', kcal: 0, unit: 'لیوان', kind: 'cup', aliases: 'sparkling water آب گازدار سودا', p:0, c:0, f:0 },
    { id: 'mojito', name: 'موهیتو', kcal: 130, unit: 'لیوان', kind: 'cup', aliases: 'mojito موهیتو لیمو نعناع نوشیدنی', p:0, c:32, f:0 },
    { id: 'energyDrink', name: 'نوشابه انرژی‌زا', kcal: 115, unit: 'قوطی', kind: 'cup', aliases: 'energy drink انرژی زا نوشابه', p:0, c:29, f:0 },
    { id: 'baklava', name: 'باقلوا', kcal: 170, unit: 'عدد', kind: 'piece', aliases: 'baklava باقلوا شیرینی پسته‌ای', p:3, c:23, f:7.5 },
    { id: 'gaz', name: 'گز', kcal: 50, unit: 'عدد', kind: 'piece', aliases: 'gaz گز اصفهانی شیرینی گزانگبین', p:1, c:9, f:1.5 },
    { id: 'sohan', name: 'سوهان', kcal: 65, unit: 'عدد', kind: 'piece', aliases: 'sohan سوهان شیرینی کنجدی قم', p:1, c:8, f:3.5 },
    { id: 'zolbia', name: 'زولبیا', kcal: 95, unit: 'عدد', kind: 'piece', aliases: 'zolbia زولبیا شیرینی زعفرانی', p:1, c:16, f:3 },
    { id: 'bamieh', name: 'بامیه', kcal: 75, unit: 'عدد', kind: 'piece', aliases: 'bamieh بامیه شیرینی شهدی', p:1, c:12, f:2.5 },
    { id: 'halva', name: 'حلوا', kcal: 85, unit: 'یک قاشق غذاخوری', kind: 'piece', aliases: 'halva حلوا آرد شیرینی سنتی', p:1.5, c:12, f:3.5 },
    { id: 'ranginak', name: 'رنگینک', kcal: 130, unit: 'عدد', kind: 'piece', aliases: 'ranginak رنگینک خرما گردو دسر جنوبی', p:2, c:18, f:5.5 },
    { id: 'bastaniSonnati', name: 'بستنی سنتی', kcal: 180, unit: 'یک اسکوپ', kind: 'piece', aliases: 'بستنی سنتی زعفرانی ice cream دسر', p:4, c:24, f:7.5 },
    { id: 'carrotCake', name: 'کیک هویج', kcal: 290, unit: 'یک برش', kind: 'piece', aliases: 'carrot cake کیک هویج گردو', p:4, c:36, f:14 },
    { id: 'cheesecake', name: 'چیزکیک', kcal: 330, unit: 'یک برش', kind: 'piece', aliases: 'cheesecake چیزکیک پنیر دسر', p:7, c:34, f:18 },
    { id: 'pudding', name: 'پودینگ شکلاتی', kcal: 190, unit: 'کاسه', kind: 'bowl', aliases: 'pudding پودینگ شکلات دسر', p:4, c:30, f:6 },
    { id: 'brownie', name: 'براونی', kcal: 250, unit: 'عدد', kind: 'piece', aliases: 'brownie براونی شکلات کیک', p:3.5, c:32, f:12 },
    { id: 'donut', name: 'دونات', kcal: 270, unit: 'عدد', kind: 'piece', aliases: 'donut دونات پیراشکی شیرین', p:4, c:32, f:14 },
    { id: 'cupcake', name: 'کاپ‌کیک', kcal: 310, unit: 'عدد', kind: 'piece', aliases: 'cupcake کاپ کیک مافین شیرینی', p:4, c:42, f:14 },
    { id: 'marshmallow', name: 'مارشمالو', kcal: 25, unit: 'عدد', kind: 'piece', aliases: 'marshmallow مارشمالو پاستیل پفکی', p:0.2, c:6, f:0 },
    { id: 'pastila', name: 'پاستیل', kcal: 18, unit: 'عدد', kind: 'piece', aliases: 'gummy candy پاستیل ژله‌ای آبنبات', p:0.3, c:4.5, f:0 },
    { id: 'biscuit', name: 'بیسکویت', kcal: 60, unit: 'عدد', kind: 'piece', aliases: 'biscuit بیسکویت کلوچه خشک', p:0.8, c:9, f:2.5 },
    { id: 'wafer', name: 'ویفر', kcal: 50, unit: 'عدد', kind: 'piece', aliases: 'wafer ویفر بیسکویت شکلاتی', p:0.7, c:6.5, f:2.3 },
    { id: 'soltani', name: 'کباب سلطانی', kcal: 680, unit: 'یک پرس', kind: 'piece', aliases: 'soltani سلطانی کباب برگ کوبیده', p:48, c:30, f:40 },
    { id: 'bakhtiari', name: 'کباب بختیاری', kcal: 640, unit: 'یک پرس', kind: 'piece', aliases: 'bakhtiari بختیاری کباب فیله جوجه', p:45, c:25, f:40 },
    { id: 'chanjeh', name: 'کباب چنجه', kcal: 520, unit: 'یک سیخ', kind: 'piece', aliases: 'chanjeh چنجه کباب گوشت گوسفندی', p:38, c:6, f:38 },
    { id: 'kababTabei', name: 'کباب تابه‌ای', kcal: 470, unit: 'یک بشقاب', kind: 'piece', aliases: 'کباب تابه ای تابه‌ای کوبیده خانگی', p:30, c:12, f:33 },
    { id: 'sirabi', name: 'سیرابی', kcal: 310, unit: 'کاسه', kind: 'bowl', aliases: 'سیرابی سیراب شیردان کله پاچه', p:20, c:18, f:17.5 },
    { id: 'kooftehTabrizi', name: 'کوفته تبریزی', kcal: 360, unit: 'یک کوفته', kind: 'piece', aliases: 'کوفته تبریزی koofteh گوشت برنج لپه', p:18, c:30, f:18 },
    { id: 'dolmeh', name: 'دلمه برگ مو', kcal: 130, unit: 'عدد', kind: 'piece', aliases: 'dolmeh دلمه برگ مو برگ مو', p:4, c:16, f:6 },
    { id: 'kalamPolo', name: 'کلم‌پلو', kcal: 350, unit: 'کاسه', kind: 'bowl', aliases: 'کلم پلو شیرازی کلم‌پلو برنج', p:8, c:52, f:12 },
    { id: 'shavidPolo', name: 'شویدپلو', kcal: 310, unit: 'کاسه', kind: 'bowl', aliases: 'شوید پلو شویدپلو باقلا برنج', p:6, c:50, f:9 },
    { id: 'sabziPolo', name: 'سبزی‌پلو', kcal: 340, unit: 'کاسه', kind: 'bowl', aliases: 'سبزی پلو سبزی‌پلو ماهی برنج', p:7, c:54, f:10 },
    { id: 'morassaPolo', name: 'مرصع‌پلو', kcal: 430, unit: 'کاسه', kind: 'bowl', aliases: 'مرصع پلو مرصع‌پلو مجلسی برنج شیرین', p:12, c:62, f:15 },
    { id: 'ghaboliPolo', name: 'قابلی‌پلو', kcal: 490, unit: 'یک بشقاب', kind: 'piece', aliases: 'قابلی پلو افغانی کابل پلو', p:20, c:62, f:18 },
    { id: 'havijPolo', name: 'هویج‌پلو', kcal: 350, unit: 'کاسه', kind: 'bowl', aliases: 'هویج پلو هویج‌پلو برنج', p:9, c:54, f:11 },
    { id: 'albalooPolo', name: 'آلبالوپلو', kcal: 330, unit: 'کاسه', kind: 'bowl', aliases: 'آلبالو پلو آلبالوپلو برنج', p:8, c:56, f:8.5 },
    { id: 'torshShirin', name: 'خورش ترش و شیرین', kcal: 290, unit: 'کاسه', kind: 'bowl', aliases: 'ترش و شیرین خورش آلوچه', p:12, c:30, f:13.5 },
    { id: 'morghTorsh', name: 'مرغ ترش', kcal: 310, unit: 'کاسه', kind: 'bowl', aliases: 'مرغ ترش شمالی خورش مرغ', p:24, c:14, f:17 },
    { id: 'davoodPasha', name: 'داود پاشا', kcal: 320, unit: 'کاسه', kind: 'bowl', aliases: 'داود پاشا گوشت قلقلی خورش', p:16, c:22, f:19 },
    { id: 'vavishka', name: 'واویشکا', kcal: 290, unit: 'کاسه', kind: 'bowl', aliases: 'واویشکا شمالی دل جگر مرغ', p:15, c:18, f:17 },
    { id: 'karafs', name: 'خورش کرفس', kcal: 230, unit: 'کاسه', kind: 'bowl', aliases: 'کرفس خورش کرفس گوشت', p:13, c:16, f:12 },
    { id: 'bamiehKhoresh', name: 'خورش بامیه', kcal: 250, unit: 'کاسه', kind: 'bowl', aliases: 'بامیه خورش بامیه گوجه', p:11, c:20, f:14 },
    { id: 'alooEspanaj', name: 'آلو اسفناج', kcal: 240, unit: 'کاسه', kind: 'bowl', aliases: 'آلو اسفناج خورش اسفناج آلو', p:10, c:24, f:11 },
    { id: 'mosamma', name: 'خورش مسما', kcal: 270, unit: 'کاسه', kind: 'bowl', aliases: 'مسما بادمجان گوجه خورش مسمی', p:13, c:26, f:13 },
    { id: 'kaleJoosh', name: 'کله‌جوش', kcal: 270, unit: 'کاسه', kind: 'bowl', aliases: 'کله جوش کشک گردو غذا سنتی', p:11, c:18, f:17 },
    { id: 'eshkeneh', name: 'اشکنه', kcal: 250, unit: 'کاسه', kind: 'bowl', aliases: 'اشکنه پیاز تخم مرغ غذا سنتی', p:9, c:26, f:12 },
    { id: 'jooSoup', name: 'سوپ جو', kcal: 180, unit: 'کاسه', kind: 'bowl', aliases: 'سوپ جو barley soup سوپ', p:6, c:26, f:5.5 },
    { id: 'gojeSoup', name: 'سوپ گوجه', kcal: 150, unit: 'کاسه', kind: 'bowl', aliases: 'سوپ گوجه tomato soup سوپ', p:3.5, c:20, f:6 },
    { id: 'sabziSoup', name: 'سوپ سبزی', kcal: 160, unit: 'کاسه', kind: 'bowl', aliases: 'سوپ سبزی سوپ رژیمی', p:5, c:24, f:5 },
    { id: 'creamSoup', name: 'سوپ سفید', kcal: 190, unit: 'کاسه', kind: 'bowl', aliases: 'سوپ سفید سوپ قارچ خامه‌ای سوپ', p:5, c:20, f:10 },
    { id: 'ashGoje', name: 'آش گوجه', kcal: 210, unit: 'کاسه', kind: 'bowl', aliases: 'آش گوجه ash گوجه فرنگی', p:6, c:32, f:6.5 },
    { id: 'ashSabzi', name: 'آش سبزی', kcal: 220, unit: 'کاسه', kind: 'bowl', aliases: 'آش سبزی ash سبزیجات', p:8, c:34, f:6 },
    { id: 'sholeGhalamkar', name: 'شله‌قلمکار', kcal: 260, unit: 'کاسه', kind: 'bowl', aliases: 'شله قلمکار آش نذری', p:12, c:36, f:7.5 },
    { id: 'ashDoogh', name: 'آش دوغ', kcal: 240, unit: 'کاسه', kind: 'bowl', aliases: 'آش دوغ اردبیل ash doogh', p:9, c:30, f:9 },
    { id: 'shiraziSalad', name: 'سالاد شیرازی', kcal: 75, unit: 'کاسه', kind: 'bowl', aliases: 'سالاد شیرازی گوجه خیار پیاز', p:1.5, c:9, f:3.5 },
    { id: 'macaroniSalad', name: 'سالاد ماکارونی', kcal: 310, unit: 'یک بشقاب', kind: 'piece', aliases: 'سالاد ماکارونی pasta salad', p:8, c:38, f:13 },
    { id: 'potatoSalad', name: 'سالاد سیب‌زمینی', kcal: 260, unit: 'یک بشقاب', kind: 'piece', aliases: 'سالاد سیب زمینی potato salad', p:6, c:32, f:12 },
    { id: 'tabbouleh', name: 'تبوله', kcal: 160, unit: 'کاسه', kind: 'bowl', aliases: 'تبوله سالاد لبنانی بلغور tabbouleh', p:3.5, c:24, f:5.5 },
    { id: 'anar', name: 'انار', kcal: 145, unit: 'عدد', kind: 'piece', aliases: 'انار pomegranate میوه', p:1.2, c:33, f:1 },
    { id: 'angur', name: 'انگور', kcal: 70, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'انگور grape میوه', p:0.7, c:16.5, f:0.2 },
    { id: 'kharboze', name: 'خربزه', kcal: 65, unit: 'یک برش', kind: 'piece', aliases: 'خربزه melon میوه', p:1, c:15, f:0.2 },
    { id: 'watermelon', name: 'هندوانه', kcal: 50, unit: 'یک برش', kind: 'piece', aliases: 'هندوانه watermelon میوه', p:0.8, c:11, f:0.3 },
    { id: 'talebi', name: 'طالبی', kcal: 55, unit: 'یک برش', kind: 'piece', aliases: 'طالبی cantaloupe melon میوه', p:1, c:12, f:0.3 },
    { id: 'gilas', name: 'گیلاس', kcal: 65, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'گیلاس cherry میوه', p:1, c:14.5, f:0.5 },
    { id: 'albaloo', name: 'آلبالو', kcal: 60, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'آلبالو sour cherry میوه', p:1, c:14, f:0.3 },
    { id: 'zardaloo', name: 'زردآلو', kcal: 50, unit: 'عدد', kind: 'piece', aliases: 'زردآلو apricot میوه', p:0.8, c:11, f:0.3 },
    { id: 'holo', name: 'هلو', kcal: 60, unit: 'عدد', kind: 'piece', aliases: 'هلو peach میوه', p:1, c:14, f:0.3 },
    { id: 'shalil', name: 'شلیل', kcal: 60, unit: 'عدد', kind: 'piece', aliases: 'شلیل nectarine میوه هلو', p:1, c:14, f:0.3 },
    { id: 'aloo', name: 'آلو', kcal: 45, unit: 'عدد', kind: 'piece', aliases: 'آلو plum میوه', p:0.7, c:10, f:0.2 },
    { id: 'anjir', name: 'انجیر', kcal: 55, unit: 'عدد', kind: 'piece', aliases: 'انجیر fig میوه', p:0.9, c:12.5, f:0.3 },
    { id: 'khormaloo', name: 'خرمالو', kcal: 75, unit: 'عدد', kind: 'piece', aliases: 'خرمالو persimmon میوه', p:0.6, c:18, f:0.2 },
    { id: 'kiwi', name: 'کیوی', kcal: 45, unit: 'عدد', kind: 'piece', aliases: 'کیوی kiwi میوه', p:0.8, c:10, f:0.4 },
    { id: 'pineapple', name: 'آناناس', kcal: 55, unit: 'یک برش', kind: 'piece', aliases: 'آناناس pineapple میوه', p:0.5, c:13, f:0.2 },
    { id: 'mango', name: 'انبه', kcal: 170, unit: 'عدد', kind: 'piece', aliases: 'انبه mango میوه', p:1.5, c:40, f:0.8 },
    { id: 'nargil', name: 'نارگیل', kcal: 350, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'نارگیل coconut میوه', p:3, c:15, f:31.5 },
    { id: 'grapefruit', name: 'گریپ‌فروت', kcal: 55, unit: 'نصف عدد', kind: 'piece', aliases: 'گریپ فروت grapefruit مرکبات', p:1, c:13, f:0.2 },
    { id: 'lemon', name: 'لیموترش', kcal: 15, unit: 'عدد', kind: 'piece', aliases: 'لیموترش lemon مرکبات', p:0.4, c:3, f:0.2 },
    { id: 'mandarin', name: 'نارنگی', kcal: 50, unit: 'عدد', kind: 'piece', aliases: 'نارنگی mandarin مرکبات', p:0.7, c:11.5, f:0.2 },
    { id: 'strawberry', name: 'توت‌فرنگی', kcal: 35, unit: '۱۰ عدد', kind: 'piece', aliases: 'توت فرنگی strawberry میوه', p:0.8, c:7.5, f:0.3 },
    { id: 'golabi', name: 'گلابی', kcal: 100, unit: 'عدد', kind: 'piece', aliases: 'گلابی pear میوه', p:0.6, c:23, f:0.2 },
    { id: 'gojeSabz', name: 'گوجه‌سبز', kcal: 35, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'گوجه سبز آلوچه greengage plum میوه', p:0.8, c:8, f:0.3 },
    { id: 'beh', name: 'به', kcal: 80, unit: 'عدد', kind: 'piece', aliases: 'به quince میوه', p:0.6, c:19, f:0.2 },
    { id: 'avocado', name: 'آووکادو', kcal: 160, unit: 'نصف عدد', kind: 'piece', aliases: 'آووکادو avocado میوه', p:2, c:10, f:12.5 },
    { id: 'tootSefid', name: 'توت سفید', kcal: 45, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'توت سفید white mulberry میوه توت', p:1, c:10, f:0.3 },
    { id: 'shahtut', name: 'شاه‌توت', kcal: 45, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'شاه توت شاتوت blackberry میوه توت', p:1.2, c:10, f:0.4 },
    { id: 'azgil', name: 'ازگیل', kcal: 95, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'ازگیل medlar میوه', p:1.5, c:22, f:0.5 },
    { id: 'tamashk', name: 'تمشک', kcal: 52, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'تمشک raspberry میوه', p:1.3, c:11, f:0.5 },
    { id: 'blueberry', name: 'بلوبری', kcal: 57, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'بلوبری blueberry میوه', p:0.7, c:13.5, f:0.2 },
    { id: 'limoShirin', name: 'لیموشیرین', kcal: 50, unit: 'عدد', kind: 'piece', aliases: 'لیمو شیرین sweet lemon میوه مرکبات', p:0.8, c:12, f:0.2 },
    { id: 'narenj', name: 'نارنج', kcal: 45, unit: 'عدد', kind: 'piece', aliases: 'نارنج bitter orange میوه مرکبات', p:0.7, c:10, f:0.2 },
    { id: 'lime', name: 'لیموی سبز', kcal: 20, unit: 'عدد', kind: 'piece', aliases: 'لیموی سبز لایم lime میوه مرکبات', p:0.5, c:4.5, f:0.2 },
    { id: 'cornel', name: 'زغال‌اخته', kcal: 40, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'زغال اخته cornelian cherry میوه', p:1, c:9, f:0.3 },
    { id: 'senjed', name: 'سنجد', kcal: 100, unit: '۱۰ عدد', kind: 'piece', aliases: 'سنجد oleaster میوه', p:2, c:22, f:1 },
    { id: 'onnab', name: 'عناب', kcal: 45, unit: '۱۰ عدد', kind: 'piece', aliases: 'عناب jujube میوه', p:1, c:10, f:0.2 },
    { id: 'cranberry', name: 'کرنبری', kcal: 46, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'کرنبری cranberry میوه', p:0.4, c:11, f:0.2 },
    { id: 'bilberry', name: 'قره‌قاط', kcal: 57, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'قره قاط bilberry میوه', p:0.7, c:13.5, f:0.2 },
    { id: 'elderberry', name: 'آقطی', kcal: 73, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'آقطی elderberry میوه', p:1, c:17, f:0.5 },
    { id: 'tamarind', name: 'تمر هندی', kcal: 239, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'تمر هندی tamarind میوه', p:2.8, c:54, f:0.6 },
    { id: 'berberis', name: 'زرشک', kcal: 320, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'زرشک barberry میوه', p:4, c:72, f:2 },
    { id: 'gheysi', name: 'قیسی', kcal: 120, unit: '۵ عدد', kind: 'piece', aliases: 'قیسی برگه زردآلو میوه خشک', p:1.5, c:28, f:0.5 },
    { id: 'alooBokhara', name: 'آلو بخارا', kcal: 100, unit: '۵ عدد', kind: 'piece', aliases: 'آلو بخارا prune میوه خشک', p:1, c:23, f:0.3 },
    { id: 'moiz', name: 'مویز', kcal: 90, unit: '۳۰ گرم', kind: 'piece', aliases: 'مویز کشمش سیاه میوه خشک', p:1, c:21, f:0.2 },
    { id: 'balang', name: 'بالنگ', kcal: 30, unit: 'یک برش', kind: 'piece', aliases: 'بالنگ citron میوه مرکبات', p:0.5, c:7, f:0.2 },
    { id: 'cucumber', name: 'خیار', kcal: 15, unit: 'عدد', kind: 'piece', aliases: 'خیار cucumber میوه', p:0.7, c:3, f:0.2 },
    { id: 'tomatoe', name: 'گوجه‌فرنگی', kcal: 22, unit: 'عدد', kind: 'piece', aliases: 'گوجه فرنگی گوجه tomato میوه', p:0.9, c:4.5, f:0.2 },
    { id: 'gooseberry', name: 'انگور فرنگی', kcal: 44, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'انگور فرنگی gooseberry میوه', p:0.9, c:9, f:0.5 },
    { id: 'dates', name: 'خرما', kcal: 25, unit: 'عدد', kind: 'piece', aliases: 'خرما date میوه خشک', p:0.2, c:6, f:0 },
    { id: 'gerdoo', name: 'گردو', kcal: 30, unit: 'عدد', kind: 'piece', aliases: 'گردو walnut مغز خشکبار', p:0.5, c:0.7, f:2.7 },
    { id: 'badam', name: 'بادام', kcal: 8, unit: 'عدد', kind: 'piece', aliases: 'بادام almond مغز خشکبار', p:0.3, c:0.3, f:0.7 },
    { id: 'pesteh', name: 'پسته', kcal: 35, unit: '۱۰ عدد', kind: 'piece', aliases: 'پسته pistachio مغز خشکبار', p:1, c:0.9, f:2.9 },
    { id: 'fondogh', name: 'فندق', kcal: 7, unit: 'عدد', kind: 'piece', aliases: 'فندق hazelnut مغز خشکبار', p:0.2, c:0.2, f:0.6 },
    { id: 'cashew', name: 'بادام هندی', kcal: 10, unit: 'عدد', kind: 'piece', aliases: 'بادام هندی cashew مغز خشکبار', p:0.3, c:0.5, f:0.8 },
    { id: 'keshmesh', name: 'کشمش', kcal: 45, unit: 'یک قاشق غذاخوری', kind: 'piece', aliases: 'کشمش raisin انگور خشک', p:0.5, c:11, f:0.1 },
    { id: 'tootKhoshk', name: 'توت خشک', kcal: 40, unit: 'یک قاشق غذاخوری', kind: 'piece', aliases: 'توت خشک mulberry خشکبار', p:1, c:9, f:0.2 },
    { id: 'anjirKhoshk', name: 'انجیر خشک', kcal: 30, unit: 'عدد', kind: 'piece', aliases: 'انجیر خشک dried fig خشکبار', p:0.4, c:7.5, f:0.1 },
    { id: 'puffak', name: 'پفک', kcal: 165, unit: 'یک مشت', kind: 'piece', aliases: 'پفک cheese puff تنقلات', p:2, c:16, f:10 },
    { id: 'popcorn', name: 'پاپ‌کورن', kcal: 95, unit: 'یک لیوان', kind: 'piece', aliases: 'پاپ کورن ذرت بو داده popcorn تنقلات', p:2, c:15, f:3 },
    { id: 'tokhmeh', name: 'تخمه آفتابگردان', kcal: 175, unit: 'یک مشت', kind: 'piece', aliases: 'تخمه sunflower seed تنقلات', p:6.5, c:4.5, f:14 },
    { id: 'ajil', name: 'آجیل', kcal: 185, unit: 'یک مشت', kind: 'piece', aliases: 'آجیل nuts mix خشکبار مغز', p:5.5, c:6.5, f:15 },
    { id: 'cheeseburger', name: 'چیزبرگر', kcal: 560, unit: 'عدد', kind: 'piece', aliases: 'cheeseburger چیزبرگر همبرگر پنیر برگر', p:27, c:41, f:32 },
    { id: 'nugget', name: 'ناگت مرغ', kcal: 55, unit: 'عدد', kind: 'piece', aliases: 'nugget ناگت مرغ سوخاری', p:3, c:4, f:3 },
    { id: 'friedFish', name: 'ماهی سوخاری', kcal: 230, unit: 'یک تکه', kind: 'piece', aliases: 'fried fish ماهی سوخاری ماهی سرخ', p:16, c:8, f:14 },
    { id: 'sosBandari', name: 'سوسیس بندری', kcal: 430, unit: 'یک بشقاب', kind: 'piece', aliases: 'سوسیس بندری sausage بندری', p:16, c:18, f:32 },
    { id: 'penne', name: 'پاستا پنه', kcal: 310, unit: 'کاسه', kind: 'bowl', aliases: 'penne پنه پاستا pasta', p:11, c:48, f:8.5 },
  ];
  const FOOD_POPULAR = ['pizza', 'lasagna', 'rice', 'ghormeh', 'burger', 'sushi', 'egg', 'sangak'];
  const FOOD_FRUITS = ['apple', 'banana', 'orange', 'watermelon', 'kharboze', 'talebi', 'anar', 'angur', 'gilas', 'holo', 'strawberry', 'kiwi', 'mango', 'mandarin', 'golabi', 'avocado', 'pineapple', 'albaloo', 'zardaloo', 'shalil', 'aloo', 'anjir', 'khormaloo', 'grapefruit', 'lemon', 'lime', 'limoShirin', 'narenj', 'gojeSabz', 'beh', 'tootSefid', 'shahtut', 'azgil', 'tamashk', 'blueberry', 'bilberry', 'elderberry', 'cranberry', 'cornel', 'senjed', 'onnab', 'balang', 'tamarind', 'berberis', 'gheysi', 'alooBokhara', 'moiz', 'dates', 'cucumber', 'tomatoe', 'gooseberry', 'nargil'];
  const FRUIT_COLORS = { apple: ['#ef4444', '#991b1b'], banana: ['#fde047', '#ca8a04'], orange: ['#fb923c', '#ea580c'], watermelon: ['#ef4444', '#166534'], kharboze: ['#fbbf24', '#b45309'], talebi: ['#fde68a', '#d97706'], anar: ['#e11d48', '#881337'], angur: ['#a78bfa', '#6d28d9'], gilas: ['#dc2626', '#7f1d1d'], holo: ['#fdba74', '#ea580c'], strawberry: ['#f43f5e', '#be123c'], kiwi: ['#84cc16', '#3f6212'], mango: ['#fbbf24', '#f97316'], mandarin: ['#fb923c', '#c2410c'], golabi: ['#bef264', '#65a30d'], avocado: ['#4ade80', '#166534'], pineapple: ['#facc15', '#a16207'], albaloo: ['#e11d48', '#9f1239'], zardaloo: ['#fdba74', '#c2410c'], shalil: ['#fda4af', '#be185d'], aloo: ['#a78bfa', '#5b21b6'], anjir: ['#86efac', '#15803d'], khormaloo: ['#fb923c', '#9a3412'], grapefruit: ['#fda4af', '#e11d48'], lemon: ['#fde047', '#eab308'], lime: ['#a3e635', '#65a30d'], limoShirin: ['#fde68a', '#ca8a04'], narenj: ['#fdba74', '#ea580c'], gojeSabz: ['#86efac', '#16a34a'], beh: ['#fde68a', '#a16207'], tootSefid: ['#fef3c7', '#d97706'], shahtut: ['#7e22ce', '#581c87'], azgil: ['#d6a35c', '#92400e'], tamashk: ['#e11d48', '#881337'], blueberry: ['#6366f1', '#3730a3'], bilberry: ['#818cf8', '#4338ca'], elderberry: ['#8b5cf6', '#5b21b6'], cranberry: ['#ef4444', '#991b1b'], cornel: ['#dc2626', '#7f1d1d'], gooseberry: ['#a3e635', '#65a30d'], nargil: ['#e7c98a', '#a16207'], senjed: ['#fcd34d', '#b45309'], onnab: ['#f87171', '#b91c1c'], balang: ['#fde047', '#ca8a04'], tamarind: ['#b45309', '#78350f'], berberis: ['#ef4444', '#991b1b'], gheysi: ['#fdba74', '#ea580c'], alooBokhara: ['#7c2d12', '#451a03'], moiz: ['#4f46e5', '#1e1b4b'], dates: ['#92400e', '#451a03'], cucumber: ['#4ade80', '#15803d'], tomatoe: ['#ef4444', '#b91c1c'] };
  function fruitShape(id) {
    const c = FRUIT_COLORS[id] || ['#fbbf24', '#d97706'];
    const F = c[0], S = c[1];
    const leaf = '<path d="M25 12 q-8 -6 -13 -1 q7 6 13 1Z" fill="#22c55e" stroke="#15803d" stroke-width="1.2"/>';
    const stem = '<path d="M24 13 q2 -6 8 -7 l1 6 q-5 3 -9 1Z" fill="#92400e"/>';
    const shine = '<ellipse cx="18" cy="22" rx="4.4" ry="2.6" fill="#fff" opacity=".4" transform="rotate(-24 18 22)"/>';
    const ball = (r, cy) => '<circle cx="24" cy="' + (cy || 28) + '" r="' + r + '" fill="' + F + '" stroke="' + S + '" stroke-width="2"/>';
    const groove = '<path d="M24 15 q5 13 0 26" stroke="' + S + '" stroke-width="1.6" fill="none" opacity=".55"/>';
    const cluster = (pts, r) => '<g fill="' + F + '" stroke="' + S + '" stroke-width="1.2">' + pts.map(p => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + r + '"/>').join('') + '</g>';
    const drupe = () => { let pts = [[24, 28]]; for (let k = 0; k < 7; k++) { const a = k * Math.PI * 2 / 7; pts.push([Math.round(24 + 9 * Math.cos(a)), Math.round(28 + 9 * Math.sin(a))]); } return cluster(pts, 5.2); };
    switch (id) {
      case 'golabi': case 'beh': return stem + leaf + '<path d="M24 13 q10 2 10 12 q0 4 -3 7 q3 4 0 8 q-3 4 -7 4 q-4 0 -7 -4 q-3 -4 0 -8 q-3 -3 -3 -7 q0 -10 10 -12Z" fill="' + F + '" stroke="' + S + '" stroke-width="2"/>' + shine;
      case 'avocado': return '<path d="M24 8 q11 1 11 12 q0 5 -3 8 q3 4 0 9 q-3 5 -8 5 q-5 0 -8 -5 q-3 -5 0 -9 q-3 -3 -3 -8 q0 -11 11 -12Z" fill="' + F + '" stroke="' + S + '" stroke-width="2"/><circle cx="24" cy="31" r="5" fill="#fef3c7" stroke="#b45309"/>';
      case 'holo': case 'shalil': case 'aloo': case 'zardaloo': return ball(15) + groove + shine;
      case 'gilas': case 'albaloo': return '<path d="M18 15 q8 -9 16 -6 M30 13 q4 -6 9 -7" stroke="#15803d" stroke-width="1.8" fill="none"/><circle cx="17" cy="31" r="10" fill="' + F + '" stroke="' + S + '" stroke-width="2"/><circle cx="32" cy="28" r="10" fill="' + F + '" stroke="' + S + '" stroke-width="2"/>' + shine;
      case 'anar': return ball(15) + '<path d="M19 15 l2 -5 3 4 3 -4 2 5 q-5 2 -10 0Z" fill="' + F + '" stroke="' + S + '" stroke-width="1.6"/>';
      case 'khormaloo': return ball(15) + '<path d="M13 16 q11 -6 22 0 q-11 4 -22 0Z" fill="#65a30d" stroke="#3f6212"/>';
      case 'mandarin': case 'narenj': case 'limoShirin': return '<ellipse cx="24" cy="29" rx="16" ry="13" fill="' + F + '" stroke="' + S + '" stroke-width="2"/>' + stem + leaf + shine;
      case 'lemon': case 'lime': case 'balang': return '<path d="M9 28 q2 -11 15 -11 q13 0 15 11 q-2 11 -15 11 q-13 0 -15 -11Z" fill="' + F + '" stroke="' + S + '" stroke-width="2"/><circle cx="9" cy="28" r="2.4" fill="' + S + '"/><circle cx="39" cy="28" r="2.4" fill="' + S + '"/>' + shine;
      case 'talebi': case 'kharboze': return ball(16, 27) + '<path d="M14 20 q10 5 20 0 M12 28 h24 M14 36 q10 -5 20 0 M24 12 v31" stroke="' + S + '" stroke-width="1" fill="none" opacity=".5"/>' + shine;
      case 'mango': return '<path d="M14 12 q16 -4 22 10 q5 12 -6 20 q-10 7 -18 0 q-8 -7 -5 -16 q2 -8 7 -14Z" fill="' + F + '" stroke="' + S + '" stroke-width="2"/>' + shine;
      case 'anjir': return '<path d="M24 10 q12 8 12 19 q0 12 -12 15 q-12 -3 -12 -15 q0 -11 12 -19Z" fill="' + F + '" stroke="' + S + '" stroke-width="2"/><path d="M24 10 q1 -4 5 -5" stroke="#15803d" stroke-width="2" fill="none"/>' + shine;
      case 'azgil': return ball(13, 30) + '<ellipse cx="24" cy="18" rx="6" ry="3.4" fill="' + S + '"/>';
      case 'blueberry': case 'bilberry': case 'cranberry': return ball(14) + '<path d="M24 10 l2 4.4 4.8.7 -3.5 3.4.8 4.8 -4.3-2.3 -4.3 2.3.8-4.8 -3.5-3.4 4.8-.7Z" fill="#60a5fa" stroke="' + S + '"/>' + shine;
      case 'tamashk': return drupe();
      case 'tootSefid': case 'shahtut': return '<path d="M24 8 q1 5 0 8" stroke="#15803d" stroke-width="2"/>' + cluster([[24, 19], [18, 23], [30, 23], [17, 30], [24, 30], [31, 30], [19, 37], [29, 37], [24, 42]], 5);
      case 'elderberry': return cluster([[20, 21], [28, 21], [24, 27], [17, 29], [31, 29], [24, 35]], 4.2) + '<path d="M24 17 q0 -6 5 -8" stroke="#92400e" stroke-width="1.8" fill="none"/>';
      case 'berberis': return cluster([[18, 23], [26, 21], [22, 29], [30, 28], [19, 33], [27, 34], [23, 39]], 3.4) + '<path d="M24 17 q-2 -6 -7 -8" stroke="#15803d" stroke-width="1.6" fill="none"/>';
      case 'senjed': return '<ellipse cx="19" cy="29" rx="6" ry="11" fill="' + F + '" stroke="' + S + '" stroke-width="1.8" transform="rotate(-14 19 29)"/><ellipse cx="30" cy="29" rx="6" ry="11" fill="' + F + '" stroke="' + S + '" stroke-width="1.8" transform="rotate(14 30 29)"/>';
      case 'onnab': return '<ellipse cx="24" cy="28" rx="9" ry="14" fill="' + F + '" stroke="' + S + '" stroke-width="2"/><path d="M20 20 q8 16 0 30 M28 20 q-8 16 0 30" stroke="' + S + '" stroke-width="1.2" fill="none" opacity=".6"/>';
      case 'cornel': return '<ellipse cx="24" cy="29" rx="10" ry="13" fill="' + F + '" stroke="' + S + '" stroke-width="2"/>';
      case 'cucumber': return '<g transform="rotate(-24 24 24)"><rect x="10" y="18" width="28" height="12" rx="6" fill="' + F + '" stroke="' + S + '" stroke-width="2"/><path d="M17 19 v10 M24 18.5 v11 M31 19 v10" stroke="' + S + '" stroke-width="1.2" opacity=".6"/></g>';
      case 'tomatoe': return ball(15) + '<path d="M24 13 l-2 5 h-6 l5 4 -2 6 5-3 5 3 -2-6 5-4 h-6Z" fill="#22c55e" stroke="#15803d" stroke-width="1.2"/>';
      case 'gooseberry': return ball(13) + '<path d="M15 20 q9 5 18 0 M13 28 h22 M15 36 q9 -5 18 0" stroke="' + S + '" stroke-width="1.2" fill="none" opacity=".6"/>';
      case 'dates': return cluster([[20, 20], [28, 20], [24, 27], [19, 33], [29, 33], [24, 39]], 5);
      case 'gheysi': return '<ellipse cx="24" cy="27" rx="14" ry="11" fill="' + F + '" stroke="' + S + '" stroke-width="2"/><path d="M24 18 v18 M14 23 q10 5 20 0 M14 31 q10 -5 20 0" stroke="' + S + '" stroke-width="1.4" fill="none" opacity=".7"/>';
      case 'alooBokhara': case 'moiz': return '<ellipse cx="24" cy="28" rx="12" ry="14" fill="' + F + '" stroke="' + S + '" stroke-width="2"/><path d="M18 20 q6 4 12 0 M17 28 q7 5 14 0 M19 36 q5 3 10 0" stroke="rgba(255,255,255,.35)" stroke-width="1.4" fill="none"/>';
      default: return stem + leaf + ball(15) + shine;
    }
  }
  function fruitMini(id) {
    const c = FRUIT_COLORS[id] || ['#fbbf24', '#d97706'];
    const sh = '<ellipse cx="18" cy="20" rx="4.4" ry="2.6" fill="#fff" opacity=".4" transform="rotate(-24 18 20)"/>';
    if (id === 'watermelon') return '<svg viewBox="0 0 48 48"><path d="M6 15 a20 17 0 0 0 36 0Z" fill="#166534"/><path d="M10 15 a16 13.5 0 0 0 28 0Z" fill="#f8fafc"/><path d="M13.5 15 a12.5 10 0 0 0 21 0Z" fill="#ef4444"/><circle cx="20" cy="19" r="1.3" fill="#1f2937"/><circle cx="28" cy="21" r="1.3" fill="#1f2937"/><circle cx="24" cy="16.5" r="1.3" fill="#1f2937"/><circle cx="31" cy="17.5" r="1.2" fill="#1f2937"/><circle cx="17" cy="17" r="1.2" fill="#1f2937"/></svg>';
    if (id === 'banana') return '<svg viewBox="0 0 48 48"><path d="M11 7 q3 27 25 31 q5 1 8 -2 q-2 6 -9 6 q-23 0 -28 -27 q-1 -7 4 -8Z" fill="#fde047" stroke="#ca8a04" stroke-width="1.8"/><path d="M13 12 q6 19 21 23" stroke="#ca8a04" fill="none" stroke-width="1.4"/><path d="M11 7 q1 -4 5 -5" stroke="#65a30d" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>';
    if (id === 'angur') return '<svg viewBox="0 0 48 48"><path d="M24 6 q2 -4 6 -5" stroke="#92400e" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M25 5 q-7 -4 -11 0 q6 4 11 0Z" fill="#22c55e" stroke="#15803d"/><g fill="#8b5cf6" stroke="#5b21b6" stroke-width="1.2"><circle cx="17" cy="15" r="5.2"/><circle cx="25" cy="13" r="5.2"/><circle cx="32" cy="16" r="5.2"/><circle cx="15" cy="23" r="5.2"/><circle cx="23" cy="22" r="5.6"/><circle cx="31" cy="24" r="5.2"/><circle cx="19" cy="31" r="5.2"/><circle cx="27" cy="31" r="5.2"/><circle cx="23" cy="38" r="5"/></g><circle cx="21" cy="20" r="1.6" fill="#ddd6fe"/></svg>';
    if (id === 'strawberry') return '<svg viewBox="0 0 48 48"><path d="M24 43 q-13 -9 -12 -19 q1 -8 9 -8 q3 0 3 3 q0 -3 3 -3 q8 0 9 8 q1 10 -12 19Z" fill="#f43f5e" stroke="#be123c" stroke-width="1.6"/><path d="M14 15 l4 -5 l3 4 l3 -6 l3 6 l3 -4 l4 5 q-10 4 -20 0Z" fill="#22c55e" stroke="#15803d"/><g fill="#fecdd3"><circle cx="19" cy="24" r="1.2"/><circle cx="24" cy="28" r="1.2"/><circle cx="29" cy="24" r="1.2"/><circle cx="21" cy="34" r="1.2"/><circle cx="27" cy="35" r="1.2"/><circle cx="24" cy="21" r="1.2"/></g></svg>';
    if (id === 'pineapple') return '<svg viewBox="0 0 48 48"><path d="M24 3 l-3 9 h6Z M17 6 l-1 9 h6Z M31 6 l1 9 h-6Z" fill="#22c55e" stroke="#15803d"/><ellipse cx="24" cy="29" rx="13" ry="15" fill="#facc15" stroke="#a16207" stroke-width="1.8"/><path d="M14 22 q10 6 20 0 M13 29 h22 M14 36 q10 -6 20 0 M19 16 q-3 13 0 26 M24 14 v30 M29 16 q3 13 0 26" stroke="#a16207" stroke-width="1.2" fill="none" opacity=".7"/></svg>';
    if (id === 'kiwi') return '<svg viewBox="0 0 48 48"><circle cx="24" cy="25" r="17" fill="#92400e" stroke="#451a03" stroke-width="2"/><circle cx="24" cy="25" r="12.5" fill="#84cc16"/><ellipse cx="24" cy="25" rx="4.4" ry="5.6" fill="#fef9c3"/><g fill="#1f2937"><circle cx="24" cy="16" r="1.1"/><circle cx="29" cy="18.5" r="1.1"/><circle cx="31" cy="24" r="1.1"/><circle cx="29" cy="29.5" r="1.1"/><circle cx="24" cy="32" r="1.1"/><circle cx="19" cy="29.5" r="1.1"/><circle cx="17" cy="24" r="1.1"/><circle cx="19" cy="18.5" r="1.1"/></g></svg>';
    if (id === 'nargil') return '<svg viewBox="0 0 48 48"><circle cx="24" cy="26" r="16" fill="#e7c98a" stroke="#a16207" stroke-width="2"/><g fill="#78350f"><circle cx="19" cy="21" r="2.2"/><circle cx="29" cy="21" r="2.2"/><ellipse cx="24" cy="27" rx="3" ry="2.2"/></g>' + sh + '</svg>';
    return '<svg viewBox="0 0 48 48"><ellipse cx="24" cy="43" rx="13" ry="2.6" fill="rgba(0,0,0,.22)"/>' + fruitShape(id) + '</svg>';
  }
  function fruitHeroArt(id) {
    return '<svg viewBox="0 0 130 122"><ellipse cx="65" cy="108" rx="42" ry="6" fill="rgba(0,0,0,.25)"/><g transform="translate(29,25) scale(1.5)">' + fruitShape(id) + '</g></svg>';
  }
  const WO_TYPES = [
    { name: 'پیاده‌روی', rate: 4 }, { name: 'دویدن', rate: 11 }, { name: 'بدنساری', rate: 6 },
    { name: 'شنا', rate: 9 }, { name: 'دوچرخه‌سواری', rate: 7 }, { name: 'یوگا', rate: 3 },
    { name: 'طناب زدن', rate: 11 }, { name: 'فوتبال', rate: 9 }, { name: 'کوهنوردی', rate: 7 },
    { name: 'والیبال', rate: 8 }, { name: 'بسکتبال', rate: 9 }, { name: 'تنیس', rate: 8 }, { name: 'بوکس', rate: 10 },
    { name: 'بدمینتون', rate: 7 }, { name: 'تنیس روی میز', rate: 5 }, { name: 'کاراته', rate: 10 }, { name: 'تکواندو', rate: 10 },
    { name: 'جودو', rate: 10 }, { name: 'کشتی', rate: 11 }, { name: 'وزنه‌برداری', rate: 6 }, { name: 'پیلاتس', rate: 4 },
    { name: 'کراس‌فیت', rate: 12 }, { name: 'تمرین تناوبی', rate: 12 }, { name: 'رقص', rate: 7 },
    { name: 'سنگنوردی', rate: 9 }, { name: 'قایقرانی', rate: 9 }, { name: 'اسکیت', rate: 8 },
  ];
  let foodQuery = '', selFood = null, selQty = 1, selMeal = 'lunch';
  let selWoType = 'پیاده‌روی', woSelMins = 20;
  let fpAnim = null;
  function foodById(id) { return FOODS.find(f => f.id === id); }
  function animateNum(el, to) {
    if (!el) return;
    if (fpAnim) clearInterval(fpAnim);
    const t0 = Date.now();
    fpAnim = setInterval(() => {
      const p = Math.min(1, (Date.now() - t0) / 300);
      el.textContent = Store.fn(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p >= 1) clearInterval(fpAnim);
    }, 30);
  }
  function unitSvg(kind, i) {
    const st = 'style="--i:' + i + '"';
    if (kind === 'slice') return '<svg class="food-unit" ' + st + ' viewBox="0 0 40 44"><ellipse cx="20" cy="40" rx="12" ry="3" fill="rgba(0,0,0,.25)"/><path d="M7 10 L33 10 L20 38 Z" fill="#f6c453" stroke="#b45309" stroke-width="2" stroke-linejoin="round"/><path d="M7 10 Q20 4 33 10 L30 14 Q20 9 10 14 Z" fill="#b45309"/><circle cx="17" cy="18" r="2.6" fill="#dc2626" stroke="#991b1b"/><circle cx="23" cy="24" r="2.2" fill="#dc2626" stroke="#991b1b"/><circle cx="19" cy="29" r="2" fill="#16a34a"/></svg>';
    if (kind === 'spoon') return '<svg class="food-unit" ' + st + ' viewBox="0 0 24 44"><ellipse cx="12" cy="41" rx="7" ry="2.4" fill="rgba(0,0,0,.22)"/><ellipse cx="12" cy="10" rx="7" ry="8" fill="#e5e7eb" stroke="#9ca3af" stroke-width="1.6"/><ellipse cx="12" cy="10" rx="4.4" ry="5.2" fill="#f59e0b"/><ellipse cx="10" cy="7" rx="1.8" ry="2.6" fill="#fff" opacity=".55"/><rect x="10.6" y="16" width="2.8" height="24" rx="1.4" fill="#9ca3af"/></svg>';
    if (kind === 'ladle') return '<svg class="food-unit" ' + st + ' viewBox="0 0 44 40"><ellipse cx="22" cy="36" rx="13" ry="2.6" fill="rgba(0,0,0,.22)"/><path d="M12 34 L29 13" stroke="#9ca3af" stroke-width="4" stroke-linecap="round"/><ellipse cx="32" cy="11" rx="9.5" ry="7.5" fill="#d1d5db" stroke="#6b7280" stroke-width="1.8" transform="rotate(-32 32 11)"/><ellipse cx="32" cy="11" rx="6" ry="4.2" fill="#4d7c0f" transform="rotate(-32 32 11)"/></svg>';
    if (kind === 'cup') return '<svg class="food-unit" ' + st + ' viewBox="0 0 32 44"><ellipse cx="16" cy="41" rx="10" ry="2.6" fill="rgba(0,0,0,.22)"/><path d="M7 8 h18 l-2 29 a3 3 0 0 1-3 3 h-8 a3 3 0 0 1-3-3 Z" fill="#7dd3fc" stroke="#0284c7" stroke-width="1.8" stroke-linejoin="round"/><path d="M8.6 16 h14.8" stroke="#e0f2fe" stroke-width="3"/><circle cx="13" cy="24" r="1.6" fill="#e0f2fe"/><circle cx="19" cy="29" r="1.3" fill="#e0f2fe"/></svg>';
    return '<svg class="food-unit" ' + st + ' viewBox="0 0 40 40"><ellipse cx="20" cy="36" rx="12" ry="2.8" fill="rgba(0,0,0,.22)"/><circle cx="20" cy="19" r="14" fill="#fbbf24" stroke="#d97706" stroke-width="2"/><circle cx="15" cy="14" r="4.4" fill="#fff" opacity=".45"/></svg>';
  }
  function miniRow(kind, n) {
    let h = '';
    const show = Math.min(n, 10);
    for (let i = 0; i < show; i++) h += unitSvg(kind, i);
    if (n > 10) h += '<span class="food-more">+' + Store.faDigits(String(n - 10)) + '</span>';
    return h;
  }
  function wedgePath(cx, cy, r, a1, a2) {
    const x1 = (cx + r * Math.cos(a1)).toFixed(1), y1 = (cy + r * Math.sin(a1)).toFixed(1);
    const x2 = (cx + r * Math.cos(a2)).toFixed(1), y2 = (cy + r * Math.sin(a2)).toFixed(1);
    return 'M' + cx + ' ' + cy + ' L' + x1 + ' ' + y1 + ' A' + r + ' ' + r + ' 0 0 1 ' + x2 + ' ' + y2 + ' Z';
  }
  function pizzaSvg(taken) {
    const cx = 65, cy = 60, r = 44;
    let w = '';
    for (let i = 0; i < 8; i++) {
      const a1 = (-90 + i * 45) * Math.PI / 180, a2 = a1 + Math.PI / 4;
      const d = wedgePath(cx, cy, r, a1, a2);
      const mid = a1 + Math.PI / 8;
      if (i < taken) {
        w += '<path class="pk-wedge taken" d="' + d + '" fill="rgba(255,255,255,.04)" stroke="#d97706" stroke-width="1.6" stroke-dasharray="4 3" opacity=".6"/>';
      } else {
        const px1 = (cx + r * .55 * Math.cos(mid - .18)).toFixed(1), py1 = (cy + r * .55 * Math.sin(mid - .18)).toFixed(1);
        const px2 = (cx + r * .64 * Math.cos(mid + .24)).toFixed(1), py2 = (cy + r * .64 * Math.sin(mid + .24)).toFixed(1);
        w += '<path class="pk-wedge" d="' + d + '" fill="url(#pzG)" stroke="#b45309" stroke-width="1.3"/>' +
          '<circle cx="' + px1 + '" cy="' + py1 + '" r="4.6" fill="#dc2626" stroke="#991b1b" stroke-width="1.2"/>' +
          '<circle cx="' + px2 + '" cy="' + py2 + '" r="3" fill="#16a34a"/>';
      }
    }
    return '<svg viewBox="0 0 130 122"><defs><radialGradient id="pzG" cx=".5" cy=".4" r=".8"><stop offset="0" stop-color="#ffdf8a"/><stop offset=".65" stop-color="#f6c453"/><stop offset="1" stop-color="#eda63a"/></radialGradient></defs>' +
      '<ellipse cx="65" cy="113" rx="54" ry="7" fill="rgba(0,0,0,.3)"/>' + w +
      '<circle cx="65" cy="60" r="45" fill="none" stroke="#b45309" stroke-width="5" opacity=".85"/></svg>';
  }
  function pizzaArt(qty) {
    const first = Math.min(qty, 8), second = Math.max(0, qty - 8);
    return '<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">' +
      '<div style="width:168px">' + pizzaSvg(first) + '</div>' +
      (second > 0 ? '<div style="width:150px">' + pizzaSvg(second) + '</div>' : '') + '</div>';
  }
  function cakeSvg(taken) {
    const cx = 65, cy = 60, r = 42;
    let w = '';
    for (let i = 0; i < 6; i++) {
      const a1 = (-90 + i * 60) * Math.PI / 180, a2 = a1 + Math.PI / 3;
      if (i < taken) { w += '<path class="pk-wedge taken" d="' + wedgePath(cx, cy, r, a1, a2) + '" fill="rgba(255,255,255,.05)" stroke="#db2777" stroke-width="1.6" stroke-dasharray="4 3" opacity=".6"/>'; continue; }
      const mid = a1 + Math.PI / 6;
      const chx = (cx + r * .58 * Math.cos(mid)).toFixed(1), chy = (cy + r * .58 * Math.sin(mid)).toFixed(1);
      w += '<path class="pk-wedge" d="' + wedgePath(cx, cy, r, a1, a2) + '" fill="' + (i % 2 ? '#fbcfe8' : '#f9a8d4') + '" stroke="#be185d" stroke-width="1.3"/>' +
        '<circle cx="' + chx + '" cy="' + chy + '" r="4.4" fill="#e11d48" stroke="#881337"/><path d="M' + chx + ' ' + (chy - 4) + ' q2 -4 5 -4" stroke="#16a34a" stroke-width="1.6" fill="none" stroke-linecap="round"/>';
    }
    return '<svg viewBox="0 0 130 122"><ellipse cx="65" cy="113" rx="52" ry="7" fill="rgba(0,0,0,.3)"/>' + w +
      '<circle cx="65" cy="60" r="43" fill="none" stroke="#fdf2f8" stroke-width="5" opacity=".9"/><circle cx="65" cy="60" r="6" fill="#e11d48" stroke="#881337"/></svg>';
  }
  function cakeArt(qty) {
    const first = Math.min(qty, 6), second = Math.max(0, qty - 6);
    return '<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">' +
      '<div style="width:168px">' + cakeSvg(first) + '</div>' +
      (second > 0 ? '<div style="width:150px">' + cakeSvg(second) + '</div>' : '') + '</div>';
  }
  function steamG() {
    return '<g fill="none" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"><path class="wa-steam" d="M42 27 q4 -7 0 -13 q-3 -5 1 -9"/><path class="wa-steam s2" d="M60 25 q4 -7 0 -13 q-3 -5 1 -9"/><path class="wa-steam s3" d="M78 27 q4 -7 0 -13 q-3 -5 1 -9"/></g>';
  }
  function bowlArt(id, surf1, surf2, toppings) {
    return '<svg viewBox="0 0 120 100"><defs><linearGradient id="bwG' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d97706"/><stop offset="1" stop-color="#92400e"/></linearGradient>' +
      '<radialGradient id="bsG' + id + '" cx=".5" cy=".35" r=".95"><stop offset="0" stop-color="' + surf1 + '"/><stop offset="1" stop-color="' + surf2 + '"/></radialGradient></defs>' +
      steamG() +
      '<ellipse cx="60" cy="91" rx="40" ry="6" fill="rgba(0,0,0,.3)"/>' +
      '<path d="M12 48 h96 a48 36 0 0 1 -96 0Z" fill="url(#bwG' + id + ')" stroke="#78350f" stroke-width="2"/>' +
      '<ellipse cx="60" cy="48" rx="48" ry="13" fill="url(#bsG' + id + ')" stroke="rgba(0,0,0,.18)"/>' +
      toppings +
      '<path d="M25 59 q5 15 19 23" fill="none" stroke="#ffffff" stroke-opacity=".35" stroke-width="4" stroke-linecap="round"/>' +
      '<rect x="46" y="83" width="28" height="6" rx="3" fill="#78350f"/></svg>';
  }
  function dots(n, color, seed, rMin, rMax) {
    let s = '', x = seed;
    for (let i = 0; i < n; i++) { x = (x * 1103515245 + 12345) % 2147483648; const px = 22 + (x % 76); x = (x * 1103515245 + 12345) % 2147483648; const py = 42 + (x % 11); x = (x * 1103515245 + 12345) % 2147483648; const rr = rMin + (x % 10) / 10 * (rMax - rMin); s += '<circle cx="' + px + '" cy="' + py + '" r="' + rr.toFixed(1) + '" fill="' + color + '"/>'; }
    return s;
  }
  function plateArt(inner) {
    return '<svg viewBox="0 0 120 96"><ellipse cx="60" cy="87" rx="44" ry="6" fill="rgba(0,0,0,.28)"/>' +
      '<ellipse cx="60" cy="60" rx="52" ry="21" fill="#f8fafc" stroke="#94a3b8" stroke-width="2"/>' +
      '<ellipse cx="60" cy="57" rx="40" ry="15" fill="#ffffff" stroke="#e2e8f0"/>' + inner + '</svg>';
  }
  function glassArt(id, c1, c2, bubbles, straw) {
    let bub = '';
    if (bubbles) for (let i = 0; i < 6; i++) bub += '<circle class="wa-bub" style="animation-delay:' + (i * .35) + 's" cx="' + (30 + (i * 11) % 34) + '" cy="' + (62 - (i * 7) % 26) + '" r="' + (1.6 + (i % 3) * .7) + '" fill="#ffffff" opacity=".75"/>';
    return '<svg viewBox="0 0 96 110"><defs><linearGradient id="glG' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient></defs>' +
      '<ellipse cx="48" cy="102" rx="26" ry="4.5" fill="rgba(0,0,0,.28)"/>' +
      (straw ? '<path d="M58 8 L50 34" stroke="#ef4444" stroke-width="5" stroke-linecap="round"/>' : '') +
      '<path d="M24 22 h48 l-4 72 a5 5 0 0 1 -5 5 H33 a5 5 0 0 1 -5 -5 Z" fill="url(#glG' + id + ')" stroke="#334155" stroke-width="2" stroke-linejoin="round"/>' +
      '<ellipse cx="48" cy="23" rx="24" ry="4.5" fill="#ffffff" opacity=".35"/>' + bub +
      '<path d="M33 30 l3 58" stroke="#ffffff" stroke-opacity=".4" stroke-width="4" stroke-linecap="round"/></svg>';
  }
  function skewerArt(id, variant) {
    let chunks = '';
    const cols = variant === 'joojeh' ? ['#f59e0b', '#d97706'] : variant === 'barg' ? ['#a16207', '#854d0e'] : ['#b45309', '#92400e'];
    for (let i = 0; i < 4; i++) {
      const x = 22 + i * 22, y = 30 + (i % 2) * 7;
      if (variant === 'koobideh') chunks += '<rect x="' + x + '" y="' + y + '" width="24" height="13" rx="6.5" fill="' + cols[i % 2] + '" stroke="#451a03" stroke-width="1.4" transform="rotate(8 ' + (x + 12) + ' ' + (y + 6) + ')"/>';
      else chunks += '<rect x="' + x + '" y="' + y + '" width="19" height="17" rx="5" fill="' + cols[i % 2] + '" stroke="#451a03" stroke-width="1.4" transform="rotate(' + (i % 2 ? 6 : -5) + ' ' + (x + 9) + ' ' + (y + 8) + ')"/>';
    }
    return '<svg viewBox="0 0 120 96"><ellipse cx="60" cy="88" rx="42" ry="6" fill="rgba(0,0,0,.28)"/>' +
      '<path d="M10 70 L112 22" stroke="#9ca3af" stroke-width="3.5" stroke-linecap="round"/>' + chunks +
      '<circle cx="14" cy="68" r="4" fill="#6b7280"/></svg>';
  }
  function foodArt(id) {
    const beans = dots(7, '#7c2d12', 7, 3, 4) + '<ellipse cx="34" cy="48" rx="5" ry="3.4" fill="#8a4b2a" transform="rotate(-20 34 48)"/><ellipse cx="72" cy="52" rx="5" ry="3.4" fill="#8a4b2a" transform="rotate(15 72 52)"/>' +
      '<g><circle cx="88" cy="49" r="7" fill="#bef264" stroke="#65a30d" stroke-width="1.6"/><path d="M88 42 v14 M81 49 h14 M83 44 l10 10 M93 44 l-10 10" stroke="#65a30d" stroke-width="1.2"/></g>';
    switch (id) {
      case 'ghormeh': return bowlArt(id, '#6a9a44', '#2e5219', beans);
      case 'gheimeh': return bowlArt(id, '#e08a2e', '#9a5a10', dots(9, '#f2c14e', 31, 2.4, 3.6) + '<rect x="38" y="43" width="8" height="7" rx="2" fill="#f7d774" transform="rotate(18 42 46)"/><rect x="66" y="47" width="8" height="7" rx="2" fill="#f7d774" transform="rotate(-12 70 50)"/>');
      case 'fesenjan': return bowlArt(id, '#7b4a22', '#402613', dots(8, '#a97c50', 53, 2.6, 4) + dots(5, '#e11d48', 97, 1.8, 2.6));
      case 'soup': return bowlArt(id, '#f3e2ac', '#dcbc6e', dots(6, '#f97316', 71, 2.4, 3.4) + dots(6, '#65a30d', 13, 1.8, 2.6));
      case 'ash': return bowlArt(id, '#5d8a2a', '#33511a', '<path d="M28 48 q10 -7 20 0 q10 6 18 1 q9 -4 16 2" fill="none" stroke="#e7e5c4" stroke-width="2.4"/><path d="M34 53 q12 -6 24 -1" fill="none" stroke="#e7e5c4" stroke-width="2"/>' + dots(8, '#14532d', 41, 1.6, 2.4) + '<path d="M48 44 q8 -4 16 0 q-8 4 -16 0" fill="#fefce8" opacity=".85"/>');
      case 'adasi': return bowlArt(id, '#b07a35', '#6f4413', dots(16, '#5d3a0e', 23, 1.5, 2.3) + '<path d="M36 46 q10 -4 20 0 M60 52 q8 -3 15 0" stroke="#fde68a" stroke-width="1.8" fill="none"/>');
      case 'halim': return bowlArt(id, '#e8d5ab', '#bd9c66', dots(10, '#fff7e0', 61, 1.6, 2.4) + '<path d="M52 44 a8 5 0 1 1 8 5 a5 3 0 1 1 -5 -3" fill="none" stroke="#a16207" stroke-width="1.8"/>');
      case 'mastKhiar': return bowlArt(id, '#ffffff', '#e2e8f0', dots(7, '#4ade80', 37, 2.4, 3.6) + dots(6, '#16a34a', 83, 1.6, 2.4));
      case 'kashk': return bowlArt(id, '#dcc7a8', '#b08d63', dots(7, '#8a5a2b', 47, 2.2, 3.4) + dots(6, '#3f6212', 19, 1.8, 2.6));
      case 'olivieh': return bowlArt(id, '#faf3dc', '#e6d9b4', dots(8, '#22c55e', 29, 2, 3) + dots(5, '#fb923c', 59, 2.2, 3.2) + dots(5, '#f5e6b8', 79, 2.6, 3.8));
      case 'pasta': return bowlArt(id, '#fde68a', '#f0b429', '<path d="M26 50 q10 -8 20 -1 q10 7 20 0 q10 -7 18 -1" fill="none" stroke="#facc15" stroke-width="3"/><path d="M32 44 q12 -7 24 -1 q10 5 18 0" fill="none" stroke="#eab308" stroke-width="2.4"/>' + dots(6, '#dc2626', 43, 2, 3));
      case 'rice': return plateArt('<ellipse cx="60" cy="52" rx="31" ry="14" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.6"/>' +
        '<circle cx="42" cy="48" r="8" fill="#ffffff" stroke="#e2e8f0"/><circle cx="56" cy="43" r="9" fill="#ffffff" stroke="#e2e8f0"/><circle cx="71" cy="47" r="8" fill="#ffffff" stroke="#e2e8f0"/><circle cx="63" cy="51" r="7" fill="#ffffff" stroke="#e2e8f0"/>' +
        '<ellipse cx="50" cy="45" rx="4" ry="1.8" fill="#fafafa" stroke="#d4d4d8" transform="rotate(-24 50 45)"/><ellipse cx="66" cy="42" rx="4" ry="1.8" fill="#fafafa" stroke="#d4d4d8" transform="rotate(18 66 42)"/><ellipse cx="72" cy="50" rx="4" ry="1.8" fill="#fafafa" stroke="#d4d4d8" transform="rotate(40 72 50)"/><rect x="55" y="36" width="10" height="6" rx="2" fill="#fde68a" stroke="#f59e0b"/>');
      case 'burger': return '<svg viewBox="0 0 120 104"><defs><linearGradient id="bgB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7b733"/><stop offset="1" stop-color="#de8a1d"/></linearGradient></defs>' +
        '<ellipse cx="60" cy="97" rx="42" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M20 58 a40 26 0 0 1 80 0 Z" fill="url(#bgB)" stroke="#92400e" stroke-width="2"/>' +
        '<ellipse cx="44" cy="44" rx="2.4" ry="1.4" fill="#fff7e0" transform="rotate(-20 44 44)"/><ellipse cx="62" cy="38" rx="2.4" ry="1.4" fill="#fff7e0" transform="rotate(15 62 38)"/><ellipse cx="78" cy="46" rx="2.4" ry="1.4" fill="#fff7e0" transform="rotate(-8 78 46)"/>' +
        '<path d="M16 60 q8 -6 16 0 q8 6 16 0 q8 -6 16 0 q8 6 16 0 q8 -6 16 0 q7 5 8 0 v6 h-88 Z" fill="#4ade80" stroke="#15803d"/>' +
        '<path d="M18 68 h84 l-6 10 h-18 l3 6 h-44 l3 -6 h-16 Z" fill="#fb923c" stroke="#c2410c"/>' +
        '<rect x="20" y="78" width="80" height="11" rx="5.5" fill="#7c3f16"/>' +
        '<path d="M22 89 h76 a38 14 0 0 1 -76 0Z" fill="url(#bgB)" stroke="#92400e" stroke-width="2"/></svg>';
      case 'fries': return '<svg viewBox="0 0 120 104"><ellipse cx="60" cy="98" rx="38" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<g fill="#fbbf24" stroke="#d97706" stroke-width="1.4"><rect x="34" y="14" width="10" height="44" rx="3" transform="rotate(-8 39 36)"/><rect x="48" y="6" width="10" height="52" rx="3" transform="rotate(-2 53 32)"/><rect x="62" y="10" width="10" height="48" rx="3" transform="rotate(3 67 34)"/><rect x="76" y="16" width="10" height="42" rx="3" transform="rotate(9 81 37)"/></g>' +
        '<path d="M28 44 h64 l-6 50 a6 6 0 0 1 -6 5 H40 a6 6 0 0 1 -6 -5 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="2"/><path d="M28 44 h64 l-1.5 12 h-61 Z" fill="#b91c1c"/><circle cx="60" cy="72" r="10" fill="#fbbf24"/><path d="M55 68 q5 -5 10 0 q-5 5 -10 0" fill="#92400e"/></svg>';
      case 'friedChicken': return '<svg viewBox="0 0 120 96"><defs><radialGradient id="fcG" cx=".4" cy=".35" r=".9"><stop offset="0" stop-color="#f7b733"/><stop offset="1" stop-color="#b45309"/></radialGradient></defs>' +
        '<ellipse cx="56" cy="88" rx="40" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M78 62 q10 8 6 16 q-3 7 -11 6 q-4 8 -12 7 q-11 -1 -12 -11 q-6 -3 -5 -10 q2 -12 16 -16 q13 -5 18 8Z" fill="url(#fcG)" stroke="#78350f" stroke-width="2"/>' +
        '<path d="M74 66 q8 4 12 -2" stroke="#92400e" stroke-width="2" fill="none"/>' + dots(7, '#92400e', 17, 1.6, 2.6) +
        '<path d="M84 58 q14 -12 24 -34" stroke="#f8fafc" stroke-width="7" stroke-linecap="round"/><circle cx="110" cy="20" r="5" fill="#f8fafc"/><circle cx="103" cy="14" r="4.4" fill="#f8fafc"/></svg>';
      case 'chickenSand': return '<svg viewBox="0 0 120 96"><ellipse cx="60" cy="88" rx="42" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M18 52 q44 -22 84 -6 q6 2 5 9 q-1 8 -10 9 l-74 8 q-9 1 -10 -8 q0 -8 5 -12Z" fill="#e8a33d" stroke="#92400e" stroke-width="2"/>' +
        '<path d="M24 50 q40 -16 74 -6" stroke="#c97b1e" stroke-width="3" fill="none"/>' +
        '<path d="M30 62 q8 -7 16 -1 q8 6 16 0 q8 -6 14 -1" stroke="#4ade80" stroke-width="5" fill="none" stroke-linecap="round"/>' +
        '<circle cx="44" cy="58" r="4" fill="#fda4af"/><circle cx="66" cy="60" r="4" fill="#fda4af"/></svg>';
      case 'egg': return plateArt('<g><ellipse cx="46" cy="56" rx="15" ry="19" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.6" transform="rotate(-14 46 56)"/><circle cx="46" cy="58" r="7" fill="#f59e0b" stroke="#b45309"/></g>' +
        '<g><ellipse cx="74" cy="56" rx="15" ry="19" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.6" transform="rotate(14 74 56)"/><circle cx="74" cy="58" r="7" fill="#f59e0b" stroke="#b45309"/></g>');
      case 'nimroo': return '<svg viewBox="0 0 120 96"><ellipse cx="56" cy="88" rx="42" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<rect x="88" y="52" width="26" height="7" rx="3.5" fill="#374151" transform="rotate(14 88 55)"/>' +
        '<circle cx="54" cy="56" r="34" fill="#1f2937" stroke="#000" stroke-width="2"/><circle cx="54" cy="56" r="27" fill="#374151"/>' +
        '<path d="M38 60 q-4 -14 8 -17 q16 -4 20 7 q3 10 -6 14 q-14 5 -22 -4Z" fill="#ffffff" stroke="#e2e8f0"/>' +
        '<circle cx="53" cy="54" r="8" fill="#f59e0b" stroke="#b45309" stroke-width="1.6"/><circle cx="50" cy="51" r="2.6" fill="#fde68a"/></svg>';
      case 'sangak': return '<svg viewBox="0 0 120 96"><ellipse cx="60" cy="86" rx="46" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M14 40 q10 -14 30 -10 q16 3 32 0 q20 -4 30 10 q8 12 -2 22 q-12 12 -34 10 q-22 -2 -38 -8 q-16 -6 -18 -24Z" fill="#d9a05b" stroke="#92600f" stroke-width="2"/>' +
        '<path d="M30 44 q10 -5 20 -1 M62 40 q10 -4 20 0 M40 58 q12 -4 24 0" stroke="#b97f36" stroke-width="2.4" fill="none"/>' + dots(9, '#fdeecb', 91, 1.8, 2.6) + '</svg>';
      case 'lavash': return '<svg viewBox="0 0 120 96"><ellipse cx="60" cy="88" rx="42" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M30 22 q34 -10 62 2 l-4 52 q-30 12 -60 2 Z" fill="#ecd9ae" stroke="#b08a4f" stroke-width="2"/>' +
        '<path d="M30 22 q34 -10 62 2 l-1 9 q-30 -11 -60 -2 Z" fill="#f6ead0"/>' +
        '<path d="M40 34 q10 4 8 10 M58 30 q9 5 7 11 M76 32 q8 5 6 10" stroke="#b97f36" stroke-width="2" fill="none"/>' +
        '<path d="M90 30 q10 4 8 12 q-4 8 -12 5 q-6 -3 -3 -10 q2 -6 7 -7Z" fill="#4ade80" stroke="#15803d"/></svg>';
      case 'baguette': return '<svg viewBox="0 0 120 96"><ellipse cx="60" cy="88" rx="46" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<g transform="rotate(-16 60 50)"><path d="M14 38 q46 -16 92 0 q7 3 5 10 q-2 8 -12 9 q-42 6 -82 -1 q-8 -2 -8 -9 q0 -6 5 -9Z" fill="#e0a24a" stroke="#92600f" stroke-width="2"/>' +
        '<path d="M34 36 l7 10 M54 32 l7 10 M74 33 l7 10" stroke="#fdf3dd" stroke-width="3.4" stroke-linecap="round"/></g></svg>';
      case 'apple': return '<svg viewBox="0 0 120 104"><defs><radialGradient id="apG" cx=".38" cy=".3" r=".95"><stop offset="0" stop-color="#fca5a5"/><stop offset=".45" stop-color="#ef4444"/><stop offset="1" stop-color="#b91c1c"/></radialGradient></defs>' +
        '<ellipse cx="60" cy="97" rx="34" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M60 30 q-6 -12 -20 -8 q-22 6 -19 34 q3 26 22 36 q10 5 17 1 q7 4 17 -1 q19 -10 22 -36 q3 -28 -19 -34 q-14 -4 -20 8Z" fill="url(#apG)" stroke="#7f1d1d" stroke-width="2"/>' +
        '<path d="M60 30 q0 -10 7 -15" stroke="#78350f" stroke-width="4" fill="none" stroke-linecap="round"/>' +
        '<path d="M66 14 q18 -8 24 5 q-10 10 -24 5Z" fill="#22c55e" stroke="#15803d"/>' +
        '<ellipse cx="42" cy="52" rx="7" ry="12" fill="#ffffff" opacity=".4" transform="rotate(-18 42 52)"/></svg>';
      case 'banana': return '<svg viewBox="0 0 120 96"><ellipse cx="60" cy="88" rx="40" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M26 22 q2 30 22 46 q20 16 48 12 q14 -2 20 -12 q-16 4 -30 -2 q-26 -10 -38 -30 q-8 -13 -8 -24 q-8 2 -14 10Z" fill="#fde047" stroke="#a16207" stroke-width="2"/>' +
        '<path d="M34 30 q6 24 24 36 q16 10 34 8" stroke="#facc15" stroke-width="3" fill="none"/>' +
        '<rect x="30" y="12" width="9" height="14" rx="3" fill="#65a30d" transform="rotate(24 34 19)"/></svg>';
      case 'orange': return '<svg viewBox="0 0 120 104"><defs><radialGradient id="orG" cx=".38" cy=".3" r=".95"><stop offset="0" stop-color="#fed7aa"/><stop offset=".5" stop-color="#fb923c"/><stop offset="1" stop-color="#ea580c"/></radialGradient></defs>' +
        '<ellipse cx="60" cy="97" rx="34" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<circle cx="60" cy="58" r="36" fill="url(#orG)" stroke="#9a3412" stroke-width="2"/>' +
        '<path d="M60 22 q2 -9 9 -12" stroke="#78350f" stroke-width="4" fill="none" stroke-linecap="round"/>' +
        '<path d="M68 11 q17 -7 23 5 q-10 9 -23 4Z" fill="#22c55e" stroke="#15803d"/>' + dots(10, '#fdba74', 7, 1.4, 2.2) +
        '<ellipse cx="44" cy="46" rx="8" ry="12" fill="#ffffff" opacity=".35" transform="rotate(-18 44 46)"/></svg>';
      case 'yogurt': return '<svg viewBox="0 0 96 96"><ellipse cx="48" cy="89" rx="28" ry="5" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M26 26 h44 l-4 56 a5 5 0 0 1 -5 5 H35 a5 5 0 0 1 -5 -5 Z" fill="#f8fafc" stroke="#94a3b8" stroke-width="2"/>' +
        '<path d="M27 25 q21 -12 42 0 q-21 9 -42 0Z" fill="#ffffff" stroke="#cbd5e1"/>' +
        '<path d="M38 20 q6 -6 12 -2 q6 4 12 0" stroke="#e2e8f0" stroke-width="3" fill="none"/>' +
        '<path d="M31 44 h34 M32 58 h32" stroke="#bae6fd" stroke-width="4"/><circle cx="48" cy="70" r="7" fill="#7dd3fc"/></svg>';
      case 'milk': return glassArt(id, '#ffffff', '#dbeafe', false, false);
      case 'soda': return glassArt(id, '#92400e', '#451a03', true, true);
      case 'juice': return glassArt(id, '#fdba74', '#ea580c', false, true);
      case 'doogh': return glassArt(id, '#ffffff', '#dcfce7', true, false);
      case 'tea': return '<svg viewBox="0 0 110 100"><ellipse cx="55" cy="92" rx="36" ry="5.5" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M34 62 h42 l-4 22 a4 4 0 0 1 -4 3 H42 a4 4 0 0 1 -4 -3 Z" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.8"/>' +
        '<path d="M38 26 h34 l-3 34 h-28 Z" fill="#b45309" stroke="#78350f" stroke-width="2"/>' +
        '<path d="M40 34 h30" stroke="#d97706" stroke-width="3"/><path d="M44 44 h22" stroke="#92400e" stroke-width="2.4" opacity=".7"/>' +
        '<ellipse cx="55" cy="27" rx="17" ry="3.4" fill="#d97706" opacity=".8"/>' +
        '<path d="M48 18 q3 -6 0 -10 M60 18 q3 -6 0 -10" stroke="#cbd5e1" stroke-width="2.4" fill="none" stroke-linecap="round" class="wa-steam"/></svg>';
      case 'coffee': return '<svg viewBox="0 0 110 100"><ellipse cx="55" cy="93" rx="38" ry="5.5" fill="rgba(0,0,0,.28)"/>' +
        '<ellipse cx="55" cy="84" rx="34" ry="7" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.8"/>' +
        '<path d="M28 34 h52 v22 a16 16 0 0 1 -16 16 H44 a16 16 0 0 1 -16 -16 Z" fill="#ffffff" stroke="#94a3b8" stroke-width="2"/>' +
        '<path d="M80 40 q14 2 12 12 q-2 9 -13 8" fill="none" stroke="#94a3b8" stroke-width="3.4"/>' +
        '<ellipse cx="54" cy="35" rx="26" ry="5" fill="#451a03"/><ellipse cx="54" cy="34" rx="18" ry="3.4" fill="#78350f"/>' +
        '<path d="M47 22 q3 -6 0 -11 M60 22 q3 -6 0 -11" stroke="#cbd5e1" stroke-width="2.4" fill="none" stroke-linecap="round" class="wa-steam"/></svg>';
      case 'cheese': return '<svg viewBox="0 0 120 96"><ellipse cx="60" cy="88" rx="42" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M14 70 L106 30 L104 72 a6 6 0 0 1 -6 6 H20 a6 6 0 0 1 -6 -8Z" fill="#fbbf24" stroke="#b45309" stroke-width="2"/>' +
        '<circle cx="42" cy="60" r="6" fill="#f59e0b"/><circle cx="66" cy="52" r="4.4" fill="#f59e0b"/><circle cx="82" cy="62" r="5" fill="#f59e0b"/><circle cx="54" cy="68" r="3.4" fill="#f59e0b"/><circle cx="88" cy="46" r="3" fill="#f59e0b"/></svg>';
      case 'butter': return '<svg viewBox="0 0 120 96"><ellipse cx="60" cy="88" rx="44" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M18 74 h84 l-4 8 H22 Z" fill="#e2e8f0" stroke="#94a3b8"/>' +
        '<rect x="30" y="44" width="52" height="30" rx="6" fill="#fde68a" stroke="#d97706" stroke-width="2"/>' +
        '<rect x="30" y="44" width="52" height="9" rx="4" fill="#fef3c7"/>' +
        '<path d="M82 50 l14 -4 v24 l-14 4Z" fill="#fcd34d" stroke="#d97706"/></svg>';
      case 'honey': return '<svg viewBox="0 0 96 110"><ellipse cx="48" cy="102" rx="28" ry="5" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M22 44 h52 v46 a10 10 0 0 1 -10 10 H32 a10 10 0 0 1 -10 -10 Z" fill="#f59e0b" stroke="#92400e" stroke-width="2"/>' +
        '<path d="M22 44 q26 -10 52 0 l-2 10 h-48 Z" fill="#fbbf24"/>' +
        '<rect x="34" y="58" width="28" height="20" rx="4" fill="#fff7e0" stroke="#d97706"/>' +
        '<path d="M42 68 q6 -6 12 0" stroke="#d97706" stroke-width="2" fill="none"/>' +
        '<path d="M48 10 v26" stroke="#b45309" stroke-width="5" stroke-linecap="round"/>' +
        '<ellipse cx="48" cy="40" rx="9" ry="6" fill="#d97706"/><path d="M44 44 q4 8 8 0 q0 7 -4 7 q-4 0 -4 -7Z" fill="#f59e0b"/></svg>';
      case 'nuts': return plateArt('<g><ellipse cx="42" cy="56" rx="9" ry="6.4" fill="#e7e5c4" stroke="#a8a29e" transform="rotate(-18 42 56)"/><path d="M38 54 q4 3 8 1" stroke="#65a30d" stroke-width="2.4" fill="none"/></g>' +
        '<g><ellipse cx="62" cy="50" rx="9" ry="6.4" fill="#e7e5c4" stroke="#a8a29e" transform="rotate(12 62 50)"/><path d="M58 48 q4 3 8 1" stroke="#65a30d" stroke-width="2.4" fill="none"/></g>' +
        '<g><ellipse cx="80" cy="57" rx="9" ry="6.4" fill="#ddd6fe" stroke="#a8a29e" transform="rotate(24 80 57)"/><path d="M76 55 q4 3 8 1" stroke="#7c3aed" stroke-width="2.4" fill="none"/></g>' +
        '<g><ellipse cx="54" cy="60" rx="9" ry="6.4" fill="#e7e5c4" stroke="#a8a29e" transform="rotate(-6 54 60)"/><path d="M50 58 q4 3 8 1" stroke="#65a30d" stroke-width="2.4" fill="none"/></g>');
      case 'choc': return '<svg viewBox="0 0 120 96"><ellipse cx="60" cy="88" rx="44" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<g fill="#7c3f16" stroke="#451a03" stroke-width="1.6"><rect x="22" y="34" width="22" height="20" rx="4"/><rect x="46" y="34" width="22" height="20" rx="4"/><rect x="70" y="34" width="22" height="20" rx="4"/><rect x="22" y="56" width="22" height="20" rx="4"/><rect x="46" y="56" width="22" height="20" rx="4"/></g>' +
        '<g fill="#93582a"><rect x="70" y="56" width="10" height="9" rx="2"/><rect x="82" y="56" width="10" height="9" rx="2"/><rect x="70" y="67" width="10" height="9" rx="2"/><rect x="82" y="67" width="10" height="9" rx="2"/></g>' +
        '<g fill="#93582a" transform="rotate(18 100 62)"><rect x="92" y="52" width="20" height="18" rx="4"/></g></svg>';
      case 'tuna': return '<svg viewBox="0 0 96 104"><ellipse cx="48" cy="98" rx="28" ry="5" fill="rgba(0,0,0,.28)"/>' +
        '<ellipse cx="48" cy="16" rx="26" ry="7" fill="#cbd5e1" stroke="#64748b" stroke-width="1.8"/><ellipse cx="48" cy="15" rx="18" ry="4.6" fill="#94a3b8"/>' +
        '<path d="M22 16 v66 a26 7 0 0 0 52 0 V16" fill="#3b82f6" stroke="#1e3a8a" stroke-width="2"/>' +
        '<path d="M22 38 h52 v26 h-52Z" fill="#dbeafe"/><path d="M36 46 q12 -8 24 0 q-12 8 -24 0Z" fill="#2563eb"/><circle cx="66" cy="58" r="3" fill="#1e3a8a"/></svg>';
      case 'falafel': return '<svg viewBox="0 0 120 96"><ellipse cx="60" cy="88" rx="42" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M18 66 a42 30 0 0 1 84 0 Z" fill="#ecd9ae" stroke="#b08a4f" stroke-width="2"/>' +
        '<circle cx="44" cy="52" r="11" fill="#a16207" stroke="#713f12" stroke-width="1.6"/><circle cx="66" cy="46" r="11" fill="#b45309" stroke="#713f12" stroke-width="1.6"/><circle cx="80" cy="56" r="10" fill="#a16207" stroke="#713f12" stroke-width="1.6"/>' +
        '<circle cx="40" cy="48" r="2" fill="#713f12"/><circle cx="62" cy="42" r="2" fill="#713f12"/><path d="M26 66 h68" stroke="#b08a4f" stroke-width="3"/></svg>';
      case 'grilledFish': return '<svg viewBox="0 0 120 96"><ellipse cx="58" cy="88" rx="44" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M14 52 q16 -26 44 -26 q26 0 40 16 l14 -12 v44 l-14 -11 q-14 16 -40 16 q-28 0 -44 -27Z" fill="#7dd3fc" stroke="#0369a1" stroke-width="2"/>' +
        '<path d="M98 42 l14 -12 v44 l-14 -11" fill="#38bdf8" stroke="#0369a1"/>' +
        '<circle cx="34" cy="48" r="3.6" fill="#0c4a6e"/><path d="M26 60 q10 6 22 5" stroke="#0369a1" stroke-width="2" fill="none"/>' +
        '<path d="M56 34 l-3 38 M72 32 l-3 42" stroke="#0369a1" stroke-width="2.4" opacity=".6"/></svg>';
      case 'boiledPotato': return plateArt('<ellipse cx="48" cy="56" rx="20" ry="15" fill="#b08954" stroke="#7c5a2e" stroke-width="1.8" transform="rotate(-12 48 56)"/>' +
        '<circle cx="42" cy="50" r="2.4" fill="#8a6535"/><circle cx="54" cy="60" r="2" fill="#8a6535"/>' +
        '<g transform="rotate(16 76 56)"><ellipse cx="76" cy="56" rx="17" ry="13" fill="#b08954" stroke="#7c5a2e" stroke-width="1.8"/><ellipse cx="76" cy="56" rx="11" ry="8" fill="#f3e3bc"/></g>');
      case 'lasagna': return '<svg viewBox="0 0 120 96"><ellipse cx="60" cy="89" rx="44" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M14 34 h92 v42 a8 8 0 0 1 -8 8 H22 a8 8 0 0 1 -8 -8 Z" fill="#374151" stroke="#111827" stroke-width="2"/>' +
        '<path d="M18 38 h84 v10 h-84Z" fill="#f6c453"/><path d="M18 48 h84 v8 h-84Z" fill="#b45309"/><path d="M18 56 h84 v8 h-84Z" fill="#f6c453"/><path d="M18 64 h84 v8 h-84Z" fill="#92400e"/>' +
        '<path d="M18 38 q10 -6 20 0 q10 6 20 0 q10 -6 20 0 q10 6 20 0" fill="none" stroke="#fde68a" stroke-width="3"/>' +
        '<path d="M22 44 q8 -5 16 0 q8 5 16 0 q8 -5 16 0 q8 5 16 0" fill="none" stroke="#fbbf24" stroke-width="2"/>' + dots(7, '#fde68a', 29, 1.8, 2.8) +
        '<path d="M84 30 q10 -8 16 -1 q-6 8 -16 1Z" fill="#22c55e"/></svg>';
      case 'sushi': return '<svg viewBox="0 0 120 96"><ellipse cx="60" cy="89" rx="46" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<rect x="10" y="34" width="100" height="48" rx="8" fill="#b45309" stroke="#78350f" stroke-width="2"/><rect x="10" y="34" width="100" height="10" rx="5" fill="#d97706"/>' +
        '<g><circle cx="34" cy="58" r="13" fill="#ffffff" stroke="#14532d" stroke-width="4"/><circle cx="34" cy="58" r="6.5" fill="#fb923c"/></g>' +
        '<g><circle cx="60" cy="58" r="13" fill="#ffffff" stroke="#14532d" stroke-width="4"/><circle cx="60" cy="58" r="6.5" fill="#4ade80"/></g>' +
        '<g><circle cx="86" cy="58" r="13" fill="#ffffff" stroke="#14532d" stroke-width="4"/><circle cx="86" cy="58" r="6.5" fill="#f9a8d4"/></g>' +
        '<path d="M96 66 q8 2 10 9 q-9 2 -13 -3 q-1 -5 3 -6Z" fill="#f9a8d4"/><circle cx="24" cy="74" r="5" fill="#84cc16"/></svg>';
      case 'ramen': return bowlArt(id, '#f3d9a4', '#d9a94e', '<path d="M28 50 q10 -7 20 -1 q10 7 20 0 q10 -6 18 -1" fill="none" stroke="#facc15" stroke-width="2.6"/><path d="M34 44 q12 -6 24 -1" fill="none" stroke="#fde68a" stroke-width="2.2"/>' +
        '<g><ellipse cx="78" cy="45" rx="8" ry="6" fill="#ffffff" stroke="#cbd5e1"/><circle cx="78" cy="45" r="3" fill="#f59e0b"/></g>' +
        '<g><circle cx="34" cy="43" r="5.5" fill="#ffffff" stroke="#f9a8d4"/><path d="M34 40 a3 3 0 0 1 0 6 a1.8 1.8 0 0 1 0 -3.4" fill="none" stroke="#ec4899" stroke-width="1.4"/></g>' +
        '<path d="M88 30 L108 12 M95 34 L116 18" stroke="#78350f" stroke-width="3" stroke-linecap="round"/>');
      case 'noodles': return bowlArt(id, '#fde68a', '#eab308', '<path d="M28 50 q10 -8 20 -1 q10 7 20 0 q10 -6 18 -1" fill="none" stroke="#facc15" stroke-width="2.6"/><path d="M96 34 L112 16 M101 40 L118 24" stroke="#78350f" stroke-width="3" stroke-linecap="round"/>' + dots(7, '#16a34a', 67, 1.8, 2.8) + dots(5, '#dc2626', 89, 1.8, 2.6));
      case 'spaghetti': return bowlArt(id, '#f6d365', '#d99a26', '<path d="M28 50 q10 -7 20 -1 q10 7 20 0 q10 -6 18 -1" fill="none" stroke="#facc15" stroke-width="2.6"/><path d="M36 44 q12 -5 24 0" fill="none" stroke="#b45309" stroke-width="3"/>' + dots(8, '#92400e', 37, 2.2, 3.4) + '<path d="M92 36 L110 18" stroke="#b45309" stroke-width="3" stroke-linecap="round"/>');
      case 'alfredo': return bowlArt(id, '#fff7e0', '#ecd9a8', '<path d="M28 50 q10 -7 20 -1 q10 7 20 0 q10 -6 18 -1" fill="none" stroke="#fde68a" stroke-width="2.8"/>' + dots(8, '#d9a441', 59, 1.8, 2.8) + dots(6, '#65a30d', 83, 1.5, 2.2));
      case 'risotto': return bowlArt(id, '#f3e5c3', '#d9bd8a', dots(14, '#e8d5a8', 21, 2, 3) + dots(6, '#22c55e', 53, 1.8, 2.6) + '<path d="M40 48 q12 -5 24 -1" fill="none" stroke="#fef3c7" stroke-width="2.4"/>');
      case 'curry': return bowlArt(id, '#e07b2a', '#a34d10', dots(6, '#f7c948', 43, 2.6, 3.8) + '<rect x="52" y="43" width="12" height="9" rx="3" fill="#fde68a" transform="rotate(-14 58 47)"/>' + dots(6, '#166534', 71, 1.6, 2.4));
      case 'abgoosht': return bowlArt(id, '#d99a4e', '#a56a28', dots(8, '#f3e5c3', 31, 2.6, 3.6) + '<rect x="56" y="42" width="13" height="10" rx="3" fill="#8a4b2a" transform="rotate(-12 62 47)"/>' + '<ellipse cx="40" cy="50" rx="8" ry="6" fill="#f3e3bc" stroke="#d9bd8a"/>');
      case 'kallepache': return bowlArt(id, '#e8d9b8', '#c4a46e', dots(7, '#a16207', 39, 2.4, 3.4) + '<rect x="54" y="42" width="14" height="10" rx="4" fill="#b08954" transform="rotate(10 61 47)"/>' + '<path d="M34 52 q10 -4 20 0" stroke="#fff7e0" stroke-width="2.4" fill="none"/>');
      case 'mushroomSoup': return bowlArt(id, '#f5eedd', '#ddd0ae', '<path d="M38 44 a7 7 0 0 1 14 0Z" fill="#d6c3a3" stroke="#a08b62"/><path d="M68 50 a6 6 0 0 1 12 0Z" fill="#d6c3a3" stroke="#a08b62"/>' + dots(7, '#65a30d', 57, 1.6, 2.4));
      case 'hummus': return bowlArt(id, '#efdfc0', '#d9bd8a', '<path d="M42 46 q14 -6 28 0 q-14 7 -28 0Z" fill="#f7ead0"/><ellipse cx="60" cy="47" rx="13" ry="4.4" fill="#d97706" opacity=".75"/>' + dots(6, '#dc2626', 23, 1.4, 2) + dots(5, '#f3e5c3', 101, 2.2, 3));
      case 'bibimbap': return bowlArt(id, '#f8ecd4', '#e0c48f', dots(12, '#fffaf0', 47, 2.4, 3.4) + '<rect x="30" y="43" width="11" height="6" rx="3" fill="#fb923c"/><rect x="52" y="41" width="11" height="6" rx="3" fill="#4ade80"/><rect x="74" y="44" width="11" height="6" rx="3" fill="#f87171"/><circle cx="60" cy="49" r="4.6" fill="#f59e0b"/>');
      case 'caesar': return bowlArt(id, '#86c06c', '#4e7a2e', '<rect x="38" y="42" width="13" height="7" rx="3" fill="#e8c99a" transform="rotate(-14 44 45)"/><rect x="62" y="40" width="13" height="7" rx="3" fill="#e8c99a" transform="rotate(10 68 43)"/><rect x="52" y="50" width="13" height="7" rx="3" fill="#dcb989"/>' + dots(8, '#fefce8', 77, 1.4, 2.2) + dots(4, '#f59e0b', 97, 2.2, 3));
      case 'seasonSalad': return bowlArt(id, '#7fb069', '#4a7038', dots(6, '#f87171', 31, 2.4, 3.4) + dots(6, '#fde68a', 59, 2.2, 3.2) + dots(6, '#ffffff', 83, 1.8, 2.6));
      case 'taco': return '<svg viewBox="0 0 120 96"><ellipse cx="60" cy="89" rx="42" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M16 66 a44 36 0 0 1 88 0Z" fill="#f2c14e" stroke="#b45309" stroke-width="2"/>' +
        '<path d="M16 66 a44 36 0 0 1 88 0" fill="none" stroke="#d97706" stroke-width="3"/>' +
        '<circle cx="38" cy="52" r="6" fill="#16a34a"/><circle cx="56" cy="44" r="7" fill="#16a34a"/><circle cx="74" cy="46" r="6.4" fill="#22c55e"/><circle cx="86" cy="54" r="5" fill="#16a34a"/>' +
        '<rect x="44" y="54" width="9" height="7" rx="2" fill="#dc2626" transform="rotate(16 48 57)"/><rect x="66" y="56" width="9" height="7" rx="2" fill="#dc2626" transform="rotate(-12 70 59)"/>' +
        '<rect x="52" y="58" width="12" height="7" rx="3" fill="#92400e"/><path d="M30 60 q30 -10 60 0" stroke="#f59e0b" stroke-width="2" fill="none"/></svg>';
      case 'burrito': return '<svg viewBox="0 0 120 96"><ellipse cx="60" cy="89" rx="44" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<g transform="rotate(-14 60 52)"><rect x="16" y="36" width="88" height="32" rx="16" fill="#ecd9ae" stroke="#b08a4f" stroke-width="2"/>' +
        '<path d="M26 44 q10 4 8 9 M48 42 q10 4 8 10 M70 43 q10 4 8 10" stroke="#b97f36" stroke-width="2" fill="none"/></g>' +
        '<circle cx="96" cy="52" r="7" fill="#f87171"/><circle cx="102" cy="62" r="6" fill="#4ade80"/><circle cx="90" cy="64" r="5" fill="#fbbf24"/></svg>';
      case 'nachos': return plateArt('<g fill="#f2c14e" stroke="#b45309"><path d="M34 58 l10 -14 8 12z"/><path d="M52 52 l11 -13 8 13z"/><path d="M70 56 l10 -13 8 12z"/><path d="M44 64 l10 -12 9 11z"/><path d="M64 64 l10 -12 8 11z"/></g><path d="M36 50 q24 -8 48 0" stroke="#fb923c" stroke-width="4" fill="none"/><circle cx="58" cy="46" r="3.4" fill="#dc2626"/><circle cx="72" cy="50" r="3" fill="#dc2626"/>');
      case 'dumpling': return '<svg viewBox="0 0 120 96"><ellipse cx="60" cy="89" rx="44" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M16 58 h88 l-6 20 a8 8 0 0 1 -8 6 H30 a8 8 0 0 1 -8 -6Z" fill="#b45309" stroke="#78350f" stroke-width="2"/><path d="M16 58 h88 v5 h-88Z" fill="#92400e"/>' +
        '<g fill="#ffffff" stroke="#cbd5e1" stroke-width="1.6"><path d="M28 52 a11 9 0 0 1 22 0Z"/><path d="M54 50 a11 9 0 0 1 22 0Z"/><path d="M80 52 a11 9 0 0 1 22 0Z"/></g>' +
        '<path d="M34 44 q3 -3 6 0 M60 42 q3 -3 6 0 M86 44 q3 -3 6 0" stroke="#94a3b8" stroke-width="1.6" fill="none"/></svg>';
      case 'samosa': return plateArt('<path d="M36 62 L52 34 L68 62Z" fill="#d97706" stroke="#92400e" stroke-width="1.8"/><path d="M64 62 L80 38 L94 62Z" fill="#e08a2e" stroke="#92400e" stroke-width="1.8"/><circle cx="52" cy="52" r="2.4" fill="#92400e"/><circle cx="79" cy="54" r="2.4" fill="#92400e"/>');
      case 'hotdog': return '<svg viewBox="0 0 120 96"><ellipse cx="60" cy="89" rx="46" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M14 56 q46 -18 92 -4 q8 2 7 10 q-1 9 -11 10 l-80 8 q-9 1 -10 -9 q0 -9 2 -15Z" fill="#e8a33d" stroke="#92400e" stroke-width="2"/>' +
        '<rect x="20" y="48" width="80" height="15" rx="7.5" fill="#b91c1c" stroke="#7f1d1d" stroke-width="1.6" transform="rotate(-4 60 55)"/>' +
        '<path d="M26 52 q8 -6 16 0 q8 6 16 0 q8 -6 16 0 q8 6 16 0" fill="none" stroke="#facc15" stroke-width="3.4"/></svg>';
      case 'steak': return '<svg viewBox="0 0 120 96"><ellipse cx="60" cy="88" rx="46" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<ellipse cx="60" cy="58" rx="48" ry="22" fill="#b45309" stroke="#78350f" stroke-width="3"/><ellipse cx="60" cy="56" rx="38" ry="16" fill="#a62828"/>' +
        '<path d="M38 48 l6 16 M54 44 l6 20 M70 44 l6 20 M86 48 l6 14" stroke="#5f1414" stroke-width="4" stroke-linecap="round"/>' +
        '<rect x="72" y="36" width="11" height="8" rx="2" fill="#fde68a" transform="rotate(12 77 40)"/>' +
        '<path d="M28 38 q-4 -8 2 -12 M36 34 q-3 -8 3 -11" stroke="#16a34a" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>';
      case 'wings': return plateArt('<g><ellipse cx="44" cy="56" rx="13" ry="8" fill="#d97706" stroke="#92400e" transform="rotate(-20 44 56)"/><circle cx="56" cy="52" r="3.4" fill="#f8fafc"/></g><g><ellipse cx="68" cy="52" rx="13" ry="8" fill="#e08a2e" stroke="#92400e" transform="rotate(14 68 52)"/><circle cx="79" cy="48" r="3.4" fill="#f8fafc"/></g><g><ellipse cx="58" cy="64" rx="13" ry="8" fill="#b45309" stroke="#92400e" transform="rotate(-4 58 64)"/><circle cx="70" cy="61" r="3.4" fill="#f8fafc"/></g>');
      case 'croissant': return '<svg viewBox="0 0 120 96"><ellipse cx="60" cy="88" rx="44" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M18 62 q-4 -22 18 -28 q10 -3 16 3 q16 -8 30 -2 q24 8 20 27 q-14 16 -42 16 q-28 0 -42 -16Z" fill="#e0a24a" stroke="#92600f" stroke-width="2"/>' +
        '<path d="M36 42 q-6 14 2 26 M54 34 q-7 16 0 32 M74 36 q6 15 0 30" stroke="#b97f36" stroke-width="3" fill="none"/>' +
        '<path d="M30 40 q14 -8 28 -6" stroke="#f6d9a0" stroke-width="3" fill="none"/></svg>';
      case 'eclair': return plateArt('<rect x="26" y="48" width="68" height="16" rx="8" fill="#e8b36a" stroke="#92600f" stroke-width="1.8"/><path d="M26 52 q34 -10 68 0 v5 q-34 8 -68 0Z" fill="#5b3413"/><path d="M38 52 q4 4 8 0 M56 50 q4 4 8 0 M74 52 q4 4 8 0" stroke="#fde68a" stroke-width="2" fill="none"/>');
      case 'muffin': return '<svg viewBox="0 0 120 100"><ellipse cx="60" cy="94" rx="36" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M28 38 h64 l-6 52 a6 6 0 0 1 -6 5 H40 a6 6 0 0 1 -6 -5Z" fill="#38bdf8" stroke="#0369a1" stroke-width="2"/>' +
        '<path d="M38 38 l6 52 M52 38 v52 M66 38 v52 M80 38 l-5 52" stroke="#0284c7" stroke-width="2"/>' +
        '<path d="M24 40 a36 24 0 0 1 72 0 q-36 10 -72 0Z" fill="#c98a4b" stroke="#92600f" stroke-width="2"/>' + dots(7, '#7c3f16', 41, 1.8, 2.6) + '<circle cx="60" cy="24" r="4" fill="#e11d48"/></svg>';
      case 'waffle': return '<svg viewBox="0 0 120 100"><ellipse cx="60" cy="93" rx="40" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<rect x="24" y="26" width="72" height="58" rx="12" fill="#e0a24a" stroke="#92600f" stroke-width="2"/>' +
        '<path d="M40 28 v54 M56 27 v56 M72 27 v54 M26 42 h68 M25 58 h70" stroke="#b97f36" stroke-width="3"/>' +
        '<rect x="50" y="18" width="20" height="12" rx="3" fill="#fde68a" stroke="#d97706" transform="rotate(-8 60 24)"/>' +
        '<path d="M36 34 q6 4 4 8 q-6 -1 -7 -6 q1 -4 3 -2Z" fill="#7dd3fc"/></svg>';
      case 'pancakes': return '<svg viewBox="0 0 120 104"><ellipse cx="60" cy="97" rx="44" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<ellipse cx="60" cy="86" rx="44" ry="10" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.8"/>' +
        '<ellipse cx="60" cy="76" rx="38" ry="12" fill="#e8b36a" stroke="#92600f" stroke-width="1.8"/>' +
        '<ellipse cx="60" cy="62" rx="36" ry="12" fill="#eec27f" stroke="#92600f" stroke-width="1.8"/>' +
        '<ellipse cx="60" cy="48" rx="33" ry="12" fill="#f2cf8f" stroke="#92600f" stroke-width="1.8"/>' +
        '<path d="M52 34 q8 -6 16 0 q-8 5 -16 0Z" fill="#fde68a" stroke="#d97706"/>' +
        '<path d="M44 46 q-4 10 2 16 q3 -8 0 -16Z M66 44 q5 9 1 16 q-4 -7 -1 -16Z" fill="#b45309"/>' +
        '<circle cx="84" cy="80" r="5" fill="#3b82f6"/><circle cx="38" cy="82" r="4.4" fill="#e11d48"/></svg>';
      case 'omelette': return foodArt('nimroo');
      case 'biryani': return plateArt('<ellipse cx="60" cy="56" rx="32" ry="15" fill="#e8a33d" stroke="#b97a1e"/>' + dots(12, '#f7c948', 37, 2, 3) + dots(6, '#dc2626', 73, 1.8, 2.6) + '<rect x="52" y="40" width="15" height="10" rx="4" fill="#a16207" transform="rotate(-14 59 45)"/><path d="M44 46 q-5 -8 1 -12 M72 44 q5 -8 -1 -12" stroke="#166534" stroke-width="2.2" fill="none"/>');
      case 'zereshk': return plateArt('<ellipse cx="58" cy="56" rx="30" ry="13" fill="#fff7e0" stroke="#e5d9b8"/>' + dots(9, '#dc2626', 27, 1.8, 2.6) + '<rect x="64" y="40" width="15" height="11" rx="5" fill="#a16207" transform="rotate(12 71 45)"/><circle cx="70" cy="42" r="2.4" fill="#f7c948"/>');
      case 'istanbuli': return plateArt('<ellipse cx="60" cy="56" rx="30" ry="13" fill="#f3c08a" stroke="#d99a4e"/>' + dots(8, '#e88b5a', 41, 2.2, 3.2) + '<rect x="48" y="47" width="9" height="7" rx="2" fill="#f7d774" transform="rotate(18 52 50)"/><rect x="68" y="50" width="9" height="7" rx="2" fill="#f7d774" transform="rotate(-14 72 53)"/>');
      case 'adaspolo': return plateArt('<ellipse cx="60" cy="56" rx="30" ry="13" fill="#f3e5c8" stroke="#d9bd8a"/>' + dots(14, '#a16207', 53, 1.7, 2.5) + dots(6, '#7c2d12', 79, 1.8, 2.4));
      case 'friedRice': return plateArt('<ellipse cx="60" cy="56" rx="30" ry="13" fill="#f0e0b8" stroke="#d9bd8a"/>' + dots(8, '#fb923c', 31, 2, 3) + dots(7, '#22c55e', 67, 1.8, 2.6) + dots(5, '#dc2626', 89, 1.8, 2.5));
      case 'tahchin': return '<svg viewBox="0 0 120 100"><ellipse cx="60" cy="93" rx="42" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M22 78 a38 30 0 0 1 76 0 q-38 14 -76 0Z" fill="#e8a33d" stroke="#92600f" stroke-width="2"/>' +
        '<path d="M28 70 a32 24 0 0 1 64 0 q-32 10 -64 0Z" fill="#f2c14e"/>' + dots(9, '#dc2626', 43, 1.8, 2.6) +
        '<rect x="52" y="40" width="16" height="11" rx="5" fill="#a16207" transform="rotate(-10 60 45)"/><path d="M48 44 q-6 -7 0 -11 M72 42 q6 -7 0 -11" stroke="#166534" stroke-width="2.2" fill="none"/></svg>';
      case 'tiramisu': return plateArt('<rect x="34" y="42" width="52" height="13" rx="3" fill="#8a5a2b"/><rect x="34" y="53" width="52" height="10" rx="2" fill="#fdf6ec"/><rect x="34" y="61" width="52" height="6" rx="2" fill="#c99b62"/><path d="M34 42 h52 v5 h-52Z" fill="#5b3413"/>' + dots(7, '#8a5a2b', 61, 1.2, 1.9));
      case 'salmon': return plateArt('<path d="M30 44 q30 -12 60 0 q6 3 4 10 q-3 14 -34 14 q-28 0 -34 -13 q-2 -8 4 -11Z" fill="#fb8a6b" stroke="#c2410c" stroke-width="1.8"/>' +
        '<path d="M44 42 q-2 12 2 22 M60 40 q-2 14 2 26 M76 42 q-2 12 2 20" stroke="#fed7c8" stroke-width="3.4" fill="none"/>' +
        '<path d="M88 62 a10 10 0 0 0 10 -10 a12 12 0 0 1 -12 12Z" fill="#fde68a" stroke="#d97706"/></svg>');
      case 'shrimp': return plateArt('<g fill="#f59e0b" stroke="#92400e" stroke-width="1.6"><path d="M36 60 q-6 -14 8 -18 q12 -3 16 8 q-8 12 -24 10Z"/><path d="M58 54 q2 -14 16 -14 q12 1 12 12 q-10 10 -28 2Z"/><path d="M48 68 q6 -12 20 -10 q10 2 8 11 q-13 7 -26 -2Z"/></g><path d="M52 44 l-6 -8 M84 46 l4 -8" stroke="#92400e" stroke-width="2"/>');
      case 'tempura': return plateArt('<g fill="#f2c14e" stroke="#b45309" stroke-width="1.5"><path d="M38 58 q-4 -12 8 -16 q12 -3 15 8 q-8 10 -23 8Z"/><path d="M62 52 q4 -13 16 -12 q11 1 10 12 q-12 8 -26 0Z"/><path d="M52 66 q6 -11 18 -9 q10 2 8 11 q-13 7 -26 -2Z"/></g>');
      case 'milkshake': return '<svg viewBox="0 0 96 112"><ellipse cx="48" cy="105" rx="28" ry="5" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M58 6 L50 30" stroke="#ec4899" stroke-width="5" stroke-linecap="round"/>' +
        '<path d="M24 30 h48 l-4 66 a5 5 0 0 1 -5 5 H33 a5 5 0 0 1 -5 -5 Z" fill="#f9a8d4" stroke="#be185d" stroke-width="2"/>' +
        '<path d="M26 28 q4 -12 12 -10 q2 -7 10 -7 q12 0 14 9 q8 1 8 8 q-22 6 -44 0Z" fill="#ffffff" stroke="#f9a8d4"/>' +
        '<circle cx="48" cy="6" r="5" fill="#e11d48"/><circle cx="52" cy="2" r="2" fill="#16a34a"/>' +
        '<circle cx="40" cy="56" r="2.4" fill="#fecdd3"/><circle cx="56" cy="70" r="2" fill="#fecdd3"/></svg>';
      case 'smoothie': return glassArt(id, '#fda4af', '#be185d', false, true);
      case 'latte': case 'cappuccino': return foodArt('coffee');
      case 'faloodeh': return glassArt(id, '#fef9ec', '#fdeeda', false, false).replace('</svg>', '<path d="M36 40 q12 8 24 0 M38 52 q10 7 20 0" stroke="#ffffff" stroke-width="2.2" fill="none"/><circle cx="48" cy="34" r="2.4" fill="#f9a8d4"/></svg>');
      case 'icecream': return '<svg viewBox="0 0 96 112"><ellipse cx="48" cy="105" rx="26" ry="5" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M28 44 h40 l-20 56Z" fill="#e8a33d" stroke="#92600f" stroke-width="2"/><path d="M34 56 l28 0 M38 68 l22 0" stroke="#b97f36" stroke-width="2.4"/>' +
        '<circle cx="48" cy="36" r="19" fill="#f9a8d4" stroke="#be185d" stroke-width="1.8"/><circle cx="38" cy="28" r="3" fill="#fecdd3"/><circle cx="52" cy="24" r="2.4" fill="#fecdd3"/>' +
        '<circle cx="48" cy="14" r="5.4" fill="#e11d48"/><path d="M50 10 q3 -5 7 -5" stroke="#16a34a" stroke-width="2" fill="none"/></svg>';
      case 'cookie': return plateArt('<circle cx="46" cy="56" r="15" fill="#d99a4e" stroke="#92600f" stroke-width="1.8"/><circle cx="72" cy="58" r="14" fill="#e8a33d" stroke="#92600f" stroke-width="1.8"/>' + dots(6, '#451a03', 71, 2, 2.8) + '<circle cx="42" cy="52" r="2.6" fill="#451a03"/><circle cx="52" cy="60" r="2.3" fill="#451a03"/><circle cx="46" cy="62" r="2.1" fill="#451a03"/>');
      case 'kimchi': return bowlArt(id, '#c92a1d', '#8f1d12', '<path d="M34 46 q8 -4 14 1 M54 42 q8 -4 14 1 M66 50 q8 -4 14 1" stroke="#f3b8a0" stroke-width="2.6" fill="none"/>' + dots(6, '#fde68a', 41, 1.6, 2.2));
      case 'sholezard': return bowlArt(id, '#f7d774', '#d9a441', '<rect x="44" y="43" width="9" height="3" rx="1.5" fill="#65a30d" transform="rotate(-24 48 44)"/><rect x="64" y="45" width="9" height="3" rx="1.5" fill="#65a30d" transform="rotate(20 68 46)"/>' + dots(6, '#dc2626', 83, 1.6, 2.2) + dots(5, '#16a34a', 97, 1.4, 2));
      case 'chapati': return plateArt('<circle cx="60" cy="56" r="24" fill="#ecd9ae" stroke="#b08a4f" stroke-width="1.8"/>' + dots(8, '#c99b62', 37, 1.8, 2.8) + '<circle cx="52" cy="48" r="3" fill="#b45309" opacity=".55"/><circle cx="70" cy="62" r="3.6" fill="#b45309" opacity=".5"/>');
      case 'toast': return '<svg viewBox="0 0 120 100"><ellipse cx="60" cy="93" rx="40" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M28 84 V44 a32 24 0 0 1 64 0 v40 Z" fill="#e8a33d" stroke="#92600f" stroke-width="2"/>' +
        '<path d="M36 82 V46 a24 17 0 0 1 48 0 v36Z" fill="#f6e3ba"/>' +
        '<rect x="48" y="34" width="24" height="10" rx="3" fill="#fde68a" stroke="#d97706" transform="rotate(-10 60 39)"/></svg>';
      case 'donerwrap': return '<svg viewBox="0 0 120 104"><ellipse cx="60" cy="97" rx="40" ry="6" fill="rgba(0,0,0,.28)"/>' +
        '<path d="M28 30 h64 l-8 58 a8 8 0 0 1 -8 7 H44 a8 8 0 0 1 -8 -7Z" fill="#f0dcae" stroke="#b08a4f" stroke-width="2"/>' +
        '<path d="M28 30 h64 v9 h-64Z" fill="#e2c078"/>' +
        '<path d="M36 24 q6 -10 12 -2 q6 -8 12 -1 q6 -7 12 0 q8 -4 12 3 l-2 8 h-48Z" fill="#a16207"/>' +
        '<path d="M38 52 q10 5 6 11 M58 50 q10 5 6 12 M78 52 q10 5 6 11" stroke="#b97f36" stroke-width="2" fill="none"/></svg>';
      case 'baklava': return plateArt('<g fill="#e8a33d" stroke="#92600f"><path d="M36 58 l12 -16 12 16z"/><path d="M54 54 l12 -16 12 16z"/><path d="M72 58 l12 -16 12 16z"/><path d="M45 64 l12 -14 12 14z"/><path d="M64 64 l12 -14 12 14z"/></g>' + dots(8, '#65a30d', 41, 1.4, 2) + '<path d="M38 50 q22 -8 44 0" stroke="#b97f36" stroke-width="2.4" fill="none"/>');
      case 'donut': return '<svg viewBox="0 0 120 104"><ellipse cx="60" cy="96" rx="40" ry="6" fill="rgba(0,0,0,.28)"/><circle cx="60" cy="56" r="34" fill="#e8b36a" stroke="#92600f" stroke-width="2"/><circle cx="60" cy="56" r="13" fill="#fff7e8" stroke="#92600f" stroke-width="2"/><path d="M28 48 a34 34 0 0 1 64 0 q-8 12 -20 6 q-12 8 -24 0 q-12 6 -20 -6Z" fill="#f472b6"/>' + dots(10, '#ffffff', 35, 1.5, 2.2) + dots(6, '#38bdf8', 83, 1.5, 2.2) + dots(5, '#facc15', 63, 1.5, 2.2) + '</svg>';
      case 'cheesecake': return plateArt('<path d="M30 60 L60 60 L46 40Z" fill="#fff7e8"/><path d="M60 60 L90 60 L74 40Z" fill="#fdeecf"/><path d="M42 46 q3 8 4 12 M62 44 q2 8 2 14" stroke="#f3d9a4" stroke-width="2" fill="none"/><circle cx="60" cy="38" r="5" fill="#e11d48"/><path d="M62 34 q4 -5 8 -4" stroke="#16a34a" stroke-width="2" fill="none"/>');
      case 'popcorn': return bowlArt(id, '#ffffff', '#cbd5e1', '<g fill="#fffdf5" stroke="#e2e8f0"><circle cx="38" cy="44" r="7"/><circle cx="54" cy="38" r="8"/><circle cx="70" cy="40" r="7.4"/><circle cx="84" cy="46" r="6.6"/><circle cx="62" cy="48" r="7"/></g><circle cx="50" cy="40" r="2.4" fill="#f59e0b"/><circle cx="76" cy="44" r="2.2" fill="#f59e0b"/>');
      case 'puffak': return bowlArt(id, '#fb923c', '#c2410c', '<g fill="#fdba74" stroke="#ea580c"><rect x="34" y="40" width="18" height="6" rx="3" transform="rotate(-18 43 43)"/><rect x="56" y="38" width="18" height="6" rx="3" transform="rotate(12 65 41)"/><rect x="46" y="48" width="18" height="6" rx="3" transform="rotate(-6 55 51)"/><rect x="66" y="48" width="16" height="6" rx="3" transform="rotate(24 74 51)"/></g>');
      case 'anar': return '<svg viewBox="0 0 120 104"><ellipse cx="60" cy="96" rx="38" ry="6" fill="rgba(0,0,0,.28)"/><path d="M26 52 a34 32 0 0 0 68 0 q-14 12 -34 12 q-20 0 -34 -12Z" fill="#b91c1c" stroke="#7f1d1d" stroke-width="2"/>' + dots(14, '#fb7185', 21, 2.2, 3.2) + dots(8, '#fecdd3', 67, 1.6, 2.4) + '<path d="M54 22 q2 -8 10 -10 l2 8 q-8 4 -12 2Z" fill="#92400e"/><path d="M56 20 q-6 -8 -14 -6 q6 8 14 6Z" fill="#65a30d"/></svg>';
      case 'watermelon': return '<svg viewBox="0 0 120 104"><ellipse cx="60" cy="96" rx="42" ry="6" fill="rgba(0,0,0,.28)"/><path d="M18 36 a46 40 0 0 0 84 0Z" fill="#166534"/><path d="M24 36 a40 34 0 0 0 72 0Z" fill="#f8fafc"/><path d="M28 36 a36 30 0 0 0 64 0Z" fill="#ef4444"/>' + dots(8, '#1f2937', 41, 1.5, 2.1) + '</svg>';
      case 'dolmeh': return plateArt('<g fill="#65a30d" stroke="#3f6212"><rect x="30" y="48" width="26" height="13" rx="6" transform="rotate(-8 43 54)"/><rect x="56" y="44" width="26" height="13" rx="6" transform="rotate(6 69 50)"/><rect x="44" y="60" width="26" height="13" rx="6" transform="rotate(-2 57 66)"/></g><path d="M36 52 q7 3 6 6 M66 50 q7 3 6 6 M54 64 q7 3 6 6" stroke="#4d7c0f" stroke-width="2" fill="none"/>');
      case 'kooftehTabrizi': return plateArt('<circle cx="60" cy="56" r="24" fill="#8a4b2a" stroke="#5b3218" stroke-width="2"/><path d="M40 48 q20 -10 40 0 q-20 8 -40 0Z" fill="#d9a441"/>' + dots(7, '#f7c948', 43, 2, 3) + '<circle cx="60" cy="50" r="5" fill="#fde68a" stroke="#d97706"/><path d="M36 66 q24 8 48 0" stroke="#a34d10" stroke-width="2.4" fill="none"/>');
      case 'sirabi': return bowlArt(id, '#f3e2c7', '#c4a46e', '<path d="M36 44 q12 8 24 0 M52 52 q12 8 24 0" stroke="#d9bd8a" stroke-width="3" fill="none"/>' + dots(6, '#b45309', 25, 1.8, 2.6));
      case 'sholeGhalamkar': return bowlArt(id, '#e8d9b8', '#b08a4f', '<path d="M42 46 q18 -6 36 0 q-18 7 -36 0Z" fill="#fbf3dd"/><ellipse cx="60" cy="47" rx="12" ry="4" fill="#d97706" opacity=".7"/>' + dots(7, '#65a30d', 23, 1.5, 2.1));
      case 'eshkeneh': return bowlArt(id, '#f2c14e', '#b97f36', '<g fill="none" stroke="#fef3c7" stroke-width="2.6"><circle cx="46" cy="47" r="7"/><circle cx="66" cy="45" r="6"/><circle cx="56" cy="53" r="5.4"/></g>' + dots(6, '#dc2626', 65, 1.7, 2.4));
      case 'kaleJoosh': return bowlArt(id, '#efe6cf', '#cbb98a', '<path d="M40 48 q20 -6 40 0" stroke="#d9bd8a" stroke-width="3" fill="none"/>' + dots(8, '#8a6a3b', 29, 2.2, 3.2));
      case 'lemonade': return glassArt(id, '#f7e07a', '#ca8a04', false, false).replace('</svg>', '<circle cx="66" cy="30" r="9" fill="#fef9c3" stroke="#ca8a04" stroke-width="2"/><path d="M66 22 v16 M58 30 h16" stroke="#ca8a04" stroke-width="1.6"/></svg>');
      case 'majoon': return glassArt(id, '#f9a8d4', '#be185d', true, false).replace('</svg>', '<g fill="#fef3c7" stroke="#d97706"><circle cx="36" cy="52" r="5"/><circle cx="58" cy="62" r="5"/></g>' + dots(6, '#92400e', 67, 1.7, 2.4) + '</svg>');
      case 'halvaShekri': return plateArt('<rect x="34" y="42" width="52" height="26" rx="6" fill="#f3e5c8" stroke="#c99b62" stroke-width="2"/>' + dots(10, '#65a30d', 37, 1.6, 2.4) + '<path d="M40 60 q20 5 40 0" stroke="#d9bd8a" stroke-width="2.4" fill="none"/>');
      case 'gaz': return plateArt('<g fill="#fffdf5" stroke="#d9bd8a"><rect x="32" y="44" width="22" height="18" rx="4" transform="rotate(-6 43 53)"/><rect x="56" y="42" width="22" height="18" rx="4" transform="rotate(5 67 51)"/><rect x="44" y="60" width="22" height="18" rx="4" transform="rotate(-2 55 69)"/></g>' + dots(7, '#65a30d', 79, 1.5, 2.1));
      case 'cake': return cakeArt(0);
      case 'angur': return '<svg viewBox="0 0 130 122"><ellipse cx="65" cy="110" rx="40" ry="6" fill="rgba(0,0,0,.25)"/><path d="M65 22 q5 -12 16 -14 l3 12 q-11 7 -19 2Z" fill="#92400e"/><path d="M66 20 q-16 -12 -27 -3 q13 11 27 3Z" fill="#22c55e" stroke="#15803d" stroke-width="1.6"/><g fill="#8b5cf6" stroke="#5b21b6" stroke-width="2"><circle cx="42" cy="46" r="13"/><circle cx="65" cy="40" r="13"/><circle cx="88" cy="46" r="13"/><circle cx="38" cy="68" r="13"/><circle cx="61" cy="64" r="14"/><circle cx="85" cy="68" r="13"/><circle cx="48" cy="88" r="13"/><circle cx="72" cy="88" r="13"/><circle cx="60" cy="104" r="11"/></g><g fill="#ddd6fe"><circle cx="57" cy="60" r="3.4"/><circle cx="44" cy="42" r="3"/><circle cx="83" cy="64" r="3"/></g></svg>';
      case 'strawberry': return '<svg viewBox="0 0 130 122"><ellipse cx="65" cy="110" rx="40" ry="6" fill="rgba(0,0,0,.25)"/><path d="M65 108 q-34 -24 -31 -50 q3 -20 23 -20 q8 0 8 8 q0 -8 8 -8 q20 0 23 20 q3 26 -31 50Z" fill="#e11d48" stroke="#881337" stroke-width="2.4"/><path d="M38 40 l10 -13 l8 10 l9 -15 l9 15 l8 -10 l10 13 q-27 9 -54 0Z" fill="#22c55e" stroke="#15803d" stroke-width="1.6"/><g fill="#fecdd3"><circle cx="50" cy="62" r="2.6"/><circle cx="65" cy="72" r="2.6"/><circle cx="80" cy="62" r="2.6"/><circle cx="56" cy="86" r="2.6"/><circle cx="74" cy="88" r="2.6"/><circle cx="65" cy="54" r="2.6"/><circle cx="47" cy="78" r="2.3"/><circle cx="83" cy="78" r="2.3"/></g></svg>';
      case 'pineapple': return '<svg viewBox="0 0 130 122"><ellipse cx="65" cy="110" rx="38" ry="6" fill="rgba(0,0,0,.25)"/><g fill="#22c55e" stroke="#15803d" stroke-width="1.8"><path d="M65 6 l-6 26 h12Z"/><path d="M48 12 l-3 24 h12Z"/><path d="M82 12 l3 24 h-12Z"/><path d="M36 22 l1 22 h11Z"/><path d="M94 22 l-1 22 h-11Z"/></g><ellipse cx="65" cy="74" rx="34" ry="38" fill="#facc15" stroke="#a16207" stroke-width="2.6"/><path d="M38 56 q27 14 54 0 M34 74 h62 M38 92 q27 -14 54 0 M50 40 q-10 34 0 68 M65 36 v76 M80 40 q10 34 0 68" stroke="#a16207" stroke-width="1.8" fill="none" opacity=".75"/></svg>';
      case 'kiwi': return '<svg viewBox="0 0 130 122"><ellipse cx="65" cy="110" rx="42" ry="6" fill="rgba(0,0,0,.25)"/><circle cx="65" cy="64" r="44" fill="#92400e" stroke="#451a03" stroke-width="3"/><circle cx="65" cy="64" r="33" fill="#84cc16"/><ellipse cx="65" cy="64" rx="11" ry="14" fill="#fef9c3"/><g fill="#1f2937"><circle cx="65" cy="39" r="2.4"/><circle cx="77" cy="44" r="2.4"/><circle cx="84" cy="56" r="2.4"/><circle cx="85" cy="71" r="2.4"/><circle cx="78" cy="83" r="2.4"/><circle cx="66" cy="89" r="2.4"/><circle cx="54" cy="84" r="2.4"/><circle cx="46" cy="72" r="2.4"/><circle cx="45" cy="57" r="2.4"/><circle cx="52" cy="45" r="2.4"/></g></svg>';
      default:
        if (id === 'joojeh' || id === 'koobideh' || id === 'kababBarg') return skewerArt(id, id === 'joojeh' ? 'joojeh' : id === 'koobideh' ? 'koobideh' : 'barg');
        if ((foodById(id) || {}).kind === 'bowl') return bowlArt(id, '#e8b36a', '#9a6a2a', dots(8, '#fff3d6', 53, 2, 3) + dots(5, '#b45309', 79, 1.8, 2.6));
        if ((foodById(id) || {}).kind === 'cup') return glassArt(id, '#7dd3fc', '#0284c7', true, false);
        if (FRUIT_COLORS[id]) return fruitHeroArt(id);
        if ((foodById(id) || {}).kind === 'spoon') return plateArt('<ellipse cx="60" cy="54" rx="26" ry="12" fill="#fde68a" stroke="#d97706"/>');
        return plateArt('<path d="M32 62 a28 18 0 0 1 56 0Z" fill="#f59e0b" stroke="#92400e" stroke-width="1.8"/>');
    }
  }
  function sqFood(s) { return String(s || '').replace(/\u200C/g, '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, '').toLowerCase(); }
  let nutTab = 'foods'; let fruitQuery = '';
  function setNutTab(t) {
    nutTab = (t === 'fruits') ? 'fruits' : 'foods';
    const pf = $('#nutPanelFoods'), pr = $('#nutPanelFruits');
    if (pf) pf.hidden = nutTab !== 'foods';
    if (pr) pr.hidden = nutTab !== 'fruits';
    const bf = $('#nutTabFoods'), br = $('#nutTabFruits');
    if (bf) bf.classList.toggle('on', nutTab === 'foods');
    if (br) br.classList.toggle('on', nutTab === 'fruits');
    if (nutTab === 'fruits') renderFruitResults();
  }
  function renderFruitResults() {
    const box = $('#fruitResults'); if (!box) return;
    const q = (fruitQuery || '').trim().toLowerCase();
    if (!q) { box.innerHTML = '<p class="muted small">میوهٔ دیگری می‌خواهی؟ اسمش را در جستجوی بالا بنویس (فارسی یا انگلیسی).</p>'; return; }
    const list = FOODS.filter(f => FRUIT_COLORS[f.id] && sqFood(f.name + ' ' + (f.aliases || '')).includes(sqFood(q))).slice(0, 24);
    box.innerHTML = list.length ? list.map(f => '<button type="button" class="food-btn' + (selFood && selFood.id === f.id ? ' sel' : '') + '" data-food="' + f.id + '">' + fruitMini(f.id) + '<b>' + esc(f.name) + '</b><span>' + Store.fn(f.kcal) + ' کالری / ' + esc(f.unit) + '</span><span class="food-mac">پروتئین ' + Store.fn(Math.round(+f.p || 0)) + ' · کرب ' + Store.fn(Math.round(+f.c || 0)) + ' · چربی ' + Store.fn(Math.round(+f.f || 0)) + ' گرم</span></button>').join('') : '<p class="muted small">میوه‌ای با این نام پیدا نشد.</p>';
  }
  function renderFoodResults() {
    const box = $('#foodResults'); if (!box) return;
    const q = foodQuery.trim().toLowerCase();
    const list = !q ? FOOD_POPULAR.map(foodById).filter(f => f && !FRUIT_COLORS[f.id]) : FOODS.filter(f => !FRUIT_COLORS[f.id] && sqFood(f.name + ' ' + (f.aliases || '')).includes(sqFood(q)));
    box.innerHTML = list.length ? list.map(f =>
      '<button type="button" class="food-btn' + (selFood && selFood.id === f.id ? ' sel' : '') + '" data-food="' + f.id + '">' + (FRUIT_COLORS[f.id] ? fruitMini(f.id) : '') + '<b>' + esc(f.name) + '</b><span>' + Store.fn(f.kcal) + ' کالری / ' + esc(f.unit) + '</span><span class="food-mac">پروتئین ' + Store.fn(Math.round(+f.p || 0)) + ' · کرب ' + Store.fn(Math.round(+f.c || 0)) + ' · چربی ' + Store.fn(Math.round(+f.f || 0)) + ' گرم</span></button>'
    ).join('') : '<p class="muted small">غذایی با این نام پیدا نشد؛ املای دیگری را امتحان کن.</p>';
    const qc = $('#foodQuick');
    if (qc) qc.innerHTML = FOOD_POPULAR.map(foodById).filter(f => f && !FRUIT_COLORS[f.id]).map(f => '<button type="button" data-food="' + f.id + '">' + esc(f.name) + '</button>').join('');
    const ff = $('#foodFruits');
    if (ff) {
      const mo = new Date().getMonth();
      const seasonKey = (mo >= 2 && mo <= 4) ? 'spring' : (mo >= 5 && mo <= 7) ? 'summer' : (mo >= 8 && mo <= 10) ? 'autumn' : 'winter';
      const SEASONS = { spring: ['بهار', ['strawberry', 'gojeSabz', 'gilas', 'tootSefid']], summer: ['تابستان', ['watermelon', 'talebi', 'holo', 'angur']], autumn: ['پاییز', ['anar', 'khormaloo', 'mandarin', 'beh']], winter: ['زمستان', ['orange', 'mandarin', 'anar', 'kiwi']] };
      ff.innerHTML = SEASONS[seasonKey][1].map(foodById).filter(Boolean).map(f => '<button type="button" class="food-fruit-card' + (selFood && selFood.id === f.id ? ' sel' : '') + '" data-food="' + f.id + '">' + fruitMini(f.id) + '<b>' + esc(f.name) + '</b><span>' + Store.fn(f.kcal) + ' کالری / ' + esc(f.unit) + '</span><span class="food-mac">پروتئین ' + Store.fn(Math.round(+f.p || 0)) + ' · کرب ' + Store.fn(Math.round(+f.c || 0)) + ' · چربی ' + Store.fn(Math.round(+f.f || 0)) + ' گرم</span></button>').join('');
      const ffc = $('#foodFruitsCount'); if (ffc) ffc.textContent = 'میوه‌های فصل ' + SEASONS[seasonKey][0];
      const fl = $('#fruitLowCal');
      if (fl) fl.innerHTML = FOOD_FRUITS.map(foodById).filter(f => f && f.id !== 'lemon' && f.id !== 'lime').sort((a, b) => a.kcal - b.kcal).slice(0, 6).map(f => '<button type="button" class="lowcal-chip" data-food="' + f.id + '">' + fruitMini(f.id) + '<span>' + esc(f.name) + ' · ' + Store.fn(f.kcal) + '</span></button>').join('');
    }
    renderFruitResults();
  }
  const FRUIT_INFO = {
    apple: { b: 'فیبر بالا؛ کمک به قلب و کنترل قند خون', f: 'سیب شناور می‌ماند چون یک‌چهارم حجمش هواست', s: 'با پوست بخور؛ بیشتر فیبرش در پوست است', v: 'ویتامین C و K، پتاسیم' },
    banana: { b: 'انرژی سریع و پتاسیم برای عضله‌ها', f: 'موز از نظر گیاه‌شناسی توت است!', s: 'قبل یا بعد از ورزش یک عدد عالی است', v: 'ویتامین B6، پتاسیم، C' },
    orange: { b: 'ضد سرماخوردگی و شاداب‌کنندهٔ پوست', f: 'پرتقال وحشی تلخ است؛ شیرینش نتیجهٔ قرن‌ها پیوند است', s: 'صبح یا میان‌وعده یک عدد کامل', v: 'ویتامین C فراوان' },
    watermelon: { b: 'آبرسان قوی و خنک‌کنندهٔ بدن', f: '۹۲ درصد هندوانه آب است', s: 'با کمی نمک یا گلپر، خنک‌تر و خوشمزه‌تر', v: 'ویتامین A و C، لیکوپن' },
    kharboze: { b: 'آبرسان و ملین ملایم', f: 'خربزهٔ مشهدی از معروف‌ترین رقم‌های دنیاست', s: 'میان‌وعدهٔ خنک تابستانی، یک برش', v: 'ویتامین A و C، فولات' },
    talebi: { b: 'آرام‌بخش و آبرسان', f: 'طالبی ایرانی عطر بسیار قوی دارد', s: 'تازه و خنک، به‌جای دسر بعد از غذا', v: 'ویتامین A، C، پتاسیم' },
    anar: { b: 'آنتی‌اکسیدان بالا؛ دوست قلب', f: 'یک انار می‌تواند تا ۶۰۰ دانه داشته باشد', s: 'دانه‌ها را با کمی گلپر و نمک بخور', v: 'ویتامین C و K، فولات' },
    angur: { b: 'انرژی‌زا و سرشار از رسوراترول', f: 'انگور بعد از چیدن دیگر نمی‌رسد', s: 'یک خوشهٔ کامل به‌عنوان میان‌وعده', v: 'ویتامین C و K، B1' },
    gilas: { b: 'کمک به خواب بهتر و ریکاوری عضله', f: 'گیلاس به‌طور طبیعی ملاتونین دارد', s: 'عصرها یک مشت برای خوابی بهتر', v: 'ویتامین C، پتاسیم، ملاتونین' },
    holo: { b: 'آبرسان و مفید برای شفافیت پوست', f: 'هلو از بستگان نزدیک بادام است', s: 'کاملاً رسیده و نرمش را انتخاب کن', v: 'ویتامین A و C، فیبر' },
    strawberry: { b: 'آنتی‌اکسیدان و روشن‌کنندهٔ پوست', f: 'توت‌فرنگی واقعی نیست؛ عضو خانوادهٔ گل رز است', s: 'شسته و تازه، با کمی عسل', v: 'ویتامین C فراوان، منگنز' },
    kiwi: { b: 'تقریباً دو برابر پرتقال ویتامین C دارد', f: 'پوست کیوی هم خوردنی و پر از فیبر است', s: 'نصفش کن و با قاشق بخور', v: 'ویتامین C و K، E' },
    mango: { b: 'پادشاه میوه‌ها؛ انرژی و نشاط', f: 'انبه بیش از ۵۰۰۰ سال در هند کشت می‌شود', s: 'کاملاً رسیده و شیرینش را انتخاب کن', v: 'ویتامین A و C، فولات' },
    mandarin: { b: 'تقویت ایمنی در فصل سرما', f: 'راحت‌ترین میوه برای پوست‌کندن است', s: 'میان‌وعدهٔ سر کار و مدرسه', v: 'ویتامین C، بتاکاروتن' },
    golabi: { b: 'ملین طبیعی و سرشار از فیبر', f: 'گلابی بعد از چیدن در یخچال بهتر می‌رسد', s: 'با پوست و کمی رسیده بخور', v: 'ویتامین C و K، مس' },
    avocado: { b: 'چربی سالم؛ دوست قلب و پوست', f: 'آووکادو یک توت بزرگ با یک دانهٔ درشت است', s: 'با نمک و لیمو یا در سالاد', v: 'ویتامین E و K، فولات، پتاسیم' },
    pineapple: { b: 'کمک به هضم و ضدالتهاب', f: 'آناناس باید روی گیاه برسد؛ بعد از چیدن شیرین‌تر نمی‌شود', s: 'برش تازه، نه کمپوت پرشکر', v: 'ویتامین C، منگنز، بروملین' },
    albaloo: { b: 'خنک‌کننده و کمک به خواب', f: 'آلبالو ترش‌تر از خواهرش گیلاس است', s: 'تازه یا در شربت خنک تابستانی', v: 'ویتامین A و C، ملاتونین' },
    zardaloo: { b: 'سلامت چشم و پوست', f: 'برگهٔ خشکش همان قیسی است', s: 'تازهٔ رسیده یا برگهٔ خشک انرژی‌زا', v: 'ویتامین A فراوان، پتاسیم' },
    shalil: { b: 'همان هلو بدون کرک، پر از فیبر', f: 'شلیل یک جهش طبیعی هلو است', s: 'کمی نارس و ترد هم خوشمزه است', v: 'ویتامین A و C' },
    aloo: { b: 'ملین طبیعی و ضد یبوست', f: 'آلوی خشک همان آلوی بخاراست', s: 'تازه در تابستان، خشک در زمستان', v: 'ویتامین K و A' },
    anjir: { b: 'فیبر و کلسیم بالا؛ سلامت گوارش', f: 'انجیر در واقع گل‌های داخل میوه‌اش است', s: 'تازه یا خشک، همراه گردو', v: 'ویتامین K، کلسیم، منیزیم' },
    khormaloo: { b: 'انرژی‌زا و سرشار از بتاکاروتن', f: 'خرمالوی نارس گس است چون تانن دارد', s: 'کاملاً رسیده و نرم بخور', v: 'ویتامین A و C' },
    grapefruit: { b: 'کمک به کاهش وزن و چربی‌سوزی', f: 'نامش از خوشه‌ای رشد کردنش روی درخت آمده', s: 'نصف عدد قبل از صبحانه', v: 'ویتامین C فراوان، لیکوپن' },
    lemon: { b: 'تقویت ایمنی و ضدعفونی‌کننده', f: 'لیمو قرن‌ها داروی نجات دریانوردان از اسکوربوت بود', s: 'چند قطره در آب ولرم صبحگاهی', v: 'ویتامین C بسیار بالا' },
    lime: { b: 'طعم تازه و آب‌رسانی به غذا', f: 'نوع کوچک‌تر و ترش‌تر لیموترش زرد است', s: 'چند قطره روی سالاد و غذا', v: 'ویتامین C، فولات' },
    limoShirin: { b: 'آرام‌بخش و ضد تشنگی', f: 'برخلاف اسمش ترشی ملایمی دارد', s: 'تازه با کمی نمک در تابستان', v: 'ویتامین C، پتاسیم' },
    narenj: { b: 'عطر و طعم غذا را کامل می‌کند', f: 'آب نارنج جایگزین سنتی آب‌لیمو در سفرهٔ ایرانی است', s: 'روی خورشت و سالاد بریز', v: 'ویتامین C' },
    gojeSabz: { b: 'اشتها‌بازکن و سرشار از ویتامین', f: 'نوبرانهٔ محبوب بهار ایران است', s: 'با نمک، تازه و ترش', v: 'ویتامین C و A' },
    beh: { b: 'مفید برای گلو و معده', f: 'عطر بهِ پخته خانه را پر می‌کند', s: 'کمپوت یا پخته با دارچین', v: 'ویتامین C، پتاسیم، فیبر' },
    tootSefid: { b: 'انرژی‌زا و کمک به خون‌سازی', f: 'توت از میوه‌های اصیل جادهٔ ابریشم است', s: 'تازه در بهار یا خشک در سفرهٔ یلدا', v: 'ویتامین C، آهن، K' },
    shahtut: { b: 'آنتی‌اکسیدان قوی برای حافظه', f: 'رنگ تیره‌اش از آنتوسیانین است', s: 'تازه؛ اگر ترش بود کمی شکر', v: 'ویتامین C و K، منگنز' },
    azgil: { b: 'کمک به گوارش بعد از غذا', f: 'ازگیل باید در کاه «برسد» تا شیرین شود', s: 'کاملاً نرم و خرمایی‌رنگش را بخور', v: 'ویتامین C، پتاسیم، B3' },
    tamashk: { b: 'فیبر بالا و قند کم', f: 'تمشک یک توت نیست؛ خوشه‌ای از ریزمیوه‌هاست', s: 'تازه روی ماست یا در دسر', v: 'ویتامین C و K، فیبر' },
    blueberry: { b: 'بهترین دوست حافظه و مغز', f: 'بلوبری وحشی ریزتر و مغذی‌تر از پرورشی است', s: 'یک مشت روزانه روی صبحانه', v: 'ویتامین K و C، آنتوسیانین' },
    bilberry: { b: 'تقویت بینایی در نور کم', f: 'خلبان‌های جنگ جهانی دوم قره‌قاط می‌خوردند', s: 'تازه یا مربای خانگی', v: 'ویتامین A و C، آنتوسیانین' },
    elderberry: { b: 'تقویت ایمنی در فصل سرماخوردگی', f: 'آقطی در شربت و مربای سنتی جایگاه دارد', s: 'فقط پخته مصرف شود', v: 'ویتامین C و A' },
    cranberry: { b: 'سلامت کلیه و مجاری ادراری', f: 'کرنبری روی آب شناور می‌ماند', s: 'خشک‌شدهٔ شیرین یا آب بدون قند', v: 'ویتامین C، آنتی‌اکسیدان' },
    cornel: { b: 'ترش و اشتها‌آور، سرشار از آنتی‌اکسیدان', f: 'چوب درخت زغال‌اخته از سخت‌ترین چوب‌هاست', s: 'با نمک به‌عنوان مزه', v: 'ویتامین C و A' },
    gooseberry: { b: 'کم‌کالری و پر از فیبر', f: 'پایهٔ پای انگلیسی سنتی است', s: 'تازه یا مربای ترش', v: 'ویتامین C و B5' },
    nargil: { b: 'انرژی و چربی‌های مفید MCT', f: 'آب داخل نارگیل مایعی تقریباً استریل است', s: 'گوشت سفید تازه‌اش عالی است', v: 'پتاسیم، منیزیم' },
    senjed: { b: 'در طب سنتی تقویت‌کنندهٔ استخوان و مفاصل', f: 'از پاییز تا بهار مهمان سفره‌های قدیمی ایرانی است', s: 'خشکشده با پوست بخور', v: 'کلسیم، ویتامین K' },
    onnab: { b: 'آرام‌بخش و کمک به خواب', f: 'عناب خشک ستارهٔ دمنوش‌های سنتی ایران است', s: 'خشک یا تازه، چند عدد در روز', v: 'ویتامین C، پتاسیم' },
    balang: { b: 'از والده‌های مرکبات؛ عطر دارویی', f: 'بالنگ از قدیمی‌ترین مرکبات کشت‌شدهٔ جهان است', s: 'خلال و مربایش عطر خوبی دارد', v: 'ویتامین C' },
    tamarind: { b: 'ترش و اشتها‌آور؛ ملین طبیعی', f: 'خمیر تمرهندی پایهٔ غذاهای جنوب ایران است', s: 'کمی در غذا یا با نمک به‌عنوان مزه', v: 'ویتامین B، پتاسیم، منیزیم' },
    berberis: { b: 'ترش و دوستدار کبد', f: 'زرشک تازه بسیار ترش است؛ بیشتر خشک مصرف می‌شود', s: 'در پلو و خورشت، با کمی شکر متعادلش کن', v: 'ویتامین C، بربرین' },
    gheysi: { b: 'انرژی سفر و سلامت چشم', f: 'قیسی همان برگهٔ خشک زردآلوست', s: 'میان‌وعدهٔ همراه گردو', v: 'ویتامین A فراوان' },
    alooBokhara: { b: 'رفع‌کنندهٔ معروف یبوست', f: 'نامش از شهر بخارا آمده است', s: 'چند عدد خیس‌خورده صبح ناشتا', v: 'ویتامین K، پتاسیم' },
    moiz: { b: 'انرژی و آهن؛ خون‌ساز طبیعی', f: 'مویز همان کشمش سیاهِ درشت است', s: 'با گردو همراه چای عصر', v: 'آهن، پتاسیم، B6' },
    dates: { b: 'انرژی فوری و فیبر بالا', f: 'درخت خرما می‌تواند صدها سال عمر کند', s: 'با گردو یا پنیر، یک میان‌وعدهٔ کامل', v: 'ویتامین B6، پتاسیم، منیزیم' },
    cucumber: { b: 'آبرسان‌ترین خوردنی باغچه', f: '۹۶ درصد خیار آب است', s: 'با نمک و گلپر، خنک و ترد', v: 'ویتامین K، سیلیس برای پوست' },
    tomatoe: { b: 'لیکپن ضدسرطان و دوستدار قلب', f: 'از نظر گیاه‌شناسی یک میوه است', s: 'کاملاً قرمز و رسیده، خام یا پخته', v: 'ویتامین C، لیکوپن، K' }
  };
  function selectFood(id) {
    const f = foodById(id); if (!f) return;
    selFood = f; selQty = 1;
    const hr = new Date().getHours();
    selMeal = hr < 10 ? 'breakfast' : hr < 15 ? 'lunch' : hr < 20 ? 'dinner' : 'snack';
    const pk = $('#foodPicker'); if (pk) pk.hidden = false;
    updatePicker();
    renderFoodResults();
  }
  function updatePicker() {
    const pk = $('#foodPicker'); if (!pk || !selFood) return;
    $('#fpName').textContent = selFood.name;
    $('#fpUnitKcal').textContent = Store.fn(selFood.kcal) + ' کالری / ' + selFood.unit;
    const qi = $('#fpQty'); if (qi) qi.value = selQty;
    const frg = $('#fpRange');
    if (frg) { if (+frg.value !== selQty) frg.value = selQty; frg.style.setProperty('--fill', ((selQty - 1) / 29 * 100).toFixed(1) + '%'); }
    const u = selFood.unit;
    $('#fpQ').textContent = u === 'یک برش' ? 'چند برش خوردی؟' : (u === 'عدد' ? 'چند عدد کامل خوردی؟' : (u === 'نصف عدد' ? 'چند نیمه خوردی؟' : 'چند ' + (/^\d/.test(u) ? 'واحد (' + u + ')' : u) + ' خوردی؟'));
    const fv = $('#foodVisual');
    if (fv) {
      let hero = '', count = '';
      if (selFood.id === 'pizza') { hero = pizzaArt(selQty); count = miniRow('slice', selQty); }
      else if (selFood.id === 'cake') { hero = cakeArt(selQty); count = miniRow('slice', selQty); }
      else {
        hero = foodArt(selFood.id);
        if (FRUIT_COLORS[selFood.id] && selFood.unit !== 'یک برش') { let fh = ''; const showN = Math.min(selQty, 10); for (let i2 = 0; i2 < showN; i2++) fh += fruitMini(selFood.id).replace('<svg', '<svg class="food-unit" style="--i:' + i2 + '"'); count = fh + (selQty > 10 ? '<span class="food-more">+' + Store.faDigits(String(selQty - 10)) + '</span>' : ''); }
        else count = miniRow(selFood.unit === 'یک برش' ? 'slice' : (selFood.kind === 'bowl' ? 'ladle' : selFood.kind), selQty);
      }
      fv.innerHTML = '<div class="food-hero">' + hero + '</div><div class="food-count">' + count + '</div>';
    }
    animateNum($('#fpTotal'), selFood.kcal * selQty);
    const fm = $('#fpMacros');
    if (fm) fm.innerHTML = 'پروتئین <b>' + Store.fn(Math.round((+selFood.p || 0) * selQty)) + '</b> گرم · کربوهیدرات <b>' + Store.fn(Math.round((+selFood.c || 0) * selQty)) + '</b> گرم · چربی <b>' + Store.fn(Math.round((+selFood.f || 0) * selQty)) + '</b> گرم';
    $$('#fpMeals [data-meal]').forEach(b => b.classList.toggle('on', b.dataset.meal === selMeal));
  }
  function renderNutrition() {
    const today = Store.todayISO();
    const nd = $('#nutDate'); if (nd) nd.textContent = Store.faDateShort(today);
    renderWater();
    renderMacros(); renderCustomFoods();
    const meals = (S.meals || []).filter(m => m.date === today);
    const total = meals.reduce((s2, m) => s2 + (+m.kcal || 0), 0);
    const goal = +S.settings.calGoal || 2000;
    const remain = goal - total;
    const pct = Math.min(100, Math.round(total / goal * 100));
    const remEl = $('#nutRemain');
    animateNum(remEl, Math.abs(remain));
    const lbl = $('#nutRemainLbl'); if (lbl) lbl.textContent = remain >= 0 ? 'کالری باقی‌مانده' : 'کالری اضافه مصرف شد';
    const fg = $('#nutRingFg');
    if (fg) { fg.style.strokeDashoffset = (326.7 * (1 - Math.min(1, total / goal))).toFixed(1); fg.style.stroke = remain < 0 ? 'var(--red)' : 'var(--green)'; }
    const gt = $('#nutGoalText');
    if (gt) gt.textContent = Store.fn(total) + ' از ' + Store.fn(goal) + ' کالری مصرف شده (' + Store.fn(pct) + '٪)';
    renderFoodResults();
    if (selFood) updatePicker();
    const MEALS = [['breakfast', 'صبحانه'], ['lunch', 'ناهار'], ['dinner', 'شام'], ['snack', 'میان‌وعده']];
    let dh = '';
    MEALS.forEach(([key, label]) => {
      const rows = meals.filter(m => (m.meal || 'lunch') === key);
      if (!rows.length) return;
      const sub = rows.reduce((s2, m) => s2 + (+m.kcal || 0), 0);
      dh += '<div class="muted small" style="margin:10px 0 5px;font-weight:800">' + label + ' · ' + Store.fn(sub) + ' کالری</div>';
      dh += rows.map(m => '<div class="dp-row"><span class="dp-ic">' + ICON('i-bowl') + '</span><span style="flex:1">' + esc(m.name) + (m.qty ? ' <span class="muted small">(' + Store.fn(m.qty) + ' ' + esc(m.unit || '') + ')</span>' : '') + '</span>' + diaryMacroText(m) + '<b>' + Store.fn(m.kcal) + ' کالری</b><button class="icon-btn" data-cal-del="' + m.id + '" aria-label="حذف غذا"><svg><use href="#i-trash"/></svg></button></div>').join('');
    });
    const dy = $('#nutDiary');
    if (dy) dy.innerHTML = dh || '<p class="muted small">هنوز چیزی ثبت نشده؛ یک غذا انتخاب کن و مقدارش را مشخص کن.</p>';
    renderExercise();
  }
  function woStreak() {
    const days = new Set((S.workouts || []).map(w2 => w2.date));
    let cur = Store.todayISO();
    if (!days.has(cur)) cur = Store.addDaysISO(cur, -1);
    let n = 0, guard = 0;
    while (days.has(cur) && guard++ < 365) { n++; cur = Store.addDaysISO(cur, -1); }
    return n;
  }
  function woSvgArt(type) {
    const skin = '#f2c79b', shirt = '#3b82f6', pants = '#1f2937';
    const ground = '<rect x="0" y="94" width="170" height="4" rx="2" fill="#334155"/>' +
      '<g class="wa-dash" fill="#64748b"><rect x="-10" y="103" width="20" height="4" rx="2"/><rect x="30" y="103" width="20" height="4" rx="2"/><rect x="70" y="103" width="20" height="4" rx="2"/><rect x="110" y="103" width="20" height="4" rx="2"/><rect x="150" y="103" width="20" height="4" rx="2"/><rect x="190" y="103" width="20" height="4" rx="2"/></g>';
    const tree = (x, s) => '<g transform="translate(' + x + ' 0) scale(' + s + ')"><rect x="-2.5" y="66" width="5" height="26" fill="#78350f"/><circle cx="0" cy="52" r="17" fill="#22c55e"/><circle cx="-10" cy="62" r="11" fill="#16a34a"/><circle cx="11" cy="61" r="11" fill="#16a34a"/></g>';
    const person = (bobCls) => '<ellipse class="wa-shadow" cx="85" cy="96" rx="17" ry="3.6" fill="rgba(0,0,0,.3)"/>' +
      '<g class="' + bobCls + '">' +
      '<path class="wa-legb" d="M84 58 L76 76 L79 93" stroke="' + pants + '" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path class="wa-armb" d="M85 41 L74 58" stroke="#2563eb" stroke-width="6" stroke-linecap="round"/>' +
      '<rect x="68" y="36" width="13" height="20" rx="6" fill="#f97316"/>' +
      '<path d="M85 34 L84 58" stroke="' + shirt + '" stroke-width="10" stroke-linecap="round"/>' +
      '<path class="wa-armf" d="M85 41 L96 57" stroke="#2563eb" stroke-width="6" stroke-linecap="round"/>' +
      '<path class="wa-legf" d="M86 58 L95 75 L93 93" stroke="' + pants + '" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="85" cy="25" r="8.5" fill="' + skin + '"/><path d="M77 23 a8.5 8.5 0 0 1 16 -1 q-8 -5 -16 1Z" fill="#451a03"/></g>';
    if (type === 'دویدن') {
      return '<svg viewBox="0 0 170 115" class="wa-run">' + tree(18, .8) + ground + person('wa-runbob') +
        '<g stroke="#93c5fd" stroke-width="3.4" stroke-linecap="round" opacity=".75"><path d="M18 46 h22"/><path d="M8 60 h26"/><path d="M22 74 h18"/></g></svg>';
    }
    if (type === 'دوچرخه‌سواری') {
      const wheel = (cx) => '<g><circle cx="' + cx + '" cy="84" r="17" fill="none" stroke="#111827" stroke-width="4"/>' +
        '<g class="wa-wheel"><path d="M' + (cx - 15) + ' 84 H' + (cx + 15) + ' M' + cx + ' 69 V99 M' + (cx - 10) + ' 74 L' + (cx + 10) + ' 94 M' + (cx + 10) + ' 74 L' + (cx - 10) + ' 94" stroke="#9ca3af" stroke-width="2.4"/></g>' +
        '<circle cx="' + cx + '" cy="84" r="3.4" fill="#374151"/></g>';
      return '<svg viewBox="0 0 170 115">' + ground.replace('wa-dash', 'wa-dash" style="animation-duration:.38s') +
        wheel(44) + wheel(126) +
        '<path d="M44 84 L74 60 L104 60 L126 84 M74 60 L90 84 L104 60 M90 84 L126 84" stroke="#ef4444" stroke-width="4.4" fill="none" stroke-linejoin="round" stroke-linecap="round"/>' +
        '<path d="M68 56 h12 M118 50 l8 -4" stroke="#111827" stroke-width="4" stroke-linecap="round"/>' +
        '<g><path class="wa-pedalf" d="M82 58 L72 76 L90 84" stroke="' + pants + '" stroke-width="6.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path class="wa-pedb" d="M82 58 L94 74 L88 86" stroke="' + pants + '" stroke-width="6.5" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".75"/>' +
        '<g class="wa-crank" style="transform-box:view-box;transform-origin:90px 84px"><path d="M90 84 L104 84 M90 84 L76 84" stroke="#374151" stroke-width="4" stroke-linecap="round"/><circle cx="104" cy="84" r="3" fill="#111827"/><circle cx="76" cy="84" r="3" fill="#111827"/></g>' +
        '<path d="M84 56 L102 38" stroke="' + shirt + '" stroke-width="9" stroke-linecap="round"/>' +
        '<path d="M100 40 L119 52" stroke="#2563eb" stroke-width="5.5" stroke-linecap="round"/>' +
        '<circle cx="84" cy="26" r="8.5" fill="' + skin + '"/><path d="M75 24 a9 9 0 0 1 18 -2 l0 4 h-18Z" fill="#ef4444"/></g></svg>';
    }
    if (type === 'شنا') {
      let waves = '';
      for (let i = 0; i < 2; i++) waves += '<path class="wa-wave1" style="animation-delay:' + (i * .8) + 's" d="M-10 ' + (86 + i * 10) + ' q12 -8 24 0 t24 0 t24 0 t24 0 t24 0 t24 0 t24 0 t24 0" fill="none" stroke="' + (i ? '#0ea5e9' : '#38bdf8') + '" stroke-width="3.4" stroke-linecap="round"/>';
      return '<svg viewBox="0 0 170 115"><rect x="0" y="0" width="170" height="115" fill="#082f49" opacity=".25"/>' + waves +
        '<g><path d="M34 66 Q76 56 112 62" stroke="#0284c7" stroke-width="10" fill="none" stroke-linecap="round"/>' +
        '<g class="wa-swimarm" style="transform-box:view-box;transform-origin:106px 62px"><path d="M106 62 Q122 48 134 60" stroke="' + skin + '" stroke-width="6.5" fill="none" stroke-linecap="round"/></g>' +
        '<circle cx="120" cy="60" r="9" fill="' + skin + '"/><path d="M112 56 a9 9 0 0 1 17 -1 l0 5 h-17Z" fill="#0284c7"/>' +
        '<circle class="wa-steam" cx="128" cy="52" r="3" fill="#e0f2fe"/><circle class="wa-steam s2" cx="140" cy="58" r="2.4" fill="#e0f2fe"/><circle class="wa-steam s3" cx="118" cy="48" r="2" fill="#e0f2fe"/></g></svg>';
    }
    if (type === 'بدنساری') {
      return '<svg viewBox="0 0 170 115">' + ground +
        '<ellipse class="wa-shadow" cx="85" cy="96" rx="18" ry="3.6" fill="rgba(0,0,0,.3)"/>' +
        '<path d="M78 66 L72 92 M94 66 L99 92" stroke="' + pants + '" stroke-width="7.5" stroke-linecap="round"/>' +
        '<rect x="72" y="62" width="26" height="16" rx="6" fill="#111827"/>' +
        '<rect x="74" y="32" width="22" height="34" rx="9" fill="' + shirt + '"/>' +
        '<path d="M75 42 L64 64" stroke="' + skin + '" stroke-width="6.5" stroke-linecap="round"/>' +
        '<g><rect x="52" y="64" width="5" height="16" rx="2" fill="#374151"/><rect x="66" y="64" width="5" height="16" rx="2" fill="#374151"/><rect x="57" y="68" width="13" height="4.6" rx="2.3" fill="#9ca3af"/></g>' +
        '<path d="M95 42 L107 54" stroke="' + skin + '" stroke-width="6.5" stroke-linecap="round"/>' +
        '<g class="wa-curl" style="transform-box:view-box;transform-origin:107px 54px">' +
        '<path d="M107 54 L105 34" stroke="' + skin + '" stroke-width="6.5" stroke-linecap="round"/>' +
        '<rect x="88" y="26" width="6" height="18" rx="2.5" fill="#374151"/><rect x="118" y="26" width="6" height="18" rx="2.5" fill="#374151"/><rect x="94" y="31" width="30" height="5" rx="2.5" fill="#9ca3af"/></g>' +
        '<circle cx="85" cy="22" r="9" fill="' + skin + '"/><path d="M76 20 a9 9 0 0 1 18 -1 q-9 -5 -18 1Z" fill="#451a03"/></svg>';
    }
    if (type === 'یوگا') {
      return '<svg viewBox="0 0 170 115"><ellipse cx="85" cy="104" rx="46" ry="5" fill="rgba(0,0,0,.28)"/>' +
        '<circle cx="85" cy="58" r="34" fill="#fde68a" opacity=".85"/>' +
        '<rect x="44" y="90" width="82" height="9" rx="4.5" fill="#8b5cf6"/>' +
        '<g class="wa-breath"><circle cx="85" cy="32" r="9" fill="' + skin + '"/><path d="M85 41 L85 66" stroke="#7c3aed" stroke-width="10" stroke-linecap="round"/>' +
        '<path d="M85 48 L64 68 M85 48 L106 68" stroke="#8b5cf6" stroke-width="6.5" stroke-linecap="round"/></g>' +
        '<path d="M58 86 Q85 72 112 86" stroke="' + pants + '" stroke-width="9" fill="none" stroke-linecap="round"/>' +
        '<ellipse cx="62" cy="86" rx="7" ry="4" fill="#f59e0b" transform="rotate(-18 62 86)"/><ellipse cx="108" cy="86" rx="7" ry="4" fill="#f59e0b" transform="rotate(18 108 86)"/>' +
        '<path d="M76 18 a9 9 0 0 1 18 0 q-9 -4 -18 0Z" fill="#451a03"/></svg>';
    }
    if (type === 'طناب زدن') {
      return '<svg viewBox="0 0 170 115">' + ground +
        '<g class="wa-rope" style="transform-box:view-box;transform-origin:85px 64px"><path d="M60 62 A26 26 0 0 1 110 62" fill="none" stroke="#f59e0b" stroke-width="4" stroke-linecap="round"/></g>' +
        '<ellipse class="wa-shadow" cx="85" cy="97" rx="16" ry="3.4" fill="rgba(0,0,0,.3)"/>' +
        '<g class="wa-bob"><circle cx="85" cy="26" r="8.5" fill="' + skin + '"/><path d="M77 24 a8.5 8.5 0 0 1 16 -1 q-8 -5 -16 1Z" fill="#451a03"/>' +
        '<path d="M85 35 L85 60" stroke="' + shirt + '" stroke-width="10" stroke-linecap="round"/>' +
        '<path d="M85 42 L66 58 M85 42 L104 58" stroke="#2563eb" stroke-width="6" stroke-linecap="round"/>' +
        '<path d="M80 60 L78 84 M90 60 L93 84" stroke="' + pants + '" stroke-width="7" stroke-linecap="round"/>' +
        '<ellipse cx="77" cy="88" rx="6" ry="3.4" fill="#ef4444"/><ellipse cx="94" cy="88" rx="6" ry="3.4" fill="#ef4444"/></g></svg>';
    }
    if (type === 'فوتبال') {
      return '<svg viewBox="0 0 170 115">' + ground +
        '<path d="M8 94 V40 M8 40 H44 M44 40 V62" stroke="#f8fafc" stroke-width="4" fill="none" stroke-linecap="round"/>' +
        '<ellipse class="wa-shadow" cx="70" cy="96" rx="15" ry="3.4" fill="rgba(0,0,0,.3)"/>' +
        '<circle cx="85" cy="24" r="8.5" fill="' + skin + '"/><path d="M77 22 a8.5 8.5 0 0 1 16 -1 q-8 -5 -16 1Z" fill="#451a03"/>' +
        '<path d="M83 33 L78 56" stroke="#dc2626" stroke-width="10" stroke-linecap="round"/>' +
        '<path d="M80 40 L66 54 M81 40 L94 52" stroke="#dc2626" stroke-width="6" stroke-linecap="round"/>' +
        '<path d="M78 56 L74 76 L76 93" stroke="#f8fafc" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path class="wa-legf" d="M80 56 L96 70 L112 66" stroke="#f8fafc" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<g class="wa-ball"><circle cx="128" cy="86" r="11" fill="#ffffff" stroke="#111827" stroke-width="2"/><path d="M128 79 l4 5 -6 3 -5 -3 3 -5Z" fill="#111827"/><circle cx="120" cy="92" r="2.6" fill="#111827"/><circle cx="136" cy="91" r="2.6" fill="#111827"/></g></svg>';
    }
    if (type === 'کوهنوردی') {
      return '<svg viewBox="0 0 170 115"><circle cx="140" cy="22" r="10" fill="#fde047"/>' +
        '<ellipse cx="34" cy="24" rx="14" ry="6" fill="#ffffff" opacity=".85"/><ellipse cx="46" cy="20" rx="10" ry="5" fill="#ffffff" opacity=".85"/>' +
        '<polygon points="0,100 52,34 104,100" fill="#94a3b8" opacity=".65"/>' +
        '<polygon points="52,34 64,48 56,52 48,46 40,52" fill="#ffffff" opacity=".9"/>' +
        '<polygon points="58,100 116,16 170,100" fill="#475569"/>' +
        '<polygon points="116,16 130,32 121,38 112,31 104,38" fill="#ffffff"/>' +
        '<path d="M70 92 q14 -10 22 -20 q7 -9 16 -16" fill="none" stroke="#f8fafc" stroke-width="2.6" stroke-dasharray="5 5" stroke-linecap="round"/>' +
        '<g transform="translate(88 58) scale(.72)"><g class="wa-hikebob"><circle cx="0" cy="-24" r="8" fill="' + skin + '"/><path d="M0 -16 L-2 4" stroke="#f97316" stroke-width="9" stroke-linecap="round"/>' +
        '<rect x="-13" y="-14" width="11" height="16" rx="5" fill="#dc2626"/>' +
        '<path d="M-1 4 L-8 18 L-5 30 M-1 4 L8 16 L6 29" stroke="' + pants + '" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M1 -12 L13 12" stroke="#78350f" stroke-width="3.4" stroke-linecap="round"/></g></g>' +
        '<line x1="116" y1="16" x2="116" y2="0" stroke="#78350f" stroke-width="3"/>' +
        '<path class="wa-flag" d="M116 1 h20 l-5 6 5 6 h-20Z" fill="#ef4444"/></svg>';
    }
    if (type === 'والیبال') {
      return '<svg viewBox="0 0 170 115">' + ground + person('wa-bob') +
        '<path d="M118 28 V94 M118 28 H168 M118 44 H168 M118 60 H168 M118 76 H168 M132 28 V94 M146 28 V94 M160 28 V94" stroke="#e2e8f0" stroke-width="2.2" fill="none" opacity=".9"/>' +
        '<g class="wa-ball"><circle cx="102" cy="24" r="10" fill="#ffffff" stroke="#2563eb" stroke-width="2"/><path d="M94 18 q8 8 16 4 M100 32 q-2 -10 6 -14" stroke="#2563eb" stroke-width="2" fill="none"/></g></svg>';
    }
    if (type === 'بسکتبال') {
      return '<svg viewBox="0 0 170 115">' + ground +
        '<rect x="126" y="6" width="38" height="26" rx="3" fill="#e2e8f0" stroke="#334155" stroke-width="2.4"/><rect x="138" y="14" width="15" height="11" fill="none" stroke="#f97316" stroke-width="2.2"/>' +
        '<ellipse cx="145" cy="36" rx="10" ry="3.2" fill="none" stroke="#f97316" stroke-width="2.4"/><path d="M137 38 l3 12 M145 39 v13 M153 38 l-3 12" stroke="#cbd5e1" stroke-width="1.8"/>' +
        person('wa-runbob') +
        '<path d="M96 50 Q122 16 142 32" stroke="#f59e0b" stroke-width="2.6" stroke-dasharray="4 4" fill="none"/>' +
        '<g class="wa-ball"><circle cx="98" cy="48" r="9" fill="#f97316" stroke="#9a3412" stroke-width="1.8"/><path d="M89 48 h18 M98 39 v18" stroke="#9a3412" stroke-width="1.6"/></g></svg>';
    }
    if (type === 'تنیس') {
      return '<svg viewBox="0 0 170 115">' + ground + person('wa-runbob') +
        '<path d="M96 57 L112 42" stroke="#78350f" stroke-width="4" stroke-linecap="round"/>' +
        '<ellipse cx="121" cy="34" rx="10" ry="13" transform="rotate(35 121 34)" fill="none" stroke="#0f766e" stroke-width="3"/>' +
        '<path d="M114 26 L128 42 M112 36 L130 32 M118 22 L124 44" stroke="#99f6e4" stroke-width="1.4"/>' +
        '<path d="M126 48 Q140 40 148 50" stroke="#a3e635" stroke-width="2.4" stroke-dasharray="4 4" fill="none"/><circle cx="152" cy="54" r="4.5" fill="#bef264"/></svg>';
    }
    if (type === 'بوکس') {
      return '<svg viewBox="0 0 170 115">' + ground + person('wa-bob') +
        '<path d="M85 41 L72 47 M85 41 L99 47" stroke="#f2c79b" stroke-width="6" stroke-linecap="round"/>' +
        '<circle cx="70" cy="46" r="7.5" fill="#ef4444" stroke="#991b1b" stroke-width="2"/><circle cx="101" cy="46" r="7.5" fill="#ef4444" stroke="#991b1b" stroke-width="2"/>' +
        '<path d="M138 8 V34" stroke="#64748b" stroke-width="3"/><rect x="128" y="34" width="20" height="44" rx="9" fill="#334155"/><rect x="128" y="48" width="20" height="5" fill="#f59e0b"/><rect x="128" y="64" width="20" height="5" fill="#f59e0b"/></svg>';
    }
    if (type === 'بدمینتون') {
      return '<svg viewBox="0 0 170 115">' + ground + person('wa-bob') +
        '<path d="M96 57 L108 46" stroke="#78350f" stroke-width="3.4" stroke-linecap="round"/>' +
        '<ellipse cx="115" cy="38" rx="8" ry="11" transform="rotate(35 115 38)" fill="none" stroke="#0ea5e9" stroke-width="2.6"/>' +
        '<path d="M104 44 Q122 18 136 22" stroke="#e2e8f0" stroke-width="2.2" stroke-dasharray="4 4" fill="none"/>' +
        '<g><path d="M138 14 l12 -9 -2 14 -10 3Z" fill="#f8fafc" stroke="#64748b" stroke-width="1.8"/><circle cx="136" cy="24" r="3.2" fill="#f59e0b"/></g></svg>';
    }
    if (type === 'تنیس روی میز') {
      return '<svg viewBox="0 0 170 115">' + ground +
        '<circle cx="46" cy="28" r="8.5" fill="' + skin + '"/><path d="M38 26 a8.5 8.5 0 0 1 16 -1 q-8 -5 -16 1Z" fill="#451a03"/>' +
        '<path d="M47 36 L51 64" stroke="#2563eb" stroke-width="11" stroke-linecap="round"/>' +
        '<path d="M50 44 L80 58" stroke="' + skin + '" stroke-width="6" stroke-linecap="round"/>' +
        '<ellipse cx="88" cy="60" rx="9" ry="11" transform="rotate(-28 88 60)" fill="#dc2626" stroke="#78350f" stroke-width="2"/>' +
        '<rect x="36" y="76" width="118" height="7" rx="3" fill="#2563eb"/><path d="M52 83 v13 M138 83 v13" stroke="#1e40af" stroke-width="5"/>' +
        '<rect x="93" y="58" width="4" height="18" fill="#e2e8f0"/>' +
        '<path d="M96 54 Q118 40 136 52" stroke="#f8fafc" stroke-width="2.2" stroke-dasharray="4 4" fill="none"/><circle cx="140" cy="56" r="4" fill="#ffffff"/></svg>';
    }
    if (type === 'کاراته') {
      return '<svg viewBox="0 0 170 115">' + ground + person('wa-bob') +
        '<rect x="70" y="56" width="28" height="5.5" fill="#111827"/>' +
        '<path d="M85 42 L116 42" stroke="#2563eb" stroke-width="6" stroke-linecap="round"/><circle cx="121" cy="42" r="5.5" fill="' + skin + '"/>' +
        '<rect x="76" y="19" width="18" height="4.4" rx="2.2" fill="#dc2626"/>' +
        '<path d="M128 34 h14 M130 46 h12" stroke="#93c5fd" stroke-width="3" stroke-linecap="round" opacity=".8"/></svg>';
    }
    if (type === 'تکواندو') {
      return '<svg viewBox="0 0 170 115">' + ground +
        '<ellipse class="wa-shadow" cx="82" cy="96" rx="17" ry="3.6" fill="rgba(0,0,0,.3)"/>' +
        '<circle cx="66" cy="24" r="8.5" fill="' + skin + '"/><path d="M58 22 a8.5 8.5 0 0 1 16 -1 q-8 -5 -16 1Z" fill="#111827"/>' +
        '<path d="M68 32 L82 54" stroke="#f8fafc" stroke-width="11" stroke-linecap="round"/>' +
        '<path d="M70 38 L56 50" stroke="' + skin + '" stroke-width="6" stroke-linecap="round"/>' +
        '<path d="M82 54 L80 80 L82 94" stroke="' + pants + '" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M82 54 L106 42 L128 38" stroke="' + pants + '" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<ellipse cx="132" cy="38" rx="7" ry="4" fill="' + skin + '" transform="rotate(-14 132 38)"/>' +
        '<path d="M104 26 a34 34 0 0 1 30 8" stroke="#93c5fd" stroke-width="3" stroke-dasharray="5 5" fill="none" stroke-linecap="round"/></svg>';
    }
    if (type === 'جودو') {
      return '<svg viewBox="0 0 170 115"><rect x="18" y="84" width="134" height="13" rx="6" fill="#2563eb" opacity=".9"/>' +
        '<circle cx="60" cy="32" r="8.5" fill="' + skin + '"/><path d="M68 40 L80 64" stroke="#f8fafc" stroke-width="10" stroke-linecap="round"/>' +
        '<path d="M80 64 L72 86 M80 64 L92 86" stroke="#1f2937" stroke-width="7" fill="none" stroke-linecap="round"/>' +
        '<circle cx="106" cy="34" r="8.5" fill="' + skin + '"/><path d="M100 42 L88 64" stroke="#3b82f6" stroke-width="10" stroke-linecap="round"/>' +
        '<path d="M92 64 L84 86 M92 64 L102 86" stroke="#1f2937" stroke-width="7" fill="none" stroke-linecap="round"/>' +
        '<path d="M68 46 Q84 38 100 46" stroke="' + skin + '" stroke-width="6" fill="none" stroke-linecap="round"/></svg>';
    }
    if (type === 'کشتی') {
      return '<svg viewBox="0 0 170 115"><rect x="20" y="84" width="130" height="13" rx="6" fill="#7f1d1d"/><rect x="28" y="88" width="114" height="5" rx="2.5" fill="#b91c1c"/>' +
        '<circle cx="62" cy="52" r="8.5" fill="' + skin + '"/><path d="M64 60 L74 76" stroke="#dc2626" stroke-width="10" stroke-linecap="round"/>' +
        '<path d="M70 66 L58 84 M76 70 L86 84" stroke="#1f2937" stroke-width="7" fill="none" stroke-linecap="round"/>' +
        '<circle cx="104" cy="54" r="8.5" fill="' + skin + '"/><path d="M102 62 L92 76" stroke="#2563eb" stroke-width="10" stroke-linecap="round"/>' +
        '<path d="M96 68 L108 84 M90 70 L80 84" stroke="#1f2937" stroke-width="7" fill="none" stroke-linecap="round"/>' +
        '<path d="M66 64 Q84 56 100 66" stroke="' + skin + '" stroke-width="6" fill="none" stroke-linecap="round"/></svg>';
    }
    if (type === 'وزنه‌برداری') {
      return '<svg viewBox="0 0 170 115">' + ground + person('wa-bob') +
        '<path d="M85 38 L62 17 M85 38 L108 17" stroke="#2563eb" stroke-width="6" stroke-linecap="round"/>' +
        '<path d="M26 15 H144" stroke="#111827" stroke-width="5" stroke-linecap="round"/>' +
        '<circle cx="36" cy="15" r="11" fill="#dc2626"/><circle cx="50" cy="15" r="8" fill="#374151"/><circle cx="134" cy="15" r="11" fill="#dc2626"/><circle cx="120" cy="15" r="8" fill="#374151"/>' +
        '<circle cx="62" cy="24" r="3.4" fill="#ffffff" opacity=".8"/><circle cx="109" cy="25" r="3" fill="#ffffff" opacity=".8"/></svg>';
    }
    if (type === 'پیلاتس') {
      return '<svg viewBox="0 0 170 115"><circle cx="140" cy="24" r="12" fill="#fde68a" opacity=".8"/>' +
        '<rect x="32" y="92" width="108" height="9" rx="4.5" fill="#ec4899"/>' +
        '<ellipse class="wa-shadow" cx="86" cy="103" rx="30" ry="3.4" fill="rgba(0,0,0,.25)"/>' +
        '<circle cx="50" cy="84" r="8.5" fill="' + skin + '"/><path d="M42 82 a8.5 8.5 0 0 1 16 -1 q-8 -5 -16 1Z" fill="#451a03"/>' +
        '<path d="M56 87 Q84 60 106 76" stroke="#8b5cf6" stroke-width="10" fill="none" stroke-linecap="round"/>' +
        '<path d="M106 76 L122 92" stroke="' + pants + '" stroke-width="7" stroke-linecap="round"/>' +
        '<ellipse cx="126" cy="93" rx="6" ry="3.4" fill="#16a34a"/>' +
        '<path d="M54 90 L88 94" stroke="' + skin + '" stroke-width="5" stroke-linecap="round"/></svg>';
    }
    if (type === 'کراس‌فیت') {
      return '<svg viewBox="0 0 170 115">' + ground + person('wa-runbob') +
        '<rect x="14" y="78" width="36" height="17" rx="3" fill="#f97316"/><rect x="14" y="78" width="36" height="5" fill="#fb923c"/>' +
        '<path d="M124 60 a11 11 0 0 1 22 0" fill="none" stroke="#111827" stroke-width="4.4"/>' +
        '<circle cx="135" cy="76" r="12.5" fill="#111827"/><rect x="126.5" y="70" width="17" height="5" rx="2.4" fill="#f59e0b"/>' +
        '<path d="M20 44 h18 M14 58 h22" stroke="#93c5fd" stroke-width="3.4" stroke-linecap="round" opacity=".8"/></svg>';
    }
    if (type === 'تمرین تناوبی') {
      return '<svg viewBox="0 0 170 115">' + ground + person('wa-runbob') +
        '<circle cx="142" cy="24" r="13" fill="#f8fafc" stroke="#dc2626" stroke-width="3"/><path d="M142 24 V15 M142 24 L149 28" stroke="#111827" stroke-width="2.6" stroke-linecap="round"/>' +
        '<path d="M126 62 a9 9 0 0 1 18 0" fill="none" stroke="#111827" stroke-width="3.6"/><circle cx="135" cy="76" r="10.5" fill="#111827"/>' +
        '<circle class="wa-steam" cx="104" cy="28" r="3" fill="#38bdf8"/><circle class="wa-steam s2" cx="112" cy="38" r="2.4" fill="#38bdf8"/><circle class="wa-steam s3" cx="100" cy="40" r="2" fill="#38bdf8"/></svg>';
    }
    if (type === 'رقص') {
      return '<svg viewBox="0 0 170 115">' + ground + person('wa-bob') +
        '<polygon points="69,57 101,57 114,85 56,85" fill="#ec4899"/>' +
        '<path d="M85 40 L62 24 M85 40 L108 24" stroke="#2563eb" stroke-width="6" stroke-linecap="round"/>' +
        '<g fill="#f8fafc"><ellipse cx="124" cy="36" rx="5.4" ry="3.8" transform="rotate(-20 124 36)"/><path d="M129 34 V16 h7 v4" stroke="#f8fafc" stroke-width="2.6" fill="none"/></g>' +
        '<circle cx="44" cy="28" r="3.4" fill="#fda4af"/><circle cx="52" cy="40" r="2.6" fill="#fda4af"/></svg>';
    }
    if (type === 'سنگنوردی') {
      return '<svg viewBox="0 0 170 115"><polygon points="26,102 62,14 112,102" fill="#64748b"/>' +
        '<polygon points="62,14 74,30 65,35 57,28 50,34" fill="#ffffff" opacity=".9"/>' +
        '<circle cx="52" cy="52" r="3.4" fill="#ef4444"/><circle cx="74" cy="64" r="3.4" fill="#f59e0b"/><circle cx="58" cy="78" r="3.4" fill="#22c55e"/><circle cx="84" cy="84" r="3.4" fill="#38bdf8"/>' +
        '<circle cx="66" cy="46" r="7.5" fill="' + skin + '"/><path d="M66 53 L62 70" stroke="#f97316" stroke-width="8" stroke-linecap="round"/>' +
        '<path d="M64 56 L50 48 M64 60 L80 66" stroke="' + skin + '" stroke-width="5.4" stroke-linecap="round"/>' +
        '<path d="M62 70 L54 84 M62 70 L76 78" stroke="' + pants + '" stroke-width="6" fill="none" stroke-linecap="round"/>' +
        '<path d="M66 42 Q84 62 82 90" stroke="#f8fafc" stroke-width="2.2" stroke-dasharray="4 4" fill="none"/></svg>';
    }
    if (type === 'قایقرانی') {
      let waves2 = '';
      for (let i = 0; i < 2; i++) waves2 += '<path d="M-10 ' + (88 + i * 10) + ' q12 -8 24 0 t24 0 t24 0 t24 0 t24 0 t24 0 t24 0" fill="none" stroke="' + (i ? '#0ea5e9' : '#38bdf8') + '" stroke-width="3.2" stroke-linecap="round"/>';
      return '<svg viewBox="0 0 170 115">' + waves2 +
        '<circle cx="78" cy="42" r="8.5" fill="' + skin + '"/><path d="M70 40 a8.5 8.5 0 0 1 16 -1 q-8 -5 -16 1Z" fill="#451a03"/>' +
        '<path d="M78 50 L84 74" stroke="#2563eb" stroke-width="9" stroke-linecap="round"/>' +
        '<path d="M80 56 L106 72" stroke="' + skin + '" stroke-width="6" stroke-linecap="round"/>' +
        '<path d="M34 80 H138 L126 95 H48Z" fill="#dc2626"/>' +
        '<path d="M106 72 L134 92" stroke="#78350f" stroke-width="4" stroke-linecap="round"/><ellipse cx="137" cy="94" rx="7" ry="3.4" fill="#92400e" transform="rotate(38 137 94)"/></svg>';
    }
    if (type === 'اسکیت') {
      return '<svg viewBox="0 0 170 115">' + ground + person('wa-runbob') +
        '<path d="M66 97 h24 M84 97 h24" stroke="#e2e8f0" stroke-width="3.4" stroke-linecap="round"/>' +
        '<circle cx="70" cy="101" r="2.6" fill="#f59e0b"/><circle cx="80" cy="101" r="2.6" fill="#f59e0b"/><circle cx="90" cy="101" r="2.6" fill="#f59e0b"/><circle cx="102" cy="101" r="2.6" fill="#f59e0b"/>' +
        '<path d="M76 23 a9 9 0 0 1 18 -1 l0 4 h-18Z" fill="#f59e0b"/>' +
        '<path d="M14 44 h24 M8 60 h28 M18 76 h20" stroke="#93c5fd" stroke-width="3.2" stroke-linecap="round" opacity=".8"/></svg>';
    }
    return '<svg viewBox="0 0 170 115" class="wa-walk">' + tree(20, .85) + tree(142, .7) + ground + person('wa-bob') + '</svg>';
  }
  function phoneSvgArt() {
    return '<svg viewBox="0 0 150 104"><defs><linearGradient id="phG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4ade80"/><stop offset="1" stop-color="#16a34a"/></linearGradient></defs>' +
      '<ellipse cx="66" cy="94" rx="36" ry="5" fill="rgba(0,0,0,.28)"/>' +
      '<rect x="30" y="12" width="72" height="72" rx="20" fill="url(#phG)" stroke="#14532d" stroke-width="2"/>' +
      '<path class="wa-ringwave" d="M110 34 a20 20 0 0 1 0 28" fill="none" stroke="#4ade80" stroke-width="4" stroke-linecap="round"/>' +
      '<path class="wa-ringwave" style="animation-delay:.5s" d="M119 26 a30 30 0 0 1 0 44" fill="none" stroke="#4ade80" stroke-width="4" stroke-linecap="round"/>' +
      '<g class="wa-phone"><g transform="translate(47 27) scale(2.4)"><path d="M5 4h4l2 5-2.5 1.5a12 12 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" fill="#ffffff"/></g></g></svg>';
  }
  const WO_IMG_BASE = 'https://raw.githubusercontent.com/mrzfdp/Calculator/arena/5fd40b5e-calculator/personal-dashboard/img/';
  const WO_IMG = { 'پیاده‌روی': 'walk', 'دویدن': 'run', 'دوچرخه‌سواری': 'bike', 'شنا': 'swim', 'بدنساری': 'gym', 'یوگا': 'yoga', 'طناب زدن': 'rope', 'فوتبال': 'football', 'کوهنوردی': 'hike', 'والیبال': 'volleyball', 'بسکتبال': 'basketball', 'تنیس': 'tennis', 'بوکس': 'boxing', 'تکواندو': 'taekwondo', 'کشتی': 'wrestling', 'کاراته': 'karate', 'پیلاتس': 'pilates', 'کراس‌فیت': 'crossfit', 'بدمینتون': 'badminton', 'تنیس روی میز': 'tabletennis', 'جودو': 'judo', 'وزنه‌برداری': 'weightlifting', 'تمرین تناوبی': 'hiit', 'رقص': 'dance', 'سنگنوردی': 'climbing', 'قایقرانی': 'rowing', 'اسکیت': 'skating' };
  function woImgErr(img) {
    const slug = img.dataset.slug;
    if (!img.dataset.fbk && slug) { img.dataset.fbk = '1'; img.src = WO_IMG_BASE + 'wo-' + slug + '.jpg'; return; }
    img.style.display = 'none';
    const nx = img.nextElementSibling;
    if (nx) nx.style.display = 'block';
  }
  window.woImgErr = woImgErr;
  function woArt(type) {
    const slug = WO_IMG[type];
    const male = S.settings.gender === 'male';
    const fb = '<div class="wo-svgwrap"' + (slug ? ' style="display:none"' : '') + '>' + woSvgArt(type) + '</div>';
    const core = slug
      ? '<img class="wo-img" src="' + WO_IMG_BASE + 'wo-' + slug + (male ? '-m' : '') + '.jpg" data-slug="' + slug + '" alt="' + esc(type) + '" loading="lazy" onerror="woImgErr(this)">' + fb
      : fb;
    return '<div class="wo-env" aria-hidden="true"><span class="env-sun"></span><span class="env-cloud c1"></span><span class="env-cloud c2"></span><span class="env-hills"></span><span class="env-waves"></span><span class="env-bub b1"></span><span class="env-bub b2"></span><span class="env-bub b3"></span><span class="env-drop d1"></span><span class="env-drop d2"></span></div>' + '<div class="wo-frame"><div class="wo-char">' + core + '<svg class="wo-prog wo-prog-behindimg" viewBox="0 0 100 100" aria-hidden="true"><circle class="wo-prog-bg" cx="50" cy="50" r="46"/><circle class="wo-prog-sel" cx="50" cy="50" r="46"/><circle class="wo-prog-fg" cx="50" cy="50" r="46"/></svg></div><span class="wo-shadow"></span></div><div class="wo-ground" aria-hidden="true"></div>';
  }
  function phoneArt() {
    return '<div class="wo-frame call-frame"><div class="wo-char">' +
      '<img class="wo-img call-img call-ring" src="' + WO_IMG_BASE + 'call-phone.jpg" alt="" loading="lazy" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'block\'">' +
      '<div class="wo-svgwrap" style="display:none">' + phoneSvgArt() + '</div></div></div>';
  }
  /* ---------- بک‌اند ابری Supabase: احراز هویت + jsonb upsert + Realtime ---------- */
  let cloudLastHash = '', cloudBusy = false, cloudLastPushAt = 0;
  let sbClient = null, sbClientPromise = null, sbRealtimeOn = false;
  function sbNorm(sb) {
    if (!sb) return null;
    const url = String(sb.url || '').trim(), key = String(sb.anonKey || sb.key || '').trim();
    return (url && key) ? { url: url.replace(/\/+$/, ''), key } : null;
  }
  function sbCfg() {
    try { return sbNorm(SUPABASE_CONFIG) || sbNorm(S.settings.sb); } catch (e) { return null; }
  }
  function sbLoadClient() {
    if (sbClient) return Promise.resolve(sbClient);
    if (sbClientPromise) return sbClientPromise;
    const cfg = sbCfg();
    if (!cfg) return Promise.resolve(null);
    sbClientPromise = new Promise(res => {
      const ready = () => {
        try { sbClient = window.supabase.createClient(cfg.url, cfg.key); } catch (e) { sbClient = null; }
        res(sbClient);
      };
      if (window.supabase && window.supabase.createClient) { ready(); return; }
      const sc = document.createElement('script');
      sc.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';
      sc.onload = ready; sc.onerror = () => res(null);
      document.head.appendChild(sc);
    });
    return sbClientPromise;
  }
  function sbPassword(cu) { return 'planner-' + String(cu.passHash || cu.email).replace(/[^a-z0-9]/gi, '').slice(0, 28); }
  function sbEnsureUser(client, cu) {
    return client.auth.getSession().then(({ data }) => {
      if (data && data.session && data.session.user && data.session.user.email === cu.email) return data.session.user;
      const pass = sbPassword(cu);
      return client.auth.signInWithPassword({ email: cu.email, password: pass }).then(r => {
        if (r.data && r.data.user) return r.data.user;
        return client.auth.signUp({ email: cu.email, password: pass }).then(r2 => (r2.data && r2.data.user) || null).catch(() => null);
      }).catch(() => null);
    }).catch(() => null);
  }
  function sbRealtime(client, email) {
    if (!client || sbRealtimeOn || !client.channel) return;
    sbRealtimeOn = true;
    try {
      client.channel('planner-live').on('postgres_changes', { event: '*', schema: 'public', table: 'planner_data', filter: 'user_email=eq.' + email }, payload => {
        if (Date.now() - cloudLastPushAt < 8000) return;
        const remote = payload.new && payload.new.data;
        if (remote && remote.settings && JSON.stringify(remote) !== JSON.stringify(S)) {
          try {
            localStorage.setItem('nimbra.planner.v2.u.' + email.toLowerCase().replace(/[^a-z0-9@._-]/g, '_'), JSON.stringify(remote));
            location.reload();
          } catch (e) {}
        }
      }).subscribe();
    } catch (e) {}
  }
  function cloudPush(force) {
    const cfg = sbCfg(); const cu = Store.currentUser();
    if (!cfg || !cu || cloudBusy) return Promise.resolve(false);
    let dataObj;
    try { dataObj = JSON.parse(JSON.stringify(S)); } catch (e) { return Promise.resolve(false); }
    const body = JSON.stringify({ user_email: cu.email, data: dataObj, updated_at: new Date().toISOString() });
    const h = body.length + ':' + body.slice(0, 240);
    if (!force && h === cloudLastHash) return Promise.resolve(true);
    cloudBusy = true;
    const done = ok => { cloudBusy = false; if (ok) { cloudLastHash = h; cloudLastPushAt = Date.now(); } return ok; };
    return sbLoadClient().then(client => {
      if (!client) throw new Error('no-client');
      return sbEnsureUser(client, cu).then(user => {
        const row = { user_email: cu.email, data: dataObj, updated_at: new Date().toISOString() };
        if (user && user.id) row.user_id = user.id;
        return client.from('planner_data').upsert(row, { onConflict: 'user_email' }).then(r => {
          if (!r.error) sbRealtime(client, cu.email);
          return !r.error;
        });
      });
    }).catch(() => fetch(cfg.url + '/rest/v1/planner_data?on_conflict=user_email', {
      method: 'POST',
      headers: { 'apikey': cfg.key, 'Authorization': 'Bearer ' + cfg.key, 'Content-Type': 'application/json', 'Prefer': 'resolution=merge-duplicates' },
      body: body
    }).then(r => r.ok).catch(() => false)).then(done);
  }
  function cloudPull() {
    const cfg = sbCfg(); const cu = Store.currentUser();
    if (!cfg || !cu) return;
    let pulled = false;
    const applyRemote = remote => {
      if (pulled || !remote || typeof remote !== 'object' || !remote.settings) return;
      const localFresh = !(S.tasks && S.tasks.length) && !(S.projects && S.projects.length) && !(S.workouts && S.workouts.length) && !(S.meals && S.meals.length);
      if (!localFresh) return;
      pulled = true;
      try {
        remote.settings.sb = S.settings.sb;
        localStorage.setItem('nimbra.planner.v2.u.' + cu.email.toLowerCase().replace(/[^a-z0-9@._-]/g, '_'), JSON.stringify(remote));
        location.reload();
      } catch (e) {}
    };
    sbLoadClient().then(client => {
      if (!client) throw new Error('no-client');
      return sbEnsureUser(client, cu).then(() => client.from('planner_data').select('data').eq('user_email', cu.email).maybeSingle())
        .then(r => { if (r && r.data && r.data.data) { sbRealtime(client, cu.email); applyRemote(r.data.data); } });
    }).catch(() => fetch(cfg.url + '/rest/v1/planner_data?user_email=eq.' + encodeURIComponent(cu.email) + '&select=data', {
      headers: { 'apikey': cfg.key, 'Authorization': 'Bearer ' + cfg.key }
    }).then(r => (r.ok ? r.json() : null)).then(rows => { if (rows && rows.length) applyRemote(rows[0].data); }).catch(() => {}));
  }
  setInterval(() => { try { if (sbCfg()) cloudPush(false); } catch (e) {} }, 6000);
  setInterval(() => { try { const el = $('#todayDateLine'); if (el) el.textContent = Store.faDateFull(new Date()) + ' · ' + Store.weekdayFa(new Date()) + ' · ' + new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(new Date()); } catch (e) {} }, 30000);
  /* ---------- پالت فرمان Ctrl+K (الگوی وایرال Linear/Raycast) ---------- */
  let cmdSel = 0, cmdShown = [];
  function cmdAll() {
    const pages = [['today', 'امروز'], ['dayplan', 'برنامه روز'], ['food', 'کالری و تغذیه'], ['workout', 'ورزش'], ['calls', 'تماس‌ها'], ['calendar', 'تقویم'], ['projects', 'پروژه‌ها'], ['habits', 'عادت‌ها و روتین'], ['focus', 'تمرکز'], ['goals', 'اهداف'], ['review', 'مرور و ژورنال'], ['reports', 'گزارش‌ها'], ['archive', 'آرشیو'], ['settings', 'تنظیمات']];
    const items = pages.map(p => ({ label: 'رفتن به «' + p[1] + '»', hint: 'صفحه', run: () => { location.hash = '#/' + p[0]; navigate(); } }));
    items.unshift({ label: 'کار جدید بساز', hint: 'اقدام سریع', run: () => { location.hash = '#/today'; navigate(); const q = $('#quickInput'); if (q) q.focus(); } });
    (S.tasks || []).filter(t => !t.done).slice(0, 40).forEach(t => items.push({ label: t.title, hint: 'کار باز', run: () => { location.hash = '#/today'; navigate(); } }));
    (S.projects || []).slice(0, 10).forEach(p => items.push({ label: 'پروژه: ' + p.name, hint: 'پروژه', run: () => { location.hash = '#/projects'; navigate(); } }));
    return items;
  }
  function cmdRender(q) {
    const list = $('#cmdList'); if (!list) return;
    const needle = String(q || '').trim();
    cmdShown = cmdAll().filter(it => !needle || it.label.indexOf(needle) >= 0).slice(0, 12);
    if (cmdSel >= cmdShown.length) cmdSel = 0;
    list.innerHTML = cmdShown.length ? cmdShown.map((it, i) => '<div class="cmd-item' + (i === cmdSel ? ' sel' : '') + '" data-cmd="' + i + '"><span style="flex:1">' + esc(it.label) + '</span><small class="muted">' + esc(it.hint) + '</small></div>').join('') : '<p class="muted small" style="padding:10px">چیزی پیدا نشد</p>';
    list.querySelectorAll('[data-cmd]').forEach(el => el.addEventListener('click', () => { cmdSel = +el.dataset.cmd; cmdRun(); }));
  }
  function cmdOpen() {
    const w = $('#cmdWrap'); if (!w) return;
    w.hidden = false;
    const inp = $('#cmdInput'); if (inp) { inp.value = ''; inp.focus(); }
    cmdSel = 0; cmdRender('');
  }
  function cmdClose() { const w = $('#cmdWrap'); if (w) w.hidden = true; }
  function cmdRun() {
    const it = cmdShown[cmdSel]; if (!it) return;
    cmdClose();
    try { it.run(); } catch (e) {}
  }
  function bindCmd() {
    const inp = $('#cmdInput'), w = $('#cmdWrap');
    if (!inp || !w) return;
    inp.addEventListener('input', () => { cmdSel = 0; cmdRender(inp.value); });
    inp.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); cmdSel = Math.min(cmdShown.length - 1, cmdSel + 1); cmdRender(inp.value); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); cmdSel = Math.max(0, cmdSel - 1); cmdRender(inp.value); }
      else if (e.key === 'Enter') { e.preventDefault(); cmdRun(); }
      else if (e.key === 'Escape') { e.preventDefault(); cmdClose(); }
    });
    w.addEventListener('click', e => { if (e.target === w) cmdClose(); });
  }
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      const w = $('#cmdWrap');
      if (w && w.hidden) cmdOpen(); else cmdClose();
    }
  });
  bindCmd();
  /* ---------- پیکر ساعت چرخان پرمیوم (جایگزین ساعت ساده مرورگر در همه بخش‌ها) ---------- */
  let tpEl = null, tpState = { h: 8, m: 0, inp: null, btn: null };
  function tpFmt(v) {
    if (!v) return 'انتخاب ساعت';
    const p = String(v).split(':');
    const fa2 = s => String(s || '0').padStart(2, '0').replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]);
    return fa2(p[0]) + ':' + fa2(p[1]);
  }
  function syncTimeBtns() {
    $$('.tp-btn[data-for-time]').forEach(b => {
      const inp = document.getElementById(b.dataset.forTime);
      if (!inp) return;
      const s = b.querySelector('.tp-val');
      if (s) { const t = tpFmt(inp.value); if (s.textContent !== t) s.textContent = t; }
    });
  }
  function enhanceTimeInputs() {
    $$('input[type="time"]').forEach(inp => {
      if (inp.dataset.enhanced || !inp.id) return;
      inp.dataset.enhanced = '1';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tp-btn';
      btn.dataset.forTime = inp.id;
      if (inp.getAttribute('style')) btn.setAttribute('style', inp.getAttribute('style'));
      btn.innerHTML = ICON('i-clock') + '<span class="tp-val">' + esc(tpFmt(inp.value)) + '</span><span class="tp-chev">▾</span>';
      const svgEl = btn.querySelector('svg');
      if (svgEl) svgEl.classList.add('tp-ic');
      inp.parentNode.insertBefore(btn, inp);
      inp.hidden = true;
      btn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); openTimePicker(btn, inp); });
      const lblEl = inp.closest ? inp.closest('label') : null;
      if (lblEl && !lblEl.dataset.tpBound) { lblEl.dataset.tpBound = '1'; lblEl.addEventListener('click', e => { if (e.target === lblEl || e.target.tagName === 'SPAN') { e.preventDefault(); openTimePicker(btn, inp); } }); }
    });
    syncTimeBtns();
    setInterval(syncTimeBtns, 800);
  }
  let tpRot = 0;
  function tpDialSVG(selH) {
    let parts = '';
    for (let h = 0; h < 24; h++) {
      const a = (h * 15 - 90) * Math.PI / 180;
      const nx = (110 + 80 * Math.cos(a)).toFixed(1), ny = (110 + 80 * Math.sin(a)).toFixed(1);
      parts += '<line x1="' + (110 + 95 * Math.cos(a)).toFixed(1) + '" y1="' + (110 + 95 * Math.sin(a)).toFixed(1) + '" x2="' + (110 + 101 * Math.cos(a)).toFixed(1) + '" y2="' + (110 + 101 * Math.sin(a)).toFixed(1) + '" class="tp-tick"/>' +
        '<circle class="tp-dial-sel' + (h === selH ? ' on' : '') + '" data-sel-h="' + h + '" cx="' + nx + '" cy="' + ny + '" r="15"/>' +
        '<text class="tp-dial-num' + (h === selH ? ' on' : '') + '" data-tp-dial-h="' + h + '" x="' + nx + '" y="' + ny + '">' + Store.fn(String(h).padStart(2, '0')) + '</text>';
    }
    return '<svg class="tp-dial" id="tpDial" viewBox="0 0 220 220">' + parts +
      '<line id="tpHand" x1="110" y1="110" x2="110" y2="54" class="tp-hand"/><circle cx="110" cy="110" r="6" class="tp-center"/></svg>';
  }
  function tpOutside(e) {
    if (tpEl && !tpEl.contains(e.target) && !(tpState.btn && tpState.btn.contains(e.target)) && !(e.target && e.target.id === 'tpBackdrop')) closeTimePicker();
  }
  function tpEsc(e) { if (e.key === 'Escape') closeTimePicker(); }
  function closeTimePicker() {
    if (tpEl) { tpEl.remove(); tpEl = null; }
    const bd = document.getElementById('tpBackdrop');
    if (bd) bd.remove();
    document.removeEventListener('mousedown', tpOutside, true);
    document.removeEventListener('keydown', tpEsc, true);
  }
  function openTimePicker(btn, inp) {
    closeTimePicker();
    const cur = String(inp.value || '08:00').split(':');
    tpState = { h: parseInt(cur[0], 10) || 0, m: parseInt(cur[1], 10) || 0, inp, btn };
    tpState.m = Math.min(55, Math.round(tpState.m / 5) * 5);
    tpRot = tpState.h * 15;
    const mins = Array.from({ length: 12 }, (_, i) => i * 5);
    const backdrop = document.createElement('div');
    backdrop.className = 'tp-backdrop';
    backdrop.id = 'tpBackdrop';
    document.body.appendChild(backdrop);
    const panel = document.createElement('div');
    panel.className = 'tp-sheet';
    panel.id = 'tpPanel';
    panel.innerHTML =
      '<div class="tp-grab"></div>' +
      '<div class="tp-head"><b>انتخاب ساعت</b><span class="tp-preview" id="tpPreview"></span><button type="button" class="tp-x" aria-label="بستن">✕</button></div>' +
      tpDialSVG(tpState.h) +
      '<div class="tp-steps"><div class="tp-step-grp"><small>ساعت</small><div><button type="button" class="tp-step-btn" data-tp-step-h="-1" aria-label="ساعت کمتر">−</button><b id="tpStepH">۰</b><button type="button" class="tp-step-btn" data-tp-step-h="1" aria-label="ساعت بیشتر">+</button></div></div><div class="tp-step-grp"><small>دقیقه</small><div><button type="button" class="tp-step-btn" data-tp-step-m="-5" aria-label="دقیقه کمتر">−</button><b id="tpStepM">۰</b><button type="button" class="tp-step-btn" data-tp-step-m="5" aria-label="دقیقه بیشتر">+</button></div></div></div>' +
      '<div class="tp-min-lbl">دقیقه</div>' +
      '<div class="tp-mins" id="tpMins">' + mins.map(v => '<button type="button" class="tp-min-pill' + (v === tpState.m ? ' sel' : '') + '" data-tp-m="' + v + '">' + Store.fn(String(v).padStart(2, '0')) + '</button>').join('') + '</div>' +
      '<div class="tp-presets">' + ['07:00', '08:00', '12:00', '17:00', '21:00'].map(t => '<button type="button" data-tp-preset="' + t + '">' + Store.fn(t) + '</button>').join('') + '<button type="button" data-tp-now>الان</button></div>' +
      '<button type="button" class="primary-btn big tp-ok">تأیید ساعت</button>';
    document.body.appendChild(panel);
    tpEl = panel;
    const hand = panel.querySelector('#tpHand');
    if (hand) hand.style.transform = 'rotate(' + tpRot + 'deg)';
    const preview = () => {
      const f = tpFmt(String(tpState.h).padStart(2, '0') + ':' + String(tpState.m).padStart(2, '0')).split(':');
      const pv = panel.querySelector('#tpPreview');
      if (pv) pv.textContent = f.join(':');
      const sh = panel.querySelector('#tpStepH'), sm = panel.querySelector('#tpStepM');
      if (sh) sh.textContent = f[0]; if (sm) sm.textContent = f[1];
    };
    const setHour = h => {
      tpState.h = ((h % 24) + 24) % 24;
      let target = tpState.h * 15;
      while (target - tpRot > 180) target -= 360;
      while (target - tpRot < -180) target += 360;
      tpRot = target;
      if (hand) hand.style.transform = 'rotate(' + tpRot + 'deg)';
      panel.querySelectorAll('[data-sel-h]').forEach(c => c.classList.toggle('on', +c.dataset.selH === tpState.h));
      panel.querySelectorAll('[data-tp-dial-h]').forEach(c => c.classList.toggle('on', +c.dataset.tpDialH === tpState.h));
      preview();
    };
    const setMin = m => {
      tpState.m = m;
      panel.querySelectorAll('[data-tp-m]').forEach(b => b.classList.toggle('sel', +b.dataset.tpM === tpState.m));
      preview();
    };
    const dial = panel.querySelector('#tpDial');
    const hourFromEvent = e => {
      const r = dial.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let ang = Math.atan2(e.clientY - cy, e.clientX - cx) * 180 / Math.PI + 90;
      ang = ((ang % 360) + 360) % 360;
      return Math.round(ang / 15) % 24;
    };
    let dialDrag = false;
    if (dial) {
      dial.addEventListener('pointerdown', e => { dialDrag = true; try { dial.setPointerCapture(e.pointerId); } catch (err) {} setHour(hourFromEvent(e)); });
      dial.addEventListener('pointermove', e => { if (dialDrag) setHour(hourFromEvent(e)); });
      dial.addEventListener('pointerup', () => { dialDrag = false; });
    }
    panel.querySelectorAll('[data-tp-m]').forEach(b => b.addEventListener('click', () => {
      setMin(+b.dataset.tpM);
      const wrap = panel.querySelector('#tpMins');
      if (wrap) wrap.scrollLeft = Math.max(0, b.offsetLeft - wrap.clientWidth / 2 + b.clientWidth / 2);
    }));
    panel.addEventListener('click', e => {
      const opt = e.target.closest ? e.target.closest('[data-tp-dial-h],[data-tp-preset],[data-tp-now],[data-tp-step-h],[data-tp-step-m],.tp-ok,.tp-x') : null;
      if (!opt) return;
      if (opt.classList.contains('tp-x')) { closeTimePicker(); return; }
      if (opt.dataset.tpStepH !== undefined) { setHour(tpState.h + (+opt.dataset.tpStepH)); return; }
      if (opt.dataset.tpStepM !== undefined) { setMin(Math.max(0, Math.min(55, tpState.m + (+opt.dataset.tpStepM)))); return; }
      if (opt.classList.contains('tp-ok')) {
        inp.value = String(tpState.h).padStart(2, '0') + ':' + String(tpState.m).padStart(2, '0');
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new Event('change', { bubbles: true }));
        syncTimeBtns();
        closeTimePicker();
        return;
      }
      if (opt.dataset.tpNow !== undefined) {
        const now = new Date();
        setHour(now.getHours());
        setMin(Math.min(55, Math.round(now.getMinutes() / 5) * 5));
        return;
      }
      if (opt.dataset.tpPreset) {
        const pp = opt.dataset.tpPreset.split(':');
        setHour(parseInt(pp[0], 10)); setMin(parseInt(pp[1], 10));
        return;
      }
      if (opt.dataset.tpDialH !== undefined) setHour(+opt.dataset.tpDialH);
    });
    backdrop.addEventListener('click', closeTimePicker);
    preview();
    const selPill = panel.querySelector('.tp-min-pill.sel');
    const minsWrap = panel.querySelector('#tpMins');
    if (selPill && minsWrap) minsWrap.scrollLeft = Math.max(0, selPill.offsetLeft - minsWrap.clientWidth / 2 + selPill.clientWidth / 2);
    document.addEventListener('mousedown', tpOutside, true);
    document.addEventListener('keydown', tpEsc, true);
  }
  enhanceTimeInputs();
  /* ================= C25: افزودن هوشمند (+) — تشخیص مقصد و پیشنهاد به کاربر ================= */
  const SA_KINDS = {
    habit: { icon: '🧘', btn: 'افزودن به عادت‌ها', short: 'عادت‌ها', reason: 'به نظر میاد یه عادت تکراریه' },
    goal: { icon: '🎯', btn: 'افزودن به هدف‌ها', short: 'هدف‌ها', reason: 'به نظر میاد یه هدفه' },
    workout: { icon: '🏃', btn: 'ثبت ورزش', short: 'ورزش', reason: 'به نظر میاد ثبت ورزشه' },
    call: { icon: '📞', btn: 'افزودن به تماس‌ها', short: 'تماس‌ها', reason: 'به نظر میاد یه تماسه' },
    water: { icon: '💧', btn: 'یه لیوان آب ثبت کن', short: 'یه لیوان آب', reason: 'آب خوردی؟ ثبتش کن' },
    mood: { icon: '🌙', btn: 'ثبت حس امروز در ژورنال', short: 'ژورنال امروز', reason: 'می‌خوای حس امروزت ثبت بشه؟' },
    food: { icon: '🍽', btn: 'ثبت غذا', short: 'غذا', reason: 'به نظر میاد داری غذا ثبت می‌کنی' },
    complete: { icon: '🏁', btn: 'انجام‌شده علامت بزن', short: 'انجام شد', reason: 'می‌خوای انجام‌شده رو تیک بزنم؟' },
    del: { icon: '🗑', btn: 'حذف کن', short: 'حذف', reason: 'اینو حذف کنم؟' },
    focus: { icon: '🎧', btn: 'شروع تمرکز', short: 'تمرکز', reason: 'یه جلسه تمرکز شروع کنم؟' },
    sleep: { icon: '😴', btn: 'تنظیم ساعت', short: 'خواب/بیداری', reason: 'ساعت خوابت رو تنظیم کنم؟' },
    note: { icon: '📝', btn: 'افزودن به یادداشت امروز', short: 'یادداشت', reason: 'به یادداشت امروز اضافه کنم؟' },
    project: { icon: '📁', btn: 'ساخت پروژه', short: 'پروژه', reason: 'یه پروژه جدیده؟' },
    goto: { icon: '🧭', btn: 'باز کن', short: 'باز کردن بخش', reason: 'این بخشو برات باز کنم؟' },
    search: { icon: '🔎', btn: 'جستجو کن', short: 'جستجو', reason: 'برات جستجو کنم؟' },
    task: { icon: '✅', btn: 'افزودن به کارها', short: 'کارها', reason: 'به‌عنوان یه کار اضافه می‌شه' },
  };
  function saFaDigits(t) { return String(t || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); }
  function saGuessIcon(name) {
    const t = String(name || '');
    if (/آب|نوشیدنی/.test(t)) return '💧';
    if (/مطالعه|کتاب|درس|زبان/.test(t)) return '📚';
    if (/خواب|بیدار/.test(t)) return '🌙';
    if (/غذا|میوه|سبزی|سالاد/.test(t)) return '🍎';
    if (/نوشتن|نویس|ژورنال/.test(t)) return '✍️';
    if (/موسیقی|آهنگ|پیانو|گیتار/.test(t)) return '🎵';
    if (/تمیز|مرتب|خانه/.test(t)) return '🧹';
    if (/یوگا|مدیتیشن|تنفس|آرام/.test(t)) return '🧘';
    if (/کوه|پیاده|دو|دویدن|شنا|دوچرخه/.test(t)) return '🏃';
    if (/ورزش|باشگاه|تمرین|بدنسازی|وزنه/.test(t)) return '💪';
    return '🎯';
  }
  const SA_NUMWORDS = { 'یک': 1, 'یه': 1, 'دو': 2, 'سه': 3, 'چهار': 4, 'پنج': 5, 'شش': 6, 'هفت': 7, 'هشت': 8, 'نه': 9, 'ده': 10, 'یازده': 11, 'دوازده': 12, 'بیست': 20, 'سی': 30, 'چهل': 40, 'پنجاه': 50, 'شصت': 60 };
  function saNorm(s) { return String(s || '').replace(/\u200C/g, '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim(); }
  function nzFa(s) { return String(s || '').replace(/\u200C/g, ' ').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ه').replace(/\s+/g, ' '); }
  function saNumWord(text, unitRe) {
    text = nzFa(text);
    const t = saFaDigits(text);
    let m = t.match(new RegExp('(\\d+(?:\\.\\d+)?)\\s*(?:تا|عدد|دونه|ملاقه|قاشق|لیوان|کاسه|بشقاب|پیمانه)?\\s*(' + unitRe + ')'));
    if (m) return parseFloat(m[1]);
    m = t.match(new RegExp('(^|\\s)(نیم|یک|یه|دو|سه|چهار|پنج|شش|هفت|هشت|نه|ده|یازده|دوازده|بیست|سی|چهل|پنجاه|شصت)\\s+(' + unitRe + ')'));
    if (m) return m[2] === 'نیم' ? 0.5 : SA_NUMWORDS[m[2]];
    return null;
  }
  function saMinutes(text, p) {
    let mins = (p && p.estimateMin) || 0;
    const h = saNumWord(text, 'ساعت'), m = saNumWord(text, 'دقیقه');
    if (h != null || m != null) mins = Math.round((h || 0) * 60 + (m || 0) + (h != null && /و\s*نیم/.test(nzFa(text)) ? 30 : 0));
    else if (!mins && /نیم\s*ساعت/.test(nzFa(text))) mins = 30;
    return mins || 0;
  }
  function saFoodQty(text, foodName) {
    const nt = saNorm(saFaDigits(text)).replace(/ /g, '');
    const esc = saNorm(foodName).replace(/ /g, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    let m = nt.match(new RegExp('(\\d+(?:\\.\\d+)?)(?:تا|عدد|دونه|ملاقه|قاشقغذاخوری|قاشق|لیوان|کاسه|بشقاب|پیمانه)?' + esc));
    if (m) return parseFloat(m[1]);
    m = nt.match(new RegExp('(نیم|یک|یه|دو|سه|چهار|پنج|شش|هفت|هشت|نه|ده)(?:تا)?' + esc));
    if (m) return m[1] === 'نیم' ? 0.5 : SA_NUMWORDS[m[1]];
    if (/نصف/.test(text)) return 0.5;
    return 1;
  }
  function saCore(text, p) {
    let t = nzFa(p.title || text || '').trim();
    t = t.replace(/^(عادت|کار)\s+/, '').replace(/^تماس\s*(با|به)\s*/, '');
    t = t.replace(/\s*(رو|را)?\s*(انجام دادم|انجام شد|تمام کردم|تموم کردم|تیک بزن|کاملش کردم|حذف کن|حذفش کن|پاک کن|بردار|زدی)\s*$/, '').trim();
    t = t.replace(/^(انجام دادم|تمام کردم|تیک بزن|حذف کن)\s*/, '').trim();
    t = t.replace(/\s*(رو|را)\s*$/, '').trim();
    return t;
  }
  function smartClassify(raw) {
    const text = String(raw || '').trim();
    if (!text) return null;
    const p = Store.parseQuickAdd(text, S.projects);
    const numText = saFaDigits(text);
    const nz = nzFa(text);
    const NEG = /(نخورد|نمی\s?خور|نکرد|نمی\s?کن|نکنم|نمی\s?خوام|نمی\s?خواهم|ندارم|نمیاد|نمی\s?تونم|نزدم|نرفتم|نمی\s?خواب|بیدار\s*نمی|قرار\s*نیست)/.test(nz);
    const BUY = /(خرید|بخرم|بخر|میخرم|می\s?خرم)/.test(nz);
    const tzHourNow = () => { try { return (+new Intl.DateTimeFormat('en-GB', { timeZone: S.settings.tz || undefined, hour: '2-digit', hour12: false }).format(new Date())) % 24; } catch (e) { return new Date().getHours(); } };
    const hasDateWord = /فردا|پس\s?فردا|امروز/.test(nz);
    if (!p.start) {
      const tm = numText.match(/(\d{1,2})(?::(\d{2}))?\s*(صبح|صب|ظهر|عصر|شب)/);
      if (tm) { let h = +tm[1]; const mer = tm[3]; if ((mer === 'عصر' || mer === 'شب') && h < 12) h += 12; if ((mer === 'صبح' || mer === 'صب') && h === 12) h = 0; if (h <= 23 && +((tm[2]) || 0) <= 59) p.start = String(h).padStart(2, '0') + ':' + (tm[2] || '00'); }
    }
    const clean = ((p.title || text).trim().replace(/^(مثلا|مثلاً)\s*/, '').replace(/(?:\s+(?:به\s*مدت|و))+\s*$/, '').trim()) || (p.title || text).trim();
    const out = { text, p, primary: 'task', kind: {} };
    if (!NEG && !BUY && /آب/.test(text) && /خوردم|نوشیدم|لیوان/.test(text)) out.kind.water = { preview: 'یه لیوان آب به امروز اضافه می‌شه' };
    let moodHit = '';
    if (/(حالم|احساس|حس\s|حسم)/.test(nz) || /(خسته\s?ام|خسته\s?شد|خوشحال|ناراحت|عصبانی|عصبی|استرس\s*دارم|دلم\s*گرفته|خوبم|بدم|خوب\s*نیست)/.test(nz)) {
      if (/خوب\s*نیست|خوب\s*نمی|حالم\s*بد|دلم\s*گرفته/.test(nz)) moodHit = 'بد';
      else if (/عالی|فوق\s?العاده|خیلی خوب|خوشحال/.test(nz)) moodHit = 'عالی';
      else if (/خوبم|خوبه|خوب است|خوبی/.test(nz)) moodHit = 'خوب';
      else if (/معمولی|بد نیست/.test(nz)) moodHit = 'معمولی';
      else if (/خسته|سخت|استرس|عصبانی|عصبی/.test(nz)) moodHit = 'سخت';
      else if (/بدم|بدی|بده|ناراحت|افتضاح/.test(nz)) moodHit = 'بد';
    }
    if (moodHit) out.kind.mood = { mood: moodHit, preview: 'حس امروز: ' + moodHit };
    if (/تماس\s*(بگیر|با|به|میگیرم|می\s?گیرم)|زنگ\s*(بزن|میزنم|می\s?زنم)|تلفن\s*(بزن|میزنم)/.test(nz)) {
      let nm = '';
      const mCall = clean.match(/(?:تماس\s+(?:بگیر\s*)?(?:با|به)?|زنگ\s+(?:بزنم|بزنی|بزن|میزنم|می‌زنم|می‌زنی)(?=\s|$)\s*(?:به\s*)?|تلفن\s+(?:بزنم|بزنی|بزن|میزنم|می‌زنم)(?=\s|$)\s*(?:به\s*)?)(.+)$/);
      if (mCall && mCall[1]) nm = mCall[1].replace(/^(با|به)\s+/, '').replace(/\s+رو$/, '').trim();
      if (!nm) { const mFront = clean.match(/^(.+?)\s+(?:زنگ|تلفن)\s*(?:بزنم|بزنی|بزن|میزنم|می‌زنم|می‌زنی)?\s*(?:به\s*)?$/); if (mFront) nm = mFront[1].replace(/^(با|به)\s+/, '').replace(/\s+رو$/, '').trim(); }
      if (!nm) nm = clean.replace(/^تماس\s*(بگیر\s*)?(با|به)?\s*/, '').replace(/^(زنگ|تلفن)\s*(بزنم|بزنی|بزن|میزنم|می‌زنم|می‌زنی)\s*(به\s*)?/, '').replace(/^(با|به)\s+/, '').trim() || clean;
      out.kind.call = { name: nm, time: p.start || '', date: p.date || '', preview: 'تماس با «' + nm + '»' + (p.date && p.date !== Store.todayISO() ? ' · ' + Store.relFromISO(p.date) : '') + (p.start ? ' ساعت ' + Store.fmtTime(p.start) : '') };
    }
    let woType = WO_TYPES.find(t => saNorm(text).replace(/ /g, '').includes(saNorm(t.name).replace(/ /g, ''))) || null;
    const swimOk = /(?:^|\s)شنا(?:\s+(?:کردم|میکنم|میکنی|کنم|میرم|رفتم|کرد|میکردم|بروم|کن)|$)/.test(nz);
    if (woType && woType.name === 'شنا' && !swimOk) woType = null;
    const woKw = /(?:^|\s)(?:ورزش|باشگاه|تمرین|دویدن|دویدم|دویدی|دوچرخه|یوگا|بدنساری|فوتبال|کوهنوردی|طناب)(?:\s|$)|(?:^|\s)شنا(?:\s+(?:کردم|میکنم|میکنی|کنم|میرم|رفتم|کرد|میکردم|بروم|کن)|$)|پیاده\s?روی|رفتن\s*کوه|کوه\s*رفتن|میرم\s*کوه/.test(nz);
    if (!NEG && !BUY && (woType || woKw)) {
      if (!woType) woType = /کوه/.test(nz) ? (WO_TYPES.find(t => t.name === 'کوهنوردی') || WO_TYPES[0]) : (/باشگاه|بدن/.test(nz) ? (WO_TYPES.find(t => t.name === 'بدنساری') || WO_TYPES[0]) : WO_TYPES[0]);
      const minsExplicit = saMinutes(text, p); let mins = minsExplicit || 30;
      out.kind.workout = { type: woType.name, rate: woType.rate, mins, minsExplicit: minsExplicit > 0, date: p.date || '', preview: woType.name + ' — ' + Store.fn(mins) + ' دقیقه برای ' + Store.relFromISO(p.date || Store.todayISO()) };
    }
    const dailyWords = /هر\s*روز|روزانه|هر\s*صبح|هر\s*شب/.test(nz) || p.recurrence.type === 'daily';
    if (dailyWords && p.recurrence.type === 'none') p.recurrence = { type: 'daily', every: 1, weekdays: [] };
    else if (/هر\s*هفته/.test(nz) && p.recurrence.type === 'none') p.recurrence = { type: 'weekly', every: 1, weekdays: [Store.parseISO(Store.todayISO()).getDay()] };
    const recHit = p.recurrence.type !== 'none' || dailyWords || /هر\s*(شنبه|یکشنبه|دوشنبه|سه\s?شنبه|چهارشنبه|پنج\s?شنبه|جمعه|هفته|ماه)/.test(nz) || /عادت/.test(nz);
    if (recHit && !NEG) {
      let tpw = 7;
      const bm = numText.match(/(\d+)\s*بار\s*در\s*هفته/);
      if (bm) tpw = Math.max(1, Math.min(7, +bm[1]));
      else if (p.recurrence.type === 'weekly' || p.recurrence.type === 'monthly') tpw = 1;
      else if (!dailyWords) tpw = 3;
      let hname = clean.replace(/^عادت\s*/, '').replace(/\s*ساعت\s*[۰-۹\d]{1,2}(:[۰-۹\d]{2})?\s*(صبح|صب|ظهر|عصر|شب)?/g, '').replace(/\s*[۰-۹\d]{1,2}(:[۰-۹\d]{2})?\s*(صبح|صب|ظهر|عصر|شب)\s*$/, '').replace(/\s+/g, ' ').trim() || clean;
      out.kind.habit = { name: hname, tpw, time: p.start || '', preview: '«' + hname + '»' + (tpw >= 7 ? ' · هر روز' : ' · هفته‌ای ' + Store.fn(tpw) + ' بار') + (p.start ? ' · ساعت ' + Store.fmtTime(p.start) : '') };
    }
    if (!NEG && (/هدفم|قصد\s*دارم|تصمیم\s*دارم/.test(nz) || (/می\s?خوام|می\s?خواهم/.test(nz) && /(این\s*ماه|این\s*هفته|هر\s*روز|هر\s*هفته|روزی|ماهانه|هفتگی|کتاب|صفحه|کیلو|وزن|بخونم|یاد\s*بگیرم|لاغر|تمرین\s*کنم|شروع\s*کنم)/.test(nz)))) {
      const title = clean.replace(/^(هدفم|می\s?خوام|می\s?خواهم|قصد دارم|تصمیم دارم)\s*(این است که|اینه که|که)?\s*/, '').trim() || clean;
      let period = 'monthly';
      if (/این\s*هفته|هر\s*هفته|هفتگی/.test(nz)) period = 'weekly';
      else if (/روزانه|هر\s*روز|روزی/.test(nz)) period = 'daily';
      const titleNum = saFaDigits(title);
      const nm2 = titleNum.match(/(\d+(?:\.\d+)?)\s*(کیلو|کتاب|صفحه|ساعت|دقیقه|بار|مرتبه|کار|جلسه|لیوان)?/);
      let target = 5, unit = 'کار';
      if (nm2) { target = Math.max(1, Math.round(parseFloat(nm2[1]))); if (nm2[2]) unit = nm2[2]; }
      out.kind.goal = { title, period, target, unit, preview: '«' + title + '» · ' + Store.fn(target) + ' ' + unit + ' · ' + ({ daily: 'روزانه', weekly: 'هفتگی', monthly: 'ماهانه' })[period] };
    }
    // آب: مقدار (۲ لیوان…)
    const waterHit = /(لیوان\s+آب|آب\s+(خوردم|نوشیدم|خوردمش)|آب\s*خوردم)/.test(nz) || (/آب\s/.test(nz) && /خوردم|نوشیدم/.test(nz));
    if (out.kind.water && waterHit) { out.kind.water.n = Math.max(1, Math.min(12, Math.round(saNumWord(text, 'آب') || 1))); out.kind.water.preview = Store.fn(out.kind.water.n) + ' لیوان آب به امروز اضافه می‌شه'; }
    // غذا: تطبیق با بانک غذا + تعداد + وعده
    let foundFood = null;
    {
      const sq = s => saNorm(s).replace(/ /g, '');
      const nt = sq(text);
      foundFood = FOODS.find(f => nt.includes(sq(f.name))) || null;
      if (!foundFood) {
        let bestF = null, bestL = 0;
        FOODS.forEach(f => { saNorm(f.name).split(' ').forEach(tok => { const t2 = sq(tok); if (t2.length >= 4 && nt.includes(t2) && t2.length > bestL) { bestF = f; bestL = t2.length; } }); });
        foundFood = bestF;
      }
      if (!foundFood) foundFood = FOODS.find(f => saNorm(f.aliases || '').split(' ').some(x => x.length >= 3 && /[^\x00-\x7F]/.test(x) && nt.includes(sq(x)))) || null;
    }
    const eatHit = /خوردم|نوشیدم|میل کردم|خوردمش/.test(nz) || /(?:^|\s)(صبحانه|ناهار|شام)(?:\s|$)/.test(nz);
    if (foundFood && eatHit && !waterHit && !NEG && !BUY) {
      const qty = saFoodQty(text, foundFood.name);
      const meal = /(?:^|\s)صبحانه(?:\s|$)/.test(nz) ? 'breakfast' : /(?:^|\s)ناهار(?:\s|$)/.test(nz) ? 'lunch' : /(?:^|\s)شام(?:\s|$)/.test(nz) ? 'dinner' : (tzHourNow() < 10 ? 'breakfast' : tzHourNow() < 15 ? 'lunch' : tzHourNow() < 20 ? 'dinner' : 'snack');
      const mealFa = { breakfast: 'صبحانه', lunch: 'ناهار', dinner: 'شام', snack: 'میان‌وعده' }[meal];
      out.kind.food = { foodId: foundFood.id, name: foundFood.name, unit: foundFood.unit, kcal: foundFood.kcal, qty, meal, preview: foundFood.name + ' ×' + Store.fn(qty) + ' ' + foundFood.unit + ' · ' + Store.fn(Math.round(foundFood.kcal * qty)) + ' کالری · ' + mealFa + ' امروز' };
    } else if (/(?:^|\s)(صبحانه|ناهار|شام)(?:\s|$)/.test(nz) && /خوردم|میل کردم|خوردمش/.test(nz) && !waterHit && !NEG && !BUY) {
      const meal = /صبحانه/.test(text) ? 'breakfast' : /ناهار/.test(text) ? 'lunch' : 'dinner';
      const mealFa = ({ breakfast: 'صبحانه', lunch: 'ناهار', dinner: 'شام' })[meal];
      out.kind.food = { foodId: '', name: mealFa, unit: 'وعده', kcal: 0, qty: 1, meal, preview: 'وعده‌ی ' + mealFa + ' امروز ثبت می‌شه (کالری دقیق رو از بخش کالری اضافه کن)' };
    }
    // انجام‌شدن / تیک‌زدن / حذف (پیدا کردن آیتم واقعی)
    const core = saCore(text, p);
    const doneHit = /انجام دادم|تمام کردم|تموم کردم|تیک بزن|انجام شد|کاملش کردم|زدی/.test(nz);
    const delHit = /حذف کن|حذفش کن|پاک کن|بردار/.test(nz);
    const sq2 = s => saNorm(s).replace(/ /g, '');
    if (core && core.length >= 2 && (doneHit || delHit)) {
      const tk = S.tasks.find(t => !t.archived && t.status !== 'cancelled' && !Store.isDoneOn(t, Store.todayISO()) && (sq2(t.title).includes(sq2(core)) || sq2(core).includes(sq2(t.title))));
      const hb = S.habits.find(h => !h.archived && (sq2(h.name).includes(sq2(core)) || sq2(core).includes(sq2(h.name))));
      const cl = (S.calls || []).find(x => !x.done && (sq2(x.name).includes(sq2(core)) || sq2(core).includes(sq2(x.name))));
      if (delHit) {
        if (tk) out.kind.del = { targetType: 'task', targetId: tk.id, preview: 'کار «' + tk.title + '» حذف می‌شه' };
        else if (hb) out.kind.del = { targetType: 'habit', targetId: hb.id, preview: 'عادت «' + hb.name + '» حذف می‌شه' };
      } else if (/عادت/.test(text) && hb) {
        out.kind.complete = { targetType: 'habit', targetId: hb.id, preview: 'عادت «' + hb.name + '»' + ((S.habitLog[hb.id] || {})[Store.todayISO()] ? ' امروز قبلاً تیک خورده ✓' : ' برای امروز تیک می‌خوره') };
      } else if (tk) {
        out.kind.complete = { targetType: 'task', targetId: tk.id, preview: 'کار «' + tk.title + '» انجام‌شده علامت می‌خوره' };
      } else if (cl) {
        out.kind.complete = { targetType: 'call', targetId: cl.id, preview: 'تماس با «' + cl.name + '» انجام‌شده علامت می‌خوره' };
      } else if (hb) {
        out.kind.complete = { targetType: 'habit', targetId: hb.id, preview: 'عادت «' + hb.name + '»' + ((S.habitLog[hb.id] || {})[Store.todayISO()] ? ' امروز قبلاً تیک خورده ✓' : ' برای امروز تیک می‌خوره') };
      }
    }
    // تمرکز
    if (!NEG && /تمرکز|پومودورو|فوکوس/.test(text)) {
      const fmins = Math.max(1, Math.min(600, saMinutes(text, p) || 25));
      out.kind.focus = { mins: fmins, preview: Store.fn(fmins) + ' دقیقه تمرکز شروع می‌شه' };
    }
    // ساعت خواب/بیداری
    if (p.start && !NEG && /بیدار|می\s?خوابم|خوابم/.test(nz)) {
      const which = /بیدار/.test(text) ? 'wakeTime' : 'sleepTime';
      out.kind.sleep = { which, time: p.start, preview: (which === 'wakeTime' ? 'ساعت بیداری' : 'ساعت خواب') + ': ' + Store.fmtTime(p.start) + ' تنظیم می‌شه' };
    }
    // یادداشت ژورنال
    const noteM = text.match(/(?:^|\s)یادداشت(?:\s*کن)?\s*[:؛]?\s*(.+)$/);
    if (noteM && noteM[1].trim().length >= 3) out.kind.note = { text: noteM[1].trim(), preview: 'به یادداشت امروز اضافه می‌شه: «' + noteM[1].trim().slice(0, 60) + '»' };
    // پروژه جدید
    if (/پروژه\s*(جدید|بساز|ایجاد کن|ثبت کن)/.test(nz) || /^پروژه\s*[:؛]/.test(nz)) {
      const ptitle = clean.replace(/^پروژه\s*(جدید\s*)?(بساز|ایجاد کن|ثبت کن)?\s*[:؛]?\s*/, '').trim() || clean;
      out.kind.project = { title: ptitle, preview: 'پروژه‌ی «' + ptitle + '» ساخته می‌شه' };
    }
    // باز کردن بخش / جستجو
    const GO_PAGES = [['عادت', 'habits', 'صفحه‌ی عادت‌ها'], ['تقویم', 'calendar', 'تقویم'], ['تمرکز', 'focus', 'صفحه‌ی تمرکز'], ['هدف', 'goals', 'صفحه‌ی هدف‌ها'], ['مرور|ژورنال', 'review', 'صفحه‌ی مرور و ژورنال'], ['گزارش', 'reports', 'صفحه‌ی گزارش‌ها'], ['کالری|غذا|تغذیه', 'food', 'صفحه‌ی کالری و تغذیه'], ['ورزش|تمرین', 'workout', 'صفحه‌ی ورزش'], ['تماس', 'calls', 'صفحه‌ی تماس‌ها'], ['برنامه روز', 'dayplan', 'برنامه‌ی روز'], ['پروژه', 'projects', 'صفحه‌ی پروژه‌ها'], ['تنظیمات', 'settings', 'تنظیمات'], ['آرشیو', 'archive', 'آرشیو'], ['امروز', 'today', 'صفحه‌ی امروز']];
    const navHit = /باز کن|نشون بده|نمایش بده|ببرم|برم به|چیکار دارم|چی کار دارم|چه کارهایی|برنامه امروز|لیست/.test(nz);
    if (navHit) {
      for (const gp of GO_PAGES) { if (new RegExp(gp[0]).test(nz)) { out.kind.goto = { page: gp[1], preview: gp[2] + ' برات باز می‌شه' + (gp[1] === 'today' ? ' — الان ' + Store.fn(liveTasks().filter(t => !Store.isDoneOn(t, Store.todayISO())).length) + ' کار باز داری' : '') }; break; } }
      if (!out.kind.goto && /امروز/.test(text)) out.kind.goto = { page: 'today', preview: 'صفحه‌ی امروز برات باز می‌شه' };
    }
    if (/جستجو کن|پیدا کن|سرچ کن/.test(text)) { const q = saCore(text, p).replace(/^(جستجو|پیدا کن|سرچ)\s*/, '').trim(); if (q) out.kind.search = { q, preview: 'جستجو برای «' + q + '»' }; }
    if (out.kind.complete) out.primary = 'complete';
    else if (out.kind.del) out.primary = 'del';
    else if (out.kind.food) out.primary = 'food';
    else if (out.kind.search) out.primary = 'search';
    else if (out.kind.goto) out.primary = 'goto';
    else if (out.kind.focus) out.primary = 'focus';
    else if (out.kind.sleep) out.primary = 'sleep';
    else if (out.kind.note) out.primary = 'note';
    else if (out.kind.project) out.primary = 'project';
    else if (out.kind.water) out.primary = 'water';
    else if (out.kind.mood) out.primary = 'mood';
    else if (out.kind.call) out.primary = 'call';
    else if (out.kind.goal) out.primary = 'goal';
    else if (out.kind.habit && !hasDateWord) out.primary = 'habit';
    else if (out.kind.workout && !recHit && (!hasDateWord || /امروز/.test(nz) || out.kind.workout.minsExplicit)) out.primary = 'workout';
    else out.primary = 'task';
    out.kind.task = { preview: (/یادم بنداز|یادآوری کن|فراموش نکن/.test(text) ? '🔔 یادآور: ' : '') + '«' + clean + '»' + (p.date && p.date !== Store.todayISO() ? ' · ' + Store.faDateShort(p.date) : '') + (p.start ? ' ساعت ' + Store.fmtTime(p.start) : ''), remind: /یادم بنداز|یادآوری کن|فراموش نکن/.test(text) };
    out.ask = [];
    {
      const PK0 = out.primary, pd0 = out.kind[PK0] || {};
      const TIME_OPTS = [['۹ صبح', '09:00'], ['۱۲ ظهر', '12:00'], ['۱۷ عصر', '17:00'], ['۲۰ شب', '20:00'], ['یه ساعت دیگه…', '__custom__'], ['بدون ساعت', '']];
      if (PK0 === 'task') {
        if (!p.start) out.ask.push({ key: 'time', q: 'چه ساعتی انجام بشه؟', opts: TIME_OPTS });
        else if (!p.estimateMin && !p.end) out.ask.push({ key: 'dur', q: 'چقدر طول می‌کشه؟ (ساعت پایان)', opts: [['۱ ساعت', '60'], ['۲ ساعت', '120'], ['۳ ساعت', '180'], ['بدون مدت', '']] });
      } else if (PK0 === 'workout') {
        if (!pd0.minsExplicit) out.ask.push({ key: 'dur', q: 'چقدر ورزش کردی؟', opts: [['۳۰ دقیقه', '30'], ['۱ ساعت', '60'], ['۹۰ دقیقه', '90'], ['۲ ساعت', '120']] });
      } else if (PK0 === 'call') {
        if (!pd0.time) out.ask.push({ key: 'time', q: 'چه ساعتی زنگ بزن؟', opts: TIME_OPTS });
      } else if (PK0 === 'habit') {
        if (!pd0.time) out.ask.push({ key: 'time', q: 'چه ساعتی انجام بشه؟ (اختیاری)', opts: [['۷ صبح', '07:00'], ['۹ صبح', '09:00'], ['۱۸ عصر', '18:00'], ['۲۱ شب', '21:00'], ['بدون ساعت', '']] });
      }
    }
    return out;
  }
  function smartDo(kind, c) {
    const today = Store.todayISO();
    if (kind === 'task') {
      const p = c.p; const cleanT = (p.title || c.text).trim().replace(/^(مثلا|مثلاً)\s*/, '').replace(/(?:\s+(?:به\s*مدت|و))+\s*$/, '').trim(); if (!cleanT) return false;
      const nt = { id: Store.uid('t'), title: cleanT, notes: '', projectId: p.projectId, tags: p.tags, priority: p.priority, date: p.date, start: p.start, end: p.end, estimateMin: p.estimateMin, reminderMin: c.remind ? 0 : -1, rec: p.recurrence, status: 'todo', archived: false, subtasks: [], dependsOn: null, attachments: [], assignee: '', goalId: null, comments: [], history: [{ ts: Date.now(), text: 'از افزودن هوشمند ساخته شد' }], order: planNextOrder(), spentMin: 0, createdAt: Date.now(), updatedAt: Date.now(), doneAt: null };
      S.tasks.push(nt); Store.logActivity('add', 'کار «' + cleanT + '» اضافه شد'); Store.save();
      toast('کار «' + cleanT + '» اضافه شد', { undo: () => { S.tasks = S.tasks.filter(x => x.id !== nt.id); Store.save(); rerenderCurrent(); } });
    } else if (kind === 'habit') {
      S.habitLog = S.habitLog || {};
      const h = { id: Store.uid('h'), name: c.name, targetPerWeek: c.tpw, color: PROJ_COLORS[S.habits.length % PROJ_COLORS.length], icon: saGuessIcon(c.name), createdAt: Date.now() };
      if (c.time) h.time = c.time;
      S.habits.push(h); S.habitLog[h.id] = {}; Store.save();
      toast('عادت «' + c.name + '» ساخته شد 🧘', { undo: () => { S.habits = S.habits.filter(x => x.id !== h.id); delete S.habitLog[h.id]; Store.save(); rerenderCurrent(); } });
    } else if (kind === 'goal') {
      const g = { id: Store.uid('g'), title: c.title, period: c.period, target: c.target, unit: c.unit, createdAt: Date.now() };
      S.goals.push(g); Store.save();
      toast('هدف «' + c.title + '» ثبت شد 🎯', { undo: () => { S.goals = S.goals.filter(x => x.id !== g.id); S.tasks.forEach(t => { if (t.goalId === g.id) t.goalId = null; }); Store.save(); rerenderCurrent(); } });
    } else if (kind === 'workout') {
      S.workouts = S.workouts || [];
      const wk = { id: Store.uid('wo'), name: c.type, mins: c.mins, kcal: Math.round(c.mins * c.rate), date: c.date || today };
      S.workouts.push(wk); Store.save();
      toast(c.type + ' — ' + Store.fn(c.mins) + ' دقیقه ثبت شد 🏃', { undo: () => { S.workouts = S.workouts.filter(x => x.id !== wk.id); Store.save(); rerenderCurrent(); } });
    } else if (kind === 'call') {
      S.calls = S.calls || [];
      const cl = { id: Store.uid('call'), name: c.name, time: c.time || '', urgent: /فوری|مهم/.test(c.text), done: false, date: c.date || today };
      S.calls.push(cl); Store.save();
      toast('تماس با «' + c.name + '» اضافه شد 📞', { undo: () => { S.calls = S.calls.filter(x => x.id !== cl.id); Store.save(); rerenderCurrent(); } });
    } else if (kind === 'water') {
      S.water = S.water || {};
      const prev = Math.max(0, Math.min(12, +S.water[today] || 0));
      S.water[today] = Math.min(12, prev + (c.n || 1)); Store.save();
      toast('یه لیوان آب ثبت شد 💧', { undo: () => { S.water[today] = prev; Store.save(); rerenderCurrent(); } });
    } else if (kind === 'mood') {
      S.journal = S.journal || {};
      const prevM = (S.journal[today] || {}).mood || '';
      S.journal[today] = Object.assign({}, S.journal[today], { mood: c.mood }); Store.save();
      toast('حس امروز ثبت شد: ' + c.mood, { undo: () => { if (S.journal[today]) S.journal[today].mood = prevM; Store.save(); rerenderCurrent(); } });
    } else if (kind === 'food') {
      S.meals = S.meals || [];
      const sf0 = c.foodId ? foodById(c.foodId) : null; const me = { id: Store.uid('meal'), name: c.name, kcal: Math.round(c.kcal * c.qty), qty: c.qty, unit: c.unit, meal: c.meal, foodId: c.foodId || '', date: today, p: +((((sf0 ? +sf0.p || 0 : 0)) * (+c.qty || 1)).toFixed(1)), c: +((((sf0 ? +sf0.c || 0 : 0)) * (+c.qty || 1)).toFixed(1)), f: +((((sf0 ? +sf0.f || 0 : 0)) * (+c.qty || 1)).toFixed(1)) };
      S.meals.push(me); Store.save();
      toast(c.name + ' ثبت شد 🍽 ' + Store.fn(me.kcal) + ' کالری', { undo: () => { S.meals = S.meals.filter(x => x.id !== me.id); Store.save(); rerenderCurrent(); } });
    } else if (kind === 'complete') {
      if (c.targetType === 'task') { const t = S.tasks.find(x => x.id === c.targetId); if (!t) return false; Store.setDone(t, today, true); Store.save(); toast('آفرین! «' + t.title + '» انجام شد 🏁', { undo: () => { Store.setDone(t, today, false); Store.save(); rerenderCurrent(); } }); }
      else if (c.targetType === 'habit') { const h = S.habits.find(x => x.id === c.targetId); if (!h) return false; S.habitLog = S.habitLog || {}; S.habitLog[h.id] = S.habitLog[h.id] || {}; const was = !!S.habitLog[h.id][today]; S.habitLog[h.id][today] = true; Store.save(); toast('عادت «' + h.name + '» تیک خورد 🧘', { undo: () => { if (!was) delete S.habitLog[h.id][today]; Store.save(); rerenderCurrent(); } }); }
      else if (c.targetType === 'call') { const cl = (S.calls || []).find(x => x.id === c.targetId); if (!cl) return false; cl.done = true; Store.save(); toast('تماس با «' + cl.name + '» انجام شد 📞', { undo: () => { cl.done = false; Store.save(); rerenderCurrent(); } }); }
      else return false;
    } else if (kind === 'del') {
      if (c.targetType === 'task') { const idx = S.tasks.findIndex(x => x.id === c.targetId); if (idx < 0) return false; const removed = S.tasks.splice(idx, 1)[0]; Store.save(); toast('«' + removed.title + '» حذف شد', { undo: () => { S.tasks.splice(Math.min(idx, S.tasks.length), 0, removed); Store.save(); rerenderCurrent(); } }); }
      else if (c.targetType === 'habit') { const idx = S.habits.findIndex(x => x.id === c.targetId); if (idx < 0) return false; const removed = S.habits.splice(idx, 1)[0]; const logBk = (S.habitLog || {})[removed.id]; if (S.habitLog) delete S.habitLog[removed.id]; Store.save(); toast('عادت «' + removed.name + '» حذف شد', { undo: () => { S.habits.splice(Math.min(idx, S.habits.length), 0, removed); if (logBk) S.habitLog[removed.id] = logBk; Store.save(); rerenderCurrent(); } }); }
      else return false;
    } else if (kind === 'focus') {
      if (focus.running) { clearInterval(focus.timer); focus.running = false; }
      const sel = $('#focusDurSel');
      if (sel && !sel.querySelector('option[value="' + c.mins + '"]')) { const op = document.createElement('option'); op.value = String(c.mins); op.textContent = Store.fn(c.mins); sel.appendChild(op); }
      if (sel) sel.value = String(c.mins);
      focus.mode = 'pomo'; focus.remainingSec = c.mins * 60; focus.startedAt = null; focus.endAt = null;
      location.hash = '#/focus';
      setTimeout(() => { updateFocusDisplay(); startFocusTimer(); }, 350);
      toast('تمرکز شروع شد 🎧 ' + Store.fn(c.mins) + ' دقیقه');
    } else if (kind === 'sleep') {
      const prev = S.settings[c.which];
      S.settings[c.which] = c.time; Store.save();
      toast((c.which === 'wakeTime' ? 'ساعت بیداری' : 'ساعت خواب') + ' روی ' + Store.fmtTime(c.time) + ' تنظیم شد 😴', { undo: () => { S.settings[c.which] = prev; Store.save(); rerenderCurrent(); } });
    } else if (kind === 'note') {
      S.journal = S.journal || {};
      const prevN = (S.journal[today] || {}).notes || '';
      S.journal[today] = Object.assign({}, S.journal[today], { notes: prevN ? prevN + '\n' + c.text : c.text }); Store.save();
      toast('به یادداشت امروز اضافه شد 📝', { undo: () => { if (S.journal[today]) S.journal[today].notes = prevN; Store.save(); rerenderCurrent(); } });
    } else if (kind === 'project') {
      const pr = { id: Store.uid('pr'), title: c.title, desc: '', color: PROJ_COLORS[S.projects.length % PROJ_COLORS.length], createdAt: Date.now() };
      S.projects.push(pr); Store.save(); fillProjectSelects();
      toast('پروژه‌ی «' + c.title + '» ساخته شد 📁', { undo: () => { S.projects = S.projects.filter(x => x.id !== pr.id); Store.save(); rerenderCurrent(); } });
    } else if (kind === 'goto') {
      location.hash = '#/' + (c.page === 'today' ? '' : c.page);
    } else if (kind === 'search') {
      location.hash = '#/';
      setTimeout(() => { const gs = $('#globalSearch'); if (gs) { gs.value = c.q; gs.dispatchEvent(new Event('input', { bubbles: true })); try { gs.focus(); } catch (e) {} } }, 400);
    } else return false;
    rerenderCurrent();
    return true;
  }
  let saEl = null, saBd = null, saTimer = null, saCur = null, saActions = [], saAnswers = {};
  function closeSmartAdd() { if (saEl) { saEl.remove(); saEl = null; } if (saBd) { saBd.remove(); saBd = null; } saCur = null; saActions = []; }
  function saSegments(text) {
    const parts = String(text).split(/،|؛|\+|\n/).map(s => s.trim()).filter(Boolean);
    const out = [];
    const callSplit = s => {
      const m = s.match(/^(.+?)\s+((?:(?:زنگ|تلفن)(?:\s+|‌)(?:بزنم|بزنی|بزن|میزنم|می‌زنم|می‌زنی|میگیرم|می‌گیرم|بگیر)|تماس\s+(?:بگیر|با|به))(?=\s+\S)[\s\S]*)$/);
      if (m && m[1].trim().split(/\s+/).length >= 2) return [m[1].trim(), m[2].trim()];
      return [s];
    };
    parts.forEach(s => {
      s.split(/\s+(?:بعدش|بعد از اون|سپس)\s+/).map(x => x.trim()).filter(Boolean).forEach(x => {
        callSplit(x).forEach(x2 => {
          const w = x2.split(/\s+و\s+/);
          if (w.length > 1 && w.every(p => p.trim().split(/\s+/).length >= 2)) w.forEach(p => out.push(p.trim()));
          else out.push(x2);
        });
      });
    });
    return out.filter(Boolean).slice(0, 6);
  }
  function saIsDurationFrag(seg) {
    const t = nzFa(seg).replace(/(\d+(?:\.\d+)?|نیم|یک|یه|دو|سه|چهار|پنج|شش|هفت|هشت|نه|ده|یازده|دوازده|بیست|سی|چهل|پنجاه|شصت)\s*(ساعت|دقیقه|ثانیه)/g, ' ').replace(/به\s*مدت/g, ' ').replace(/و/g, ' ').replace(/\s+/g, ' ').trim();
    return t === '' || t === 'کردم' || t === 'انجام دادم' || t === 'شد';
  }
  function saIsNoiseFrag(seg, c) {
    const t = (c.p.title || '').trim();
    if (!t || t.length < 2) return true;
    if (/^ساعت\s*[\d:۰-۹]+\s*(صبح|صب|ظهر|عصر|شب)?$/.test(seg.trim())) return true;
    if (['امروز', 'فردا', 'و', 'بعدش', 'سپس', 'میخوام', 'می‌خوام', 'لطفاً', 'لطفا'].includes(seg.trim())) return true;
    return false;
  }
  function saIsFoodFrag(seg) {
    const sq = saNorm(seg).replace(/ /g, '');
    return FOODS.some(f => sq.includes(saNorm(f.name).replace(/ /g, '')) || saNorm(f.name).split(' ').some(tok => { const t2 = saNorm(tok).replace(/ /g, ''); return t2.length >= 4 && sq.includes(t2); }));
  }
  function smartActions(raw) {
    const text = String(raw || '').trim().slice(0, 600);
    if (!text) return [];
    const segs = saSegments(text);
    const acts = [];
    let ctxISO = '';
    for (let i = 0; i < segs.length; i++) {
      let seg = segs[i], c = null;
      try { c = smartClassify(seg); } catch (e) { c = null; }
      if (!c) continue;
      if (acts.length && (saIsDurationFrag(seg) || (/^نیم\s/.test(nzFa(seg)) && /(ساعت|دقیقه)\s*$/.test(nzFa(acts[acts.length - 1].seg))))) {
        const mergedSeg = acts[acts.length - 1].seg + ' و ' + seg;
        let c2 = null;
        try { c2 = smartClassify(mergedSeg); } catch (e) {}
        if (c2) acts[acts.length - 1] = { kind: c2.primary, data: Object.assign({}, c2.kind[c2.primary], { p: c2.p, text: c2.text }), seg: mergedSeg, preview: (c2.kind[c2.primary] || {}).preview || '', classify: c2 };
        continue;
      }
      if (c.primary === 'task' && i + 1 < segs.length && saIsFoodFrag(seg) && !/خوردم|کردم|رفتم|خرید|انجام|نوشتم|بخور/.test(seg)) { segs[i + 1] = seg + ' و ' + segs[i + 1]; continue; }
      if (segs.length > 1 && saIsNoiseFrag(seg, c)) continue;
      const segHasDate = /فردا|امروز|دیروز|امشب|شنبه|یکشنبه|دوشنبه|سه\s?شنبه|چهارشنبه|پنج\s?شنبه|جمعه/.test(nzFa(seg));
      if (i === 0 && segHasDate) ctxISO = c.p.date;
      else if (i > 0 && ctxISO && !segHasDate) {
        c.p.date = ctxISO;
        if (c.kind.call) { c.kind.call.date = ctxISO; c.kind.call.preview = 'تماس با «' + c.kind.call.name + '»' + (ctxISO !== Store.todayISO() ? ' · ' + Store.relFromISO(ctxISO) : '') + (c.kind.call.time ? ' ساعت ' + Store.fmtTime(c.kind.call.time) : ''); }
        if (c.kind.workout) { c.kind.workout.date = ctxISO; c.kind.workout.preview = c.kind.workout.type + ' — ' + Store.fn(c.kind.workout.mins) + ' دقیقه برای ' + Store.relFromISO(ctxISO); }
      }
      acts.push({ kind: c.primary, data: Object.assign({}, c.kind[c.primary], { p: c.p, text: c.text }), seg, preview: (c.kind[c.primary] || {}).preview || '', classify: c });
      if (acts.length >= 6) break;
    }
    if (acts.length === 1 && segs.length === 1) {
      const c = acts[0].classify;
      if (!['habit', 'goal', 'workout', 'call', 'mood', 'water', 'task'].includes(c.primary)) return acts;
      const strong = ['food', 'water', 'workout', 'call', 'mood', 'focus', 'sleep', 'note', 'project', 'goal'];
      const extra = strong.filter(k => k !== c.primary && c.kind[k] && !(c.primary === 'habit' && k === 'workout') && !(c.primary === 'task' && k === 'workout' && /فردا|پس\s?فردا|امروز/.test(nzFa(text))));
      if (extra.length) return [c.primary, ...extra].slice(0, 5).map(k => ({ kind: k, data: Object.assign({}, c.kind[k], { p: c.p, text: c.text }), seg: text, preview: (c.kind[k] || {}).preview || '', classify: c }));
    }
    return acts;
  }
  function saDoMulti() {
    if (!saEl) return;
    const picked = [];
    saEl.querySelectorAll('#saSuggest [data-sa-idx]').forEach(cb => { if (cb.checked) picked.push(saActions[+cb.dataset.saIdx]); });
    if (!picked.length) return;
    const navKinds = ['goto', 'search', 'focus'];
    picked.sort((a, b2) => (navKinds.includes(a.kind) ? 1 : 0) - (navKinds.includes(b2.kind) ? 1 : 0));
    const _t = toast; let okN = 0;
    toast = function () {};
    try { picked.forEach(a => { try { if (smartDo(a.kind, a.data)) okN++; } catch (e) {} }); } catch (e) {}
    toast = _t;
    closeSmartAdd();
    try { toast('«' + Store.fn(okN) + ' مورد انجام شد ✓'); } catch (e) {}
    rerenderCurrent();
  }
  function saApplyStored(c) {
    const PK = c.primary, pd = c.kind[PK]; if (!pd) return;
    if (saAnswers.time !== undefined && saAnswers.time !== '__custom__') {
      const val = saAnswers.time;
      if (PK === 'task' && c.p) { c.p.start = val; if (val && c.p.estimateMin) { const pp2 = val.split(':').map(Number); const tot = pp2[0] * 60 + pp2[1] + c.p.estimateMin; c.p.end = String(Math.floor(tot / 60) % 24).padStart(2, '0') + ':' + String(tot % 60).padStart(2, '0'); } }
      else pd.time = val;
    }
    if (saAnswers.dur !== undefined) {
      const v = saAnswers.dur === '' ? 0 : +saAnswers.dur;
      if (PK === 'workout') { if (v) pd.mins = v; }
      else if (PK === 'task' && c.p) { c.p.estimateMin = v; if (v && c.p.start && !c.p.end) { const pp3 = c.p.start.split(':').map(Number); const tot = pp3[0] * 60 + pp3[1] + v; c.p.end = String(Math.floor(tot / 60) % 24).padStart(2, '0') + ':' + String(tot % 60).padStart(2, '0'); } }
    }
  }
  function saRepreview(c) {
    const PK = c.primary, pd = c.kind[PK]; if (!pd) return;
    if (PK === 'task' && c.p) { const cl2 = ((c.p.title || c.text).trim().replace(/^(مثلا|مثلاً)\s*/, '').replace(/(?:\s+(?:به\s*مدت|و))+\s*$/, '').trim()) || (c.p.title || c.text).trim(); pd.preview = (/یادم بنداز|یادآوری کن|فراموش نکن/.test(c.text) ? '🔔 یادآور: ' : '') + '«' + cl2 + '»' + (c.p.date && c.p.date !== Store.todayISO() ? ' · ' + Store.faDateShort(c.p.date) : '') + (c.p.start ? ' ساعت ' + Store.fmtTime(c.p.start) : '') + (c.p.end ? ' تا ' + Store.fmtTime(c.p.end) : ''); }
    else if (PK === 'habit') pd.preview = '«' + pd.name + '»' + (pd.tpw >= 7 ? ' · هر روز' : ' · هفته‌ای ' + Store.fn(pd.tpw) + ' بار') + (pd.time ? ' · ساعت ' + Store.fmtTime(pd.time) : '');
    else if (PK === 'call') pd.preview = 'تماس با «' + pd.name + '»' + (pd.date && pd.date !== Store.todayISO() ? ' · ' + Store.relFromISO(pd.date) : '') + (pd.time ? ' ساعت ' + Store.fmtTime(pd.time) : '');
    else if (PK === 'workout') pd.preview = pd.type + ' — ' + Store.fn(pd.mins) + ' دقیقه برای ' + Store.relFromISO(pd.date || Store.todayISO());
  }
  function saRenderSuggest() {
    try {
      const bz2 = saEl.querySelector('#saBusy'); if (bz2) bz2.style.opacity = '0';
      const box = saEl.querySelector('#saSuggest'); const inp = saEl.querySelector('#saInput');
      let acts = [];
      try { acts = smartActions(inp.value); } catch (e) { acts = []; }
      saActions = acts;
      if (acts.length >= 2) {
        saCur = null;
        const mAsks = [];
        acts.forEach(a => {
          const cl = a.classify, pd2 = a.data;
          if (cl && a.kind === cl.primary && cl.ask) cl.ask.forEach(q => { if (!mAsks.some(x => x.key === q.key)) mAsks.push(q); });
          if (saAnswers.time !== undefined && saAnswers.time !== '__custom__') {
            if (a.kind === 'task' && pd2.p) {
              pd2.p.start = saAnswers.time;
              if (saAnswers.time && pd2.p.estimateMin) { const pp4 = saAnswers.time.split(':').map(Number); const tot4 = pp4[0] * 60 + pp4[1] + pd2.p.estimateMin; pd2.p.end = String(Math.floor(tot4 / 60) % 24).padStart(2, '0') + ':' + String(tot4 % 60).padStart(2, '0'); }
              a.preview = '«' + (pd2.p.title || a.seg).trim() + '»' + (pd2.p.date && pd2.p.date !== Store.todayISO() ? ' · ' + Store.faDateShort(pd2.p.date) : '') + (pd2.p.start ? ' ساعت ' + Store.fmtTime(pd2.p.start) : '') + (pd2.p.end ? ' تا ' + Store.fmtTime(pd2.p.end) : '');
            } else if (a.kind === 'call') {
              pd2.time = saAnswers.time;
              a.preview = 'تماس با «' + pd2.name + '»' + (pd2.date && pd2.date !== Store.todayISO() ? ' · ' + Store.relFromISO(pd2.date) : '') + (pd2.time ? ' ساعت ' + Store.fmtTime(pd2.time) : '');
            }
          }
          if (saAnswers.dur !== undefined) {
            const v2 = saAnswers.dur === '' ? 0 : +saAnswers.dur;
            if (a.kind === 'workout' && v2) { pd2.mins = v2; a.preview = pd2.type + ' — ' + Store.fn(pd2.mins) + ' دقیقه برای ' + Store.relFromISO(pd2.date || Store.todayISO()); }
            else if (a.kind === 'task' && pd2.p && v2) {
              pd2.p.estimateMin = v2;
              if (pd2.p.start && !pd2.p.end) { const pp5 = pd2.p.start.split(':').map(Number); const tot5 = pp5[0] * 60 + pp5[1] + v2; pd2.p.end = String(Math.floor(tot5 / 60) % 24).padStart(2, '0') + ':' + String(tot5 % 60).padStart(2, '0'); }
              a.preview = '«' + (pd2.p.title || a.seg).trim() + '»' + (pd2.p.date && pd2.p.date !== Store.todayISO() ? ' · ' + Store.faDateShort(pd2.p.date) : '') + (pd2.p.start ? ' ساعت ' + Store.fmtTime(pd2.p.start) : '') + (pd2.p.end ? ' تا ' + Store.fmtTime(pd2.p.end) : '');
            }
          }
        });
        box.innerHTML = '<div class="sa-multi"><p class="sa-multi-title">🧠 ' + Store.fn(acts.length) + ' تا کار فهمیدم — هر کدوم رو نمی‌خوای تیکش رو بردار:</p>' +
          acts.map((a, i) => '<label class="sa-row"><input type="checkbox" checked data-sa-idx="' + i + '"><span class="sa-kind-ic sm">' + SA_KINDS[a.kind].icon + '</span><span class="sa-row-tx"><b>' + SA_KINDS[a.kind].short + '</b><small>' + esc(a.preview || a.seg) + '</small></span></label>').join('') +
          (mAsks.length ? mAsks.map(aq => '<div class="sa-ask"><span>❓ ' + aq.q + '</span><div class="sa-ask-opts">' + aq.opts.map(o => '<button type="button" class="sa-chip' + (saAnswers[aq.key] === String(o[1]) ? ' on' : '') + '" data-sa-ask="' + aq.key + '" data-sa-val="' + esc(String(o[1])) + '">' + o[0] + '</button>').join('') + '</div></div>').join('') : '') +
          '<button type="button" class="primary-btn big sa-add-btn" id="saDoAll">انجام همه (' + Store.fn(acts.length) + ' مورد) ✓</button></div>';
        return;
      }
      const c = smartClassify(inp.value);
      saCur = c;
      try { saApplyStored(c); saRepreview(c); } catch (e) {}
      if (!c) { box.innerHTML = '<p class="muted small sa-hint">یه چیزی بنویس؛ خودم حدس می‌زنم به کدوم بخش می‌خوره و می‌تونی خودت هم انتخاب کنی کجا بره.</p>'; return; }
      const primary = c.primary, pk = SA_KINDS[primary];
      const alts = Object.keys(SA_KINDS).filter(k => k !== primary && c.kind[k]).slice(0, 4);
      box.innerHTML =
        '<div class="sa-primary"><span class="sa-kind-ic">' + pk.icon + '</span><div class="sa-primary-tx"><b>' + pk.reason + '</b><small>' + esc(c.kind[primary].preview || '') + '</small></div></div>' +
        '<button type="button" class="primary-btn big sa-add-btn" data-sa-do="' + primary + '">' + pk.btn + '</button>' +
        (alts.length ? '<div class="sa-alts"><span class="muted small">یا بفرست به:</span>' + alts.map(k => '<button type="button" class="sa-chip" data-sa-do="' + k + '">' + SA_KINDS[k].icon + ' ' + SA_KINDS[k].short + '</button>').join('') + '</div>' : '') +
        (c.ask && c.ask.length ? c.ask.map(a => '<div class="sa-ask"><span>❓ ' + a.q + '</span><div class="sa-ask-opts">' + a.opts.map(o => '<button type="button" class="sa-chip' + (saAnswers[a.key] === String(o[1]) ? ' on' : '') + '" data-sa-ask="' + a.key + '" data-sa-val="' + esc(String(o[1])) + '">' + o[0] + '</button>').join('') + '</div></div>').join('') : '');
    } catch (e) {
      try { const box2 = saEl && saEl.querySelector('#saSuggest'); if (box2) box2.innerHTML = '<p class="muted small sa-hint">یه چیزی بنویس؛ خودم حدس می‌زنم.</p>'; } catch (e2) {}
    }
  }

  function openSmartAdd() {
    closeSmartAdd();
    saBd = document.createElement('div'); saBd.className = 'tp-backdrop'; saBd.id = 'saBackdrop';
    document.body.appendChild(saBd);
    saEl = document.createElement('div'); saEl.className = 'sa-sheet'; saEl.id = 'saPanel';
    saEl.setAttribute('role', 'dialog'); saEl.setAttribute('aria-label', 'افزودن هوشمند');
    saEl.innerHTML =
      '<div class="tp-grab"></div>' +
      '<div class="sa-head"><b>افزودن هوشمند</b><span class="muted small">بنویس، خودم می‌فهمم کجا باید بره</span><span class="sa-busy" id="saBusy" aria-hidden="true">⏳</span><button type="button" class="tp-x" id="saX" aria-label="بستن">✕</button></div>' +
      '<input id="saInput" type="text" autocomplete="off" placeholder="مثلاً: رفتن کوه هر روز ساعت ۹ صبح">' +
      '<div id="saSuggest"></div>' +
      '<div class="sa-examples"><span class="muted small">مثال:</span>' +
      '<button type="button" data-sa-ex="رفتن کوه هر روز ساعت ۹ صبح">🏔 رفتن کوه هر روز ۹ صبح</button>' +
      '<button type="button" data-sa-ex="میخوام این ماه ۱۰ کتاب بخونم">🎯 میخوام این ماه ۱۰ کتاب بخونم</button>' +
      '<button type="button" data-sa-ex="تماس با محمد ساعت ۵ عصر">📞 تماس با محمد ساعت ۵ عصر</button>' +
      '<button type="button" data-sa-ex="یه لیوان آب خوردم">💧 یه لیوان آب خوردم</button>' +
      '<button type="button" data-sa-ex="یه ساعت شنا کردم، ۲ لیوان آب خوردم و ناهار قورمه سبزی خوردم">🧠 چندتا با هم: شنا + آب + ناهار</button></div>';
    document.body.appendChild(saEl);
    const inp = saEl.querySelector('#saInput');
    saRenderSuggest();
    setTimeout(() => { try { inp.focus(); } catch (e) {} }, 60);
    inp.addEventListener('input', () => { clearTimeout(saTimer); saAnswers = {}; const bz = saEl.querySelector('#saBusy'); if (bz) bz.style.opacity = '1'; saTimer = setTimeout(saRenderSuggest, 800); });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { if (saActions && saActions.length >= 2) saDoMulti(); else if (saCur) { const k = saCur.primary; if (smartDo(k, Object.assign({}, saCur.kind[k], { p: saCur.p, text: saCur.text }))) closeSmartAdd(); } } });
    saEl.querySelector('#saX').addEventListener('click', closeSmartAdd);
    saBd.addEventListener('click', closeSmartAdd);
    saEl.addEventListener('click', e => {
      const askBtn = e.target.closest ? e.target.closest('[data-sa-ask]') : null;
      if (askBtn && (saCur || saActions.length >= 2)) {
        const akey = askBtn.dataset.saAsk, aval = askBtn.dataset.saVal;
        if (aval === '__custom__') {
          const pd0 = saCur ? (saCur.kind[saCur.primary] || {}) : {};
          const ti = document.createElement('input'); ti.type = 'time';           ti.value = (pd0.p && pd0.p.start) || pd0.time || (() => { try { const _s = new Intl.DateTimeFormat('en-GB', { timeZone: S.settings.tz || undefined, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(Date.now() + 3600000)).split(':'); return String(+_s[0] % 24).padStart(2, '0') + ':' + _s[1]; } catch (e) { return '09:00'; } })();
          ti.addEventListener('change', () => { saAnswers.time = ti.value || ''; saRenderSuggest(); }, { once: true });
          openTimePicker(askBtn, ti);
        } else { saAnswers[akey] = aval; saRenderSuggest(); }
        return;
      }
      if (e.target.closest && e.target.closest('#saDoAll')) { saDoMulti(); return; }
      const doBtn = e.target.closest ? e.target.closest('[data-sa-do]') : null;
      if (doBtn && saCur) { const k = doBtn.dataset.saDo; if (smartDo(k, Object.assign({}, saCur.kind[k], { p: saCur.p, text: saCur.text }))) closeSmartAdd(); return; }
      const exBtn = e.target.closest ? e.target.closest('[data-sa-ex]') : null;
      if (exBtn) { inp.value = exBtn.dataset.saEx; saRenderSuggest(); inp.focus(); }
    });
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSmartAdd(); });

  /* ================= مکمل‌های ورزشی ================= */
  const SUPPLEMENTS = [
    { id: 'whey', name: 'پروتئین وی', img: 'img/sup-whey.jpg', desc: 'زودجذب‌ترین پروتئین؛ بهترین انتخاب بعد تمرین برای ریکاوری و ساخت عضله', dose: '۱ پیمانه بعد تمرین', protein: 24, kcal: 120, equiv: 80, when: 'بعد تمرین' },
    { id: 'creatine', name: 'کراتین مونوهیدرات', img: 'img/sup-creatine.jpg', desc: 'پرمطالعه‌ترین مکمل برای قدرت و حجم عضله؛ در روزهای استراحت هم مصرف می‌شود', dose: '۵ گرم هر روز', protein: 0, kcal: 0, extra: 'بدون کالری', when: 'بعد تمرین' },
    { id: 'bcaa', name: 'بی‌سی‌ای‌ای (BCAA)', img: 'img/sup-bcaa.jpg', desc: 'سه اسیدآمینه شاخه‌دار برای کمترکردن خستگی و حفظ عضله در تمرین‌های طولانی', dose: '۲ کپسول قبل یا حین تمرین', protein: 0, kcal: 10, extra: 'نسبت ۲:۱:۱', when: 'قبل تمرین' },
    { id: 'casein', name: 'کازئین شبانه', img: 'img/sup-casein.jpg', desc: 'پروتئین آهسته‌جذب؛ قبل خواب مصرف می‌شود تا موقع خواب عضله تغذیه شود', dose: '۱ پیمانه قبل خواب', protein: 24, kcal: 110, equiv: 80, when: 'شب' },
    { id: 'gainer', name: 'گینر (جرم‌گیر)', img: 'img/sup-gainer.jpg', desc: 'کالری و پروتئین بالا برای وزن‌گیری؛ مناسب روزهای سنگین تمرین و اشتهای کم', dose: '۱ تا ۲ پیمانه', protein: 30, kcal: 350, equiv: 100, when: 'بعد تمرین' },
    { id: 'omega3', name: 'امگا ۳ (روغن ماهی)', img: 'img/sup-omega3.jpg', desc: 'برای سلامت قلب و مفاصل و کمترشدن التهاب بعد تمرین‌های سنگین', dose: '۱ کپسول همراه غذا', protein: 0, kcal: 10, extra: 'EPA + DHA', when: 'همراه غذا' },
    { id: 'multivit', name: 'مولتی‌ویتامین ورزشی', img: 'img/sup-multivit.jpg', desc: 'ریزمغذی‌های روزانه برای انرژی پایدار و جبران کمبودهای رژیم غذایی', dose: '۱ قرص صبحانه', protein: 0, when: 'صبح' },
    { id: 'vitamind', name: 'ویتامین D3', img: 'img/sup-vitamind.jpg', desc: 'برای استحکام استخوان و عملکرد عضله، مخصوصاً اگر آفتاب زیادی نمی‌گیری', dose: '۱ کپسول همراه غذا', protein: 0, kcal: 0, extra: '۱۰۰۰ IU', when: 'همراه غذا' },
    { id: 'glutamine', name: 'گلوتامین', img: 'img/sup-glutamine.jpg', desc: 'کمک به ریکاوری و تقویت سیستم ایمنی در دوره‌های تمرین سنگین', dose: '۵ گرم قبل خواب', protein: 0, kcal: 20, when: 'شب' },
    { id: 'preworkout', name: 'پری‌ورک‌آوت', img: 'img/sup-preworkout.jpg', desc: 'انرژی و تمرکز قبل تمرین؛ فقط روزهای تمرین و نه نزدیک ساعت خواب', dose: '۱ پیمانه، ۳۰ دقیقه قبل تمرین', protein: 0, kcal: 20, extra: '۲۰۰mg کافئین', when: 'قبل تمرین' },
  ];
  const SUP_WHEN_ORDER = ['صبح', 'قبل تمرین', 'بعد تمرین', 'همراه غذا', 'شب'];
  function supTakenOn(iso) { return (S.suppLog && S.suppLog[iso]) || {}; }
  function renderSupplements() {
    const grid = $('#supGrid'); if (!grid) return;
    const today = Store.todayISO();
    const taken = supTakenOn(today);
    const takenCount = SUPPLEMENTS.filter(s => taken[s.id]).length;
    grid.innerHTML = SUPPLEMENTS.map(s => {
      const on = !!taken[s.id];
      return '<div class="sup-tile' + (on ? ' taken' : '') + '">' +
        '<div class="sup-img"><img src="' + s.img + '" alt="' + esc(s.name) + '" loading="lazy" onerror="this.parentNode.classList.add(\'noimg\');this.remove()"></div>' +
        '<div class="sup-body"><b>' + esc(s.name) + '</b>' +
        '<p class="muted small">' + esc(s.desc) + '</p>' +
        '<div class="chip-row sup-chips" style="margin:6px 0 10px"><span class="chip blue">' + esc(s.dose) + '</span>' + (s.protein ? '<span class="chip green">' + Store.fn(s.protein) + ' گرم پروتئین</span>' : '') + (s.kcal ? '<span class="chip">' + Store.fn(s.kcal) + ' کالری</span>' : '') + (s.equiv ? '<span class="chip">≈ ' + Store.fn(s.equiv) + ' گرم سینه مرغ</span>' : '') + (s.extra ? '<span class="chip">' + esc(s.extra) + '</span>' : '') + '</div>' +
        '<button type="button" class="ghost-btn small sup-toggle' + (on ? ' on' : '') + '" data-sup-toggle="' + s.id + '">' + (on ? 'امروز خوردی ✓' : 'امروز می‌خورم') + '</button></div></div>';
    }).join('');
    let lh = '';
    SUP_WHEN_ORDER.forEach(wh => {
      const items = SUPPLEMENTS.filter(s => s.when === wh);
      if (!items.length) return;
      lh += '<h4 style="margin:12px 0 6px">' + esc(wh) + '</h4>' + items.map(s => {
        const on = !!taken[s.id];
        return '<div class="sup-row"><span><b>' + esc(s.name) + '</b> <span class="muted small">' + esc(s.dose) + '</span></span>' +
          '<button type="button" class="sup-check' + (on ? ' on' : '') + '" data-sup-toggle="' + s.id + '" aria-label="' + esc(s.name) + '">' + ICON(on ? 'i-check' : 'i-plus') + '</button></div>';
      }).join('');
    });
    const tl = $('#supTodayList'); if (tl) tl.innerHTML = lh;
    const chip = $('#supDayChip'); if (chip) chip.textContent = Store.fn(takenCount) + ' از ' + Store.fn(SUPPLEMENTS.length);
    const note = $('#supDayNote');
    if (note) note.textContent = takenCount === SUPPLEMENTS.length ? 'هر ۱۰ مکمل امروز کامل شد؛ آفرین!' : takenCount ? (Store.fn(takenCount) + ' مکمل برای امروز ثبت شده است') : 'هنوز مکملی برای امروز ثبت نشده؛ از فهرست پایین شروع کن.';
    const wb = $('#supWeekBars');
    if (wb) {
      let bh = '<div style="display:flex;align-items:flex-end;gap:8px;height:96px">';
      for (let i = 6; i >= 0; i--) {
        const iso = Store.addDaysISO(today, -i);
        const c = Object.values(supTakenOn(iso)).filter(Boolean).length;
        const hgt = Math.max(8, Math.round(c / SUPPLEMENTS.length * 100));
        bh += '<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;gap:3px">' +
          '<b style="font-size:11px">' + Store.fn(c) + '</b>' +
          '<div style="width:72%;max-width:28px;height:' + hgt + '%;min-height:8px;border-radius:7px 7px 3px 3px;background:' + (i === 0 ? 'var(--green-t)' : 'var(--amber)') + '"></div>' +
          '<span class="muted" style="font-size:10px">' + Store.weekdayFaShort(Store.parseISO(iso)) + '</span></div>';
      }
      wb.innerHTML = bh + '</div>';
    }
    $$('#page-workout [data-sup-toggle]').forEach(btn => btn.addEventListener('click', () => {
      const id = btn.dataset.supToggle;
      const sup = SUPPLEMENTS.find(x => x.id === id); if (!sup) return;
      S.suppLog = S.suppLog || {};
      const day = S.suppLog[today] || (S.suppLog[today] = {});
      day[id] = !day[id];
      if (!day[id]) delete day[id];
      Store.save(); renderSupplements();
      if (day[id]) toast('«' + sup.name + '» برای امروز ثبت شد');
    }));
  }

  function renderExercise() {
    const today = Store.todayISO();
    const wos = (S.workouts || []).filter(w2 => w2.date === today);
    const totMin = wos.reduce((s2, w2) => s2 + (+w2.mins || 0), 0);
    const totKcal = wos.reduce((s2, w2) => s2 + (+w2.kcal || Math.round((+w2.mins || 0) * 4)), 0);
    const goalM = Math.max(10, +S.settings.woGoalMins || 60);
    const wt = $('#woTotalText');
    if (wt) wt.textContent = wos.length ? ('امروز ' + Store.fn(totMin) + ' دقیقه ورزش کردی و حدود ' + Store.fn(totKcal) + ' کالری سوزوندی' + (totMin >= goalM ? '؛ هدف روزانه‌ات کامل شد، آفرین!' : '؛ از هدف روزانه (' + Store.fn(goalM) + ' دقیقه) ' + Store.fn(goalM - totMin) + ' دقیقه مانده.')) : ('امروز هنوز ورزشی ثبت نشده؛ اولین قدمت را بزن — هدف روزانه ' + Store.fn(goalM) + ' دقیقه است.');
    const chip = $('#woStreakChip');
    const st = woStreak();
    if (chip) {
      if (st >= 2) { chip.hidden = false; chip.innerHTML = '<svg style="width:12px;height:12px;vertical-align:-1px"><use href="#i-flame"/></svg> زنجیره ' + Store.fn(st) + ' روزه'; }
      else chip.hidden = true;
    }
    const wb = $('#woWeekBars');
    if (wb) {
      const dayMins = {};
      (S.workouts || []).forEach(w2 => { dayMins[w2.date] = (dayMins[w2.date] || 0) + (+w2.mins || 0); });
      const maxM = Math.max(30, ...Object.values(dayMins));
      let bh = '';
      for (let i = 6; i >= 0; i--) {
        const iso = Store.addDaysISO(today, -i);
        const mins = dayMins[iso] || 0;
        const h = mins ? Math.max(14, Math.round(mins / maxM * 100)) : 5;
        bh += '<div class="wk' + (i === 0 ? ' today' : '') + '"><i style="height:' + h + '%"></i><small>' + Store.weekdayFaShort(Store.parseISO(iso)) + '</small></div>';
      }
      wb.innerHTML = bh;
    }
    const tc = $('#woTypeChips');
    if (tc) tc.innerHTML = WO_TYPES.map(t => '<button type="button" data-wo-type="' + esc(t.name) + '" class="' + (t.name === selWoType ? 'on' : '') + '">' + esc(t.name) + '</button>').join('');
    const mv = $('#woMinVal'); if (mv) mv.textContent = Store.fn(woSelMins) + ' دقیقه';
    const wr = $('#woRange');
    if (wr) { const rv = Math.min(120, Math.max(5, woSelMins)); if (+wr.value !== rv) wr.value = rv; wr.style.setProperty('--fill', ((rv - 5) / 115 * 100).toFixed(1) + '%'); }
    const rate = (WO_TYPES.find(t => t.name === selWoType) || {}).rate || 4;
    const bt = $('#woBurnText'); if (bt) bt.textContent = '≈ ' + Store.fn(Math.round(woSelMins * rate)) + ' کالری می‌سوزونی';
    const mot = $('#woMotiv');
    if (mot) {
      const burnNow = Math.round(woSelMins * rate);
      mot.textContent = woSelMins >= 45
        ? 'فوق‌العاده‌ست! ' + Store.fn(woSelMins) + ' دقیقه ' + selWoType + ' یعنی حدود ' + Store.fn(burnNow) + ' کالری سوزوندی؛ بدنت دارد تغییر می‌کند 🔥'
        : woSelMins >= 20
          ? 'آفرین! داری ' + Store.fn(woSelMins) + ' دقیقه ' + selWoType + ' می‌زنی؛ حدود ' + Store.fn(burnNow) + ' کالری می‌سوزی. ادامه بده 💪'
          : 'شروع کردی و همین مهم‌ترین قدم است 🌱 کم‌کم دقایق را بیشتر کن.';
    }
    const wp = $('#woPresets');
    if (wp) wp.innerHTML = [10, 20, 30, 45, 60].map(m => '<button type="button" data-wo-min="' + m + '" class="' + (m === woSelMins ? 'on' : '') + '">' + Store.fn(m) + ' دقیقه</button>').join('');
    const stg = $('#woStage');
    const stageKey = selWoType + '|' + (S.settings.gender === 'male' ? 'm' : 'f');
    if (stg && stg.dataset.forType !== stageKey) { stg.dataset.forType = stageKey; stg.innerHTML = woArt(selWoType); }
    if (stg) {
      stg.dataset.sport = WO_IMG[selWoType] || '';
      stg.dataset.intense = woSelMins >= 45 ? '1' : '';
      stg.style.setProperty('--wo-dur', Math.max(1.1, 3.4 - woSelMins / 22).toFixed(2) + 's');
      const doneFrac = Math.min(1, totMin / goalM), selFrac = Math.min(1, woSelMins / goalM);
      const pf = stg.querySelector('.wo-prog-fg');
      if (pf) pf.style.strokeDashoffset = String(Math.round(289 * (1 - doneFrac)));
      const ps = stg.querySelector('.wo-prog-sel');
      if (ps) { const selLen = doneFrac >= 1 ? 0 : Math.round(289 * selFrac); ps.style.strokeDasharray = selLen + ' 289'; ps.style.strokeDashoffset = String(-Math.round(289 * doneFrac)); }
      const popKey = selWoType + '|' + woSelMins;
      if (stg.dataset.popKey !== popKey) {
        stg.dataset.popKey = popKey;
        const fr = stg.querySelector('.wo-frame');
        if (fr) { fr.classList.remove('wo-pop'); void fr.offsetWidth; fr.classList.add('wo-pop'); }
        if (mv) { mv.classList.remove('wo-numpop'); void mv.offsetWidth; mv.classList.add('wo-numpop'); }
      }
    }
    const wl = $('#woTodayList');
    if (wl) wl.innerHTML = wos.length ? wos.map(w2 => '<div class="dp-row"><span class="dp-ic">' + ICON('i-flame') + '</span><span style="flex:1">' + esc(w2.name) + '</span><b>' + Store.fn(w2.mins) + ' دقیقه · ' + Store.fn(w2.kcal || Math.round(w2.mins * 4)) + ' کالری</b><button class="icon-btn" data-wo-del="' + w2.id + '" aria-label="حذف ورزش"><svg><use href="#i-trash"/></svg></button></div>').join('') : '<p class="muted small">تمرینی برای امروز ثبت نشده است.</p>';
  }
  function renderCallsPage() {
    const ca = $('#callArt');
    if (ca && !ca.dataset.done) { ca.dataset.done = '1'; ca.innerHTML = phoneArt(); }
    const today = Store.todayISO();
    const calls = (S.calls || []).filter(c => c.date === today);
    const pend = calls.filter(c => !c.done);
    const urg = pend.filter(c => c.urgent);
    const sum = $('#callsSummary');
    if (sum) sum.textContent = calls.length ? ('امروز ' + Store.fn(calls.length) + ' تماس ثبت شده؛ ' + Store.fn(urg.length) + ' تماس فوری انجام‌نشده باقی مانده.') : 'برای امروز تماسی ثبت نشده؛ تماس اول را اضافه کن.';
    const row = c => '<div class="dp-row' + (c.done ? ' done' : '') + '"><input type="checkbox" data-call-toggle="' + c.id + '"' + (c.done ? ' checked' : '') + ' aria-label="تماس انجام شد"><span class="dp-time">' + (c.time ? Store.fmtTime(c.time) : '—') + '</span><span class="dp-ic">' + ICON('i-phone') + '</span><span style="flex:1">' + esc(c.name) + (c.urgent ? ' <span class="mock-chip red sm" style="position:static">فوری</span>' : '') + '</span><button class="icon-btn" data-call-del="' + c.id + '" aria-label="حذف تماس"><svg><use href="#i-trash"/></svg></button></div>';
    const byTime = (a, b) => minOf(a.time) - minOf(b.time);
    const groups = [];
    const g1 = pend.filter(c => c.urgent).sort(byTime), g2 = pend.filter(c => !c.urgent).sort(byTime), g3 = calls.filter(c => c.done).sort(byTime);
    if (g1.length) groups.push('<div class="muted small" style="margin:8px 0 6px;font-weight:800;color:var(--red)">تماس‌های فوری</div>' + g1.map(row).join(''));
    if (g2.length) groups.push('<div class="muted small" style="margin:10px 0 6px;font-weight:800">بقیه تماس‌های امروز</div>' + g2.map(row).join(''));
    if (g3.length) groups.push('<div class="muted small" style="margin:10px 0 6px;font-weight:800">انجام‌شده‌ها</div>' + g3.map(row).join(''));
    const box = $('#callListFull');
    if (box) box.innerHTML = groups.join('') || '<p class="muted small">تماسی برای امروز نداری.</p>';
  }
  function extractEmailTasks(em) {
    let lines = em.body.split(/\n+/).map(s => s.trim().replace(/^[-•*>\s]+/, '')).filter(s => s.length > 1);
    // فقط خطِ صریحِ «موضوع/Subject» عنوان ایمیل است؛ هیچ خط دیگری بی‌صدا حذف نمی‌شود
    if (lines.length && /^(موضوع|subject)\s*[:：]/i.test(lines[0])) lines = lines.slice(1);
    lines = lines.filter(s => !(/^(سلام|با سلام|درود|ارادتمند|با تشکر|باتشکر)/.test(s) && s.length < 24));
    const taskLines = lines;
    let made = 0;
    taskLines.forEach(line => {
      const p = Store.parseQuickAdd(line, S.projects);
      if (!p || !p.title) return;
      S.tasks.push(defaultTask({
        title: p.title, date: p.date || Store.todayISO(), start: p.start || '', end: p.end || '',
        priority: p.priority || 4, tags: [...new Set([...(p.tags || []), 'ایمیل'])], projectId: p.projectId || '',
        estimateMin: p.estimateMin || 0, notes: 'از ایمیل: ' + em.subject,
      }));
      made++;
    });
    em.processed = true; em.made = made;
    Store.save();
    toast(Store.fn(made) + ' کار از ایمیل ساخته شد');
    rerenderCurrent();
  }
  function renderEmails() {
    const box = $('#emailList'); if (!box) return;
    const list = S.emails || [];
    const unproc = list.filter(m => !m.processed).length;
    const meta = $('#emailMeta'); if (meta) meta.textContent = unproc ? Store.fn(unproc) + ' بررسی‌نشده' : '';
    box.innerHTML = list.length ? list.map(m =>
      '<div class="dp-row"><span class="dp-ic">' + ICON('i-mail') + '</span><div style="flex:1;min-width:0"><div class="email-subj">' + esc(m.subject) + '</div><div class="muted small">' + Store.faDateShort(m.date) + ' · ' + Store.fn(m.body.split('\n').filter(s => s.trim()).length) + ' خط</div></div>' +
      (m.processed
        ? '<span class="mock-chip green sm" style="position:static">' + Store.fn(m.made || 0) + ' کار ساخته شد</span>'
        : '<span class="mock-chip amber sm" style="position:static">بررسی نشده</span><button class="ghost-btn" data-email-extract="' + m.id + '">استخراج کارها</button>') +
      '<button class="icon-btn" data-email-del="' + m.id + '" aria-label="حذف ایمیل"><svg><use href="#i-trash"/></svg></button></div>'
    ).join('') : '<p class="muted small" style="margin:0">هنوز ایمیلی اضافه نشده؛ متن اولین ایمیل را بالا بچسبان.</p>';
  }

  /* ================= شروع ================= */

  /* ---------- C13: ۳۶ روش فشردن دکمه — میکرواینترکشن‌های ریلز روی کنترل‌های واقعی ---------- */
  let mxDone = false, mxMagnetEl = null, mxTiltEl = null;
  function mxReduced() { try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }
  function mxRetrigger(el, cls) { if (!el || !el.classList) return; el.classList.remove(cls); try { void el.offsetWidth; } catch (e) {} el.classList.add(cls); }
  function mxLayer() { let l = document.querySelector('.mx-fx-layer'); if (!l) { l = document.createElement('div'); l.className = 'mx-fx-layer'; document.body.appendChild(l); } return l; }
  function mxBurstFx(el, kind) {
    if (!el || mxReduced() || !document.body) return;
    let r = null; try { r = el.getBoundingClientRect(); } catch (e) {}
    const cx = r && r.width ? r.left + r.width / 2 : window.innerWidth / 2;
    const cy = r && r.height ? r.top + r.height / 2 : window.innerHeight / 2;
    const layer = mxLayer(); const parts = [];
    const colors = ['#ff4b1f', '#ffb020', '#34d399', '#ff2e78', '#3b82f6', '#8b5cf6'];
    if (kind === 'react') {
      const faces = ['🔥', '💪', '❤️', '⭐', '🏆'];
      for (let i = 0; i < 5; i++) {
        const s = document.createElement('span'); s.className = 'mx-react-pop'; s.textContent = faces[i % faces.length];
        s.style.left = cx + 'px'; s.style.top = cy + 'px';
        s.style.setProperty('--tx', ((i - 2) * 22) + 'px'); s.style.setProperty('--rot', ((i % 2 ? -1 : 1) * (8 + i * 3)) + 'deg');
        layer.appendChild(s); parts.push(s);
      }
    } else {
      const n = kind === 'confetti' ? 20 : 12;
      for (let i = 0; i < n; i++) {
        const s = document.createElement('span'); s.className = 'mx-particle' + (kind === 'confetti' ? ' mx-confetti' : '');
        const a = (Math.PI * 2 * i) / n + (kind === 'confetti' ? (i % 5) * 0.22 : 0);
        const d = (kind === 'confetti' ? 52 : 38) + (i % 4) * 9;
        s.style.left = cx + 'px'; s.style.top = cy + 'px';
        s.style.background = colors[i % colors.length];
        s.style.setProperty('--tx', Math.cos(a) * d + 'px');
        s.style.setProperty('--ty', Math.sin(a) * d - 14 + 'px');
        s.style.setProperty('--rot', ((i * 67) % 260) + 'deg');
        layer.appendChild(s); parts.push(s);
      }
    }
    setTimeout(() => parts.forEach(s => { try { s.remove(); } catch (e) {} }), 1350);
  }
  function mxRipple(e) {
    if (mxReduced() || !e.target.closest) return;
    const b = e.target.closest('.primary-btn,.ghost-btn,.danger-btn,.mini-btn,.chip-row button,.seg-switch button,.tp-btn');
    if (!b) return;
    let r = null; try { r = b.getBoundingClientRect(); } catch (err) {}
    const w = r && r.width ? r.width : 80, h = r && r.height ? r.height : 36;
    let x = w / 2, y = h / 2;
    if (typeof e.clientX === 'number' && r && r.width) { x = e.clientX - r.left; y = e.clientY - r.top; }
    const s = document.createElement('span'); s.className = 'mx-rip';
    const sz = Math.max(w, h) * 2.2;
    s.style.width = sz + 'px'; s.style.height = sz + 'px'; s.style.left = x + 'px'; s.style.top = y + 'px';
    b.appendChild(s); setTimeout(() => { try { s.remove(); } catch (err) {} }, 620);
  }
  function mxPointerMove(e) {
    if (mxReduced() || !e.target.closest || typeof e.clientX !== 'number') return;
    const row = e.target.closest('.task-row,.habit-row');
    if (row) { const r = row.getBoundingClientRect(); if (r && r.width) { row.style.setProperty('--spot-x', (e.clientX - r.left) + 'px'); row.style.setProperty('--spot-y', (e.clientY - r.top) + 'px'); } }
    const mag = e.target.closest('.mx-magnet');
    if (mag !== mxMagnetEl) { if (mxMagnetEl) mxMagnetEl.style.transform = ''; mxMagnetEl = mag || null; }
    if (mag) { const r = mag.getBoundingClientRect(); if (r && r.width) { let dx = (e.clientX - (r.left + r.width / 2)) * 0.16, dy = (e.clientY - (r.top + r.height / 2)) * 0.22; dx = Math.max(-11, Math.min(11, dx)); dy = Math.max(-7, Math.min(7, dy)); mag.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)'; } }
    const tilt = e.target.closest('.mx-tilt');
    if (tilt !== mxTiltEl) { if (mxTiltEl) mxTiltEl.style.transform = ''; mxTiltEl = tilt || null; }
    if (tilt) { const r = tilt.getBoundingClientRect(); if (r && r.width) { const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5; tilt.style.transform = 'perspective(760px) rotateX(' + (-py * 6).toFixed(2) + 'deg) rotateY(' + (px * 6).toFixed(2) + 'deg)'; } }
  }
  function mxClick(e) {
    if (!e.target.closest) return;
    const btn = e.target.closest('button');
    if (!btn) return;
    const id = btn.id || '';
    if (btn.classList.contains('primary-btn') && !mxReduced()) { const p = document.createElement('span'); p.className = 'mx-ping-ring'; btn.appendChild(p); setTimeout(() => { try { p.remove(); } catch (err) {} }, 650); }
    if (btn.closest('.chip-row,.seg-switch')) mxRetrigger(btn, 'mx-flip');
    if (btn.matches('.t-check,.habit-check')) { mxRetrigger(btn, 'mx-jelly'); mxBurstFx(btn, 'burst'); }
    if (id === 'woSaveBtn') { mxBurstFx(btn, 'confetti'); mxBurstFx(btn, 'react'); }
    if (id === 'fpAdd') { mxRetrigger(btn, 'mx-jelly'); mxBurstFx(btn, 'burst'); }
    if (id === 'quickAddBtn') { const qi = document.getElementById('quickInput'); if (qi && qi.value.trim()) mxRetrigger(btn, 'is-sent'); else mxRetrigger(btn, 'mx-shake'); }
    if (id === 'callAddBtn') { const cn = document.getElementById('callName'); if (cn && !cn.value.trim()) mxRetrigger(btn, 'mx-shake'); }
    if (id === 'bellBtn') { const sv = btn.querySelector('svg'); mxRetrigger(sv, 'mx-ring'); }
    if (id === 'themeBtn') { const sv = btn.querySelector('svg'); mxRetrigger(sv, 'mx-spinonce'); }
    if (btn.classList.contains('mx-loadcheck')) { btn.classList.remove('is-done'); btn.classList.add('is-loading'); setTimeout(() => { btn.classList.remove('is-loading'); btn.classList.add('is-done'); mxRetrigger(btn, 'mx-jelly'); setTimeout(() => btn.classList.remove('is-done'), 950); }, 650); }
    if (btn.classList.contains('mx-copied')) { btn.classList.add('is-copied'); setTimeout(() => btn.classList.remove('is-copied'), 1500); }
    if (btn.classList.contains('mx-added')) { btn.classList.add('is-added'); setTimeout(() => btn.classList.remove('is-added'), 1400); }
    if (id === 'icsExport') { mxRetrigger(btn, 'split-go'); const sv = btn.querySelector('svg'); mxRetrigger(sv, 'mx-dlbounce'); }
    if (id === 'focusStartBtn') { const pb = document.getElementById('focusPauseBtn'); if (pb) pb.classList.add('is-playing'); }
    if (id === 'focusPauseBtn' || id === 'focusResetBtn') { btn.classList.remove('is-playing'); const sb = document.getElementById('focusStartBtn'); if (sb) sb.classList.remove('is-playing'); }
    if (btn.matches('[data-projdel],[data-habitdel],[data-goaldel],[data-routine-del],[data-subdel],[data-attdel],.mini-btn.danger')) mxRetrigger(btn, 'mx-deleting');
    const f = btn.closest('form');
    if (f && (btn.type === 'submit' || id === 'verifyBtn')) {
      const bad = Array.prototype.some.call(f.querySelectorAll('input,select,textarea'), inp => {
        if (inp.type === 'hidden') return false;
        const v = (inp.value || '').trim();
        if (inp.hasAttribute('required') && !v) return true;
        if (inp.type === 'email' && v && !/^\S+@\S+\.\S+$/.test(v)) return true;
        if (inp.type === 'password' && v && v.length < 4) return true;
        return false;
      });
      if (bad) mxRetrigger(btn, 'mx-shake');
    }
    if (id === 'lockBtn2') { setTimeout(() => { const lw = document.getElementById('lockWrap'); if (lw && !lw.hidden) mxRetrigger(btn, 'mx-shake'); }, 380); }
  }
  function enhanceMicroInteractions() {
    if (mxDone) return; mxDone = true;
    const byId = x => document.getElementById(x);
    const add = (el, cls) => { if (el) el.classList.add(cls); };
    const qt = byId('quickTopBtn'); if (qt) { qt.classList.add('mx-magnet'); qt.classList.add('mx-gooey'); }
    add(document.querySelector('.wo-hero'), 'mx-tilt');
    const th = byId('themeBtn'); if (th) { th.classList.add('mx-daynight'); th.classList.add('mx-tilt'); }
    $$('.icon-btn[aria-label]').forEach(b => { if (!b.dataset.tip) b.dataset.tip = b.getAttribute('aria-label') || ''; });
    ['signupBtn', 'loginBtn', 'verifyBtn', 'pinSetBtn', 'woSaveBtn'].forEach(x => { const el = byId(x); if (el) { el.classList.add('mx-loadcheck'); el.classList.add('mx-shine'); } });
    add(byId('lockBtn2'), 'mx-shine');
    const fp = byId('fpAdd'); if (fp) { fp.classList.add('mx-liquid'); fp.classList.add('mx-added'); if (!fp.dataset.done) fp.dataset.done = 'اضافه شد ✓'; }
    const br = byId('backupRestore'); if (br) { br.classList.add('mx-copied'); if (!br.dataset.done) br.dataset.done = 'بازیابی شد ✓'; }
    add(byId('icsExport'), 'mx-sharesplit');
    add(byId('dataDelete'), 'mx-slide');
    add(byId('pinRemoveBtn'), 'mx-hold');
    add(byId('quickAddBtn'), 'mx-send');
    add(byId('focusStartBtn'), 'mx-playpause'); add(byId('focusPauseBtn'), 'mx-playpause');
    add(byId('planNextWeekBtn'), 'mx-arrow');
    add(byId('fpCancel'), 'mx-borderdraw'); add(byId('verifyBack'), 'mx-borderdraw');
    ['fpMinus', 'fpPlus', 'woMinMinus', 'woMinPlus', 'calPrev', 'calNext', 'waterMinus', 'waterPlus'].forEach(x => add(byId(x), 'mx-stepper'));
    const ok = byId('demoOk'); if (ok) { ok.classList.add('mx-roll'); if (!ok.dataset.text) ok.dataset.text = (ok.textContent || '').trim(); }
    document.addEventListener('pointerdown', mxRipple);
    document.addEventListener('pointermove', mxPointerMove);
    document.addEventListener('click', mxClick, true);
  }


  /* ---------- C21: الهام از Me+ — آب روزانه، تقویم خلق و عادت، تنفس عمیق ---------- */
  let hcOff = 0, mcOff = 0;
  const MOOD_EMOJI = { 'عالی': '😄', 'خوب': '🙂', 'معمولی': '😐', 'سخت': '😣', 'بد': '😞' };
  function jalaliMonthOf(off) { const p = Store.jalaliParts(new Date()); const tot = p.jy * 12 + (p.jm - 1) + off; const jy = Math.floor(tot / 12), jm = tot % 12 + 1; return { jy, jm, first: Store.gregorianFromJalali(jy, jm, 1) }; }
  function calCells(jy, jm) { const cells = Store.jalaliMonthGrid(jy, jm); let last = cells.length - 1; while (last > 0 && !cells[last].inMonth) last--; return cells.slice(0, last + 1); }
  function bindCalNav(prevId, nextId, fn) {
    const pv = document.getElementById(prevId), nx = document.getElementById(nextId);
    if (pv && !pv.dataset.bound) { pv.dataset.bound = '1'; pv.addEventListener('click', () => fn(-1)); }
    if (nx && !nx.dataset.bound) { nx.dataset.bound = '1'; nx.addEventListener('click', () => fn(1)); }
  }
  function renderHabitCal() {
    const box = document.getElementById('habitCal'); if (!box) return;
    bindCalNav('habitCalPrev', 'habitCalNext', d => { hcOff += d; renderHabits(); });
    const cm = jalaliMonthOf(hcOff);
    const tEl = $('#habitCalTitle'); if (tEl) tEl.textContent = Store.faMonthNameOf(cm.first);
    const active = S.habits.filter(h => !h.archived);
    if (!active.length) { box.innerHTML = '<p class="muted small">هنوز عادتی نداری؛ با «عادت جدید» اولین را بساز تا تقویمش اینجا دیده شود.</p>'; return; }
    const cells = calCells(cm.jy, cm.jm);
    const todayIso = Store.todayISO();
    let html = '<div class="hcal-grid hcal-head"><span class="hcal-name">عادت</span>' + ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'].map(x => '<span>' + x + '</span>').join('') + '</div>';
    active.forEach(h => {
      html += '<div class="hcal-grid"><span class="hcal-name"><i style="background:' + h.color + '"></i>' + (h.icon ? '<span class="habit-emoji-sm" style="background:' + h.color + '">' + esc(h.icon) + '</span>' : '') + esc(h.name) + '</span>';
      cells.forEach(c => {
        const done = !!(S.habitLog[h.id] && S.habitLog[h.id][c.iso]);
        html += '<button type="button" class="hcal-day' + (done ? ' done' : '') + (c.iso === todayIso ? ' today' : '') + (c.inMonth ? '' : ' dim') + '" data-hcal="' + h.id + '|' + c.iso + '" style="--hc:' + h.color + '" title="' + esc(h.name) + ' — ' + Store.faDateShort(c.iso) + '" aria-pressed="' + (done ? 'true' : 'false') + '" aria-label="' + esc(h.name + ' — ' + Store.faDateShort(c.iso) + (done ? ': انجام شده' : ': انجام نشده')) + '">' + Store.fn(c.jd) + '</button>';
      });
      html += '</div>';
    });
    box.innerHTML = html;
    $$('#habitCal [data-hcal]').forEach(b => b.addEventListener('click', () => {
      const parts = b.dataset.hcal.split('|'); const h = S.habits.find(x => x.id === parts[0]); if (!h) return;
      if (parts[1] > Store.todayISO()) { toast('برای روزهای آینده نمی‌توان عادت را تیک زد'); return; }
      S.habitLog[h.id] = S.habitLog[h.id] || {};
      if (S.habitLog[h.id][parts[1]]) delete S.habitLog[h.id][parts[1]]; else S.habitLog[h.id][parts[1]] = true;
      Store.save(); renderHabits();
    }));
  }

  function renderMoodCal() {
    const box = document.getElementById('moodCal'); if (!box) return;
    bindCalNav('moodCalPrev', 'moodCalNext', d => { mcOff += d; renderReview(); });
    const cm = jalaliMonthOf(mcOff);
    const tEl = $('#moodCalTitle'); if (tEl) tEl.textContent = Store.faMonthNameOf(cm.first);
    const cells = calCells(cm.jy, cm.jm);
    const counts = {};
    let html = '<div class="hcal-grid mood-grid hcal-head"><span></span>' + ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'].map(x => '<span>' + x + '</span>').join('') + '</div><div class="hcal-grid mood-grid">';
    cells.forEach(c => {
      const mood = (S.journal[c.iso] || {}).mood || '';
      if (mood && c.inMonth) counts[mood] = (counts[mood] || 0) + 1;
      const em = MOOD_EMOJI[mood] || '';
      html += '<button type="button" class="hcal-day mood-day' + (mood ? ' has' : '') + (c.iso === Store.todayISO() ? ' today' : '') + (c.inMonth ? '' : ' dim') + '" data-moodday="' + c.iso + '" title="' + Store.weekdayFa(Store.parseISO(c.iso)) + ' ' + Store.faDateShort(c.iso) + (mood ? ' — حس: ' + esc(mood) : '') + '"><span class="md-num">' + Store.fn(c.jd) + '</span>' + (em ? '<span class="md-em">' + em + '</span>' : '') + '</button>';
    });
    html += '</div>';
    const stats = Object.keys(MOOD_EMOJI).filter(k => counts[k]).map(k => MOOD_EMOJI[k] + ' ' + esc(k) + ' ×' + Store.fn(counts[k])).join(' · ');
    html += '<p class="muted small" style="margin:8px 0 0">' + (stats || 'این ماه هنوز حسی ثبت نشده است — روی یک روز بزن و حسش را در ژورنال بنویس.') + '</p>';
    box.innerHTML = html;
    $$('#moodCal [data-moodday]').forEach(b => b.addEventListener('click', () => { const rd = $('#revDate'); if (rd) rd.value = b.dataset.moodday; renderReview(); }));
  }

  function renderWater() {
    const box = document.getElementById('waterBox'); if (!box) return;
    S.water = S.water || {};
    const iso = Store.todayISO();
    const n = Math.max(0, Math.min(12, +S.water[iso] || 0));
    const stk = $('#waterSticker'); if (stk) { const src = 'img/water-' + (S.settings.gender === 'male' ? 'm' : 'f') + '.jpg'; if (stk.getAttribute('src') !== src) stk.setAttribute('src', src); }
    box.classList.toggle('goal', n >= 8);
    const gl = $('#waterGlasses'); if (gl) gl.innerHTML = Array.from({ length: 8 }, (_, i) => '<span class="glass' + (i < n ? ' full' : '') + '">💧</span>').join('');
    const wc = $('#waterCount'); if (wc) wc.textContent = Store.fn(n);
    const wm = $('#waterMl'); if (wm) wm.textContent = Store.fn(n * 250) + ' میلی‌لیتر';
    const wf = $('#waterBarFill'); if (wf) requestAnimationFrame(() => { wf.style.width = Math.min(100, n / 8 * 100) + '%'; });
    const bindW = (el, delta) => {
      if (!el || el.dataset.bound) return; el.dataset.bound = '1';
      el.addEventListener('click', () => {
        S.water = S.water || {};
        const cur = Math.max(0, Math.min(12, +S.water[Store.todayISO()] || 0));
        S.water[Store.todayISO()] = Math.max(0, Math.min(12, cur + delta));
        Store.save(); renderWater();
        if (delta > 0) { const st2 = $('#waterSticker'); if (st2) { st2.classList.remove('sip'); void st2.offsetWidth; st2.classList.add('sip'); } }
        if (delta > 0 && S.water[Store.todayISO()] === 8) toast('هدف آب امروز کامل شد 💧');
      });
    };
    bindW($('#waterPlus'), 1); bindW($('#waterMinus'), -1);
  }
  let brOn = false, brTimer = null, brPhase = 0, brCycles = 0;
  function initBreathing() {
    const btn = document.getElementById('breathBtn'); if (!btn || btn.dataset.bound) return; btn.dataset.bound = '1';
    const circle = $('#breathCircle'), lbl = $('#breathLabel'), cnt = $('#breathCountLbl');
    const phases = [{ t: 'دم…', cls: 'in' }, { t: 'نگه دار…', cls: 'hold' }, { t: 'بازدم…', cls: 'out' }];
    function upd() { if (lbl) lbl.textContent = phases[brPhase].t; if (circle) { circle.classList.remove('in', 'hold', 'out'); circle.classList.add('running', phases[brPhase].cls); } }
    function step() { brPhase = (brPhase + 1) % 3; if (brPhase === 0) { brCycles++; if (cnt) cnt.textContent = Store.fn(brCycles) + ' چرخه'; } upd(); }
    btn.addEventListener('click', () => {
      if (!brOn) { brOn = true; btn.textContent = 'توقف'; upd(); brTimer = setInterval(step, 4000); }
      else { brOn = false; btn.textContent = 'شروع تنفس'; clearInterval(brTimer); if (circle) circle.classList.remove('in', 'hold', 'out', 'running'); if (lbl) lbl.textContent = 'آفرین!'; }
    });
  }

  function init() {
    applyVisualSettings();
    fillSettings();
    bindGlobal();
    enhanceMicroInteractions();
    initBreathing();
    fillProjectSelects();
    fillGoalSelect();
    $('#revDate').value = Store.todayISO();
    // میانبرها در تنظیمات
    $('#shortcutList').innerHTML = [
      ['N', 'کار جدید (تمرکز روی افزودن سریع)'], ['/', 'جستجو'], ['T', 'نمای امروز'],
      ['C', 'تقویم'], ['H', 'عادت‌ها'], ['F', 'تمرکز'], ['Esc', 'بستن'],
    ].map(([k, v]) => '<div><span>' + v + '</span><kbd>' + k + '</kbd></div>').join('');

    window.addEventListener('hashchange', navigate);
    // نمای پیش‌فرض
    const dv = S.settings.defaultView || 'today';
    if (dv !== 'today' && !location.hash) location.hash = '#/' + dv;
    bindAuth();
    if (!Store.currentUser()) showAuth();
    else if (S.settings.pinHash) showLock();
    navigate();
    setTimeout(() => slidePill(currentRoute().nav, true), 60);
    initDemoSystem();
    showOnboarding();
    reminderTick();
    setInterval(reminderTick, 20000);
    if (!Store.storageOK) setTimeout(() => toast('هشدار: ذخیره‌سازی مرورگر در دسترس نیست؛ تغییرات فقط در همین نشست می‌مانند', { type: 'err' }), 900);
    if (Store.restoredBak) setTimeout(() => toast('داده‌های شما چون فایل اصلی خراب شده بود، از آخرین پشتیبان بازیابی شد'), 1100);
    if (S.settings.morningSummary) setTimeout(() => {
      const alerts = buildAlerts();
      if (alerts.length) toast('خلاصه صبح: ' + alerts[0].text);
    }, 1200);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
