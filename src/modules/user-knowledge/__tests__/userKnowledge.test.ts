import { describe, expect, it } from "vitest";
import { InMemoryUserKnowledgeRepository } from "../inMemoryUserKnowledgeRepository";

describe("user knowledge", () => {
  it("sets and updates familiarity state for a concept", async () => {
    const repository = new InMemoryUserKnowledgeRepository();

    const firstState = await repository.setConceptState({
      userId: "user_demo",
      conceptId: "concept_attention",
      state: "unknown"
    });
    const secondState = await repository.setConceptState({
      userId: "user_demo",
      conceptId: "concept_attention",
      state: "known"
    });

    expect(firstState.state).toBe("unknown");
    expect(secondState.state).toBe("known");
    await expect(
      repository.getConceptState("user_demo", "concept_attention")
    ).resolves.toMatchObject({
      state: "known"
    });
  });
});
