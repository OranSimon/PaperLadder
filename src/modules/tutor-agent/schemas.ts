import { z } from "zod";
import { conceptSchema } from "@/modules/concept-extraction/schemas";

export const tutorExplanationInputSchema = z.object({
  userId: z.string().min(1),
  concept: conceptSchema
});

export const tutorExplanationSchema = z.object({
  conceptId: z.string().min(1),
  title: z.string().min(1),
  explanation: z.string().min(1),
  examples: z.array(z.string().min(1)),
  formulas: z.array(z.string().min(1)),
  childConcepts: z.array(conceptSchema)
});
