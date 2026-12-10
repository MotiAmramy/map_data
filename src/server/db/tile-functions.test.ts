import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db/client";
import { createEntity } from "@/server/entities/entity-service";
import type { EntityGeometry, EntityInput } from "@/types/entity";
import { resetEntities } from "../../../tests/database";

const DETAIL_MIN_ZOOM = 14;
const CLUSTER_ZOOM = 7;

type PointFeature = {
  id: string | null;
  category: string | null;
  point_count: number;
  min_lon: number;
  min_lat: number;
  max_lon: number;
  max_lat: number;
};

/** Slippy-map tile containing a lon/lat at zoom z. */
function tileFor(lon: number, lat: number, z: number) {
  const scale = 2 ** z;
  const latRad = (lat * Math.PI) / 180;
  return {
    z,
    x: Math.floor(((lon + 180) / 360) * scale),
    y: Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * scale),
  };
}

async function pointFeatures(tile: { z: number; x: number; y: number }, params: object = {}) {
  const result = await db.execute<PointFeature>(sql`
    SELECT id, category, point_count, min_lon, min_lat, max_lon, max_lat
    FROM entity_point_features(${tile.z}, ${tile.x}, ${tile.y}, ${JSON.stringify(params)}::json)
  `);
  return [...result];
}

async function polygonFeatureIds(tile: { z: number; x: number; y: number }) {
  const result = await db.execute<{ id: string }>(sql`
    SELECT id FROM entity_polygon_features(${tile.z}, ${tile.x}, ${tile.y}, '{}'::json)
  `);
  return result.map((row) => row.id);
}

async function tileBytes(source: "entity_points" | "entity_polygons", tile: { z: number; x: number; y: number }, params: object = {}) {
  const fn = sql.raw(source);
  const [row] = await db.execute<{ size: number }>(sql`
    SELECT length(${fn}(${tile.z}, ${tile.x}, ${tile.y}, ${JSON.stringify(params)}::json)) AS size
  `);
  return Number(row?.size ?? 0);
}

const point = (lon: number, lat: number): EntityGeometry => ({ type: "Point", coordinates: [lon, lat] });
const square = (lon: number, lat: number, size = 0.002): EntityGeometry => ({
  type: "Polygon",
  coordinates: [
    [
      [lon, lat],
      [lon + size, lat],
      [lon + size, lat + size],
      [lon, lat + size],
      [lon, lat],
    ],
  ],
});

function entity(geometry: EntityGeometry, overrides: Partial<EntityInput> = {}): EntityInput {
  return { name: "ישות", category: "park", status: "active", address: null, description: null, geometry, ...overrides };
}

// Tel Aviv area; the three nearby points share one grid cell at zoom 7 (~150 km tiles, ~19 km cells).
const TEL_AVIV = { lon: 34.7818, lat: 32.0853 };

beforeEach(resetEntities);

describe("entity_point_features — clustering below detail zoom", () => {
  it("groups nearby entities into one cluster with count and bbox", async () => {
    await createEntity(entity(point(34.78, 32.08)));
    await createEntity(entity(point(34.79, 32.09)));
    await createEntity(entity(point(34.785, 32.085)));

    const features = await pointFeatures(tileFor(TEL_AVIV.lon, TEL_AVIV.lat, CLUSTER_ZOOM));
    expect(features).toHaveLength(1);
    expect(features[0]).toMatchObject({ id: null, point_count: 3 });
    expect(features[0]?.min_lon).toBeCloseTo(34.78);
    expect(features[0]?.max_lat).toBeCloseTo(32.09);
  });

  it("returns a lone entity as itself, not as a cluster", async () => {
    const id = await createEntity(entity(point(34.78, 32.08)));
    const features = await pointFeatures(tileFor(TEL_AVIV.lon, TEL_AVIV.lat, CLUSTER_ZOOM));
    expect(features).toEqual([expect.objectContaining({ id, point_count: 1, category: "park" })]);
  });

  it("counts polygons (as representative points) in clusters", async () => {
    await createEntity(entity(point(34.78, 32.08)));
    await createEntity(entity(square(34.785, 32.085)));

    const features = await pointFeatures(tileFor(TEL_AVIV.lon, TEL_AVIV.lat, CLUSTER_ZOOM));
    expect(features.reduce((sum, feature) => sum + feature.point_count, 0)).toBe(2);
  });

  it("counts every entity exactly once at zoom 0", async () => {
    await createEntity(entity(point(34.78, 32.08)));
    await createEntity(entity(point(35.21, 31.77)));
    await createEntity(entity(square(34.99, 32.79)));

    const features = await pointFeatures({ z: 0, x: 0, y: 0 });
    expect(features.reduce((sum, feature) => sum + feature.point_count, 0)).toBe(3);
  });

  it("clusters with the fine grid just below detail zoom (~600 m cells at zoom 13)", async () => {
    // ~30 m apart: same cell. ~2 km east: a different cell in the same zoom-12 tile.
    await createEntity(entity(point(34.7801, 32.0801)));
    await createEntity(entity(point(34.7804, 32.0802)));
    const farId = await createEntity(entity(point(34.8, 32.0801)));

    const features = await pointFeatures(tileFor(34.79, 32.08, DETAIL_MIN_ZOOM - 2));
    expect(features).toHaveLength(2);
    expect(features).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: null, point_count: 2 }),
        expect.objectContaining({ id: farId, point_count: 1 }),
      ]),
    );
  });
});

describe("entity_point_features — detail zoom", () => {
  it("returns individual points with ids and excludes polygons", async () => {
    const firstId = await createEntity(entity(point(34.78, 32.08)));
    const secondId = await createEntity(entity(point(34.7801, 32.0801)));
    await createEntity(entity(square(34.7805, 32.0805)));

    const features = await pointFeatures(tileFor(34.78, 32.08, DETAIL_MIN_ZOOM));
    expect(features.map((feature) => feature.id).sort()).toEqual([firstId, secondId].sort());
    expect(features.every((feature) => feature.point_count === 1)).toBe(true);
  });
});

describe("entity_polygon_features", () => {
  it("returns polygons only from detail zoom", async () => {
    const polygonId = await createEntity(entity(square(34.78, 32.08)));
    await createEntity(entity(point(34.781, 32.081)));

    expect(await polygonFeatureIds(tileFor(34.78, 32.08, DETAIL_MIN_ZOOM - 1))).toEqual([]);
    expect(await polygonFeatureIds(tileFor(34.78, 32.08, DETAIL_MIN_ZOOM))).toEqual([polygonId]);
  });
});

describe("tile filters (query_params)", () => {
  it("applies category and status filters", async () => {
    await createEntity(entity(point(34.78, 32.08), { category: "park", status: "active" }));
    await createEntity(entity(point(34.781, 32.081), { category: "park", status: "archived" }));
    await createEntity(entity(point(34.782, 32.082), { category: "school", status: "active" }));

    const tile = tileFor(34.78, 32.08, DETAIL_MIN_ZOOM);
    expect(await pointFeatures(tile, { category: "park" })).toHaveLength(2);
    expect(await pointFeatures(tile, { category: "park", status: "active" })).toHaveLength(1);
    expect(await pointFeatures(tile, { status: "planned" })).toHaveLength(0);
  });

  it("shows the single entity left in a cluster cell after filtering as itself", async () => {
    const schoolId = await createEntity(entity(point(34.78, 32.08), { category: "school" }));
    await createEntity(entity(point(34.781, 32.081), { category: "park" }));

    const tile = tileFor(TEL_AVIV.lon, TEL_AVIV.lat, CLUSTER_ZOOM);
    expect(await pointFeatures(tile)).toEqual([expect.objectContaining({ id: null, point_count: 2 })]);
    expect(await pointFeatures(tile, { category: "school" })).toEqual([
      expect.objectContaining({ id: schoolId, point_count: 1, category: "school" }),
    ]);
  });
});

describe("MVT wrappers", () => {
  it("encode features and return an empty tile when nothing matches", async () => {
    await createEntity(entity(point(34.78, 32.08)));
    await createEntity(entity(square(34.781, 32.081)));
    const detailTile = tileFor(34.78, 32.08, DETAIL_MIN_ZOOM);

    expect(await tileBytes("entity_points", detailTile)).toBeGreaterThan(0);
    expect(await tileBytes("entity_polygons", detailTile)).toBeGreaterThan(0);
    expect(await tileBytes("entity_points", detailTile, { category: "hospital" })).toBe(0);
  });
});
