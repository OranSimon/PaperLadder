import { describe, expect, it } from "vitest";
import type { InquiryAnswer, KnowledgeCandidate, LearningInquiry } from "@/modules/inquiry/types";
import type {
  AnalysisStagePatch,
  PaperAnalysis,
  SourceAnchor
} from "@/modules/paper-analysis/types";
import type { PaperAnalysisSource } from "@/modules/paper-ingestion/analysisSource";
import { initialWorkspaceState, workspaceReducer } from "../workspaceReducer";
import {
  createPaperSectionViewModels,
  selectRetryableAnalysisStages
} from "../workspaceViewModels";

const source: SourceAnchor = {
  paperId: "paper_1",
  sectionId: "section_1",
  blockId: "block_1",
  startOffset: 0,
  endOffset: 9,
  selectedText: "Attention"
};

const analysisSource: PaperAnalysisSource = {
  kind: "raw_text",
  text: "Paper source text with enough detail for a grounded analysis request."
};

const analysis: PaperAnalysis = {
  id: "analysis_1",
  paperId: "paper_1",
  document: {
    id: "paper_1",
    title: "Attention Paper",
    sections: [
      {
        id: "section_1",
        paperId: "paper_1",
        title: "Abstract",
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
        text: "Attention removes recurrence."
      }
    ],
    parseWarnings: [],
    createdAt: "2026-01-01T00:00:00.000Z"
  },
  overview: {
    objective: {
      id: "objective_1",
      text: "Summary",
      provenance: { sourceAnchors: [source], basis: "explicit_statement", confidence: 1 }
    },
    researchQuestion: {
      id: "question_1",
      text: "Summary",
      provenance: { sourceAnchors: [source], basis: "explicit_statement", confidence: 1 }
    },
    coreContributions: [],
    methodSummary: [],
    mainFindings: [],
    limitations: []
  },
  concepts: [
    {
      id: "concept_1",
      canonicalName: "Attention",
      aliases: [],
      category: "core_concept",
      paperSpecificDescription: "A token interaction mechanism.",
      importance: "high",
      provenance: { sourceAnchors: [source], basis: "explicit_statement", confidence: 1 }
    }
  ],
  argumentNodes: [
    {
      id: "claim_1",
      kind: "claim",
      statement: "Attention removes recurrence.",
      provenance: { sourceAnchors: [source], basis: "explicit_statement", confidence: 1 }
    }
  ],
  argumentRelations: [],
  annotations: [],
  metadata: {
    provider: "mock",
    model: "mock",
    generatedAt: "2026-01-01T00:00:00.000Z",
    pipelineVersion: "test",
    promptVersions: { overview: "test", concepts: "test", arguments: "test" }
  },
  stageStatuses: [
    { stage: "structure", status: "completed" },
    { stage: "overview", status: "completed" },
    { stage: "concepts", status: "completed" },
    { stage: "arguments", status: "failed", message: "Arguments failed.", retryable: true }
  ],
  validationWarnings: []
};

const argumentPatch: AnalysisStagePatch = {
  stage: "arguments",
  paperId: "paper_1",
  argumentNodes: [
    {
      id: "claim_retry",
      kind: "claim",
      statement: "Validated attention claims remain grounded.",
      provenance: { sourceAnchors: [source], basis: "model_inference", confidence: 0.8 }
    }
  ],
  argumentRelations: [],
  annotations: [],
  warnings: [],
  status: { stage: "arguments", status: "completed" },
  metadata: {
    provider: "mock",
    model: "mock",
    generatedAt: "2026-01-02T00:00:00.000Z",
    durationMs: 15,
    promptVersion: "arguments-retry"
  }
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
  it("builds canonical section view models with grounded item counts", () => {
    expect(createPaperSectionViewModels(analysis)).toEqual([
      {
        ...analysis.document.sections[0],
        blocks: analysis.document.blocks,
        conceptCount: 1,
        claimCount: 1
      }
    ]);
  });

  it("starts a retry without discarding successful or failed-stage data", () => {
    const ready = workspaceReducer(initialWorkspaceState, {
      type: "analysisSucceeded",
      analysis,
      source: analysisSource
    });
    const retrying = workspaceReducer(ready, {
      type: "analysisStageRetryStarted",
      stage: "arguments"
    });

    expect(retrying).toMatchObject({
      mode: "workspace",
      status: "ready",
      retryingAnalysisStage: "arguments",
      analysis: {
        overview: analysis.overview,
        concepts: analysis.concepts,
        argumentNodes: analysis.argumentNodes,
        stageStatuses: expect.arrayContaining([
          { stage: "overview", status: "completed" },
          { stage: "concepts", status: "completed" },
          { stage: "arguments", status: "running" }
        ])
      }
    });
  });

  it("merges a successful retry into only the requested stage", () => {
    const ready = workspaceReducer(initialWorkspaceState, {
      type: "analysisSucceeded",
      analysis,
      source: analysisSource
    });
    const retrying = workspaceReducer(ready, {
      type: "analysisStageRetryStarted",
      stage: "arguments"
    });
    const retried = workspaceReducer(retrying, {
      type: "analysisStageRetrySucceeded",
      patch: argumentPatch
    });

    expect(retried.retryingAnalysisStage).toBeNull();
    expect(retried.analysis?.overview).toEqual(analysis.overview);
    expect(retried.analysis?.concepts).toEqual(analysis.concepts);
    expect(retried.analysis?.argumentNodes).toEqual(argumentPatch.argumentNodes);
    expect(retried.analysis?.stageStatuses).toContainEqual({
      stage: "arguments",
      status: "completed"
    });
  });

  it("keeps all accepted data when a retry fails and exposes only that retryable stage", () => {
    const ready = workspaceReducer(initialWorkspaceState, {
      type: "analysisSucceeded",
      analysis,
      source: analysisSource
    });
    const retrying = workspaceReducer(ready, {
      type: "analysisStageRetryStarted",
      stage: "arguments"
    });
    const failed = workspaceReducer(retrying, {
      type: "analysisStageRetryFailed",
      stage: "arguments",
      message: "Argument analysis could not be completed."
    });

    expect(failed).toMatchObject({
      mode: "workspace",
      status: "ready",
      retryingAnalysisStage: null,
      analysis: {
        overview: analysis.overview,
        concepts: analysis.concepts,
        argumentNodes: analysis.argumentNodes,
        stageStatuses: expect.arrayContaining([
          {
            stage: "arguments",
            status: "failed",
            message: "Argument analysis could not be completed.",
            retryable: true
          }
        ])
      }
    });
    expect(selectRetryableAnalysisStages(failed)).toEqual(["arguments"]);
  });

  it("moves an analysis selection into its stable paper context", () => {
    const analyzed = workspaceReducer(initialWorkspaceState, {
      type: "analysisSucceeded",
      analysis,
      source: analysisSource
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
      selectedText: "Convolutions preserve locality."
    };
    const newAnalysis: PaperAnalysis = {
      ...analysis,
      id: "analysis_2",
      paperId: "paper_2",
      document: {
        ...analysis.document,
        id: "paper_2",
        sections: [
          {
            id: "section_2",
            paperId: "paper_2",
            title: "Introduction",
            order: 0,
            level: 1,
            blockIds: ["block_2"]
          }
        ],
        blocks: [
          {
            id: "block_2",
            paperId: "paper_2",
            sectionId: "section_2",
            order: 0,
            kind: "paragraph",
            text: "Convolutions preserve locality."
          }
        ]
      },
      overview: {
        ...analysis.overview!,
        researchQuestion: {
          ...analysis.overview!.researchQuestion,
          provenance: {
            ...analysis.overview!.researchQuestion.provenance,
            sourceAnchors: [newSource]
          }
        }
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
      analysis: newAnalysis,
      source: analysisSource
    });

    expect(analyzed).toMatchObject({
      mode: "workspace",
      status: "ready",
      analysis: newAnalysis,
      analysisSource,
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

  it("stores the exact source used by a successful analysis", () => {
    const analyzed = workspaceReducer(initialWorkspaceState, {
      type: "analysisSucceeded",
      analysis,
      source: analysisSource
    });

    expect(analyzed.analysisSource).toBe(analysisSource);
  });

  it("clears an import-mode raw-text source on edits but preserves an open workspace source", () => {
    const importState = { ...initialWorkspaceState, analysisSource };
    const workspaceState = {
      ...initialWorkspaceState,
      mode: "workspace" as const,
      status: "ready" as const,
      analysis,
      analysisSource
    };

    expect(
      workspaceReducer(importState, { type: "paperTextChanged", value: "replacement" })
        .analysisSource
    ).toBeNull();
    expect(
      workspaceReducer(workspaceState, { type: "paperTextChanged", value: "draft replacement" })
        .analysisSource
    ).toBe(analysisSource);
  });

  it("marks the matching inquiry when knowledge is saved", () => {
    const state = { ...initialWorkspaceState, inquiries: [inquiry] };
    const saved = workspaceReducer(state, { type: "knowledgeSaved", candidate });

    expect(saved.knowledgeCandidates).toEqual([candidate]);
    expect(saved.inquiries[0].savedKnowledgeId).toBe("knowledge_1");
    expect(inquiry.savedKnowledgeId).toBeUndefined();
  });
});
