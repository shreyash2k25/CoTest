-- Nullable: crawls stored before this migration have no classification.
alter table fields
  add column kind text,
  add column locator jsonb,
  add column confidence text check (confidence in ('high', 'medium', 'low'));
