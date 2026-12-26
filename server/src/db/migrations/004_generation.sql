create table generation_runs (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references forms(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  method text not null check (method in ('rule', 'llm')),
  skipped jsonb not null default '[]',
  created_at timestamptz not null default now()
);

create table test_cases (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references generation_runs(id) on delete cascade,
  form_id uuid not null references forms(id) on delete cascade,
  position integer not null,
  source text not null check (source in ('rule', 'llm')),
  category text not null,
  description text not null,
  steps jsonb not null,
  expected jsonb not null,
  -- metric A: every locator the case uses exists in the crawled form
  valid boolean not null,
  -- review (T12) moves this from 'pending'
  status text not null default 'pending'
    check (status in ('pending', 'accepted_unchanged', 'accepted_edited', 'rejected')),
  created_at timestamptz not null default now()
);

create index generation_runs_form_id_idx on generation_runs (form_id);
create index test_cases_run_id_idx on test_cases (run_id);
create index test_cases_form_id_idx on test_cases (form_id);

alter table generation_runs enable row level security;
alter table test_cases enable row level security;
