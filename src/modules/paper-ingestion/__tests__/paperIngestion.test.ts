import { describe, expect, it } from "vitest";
import { paperIngestionInputSchema } from "../schemas";
import { MockRawTextIngestionService } from "../mockRawTextIngestionService";

describe("paper ingestion", () => {
  it("rejects blank raw text", () => {
    expect(() => paperIngestionInputSchema.parse({ kind: "raw_text", text: "   " })).toThrow();
  });

  it("turns raw text into a paper structure with source spans", async () => {
    const service = new MockRawTextIngestionService();
    const paper = await service.ingest({
      kind: "raw_text",
      text: "Abstract\n\nTransformers use attention.\n\nMethod\n\nEmbeddings support retrieval."
    });

    expect(paper.title).toBe("Untitled Research Paper");
    expect(paper.sections).toHaveLength(2);
    expect(paper.sections[0]?.sourceSpan.sectionId).toBe(paper.sections[0]?.id);
  });
});
