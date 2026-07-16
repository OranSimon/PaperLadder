import type { ArgumentAnalysisResult } from "./analyzers/argumentAnalyzer";
import type { ConceptAnalysisResult } from "./analyzers/conceptAnalyzer";
import type { OverviewAnalysisResult } from "./analyzers/overviewAnalyzer";
import { createAnalysisAnnotations } from "./annotations";
import { PaperAnalysisError } from "./errors";
import { createGroundedPaperInput, type GroundedPaperInput } from "./prompts/overviewPrompt";
import {
  ARGUMENT_PROMPT_VERSION,
  CONCEPT_PROMPT_VERSION,
  OVERVIEW_PROMPT_VERSION
} from "./prompts/promptVersions";
import { analysisStagePatchSchema, paperAnalysisSchema } from "./schemas";
import type { PaperAnalysisProvider } from "./service";
import type {
  AnalysisStagePatch,
  AnalysisStageStatus,
  ArgumentNode,
  ArgumentRelation,
  PaperAnalysis,
  PaperAnalysisInput,
  PaperConcept,
  PaperOverview,
  RetryableAnalysisStage
} from "./types";

export const PAPER_ANALYSIS_PIPELINE_VERSION = "paper-analysis-v1";

export const promptVersions = {
  overview: OVERVIEW_PROMPT_VERSION,
  concepts: CONCEPT_PROMPT_VERSION,
  arguments: ARGUMENT_PROMPT_VERSION
};

interface OverviewAnalyzerLike {
  analyze(
    paper: PaperAnalysisInput["paper"],
    input: GroundedPaperInput
  ): Promise<OverviewAnalysisResult>;
}

interface ConceptAnalyzerLike {
  analyze(
    paper: PaperAnalysisInput["paper"],
    input: GroundedPaperInput
  ): Promise<ConceptAnalysisResult>;
}

interface ArgumentAnalyzerLike {
  analyze(
    paper: PaperAnalysisInput["paper"],
    input: GroundedPaperInput
  ): Promise<ArgumentAnalysisResult>;
}

export interface PaperAnalysisOrchestratorDependencies {
  providerName: string;
  model: string;
  overviewAnalyzer: OverviewAnalyzerLike;
  conceptAnalyzer: ConceptAnalyzerLike;
  argumentAnalyzer: ArgumentAnalyzerLike;
  now?: () => string;
}

interface SettledStageData {
  overview: PaperOverview | null;
  concepts: PaperConcept[];
  argumentNodes: ArgumentNode[];
  argumentRelations: ArgumentRelation[];
  statuses: AnalysisStageStatus[];
  warnings: PaperAnalysis["validationWarnings"];
  durations: NonNullable<PaperAnalysis["metadata"]["stageDurationsMs"]>;
}

function stableId(prefix: string, value: string): string {
  let hash = 2166136261;
  for (const character of value.normalize("NFKC")) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return `${prefix}_${(hash >>> 0).toString(36)}`;
}

function completedStructureStatus(): AnalysisStageStatus {
  return { stage: "structure", status: "completed", retryable: false };
}

function acceptedStatus(
  stage: RetryableAnalysisStage,
  status: AnalysisStageStatus
): AnalysisStageStatus {
  return { stage, status: status.status, retryable: false };
}

function failedStatus(stage: RetryableAnalysisStage, reason: unknown): AnalysisStageStatus {
  return {
    stage,
    status: "failed",
    message: `The ${stage} analysis stage failed.`,
    retryable: reason instanceof PaperAnalysisError ? reason.retryable : false
  };
}

function maxDuration(durations: SettledStageData["durations"]): number {
  return Math.max(0, ...Object.values(durations).filter((value) => value !== undefined));
}

function hasUsefulAnalysis(data: SettledStageData): boolean {
  return data.overview !== null || data.concepts.length > 0 || data.argumentNodes.length > 0;
}

export class PaperAnalysisOrchestrator implements PaperAnalysisProvider {
  private readonly now: () => string;

  constructor(private readonly dependencies: PaperAnalysisOrchestratorDependencies) {
    this.now = dependencies.now ?? (() => new Date().toISOString());
  }

  async analyze(input: PaperAnalysisInput): Promise<PaperAnalysis> {
    const groundedInput = createGroundedPaperInput(input.paper);
    const settled = await Promise.allSettled([
      this.dependencies.overviewAnalyzer.analyze(input.paper, groundedInput),
      this.dependencies.conceptAnalyzer.analyze(input.paper, groundedInput),
      this.dependencies.argumentAnalyzer.analyze(input.paper, groundedInput)
    ] as const);
    const data = this.collectSettledStages(settled);

    if (!hasUsefulAnalysis(data)) {
      throw new PaperAnalysisError("ALL_STAGES_FAILED", "All paper analysis stages failed.", {
        retryable: data.statuses.some(
          (status) => status.status === "failed" && status.retryable === true
        )
      });
    }

    return paperAnalysisSchema.parse({
      id: stableId("analysis", input.paper.id),
      paperId: input.paper.id,
      document: input.paper,
      overview: data.overview,
      concepts: data.concepts,
      argumentNodes: data.argumentNodes,
      argumentRelations: data.argumentRelations,
      annotations: createAnalysisAnnotations(data.concepts, data.argumentNodes),
      metadata: {
        provider: this.dependencies.providerName,
        model: this.dependencies.model,
        generatedAt: this.now(),
        pipelineVersion: PAPER_ANALYSIS_PIPELINE_VERSION,
        promptVersions,
        durationMs: maxDuration(data.durations),
        stageDurationsMs: data.durations
      },
      stageStatuses: [completedStructureStatus(), ...data.statuses],
      validationWarnings: data.warnings
    });
  }

  async analyzeStage(
    input: PaperAnalysisInput,
    stage: RetryableAnalysisStage
  ): Promise<AnalysisStagePatch> {
    const groundedInput = createGroundedPaperInput(input.paper);

    if (stage === "overview") {
      const result = await this.dependencies.overviewAnalyzer.analyze(input.paper, groundedInput);
      return analysisStagePatchSchema.parse({
        ...this.patchBase(input, stage, result.status, result.warnings, result.durationMs),
        stage,
        overview: result.overview,
        annotations: []
      });
    }

    if (stage === "concepts") {
      const result = await this.dependencies.conceptAnalyzer.analyze(input.paper, groundedInput);
      return analysisStagePatchSchema.parse({
        ...this.patchBase(input, stage, result.status, result.warnings, result.durationMs),
        stage,
        concepts: result.concepts,
        annotations: createAnalysisAnnotations(result.concepts, [])
      });
    }

    const result = await this.dependencies.argumentAnalyzer.analyze(input.paper, groundedInput);
    return analysisStagePatchSchema.parse({
      ...this.patchBase(input, stage, result.status, result.warnings, result.durationMs),
      stage,
      argumentNodes: result.argumentNodes,
      argumentRelations: result.argumentRelations,
      annotations: createAnalysisAnnotations([], result.argumentNodes)
    });
  }

  private patchBase(
    input: PaperAnalysisInput,
    stage: RetryableAnalysisStage,
    status: AnalysisStageStatus,
    warnings: PaperAnalysis["validationWarnings"],
    durationMs: number
  ) {
    return {
      paperId: input.paper.id,
      status: acceptedStatus(stage, status),
      warnings,
      metadata: {
        provider: this.dependencies.providerName,
        model: this.dependencies.model,
        generatedAt: this.now(),
        durationMs,
        promptVersion: promptVersions[stage]
      }
    };
  }

  private collectSettledStages(
    settled: readonly [
      PromiseSettledResult<OverviewAnalysisResult>,
      PromiseSettledResult<ConceptAnalysisResult>,
      PromiseSettledResult<ArgumentAnalysisResult>
    ]
  ): SettledStageData {
    const [overviewSettled, conceptsSettled, argumentsSettled] = settled;
    const overviewResult = overviewSettled.status === "fulfilled" ? overviewSettled.value : null;
    const conceptResult = conceptsSettled.status === "fulfilled" ? conceptsSettled.value : null;
    const argumentResult = argumentsSettled.status === "fulfilled" ? argumentsSettled.value : null;

    return {
      overview: overviewResult?.overview ?? null,
      concepts: conceptResult?.concepts ?? [],
      argumentNodes: argumentResult?.argumentNodes ?? [],
      argumentRelations: argumentResult?.argumentRelations ?? [],
      statuses: [
        overviewSettled.status === "rejected"
          ? failedStatus("overview", overviewSettled.reason)
          : acceptedStatus("overview", overviewSettled.value.status),
        conceptsSettled.status === "rejected"
          ? failedStatus("concepts", conceptsSettled.reason)
          : acceptedStatus("concepts", conceptsSettled.value.status),
        argumentsSettled.status === "rejected"
          ? failedStatus("arguments", argumentsSettled.reason)
          : acceptedStatus("arguments", argumentsSettled.value.status)
      ],
      warnings: [
        ...(overviewResult?.warnings ?? []),
        ...(conceptResult?.warnings ?? []),
        ...(argumentResult?.warnings ?? [])
      ],
      durations: {
        ...(overviewResult === null ? {} : { overview: overviewResult.durationMs }),
        ...(conceptResult === null ? {} : { concepts: conceptResult.durationMs }),
        ...(argumentResult === null ? {} : { arguments: argumentResult.durationMs })
      }
    };
  }
}
