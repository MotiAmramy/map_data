import type { ExpressionSpecification, LayerSpecification } from "maplibre-gl";
import type { EntityCategory } from "@/types/entity";

/**
 * Martin function sources (see martin/config.yaml and drizzle/0006_entity_grid_maintenance.sql).
 * Points: clustered below zoom 14, individual from 14. Polygons: shapes from zoom 14.
 */
export const TILE_SOURCES = {
  points: { id: "entity-points", martinSource: "entity_points", minzoom: 0, maxzoom: 14 },
  polygons: { id: "entity-polygons", martinSource: "entity_polygons", minzoom: 14, maxzoom: 14 },
} as const;

const CATEGORY_COLORS: Record<EntityCategory, string> = {
  building: "#4f6bed",
  park: "#2f9e44",
  school: "#e8590c",
  hospital: "#e03131",
  business: "#9c36b5",
  infrastructure: "#5c677d",
};
const FALLBACK_COLOR = "#868e96";
const CLUSTER_COLOR = "#1971c2";
const HOVER_COLOR = "#fab005";
const SELECTED_COLOR = "#1c7ed6";

const categoryColor: ExpressionSpecification = [
  "match",
  ["get", "category"],
  "building",
  CATEGORY_COLORS.building,
  "park",
  CATEGORY_COLORS.park,
  "school",
  CATEGORY_COLORS.school,
  "hospital",
  CATEGORY_COLORS.hospital,
  "business",
  CATEGORY_COLORS.business,
  "infrastructure",
  CATEGORY_COLORS.infrastructure,
  FALLBACK_COLOR,
];

const isCluster: ExpressionSpecification = [">", ["get", "point_count"], 1];
const isSingle: ExpressionSpecification = ["==", ["get", "point_count"], 1];
const always: ExpressionSpecification = ["boolean", true];

/** Filter matching one entity id; an empty id matches nothing. */
export function idFilter(baseFilter: ExpressionSpecification, id: string | null): ExpressionSpecification {
  return ["all", baseFilter, ["==", ["get", "id"], id ?? ""]];
}

export const LAYER_IDS = {
  polygonFill: "entities-polygon-fill",
  polygonOutline: "entities-polygon-outline",
  clusters: "entities-clusters",
  clusterCount: "entities-cluster-count",
  points: "entities-points",
  hoverPolygon: "entities-hover-polygon",
  hoverPoint: "entities-hover-point",
  selectedPolygon: "entities-selected-polygon",
  selectedPoint: "entities-selected-point",
} as const;

export const CLUSTER_LAYER_ID = LAYER_IDS.clusters;

/** Layers that respond to clicks and hover, topmost first. */
export const INTERACTIVE_LAYER_IDS = [LAYER_IDS.clusters, LAYER_IDS.points, LAYER_IDS.polygonFill];

/** Highlight layers and the base filter each one combines with the entity id. */
export const HIGHLIGHT_LAYERS = {
  hover: [
    { id: LAYER_IDS.hoverPolygon, baseFilter: always },
    { id: LAYER_IDS.hoverPoint, baseFilter: isSingle },
  ],
  selected: [
    { id: LAYER_IDS.selectedPolygon, baseFilter: always },
    { id: LAYER_IDS.selectedPoint, baseFilter: isSingle },
  ],
} as const;

const pointSource = {
  source: TILE_SOURCES.points.id,
  "source-layer": TILE_SOURCES.points.martinSource,
} as const;
const polygonSource = {
  source: TILE_SOURCES.polygons.id,
  "source-layer": TILE_SOURCES.polygons.martinSource,
} as const;

export const ENTITY_LAYERS: LayerSpecification[] = [
  {
    id: LAYER_IDS.polygonFill,
    type: "fill",
    ...polygonSource,
    paint: { "fill-color": categoryColor, "fill-opacity": 0.35 },
  },
  {
    id: LAYER_IDS.polygonOutline,
    type: "line",
    ...polygonSource,
    paint: { "line-color": categoryColor, "line-width": 1.5 },
  },
  {
    id: LAYER_IDS.clusters,
    type: "circle",
    ...pointSource,
    filter: isCluster,
    paint: {
      "circle-color": CLUSTER_COLOR,
      "circle-opacity": 0.85,
      "circle-radius": ["step", ["get", "point_count"], 14, 10, 18, 50, 24, 200, 30],
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 2,
    },
  },
  {
    id: LAYER_IDS.clusterCount,
    type: "symbol",
    ...pointSource,
    filter: isCluster,
    layout: {
      "text-field": ["to-string", ["get", "point_count"]],
      "text-font": ["Noto Sans Bold"],
      "text-size": 12,
      "text-allow-overlap": true,
    },
    paint: { "text-color": "#ffffff" },
  },
  {
    id: LAYER_IDS.points,
    type: "circle",
    ...pointSource,
    filter: isSingle,
    paint: {
      "circle-color": categoryColor,
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 6, 4, 14, 7],
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 1,
    },
  },
  {
    id: LAYER_IDS.hoverPolygon,
    type: "line",
    ...polygonSource,
    filter: idFilter(always, null),
    paint: { "line-color": HOVER_COLOR, "line-width": 3 },
  },
  {
    id: LAYER_IDS.hoverPoint,
    type: "circle",
    ...pointSource,
    filter: idFilter(isSingle, null),
    paint: {
      "circle-color": "rgba(0,0,0,0)",
      "circle-radius": 10,
      "circle-stroke-color": HOVER_COLOR,
      "circle-stroke-width": 3,
    },
  },
  {
    id: LAYER_IDS.selectedPolygon,
    type: "line",
    ...polygonSource,
    filter: idFilter(always, null),
    paint: { "line-color": SELECTED_COLOR, "line-width": 4 },
  },
  {
    id: LAYER_IDS.selectedPoint,
    type: "circle",
    ...pointSource,
    filter: idFilter(isSingle, null),
    paint: {
      "circle-color": SELECTED_COLOR,
      "circle-radius": 9,
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 3,
    },
  },
];
