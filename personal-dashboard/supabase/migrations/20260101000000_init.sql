-- ============================================================
-- برنامه‌ریز روزانه — اسکیمای اصلی دیتابیس روی Supabase
-- در پروژه Supabase: بخش SQL Editor → New query → اجرای همین فایل
-- ============================================================

-- جدول اصلی داده هر کاربر (کل وضعیت برنامه به‌صورت jsonb)
create table if not exists public.planner_data (
  user_id     uuid references auth.users(id) on delete cascade,
  user_email  text not null,
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now(),
  constraint planner_data_email_pk primary key (user_email)
);

alter table public.planner_data enable row level security;

-- کاربران واردشده فقط ردیف خودشان را می‌بینند/تغییر می‌دهند
drop policy if exists "owner full access" on public.planner_data;
create policy "owner full access"
  on public.planner_data
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- حالت دمو/توسعه بدون ورود (در نسخه نهایی این سیاست را حذف کن)
drop policy if exists "anon demo access" on public.planner_data;
create policy "anon demo access"
  on public.planner_data
  for all
  to anon
  using (true)
  with check (true);

create index if not exists planner_data_user_idx on public.planner_data (user_id);

-- فعال‌سازی Realtime برای همگام‌سازی زنده بین دستگاه‌ها
alter publication supabase_realtime add table public.planner_data;
