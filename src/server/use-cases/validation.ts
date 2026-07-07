import { conceptSchema } from "@/modules/concept-extraction/schemas";
import { paperIngestionInputSchema } from "@/modules/paper-ingestion/schemas";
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
