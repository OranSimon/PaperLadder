import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ExtractedDocument } from "@/modules/document-extraction/types";
import type { PaperAnalysisSource } from "@/modules/paper-ingestion/analysisSource";
import { PaperExtractionClientError, type PaperExtractionClient } from "../paperExtractionClient";
import { usePaperImport, type AnalyzeSourceResult } from "../usePaperImport";

const paperText = "Paper source text with enough detail to start analysis.";
const file = new File(["pdf bytes"], "paper.pdf", { type: "application/pdf" });
const immediatePaint = () => Promise.resolve();

const document: ExtractedDocument = {
  fileName: "paper.pdf",
  mimeType: "application/pdf",
  pageCount: 2,
  pages: [
    { pageNumber: 1, blocks: [{ kind: "title", text: "Paper title" }] },
    { pageNumber: 2, blocks: [{ kind: "text", text: "Extracted body" }] }
  ],
  warnings: [],
  metadata: { provider: "mock", model: "mock", durationMs: 18 }
};

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function createExtractionClient(): PaperExtractionClient {
  return {
    extract: vi.fn((_file, options) => {
      options.onUploadComplete();
      return Promise.resolve(document);
    })
  };
}

describe("usePaperImport", () => {
  it("sends pasted text directly to analysis without invoking extraction", async () => {
    const analysis = createDeferred<AnalyzeSourceResult>();
    const extractionClient = createExtractionClient();
    const analyzeSource = vi.fn(() => analysis.promise);
    const { result } = renderHook(() =>
      usePaperImport({ paperText, extractionClient, analyzeSource, waitForPaint: immediatePaint })
    );

    let request!: Promise<boolean>;
    act(() => {
      request = result.current.submit();
    });

    expect(result.current.state.phase).toBe("analyzing");
    expect(extractionClient.extract).not.toHaveBeenCalled();
    expect(analyzeSource).toHaveBeenCalledWith(
      { kind: "raw_text", text: paperText },
      { signal: expect.anything(), beforeNavigate: expect.any(Function) }
    );

    await act(async () => {
      analysis.resolve({ ok: true });
      await request;
    });
    await expect(request).resolves.toBe(true);
    expect(result.current.state.phase).toBe("ready");
  });

  it("keeps Validating observable until the injected paint boundary completes", async () => {
    const validationPaint = createDeferred<void>();
    const extraction = createDeferred<ExtractedDocument>();
    let uploadComplete!: () => void;
    const extractionClient: PaperExtractionClient = {
      extract: vi.fn((_file, options) => {
        uploadComplete = options.onUploadComplete;
        return extraction.promise;
      })
    };
    const waitForPaint = vi
      .fn<() => Promise<void>>()
      .mockReturnValueOnce(validationPaint.promise)
      .mockResolvedValue(undefined);
    const analyzeSource = vi.fn().mockResolvedValue({ ok: true });
    const { result } = renderHook(() =>
      usePaperImport({ paperText, extractionClient, analyzeSource, waitForPaint })
    );

    act(() => result.current.setSourceMode("pdf"));
    act(() => result.current.selectFile(file));
    let request!: Promise<boolean>;
    act(() => {
      request = result.current.submit();
    });

    expect(result.current.state.phase).toBe("validating");
    expect(extractionClient.extract).not.toHaveBeenCalled();

    await act(async () => {
      validationPaint.resolve();
      await Promise.resolve();
    });
    expect(result.current.state.phase).toBe("uploading");
    expect(extractionClient.extract).toHaveBeenCalledOnce();

    act(() => uploadComplete());
    await act(async () => {
      extraction.resolve(document);
      await request;
    });
    await expect(request).resolves.toBe(true);
  });

  it("uses upload completion as the real boundary between uploading and extracting", async () => {
    const extraction = createDeferred<ExtractedDocument>();
    const analysis = createDeferred<AnalyzeSourceResult>();
    let uploadComplete!: () => void;
    const extractionClient: PaperExtractionClient = {
      extract: vi.fn((_file, options) => {
        uploadComplete = options.onUploadComplete;
        return extraction.promise;
      })
    };
    const analyzeSource = vi.fn(() => analysis.promise);
    const { result } = renderHook(() =>
      usePaperImport({ paperText, extractionClient, analyzeSource, waitForPaint: immediatePaint })
    );

    act(() => result.current.setSourceMode("pdf"));
    act(() => result.current.selectFile(file));
    let request!: Promise<boolean>;
    act(() => {
      request = result.current.submit();
    });
    await act(async () => Promise.resolve());
    expect(result.current.state.phase).toBe("uploading");

    act(() => uploadComplete());
    expect(result.current.state.phase).toBe("extracting");

    await act(async () => {
      extraction.resolve(document);
      await Promise.resolve();
    });
    expect(result.current.state.phase).toBe("analyzing");
    expect(result.current.state).toMatchObject({
      selectedFile: null,
      selectedFileMetadata: { name: file.name, size: file.size },
      extractedDocument: document
    });
    expect(analyzeSource).toHaveBeenCalledWith(
      { kind: "extracted_document", document },
      { signal: expect.anything(), beforeNavigate: expect.any(Function) }
    );

    await act(async () => {
      analysis.resolve({ ok: true });
      await request;
    });
    expect(result.current.state).toMatchObject({
      phase: "ready",
      selectedFile: null,
      selectedFileMetadata: { name: file.name, size: file.size },
      extractedDocument: document
    });
  });

  it.each(["uploading", "extracting"] as const)(
    "ignores a repeated submit while PDF import is %s and lets the active request finish",
    async (busyPhase) => {
      const extraction = createDeferred<ExtractedDocument>();
      const analysis = createDeferred<AnalyzeSourceResult>();
      let uploadComplete!: () => void;
      let signal!: AbortSignal;
      const extractionClient: PaperExtractionClient = {
        extract: vi.fn((_file, options) => {
          uploadComplete = options.onUploadComplete;
          signal = options.signal!;
          return extraction.promise;
        })
      };
      const analyzeSource = vi.fn(() => analysis.promise);
      const { result } = renderHook(() =>
        usePaperImport({ paperText, extractionClient, analyzeSource, waitForPaint: immediatePaint })
      );

      act(() => result.current.setSourceMode("pdf"));
      act(() => result.current.selectFile(file));
      let activeRequest!: Promise<boolean>;
      act(() => {
        activeRequest = result.current.submit();
      });
      await act(async () => Promise.resolve());
      if (busyPhase === "extracting") act(() => uploadComplete());
      expect(result.current.state.phase).toBe(busyPhase);
      const activeRequestId = result.current.state.activeRequestId;

      let repeatedRequest!: Promise<boolean>;
      act(() => {
        repeatedRequest = result.current.submit();
      });

      expect(extractionClient.extract).toHaveBeenCalledOnce();
      await expect(repeatedRequest).resolves.toBe(false);
      expect(signal.aborted).toBe(false);
      expect(result.current.state.activeRequestId).toBe(activeRequestId);
      expect(result.current.state.phase).toBe(busyPhase);

      if (busyPhase === "uploading") act(() => uploadComplete());
      await act(async () => {
        extraction.resolve(document);
        await Promise.resolve();
      });
      expect(result.current.state.phase).toBe("analyzing");
      await act(async () => {
        analysis.resolve({ ok: true });
        await activeRequest;
      });
      await expect(activeRequest).resolves.toBe(true);
      expect(result.current.state.phase).toBe("ready");
    }
  );

  it("ignores a repeated submit during PDF analysis and lets that analysis finish", async () => {
    const analysis = createDeferred<AnalyzeSourceResult>();
    let signal!: AbortSignal;
    const analyzeSource = vi.fn(
      (
        _source: PaperAnalysisSource,
        options?: { signal?: AbortSignal; beforeNavigate?: () => Promise<boolean> }
      ) => {
        signal = options!.signal!;
        return analysis.promise;
      }
    );
    const extractionClient = createExtractionClient();
    const { result } = renderHook(() =>
      usePaperImport({ paperText, extractionClient, analyzeSource, waitForPaint: immediatePaint })
    );

    act(() => result.current.setSourceMode("pdf"));
    act(() => result.current.selectFile(file));
    let activeRequest!: Promise<boolean>;
    act(() => {
      activeRequest = result.current.submit();
    });
    await act(async () => Promise.resolve());
    expect(result.current.state.phase).toBe("analyzing");
    const activeRequestId = result.current.state.activeRequestId;

    let repeatedRequest!: Promise<boolean>;
    act(() => {
      repeatedRequest = result.current.submit();
    });

    expect(extractionClient.extract).toHaveBeenCalledOnce();
    expect(analyzeSource).toHaveBeenCalledOnce();
    await expect(repeatedRequest).resolves.toBe(false);
    expect(signal.aborted).toBe(false);
    expect(result.current.state.activeRequestId).toBe(activeRequestId);

    await act(async () => {
      analysis.resolve({ ok: true });
      await activeRequest;
    });
    await expect(activeRequest).resolves.toBe(true);
    expect(result.current.state.phase).toBe("ready");
  });

  it("ignores PDF resubmission after the completed import is ready", async () => {
    const extractionClient = createExtractionClient();
    const analyzeSource = vi.fn().mockResolvedValue({ ok: true });
    const { result } = renderHook(() =>
      usePaperImport({ paperText, extractionClient, analyzeSource, waitForPaint: immediatePaint })
    );

    act(() => result.current.setSourceMode("pdf"));
    act(() => result.current.selectFile(file));
    await act(async () => result.current.submit());
    expect(result.current.state).toMatchObject({
      phase: "ready",
      selectedFile: null,
      selectedFileMetadata: { name: file.name, size: file.size },
      extractedDocument: document,
      activeRequestId: null,
      error: null
    });

    let repeatedRequest!: Promise<boolean>;
    act(() => {
      repeatedRequest = result.current.submit();
    });

    await expect(repeatedRequest).resolves.toBe(false);
    expect(extractionClient.extract).toHaveBeenCalledOnce();
    expect(analyzeSource).toHaveBeenCalledOnce();
    expect(result.current.state).toMatchObject({
      phase: "ready",
      selectedFile: null,
      selectedFileMetadata: { name: file.name, size: file.size },
      extractedDocument: document,
      activeRequestId: null,
      error: null
    });
  });

  it.each([
    [new File(["text"], "paper.txt", { type: "text/plain" }), "Choose a PDF file."],
    [
      new File([new Uint8Array(50 * 1024 * 1024 + 1)], "paper.pdf", {
        type: "application/pdf"
      }),
      "Choose a PDF up to 50 MB."
    ]
  ])("rejects an invalid PDF before upload", async (invalidFile, expectedMessage) => {
    const extractionClient = createExtractionClient();
    const analyzeSource = vi.fn();
    const { result } = renderHook(() =>
      usePaperImport({ paperText, extractionClient, analyzeSource, waitForPaint: immediatePaint })
    );

    act(() => result.current.setSourceMode("pdf"));
    act(() => result.current.selectFile(invalidFile));
    await act(async () => result.current.submit());

    expect(result.current.state).toMatchObject({
      phase: "error",
      error: expectedMessage,
      errorRetryable: false
    });
    expect(extractionClient.extract).not.toHaveBeenCalled();
    expect(analyzeSource).not.toHaveBeenCalled();
  });

  it("reports a safe validation error when PDF submit has no selected file", async () => {
    const extractionClient = createExtractionClient();
    const analyzeSource = vi.fn();
    const { result } = renderHook(() =>
      usePaperImport({ paperText, extractionClient, analyzeSource, waitForPaint: immediatePaint })
    );

    act(() => result.current.setSourceMode("pdf"));
    await act(async () => result.current.submit());

    expect(result.current.state).toMatchObject({
      sourceMode: "pdf",
      phase: "error",
      error: "Choose a PDF file.",
      errorCode: "UNSUPPORTED_FILE_TYPE",
      errorRetryable: false
    });
    expect(extractionClient.extract).not.toHaveBeenCalled();
    expect(analyzeSource).not.toHaveBeenCalled();
  });

  it("retains successful extraction across analysis failure and retries only analysis", async () => {
    const extractionClient = createExtractionClient();
    const analyzeSource = vi
      .fn<(source: PaperAnalysisSource) => Promise<AnalyzeSourceResult>>()
      .mockResolvedValueOnce({
        ok: false,
        code: "PROVIDER_TIMEOUT",
        message: "Paper analysis is temporarily unavailable.",
        retryable: true
      })
      .mockResolvedValueOnce({ ok: true });
    const { result } = renderHook(() =>
      usePaperImport({ paperText, extractionClient, analyzeSource, waitForPaint: immediatePaint })
    );

    act(() => result.current.setSourceMode("pdf"));
    act(() => result.current.selectFile(file));
    await act(async () => result.current.submit());

    expect(result.current.state).toMatchObject({
      phase: "error",
      selectedFile: null,
      selectedFileMetadata: { name: file.name, size: file.size },
      extractedDocument: document,
      error: "Paper analysis is temporarily unavailable.",
      errorCode: "PROVIDER_TIMEOUT",
      errorRetryable: true
    });

    await act(async () => result.current.submit());

    expect(result.current.state.phase).toBe("ready");
    expect(extractionClient.extract).toHaveBeenCalledOnce();
    expect(analyzeSource).toHaveBeenCalledTimes(2);
    expect(analyzeSource).toHaveBeenLastCalledWith(
      { kind: "extracted_document", document },
      { signal: expect.anything(), beforeNavigate: expect.any(Function) }
    );
  });

  it("does not retry a non-retryable analysis for the retained extracted source", async () => {
    const extractionClient = createExtractionClient();
    const analyzeSource = vi.fn().mockResolvedValue({
      ok: false,
      code: "PAPER_TOO_LARGE",
      message: "The paper exceeds the maximum analysis input size.",
      retryable: false
    });
    const { result } = renderHook(() =>
      usePaperImport({ paperText, extractionClient, analyzeSource, waitForPaint: immediatePaint })
    );

    act(() => result.current.setSourceMode("pdf"));
    act(() => result.current.selectFile(file));
    await act(async () => result.current.submit());

    expect(result.current.state).toMatchObject({
      phase: "error",
      selectedFile: null,
      selectedFileMetadata: { name: file.name, size: file.size },
      extractedDocument: document,
      errorCode: "PAPER_TOO_LARGE",
      errorRetryable: false
    });
    await expect(result.current.submit()).resolves.toBe(false);
    expect(extractionClient.extract).toHaveBeenCalledOnce();
    expect(analyzeSource).toHaveBeenCalledOnce();
  });

  it("keeps OCR failures in PDF mode and never starts analysis", async () => {
    const extractionClient: PaperExtractionClient = {
      extract: vi.fn().mockRejectedValue(new Error("raw upstream marker"))
    };
    const analyzeSource = vi.fn();
    const { result } = renderHook(() =>
      usePaperImport({ paperText, extractionClient, analyzeSource, waitForPaint: immediatePaint })
    );

    act(() => result.current.setSourceMode("pdf"));
    act(() => result.current.selectFile(file));
    await act(async () => result.current.submit());

    expect(result.current.state).toMatchObject({
      sourceMode: "pdf",
      selectedFile: file,
      extractedDocument: null,
      phase: "error",
      error: "PDF extraction could not be completed.",
      errorCode: "PROVIDER_UPSTREAM",
      errorRetryable: false
    });
    expect(analyzeSource).not.toHaveBeenCalled();
    expect(JSON.stringify(result.current.state)).not.toContain("raw upstream marker");
  });

  it.each([
    ["PROVIDER_TIMEOUT", true],
    ["CORRUPT_PDF", false]
  ] as const)(
    "preserves %s extraction retryability and gates same-file retry",
    async (code, retryable) => {
      const extractionClient: PaperExtractionClient = {
        extract: vi
          .fn()
          .mockRejectedValue(
            new PaperExtractionClientError(code, "Safe extraction failure.", retryable)
          )
      };
      const analyzeSource = vi.fn();
      const { result } = renderHook(() =>
        usePaperImport({
          paperText,
          extractionClient,
          analyzeSource,
          waitForPaint: immediatePaint
        })
      );

      act(() => result.current.setSourceMode("pdf"));
      act(() => result.current.selectFile(file));
      await act(async () => result.current.submit());

      expect(result.current.state).toMatchObject({
        phase: "error",
        error: "Safe extraction failure.",
        errorCode: code,
        errorRetryable: retryable
      });
      await act(async () => {
        await result.current.submit();
      });
      expect(extractionClient.extract).toHaveBeenCalledTimes(retryable ? 2 : 1);
      expect(analyzeSource).not.toHaveBeenCalled();
    }
  );

  it("aborts and ignores stale extraction when the selected file changes", async () => {
    const extraction = createDeferred<ExtractedDocument>();
    let signal!: AbortSignal;
    const extractionClient: PaperExtractionClient = {
      extract: vi.fn((_file, options) => {
        signal = options.signal!;
        return extraction.promise;
      })
    };
    const analyzeSource = vi.fn();
    const { result } = renderHook(() =>
      usePaperImport({ paperText, extractionClient, analyzeSource, waitForPaint: immediatePaint })
    );

    act(() => result.current.setSourceMode("pdf"));
    act(() => result.current.selectFile(file));
    let request!: Promise<boolean>;
    act(() => {
      request = result.current.submit();
    });
    await act(async () => Promise.resolve());

    const replacement = new File(["replacement"], "replacement.pdf", {
      type: "application/pdf"
    });
    act(() => result.current.selectFile(replacement));
    expect(signal.aborted).toBe(true);

    await act(async () => {
      extraction.resolve(document);
      await request;
    });

    await expect(request).resolves.toBe(false);
    expect(analyzeSource).not.toHaveBeenCalled();
    expect(result.current.state).toMatchObject({
      sourceMode: "pdf",
      selectedFile: replacement,
      extractedDocument: null,
      phase: "idle",
      error: null
    });
  });

  it("aborts pending analysis when the selected PDF changes", async () => {
    const analysis = createDeferred<AnalyzeSourceResult>();
    let signal!: AbortSignal;
    const analyzeSource = vi.fn(
      (
        _source: PaperAnalysisSource,
        options?: { signal?: AbortSignal; beforeNavigate?: () => Promise<boolean> }
      ) => {
        signal = options!.signal!;
        return analysis.promise;
      }
    );
    const { result } = renderHook(() =>
      usePaperImport({
        paperText,
        extractionClient: createExtractionClient(),
        analyzeSource,
        waitForPaint: immediatePaint
      })
    );

    act(() => result.current.setSourceMode("pdf"));
    act(() => result.current.selectFile(file));
    let request!: Promise<boolean>;
    act(() => {
      request = result.current.submit();
    });
    await act(async () => Promise.resolve());
    expect(result.current.state.phase).toBe("analyzing");

    const replacement = new File(["replacement"], "replacement.pdf", {
      type: "application/pdf"
    });
    act(() => result.current.selectFile(replacement));
    expect(signal.aborted).toBe(true);

    await act(async () => {
      analysis.resolve({ ok: true });
      await request;
    });
    expect(result.current.state).toMatchObject({
      sourceMode: "pdf",
      selectedFile: replacement,
      extractedDocument: null,
      phase: "idle"
    });
  });

  it("aborts an active upload on unmount", async () => {
    const extraction = createDeferred<ExtractedDocument>();
    let signal!: AbortSignal;
    const extractionClient: PaperExtractionClient = {
      extract: vi.fn((_file, options) => {
        signal = options.signal!;
        return extraction.promise;
      })
    };
    const { result, unmount } = renderHook(() =>
      usePaperImport({
        paperText,
        extractionClient,
        analyzeSource: vi.fn().mockResolvedValue({ ok: true }),
        waitForPaint: immediatePaint
      })
    );

    act(() => result.current.setSourceMode("pdf"));
    act(() => result.current.selectFile(file));
    act(() => {
      void result.current.submit();
    });
    await act(async () => Promise.resolve());
    unmount();

    expect(signal.aborted).toBe(true);
  });
});
