create table crawls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  start_url text not null,
  status text not null default 'running' check (status in ('running', 'done', 'failed')),
  error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create table pages (
  id uuid primary key default gen_random_uuid(),
  crawl_id uuid not null references crawls(id) on delete cascade,
  url text not null,
  title text,
  depth integer not null default 0,
  created_at timestamptz not null default now()
);

create table forms (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references pages(id) on delete cascade,
  form_index integer not null,
  dom_id text,
  action text,
  method text not null default 'get'
);

create table fields (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references forms(id) on delete cascade,
  position integer not null,
  tag text not null,
  type text,
  name text,
  dom_id text,
  label text,
  placeholder text,
  value text,
  required boolean not null default false,
  minlength integer,
  maxlength integer,
  min text,
  max text,
  pattern text,
  options jsonb
);

create index crawls_user_id_idx on crawls (user_id);
create index pages_crawl_id_idx on pages (crawl_id);
create index forms_page_id_idx on forms (page_id);
create index fields_form_id_idx on fields (form_id);

-- Same rule as users: block Supabase's public REST API from reading these tables.
alter table crawls enable row level security;
alter table pages enable row level security;
alter table forms enable row level security;
alter table fields enable row level security;
