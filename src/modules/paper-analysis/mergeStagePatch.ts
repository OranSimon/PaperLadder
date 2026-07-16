import { paperAnalysisSchema } from "./schemas";
import type {
  AnalysisStagePatch,
  AnalysisStageStatus,
  PaperAnalysis,
  RetryableAnalysisStage
} from "./types";
import type { GroundingIssue } from "./grounding/types";

const overviewWarningPrefixes = [
  "objective",
  "researchQuestion",
  "coreContributions",
  "methodSummary",
  "mainFindings",
  "limitations"
];

function warningStage(issue: GroundingIssue): RetryableAnalysisStage | null {
  if (overviewWarningPrefixes.some((prefix) => issue.path.startsWith(`${prefix}.`))) {
    return "overview";
  }
  if (issue.path.startsWith("concepts.")) return "concepts";
  if (issue.path.startsWith("nodes.") || issue.path.startsWith("relations.")) return "arguments";
  return null;
}

function assertPatchSemantics(patch: AnalysisStagePatch): void {
  if (patch.stage === "overview") {
    if (patch.annotations.length > 0) {
      throw new Error("Overview stage patch must not include annotations");
    }
  } else {
    const expectedTargetKind = patch.stage === "concepts" ? "concept" : "argument";
    const itemIds = new Set(
      (patch.stage === "concepts" ? patch.concepts : patch.argumentNodes).map(({ id }) => id)
    );

    for (const annotation of patch.annotations) {
      if (annotation.target.kind !== expectedTargetKind) {
        throw new Error("Stage patch annotation target mismatch");
      }
      if (!itemIds.has(annotation.target.itemId)) {
        throw new Error("Stage patch annotation itemId mismatch");
      }
    }
  }

  if (patch.warnings.some((warning) => warningStage(warning) !== patch.stage)) {
    throw new Error("Stage patch warning path mismatch");
  }
}

function mergeWarnings(analysis: PaperAnalysis, patch: AnalysisStagePatch): GroundingIssue[] {
  const stages: RetryableAnalysisStage[] = ["overview", "concepts", "arguments"];
  return [
    ...stages.flatMap((stage) =>
      stage === patch.stage
        ? patch.warnings
        : analysis.validationWarnings.filter((issue) => warningStage(issue) === stage)
    ),
    ...analysis.validationWarnings.filter((issue) => warningStage(issue) === null)
  ];
}

function mergeStatuses(
  statuses: AnalysisStageStatus[],
  patch: AnalysisStagePatch
): AnalysisStageStatus[] {
  let replaced = false;
  const merged = statuses.map((status) => {
    if (status.stage !== patch.stage) return status;
    replaced = true;
    return patch.status;
  });
  return replaced ? merged : [...merged, patch.status];
}

function mergeAnnotations(analysis: PaperAnalysis, patch: AnalysisStagePatch) {
  const conceptAnnotations = analysis.annotations.filter(
    (annotation) => annotation.target.kind === "concept"
  );
  const argumentAnnotations = analysis.annotations.filter(
    (annotation) => annotation.target.kind === "argument"
  );

  if (patch.stage === "concepts") return [...patch.annotations, ...argumentAnnotations];
  if (patch.stage === "arguments") return [...conceptAnnotations, ...patch.annotations];
  return analysis.annotations;
}

export function mergeAnalysisStagePatch(
  analysis: PaperAnalysis,
  patch: AnalysisStagePatch
): PaperAnalysis {
  if (analysis.paperId !== patch.paperId) {
    throw new Error("Stage patch paperId mismatch");
  }
  if (
    analysis.metadata.provider !== patch.metadata.provider ||
    analysis.metadata.model !== patch.metadata.model
  ) {
    throw new Error("Stage patch provider or model mismatch");
  }
  if (patch.status.stage !== patch.stage) {
    throw new Error("Stage patch status mismatch");
  }
  assertPatchSemantics(patch);

  const stageDurationsMs = {
    ...analysis.metadata.stageDurationsMs,
    [patch.stage]: patch.metadata.durationMs
  };
  const durationMs = Math.max(0, ...Object.values(stageDurationsMs));
  const common = {
    ...analysis,
    annotations: mergeAnnotations(analysis, patch),
    metadata: {
      ...analysis.metadata,
      generatedAt: patch.metadata.generatedAt,
      durationMs,
      promptVersions: {
        ...analysis.metadata.promptVersions,
        [patch.stage]: patch.metadata.promptVersion
      },
      stageDurationsMs
    },
    stageStatuses: mergeStatuses(analysis.stageStatuses, patch),
    validationWarnings: mergeWarnings(analysis, patch)
  };

  if (patch.stage === "overview") {
    return paperAnalysisSchema.parse({ ...common, overview: patch.overview });
  }
  if (patch.stage === "concepts") {
    return paperAnalysisSchema.parse({ ...common, concepts: patch.concepts });
  }
  return paperAnalysisSchema.parse({
    ...common,
    argumentNodes: patch.argumentNodes,
    argumentRelations: patch.argumentRelations
  });
}
