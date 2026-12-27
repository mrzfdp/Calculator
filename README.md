# ماشین‌حساب اندروید با پایتون

ماشین‌حساب لمسی با **Kivy** که روی اندروید (به‌صورت APK) و دسکتاپ اجرا می‌شود. کد از فایل‌های نمونهٔ پیوست‌شده شروع شده و منطق محاسبات، رابط کاربری، آزمون‌ها و پیکربندی واقعی Buildozer در این مخزن قرار گرفته‌اند.

- چهار عمل اصلی، اعشار، تغییر علامت، درصد، حذف رقم و پاک‌کردن
- تاریخچهٔ ۱۵ محاسبهٔ اخیر در همین نشست، با امکان پاک‌کردن آن
- محاسبات اعشاری با `Decimal` و بدون `eval`، همراه با مدیریت تقسیم بر صفر
- تکرار آخرین عمل با فشردن دوبارهٔ `=`؛ محاسبهٔ زنجیره‌ای به ترتیب فشردن دکمه‌ها (مثلاً `2 + 3 × 4 = 20`)
- دکمهٔ `%` **فقط مقدار فعلی را بر ۱۰۰ تقسیم می‌کند**؛ تاریخچه پس از بستن برنامه ذخیره نمی‌شود.

## اجرای دسکتاپ

با پایتون ۳٫۱۱ و محیط گرافیکی:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python main.py
```

صفحه‌کلید دسکتاپ هم پشتیبانی می‌شود: ارقام و عملگرها، `Enter` برای مساوی و `Backspace` برای حذف.

## آزمون‌ها

آزمون منطق مستقل از Kivy است و به نصب پکیج دیگری نیاز ندارد:

```bash
python3 -m unittest discover -s tests -v
```

## ساخت APK اندروید

این مرحله را در **لینوکس یا WSL2** و با اتصال اینترنت انجام دهید. برای نمونه در Debian/Ubuntu پیش‌نیازها را نصب کنید (ممکن است نام بسته‌ها در توزیع شما متفاوت باشد). Buildozer در اولین ساخت Android SDK/NDK و وابستگی‌ها را دانلود می‌کند.

```bash
sudo apt-get update
sudo apt-get install -y openjdk-17-jdk git zip unzip autoconf libtool pkg-config zlib1g-dev libffi-dev libssl-dev python3-venv python3-pip
python3 -m venv .venv
source .venv/bin/activate
python -m pip install buildozer
PIP_CONSTRAINT="$PWD/android-constraints.txt" buildozer android debug
```

اگر Buildozer 1.6.0 هنگام ساخت محلی به‌اشتباه ابزار پیش‌انتشار `38.0.0rc2` را انتخاب کرد، با `sdkmanager` نسخهٔ پایدار `build-tools;35.0.0` و `platforms;android-35` را نصب کنید و مسیر SDK را با `android.sdk_path` و گزینهٔ `android.skip_update = True` تنظیم کنید. نمونهٔ این راه‌حل در مرحلهٔ «Prepare stable Android SDK tools» گردش‌کار CI پیاده‌سازی شده است.

خروجی در `bin/` ساخته می‌شود و با `buildozer android deploy run` می‌توان آن را روی گوشی متصل با USB debugging نصب و اجرا کرد. تنظیمات ساخت در `buildozer.spec` است: API 35، حداقل API 24 و معماری `arm64-v8a`. برای انتشار، مقدار `package.domain` را متناسب با شناسهٔ خود تغییر دهید و نسخهٔ انتشار را امضا کنید. برنامه هیچ مجوز اندرویدی درخواست نمی‌کند.

> در محیط توسعهٔ Arena، اجرای محلی `buildozer android debug` به‌علت نبود هدرهای `zlib1g-dev` متوقف شد؛ دسترسی به مخزن بسته‌های Debian و دانلود Android SDK/NDK نیز مسدود است.

## دریافت APK از GitHub Actions

گردش‌کار `.github/workflows/android-apk.yml` هنگام ارسال تغییرات این شاخه یا با اجرای دستی، APK آزمایشی اندروید را در GitHub Actions می‌سازد. [ساخت موفق APK در این شاخه](https://github.com/mrzfdp/Calculator/actions/runs/52150839291) انجام شده است. از صفحهٔ اجرا، در بخش **Artifacts** فایل `calculator-android-debug` را دانلود و از حالت فشرده خارج کنید؛ APK داخل آن قابل نصب روی گوشی اندرویدی `arm64-v8a` با Android 7.0 (API 24) به بالا است. برای نصب با فایل‌منیجر گوشی، اگر درخواست شد اجازهٔ نصب از این منبع را فعال کنید. فایل خروجی تا ۳۰ روز در Actions نگهداری می‌شود. این APK با کلید آزمایشی امضا شده و برای انتشار در فروشگاه باید نسخهٔ release را با کلید خودتان بسازید.

## فایل‌ها

- `main.py`: رابط کاربری Kivy و دکمه‌ها
- `calculator_engine.py`: منطق و تاریخچهٔ محاسبه
- `buildozer.spec`: پیکربندی ساخت APK
- `android-constraints.txt`: محدودیت نسخهٔ وابستگی برای سازگاری با ساخت اندروید
- `assets/icon.png`: آیکون برنامه
- `tests/test_calculator_engine.py`: آزمون‌های واحد
