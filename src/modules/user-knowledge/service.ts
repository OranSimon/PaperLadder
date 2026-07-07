import type { SetUserConceptStateInput, UserConceptState } from "./types";

export interface UserKnowledgeRepository {
  getConceptState(userId: string, conceptId: string): Promise<UserConceptState | null>;
  setConceptState(input: SetUserConceptStateInput): Promise<UserConceptState>;
  listConceptStates(userId: string): Promise<UserConceptState[]>;
}
