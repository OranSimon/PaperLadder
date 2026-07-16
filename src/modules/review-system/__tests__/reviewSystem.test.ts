import { describe, expect, it } from "vitest";
import { MockReviewGenerator } from "../mockReviewGenerator";

describe("review system", () => {
  it("generates cards for unknown and needs-review concepts", async () => {
    const generator = new MockReviewGenerator();
    const cards = await generator.generate({
      concepts: [
        {
          id: "concept_attention",
          name: "Attention",
          description: "Token weighting.",
          sourceAnchors: []
        },
        {
          id: "concept_embedding",
          name: "Embedding",
          description: "Vector representation.",
          sourceAnchors: []
        }
      ],
      states: [
        {
          userId: "user_demo",
          conceptId: "concept_attention",
          state: "unknown",
          updatedAt: new Date().toISOString()
        },
        {
          userId: "user_demo",
          conceptId: "concept_embedding",
          state: "known",
          updatedAt: new Date().toISOString()
        }
      ]
    });

    expect(cards).toHaveLength(1);
    expect(cards[0]?.conceptId).toBe("concept_attention");
  });
});
