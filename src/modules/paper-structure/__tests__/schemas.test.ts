import { describe, expect, it } from "vitest";
import { paperStructureSchema, sourceAnchorSchema } from "../schemas";

const paper = paperStructureSchema.parse({
  id: "paper_demo",
  title: "Grounded Systems",
  abstract: "We test grounded analysis.",
  sections: [
    {
      id: "section_method",
      paperId: "paper_demo",
      title: "Method",
      normalizedTitle: "method",
      order: 0,
      level: 1,
      blockIds: ["block_method_1"]
    }
  ],
  blocks: [
    {
      id: "block_method_1",
      paperId: "paper_demo",
      sectionId: "section_method",
      order: 0,
      kind: "paragraph",
      text: "Grounded analysis cites source blocks."
    }
  ],
  parseWarnings: [],
  createdAt: "2026-07-15T00:00:00.000Z"
});

describe("paper structure schemas", () => {
  it("accepts canonical sections and blocks", () => {
    expect(paper.sections[0].blockIds).toEqual(["block_method_1"]);
    expect(paper.blocks[0].paperId).toBe(paper.id);
  });

  it("accepts an optional one-based page number on canonical blocks", () => {
    const parsed = paperStructureSchema.parse({
      ...paper,
      blocks: [{ ...paper.blocks[0], pageNumber: 2 }]
    });

    expect(parsed.blocks[0].pageNumber).toBe(2);
    expect(
      paperStructureSchema.safeParse({
        ...paper,
        blocks: [{ ...paper.blocks[0], pageNumber: 0 }]
      }).success
    ).toBe(false);
  });

  it("requires paired offsets", () => {
    expect(
      sourceAnchorSchema.safeParse({
        paperId: paper.id,
        sectionId: "section_method",
        blockId: "block_method_1",
        startOffset: 0
      }).success
    ).toBe(false);
  });
});
