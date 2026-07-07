import type { z } from "zod";
import type { structuredGenerationInputSchema, textGenerationInputSchema } from "./schemas";

export type TextGenerationInput = z.infer<typeof textGenerationInputSchema>;
export type StructuredGenerationInput<T> = z.infer<typeof structuredGenerationInputSchema> & {
  schema: z.ZodSchema<T>;
};
