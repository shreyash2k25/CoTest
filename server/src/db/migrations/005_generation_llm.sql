-- T10: record LLM run outcome, error message, model name, and generation duration.
alter table generation_runs
  add column status text not null default 'ok' check (status in ('ok', 'failed')),
  add column error text,
  add column model text,
  add column duration_ms integer;
