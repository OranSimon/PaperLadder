import type { ExtractedDocument } from "@/modules/document-extraction/types";
import type { DocumentExtractionErrorCode } from "@/modules/document-extraction/errors";
import type { PaperAnalysisErrorCode } from "@/modules/paper-analysis/errors";

export type ImportSourceMode = "text" | "pdf";

export type ImportPhase =
  "idle" | "validating" | "uploading" | "extracting" | "analyzing" | "ready" | "error";

export type CompletedImportPhase = Exclude<ImportPhase, "idle" | "error">;
export type ImportErrorCode = DocumentExtractionErrorCode | PaperAnalysisErrorCode;

export interface SelectedFileMetadata {
  name: string;
  size: number;
}

export interface PaperImportState {
  sourceMode: ImportSourceMode;
  selectedFile: File | null;
  selectedFileMetadata: SelectedFileMetadata | null;
  extractedDocument: ExtractedDocument | null;
  phase: ImportPhase;
  lastCompletedPhase: CompletedImportPhase | null;
  error: string | null;
  errorCode: ImportErrorCode | null;
  errorRetryable: boolean | null;
  activeRequestId: number | null;
}

export type PaperImportAction =
  | { type: "sourceModeChanged"; sourceMode: ImportSourceMode }
  | { type: "fileSelected"; file: File | null }
  | { type: "textAnalysisStarted"; requestId: number }
  | { type: "pdfValidationStarted"; requestId: number }
  | { type: "pdfValidationSucceeded"; requestId: number }
  | { type: "uploadCompleted"; requestId: number }
  | { type: "extractionSucceeded"; requestId: number; document: ExtractedDocument }
  | { type: "analysisRetryStarted"; requestId: number }
  | { type: "analysisSucceeded"; requestId: number }
  | {
      type: "extractionFailed";
      requestId: number;
      code: DocumentExtractionErrorCode;
      message: string;
      retryable: boolean;
    }
  | {
      type: "analysisFailed";
      requestId: number;
      code: PaperAnalysisErrorCode;
      message: string;
      retryable: boolean;
    };
