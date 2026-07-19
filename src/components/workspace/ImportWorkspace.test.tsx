import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ImportSourceMode } from "@/features/paper-import/importTypes";
import { ImportWorkspace, type ImportWorkspaceProps } from "./ImportWorkspace";

const baseProps: ImportWorkspaceProps = {
  paperText: "",
  sourceMode: "text",
  selectedFileMetadata: null,
  extractedPageCount: null,
  phase: "idle",
  lastCompletedPhase: null,
  error: null,
  errorCode: null,
  errorRetryable: null,
  onPaperTextChange: vi.fn(),
  onLoadSample: vi.fn(),
  onSourceModeChange: vi.fn(),
  onFileSelect: vi.fn(),
  onSubmit: vi.fn()
};

function ModeHarness() {
  const [sourceMode, setSourceMode] = useState<ImportSourceMode>("text");
  return (
    <ImportWorkspace {...baseProps} sourceMode={sourceMode} onSourceModeChange={setSourceMode} />
  );
}

describe("ImportWorkspace", () => {
  it("keeps an inactive mounted tab panel display-none despite the panel grid style", () => {
    const globalCss = readFileSync("src/app/globals.css", "utf8");

    expect(globalCss).toMatch(/\.import-source-panel\[hidden\]\s*\{\s*display:\s*none;\s*\}/);
  });

  it("switches its real tabs with click, arrow, Home, and End while moving focus", () => {
    render(<ModeHarness />);
    const pasteText = screen.getByRole("tab", { name: "Paste text" });
    const uploadPdf = screen.getByRole("tab", { name: "Upload PDF" });

    expect(pasteText).toHaveAttribute("aria-selected", "true");
    expect(uploadPdf).toHaveAttribute("aria-selected", "false");
    expect(document.getElementById(pasteText.getAttribute("aria-controls")!)).toBeInTheDocument();
    expect(document.getElementById(uploadPdf.getAttribute("aria-controls")!)).toBeInTheDocument();
    expect(document.getElementById("text-source-panel")).not.toHaveAttribute("hidden");
    expect(document.getElementById("pdf-source-panel")).toHaveAttribute("hidden");
    pasteText.focus();
    fireEvent.keyDown(pasteText, { key: "ArrowRight" });
    expect(uploadPdf).toHaveFocus();
    expect(uploadPdf).toHaveAttribute("aria-selected", "true");
    expect(document.getElementById("text-source-panel")).toHaveAttribute("hidden");
    expect(document.getElementById("pdf-source-panel")).not.toHaveAttribute("hidden");

    fireEvent.keyDown(uploadPdf, { key: "Home" });
    expect(pasteText).toHaveFocus();
    expect(pasteText).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(pasteText, { key: "End" });
    expect(uploadPdf).toHaveFocus();
    expect(uploadPdf).toHaveAttribute("aria-selected", "true");
  });

  it("preserves pasted text, sample loading, and the existing provider notice", () => {
    render(<ImportWorkspace {...baseProps} paperText="Abstract text" />);

    expect(screen.getByLabelText("Paste paper text")).toHaveValue("Abstract text");
    expect(screen.getByRole("button", { name: "Load sample paper" })).toBeEnabled();
    expect(
      screen.getByText(
        "If this PaperLadder instance uses DeepSeek, submitting sends the pasted paper text to DeepSeek for analysis. API credentials remain on the server."
      )
    ).toBeVisible();
  });

  it("explains the PDF processing boundaries without exposing credentials", () => {
    render(<ImportWorkspace {...baseProps} sourceMode="pdf" />);

    expect(screen.getByLabelText("PDF file")).toHaveAttribute("accept", ".pdf,application/pdf");
    expect(
      screen.getByText(
        "PDF extraction uses the configured server provider: mock by default, or Mistral OCR when enabled. Extracted content is then sent to the configured analysis provider. API credentials remain on the server."
      )
    ).toBeVisible();
  });

  it("disables text and PDF submit actions while their import is active", () => {
    const { rerender } = render(<ImportWorkspace {...baseProps} phase="analyzing" />);
    expect(screen.getByRole("button", { name: "Structuring and analyzing paper…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Load sample paper" })).toBeDisabled();

    rerender(<ImportWorkspace {...baseProps} sourceMode="pdf" phase="uploading" />);
    expect(screen.getByRole("button", { name: "Uploading PDF…" })).toBeDisabled();
    expect(screen.getByLabelText("PDF file")).toBeDisabled();
  });

  it("shows extraction errors without presenting analysis as active", () => {
    const { container } = render(
      <ImportWorkspace
        {...baseProps}
        sourceMode="pdf"
        selectedFileMetadata={{ name: "failed.pdf", size: 3 }}
        phase="error"
        lastCompletedPhase="uploading"
        error="PDF extraction timed out. Try again."
        errorCode="PROVIDER_TIMEOUT"
        errorRetryable
      />
    );

    expect(screen.getByRole("alert")).toHaveTextContent("PDF extraction timed out. Try again.");
    expect(screen.getByRole("alert")).toHaveAttribute("data-error-code", "PROVIDER_TIMEOUT");
    expect(container.querySelector('[data-state="active"]')).toBeNull();
    expect(screen.getByText("Analyzing paper").closest("li")).toHaveAttribute(
      "data-state",
      "pending"
    );
    expect(screen.getByRole("button", { name: "Retry PDF import" })).toBeEnabled();
  });

  it("retains PDF metadata and offers analysis-only retry after OCR succeeds", () => {
    render(
      <ImportWorkspace
        {...baseProps}
        sourceMode="pdf"
        selectedFileMetadata={{ name: "retained.pdf", size: 1024 }}
        extractedPageCount={7}
        phase="error"
        lastCompletedPhase="extracting"
        error="Paper analysis could not be completed."
        errorCode="PROVIDER_TIMEOUT"
        errorRetryable
      />
    );

    expect(screen.getByText("retained.pdf")).toBeVisible();
    expect(screen.getByText("1 KB")).toBeVisible();
    expect(screen.getByText("7 pages")).toBeVisible();
    expect(screen.getByRole("button", { name: "Retry analysis" })).toBeEnabled();
  });

  it.each([
    [null, "The selected file is not a valid PDF."],
    [7, "The paper exceeds the maximum analysis input size."]
  ])(
    "does not offer the same PDF again after a non-retryable failure with page count %s",
    (extractedPageCount, error) => {
      render(
        <ImportWorkspace
          {...baseProps}
          sourceMode="pdf"
          selectedFileMetadata={{ name: "replace-me.pdf", size: 1024 }}
          extractedPageCount={extractedPageCount}
          phase="error"
          lastCompletedPhase={extractedPageCount === null ? null : "extracting"}
          error={error}
          errorCode={extractedPageCount === null ? "CORRUPT_PDF" : "PAPER_TOO_LARGE"}
          errorRetryable={false}
        />
      );

      expect(screen.getByRole("button", { name: "Choose a different PDF" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Choose PDF" })).toBeEnabled();
    }
  );
});
