import postgres from "postgres";

/** Every entity an E2E test creates is named with this prefix, and only those are ever deleted. */
export const E2E_NAME_PREFIX = "E2E ";

export function uniqueEntityName(label: string): string {
  return `${E2E_NAME_PREFIX}${label} ${Date.now().toString(36)}`;
}

function connect() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is not set");
  return postgres(databaseUrl, { max: 1, onnotice: () => {} });
}

/** Inserts a point entity directly, for tests that are not about the create form. */
export async function insertPointEntity(name: string, lon: number, lat: number): Promise<string> {
  if (!name.startsWith(E2E_NAME_PREFIX)) throw new Error(`E2E entity names must start with "${E2E_NAME_PREFIX}"`);
  const sql = connect();
  try {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO entities (name, category, status, geometry)
      VALUES (${name}, 'school', 'active', ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326))
      RETURNING id
    `;
    if (!row) throw new Error("Insert returned no row");
    return row.id;
  } finally {
    await sql.end();
  }
}

export async function deleteE2EEntities(): Promise<number> {
  const sql = connect();
  try {
    const result = await sql`DELETE FROM entities WHERE name LIKE ${`${E2E_NAME_PREFIX}%`}`;
    return result.count;
  } finally {
    await sql.end();
  }
}
