-- HirePattern schema. Run once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Safe to re-run.

-- Company patterns (public, read-only for users; seeded by scripts/seed.mjs with the secret key).
create table if not exists public.company_data (
  slug text primary key,
  name text not null,
  role text,
  pattern jsonb not null,
  updated_at timestamptz not null default now()
);

-- One saved analysis + sprint progress per user per company.
create table if not exists public.study_plans (
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  company_slug text not null,
  analysis jsonb not null,
  done jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, company_slug)
);

alter table public.company_data enable row level security;
alter table public.study_plans enable row level security;

drop policy if exists "company data is public" on public.company_data;
create policy "company data is public" on public.company_data for select using (true);

drop policy if exists "read own plans" on public.study_plans;
drop policy if exists "insert own plans" on public.study_plans;
drop policy if exists "update own plans" on public.study_plans;
drop policy if exists "delete own plans" on public.study_plans;
create policy "read own plans" on public.study_plans for select using ((select auth.uid()) = user_id);
create policy "insert own plans" on public.study_plans for insert with check ((select auth.uid()) = user_id);
create policy "update own plans" on public.study_plans for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "delete own plans" on public.study_plans for delete using ((select auth.uid()) = user_id);

grant select on public.company_data to anon, authenticated;
grant select, insert, update, delete on public.study_plans to authenticated;
