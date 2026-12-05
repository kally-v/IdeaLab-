-- IDEALAB DATABASE SETUP
-- Run this entire file in Supabase Dashboard -> SQL Editor.
-- Then create your own account in IdeaLab and follow the OWNER SETUP section in README.md.
-- Security note: this file intentionally does not expose a service_role key.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text,
  role text not null default 'member' check (role in ('admin','member')),
  status text not null default 'pending' check (status in ('pending','active','inactive')),
  created_at timestamptz not null default now()
);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.study_plans (
  id uuid primary key default gen_random_uuid(),
  plan_date date not null,
  subject_id uuid references public.subjects(id) on delete set null,
  topic text not null,
  unit text,
  notes text,
  status text not null default 'planned' check (status in ('planned','in_progress','completed')),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.presentation_sessions (
  id uuid primary key default gen_random_uuid(),
  session_date date not null,
  subject_id uuid references public.subjects(id) on delete set null,
  topic text not null,
  presenter_one uuid not null references public.profiles(id),
  presenter_two uuid not null references public.profiles(id),
  status text not null default 'upcoming' check (status in ('upcoming','completed','cancelled')),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  constraint two_different_presenters check (presenter_one <> presenter_two)
);

create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  study_date date not null,
  subject_id uuid references public.subjects(id) on delete set null,
  topic text not null,
  duration_minutes integer not null check (duration_minutes > 0 and duration_minutes <= 1440),
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  subject_id uuid references public.subjects(id) on delete set null,
  title text not null,
  url text not null,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles(id),
  title text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  message text not null check (char_length(message) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  title text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.answers (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  body text not null,
  created_at timestamptz not null default now()
);

-- New auth users receive a pending profile. Owner activates members after signup.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, role, status)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)),
    new.email,
    'member',
    'pending'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.is_active_member()
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and status = 'active'
  );
$$;

create or replace function public.is_idealab_admin()
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and status = 'active' and role = 'admin'
  );
$$;

alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.study_plans enable row level security;
alter table public.presentation_sessions enable row level security;
alter table public.study_sessions enable row level security;
alter table public.resources enable row level security;
alter table public.announcements enable row level security;
alter table public.chat_messages enable row level security;
alter table public.questions enable row level security;
alter table public.answers enable row level security;

-- Profiles: active members can see the directory; members can update their own name only.
drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select to authenticated
using (public.is_active_member() or id = auth.uid());
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update to authenticated
using (id = auth.uid() and status = 'active')
with check (id = auth.uid() and status = 'active' and role = 'member');
drop policy if exists "admin manage profiles" on public.profiles;
create policy "admin manage profiles" on public.profiles for all to authenticated
using (public.is_idealab_admin()) with check (public.is_idealab_admin());

-- Subjects and shared schedules are admin-managed, visible to active members.
drop policy if exists "subjects read" on public.subjects;
create policy "subjects read" on public.subjects for select to authenticated using (public.is_active_member());
drop policy if exists "subjects admin" on public.subjects;
create policy "subjects admin" on public.subjects for all to authenticated using (public.is_idealab_admin()) with check (public.is_idealab_admin());

drop policy if exists "plans read" on public.study_plans;
create policy "plans read" on public.study_plans for select to authenticated using (public.is_active_member());
drop policy if exists "plans admin" on public.study_plans;
create policy "plans admin" on public.study_plans for all to authenticated using (public.is_idealab_admin()) with check (public.is_idealab_admin());

drop policy if exists "teaching read" on public.presentation_sessions;
create policy "teaching read" on public.presentation_sessions for select to authenticated using (public.is_active_member());
drop policy if exists "teaching admin" on public.presentation_sessions;
create policy "teaching admin" on public.presentation_sessions for all to authenticated using (public.is_idealab_admin()) with check (public.is_idealab_admin());

-- Study sessions: all active members can view; each member can insert/update/delete their own.
drop policy if exists "study read" on public.study_sessions;
create policy "study read" on public.study_sessions for select to authenticated using (public.is_active_member());
drop policy if exists "study insert own" on public.study_sessions;
create policy "study insert own" on public.study_sessions for insert to authenticated with check (public.is_active_member() and user_id = auth.uid());
drop policy if exists "study update own or admin" on public.study_sessions;
create policy "study update own or admin" on public.study_sessions for update to authenticated using (public.is_idealab_admin() or (public.is_active_member() and user_id = auth.uid())) with check (public.is_idealab_admin() or (public.is_active_member() and user_id = auth.uid()));
drop policy if exists "study delete own or admin" on public.study_sessions;
create policy "study delete own or admin" on public.study_sessions for delete to authenticated using (public.is_idealab_admin() or (public.is_active_member() and user_id = auth.uid()));

-- Shared resource library.
drop policy if exists "resources read" on public.resources;
create policy "resources read" on public.resources for select to authenticated using (public.is_active_member());
drop policy if exists "resources insert own" on public.resources;
create policy "resources insert own" on public.resources for insert to authenticated with check (public.is_active_member() and user_id = auth.uid());
drop policy if exists "resources modify own or admin" on public.resources;
create policy "resources modify own or admin" on public.resources for update to authenticated using (public.is_idealab_admin() or user_id = auth.uid()) with check (public.is_idealab_admin() or user_id = auth.uid());
drop policy if exists "resources delete own or admin" on public.resources;
create policy "resources delete own or admin" on public.resources for delete to authenticated using (public.is_idealab_admin() or user_id = auth.uid());

-- Announcements are admin-authored and member-readable.
drop policy if exists "announcements read" on public.announcements;
create policy "announcements read" on public.announcements for select to authenticated using (public.is_active_member());
drop policy if exists "announcements admin" on public.announcements;
create policy "announcements admin" on public.announcements for all to authenticated using (public.is_idealab_admin()) with check (public.is_idealab_admin());

-- Group chat: active members can read and send; only authors/admins can change own messages.
drop policy if exists "chat read" on public.chat_messages;
create policy "chat read" on public.chat_messages for select to authenticated using (public.is_active_member());
drop policy if exists "chat insert own" on public.chat_messages;
create policy "chat insert own" on public.chat_messages for insert to authenticated with check (public.is_active_member() and user_id = auth.uid());
drop policy if exists "chat delete own or admin" on public.chat_messages;
create policy "chat delete own or admin" on public.chat_messages for delete to authenticated using (public.is_idealab_admin() or user_id = auth.uid());

-- Q&A.
drop policy if exists "questions read" on public.questions;
create policy "questions read" on public.questions for select to authenticated using (public.is_active_member());
drop policy if exists "questions insert own" on public.questions;
create policy "questions insert own" on public.questions for insert to authenticated with check (public.is_active_member() and user_id = auth.uid());
drop policy if exists "questions delete own or admin" on public.questions;
create policy "questions delete own or admin" on public.questions for delete to authenticated using (public.is_idealab_admin() or user_id = auth.uid());

drop policy if exists "answers read" on public.answers;
create policy "answers read" on public.answers for select to authenticated using (public.is_active_member());
drop policy if exists "answers insert own" on public.answers;
create policy "answers insert own" on public.answers for insert to authenticated with check (public.is_active_member() and user_id = auth.uid());
drop policy if exists "answers delete own or admin" on public.answers;
create policy "answers delete own or admin" on public.answers for delete to authenticated using (public.is_idealab_admin() or user_id = auth.uid());

-- Allow realtime subscriptions on shared tables.
do $$
begin
  alter publication supabase_realtime add table public.profiles;
exception when duplicate_object then null;
end $$;
do $$
declare t text;
begin
  foreach t in array array['subjects','study_plans','presentation_sessions','study_sessions','resources','announcements','chat_messages','questions','answers']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I',t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- Seed a starter subject list. Change these in Supabase if your group uses different subjects.
insert into public.subjects(name) values
('Mathematics'),('Physics'),('Chemistry'),('Biology'),('English'),('IT / ICT')
on conflict (name) do nothing;
