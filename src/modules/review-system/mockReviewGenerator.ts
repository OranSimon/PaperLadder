import { makeId } from "@/modules/shared/ids";
import { parseOrThrow } from "@/modules/shared/validation";
import { reviewCardSchema, reviewGenerationInputSchema } from "./schemas";
import type { ReviewGenerator } from "./service";
import type { ReviewCard, ReviewGenerationInput } from "./types";

const reviewableStates = new Set(["unknown", "partially_known", "needs_review"]);

export class MockReviewGenerator implements ReviewGenerator {
  async generate(input: ReviewGenerationInput): Promise<ReviewCard[]> {
    const parsed = parseOrThrow(reviewGenerationInputSchema, input);
    const statesByConceptId = new Map(parsed.states.map((state) => [state.conceptId, state]));

    return parsed.concepts
      .filter((concept) =>
        reviewableStates.has(statesByConceptId.get(concept.id)?.state ?? "unknown")
      )
      .map((concept) =>
        parseOrThrow(reviewCardSchema, {
          id: makeId("card"),
          conceptId: concept.id,
          type: "definition",
          prompt: `Explain ${concept.name} in your own words.`,
          answer: concept.description,
          dueAt: null
        })
      );
  }
}
