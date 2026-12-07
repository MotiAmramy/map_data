"use client";

import dynamic from "next/dynamic";
import { useActionState, useState, type ReactNode } from "react";
import { createEntity, updateEntity } from "@/app/(dashboard)/entities/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORY_LABELS, STATUS_LABELS } from "@/lib/entity-labels";
import { toEntityGeometry } from "@/lib/geo/geometry";
import { ENTITY_CATEGORIES, ENTITY_STATUSES } from "@/lib/validation/entity-schema";
import type { ActionResult } from "@/types/action-result";
import type { Entity, EntityGeometry } from "@/types/entity";

type EntityFormProps = {
  /** Omit for create; pass the loaded entity for edit. */
  entity?: Entity;
  onSuccess: (id: string) => void;
  onCancel: () => void;
};

function FieldError({ messages }: { messages?: string[] }) {
  const message = messages?.[0];
  if (!message) return null;
  return <p className="text-sm text-destructive">{message}</p>;
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}

// MapLibre needs `window`, so the editor loads only in the browser.
const GeometryEditor = dynamic(
  () => import("@/components/map/GeometryEditor").then((module) => module.GeometryEditor),
  { ssr: false, loading: () => <Skeleton className="h-72 w-full" /> },
);

/** Both inputs must parse to a valid position, otherwise there is no point yet. */
function pointFromInputs(lon: string, lat: string): EntityGeometry | null {
  if (lon.trim() === "" || lat.trim() === "") return null;
  return toEntityGeometry({ type: "Point", coordinates: [Number(lon), Number(lat)] });
}

export function EntityForm({ entity, onSuccess, onCancel }: EntityFormProps) {
  const isEdit = entity !== undefined;
  const existingPoint = entity?.geometry.type === "Point" ? entity.geometry.coordinates : undefined;

  const [name, setName] = useState(entity?.name ?? "");
  const [category, setCategory] = useState<string>(entity?.category ?? "");
  const [status, setStatus] = useState<string>(entity?.status ?? "active");
  const [address, setAddress] = useState(entity?.address ?? "");
  const [description, setDescription] = useState(entity?.description ?? "");
  const [geometry, setGeometry] = useState<EntityGeometry | null>(entity?.geometry ?? null);
  const [lon, setLon] = useState(existingPoint ? String(existingPoint[0]) : "");
  const [lat, setLat] = useState(existingPoint ? String(existingPoint[1]) : "");

  const handleEditorChange = (next: EntityGeometry | null) => {
    setGeometry(next);
    if (next?.type === "Point") {
      setLon(String(next.coordinates[0]));
      setLat(String(next.coordinates[1]));
    } else if (next === null) {
      setLon("");
      setLat("");
    }
  };

  const handleCoordinateChange = (nextLon: string, nextLat: string) => {
    setLon(nextLon);
    setLat(nextLat);
    setGeometry(pointFromInputs(nextLon, nextLat));
  };

  const [state, formAction, isPending] = useActionState(
    async (previousState: ActionResult | null, formData: FormData) => {
      const result = await (isEdit ? updateEntity : createEntity)(previousState, formData);
      if (result.isSuccess) onSuccess(result.id);
      return result;
    },
    null,
  );

  const fieldErrors = state && !state.isSuccess ? state.fieldErrors : undefined;
  const isPolygon = geometry?.type === "Polygon";

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      {entity && <input type="hidden" name="id" value={entity.id} />}
      <input type="hidden" name="geometry" value={geometry ? JSON.stringify(geometry) : ""} />

      {state && !state.isSuccess && (
        <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {state.message}
        </p>
      )}

      <Field label="שם" htmlFor="entity-name">
        <Input
          id="entity-name"
          name="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={255}
          aria-invalid={Boolean(fieldErrors?.name)}
          required
        />
        <FieldError messages={fieldErrors?.name} />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="קטגוריה" htmlFor="entity-category">
          <Select name="category" value={category} onValueChange={setCategory}>
            <SelectTrigger id="entity-category" className="w-full" aria-invalid={Boolean(fieldErrors?.category)}>
              <SelectValue placeholder="בחירת קטגוריה" />
            </SelectTrigger>
            <SelectContent>
              {ENTITY_CATEGORIES.map((option) => (
                <SelectItem key={option} value={option}>
                  {CATEGORY_LABELS[option]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError messages={fieldErrors?.category} />
        </Field>

        <Field label="סטטוס" htmlFor="entity-status">
          <Select name="status" value={status} onValueChange={setStatus}>
            <SelectTrigger id="entity-status" className="w-full" aria-invalid={Boolean(fieldErrors?.status)}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ENTITY_STATUSES.map((option) => (
                <SelectItem key={option} value={option}>
                  {STATUS_LABELS[option]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError messages={fieldErrors?.status} />
        </Field>
      </div>

      <Field label="כתובת" htmlFor="entity-address">
        <Input
          id="entity-address"
          name="address"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
        />
        <FieldError messages={fieldErrors?.address} />
      </Field>

      <Field label="תיאור" htmlFor="entity-description">
        <Textarea
          id="entity-description"
          name="description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={3}
        />
        <FieldError messages={fieldErrors?.description} />
      </Field>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">מיקום</legend>
        <GeometryEditor
          value={geometry}
          onChange={handleEditorChange}
          isInvalid={Boolean(fieldErrors?.geometry)}
        />
        {!isPolygon && (
          <div className="grid grid-cols-2 gap-3" dir="ltr">
            <Field label="Longitude" htmlFor="entity-lon">
              <Input
                id="entity-lon"
                type="number"
                step="any"
                inputMode="decimal"
                value={lon}
                onChange={(event) => handleCoordinateChange(event.target.value, lat)}
                placeholder="34.7818"
                aria-invalid={Boolean(fieldErrors?.geometry)}
              />
            </Field>
            <Field label="Latitude" htmlFor="entity-lat">
              <Input
                id="entity-lat"
                type="number"
                step="any"
                inputMode="decimal"
                value={lat}
                onChange={(event) => handleCoordinateChange(lon, event.target.value)}
                placeholder="32.0853"
                aria-invalid={Boolean(fieldErrors?.geometry)}
              />
            </Field>
          </div>
        )}
        <FieldError messages={fieldErrors?.geometry} />
      </fieldset>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
          ביטול
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? "שומר…" : isEdit ? "שמירת שינויים" : "יצירה"}
        </Button>
      </div>
    </form>
  );
}
