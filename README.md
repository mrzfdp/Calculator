# Calculator

## 🎮 Hinomori — بازی اکشن سامورایی برای Android

 پروژه **Hinomori** (بازی الهام‌گرفته از ویدئوی https://youtu.be/rAht11qJka0) در پوشه‌ی
[`hinomori-android/`](hinomori-android/README.md) قرار دارد: یک بازی کامل اکشن سامورایی با combat و combo،
فینیشرها، QTE آخرین chance، سه صحنه و boss دو‌فاز، که به صورت اپلیکیشن اندرویدی (WebView + HTML5 Canvas)
ساخته شده و قابل نصب روی گوشی است.

جزئیات، نحوه نصب و کنترل‌ها در [README پروژه](hinomori-android/README.md).

تست گیمپل سرless: `node test/smoke.js`

---

## 📊 داشبورد شخصی برنامه روزانه (وب)

 داشبورد فارسی و راست‌چین برای برنامه‌ی روزانه‌ی شخصی — با الهام از داشبورد آنالیتیکس SaaS
(کارت‌های KPI، نمودار روند هفتگی، نمودار دونات دسته‌بندی، لیست کارها، برنامه ساعت‌به‌ساعت،
عادت‌ها، تایمر تمرکز پومودورو و یادداشت) — در پوشه‌ی
[`personal-dashboard/`](personal-dashboard/README.md) قرار دارد.

کافی است `personal-dashboard/index.html` را در مرورگر باز کنید، یا:

```bash
cd personal-dashboard && python3 -m http.server 8000
```

داده‌ها روی مرورگر (LocalStorage) ذخیره می‌شوند و دکمه‌ی بکاپ (Export/Import) هم دارد.
