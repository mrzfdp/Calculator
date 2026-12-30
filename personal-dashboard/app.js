/* ===== برنامه‌ریز روزانه — App ===== */
(function () {
  'use strict';
  const Store = window.Store;
  const S = Store.state;
  const pad = Store.pad;
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ICON = id => '<svg><use href="#' + id + '"/></svg>';
  const AV_COLORS = ['#2563eb', '#059669', '#d97706', '#7c3aed', '#db2777', '#0891b2', '#65a30d', '#dc2626'];
  const avColor = n => AV_COLORS[[...String(n)].reduce((a, c) => a + c.charCodeAt(0), 0) % AV_COLORS.length];
  const crumbIcons = { today: 'i-grid', calendar: 'i-cal', projects: 'i-folder', habits: 'i-repeat', focus: 'i-zap', goals: 'i-target', review: 'i-book', reports: 'i-chart', archive: 'i-archive', settings: 'i-gear', dayplan: 'i-clock', nutrition: 'i-bowl', calls: 'i-phone' };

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
      '<button class="t-check" data-complete="' + t.id + '" data-iso="' + (iso || '') + '" aria-label="تکمیل">' + ICON('i-check') + '</button>' +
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
  function renderToday() {
    const iso = Store.todayISO();
    const st = S.settings;
    autoApplyDayTemplate();
    const hour = new Date().getHours();
    const greet = hour < 12 ? 'صبح بخیر' : hour < 18 ? 'عصر بخیر' : 'شب بخیر';
    $('#todayGreeting').textContent = st.user ? greet + '، ' + st.user : greet;
    $('#todayDateLine').textContent = Store.faDateFull(new Date()) + ' · ' + Store.weekdayFa(new Date());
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
    $('#todaySummary').innerHTML =
      '<div class="summary-row">' +
      '<span class="summary-stat"><strong>' + Store.fn(open.length) + '</strong> کار باز</span>' +
      '<span class="summary-stat"><strong>' + Store.fn(done.length) + '</strong> انجام‌شده</span>' +
      '<span class="summary-stat"><strong style="color:var(--red)">' + Store.fn(overdueTasks.length) + '</strong> عقب‌افتاده</span>' +
      '<span class="summary-stat"><strong>' + Store.fn(highOpen.length) + '</strong> فوری/مهم</span>' +
      (freeSlots ? '<span class="summary-stat"><strong>' + esc(freeSlots) + '</strong> زمان آزاد پیشنهادی</span>' : '') +
      '</div>' +
      '<div class="summary-tip">' + ICON('i-sparkles' in {} ? 'i-zap' : 'i-zap') + '<span>' + esc(tip) + '</span></div>';
    // عقب‌افتاده‌ها
    const od = overdueTasks.filter(t => !todayProj || (todayProj === 'none' ? !t.projectId : t.projectId === todayProj));
    $('#overdueSec').innerHTML = od.length && todayTab !== 'done' ?
      '<div class="sec-head"><h3 style="color:var(--red)">عقب‌افتاده‌ها</h3><span class="count">' + Store.fn(od.length) + '</span></div>' +
      '<div class="card" style="padding:8px 12px"><div class="task-list" id="overdueList">' +
      od.map(t => { const isoM = lastMissed(t); return taskRowHTML({ t, iso: isoM, done: false }, { overdue: true, showDate: true }); }).join('') +
      '</div></div>' : '';
    bindTaskRows($('#overdueList'));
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
        S.tasks.forEach(t => { if (t.projectId === p.id) t.projectId = ''; });
        S.projects = S.projects.filter(x => x.id !== p.id);
        if (selProject === p.id) selProject = null;
        Store.save(); renderProjects(); fillProjectSelects();
        toast('پروژه حذف شد');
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
    $('#habitTodayList').innerHTML = active.map(h => {
      const done = !!(S.habitLog[h.id] && S.habitLog[h.id][iso]);
      const st = habitStreak(h);
      return '<div class="habit-row' + (done ? ' done' : '') + '"><button class="habit-check" data-habit-toggle="' + h.id + '" aria-label="انجام عادت">' + ICON('i-check') + '</button>' +
        '<div class="t-main"><div class="t-title"><span class="proj-dot" style="background:' + h.color + '"></span>' + esc(h.name) + '</div>' +
        '<div class="t-meta"><span class="chip">هدف: ' + (h.targetPerWeek >= 7 ? 'هر روز' : Store.fn(h.targetPerWeek) + ' بار در هفته') + '</span>' +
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
      return '<div class="card habit-card"><div class="proj-top"><span class="proj-ic" style="background:' + h.color + '">' + ICON('i-flame') + '</span><div><h3>' + esc(h.name) + '</h3><small class="muted">پایبندی ۳۰ روز اخیر: ' + Store.fn(adh) + '٪</small></div>' +
        '<span style="margin-inline-start:auto;display:flex;gap:5px"><button class="t-act" data-habitedit="' + h.id + '">' + ICON('i-pencil') + '</button><button class="t-act" data-habitdel="' + h.id + '">' + ICON('i-trash') + '</button></span></div>' +
        '<div class="adherence-bar"><span data-w="' + adh + '" style="width:0;background:' + h.color + '"></span></div>' +
        '<div class="proj-meta"><span>هدف هفتگی: ' + (h.targetPerWeek >= 7 ? 'هر روز' : Store.fn(h.targetPerWeek) + ' بار') + '</span><span class="streak">' + ICON('i-flame') + ' ' + Store.fn(st) + ' روز</span></div></div>';
    }).join('') || '';
    requestAnimationFrame(() => $$('#habitGrid .adherence-bar span').forEach(s => s.style.width = s.dataset.w + '%'));
    $$('#habitGrid [data-habitedit]').forEach(b => b.addEventListener('click', () => openHabitModal(b.dataset.habitedit)));
    $$('#habitGrid [data-habitdel]').forEach(b => b.addEventListener('click', () => {
      const h = S.habits.find(x => x.id === b.dataset.habitdel);
      confirmModal('حذف عادت', 'عادت «' + h.name + '» و سوابقش حذف شود؟', 'حذف کن', () => {
        S.habits = S.habits.filter(x => x.id !== h.id);
        delete S.habitLog[h.id];
        Store.save(); renderHabits(); toast('عادت حذف شد');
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
      '<div class="modal-actions"><button type="submit" class="primary-btn">' + ICON('i-check') + ' ذخیره عادت</button><button type="button" class="ghost-btn" id="hbCancel">انصراف</button></div></form>');
    let color = h ? h.color : PROJ_COLORS[0];
    $$('#hbColors .accent-dot').forEach(d => d.addEventListener('click', () => { color = d.dataset.color; $$('#hbColors .accent-dot').forEach(x => x.classList.toggle('on', x === d)); }));
    $('#hbCancel').addEventListener('click', closeModal);
    $('#habitForm').addEventListener('submit', e => {
      e.preventDefault();
      const name = $('#hbName').value.trim();
      if (!name) return;
      if (h) { h.name = name; h.targetPerWeek = +$('#hbTarget').value; h.color = color; toast('عادت به‌روز شد'); }
      else { const nh = { id: Store.uid('h'), name, targetPerWeek: +$('#hbTarget').value, color, createdAt: Date.now() }; S.habits.push(nh); S.habitLog[nh.id] = {}; toast('عادت «' + name + '» ساخته شد'); }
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
    $('#goalGrid').innerHTML = S.goals.map(g => {
      const done = goalProgress(g);
      const pctv = g.target ? Math.min(100, Math.round(done / g.target * 100)) : 0;
      const circ = 2 * Math.PI * 30;
      const perLabel = { daily: 'روزانه', weekly: 'هفتگی', monthly: 'ماهانه' }[g.period];
      return '<div class="card goal-card"><div class="card-head"><h3>' + esc(g.title) + '</h3><span class="chip blue">' + perLabel + '</span>' +
        '<button class="t-act" data-goaldel="' + g.id + '" aria-label="حذف هدف">' + ICON('i-trash') + '</button></div>' +
        '<div class="goal-ring-wrap"><span style="position:relative;width:76px;height:76px;flex:0 0 auto"><svg class="mini-ring" viewBox="0 0 76 76"><circle class="ring-bg" cx="38" cy="38" r="30"></circle><circle class="ring-fg" cx="38" cy="38" r="30" style="stroke-dasharray:' + circ + ';stroke-dashoffset:' + circ * (1 - pctv / 100) + '"></circle></svg><span style="position:absolute;inset:0;display:grid;place-items:center;font-weight:900">' + Store.fn(pctv) + '٪</span></span>' +
        '<div><div style="font-size:15px;font-weight:800">' + Store.fn(done) + ' از ' + Store.fn(g.target) + ' ' + esc(g.unit || 'کار') + (done >= g.target ? ' · کامل شد' : '') + '</div><div class="muted small">کارهای مرتبط با این هدف در بازه: ' + Store.fn(S.tasks.filter(t => t.goalId === g.id).length) + ' کار</div></div></div></div>';
    }).join('') || '<div class="empty-box"><strong>هدفی ثبت نشده</strong>با فرم سمت راست اولین هدف را تعریف کن.</div>';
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
  function renderReports() {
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
    const days14 = Array.from({ length: 14 }, (_, i) => Store.addDaysISO(Store.todayISO(), i - 13));
    drawBars($('#repChart'), days14.map(iso => ({ label: Store.faDateShort(iso).split(' ')[0], value: completionsOn(iso) })), '#34d399');
    const days7 = Array.from({ length: 7 }, (_, i) => Store.addDaysISO(Store.todayISO(), i - 6));
    drawBars($('#repFocusChart'), days7.map(iso => ({ label: Store.weekdayFa(Store.parseISO(iso)).slice(0, 4), value: S.focusSessions.filter(s => isoDayOfTs(s.ts) === iso).reduce((x, s) => x + s.minutes, 0) })), '#60a5fa');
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
      dependsOn: $('#tDepends').value || null,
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
    setTimeout(() => { if (!wrap.classList.contains('open')) wrap.hidden = true; }, 280);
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
    return out;
  }
  function renderBell() {
    const list = buildAlerts();
    $('#bellList').innerHTML = list.length ? list.map(a =>
      '<div class="bell-item" data-href="' + a.href + '"><span class="bell-ic ' + a.cls + '">' + ICON(a.icon) + '</span><div><p>' + esc(a.text) + '</p><small>' + esc(a.sub || '') + '</small></div></div>'
    ).join('') : '<div class="sr-empty">هشدار فعالی نیست</div>';
    $$('#bellList .bell-item').forEach(el => el.addEventListener('click', () => { closePops(); location.hash = el.dataset.href; }));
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
    S.tasks.filter(t => !t.archived && (t.title.includes(q) || (t.notes || '').includes(q) || (t.tags || []).some(x => x.includes(q)))).slice(0, 5)
      .forEach(t => items.push({ icon: 'i-check', t: t.title, s: (projById(t.projectId) || {}).title || 'بدون پروژه', act: () => openDrawer(t.id) }));
    S.projects.filter(p => p.title.includes(q)).slice(0, 2)
      .forEach(p => items.push({ icon: 'i-folder', t: p.title, s: 'پروژه', act: () => { selProject = p.id; location.hash = '#/projects'; } }));
    S.habits.filter(h => h.name.includes(q)).slice(0, 2)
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
      const r0 = Store.signup(name, email, $('#suPass').value, phone);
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
    nutrition: {
      title: 'کالری با چشم: اسلایس و قاشق',
      desc: 'غذا را انتخاب کن و بگو چند اسلایس یا چند قاشق خوردی؛ کالری همان لحظه با انیمیشن حساب می‌شود و دفترچه‌ات پر می‌شود.',
      html: '<div class="mock-win"><div class="mock-bar"><i></i><i></i><i></i><span>کالری و ورزش</span></div>' +
        '<div class="mock-row sm demo-rowin" style="--d:.15s"><span class="mock-chip amber sm">پیتزا</span><span style="font-size:12px"><b data-countto="3">۰</b> اسلایس</span><span class="mock-chip red sm demo-pop" style="--d:1.4s"><b data-countto="810">۰</b> کالری</span></div>' +
        '<div class="mock-row sm demo-rowin" style="--d:.5s"><span class="mock-chip amber sm">قورمه‌سبزی</span><span style="font-size:12px"><b data-countto="2">۰</b> کفگیر</span><span class="mock-chip red sm demo-pop" style="--d:2s"><b data-countto="350">۰</b> کالری</span></div>' +
        '<div style="margin-top:10px"><div style="font-size:11.5px;font-weight:800;margin-bottom:5px">ورزش امروز <b data-countto="30">۰</b> دقیقه</div><div class="mock-barline" style="width:100%"><i class="bar-fill" style="--d:.4s;width:60%;background:#34d399"></i></div></div></div>',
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
    nutrition: { sec: 'کالری و ورزش', items: [
      'جستجوی غذای ایرانی و جهانی؛ از قورمه‌سبزی تا پیتزا',
      'مشخص‌کردن مقدار با چشم: چند اسلایس، چند قاشق، چند عدد',
      'حلقه کالری باقی‌مانده امروز نسبت به هدف روزانه',
      'دفترچه غذایی جداگانه برای صبحانه، ناهار، شام و میان‌وعده',
      'ثبت ورزش با نوع و مدت، کالری سوزانده‌شده و نمودار هفته',
      'زنجیره روزهای ورزشی برای حفظ انگیزه',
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
      '': ['today', 'امروز'], dayplan: ['dayplan', 'برنامه روز'], nutrition: ['nutrition', 'کالری و ورزش'], calls: ['calls', 'تماس‌ها'], calendar: ['calendar', 'تقویم'], projects: ['projects', 'پروژه‌ها'],
      habits: ['habits', 'عادت‌ها و روتین‌ها'], focus: ['focus', 'تمرکز'], goals: ['goals', 'اهداف'],
      review: ['review', 'مرور و ژورنال'], reports: ['reports', 'گزارش‌ها'], archive: ['archive', 'آرشیو'], settings: ['settings', 'تنظیمات'],
    };
    const m = map[a || ''] || map[''];
    return { page: m[0], nav: m[0], title: m[1] };
  }
  const PAGE_EL = { today: 'page-today', dayplan: 'page-dayplan', nutrition: 'page-nutrition', calls: 'page-calls', calendar: 'page-calendar', projects: 'page-projects', habits: 'page-habits', focus: 'page-focus', goals: 'page-goals', review: 'page-review', reports: 'page-reports', archive: 'page-archive', settings: 'page-settings' };
  function renderRoute(r) {
    switch (r.page) {
      case 'today': renderToday(); renderEmails(); break;
      case 'dayplan': renderDayPlan(); break;
      case 'nutrition': renderNutrition(); break;
      case 'calls': renderCallsPage(); break;
      case 'calendar': renderCalendar(); break;
      case 'projects': renderProjects(); break;
      case 'habits': renderHabits(); break;
      case 'focus': renderFocus(); break;
      case 'goals': renderGoals(); break;
      case 'review': renderReview(); break;
      case 'reports': renderReports(); break;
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

  /* ================= تنظیمات ================= */
  function fillSettings() {
    const st = S.settings;
    $('#setTheme').value = st.theme;
    $('#setFontSize').value = st.fontSize;
    $('#setDefaultView').value = st.defaultView;
    $('#setUser').value = st.user || '';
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
    $('#quickTopBtn').addEventListener('click', () => {
      if (currentRoute().page !== 'today') location.hash = '#/';
      setTimeout(() => $('#quickInput').focus(), 80);
    });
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
    const calBtn = $('#calAddBtn');
    if (calBtn) calBtn.addEventListener('click', () => {
      const name = $('#calName').value.trim(), kcal = +$('#calVal').value;
      if (!name || !(kcal > 0)) { toast('نام غذا و مقدار کالری را بنویس', { type: 'err' }); return; }
      S.meals = S.meals || [];
      S.meals.push({ id: Store.uid('meal'), name, kcal: Math.round(kcal), date: Store.todayISO() });
      Store.save(); $('#calName').value = ''; $('#calVal').value = ''; rerenderCurrent();
    });
    const woBtn = $('#woAddBtn');
    if (woBtn) woBtn.addEventListener('click', () => {
      const name = $('#woName').value.trim(), mins = +$('#woMins').value;
      if (!name || !(mins > 0)) { toast('نوع ورزش و مدت آن را بنویس', { type: 'err' }); return; }
      S.workouts = S.workouts || [];
      S.workouts.push({ id: Store.uid('wo'), name, mins: Math.round(mins), date: Store.todayISO() });
      Store.save(); $('#woName').value = ''; $('#woMins').value = ''; rerenderCurrent();
    });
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
      if (xd) { S.calls = (S.calls || []).filter(m => m.id !== xd.dataset.callDel); Store.save(); rerenderCurrent(); return; }
      const xe = e.target.closest ? e.target.closest('[data-email-extract]') : null;
      if (xe) { const em = (S.emails || []).find(m => m.id === xe.dataset.emailExtract); if (em) extractEmailTasks(em); return; }
      const xm = e.target.closest ? e.target.closest('[data-email-del]') : null;
      if (xm) { S.emails = (S.emails || []).filter(m => m.id !== xm.dataset.emailDel); Store.save(); rerenderCurrent(); }
    });
    document.addEventListener('change', e => {
      const ct = e.target.closest ? e.target.closest('[data-call-toggle]') : null;
      if (ct) { const c = (S.calls || []).find(x => x.id === ct.dataset.callToggle); if (c) { c.done = ct.checked; Store.save(); rerenderCurrent(); } }
    });
    // کالری و ورزش
    const fsEl = $('#foodSearch');
    if (fsEl) fsEl.addEventListener('input', e => { foodQuery = e.target.value.trim(); renderFoodResults(); });
    document.addEventListener('click', e => {
      const fb = e.target.closest ? e.target.closest('[data-food]') : null;
      if (fb) { selectFood(fb.dataset.food); return; }
      const mc = e.target.closest ? e.target.closest('[data-meal]') : null;
      if (mc) { selMeal = mc.dataset.meal; updatePicker(); return; }
      const wc = e.target.closest ? e.target.closest('[data-wo-type]') : null;
      if (wc) { selWoType = wc.dataset.woType; renderExercise(); }
    });
    const fpM = $('#fpMinus'), fpP = $('#fpPlus'), fpQin = $('#fpQty');
    if (fpM) fpM.addEventListener('click', () => { selQty = Math.max(1, selQty - 1); updatePicker(); });
    if (fpP) fpP.addEventListener('click', () => { selQty = Math.min(30, selQty + 1); updatePicker(); });
    if (fpQin) fpQin.addEventListener('change', e => { const v = Math.round(+e.target.value); selQty = isNaN(v) ? 1 : Math.max(1, Math.min(30, v)); updatePicker(); });
    const fpA = $('#fpAdd');
    if (fpA) fpA.addEventListener('click', () => {
      if (!selFood) return;
      const foodName = selFood.name;
      S.meals = S.meals || [];
      S.meals.push({ id: Store.uid('meal'), name: foodName, kcal: selFood.kcal * selQty, qty: selQty, unit: selFood.unit, meal: selMeal, foodId: selFood.id, date: Store.todayISO() });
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
      else if (k === '/' || ((e.ctrlKey || e.metaKey) && k === 'k')) { e.preventDefault(); $('#globalSearch').focus(); }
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
    const inbox = liveTasks().filter(t => !t.date && !Store.isRecurring(t) && t.status !== 'done')
      .sort((a, b) => Store.taskScore(b, iso) - Store.taskScore(a, iso));
    if (!inbox.length) { toast('کار بدون تاریخی برای برنامه‌ریزی نیست؛ روزت کامل است'); return; }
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
      items.forEach(it => S.tasks.push(defaultTask({ title: it.title, date: it.date, start: it.start, end: it.end })));
      Store.save();
      toast(Store.fn(items.length) + ' رویداد از تقویم وارد شد');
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
    { id: 'rice', name: 'برنج پخته', kcal: 25, unit: 'قاشق غذاخوری', kind: 'spoon', aliases: 'rice برنج' },
    { id: 'ghormeh', name: 'قورمه‌سبزی', kcal: 175, unit: 'کفگیر', kind: 'bowl', aliases: 'ghormeh sabzi خورشت' },
    { id: 'gheimeh', name: 'خورشت قیمه', kcal: 160, unit: 'کفگیر', kind: 'bowl', aliases: 'gheimeh خورشت' },
    { id: 'fesenjan', name: 'خورشت فسنجان', kcal: 210, unit: 'کفگیر', kind: 'bowl', aliases: 'fesenjan خورشت' },
    { id: 'joojeh', name: 'جوجه‌کباب', kcal: 220, unit: 'سیخ', kind: 'piece', aliases: 'joojeh kabab جوجه' },
    { id: 'koobideh', name: 'کباب کوبیده', kcal: 300, unit: 'سیخ', kind: 'piece', aliases: 'koobideh کباب' },
    { id: 'kababBarg', name: 'کباب برگ', kcal: 320, unit: 'سیخ', kind: 'piece', aliases: 'kabab برگ کباب' },
    { id: 'friedChicken', name: 'مرغ سوخاری', kcal: 250, unit: 'عدد', kind: 'piece', aliases: 'fried chicken مرغ' },
    { id: 'fries', name: 'سیب‌زمینی سرخ‌کرده', kcal: 310, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'fries potato سیب زمینی' },
    { id: 'pizza', name: 'پیتزا', kcal: 270, unit: 'اسلایس', kind: 'slice', aliases: 'pizza' },
    { id: 'burger', name: 'برگر', kcal: 550, unit: 'عدد', kind: 'piece', aliases: 'burger hamburger همبرگر' },
    { id: 'chickenSand', name: 'ساندویچ مرغ', kcal: 450, unit: 'عدد', kind: 'piece', aliases: 'sandwich ساندویچ' },
    { id: 'pasta', name: 'ماکارونی پخته', kcal: 160, unit: '۱۰۰ گرم', kind: 'bowl', aliases: 'pasta spaghetti ماکارونی اسپاگتی' },
    { id: 'egg', name: 'تخم‌مرغ آب‌پز', kcal: 78, unit: 'عدد', kind: 'piece', aliases: 'egg تخم مرغ' },
    { id: 'nimroo', name: 'نیمرو', kcal: 90, unit: 'عدد', kind: 'piece', aliases: 'fried egg نیمرو تخم مرغ' },
    { id: 'sangak', name: 'نان سنگک', kcal: 75, unit: 'یک کف دست', kind: 'piece', aliases: 'sangak نان سنگک' },
    { id: 'lavash', name: 'نان لواش', kcal: 180, unit: 'عدد', kind: 'piece', aliases: 'lavash نان لواش' },
    { id: 'baguette', name: 'نان باگت', kcal: 140, unit: '۳۰ گرم', kind: 'piece', aliases: 'baguette نان باگت' },
    { id: 'apple', name: 'سیب', kcal: 95, unit: 'عدد', kind: 'piece', aliases: 'apple سیب' },
    { id: 'banana', name: 'موز', kcal: 105, unit: 'عدد', kind: 'piece', aliases: 'banana موز' },
    { id: 'orange', name: 'پرتقال', kcal: 62, unit: 'عدد', kind: 'piece', aliases: 'orange پرتقال' },
    { id: 'yogurt', name: 'ماست', kcal: 120, unit: 'لیوان', kind: 'cup', aliases: 'yogurt ماست' },
    { id: 'milk', name: 'شیر', kcal: 150, unit: 'لیوان', kind: 'cup', aliases: 'milk شیر' },
    { id: 'cheese', name: 'پنیر', kcal: 90, unit: '۳۰ گرم', kind: 'piece', aliases: 'cheese پنیر' },
    { id: 'butter', name: 'کره', kcal: 35, unit: 'قاشق چای‌خوری', kind: 'spoon', aliases: 'butter کره' },
    { id: 'honey', name: 'عسل', kcal: 64, unit: 'قاشق غذاخوری', kind: 'spoon', aliases: 'honey عسل' },
    { id: 'soda', name: 'نوشابه', kcal: 140, unit: 'لیوان', kind: 'cup', aliases: 'soda cola coke نوشابه کوکاکولا' },
    { id: 'juice', name: 'آبمیوه', kcal: 110, unit: 'لیوان', kind: 'cup', aliases: 'juice آبمیوه' },
    { id: 'cake', name: 'کیک و شیرینی', kcal: 250, unit: 'عدد', kind: 'piece', aliases: 'cake شیرینی کیک' },
    { id: 'choc', name: 'شکلات', kcal: 45, unit: 'یک حبه', kind: 'piece', aliases: 'chocolate شکلات' },
    { id: 'nuts', name: 'پسته و آجیل', kcal: 160, unit: 'یک مشت', kind: 'piece', aliases: 'nuts پسته آجیل' },
    { id: 'soup', name: 'سوپ', kcal: 150, unit: 'کاسه', kind: 'bowl', aliases: 'soup سوپ' },
    { id: 'ash', name: 'آش رشته', kcal: 280, unit: 'کاسه', kind: 'bowl', aliases: 'ash رشته آش' },
    { id: 'adasi', name: 'عدسی', kcal: 230, unit: 'کاسه', kind: 'bowl', aliases: 'adasi عدسی' },
    { id: 'halim', name: 'حلیم', kcal: 270, unit: 'کاسه', kind: 'bowl', aliases: 'halim حلیم' },
    { id: 'mastKhiar', name: 'ماست و خیار', kcal: 120, unit: 'کاسه', kind: 'bowl', aliases: 'ماست خیار' },
    { id: 'doogh', name: 'دوغ', kcal: 60, unit: 'لیوان', kind: 'cup', aliases: 'doogh دوغ' },
    { id: 'boiledPotato', name: 'سیب‌زمینی آب‌پز', kcal: 110, unit: 'عدد', kind: 'piece', aliases: 'potato سیب زمینی' },
    { id: 'olivieh', name: 'سالاد الویه', kcal: 90, unit: 'قاشق غذاخوری', kind: 'spoon', aliases: 'الویه سالاد' },
    { id: 'tea', name: 'چای بدون قند', kcal: 0, unit: 'لیوان', kind: 'cup', aliases: 'tea چای' },
    { id: 'coffee', name: 'قهوه', kcal: 2, unit: 'فنجان', kind: 'cup', aliases: 'coffee قهوه' },
    { id: 'grilledFish', name: 'ماهی کبابی', kcal: 180, unit: '۱۰۰ گرم', kind: 'piece', aliases: 'fish ماهی' },
    { id: 'falafel', name: 'فلافل', kcal: 60, unit: 'عدد', kind: 'piece', aliases: 'falafel فلافل' },
    { id: 'kashk', name: 'کشک بادمجان', kcal: 150, unit: 'کاسه', kind: 'bowl', aliases: 'کشک بادمجان' },
    { id: 'tuna', name: 'تن ماهی', kcal: 200, unit: 'نصف قوطی', kind: 'piece', aliases: 'tuna تن ماهی' },
  ];
  const FOOD_POPULAR = ['pizza', 'rice', 'ghormeh', 'burger', 'egg', 'sangak', 'apple', 'soda'];
  const WO_TYPES = [
    { name: 'پیاده‌روی', rate: 4 }, { name: 'دویدن', rate: 11 }, { name: 'بدنساری', rate: 6 },
    { name: 'شنا', rate: 9 }, { name: 'دوچرخه‌سواری', rate: 7 }, { name: 'یوگا', rate: 3 },
    { name: 'طناب زدن', rate: 11 }, { name: 'فوتبال', rate: 9 },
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
    if (kind === 'slice') return '<svg class="food-unit" ' + st + ' viewBox="0 0 40 44"><path d="M6 9 L34 9 L20 39 Z" fill="#f7c948" stroke="#d97706" stroke-width="2" stroke-linejoin="round"/><path d="M6 9 Q20 3 34 9 L31 13 Q20 8 9 13 Z" fill="#b45309"/><circle cx="17" cy="17" r="2.4" fill="#dc2626"/><circle cx="23" cy="22" r="2.4" fill="#dc2626"/><circle cx="19" cy="28" r="2.2" fill="#16a34a"/></svg>';
    if (kind === 'spoon') return '<svg class="food-unit" ' + st + ' viewBox="0 0 24 44"><ellipse cx="12" cy="10" rx="7" ry="8" fill="#e5e7eb" stroke="#9ca3af" stroke-width="1.6"/><ellipse cx="12" cy="10" rx="4.4" ry="5.2" fill="#f59e0b"/><rect x="10.6" y="16" width="2.8" height="25" rx="1.4" fill="#9ca3af"/></svg>';
    if (kind === 'cup') return '<svg class="food-unit" ' + st + ' viewBox="0 0 32 44"><path d="M7 8 h18 l-2 29 a3 3 0 0 1-3 3 h-8 a3 3 0 0 1-3-3 Z" fill="#7dd3fc" stroke="#0284c7" stroke-width="1.8" stroke-linejoin="round"/><path d="M8.6 16 h14.8" stroke="#e0f2fe" stroke-width="3"/></svg>';
    if (kind === 'bowl') return '<svg class="food-unit" ' + st + ' viewBox="0 0 44 36"><path d="M4 12 h36 a18 14 0 0 1-36 0Z" fill="#f59e0b" stroke="#b45309" stroke-width="2"/><path d="M5 12 q17 -6 34 0" fill="#92400e"/><path d="M14 6 q2 -3 0 -5 M22 5 q2 -3 0 -5 M30 6 q2 -3 0 -5" stroke="#9ca3af" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>';
    return '<svg class="food-unit" ' + st + ' viewBox="0 0 40 40"><circle cx="20" cy="20" r="14" fill="#fbbf24" stroke="#d97706" stroke-width="2"/><circle cx="15" cy="16" r="3" fill="#fff7ed" opacity=".75"/></svg>';
  }
  function renderFoodResults() {
    const box = $('#foodResults'); if (!box) return;
    const q = foodQuery.trim().toLowerCase();
    const list = !q ? FOOD_POPULAR.map(foodById).filter(Boolean) : FOODS.filter(f => (f.name + ' ' + (f.aliases || '')).toLowerCase().includes(q));
    box.innerHTML = list.length ? list.map(f =>
      '<button type="button" class="food-btn' + (selFood && selFood.id === f.id ? ' sel' : '') + '" data-food="' + f.id + '"><b>' + esc(f.name) + '</b><span>' + Store.fn(f.kcal) + ' کالری / ' + esc(f.unit) + '</span></button>'
    ).join('') : '<p class="muted small">غذایی با این نام پیدا نشد؛ املای دیگری را امتحان کن.</p>';
    const qc = $('#foodQuick');
    if (qc) qc.innerHTML = FOOD_POPULAR.map(foodById).filter(Boolean).map(f => '<button type="button" data-food="' + f.id + '">' + esc(f.name) + '</button>').join('');
  }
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
    const unitLbl = /^\d/.test(selFood.unit) ? 'واحد (' + selFood.unit + ')' : selFood.unit;
    $('#fpQ').textContent = 'چند ' + unitLbl + ' خوردی؟';
    const show = Math.min(selQty, 10);
    let vis = '';
    for (let i = 0; i < show; i++) vis += unitSvg(selFood.kind, i);
    if (selQty > 10) vis += '<span class="food-more">+' + Store.faDigits(String(selQty - 10)) + '</span>';
    const fv = $('#foodVisual'); if (fv) fv.innerHTML = vis;
    animateNum($('#fpTotal'), selFood.kcal * selQty);
    $$('#fpMeals [data-meal]').forEach(b => b.classList.toggle('on', b.dataset.meal === selMeal));
  }
  function renderNutrition() {
    const today = Store.todayISO();
    const nd = $('#nutDate'); if (nd) nd.textContent = Store.faDateShort(today);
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
      dh += rows.map(m => '<div class="dp-row"><span class="dp-ic">' + ICON('i-bowl') + '</span><span style="flex:1">' + esc(m.name) + (m.qty ? ' <span class="muted small">(' + Store.fn(m.qty) + ' ' + esc(m.unit || '') + ')</span>' : '') + '</span><b>' + Store.fn(m.kcal) + ' کالری</b><button class="icon-btn" data-cal-del="' + m.id + '" aria-label="حذف غذا"><svg><use href="#i-trash"/></svg></button></div>').join('');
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
  function renderExercise() {
    const today = Store.todayISO();
    const wos = (S.workouts || []).filter(w2 => w2.date === today);
    const totMin = wos.reduce((s2, w2) => s2 + (+w2.mins || 0), 0);
    const totKcal = wos.reduce((s2, w2) => s2 + (+w2.kcal || Math.round((+w2.mins || 0) * 4)), 0);
    const wt = $('#woTotalText');
    if (wt) wt.textContent = wos.length ? ('امروز ' + Store.fn(totMin) + ' دقیقه ورزش کردی و حدود ' + Store.fn(totKcal) + ' کالری سوزوندی.') : 'امروز هنوز ورزشی ثبت نشده؛ حتی ۱۰ دقیقه پیاده‌روی هم شروع خوبی است.';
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
        bh += '<div class="wk' + (i === 0 ? ' today' : '') + '"><i style="height:' + h + '%"></i><small>' + Store.weekdayFa(Store.parseISO(iso)).slice(0, 2) + '</small></div>';
      }
      wb.innerHTML = bh;
    }
    const tc = $('#woTypeChips');
    if (tc) tc.innerHTML = WO_TYPES.map(t => '<button type="button" data-wo-type="' + esc(t.name) + '" class="' + (t.name === selWoType ? 'on' : '') + '">' + esc(t.name) + '</button>').join('');
    const mv = $('#woMinVal'); if (mv) mv.textContent = Store.fn(woSelMins) + ' دقیقه';
    const rate = (WO_TYPES.find(t => t.name === selWoType) || {}).rate || 4;
    const bt = $('#woBurnText'); if (bt) bt.textContent = '≈ ' + Store.fn(Math.round(woSelMins * rate)) + ' کالری می‌سوزونی';
    const wl = $('#woTodayList');
    if (wl) wl.innerHTML = wos.length ? wos.map(w2 => '<div class="dp-row"><span class="dp-ic">' + ICON('i-flame') + '</span><span style="flex:1">' + esc(w2.name) + '</span><b>' + Store.fn(w2.mins) + ' دقیقه · ' + Store.fn(w2.kcal || Math.round(w2.mins * 4)) + ' کالری</b><button class="icon-btn" data-wo-del="' + w2.id + '" aria-label="حذف ورزش"><svg><use href="#i-trash"/></svg></button></div>').join('') : '<p class="muted small">تمرینی برای امروز ثبت نشده است.</p>';
  }
  function renderCallsPage() {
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
    const lines = em.body.split(/\n+/).map(s => s.trim().replace(/^[-•*>\s]+/, '')).filter(s => s.length > 1);
    // خط اول معمولاً عنوان ایمیل است؛ فقط وقتی نشانه کار دارد (ساعت/روز/اولویت/برچسب) به کار تبدیل می‌شود
    const taskLines = (lines.length > 1 && !/ساعت|امروز|فردا|پس‌فردا|شنبه|یکشنبه|دوشنبه|سه‌شنبه|چهارشنبه|پنجشنبه|جمعه|!|#/.test(lines[0])) ? lines.slice(1) : lines;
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
  function init() {
    applyVisualSettings();
    fillSettings();
    bindGlobal();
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
    if (S.settings.morningSummary) setTimeout(() => {
      const alerts = buildAlerts();
      if (alerts.length) toast('خلاصه صبح: ' + alerts[0].text);
    }, 1200);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
