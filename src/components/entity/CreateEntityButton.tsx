"use client";

import { PlusIcon } from "lucide-react";
import { useState } from "react";
import { EntityFormDialog } from "@/components/entity/EntityFormDialog";
import { Button } from "@/components/ui/button";
import { useSelectionStore } from "@/stores/selection-store";

export function CreateEntityButton() {
  const [isOpen, setIsOpen] = useState(false);
  const selectEntity = useSelectionStore((state) => state.selectEntity);

  return (
    <>
      <Button onClick={() => setIsOpen(true)}>
        <PlusIcon data-icon="inline-start" />
        ישות חדשה
      </Button>
      <EntityFormDialog open={isOpen} onOpenChange={setIsOpen} entityId={null} onSuccess={selectEntity} />
    </>
  );
}
