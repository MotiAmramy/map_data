import { create } from "zustand";
import type { BoundingBox } from "@/types/entity";

/** A new object per request, so focusing the same bbox twice still triggers the map. */
type FocusRequest = { bbox: BoundingBox };

type SelectionState = {
  selectedEntityId: string | null;
  hoveredEntityId: string | null;
  focusRequest: FocusRequest | null;
  /** Bumped after every mutation so the map reloads its vector tiles. */
  tilesVersion: number;
  selectEntity: (id: string | null) => void;
  /** Table row click: select and fly to it, or deselect if it was already selected. */
  toggleEntityWithFocus: (id: string, bbox: BoundingBox) => void;
  hoverEntity: (id: string | null) => void;
  bumpTilesVersion: () => void;
};

export const useSelectionStore = create<SelectionState>()((set) => ({
  selectedEntityId: null,
  hoveredEntityId: null,
  focusRequest: null,
  tilesVersion: 0,
  selectEntity: (id) => set({ selectedEntityId: id }),
  toggleEntityWithFocus: (id, bbox) =>
    set((state) =>
      state.selectedEntityId === id
        ? { selectedEntityId: null }
        : { selectedEntityId: id, focusRequest: { bbox } },
    ),
  hoverEntity: (id) => set((state) => (state.hoveredEntityId === id ? state : { hoveredEntityId: id })),
  bumpTilesVersion: () => set((state) => ({ tilesVersion: state.tilesVersion + 1 })),
}));
