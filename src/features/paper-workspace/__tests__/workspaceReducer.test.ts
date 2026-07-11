import { describe, expect, it } from "vitest";
import type { InquiryAnswer, KnowledgeCandidate, LearningInquiry } from "@/modules/inquiry/types";
import type { PaperAnalysis, SourceAnchor } from "@/modules/paper-analysis/types";
import { initialWorkspaceState, workspaceReducer } from "../workspaceReducer";

const source: SourceAnchor = {
  paperId: "paper_1",
  sectionId: "section_1",
  blockId: "block_1",
  startOffset: 0,
  endOffset: 9,
  quote: "Attention"
};

const analysis: PaperAnalysis = {
  id: "analysis_1",
  paperId: "paper_1",
  document: {
    id: "document_1",
    title: "Attention Paper",
    authors: [],
    year: 2026,
    venue: "Test",
    sections: [
      {
        id: "section_1",
        title: "Abstract",
        blocks: [{ id: "block_1", kind: "paragraph", text: "Attention removes recurrence." }],
        conceptCount: 1,
        claimCount: 1
      }
    ]
  },
  overview: {
    researchQuestion: { id: "question_1", label: "Question", summary: "Summary", source },
    contributions: [],
    method: { id: "method_1", label: "Method", summary: "Summary", source },
    findings: [],
    limitations: []
  },
  arguments: [],
  concepts: [],
  annotations: []
};

const answer: InquiryAnswer = {
  summary: "It enables parallel processing.",
  reasoningChain: ["Tokens need not wait for previous hidden states."],
  involvedConcepts: ["Attention"],
  supportingSources: [source],
  suggestedFollowUps: [],
  source
};

const inquiry: LearningInquiry = {
  id: "inquiry_1",
  originalQuestion: "Why remove recurrence?",
  type: "logic",
  source,
  answer,
  tree: {
    id: "node_1",
    question: "Why remove recurrence?",
    type: "logic",
    answer,
    source,
    children: []
  },
  resolution: "open"
};

const candidate: KnowledgeCandidate = {
  id: "knowledge_1",
  inquiryId: "inquiry_1",
  type: "paper_specific_insight",
  title: "Parallel processing",
  source,
  question: inquiry.originalQuestion,
  reasoningChain: answer.reasoningChain,
  relatedConcepts: answer.involvedConcepts
};

describe("workspaceReducer", () => {
  it("moves an analysis selection into its stable paper context", () => {
    const analyzed = workspaceReducer(initialWorkspaceState, {
      type: "analysisSucceeded",
      analysis
    });
    const selected = workspaceReducer(analyzed, {
      type: "analysisItemSelected",
      itemId: "claim_1",
      tab: "arguments",
      source
    });

    expect(selected).toMatchObject({
      mode: "workspace",
      status: "ready",
      analysis,
      activeSectionId: "section_1",
      activeTab: "arguments",
      selectedAnalysisItemId: "claim_1",
      selectedSourceAnchor: source,
      sidebarMode: "analysis"
    });
  });

  it("records opened inquiries in history and makes them active", () => {
    const opened = workspaceReducer(initialWorkspaceState, {
      type: "inquiryOpened",
      inquiry
    });

    expect(opened.inquiries).toEqual([inquiry]);
    expect(opened).toMatchObject({
      status: "ready",
      sidebarMode: "inquiry",
      activeInquiryId: "inquiry_1",
      selectedSourceAnchor: source,
      activeSectionId: "section_1"
    });
    expect(initialWorkspaceState.inquiries).toEqual([]);
  });

  it("clears the active inquiry when an analysis item is selected", () => {
    const opened = workspaceReducer(initialWorkspaceState, {
      type: "inquiryOpened",
      inquiry
    });
    const selected = workspaceReducer(opened, {
      type: "analysisItemSelected",
      itemId: "claim_1",
      tab: "arguments",
      source
    });

    expect(selected.sidebarMode).toBe("analysis");
    expect(selected.activeInquiryId).toBeNull();
  });

  it("cancels pending inquiry recovery when returning to analysis", () => {
    const pending = {
      ...initialWorkspaceState,
      mode: "workspace" as const,
      status: "error" as const,
      analysis,
      sidebarMode: "inquiry" as const,
      pendingInquiry: {
        kind: "root" as const,
        question: "Why?",
        type: "logic" as const,
        source
      },
      error: "Answer failed"
    };

    const closed = workspaceReducer(pending, { type: "inquiryClosed" });
    const selected = workspaceReducer(pending, {
      type: "analysisItemSelected",
      itemId: "claim_1",
      tab: "arguments",
      source
    });

    expect(closed).toMatchObject({
      status: "ready",
      sidebarMode: "analysis",
      pendingInquiry: null,
      error: null
    });
    expect(selected).toMatchObject({
      status: "ready",
      sidebarMode: "analysis",
      pendingInquiry: null,
      error: null
    });
  });

  it("resets paper-scoped state when analysis succeeds for a new paper", () => {
    const newSource: SourceAnchor = {
      paperId: "paper_2",
      sectionId: "section_2",
      blockId: "block_2",
      quote: "Convolutions preserve locality."
    };
    const newAnalysis: PaperAnalysis = {
      ...analysis,
      id: "analysis_2",
      paperId: "paper_2",
      document: {
        ...analysis.document,
        id: "document_2",
        sections: [
          {
            id: "section_2",
            title: "Introduction",
            blocks: [{ id: "block_2", kind: "paragraph", text: "Convolutions preserve locality." }],
            conceptCount: 1,
            claimCount: 1
          }
        ]
      },
      overview: {
        ...analysis.overview,
        researchQuestion: { ...analysis.overview.researchQuestion, source: newSource },
        method: { ...analysis.overview.method, source: newSource }
      }
    };
    const previousPaperState = {
      ...initialWorkspaceState,
      mode: "workspace" as const,
      status: "ready" as const,
      analysis,
      activeSectionId: "section_1",
      activeTab: "arguments" as const,
      annotationVisibility: { concept: false, claim: false, evidence: false },
      selectedAnalysisItemId: "claim_1",
      selectedSourceAnchor: source,
      sidebarMode: "inquiry" as const,
      activeInquiryId: inquiry.id,
      inquiries: [inquiry],
      knowledgeCandidates: [candidate],
      error: "stale error"
    };

    const analyzed = workspaceReducer(previousPaperState, {
      type: "analysisSucceeded",
      analysis: newAnalysis
    });

    expect(analyzed).toMatchObject({
      mode: "workspace",
      status: "ready",
      analysis: newAnalysis,
      activeSectionId: "section_2",
      activeTab: "overview",
      annotationVisibility: { concept: true, claim: true, evidence: true },
      selectedAnalysisItemId: null,
      selectedSourceAnchor: null,
      sidebarMode: "analysis",
      activeInquiryId: null,
      inquiries: [],
      knowledgeCandidates: [],
      error: null
    });
  });

  it("marks the matching inquiry when knowledge is saved", () => {
    const state = { ...initialWorkspaceState, inquiries: [inquiry] };
    const saved = workspaceReducer(state, { type: "knowledgeSaved", candidate });

    expect(saved.knowledgeCandidates).toEqual([candidate]);
    expect(saved.inquiries[0].savedKnowledgeId).toBe("knowledge_1");
    expect(inquiry.savedKnowledgeId).toBeUndefined();
  });
});
