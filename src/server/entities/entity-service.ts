import "server-only";
import { DrizzleQueryError } from "drizzle-orm/errors";
import postgres from "postgres";
import * as entityRepository from "@/server/entities/entity-repository";
import type { EntityListQuery } from "@/lib/validation/search-params";
import type { Entity, EntityInput, EntityListResult } from "@/types/entity";

const CHECK_VIOLATION_CODE = "23514";
const GEOMETRY_CHECK_CONSTRAINTS = new Set([
  "entities_geometry_type_check",
  "entities_geometry_valid_check",
]);

export class EntityNotFoundError extends Error {
  constructor(id: string) {
    super(`Entity ${id} not found`);
    this.name = "EntityNotFoundError";
  }
}

/** Geometry passed schema validation but PostGIS rejected it (e.g. a self-intersecting polygon). */
export class InvalidGeometryError extends Error {
  constructor(options?: ErrorOptions) {
    super("Geometry is not valid", options);
    this.name = "InvalidGeometryError";
  }
}

function isGeometryConstraintViolation(error: unknown): boolean {
  const cause = error instanceof DrizzleQueryError ? error.cause : error;
  return (
    cause instanceof postgres.PostgresError &&
    cause.code === CHECK_VIOLATION_CODE &&
    GEOMETRY_CHECK_CONSTRAINTS.has(cause.constraint_name ?? "")
  );
}

async function withGeometryValidation<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (isGeometryConstraintViolation(error)) throw new InvalidGeometryError({ cause: error });
    throw error;
  }
}

type Timestamps = { createdAt: Date; updatedAt: Date };

function serializeTimestamps<T extends Timestamps>(row: T) {
  return { ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() };
}

export async function listEntities(query: EntityListQuery): Promise<EntityListResult> {
  const { rows, total } = await entityRepository.findMany(query);

  return {
    total,
    rows: rows.map(({ minLon, minLat, maxLon, maxLat, ...row }) => ({
      ...serializeTimestamps(row),
      bbox: [minLon, minLat, maxLon, maxLat],
    })),
  };
}

export async function getEntity(id: string): Promise<Entity> {
  const row = await entityRepository.findById(id);
  if (!row) throw new EntityNotFoundError(id);
  return serializeTimestamps(row);
}

export async function createEntity(input: EntityInput): Promise<string> {
  return withGeometryValidation(() => entityRepository.insert(input));
}

export async function updateEntity(id: string, input: EntityInput): Promise<void> {
  const updatedId = await withGeometryValidation(() => entityRepository.update(id, input));
  if (!updatedId) throw new EntityNotFoundError(id);
}

export async function deleteEntity(id: string): Promise<void> {
  const deletedId = await entityRepository.remove(id);
  if (!deletedId) throw new EntityNotFoundError(id);
}
