import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExtractedDocument } from "@/modules/document-extraction/types";
import type { InquiryAnswer } from "@/modules/inquiry/types";
import type { PaperAnalysisSource } from "@/modules/paper-ingestion/analysisSource";
import type {
  AnalysisStagePatch,
  PaperAnalysis,
  SourceAnchor
} from "@/modules/paper-analysis/types";
import {
  createHttpPaperAnalysisClient,
  PaperAnalysisClientError,
  type WorkspaceDependencies
} from "../workspaceDependencies";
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
  selectedText: "Attention"
};

const paperText = "Paper source text with enough detail for a grounded analysis request.";

function rawTextSource(text: string) {
  return { kind: "raw_text" as const, text };
}

const extractedDocument: ExtractedDocument = {
  fileName: "paper.pdf",
  mimeType: "application/pdf",
  pageCount: 1,
  pages: [{ pageNumber: 1, blocks: [{ kind: "text", text: paperText }] }],
  warnings: [],
  metadata: { provider: "mock", model: "mock", durationMs: 20 }
};

const extractedSource: PaperAnalysisSource = {
  kind: "extracted_document",
  document: extractedDocument
};

const testAnalysis: PaperAnalysis = {
  id: "analysis_1",
  paperId: "paper_1",
  document: {
    id: "paper_1",
    title: "Attention Paper",
    sections: [
      {
        id: "section_1",
        paperId: "paper_1",
        title: "Abstract",
        order: 0,
        level: 1,
        blockIds: ["block_1"]
      }
    ],
    blocks: [
      {
        id: "block_1",
        paperId: "paper_1",
        sectionId: "section_1",
        order: 0,
        kind: "paragraph",
        text: "Attention removes recurrence."
      }
    ],
    parseWarnings: [],
    createdAt: "2026-01-01T00:00:00.000Z"
  },
  overview: {
    objective: {
      id: "objective_1",
      text: "Summary",
      provenance: { sourceAnchors: [source], basis: "explicit_statement", confidence: 1 }
    },
    researchQuestion: {
      id: "question_1",
      text: "Summary",
      provenance: { sourceAnchors: [source], basis: "explicit_statement", confidence: 1 }
    },
    coreContributions: [],
    methodSummary: [],
    mainFindings: [],
    limitations: []
  },
  concepts: [],
  argumentNodes: [],
  argumentRelations: [],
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
  ],
  metadata: {
    provider: "mock",
    model: "mock",
    generatedAt: "2026-01-01T00:00:00.000Z",
    pipelineVersion: "test",
    promptVersions: { overview: "test", concepts: "test", arguments: "test" }
  },
  stageStatuses: [
    { stage: "structure", status: "completed" },
    { stage: "overview", status: "completed" },
    { stage: "concepts", status: "completed" },
    { stage: "arguments", status: "failed", message: "Arguments failed.", retryable: true }
  ],
  validationWarnings: []
};

const testArgumentPatch: AnalysisStagePatch = {
  stage: "arguments",
  paperId: "paper_1",
  argumentNodes: [
    {
      id: "argument_retry",
      kind: "claim",
      statement: "Attention removes recurrence.",
      provenance: { sourceAnchors: [source], basis: "explicit_statement", confidence: 1 }
    }
  ],
  argumentRelations: [],
  annotations: [],
  warnings: [],
  status: { stage: "arguments", status: "completed" },
  metadata: {
    provider: "mock",
    model: "mock",
    generatedAt: "2026-01-02T00:00:00.000Z",
    durationMs: 12,
    promptVersion: "test-retry"
  }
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

function analysisForPaper(paperId: string): PaperAnalysis {
  const nextSource: SourceAnchor = {
    ...source,
    paperId,
    sectionId: `${paperId}_section`,
    blockId: `${paperId}_block`
  };
  return {
    ...testAnalysis,
    id: `${paperId}_analysis`,
    paperId,
    document: {
      ...testAnalysis.document,
      id: paperId,
      sections: [
        {
          ...testAnalysis.document.sections[0],
          id: nextSource.sectionId,
          paperId,
          blockIds: [nextSource.blockId]
        }
      ],
      blocks: [
        {
          ...testAnalysis.document.blocks[0],
          id: nextSource.blockId,
          paperId,
          sectionId: nextSource.sectionId
        }
      ]
    },
    overview: {
      ...testAnalysis.overview!,
      objective: {
        ...testAnalysis.overview!.objective,
        provenance: { ...testAnalysis.overview!.objective.provenance, sourceAnchors: [nextSource] }
      },
      researchQuestion: {
        ...testAnalysis.overview!.researchQuestion,
        provenance: {
          ...testAnalysis.overview!.researchQuestion.provenance,
          sourceAnchors: [nextSource]
        }
      }
    },
    annotations: testAnalysis.annotations.map((annotation) => ({
      ...annotation,
      source: nextSource
    }))
  };
}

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

function createDependencies(): WorkspaceDependencies {
  let id = 0;
  return {
    analysisClient: {
      analyze: vi.fn().mockResolvedValue(testAnalysis),
      retryStage: vi.fn().mockResolvedValue(testArgumentPatch)
    },
    inquiryAnswerProvider: {
      answer: vi.fn().mockResolvedValueOnce(rootAnswer).mockResolvedValueOnce(followUpAnswer)
    },
    makeId: vi.fn((prefix: string) => `${prefix}_${++id}`)
  };
}

async function analyze(
  result: ReturnType<typeof renderHook<ReturnType<typeof usePaperWorkspace>, unknown>>["result"]
) {
  act(() => result.current.setPaperText(paperText));
  await act(async () => result.current.analyzePaper());
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("PaperAnalysisClient", () => {
  it("posts one strict full-analysis request through the injected fetch", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({ kind: "full", analysis: testAnalysis }, { status: 200 })
    );
    const client = createHttpPaperAnalysisClient(fetcher);

    await expect(client.analyze(rawTextSource(paperText.repeat(4)))).resolves.toEqual(testAnalysis);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher).toHaveBeenCalledWith("/api/papers/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "full", source: rawTextSource(paperText.repeat(4)) })
    });
  });

  it("accepts page provenance on canonical blocks in a full analysis response", async () => {
    const analysisWithPageProvenance = {
      ...testAnalysis,
      document: {
        ...testAnalysis.document,
        blocks: [{ ...testAnalysis.document.blocks[0], pageNumber: 1 }]
      }
    };
    const fetcher = vi.fn(async () =>
      Response.json({ kind: "full", analysis: analysisWithPageProvenance }, { status: 200 })
    );
    const client = createHttpPaperAnalysisClient(fetcher);

    await expect(client.analyze(extractedSource)).resolves.toEqual(analysisWithPageProvenance);
    expect(fetcher).toHaveBeenCalledWith("/api/papers/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "full", source: extractedSource })
    });
  });

  it("posts a strict single-stage request through the injected fetch", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({ kind: "stage", patch: testArgumentPatch }, { status: 200 })
    );
    const client = createHttpPaperAnalysisClient(fetcher);

    await expect(
      client.retryStage(rawTextSource(paperText.repeat(4)), "arguments")
    ).resolves.toEqual(testArgumentPatch);
    expect(fetcher).toHaveBeenCalledWith("/api/papers/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "stage",
        source: rawTextSource(paperText.repeat(4)),
        stage: "arguments"
      })
    });
  });

  it("posts the exact extracted source for a browser stage retry", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({ kind: "stage", patch: testArgumentPatch }, { status: 200 })
    );
    const client = createHttpPaperAnalysisClient(fetcher);

    await expect(client.retryStage(extractedSource, "arguments")).resolves.toEqual(
      testArgumentPatch
    );
    expect(fetcher).toHaveBeenCalledWith("/api/papers/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "stage", source: extractedSource, stage: "arguments" })
    });
  });

  it("rejects a stage patch that contradicts the requested stage", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({ kind: "stage", patch: testArgumentPatch }, { status: 200 })
    );
    const client = createHttpPaperAnalysisClient(fetcher);

    await expect(client.retryStage(rawTextSource(paperText.repeat(4)), "concepts")).rejects.toThrow(
      "The paper analysis service returned an invalid response."
    );
  });

  it("rejects unknown fields in an otherwise valid stage patch", async () => {
    const fetcher = vi.fn(async () =>
      Response.json(
        {
          kind: "stage",
          patch: { ...testArgumentPatch, reasoning_content: "private raw model marker" }
        },
        { status: 200 }
      )
    );
    const client = createHttpPaperAnalysisClient(fetcher);

    await expect(
      client.retryStage(rawTextSource(paperText.repeat(4)), "arguments")
    ).rejects.toThrow("The paper analysis service returned an invalid response.");
  });

  it("rejects reasoning content nested in an otherwise valid full analysis", async () => {
    const rawMarker = "private full-analysis reasoning marker";
    const fetcher = vi.fn(async () =>
      Response.json(
        {
          kind: "full",
          analysis: { ...testAnalysis, reasoning_content: rawMarker }
        },
        { status: 200 }
      )
    );
    const client = createHttpPaperAnalysisClient(fetcher);

    const request = client.analyze(rawTextSource(paperText.repeat(4)));
    await expect(request).rejects.toThrow(
      "The paper analysis service returned an invalid response."
    );
    await expect(request).rejects.not.toThrow(rawMarker);
  });

  it("rejects reasoning content nested in otherwise valid stage metadata", async () => {
    const rawMarker = "private stage-metadata reasoning marker";
    const fetcher = vi.fn(async () =>
      Response.json(
        {
          kind: "stage",
          patch: {
            ...testArgumentPatch,
            metadata: { ...testArgumentPatch.metadata, reasoning_content: rawMarker }
          }
        },
        { status: 200 }
      )
    );
    const client = createHttpPaperAnalysisClient(fetcher);

    const request = client.retryStage(rawTextSource(paperText.repeat(4)), "arguments");
    await expect(request).rejects.toThrow(
      "The paper analysis service returned an invalid response."
    );
    await expect(request).rejects.not.toThrow(rawMarker);
  });

  it("rejects unknown fields nested in a full-analysis array item", async () => {
    const rawMarker = "private block-array marker";
    const fetcher = vi.fn(async () =>
      Response.json(
        {
          kind: "full",
          analysis: {
            ...testAnalysis,
            document: {
              ...testAnalysis.document,
              blocks: [
                {
                  ...testAnalysis.document.blocks[0],
                  pageNumber: 1,
                  unexpected_detail: rawMarker
                }
              ]
            }
          }
        },
        { status: 200 }
      )
    );
    const client = createHttpPaperAnalysisClient(fetcher);

    const request = client.analyze(rawTextSource(paperText.repeat(4)));
    await expect(request).rejects.toThrow(
      "The paper analysis service returned an invalid response."
    );
    await expect(request).rejects.not.toThrow(rawMarker);
  });

  it("redacts malformed success payload details", async () => {
    const fetcher = vi.fn(async () =>
      Response.json(
        { kind: "full", analysis: { reasoning_content: "private raw model marker" } },
        { status: 200 }
      )
    );
    const client = createHttpPaperAnalysisClient(fetcher);

    const request = client.analyze(rawTextSource(paperText.repeat(4)));
    await expect(request).rejects.toThrow(
      "The paper analysis service returned an invalid response."
    );
    await expect(request).rejects.not.toThrow(/reasoning_content|private raw model marker/);
  });

  it("rejects a full analysis whose document is bound to another paper", async () => {
    const fetcher = vi.fn(async () =>
      Response.json(
        {
          kind: "full",
          analysis: {
            ...testAnalysis,
            paperId: "paper_other"
          }
        },
        { status: 200 }
      )
    );
    const client = createHttpPaperAnalysisClient(fetcher);

    await expect(client.analyze(rawTextSource(paperText.repeat(4)))).rejects.toThrow(
      "The paper analysis service returned an invalid response."
    );
  });

  it("uses fixed public messages instead of raw server error bodies", async () => {
    const fetcher = vi.fn(async () =>
      Response.json(
        {
          error: {
            code: "PAPER_TOO_SHORT",
            message: "raw server marker with reasoning_content",
            retryable: false
          }
        },
        { status: 400 }
      )
    );
    const client = createHttpPaperAnalysisClient(fetcher);

    const request = client.analyze(rawTextSource(paperText.repeat(4)));
    await expect(request).rejects.toMatchObject({
      name: "PaperAnalysisClientError",
      code: "PAPER_TOO_SHORT",
      retryable: false,
      message: "Paste at least 200 characters of paper text."
    });
    await expect(request).rejects.not.toThrow(/raw server marker|reasoning_content/);
  });

  it("preserves retryable analysis error metadata from the public response", async () => {
    const fetcher = vi.fn(async () =>
      Response.json(
        {
          error: {
            code: "PROVIDER_TIMEOUT",
            message: "private upstream timeout marker",
            retryable: true
          }
        },
        { status: 504 }
      )
    );
    const client = createHttpPaperAnalysisClient(fetcher);

    await expect(client.analyze(extractedSource)).rejects.toMatchObject({
      name: "PaperAnalysisClientError",
      code: "PROVIDER_TIMEOUT",
      retryable: true,
      message: "The analysis provider timed out."
    });
  });

  it("redacts transport failure details", async () => {
    const fetcher = vi.fn(async () => {
      throw new Error("network raw body reasoning_content secret");
    });
    const client = createHttpPaperAnalysisClient(fetcher);

    const request = client.analyze(rawTextSource(paperText.repeat(4)));
    await expect(request).rejects.toThrow("Unable to reach the paper analysis service.");
    await expect(request).rejects.not.toThrow(/network raw body|reasoning_content|secret/);
  });
});

describe("usePaperWorkspace", () => {
  it("moves from import to workspace after one server analysis request", async () => {
    const dependencies = createDependencies();
    const { result } = renderHook(() => usePaperWorkspace(dependencies));

    await analyze(result);

    expect(result.current.state.mode).toBe("workspace");
    expect(result.current.state.analysis).toEqual(testAnalysis);
    expect(result.current.state.analysisSource).toEqual(rawTextSource(paperText));
    expect(dependencies.analysisClient.analyze).toHaveBeenCalledOnce();
    expect(dependencies.analysisClient.analyze).toHaveBeenCalledWith(rawTextSource(paperText));
  });

  it("analyzes and retains an exact extracted-document source", async () => {
    const dependencies = createDependencies();
    const { result } = renderHook(() => usePaperWorkspace(dependencies));

    let outcome!: { ok: boolean; message?: string };
    await act(async () => {
      outcome = await result.current.analyzeSource(extractedSource);
    });

    expect(outcome).toEqual({ ok: true });
    expect(dependencies.analysisClient.analyze).toHaveBeenCalledWith(extractedSource);
    expect(result.current.state.analysisSource).toBe(extractedSource);
    expect(result.current.state.analysis).toEqual(testAnalysis);
  });

  it("reuses the retained extracted document for stage retry", async () => {
    const dependencies = createDependencies();
    const { result } = renderHook(() => usePaperWorkspace(dependencies));
    await act(async () => {
      await result.current.analyzeSource(extractedSource);
    });

    await act(async () => {
      await result.current.retryAnalysisStage("arguments");
    });

    expect(dependencies.analysisClient.retryStage).toHaveBeenCalledWith(
      extractedSource,
      "arguments"
    );
    expect(result.current.state.analysisSource).toBe(extractedSource);
  });

  it("returns safe analysis failure details to the import coordinator", async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.analysisClient.analyze).mockRejectedValueOnce(
      new PaperAnalysisClientError("PROVIDER_TIMEOUT", "The analysis provider timed out.", true)
    );
    const { result } = renderHook(() => usePaperWorkspace(dependencies));

    let outcome!: {
      ok: boolean;
      code?: string;
      message?: string;
      retryable?: boolean;
    };
    await act(async () => {
      outcome = await result.current.analyzeSource(extractedSource);
    });

    expect(outcome).toEqual({
      ok: false,
      code: "PROVIDER_TIMEOUT",
      message: "The analysis provider timed out.",
      retryable: true
    });
    expect(result.current.state.analysisSource).toBeNull();
  });

  it("waits for the import coordinator before navigating to a successful workspace", async () => {
    const dependencies = createDependencies();
    const allowNavigation = createDeferred<boolean>();
    const beforeNavigate = vi.fn(() => allowNavigation.promise);
    const { result } = renderHook(() => usePaperWorkspace(dependencies));

    let request!: Promise<{ ok: boolean }>;
    act(() => {
      request = result.current.analyzeSource(extractedSource, { beforeNavigate });
    });
    await act(async () => Promise.resolve());

    expect(beforeNavigate).toHaveBeenCalledOnce();
    expect(result.current.state).toMatchObject({ mode: "import", status: "analyzing" });

    await act(async () => {
      allowNavigation.resolve(true);
      await request;
    });
    expect(result.current.state).toMatchObject({ mode: "workspace", status: "ready" });
  });

  it("does not commit an extracted analysis after its coordinating signal aborts", async () => {
    const pending = createDeferred<PaperAnalysis>();
    const dependencies = createDependencies();
    vi.mocked(dependencies.analysisClient.analyze).mockReset().mockReturnValueOnce(pending.promise);
    const controller = new AbortController();
    const { result } = renderHook(() => usePaperWorkspace(dependencies));

    let request!: Promise<{ ok: boolean; message?: string }>;
    act(() => {
      request = result.current.analyzeSource(extractedSource, { signal: controller.signal });
    });
    act(() => controller.abort());
    await expect(request).resolves.toEqual({ ok: false, aborted: true });

    await act(async () => {
      pending.resolve(testAnalysis);
      await Promise.resolve();
    });
    expect(result.current.state).toMatchObject({
      mode: "import",
      status: "idle",
      analysis: null,
      analysisSource: null
    });
  });

  it("retries only the selected stage and commits its validated patch", async () => {
    const dependencies = createDependencies();
    const { result } = renderHook(() => usePaperWorkspace(dependencies));
    await analyze(result);

    expect(result.current.retryableAnalysisStages).toEqual(["arguments"]);
    let applied!: boolean;
    await act(async () => {
      applied = await result.current.retryAnalysisStage("arguments");
    });

    expect(applied).toBe(true);
    expect(dependencies.analysisClient.retryStage).toHaveBeenCalledOnce();
    expect(dependencies.analysisClient.retryStage).toHaveBeenCalledWith(
      rawTextSource(paperText),
      "arguments"
    );
    expect(result.current.state.analysis?.overview).toEqual(testAnalysis.overview);
    expect(result.current.state.analysis?.argumentNodes).toEqual(testArgumentPatch.argumentNodes);
    expect(result.current.state.retryingAnalysisStage).toBeNull();
    expect(result.current.retryableAnalysisStages).toEqual([]);
  });

  it("does not call the API for a stage that is not failed and retryable", async () => {
    const dependencies = createDependencies();
    const { result } = renderHook(() => usePaperWorkspace(dependencies));
    await analyze(result);

    let applied!: boolean;
    await act(async () => {
      applied = await result.current.retryAnalysisStage("overview");
    });
    expect(applied).toBe(false);
    expect(dependencies.analysisClient.retryStage).not.toHaveBeenCalled();
  });

  it("preserves accepted analysis and uses a safe message when a stage retry fails", async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.analysisClient.retryStage).mockRejectedValueOnce(
      new Error("raw server body reasoning_content secret")
    );
    const { result } = renderHook(() => usePaperWorkspace(dependencies));
    await analyze(result);

    let applied!: boolean;
    await act(async () => {
      applied = await result.current.retryAnalysisStage("arguments");
    });

    expect(applied).toBe(false);
    expect(result.current.state.status).toBe("ready");
    expect(result.current.state.analysis?.overview).toEqual(testAnalysis.overview);
    expect(result.current.state.analysis?.stageStatuses).toContainEqual({
      stage: "arguments",
      status: "failed",
      message: "Argument analysis could not be completed.",
      retryable: true
    });
    expect(JSON.stringify(result.current.state)).not.toMatch(
      /raw server body|reasoning_content|secret/
    );
  });

  it("rejects a validated retry patch bound to another paper", async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.analysisClient.retryStage).mockResolvedValueOnce({
      ...testArgumentPatch,
      paperId: "paper_other"
    });
    const { result } = renderHook(() => usePaperWorkspace(dependencies));
    await analyze(result);

    let applied!: boolean;
    await act(async () => {
      applied = await result.current.retryAnalysisStage("arguments");
    });

    expect(applied).toBe(false);
    expect(result.current.state.analysis?.paperId).toBe("paper_1");
    expect(result.current.state.analysis?.argumentNodes).toEqual(testAnalysis.argumentNodes);
  });

  it("applies only the latest concurrent retry response", async () => {
    const first = createDeferred<AnalysisStagePatch>();
    const second = createDeferred<AnalysisStagePatch>();
    const latestPatch: AnalysisStagePatch = {
      ...testArgumentPatch,
      argumentNodes: [
        {
          ...testArgumentPatch.argumentNodes[0],
          id: "argument_latest",
          statement: "The latest grounded argument response wins."
        }
      ]
    };
    const dependencies = createDependencies();
    vi.mocked(dependencies.analysisClient.retryStage)
      .mockReset()
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => second.promise);
    const { result } = renderHook(() => usePaperWorkspace(dependencies));
    await analyze(result);

    let firstRequest!: Promise<boolean>;
    let secondRequest!: Promise<boolean>;
    act(() => {
      firstRequest = result.current.retryAnalysisStage("arguments");
      secondRequest = result.current.retryAnalysisStage("arguments");
    });
    await act(async () => {
      second.resolve(latestPatch);
      await secondRequest;
    });
    await act(async () => {
      first.resolve(testArgumentPatch);
      await firstRequest;
    });

    await expect(firstRequest).resolves.toBe(false);
    await expect(secondRequest).resolves.toBe(true);
    expect(result.current.state.analysis?.argumentNodes).toEqual(latestPatch.argumentNodes);
  });

  it("does not start a different stage retry while one is in flight", async () => {
    const pendingArguments = createDeferred<AnalysisStagePatch>();
    const dependencies = createDependencies();
    vi.mocked(dependencies.analysisClient.analyze).mockResolvedValueOnce({
      ...testAnalysis,
      stageStatuses: testAnalysis.stageStatuses.map((status) =>
        status.stage === "overview"
          ? {
              stage: "overview" as const,
              status: "failed" as const,
              message: "Overview failed.",
              retryable: true
            }
          : status
      )
    });
    vi.mocked(dependencies.analysisClient.retryStage)
      .mockReset()
      .mockReturnValueOnce(pendingArguments.promise);
    const { result } = renderHook(() => usePaperWorkspace(dependencies));
    await analyze(result);

    let argumentsRequest!: Promise<boolean>;
    let overviewRequest!: Promise<boolean>;
    act(() => {
      argumentsRequest = result.current.retryAnalysisStage("arguments");
      overviewRequest = result.current.retryAnalysisStage("overview");
    });

    await expect(overviewRequest).resolves.toBe(false);
    expect(dependencies.analysisClient.retryStage).toHaveBeenCalledOnce();
    expect(dependencies.analysisClient.retryStage).toHaveBeenCalledWith(
      rawTextSource(paperText),
      "arguments"
    );
    expect(result.current.state.retryingAnalysisStage).toBe("arguments");

    await act(async () => {
      pendingArguments.resolve(testArgumentPatch);
      await argumentsRequest;
    });

    await expect(argumentsRequest).resolves.toBe(true);
    expect(result.current.state.retryingAnalysisStage).toBeNull();
    expect(result.current.state.analysis?.stageStatuses).not.toContainEqual(
      expect.objectContaining({ status: "running" })
    );
    expect(result.current.state.analysis?.stageStatuses).toContainEqual({
      stage: "overview",
      status: "failed",
      message: "Overview failed.",
      retryable: true
    });
  });

  it("cancels an obsolete retry when the bound paper text changes", async () => {
    const pending = createDeferred<AnalysisStagePatch>();
    const dependencies = createDependencies();
    vi.mocked(dependencies.analysisClient.retryStage)
      .mockReset()
      .mockReturnValueOnce(pending.promise);
    const { result } = renderHook(() => usePaperWorkspace(dependencies));
    await analyze(result);

    let request!: Promise<boolean>;
    act(() => {
      request = result.current.retryAnalysisStage("arguments");
    });
    expect(result.current.state.retryingAnalysisStage).toBe("arguments");
    act(() => result.current.setPaperText("replacement paper text"));
    await act(async () => {
      pending.resolve(testArgumentPatch);
      await request;
    });

    await expect(request).resolves.toBe(false);
    expect(result.current.state.analysis?.argumentNodes).toEqual(testAnalysis.argumentNodes);
    expect(result.current.state.analysis?.stageStatuses).toContainEqual({
      stage: "arguments",
      status: "failed",
      message: "Analysis retry canceled because the paper text changed.",
      retryable: true
    });
    expect(result.current.state.retryingAnalysisStage).toBeNull();
  });

  it("keeps only the latest full analysis when concurrent responses resolve out of order", async () => {
    const first = createDeferred<PaperAnalysis>();
    const second = createDeferred<PaperAnalysis>();
    const dependencies = createDependencies();
    vi.mocked(dependencies.analysisClient.analyze)
      .mockReset()
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => second.promise);
    const { result } = renderHook(() => usePaperWorkspace(dependencies));

    act(() => result.current.setPaperText("first paper text"));
    let firstRequest!: Promise<void>;
    act(() => {
      firstRequest = result.current.analyzePaper();
    });
    act(() => result.current.setPaperText("second paper text"));
    let secondRequest!: Promise<void>;
    act(() => {
      secondRequest = result.current.analyzePaper();
    });

    await act(async () => {
      second.resolve(analysisForPaper("paper_2"));
      await secondRequest;
    });
    await act(async () => {
      first.resolve(testAnalysis);
      await firstRequest;
    });

    expect(result.current.state.analysis?.paperId).toBe("paper_2");
    expect(result.current.state.paperText).toBe("second paper text");
  });

  it("ignores an analysis response after its paper text is replaced", async () => {
    const pending = createDeferred<PaperAnalysis>();
    const dependencies = createDependencies();
    vi.mocked(dependencies.analysisClient.analyze).mockReset().mockReturnValueOnce(pending.promise);
    const { result } = renderHook(() => usePaperWorkspace(dependencies));

    act(() => result.current.setPaperText("first paper text"));
    let request!: Promise<void>;
    act(() => {
      request = result.current.analyzePaper();
    });
    act(() => result.current.setPaperText("replacement paper text"));
    await act(async () => {
      pending.resolve(testAnalysis);
      await request;
    });

    expect(result.current.state).toMatchObject({
      mode: "import",
      status: "idle",
      paperText: "replacement paper text",
      analysis: null
    });
  });

  it("adds an answered follow-up beneath the selected inquiry node", async () => {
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
    const dependencies = createDependencies();
    vi.mocked(dependencies.analysisClient.analyze).mockRejectedValueOnce(
      new Error("Paper analysis is temporarily unavailable.")
    );
    const { result } = renderHook(() => usePaperWorkspace(dependencies));

    await analyze(result);

    expect(result.current.state).toMatchObject({
      mode: "import",
      status: "error",
      paperText,
      error: "Paper analysis could not be completed."
    });
  });

  it("derives display data from canonical workspace state", async () => {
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
