"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import type { DocumentExtractionErrorCode } from "@/modules/document-extraction/errors";
import { MAX_PDF_BYTES } from "@/modules/document-extraction/types";
import type { PaperAnalysisErrorCode } from "@/modules/paper-analysis/errors";
import type { PaperAnalysisSource } from "@/modules/paper-ingestion/analysisSource";
import { importReducer, initialPaperImportState } from "./importReducer";
import type { ImportSourceMode, PaperImportState } from "./importTypes";
import {
  createHttpPaperExtractionClient,
  PaperExtractionClientError,
  type PaperExtractionClient
} from "./paperExtractionClient";

export type AnalyzeSourceResult =
  | { ok: true }
  | { ok: false; aborted: true }
  | {
      ok: false;
      code: PaperAnalysisErrorCode;
      message?: string;
      retryable: boolean;
    };

export interface AnalyzeSourceOptions {
  signal?: AbortSignal;
  beforeNavigate?(): Promise<boolean>;
}

export type WaitForPaint = () => Promise<void>;

export interface UsePaperImportOptions {
  paperText: string;
  extractionClient?: PaperExtractionClient;
  analyzeSource(
    source: PaperAnalysisSource,
    options?: AnalyzeSourceOptions
  ): Promise<AnalyzeSourceResult>;
  waitForPaint?: WaitForPaint;
}

export interface UsePaperImportResult {
  state: PaperImportState;
  setSourceMode(sourceMode: ImportSourceMode): void;
  selectFile(file: File | null): void;
  submit(): Promise<boolean>;
}

const defaultExtractionClient = createHttpPaperExtractionClient();

interface ExtractionFailure {
  code: DocumentExtractionErrorCode;
  message: string;
  retryable: boolean;
}

function scheduleAnimationFrame(callback: () => void): void {
  if (typeof globalThis.requestAnimationFrame === "function") {
    globalThis.requestAnimationFrame(() => callback());
    return;
  }
  globalThis.setTimeout(callback, 0);
}

export function waitForNextPaint(): Promise<void> {
  return new Promise((resolve) => {
    scheduleAnimationFrame(() => scheduleAnimationFrame(resolve));
  });
}

function validatePdf(file: File | null): ExtractionFailure | null {
  if (
    file === null ||
    !file.name.toLowerCase().endsWith(".pdf") ||
    file.type.toLowerCase() !== "application/pdf"
  ) {
    return { code: "UNSUPPORTED_FILE_TYPE", message: "Choose a PDF file.", retryable: false };
  }
  if (file.size > MAX_PDF_BYTES) {
    return { code: "FILE_TOO_LARGE", message: "Choose a PDF up to 50 MB.", retryable: false };
  }
  return null;
}

function extractionFailure(error: unknown): ExtractionFailure {
  return error instanceof PaperExtractionClientError
    ? { code: error.code, message: error.message, retryable: error.retryable }
    : {
        code: "PROVIDER_UPSTREAM",
        message: "PDF extraction could not be completed.",
        retryable: false
      };
}

function isBusyPhase(phase: PaperImportState["phase"]): boolean {
  return ["validating", "uploading", "extracting", "analyzing"].includes(phase);
}

export function usePaperImport({
  paperText,
  extractionClient = defaultExtractionClient,
  analyzeSource,
  waitForPaint = waitForNextPaint
}: UsePaperImportOptions): UsePaperImportResult {
  const [state, dispatch] = useReducer(importReducer, initialPaperImportState);
  const stateRef = useRef(state);
  stateRef.current = state;
  const paperTextRef = useRef(paperText);
  const requestIdRef = useRef(0);
  const activeControllerRef = useRef<AbortController | null>(null);

  const invalidateActiveRequest = useCallback(() => {
    requestIdRef.current += 1;
    activeControllerRef.current?.abort();
    activeControllerRef.current = null;
  }, []);

  useEffect(() => {
    if (paperTextRef.current === paperText) return;
    paperTextRef.current = paperText;
    if (stateRef.current.sourceMode === "text") {
      invalidateActiveRequest();
      dispatch({ type: "sourceModeChanged", sourceMode: "text" });
    }
  }, [invalidateActiveRequest, paperText]);

  useEffect(
    () => () => {
      invalidateActiveRequest();
    },
    [invalidateActiveRequest]
  );

  const setSourceMode = useCallback(
    (sourceMode: ImportSourceMode) => {
      if (stateRef.current.sourceMode === sourceMode) return;
      invalidateActiveRequest();
      dispatch({ type: "sourceModeChanged", sourceMode });
    },
    [invalidateActiveRequest]
  );

  const selectFile = useCallback(
    (file: File | null) => {
      invalidateActiveRequest();
      dispatch({ type: "fileSelected", file });
    },
    [invalidateActiveRequest]
  );

  const runAnalysis = useCallback(
    async (
      source: PaperAnalysisSource,
      requestId: number,
      signal: AbortSignal
    ): Promise<boolean> => {
      let readyWasAnnounced = false;
      const announceReady = async (): Promise<boolean> => {
        if (requestId !== requestIdRef.current || signal.aborted) return false;
        readyWasAnnounced = true;
        dispatch({ type: "analysisSucceeded", requestId });
        await waitForPaint();
        return requestId === requestIdRef.current && !signal.aborted;
      };

      let result: AnalyzeSourceResult;
      try {
        result = await analyzeSource(source, { signal, beforeNavigate: announceReady });
      } catch {
        result = {
          ok: false,
          code: "PROVIDER_UPSTREAM",
          message: "Paper analysis could not be completed.",
          retryable: false
        };
      }

      if (requestId !== requestIdRef.current) return false;
      if (result.ok) {
        return readyWasAnnounced ? true : announceReady();
      }
      if ("aborted" in result) return false;

      dispatch({
        type: "analysisFailed",
        requestId,
        code: result.code,
        message: result.message ?? "Paper analysis could not be completed.",
        retryable: result.retryable
      });
      return false;
    },
    [analyzeSource, waitForPaint]
  );

  const submit = useCallback(async (): Promise<boolean> => {
    const sourceMode = stateRef.current.sourceMode;
    const phase = stateRef.current.phase;
    const retainedDocument = stateRef.current.extractedDocument;
    const errorRetryable = stateRef.current.errorRetryable;
    let selectedFile = stateRef.current.selectedFile;
    const retainedPdfCannotRetry =
      sourceMode === "pdf" && retainedDocument !== null && phase !== "error";
    if (
      activeControllerRef.current !== null ||
      isBusyPhase(phase) ||
      retainedPdfCannotRetry ||
      (phase === "error" && errorRetryable !== true)
    ) {
      return false;
    }
    const requestId = ++requestIdRef.current;
    const controller = new AbortController();
    activeControllerRef.current = controller;

    try {
      if (sourceMode === "text") {
        dispatch({ type: "textAnalysisStarted", requestId });
        return await runAnalysis(
          { kind: "raw_text", text: paperTextRef.current },
          requestId,
          controller.signal
        );
      }

      if (retainedDocument !== null) {
        dispatch({ type: "analysisRetryStarted", requestId });
        return await runAnalysis(
          { kind: "extracted_document", document: retainedDocument },
          requestId,
          controller.signal
        );
      }

      dispatch({ type: "pdfValidationStarted", requestId });
      await waitForPaint();
      if (requestId !== requestIdRef.current || controller.signal.aborted) return false;
      const validationError = validatePdf(selectedFile);
      if (validationError !== null) {
        dispatch({ type: "extractionFailed", requestId, ...validationError });
        return false;
      }

      dispatch({ type: "pdfValidationSucceeded", requestId });
      let document;
      try {
        document = await extractionClient.extract(selectedFile!, {
          signal: controller.signal,
          onUploadComplete: () => {
            if (requestId === requestIdRef.current) {
              dispatch({ type: "uploadCompleted", requestId });
            }
          }
        });
      } catch (error) {
        if (requestId !== requestIdRef.current || controller.signal.aborted) return false;
        const failure = extractionFailure(error);
        dispatch({
          type: "extractionFailed",
          requestId,
          ...failure
        });
        return false;
      }

      if (requestId !== requestIdRef.current) return false;
      selectedFile = null;
      dispatch({ type: "extractionSucceeded", requestId, document });
      return await runAnalysis(
        { kind: "extracted_document", document },
        requestId,
        controller.signal
      );
    } finally {
      selectedFile = null;
      if (requestId === requestIdRef.current) activeControllerRef.current = null;
    }
  }, [extractionClient, runAnalysis, waitForPaint]);

  return { state, setSourceMode, selectFile, submit };
}
