import type { UserConceptFamiliarity } from "@/modules/user-knowledge/types";
import { repositories } from "../repositories";
import { parseUseCaseInput, updateUserConceptFamiliarityInputSchema } from "./validation";

export async function updateUserConceptFamiliarity(input: {
  userId: string;
  conceptId: string;
  state: UserConceptFamiliarity;
}) {
  const parsed = parseUseCaseInput(updateUserConceptFamiliarityInputSchema, input);
  const state = await repositories.userKnowledge.setConceptState(parsed);
  return { state };
}
