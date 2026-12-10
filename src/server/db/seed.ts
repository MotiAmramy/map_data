/**
 * Development seed: replaces all rows in `entities` with deterministic fake data.
 * Usage: pnpm db:seed [--count=1000]
 */
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { entities } from "./schema.ts";
import type { EntityCategory, EntityGeometry, EntityStatus } from "../../types/entity.ts";

const DEFAULT_COUNT = 1000;
// 6 bound parameters per row; stays well under PostgreSQL's 65,535-parameter limit.
const BATCH_SIZE = 5000;
const POLYGON_RATIO = 0.2;
const RANDOM_SEED = 42;
const CITY_SPREAD_DEGREES = 0.08;
const METERS_PER_DEGREE_LAT = 111_320;
const MIN_POLYGON_RADIUS_METERS = 40;
const MAX_POLYGON_RADIUS_METERS = 300;
const MIN_POLYGON_VERTICES = 5;
const MAX_POLYGON_VERTICES = 9;
const COORDINATE_PRECISION = 6;

const CITIES = [
  { name: "תל אביב", lon: 34.7818, lat: 32.0853 },
  { name: "ירושלים", lon: 35.2137, lat: 31.7683 },
  { name: "חיפה", lon: 34.9896, lat: 32.794 },
  { name: "באר שבע", lon: 34.7913, lat: 31.252 },
  { name: "נתניה", lon: 34.8532, lat: 32.3215 },
  { name: "אשדוד", lon: 34.6553, lat: 31.8044 },
  { name: "ראשון לציון", lon: 34.8044, lat: 31.973 },
  { name: "פתח תקווה", lon: 34.8878, lat: 32.0871 },
  { name: "אילת", lon: 34.9519, lat: 29.5577 },
  { name: "טבריה", lon: 35.5312, lat: 32.7922 },
] as const;

const STREETS = ["הרצל", "ויצמן", "בן גוריון", "רוטשילד", "ז'בוטינסקי", "העצמאות", "הנביאים", "אלנבי"];

const CATEGORY_NAMES: Record<EntityCategory, string> = {
  building: "בניין",
  park: "פארק",
  school: "בית ספר",
  hospital: "בית חולים",
  business: "עסק",
  infrastructure: "תשתית",
};

const CATEGORIES = Object.keys(CATEGORY_NAMES) as EntityCategory[];
const STATUSES: EntityStatus[] = ["active", "inactive", "planned", "archived"];

// mulberry32 — small deterministic PRNG so every seed run produces the same data.
function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const random = createRandom(RANDOM_SEED);
const randomBetween = (min: number, max: number) => min + random() * (max - min);
const randomInt = (min: number, max: number) => Math.floor(randomBetween(min, max + 1));
function pick<T>(items: readonly T[]): T {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) throw new Error("Cannot pick from an empty list");
  return item;
}
const round = (value: number) => Number(value.toFixed(COORDINATE_PRECISION));

function buildPolygon(centerLon: number, centerLat: number): EntityGeometry {
  const radiusMeters = randomBetween(MIN_POLYGON_RADIUS_METERS, MAX_POLYGON_RADIUS_METERS);
  const vertexCount = randomInt(MIN_POLYGON_VERTICES, MAX_POLYGON_VERTICES);
  const metersPerDegreeLon = METERS_PER_DEGREE_LAT * Math.cos((centerLat * Math.PI) / 180);

  // Counter-clockwise vertices with jittered radius — always a simple (valid) polygon.
  const ring: [number, number][] = [];
  for (let index = 0; index < vertexCount; index++) {
    const angle = (2 * Math.PI * index) / vertexCount;
    const vertexRadius = radiusMeters * randomBetween(0.7, 1);
    ring.push([
      round(centerLon + (vertexRadius * Math.cos(angle)) / metersPerDegreeLon),
      round(centerLat + (vertexRadius * Math.sin(angle)) / METERS_PER_DEGREE_LAT),
    ]);
  }
  const firstVertex = ring[0];
  if (!firstVertex) throw new Error("Polygon has no vertices");
  ring.push([...firstVertex]);

  return { type: "Polygon", coordinates: [ring] };
}

function buildEntity(index: number) {
  const city = pick(CITIES);
  const category = pick(CATEGORIES);
  const lon = city.lon + randomBetween(-CITY_SPREAD_DEGREES, CITY_SPREAD_DEGREES);
  const lat = city.lat + randomBetween(-CITY_SPREAD_DEGREES, CITY_SPREAD_DEGREES);
  const geometry: EntityGeometry =
    random() < POLYGON_RATIO
      ? buildPolygon(lon, lat)
      : { type: "Point", coordinates: [round(lon), round(lat)] };

  return {
    name: `${CATEGORY_NAMES[category]} ${index + 1}`,
    category,
    status: pick(STATUSES),
    address: `${pick(STREETS)} ${randomInt(1, 200)}, ${city.name}`,
    description: random() < 0.7 ? `${CATEGORY_NAMES[category]} באזור ${city.name}` : null,
    geometry,
  };
}

function parseCount(args: string[]): number {
  const countArg = args.find((arg) => arg.startsWith("--count="));
  if (!countArg) return DEFAULT_COUNT;

  const count = Number(countArg.split("=")[1]);
  if (!Number.isInteger(count) || count <= 0) {
    throw new Error(`Invalid --count value: ${countArg}`);
  }
  return count;
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is not set");

  const count = parseCount(process.argv.slice(2));
  const client = postgres(databaseUrl, { max: 1, onnotice: () => {} });
  const db = drizzle(client, { casing: "snake_case" });

  try {
    await db.execute(sql`TRUNCATE TABLE ${entities}`);
    for (let offset = 0; offset < count; offset += BATCH_SIZE) {
      const batchLength = Math.min(BATCH_SIZE, count - offset);
      const rows = Array.from({ length: batchLength }, (_, index) => buildEntity(offset + index));
      await db.insert(entities).values(rows);
    }
    // Refresh planner statistics so the first queries after a large seed use the right indexes.
    await db.execute(sql`ANALYZE ${entities}`);
    console.log(`Seeded ${count} entities`);
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error("Seed failed:", error);
  process.exit(1);
});
