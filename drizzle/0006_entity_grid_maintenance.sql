-- Pre-aggregated clustering for zooms below DETAIL_MIN_ZOOM (14).
--
-- Clustering uses a global Web Mercator grid of 8x8 cells per tile. Two grid levels are stored in
-- `entity_grid_cells`: zoom 11 (16384 cells per axis, ~2.4 km) serves tiles at zooms 0-11, and
-- zoom 13 (65536 cells per axis, ~600 m) serves zooms 12-13. A cluster cell at zoom z is an exact
-- union of 2^(level - z) x 2^(level - z) stored cells, so tiles sum a few thousand small rows at
-- most instead of scanning every entity (whose rows are scattered across the heap).
--
-- Triggers keep the table exact: inserts add their aggregates; updates and deletes recompute the
-- affected cells from `entities` (min/max cannot be decremented).

CREATE FUNCTION entity_grid_levels()
RETURNS TABLE (grid_zoom smallint)
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  VALUES (11::smallint), (13::smallint)
$$;
--> statement-breakpoint
CREATE FUNCTION entity_grid_cell_size(grid_zoom smallint)
RETURNS double precision
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  -- Web Mercator world width / (2^grid_zoom tiles x 8 cells)
  SELECT 40075016.68557849 / (8 << grid_zoom)
$$;
--> statement-breakpoint
CREATE FUNCTION entity_grid_cell_index(coordinate double precision, grid_zoom smallint)
RETURNS integer
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT floor((coordinate + 20037508.342789244) / entity_grid_cell_size(grid_zoom))::integer
$$;
--> statement-breakpoint
CREATE FUNCTION entity_grid_cell_envelope(grid_zoom smallint, cell_x integer, cell_y integer)
RETURNS geometry
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT ST_MakeEnvelope(
    -20037508.342789244 + cell_x * entity_grid_cell_size(grid_zoom),
    -20037508.342789244 + cell_y * entity_grid_cell_size(grid_zoom),
    -20037508.342789244 + (cell_x + 1) * entity_grid_cell_size(grid_zoom),
    -20037508.342789244 + (cell_y + 1) * entity_grid_cell_size(grid_zoom),
    3857
  )
$$;
--> statement-breakpoint
-- Rebuilds the given cells (parallel arrays of distinct cell keys) from `entities`.
CREATE FUNCTION entity_grid_cells_rebuild(grid_zooms smallint[], cell_xs integer[], cell_ys integer[])
RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM entity_grid_cells g
  USING unnest(grid_zooms, cell_xs, cell_ys) AS affected(grid_zoom, cell_x, cell_y)
  WHERE g.grid_zoom = affected.grid_zoom AND g.cell_x = affected.cell_x AND g.cell_y = affected.cell_y;

  INSERT INTO entity_grid_cells
    (grid_zoom, cell_x, cell_y, category, status, entity_count, sum_x, sum_y, min_x, min_y, max_x, max_y)
  SELECT
    affected.grid_zoom, affected.cell_x, affected.cell_y, e.category, e.status, count(*),
    sum(ST_X(e.anchor)), sum(ST_Y(e.anchor)),
    min(ST_X(e.anchor)), min(ST_Y(e.anchor)), max(ST_X(e.anchor)), max(ST_Y(e.anchor))
  FROM unnest(grid_zooms, cell_xs, cell_ys) AS affected(grid_zoom, cell_x, cell_y)
  JOIN entities e
    ON e.anchor && entity_grid_cell_envelope(affected.grid_zoom, affected.cell_x, affected.cell_y)
    AND entity_grid_cell_index(ST_X(e.anchor), affected.grid_zoom) = affected.cell_x
    AND entity_grid_cell_index(ST_Y(e.anchor), affected.grid_zoom) = affected.cell_y
  GROUP BY affected.grid_zoom, affected.cell_x, affected.cell_y, e.category, e.status;
END;
$$;
--> statement-breakpoint
-- Rebuilds every grid cell (at every level) that contains one of the given anchors.
CREATE FUNCTION entity_grid_cells_rebuild_around(anchors geometry[])
RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  grid_zooms smallint[];
  cell_xs integer[];
  cell_ys integer[];
BEGIN
  SELECT array_agg(grid_zoom), array_agg(cell_x), array_agg(cell_y)
  INTO grid_zooms, cell_xs, cell_ys
  FROM (
    SELECT DISTINCT
      l.grid_zoom,
      entity_grid_cell_index(ST_X(a.anchor), l.grid_zoom) AS cell_x,
      entity_grid_cell_index(ST_Y(a.anchor), l.grid_zoom) AS cell_y
    FROM unnest(anchors) AS a(anchor)
    CROSS JOIN entity_grid_levels() l
  ) cells;

  IF grid_zooms IS NOT NULL THEN
    PERFORM entity_grid_cells_rebuild(grid_zooms, cell_xs, cell_ys);
  END IF;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION entity_grid_cells_after_insert()
RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO entity_grid_cells AS g
    (grid_zoom, cell_x, cell_y, category, status, entity_count, sum_x, sum_y, min_x, min_y, max_x, max_y)
  SELECT
    l.grid_zoom,
    entity_grid_cell_index(ST_X(r.anchor), l.grid_zoom),
    entity_grid_cell_index(ST_Y(r.anchor), l.grid_zoom),
    r.category, r.status, count(*),
    sum(ST_X(r.anchor)), sum(ST_Y(r.anchor)),
    min(ST_X(r.anchor)), min(ST_Y(r.anchor)), max(ST_X(r.anchor)), max(ST_Y(r.anchor))
  FROM inserted_rows r
  CROSS JOIN entity_grid_levels() l
  GROUP BY 1, 2, 3, 4, 5
  ON CONFLICT (grid_zoom, cell_x, cell_y, category, status) DO UPDATE SET
    entity_count = g.entity_count + EXCLUDED.entity_count,
    sum_x = g.sum_x + EXCLUDED.sum_x,
    sum_y = g.sum_y + EXCLUDED.sum_y,
    min_x = LEAST(g.min_x, EXCLUDED.min_x),
    min_y = LEAST(g.min_y, EXCLUDED.min_y),
    max_x = GREATEST(g.max_x, EXCLUDED.max_x),
    max_y = GREATEST(g.max_y, EXCLUDED.max_y);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION entity_grid_cells_after_update()
RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  -- Only rows whose position, category or status changed affect the grid (not text edits).
  PERFORM entity_grid_cells_rebuild_around(array_agg(changed.anchor))
  FROM (
    SELECT o.anchor FROM old_rows o JOIN new_rows n ON n.id = o.id
    WHERE (o.anchor, o.category, o.status) IS DISTINCT FROM (n.anchor, n.category, n.status)
    UNION ALL
    SELECT n.anchor FROM old_rows o JOIN new_rows n ON n.id = o.id
    WHERE (o.anchor, o.category, o.status) IS DISTINCT FROM (n.anchor, n.category, n.status)
  ) changed;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION entity_grid_cells_after_delete()
RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM entity_grid_cells_rebuild_around(array_agg(anchor)) FROM old_rows;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION entity_grid_cells_after_truncate()
RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  TRUNCATE entity_grid_cells;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER entities_grid_cells_insert
  AFTER INSERT ON entities
  REFERENCING NEW TABLE AS inserted_rows
  FOR EACH STATEMENT EXECUTE FUNCTION entity_grid_cells_after_insert();
--> statement-breakpoint
CREATE TRIGGER entities_grid_cells_update
  AFTER UPDATE ON entities
  REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows
  FOR EACH STATEMENT EXECUTE FUNCTION entity_grid_cells_after_update();
--> statement-breakpoint
CREATE TRIGGER entities_grid_cells_delete
  AFTER DELETE ON entities
  REFERENCING OLD TABLE AS old_rows
  FOR EACH STATEMENT EXECUTE FUNCTION entity_grid_cells_after_delete();
--> statement-breakpoint
CREATE TRIGGER entities_grid_cells_truncate
  AFTER TRUNCATE ON entities
  FOR EACH STATEMENT EXECUTE FUNCTION entity_grid_cells_after_truncate();
--> statement-breakpoint
-- Backfill from existing rows.
INSERT INTO entity_grid_cells
  (grid_zoom, cell_x, cell_y, category, status, entity_count, sum_x, sum_y, min_x, min_y, max_x, max_y)
SELECT
  l.grid_zoom,
  entity_grid_cell_index(ST_X(e.anchor), l.grid_zoom),
  entity_grid_cell_index(ST_Y(e.anchor), l.grid_zoom),
  e.category, e.status, count(*),
  sum(ST_X(e.anchor)), sum(ST_Y(e.anchor)),
  min(ST_X(e.anchor)), min(ST_Y(e.anchor)), max(ST_X(e.anchor)), max(ST_Y(e.anchor))
FROM entities e
CROSS JOIN entity_grid_levels() l
GROUP BY 1, 2, 3, 4, 5;
--> statement-breakpoint
-- Same output contract as 0003, with DETAIL_MIN_ZOOM raised from 12 to 14: below it clusters come
-- from the stored grid; from it individual points are read through the precomputed `anchor`.
CREATE OR REPLACE FUNCTION entity_point_features(z integer, x integer, y integer, query_params json DEFAULT '{}')
RETURNS TABLE (
  geom geometry,
  id uuid,
  name text,
  category text,
  status text,
  point_count integer,
  min_lon double precision,
  min_lat double precision,
  max_lon double precision,
  max_lat double precision
)
LANGUAGE sql STABLE PARALLEL SAFE AS $$
  WITH params AS (
    SELECT
      ST_TileEnvelope(z, x, y) AS tile,
      levels.grid_zoom,
      -- Stored cells per cluster cell edge, and per tile edge (8 cluster cells per tile).
      1 << greatest(levels.grid_zoom - z, 0) AS cells_per_cluster,
      8 << greatest(levels.grid_zoom - z, 0) AS cells_per_tile,
      query_params ->> 'category' AS category_filter,
      query_params ->> 'status' AS status_filter
    FROM (SELECT (CASE WHEN z <= 11 THEN 11 ELSE 13 END)::smallint AS grid_zoom) levels
  ),
  clusters AS (
    SELECT
      sum(g.entity_count) AS entity_count,
      sum(g.sum_x) / sum(g.entity_count) AS center_x,
      sum(g.sum_y) / sum(g.entity_count) AS center_y,
      min(g.min_x) AS min_x,
      min(g.min_y) AS min_y,
      max(g.max_x) AS max_x,
      max(g.max_y) AS max_y
    FROM entity_grid_cells g, params p
    WHERE z < 14
      AND g.grid_zoom = p.grid_zoom
      -- Cell range covered by the tile (tile rows count from the north, cell rows from the south).
      AND g.cell_x >= x * p.cells_per_tile
      AND g.cell_x < (x + 1) * p.cells_per_tile
      AND g.cell_y >= ((1 << z) - 1 - y) * p.cells_per_tile
      AND g.cell_y < ((1 << z) - y) * p.cells_per_tile
      AND (p.category_filter IS NULL OR g.category = p.category_filter)
      AND (p.status_filter IS NULL OR g.status = p.status_filter)
    GROUP BY g.cell_x / p.cells_per_cluster, g.cell_y / p.cells_per_cluster
  )
  SELECT
    ST_SetSRID(ST_MakePoint(c.center_x, c.center_y), 3857),
    lone.id,
    lone.name,
    lone.category,
    lone.status,
    c.entity_count::integer,
    -- Mercator is monotonic per axis, so transforming the corners gives the lon/lat bbox.
    ST_X(ST_Transform(ST_SetSRID(ST_MakePoint(c.min_x, c.min_y), 3857), 4326)),
    ST_Y(ST_Transform(ST_SetSRID(ST_MakePoint(c.min_x, c.min_y), 3857), 4326)),
    ST_X(ST_Transform(ST_SetSRID(ST_MakePoint(c.max_x, c.max_y), 3857), 4326)),
    ST_Y(ST_Transform(ST_SetSRID(ST_MakePoint(c.max_x, c.max_y), 3857), 4326))
  FROM clusters c
  CROSS JOIN params p
  -- A cell holding a single entity is shown as that entity: look it up by its exact anchor.
  LEFT JOIN LATERAL (
    SELECT e.id, e.name::text AS name, e.category::text AS category, e.status::text AS status
    FROM entities e
    WHERE c.entity_count = 1
      AND e.anchor && ST_MakeEnvelope(c.min_x, c.min_y, c.max_x, c.max_y, 3857)
      AND ST_X(e.anchor) = c.min_x
      AND ST_Y(e.anchor) = c.min_y
      AND (p.category_filter IS NULL OR e.category = p.category_filter)
      AND (p.status_filter IS NULL OR e.status = p.status_filter)
    LIMIT 1
  ) lone ON true
  UNION ALL
  SELECT
    e.anchor,
    e.id,
    e.name::text,
    e.category::text,
    e.status::text,
    1,
    ST_X(e.geometry),
    ST_Y(e.geometry),
    ST_X(e.geometry),
    ST_Y(e.geometry)
  FROM entities e, params p
  WHERE z >= 14
    AND GeometryType(e.geometry) = 'POINT'
    AND e.anchor && p.tile
    -- Half-open on the max edges so a point on a tile border belongs to exactly one tile.
    AND ST_X(e.anchor) < ST_XMax(p.tile)
    AND ST_Y(e.anchor) < ST_YMax(p.tile)
    AND (p.category_filter IS NULL OR e.category = p.category_filter)
    AND (p.status_filter IS NULL OR e.status = p.status_filter)
$$;
--> statement-breakpoint
-- Polygons are drawn as shapes only from DETAIL_MIN_ZOOM (14); below it they are counted in clusters.
CREATE OR REPLACE FUNCTION entity_polygon_features(z integer, x integer, y integer, query_params json DEFAULT '{}')
RETURNS TABLE (geom geometry, id uuid, name text, category text, status text)
LANGUAGE sql STABLE PARALLEL SAFE AS $$
  WITH params AS (
    SELECT
      ST_Transform(ST_TileEnvelope(z, x, y), 4326) AS tile_4326,
      -- About half a display pixel at 512px tiles.
      40075016.68557849 / (2 ^ z) / 1024 AS simplify_tolerance,
      query_params ->> 'category' AS category_filter,
      query_params ->> 'status' AS status_filter
  )
  SELECT
    ST_Simplify(ST_Transform(e.geometry, 3857), p.simplify_tolerance, true),
    e.id,
    e.name::text,
    e.category::text,
    e.status::text
  FROM entities e, params p
  WHERE z >= 14
    AND GeometryType(e.geometry) = 'POLYGON'
    AND e.geometry && p.tile_4326
    AND (p.category_filter IS NULL OR e.category = p.category_filter)
    AND (p.status_filter IS NULL OR e.status = p.status_filter)
$$;
--> statement-breakpoint
-- MVT payloads carry only what the map uses (src/components/map/entity-layers.ts): id, category,
-- point_count, and the bbox of clusters (to zoom into on click). Names and statuses come from the
-- table/details panel; dropping them roughly halves dense zoom-14 tiles.
CREATE OR REPLACE FUNCTION entity_points(z integer, x integer, y integer, query_params json)
RETURNS bytea
LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT ST_AsMVT(tile, 'entity_points', 4096, 'geom')
  FROM (
    SELECT
      ST_AsMVTGeom(f.geom, ST_TileEnvelope(z, x, y), 4096, 64, true) AS geom,
      f.id,
      f.category,
      f.point_count,
      -- NULL properties are omitted from the tile.
      CASE WHEN f.point_count > 1 THEN f.min_lon END AS min_lon,
      CASE WHEN f.point_count > 1 THEN f.min_lat END AS min_lat,
      CASE WHEN f.point_count > 1 THEN f.max_lon END AS max_lon,
      CASE WHEN f.point_count > 1 THEN f.max_lat END AS max_lat
    FROM entity_point_features(z, x, y, query_params) f
  ) AS tile
  WHERE tile.geom IS NOT NULL
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION entity_polygons(z integer, x integer, y integer, query_params json)
RETURNS bytea
LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT ST_AsMVT(tile, 'entity_polygons', 4096, 'geom')
  FROM (
    SELECT
      ST_AsMVTGeom(f.geom, ST_TileEnvelope(z, x, y), 4096, 64, true) AS geom,
      f.id,
      f.category
    FROM entity_polygon_features(z, x, y, query_params) f
  ) AS tile
  WHERE tile.geom IS NOT NULL
$$;
