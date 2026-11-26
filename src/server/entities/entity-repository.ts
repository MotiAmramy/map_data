import "server-only";
import { and, asc, count, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { db } from "@/server/db/client";
import { entities } from "@/server/db/schema";
import type { EntityListQuery, EntitySortField } from "@/lib/validation/search-params";
import type { EntityGeometry, EntityGeometryType, EntityInput } from "@/types/entity";

const SORT_COLUMNS = {
  name: entities.name,
  category: entities.category,
  status: entities.status,
  createdAt: entities.createdAt,
  updatedAt: entities.updatedAt,
} satisfies Record<EntitySortField, AnyPgColumn>;

const baseColumns = {
  id: entities.id,
  name: entities.name,
  category: entities.category,
  status: entities.status,
  address: entities.address,
  description: entities.description,
  createdAt: entities.createdAt,
  updatedAt: entities.updatedAt,
};

const listColumns = {
  ...baseColumns,
  geometryType: sql<EntityGeometryType>`GeometryType(${entities.geometry})`.mapWith(
    (value: string): EntityGeometryType => (value === "POINT" ? "Point" : "Polygon"),
  ),
  minLon: sql<number>`ST_XMin(${entities.geometry})`.mapWith(Number),
  minLat: sql<number>`ST_YMin(${entities.geometry})`.mapWith(Number),
  maxLon: sql<number>`ST_XMax(${entities.geometry})`.mapWith(Number),
  maxLat: sql<number>`ST_YMax(${entities.geometry})`.mapWith(Number),
};

const detailColumns = {
  ...baseColumns,
  geometry: sql<EntityGeometry>`ST_AsGeoJSON(${entities.geometry})`.mapWith(
    (value: string) => JSON.parse(value) as EntityGeometry,
  ),
};

// Backslash is Postgres' default LIKE escape character.
function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

function buildWhere(query: EntityListQuery): SQL | undefined {
  const conditions: SQL[] = [];

  if (query.search) {
    const pattern = `%${escapeLikePattern(query.search)}%`;
    const searchCondition = or(
      ilike(entities.name, pattern),
      ilike(entities.address, pattern),
      ilike(entities.description, pattern),
    );
    if (searchCondition) conditions.push(searchCondition);
  }
  if (query.category) conditions.push(eq(entities.category, query.category));
  if (query.status) conditions.push(eq(entities.status, query.status));

  return and(...conditions);
}

export async function findMany(query: EntityListQuery) {
  const where = buildWhere(query);
  const direction = query.sortDir === "asc" ? asc : desc;

  const [rows, totals] = await Promise.all([
    db
      .select(listColumns)
      .from(entities)
      .where(where)
      // Tie-break on id so pagination is stable when sort values repeat.
      .orderBy(direction(SORT_COLUMNS[query.sortBy]), direction(entities.id))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize),
    db.select({ total: count() }).from(entities).where(where),
  ]);

  return { rows, total: totals[0]?.total ?? 0 };
}

export async function findById(id: string) {
  const [row] = await db.select(detailColumns).from(entities).where(eq(entities.id, id));
  return row ?? null;
}

export async function insert(input: EntityInput) {
  const [row] = await db.insert(entities).values(input).returning({ id: entities.id });
  if (!row) throw new Error("Insert returned no row");
  return row.id;
}

export async function update(id: string, input: EntityInput) {
  const [row] = await db
    .update(entities)
    .set(input)
    .where(eq(entities.id, id))
    .returning({ id: entities.id });
  return row?.id ?? null;
}

export async function remove(id: string) {
  const [row] = await db.delete(entities).where(eq(entities.id, id)).returning({ id: entities.id });
  return row?.id ?? null;
}
