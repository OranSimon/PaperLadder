import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PaperAnalysis, SourceAnchor } from "@/modules/paper-analysis/types";
import { AnalysisSidebar } from "./AnalysisSidebar";

const source: SourceAnchor = {
  paperId: "paper_1",
  sectionId: "section_1",
  blockId: "block_1",
  quote: "Attention"
};

const analysis: PaperAnalysis = {
  id: "analysis_1",
  paperId: "paper_1",
  document: {
    id: "document_1",
    title: "Paper",
    authors: [],
    year: 2026,
    venue: "Test",
    sections: [
      {
        id: "section_1",
        title: "Method",
        blocks: [{ id: "block_1", kind: "paragraph", text: "Attention" }],
        conceptCount: 0,
        claimCount: 0
      }
    ]
  },
  overview: {
    researchQuestion: { id: "question", label: "Question", summary: "Summary", source },
    contributions: [],
    method: { id: "method", label: "Method", summary: "Summary", source },
    findings: [],
    limitations: []
  },
  arguments: [],
  concepts: [],
  annotations: []
};

describe("AnalysisSidebar", () => {
  it("renders a failed root inquiry visibly and exposes retry", () => {
    const retryInquiry = vi.fn().mockResolvedValue(true);
    render(
      <AnalysisSidebar
        analysis={analysis}
        sidebarMode="inquiry"
        activeInquiry={null}
        activeTab="overview"
        selectedItemId={null}
        interactions={[]}
        knowledgeCandidates={[]}
        selectTab={vi.fn()}
        selectAnalysisItem={vi.fn()}
        startInquiry={vi.fn().mockResolvedValue(true)}
        reopenInquiry={vi.fn()}
        closeInquiry={vi.fn()}
        focusSource={vi.fn()}
        submitFollowUp={vi.fn().mockResolvedValue(true)}
        saveKnowledge={vi.fn()}
        status="error"
        error="Answer service unavailable"
        pendingInquiry={{
          kind: "root",
          question: "Why?",
          type: "logic",
          source
        }}
        retryInquiry={retryInquiry}
      />
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Answer service unavailable");
    expect(screen.getByText("Why?")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(retryInquiry).toHaveBeenCalledTimes(1);
  });
});
