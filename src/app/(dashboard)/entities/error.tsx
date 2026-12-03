"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function EntitiesError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error("Entities page failed to render", error);
  }, [error]);

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col items-center justify-center gap-4 p-6">
      <h2 className="text-lg font-semibold">טעינת הישויות נכשלה</h2>
      <p className="text-muted-foreground">אירעה שגיאה בשרת. אפשר לנסות שוב.</p>
      <Button onClick={() => retry()}>נסה שוב</Button>
    </main>
  );
}
