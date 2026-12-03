"use client";

import { useQuery } from "@tanstack/react-query";
import type { Entity } from "@/types/entity";

export const entityQueryKey = (id: string) => ["entity", id] as const;

async function fetchEntity(id: string): Promise<Entity> {
  const response = await fetch(`/api/entities/${encodeURIComponent(id)}`);
  if (!response.ok) {
    throw new Error(`Failed to load entity ${id} (HTTP ${response.status})`);
  }
  return (await response.json()) as Entity;
}

type UseEntityOptions = {
  /** Always refetch on mount, even if cached data is still within staleTime (e.g. before editing). */
  shouldRefetchOnMount?: boolean;
};

/** Full entity (including geometry) from the Route Handler; idle while `id` is null. */
export function useEntity(id: string | null, { shouldRefetchOnMount = false }: UseEntityOptions = {}) {
  return useQuery({
    queryKey: entityQueryKey(id ?? ""),
    queryFn: () => {
      if (!id) throw new Error("useEntity called without an id");
      return fetchEntity(id);
    },
    enabled: id !== null,
    refetchOnMount: shouldRefetchOnMount ? "always" : true,
  });
}
