"use client";

import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEntityDialogsStore } from "@/stores/entity-dialogs-store";

export function CreateEntityButton() {
  const openCreate = useEntityDialogsStore((state) => state.openCreate);

  return (
    <Button onClick={openCreate}>
      <PlusIcon data-icon="inline-start" />
      ישות חדשה
    </Button>
  );
}
