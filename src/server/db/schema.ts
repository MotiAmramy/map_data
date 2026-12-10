// Imported by drizzle-kit and the seed script (plain Node), so no `server-only` here.
import { sql, type SQL } from "drizzle-orm";
import {
  check,
  customType,
  doublePrecision,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import type { EntityCategory, EntityGeometry, EntityStatus } from "@/types/entity";

const WGS84_SRID = 4326;
const WEB_MERCATOR_SRID = 3857;

/**
 * PostGIS geometry column, written as GeoJSON.
 * Reads must select `ST_AsGeoJSON(geometry)` explicitly — the raw column value is WKB hex.
 */
const geometry = customType<{ data: EntityGeometry; driverData: string }>({
  dataType() {
    return `geometry(Geometry, ${WGS84_SRID})`;
  },
  toDriver(value) {
    return sql`ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(value)}), ${WGS84_SRID})`;
  },
  fromDriver() {
    throw new Error("Select geometry via ST_AsGeoJSON(geometry) instead of the raw column");
  },
});

/**
 * Web Mercator representative point, maintained by PostgreSQL (generated column).
 * Used only by the vector tile functions; the app never reads or writes it.
 */
const mercatorPoint = customType<{ data: never; driverData: string }>({
  dataType() {
    return `geometry(Point, ${WEB_MERCATOR_SRID})`;
  },
});

export const entities = pgTable(
  "entities",
  {
    id: uuid().primaryKey().defaultRandom(),
    name: varchar({ length: 255 }).notNull(),
    category: varchar({ length: 100 }).$type<EntityCategory>().notNull(),
    status: varchar({ length: 100 }).$type<EntityStatus>().notNull(),
    address: text(),
    description: text(),
    geometry: geometry().notNull(),
    // Precomputed so tile clustering avoids ST_PointOnSurface/ST_Transform on every row per request.
    anchor: mercatorPoint().generatedAlwaysAs(
      (): SQL =>
        sql`ST_Transform(CASE WHEN GeometryType(${entities.geometry}) = 'POINT' THEN ${entities.geometry} ELSE ST_PointOnSurface(${entities.geometry}) END, ${sql.raw(String(WEB_MERCATOR_SRID))})`,
    ),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("entities_geometry_gist").using("gist", table.geometry),
    index("entities_anchor_gist").using("gist", table.anchor),
    // One per sortable column, matching the list's ORDER BY <column>, id tie-break.
    index("entities_name_id_idx").on(table.name, table.id),
    index("entities_category_id_idx").on(table.category, table.id),
    index("entities_status_id_idx").on(table.status, table.id),
    index("entities_created_at_id_idx").on(table.createdAt, table.id),
    index("entities_updated_at_id_idx").on(table.updatedAt, table.id),
    // Index-only counts for the combined category + status filter.
    index("entities_category_status_idx").on(table.category, table.status),
    index("entities_name_trgm_idx").using("gin", table.name.op("gin_trgm_ops")),
    index("entities_address_trgm_idx").using("gin", table.address.op("gin_trgm_ops")),
    index("entities_description_trgm_idx").using("gin", table.description.op("gin_trgm_ops")),
    check(
      "entities_geometry_type_check",
      sql`GeometryType(${table.geometry}) IN ('POINT', 'POLYGON')`,
    ),
    check("entities_geometry_valid_check", sql`ST_IsValid(${table.geometry})`),
  ],
);

/**
 * Pre-aggregated entity counts per grid cell, split by category and status so tile filters still
 * apply. Two grid levels are kept — the zoom-11 and zoom-13 clustering grids (8 cells per tile
 * edge) — and every coarser clustering grid is an exact union of cells of one of them.
 * Maintained by triggers on `entities` (see drizzle/0006).
 */
export const entityGridCells = pgTable(
  "entity_grid_cells",
  {
    gridZoom: smallint().notNull(),
    cellX: integer().notNull(),
    cellY: integer().notNull(),
    category: varchar({ length: 100 }).notNull(),
    status: varchar({ length: 100 }).notNull(),
    entityCount: integer().notNull(),
    // Web Mercator (EPSG:3857) sums and bounds of the entities' anchors.
    sumX: doublePrecision().notNull(),
    sumY: doublePrecision().notNull(),
    minX: doublePrecision().notNull(),
    minY: doublePrecision().notNull(),
    maxX: doublePrecision().notNull(),
    maxY: doublePrecision().notNull(),
  },
  (table) => [primaryKey({ columns: [table.gridZoom, table.cellX, table.cellY, table.category, table.status] })],
);
