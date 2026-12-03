import { Suspense } from "react";
import { CreateEntityButton } from "@/components/entity/CreateEntityButton";
import { EntityDialogs } from "@/components/entity/EntityDialogs";
import { EntityMapLoader } from "@/components/map/EntityMapLoader";
import { EntitiesSection } from "@/components/table/EntitiesSection";
import { EntitiesTableSkeleton } from "@/components/table/EntitiesTableSkeleton";
import { parseEntitySearchParams } from "@/lib/validation/search-params";
import { listEntities } from "@/server/entities/entity-service";

type EntitiesPageProps = PageProps<"/entities">;

// Reads searchParams and the DB, so it streams inside Suspense while the shell is prerendered.
async function EntitiesResults({ searchParams }: Pick<EntitiesPageProps, "searchParams">) {
  const query = parseEntitySearchParams(await searchParams);
  const result = await listEntities(query);
  return <EntitiesSection query={query} result={result} />;
}

export default function EntitiesPage({ searchParams }: EntitiesPageProps) {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 p-6">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">ישויות</h1>
        <CreateEntityButton />
      </header>
      <EntityMapLoader />
      <Suspense fallback={<EntitiesTableSkeleton />}>
        <EntitiesResults searchParams={searchParams} />
      </Suspense>
      <EntityDialogs />
    </main>
  );
}
