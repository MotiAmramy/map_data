# map-data

Interactive map and entity management system — Next.js, PostGIS and Martin vector tiles.
See [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md) for the full plan.

## Requirements

- Node.js 20+
- pnpm (enforced via the `packageManager` field; enable with `corepack enable`)
- Docker with Compose

## Setup

```bash
cp .env.example .env          # then edit the password
docker compose up -d          # PostGIS on :5432, Martin on :3001
pnpm install
pnpm db:migrate               # apply migrations in drizzle/
pnpm db:seed                  # 1,000 dev entities
docker compose restart martin # Martin resolves its tile functions only at startup
pnpm dev                      # → http://localhost:3000
```

## Scripts

| Script        | Purpose                                                    |
| ------------- | ---------------------------------------------------------- |
| `dev`         | Start the dev server                                       |
| `build`       | Production build                                           |
| `start`       | Run the production build                                   |
| `lint`        | ESLint                                                     |
| `typecheck`   | Generate route types + `tsc --noEmit`                      |
| `test`        | Vitest (integration tests use the `<db>_test` database)    |
| `test:watch`  | Vitest in watch mode                                       |
| `test:e2e`    | Playwright E2E against the dev stack (builds + starts the app unless one runs on :3000; first run: `pnpm exec playwright install chromium`) |
| `db:generate` | Generate a migration from `src/server/db/schema.ts`        |
| `db:migrate`  | Apply pending migrations                                   |
| `db:studio`   | Open Drizzle Studio                                        |
| `db:seed`     | **Replace** all entities with dev data (`-- --count=N`)    |
| `bench`       | Tile and list-page latency over HTTP — see `docs/PERFORMANCE.md` |

## Services

| Service  | URL                            | Check                                  |
| -------- | ------------------------------ | -------------------------------------- |
| PostGIS  | `localhost:5432`               | `SELECT postgis_full_version();`       |
| Martin   | http://localhost:3001          | `/health`, `/catalog` (`entity_points`, `entity_polygons`) — config in `martin/config.yaml` |
