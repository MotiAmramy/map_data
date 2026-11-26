"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { entityIdSchema, entityInputSchema } from "@/lib/validation/entity-schema";
import * as entityService from "@/server/entities/entity-service";
import { EntityNotFoundError, InvalidGeometryError } from "@/server/entities/entity-service";
import type { ActionResult } from "@/types/action-result";

const ENTITIES_PATH = "/entities";

const MESSAGES = {
  validation: "יש לתקן את השדות המסומנים",
  invalidGeometry: "הגיאומטריה אינה תקינה (למשל פוליגון שחותך את עצמו)",
  invalidId: "מזהה ישות לא תקין",
  notFound: "הישות לא נמצאה — ייתכן שנמחקה",
} as const;

/** Geometry arrives as a JSON string; unparsable JSON is left for the schema to reject. */
function parseGeometryField(value: FormDataEntryValue | null): unknown {
  if (typeof value !== "string") return undefined;
  try {
    return JSON.parse(value);
  } catch (error) {
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
}

function parseEntityForm(formData: FormData) {
  return entityInputSchema.safeParse({
    name: formData.get("name"),
    category: formData.get("category"),
    status: formData.get("status"),
    address: formData.get("address"),
    description: formData.get("description"),
    geometry: parseGeometryField(formData.get("geometry")),
  });
}

function validationFailure(error: z.ZodError): ActionResult {
  return {
    isSuccess: false,
    message: MESSAGES.validation,
    fieldErrors: z.flattenError(error).fieldErrors,
  };
}

/** Maps expected domain errors to results; anything else propagates to the error boundary. */
function toFailure(error: unknown): ActionResult {
  if (error instanceof InvalidGeometryError) {
    return {
      isSuccess: false,
      message: MESSAGES.invalidGeometry,
      fieldErrors: { geometry: [MESSAGES.invalidGeometry] },
    };
  }
  if (error instanceof EntityNotFoundError) {
    return { isSuccess: false, message: MESSAGES.notFound };
  }
  throw error;
}

export async function createEntity(
  _previousState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const parsed = parseEntityForm(formData);
  if (!parsed.success) return validationFailure(parsed.error);

  try {
    const id = await entityService.createEntity(parsed.data);
    revalidatePath(ENTITIES_PATH);
    return { isSuccess: true, id };
  } catch (error) {
    return toFailure(error);
  }
}

export async function updateEntity(
  _previousState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const parsedId = entityIdSchema.safeParse(formData.get("id"));
  if (!parsedId.success) return { isSuccess: false, message: MESSAGES.invalidId };

  const parsed = parseEntityForm(formData);
  if (!parsed.success) return validationFailure(parsed.error);

  try {
    await entityService.updateEntity(parsedId.data, parsed.data);
    revalidatePath(ENTITIES_PATH);
    return { isSuccess: true, id: parsedId.data };
  } catch (error) {
    return toFailure(error);
  }
}

export async function deleteEntity(id: unknown): Promise<ActionResult> {
  const parsedId = entityIdSchema.safeParse(id);
  if (!parsedId.success) return { isSuccess: false, message: MESSAGES.invalidId };

  try {
    await entityService.deleteEntity(parsedId.data);
    revalidatePath(ENTITIES_PATH);
    return { isSuccess: true, id: parsedId.data };
  } catch (error) {
    return toFailure(error);
  }
}
