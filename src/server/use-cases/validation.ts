import { conceptSchema } from "@/modules/concept-extraction/schemas";
import { paperAnalysisSourceSchema } from "@/modules/paper-ingestion/analysisSource";
import { paperIngestionInputSchema } from "@/modules/paper-ingestion/schemas";
import {
  analysisStagePatchSchema,
  paperAnalysisSchema,
  retryableAnalysisStageSchema
} from "@/modules/paper-analysis/schemas";
import { paperStructureSchema } from "@/modules/paper-structure/schemas";
import { parseOrThrow } from "@/modules/shared/validation";
import { userConceptFamiliaritySchema } from "@/modules/user-knowledge/schemas";
import { z } from "zod";

const idSchema = z.string().min(1);

export const extractConceptsForPaperInputSchema = z.object({
  userId: idSchema,
  paper: paperStructureSchema
});

export const ingestPaperTextInputSchema = z.object({
  text: paperIngestionInputSchema.shape.text
});

export const fullAnalysisRequestSchema = z
  .object({
    mode: z.literal("full"),
    source: paperAnalysisSourceSchema
  })
  .strict();

export const stageAnalysisRequestSchema = z
  .object({
    mode: z.literal("stage"),
    source: paperAnalysisSourceSchema,
    stage: retryableAnalysisStageSchema
  })
  .strict();

export const paperAnalysisRequestSchema = z.discriminatedUnion("mode", [
  fullAnalysisRequestSchema,
  stageAnalysisRequestSchema
]);

export const fullAnalysisResponseSchema = z
  .object({ kind: z.literal("full"), analysis: paperAnalysisSchema })
  .strict();

export const stageAnalysisResponseSchema = z
  .object({ kind: z.literal("stage"), patch: analysisStagePatchSchema })
  .strict();

export const paperAnalysisResponseSchema = z.discriminatedUnion("kind", [
  fullAnalysisResponseSchema,
  stageAnalysisResponseSchema
]);

export const paperAnalysisErrorCodeSchema = z.enum([
  "INVALID_INPUT",
  "PAPER_TOO_SHORT",
  "PAPER_TOO_LARGE",
  "STRUCTURE_FAILURE",
  "MISSING_PROVIDER_CONFIGURATION",
  "PROVIDER_AUTHENTICATION",
  "PROVIDER_RATE_LIMIT",
  "PROVIDER_TIMEOUT",
  "PROVIDER_UPSTREAM",
  "EMPTY_MODEL_RESPONSE",
  "MALFORMED_JSON",
  "SCHEMA_VALIDATION",
  "GROUNDING_VALIDATION",
  "ALL_STAGES_FAILED"
]);

export const analysisErrorResponseSchema = z
  .object({
    error: z
      .object({
        code: paperAnalysisErrorCodeSchema,
        message: z.string().min(1),
        retryable: z.boolean()
      })
      .strict()
  })
  .strict();

export type FullAnalysisRequest = z.infer<typeof fullAnalysisRequestSchema>;
export type StageAnalysisRequest = z.infer<typeof stageAnalysisRequestSchema>;

export const explainUnfamiliarConceptInputSchema = z.object({
  userId: idSchema,
  concept: conceptSchema
});

export const generateReviewCardsInputSchema = z.object({
  userId: idSchema
});

export const updateUserConceptFamiliarityInputSchema = z.object({
  userId: idSchema,
  conceptId: idSchema,
  state: userConceptFamiliaritySchema
});

export function parseUseCaseInput<T>(schema: z.ZodSchema<T>, input: unknown): T {
  return parseOrThrow(schema, input);
}
