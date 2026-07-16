import { PaperAnalysisError } from "@/modules/paper-analysis/errors";
import { analysisStagePatchSchema } from "@/modules/paper-analysis/schemas";
import type { AnalysisStagePatch } from "@/modules/paper-analysis/types";
import {
  assertPaperInputBudget,
  defaultAnalysisDependencies,
  ingestAnalysisPaper,
  toSafeAnalysisError,
  type AnalyzePaperTextDependencies
} from "./analyzePaperText";
import { stageAnalysisRequestSchema, type StageAnalysisRequest } from "./validation";

function parseStageAnalysisInput(input: unknown): StageAnalysisRequest {
  const parsed = stageAnalysisRequestSchema.safeParse(input);
  if (parsed.success) return parsed.data;

  if (
    typeof input === "object" &&
    input !== null &&
    "text" in input &&
    typeof input.text === "string" &&
    input.text.trim().length < 200
  ) {
    throw new PaperAnalysisError(
      "PAPER_TOO_SHORT",
      "Paste at least 200 characters of paper text.",
      { retryable: false }
    );
  }
  throw new PaperAnalysisError("INVALID_INPUT", "The stage analysis request is invalid.", {
    retryable: false
  });
}

function validateStagePatch(
  result: unknown,
  paperId: string,
  requestedStage: StageAnalysisRequest["stage"]
): AnalysisStagePatch {
  if (
    typeof result !== "object" ||
    result === null ||
    !("paperId" in result) ||
    result.paperId !== paperId ||
    !("stage" in result) ||
    result.stage !== requestedStage ||
    !("status" in result) ||
    typeof result.status !== "object" ||
    result.status === null ||
    !("stage" in result.status) ||
    result.status.stage !== requestedStage
  ) {
    throw new PaperAnalysisError(
      "PROVIDER_UPSTREAM",
      "The analysis provider returned a patch for a different paper or stage.",
      { retryable: false }
    );
  }

  const parsed = analysisStagePatchSchema.safeParse(result);
  if (!parsed.success) {
    throw new PaperAnalysisError(
      "PROVIDER_UPSTREAM",
      "The analysis provider returned an invalid stage patch.",
      { retryable: false }
    );
  }
  return parsed.data;
}

export async function retryPaperAnalysisStage(
  input: StageAnalysisRequest,
  dependencies?: AnalyzePaperTextDependencies
): Promise<AnalysisStagePatch> {
  const parsed = parseStageAnalysisInput(input);
  assertPaperInputBudget(parsed.text);
  const resolvedDependencies = dependencies ?? defaultAnalysisDependencies();
  const analysisInput = await ingestAnalysisPaper(
    parsed.text,
    resolvedDependencies.ingestionService
  );

  try {
    const result = await resolvedDependencies.analysisProvider.analyzeStage(
      analysisInput,
      parsed.stage
    );
    return validateStagePatch(result, analysisInput.paper.id, parsed.stage);
  } catch (error) {
    throw toSafeAnalysisError(error);
  }
}
