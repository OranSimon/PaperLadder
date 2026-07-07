import { describe, expect, it } from "vitest";
import { conceptExtractionResultSchema } from "../schemas";
import { MockConceptExtractor } from "../mockConceptExtractor";

describe("concept extraction", () => {
  it("rejects extraction output without concept names", () => {
    expect(() =>
      conceptExtractionResultSchema.parse({
        concepts: [{ id: "concept_bad", name: "", description: "x", sourceSpans: [] }],
        relations: []
      })
    ).toThrow();
  });

  it("extracts structured mock concepts from a paper section", async () => {
    const extractor = new MockConceptExtractor();
    const result = await extractor.extractFromPaperSection({
      paperId: "paper_demo",
      sectionId: "section_demo",
      sectionTitle: "Method",
      text: "The transformer uses attention, embeddings, and cosine similarity."
    });

    const conceptNames = result.concepts.map((concept) => concept.name);

    expect(conceptNames).toContain("Attention");
    expect(conceptNames).toEqual([...new Set(conceptNames)]);
    expect(result.relations.some((relation) => relation.type === "USED_IN_PAPER")).toBe(true);
  });
});
