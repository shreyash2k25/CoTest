# CoTest

Human-reviewed, AI-assisted functional test generation: crawl → generate → review → execute → report.

Plan and task list: `tasks/plan.md`, `tasks/todo.md`.

## Status

Built so far: API (Express) with Postgres migrations, auth with roles (`user`, `admin`), and a React login UI with a route guard. Crawler, generation, review, execution and reporting are planned (see `tasks/`).

## Prerequisites

- Node.js 22 or newer
- A Postgres database. Hosted Supabase works: create a project, then use **Connect → Direct → Session pooler → URI** (port 5432). Local Postgres works too.

## Setup

```bash
# 1. Server
cd server
cp ../.env.example .env        # Windows PowerShell: copy ..\.env.example .env
# Edit .env: DATABASE_URL, JWT_SECRET (see comments inside)
npm install
npm run migrate                # creates tables
npm run create-user -- you@example.com your-password admin   # first admin account
npm run dev                    # API on http://localhost:4000

# 2. Client (second terminal)
cd client
npm install
npm run dev                    # UI on http://localhost:5173, proxies /api to the server
```

Generate `JWT_SECRET` (32+ characters):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

For Supabase set `DATABASE_SSL=true`. URL-encode any special characters in the database password.

Open http://localhost:5173 and sign in with the account you created.

## Accounts

Public sign-up is disabled (`ALLOW_REGISTRATION=false`). Create or reset accounts from `server/`:

```bash
npm run create-user -- <email> <password> [user|admin]   # role defaults to user
```

Running it for an existing email resets that account's password and role. The password appears in your shell history, so use a throwaway one.

## Checks (same as CI)

```bash
cd server && npm run check     # typecheck, tests, build
cd client && npm run check     # tests, typecheck, build
```

Server DB tests run only when `DATABASE_URL` is set. Each run uses a throwaway schema and drops it afterwards, so real tables are never touched. CI runs them against its own Postgres container.

## Layout

```
client/    React + Vite + TypeScript UI
server/    Express + TypeScript API (src/modules/<subsystem>/)
analysis/  Python analysis (later)
docs/      proposal, ER diagram, decision records
tasks/     plan and task list
```

See `tasks/plan.md` → "Folder structure" for the full tree. Never commit `.env`.
