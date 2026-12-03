import { create } from "zustand";

type FormDialog = { mode: "create" } | { mode: "edit"; entityId: string };
type DeleteTarget = { id: string; name: string };

type EntityDialogsState = {
  formDialog: FormDialog | null;
  deleteTarget: DeleteTarget | null;
  openCreate: () => void;
  openEdit: (entityId: string) => void;
  openDelete: (target: DeleteTarget) => void;
  closeForm: () => void;
  closeDelete: () => void;
};

/** Lets the table, the map's side panel and the header all open the same dialogs. */
export const useEntityDialogsStore = create<EntityDialogsState>()((set) => ({
  formDialog: null,
  deleteTarget: null,
  openCreate: () => set({ formDialog: { mode: "create" } }),
  openEdit: (entityId) => set({ formDialog: { mode: "edit", entityId } }),
  openDelete: (target) => set({ deleteTarget: target }),
  closeForm: () => set({ formDialog: null }),
  closeDelete: () => set({ deleteTarget: null }),
}));
