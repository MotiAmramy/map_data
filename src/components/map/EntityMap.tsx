"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { Map as MapLibreMap, NavigationControl, type VectorTileSource } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import {
  ENTITIES_SOURCE_ID,
  ENTITY_LAYERS,
  HIGHLIGHT_LAYERS,
  INTERACTIVE_LAYER_IDS,
  idFilter,
} from "@/components/map/entity-layers";
import { EntityDetails } from "@/components/entity/EntityDetails";
import { publicEnv } from "@/lib/public-env";
import { useSelectionStore } from "@/stores/selection-store";

const BASEMAP_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
const INITIAL_CENTER: [number, number] = [34.95, 31.7];
const INITIAL_ZOOM = 7;
const FOCUS_PADDING_PX = 80;
const FOCUS_MAX_ZOOM = 16;
const FOCUS_DURATION_MS = 800;

function entityTilesUrl(version: number): string {
  return `${publicEnv.NEXT_PUBLIC_MARTIN_URL}/entities/{z}/{x}/{y}?v=${version}`;
}

function featureId(map: MapLibreMap, point: { x: number; y: number }): string | null {
  const [feature] = map.queryRenderedFeatures([point.x, point.y], { layers: INTERACTIVE_LAYER_IDS });
  const id = feature?.properties.id;
  return typeof id === "string" ? id : null;
}

export function EntityMap() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibreMap | null>(null);

  const selectedEntityId = useSelectionStore((state) => state.selectedEntityId);
  const hoveredEntityId = useSelectionStore((state) => state.hoveredEntityId);
  const focusRequest = useSelectionStore((state) => state.focusRequest);
  const tilesVersion = useSelectionStore((state) => state.tilesVersion);

  // Create the map once; expose it only after our source and layers exist.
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
      instance.addSource(ENTITIES_SOURCE_ID, {
        type: "vector",
        tiles: [entityTilesUrl(useSelectionStore.getState().tilesVersion)],
      });
      for (const layer of ENTITY_LAYERS) instance.addLayer(layer);

      instance.on("click", (event) => {
        useSelectionStore.getState().selectEntity(featureId(instance, event.point));
      });
      instance.on("mousemove", (event) => {
        const id = featureId(instance, event.point);
        instance.getCanvas().style.cursor = id ? "pointer" : "";
        useSelectionStore.getState().hoverEntity(id);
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
      map.setFilter(layer.id, idFilter(layer.geometryFilter, selectedEntityId));
    }
  }, [map, selectedEntityId]);

  useEffect(() => {
    if (!map) return;
    for (const layer of HIGHLIGHT_LAYERS.hover) {
      map.setFilter(layer.id, idFilter(layer.geometryFilter, hoveredEntityId));
    }
  }, [map, hoveredEntityId]);

  useEffect(() => {
    if (!map || !focusRequest) return;
    const [minLon, minLat, maxLon, maxLat] = focusRequest.bbox;
    map.fitBounds(
      [
        [minLon, minLat],
        [maxLon, maxLat],
      ],
      { padding: FOCUS_PADDING_PX, maxZoom: FOCUS_MAX_ZOOM, duration: FOCUS_DURATION_MS },
    );
  }, [map, focusRequest]);

  useEffect(() => {
    if (!map) return;
    map.getSource<VectorTileSource>(ENTITIES_SOURCE_ID)?.setTiles([entityTilesUrl(tilesVersion)]);
  }, [map, tilesVersion]);

  return (
    <div className="relative h-full w-full">
      {/* MapLibre controls and gestures assume LTR layout. */}
      <div ref={containerRef} dir="ltr" className="h-full w-full" />
      <EntityDetails />
    </div>
  );
}
