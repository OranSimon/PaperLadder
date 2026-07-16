import type {
  InquiryAnswer,
  InquiryNode,
  InquiryType,
  KnowledgeCandidate,
  LearningInquiry
} from "@/modules/inquiry/types";
import type {
  AnalysisStageStatus,
  PaperAnalysis,
  RetryableAnalysisStage,
  SourceAnchor
} from "@/modules/paper-analysis/types";
import type { AnalysisTab, WorkspaceState } from "./workspaceTypes";

export interface SourceSelectionInput {
  paperId: string;
  sectionId: string;
  blockId: string;
  blockText: string;
  startOffset: number;
  endOffset: number;
  originId?: string;
}

export function createSourceAnchor(input: SourceSelectionInput): SourceAnchor {
  if (input.startOffset > input.endOffset) {
    throw new Error("startOffset must not exceed endOffset");
  }

  return {
    paperId: input.paperId,
    sectionId: input.sectionId,
    blockId: input.blockId,
    startOffset: input.startOffset,
    endOffset: input.endOffset,
    selectedText: input.blockText.slice(input.startOffset, input.endOffset),
    ...(input.originId === undefined ? {} : { originId: input.originId })
  };
}

export function replaceAnalysisStageStatus(
  analysis: PaperAnalysis,
  stage: RetryableAnalysisStage,
  status: AnalysisStageStatus
): PaperAnalysis {
  let replaced = false;
  const stageStatuses = analysis.stageStatuses.map((current) => {
    if (current.stage !== stage) return current;
    replaced = true;
    return status;
  });

  return {
    ...analysis,
    stageStatuses: replaced ? stageStatuses : [...stageStatuses, status]
  };
}

export function selectAnalysisSource(
  state: WorkspaceState,
  input: { itemId: string; tab: AnalysisTab; source: SourceAnchor }
): WorkspaceState {
  return {
    ...state,
    mode: "workspace",
    status: "ready",
    activeSectionId: input.source.sectionId,
    activeTab: input.tab,
    selectedAnalysisItemId: input.itemId,
    selectedSourceAnchor: input.source,
    sidebarMode: "analysis",
    activeInquiryId: null,
    pendingInquiry: null,
    error: null
  };
}

export function createInquiryRecord(input: {
  inquiryId: string;
  nodeId: string;
  question: string;
  type: InquiryType;
  source: SourceAnchor;
  answer: InquiryAnswer;
}): LearningInquiry {
  return {
    id: input.inquiryId,
    originalQuestion: input.question,
    type: input.type,
    source: input.source,
    answer: input.answer,
    tree: {
      id: input.nodeId,
      question: input.question,
      type: input.type,
      answer: input.answer,
      source: input.source,
      children: []
    },
    resolution: "open"
  };
}

function insertChild(
  current: InquiryNode,
  parentNodeId: string,
  node: InquiryNode
): InquiryNode | null {
  if (current.id === parentNodeId) {
    return { ...current, children: [...current.children, node] };
  }

  for (let index = 0; index < current.children.length; index += 1) {
    const updatedChild = insertChild(current.children[index], parentNodeId, node);
    if (updatedChild !== null) {
      const children = [...current.children];
      children[index] = updatedChild;
      return { ...current, children };
    }
  }

  return null;
}

export function insertInquiryFollowUp(
  inquiries: LearningInquiry[],
  inquiryId: string,
  parentNodeId: string,
  node: InquiryNode
): LearningInquiry[] {
  const inquiryIndex = inquiries.findIndex((inquiry) => inquiry.id === inquiryId);
  if (inquiryIndex === -1) {
    return inquiries;
  }

  const inquiry = inquiries[inquiryIndex];
  const tree = insertChild(inquiry.tree, parentNodeId, node);
  if (tree === null) {
    return inquiries;
  }

  const updated = [...inquiries];
  updated[inquiryIndex] = { ...inquiry, tree };
  return updated;
}

export function captureKnowledge(
  state: WorkspaceState,
  candidate: KnowledgeCandidate
): WorkspaceState {
  return {
    ...state,
    inquiries: state.inquiries.map((inquiry) =>
      inquiry.id === candidate.inquiryId ? { ...inquiry, savedKnowledgeId: candidate.id } : inquiry
    ),
    knowledgeCandidates: [...state.knowledgeCandidates, candidate]
  };
}
