import type { z } from "zod";
import type {
  reviewCardSchema,
  reviewCardTypeSchema,
  reviewGenerationInputSchema
} from "./schemas";

export type ReviewCardType = z.infer<typeof reviewCardTypeSchema>;
export type ReviewCard = z.infer<typeof reviewCardSchema>;
export type ReviewGenerationInput = z.infer<typeof reviewGenerationInputSchema>;
