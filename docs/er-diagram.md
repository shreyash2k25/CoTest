# ER diagram

Updated whenever a migration lands.

```mermaid
erDiagram
  users ||--o{ crawls : starts
  crawls ||--o{ pages : contains
  pages ||--o{ forms : contains
  forms ||--o{ fields : contains
  forms ||--o{ generation_runs : "generated for"
  users ||--o{ generation_runs : triggers
  generation_runs ||--o{ test_cases : produces

  users {
    uuid id PK
    text email UK "lowercase"
    text password_hash
    text role "user | admin"
    timestamptz created_at
  }
  crawls {
    uuid id PK
    uuid user_id FK
    text start_url
    text status "running | done | failed"
    text error
    timestamptz created_at
    timestamptz finished_at
  }
  pages {
    uuid id PK
    uuid crawl_id FK
    text url
    text title
    int depth
    timestamptz created_at
  }
  forms {
    uuid id PK
    uuid page_id FK
    int form_index
    text dom_id
    text action
    text method
  }
  fields {
    uuid id PK
    uuid form_id FK
    int position
    text tag
    text type
    text name
    text dom_id
    text label
    text placeholder
    text value
    bool required
    int minlength
    int maxlength
    text min
    text max
    text pattern
    jsonb options
    text kind "email, password, number, select, ..."
    jsonb locator "how to find it: label, placeholder, role or css"
    text confidence "high | medium | low"
  }

  generation_runs {
    uuid id PK
    uuid form_id FK
    uuid user_id FK
    text method "rule | llm"
    jsonb skipped "why some cases were not generated"
    timestamptz created_at
  }
  test_cases {
    uuid id PK
    uuid run_id FK
    uuid form_id FK
    int position
    text source "rule | llm"
    text category
    text description
    jsonb steps
    jsonb expected
    bool valid "metric A"
    text status "pending | accepted_unchanged | accepted_edited | rejected"
    timestamptz created_at
  }
```
