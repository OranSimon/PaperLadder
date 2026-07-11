"use client";

import { useCallback, useMemo, useReducer, useRef } from "react";
import type {
  InquiryNode,
  InquiryType,
  KnowledgeCandidate,
  LearningInquiry
} from "@/modules/inquiry/types";
import type { AnnotationType, SourceAnchor } from "@/modules/paper-analysis/types";
import type { PaperStructure } from "@/modules/paper-structure/types";
import {
  conceptExtractionResponseSchema,
  defaultWorkspaceDependencies,
  paperIngestionResponseSchema,
  samplePaperText,
  type WorkspaceDependencies
} from "./workspaceDependencies";
import { initialWorkspaceState, workspaceReducer } from "./workspaceReducer";
import { createInquiryRecord } from "./workspaceTransitions";
import type { AnalysisTab, PendingInquiryRequest, WorkspaceState } from "./workspaceTypes";
import { selectActiveInquiry } from "./workspaceViewModels";

export interface StartInquiryInput {
  question: string;
  type: InquiryType;
  source: SourceAnchor;
}

export interface UsePaperWorkspaceResult {
  state: WorkspaceState;
  activeInquiry: LearningInquiry | null;
  setPaperText(value: string): void;
  loadSamplePaper(): void;
  analyzePaper(): Promise<void>;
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

async function ingestPaper(text: string): Promise<PaperStructure> {
  const response = await fetch("/api/papers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text })
  });
  if (!response.ok) {
    throw new Error(`Unable to ingest paper (${response.status}).`);
  }
  return paperIngestionResponseSchema.parse(await response.json()).paper;
}

async function extractConcepts(paper: PaperStructure) {
  const response = await fetch("/api/concepts/extract", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ paper })
  });
  if (!response.ok) {
    throw new Error(`Unable to extract concepts (${response.status}).`);
  }
  return conceptExtractionResponseSchema.parse(await response.json()).concepts;
}

export function usePaperWorkspace(
  dependencies: WorkspaceDependencies = defaultWorkspaceDependencies
): UsePaperWorkspaceResult {
  const [state, dispatch] = useReducer(workspaceReducer, initialWorkspaceState);
  const inquiryRequestId = useRef(0);

  const setPaperText = useCallback((value: string) => {
    dispatch({ type: "paperTextChanged", value });
  }, []);

  const loadSamplePaper = useCallback(() => {
    dispatch({ type: "paperTextChanged", value: samplePaperText });
  }, []);

  const analyzePaper = useCallback(async () => {
    inquiryRequestId.current += 1;
    dispatch({ type: "analysisStarted" });
    try {
      const paper = await ingestPaper(state.paperText);
      const concepts = await extractConcepts(paper);
      const analysis = await dependencies.paperAnalysisProvider.analyze({
        paper,
        concepts: concepts.map((item) => item.concept),
        originalText: state.paperText
      });
      dispatch({ type: "analysisSucceeded", analysis });
    } catch (error) {
      dispatch({ type: "analysisFailed", message: toErrorMessage(error) });
    }
  }, [dependencies, state.paperText]);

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

  return {
    state,
    activeInquiry,
    setPaperText,
    loadSamplePaper,
    analyzePaper,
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
