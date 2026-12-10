import { deleteE2EEntities } from "./database";

/** Removes entities left behind by failed tests. */
export default async function globalTeardown() {
  const removed = await deleteE2EEntities();
  if (removed > 0) console.log(`Removed ${removed} leftover E2E entities`);
}
