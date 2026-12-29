-- T12: human review metadata on test_cases (decision timestamp, time spent reviewing, and reviewer).
alter table test_cases
  add column if not exists reviewed_at timestamptz,
  add column if not exists review_ms integer check (review_ms is null or review_ms >= 0),
  add column if not exists reviewed_by uuid references users(id) on delete set null;

create index if not exists test_cases_status_idx on test_cases (status);
