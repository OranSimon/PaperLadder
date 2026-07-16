import { describe, expect, it } from "vitest";
import { tutorExplanationSchema } from "../schemas";
import { MockTutorAgent } from "../mockTutorAgent";

describe("tutor agent", () => {
  it("rejects invalid tutor explanation output", () => {
    expect(() => tutorExplanationSchema.parse({ conceptId: "", explanation: "" })).toThrow();
  });

  it("returns a validated explanation with child concepts", async () => {
    const tutor = new MockTutorAgent();
    const explanation = await tutor.explainConcept({
      userId: "user_demo",
      concept: {
        id: "concept_attention",
        name: "Attention",
        description: "Token weighting.",
        sourceAnchors: []
      }
    });

    expect(explanation.explanation).toContain("Attention");
    expect(explanation.childConcepts.length).toBeGreaterThan(0);
  });
});
