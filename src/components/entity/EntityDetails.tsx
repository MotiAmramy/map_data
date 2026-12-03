"use client";

import { PencilIcon, Trash2Icon, XIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useEntity } from "@/hooks/use-entity";
import { CATEGORY_LABELS, GEOMETRY_TYPE_LABELS, STATUS_LABELS } from "@/lib/entity-labels";
import { formatDateTime } from "@/lib/format";
import { useEntityDialogsStore } from "@/stores/entity-dialogs-store";
import { useSelectionStore } from "@/stores/selection-store";
import type { Entity } from "@/types/entity";

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

function EntityDetailsContent({ entity }: { entity: Entity }) {
  const openEdit = useEntityDialogsStore((state) => state.openEdit);
  const openDelete = useEntityDialogsStore((state) => state.openDelete);
  const point = entity.geometry.type === "Point" ? entity.geometry.coordinates : null;

  return (
    <>
      <div className="flex flex-wrap gap-1.5">
        <Badge variant="outline">{CATEGORY_LABELS[entity.category]}</Badge>
        <Badge variant="secondary">{STATUS_LABELS[entity.status]}</Badge>
      </div>
      <dl className="flex flex-col gap-3">
        <DetailRow label="כתובת">{entity.address ?? "—"}</DetailRow>
        {entity.description && <DetailRow label="תיאור">{entity.description}</DetailRow>}
        <DetailRow label="סוג">
          {GEOMETRY_TYPE_LABELS[entity.geometry.type]}
          {point && (
            <span dir="ltr" className="ms-2 text-muted-foreground tabular-nums">
              {point[0].toFixed(5)}, {point[1].toFixed(5)}
            </span>
          )}
        </DetailRow>
        <DetailRow label="עודכן">{formatDateTime(entity.updatedAt)}</DetailRow>
      </dl>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={() => openEdit(entity.id)}>
          <PencilIcon data-icon="inline-start" />
          עריכה
        </Button>
        <Button
          variant="destructive"
          size="sm"
          onClick={() => openDelete({ id: entity.id, name: entity.name })}
        >
          <Trash2Icon data-icon="inline-start" />
          מחיקה
        </Button>
      </div>
    </>
  );
}

/** Side panel over the map for the selected entity. */
export function EntityDetails() {
  const selectedEntityId = useSelectionStore((state) => state.selectedEntityId);
  const selectEntity = useSelectionStore((state) => state.selectEntity);
  const { data: entity, isPending, isError } = useEntity(selectedEntityId);

  if (!selectedEntityId) return null;

  return (
    <aside
      aria-label="פרטי ישות"
      className="absolute end-3 top-3 z-10 flex max-h-[calc(100%-1.5rem)] w-80 flex-col gap-3 overflow-y-auto rounded-lg border bg-background/95 p-4 shadow-lg backdrop-blur"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-semibold">{entity?.name ?? "טוען…"}</h2>
        <Button variant="ghost" size="icon-sm" aria-label="סגירת פרטי הישות" onClick={() => selectEntity(null)}>
          <XIcon />
        </Button>
      </div>
      {isPending && (
        <div className="flex flex-col gap-2" aria-busy="true">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      )}
      {isError && (
        <p role="alert" className="text-sm text-destructive">
          טעינת פרטי הישות נכשלה.
        </p>
      )}
      {entity && <EntityDetailsContent entity={entity} />}
    </aside>
  );
}
