import type { NextRequest } from "next/server";
import { entityIdSchema } from "@/lib/validation/entity-schema";
import { EntityNotFoundError, getEntity } from "@/server/entities/entity-service";

export async function GET(_request: NextRequest, context: RouteContext<"/api/entities/[id]">) {
  const { id } = await context.params;

  const parsedId = entityIdSchema.safeParse(id);
  if (!parsedId.success) {
    return Response.json({ error: "Invalid entity id" }, { status: 400 });
  }

  try {
    return Response.json(await getEntity(parsedId.data));
  } catch (error) {
    if (error instanceof EntityNotFoundError) {
      return Response.json({ error: "Entity not found" }, { status: 404 });
    }
    throw error;
  }
}
