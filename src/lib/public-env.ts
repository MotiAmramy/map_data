import { z } from "zod";

const publicEnvSchema = z.object({
  NEXT_PUBLIC_MARTIN_URL: z.url(),
});

// NEXT_PUBLIC_* vars are inlined at build time only when referenced literally.
export const publicEnv = publicEnvSchema.parse({
  NEXT_PUBLIC_MARTIN_URL: process.env.NEXT_PUBLIC_MARTIN_URL,
});
