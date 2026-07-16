import { describe, expect, it } from "vitest";
import { paperIngestionInputSchema } from "../schemas";
import { RawTextIngestionService } from "../rawTextIngestionService";

const paperText = `Grounded Retrieval

Abstract
We study grounded retrieval with explicit citations.

1 Introduction
Retrieval systems should cite their evidence.

2 Method
score(q, d) = q · d

The method ranks documents with vector similarity.

References
[1] A synthetic reference.`;

describe("paper ingestion", () => {
  it("rejects blank raw text", () => {
    expect(() => paperIngestionInputSchema.parse({ kind: "raw_text", text: "   " })).toThrow();
  });

  it("structures raw text deterministically without dropping input lines", async () => {
    const firstPaper = await new RawTextIngestionService().ingest({
      kind: "raw_text",
      text: paperText
    });
    const secondPaper = await new RawTextIngestionService().ingest({
      kind: "raw_text",
      text: paperText
    });

    expect(secondPaper.id).toBe(firstPaper.id);
    expect(secondPaper.sections.map((section) => section.id)).toEqual(
      firstPaper.sections.map((section) => section.id)
    );
    expect(secondPaper.blocks.map((block) => block.id)).toEqual(
      firstPaper.blocks.map((block) => block.id)
    );
    expect(firstPaper.sections.map((section) => section.title)).toEqual([
      "Abstract",
      "Introduction",
      "Method",
      "References"
    ]);
    expect(firstPaper.blocks).toContainEqual(
      expect.objectContaining({ kind: "formula", text: "score(q, d) = q · d" })
    );
    expect(firstPaper.blocks).toContainEqual(
      expect.objectContaining({ kind: "reference", text: "[1] A synthetic reference." })
    );

    const retainedText = [firstPaper.title, ...firstPaper.blocks.map((block) => block.text)];
    for (const line of paperText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)) {
      expect(retainedText).toContain(line);
    }
  });

  it("uses a fallback section without dropping unstructured text", async () => {
    const paper = await new RawTextIngestionService().ingest({
      kind: "raw_text",
      text: "One uninterrupted synthetic research paragraph with enough detail to analyze."
    });
    expect(paper.sections).toHaveLength(1);
    expect(paper.parseWarnings.map((warning) => warning.code)).toContain("FALLBACK_SECTION");
    expect(paper.blocks.map((block) => block.text).join(" ")).toContain("uninterrupted synthetic");
  });

  it("does not mistake titleless section content for a paper title", async () => {
    const paper = await new RawTextIngestionService().ingest({
      kind: "raw_text",
      text: "Abstract\nGrounded retrieval without terminal punctuation"
    });

    expect(paper.title).toBe("Untitled Research Paper");
    expect(paper.blocks.map((block) => block.text)).toContain(
      "Grounded retrieval without terminal punctuation"
    );
  });

  it("classifies a standalone simple equation as a formula", async () => {
    const paper = await new RawTextIngestionService().ingest({
      kind: "raw_text",
      text: "Simple Equations\n\nMethod\n\nx = y"
    });

    expect(paper.blocks).toContainEqual(
      expect.objectContaining({ kind: "formula", text: "x = y" })
    );
  });

  it.each(["x = 1", "loss = 0.5", "total = x + 2", "x * y >= 2"])(
    "classifies %s as a standalone formula",
    async (equation) => {
      const paper = await new RawTextIngestionService().ingest({
        kind: "raw_text",
        text: `Equation Grammar\n\nMethod\n\n${equation}`
      });

      expect(paper.blocks).toContainEqual(
        expect.objectContaining({ kind: "formula", text: equation })
      );
    }
  );

  it("does not classify ordinary prose containing an equals sign as a formula", async () => {
    const prose = "The method (baseline) = an ordinary prose description.";
    const paper = await new RawTextIngestionService().ingest({
      kind: "raw_text",
      text: `Prose Equality\n\nMethod\n\n${prose}`
    });

    expect(paper.blocks).toContainEqual(
      expect.objectContaining({ kind: "paragraph", text: prose })
    );
  });

  it("reports one fallback warning for title-only input", async () => {
    const paper = await new RawTextIngestionService().ingest({
      kind: "raw_text",
      text: "A Sparse Research Paper"
    });

    expect(
      paper.parseWarnings.filter((warning) => warning.code === "FALLBACK_SECTION")
    ).toHaveLength(1);
  });
});
