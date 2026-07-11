import type { WorkspaceAction, WorkspaceState } from "./workspaceTypes";
import {
  captureKnowledge,
  insertInquiryFollowUp,
  selectAnalysisSource
} from "./workspaceTransitions";

export const initialWorkspaceState: WorkspaceState = {
  mode: "import",
  status: "idle",
  paperText: "",
  analysis: null,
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
    case "paperTextChanged":
      return { ...state, paperText: action.value };
    case "analysisStarted":
      return { ...state, status: "analyzing", error: null };
    case "analysisSucceeded":
      return {
        ...initialWorkspaceState,
        mode: "workspace",
        status: "ready",
        paperText: state.paperText,
        analysis: action.analysis,
        activeSectionId: action.analysis.document.sections[0]?.id ?? null
      };
    case "analysisFailed":
      return { ...state, status: "error", error: action.message };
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
