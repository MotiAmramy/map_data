import { revalidatePath } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEntity, deleteEntity, updateEntity } from "@/app/(dashboard)/entities/actions";
import { getEntity } from "@/server/entities/entity-service";
import { resetEntities } from "../../../../tests/database";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const MISSING_ID = "00000000-0000-4000-8000-000000000000";
const pointJson = JSON.stringify({ type: "Point", coordinates: [34.78, 32.08] });
const bowtieJson = JSON.stringify({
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
});

function buildFormData(fields: Record<string, string> = {}): FormData {
  const formData = new FormData();
  const values = {
    name: "בית ספר",
    category: "school",
    status: "planned",
    address: "",
    description: "תיאור",
    geometry: pointJson,
    ...fields,
  };
  for (const [key, value] of Object.entries(values)) formData.set(key, value);
  return formData;
}

beforeEach(async () => {
  vi.mocked(revalidatePath).mockClear();
  await resetEntities();
});

describe("createEntity action", () => {
  it("creates the entity and revalidates the entities page", async () => {
    const result = await createEntity(null, buildFormData());

    expect(result.isSuccess).toBe(true);
    if (!result.isSuccess) return;
    expect(await getEntity(result.id)).toMatchObject({ name: "בית ספר", address: null });
    expect(revalidatePath).toHaveBeenCalledWith("/entities");
  });

  it("returns field errors for missing name and unparsable geometry", async () => {
    const result = await createEntity(null, buildFormData({ name: "", geometry: "{not json" }));

    expect(result.isSuccess).toBe(false);
    if (result.isSuccess) return;
    expect(Object.keys(result.fieldErrors ?? {})).toEqual(expect.arrayContaining(["name", "geometry"]));
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("maps a PostGIS-invalid polygon to a geometry field error", async () => {
    const result = await createEntity(null, buildFormData({ geometry: bowtieJson }));

    expect(result.isSuccess).toBe(false);
    if (result.isSuccess) return;
    expect(result.fieldErrors?.geometry).toHaveLength(1);
  });
});

describe("updateEntity action", () => {
  it("rejects a malformed id", async () => {
    const result = await updateEntity(null, buildFormData({ id: "not-a-uuid" }));
    expect(result).toMatchObject({ isSuccess: false, message: "מזהה ישות לא תקין" });
  });

  it("reports a missing entity", async () => {
    const result = await updateEntity(null, buildFormData({ id: MISSING_ID }));
    expect(result).toMatchObject({ isSuccess: false, message: "הישות לא נמצאה — ייתכן שנמחקה" });
  });

  it("updates an existing entity", async () => {
    const created = await createEntity(null, buildFormData());
    if (!created.isSuccess) throw new Error("setup failed");

    const result = await updateEntity(null, buildFormData({ id: created.id, name: "עודכן" }));
    expect(result).toEqual({ isSuccess: true, id: created.id });
    expect((await getEntity(created.id)).name).toBe("עודכן");
  });
});

describe("deleteEntity action", () => {
  it("rejects a non-string id", async () => {
    expect(await deleteEntity({ id: MISSING_ID })).toMatchObject({ isSuccess: false });
  });

  it("deletes an existing entity", async () => {
    const created = await createEntity(null, buildFormData());
    if (!created.isSuccess) throw new Error("setup failed");

    expect(await deleteEntity(created.id)).toEqual({ isSuccess: true, id: created.id });
    expect(revalidatePath).toHaveBeenCalledTimes(2);
  });
});

describe("polygon geometry from the editor", () => {
  const squareJson = JSON.stringify({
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
  });

  it("creates a polygon entity", async () => {
    const result = await createEntity(null, buildFormData({ geometry: squareJson }));
    if (!result.isSuccess) throw new Error(result.message);
    expect((await getEntity(result.id)).geometry.type).toBe("Polygon");
  });

  it("changes a point entity into a polygon on update", async () => {
    const created = await createEntity(null, buildFormData());
    if (!created.isSuccess) throw new Error("setup failed");

    const result = await updateEntity(null, buildFormData({ id: created.id, geometry: squareJson }));
    expect(result).toEqual({ isSuccess: true, id: created.id });
    expect((await getEntity(created.id)).geometry).toEqual(JSON.parse(squareJson));
  });
});
