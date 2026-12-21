-- Institute for Analytical Machines (IAM)
-- Run this in your Supabase project's SQL Editor.

-- 1. Profiles table
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  student_id text unique,
  full_name text not null default '',
  email text not null default '',
  program_code text not null default '',
  program text not null default '',
  role text not null default 'student' check (role in ('student', 'admin')),
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

drop policy if exists "Users read own profile or admin reads all" on public.profiles;
create policy "Users read own profile or admin reads all"
  on public.profiles
  for select
  using (auth.uid() = id or public.is_admin());

-- 2. Applications table
create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete cascade,
  full_name text not null,
  email text not null,
  program_code text not null check (program_code in ('00', '01', '10')),
  program text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  generated_student_id text unique,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

alter table public.applications drop constraint if exists applications_program_code_check;
alter table public.applications
  add constraint applications_program_code_check check (program_code in ('00', '01', '10'));

alter table public.applications enable row level security;

drop policy if exists "Applicants can insert own application" on public.applications;
create policy "Applicants can insert own application"
  on public.applications
  for insert
  with check (auth.uid() = user_id and status = 'pending');

drop policy if exists "Admins read all applications" on public.applications;
create policy "Admins read all applications"
  on public.applications
  for select
  using (public.is_admin() or auth.uid() = user_id);

drop policy if exists "Admins update applications" on public.applications;
create policy "Admins update applications"
  on public.applications
  for update
  using (public.is_admin());

-- 3. Auto-create profile when a user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_program_code text;
  v_program text;
  v_student_id text;
  v_role text;
  v_approved boolean;
begin
  v_program_code := coalesce(new.raw_user_meta_data ->> 'program_code', '');
  v_program := case v_program_code
    when '00' then 'High School'
    when '01' then 'Bachelor of Science in Analytical Machines'
    when '10' then 'Bachelor of Science in Computer Science'
    else coalesce(new.raw_user_meta_data ->> 'program', '')
  end;

  v_student_id := nullif(trim(new.raw_user_meta_data ->> 'student_id'), '');
  v_role := case
    when (new.raw_user_meta_data ->> 'role') = 'admin' then 'admin'
    else 'student'
  end;
  v_approved := (v_role = 'admin') or (v_student_id is not null);

  insert into public.profiles (id, student_id, full_name, email, program_code, program, role, approved)
  values (
    new.id,
    v_student_id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.email, ''),
    v_program_code,
    v_program,
    v_role,
    v_approved
  )
  on conflict (id) do nothing;

  if v_role = 'student' and v_student_id is null and v_program_code in ('00', '01', '10') then
    insert into public.applications (user_id, full_name, email, program_code, program, status)
    values (
      new.id,
      coalesce(new.raw_user_meta_data ->> 'full_name', ''),
      coalesce(new.email, ''),
      v_program_code,
      v_program,
      'pending'
    )
    on conflict (user_id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 4. RPCs: login lookup, application status check, approve, reject
create or replace function public.resolve_login_email(p_student_id text)
returns text
language sql
stable
security definer
set search_path = public, auth
as $$
  select u.email
  from public.profiles p
  join auth.users u on u.id = p.id
  where lower(p.student_id) = lower(trim(p_student_id))
  limit 1;
$$;

grant execute on function public.resolve_login_email(text) to anon, authenticated;

create or replace function public.check_application_status(p_email text)
returns table (
  full_name text,
  program text,
  status text,
  generated_student_id text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    a.full_name,
    a.program,
    a.status,
    a.generated_student_id,
    a.created_at
  from public.applications a
  where lower(a.email) = lower(trim(p_email))
  order by a.created_at desc
  limit 1;
$$;

grant execute on function public.check_application_status(text) to anon, authenticated;

-- Generates YYPPRRR Student ID:
--   2600001 = 2026, 00 (High School), roll 001
--   2601001 = 2026, 01 (BSc in Analytical Machines), roll 001
--   2610001 = 2026, 10 (BSc in Computer Science), roll 001
create or replace function public.approve_application(p_app_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_app public.applications%rowtype;
  v_prefix text;
  v_max_roll integer;
  v_next_id text;
begin
  if not public.is_admin() then
    raise exception 'Admin privileges required.';
  end if;

  select * into v_app
  from public.applications
  where id = p_app_id
  for update;

  if not found then
    raise exception 'Application not found.';
  end if;

  if v_app.status = 'approved' and v_app.generated_student_id is not null then
    return v_app.generated_student_id;
  end if;

  v_prefix := to_char(now(), 'YY') || v_app.program_code;
  perform pg_advisory_xact_lock(hashtext(v_prefix));

  select coalesce(max(roll_num), 0) into v_max_roll
  from (
    select substring(student_id from 5 for 3)::integer as roll_num
    from public.profiles
    where student_id ~ ('^' || v_prefix || '[0-9]{3}$')
    union all
    select substring(generated_student_id from 5 for 3)::integer as roll_num
    from public.applications
    where generated_student_id ~ ('^' || v_prefix || '[0-9]{3}$')
  ) t;

  v_next_id := v_prefix || lpad((v_max_roll + 1)::text, 3, '0');

  update public.applications
  set status = 'approved',
      generated_student_id = v_next_id,
      reviewed_at = now()
  where id = p_app_id;

  update public.profiles
  set student_id = v_next_id,
      program_code = v_app.program_code,
      program = v_app.program,
      approved = true
  where id = v_app.user_id;

  return v_next_id;
end;
$$;

grant execute on function public.approve_application(uuid) to authenticated;

create or replace function public.reject_application(p_app_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin privileges required.';
  end if;

  update public.applications
  set status = 'rejected',
      reviewed_at = now()
  where id = p_app_id;
end;
$$;

grant execute on function public.reject_application(uuid) to authenticated;

-- 5. Enrollments table (Normal mode persistence)
create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  course_code text not null,
  status text not null default 'enrolled' check (status in ('enrolled', 'completed')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, course_code)
);

alter table public.enrollments
  add column if not exists status text not null default 'enrolled';
alter table public.enrollments
  add column if not exists completed_at timestamptz;

alter table public.enrollments enable row level security;

drop policy if exists "Students manage own enrollments" on public.enrollments;
create policy "Students manage own enrollments"
  on public.enrollments
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 6. Self-evaluated item grades table (assignments & exams)
create table if not exists public.item_grades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  course_code text not null,
  item_key text not null,
  obtained numeric(6,2) not null check (obtained >= 0),
  max numeric(6,2) not null check (max > 0),
  updated_at timestamptz not null default now(),
  unique (user_id, course_code, item_key)
);

alter table public.item_grades enable row level security;

drop policy if exists "Students manage own item grades" on public.item_grades;
create policy "Students manage own item grades"
  on public.item_grades
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 7. Student Blogs & Picture Storage
create table if not exists public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  author_name text not null default '',
  author_student_id text not null default '',
  title text not null check (char_length(trim(title)) > 0),
  body text not null check (char_length(trim(body)) > 0),
  image_paths jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.blog_posts enable row level security;

create or replace function public.set_blog_post_author()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
begin
  select * into v_profile
  from public.profiles
  where id = auth.uid();

  if not found or (not v_profile.approved and v_profile.role <> 'admin') then
    raise exception 'Only approved students or admins can publish blog posts.';
  end if;

  new.user_id := auth.uid();
  new.author_name := coalesce(nullif(trim(v_profile.full_name), ''), v_profile.student_id, 'Student');
  new.author_student_id := coalesce(v_profile.student_id, '');
  return new;
end;
$$;

drop trigger if exists on_blog_post_insert on public.blog_posts;
create trigger on_blog_post_insert
  before insert on public.blog_posts
  for each row execute procedure public.set_blog_post_author();

drop policy if exists "Anyone can read blog posts" on public.blog_posts;
create policy "Anyone can read blog posts"
  on public.blog_posts
  for select
  to anon, authenticated
  using (true);

grant select on public.blog_posts to anon, authenticated;
grant insert, update, delete on public.blog_posts to authenticated;

drop policy if exists "Approved users can create blog posts" on public.blog_posts;
create policy "Approved users can create blog posts"
  on public.blog_posts
  for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.approved = true or p.role = 'admin')
    )
  );

drop policy if exists "Authors can update own blog posts" on public.blog_posts;
create policy "Authors can update own blog posts"
  on public.blog_posts
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Authors or admins can delete blog posts" on public.blog_posts;
create policy "Authors or admins can delete blog posts"
  on public.blog_posts
  for delete
  using (auth.uid() = user_id or public.is_admin());

-- Storage bucket for blog pictures (5 MB limit, image MIME types only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'blog-images',
  'blog-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public read access for blog images" on storage.objects;
create policy "Public read access for blog images"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'blog-images');

drop policy if exists "Approved users upload own blog images" on storage.objects;
create policy "Approved users upload own blog images"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'blog-images'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and (p.approved = true or p.role = 'admin')
    )
  );

drop policy if exists "Owners or admins delete blog images" on storage.objects;
create policy "Owners or admins delete blog images"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'blog-images'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

