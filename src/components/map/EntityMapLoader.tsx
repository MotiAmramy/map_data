"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

// MapLibre needs `window` and WebGL, so the map renders only in the browser.
const EntityMap = dynamic(
  () => import("@/components/map/EntityMap").then((module) => module.EntityMap),
  { ssr: false, loading: () => <Skeleton className="h-full w-full rounded-none" /> },
);

export function EntityMapLoader() {
  return (
    <section aria-label="מפת ישויות" className="h-[50vh] min-h-80 overflow-hidden rounded-lg border">
      <EntityMap />
    </section>
  );
}
