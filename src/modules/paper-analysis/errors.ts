import type { GroundingIssue } from "./grounding/types";
import type { RetryableAnalysisStage } from "./types";

export type PaperAnalysisErrorCode =
  | "INVALID_INPUT"
  | "PAPER_TOO_SHORT"
  | "PAPER_TOO_LARGE"
  | "STRUCTURE_FAILURE"
  | "MISSING_PROVIDER_CONFIGURATION"
  | "PROVIDER_AUTHENTICATION"
  | "PROVIDER_RATE_LIMIT"
  | "PROVIDER_TIMEOUT"
  | "PROVIDER_UPSTREAM"
  | "EMPTY_MODEL_RESPONSE"
  | "MALFORMED_JSON"
  | "SCHEMA_VALIDATION"
  | "GROUNDING_VALIDATION"
  | "ALL_STAGES_FAILED";

export interface PaperAnalysisErrorOptions {
  retryable?: boolean;
  stage?: RetryableAnalysisStage;
  issues?: GroundingIssue[];
  cause?: unknown;
}

export class PaperAnalysisError extends Error {
  readonly code: PaperAnalysisErrorCode;
  readonly retryable: boolean;
  readonly stage?: RetryableAnalysisStage;
  readonly issues?: GroundingIssue[];

  constructor(
    code: PaperAnalysisErrorCode,
    message: string,
    options: PaperAnalysisErrorOptions = {}
  ) {
    super(message, { cause: options.cause });
    this.name = "PaperAnalysisError";
    this.code = code;
    this.retryable = options.retryable ?? false;
    this.stage = options.stage;
    this.issues = options.issues;
  }
}

export function isPaperAnalysisError(error: unknown): error is PaperAnalysisError {
  return error instanceof PaperAnalysisError;
}
