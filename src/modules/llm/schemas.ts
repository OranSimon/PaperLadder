import { z } from "zod";

export const llmMessageSchema = z
  .object({
    role: z.enum(["system", "user", "assistant"]),
    content: z.string().min(1)
  })
  .strict();

export const structuredGenerationSettingsSchema = z
  .object({
    responseFormat: z.literal("json_object"),
    maxOutputTokens: z.number().int().positive(),
    thinking: z.enum(["enabled", "disabled"]),
    reasoningEffort: z.enum(["high", "max"]).optional(),
    timeoutMs: z.number().int().positive().optional(),
    transientRetryLimit: z.union([z.literal(0), z.literal(1)]).optional()
  })
  .strict();

export const structuredGenerationRequestSchema = z
  .object({
    operation: z.enum(["overview", "concepts", "arguments", "repair"]),
    schemaName: z.string().min(1),
    messages: z.array(llmMessageSchema).min(1),
    schema: z.custom<z.ZodTypeAny>(
      (value) =>
        typeof value === "object" &&
        value !== null &&
        "safeParse" in value &&
        typeof value.safeParse === "function"
    ),
    settings: structuredGenerationSettingsSchema
  })
  .strict()
  .transform((request) => ({
    ...request,
    settings: {
      ...request.settings,
      transientRetryLimit:
        request.settings.transientRetryLimit ?? (request.operation === "repair" ? 0 : 1)
    }
  }));
