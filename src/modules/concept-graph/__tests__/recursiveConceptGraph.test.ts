import { describe, expect, it } from "vitest";
import { InMemoryConceptGraphRepository } from "../inMemoryConceptGraphRepository";

describe("concept graph", () => {
  it("stores child concepts under a parent concept", async () => {
    const graph = new InMemoryConceptGraphRepository();
    await graph.addConcepts([
      {
        id: "concept_parent",
        name: "Attention",
        description: "Token weighting.",
        sourceAnchors: []
      },
      {
        id: "concept_child",
        name: "Softmax",
        description: "Normalized exponential.",
        sourceAnchors: []
      }
    ]);
    await graph.addRelations([
      {
        id: "relation_child",
        fromConceptId: "concept_child",
        toConceptId: "concept_parent",
        type: "CHILD_CONCEPT_OF"
      }
    ]);

    const children = await graph.listChildConcepts("concept_parent");
    expect(children).toHaveLength(1);
    expect(children[0]?.name).toBe("Softmax");
  });
});
