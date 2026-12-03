"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useState, useTransition } from "react";
import { DeleteEntityDialog } from "@/components/entity/DeleteEntityDialog";
import { EntityFormDialog } from "@/components/entity/EntityFormDialog";
import { EntitiesPagination } from "@/components/table/EntitiesPagination";
import { EntitiesTable } from "@/components/table/EntitiesTable";
import { EntitiesToolbar } from "@/components/table/EntitiesToolbar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { buildEntityQueryString, type EntityListQuery } from "@/lib/validation/search-params";
import { useSelectionStore } from "@/stores/selection-store";
import type { EntityListItem, EntityListResult } from "@/types/entity";

export type QueryHistoryMode = "push" | "replace";

export type QueryChangeHandler = (
  changes: Partial<EntityListQuery>,
  history?: QueryHistoryMode,
) => void;

type EntitiesSectionProps = {
  query: EntityListQuery;
  result: EntityListResult;
};

export function EntitiesSection({ query, result }: EntitiesSectionProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const [editingEntityId, setEditingEntityId] = useState<string | null>(null);
  const [deletingEntity, setDeletingEntity] = useState<EntityListItem | null>(null);
  const selectedEntityId = useSelectionStore((state) => state.selectedEntityId);
  const selectEntity = useSelectionStore((state) => state.selectEntity);

  /**
   * Any change other than an explicit page change returns to page 1.
   * Discrete changes push a history entry (Back restores them); typing replaces it.
   */
  const updateQuery = useCallback(
    (changes: Partial<EntityListQuery>, history: QueryHistoryMode = "push") => {
      const nextQuery: EntityListQuery = { ...query, page: 1, ...changes };
      const href = `${pathname}${buildEntityQueryString(nextQuery)}`;
      startTransition(() => {
        if (history === "replace") router.replace(href, { scroll: false });
        else router.push(href, { scroll: false });
      });
    },
    [query, router, pathname],
  );

  const hasFilters = Boolean(query.search || query.category || query.status);
  const isPastLastPage = result.rows.length === 0 && result.total > 0;

  return (
    <section className="flex flex-col gap-4" aria-label="טבלת ישויות">
      <EntitiesToolbar query={query} onQueryChange={updateQuery} />

      <div
        className={cn("flex flex-col gap-4 transition-opacity", isPending && "opacity-60")}
        aria-busy={isPending}
      >
        {result.rows.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
            <p className="text-muted-foreground">
              {isPastLastPage ? "אין תוצאות בעמוד הזה." : "לא נמצאו ישויות."}
            </p>
            {isPastLastPage ? (
              <Button variant="outline" onClick={() => updateQuery({ page: 1 })}>
                חזרה לעמוד הראשון
              </Button>
            ) : (
              hasFilters && (
                <Button
                  variant="outline"
                  onClick={() => updateQuery({ search: undefined, category: undefined, status: undefined })}
                >
                  ניקוי הסינון
                </Button>
              )
            )}
          </div>
        ) : (
          <>
            <EntitiesTable
              rows={result.rows}
              query={query}
              onQueryChange={updateQuery}
              onEdit={(row) => setEditingEntityId(row.id)}
              onDelete={setDeletingEntity}
            />
            <EntitiesPagination query={query} total={result.total} onQueryChange={updateQuery} />
          </>
        )}
      </div>

      <EntityFormDialog
        open={editingEntityId !== null}
        onOpenChange={(open) => !open && setEditingEntityId(null)}
        entityId={editingEntityId}
        onSuccess={selectEntity}
      />
      <DeleteEntityDialog
        entity={deletingEntity}
        onClose={() => setDeletingEntity(null)}
        onDeleted={(id) => id === selectedEntityId && selectEntity(null)}
      />
    </section>
  );
}
