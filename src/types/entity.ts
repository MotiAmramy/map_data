import type { z } from "zod";
import type {
  entityCategorySchema,
  entityGeometrySchema,
  entityInputSchema,
  entityStatusSchema,
} from "@/lib/validation/entity-schema";

export type EntityCategory = z.infer<typeof entityCategorySchema>;
export type EntityStatus = z.infer<typeof entityStatusSchema>;
export type EntityGeometry = z.infer<typeof entityGeometrySchema>;
export type EntityGeometryType = EntityGeometry["type"];
export type EntityInput = z.infer<typeof entityInputSchema>;

/** [minLon, minLat, maxLon, maxLat] */
export type BoundingBox = [number, number, number, number];

export type Entity = {
  id: string;
  name: string;
  category: EntityCategory;
  status: EntityStatus;
  address: string | null;
  description: string | null;
  geometry: EntityGeometry;
  /** ISO 8601 */
  createdAt: string;
  /** ISO 8601 */
  updatedAt: string;
};

/** Table row: no coordinates, only what the table renders and the map needs to focus it. */
export type EntityListItem = Omit<Entity, "geometry"> & {
  geometryType: EntityGeometryType;
  bbox: BoundingBox;
};

export type EntityListResult = {
  rows: EntityListItem[];
  total: number;
};
