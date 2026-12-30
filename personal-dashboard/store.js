/* ===== Nimbra V6 — Store: seed فارسی، state، persistence ===== */
(function () {
  'use strict';

  /* ---------- RNG قطعی ---------- */
  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rng = mulberry32(20261028);
  const ri = (a, b) => a + Math.floor(rng() * (b - a + 1));
  const pick = arr => arr[Math.floor(rng() * arr.length)];
  const uid = p => p + Math.random().toString(36).slice(2, 9);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- فرمت‌ها (فارسی) ---------- */
  const LOC = 'fa-IR';
  const nf = new Intl.NumberFormat(LOC);
  const nfDec = new Intl.NumberFormat(LOC, { maximumFractionDigits: 1 });
  function fn(n) { return nf.format(Math.round(+n || 0)); }
  function money(n) { return fn(n) + ' ' + (S.settings ? S.settings.currency : 'دلار'); }
  function pct(v, dec = 1) {
    const f = new Intl.NumberFormat(LOC, { style: 'percent', maximumFractionDigits: dec, minimumFractionDigits: dec === 1 ? 1 : 0 });
    return f.format((+v || 0) / 100);
  }
  const rtf = new Intl.RelativeTimeFormat(LOC, { numeric: 'auto' });
  function relDay(daysAgo) { return rtf.format(-Math.round(daysAgo || 0), 'day'); }
  function faDate(ts) {
    try { return new Intl.DateTimeFormat(LOC, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(ts)); }
    catch (e) { return ''; }
  }
  function faMonth(ts) {
    try { return new Intl.DateTimeFormat(LOC, { month: 'long', year: 'numeric' }).format(new Date(ts)); }
    catch (e) { return ''; }
  }

  /* ---------- ثوابت ---------- */
  const PLANS = [
    { key: 'Solo', label: 'انفرادی', color: '#60a5fa' },
    { key: 'Practice', label: 'تمرینی', color: '#34d399' },
    { key: 'Group', label: 'گروهی', color: '#fbbf24' },
    { key: 'Enterprise', label: 'سازمانی', color: '#a78bfa' },
  ];
  const planLabel = k => (PLANS.find(p => p.key === k) || {}).label || k;
  const planColor = k => (PLANS.find(p => p.key === k) || {}).color || '#94a3b8';
  const STATUS = {
    paying: { label: 'پرداخت‌کننده', cls: 'green' },
    trial: { label: 'آزمایشی', cls: 'blue' },
    pastdue: { label: 'معوق', cls: 'amber' },
    cancelled: { label: 'لغوشده', cls: 'red' },
  };
  const SEED_MRR_TARGET = { Solo: 5478, Practice: 17500, Group: 12781, Enterprise: 13026 };

  /* ---------- ساخت داده اولیه (Seed) ---------- */
  function seedClinics() {
    const cores = ['لبخند', 'مهر', 'آفتاب', 'آرامش', 'سلامت', 'نور', 'شفا', 'امید', 'پارس', 'سینا', 'بهار', 'گلستان', 'یاس', 'نیلوفر', 'ارم', 'تندرست', 'بهبود', 'آوا', 'درمان', 'همراه'];
    const kinds = ['کلینیک', 'درمانگاه', 'مرکز درمانی', 'مطب تخصصی'];
    const cities = ['تهران', 'مشهد', 'اصفهان', 'شیراز', 'تبریز', 'کرج', 'قم', 'اهواز', 'کرمان', 'یزد', 'رشت', 'زاهدان'];
    const owners = ['سارا محمدی', 'علی رضایی', 'مریم کریمی', 'رضا احمدی', 'زهرا حسینی', 'امیر صادقی', 'نگار موسوی', 'حسین نجفی', 'فاطمه عزیزی', 'مهدی قاسمی', 'لیلا مرادی', 'کامران پور'];
    const used = new Set();
    const name = () => {
      for (let i = 0; i < 40; i++) {
        const n = pick(kinds) + ' ' + pick(cores) + ' ' + pick(cities);
        if (!used.has(n)) { used.add(n); return n; }
      }
      const n = pick(kinds) + ' ' + pick(cores) + ' ' + ri(2, 99); used.add(n); return n;
    };
    const planCount = { Solo: 66, Practice: 84, Group: 26, Enterprise: 9 }; // فقط پرداخت‌کننده+معوق = ۱۸۵
    const planRange = { Solo: [29, 165], Practice: [90, 420], Group: [260, 760], Enterprise: [680, 2400] };
    const planSeats = { Solo: [1, 3], Practice: [3, 9], Group: [8, 22], Enterprise: [18, 60] };
    const clinics = [];
    let serial = 0;
    const mk = (plan, status) => {
      serial++;
      const [a, b] = planRange[plan];
      return {
        id: 'c' + serial,
        name: name(),
        plan, status,
        owner: pick(owners),
        city: pick(cities),
        seats: ri(planSeats[plan][0], planSeats[plan][1]),
        mrr: status === 'cancelled' ? 0 : ri(a, b),
        health: ri(52, 98),
        usage: ri(35, 100),
        lastActiveDays: ri(0, 6),
        createdDays: ri(30, 400),
      };
    };
    PLANS.forEach(p => { for (let i = 0; i < planCount[p.key]; i++) clinics.push(mk(p.key, 'paying')); });
    // ۶ معوق (از مجموع ۱۸۵ پرداخت‌کننده بیرون می‌آیند: ۶ تا از پرداخت‌کننده‌ها معوق می‌شوند)
    for (let i = 0; i < 6; i++) clinics[i * 17].status = 'pastdue';
    // ۱۹ آزمایشی + ۸ لغوشده
    for (let i = 0; i < 19; i++) { const c = mk(pick(PLANS).key, 'trial'); c.mrr = 0; c.health = ri(38, 92); c.lastActiveDays = ri(0, 3); clinics.push(c); }
    for (let i = 0; i < 8; i++) { const c = mk(pick(PLANS).key, 'cancelled'); c.health = ri(3, 25); clinics.push(c); }
    // تنظیم دقیق مجموع MRR هر پلن روی اعداد دمو
    rebalancePlans(clinics);
    // دقیقاً ۲۴ کلینیک در معرض خطر با مجموع MRR‏ ‏۶٬۸۶۳ (عدد دموی اصلی) — فقط پرچم سلامت عوض می‌شود، MRR پلن‌ها دست نمی‌خورد
    const paying = clinics.filter(c => c.status === 'paying' || c.status === 'pastdue');
    const chosen = new Set();
    for (let i = 0; i < 24; i++) chosen.add(paying[(i * 7) % paying.length]);
    let rsum = [...chosen].reduce((s, c) => s + c.mrr, 0);
    let guard = 0;
    while (Math.abs(rsum - 6863) > 40 && guard++ < 600) {
      const arr = [...chosen];
      if (rsum < 6863) {
        const low = arr.reduce((m, c) => (c.mrr < m.mrr ? c : m), arr[0]);
        const cand = paying.filter(c => !chosen.has(c) && c.mrr > low.mrr + 20).sort((a, b) => a.mrr - b.mrr)[0];
        if (!cand) break;
        chosen.delete(low); chosen.add(cand); rsum += cand.mrr - low.mrr;
      } else {
        const high = arr.reduce((m, c) => (c.mrr > m.mrr ? c : m), arr[0]);
        const cand = paying.filter(c => !chosen.has(c) && c.mrr < high.mrr - 20).sort((a, b) => b.mrr - a.mrr)[0];
        if (!cand) break;
        chosen.delete(high); chosen.add(cand); rsum += cand.mrr - high.mrr;
      }
    }
    chosen.forEach(c => { c.health = ri(14, 48); });
    return clinics;
  }
  function rebalancePlans(clinics) {
    PLANS.forEach(p => {
      const list = clinics.filter(c => c.plan === p.key && (c.status === 'paying' || c.status === 'pastdue'));
      if (!list.length) return;
      let diff = SEED_MRR_TARGET[p.key] - list.reduce((s, c) => s + c.mrr, 0);
      // توزیع diff روی کلینیک‌ها در گام‌های حداکثر ۵۰ تایی (همگرایی قطعی)
      let guard = 0;
      while (diff !== 0 && guard++ < 200) {
        let progressed = false;
        for (const c of list) {
          if (diff === 0) break;
          let d;
          if (diff > 0) d = Math.min(diff, 50);
          else { d = Math.max(diff, -(c.mrr - 9), -50); if (d === 0) continue; }
          c.mrr += d; diff -= d; progressed = true;
        }
        if (!progressed) break;
      }
      // ریزتنظیم نهایی روی بزرگ‌ترین کلینیک
      if (diff !== 0) {
        const big = list.reduce((m, c) => (c.mrr > m.mrr ? c : m), list[0]);
        if (big.mrr + diff >= 9) big.mrr += diff;
      }
    });
  }

  function seedUsers(clinics) {
    const first = ['سارا', 'علی', 'مریم', 'رضا', 'زهرا', 'امیر', 'نگار', 'حسین', 'فاطمه', 'مهدی', 'لیلا', 'کامران', 'آتنا', 'بهنام', 'شیدا', 'کیان', 'الناز', 'داریوش', 'پریسا', 'فرهاد'];
    const last = ['محمدی', 'رضایی', 'کریمی', 'احمدی', 'حسینی', 'صادقی', 'موسوی', 'نجفی', 'عزیزی', 'قاسمی', 'مرادی', 'پور', 'رستمی', 'اکبری', 'جعفری', 'هاشمی', 'شریفی', 'کاظمی', 'رحیمی', 'عباسی'];
    const roles = ['مدیر کلینیک', 'پزشک', 'مسئول پذیرش', 'حسابدار', 'دستیار درمان', 'مدیر شیفت'];
    const users = [];
    for (let i = 0; i < 664; i++) {
      const clinic = clinics[ri(0, clinics.length - 1)];
      const loginDays = rng() < 0.86 ? ri(0, 20) : ri(21, 90);
      users.push({
        id: 'u' + (i + 1),
        name: pick(first) + ' ' + pick(last),
        clinicId: clinic.id,
        clinicName: clinic.name,
        role: pick(roles),
        status: loginDays > 45 ? 'غیرفعال' : (rng() < 0.12 ? 'دعوت‌شده' : 'فعال'),
        lastLoginDays: loginDays,
        sessions: ri(1, 64),
      });
    }
    return users;
  }

  function seedFunnels() {
    const chan = [
      { key: 'referral', label: 'ارجاعی', started: 8678, finished: 442 },
      { key: 'supplier', label: 'تأمین‌کننده', started: 5303, finished: 230 },
      { key: 'direct', label: 'مستقیم', started: 4339, finished: 176 },
      { key: 'organic', label: 'ارگانیک', started: 18320, finished: 686 },
      { key: 'paid', label: 'پولی', started: 11570, finished: 312 },
    ];
    const mkChan = scale => chan.map(c => ({
      key: c.key, label: c.label,
      started: Math.round(c.started * scale),
      finished: Math.round(c.finished * scale * (0.8 + rng() * 0.5)),
    }));
    return [
      { id: 'trial', title: 'بازدید تا پرداخت', sub: 'از اولین بازدید از صفحه قیمت‌گذاری تا خرید پلن', steps: [
        { label: 'بازدید از قیمت‌گذاری', value: 48210 },
        { label: 'شروع آزمایش', value: 9605 },
        { label: 'تکمیل پروفایل', value: 4389 },
        { label: 'فعال‌سازی کلینیک', value: 2791 },
        { label: 'تبدیل به پرداخت‌کننده', value: 1845 },
      ], channels: chan },
      { id: 'onboarding', title: 'آنبوردینگ', sub: 'از ثبت‌نام تا اولین رزرو موفق', steps: [
        { label: 'ثبت‌نام', value: 19640 },
        { label: 'تکمیل اطلاعات کلینیک', value: 14220 },
        { label: 'اتصال تقویم', value: 9875 },
        { label: 'اولین رزرو', value: 7210 },
      ], channels: mkChan(0.42) },
      { id: 'activation', title: 'فعال‌سازی', sub: 'از شروع آزمایش تا اولین پرداخت', steps: [
        { label: 'شروع آزمایش', value: 9605 },
        { label: 'دعوت از تیم', value: 6400 },
        { label: 'ثبت اولین پرداخت', value: 3910 },
        { label: 'پرداخت‌کننده', value: 1845 },
      ], channels: mkChan(0.21) },
      { id: 'purchase', title: 'خرید و ارتقا', sub: 'از مشاهده صفحه ارتقا تا خرید پلن بالاتر', steps: [
        { label: 'مشاهده صفحه ارتقا', value: 8120 },
        { label: 'انتخاب پلن', value: 2410 },
        { label: 'ثبت اطلاعات پرداخت', value: 1395 },
        { label: 'ارتقای موفق', value: 1024 },
      ], channels: mkChan(0.17) },
    ];
  }

  function seedCampaigns() {
    return [
      { id: 'cp1', title: 'راه‌اندازی پرداخت آنلاین', channel: 'ایمیل', stage: 'draft', goal: 'فعال‌کردن پرداخت آنلاین در ۵۰ کلینیک', sent: 0, revenue: 0, updatedDays: 1 },
      { id: 'cp2', title: 'پیگیری تمدید پلن سازمانی', channel: 'تماس مستقیم', stage: 'draft', goal: 'تمدید ۹ قرارداد سازمانی پیش از پایان فصل', sent: 0, revenue: 0, updatedDays: 4 },
      { id: 'cp3', title: 'پلن گروهی برای کلینیک‌های دو شعبه‌ای', channel: 'ایمیل', stage: 'scheduled', goal: 'تبدیل شعبه دوم به قرارداد گروهی', sent: 0, revenue: 0, updatedDays: 2 },
      { id: 'cp4', title: 'فصل یادآوری: چکاپ‌های زمستانی', channel: 'ایمیل + پیامک', stage: 'live', goal: 'افزودن افزونه یادآوری', sent: 4120, revenue: 1102, updatedDays: 0 },
      { id: 'cp5', title: 'تقویمت را وصل کن', channel: 'درون‌برنامه‌ای', stage: 'live', goal: 'اتصال تقویم در کلینیک‌های آزمایشی', sent: 2860, revenue: 0, updatedDays: 1 },
      { id: 'cp6', title: 'یادآوری به‌روزرسانی کارت بانکی', channel: 'پیامک', stage: 'live', goal: 'جلوگیری از ریزش ناشی از پرداخت ناموفق', sent: 2161, revenue: 3216, updatedDays: 0 },
      { id: 'cp7', title: 'پاداش ارجاع پاییزه', channel: 'ایمیل', stage: 'done', goal: 'افزایش ارجاع فعال', sent: 5120, revenue: 6840, updatedDays: 24 },
      { id: 'cp8', title: 'اطلاعیه مالیات بر ارزش افزوده ایرلند', channel: 'ایمیل', stage: 'done', goal: 'اطلاع‌رسانی قانونی به مشتریان ایرلندی', sent: 4021, revenue: 0, updatedDays: 31 },
    ];
  }

  function seedCampResults() {
    return [
      { id: 'cp4', title: 'فصل یادآوری: چکاپ‌های زمستانی', channel: 'ایمیل', sent: 4120, opened: 2390, clicked: 610, converted: 38, revenue: 1102 },
      { id: 'cp6', title: 'یادآوری به‌روزرسانی کارت بانکی', channel: 'پیامک', sent: 2161, opened: 1690, clicked: 480, converted: 142, revenue: 3216 },
      { id: 'cp7', title: 'پاداش ارجاع پاییزه', channel: 'ایمیل', sent: 5120, opened: 2960, clicked: 905, converted: 88, revenue: 6840 },
      { id: 'cp5', title: 'تقویمت را وصل کن', channel: 'درون‌برنامه‌ای', sent: 2860, opened: 1510, clicked: 402, converted: 52, revenue: 0 },
      { id: 'cp3', title: 'پلن گروهی برای کلینیک‌های دو شعبه‌ای', channel: 'ایمیل', sent: 1980, opened: 1040, clicked: 210, converted: 6, revenue: 0 },
    ].map(r => ({
      ...r,
      funnel: [
        { label: 'ارسال‌شده', value: r.sent },
        { label: 'باز شده', value: r.opened },
        { label: 'کلیک کرده', value: r.clicked },
        { label: 'تبدیل‌شده', value: r.converted },
      ],
    }));
  }

  function seedCohorts() {
    // ۱۲ کوهورت ماهانه: از نوامبر ۲۰۲۵ تا اکتبر ۲۰۲۶
    const start = new Date(2025, 10, 1);
    const avgCurve = [100, 91, 87, 85, 83, 81, 81, 79, 79, 77, 75, 75];
    const rows = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
      const observed = Math.min(12, 12 - i);
      const n = ri(88, 176);
      const values = [];
      let v = 100;
      for (let m = 0; m < observed; m++) {
        if (m > 0) v = clamp(v - ri(1, 5) - (rng() < 0.3 ? 2 : 0), 68, 99);
        values.push(m === 0 ? 100 : Math.round(v * 10) / 10);
      }
      rows.push({ id: 'co' + i, dateISO: d.toISOString(), clinics: n, values });
    }
    // فوریه ۲۰۲۶ — همان خوانش دمو
    const feb = rows[3];
    feb.clinics = 126;
    feb.values = [100, 93, 90, 86, 83, 81, 79, 77];
    return { rows, avgCurve };
  }

  function seedInsights() {
    return [
      { id: 'in1', kind: 'risk', tag: 'خطر', title: 'هاربورویو در حال آرام شدن است', body: 'سه کلینیک پرداخت‌کننده در ۱۰ هفته اخیر افت رزرو داشته‌اند و یکی از آن‌ها ۱۱ روز است وارد نشده. ارزش در معرض خطر: ۱٬۸۹۰ دلار MRR.', metric: '۱٬۸۹۰ دلار در معرض خطر', link: '#/accounts/risk', linkLabel: 'مشاهده کلینیک‌های در معرض خطر' },
      { id: 'in2', kind: 'up', tag: 'فرصت', title: '۲۳ کلینیک تمرینی شعبه دوم دارند', body: '۲۳ کلینیک روی پلن تمرینی، دو شعبه فعال دارند ولی هنوز پلن گروهی نگرفته‌اند. پتانسیل ارتقا حدود ۴٬۲۰۰ دلار MRR است.', metric: '۴٬۲۰۰ دلار پتانسیل ارتقا', link: '#/segments', linkLabel: 'سگمنت نامزدهای ارتقا' },
      { id: 'in3', kind: 'warn', tag: 'ناهنجاری', title: 'آزمایش‌های تبلیغات پولی دو برابر شده', body: 'ورودی کانال پولی این هفته نسبت به میانگین ۳۰ روز گذشته ۱۰۴٪ رشد کرده؛ نرخ تبدیلش ۲٫۷٪ است و پایین‌تر از ارگانیک مانده.', metric: '۱۰۴٪+ ورودی پولی', link: '#/funnels/trial', linkLabel: 'مشاهده قیف' },
      { id: 'in4', kind: 'risk', tag: 'خطر', title: 'چهار پرداخت ناموفق در ایرلند', body: 'چهار پرداخت در ایرلند به دلیل کارت منقضی برگشت خورده‌اند. اگر تا پایان هفته پیگیری نشوند، حدود ۶۳۰ دلار MRR از دست می‌رود.', metric: '۶۳۰ دلار در معرض خطر', link: '#/accounts/all', linkLabel: 'مشاهده پرداخت‌های معوق' },
      { id: 'in5', kind: 'up', tag: 'فرصت', title: 'آنبوردینگ در قدم تقویم گیر می‌کند', body: '۳۱٪ از آزمایش‌ها در قدم «اتصال تقویم» رها می‌شوند. ساده‌سازی این قدم می‌تواند تبدیل آزمایش به پرداخت را حدود ۰٫۴ واحد درصد بالا ببرد.', metric: '۳۱٪ ریزش در تقویم', link: '#/funnels/onboarding', linkLabel: 'قیف آنبوردینگ' },
    ];
  }

  function seedSegments() {
    return [
      { id: 'sg1', name: 'سازمانی‌های در معرض خطر', desc: 'حساب‌های بزرگ که سلامت‌شان زیر ۵۰ آمده.', rules: [{ field: 'plan', op: 'is', value: 'Enterprise' }, { field: 'health', op: 'lt', value: 50 }] },
      { id: 'sg2', name: 'نامزدهای ارتقا', desc: 'کلینیک‌های تمرینی با استفاده بالا و بیش از ۶ صندلی.', rules: [{ field: 'plan', op: 'is', value: 'Practice' }, { field: 'seats', op: 'gte', value: 6 }, { field: 'usage', op: 'gte', value: 75 }] },
      { id: 'sg3', name: 'بدون یادآوری پیامکی', desc: 'کلینیک‌هایی که یادآوری پیامکی را فعال نکرده‌اند.', rules: [{ field: 'usage', op: 'lt', value: 40 }, { field: 'status', op: 'is', value: 'paying' }] },
      { id: 'sg4', name: 'پرداخت معوق', desc: 'پرداخت ناموفق و پرداخت‌نشده دارند.', rules: [{ field: 'status', op: 'is', value: 'pastdue' }] },
      { id: 'sg5', name: 'کلینیک‌های تهران', desc: 'مقر اصلی در تهران است.', rules: [{ field: 'city', op: 'is', value: 'تهران' }] },
      { id: 'sg6', name: 'قهرمانان ارجاع', desc: 'کلینیک‌های سالم با بیش از ۱۰ صندلی.', rules: [{ field: 'health', op: 'gte', value: 85 }, { field: 'seats', op: 'gte', value: 10 }] },
    ].map(s => ({ ...s, series: segSeriesSeed() }));
  }
  function segSeriesSeed() {
    const out = []; let v = ri(18, 30);
    for (let i = 0; i < 12; i++) { out.push(v); v = clamp(v + ri(-2, 4), 4, 60); }
    return out;
  }

  function seedReports() {
    return [
      { id: 'rp1', name: 'MRR ماه اخیر بر اساس پلن', metric: 'mrr', group: 'plan', sched: 'monthly', lastRunDays: 6 },
      { id: 'rp2', name: 'کلینیک‌های در معرض خطر — هفتگی', metric: 'risk', group: 'plan', sched: 'weekly', lastRunDays: 2 },
      { id: 'rp3', name: 'آزمایش‌های جدید ماه بر اساس کانال', metric: 'trials', group: 'channel', sched: 'monthly', lastRunDays: 11 },
      { id: 'rp4', name: 'تعداد کلینیک‌ها بر اساس وضعیت', metric: 'clinics', group: 'status', sched: 'weekly', lastRunDays: 3 },
      { id: 'rp5', name: 'MRR بر اساس پلن — سالانه', metric: 'mrr', group: 'plan', sched: 'manual', lastRunDays: 40 },
      { id: 'rp6', name: 'کلینیک‌های در معرض خطر بر اساس شهر', metric: 'risk', group: 'status', sched: 'weekly', lastRunDays: 5 },
      { id: 'rp7', name: 'آزمایش‌های جدید بر اساس کانال — فصلی', metric: 'trials', group: 'channel', sched: 'monthly', lastRunDays: 18 },
    ];
  }

  function seedEvents() {
    const who = ['کلینیک لبخند تهران', 'درمانگاه مهر مشهد', 'کلینیک آفتاب شیراز', 'مطب تخصصی نور کرج', 'مرکز درمانی شفا تبریز', 'کلینیک سلامت اصفهان'];
    const tpl = [
      { t: 'pay', x: n => n + ' پرداخت پلن ماهانه را ثبت کرد' },
      { t: 'trial', x: n => 'آزمایش جدید از ' + n + ' شروع شد' },
      { t: 'up', x: n => n + ' به پلن بالاتر ارتقا داد' },
      { t: 'risk', x: n => 'سلامت ' + n + ' زیر ۵۰ آمد و در معرض خطر قرار گرفت' },
      { t: 'auto', x: () => 'اتوماسیون «نجات پرداخت‌های ناموفق» یک پرداخت را بازیابی کرد' },
      { t: 'note', x: n => 'یادداشت جدید روی ' + n + ' ثبت شد' },
    ];
    const evts = [];
    for (let i = 0; i < 140; i++) {
      const dayOffset = i < 24 ? 0 : ri(1, 13);
      const t = pick(tpl);
      evts.push({ id: 'e' + i, type: t.t, text: t.x(pick(who)), ts: Date.now() - dayOffset * 864e5 - ri(0, 80000) * 1000 });
    }
    return evts.sort((a, b) => b.ts - a.ts);
  }

  function seedIntegrations() {
    return [
      { id: 'it1', name: 'Ledgerline', fa: 'حسابداری و دفترکل', connected: true, records: '1.9M', status: 'سالم', lastSyncMin: 4 },
      { id: 'it2', name: 'Pipewise', fa: 'خط لوله داده', connected: true, records: '۱.۲M', status: 'سالم', lastSyncMin: 11 },
      { id: 'it3', name: 'Chatterbox', fa: 'پیام‌رسانی تیمی', connected: true, records: '640K', status: 'سالم', lastSyncMin: 26 },
      { id: 'it4', name: 'Deepwell', fa: 'انبار داده', connected: true, records: '380K', status: 'نیاز به بررسی', lastSyncMin: 60 * 26 },
      { id: 'it5', name: 'Postmark Bay', fa: 'ایمیل تراکنشی', connected: true, records: '210K', status: 'سالم', lastSyncMin: 8 },
      { id: 'it6', name: 'Trailmark', fa: 'ردیابی فعالیت', connected: true, records: '540K', status: 'سالم', lastSyncMin: 15 },
      { id: 'it7', name: 'Helpdock', fa: 'پشتیبانی مشتری', connected: false, records: '—', status: '', lastSyncMin: 0 },
      { id: 'it8', name: 'Signal SMS', fa: 'پیامک یادآوری', connected: false, records: '—', status: '', lastSyncMin: 0 },
      { id: 'it9', name: 'Formstack Lane', fa: 'فرم‌های پذیرش', connected: false, records: '—', status: '', lastSyncMin: 0 },
    ];
  }

  function seedAutomations() {
    const flow = [
      { icon: 'i-zap', title: 'شروع: پرداخت ناموفق', desc: 'وقتی پرداخت یک کلینیک برگشت می‌خورد' },
      { icon: 'i-mail', title: 'ارسال ایمیل یادآوری', desc: 'ایمیل به مالک حساب با لینک به‌روزرسانی کارت' },
      { icon: 'i-check', title: 'بررسی وضعیت پرداخت', desc: '۲۴ ساعت بعد دوباره وضعیت کارت چک می‌شود' },
      { icon: 'i-heart', title: 'هدف: پرداخت موفق', desc: 'اگر پرداخت موفق شد، گردش به پایان می‌رسد؛ وگرنه به مالک حساب هشدار می‌رود' },
    ];
    return [
      { id: 'au1', name: 'نجات پرداخت‌های ناموفق', desc: 'وقتی پرداخت ناموفق می‌شود، مشتری را در مسیر نگه می‌دارد', runs: 214, goalPct: 71, lastRunH: 6, running: true, flow },
      { id: 'au2', name: 'خوش‌آمد آزمایش جدید', desc: 'برای آزمایش‌های تازه، راهنمای شروع ارسال می‌شود', runs: 486, goalPct: 64, lastRunH: 2, running: true, flow: flow.slice(0, 3) },
      { id: 'au3', name: 'هشدار افت سلامت', desc: 'اگر سلامت کلینیکی زیر ۵۰ بیاید، به مالک حساب اطلاع می‌دهد', runs: 322, goalPct: 58, lastRunH: 9, running: true, flow: flow.slice(0, 3) },
      { id: 'au4', name: 'گزارش هفتگی مدیران', desc: 'خلاصه MRR و ریسک هر دوشنبه صبح ارسال می‌شود', runs: 96, goalPct: 92, lastRunH: 30, running: true, flow: flow.slice(0, 2) },
      { id: 'au5', name: 'پیگیری آزمایش‌های بلااستفاده', desc: 'اگر آزمایشی ۳ روز غیرفعال بود، پیام پیگیری می‌فرستد', runs: 731, goalPct: 47, lastRunH: 1, running: false, flow: flow.slice(0, 3) },
      { id: 'au6', name: 'تبریک تولد کلینیک', desc: 'سالگرد شروع همکاری را با یک پیام تبریک می‌کند', runs: 58, goalPct: 83, lastRunH: 50, running: true, flow: flow.slice(0, 2) },
    ];
  }

  function seedTeam() {
    return [
      { id: 'm1', name: 'امیر صادقی', role: 'مدیر محصول', team: 'محصول', access: 'ادمین', lastActiveDays: 0, status: 'فعال' },
      { id: 'm2', name: 'سارا محمدی', role: 'طراح محصول', team: 'محصول', access: 'ویرایشگر', lastActiveDays: 0, status: 'فعال' },
      { id: 'm3', name: 'رضا احمدی', role: 'توسعه‌دهنده فرانت', team: 'مهندسی', access: 'ویرایشگر', lastActiveDays: 0, status: 'فعال' },
      { id: 'm4', name: 'نگار موسوی', role: 'توسعه‌دهنده بک‌اند', team: 'مهندسی', access: 'ویرایشگر', lastActiveDays: 1, status: 'فعال' },
      { id: 'm5', name: 'حسین نجفی', role: 'مهندس داده', team: 'مهندسی', access: 'مشاهده‌گر', lastActiveDays: 2, status: 'فعال' },
      { id: 'm6', name: 'مریم کریمی', role: 'مدیر موفقیت مشتری', team: 'پشتیبانی', access: 'ویرایشگر', lastActiveDays: 0, status: 'فعال' },
      { id: 'm7', name: 'کیان رستمی', role: 'کارشناس پشتیبانی', team: 'پشتیبانی', access: 'مشاهده‌گر', lastActiveDays: 3, status: 'فعال' },
      { id: 'm8', name: 'لیلا مرادی', role: 'بازاریاب رشد', team: 'رشد', access: 'ویرایشگر', lastActiveDays: 1, status: 'دعوت‌شده' },
      { id: 'm9', name: 'فرهاد اکبری', role: 'تحلیل‌گر رشد', team: 'رشد', access: 'مشاهده‌گر', lastActiveDays: 6, status: 'فعال' },
      { id: 'm10', name: 'شیدا جعفری', role: 'مدیر مالی', team: 'مالی', access: 'ادمین', lastActiveDays: 4, status: 'مرخصی' },
    ];
  }

  function seedState() {
    const clinics = seedClinics();
    return {
      v: 1,
      settings: {
        workspace: 'نیم‌برا', legal: 'Brightfold Software Ltd', website: 'brightfold.example',
        user: 'امیر', currency: 'دلار', fiscalMonth: 1, tz: 'Asia/Tehran',
        goal: 60000, accent: 'blue', growthRate: 2.5,
      },
      metrics: { nrr: 110.5, payingDeltaPct: 3.4, heroDeltaPct: 2.7 },
      clinics,
      users: seedUsers(clinics),
      funnels: seedFunnels(),
      campaigns: seedCampaigns(),
      campResults: seedCampResults(),
      cohorts: seedCohorts(),
      insights: seedInsights(),
      dismissedInsights: [],
      segments: seedSegments(),
      reports: seedReports(),
      events: seedEvents(),
      integrations: seedIntegrations(),
      automations: seedAutomations(),
      team: seedTeam(),
      billing: { plan: 'scale', seatsLimit: 10 },
      bellRead: false,
      heroSeries: [31200, 32800, 34100, 35900, 37200, 38100, 39600, 40400, 41800, 42600, 43900, 44700, 45200, 46100, 46800, 47200, 47900, 48300, 48600, 48900, 49050, 48920, 48710, 48785],
      movement: {
        newM: [428, 455, 470, 492, 505, 518, 540, 552, 570, 590, 612, 645],
        newC: [402, 430, 448, 470, 486, 500, 522, 535, 556, 575, 598, 645],
        expM: [610, 640, 668, 700, 735, 760, 790, 820, 860, 900, 948, 996],
        expC: [588, 615, 640, 675, 708, 732, 760, 792, 830, 868, 915, 996],
        conM: [-62, -70, -66, -74, -80, -76, -82, -79, -84, -90, -86, -88],
        conC: [-60, -68, -64, -72, -78, -74, -80, -77, -82, -88, -84, -88],
        chuM: [-310, -338, -352, -366, -380, -392, -401, -414, -420, -428, -431, -435],
        chuC: [-298, -325, -340, -354, -368, -380, -390, -402, -410, -418, -422, -435],
      },
      trialChannels: [
        { label: 'ارگانیک', curr: 306, prev: 288 },
        { label: 'پولی', curr: 229, prev: 198 },
        { label: 'ارجاعی', curr: 144, prev: 131 },
        { label: 'تأمین‌کننده', curr: 102, prev: 95 },
        { label: 'مستقیم', curr: 68, prev: 74 },
      ],
    };
  }

  /* ---------- persistence ---------- */
  const KEY = 'nimbra.fa.v1';
  let S = null;
  let storageOK = true;
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.v === 1 && parsed.clinics) { S = parsed; return; }
      }
    } catch (e) { storageOK = false; }
    S = seedState();
    save();
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); }
    catch (e) { storageOK = false; }
  }
  function resetAll() {
    try { localStorage.removeItem(KEY); } catch (e) {}
    S = seedState();
    save();
  }
  function logEvent(type, text) {
    S.events.unshift({ id: uid('e'), type, text, ts: Date.now() });
    if (S.events.length > 400) S.events.length = 400;
  }

  /* ---------- derived ---------- */
  const isPayingLike = c => c.status === 'paying' || c.status === 'pastdue';
  const payingClinics = () => S.clinics.filter(isPayingLike);
  const totalMRR = () => payingClinics().reduce((s, c) => s + (+c.mrr || 0), 0);
  const atRisk = () => payingClinics().filter(c => c.health < 50);
  const planTotals = () => PLANS.map(p => {
    const list = payingClinics().filter(c => c.plan === p.key);
    return { ...p, count: list.length, mrr: list.reduce((s, c) => s + (+c.mrr || 0), 0) };
  });

  function matchRule(c, r) {
    const v = c[r.field];
    const num = Number(r.value);
    switch (r.op) {
      case 'is': return String(v) === String(r.value);
      case 'contains': return String(v || '').includes(String(r.value || ''));
      case 'lt': return (+v) < num;
      case 'lte': return (+v) <= num;
      case 'gt': return (+v) > num;
      case 'gte': return (+v) >= num;
      default: return true;
    }
  }
  const matchSeg = seg => S.clinics.filter(c => (seg.rules || []).every(r => matchRule(c, r)));
  function segRulesText(rules) {
    const F = { plan: 'پلن', status: 'وضعیت', health: 'سلامت', mrr: 'MRR', seats: 'صندلی', usage: 'استفاده', city: 'شهر', lastActiveDays: 'آخرین فعالیت (روز)' };
    const O = { is: 'است', contains: 'شامل', lt: 'کمتر از', lte: 'حداکثر', gt: 'بیشتر از', gte: 'حداقل' };
    return (rules || []).map(r => {
      let val = r.value;
      if (r.field === 'plan') val = planLabel(r.value);
      if (r.field === 'status') val = (STATUS[r.value] || {}).label || r.value;
      if (['mrr', 'seats', 'health', 'usage'].includes(r.field) && !isNaN(+r.value)) val = fn(r.value);
      return (F[r.field] || r.field) + ' ' + (O[r.op] || r.op) + ' «' + val + '»';
    });
  }

  load();

  window.Store = {
    get state() { return S; },
    save, resetAll, logEvent,
    fn, money, pct, relDay, faDate, faMonth,
    PLANS, planLabel, planColor, STATUS,
    isPayingLike, payingClinics, totalMRR, atRisk, planTotals,
    matchSeg, segRulesText, matchRule,
    uid, clamp,
    get storageOK() { return storageOK; },
  };
})();
