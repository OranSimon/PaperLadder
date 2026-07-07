import type { z } from "zod";
import { ValidationError } from "./errors";

export function parseOrThrow<T>(schema: z.ZodSchema<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ValidationError("Invalid structured data", result.error.flatten());
  }
  return result.data;
}
