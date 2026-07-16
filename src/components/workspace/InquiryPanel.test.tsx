import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { InquiryAnswer, LearningInquiry } from "@/modules/inquiry/types";
import type { SourceAnchor } from "@/modules/paper-analysis/types";
import { InquiryPanel } from "./InquiryPanel";

const source: SourceAnchor = {
  paperId: "paper_1",
  sectionId: "section_1",
  blockId: "block_1",
  selectedText: "Attention"
};

const answer: InquiryAnswer = {
  summary: "Answer",
  reasoningChain: ["Reason"],
  involvedConcepts: ["Attention"],
  supportingSources: [source],
  suggestedFollowUps: [],
  source
};

function inquiry(id: string, nodeId: string): LearningInquiry {
  return {
    id,
    originalQuestion: `${id} question`,
    type: "freeform",
    source,
    answer,
    tree: {
      id: nodeId,
      question: `${id} question`,
      type: "freeform",
      source,
      answer,
      children: []
    },
    resolution: "open"
  };
}

const sections = [
  {
    id: "section_1",
    paperId: "paper_1",
    title: "Method",
    order: 0,
    level: 1,
    blockIds: ["block_1"],
    blocks: [
      {
        id: "block_1",
        paperId: "paper_1",
        sectionId: "section_1",
        order: 0,
        kind: "paragraph" as const,
        text: "Attention"
      }
    ],
    conceptCount: 1,
    claimCount: 1
  }
];

describe("InquiryPanel", () => {
  it("resets its follow-up parent when the active inquiry changes", async () => {
    const submitFollowUp = vi.fn().mockResolvedValue(true);
    const props = {
      sections,
      closeInquiry: vi.fn(),
      focusSource: vi.fn(),
      submitFollowUp,
      saveKnowledge: vi.fn(),
      status: "ready" as const,
      error: null,
      pendingInquiry: null,
      retryInquiry: vi.fn().mockResolvedValue(true)
    };
    const first = inquiry("inquiry_1", "node_1");
    const { rerender } = render(<InquiryPanel inquiry={first} {...props} />);
    rerender(<InquiryPanel inquiry={inquiry("inquiry_2", "node_2")} {...props} />);

    fireEvent.change(screen.getByLabelText("Follow-up question"), {
      target: { value: "New follow-up" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit follow-up" }));

    await waitFor(() =>
      expect(submitFollowUp).toHaveBeenCalledWith(
        "inquiry_2",
        "node_2",
        "New follow-up",
        "freeform",
        source
      )
    );
  });

  it("keeps a failed follow-up draft visible and clears it after retry succeeds", async () => {
    const retryInquiry = vi.fn().mockResolvedValue(true);
    const current = inquiry("inquiry_1", "node_1");
    render(
      <InquiryPanel
        inquiry={current}
        sections={sections}
        closeInquiry={vi.fn()}
        focusSource={vi.fn()}
        submitFollowUp={vi.fn().mockResolvedValue(false)}
        saveKnowledge={vi.fn()}
        status="error"
        error="Follow-up failed"
        pendingInquiry={{
          kind: "followUp",
          inquiryId: current.id,
          parentNodeId: current.tree.id,
          question: "Still here",
          type: "freeform",
          source
        }}
        retryInquiry={retryInquiry}
      />
    );

    fireEvent.change(screen.getByLabelText("Follow-up question"), {
      target: { value: "Still here" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit follow-up" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Follow-up failed");
    expect(screen.getByLabelText("Follow-up question")).toHaveValue("Still here");

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByDisplayValue("");
    expect(retryInquiry).toHaveBeenCalledTimes(1);
  });
});
