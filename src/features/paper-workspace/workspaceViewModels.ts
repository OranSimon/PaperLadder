import type { LearningInquiry } from "@/modules/inquiry/types";
import type {
  PaperAnalysis,
  PaperAnnotation,
  RetryableAnalysisStage
} from "@/modules/paper-analysis/types";
import type { PaperBlock, PaperSection } from "@/modules/paper-structure/types";
import type { WorkspaceState } from "./workspaceTypes";

export interface PaperSectionViewModel extends PaperSection {
  blocks: PaperBlock[];
  conceptCount: number;
  claimCount: number;
}

export function createPaperSectionViewModels(analysis: PaperAnalysis): PaperSectionViewModel[] {
  const blocksById = new Map(analysis.document.blocks.map((block) => [block.id, block]));
  return analysis.document.sections.map((section) => ({
    ...section,
    blocks: section.blockIds.flatMap((blockId) => {
      const block = blocksById.get(blockId);
      return block === undefined ? [] : [block];
    }),
    conceptCount: analysis.concepts.filter((concept) =>
      concept.provenance.sourceAnchors.some((anchor) => anchor.sectionId === section.id)
    ).length,
    claimCount: analysis.argumentNodes.filter(
      (node) =>
        node.kind === "claim" &&
        node.provenance.sourceAnchors.some((anchor) => anchor.sectionId === section.id)
    ).length
  }));
}

export function selectActiveInquiry(state: WorkspaceState): LearningInquiry | null {
  return state.inquiries.find((inquiry) => inquiry.id === state.activeInquiryId) ?? null;
}

export function selectRetryableAnalysisStages(state: WorkspaceState): RetryableAnalysisStage[] {
  return (
    state.analysis?.stageStatuses.flatMap((status) =>
      status.stage !== "structure" && status.status === "failed" && status.retryable === true
        ? [status.stage]
        : []
    ) ?? []
  );
}

export function selectVisibleAnnotations(state: WorkspaceState): PaperAnnotation[] {
  return (
    state.analysis?.annotations.filter(
      (annotation) => state.annotationVisibility[annotation.type]
    ) ?? []
  );
}

export function selectCurrentSection(state: WorkspaceState): PaperSectionViewModel | null {
  if (state.analysis === null) return null;
  return (
    createPaperSectionViewModels(state.analysis).find(
      (section) => section.id === state.activeSectionId
    ) ?? null
  );
}

export function selectInteractionHistory(state: WorkspaceState): LearningInquiry[] {
  return state.inquiries;
}

export function selectIsInquirySaved(state: WorkspaceState, inquiryId: string): boolean {
  return state.inquiries.some(
    (inquiry) => inquiry.id === inquiryId && inquiry.savedKnowledgeId !== undefined
  );
}
