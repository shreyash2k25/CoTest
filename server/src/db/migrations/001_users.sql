create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  password_hash text not null,
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now()
);

-- Supabase exposes public tables over its REST API; RLS with no policies blocks that
-- (the server connects as an owner role, which bypasses RLS). Every new table repeats this line.
alter table users enable row level security;
