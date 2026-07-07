import { z } from "zod";

export const textGenerationInputSchema = z.object({
  prompt: z.string().min(1)
});

export const structuredGenerationInputSchema = z.object({
  prompt: z.string().min(1),
  schemaName: z.string().min(1),
  value: z.unknown()
});
