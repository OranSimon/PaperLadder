import { mergeAnalysisStagePatch } from "@/modules/paper-analysis/mergeStagePatch";
import type { WorkspaceAction, WorkspaceState } from "./workspaceTypes";
import {
  captureKnowledge,
  insertInquiryFollowUp,
  replaceAnalysisStageStatus,
  selectAnalysisSource
} from "./workspaceTransitions";

export const initialWorkspaceState: WorkspaceState = {
  mode: "import",
  status: "idle",
  paperText: "",
  analysis: null,
  analysisSource: null,
  retryingAnalysisStage: null,
  activeSectionId: null,
  activeTab: "overview",
  annotationVisibility: {
    concept: true,
    claim: true,
    evidence: true
  },
  selectedAnalysisItemId: null,
  selectedSourceAnchor: null,
  sidebarMode: "analysis",
  activeInquiryId: null,
  inquiries: [],
  knowledgeCandidates: [],
  pendingInquiry: null,
  error: null
};

export function workspaceReducer(state: WorkspaceState, action: WorkspaceAction): WorkspaceState {
  switch (action.type) {
    case "paperTextChanged": {
      const analysis =
        state.analysis !== null && state.retryingAnalysisStage !== null
          ? replaceAnalysisStageStatus(state.analysis, state.retryingAnalysisStage, {
              stage: state.retryingAnalysisStage,
              status: "failed",
              message: "Analysis retry canceled because the paper text changed.",
              retryable: true
            })
          : state.analysis;
      return {
        ...state,
        status: analysis === null ? "idle" : "ready",
        paperText: action.value,
        analysis,
        analysisSource:
          state.mode === "import" && state.analysisSource?.kind === "raw_text"
            ? null
            : state.analysisSource,
        retryingAnalysisStage: null,
        error: null
      };
    }
    case "analysisStarted":
      return { ...state, status: "analyzing", error: null };
    case "analysisCancelled":
      return { ...state, status: state.analysis === null ? "idle" : "ready", error: null };
    case "analysisSucceeded":
      return {
        ...initialWorkspaceState,
        mode: "workspace",
        status: "ready",
        paperText: state.paperText,
        analysis: action.analysis,
        analysisSource: action.source,
        activeSectionId: action.analysis.document.sections[0]?.id ?? null
      };
    case "analysisFailed":
      return { ...state, status: "error", error: action.message };
    case "analysisStageRetryStarted":
      if (state.analysis === null) return state;
      return {
        ...state,
        mode: "workspace",
        status: "ready",
        analysis: replaceAnalysisStageStatus(state.analysis, action.stage, {
          stage: action.stage,
          status: "running"
        }),
        retryingAnalysisStage: action.stage,
        error: null
      };
    case "analysisStageRetrySucceeded":
      if (state.analysis === null) return state;
      return {
        ...state,
        mode: "workspace",
        status: "ready",
        analysis: mergeAnalysisStagePatch(state.analysis, action.patch),
        retryingAnalysisStage: null,
        error: null
      };
    case "analysisStageRetryFailed":
      if (state.analysis === null) return state;
      return {
        ...state,
        mode: "workspace",
        status: "ready",
        analysis: replaceAnalysisStageStatus(state.analysis, action.stage, {
          stage: action.stage,
          status: "failed",
          message: action.message,
          retryable: true
        }),
        retryingAnalysisStage: null,
        error: null
      };
    case "tabSelected":
      return { ...state, activeTab: action.tab };
    case "annotationToggled":
      return {
        ...state,
        annotationVisibility: {
          ...state.annotationVisibility,
          [action.annotationType]: !state.annotationVisibility[action.annotationType]
        }
      };
    case "analysisItemSelected":
      return selectAnalysisSource(state, action);
    case "sourceFocused":
      return {
        ...state,
        mode: "workspace",
        activeSectionId: action.source.sectionId,
        selectedSourceAnchor: action.source
      };
    case "inquiryStarted":
      return {
        ...state,
        status: "answering",
        activeSectionId: action.request.source.sectionId,
        selectedSourceAnchor: action.request.source,
        sidebarMode: "inquiry",
        pendingInquiry: action.request,
        error: null
      };
    case "inquiryOpened":
      return {
        ...state,
        mode: "workspace",
        status: "ready",
        activeSectionId: action.inquiry.source.sectionId,
        selectedSourceAnchor: action.inquiry.source,
        sidebarMode: "inquiry",
        activeInquiryId: action.inquiry.id,
        inquiries: [...state.inquiries, action.inquiry],
        pendingInquiry: null,
        error: null
      };
    case "inquiryFailed":
      return { ...state, status: "error", error: action.message };
    case "followUpAdded":
      return {
        ...state,
        status: "ready",
        inquiries: insertInquiryFollowUp(
          state.inquiries,
          action.inquiryId,
          action.parentNodeId,
          action.node
        ),
        pendingInquiry: null,
        error: null
      };
    case "inquiryClosed":
      return {
        ...state,
        status: "ready",
        sidebarMode: "analysis",
        activeInquiryId: null,
        pendingInquiry: null,
        error: null
      };
    case "inquiryReopened": {
      const inquiry = state.inquiries.find((entry) => entry.id === action.inquiryId);
      if (inquiry === undefined) {
        return state;
      }

      return {
        ...state,
        activeSectionId: inquiry.source.sectionId,
        selectedSourceAnchor: inquiry.source,
        sidebarMode: "inquiry",
        activeInquiryId: inquiry.id
      };
    }
    case "knowledgeSaved":
      return captureKnowledge(state, action.candidate);
  }
}
