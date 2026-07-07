import type { TutorExplanation, TutorExplanationInput } from "./types";

export interface TutorAgent {
  explainConcept(input: TutorExplanationInput): Promise<TutorExplanation>;
}
