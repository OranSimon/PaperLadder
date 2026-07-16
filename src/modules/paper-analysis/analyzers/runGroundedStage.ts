import type { z } from "zod";
import { isLLMProviderError, type LLMProviderIssue } from "@/modules/llm/errors";
import { assertWithinInputBudget } from "@/modules/llm/inputBudget";
import type { StructuredGenerationProvider } from "@/modules/llm/provider";
import type { LLMMessage, StructuredGenerationSettings } from "@/modules/llm/types";
import type { PaperStructure } from "@/modules/paper-structure/types";
import { PaperAnalysisError, type PaperAnalysisErrorCode } from "../errors";
import { hasGroundingErrors } from "../grounding/validator";
import type { GroundingIssue } from "../grounding/types";
import type { GroundedPaperInput } from "../prompts/overviewPrompt";
import { buildRepairPrompt, type SanitizedRepairIssue } from "../prompts/repairPrompt";
import type { RetryableAnalysisStage } from "../types";
import type { GroundedStageDefinition } from "./types";

interface RawAttemptSuccess<TRaw> {
  kind: "success";
  raw: TRaw;
  durationMs: number;
}

interface RawAttemptSchemaFailure {
  kind: "schema_failure";
  issues: SanitizedRepairIssue[];
  durationMs: number;
}

type RawAttempt<TRaw> = RawAttemptSuccess<TRaw> | RawAttemptSchemaFailure;

export interface GroundedStageRunResult<TOutput> {
  output: TOutput;
  warnings: GroundingIssue[];
  durationMs: number;
}

const safeGroundingMessages: Record<GroundingIssue["code"], string> = {
  UNKNOWN_PAPER: "A source references an unknown paper.",
  UNKNOWN_SECTION: "A source references an unknown section.",
  UNKNOWN_BLOCK: "A source references an unknown block.",
  BLOCK_SECTION_MISMATCH: "A source block does not belong to its section.",
  INVALID_OFFSET: "A source span has invalid offsets.",
  TEXT_MISMATCH: "Selected text does not match its source span.",
  UNKNOWN_ARGUMENT_NODE: "A relation references an unknown argument node.",
  DUPLICATE_ID: "A request-local ID is duplicated.",
  EMPTY_REQUIRED_FIELD: "A required field is empty.",
  MISSING_SOURCE: "A grounded item has no valid source."
};

function safePath(path: string): string {
  return /^[A-Za-z0-9_$.*-]+(?:\.[A-Za-z0-9_$.*-]+)*$/.test(path) ? path : "$";
}

function safeProviderPath(path: string): string {
  return /^(?:\$|\*|\d+)(?:\.(?:\*|\d+))*$/.test(path) ? path : "$";
}

function sanitizeGroundingIssue(issue: GroundingIssue): GroundingIssue {
  return {
    code: issue.code,
    path: safePath(issue.path),
    message: safeGroundingMessages[issue.code],
    severity: issue.severity
  };
}

function sanitizeProviderIssues(issues: LLMProviderIssue[] | undefined): SanitizedRepairIssue[] {
  if (issues === undefined || issues.length === 0) {
    return [{ code: "SCHEMA_VALIDATION", path: "$", severity: "error" }];
  }
  return issues.map((issue) => ({
    code: "SCHEMA_VALIDATION",
    path: safeProviderPath(issue.path),
    severity: "error"
  }));
}

function sanitizeZodIssues(issues: z.ZodIssue[]): SanitizedRepairIssue[] {
  return issues.map((issue) => ({
    code: "SCHEMA_VALIDATION",
    path: safePath(
      issue.path.length === 0
        ? "$"
        : issue.path
            .map((segment) => (typeof segment === "number" ? String(segment) : segment))
            .join(".")
    ),
    severity: "error"
  }));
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
    default:
      return "PROVIDER_UPSTREAM";
  }
}

function safeProviderMessage(code: PaperAnalysisErrorCode): string {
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
    default:
      return "The analysis provider request failed.";
  }
}

function toPaperAnalysisError(error: unknown, stage: RetryableAnalysisStage): PaperAnalysisError {
  if (error instanceof PaperAnalysisError) return error;
  if (isLLMProviderError(error)) {
    const code = providerErrorCode(error.code);
    return new PaperAnalysisError(code, safeProviderMessage(code), {
      retryable: error.retryable,
      stage
    });
  }
  return new PaperAnalysisError("PROVIDER_UPSTREAM", "The analysis provider request failed.", {
    retryable: false,
    stage
  });
}

async function requestRaw<TRaw>(
  provider: StructuredGenerationProvider,
  definition: GroundedStageDefinition<TRaw, unknown>,
  operation: RetryableAnalysisStage | "repair",
  messages: LLMMessage[],
  settings: StructuredGenerationSettings
): Promise<RawAttempt<TRaw>> {
  assertWithinInputBudget(JSON.stringify(messages));

  try {
    const result = await provider.generateStructured({
      operation,
      schemaName: definition.schemaName,
      messages,
      schema: definition.rawSchema,
      settings
    });
    const parsed = definition.rawSchema.safeParse(result.output);
    if (!parsed.success) {
      return {
        kind: "schema_failure",
        issues: sanitizeZodIssues(parsed.error.issues),
        durationMs: result.durationMs
      };
    }
    return { kind: "success", raw: parsed.data, durationMs: result.durationMs };
  } catch (error) {
    if (isLLMProviderError(error) && error.code === "SCHEMA_VALIDATION") {
      return {
        kind: "schema_failure",
        issues: sanitizeProviderIssues(error.issues),
        durationMs: 0
      };
    }
    throw toPaperAnalysisError(error, definition.stage);
  }
}

function schemaFailure(stage: RetryableAnalysisStage): PaperAnalysisError {
  return new PaperAnalysisError(
    "SCHEMA_VALIDATION",
    `The ${stage} response failed schema validation after one repair.`,
    { retryable: false, stage }
  );
}

function groundingFailure(
  stage: RetryableAnalysisStage,
  issues: GroundingIssue[]
): PaperAnalysisError {
  return new PaperAnalysisError(
    "GROUNDING_VALIDATION",
    `The ${stage} response failed grounding validation after one repair.`,
    {
      retryable: false,
      stage,
      issues: issues.map(sanitizeGroundingIssue)
    }
  );
}

function acceptStage<TRaw, TOutput>(
  paper: PaperStructure,
  definition: GroundedStageDefinition<TRaw, TOutput>,
  raw: TRaw,
  issues: GroundingIssue[],
  durationMs: number
): GroundedStageRunResult<TOutput> {
  const normalized = definition.normalize(paper, raw);
  const parsed = definition.outputSchema.safeParse(normalized);
  if (!parsed.success) {
    throw new PaperAnalysisError(
      "SCHEMA_VALIDATION",
      `The normalized ${definition.stage} output failed schema validation.`,
      { retryable: false, stage: definition.stage }
    );
  }
  return {
    output: parsed.data,
    warnings: issues.filter((issue) => issue.severity === "warning").map(sanitizeGroundingIssue),
    durationMs
  };
}

export async function runGroundedStage<TRaw, TOutput>(
  provider: StructuredGenerationProvider,
  paper: PaperStructure,
  input: GroundedPaperInput,
  definition: GroundedStageDefinition<TRaw, TOutput>
): Promise<GroundedStageRunResult<TOutput>> {
  const originalMessages = definition.buildMessages(input);
  const initial = await requestRaw(
    provider,
    definition,
    definition.stage,
    originalMessages,
    definition.settings
  );

  let repairIssues: SanitizedRepairIssue[];
  if (initial.kind === "schema_failure") {
    repairIssues = initial.issues;
  } else {
    const validation = definition.validate(paper, initial.raw);
    if (!hasGroundingErrors(validation.issues)) {
      return acceptStage(
        paper,
        definition,
        validation.value,
        validation.issues,
        initial.durationMs
      );
    }
    repairIssues = validation.issues
      .filter((issue) => issue.severity === "error")
      .map(sanitizeGroundingIssue)
      .map(({ code, path, severity }) => ({ code, path, severity }));
  }

  const repair = await requestRaw(
    provider,
    definition,
    "repair",
    buildRepairPrompt(originalMessages, repairIssues),
    { ...definition.settings, transientRetryLimit: 0 }
  );
  const durationMs = initial.durationMs + repair.durationMs;
  if (repair.kind === "schema_failure") throw schemaFailure(definition.stage);

  const validation = definition.validate(paper, repair.raw);
  if (hasGroundingErrors(validation.issues)) {
    throw groundingFailure(definition.stage, validation.issues);
  }
  return acceptStage(paper, definition, validation.value, validation.issues, durationMs);
}
