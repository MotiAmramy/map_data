import { setWorkerUrl } from "maplibre-gl";

// MapLibre looks for its worker next to its own module, but the bundler inlines maplibre-gl into a
// chunk without emitting the worker file, so the default URL 404s and no tiles render.
// `new URL(..., import.meta.url)` makes the bundler emit the worker as a static asset.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);
