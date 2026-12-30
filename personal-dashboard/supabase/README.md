# بک‌اند Supabase — برنامه‌ریز روزانه

از این به بعد بک‌اند اصلی پروژه **Supabase** است (احراز هویت + دیتابیس PostgreSQL + سینک خودکار و Realtime). کاربر نهایی هیچ‌چیز فنی نمی‌بیند؛ همه‌چیز پشت صحنه و خودکار انجام می‌شود.

## فعال‌سازی (یک‌بار، توسط مالک پروژه)

1. در [supabase.com](https://supabase.com) یک پروژه رایگان بساز.
2. در بخش **SQL Editor** فایل `migrations/20260101000000_init.sql` را اجرا کن (جدول `planner_data`، سیاست‌های امنیتی RLS و Realtime ساخته می‌شود).
3. از بخش **Settings → API**، مقدارهای **Project URL** و **anon key** را بردار.
4. در فایل `personal-dashboard/app.js` ابتدای کد، ثابت `SUPABASE_CONFIG` را با همان دو مقدار پر کن:
   ```js
   const SUPABASE_CONFIG = { url: 'https://xxxxx.supabase.co', anonKey: 'eyJ...' };
   ```

تمام شد. از حالا:

- ورود/ثبت‌نام برنامه در Supabase Auth هم ثبت می‌شود.
- کل داده هر کاربر در جدول `planner_data` ذخیره می‌شود و بین دستگاه‌ها خودکار سینک می‌شود.
- تغییرات روی یک دستگاه، با Realtime روی دستگاه دیگر زنده دیده می‌شود.
- اگر `SUPABASE_CONFIG` خالی باشد، برنامه روی حالت محلی (دستگاه) کار می‌کند و هیچ خطایی نمی‌دهد.

## ساختار

| فایل | کاربرد |
|---|---|
| `migrations/20260101000000_init.sql` | اسکیمای دیتابیس، RLS و Realtime |
| `config.toml` | پیکربندی پروژه برای Supabase CLI |
| `../app.js` بخش‌های `sbLoadClient` / `cloudPush` / `cloudPull` | اتصال برنامه به Supabase |
