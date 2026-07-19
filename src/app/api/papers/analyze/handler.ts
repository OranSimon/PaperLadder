import { NextResponse } from "next/server";
import {
  PaperAnalysisError,
  isPaperAnalysisError,
  type PaperAnalysisErrorCode
} from "@/modules/paper-analysis/errors";
import type { AnalysisStagePatch, PaperAnalysis } from "@/modules/paper-analysis/types";
import { analyzePaper } from "@/server/use-cases/analyzePaper";
import { retryPaperAnalysisStage } from "@/server/use-cases/retryPaperAnalysisStage";
import {
  analysisErrorResponseSchema,
  fullAnalysisResponseSchema,
  paperAnalysisRequestSchema,
  stageAnalysisResponseSchema,
  type FullAnalysisRequest,
  type StageAnalysisRequest
} from "@/server/use-cases/validation";

export interface AnalysisRouteDependencies {
  analyzePaper(input: FullAnalysisRequest): Promise<PaperAnalysis>;
  retryPaperAnalysisStage(input: StageAnalysisRequest): Promise<AnalysisStagePatch>;
}

function invalidRequest(code: "INVALID_INPUT" | "PAPER_TOO_SHORT"): PaperAnalysisError {
  return new PaperAnalysisError(
    code,
    code === "PAPER_TOO_SHORT"
      ? "Paste at least 200 characters of paper text."
      : "The analysis request is invalid.",
    { retryable: false }
  );
}

function parseRequestBody(body: unknown): FullAnalysisRequest | StageAnalysisRequest {
  const parsed = paperAnalysisRequestSchema.safeParse(body);
  if (parsed.success) {
    if (parsed.data.source.kind === "raw_text" && parsed.data.source.text.length < 200) {
      throw invalidRequest("PAPER_TOO_SHORT");
    }
    return parsed.data;
  }

  if (
    typeof body === "object" &&
    body !== null &&
    "mode" in body &&
    (body.mode === "full" || body.mode === "stage") &&
    "source" in body &&
    typeof body.source === "object" &&
    body.source !== null &&
    "kind" in body.source &&
    body.source.kind === "raw_text" &&
    "text" in body.source &&
    typeof body.source.text === "string" &&
    body.source.text.trim().length < 200
  ) {
    throw invalidRequest("PAPER_TOO_SHORT");
  }
  throw invalidRequest("INVALID_INPUT");
}

function publicMessage(code: PaperAnalysisErrorCode): string {
  switch (code) {
    case "INVALID_INPUT":
      return "The analysis request is invalid.";
    case "PAPER_TOO_SHORT":
      return "Paste at least 200 characters of paper text.";
    case "PAPER_TOO_LARGE":
      return "The paper exceeds the maximum analysis input size.";
    case "STRUCTURE_FAILURE":
      return "The paper could not be structured for analysis.";
    case "MISSING_PROVIDER_CONFIGURATION":
      return "The server analysis provider is not configured.";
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
    case "GROUNDING_VALIDATION":
      return "The analysis provider response failed grounding validation.";
    case "ALL_STAGES_FAILED":
      return "All paper analysis stages failed.";
    default:
      return "The analysis provider request failed.";
  }
}

export function statusForAnalysisError(error: PaperAnalysisError): number {
  switch (error.code) {
    case "INVALID_INPUT":
    case "PAPER_TOO_SHORT":
      return 400;
    case "PAPER_TOO_LARGE":
      return 413;
    case "MISSING_PROVIDER_CONFIGURATION":
      return 503;
    case "PROVIDER_TIMEOUT":
      return 504;
    default:
      return 502;
  }
}

function safeRouteError(error: unknown): PaperAnalysisError {
  if (isPaperAnalysisError(error)) return error;
  return new PaperAnalysisError("PROVIDER_UPSTREAM", "The analysis provider request failed.", {
    retryable: false
  });
}

function errorResponse(error: PaperAnalysisError): NextResponse {
  const body = analysisErrorResponseSchema.parse({
    error: {
      code: error.code,
      message: publicMessage(error.code),
      retryable: error.retryable
    }
  });
  return NextResponse.json(body, { status: statusForAnalysisError(error) });
}

export function createPostHandler(
  dependencies: AnalysisRouteDependencies = { analyzePaper, retryPaperAnalysisStage }
): (request: Request) => Promise<NextResponse> {
  return async function post(request: Request): Promise<NextResponse> {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse(invalidRequest("INVALID_INPUT"));
    }

    try {
      const input = parseRequestBody(body);
      if (input.mode === "full") {
        const analysis = await dependencies.analyzePaper(input);
        const response = fullAnalysisResponseSchema.safeParse({ kind: "full", analysis });
        if (!response.success) {
          throw new PaperAnalysisError(
            "PROVIDER_UPSTREAM",
            "The analysis use case returned an invalid response.",
            { retryable: false }
          );
        }
        return NextResponse.json(response.data);
      }

      const patch = await dependencies.retryPaperAnalysisStage(input);
      const response = stageAnalysisResponseSchema.safeParse({ kind: "stage", patch });
      if (
        !response.success ||
        response.data.patch.stage !== input.stage ||
        response.data.patch.status.stage !== input.stage
      ) {
        throw new PaperAnalysisError(
          "PROVIDER_UPSTREAM",
          "The stage analysis use case returned an invalid response.",
          { retryable: false }
        );
      }
      return NextResponse.json(response.data);
    } catch (error) {
      return errorResponse(safeRouteError(error));
    }
  };
}
