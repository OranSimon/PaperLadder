export const documentExtractionErrorCodes = [
  "UNSUPPORTED_FILE_TYPE",
  "FILE_TOO_LARGE",
  "TOO_MANY_PAGES",
  "ENCRYPTED_PDF",
  "CORRUPT_PDF",
  "EMPTY_DOCUMENT",
  "MISSING_PROVIDER_CONFIGURATION",
  "PROVIDER_AUTHENTICATION",
  "PROVIDER_RATE_LIMIT",
  "PROVIDER_TIMEOUT",
  "PROVIDER_UPSTREAM",
  "MALFORMED_PROVIDER_RESPONSE",
  "SCHEMA_VALIDATION"
] as const;

export type DocumentExtractionErrorCode = (typeof documentExtractionErrorCodes)[number];

export class DocumentExtractionError extends Error {
  public readonly cause?: unknown;

  constructor(
    public readonly code: DocumentExtractionErrorCode,
    message: string,
    public readonly retryable: boolean,
    cause?: unknown
  ) {
    super(message);
    this.name = "DocumentExtractionError";
    this.cause = cause;
  }
}
