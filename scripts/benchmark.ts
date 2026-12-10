/**
 * End-to-end latency benchmark over HTTP.
 *   - Martin vector tiles: single tiles per zoom, and a full viewport load (all tiles in parallel).
 *   - Next.js entities page (list queries) — only when the app is reachable at APP_URL.
 * Usage: pnpm bench [--runs=5]   (APP_URL defaults to http://localhost:3000)
 */

type Tile = { z: number; x: number; y: number };
type Sample = { durationMs: number; bytes: number };

const DEFAULT_RUNS = 5;
const DEFAULT_APP_URL = "http://localhost:3000";
// Tel Aviv — the densest area of the dev seed.
const DENSE_POINT = { lon: 34.78, lat: 32.08 };
// A desktop-sized map; MapLibre requests 512px vector tiles.
const SCREEN = { width: 1600, height: 900 };
const TILE_SIZE_PX = 512;
// Sources stop at zoom 14 (martin/config.yaml); MapLibre overzooms beyond it.
const SINGLE_TILE_ZOOMS = [0, 5, 7, 9, 11, 12, 13, 14];
// Zoom 7 over the default center is the initial map view (map-config.ts).
const VIEWPORTS = [
  { label: "initial view", lon: 34.95, lat: 31.7, z: 7 },
  { label: "Tel Aviv", ...DENSE_POINT, z: 10 },
  { label: "Tel Aviv", ...DENSE_POINT, z: 13 },
  { label: "Tel Aviv", ...DENSE_POINT, z: 14 },
];

const LIST_SCENARIOS: { label: string; query: string }[] = [
  { label: "default (page 1)", query: "" },
  { label: "deep page (2000)", query: "?page=2000" },
  { label: "sort by name", query: "?sortBy=name&sortDir=asc" },
  { label: "category + status", query: "?category=school&status=active" },
  { label: "search (common term)", query: `?search=${encodeURIComponent("רוטשילד")}` },
  { label: "search (rare term)", query: "?search=12345" },
];

function tileFor(lon: number, lat: number, z: number): Tile {
  const scale = 2 ** z;
  const latRad = (lat * Math.PI) / 180;
  return {
    z,
    x: Math.floor(((lon + 180) / 360) * scale),
    y: Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * scale),
  };
}

/** Tiles a SCREEN-sized map centered on lon/lat requests at zoom z. */
function viewportTiles(lon: number, lat: number, z: number): Tile[] {
  const worldPx = TILE_SIZE_PX * 2 ** z;
  const latRad = (lat * Math.PI) / 180;
  const centerX = ((lon + 180) / 360) * worldPx;
  const centerY = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * worldPx;
  const toTile = (px: number) => Math.floor(px / TILE_SIZE_PX);

  const tiles: Tile[] = [];
  for (let x = toTile(centerX - SCREEN.width / 2); x <= toTile(centerX + SCREEN.width / 2); x++) {
    for (let y = toTile(centerY - SCREEN.height / 2); y <= toTile(centerY + SCREEN.height / 2); y++) {
      tiles.push({ z, x, y });
    }
  }
  return tiles;
}

async function timedFetch(url: string): Promise<Sample> {
  const start = performance.now();
  const response = await fetch(url);
  if (!response.ok) throw new Error(`GET ${url} → ${response.status}`);
  const body = await response.arrayBuffer();
  return { durationMs: performance.now() - start, bytes: body.byteLength };
}

function percentile(sortedValues: number[], fraction: number): number {
  const index = Math.min(sortedValues.length - 1, Math.ceil(fraction * sortedValues.length) - 1);
  return sortedValues[Math.max(0, index)] ?? Number.NaN;
}

/** One untimed warm-up, then `runs` timed runs. */
async function measure(runs: number, run: () => Promise<Sample>) {
  await run();
  const samples: Sample[] = [];
  for (let index = 0; index < runs; index++) samples.push(await run());
  const durations = samples.map((sample) => sample.durationMs).sort((a, b) => a - b);
  return {
    "median ms": Math.round(percentile(durations, 0.5)),
    "max ms": Math.round(durations.at(-1) ?? Number.NaN),
    KB: Math.round((samples[0]?.bytes ?? 0) / 1024),
  };
}

function tileUrl(martinUrl: string, source: string, { z, x, y }: Tile): string {
  return `${martinUrl}/${source}/${z}/${x}/${y}`;
}

async function benchmarkTiles(martinUrl: string, runs: number) {
  const singleTiles: Record<string, object> = {};
  for (const z of SINGLE_TILE_ZOOMS) {
    const tile = tileFor(DENSE_POINT.lon, DENSE_POINT.lat, z);
    singleTiles[`z${z} points`] = await measure(runs, () => timedFetch(tileUrl(martinUrl, "entity_points", tile)));
    if (z >= 14) {
      singleTiles[`z${z} polygons`] = await measure(runs, () =>
        timedFetch(tileUrl(martinUrl, "entity_polygons", tile)),
      );
    }
  }
  console.log("\nSingle tiles (densest area)");
  console.table(singleTiles);

  const viewports: Record<string, object> = {};
  for (const viewport of VIEWPORTS) {
    const tiles = viewportTiles(viewport.lon, viewport.lat, viewport.z);
    const sources = viewport.z >= 14 ? ["entity_points", "entity_polygons"] : ["entity_points"];
    const urls = sources.flatMap((source) => tiles.map((tile) => tileUrl(martinUrl, source, tile)));
    viewports[`${viewport.label} z${viewport.z} (${urls.length} tiles)`] = await measure(runs, async () => {
      const start = performance.now();
      const samples = await Promise.all(urls.map(timedFetch));
      return {
        durationMs: performance.now() - start,
        bytes: samples.reduce((sum, sample) => sum + sample.bytes, 0),
      };
    });
  }
  console.log(`\nFull viewport (${SCREEN.width}x${SCREEN.height}px), all tiles in parallel`);
  console.table(viewports);
}

async function isReachable(url: string): Promise<boolean> {
  try {
    await fetch(url, { method: "HEAD" });
    return true;
  } catch {
    return false;
  }
}

async function benchmarkListPage(appUrl: string, runs: number) {
  if (!(await isReachable(appUrl))) {
    console.log(`\nSkipping entities page: no app at ${appUrl} (run \`pnpm build && pnpm start\`).`);
    return;
  }
  const results: Record<string, object> = {};
  for (const scenario of LIST_SCENARIOS) {
    results[scenario.label] = await measure(runs, () => timedFetch(`${appUrl}/entities${scenario.query}`));
  }
  console.log("\nEntities page — full HTML response (server render incl. list + count queries)");
  console.table(results);
}

function parseRuns(args: string[]): number {
  const runsArg = args.find((arg) => arg.startsWith("--runs="));
  if (!runsArg) return DEFAULT_RUNS;
  const runs = Number(runsArg.split("=")[1]);
  if (!Number.isInteger(runs) || runs <= 0) throw new Error(`Invalid --runs value: ${runsArg}`);
  return runs;
}

async function main() {
  const martinUrl = process.env.NEXT_PUBLIC_MARTIN_URL;
  if (!martinUrl) throw new Error("NEXT_PUBLIC_MARTIN_URL is not set");
  const appUrl = process.env.APP_URL ?? DEFAULT_APP_URL;
  const runs = parseRuns(process.argv.slice(2));

  console.log(`Runs per measurement: ${runs} (after one warm-up)`);
  await benchmarkTiles(martinUrl, runs);
  await benchmarkListPage(appUrl, runs);
}

main().catch((error: unknown) => {
  console.error("Benchmark failed:", error);
  process.exit(1);
});
