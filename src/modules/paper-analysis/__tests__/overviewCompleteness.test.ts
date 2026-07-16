import { describe, expect, it } from "vitest";
import type { RawOverviewOutput } from "../schemas";
import type { PaperStructure } from "@/modules/paper-structure/types";
import { validateOverviewCompleteness } from "../grounding/overviewCompleteness";

const emptyOverview = {
  methodSummary: [],
  mainFindings: [],
  limitations: []
} satisfies Pick<RawOverviewOutput, "methodSummary" | "mainFindings" | "limitations">;

function paperWithSection(title: string, content = "Supported source content."): PaperStructure {
  const normalizedTitle = title.toLocaleLowerCase();
  const sectionId = `section_${normalizedTitle.replace(/\W+/g, "_")}`;
  const headingId = `${sectionId}_heading`;
  const contentId = `${sectionId}_content`;
  return {
    id: "paper_quality_gate",
    title: "Quality Gate Paper",
    sections: [
      {
        id: sectionId,
        paperId: "paper_quality_gate",
        title,
        normalizedTitle,
        order: 0,
        level: 1,
        blockIds: content.length === 0 ? [headingId] : [headingId, contentId]
      }
    ],
    blocks: [
      {
        id: headingId,
        paperId: "paper_quality_gate",
        sectionId,
        order: 0,
        kind: "heading",
        text: title
      },
      ...(content.length === 0
        ? []
        : [
            {
              id: contentId,
              paperId: "paper_quality_gate",
              sectionId,
              order: 1,
              kind: "paragraph" as const,
              text: content
            }
          ])
    ],
    parseWarnings: [],
    createdAt: "2026-07-16T00:00:00.000Z"
  };
}

describe("validateOverviewCompleteness", () => {
  it.each(["Method", "Methods", "Methodology", "Experimental Setup"])(
    "requires methodSummary for %s",
    (title) => {
      expect(validateOverviewCompleteness(paperWithSection(title), emptyOverview)).toEqual([
        expect.objectContaining({ code: "EMPTY_REQUIRED_FIELD", path: "methodSummary" })
      ]);
    }
  );

  it.each(["Result", "Results", "Finding", "Findings", "Experiment", "Experiments", "Evaluation"])(
    "requires mainFindings for %s",
    (title) => {
      expect(validateOverviewCompleteness(paperWithSection(title), emptyOverview)).toEqual([
        expect.objectContaining({ code: "EMPTY_REQUIRED_FIELD", path: "mainFindings" })
      ]);
    }
  );

  it.each(["Limitation", "Limitations"])("requires limitations for %s", (title) => {
    expect(validateOverviewCompleteness(paperWithSection(title), emptyOverview)).toEqual([
      expect.objectContaining({ code: "EMPTY_REQUIRED_FIELD", path: "limitations" })
    ]);
  });

  it("activates both requirements for a combined Methods and Results section", () => {
    expect(
      validateOverviewCompleteness(paperWithSection("Methods and Results"), emptyOverview)
    ).toEqual([
      expect.objectContaining({ path: "methodSummary" }),
      expect.objectContaining({ path: "mainFindings" })
    ]);
  });

  it("falls back to a mixed-case section title when normalizedTitle is absent", () => {
    const paper = paperWithSection("MeThOdS");
    delete paper.sections[0].normalizedTitle;

    expect(validateOverviewCompleteness(paper, emptyOverview)).toEqual([
      expect.objectContaining({ code: "EMPTY_REQUIRED_FIELD", path: "methodSummary" })
    ]);
  });

  it("ignores a named section whose referenced non-heading content is only whitespace", () => {
    expect(
      validateOverviewCompleteness(paperWithSection("Methods", " \t\n"), emptyOverview)
    ).toEqual([]);
  });

  it("does not require output for a heading-only or unrelated section", () => {
    expect(validateOverviewCompleteness(paperWithSection("Methods", ""), emptyOverview)).toEqual(
      []
    );
    expect(validateOverviewCompleteness(paperWithSection("Introduction"), emptyOverview)).toEqual(
      []
    );
  });
});
