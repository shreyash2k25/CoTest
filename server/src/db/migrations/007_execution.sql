-- T13: Playwright execution runs and per-case results (pass | fail | error).
-- 'error' (pipeline/locator/timeout failure) is kept distinct from 'fail' (assertion mismatch) for metric C.
create table execution_runs (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references forms(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  status text not null default 'running' check (status in ('running', 'done', 'failed')),
  error text,
  total_cases integer not null default 0,
  passed integer not null default 0,
  failed integer not null default 0,
  errored integer not null default 0,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create table execution_results (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references execution_runs(id) on delete cascade,
  test_case_id uuid not null references test_cases(id) on delete cascade,
  outcome text not null check (outcome in ('pass', 'fail', 'error')),
  message text,
  duration_ms integer not null default 0 check (duration_ms >= 0),
  screenshot_path text,
  created_at timestamptz not null default now()
);

create index execution_runs_form_id_idx on execution_runs (form_id);
create index execution_results_run_id_idx on execution_results (run_id);
create index execution_results_test_case_id_idx on execution_results (test_case_id);

alter table execution_runs enable row level security;
alter table execution_results enable row level security;
