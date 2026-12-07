"use client";

import { useQueryClient } from "@tanstack/react-query";
import { EntityForm } from "@/components/entity/EntityForm";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { entityQueryKey, useEntity } from "@/hooks/use-entity";

type EntityFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null = create; otherwise the id of the entity to edit. */
  entityId: string | null;
  onSuccess: (id: string) => void;
};

function EditFormLoader({
  entityId,
  onSuccess,
  onCancel,
}: {
  entityId: string;
  onSuccess: (id: string) => void;
  onCancel: () => void;
}) {
  const { data: entity, isError, isFetchedAfterMount } = useEntity(entityId, {
    shouldRefetchOnMount: true,
  });

  if (isError) {
    return <p role="alert" className="text-sm text-destructive">טעינת הישות נכשלה. נסה שוב מאוחר יותר.</p>;
  }
  // The form copies values into local state once, so it must start from fresh data, not cache.
  if (!isFetchedAfterMount || !entity) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    );
  }
  return <EntityForm entity={entity} onSuccess={onSuccess} onCancel={onCancel} />;
}

export function EntityFormDialog({ open, onOpenChange, entityId, onSuccess }: EntityFormDialogProps) {
  const queryClient = useQueryClient();
  const isEdit = entityId !== null;
  const close = () => onOpenChange(false);

  const handleSuccess = (id: string) => {
    void queryClient.invalidateQueries({ queryKey: entityQueryKey(id) });
    close();
    onSuccess(id);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? "עריכת ישות" : "ישות חדשה"}</DialogTitle>
          <DialogDescription>
            {isEdit ? "עדכון פרטי הישות והמיקום שלה." : "הזנת פרטי הישות, וציור נקודה או פוליגון על המפה."}
          </DialogDescription>
        </DialogHeader>
        {open &&
          (isEdit ? (
            <EditFormLoader key={entityId} entityId={entityId} onSuccess={handleSuccess} onCancel={close} />
          ) : (
            <EntityForm onSuccess={handleSuccess} onCancel={close} />
          ))}
      </DialogContent>
    </Dialog>
  );
}
