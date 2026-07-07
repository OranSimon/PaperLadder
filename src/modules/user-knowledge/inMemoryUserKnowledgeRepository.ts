import { parseOrThrow } from "@/modules/shared/validation";
import { setUserConceptStateInputSchema, userConceptStateSchema } from "./schemas";
import type { UserKnowledgeRepository } from "./service";
import type { SetUserConceptStateInput, UserConceptState } from "./types";

function keyFor(userId: string, conceptId: string): string {
  return `${userId}:${conceptId}`;
}

export class InMemoryUserKnowledgeRepository implements UserKnowledgeRepository {
  private readonly states = new Map<string, UserConceptState>();

  async getConceptState(userId: string, conceptId: string): Promise<UserConceptState | null> {
    return this.states.get(keyFor(userId, conceptId)) ?? null;
  }

  async setConceptState(input: SetUserConceptStateInput): Promise<UserConceptState> {
    const parsed = parseOrThrow(setUserConceptStateInputSchema, input);
    const state = parseOrThrow(userConceptStateSchema, {
      ...parsed,
      updatedAt: new Date().toISOString()
    });
    this.states.set(keyFor(state.userId, state.conceptId), state);
    return state;
  }

  async listConceptStates(userId: string): Promise<UserConceptState[]> {
    return [...this.states.values()].filter((state) => state.userId === userId);
  }
}
