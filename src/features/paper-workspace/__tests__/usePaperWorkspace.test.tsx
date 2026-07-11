import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { InquiryAnswer } from "@/modules/inquiry/types";
import type { PaperAnalysis, SourceAnchor } from "@/modules/paper-analysis/types";
import type { WorkspaceDependencies } from "../workspaceDependencies";
import { usePaperWorkspace } from "../usePaperWorkspace";
import {
  selectActiveInquiry,
  selectCurrentSection,
  selectInteractionHistory,
  selectIsInquirySaved,
  selectVisibleAnnotations
} from "../workspaceViewModels";

const source: SourceAnchor = {
  paperId: "paper_1",
  sectionId: "section_1",
  blockId: "block_1",
  startOffset: 0,
  endOffset: 9,
  quote: "Attention"
};

const testAnalysis: PaperAnalysis = {
  id: "analysis_1",
  paperId: "paper_1",
  document: {
    id: "document_1",
    title: "Attention Paper",
    authors: [],
    year: 2026,
    venue: "Test",
    sections: [
      {
        id: "section_1",
        title: "Abstract",
        blocks: [{ id: "block_1", kind: "paragraph", text: "Attention removes recurrence." }],
        conceptCount: 1,
        claimCount: 1
      }
    ]
  },
  overview: {
    researchQuestion: { id: "question_1", label: "Question", summary: "Summary", source },
    contributions: [],
    method: { id: "method_1", label: "Method", summary: "Summary", source },
    findings: [],
    limitations: []
  },
  arguments: [],
  concepts: [],
  annotations: [
    {
      id: "annotation_1",
      type: "concept",
      label: "Attention",
      source,
      target: { kind: "concept", itemId: "concept_mention_1" }
    },
    {
      id: "annotation_2",
      type: "claim",
      label: "No recurrence",
      source,
      target: { kind: "argument", itemId: "argument_1" }
    }
  ]
};

const rootAnswer: InquiryAnswer = {
  summary: "It enables parallel processing.",
  reasoningChain: ["Tokens need not wait for previous hidden states."],
  involvedConcepts: ["Attention"],
  supportingSources: [source],
  suggestedFollowUps: [],
  source
};

const followUpAnswer: InquiryAnswer = {
  ...rootAnswer,
  summary: "Self-attention replaces recurrent state updates."
};

const paper = {
  id: "paper_1",
  title: "Attention Paper",
  sections: [
    {
      id: "section_1",
      title: "Abstract",
      paragraphs: ["Attention removes recurrence."],
      sourceSpan: { sectionId: "section_1", paragraphIndex: 0, startOffset: 0, endOffset: 29 }
    }
  ],
  createdAt: "2026-07-10T12:00:00.000Z"
};

const concepts = [
  {
    concept: {
      id: "concept_1",
      name: "Attention",
      description: "Token interactions",
      sourceSpans: [{ sectionId: "section_1", paragraphIndex: 0, startOffset: 0, endOffset: 9 }]
    },
    state: null
  }
];

function fetchMockForPaperAndConcepts(input: string | URL | Request, init?: RequestInit) {
  const url = String(input);
  if (url === "/api/papers") {
    expect(init?.method).toBe("POST");
    return Promise.resolve(
      new Response(
        JSON.stringify({
          paper,
          job: {
            id: "job_1",
            kind: "paper_ingestion",
            state: "completed",
            createdAt: "2026-07-10T12:00:00.000Z",
            updatedAt: "2026-07-10T12:00:01.000Z"
          }
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
  }
  if (url === "/api/concepts/extract") {
    expect(init?.method).toBe("POST");
    return Promise.resolve(
      new Response(JSON.stringify({ concepts }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      })
    );
  }
  return Promise.reject(new Error(`Unexpected endpoint: ${url}`));
}

function createDependencies(): WorkspaceDependencies {
  let id = 0;
  return {
    paperAnalysisProvider: { analyze: vi.fn().mockResolvedValue(testAnalysis) },
    inquiryAnswerProvider: {
      answer: vi.fn().mockResolvedValueOnce(rootAnswer).mockResolvedValueOnce(followUpAnswer)
    },
    makeId: vi.fn((prefix: string) => `${prefix}_${++id}`)
  };
}

async function analyze(
  result: ReturnType<typeof renderHook<ReturnType<typeof usePaperWorkspace>, unknown>>["result"]
) {
  act(() => result.current.setPaperText("Paper source text"));
  await act(async () => result.current.analyzePaper());
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("usePaperWorkspace", () => {
  it("loads the bundled sample with its curated paper analysis", async () => {
    vi.stubGlobal("fetch", vi.fn(fetchMockForPaperAndConcepts));
    const { result } = renderHook(() => usePaperWorkspace());

    act(() => result.current.loadSamplePaper());
    await act(async () => result.current.analyzePaper());

    expect(result.current.state.analysis?.document).toMatchObject({
      title: "Attention Is All You Need",
      authors: expect.arrayContaining(["Ashish Vaswani", "Noam Shazeer"]),
      year: 2017,
      venue: "NeurIPS"
    });
    expect(result.current.state.analysis?.overview.researchQuestion.summary).toContain(
      "Can attention replace recurrence"
    );
  });

  it("moves from import to workspace after ingestion, extraction, and analysis", async () => {
    vi.stubGlobal("fetch", vi.fn(fetchMockForPaperAndConcepts));
    const dependencies = createDependencies();
    const { result } = renderHook(() => usePaperWorkspace(dependencies));

    await analyze(result);

    expect(result.current.state.mode).toBe("workspace");
    expect(result.current.state.analysis).toEqual(testAnalysis);
    expect(dependencies.paperAnalysisProvider.analyze).toHaveBeenCalledWith(
      expect.objectContaining({ originalText: "Paper source text", paper })
    );
  });

  it("adds an answered follow-up beneath the selected inquiry node", async () => {
    vi.stubGlobal("fetch", vi.fn(fetchMockForPaperAndConcepts));
    const dependencies = createDependencies();
    const { result } = renderHook(() => usePaperWorkspace(dependencies));
    await analyze(result);

    await act(async () =>
      result.current.startInquiry({ question: "Why remove recurrence?", type: "logic", source })
    );
    const inquiry = result.current.activeInquiry!;
    await act(async () =>
      result.current.submitFollowUp(
        inquiry.id,
        inquiry.tree.id,
        "What replaces recurrence?",
        "mechanism",
        source
      )
    );

    expect(dependencies.inquiryAnswerProvider.answer).toHaveBeenCalledTimes(2);
    expect(dependencies.inquiryAnswerProvider.answer).toHaveBeenLastCalledWith(
      expect.objectContaining({ parentInquiryNodeId: inquiry.tree.id })
    );
    expect(result.current.activeInquiry?.tree.children).toEqual([
      expect.objectContaining({ question: "What replaces recurrence?", answer: followUpAnswer })
    ]);
  });

  it("preserves and retries a failed root inquiry", async () => {
    vi.stubGlobal("fetch", vi.fn(fetchMockForPaperAndConcepts));
    const dependencies = createDependencies();
    vi.mocked(dependencies.inquiryAnswerProvider.answer)
      .mockReset()
      .mockRejectedValueOnce(new Error("Answer service unavailable"))
      .mockResolvedValueOnce(rootAnswer);
    const { result } = renderHook(() => usePaperWorkspace(dependencies));
    await analyze(result);

    await act(async () =>
      result.current.startInquiry({ question: "Why remove recurrence?", type: "logic", source })
    );

    expect(result.current.state).toMatchObject({
      sidebarMode: "inquiry",
      status: "error",
      error: "Answer service unavailable",
      pendingInquiry: { kind: "root", question: "Why remove recurrence?", type: "logic", source }
    });
    expect(result.current.activeInquiry).toBeNull();

    await act(async () => result.current.retryInquiry());

    expect(result.current.activeInquiry?.originalQuestion).toBe("Why remove recurrence?");
    expect(result.current.state.pendingInquiry).toBeNull();
  });

  it("preserves failed follow-up context and retries beneath the same parent", async () => {
    vi.stubGlobal("fetch", vi.fn(fetchMockForPaperAndConcepts));
    const dependencies = createDependencies();
    vi.mocked(dependencies.inquiryAnswerProvider.answer)
      .mockReset()
      .mockResolvedValueOnce(rootAnswer)
      .mockRejectedValueOnce(new Error("Follow-up failed"))
      .mockResolvedValueOnce(followUpAnswer);
    const { result } = renderHook(() => usePaperWorkspace(dependencies));
    await analyze(result);
    await act(async () =>
      result.current.startInquiry({ question: "Why remove recurrence?", type: "logic", source })
    );
    const inquiry = result.current.activeInquiry!;

    await act(async () =>
      result.current.submitFollowUp(
        inquiry.id,
        inquiry.tree.id,
        "What replaces recurrence?",
        "mechanism",
        source
      )
    );

    expect(result.current.state.pendingInquiry).toMatchObject({
      kind: "followUp",
      inquiryId: inquiry.id,
      parentNodeId: inquiry.tree.id,
      question: "What replaces recurrence?"
    });
    expect(result.current.activeInquiry?.tree.children).toHaveLength(0);

    await act(async () => result.current.retryInquiry());

    expect(result.current.activeInquiry?.tree.children[0]).toMatchObject({
      question: "What replaces recurrence?",
      answer: followUpAnswer
    });
  });

  it("ignores an obsolete inquiry completion that resolves out of order", async () => {
    vi.stubGlobal("fetch", vi.fn(fetchMockForPaperAndConcepts));
    const dependencies = createDependencies();
    let resolveFirst!: (answer: InquiryAnswer) => void;
    let resolveSecond!: (answer: InquiryAnswer) => void;
    vi.mocked(dependencies.inquiryAnswerProvider.answer)
      .mockReset()
      .mockImplementationOnce(
        () =>
          new Promise<InquiryAnswer>((resolve) => {
            resolveFirst = resolve;
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise<InquiryAnswer>((resolve) => {
            resolveSecond = resolve;
          })
      );
    const { result } = renderHook(() => usePaperWorkspace(dependencies));
    await analyze(result);

    let firstRequest!: Promise<boolean>;
    let secondRequest!: Promise<boolean>;
    act(() => {
      firstRequest = result.current.startInquiry({ question: "First?", type: "logic", source });
      secondRequest = result.current.startInquiry({ question: "Second?", type: "term", source });
    });
    await act(async () => {
      resolveSecond(followUpAnswer);
      await secondRequest;
    });
    await act(async () => {
      resolveFirst(rootAnswer);
      await firstRequest;
    });

    expect(result.current.state.inquiries).toHaveLength(1);
    expect(result.current.activeInquiry?.originalQuestion).toBe("Second?");
  });

  it("keeps analysis failures recoverable in import mode", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("Service unavailable", { status: 503 }))
    );
    const dependencies = createDependencies();
    const { result } = renderHook(() => usePaperWorkspace(dependencies));

    await analyze(result);

    expect(result.current.state).toMatchObject({
      mode: "import",
      status: "error",
      paperText: "Paper source text",
      error: "Unable to ingest paper (503)."
    });
  });

  it("derives display data from canonical workspace state", async () => {
    vi.stubGlobal("fetch", vi.fn(fetchMockForPaperAndConcepts));
    const dependencies = createDependencies();
    const { result } = renderHook(() => usePaperWorkspace(dependencies));
    await analyze(result);
    await act(async () =>
      result.current.startInquiry({ question: "Why remove recurrence?", type: "logic", source })
    );

    const inquiry = result.current.activeInquiry!;
    act(() => result.current.toggleAnnotation("claim"));
    act(() =>
      result.current.saveKnowledge({
        inquiryId: inquiry.id,
        type: "paper_specific_insight",
        title: "Parallel processing",
        source,
        question: inquiry.originalQuestion,
        reasoningChain: inquiry.answer.reasoningChain,
        relatedConcepts: inquiry.answer.involvedConcepts
      })
    );

    expect(selectActiveInquiry(result.current.state)).toEqual(result.current.activeInquiry);
    expect(selectCurrentSection(result.current.state)?.id).toBe("section_1");
    expect(selectVisibleAnnotations(result.current.state).map((item) => item.id)).toEqual([
      "annotation_1"
    ]);
    expect(selectInteractionHistory(result.current.state)).toEqual([result.current.activeInquiry]);
    expect(selectIsInquirySaved(result.current.state, inquiry.id)).toBe(true);
  });
});
