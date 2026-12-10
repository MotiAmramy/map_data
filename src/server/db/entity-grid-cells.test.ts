import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db/client";
import { entities } from "@/server/db/schema";
import { createEntity, deleteEntity, updateEntity } from "@/server/entities/entity-service";
import type { EntityGeometry, EntityInput } from "@/types/entity";
import { resetEntities } from "../../../tests/database";

type GridRow = {
  grid_zoom: number;
  cell_x: number;
  cell_y: number;
  category: string;
  status: string;
  entity_count: number;
  min_x: number;
  max_y: number;
};

const AGGREGATE_COLUMNS = sql.raw(`
  grid_zoom, cell_x, cell_y, category, status, entity_count::integer AS entity_count,
  round(sum_x::numeric, 3)::float AS sum_x, round(min_x::numeric, 3)::float AS min_x,
  round(max_y::numeric, 3)::float AS max_y
`);

const GRID_LEVEL_COUNT = 2;

/** Grid rows as maintained by the triggers. */
async function maintainedGrid() {
  const rows = await db.execute<GridRow>(sql`
    SELECT ${AGGREGATE_COLUMNS} FROM entity_grid_cells ORDER BY grid_zoom, cell_x, cell_y, category, status
  `);
  return [...rows];
}

/** Grid rows recomputed from scratch — what the maintained table must always equal. */
async function recomputedGrid() {
  const rows = await db.execute<GridRow>(sql`
    SELECT ${AGGREGATE_COLUMNS} FROM (
      SELECT
        l.grid_zoom,
        entity_grid_cell_index(ST_X(e.anchor), l.grid_zoom) AS cell_x,
        entity_grid_cell_index(ST_Y(e.anchor), l.grid_zoom) AS cell_y,
        e.category, e.status, count(*) AS entity_count,
        sum(ST_X(e.anchor)) AS sum_x, min(ST_X(e.anchor)) AS min_x, max(ST_Y(e.anchor)) AS max_y
      FROM entities e
      CROSS JOIN entity_grid_levels() l
      GROUP BY 1, 2, 3, 4, 5
    ) fresh
    ORDER BY grid_zoom, cell_x, cell_y, category, status
  `);
  return [...rows];
}

async function expectGridConsistent() {
  expect(await maintainedGrid()).toEqual(await recomputedGrid());
}

const point = (lon: number, lat: number): EntityGeometry => ({ type: "Point", coordinates: [lon, lat] });

function entity(geometry: EntityGeometry, overrides: Partial<EntityInput> = {}): EntityInput {
  return { name: "ישות", category: "park", status: "active", address: null, description: null, geometry, ...overrides };
}

beforeEach(resetEntities);

describe("entity_grid_cells maintenance", () => {
  it("adds inserted entities, including multi-row inserts", async () => {
    await createEntity(entity(point(34.78, 32.08)));
    await db.insert(entities).values([
      entity(point(34.781, 32.081)),
      entity(point(34.781, 32.081), { category: "school" }),
      entity(point(35.21, 31.77)),
    ]);

    await expectGridConsistent();
    const total = (await maintainedGrid()).reduce((sum, row) => sum + row.entity_count, 0);
    expect(total).toBe(4 * GRID_LEVEL_COUNT);
  });

  it("moves an entity between cells and keeps both cells exact on update", async () => {
    await createEntity(entity(point(34.78, 32.08)));
    const movedId = await createEntity(entity(point(34.7801, 32.0801)));

    await updateEntity(movedId, entity(point(35.21, 31.77)));
    await expectGridConsistent();
  });

  it("re-buckets an entity whose category or status changes", async () => {
    const id = await createEntity(entity(point(34.78, 32.08)));
    await updateEntity(id, entity(point(34.78, 32.08), { category: "school", status: "planned" }));

    const grid = await maintainedGrid();
    expect(grid).toHaveLength(GRID_LEVEL_COUNT);
    expect(grid.every((row) => row.category === "school" && row.status === "planned")).toBe(true);
  });

  it("leaves the grid untouched when only text fields change", async () => {
    const id = await createEntity(entity(point(34.78, 32.08)));
    await db.update(entities).set({ name: "שם חדש" }).where(eq(entities.id, id));
    await expectGridConsistent();
  });

  it("shrinks cell bounds and removes empty cells on delete", async () => {
    await createEntity(entity(point(34.78, 32.08)));
    const edgeId = await createEntity(entity(point(34.789, 32.089)));
    const loneId = await createEntity(entity(point(35.21, 31.77)));

    await deleteEntity(edgeId);
    await deleteEntity(loneId);
    await expectGridConsistent();
    expect(await maintainedGrid()).toHaveLength(GRID_LEVEL_COUNT);
  });

  it("empties the grid when entities is truncated", async () => {
    await createEntity(entity(point(34.78, 32.08)));
    await resetEntities();
    expect(await maintainedGrid()).toEqual([]);
  });
});
