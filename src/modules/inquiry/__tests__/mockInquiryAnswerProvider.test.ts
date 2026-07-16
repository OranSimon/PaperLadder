import { describe, expect, it } from "vitest";
import { MockInquiryAnswerProvider } from "../mockInquiryAnswerProvider";
import type { InquiryAnswerInput } from "../types";

describe("MockInquiryAnswerProvider", () => {
  it("answers with the supplied source context and non-inserting suggestions", async () => {
    const input = {
      question: "Why does removing recurrence improve parallelization?",
      type: "logic",
      source: {
        paperId: "paper_1",
        sectionId: "section_1",
        blockId: "block_1",
        selectedText: "The model removes recurrence."
      },
      analysis: { paperId: "paper_1" }
    } as InquiryAnswerInput;

    const answer = await new MockInquiryAnswerProvider().answer(input);

    expect(answer.source).toEqual(input.source);
    expect(answer.reasoningChain.length).toBeGreaterThan(1);
    expect(answer.supportingSources[0].blockId).toBe("block_1");
    expect(answer.suggestedFollowUps.length).toBeGreaterThan(0);
  });
});
