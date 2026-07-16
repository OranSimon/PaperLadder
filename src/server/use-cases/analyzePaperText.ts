import { LLMInputBudgetError, assertWithinInputBudget } from "@/modules/llm/inputBudget";
import { isLLMProviderError } from "@/modules/llm/errors";
import { RawTextIngestionService } from "@/modules/paper-ingestion/rawTextIngestionService";
import type { PaperIngestionService } from "@/modules/paper-ingestion/types";
import {
  PaperAnalysisError,
  isPaperAnalysisError,
  type PaperAnalysisErrorCode
} from "@/modules/paper-analysis/errors";
import { paperAnalysisSchema } from "@/modules/paper-analysis/schemas";
import type { PaperAnalysisProvider } from "@/modules/paper-analysis/service";
import type { PaperAnalysis, PaperAnalysisInput } from "@/modules/paper-analysis/types";
import { createPaperAnalysisProvider } from "@/server/analysisComposition";
import { fullAnalysisRequestSchema, type FullAnalysisRequest } from "./validation";

export interface AnalyzePaperTextDependencies {
  ingestionService: PaperIngestionService;
  analysisProvider: PaperAnalysisProvider;
}

export function defaultAnalysisDependencies(): AnalyzePaperTextDependencies {
  return {
    ingestionService: new RawTextIngestionService(),
    analysisProvider: createPaperAnalysisProvider().provider
  };
}

function invalidInput(message: string): PaperAnalysisError {
  return new PaperAnalysisError("INVALID_INPUT", message, { retryable: false });
}

export function parseFullAnalysisInput(input: unknown): FullAnalysisRequest {
  const parsed = fullAnalysisRequestSchema.safeParse(input);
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
  throw invalidInput("The full paper analysis request is invalid.");
}

export function assertPaperInputBudget(text: string): void {
  try {
    assertWithinInputBudget(text);
  } catch (error) {
    if (error instanceof LLMInputBudgetError) {
      throw new PaperAnalysisError(
        "PAPER_TOO_LARGE",
        "The paper exceeds the maximum analysis input size.",
        { retryable: false }
      );
    }
    throw error;
  }
}

export async function ingestAnalysisPaper(
  text: string,
  ingestionService: PaperIngestionService
): Promise<PaperAnalysisInput> {
  try {
    const paper = await ingestionService.ingest({ kind: "raw_text", text });
    return { paper, originalText: text };
  } catch {
    throw new PaperAnalysisError(
      "STRUCTURE_FAILURE",
      "The paper could not be structured for analysis.",
      { retryable: false }
    );
  }
}

function providerErrorCode(code: string): PaperAnalysisErrorCode {
  switch (code) {
    case "AUTHENTICATION":
      return "PROVIDER_AUTHENTICATION";
    case "RATE_LIMIT":
      return "PROVIDER_RATE_LIMIT";
    case "TIMEOUT":
      return "PROVIDER_TIMEOUT";
    case "EMPTY_CONTENT":
      return "EMPTY_MODEL_RESPONSE";
    case "MALFORMED_JSON":
      return "MALFORMED_JSON";
    case "SCHEMA_VALIDATION":
      return "SCHEMA_VALIDATION";
    default:
      return "PROVIDER_UPSTREAM";
  }
}

function providerErrorMessage(code: PaperAnalysisErrorCode): string {
  switch (code) {
    case "PROVIDER_AUTHENTICATION":
      return "The configured analysis provider rejected authentication.";
    case "PROVIDER_RATE_LIMIT":
      return "The analysis provider rate limit was reached.";
    case "PROVIDER_TIMEOUT":
      return "The analysis provider timed out.";
    case "EMPTY_MODEL_RESPONSE":
      return "The analysis provider returned no final content.";
    case "MALFORMED_JSON":
      return "The analysis provider returned malformed JSON.";
    case "SCHEMA_VALIDATION":
      return "The analysis provider response failed schema validation.";
    default:
      return "The analysis provider request failed.";
  }
}

export function toSafeAnalysisError(error: unknown): PaperAnalysisError {
  if (isPaperAnalysisError(error)) return error;
  if (isLLMProviderError(error)) {
    const code = providerErrorCode(error.code);
    return new PaperAnalysisError(code, providerErrorMessage(code), {
      retryable: error.retryable
    });
  }
  return new PaperAnalysisError("PROVIDER_UPSTREAM", "The analysis provider request failed.", {
    retryable: false
  });
}

function validateFullResult(result: unknown, input: PaperAnalysisInput): PaperAnalysis {
  if (
    typeof result !== "object" ||
    result === null ||
    !("paperId" in result) ||
    result.paperId !== input.paper.id ||
    !("document" in result) ||
    typeof result.document !== "object" ||
    result.document === null ||
    !("id" in result.document) ||
    result.document.id !== input.paper.id
  ) {
    throw new PaperAnalysisError(
      "PROVIDER_UPSTREAM",
      "The analysis provider returned a result for a different paper.",
      { retryable: false }
    );
  }

  const parsed = paperAnalysisSchema.safeParse(result);
  if (!parsed.success) {
    throw new PaperAnalysisError(
      "PROVIDER_UPSTREAM",
      "The analysis provider returned an invalid analysis result.",
      { retryable: false }
    );
  }
  return parsed.data;
}

export async function analyzePaperText(
  input: FullAnalysisRequest,
  dependencies?: AnalyzePaperTextDependencies
): Promise<PaperAnalysis> {
  const parsed = parseFullAnalysisInput(input);
  assertPaperInputBudget(parsed.text);
  const resolvedDependencies = dependencies ?? defaultAnalysisDependencies();
  const analysisInput = await ingestAnalysisPaper(
    parsed.text,
    resolvedDependencies.ingestionService
  );

  try {
    const result = await resolvedDependencies.analysisProvider.analyze(analysisInput);
    return validateFullResult(result, analysisInput);
  } catch (error) {
    throw toSafeAnalysisError(error);
  }
}
