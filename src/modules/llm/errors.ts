export type LLMProviderErrorCode =
  | "AUTHENTICATION"
  | "RATE_LIMIT"
  | "TIMEOUT"
  | "UPSTREAM"
  | "EMPTY_CONTENT"
  | "MALFORMED_JSON"
  | "SCHEMA_VALIDATION";

export interface LLMProviderIssue {
  path: string;
  message: string;
}

export class LLMProviderError extends Error {
  readonly code: LLMProviderErrorCode;
  readonly retryable: boolean;
  readonly issues?: LLMProviderIssue[];

  constructor(
    code: LLMProviderErrorCode,
    message: string,
    retryable: boolean,
    issues?: LLMProviderIssue[]
  ) {
    super(message);
    this.name = "LLMProviderError";
    this.code = code;
    this.retryable = retryable;
    this.issues = issues;
  }
}

export function isLLMProviderError(error: unknown): error is LLMProviderError {
  return error instanceof LLMProviderError;
}
