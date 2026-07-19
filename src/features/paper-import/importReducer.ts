import type { PaperImportAction, PaperImportState } from "./importTypes";

export const initialPaperImportState: PaperImportState = {
  sourceMode: "text",
  selectedFile: null,
  selectedFileMetadata: null,
  extractedDocument: null,
  phase: "idle",
  lastCompletedPhase: null,
  error: null,
  errorCode: null,
  errorRetryable: null,
  activeRequestId: null
};

function isActiveRequest(state: PaperImportState, requestId: number): boolean {
  return state.activeRequestId === requestId;
}

function resetForSource(sourceMode: PaperImportState["sourceMode"]): PaperImportState {
  return { ...initialPaperImportState, sourceMode };
}

export function importReducer(
  state: PaperImportState,
  action: PaperImportAction
): PaperImportState {
  switch (action.type) {
    case "sourceModeChanged":
      return resetForSource(action.sourceMode);
    case "fileSelected":
      return {
        ...resetForSource("pdf"),
        selectedFile: action.file,
        selectedFileMetadata:
          action.file === null ? null : { name: action.file.name, size: action.file.size }
      };
    case "textAnalysisStarted":
      if (
        state.sourceMode !== "text" ||
        (state.phase !== "idle" && state.phase !== "error") ||
        (state.phase === "error" && state.errorRetryable !== true)
      ) {
        return state;
      }
      return {
        ...state,
        selectedFile: null,
        selectedFileMetadata: null,
        extractedDocument: null,
        phase: "analyzing",
        lastCompletedPhase: null,
        error: null,
        errorCode: null,
        errorRetryable: null,
        activeRequestId: action.requestId
      };
    case "pdfValidationStarted":
      if (
        state.sourceMode !== "pdf" ||
        state.extractedDocument !== null ||
        (state.phase !== "idle" && state.phase !== "error") ||
        (state.phase === "error" && state.errorRetryable !== true)
      ) {
        return state;
      }
      return {
        ...state,
        phase: "validating",
        lastCompletedPhase: null,
        error: null,
        errorCode: null,
        errorRetryable: null,
        activeRequestId: action.requestId
      };
    case "pdfValidationSucceeded":
      if (!isActiveRequest(state, action.requestId) || state.phase !== "validating") return state;
      return { ...state, phase: "uploading", lastCompletedPhase: "validating" };
    case "uploadCompleted":
      if (!isActiveRequest(state, action.requestId) || state.phase !== "uploading") return state;
      return { ...state, phase: "extracting", lastCompletedPhase: "uploading" };
    case "extractionSucceeded":
      if (!isActiveRequest(state, action.requestId) || state.phase !== "extracting") return state;
      return {
        ...state,
        selectedFile: null,
        extractedDocument: action.document,
        phase: "analyzing",
        lastCompletedPhase: "extracting",
        error: null
      };
    case "analysisRetryStarted":
      if (
        state.sourceMode !== "pdf" ||
        state.extractedDocument === null ||
        state.phase !== "error" ||
        state.errorRetryable !== true
      ) {
        return state;
      }
      return {
        ...state,
        phase: "analyzing",
        error: null,
        errorCode: null,
        errorRetryable: null,
        activeRequestId: action.requestId
      };
    case "analysisSucceeded":
      if (!isActiveRequest(state, action.requestId) || state.phase !== "analyzing") return state;
      return {
        ...state,
        phase: "ready",
        lastCompletedPhase: "ready",
        error: null,
        errorCode: null,
        errorRetryable: null,
        activeRequestId: null
      };
    case "extractionFailed":
      if (
        !isActiveRequest(state, action.requestId) ||
        !["validating", "uploading", "extracting"].includes(state.phase)
      ) {
        return state;
      }
      return {
        ...state,
        extractedDocument: null,
        phase: "error",
        error: action.message,
        errorCode: action.code,
        errorRetryable: action.retryable,
        activeRequestId: null
      };
    case "analysisFailed":
      if (!isActiveRequest(state, action.requestId) || state.phase !== "analyzing") return state;
      return {
        ...state,
        phase: "error",
        error: action.message,
        errorCode: action.code,
        errorRetryable: action.retryable,
        activeRequestId: null
      };
  }
}
