import type { ExpressionSpecification, LayerSpecification } from "maplibre-gl";
import type { EntityCategory } from "@/types/entity";

export const ENTITIES_SOURCE_ID = "entities";
/** Martin names the MVT layer after the table. */
const ENTITIES_SOURCE_LAYER = "entities";

const CATEGORY_COLORS: Record<EntityCategory, string> = {
  building: "#4f6bed",
  park: "#2f9e44",
  school: "#e8590c",
  hospital: "#e03131",
  business: "#9c36b5",
  infrastructure: "#5c677d",
};
const FALLBACK_COLOR = "#868e96";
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

const isPoint: ExpressionSpecification = ["==", ["geometry-type"], "Point"];
const isPolygon: ExpressionSpecification = ["==", ["geometry-type"], "Polygon"];

/** Filter matching one entity id; an empty id matches nothing. */
export function idFilter(geometryFilter: ExpressionSpecification, id: string | null): ExpressionSpecification {
  return ["all", geometryFilter, ["==", ["get", "id"], id ?? ""]];
}

export const LAYER_IDS = {
  polygonFill: "entities-polygon-fill",
  polygonOutline: "entities-polygon-outline",
  points: "entities-points",
  hoverPolygon: "entities-hover-polygon",
  hoverPoint: "entities-hover-point",
  selectedPolygon: "entities-selected-polygon",
  selectedPoint: "entities-selected-point",
} as const;

/** Layers that respond to clicks and hover. */
export const INTERACTIVE_LAYER_IDS = [LAYER_IDS.points, LAYER_IDS.polygonFill];

/** Highlight layers and the geometry filter each one combines with the entity id. */
export const HIGHLIGHT_LAYERS = {
  hover: [
    { id: LAYER_IDS.hoverPolygon, geometryFilter: isPolygon },
    { id: LAYER_IDS.hoverPoint, geometryFilter: isPoint },
  ],
  selected: [
    { id: LAYER_IDS.selectedPolygon, geometryFilter: isPolygon },
    { id: LAYER_IDS.selectedPoint, geometryFilter: isPoint },
  ],
} as const;

const sourceFields = { source: ENTITIES_SOURCE_ID, "source-layer": ENTITIES_SOURCE_LAYER } as const;

export const ENTITY_LAYERS: LayerSpecification[] = [
  {
    id: LAYER_IDS.polygonFill,
    type: "fill",
    ...sourceFields,
    filter: isPolygon,
    paint: { "fill-color": categoryColor, "fill-opacity": 0.35 },
  },
  {
    id: LAYER_IDS.polygonOutline,
    type: "line",
    ...sourceFields,
    filter: isPolygon,
    paint: { "line-color": categoryColor, "line-width": 1.5 },
  },
  {
    id: LAYER_IDS.points,
    type: "circle",
    ...sourceFields,
    filter: isPoint,
    paint: {
      "circle-color": categoryColor,
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 6, 3, 14, 7],
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 1,
    },
  },
  {
    id: LAYER_IDS.hoverPolygon,
    type: "line",
    ...sourceFields,
    filter: idFilter(isPolygon, null),
    paint: { "line-color": HOVER_COLOR, "line-width": 3 },
  },
  {
    id: LAYER_IDS.hoverPoint,
    type: "circle",
    ...sourceFields,
    filter: idFilter(isPoint, null),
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
    ...sourceFields,
    filter: idFilter(isPolygon, null),
    paint: { "line-color": SELECTED_COLOR, "line-width": 4 },
  },
  {
    id: LAYER_IDS.selectedPoint,
    type: "circle",
    ...sourceFields,
    filter: idFilter(isPoint, null),
    paint: {
      "circle-color": SELECTED_COLOR,
      "circle-radius": 9,
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 3,
    },
  },
];
