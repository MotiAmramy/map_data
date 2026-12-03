"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import {
  Map as MapLibreMap,
  NavigationControl,
  type MapGeoJSONFeature,
  type VectorTileSource,
} from "maplibre-gl";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CLUSTER_LAYER_ID,
  ENTITY_LAYERS,
  HIGHLIGHT_LAYERS,
  INTERACTIVE_LAYER_IDS,
  TILE_SOURCES,
  idFilter,
} from "@/components/map/entity-layers";
import { buildTilesUrl, type TileFilters } from "@/components/map/tile-url";
import { EntityDetails } from "@/components/entity/EntityDetails";
import { publicEnv } from "@/lib/public-env";
import { parseEntitySearchParams } from "@/lib/validation/search-params";
import { useSelectionStore } from "@/stores/selection-store";
import type { BoundingBox } from "@/types/entity";

const BASEMAP_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
const INITIAL_CENTER: [number, number] = [34.95, 31.7];
const INITIAL_ZOOM = 7;
const FIT_PADDING_PX = 80;
const FOCUS_MAX_ZOOM = 16;
const FIT_DURATION_MS = 800;

function tilesUrl(source: keyof typeof TILE_SOURCES, filters: TileFilters, version: number): string {
  return buildTilesUrl(publicEnv.NEXT_PUBLIC_MARTIN_URL, TILE_SOURCES[source].martinSource, filters, version);
}

function topFeature(map: MapLibreMap, point: { x: number; y: number }): MapGeoJSONFeature | undefined {
  return map.queryRenderedFeatures([point.x, point.y], { layers: INTERACTIVE_LAYER_IDS })[0];
}

function entityIdOf(feature: MapGeoJSONFeature | undefined): string | null {
  const id = feature?.properties.id;
  return typeof id === "string" ? id : null;
}

function clusterBounds(feature: MapGeoJSONFeature): BoundingBox | null {
  const { min_lon, min_lat, max_lon, max_lat } = feature.properties;
  const values = [min_lon, min_lat, max_lon, max_lat];
  return values.every((value) => typeof value === "number") ? (values as BoundingBox) : null;
}

function fitToBounds(map: MapLibreMap, [minLon, minLat, maxLon, maxLat]: BoundingBox, maxZoom?: number) {
  map.fitBounds(
    [
      [minLon, minLat],
      [maxLon, maxLat],
    ],
    { padding: FIT_PADDING_PX, maxZoom, duration: FIT_DURATION_MS },
  );
}

export function EntityMap() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibreMap | null>(null);

  const selectedEntityId = useSelectionStore((state) => state.selectedEntityId);
  const hoveredEntityId = useSelectionStore((state) => state.hoveredEntityId);
  const focusRequest = useSelectionStore((state) => state.focusRequest);
  const tilesVersion = useSelectionStore((state) => state.tilesVersion);

  // The map mirrors the table's category/status filters (free-text search stays table-only).
  const searchParams = useSearchParams();
  const { category, status } = parseEntitySearchParams(Object.fromEntries(searchParams));
  const filters = useMemo<TileFilters>(() => ({ category, status }), [category, status]);
  const initialTilesRef = useRef({ filters, tilesVersion });

  // Create the map once; expose it only after our sources and layers exist.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const instance = new MapLibreMap({
      container,
      style: BASEMAP_STYLE_URL,
      center: INITIAL_CENTER,
      zoom: INITIAL_ZOOM,
    });
    instance.addControl(new NavigationControl({ showCompass: false }), "top-left");

    instance.on("load", () => {
      const initial = initialTilesRef.current;
      for (const source of ["points", "polygons"] as const) {
        const { id, minzoom, maxzoom } = TILE_SOURCES[source];
        instance.addSource(id, {
          type: "vector",
          tiles: [tilesUrl(source, initial.filters, initial.tilesVersion)],
          minzoom,
          maxzoom,
        });
      }
      for (const layer of ENTITY_LAYERS) instance.addLayer(layer);

      instance.on("click", (event) => {
        const feature = topFeature(instance, event.point);
        if (feature?.layer.id === CLUSTER_LAYER_ID) {
          const bounds = clusterBounds(feature);
          if (bounds) fitToBounds(instance, bounds);
          return;
        }
        useSelectionStore.getState().selectEntity(entityIdOf(feature));
      });
      instance.on("mousemove", (event) => {
        const feature = topFeature(instance, event.point);
        instance.getCanvas().style.cursor = feature ? "pointer" : "";
        useSelectionStore.getState().hoverEntity(entityIdOf(feature));
      });
      instance.on("mouseout", () => useSelectionStore.getState().hoverEntity(null));

      setMap(instance);
    });

    return () => {
      setMap(null);
      instance.remove();
    };
  }, []);

  useEffect(() => {
    if (!map) return;
    for (const layer of HIGHLIGHT_LAYERS.selected) {
      map.setFilter(layer.id, idFilter(layer.baseFilter, selectedEntityId));
    }
  }, [map, selectedEntityId]);

  useEffect(() => {
    if (!map) return;
    for (const layer of HIGHLIGHT_LAYERS.hover) {
      map.setFilter(layer.id, idFilter(layer.baseFilter, hoveredEntityId));
    }
  }, [map, hoveredEntityId]);

  useEffect(() => {
    if (!map || !focusRequest) return;
    fitToBounds(map, focusRequest.bbox, FOCUS_MAX_ZOOM);
  }, [map, focusRequest]);

  useEffect(() => {
    if (!map) return;
    for (const source of ["points", "polygons"] as const) {
      map.getSource<VectorTileSource>(TILE_SOURCES[source].id)?.setTiles([tilesUrl(source, filters, tilesVersion)]);
    }
  }, [map, filters, tilesVersion]);

  return (
    <div className="relative h-full w-full">
      {/* MapLibre controls and gestures assume LTR layout. */}
      <div ref={containerRef} dir="ltr" className="h-full w-full" />
      <EntityDetails />
    </div>
  );
}
