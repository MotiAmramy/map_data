import { z } from "zod";
import "@/lib/validation/zod-locale";

export const ENTITY_CATEGORIES = [
  "building",
  "park",
  "school",
  "hospital",
  "business",
  "infrastructure",
] as const;

export const ENTITY_STATUSES = ["active", "inactive", "planned", "archived"] as const;

export const entityIdSchema = z.uuid();
export const entityCategorySchema = z.enum(ENTITY_CATEGORIES);
export const entityStatusSchema = z.enum(ENTITY_STATUSES);

const MIN_RING_POSITIONS = 4;

const longitudeSchema = z.number().min(-180).max(180);
const latitudeSchema = z.number().min(-90).max(90);

// GeoJSON position order is [longitude, latitude].
export const positionSchema = z.tuple([longitudeSchema, latitudeSchema]);

const isClosedRing = (ring: z.infer<typeof positionSchema>[]) => {
  const first = ring[0];
  const last = ring[ring.length - 1];
  return first !== undefined && last !== undefined && first[0] === last[0] && first[1] === last[1];
};

const linearRingSchema = z
  .array(positionSchema)
  .min(MIN_RING_POSITIONS)
  .refine(isClosedRing, { message: "Polygon ring must be closed (first position equals last)" });

export const pointGeometrySchema = z.object({
  type: z.literal("Point"),
  coordinates: positionSchema,
});

export const polygonGeometrySchema = z.object({
  type: z.literal("Polygon"),
  coordinates: z.array(linearRingSchema).min(1),
});

export const entityGeometrySchema = z.discriminatedUnion("type", [
  pointGeometrySchema,
  polygonGeometrySchema,
]);

const optionalTextSchema = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value))
  .nullable()
  .optional();

export const entityInputSchema = z.object({
  name: z.string().trim().min(1).max(255),
  category: entityCategorySchema,
  status: entityStatusSchema,
  address: optionalTextSchema,
  description: optionalTextSchema,
  geometry: entityGeometrySchema,
});
