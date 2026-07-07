import { z } from "zod";
import { conceptSchema } from "@/modules/concept-extraction/schemas";
import { userConceptStateSchema } from "@/modules/user-knowledge/schemas";

export const reviewCardTypeSchema = z.enum([
  "definition",
  "paper_context",
  "formula",
  "comparison",
  "prerequisite",
  "application"
]);

export const reviewCardSchema = z.object({
  id: z.string().min(1),
  conceptId: z.string().min(1),
  type: reviewCardTypeSchema,
  prompt: z.string().min(1),
  answer: z.string().min(1),
  dueAt: z.string().datetime().nullable()
});

export const reviewGenerationInputSchema = z.object({
  concepts: z.array(conceptSchema),
  states: z.array(userConceptStateSchema)
});
