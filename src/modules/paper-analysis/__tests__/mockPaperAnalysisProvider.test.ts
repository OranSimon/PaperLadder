import { describe, expect, it } from "vitest";
import { MockPaperAnalysisProvider } from "../mockPaperAnalysisProvider";
import type { PaperStructure } from "@/modules/paper-structure/types";

const paper: PaperStructure = {
  id: "paper_1",
  title: "Untitled Research Paper",
  abstract: "Attention removes recurrence.",
  sections: [
    {
      id: "section_1",
      title: "Abstract",
      paragraphs: ["Attention removes recurrence.", "This improves parallelization."],
      sourceSpan: {
        sectionId: "section_1",
        paragraphIndex: 0,
        startOffset: 0,
        endOffset: 59
      }
    }
  ],
  createdAt: "2026-01-01T00:00:00.000Z"
};

describe("MockPaperAnalysisProvider", () => {
  it("preserves source text and produces deterministic source identities", async () => {
    const provider = new MockPaperAnalysisProvider();
    const first = await provider.analyze({
      paper,
      concepts: [],
      originalText: "Attention removes recurrence."
    });
    const second = await provider.analyze({
      paper,
      concepts: [],
      originalText: "Attention removes recurrence."
    });

    expect(first.document.sections[0].blocks.map((block) => block.text)).toEqual([
      "Attention removes recurrence.",
      "This improves parallelization."
    ]);
    expect(second.document.sections[0].blocks.map((block) => block.id)).toEqual(
      first.document.sections[0].blocks.map((block) => block.id)
    );
  });

  it("returns source-linked overview, arguments, concepts, and annotations", async () => {
    const analysis = await new MockPaperAnalysisProvider().analyze({
      paper,
      originalText: "Attention removes recurrence.",
      concepts: [
        {
          id: "concept_1",
          name: "Attention",
          description: "A mock extracted concept.",
          sourceSpans: [{ sectionId: "section_1", paragraphIndex: 0, startOffset: 0, endOffset: 9 }]
        }
      ]
    });

    expect(analysis.overview.researchQuestion.source.blockId).toBeTruthy();
    expect(analysis.arguments[0].source.paperId).toBe("paper_1");
    expect(analysis.concepts.some((item) => item.name === "Attention")).toBe(true);
    expect(analysis.annotations.map((item) => item.type)).toEqual(
      expect.arrayContaining(["concept", "claim", "evidence"])
    );
  });

  it("uses neutral metadata for a generic paper that mentions transformers", async () => {
    const genericPaper: PaperStructure = {
      ...paper,
      title: "Grid Scheduling Notes",
      sections: [
        {
          ...paper.sections[0],
          paragraphs: ["A transformer schedules power-grid maintenance."]
        }
      ]
    };

    const analysis = await new MockPaperAnalysisProvider().analyze({
      paper: genericPaper,
      concepts: [],
      originalText: "A transformer schedules power-grid maintenance."
    });

    expect(analysis.document).toMatchObject({
      title: "Grid Scheduling Notes",
      authors: [],
      year: 2026,
      venue: "Unknown venue"
    });
  });

  it("maps joined-section concept offsets to the matching paragraph block", async () => {
    const joinedOffsetPaper: PaperStructure = {
      ...paper,
      sections: [
        {
          ...paper.sections[0],
          paragraphs: ["Introduction.", "Embedding improves search."]
        }
      ]
    };
    const analysis = await new MockPaperAnalysisProvider().analyze({
      paper: joinedOffsetPaper,
      originalText: "Introduction.\n\nEmbedding improves search.",
      concepts: [
        {
          id: "concept_embedding",
          name: "Embedding",
          description: "A vector representation.",
          sourceSpans: [
            { sectionId: "section_1", paragraphIndex: 0, startOffset: 15, endOffset: 24 }
          ]
        }
      ]
    });
    const mention = analysis.concepts[0];

    expect(mention.source).toMatchObject({
      blockId: analysis.document.sections[0].blocks[1].id,
      startOffset: 0,
      endOffset: 9,
      quote: "Embedding"
    });
  });

  it("uses a deterministic fallback anchor for an out-of-range paragraph index", async () => {
    const analysis = await new MockPaperAnalysisProvider().analyze({
      paper,
      originalText: "Attention removes recurrence.",
      concepts: [
        {
          id: "concept_out_of_range",
          name: "Attention",
          description: "A concept with a stale source location.",
          sourceSpans: [
            { sectionId: "section_1", paragraphIndex: 99, startOffset: 4, endOffset: 13 }
          ]
        }
      ]
    });

    expect(analysis.concepts[0].source).toEqual({
      paperId: "paper_1",
      sectionId: "section_1",
      blockId: analysis.document.sections[0].blocks[0].id,
      quote: "Attention removes recurrence.",
      originId: "concept_out_of_range"
    });
  });
});
