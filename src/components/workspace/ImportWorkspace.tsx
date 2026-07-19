"use client";

import { useRef, type FormEvent, type KeyboardEvent } from "react";
import type {
  CompletedImportPhase,
  ImportErrorCode,
  ImportPhase,
  ImportSourceMode,
  SelectedFileMetadata
} from "@/features/paper-import/importTypes";
import { ImportProgress } from "./ImportProgress";
import { PdfUploadField } from "./PdfUploadField";

export interface ImportWorkspaceProps {
  paperText: string;
  sourceMode: ImportSourceMode;
  selectedFileMetadata: SelectedFileMetadata | null;
  extractedPageCount: number | null;
  phase: ImportPhase;
  lastCompletedPhase: CompletedImportPhase | null;
  error: string | null;
  errorCode: ImportErrorCode | null;
  errorRetryable: boolean | null;
  onPaperTextChange(value: string): void;
  onLoadSample(): void;
  onSourceModeChange(sourceMode: ImportSourceMode): void;
  onFileSelect(file: File | null): void;
  onSubmit(): void | Promise<unknown>;
}

const sourceModes: ImportSourceMode[] = ["text", "pdf"];

function isBusy(phase: ImportPhase): boolean {
  return ["validating", "uploading", "extracting", "analyzing"].includes(phase);
}

function textSubmitLabel(phase: ImportPhase, errorRetryable: boolean | null): string {
  if (phase === "analyzing") return "Structuring and analyzing paper…";
  if (phase === "error") {
    return errorRetryable === true ? "Retry analysis" : "Edit paper text to retry";
  }
  return "Analyze paper";
}

function pdfSubmitLabel(
  phase: ImportPhase,
  hasExtractedDocument: boolean,
  errorRetryable: boolean | null
): string {
  switch (phase) {
    case "validating":
      return "Validating PDF…";
    case "uploading":
      return "Uploading PDF…";
    case "extracting":
      return "Extracting text with OCR…";
    case "analyzing":
      return "Analyzing paper…";
    default:
      if (phase !== "error") return "Upload and analyze PDF";
      if (errorRetryable !== true) return "Choose a different PDF";
      return hasExtractedDocument ? "Retry analysis" : "Retry PDF import";
  }
}

export function ImportWorkspace({
  paperText,
  sourceMode,
  selectedFileMetadata,
  extractedPageCount,
  phase,
  lastCompletedPhase,
  error,
  errorCode,
  errorRetryable,
  onPaperTextChange,
  onLoadSample,
  onSourceModeChange,
  onFileSelect,
  onSubmit
}: ImportWorkspaceProps) {
  const textTabRef = useRef<HTMLButtonElement>(null);
  const pdfTabRef = useRef<HTMLButtonElement>(null);
  const busy = isBusy(phase);
  const hasExtractedDocument = extractedPageCount !== null;
  const sameInputRetryBlocked = phase === "error" && errorRetryable !== true;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void onSubmit();
  }

  function selectAndFocus(nextMode: ImportSourceMode) {
    onSourceModeChange(nextMode);
    (nextMode === "text" ? textTabRef : pdfTabRef).current?.focus();
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const currentIndex = sourceModes.indexOf(sourceMode);
    let nextMode: ImportSourceMode | null = null;
    if (event.key === "ArrowRight") nextMode = sourceModes[(currentIndex + 1) % sourceModes.length];
    if (event.key === "ArrowLeft") {
      nextMode = sourceModes[(currentIndex - 1 + sourceModes.length) % sourceModes.length];
    }
    if (event.key === "Home") nextMode = sourceModes[0];
    if (event.key === "End") nextMode = sourceModes[sourceModes.length - 1];
    if (nextMode === null) return;
    event.preventDefault();
    selectAndFocus(nextMode);
  }

  return (
    <main className="import-workspace">
      <section className="import-card" aria-labelledby="import-heading">
        <p className="brand-mark">PaperLadder</p>
        <h1 id="import-heading">Read research without losing the thread.</h1>
        <p className="product-copy">Understand the paper. Capture how you learned it.</p>

        <div className="import-source-tabs" role="tablist" aria-label="Paper source">
          <button
            ref={textTabRef}
            id="text-source-tab"
            type="button"
            role="tab"
            aria-selected={sourceMode === "text"}
            aria-controls="text-source-panel"
            tabIndex={sourceMode === "text" ? 0 : -1}
            onClick={() => onSourceModeChange("text")}
            onKeyDown={handleTabKeyDown}
          >
            Paste text
          </button>
          <button
            ref={pdfTabRef}
            id="pdf-source-tab"
            type="button"
            role="tab"
            aria-selected={sourceMode === "pdf"}
            aria-controls="pdf-source-panel"
            tabIndex={sourceMode === "pdf" ? 0 : -1}
            onClick={() => onSourceModeChange("pdf")}
            onKeyDown={handleTabKeyDown}
          >
            Upload PDF
          </button>
        </div>

        <form className="import-form" onSubmit={handleSubmit}>
          <div
            className="import-source-panel"
            id="text-source-panel"
            role="tabpanel"
            aria-labelledby="text-source-tab"
            hidden={sourceMode !== "text"}
          >
            <label htmlFor="paper-text">Paste paper text</label>
            <textarea
              id="paper-text"
              value={paperText}
              onChange={(event) => onPaperTextChange(event.target.value)}
              placeholder="Paste an abstract, section, or full paper here…"
            />

            <p className="provider-privacy-notice">
              If this PaperLadder instance uses DeepSeek, submitting sends the pasted paper text to
              DeepSeek for analysis. API credentials remain on the server.
            </p>

            <div className="import-actions">
              <button
                className="primary-button"
                type="submit"
                disabled={busy || sameInputRetryBlocked}
              >
                {textSubmitLabel(phase, errorRetryable)}
              </button>
              <button type="button" onClick={onLoadSample} disabled={busy}>
                Load sample paper
              </button>
            </div>
          </div>
          <div
            className="import-source-panel"
            id="pdf-source-panel"
            role="tabpanel"
            aria-labelledby="pdf-source-tab"
            hidden={sourceMode !== "pdf"}
          >
            <PdfUploadField
              file={selectedFileMetadata}
              pageCount={extractedPageCount}
              disabled={busy}
              onFileSelect={onFileSelect}
            />

            <p className="provider-privacy-notice">
              PDF extraction uses the configured server provider: mock by default, or Mistral OCR
              when enabled. Extracted content is then sent to the configured analysis provider. API
              credentials remain on the server.
            </p>

            <div className="import-actions">
              <button
                className="primary-button"
                type="submit"
                disabled={busy || sameInputRetryBlocked}
              >
                {pdfSubmitLabel(phase, hasExtractedDocument, errorRetryable)}
              </button>
            </div>
          </div>

          {phase !== "idle" ? (
            <ImportProgress
              sourceMode={sourceMode}
              phase={phase}
              lastCompletedPhase={lastCompletedPhase}
            />
          ) : null}
        </form>

        {error ? (
          <p role="alert" className="error-message" data-error-code={errorCode ?? undefined}>
            {error}
          </p>
        ) : null}

        <div className="future-imports" aria-label="Future paper import options">
          <button type="button" disabled aria-label="arXiv support coming soon">
            arXiv
          </button>
          <button type="button" disabled aria-label="DOI support coming soon">
            DOI
          </button>
        </div>
      </section>
    </main>
  );
}
