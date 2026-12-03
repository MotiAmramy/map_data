import { create } from "zustand";

type SelectionState = {
  selectedEntityId: string | null;
  hoveredEntityId: string | null;
  selectEntity: (id: string | null) => void;
  toggleEntity: (id: string) => void;
  hoverEntity: (id: string | null) => void;
};

export const useSelectionStore = create<SelectionState>()((set) => ({
  selectedEntityId: null,
  hoveredEntityId: null,
  selectEntity: (id) => set({ selectedEntityId: id }),
  toggleEntity: (id) =>
    set((state) => ({ selectedEntityId: state.selectedEntityId === id ? null : id })),
  hoverEntity: (id) => set({ hoveredEntityId: id }),
}));
