export type GroundingIssueCode =
  | "UNKNOWN_PAPER"
  | "UNKNOWN_SECTION"
  | "UNKNOWN_BLOCK"
  | "BLOCK_SECTION_MISMATCH"
  | "INVALID_OFFSET"
  | "TEXT_MISMATCH"
  | "UNKNOWN_ARGUMENT_NODE"
  | "DUPLICATE_ID"
  | "EMPTY_REQUIRED_FIELD"
  | "MISSING_SOURCE";

export interface GroundingIssue {
  code: GroundingIssueCode;
  path: string;
  message: string;
  severity: "warning" | "error";
}

export interface GroundingValidationResult<T> {
  value: T;
  issues: GroundingIssue[];
}
