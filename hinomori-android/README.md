# ⚔️ HINOMORI — بازی اکشن سامورایی سه‌بعدی برای Android

بازسازی **سه‌بعدی (3D)** الهام‌گرفته از بازی **Ghost of Tsushima** / **Sekiro** و ویدئوی
https://youtu.be/rAht11qJka0 — یک بازی اکشن سامورایی third-person با combat، combo، فینیشر، QTE
و boss دو‌فاز، که به صورت اپلیکیشن اندرویدی ساخته شده.

**معماری:** یک app اندرویدی کم‌حجم که یک بازی **سه‌بعدی واقعی** را در داخل **WebView** سوار می‌کند.
تکنولوژی: **Three.js (WebGL)** برای رندر 3D + HTML5 Canvas برای UI — کاملاً آفلاین (Three.js به صورت
local در `vendor/` یِکِدِ شده)، نیازی به Unity/Unreal نیست و روی هر گوشی اندرویدی (Android 7+، minSdk 24)
 نصب و بازی می‌شود.

**لایه‌های ایمنی دو‌گانه (تضمینی کارکرد):**
1. **هارد‌ویر اکسلریشن** در `AndroidManifest.xml` (`android:hardwareAccelerated="true"`) فعال است —
   WebGL در WebView اندرویدی بدون آن کار نمی‌کند.
2. **fallback 2D تضمینی** (`js/fallback2d.js`): اگر WebGL هرطوری باشد初始化 نشود یا رندر 3D خطای بدهد،
   بازی خودکار به یک نسخه کامل، قابل‌بازی **2D** منتقل می‌شود (همین combat، combo، فینیشر، QTE، boss دو‌فاز)
   و هرگز خراب/خالی نمی‌ماند.

## 🌟 ویژگی‌های بازی (نسخه 3D)

- **دنیای سه‌بعدی واقعی** با دوربین third-person:เดิน در روستای غروب، جنگل برنج و هتکیه باستانی
  (آسمان شب، ماه، دروازه‌های torii، چراغ‌های سوسوزن)
- **نبرد سامورایی در 3D:** حمله با کاتانا با **ترکیب سه‌ضربه**، hit-stop، لرزه‌ی دوربین، فلش‌های سپید،
  افکت‌های شمشیری (slash arcs)
- **فینیشرها (Finishers)** — سه نوع: شکستن دفاع، پرفکت کونتر، و فینیشر هنگام جان کم
- **QTE آخرین چانس:** وقتی جان به صفر می‌رسد، یک‌بار در هر مبارزه چانس زنده‌ماندن می‌گیرید
- **دوربین:** پم‌پمُش (drag) راست‌صفحه برای چرخاندن دوربین، Joystick لمسی برای حرکت
- **Boss دو‌فاز (سامورایی سرخ‌پوش):** در فاز دو **به خاکستری تبدیل می‌شود، نادیدنی می‌شود و از هر نقطه
  حمله می‌کند** — از روی حلقه telegraph سرخ فرار کنید
- **سه نوع دشمن 3D:** یله‌چین، روم‌ی دفاع‌دار، کمان‌دار (تیر منحنی در 3D)
- **صداسازی کامل با Web Audio** (بدون فایل صدا) + کنترل لمسی و کی‌بوردی

## 🛠️ چطور روی گوشی اندرویدی نصب و بازی کنید

**راه اصلی (Android Studio):**
1. پوشه `hinomori-android/` را در **Android Studio** باز کنید
2. بعد از sync Gradle (در صورت نیاز اجازه دانلود Gradle 8.7 را بدهید)، از تب Run 🟢 استفاده کنید
3. گوشی را با cable وصل کنید (mode دیباگ USB را روشن کنید) و روی آن Run کنید
4. یا از منوی **Build → Build Bundle(s) / APK(s)** یک APK تولید کرده و روی گوشی نصب کنید

**راه سریع (همین الان در مرورگر):**
پوشه `app/src/main/assets/www` کاملاً مستقل و قابل اجرای مستقیم است — کافی است روی یک سرور http ساده
بگذارید (مثل `python3 -m http.server`) و در مرورگر باز کنید؛ دوربین، Joystick و دکمه‌ها در مرورگر هم
کار می‌کنند.

## 🎮 کنترل‌ها

| عمل | کی‌بوردی | لمسی |
|---|---|---|
| حرکت | W A S D / Arrows | Joystick چپ‌صفحه |
| پرش | Space / F | JUMP |
| حمله + combo | J / Z | ATTACK |
| dash (جهش با iframe) | K / X | DASH |
| دفاع + پرفکت‌پاری | L / C | GUARD |
| چرخاندن دوربین | کشیدن راست‌صفحه | کشیدن راست‌صفحه |
| متوقف کردن | Esc / P | دکمه Back گوشی |

## 📁 ساختار پروژه

```
hinomori-android/
├── settings.gradle / build.gradle / gradle.properties     # پروژه Gradle
├── gradle/wrapper/gradle-wrapper.properties              # Gradle 8.7
└── app/
    ├── build.gradle                                      # app module (بدون وابستگی خارجی)
    └── src/main/
        ├── AndroidManifest.xml                           # WebView shell، حالت landscape
        ├── java/com/mrzfdp/hinomori/MainActivity.java    # WebView + رد کردن دکمه Back به pause
        ├── res/...                                       # lay out، تم، آیکون لانچر
        └── assets/www/                                   # ⭐ خود بازی
            ├── index.html / style.css
            ├── vendor/three.min.js                       # Three.js r128 (local، آفلاین)
            └── js/  audio · input3d · actors3d · world3d · fallback2d · game3d
```

## ✅ تست

- **گیم‌لوپ کامل سرless:** `node test/smoke.js` — تیتر → سه صحنه → تمام waveها → boss → فاز ۲ → victory
- **وایت‌نگری THREE:** `node test/three-check.js` — بررسی API سه‌بعدی (مدل‌سازی، صحنه‌سازی، انیماشن)
  در برابر Library واقعی
- **گیم‌لوپ رندر:** `node test/render-loop.js` — اجرای کامل رندر 3D (با stub‌گذاری renderer)
- **fallback 2D:** `node test/fallback-loop.js` — بررسی اینکه اگر WebGL unavailable باشد، engine به 2D منتقل شود
  و با صفر خطای runtime کامل اجرا شود

## ⚠️ نکته صادقانه

بازی *Ghost of Tsushima* واقعی یک بازی AAA نیست‌سازی‌پذیر در این محیط: یک اثر انحصاری hundred‌گیگابایتی
است که با انجن اختصاصی Sucker Punch و سال‌ها کار تیم بزرگ ساخته شده، و این sandbox نه انجن‌های 3D
ركنی‌ی می‌دارد و نه قابلیت بیلدِن APK با SDK را. آنچه در اینجا ساخته شده، **بازسازی الهام‌گرفته** است:
یکی از محیط‌های گیم‌پلی اصلی (combat سامورایی، فینیشر، QTE، boss دو‌فاز) در قالب یک دنیای **سه‌بعدی
واقعی و قابل بازی روی گوشی**.
