# CoTest

Human-reviewed, AI-assisted functional test generation: crawl → generate → review → execute → report.
Plan and task list: `tasks/plan.md`, `tasks/todo.md`.

## Run locally (Node 20+)

```bash
cp .env.example server/.env
cd server && npm install && npm run dev      # API on :4000
cd client && npm install && npm run dev      # UI on :5173 (proxies /api)
```

## Check everything (same as CI)

```bash
npm --prefix server ci && npm --prefix client ci
npm run check
```

## Layout

See `tasks/plan.md` → "Folder structure". Subsystem code lives in `server/src/modules/<name>/`.
