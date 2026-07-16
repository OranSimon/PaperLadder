import { describe, expect, it } from "vitest";
import { resolveSourceAnchor, validateSourceAnchor } from "../anchors";
import { getSectionBlocks, getSectionText } from "../service";
import type { PaperStructure } from "../types";

const paper: PaperStructure = {
  id: "paper_demo",
  title: "Demo",
  sections: [
    {
      id: "section_1",
      paperId: "paper_demo",
      title: "Method",
      order: 0,
      level: 1,
      blockIds: ["block_1"]
    }
  ],
  blocks: [
    {
      id: "block_1",
      paperId: "paper_demo",
      sectionId: "section_1",
      order: 0,
      kind: "paragraph",
      text: "Attention enables parallel training."
    }
  ],
  parseWarnings: [],
  createdAt: "2026-07-15T00:00:00.000Z"
};

const blockLevelAnchor = {
  paperId: "paper_demo",
  sectionId: "section_1",
  blockId: "block_1"
};

const sectionMismatchPaper: PaperStructure = {
  ...paper,
  sections: [
    ...paper.sections,
    {
      id: "section_2",
      paperId: "paper_demo",
      title: "Results",
      order: 1,
      level: 1,
      blockIds: ["block_1"]
    }
  ]
};

const helperPaper: PaperStructure = {
  ...paper,
  sections: [
    {
      ...paper.sections[0],
      blockIds: ["block_heading", "block_1", "block_missing"]
    }
  ],
  blocks: [
    paper.blocks[0],
    {
      id: "block_heading",
      paperId: "paper_demo",
      sectionId: "section_1",
      order: 0,
      kind: "heading",
      text: "Method"
    }
  ]
};

const crossPaperSection: PaperStructure = {
  ...paper,
  sections: [{ ...paper.sections[0], paperId: "paper_other" }]
};

const crossPaperBlock: PaperStructure = {
  ...paper,
  blocks: [{ ...paper.blocks[0], paperId: "paper_other" }]
};

describe("source anchors", () => {
  it("resolves a valid span", () => {
    const anchor = {
      paperId: "paper_demo",
      sectionId: "section_1",
      blockId: "block_1",
      startOffset: 0,
      endOffset: 9,
      selectedText: "Attention"
    };
    expect(resolveSourceAnchor(paper, anchor)?.block.id).toBe("block_1");
    expect(validateSourceAnchor(paper, anchor)).toEqual([]);
  });

  it("rejects a mismatched selected span", () => {
    const issues = validateSourceAnchor(paper, {
      paperId: "paper_demo",
      sectionId: "section_1",
      blockId: "block_1",
      startOffset: 0,
      endOffset: 9,
      selectedText: "Embedding"
    });
    expect(issues.map((issue) => issue.code)).toContain("TEXT_MISMATCH");
  });

  it.each([
    ["UNKNOWN_PAPER", paper, { ...blockLevelAnchor, paperId: "paper_missing" }],
    ["UNKNOWN_SECTION", paper, { ...blockLevelAnchor, sectionId: "section_missing" }],
    ["UNKNOWN_BLOCK", paper, { ...blockLevelAnchor, blockId: "block_missing" }],
    [
      "BLOCK_SECTION_MISMATCH",
      sectionMismatchPaper,
      { ...blockLevelAnchor, sectionId: "section_2" }
    ],
    ["INVALID_OFFSET", paper, { ...blockLevelAnchor, startOffset: 0, endOffset: 100 }]
  ] as const)("reports %s without throwing", (expectedCode, targetPaper, anchor) => {
    expect(validateSourceAnchor(targetPaper, anchor).map((issue) => issue.code)).toContain(
      expectedCode
    );
    expect(resolveSourceAnchor(targetPaper, anchor)).toBeNull();
  });

  it("rejects a section owned by another paper", () => {
    expect(
      validateSourceAnchor(crossPaperSection, blockLevelAnchor).map((issue) => issue.code)
    ).toContain("UNKNOWN_SECTION");
    expect(resolveSourceAnchor(crossPaperSection, blockLevelAnchor)).toBeNull();
  });

  it("rejects a block owned by another paper", () => {
    expect(
      validateSourceAnchor(crossPaperBlock, blockLevelAnchor).map((issue) => issue.code)
    ).toContain("UNKNOWN_BLOCK");
    expect(resolveSourceAnchor(crossPaperBlock, blockLevelAnchor)).toBeNull();
  });
});

describe("paper structure helpers", () => {
  it("resolves section block order and excludes headings from section text", () => {
    const section = helperPaper.sections[0];

    expect(getSectionBlocks(helperPaper, section).map((block) => block.id)).toEqual([
      "block_heading",
      "block_1"
    ]);
    expect(getSectionText(helperPaper, section)).toBe("Attention enables parallel training.");
  });
});
