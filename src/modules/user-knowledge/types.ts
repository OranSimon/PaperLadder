import type { z } from "zod";
import type {
  setUserConceptStateInputSchema,
  userConceptFamiliaritySchema,
  userConceptStateSchema
} from "./schemas";

export type UserConceptFamiliarity = z.infer<typeof userConceptFamiliaritySchema>;
export type UserConceptState = z.infer<typeof userConceptStateSchema>;
export type SetUserConceptStateInput = z.infer<typeof setUserConceptStateInputSchema>;
