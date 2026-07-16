import { afterEach, describe, expect, it, vi } from "vitest";
import type { PaperStructure } from "@/modules/paper-structure/types";
import type { ArgumentAnalysisResult } from "../analyzers/argumentAnalyzer";
import type { ConceptAnalysisResult } from "../analyzers/conceptAnalyzer";
import type { OverviewAnalysisResult } from "../analyzers/overviewAnalyzer";
import { PaperAnalysisError } from "../errors";
import { mergeAnalysisStagePatch } from "../mergeStagePatch";
import { MockPaperAnalysisProvider } from "../mockPaperAnalysisProvider";
import type { GroundedPaperInput } from "../prompts/overviewPrompt";
import {
  PAPER_ANALYSIS_PIPELINE_VERSION,
  PaperAnalysisOrchestrator,
  promptVersions
} from "../orchestrator";
import { analysisStagePatchSchema, paperAnalysisSchema } from "../schemas";
import type {
  AnalysisStagePatch,
  ArgumentNode,
  PaperAnalysis,
  PaperConcept,
  PaperOverview,
  SourceAnchor
} from "../types";

const generatedAt = "2026-07-15T00:00:00.000Z";

const paper: PaperStructure = {
  id: "paper_orchestrator",
  title: "Traceable Analysis",
  sections: [
    {
      id: "section_abstract",
      paperId: "paper_orchestrator",
      title: "Abstract",
      normalizedTitle: "abstract",
      order: 0,
      level: 1,
      blockIds: ["block_abstract"]
    },
    {
      id: "section_results",
      paperId: "paper_orchestrator",
      title: "Results",
      normalizedTitle: "results",
      order: 1,
      level: 1,
      blockIds: ["block_results"]
    }
  ],
  blocks: [
    {
      id: "block_abstract",
      paperId: "paper_orchestrator",
      sectionId: "section_abstract",
      order: 0,
      kind: "abstract",
      text: "Grounded analysis connects results to source blocks."
    },
    {
      id: "block_results",
      paperId: "paper_orchestrator",
      sectionId: "section_results",
      order: 1,
      kind: "paragraph",
      text: "Exact anchors improve traceability."
    }
  ],
  parseWarnings: [],
  createdAt: generatedAt
};

const abstractSource: SourceAnchor = {
  paperId: paper.id,
  sectionId: "section_abstract",
  blockId: "block_abstract"
};

const resultSource: SourceAnchor = {
  paperId: paper.id,
  sectionId: "section_results",
  blockId: "block_results"
};

const overview: PaperOverview = {
  objective: {
    id: "overview_objective",
    text: "Connect results to source blocks.",
    provenance: {
      sourceAnchors: [abstractSource],
      basis: "explicit_statement",
      confidence: 0.95
    }
  },
  researchQuestion: {
    id: "overview_question",
    text: "Do exact anchors improve traceability?",
    provenance: {
      sourceAnchors: [resultSource],
      basis: "model_inference",
      confidence: 0.8
    }
  },
  coreContributions: [],
  methodSummary: [],
  mainFindings: [],
  limitations: []
};

const concepts: PaperConcept[] = [
  {
    id: "concept_grounding",
    canonicalName: "Grounded analysis",
    aliases: [],
    category: "core_concept",
    paperSpecificDescription: "Analysis connected to exact source blocks.",
    importance: "high",
    provenance: {
      sourceAnchors: [abstractSource],
      basis: "explicit_statement",
      confidence: 0.95
    }
  }
];

const argumentNodes: ArgumentNode[] = [
  {
    id: "argument_claim",
    kind: "claim",
    statement: "Exact anchors improve traceability.",
    provenance: {
      sourceAnchors: [resultSource],
      basis: "explicit_statement",
      confidence: 0.95
    }
  },
  {
    id: "argument_evidence",
    kind: "evidence",
    statement: "Grounded analysis connects results to source blocks.",
    provenance: {
      sourceAnchors: [abstractSource],
      basis: "explicit_statement",
      confidence: 0.9
    }
  }
];

const argumentRelations = [
  {
    id: "relation_supports",
    sourceNodeId: "argument_evidence",
    targetNodeId: "argument_claim",
    type: "SUPPORTS" as const,
    confidence: 0.9
  }
];

const overviewResult: OverviewAnalysisResult = {
  overview,
  status: { stage: "overview", status: "completed" },
  warnings: [],
  durationMs: 12
};

const conceptResult: ConceptAnalysisResult = {
  concepts,
  status: { stage: "concepts", status: "completed" },
  warnings: [],
  durationMs: 34
};

const argumentResult: ArgumentAnalysisResult = {
  argumentNodes,
  argumentRelations,
  status: { stage: "arguments", status: "completed" },
  warnings: [],
  durationMs: 23
};

const input = { paper, originalText: paper.blocks.map((block) => block.text).join("\n") };

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function createAnalyzers(
  overrides: {
    overview?: (
      paper: PaperStructure,
      input: GroundedPaperInput
    ) => Promise<OverviewAnalysisResult>;
    concepts?: (paper: PaperStructure, input: GroundedPaperInput) => Promise<ConceptAnalysisResult>;
    arguments?: (
      paper: PaperStructure,
      input: GroundedPaperInput
    ) => Promise<ArgumentAnalysisResult>;
  } = {}
) {
  return {
    overviewAnalyzer: {
      analyze: vi.fn(overrides.overview ?? (async () => overviewResult))
    },
    conceptAnalyzer: {
      analyze: vi.fn(overrides.concepts ?? (async () => conceptResult))
    },
    argumentAnalyzer: {
      analyze: vi.fn(overrides.arguments ?? (async () => argumentResult))
    }
  };
}

function createOrchestrator(analyzers = createAnalyzers()) {
  return {
    analyzers,
    orchestrator: new PaperAnalysisOrchestrator({
      providerName: "deepseek",
      model: "deepseek-v4-pro",
      ...analyzers,
      now: () => generatedAt
    })
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("PaperAnalysisOrchestrator", () => {
  it("starts every independent analyzer before waiting and assembles complete metadata", async () => {
    const overviewDeferred = deferred<OverviewAnalysisResult>();
    const conceptDeferred = deferred<ConceptAnalysisResult>();
    const argumentDeferred = deferred<ArgumentAnalysisResult>();
    const starts: string[] = [];
    const analyzers = createAnalyzers({
      overview: () => {
        starts.push("overview");
        return overviewDeferred.promise;
      },
      concepts: () => {
        starts.push("concepts");
        return conceptDeferred.promise;
      },
      arguments: () => {
        starts.push("arguments");
        return argumentDeferred.promise;
      }
    });
    const { orchestrator } = createOrchestrator(analyzers);

    const pending = orchestrator.analyze(input);
    expect(starts).toEqual(["overview", "concepts", "arguments"]);

    argumentDeferred.resolve(argumentResult);
    overviewDeferred.resolve(overviewResult);
    conceptDeferred.resolve(conceptResult);
    const analysis = await pending;

    expect(analyzers.overviewAnalyzer.analyze).toHaveBeenCalledTimes(1);
    expect(analyzers.conceptAnalyzer.analyze).toHaveBeenCalledTimes(1);
    expect(analyzers.argumentAnalyzer.analyze).toHaveBeenCalledTimes(1);
    const sharedGroundedInput = analyzers.overviewAnalyzer.analyze.mock.calls[0][1];
    expect(analyzers.conceptAnalyzer.analyze.mock.calls[0][1]).toBe(sharedGroundedInput);
    expect(analyzers.argumentAnalyzer.analyze.mock.calls[0][1]).toBe(sharedGroundedInput);

    expect(paperAnalysisSchema.safeParse(analysis).success).toBe(true);
    expect(analysis).toMatchObject({
      paperId: paper.id,
      document: paper,
      overview,
      concepts,
      argumentNodes,
      argumentRelations,
      metadata: {
        provider: "deepseek",
        model: "deepseek-v4-pro",
        generatedAt,
        pipelineVersion: PAPER_ANALYSIS_PIPELINE_VERSION,
        promptVersions,
        durationMs: 34,
        stageDurationsMs: { overview: 12, concepts: 34, arguments: 23 }
      }
    });
    expect(analysis.stageStatuses).toEqual([
      { stage: "structure", status: "completed", retryable: false },
      { stage: "overview", status: "completed", retryable: false },
      { stage: "concepts", status: "completed", retryable: false },
      { stage: "arguments", status: "completed", retryable: false }
    ]);
    expect(analysis.annotations.map((annotation) => annotation.type)).toEqual([
      "concept",
      "claim",
      "evidence"
    ]);
  });

  it("preserves successful stages when an independent stage fails and redacts its error", async () => {
    const secret = "raw-provider-output-that-must-not-escape";
    const { orchestrator } = createOrchestrator(
      createAnalyzers({ arguments: async () => Promise.reject(new Error(secret)) })
    );

    const analysis = await orchestrator.analyze(input);

    expect(paperAnalysisSchema.safeParse(analysis).success).toBe(true);
    expect(analysis.overview).toEqual(overview);
    expect(analysis.concepts).toEqual(concepts);
    expect(analysis.argumentNodes).toEqual([]);
    expect(analysis.argumentRelations).toEqual([]);
    expect(analysis.stageStatuses.find(({ stage }) => stage === "arguments")).toEqual({
      stage: "arguments",
      status: "failed",
      message: "The arguments analysis stage failed.",
      retryable: false
    });
    expect(JSON.stringify(analysis)).not.toContain(secret);
  });

  it("preserves non-retryable typed stage failures", async () => {
    const secret = "private-auth-detail";
    const { orchestrator } = createOrchestrator(
      createAnalyzers({
        overview: async () =>
          Promise.reject(
            new PaperAnalysisError("PROVIDER_AUTHENTICATION", secret, {
              retryable: false,
              stage: "overview"
            })
          )
      })
    );

    const analysis = await orchestrator.analyze(input);

    expect(analysis.stageStatuses.find(({ stage }) => stage === "overview")).toEqual({
      stage: "overview",
      status: "failed",
      message: "The overview analysis stage failed.",
      retryable: false
    });
    expect(JSON.stringify(analysis)).not.toContain(secret);
  });

  it("keeps retryable typed stage failures retryable", async () => {
    const { orchestrator } = createOrchestrator(
      createAnalyzers({
        overview: async () =>
          Promise.reject(
            new PaperAnalysisError("PROVIDER_RATE_LIMIT", "private-rate-detail", {
              retryable: true,
              stage: "overview"
            })
          )
      })
    );

    const analysis = await orchestrator.analyze(input);

    expect(analysis.stageStatuses.find(({ stage }) => stage === "overview")?.retryable).toBe(true);
  });

  it("preserves an accepted partial stage and its safe warnings", async () => {
    const warning = {
      code: "TEXT_MISMATCH" as const,
      path: "concepts.0.provenance.sources.1.selectedText",
      message: "Selected text does not match its source span.",
      severity: "warning" as const
    };
    const { orchestrator } = createOrchestrator(
      createAnalyzers({
        concepts: async () => ({
          ...conceptResult,
          status: { stage: "concepts", status: "partial" },
          warnings: [warning]
        })
      })
    );

    const analysis = await orchestrator.analyze(input);

    expect(analysis.concepts).toEqual(concepts);
    expect(analysis.stageStatuses.find(({ stage }) => stage === "concepts")).toEqual({
      stage: "concepts",
      status: "partial",
      retryable: false
    });
    expect(analysis.validationWarnings).toEqual([warning]);
  });

  it("throws a safe typed error instead of returning an analysis when every stage fails", async () => {
    const secret = "authorization and raw response secret";
    const { orchestrator } = createOrchestrator(
      createAnalyzers({
        overview: async () => Promise.reject(new Error(secret)),
        concepts: async () =>
          Promise.reject(
            new PaperAnalysisError("PROVIDER_AUTHENTICATION", secret, { retryable: false })
          ),
        arguments: async () => Promise.reject(new Error(secret))
      })
    );

    const error = await orchestrator.analyze(input).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(PaperAnalysisError);
    expect(error).toMatchObject({ code: "ALL_STAGES_FAILED", retryable: false });
    expect(String((error as Error).message)).toBe("All paper analysis stages failed.");
    expect(JSON.stringify(error)).not.toContain(secret);
  });

  it("keeps an all-stages failure retryable when a rejected stage is retryable", async () => {
    const { orchestrator } = createOrchestrator(
      createAnalyzers({
        overview: async () => Promise.reject(new Error("overview failed")),
        concepts: async () =>
          Promise.reject(
            new PaperAnalysisError("PROVIDER_RATE_LIMIT", "concepts rate limited", {
              retryable: true,
              stage: "concepts"
            })
          ),
        arguments: async () => Promise.reject(new Error("arguments failed"))
      })
    );

    const error = await orchestrator.analyze(input).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(PaperAnalysisError);
    expect(error).toMatchObject({ code: "ALL_STAGES_FAILED", retryable: true });
  });

  it("throws when only fulfilled stages contain no useful analysis", async () => {
    const { orchestrator } = createOrchestrator(
      createAnalyzers({
        overview: async () => Promise.reject(new Error("overview failed")),
        concepts: async () => ({ ...conceptResult, concepts: [] }),
        arguments: async () => ({
          ...argumentResult,
          argumentNodes: [],
          argumentRelations: []
        })
      })
    );

    const error = await orchestrator.analyze(input).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(PaperAnalysisError);
    expect(error).toMatchObject({ code: "ALL_STAGES_FAILED", retryable: false });
  });

  it("is deterministic for identical accepted stage results and a fixed clock", async () => {
    const first = await createOrchestrator().orchestrator.analyze(input);
    const second = await createOrchestrator().orchestrator.analyze(input);

    expect(first).toEqual(second);
  });

  it("runs only the requested analyzer and returns a deterministic validated patch", async () => {
    const { orchestrator, analyzers } = createOrchestrator();

    const first = await orchestrator.analyzeStage(input, "arguments");
    const second = await orchestrator.analyzeStage(input, "arguments");

    expect(analyzers.overviewAnalyzer.analyze).not.toHaveBeenCalled();
    expect(analyzers.conceptAnalyzer.analyze).not.toHaveBeenCalled();
    expect(analyzers.argumentAnalyzer.analyze).toHaveBeenCalledTimes(2);
    expect(first).toEqual(second);
    expect(analysisStagePatchSchema.safeParse(first).success).toBe(true);
    expect(first).toMatchObject({
      stage: "arguments",
      paperId: paper.id,
      argumentNodes,
      argumentRelations,
      status: { stage: "arguments", status: "completed", retryable: false },
      metadata: {
        provider: "deepseek",
        model: "deepseek-v4-pro",
        generatedAt,
        durationMs: 23,
        promptVersion: promptVersions.arguments
      }
    });
    expect(first.annotations.map((annotation) => annotation.type)).toEqual(["claim", "evidence"]);
  });
});

describe("mergeAnalysisStagePatch", () => {
  async function analysisFixture(): Promise<PaperAnalysis> {
    const analysis = await createOrchestrator().orchestrator.analyze(input);
    return {
      ...analysis,
      validationWarnings: [
        {
          code: "TEXT_MISMATCH",
          path: "concepts.0.provenance.sources.1.selectedText",
          message: "Existing concept warning.",
          severity: "warning"
        },
        {
          code: "INVALID_OFFSET",
          path: "nodes.0.provenance.sources.1.startOffset",
          message: "Existing argument warning.",
          severity: "warning"
        }
      ]
    };
  }

  function argumentPatch(
    analysis: PaperAnalysis
  ): Extract<AnalysisStagePatch, { stage: "arguments" }> {
    const replacementNode: ArgumentNode = {
      ...analysis.argumentNodes[0],
      id: "argument_retried",
      statement: "Retried arguments retain unrelated analysis."
    };
    return {
      stage: "arguments",
      paperId: analysis.paperId,
      argumentNodes: [replacementNode],
      argumentRelations: [],
      annotations: [
        {
          id: "annotation_claim_argument_retried",
          type: "claim",
          label: replacementNode.statement,
          source: replacementNode.provenance.sourceAnchors[0],
          target: { kind: "argument", itemId: replacementNode.id }
        }
      ],
      status: { stage: "arguments", status: "completed", retryable: true },
      warnings: [
        {
          code: "TEXT_MISMATCH",
          path: "nodes.0.provenance.sources.1.selectedText",
          message: "Replacement argument warning.",
          severity: "warning"
        }
      ],
      metadata: {
        provider: analysis.metadata.provider,
        model: analysis.metadata.model,
        generatedAt: "2026-07-15T01:00:00.000Z",
        durationMs: 55,
        promptVersion: "paper-arguments-v2"
      }
    };
  }

  function conceptPatch(
    analysis: PaperAnalysis
  ): Extract<AnalysisStagePatch, { stage: "concepts" }> {
    const replacementConcept: PaperConcept = {
      ...analysis.concepts[0],
      id: "concept_retried",
      canonicalName: "Retried grounded analysis"
    };
    return {
      stage: "concepts",
      paperId: analysis.paperId,
      concepts: [replacementConcept],
      annotations: [
        {
          id: "annotation_concept_concept_retried",
          type: "concept",
          label: replacementConcept.canonicalName,
          source: replacementConcept.provenance.sourceAnchors[0],
          target: { kind: "concept", itemId: replacementConcept.id }
        }
      ],
      status: { stage: "concepts", status: "completed", retryable: true },
      warnings: [],
      metadata: {
        provider: analysis.metadata.provider,
        model: analysis.metadata.model,
        generatedAt: "2026-07-15T01:00:00.000Z",
        durationMs: 21,
        promptVersion: "paper-concepts-v2"
      }
    };
  }

  it("replaces only the selected stage data, annotations, status, warnings, and metadata", async () => {
    const analysis = await analysisFixture();
    const patch = argumentPatch(analysis);
    const interactions = [{ id: "inquiry_1", question: "Why?" }];

    const workspace = {
      analysis: mergeAnalysisStagePatch(analysis, patch),
      interactions
    };

    expect(workspace.interactions).toBe(interactions);
    expect(workspace.analysis.overview).toEqual(analysis.overview);
    expect(workspace.analysis.concepts).toEqual(analysis.concepts);
    expect(workspace.analysis.argumentNodes).toEqual(patch.argumentNodes);
    expect(workspace.analysis.argumentRelations).toEqual([]);
    expect(
      workspace.analysis.annotations.filter(({ target }) => target.kind === "concept")
    ).toEqual(analysis.annotations.filter(({ target }) => target.kind === "concept"));
    expect(
      workspace.analysis.annotations.filter(({ target }) => target.kind === "argument")
    ).toEqual(patch.annotations);
    expect(workspace.analysis.validationWarnings).toEqual([
      analysis.validationWarnings[0],
      patch.warnings[0]
    ]);
    expect(workspace.analysis.metadata).toMatchObject({
      generatedAt: patch.metadata.generatedAt,
      durationMs: 55,
      promptVersions: { arguments: "paper-arguments-v2" },
      stageDurationsMs: { overview: 12, concepts: 34, arguments: 55 }
    });
    expect(workspace.analysis.stageStatuses.find(({ stage }) => stage === "arguments")).toEqual(
      patch.status
    );
    expect(paperAnalysisSchema.safeParse(workspace.analysis).success).toBe(true);
  });

  it("rejects patches for another paper or provider identity", async () => {
    const analysis = await analysisFixture();
    const patch = argumentPatch(analysis);

    expect(() => mergeAnalysisStagePatch(analysis, { ...patch, paperId: "paper_other" })).toThrow(
      "Stage patch paperId mismatch"
    );
    expect(() =>
      mergeAnalysisStagePatch(analysis, {
        ...patch,
        metadata: { ...patch.metadata, provider: "mock" }
      })
    ).toThrow("Stage patch provider or model mismatch");
  });

  it("rejects a concepts patch carrying an argument annotation without mutating analysis", async () => {
    const analysis = await analysisFixture();
    const original = structuredClone(analysis);
    const patch = conceptPatch(analysis);
    const invalidPatch: typeof patch = {
      ...patch,
      annotations: [
        {
          ...patch.annotations[0],
          type: "claim",
          target: { kind: "argument", itemId: "argument_retried" }
        }
      ]
    };

    expect(() => mergeAnalysisStagePatch(analysis, invalidPatch)).toThrow(
      "Stage patch annotation target mismatch"
    );
    expect(analysis).toEqual(original);
  });

  it("rejects a concepts patch carrying an arguments warning without mutating analysis", async () => {
    const analysis = await analysisFixture();
    const original = structuredClone(analysis);
    const patch = conceptPatch(analysis);
    const invalidPatch: typeof patch = {
      ...patch,
      warnings: [
        {
          code: "INVALID_OFFSET",
          path: "nodes.0.provenance.sources.1.startOffset",
          message: "Cross-stage warning.",
          severity: "warning"
        }
      ]
    };

    expect(() => mergeAnalysisStagePatch(analysis, invalidPatch)).toThrow(
      "Stage patch warning path mismatch"
    );
    expect(analysis).toEqual(original);
  });

  it("rejects a concepts patch annotation for an absent concept without mutating analysis", async () => {
    const analysis = await analysisFixture();
    const original = structuredClone(analysis);
    const patch = conceptPatch(analysis);
    const invalidPatch: typeof patch = {
      ...patch,
      annotations: [
        {
          ...patch.annotations[0],
          target: { kind: "concept", itemId: "concept_absent" }
        }
      ]
    };

    expect(() => mergeAnalysisStagePatch(analysis, invalidPatch)).toThrow(
      "Stage patch annotation itemId mismatch"
    );
    expect(analysis).toEqual(original);
  });

  it("rejects a concept annotation in an arguments patch", async () => {
    const analysis = await analysisFixture();
    const patch = argumentPatch(analysis);
    const conceptAnnotation = analysis.annotations.find(({ target }) => target.kind === "concept");

    expect(conceptAnnotation).toBeDefined();
    expect(() =>
      mergeAnalysisStagePatch(analysis, {
        ...patch,
        annotations: [conceptAnnotation!]
      })
    ).toThrow("Stage patch annotation target mismatch");
  });

  it("rejects overview patches that carry annotations", async () => {
    const analysis = await analysisFixture();
    const conceptAnnotation = analysis.annotations.find(({ target }) => target.kind === "concept");
    const patch: Extract<AnalysisStagePatch, { stage: "overview" }> = {
      stage: "overview",
      paperId: analysis.paperId,
      overview,
      annotations: [conceptAnnotation!],
      status: { stage: "overview", status: "completed", retryable: true },
      warnings: [],
      metadata: {
        provider: analysis.metadata.provider,
        model: analysis.metadata.model,
        generatedAt: "2026-07-15T01:00:00.000Z",
        durationMs: 17,
        promptVersion: "paper-overview-v2"
      }
    };

    expect(conceptAnnotation).toBeDefined();
    expect(() => mergeAnalysisStagePatch(analysis, patch)).toThrow(
      "Overview stage patch must not include annotations"
    );
  });
});

describe("MockPaperAnalysisProvider network isolation", () => {
  it("returns deterministic full analyses and patches without calling fetch", async () => {
    const fetchSpy = vi.fn(() => Promise.reject(new Error("network must not be used")));
    vi.stubGlobal("fetch", fetchSpy);
    const provider = new MockPaperAnalysisProvider();

    const [first, second, patch] = await Promise.all([
      provider.analyze(input),
      provider.analyze(input),
      provider.analyzeStage(input, "concepts")
    ]);

    expect(first).toEqual(second);
    expect(analysisStagePatchSchema.safeParse(patch).success).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
