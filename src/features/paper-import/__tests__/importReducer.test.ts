import { describe, expect, it } from "vitest";
import type { ExtractedDocument } from "@/modules/document-extraction/types";
import { importReducer, initialPaperImportState } from "../importReducer";

const file = new File(["pdf"], "paper.pdf", { type: "application/pdf" });

const document: ExtractedDocument = {
  fileName: "paper.pdf",
  mimeType: "application/pdf",
  pageCount: 1,
  pages: [{ pageNumber: 1, blocks: [{ kind: "text", text: "Extracted paper text." }] }],
  warnings: [],
  metadata: { provider: "mock", model: "mock", durationMs: 10 }
};

describe("importReducer", () => {
  it("starts pasted text directly at analysis", () => {
    const state = importReducer(initialPaperImportState, {
      type: "textAnalysisStarted",
      requestId: 1
    });

    expect(state).toMatchObject({
      sourceMode: "text",
      phase: "analyzing",
      activeRequestId: 1,
      extractedDocument: null,
      error: null
    });
  });

  it("moves a PDF through validation, upload, extraction, analysis, and ready", () => {
    const selected = importReducer(initialPaperImportState, { type: "fileSelected", file });
    const validating = importReducer(selected, { type: "pdfValidationStarted", requestId: 4 });
    const uploading = importReducer(validating, {
      type: "pdfValidationSucceeded",
      requestId: 4
    });
    const extracting = importReducer(uploading, { type: "uploadCompleted", requestId: 4 });
    const analyzing = importReducer(extracting, {
      type: "extractionSucceeded",
      requestId: 4,
      document
    });
    const ready = importReducer(analyzing, { type: "analysisSucceeded", requestId: 4 });

    expect([
      validating.phase,
      uploading.phase,
      extracting.phase,
      analyzing.phase,
      ready.phase
    ]).toEqual(["validating", "uploading", "extracting", "analyzing", "ready"]);
    expect(analyzing.extractedDocument).toEqual(document);
    expect(analyzing).toMatchObject({
      selectedFile: null,
      selectedFileMetadata: { name: "paper.pdf", size: file.size },
      lastCompletedPhase: "extracting"
    });
    expect(ready.activeRequestId).toBeNull();
  });

  it("clears stale extraction and returns to idle when source or file changes", () => {
    const analyzing = {
      ...initialPaperImportState,
      sourceMode: "pdf" as const,
      selectedFile: file,
      extractedDocument: document,
      phase: "analyzing" as const,
      activeRequestId: 7
    };

    expect(importReducer(analyzing, { type: "sourceModeChanged", sourceMode: "text" })).toEqual(
      initialPaperImportState
    );

    const replacement = new File(["replacement"], "replacement.pdf", {
      type: "application/pdf"
    });
    expect(importReducer(analyzing, { type: "fileSelected", file: replacement })).toMatchObject({
      sourceMode: "pdf",
      selectedFile: replacement,
      extractedDocument: null,
      phase: "idle",
      activeRequestId: null,
      error: null
    });
  });

  it("keeps OCR failures retryable in PDF mode without starting analysis", () => {
    const extracting = {
      ...initialPaperImportState,
      sourceMode: "pdf" as const,
      selectedFile: file,
      selectedFileMetadata: { name: file.name, size: file.size },
      phase: "extracting" as const,
      lastCompletedPhase: "uploading" as const,
      activeRequestId: 3
    };

    const failed = importReducer(extracting, {
      type: "extractionFailed",
      requestId: 3,
      code: "PROVIDER_TIMEOUT",
      message: "The extraction provider timed out.",
      retryable: true
    });

    expect(failed).toMatchObject({
      sourceMode: "pdf",
      selectedFile: file,
      extractedDocument: null,
      phase: "error",
      lastCompletedPhase: "uploading",
      activeRequestId: null,
      error: "The extraction provider timed out.",
      errorCode: "PROVIDER_TIMEOUT",
      errorRetryable: true
    });
  });

  it("retains the extracted document when analysis fails", () => {
    const analyzing = {
      ...initialPaperImportState,
      sourceMode: "pdf" as const,
      selectedFile: null,
      selectedFileMetadata: { name: file.name, size: file.size },
      extractedDocument: document,
      phase: "analyzing" as const,
      lastCompletedPhase: "extracting" as const,
      activeRequestId: 8
    };

    const failed = importReducer(analyzing, {
      type: "analysisFailed",
      requestId: 8,
      code: "PROVIDER_TIMEOUT",
      message: "Analysis is temporarily unavailable.",
      retryable: true
    });

    expect(failed).toMatchObject({
      phase: "error",
      activeRequestId: null,
      extractedDocument: document,
      lastCompletedPhase: "extracting",
      error: "Analysis is temporarily unavailable.",
      errorCode: "PROVIDER_TIMEOUT",
      errorRetryable: true
    });
  });

  it("retries analysis from retained extraction without revisiting upload phases", () => {
    const failed = {
      ...initialPaperImportState,
      sourceMode: "pdf" as const,
      selectedFile: null,
      selectedFileMetadata: { name: file.name, size: file.size },
      extractedDocument: document,
      phase: "error" as const,
      lastCompletedPhase: "extracting" as const,
      error: "Analysis failed.",
      errorCode: "PROVIDER_TIMEOUT" as const,
      errorRetryable: true
    };

    const retrying = importReducer(failed, {
      type: "analysisRetryStarted",
      requestId: 9
    });

    expect(retrying).toMatchObject({
      phase: "analyzing",
      activeRequestId: 9,
      extractedDocument: document,
      error: null,
      errorCode: null,
      errorRetryable: null
    });
  });

  it("does not restart deterministic extraction or analysis failures for the same input", () => {
    const extractionFailure = {
      ...initialPaperImportState,
      sourceMode: "pdf" as const,
      selectedFile: file,
      selectedFileMetadata: { name: file.name, size: file.size },
      phase: "error" as const,
      error: "The selected file is not a valid PDF.",
      errorCode: "CORRUPT_PDF" as const,
      errorRetryable: false
    };
    const analysisFailure = {
      ...extractionFailure,
      selectedFile: null,
      extractedDocument: document,
      lastCompletedPhase: "extracting" as const,
      error: "The paper exceeds the maximum analysis input size.",
      errorCode: "PAPER_TOO_LARGE" as const
    };

    expect(importReducer(extractionFailure, { type: "pdfValidationStarted", requestId: 10 })).toBe(
      extractionFailure
    );
    expect(importReducer(analysisFailure, { type: "analysisRetryStarted", requestId: 11 })).toBe(
      analysisFailure
    );
  });

  it("ignores completions from stale requests and illegal phases", () => {
    const uploading = {
      ...initialPaperImportState,
      sourceMode: "pdf" as const,
      selectedFile: file,
      phase: "uploading" as const,
      activeRequestId: 12
    };

    expect(importReducer(uploading, { type: "uploadCompleted", requestId: 11 })).toBe(uploading);
    expect(
      importReducer(uploading, {
        type: "extractionSucceeded",
        requestId: 12,
        document
      })
    ).toBe(uploading);
  });
});
