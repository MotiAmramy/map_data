// Imported by drizzle-kit and the seed script (plain Node), so no `server-only` here.
import { sql } from "drizzle-orm";
import {
  check,
  customType,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import type { EntityCategory, EntityGeometry, EntityStatus } from "@/types/entity";

const WGS84_SRID = 4326;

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
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("entities_geometry_gist").using("gist", table.geometry),
    index("entities_category_idx").on(table.category),
    index("entities_status_idx").on(table.status),
    index("entities_name_idx").on(table.name),
    index("entities_created_at_idx").on(table.createdAt),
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
