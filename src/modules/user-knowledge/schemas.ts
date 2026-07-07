import { z } from "zod";

export const userConceptFamiliaritySchema = z.enum([
  "unknown",
  "seen",
  "partially_known",
  "known",
  "mastered",
  "needs_review"
]);

export const userConceptStateSchema = z.object({
  userId: z.string().min(1),
  conceptId: z.string().min(1),
  state: userConceptFamiliaritySchema,
  updatedAt: z.string().datetime()
});

export const setUserConceptStateInputSchema = userConceptStateSchema.omit({ updatedAt: true });
