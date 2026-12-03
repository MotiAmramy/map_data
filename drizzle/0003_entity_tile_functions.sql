-- Vector tile functions served by Martin (see martin/config.yaml).
-- Each layer has a row function (testable from SQL) and a thin MVT wrapper.
--
-- Below DETAIL_MIN_ZOOM (12) all entities — points and polygon representative points — are
-- grouped into a global grid (8x8 cells per tile, ~64px at 512px tiles). A cell with one
-- entity yields that entity; a cell with several yields a cluster with its count and bbox.
-- From zoom 12, points are returned individually and polygons are drawn as shapes.
--
-- query_params (from the tile URL) may carry "category" and "status" equality filters.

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
      ST_TileEnvelope(z, x, y) AS tile_3857,
      ST_Transform(ST_TileEnvelope(z, x, y), 4326) AS tile_4326,
      -- Web Mercator world width / 2^z / 8 cells per tile
      40075016.68557849 / (2 ^ z) / 8 AS cell_size,
      -20037508.342789244 AS world_origin,
      z < 12 AS is_clustered,
      query_params ->> 'category' AS category_filter,
      query_params ->> 'status' AS status_filter
  ),
  candidates AS (
    SELECT
      e.id,
      e.name::text AS name,
      e.category::text AS category,
      e.status::text AS status,
      CASE WHEN GeometryType(e.geometry) = 'POINT' THEN e.geometry ELSE ST_PointOnSurface(e.geometry) END AS point
    FROM entities e, params p
    WHERE e.geometry && p.tile_4326
      AND (p.is_clustered OR GeometryType(e.geometry) = 'POINT')
      AND (p.category_filter IS NULL OR e.category = p.category_filter)
      AND (p.status_filter IS NULL OR e.status = p.status_filter)
  ),
  in_tile AS (
    -- Keep each entity in exactly one tile: the one containing its representative point.
    SELECT c.*, ST_Transform(c.point, 3857) AS point_3857
    FROM candidates c, params p
    WHERE ST_Intersects(c.point, p.tile_4326)
  )
  SELECT
    ST_Centroid(ST_Collect(t.point_3857)) AS geom,
    CASE WHEN count(*) = 1 THEN (array_agg(t.id))[1] END,
    CASE WHEN count(*) = 1 THEN (array_agg(t.name))[1] END,
    CASE WHEN count(*) = 1 THEN (array_agg(t.category))[1] END,
    CASE WHEN count(*) = 1 THEN (array_agg(t.status))[1] END,
    count(*)::integer,
    min(ST_X(t.point)),
    min(ST_Y(t.point)),
    max(ST_X(t.point)),
    max(ST_Y(t.point))
  FROM in_tile t, params p
  GROUP BY
    CASE WHEN p.is_clustered THEN floor((ST_X(t.point_3857) - p.world_origin) / p.cell_size) END,
    CASE WHEN p.is_clustered THEN floor((ST_Y(t.point_3857) - p.world_origin) / p.cell_size) END,
    -- At detail zoom every entity is its own group.
    CASE WHEN NOT p.is_clustered THEN t.id END
$$;
--> statement-breakpoint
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
  WHERE z >= 12
    AND GeometryType(e.geometry) = 'POLYGON'
    AND e.geometry && p.tile_4326
    AND (p.category_filter IS NULL OR e.category = p.category_filter)
    AND (p.status_filter IS NULL OR e.status = p.status_filter)
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION entity_points(z integer, x integer, y integer, query_params json)
RETURNS bytea
LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT ST_AsMVT(tile, 'entity_points', 4096, 'geom')
  FROM (
    SELECT
      ST_AsMVTGeom(f.geom, ST_TileEnvelope(z, x, y), 4096, 64, true) AS geom,
      f.id, f.name, f.category, f.status, f.point_count, f.min_lon, f.min_lat, f.max_lon, f.max_lat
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
      f.id, f.name, f.category, f.status
    FROM entity_polygon_features(z, x, y, query_params) f
  ) AS tile
  WHERE tile.geom IS NOT NULL
$$;
