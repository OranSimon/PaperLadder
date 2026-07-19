import { describe, expect, it, vi } from "vitest";
import { syntheticPaperText } from "@/modules/paper-analysis/__fixtures__/syntheticPaper";
import { PaperAnalysisError } from "@/modules/paper-analysis/errors";
import { MockPaperAnalysisProvider } from "@/modules/paper-analysis/mockPaperAnalysisProvider";
import type { PaperAnalysis, AnalysisStagePatch } from "@/modules/paper-analysis/types";
import type { PaperAnalysisSource } from "@/modules/paper-ingestion/analysisSource";
import { RawTextIngestionService } from "@/modules/paper-ingestion/rawTextIngestionService";
import {
  fullAnalysisResponseSchema,
  stageAnalysisResponseSchema
} from "@/server/use-cases/validation";
import { createPostHandler, statusForAnalysisError } from "./handler";

const privateMarkers = [
  "DEEPSEEK_API_KEY",
  "fake-server-key",
  "reasoning_content",
  "private-chain-of-thought",
  "private-raw-response",
  syntheticPaperText
];

const rawSource = { kind: "raw_text" as const, text: syntheticPaperText };
const extractedSource: PaperAnalysisSource = {
  kind: "extracted_document",
  document: {
    fileName: "paper.pdf",
    mimeType: "application/pdf",
    pageCount: 1,
    pages: [
      {
        pageNumber: 1,
        blocks: [{ kind: "text", text: syntheticPaperText }]
      }
    ],
    warnings: [],
    metadata: { provider: "mock", model: "mock-ocr", durationMs: 12 }
  }
};

async function makeFixtures(): Promise<{
  analysis: PaperAnalysis;
  patch: AnalysisStagePatch;
}> {
  const paper = await new RawTextIngestionService().ingest({
    kind: "raw_text",
    text: syntheticPaperText
  });
  const provider = new MockPaperAnalysisProvider();
  const input = { paper, originalText: syntheticPaperText };
  return {
    analysis: await provider.analyze(input),
    patch: await provider.analyzeStage(input, "arguments")
  };
}

function request(body: unknown): Request {
  return new Request("http://localhost/api/papers/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
}

function assertRedacted(serialized: string): void {
  for (const marker of privateMarkers) {
    expect(serialized).not.toContain(marker);
  }
}

describe("POST /api/papers/analyze", () => {
  it("returns a response-schema-validated full analysis", async () => {
    const { analysis } = await makeFixtures();
    const analyzePaper = vi.fn(async () => analysis);
    const retryPaperAnalysisStage = vi.fn<() => Promise<AnalysisStagePatch>>();

    const response = await createPostHandler({
      analyzePaper,
      retryPaperAnalysisStage
    })(request({ mode: "full", source: rawSource }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(fullAnalysisResponseSchema.parse(body)).toEqual({ kind: "full", analysis });
    expect(analyzePaper).toHaveBeenCalledWith({ mode: "full", source: rawSource });
    expect(retryPaperAnalysisStage).not.toHaveBeenCalled();
  });

  it("passes the exact extracted source to full analysis", async () => {
    const { analysis } = await makeFixtures();
    const analyzePaper = vi.fn(async () => analysis);

    const response = await createPostHandler({
      analyzePaper,
      retryPaperAnalysisStage: vi.fn()
    })(request({ mode: "full", source: extractedSource }));

    expect(response.status).toBe(200);
    expect(analyzePaper).toHaveBeenCalledWith({ mode: "full", source: extractedSource });
  });

  it("returns useful partial analysis with HTTP 200", async () => {
    const { analysis } = await makeFixtures();
    const partial: PaperAnalysis = {
      ...analysis,
      argumentNodes: [],
      argumentRelations: [],
      annotations: analysis.annotations.filter(({ target }) => target.kind === "concept"),
      stageStatuses: analysis.stageStatuses.map((status) =>
        status.stage === "arguments"
          ? {
              stage: "arguments" as const,
              status: "failed" as const,
              message: "The arguments analysis stage failed.",
              retryable: true
            }
          : status
      )
    };

    const response = await createPostHandler({
      analyzePaper: async () => partial,
      retryPaperAnalysisStage: vi.fn()
    })(request({ mode: "full", source: rawSource }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ kind: "full", analysis: partial });
  });

  it("routes a stage retry only to the selected stage use case", async () => {
    const { patch } = await makeFixtures();
    const analyzePaper = vi.fn<() => Promise<PaperAnalysis>>();
    const retryPaperAnalysisStage = vi.fn(async () => patch);

    const response = await createPostHandler({
      analyzePaper,
      retryPaperAnalysisStage
    })(request({ mode: "stage", source: rawSource, stage: "arguments" }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(stageAnalysisResponseSchema.parse(body)).toEqual({ kind: "stage", patch });
    expect(retryPaperAnalysisStage).toHaveBeenCalledWith({
      mode: "stage",
      source: rawSource,
      stage: "arguments"
    });
    expect(analyzePaper).not.toHaveBeenCalled();
  });

  it("passes the exact extracted source to a stage retry", async () => {
    const { patch } = await makeFixtures();
    const retryPaperAnalysisStage = vi.fn(async () => patch);

    const response = await createPostHandler({
      analyzePaper: vi.fn(),
      retryPaperAnalysisStage
    })(request({ mode: "stage", source: extractedSource, stage: "arguments" }));

    expect(response.status).toBe(200);
    expect(retryPaperAnalysisStage).toHaveBeenCalledWith({
      mode: "stage",
      source: extractedSource,
      stage: "arguments"
    });
  });

  it.each([
    ["missing mode", { source: rawSource }, "INVALID_INPUT"],
    ["unknown stage", { mode: "stage", source: rawSource, stage: "structure" }, "INVALID_INPUT"],
    [
      "unknown field",
      { mode: "full", source: rawSource, apiKey: "fake-server-key" },
      "INVALID_INPUT"
    ],
    [
      "unknown source field",
      { mode: "full", source: { ...rawSource, apiKey: "fake-server-key" } },
      "INVALID_INPUT"
    ],
    ["legacy top-level text", { mode: "full", text: syntheticPaperText }, "INVALID_INPUT"],
    [
      "too-short paper",
      { mode: "full", source: { kind: "raw_text", text: "short paper" } },
      "PAPER_TOO_SHORT"
    ]
  ])("returns 400 for %s", async (_label, body, code) => {
    const response = await createPostHandler({
      analyzePaper: vi.fn(),
      retryPaperAnalysisStage: vi.fn()
    })(request(body));
    const serialized = await response.text();

    expect(response.status).toBe(400);
    expect(JSON.parse(serialized)).toMatchObject({ error: { code, retryable: false } });
    expect(Object.keys(JSON.parse(serialized).error)).toEqual(["code", "message", "retryable"]);
    assertRedacted(serialized);
  });

  it("returns a safe 400 for malformed JSON without invoking a use case", async () => {
    const analyzePaper = vi.fn();
    const retryPaperAnalysisStage = vi.fn();
    const malformedRequest = new Request("http://localhost/api/papers/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: `{ "mode": "full", "text": "${syntheticPaperText}`
    });

    const response = await createPostHandler({
      analyzePaper,
      retryPaperAnalysisStage
    })(malformedRequest);
    const serialized = await response.text();

    expect(response.status).toBe(400);
    expect(JSON.parse(serialized)).toMatchObject({
      error: { code: "INVALID_INPUT", retryable: false }
    });
    expect(analyzePaper).not.toHaveBeenCalled();
    expect(retryPaperAnalysisStage).not.toHaveBeenCalled();
    assertRedacted(serialized);
  });

  it.each([
    ["PAPER_TOO_LARGE", 413, false],
    ["MISSING_PROVIDER_CONFIGURATION", 503, false],
    ["PROVIDER_AUTHENTICATION", 502, false],
    ["PROVIDER_RATE_LIMIT", 502, true],
    ["PROVIDER_UPSTREAM", 502, true],
    ["EMPTY_MODEL_RESPONSE", 502, true],
    ["MALFORMED_JSON", 502, false],
    ["SCHEMA_VALIDATION", 502, false],
    ["GROUNDING_VALIDATION", 502, false],
    ["ALL_STAGES_FAILED", 502, true],
    ["PROVIDER_TIMEOUT", 504, true]
  ] as const)("maps %s to HTTP %s with a redacted body", async (code, status, retryable) => {
    const unsafeError = new PaperAnalysisError(
      code,
      "DEEPSEEK_API_KEY=fake-server-key reasoning_content private-chain-of-thought private-raw-response",
      {
        retryable,
        cause: new Error(`private cause ${syntheticPaperText}`),
        issues: [
          {
            code: "UNKNOWN_BLOCK",
            path: "private.raw.path",
            message: "private-raw-response",
            severity: "error"
          }
        ]
      }
    );
    const response = await createPostHandler({
      analyzePaper: async () => {
        throw unsafeError;
      },
      retryPaperAnalysisStage: vi.fn()
    })(request({ mode: "full", source: rawSource }));
    const serialized = await response.text();
    const body = JSON.parse(serialized);

    expect(statusForAnalysisError(unsafeError)).toBe(status);
    expect(response.status).toBe(status);
    expect(body).toMatchObject({ error: { code, retryable } });
    expect(Object.keys(body.error)).toEqual(["code", "message", "retryable"]);
    assertRedacted(serialized);
  });

  it("maps unknown server errors to a safe upstream response", async () => {
    const response = await createPostHandler({
      analyzePaper: async () => {
        throw new Error("private-raw-response private-chain-of-thought");
      },
      retryPaperAnalysisStage: vi.fn()
    })(request({ mode: "full", source: rawSource }));
    const serialized = await response.text();

    expect(response.status).toBe(502);
    expect(JSON.parse(serialized)).toEqual({
      error: {
        code: "PROVIDER_UPSTREAM",
        message: "The analysis provider request failed.",
        retryable: false
      }
    });
    assertRedacted(serialized);
  });

  it("rejects malformed successful output at the HTTP boundary", async () => {
    const response = await createPostHandler({
      analyzePaper: async () =>
        ({
          paperId: "paper_invalid",
          raw: "private-raw-response",
          reasoning_content: "private-chain-of-thought"
        }) as never,
      retryPaperAnalysisStage: vi.fn()
    })(request({ mode: "full", source: rawSource }));
    const serialized = await response.text();

    expect(response.status).toBe(502);
    expect(JSON.parse(serialized)).toMatchObject({
      error: { code: "PROVIDER_UPSTREAM", retryable: false }
    });
    assertRedacted(serialized);
  });

  it("returns a safe 502 when a stage patch status contradicts the requested stage", async () => {
    const { patch } = await makeFixtures();
    const response = await createPostHandler({
      analyzePaper: vi.fn(),
      retryPaperAnalysisStage: async () =>
        ({
          ...patch,
          status: { ...patch.status, stage: "concepts" },
          raw: "private-raw-response",
          reasoning_content: "private-chain-of-thought"
        }) as never
    })(request({ mode: "stage", source: rawSource, stage: "arguments" }));
    const serialized = await response.text();

    expect(response.status).toBe(502);
    expect(JSON.parse(serialized)).toEqual({
      error: {
        code: "PROVIDER_UPSTREAM",
        message: "The analysis provider request failed.",
        retryable: false
      }
    });
    assertRedacted(serialized);
  });
});
