import { z } from "zod";
import { entityCategorySchema, entityStatusSchema } from "@/lib/validation/entity-schema";

export const ENTITY_SORT_FIELDS = ["name", "category", "status", "createdAt", "updatedAt"] as const;
export const SORT_DIRECTIONS = ["asc", "desc"] as const;
export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

export const MAX_SEARCH_LENGTH = 200;

const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 25;
const DEFAULT_SORT_FIELD = "createdAt";
const DEFAULT_SORT_DIRECTION = "desc";

// Every field falls back to its default, so a malformed URL never breaks the page.
const entityListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).catch(DEFAULT_PAGE),
  pageSize: z.coerce.number().pipe(z.literal(PAGE_SIZE_OPTIONS)).catch(DEFAULT_PAGE_SIZE),
  search: z
    .string()
    .trim()
    .transform((value) => value.slice(0, MAX_SEARCH_LENGTH) || undefined)
    .optional()
    .catch(undefined),
  category: entityCategorySchema.optional().catch(undefined),
  status: entityStatusSchema.optional().catch(undefined),
  sortBy: z.enum(ENTITY_SORT_FIELDS).catch(DEFAULT_SORT_FIELD),
  sortDir: z.enum(SORT_DIRECTIONS).catch(DEFAULT_SORT_DIRECTION),
});

export type EntityListQuery = z.infer<typeof entityListQuerySchema>;
export type EntitySortField = EntityListQuery["sortBy"];

export const DEFAULT_ENTITY_LIST_QUERY: EntityListQuery = {
  page: DEFAULT_PAGE,
  pageSize: DEFAULT_PAGE_SIZE,
  search: undefined,
  category: undefined,
  status: undefined,
  sortBy: DEFAULT_SORT_FIELD,
  sortDir: DEFAULT_SORT_DIRECTION,
};

/** Serializes a query to `?key=value`, omitting defaults so URLs stay short. */
export function buildEntityQueryString(query: EntityListQuery): string {
  const params = new URLSearchParams();
  for (const key of Object.keys(DEFAULT_ENTITY_LIST_QUERY) as (keyof EntityListQuery)[]) {
    const value = query[key];
    if (value !== undefined && value !== DEFAULT_ENTITY_LIST_QUERY[key]) {
      params.set(key, String(value));
    }
  }
  const queryString = params.toString();
  return queryString ? `?${queryString}` : "";
}

type RawSearchParams = Record<string, string | string[] | undefined>;

export function parseEntitySearchParams(searchParams: RawSearchParams): EntityListQuery {
  const firstValues = Object.fromEntries(
    Object.entries(searchParams).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]),
  );
  return entityListQuerySchema.parse(firstValues);
}
