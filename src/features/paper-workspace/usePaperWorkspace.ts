"use client";

import { useCallback, useMemo, useReducer, useRef } from "react";
import type {
  InquiryNode,
  InquiryType,
  KnowledgeCandidate,
  LearningInquiry
} from "@/modules/inquiry/types";
import type {
  AnnotationType,
  RetryableAnalysisStage,
  SourceAnchor
} from "@/modules/paper-analysis/types";
import type { PaperAnalysisErrorCode } from "@/modules/paper-analysis/errors";
import type { PaperAnalysisSource } from "@/modules/paper-ingestion/analysisSource";
import {
  defaultWorkspaceDependencies,
  PaperAnalysisClientError,
  samplePaperText,
  type WorkspaceDependencies
} from "./workspaceDependencies";
import { initialWorkspaceState, workspaceReducer } from "./workspaceReducer";
import { createInquiryRecord } from "./workspaceTransitions";
import type { AnalysisTab, PendingInquiryRequest, WorkspaceState } from "./workspaceTypes";
import { selectActiveInquiry, selectRetryableAnalysisStages } from "./workspaceViewModels";

export interface StartInquiryInput {
  question: string;
  type: InquiryType;
  source: SourceAnchor;
}

export type AnalyzeSourceResult =
  | { ok: true }
  | { ok: false; aborted: true }
  | {
      ok: false;
      code: PaperAnalysisErrorCode;
      message?: string;
      retryable: boolean;
    };

export interface UsePaperWorkspaceResult {
  state: WorkspaceState;
  activeInquiry: LearningInquiry | null;
  retryableAnalysisStages: RetryableAnalysisStage[];
  setPaperText(value: string): void;
  loadSamplePaper(): void;
  analyzePaper(): Promise<void>;
  analyzeSource(
    source: PaperAnalysisSource,
    options?: { signal?: AbortSignal; beforeNavigate?(): Promise<boolean> }
  ): Promise<AnalyzeSourceResult>;
  retryAnalysisStage(stage: RetryableAnalysisStage): Promise<boolean>;
  selectAnalysisItem(itemId: string, tab: AnalysisTab, source: SourceAnchor): void;
  focusSource(source: SourceAnchor): void;
  startInquiry(input: StartInquiryInput): Promise<boolean>;
  submitFollowUp(
    inquiryId: string,
    parentNodeId: string,
    question: string,
    type: InquiryType,
    source: SourceAnchor
  ): Promise<boolean>;
  retryInquiry(): Promise<boolean>;
  reopenInquiry(inquiryId: string): void;
  closeInquiry(): void;
  toggleAnnotation(type: AnnotationType): void;
  selectTab(tab: AnalysisTab): void;
  saveKnowledge(input: Omit<KnowledgeCandidate, "id">): void;
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unable to complete the request.";
}

function analysisErrorMessage(error: unknown, fallback: string): string {
  return error instanceof PaperAnalysisClientError ? error.message : fallback;
}

function analysisFailure(error: unknown): {
  code: PaperAnalysisErrorCode;
  message: string;
  retryable: boolean;
} {
  return error instanceof PaperAnalysisClientError
    ? { code: error.code, message: error.message, retryable: error.retryable }
    : {
        code: "PROVIDER_UPSTREAM",
        message: "Paper analysis could not be completed.",
        retryable: false
      };
}

function cancelledAnalysisResult(): {
  ok: false;
  aborted: true;
} {
  return { ok: false, aborted: true };
}

function stageFailureMessage(stage: RetryableAnalysisStage): string {
  switch (stage) {
    case "overview":
      return "Overview analysis could not be completed.";
    case "concepts":
      return "Concept analysis could not be completed.";
    case "arguments":
      return "Argument analysis could not be completed.";
  }
}

export function usePaperWorkspace(
  dependencies: WorkspaceDependencies = defaultWorkspaceDependencies
): UsePaperWorkspaceResult {
  const [state, dispatch] = useReducer(workspaceReducer, initialWorkspaceState);
  const stateRef = useRef(state);
  stateRef.current = state;
  const analysisRequestId = useRef(0);
  const retryRequestId = useRef(0);
  const activeRetryStage = useRef<RetryableAnalysisStage | null>(null);
  const inquiryRequestId = useRef(0);

  const setPaperText = useCallback((value: string) => {
    analysisRequestId.current += 1;
    retryRequestId.current += 1;
    activeRetryStage.current = null;
    inquiryRequestId.current += 1;
    dispatch({ type: "paperTextChanged", value });
  }, []);

  const loadSamplePaper = useCallback(() => {
    analysisRequestId.current += 1;
    retryRequestId.current += 1;
    activeRetryStage.current = null;
    inquiryRequestId.current += 1;
    dispatch({ type: "paperTextChanged", value: samplePaperText });
  }, []);

  const analyzeSource = useCallback(
    async (
      source: PaperAnalysisSource,
      options?: { signal?: AbortSignal; beforeNavigate?(): Promise<boolean> }
    ): Promise<AnalyzeSourceResult> => {
      if (options?.signal?.aborted) return cancelledAnalysisResult();
      const requestId = ++analysisRequestId.current;
      retryRequestId.current += 1;
      activeRetryStage.current = null;
      inquiryRequestId.current += 1;
      dispatch({ type: "analysisStarted" });
      let resolveAbort: ((value: null) => void) | undefined;
      const abortPromise = new Promise<null>((resolve) => {
        resolveAbort = resolve;
      });
      const handleAbort = () => {
        if (requestId === analysisRequestId.current) {
          analysisRequestId.current += 1;
          dispatch({ type: "analysisCancelled" });
        }
        resolveAbort?.(null);
      };
      options?.signal?.addEventListener("abort", handleAbort, { once: true });
      try {
        const analysisRequest = dependencies.analysisClient.analyze(source);
        const analysis = options?.signal
          ? await Promise.race([analysisRequest, abortPromise])
          : await analysisRequest;
        if (analysis === null) return cancelledAnalysisResult();
        if (requestId !== analysisRequestId.current) return cancelledAnalysisResult();
        if (options?.beforeNavigate && !(await options.beforeNavigate())) {
          return cancelledAnalysisResult();
        }
        if (requestId !== analysisRequestId.current) return cancelledAnalysisResult();
        dispatch({ type: "analysisSucceeded", analysis, source });
        return { ok: true };
      } catch (error) {
        if (requestId !== analysisRequestId.current) return cancelledAnalysisResult();
        const failure = analysisFailure(error);
        dispatch({
          type: "analysisFailed",
          message: failure.message
        });
        return { ok: false, ...failure };
      } finally {
        options?.signal?.removeEventListener("abort", handleAbort);
      }
    },
    [dependencies]
  );

  const analyzePaper = useCallback(async () => {
    await analyzeSource({ kind: "raw_text", text: state.paperText });
  }, [analyzeSource, state.paperText]);

  const retryAnalysisStage = useCallback(
    async (stage: RetryableAnalysisStage) => {
      if (activeRetryStage.current !== null && activeRetryStage.current !== stage) return false;
      const analysis = state.analysis;
      const analysisSource = state.analysisSource;
      if (analysis === null || analysisSource === null) return false;
      const stageStatus = analysis.stageStatuses.find((status) => status.stage === stage);
      if (stageStatus?.status !== "failed" || stageStatus.retryable !== true) return false;

      const paperId = analysis.paperId;
      const requestId = ++retryRequestId.current;
      activeRetryStage.current = stage;
      dispatch({ type: "analysisStageRetryStarted", stage });
      try {
        const patch = await dependencies.analysisClient.retryStage(analysisSource, stage);
        const currentAnalysis = stateRef.current.analysis;
        if (
          requestId !== retryRequestId.current ||
          stateRef.current.analysisSource !== analysisSource ||
          currentAnalysis?.paperId !== paperId
        ) {
          return false;
        }
        if (
          patch.paperId !== paperId ||
          patch.metadata.provider !== analysis.metadata.provider ||
          patch.metadata.model !== analysis.metadata.model
        ) {
          dispatch({
            type: "analysisStageRetryFailed",
            stage,
            message: stageFailureMessage(stage)
          });
          return false;
        }
        dispatch({ type: "analysisStageRetrySucceeded", patch });
        return true;
      } catch (error) {
        if (
          requestId !== retryRequestId.current ||
          stateRef.current.analysisSource !== analysisSource ||
          stateRef.current.analysis?.paperId !== paperId
        ) {
          return false;
        }
        dispatch({
          type: "analysisStageRetryFailed",
          stage,
          message: analysisErrorMessage(error, stageFailureMessage(stage))
        });
        return false;
      } finally {
        if (requestId === retryRequestId.current) {
          activeRetryStage.current = null;
        }
      }
    },
    [dependencies, state.analysis, state.analysisSource]
  );

  const selectAnalysisItem = useCallback(
    (itemId: string, tab: AnalysisTab, source: SourceAnchor) => {
      inquiryRequestId.current += 1;
      dispatch({ type: "analysisItemSelected", itemId, tab, source });
    },
    []
  );

  const focusSource = useCallback((source: SourceAnchor) => {
    dispatch({ type: "sourceFocused", source });
  }, []);

  const startInquiry = useCallback(
    async (input: StartInquiryInput) => {
      const request: PendingInquiryRequest = { kind: "root", ...input };
      const requestId = ++inquiryRequestId.current;
      dispatch({ type: "inquiryStarted", request });
      try {
        if (state.analysis === null) {
          throw new Error("Analyze a paper before starting an inquiry.");
        }
        const answer = await dependencies.inquiryAnswerProvider.answer({
          ...input,
          analysis: state.analysis
        });
        if (requestId !== inquiryRequestId.current) return false;
        const inquiry = createInquiryRecord({
          inquiryId: dependencies.makeId("inquiry"),
          nodeId: dependencies.makeId("inquiry_node"),
          ...input,
          answer
        });
        dispatch({ type: "inquiryOpened", inquiry });
        return true;
      } catch (error) {
        if (requestId !== inquiryRequestId.current) return false;
        dispatch({ type: "inquiryFailed", message: toErrorMessage(error) });
        return false;
      }
    },
    [dependencies, state.analysis]
  );

  const submitFollowUp = useCallback(
    async (
      inquiryId: string,
      parentNodeId: string,
      question: string,
      type: InquiryType,
      source: SourceAnchor
    ) => {
      const request: PendingInquiryRequest = {
        kind: "followUp",
        inquiryId,
        parentNodeId,
        question,
        type,
        source
      };
      const requestId = ++inquiryRequestId.current;
      dispatch({ type: "inquiryStarted", request });
      try {
        if (state.analysis === null) {
          throw new Error("Analyze a paper before submitting a follow-up.");
        }
        const answer = await dependencies.inquiryAnswerProvider.answer({
          question,
          type,
          source,
          analysis: state.analysis,
          parentInquiryNodeId: parentNodeId
        });
        if (requestId !== inquiryRequestId.current) return false;
        const node: InquiryNode = {
          id: dependencies.makeId("inquiry_node"),
          question,
          type,
          answer,
          source,
          children: []
        };
        dispatch({ type: "followUpAdded", inquiryId, parentNodeId, node });
        return true;
      } catch (error) {
        if (requestId !== inquiryRequestId.current) return false;
        dispatch({ type: "inquiryFailed", message: toErrorMessage(error) });
        return false;
      }
    },
    [dependencies, state.analysis]
  );

  const retryInquiry = useCallback(async () => {
    const pending = state.pendingInquiry;
    if (pending === null) return false;
    if (pending.kind === "root") {
      return startInquiry(pending);
    }
    return submitFollowUp(
      pending.inquiryId,
      pending.parentNodeId,
      pending.question,
      pending.type,
      pending.source
    );
  }, [startInquiry, state.pendingInquiry, submitFollowUp]);

  const reopenInquiry = useCallback((inquiryId: string) => {
    inquiryRequestId.current += 1;
    dispatch({ type: "inquiryReopened", inquiryId });
  }, []);

  const closeInquiry = useCallback(() => {
    inquiryRequestId.current += 1;
    dispatch({ type: "inquiryClosed" });
  }, []);

  const toggleAnnotation = useCallback((type: AnnotationType) => {
    dispatch({ type: "annotationToggled", annotationType: type });
  }, []);

  const selectTab = useCallback((tab: AnalysisTab) => {
    dispatch({ type: "tabSelected", tab });
  }, []);

  const saveKnowledge = useCallback(
    (input: Omit<KnowledgeCandidate, "id">) => {
      dispatch({
        type: "knowledgeSaved",
        candidate: { ...input, id: dependencies.makeId("knowledge") }
      });
    },
    [dependencies]
  );

  const activeInquiry = useMemo(() => selectActiveInquiry(state), [state]);
  const retryableAnalysisStages = useMemo(() => selectRetryableAnalysisStages(state), [state]);

  return {
    state,
    activeInquiry,
    retryableAnalysisStages,
    setPaperText,
    loadSamplePaper,
    analyzePaper,
    analyzeSource,
    retryAnalysisStage,
    selectAnalysisItem,
    focusSource,
    startInquiry,
    submitFollowUp,
    retryInquiry,
    reopenInquiry,
    closeInquiry,
    toggleAnnotation,
    selectTab,
    saveKnowledge
  };
}
