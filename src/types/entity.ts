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
export type EntityInput = z.infer<typeof entityInputSchema>;

export type Entity = {
  id: string;
  name: string;
  category: EntityCategory;
  status: EntityStatus;
  address: string | null;
  description: string | null;
  geometry: EntityGeometry;
  createdAt: Date;
  updatedAt: Date;
};
