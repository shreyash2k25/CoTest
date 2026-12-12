# ER diagram

Updated whenever a migration lands.

```mermaid
erDiagram
  users {
    uuid id PK
    text email UK "lowercase"
    text password_hash
    text role "user | admin"
    timestamptz created_at
  }
```
