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

## Services

| Service  | URL                            | Check                                  |
| -------- | ------------------------------ | -------------------------------------- |
| PostGIS  | `localhost:5432`               | `SELECT postgis_full_version();`       |
| Martin   | http://localhost:3001          | `/health`, `/catalog`                  |
