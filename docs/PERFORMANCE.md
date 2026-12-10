# Performance

Measurements from stage 8. Environment: WSL2 with ~3.7 GB RAM, PostGIS 17 in Docker with default
settings (`shared_buffers` 128 MB), Martin 1.16 with its tile cache off. Timings are warm-cache
medians; the first request after a restart can be 5–10× slower.

The dev seed is deliberately dense: 10 cities with ~100K entities each at 1M, every city within a
~15 km square. That is the worst case for detail tiles.

Reproduce:

```bash
pnpm db:seed --count=1000000   # ~17 min on this machine
pnpm bench                      # Martin tiles; add the app (pnpm build && pnpm start) for list pages
```

## Map tiles

### Starting point (stage 6 design, 100K entities)

Clustering computed `ST_PointOnSurface` + `ST_Transform` for every row on every request, and grouped
every entity in the tile.

| Tile (Tel Aviv) | z0 | z3 | z7 | z9 | z11 | z12 | z14 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| SQL time | 810 ms | 720 ms | 370 ms | 250 ms | 55 ms | 30 ms | 3 ms |

At 1M this scales ~10×: several seconds per low-zoom tile.

### Changes

1. **`anchor` generated column** (`drizzle/0004`): the representative point, already in Web Mercator,
   with a GIST index. Low zooms went to ~100–250 ms at 100K. Not enough on its own: the cost is
   aggregating every row.
2. **Pre-aggregated grid** (`entity_grid_cells`, `drizzle/0006`): counts, coordinate sums and bounds
   per grid cell × category × status, kept exact by statement-level triggers. Two levels:
   zoom-11 cells (~2.4 km) serve zooms 0–11 and zoom-13 cells (~600 m) serve zooms 12–13. A cluster
   cell at any zoom is an exact union of stored cells. At 1M the table has ~18K + ~228K rows.
3. **Detail zoom raised from 12 to 14.** At 1M a zoom-12 tile over Tel Aviv holds ~33K entities
   (2+ s, and too many points to show anyway); a zoom-14 tile holds ~1.6K. Polygons are drawn as
   shapes from zoom 14 and counted in clusters below it.
4. **Slimmer MVT payloads**: tiles carry only `id`, `category`, `point_count` and the cluster bbox
   (names and statuses are not used by the map). Dense zoom-14 tiles dropped from 149 KB to 75 KB.

### Result (985K entities, over HTTP through Martin)

| Single tile (Tel Aviv) | z0 | z5 | z7 | z9 | z11 | z12 | z13 | z14 points | z14 polygons |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| median | 47 ms | 31 ms | 29 ms | 21 ms | 11 ms | 28 ms | 10 ms | 26 ms | 19 ms |
| size | <1 KB | <1 KB | 1 KB | 2 KB | 3 KB | 5 KB | 4 KB | 75 KB | 30 KB |

| Full 1600×900 viewport, tiles in parallel | tiles | median | size |
| --- | --- | --- | --- |
| Initial view (z7, center of Israel) | 8 | 33 ms | 1 KB |
| Tel Aviv z10 | 12 | 29 ms | 9 KB |
| Tel Aviv z13 | 15 | 55 ms | 59 KB |
| Tel Aviv z14 (points + polygons) | 24 | 332 ms | 1.7 MB |

The seed of 1M ended at 985K rows: the database container crashed near the end of the run (WSL
memory pressure or sleep), and the already-committed batches remained. The grid table matched the
entities table exactly after recovery.

**Martin cache** stays off: every tile is well under 100 ms, and a cache would need invalidation on
every edit.

## Entities list (SQL, 985K entities)

The list runs the page query and the count in parallel; the slower one sets the response time.

| Query | Before | After |
| --- | --- | --- |
| Sort by created_at (page 1) | 65 ms | 9 ms |
| Sort by updated_at | 1,290 ms (no index) | 2 ms |
| Sort by category / status | 510 / 460 ms | 1 / 1 ms |
| Sort by name | 5 ms | 5 ms |
| Count, all rows | 136 ms | 60 ms |
| Count, category + status | 432 ms | 3 ms |
| Search, common term (~12% of rows): page / count | 113 / 550–810 ms | unchanged |
| Search, rare term | 5 ms | 5 ms |

End to end, the full HTML response of `/entities` (production build, server render including both
queries, ~145 KB):

| Page | median |
| --- | --- |
| Default (page 1) | 195 ms |
| Deep page (2000) | 302 ms |
| Sort by name | 166 ms |
| Category + status | 92 ms |
| Search, common term | 621 ms |
| Search, rare term | 61 ms |

Change (`drizzle/0007`): one `(column, id)` index per sortable column, matching the
`ORDER BY column, id` tie-break, replacing the single-column indexes, plus `(category, status)` for
index-only filtered counts.

## Known limits

- **Counting a common search term** takes 0.5–0.8 s at 1M, because `ILIKE '%term%'` has to visit
  every matching row to count it. If this matters, cap the count (for example "10,000+") or use
  full-text search.
- **Deep OFFSET pages** cost grows with the offset (page 2,000 ≈ 110 ms). Keyset pagination would
  fix this but changes the URL model.
- **Dense zoom-14 viewports** transfer ~1.7 MB at this synthetic density.
- **Grid trigger concurrency**: inserts merge with `ON CONFLICT`, and updates and deletes rebuild
  the affected cells. This is correct under normal use. Concurrent bulk edits to the same cells
  have not been load-tested.
