import { describe, expect, it } from "vitest";
import { sourceSpanSchema } from "../schemas";

describe("paper structure schemas", () => {
  it("rejects source spans whose endOffset is before startOffset", () => {
    const result = sourceSpanSchema.safeParse({
      sectionId: "section_1",
      paragraphIndex: 0,
      startOffset: 12,
      endOffset: 4
    });

    expect(result.success).toBe(false);
  });
});
