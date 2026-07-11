import type { LearningInquiry } from "@/modules/inquiry/types";
import type { AnalyzedPaperSection, PaperAnnotation } from "@/modules/paper-analysis/types";
import type { WorkspaceState } from "./workspaceTypes";

export function selectActiveInquiry(state: WorkspaceState): LearningInquiry | null {
  return state.inquiries.find((inquiry) => inquiry.id === state.activeInquiryId) ?? null;
}

export function selectVisibleAnnotations(state: WorkspaceState): PaperAnnotation[] {
  return (
    state.analysis?.annotations.filter(
      (annotation) => state.annotationVisibility[annotation.type]
    ) ?? []
  );
}

export function selectCurrentSection(state: WorkspaceState): AnalyzedPaperSection | null {
  return (
    state.analysis?.document.sections.find((section) => section.id === state.activeSectionId) ??
    null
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
