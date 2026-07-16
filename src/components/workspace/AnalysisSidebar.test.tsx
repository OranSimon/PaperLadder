import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PaperAnalysis, SourceAnchor } from "@/modules/paper-analysis/types";
import { createPaperSectionViewModels } from "@/features/paper-workspace/workspaceViewModels";
import { AnalysisSidebar } from "./AnalysisSidebar";

const source: SourceAnchor = {
  paperId: "paper_1",
  sectionId: "section_1",
  blockId: "block_1",
  selectedText: "Attention"
};

const analysis: PaperAnalysis = {
  id: "analysis_1",
  paperId: "paper_1",
  document: {
    id: "paper_1",
    title: "Paper",
    sections: [
      {
        id: "section_1",
        paperId: "paper_1",
        title: "Method",
        order: 0,
        level: 1,
        blockIds: ["block_1"]
      }
    ],
    blocks: [
      {
        id: "block_1",
        paperId: "paper_1",
        sectionId: "section_1",
        order: 0,
        kind: "paragraph",
        text: "Attention"
      }
    ],
    parseWarnings: [],
    createdAt: "2026-01-01T00:00:00.000Z"
  },
  overview: {
    objective: {
      id: "objective",
      text: "Summary",
      provenance: { sourceAnchors: [source], basis: "explicit_statement", confidence: 1 }
    },
    researchQuestion: {
      id: "question",
      text: "Summary",
      provenance: { sourceAnchors: [source], basis: "explicit_statement", confidence: 1 }
    },
    coreContributions: [],
    methodSummary: [],
    mainFindings: [],
    limitations: []
  },
  concepts: [],
  argumentNodes: [],
  argumentRelations: [],
  annotations: [],
  metadata: {
    provider: "mock",
    model: "mock",
    generatedAt: "2026-01-01T00:00:00.000Z",
    pipelineVersion: "test",
    promptVersions: { overview: "test", concepts: "test", arguments: "test" }
  },
  stageStatuses: [],
  validationWarnings: []
};

describe("AnalysisSidebar", () => {
  it("renders a failed root inquiry visibly and exposes retry", () => {
    const retryInquiry = vi.fn().mockResolvedValue(true);
    render(
      <AnalysisSidebar
        analysis={analysis}
        sections={createPaperSectionViewModels(analysis)}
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
        retryingAnalysisStage={null}
        retryAnalysisStage={vi.fn().mockResolvedValue(true)}
      />
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Answer service unavailable");
    expect(screen.getByText("Why?")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(retryInquiry).toHaveBeenCalledTimes(1);
  });

  it("shows the active failed stage above its retained panel and retries only that stage", () => {
    const retryAnalysisStage = vi.fn().mockResolvedValue(true);
    const partialAnalysis: PaperAnalysis = {
      ...analysis,
      argumentNodes: [
        {
          id: "claim_1",
          kind: "claim",
          statement: "A retained partial claim.",
          provenance: { sourceAnchors: [source], basis: "explicit_statement", confidence: 0.8 }
        }
      ],
      stageStatuses: [
        { stage: "overview", status: "completed" },
        { stage: "concepts", status: "completed" },
        {
          stage: "arguments",
          status: "failed",
          message: "Argument output could not be grounded.",
          retryable: true
        }
      ]
    };

    render(
      <AnalysisSidebar
        analysis={partialAnalysis}
        sections={createPaperSectionViewModels(partialAnalysis)}
        sidebarMode="analysis"
        activeInquiry={null}
        activeTab="arguments"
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
        status="ready"
        error={null}
        pendingInquiry={null}
        retryInquiry={vi.fn().mockResolvedValue(true)}
        retryingAnalysisStage={null}
        retryAnalysisStage={retryAnalysisStage}
      />
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Argument output could not be grounded.");
    expect(screen.getByText("A retained partial claim.")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Retry Arguments" }));
    expect(retryAnalysisStage).toHaveBeenCalledWith("arguments");
  });
});
