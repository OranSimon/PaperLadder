import type { z } from "zod";
import type { tutorExplanationInputSchema, tutorExplanationSchema } from "./schemas";

export type TutorExplanationInput = z.infer<typeof tutorExplanationInputSchema>;
export type TutorExplanation = z.infer<typeof tutorExplanationSchema>;
