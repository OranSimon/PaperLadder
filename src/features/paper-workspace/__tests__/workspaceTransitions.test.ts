import { describe, expect, it } from "vitest";
import type {
  InquiryAnswer,
  InquiryNode,
  KnowledgeCandidate,
  LearningInquiry
} from "@/modules/inquiry/types";
import type { SourceAnchor } from "@/modules/paper-analysis/types";
import {
  captureKnowledge,
  createInquiryRecord,
  createSourceAnchor,
  insertInquiryFollowUp
} from "../workspaceTransitions";
import type { WorkspaceState } from "../workspaceTypes";

const source: SourceAnchor = {
  paperId: "paper_1",
  sectionId: "section_1",
  blockId: "block_1",
  startOffset: 0,
  endOffset: 9,
  selectedText: "Attention"
};

const answer: InquiryAnswer = {
  summary: "Recurrence is removed.",
  reasoningChain: ["Each token can be processed together."],
  involvedConcepts: ["Attention"],
  supportingSources: [source],
  suggestedFollowUps: [],
  source
};

const childNode: InquiryNode = {
  id: "node_child",
  question: "What replaces recurrence?",
  type: "mechanism",
  answer,
  source,
  children: []
};

const rootInquiry: LearningInquiry = {
  id: "inquiry_1",
  originalQuestion: "Why remove recurrence?",
  type: "logic",
  source,
  answer,
  tree: {
    id: "node_root",
    question: "Why remove recurrence?",
    type: "logic",
    answer,
    source,
    children: [childNode]
  },
  resolution: "open"
};

const followUpNode: InquiryNode = {
  id: "node_follow_up",
  question: "How does that improve training?",
  type: "application",
  answer,
  source,
  children: []
};

const candidate: KnowledgeCandidate = {
  id: "knowledge_1",
  inquiryId: "inquiry_1",
  type: "paper_specific_insight",
  title: "Parallel token processing",
  source,
  question: "Why remove recurrence?",
  reasoningChain: answer.reasoningChain,
  relatedConcepts: answer.involvedConcepts
};

describe("workspace transitions", () => {
  it("creates a structured anchor from a stable block selection", () => {
    expect(
      createSourceAnchor({
        paperId: "paper_1",
        sectionId: "section_1",
        blockId: "block_1",
        blockText: "Attention removes recurrence.",
        startOffset: 0,
        endOffset: 9
      })
    ).toEqual(source);
  });

  it("preserves an optional origin when creating an anchor", () => {
    expect(
      createSourceAnchor({
        paperId: "paper_1",
        sectionId: "section_1",
        blockId: "block_1",
        blockText: "Attention removes recurrence.",
        startOffset: 10,
        endOffset: 28,
        originId: "claim_1"
      })
    ).toMatchObject({ selectedText: "removes recurrence", originId: "claim_1" });
  });

  it("rejects selections whose offsets are reversed", () => {
    expect(() =>
      createSourceAnchor({
        paperId: "paper_1",
        sectionId: "section_1",
        blockId: "block_1",
        blockText: "Attention removes recurrence.",
        startOffset: 9,
        endOffset: 0
      })
    ).toThrow("startOffset must not exceed endOffset");
  });

  it("creates inquiry history with only a root node", () => {
    expect(
      createInquiryRecord({
        inquiryId: "inquiry_1",
        nodeId: "node_root",
        question: "Why remove recurrence?",
        type: "logic",
        source,
        answer
      })
    ).toEqual({
      id: "inquiry_1",
      originalQuestion: "Why remove recurrence?",
      type: "logic",
      source,
      answer,
      tree: {
        id: "node_root",
        question: "Why remove recurrence?",
        type: "logic",
        answer,
        source,
        children: []
      },
      resolution: "open"
    });
  });

  it("inserts an explicit follow-up under the selected recursive node", () => {
    const updated = insertInquiryFollowUp([rootInquiry], "inquiry_1", "node_child", followUpNode);

    expect(updated[0].tree.children[0].children[0].id).toBe("node_follow_up");
    expect(rootInquiry.tree.children[0].children).toEqual([]);
    expect(updated[0]).not.toBe(rootInquiry);
    expect(updated[0].tree).not.toBe(rootInquiry.tree);
  });

  it("leaves inquiry history unchanged when the parent is absent", () => {
    const inquiries = [rootInquiry];

    expect(insertInquiryFollowUp(inquiries, "inquiry_1", "node_missing", followUpNode)).toBe(
      inquiries
    );
  });

  it("captures knowledge and marks its inquiry saved", () => {
    const stateWithInquiry: WorkspaceState = {
      mode: "workspace",
      status: "ready",
      paperText: "Attention removes recurrence.",
      analysis: null,
      analysisSource: null,
      retryingAnalysisStage: null,
      activeSectionId: "section_1",
      activeTab: "overview",
      annotationVisibility: { concept: true, claim: true, evidence: true },
      selectedAnalysisItemId: null,
      selectedSourceAnchor: source,
      sidebarMode: "inquiry",
      activeInquiryId: "inquiry_1",
      inquiries: [rootInquiry],
      knowledgeCandidates: [],
      pendingInquiry: null,
      error: null
    };
    const updated = captureKnowledge(stateWithInquiry, candidate);

    expect(updated.knowledgeCandidates).toEqual([candidate]);
    expect(updated.inquiries[0].savedKnowledgeId).toBe(candidate.id);
    expect(stateWithInquiry.knowledgeCandidates).toEqual([]);
    expect(rootInquiry.savedKnowledgeId).toBeUndefined();
  });
});
