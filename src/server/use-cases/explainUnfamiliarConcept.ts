import type { Concept } from "@/modules/concept-extraction/types";
import { makeId } from "@/modules/shared/ids";
import { repositories, trackActiveChildConceptIds } from "../repositories";
import { explainUnfamiliarConceptInputSchema, parseUseCaseInput } from "./validation";

export async function explainUnfamiliarConcept(input: { userId: string; concept: Concept }) {
  const parsed = parseUseCaseInput(explainUnfamiliarConceptInputSchema, input);
  const explanation = await repositories.tutorAgent.explainConcept({
    userId: parsed.userId,
    concept: parsed.concept
  });

  await repositories.conceptGraph.addConcepts(explanation.childConcepts);
  await repositories.conceptGraph.addRelations(
    explanation.childConcepts.map((childConcept) => ({
      id: makeId("relation"),
      fromConceptId: childConcept.id,
      toConceptId: parsed.concept.id,
      type: "CHILD_CONCEPT_OF"
    }))
  );
  trackActiveChildConceptIds(
    parsed.userId,
    parsed.concept.id,
    explanation.childConcepts.map((concept) => concept.id)
  );

  const childConcepts = await Promise.all(
    explanation.childConcepts.map(async (concept) => ({
      concept,
      state: await repositories.userKnowledge.getConceptState(parsed.userId, concept.id)
    }))
  );

  return { explanation, childConcepts };
}
