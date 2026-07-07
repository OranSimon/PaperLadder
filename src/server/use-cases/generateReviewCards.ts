import { listActiveReviewConceptIds, repositories } from "../repositories";
import { generateReviewCardsInputSchema, parseUseCaseInput } from "./validation";

export async function generateReviewCards(input: { userId: string }) {
  const parsed = parseUseCaseInput(generateReviewCardsInputSchema, input);
  const conceptIds = listActiveReviewConceptIds(parsed.userId);
  const concepts = await repositories.conceptGraph.listConceptsByIds(conceptIds);
  const states = await repositories.userKnowledge.listConceptStates(parsed.userId);
  const cards = await repositories.reviewGenerator.generate({ concepts, states });
  return { cards };
}
