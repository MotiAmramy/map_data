"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState, useTransition } from "react";
import { deleteEntity } from "@/app/(dashboard)/entities/actions";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { entityQueryKey } from "@/hooks/use-entity";

type DeleteEntityDialogProps = {
  /** The entity to delete; null keeps the dialog closed. */
  entity: { id: string; name: string } | null;
  onClose: () => void;
  onDeleted: (id: string) => void;
};

export function DeleteEntityDialog({ entity, onClose, onDeleted }: DeleteEntityDialogProps) {
  const queryClient = useQueryClient();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleOpenChange = (open: boolean) => {
    if (open || isPending) return;
    setErrorMessage(null);
    onClose();
  };

  const confirmDelete = () => {
    if (!entity) return;
    startTransition(async () => {
      const result = await deleteEntity(entity.id);
      if (!result.isSuccess) {
        setErrorMessage(result.message);
        return;
      }
      queryClient.removeQueries({ queryKey: entityQueryKey(entity.id) });
      setErrorMessage(null);
      onDeleted(entity.id);
      onClose();
    });
  };

  return (
    <AlertDialog open={entity !== null} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>מחיקת ישות</AlertDialogTitle>
          <AlertDialogDescription>
            למחוק את &quot;{entity?.name}&quot;? לא ניתן לבטל פעולה זו.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {errorMessage && (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>ביטול</AlertDialogCancel>
          {/* Plain Button, not AlertDialogAction: Action auto-closes before the delete finishes. */}
          <Button variant="destructive" onClick={confirmDelete} disabled={isPending}>
            {isPending ? "מוחק…" : "מחיקה"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
