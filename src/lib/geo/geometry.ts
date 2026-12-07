import type { Geometry, Position } from "geojson";
import { entityGeometrySchema } from "@/lib/validation/entity-schema";
import type { BoundingBox, EntityGeometry } from "@/types/entity";

/** 6 decimal places ≈ 11 cm — more precision is noise for this domain. */
const COORDINATE_PRECISION = 6;

const roundCoordinate = (value: number) => Number(value.toFixed(COORDINATE_PRECISION));
const roundPosition = (position: Position): [number, number] => [
  roundCoordinate(position[0] ?? Number.NaN),
  roundCoordinate(position[1] ?? Number.NaN),
];

function closeRing(ring: [number, number][]): [number, number][] {
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (!first || !last || (first[0] === last[0] && first[1] === last[1])) return ring;
  return [...ring, [first[0], first[1]]];
}

/**
 * Normalizes a drawn GeoJSON geometry into an entity geometry: rounds coordinates, closes
 * polygon rings and validates the result. Returns null for unsupported or invalid shapes.
 */
export function toEntityGeometry(geometry: Geometry): EntityGeometry | null {
  let candidate: unknown;
  if (geometry.type === "Point") {
    candidate = { type: "Point", coordinates: roundPosition(geometry.coordinates) };
  } else if (geometry.type === "Polygon") {
    candidate = {
      type: "Polygon",
      coordinates: geometry.coordinates.map((ring) => closeRing(ring.map(roundPosition))),
    };
  } else {
    return null;
  }
  const parsed = entityGeometrySchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

/** [minLon, minLat, maxLon, maxLat] of a point or polygon. */
export function geometryBounds(geometry: EntityGeometry): BoundingBox {
  const positions = geometry.type === "Point" ? [geometry.coordinates] : geometry.coordinates.flat();
  const lons = positions.map((position) => position[0]);
  const lats = positions.map((position) => position[1]);
  return [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)];
}
