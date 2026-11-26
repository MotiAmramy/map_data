import { beforeEach, describe, expect, it } from "vitest";
import { parseEntitySearchParams } from "@/lib/validation/search-params";
import {
  EntityNotFoundError,
  InvalidGeometryError,
  createEntity,
  deleteEntity,
  getEntity,
  listEntities,
  updateEntity,
} from "@/server/entities/entity-service";
import type { EntityGeometry, EntityInput } from "@/types/entity";
import { resetEntities } from "../../../tests/database";

const MISSING_ID = "00000000-0000-4000-8000-000000000000";

const point: EntityGeometry = { type: "Point", coordinates: [34.7818, 32.0853] };
const square: EntityGeometry = {
  type: "Polygon",
  coordinates: [
    [
      [34.78, 32.08],
      [34.79, 32.08],
      [34.79, 32.09],
      [34.78, 32.09],
      [34.78, 32.08],
    ],
  ],
};
const bowtie: EntityGeometry = {
  type: "Polygon",
  coordinates: [
    [
      [34, 32],
      [35, 33],
      [35, 32],
      [34, 33],
      [34, 32],
    ],
  ],
};

function buildInput(overrides: Partial<EntityInput> = {}): EntityInput {
  return {
    name: "בניין בדיקה",
    category: "building",
    status: "active",
    address: "הרצל 1, תל אביב",
    description: null,
    geometry: point,
    ...overrides,
  };
}

const query = (params: Record<string, string> = {}) => parseEntitySearchParams(params);

beforeEach(resetEntities);

describe("createEntity / getEntity", () => {
  it("round-trips a point with ISO timestamps", async () => {
    const id = await createEntity(buildInput());
    const entity = await getEntity(id);

    expect(entity).toMatchObject({ id, name: "בניין בדיקה", geometry: point, description: null });
    expect(new Date(entity.createdAt).toISOString()).toBe(entity.createdAt);
  });

  it("round-trips a polygon", async () => {
    const id = await createEntity(buildInput({ geometry: square }));
    expect((await getEntity(id)).geometry).toEqual(square);
  });

  it("rejects a self-intersecting polygon with InvalidGeometryError", async () => {
    await expect(createEntity(buildInput({ geometry: bowtie }))).rejects.toBeInstanceOf(
      InvalidGeometryError,
    );
  });

  it("throws EntityNotFoundError for a missing id", async () => {
    await expect(getEntity(MISSING_ID)).rejects.toBeInstanceOf(EntityNotFoundError);
  });
});

describe("listEntities", () => {
  it("returns list rows with geometry type and bbox but no coordinates", async () => {
    await createEntity(buildInput({ geometry: square }));
    const { rows, total } = await listEntities(query());

    expect(total).toBe(1);
    expect(rows[0]).toMatchObject({ geometryType: "Polygon", bbox: [34.78, 32.08, 34.79, 32.09] });
    expect(rows[0]).not.toHaveProperty("geometry");
  });

  it("paginates without overlap and reports the full total", async () => {
    for (let index = 0; index < 12; index++) {
      await createEntity(buildInput({ name: `ישות ${index}` }));
    }
    const firstPage = await listEntities(query({ pageSize: "10", page: "1" }));
    const secondPage = await listEntities(query({ pageSize: "10", page: "2" }));

    expect(firstPage.total).toBe(12);
    expect(firstPage.rows).toHaveLength(10);
    expect(secondPage.rows).toHaveLength(2);
    const firstIds = new Set(firstPage.rows.map((row) => row.id));
    expect(secondPage.rows.every((row) => !firstIds.has(row.id))).toBe(true);
  });

  it("combines search with category and status filters", async () => {
    await createEntity(buildInput({ name: "פארק הירקון", category: "park", status: "active" }));
    await createEntity(buildInput({ name: "פארק סגור", category: "park", status: "inactive" }));
    await createEntity(buildInput({ name: "בניין פארק", category: "building", status: "active" }));

    const { rows, total } = await listEntities(
      query({ search: "פארק", category: "park", status: "active" }),
    );
    expect(total).toBe(1);
    expect(rows.map((row) => row.name)).toEqual(["פארק הירקון"]);
  });

  it("searches name, address and description", async () => {
    await createEntity(buildInput({ name: "א", address: "רחוב ויצמן 5" }));
    await createEntity(buildInput({ name: "ב", description: "ליד ויצמן" }));
    await createEntity(buildInput({ name: "ג" }));

    const { total } = await listEntities(query({ search: "ויצמן" }));
    expect(total).toBe(2);
  });

  it("treats LIKE wildcards in search as literal characters", async () => {
    await createEntity(buildInput({ name: "הנחה 100% בתוקף" }));
    await createEntity(buildInput({ name: "בניין 1000" }));

    const { rows } = await listEntities(query({ search: "100%" }));
    expect(rows.map((row) => row.name)).toEqual(["הנחה 100% בתוקף"]);
  });

  it("sorts by the requested column and direction", async () => {
    for (const name of ["ג", "א", "ב"]) await createEntity(buildInput({ name }));

    const ascending = await listEntities(query({ sortBy: "name", sortDir: "asc" }));
    const descending = await listEntities(query({ sortBy: "name", sortDir: "desc" }));
    expect(ascending.rows.map((row) => row.name)).toEqual(["א", "ב", "ג"]);
    expect(descending.rows.map((row) => row.name)).toEqual(["ג", "ב", "א"]);
  });
});

describe("updateEntity", () => {
  it("updates fields, geometry and updatedAt", async () => {
    const id = await createEntity(buildInput());
    await updateEntity(id, buildInput({ name: "שם חדש", status: "archived", geometry: square }));

    const entity = await getEntity(id);
    expect(entity).toMatchObject({ name: "שם חדש", status: "archived", geometry: square });
    expect(new Date(entity.updatedAt).getTime()).toBeGreaterThan(new Date(entity.createdAt).getTime());
  });

  it("throws EntityNotFoundError for a missing id", async () => {
    await expect(updateEntity(MISSING_ID, buildInput())).rejects.toBeInstanceOf(EntityNotFoundError);
  });

  it("rejects invalid geometry", async () => {
    const id = await createEntity(buildInput());
    await expect(updateEntity(id, buildInput({ geometry: bowtie }))).rejects.toBeInstanceOf(
      InvalidGeometryError,
    );
  });
});

describe("deleteEntity", () => {
  it("deletes an entity", async () => {
    const id = await createEntity(buildInput());
    await deleteEntity(id);
    await expect(getEntity(id)).rejects.toBeInstanceOf(EntityNotFoundError);
  });

  it("throws EntityNotFoundError for a missing id", async () => {
    await expect(deleteEntity(MISSING_ID)).rejects.toBeInstanceOf(EntityNotFoundError);
  });
});
