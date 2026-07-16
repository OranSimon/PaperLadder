import { describe, expect, it } from "vitest";
import { conceptExtractionResultSchema } from "../schemas";
import { MockConceptExtractor } from "../mockConceptExtractor";

describe("concept extraction", () => {
  it("rejects extraction output without concept names", () => {
    expect(() =>
      conceptExtractionResultSchema.parse({
        concepts: [{ id: "concept_bad", name: "", description: "x", sourceAnchors: [] }],
        relations: []
      })
    ).toThrow();
  });

  it("extracts structured mock concepts with exact block-local anchors", async () => {
    const extractor = new MockConceptExtractor();
    const result = await extractor.extractFromPaperSection({
      paperId: "paper_demo",
      sectionId: "section_demo",
      sectionTitle: "Method",
      blocks: [
        {
          id: "block_1",
          paperId: "paper_demo",
          sectionId: "section_demo",
          order: 0,
          kind: "paragraph",
          text: "The transformer uses attention."
        },
        {
          id: "block_2",
          paperId: "paper_demo",
          sectionId: "section_demo",
          order: 1,
          kind: "paragraph",
          text: "Attention and embeddings support cosine similarity."
        }
      ]
    });

    const conceptNames = result.concepts.map((concept) => concept.name);
    const attention = result.concepts.find((concept) => concept.name === "Attention");

    expect(conceptNames).toContain("Attention");
    expect(conceptNames).toEqual([...new Set(conceptNames)]);
    expect(attention?.sourceAnchors).toEqual([
      {
        paperId: "paper_demo",
        sectionId: "section_demo",
        blockId: "block_1",
        startOffset: 21,
        endOffset: 30,
        selectedText: "attention"
      },
      {
        paperId: "paper_demo",
        sectionId: "section_demo",
        blockId: "block_2",
        startOffset: 0,
        endOffset: 9,
        selectedText: "Attention"
      }
    ]);
    expect(result.relations.some((relation) => relation.type === "USED_IN_PAPER")).toBe(true);
  });
});
