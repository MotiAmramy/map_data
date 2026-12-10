"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import "@/components/map/maplibre-worker";
import { MapPinIcon, MousePointer2Icon, PentagonIcon, Trash2Icon } from "lucide-react";
import { Map as MapLibreMap, NavigationControl } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import {
  TerraDraw,
  TerraDrawPointMode,
  TerraDrawPolygonMode,
  TerraDrawSelectMode,
  ValidateNotSelfIntersecting,
  type GeoJSONStoreFeatures,
} from "terra-draw";
import { TerraDrawMapLibreGLAdapter } from "terra-draw-maplibre-gl-adapter";
import { BASEMAP_STYLE_URL, INITIAL_CENTER, INITIAL_ZOOM } from "@/components/map/map-config";
import { Button } from "@/components/ui/button";
import { geometryBounds, toEntityGeometry } from "@/lib/geo/geometry";
import { cn } from "@/lib/utils";
import type { EntityGeometry } from "@/types/entity";

type EditorMode = "point" | "polygon" | "select";

const FIT_PADDING_PX = 40;
const POINT_FOCUS_ZOOM = 15;
const POLYGON_FOCUS_MAX_ZOOM = 17;

const MODE_HINTS: Record<EditorMode, string> = {
  point: "לחיצה על המפה מציבה את הנקודה.",
  polygon: "לחיצה מוסיפה קודקוד; לחיצה על הקודקוד הראשון סוגרת את הפוליגון.",
  select: "גרירה מזיזה את הצורה או קודקוד; לחיצה על נקודת אמצע מוסיפה קודקוד.",
};

type GeometryEditorProps = {
  value: EntityGeometry | null;
  onChange: (geometry: EntityGeometry | null) => void;
  isInvalid?: boolean;
};

function toStoreFeature(geometry: EntityGeometry): GeoJSONStoreFeatures {
  return {
    type: "Feature",
    geometry,
    properties: { mode: geometry.type === "Point" ? "point" : "polygon" },
  };
}

/** Draw or edit a single point or polygon on a small map. */
export function GeometryEditor({ value, onChange, isInvalid = false }: GeometryEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const drawRef = useRef<TerraDraw | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [mode, setMode] = useState<EditorMode>(value ? "select" : "point");
  /** JSON of the geometry this editor last produced or loaded — distinguishes our own echoes from outside edits. */
  const syncedGeometryRef = useRef<string | null>(null);
  /** True while we replace the drawing ourselves, so Terra Draw's delete events are not echoed back. */
  const isApplyingValueRef = useRef(false);
  const onChangeRef = useRef(onChange);
  const initialValueRef = useRef(value);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialValue = initialValueRef.current;
    const map = new MapLibreMap({
      container,
      style: BASEMAP_STYLE_URL,
      center: initialValue?.type === "Point" ? initialValue.coordinates : INITIAL_CENTER,
      zoom: initialValue?.type === "Point" ? POINT_FOCUS_ZOOM : INITIAL_ZOOM,
    });
    map.addControl(new NavigationControl({ showCompass: false }), "top-left");

    const draw = new TerraDraw({
      adapter: new TerraDrawMapLibreGLAdapter({ map }),
      modes: [
        new TerraDrawPointMode(),
        new TerraDrawPolygonMode({
          validation: (feature, { updateType }) =>
            updateType === "finish" || updateType === "commit"
              ? ValidateNotSelfIntersecting(feature)
              : { valid: true },
        }),
        new TerraDrawSelectMode({
          flags: {
            point: { feature: { draggable: true } },
            polygon: {
              feature: {
                draggable: true,
                coordinates: { midpoints: true, draggable: true, deletable: true },
              },
            },
          },
        }),
      ],
    });

    const emitFromSnapshot = () => {
      const feature = draw.getSnapshot().find((candidate) => !candidate.properties.currentlyDrawing);
      const geometry = feature ? toEntityGeometry(feature.geometry) : null;
      syncedGeometryRef.current = geometry ? JSON.stringify(geometry) : null;
      onChangeRef.current(geometry);
    };

    map.on("load", () => {
      // The dialog may still be animating in when the map initializes.
      map.resize();
      draw.start();

      if (initialValue) {
        draw.addFeatures([toStoreFeature(initialValue)]);
        syncedGeometryRef.current = JSON.stringify(initialValue);
        if (initialValue.type === "Polygon") {
          const [minLon, minLat, maxLon, maxLat] = geometryBounds(initialValue);
          map.fitBounds(
            [
              [minLon, minLat],
              [maxLon, maxLat],
            ],
            { padding: FIT_PADDING_PX, maxZoom: POLYGON_FOCUS_MAX_ZOOM, duration: 0 },
          );
        }
      }
      draw.setMode(initialValue ? "select" : "point");

      draw.on("finish", (id, context) => {
        // A newly drawn shape replaces any previous one: one geometry per entity.
        if (context.action === "draw") {
          const otherIds = draw
            .getSnapshot()
            .map((feature) => feature.id)
            .filter((featureId): featureId is string | number => featureId !== undefined && featureId !== id);
          if (otherIds.length > 0) draw.removeFeatures(otherIds);
          draw.setMode("select");
          draw.selectFeature(id);
          setMode("select");
        }
        emitFromSnapshot();
      });
      draw.on("change", (_ids, type) => {
        if (type === "delete" && !isApplyingValueRef.current) emitFromSnapshot();
      });

      drawRef.current = draw;
      setIsReady(true);
    });

    return () => {
      drawRef.current = null;
      if (draw.enabled) draw.stop();
      map.remove();
    };
  }, []);

  // Outside edits (the lon/lat inputs) replace the drawn feature.
  useEffect(() => {
    const draw = drawRef.current;
    if (!isReady || !draw) return;
    const serialized = value ? JSON.stringify(value) : null;
    if (serialized === syncedGeometryRef.current) return;

    syncedGeometryRef.current = serialized;
    isApplyingValueRef.current = true;
    try {
      draw.clear();
      if (value) draw.addFeatures([toStoreFeature(value)]);
    } finally {
      isApplyingValueRef.current = false;
    }
  }, [isReady, value]);

  const changeMode = (nextMode: EditorMode) => {
    drawRef.current?.setMode(nextMode);
    setMode(nextMode);
  };

  const clearGeometry = () => {
    drawRef.current?.clear();
    syncedGeometryRef.current = null;
    onChange(null);
    changeMode("point");
  };

  const modeButtons: { mode: EditorMode; label: string; icon: typeof MapPinIcon }[] = [
    { mode: "point", label: "נקודה", icon: MapPinIcon },
    { mode: "polygon", label: "פוליגון", icon: PentagonIcon },
    { mode: "select", label: "עריכה", icon: MousePointer2Icon },
  ];

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1" role="toolbar" aria-label="כלי ציור">
        {modeButtons.map((button) => (
          <Button
            key={button.mode}
            type="button"
            size="sm"
            variant={mode === button.mode ? "default" : "outline"}
            aria-pressed={mode === button.mode}
            disabled={!isReady}
            onClick={() => changeMode(button.mode)}
          >
            <button.icon data-icon="inline-start" />
            {button.label}
          </Button>
        ))}
        <Button type="button" size="sm" variant="ghost" disabled={!isReady || !value} onClick={clearGeometry}>
          <Trash2Icon data-icon="inline-start" />
          נקה
        </Button>
      </div>
      <div
        ref={containerRef}
        dir="ltr"
        className={cn("h-64 w-full overflow-hidden rounded-md border", isInvalid && "border-destructive")}
      />
      <p className="text-xs text-muted-foreground">{MODE_HINTS[mode]}</p>
    </div>
  );
}
