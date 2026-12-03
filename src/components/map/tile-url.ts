import type { EntityCategory, EntityStatus } from "@/types/entity";

export type TileFilters = {
  category?: EntityCategory;
  status?: EntityStatus;
};

/**
 * Martin tile URL template. Filters reach the SQL function as `query_params`;
 * `v` changes after mutations so the browser fetches fresh tiles.
 */
export function buildTilesUrl(
  martinUrl: string,
  martinSource: string,
  filters: TileFilters,
  version: number,
): string {
  const params = new URLSearchParams();
  if (filters.category) params.set("category", filters.category);
  if (filters.status) params.set("status", filters.status);
  params.set("v", String(version));
  return `${martinUrl}/${martinSource}/{z}/{x}/{y}?${params.toString()}`;
}
