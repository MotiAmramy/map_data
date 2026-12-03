"use client";

import { DeleteEntityDialog } from "@/components/entity/DeleteEntityDialog";
import { EntityFormDialog } from "@/components/entity/EntityFormDialog";
import { useEntityDialogsStore } from "@/stores/entity-dialogs-store";
import { useSelectionStore } from "@/stores/selection-store";

/** Single mount point for the create/edit and delete dialogs. */
export function EntityDialogs() {
  const formDialog = useEntityDialogsStore((state) => state.formDialog);
  const deleteTarget = useEntityDialogsStore((state) => state.deleteTarget);
  const closeForm = useEntityDialogsStore((state) => state.closeForm);
  const closeDelete = useEntityDialogsStore((state) => state.closeDelete);
  const selectEntity = useSelectionStore((state) => state.selectEntity);
  const bumpTilesVersion = useSelectionStore((state) => state.bumpTilesVersion);

  const handleSaved = (id: string) => {
    bumpTilesVersion();
    selectEntity(id);
  };

  const handleDeleted = (id: string) => {
    bumpTilesVersion();
    if (useSelectionStore.getState().selectedEntityId === id) selectEntity(null);
  };

  return (
    <>
      <EntityFormDialog
        open={formDialog !== null}
        onOpenChange={(open) => !open && closeForm()}
        entityId={formDialog?.mode === "edit" ? formDialog.entityId : null}
        onSuccess={handleSaved}
      />
      <DeleteEntityDialog entity={deleteTarget} onClose={closeDelete} onDeleted={handleDeleted} />
    </>
  );
}
