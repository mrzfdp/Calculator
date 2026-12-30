-- برنامه‌ریز روزانه — اسکیمای Supabase
-- در پروژه Supabase خودت به بخش SQL Editor برو و همین فایل را اجرا کن.
-- بعد Project URL و کلید Anon را در تنظیمات برنامه (همگام‌سازی ابری) وارد کن.

create table if not exists public.planner_data (
  user_email text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.planner_data enable row level security;

drop policy if exists "planner_data anon all" on public.planner_data;
create policy "planner_data anon all"
  on public.planner_data
  for all
  using (true)
  with check (true);
