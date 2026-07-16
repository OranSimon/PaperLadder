import { beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { LLMProviderError } from "@/modules/llm/errors";
import { assertWithinInputBudget } from "@/modules/llm/inputBudget";
import type { StructuredGenerationProvider } from "@/modules/llm/provider";
import type { StructuredGenerationRequest, StructuredGenerationResult } from "@/modules/llm/types";
import { RawTextIngestionService } from "@/modules/paper-ingestion/rawTextIngestionService";
import type { PaperBlock, PaperStructure } from "@/modules/paper-structure/types";
import { syntheticPaperText } from "../__fixtures__/syntheticPaper";
import { ArgumentAnalyzer } from "../analyzers/argumentAnalyzer";
import { ConceptAnalyzer } from "../analyzers/conceptAnalyzer";
import { OverviewAnalyzer } from "../analyzers/overviewAnalyzer";
import { runGroundedStage } from "../analyzers/runGroundedStage";
import { PaperAnalysisError } from "../errors";
import {
  argumentOperationSettings,
  conceptOperationSettings,
  overviewOperationSettings
} from "../operationConfig";
import { buildArgumentPrompt } from "../prompts/argumentPrompt";
import { buildConceptPrompt } from "../prompts/conceptPrompt";
import { buildOverviewPrompt, createGroundedPaperInput } from "../prompts/overviewPrompt";
import {
  ARGUMENT_PROMPT_VERSION,
  CONCEPT_PROMPT_VERSION,
  OVERVIEW_PROMPT_VERSION
} from "../prompts/promptVersions";
import type {
  RawArgumentOutput,
  RawConceptOutput,
  RawOverviewOutput,
  RawSourceReference
} from "../schemas";

class CapturingProvider implements StructuredGenerationProvider {
  readonly name = "fake";
  readonly model = "fake-grounded-v1";
  readonly requests: StructuredGenerationRequest<unknown>[] = [];

  constructor(private readonly responses: Array<unknown | Error>) {}

  async generateStructured<T>(
    request: StructuredGenerationRequest<T>
  ): Promise<StructuredGenerationResult<T>> {
    this.requests.push(request as StructuredGenerationRequest<unknown>);
    const response = this.responses.shift();
    if (response instanceof Error) throw response;

    return {
      output: response as T,
      provider: this.name,
      model: this.model,
      durationMs: 7
    };
  }
}

let paper: PaperStructure;

beforeAll(async () => {
  paper = await new RawTextIngestionService().ingest({
    kind: "raw_text",
    text: syntheticPaperText
  });
});

function blockContaining(text: string): PaperBlock {
  const block = paper.blocks.find((candidate) => candidate.text.includes(text));
  if (block === undefined) throw new Error(`Missing synthetic fixture text: ${text}`);
  return block;
}

function blockSource(text: string): RawSourceReference {
  const block = blockContaining(text);
  return { sectionId: block.sectionId, blockId: block.id };
}

function preciseSource(text: string): RawSourceReference {
  const block = blockContaining(text);
  const startOffset = block.text.indexOf(text);
  return {
    sectionId: block.sectionId,
    blockId: block.id,
    startOffset,
    endOffset: startOffset + text.length,
    selectedText: text
  };
}

function groundedText(text: string, sources: RawSourceReference[]) {
  return {
    text,
    provenance: {
      sources,
      basis: "explicit_statement" as const,
      confidence: 0.9
    }
  };
}

function validOverview(): RawOverviewOutput {
  return {
    objective: groundedText("Connect every analysis item to exact source anchors.", [
      blockSource("Grounded retrieval")
    ]),
    researchQuestion: groundedText(
      "Can explicit grounding make automated paper analysis easier to verify?",
      [blockSource("explicit grounding")]
    ),
    coreContributions: [
      groundedText("The method validates supplied references.", [blockSource("validation step")])
    ],
    methodSummary: [
      groundedText("Candidate statements are checked before acceptance.", [
        blockSource("candidate statements")
      ])
    ],
    mainFindings: [
      groundedText("Anchor validation increased citation precision.", [
        blockSource("Citation precision")
      ])
    ],
    limitations: [
      groundedText("The evaluation uses synthetic papers only.", [blockSource("synthetic papers")])
    ]
  };
}

function sparseOverview(): RawOverviewOutput {
  return { ...validOverview(), methodSummary: [], mainFindings: [], limitations: [] };
}

function validConcepts(): RawConceptOutput {
  return {
    concepts: [
      {
        localId: "concept_grounded_retrieval",
        canonicalName: "Grounded retrieval",
        aliases: ["explicit grounding"],
        category: "core_concept",
        paperSpecificDescription:
          "A method that connects each accepted analysis item to exact source anchors.",
        importance: "high",
        provenance: {
          sources: [blockSource("Grounded retrieval")],
          basis: "explicit_statement",
          confidence: 0.96
        }
      },
      {
        localId: "concept_anchor_coverage",
        canonicalName: "Anchor coverage",
        aliases: [],
        category: "metric",
        paperSpecificDescription:
          "The paper's measure of how many analysis items retain source anchors.",
        importance: "high",
        provenance: {
          sources: [blockSource("Anchor coverage")],
          basis: "explicit_statement",
          confidence: 0.94
        }
      },
      {
        localId: "concept_citation_precision",
        canonicalName: "Citation precision",
        aliases: [],
        category: "metric",
        paperSpecificDescription:
          "The paper's measure of whether accepted citations point to supported source blocks.",
        importance: "high",
        provenance: {
          sources: [blockSource("Citation precision")],
          basis: "explicit_statement",
          confidence: 0.94
        }
      }
    ]
  };
}

function validArguments(): RawArgumentOutput {
  return {
    nodes: [
      {
        localId: "evidence_precision_result",
        kind: "evidence",
        statement: "Citation precision rose from 0.61 to 0.89 with anchor validation.",
        provenance: {
          sources: [blockSource("Citation precision")],
          basis: "explicit_statement",
          confidence: 0.97
        }
      },
      {
        localId: "claim_anchors_improve_traceability",
        kind: "claim",
        statement: "Explicit anchors improve traceability.",
        provenance: {
          sources: [blockSource("improve traceability")],
          basis: "explicit_statement",
          confidence: 0.95
        }
      }
    ],
    relations: [
      {
        localId: "relation_precision_supports_traceability",
        sourceLocalId: "evidence_precision_result",
        targetLocalId: "claim_anchors_improve_traceability",
        type: "SUPPORTS",
        explanation: "The measured citation improvement supports the traceability claim.",
        confidence: 0.9
      }
    ]
  };
}

function inputWithSerializedLength(serializedLength: number) {
  const input = {
    paperId: "paper_budget_test",
    title: "",
    sections: []
  };
  input.title = "x".repeat(serializedLength - JSON.stringify(input).length);
  expect(JSON.stringify(input)).toHaveLength(serializedLength);
  return input;
}

function messageWithSerializedLength(serializedLength: number) {
  const messages = [{ role: "user" as const, content: "" }];
  messages[0].content = "x".repeat(serializedLength - JSON.stringify(messages).length);
  expect(JSON.stringify(messages)).toHaveLength(serializedLength);
  return messages;
}

describe("grounded overview prompt", () => {
  it("serializes structured paper IDs and all grounding directives", () => {
    const input = createGroundedPaperInput(paper);
    const messages = buildOverviewPrompt(input);
    const prompt = messages.map((message) => message.content).join("\n");

    expect(input.sections.map((section) => section.sectionId)).toEqual(
      [...paper.sections]
        .sort((left, right) => left.order - right.order)
        .map((section) => section.id)
    );
    expect(prompt).toContain(JSON.stringify(input));
    expect(prompt).toContain(paper.id);
    for (const section of paper.sections) expect(prompt).toContain(section.id);
    for (const block of paper.blocks) expect(prompt).toContain(block.id);
    expect(prompt).toContain("Use only the supplied paper blocks");
    expect(prompt).toContain("Never invent sectionId or blockId values");
    expect(prompt).toContain("Distinguish explicit_statement from model_inference");
    expect(prompt).toContain("Omit unsupported content");
    expect(prompt).toContain("Return JSON only");
    expect(prompt).toContain("Do not return chain-of-thought or reasoning fields");
    expect(prompt).toContain("named Methods");
    expect(prompt).toContain("named Results, Findings, Experiments, or Evaluation");
    expect(prompt).toContain("named Limitations");
    expect(prompt).toContain("methodSummary");
    expect(prompt).toContain("mainFindings");
    expect(OVERVIEW_PROMPT_VERSION).toBe("paper-overview-v1");
  });

  it("enforces the Phase 1 200,000-token grounded-input budget", () => {
    const oversizedPaper: PaperStructure = structuredClone(paper);
    oversizedPaper.blocks[0].text = "x".repeat(800_001);

    expect(() => createGroundedPaperInput(oversizedPaper)).toThrowError(
      expect.objectContaining({ code: "INPUT_TOO_LARGE", maximumTokens: 200_000 })
    );
  });
});

describe("OverviewAnalyzer", () => {
  it("uses the versioned raw schema request and returns stable canonical output", async () => {
    const raw = validOverview();
    const provider = new CapturingProvider([raw]);
    const analyzer = new OverviewAnalyzer(provider);
    const input = createGroundedPaperInput(paper);

    const first = await analyzer.analyze(paper, input);
    const second = await new OverviewAnalyzer(new CapturingProvider([raw])).analyze(paper, input);

    expect(provider.requests).toHaveLength(1);
    expect(provider.requests[0]).toMatchObject({
      operation: "overview",
      schemaName: OVERVIEW_PROMPT_VERSION,
      settings: overviewOperationSettings
    });
    expect(provider.requests[0].settings).toEqual({
      responseFormat: "json_object",
      maxOutputTokens: 6_000,
      thinking: "disabled",
      timeoutMs: 90_000,
      transientRetryLimit: 1
    });
    expect(first.overview).toEqual(second.overview);
    expect(first.overview.objective.id).toMatch(/^analysis_text_/);
    expect(first.overview.objective.provenance.sourceAnchors[0]).toEqual({
      paperId: paper.id,
      ...raw.objective.provenance.sources[0]
    });
    expect(first.status).toEqual({ stage: "overview", status: "completed" });
    expect(first.warnings).toEqual([]);
    expect(first.durationMs).toBe(7);
  });

  it("validates raw output itself and performs one schema repair without exposing raw values", async () => {
    const privateMarker = "private-invalid-raw-marker";
    const provider = new CapturingProvider([{ unexpected: privateMarker }, validOverview()]);

    const result = await new OverviewAnalyzer(provider).analyze(
      paper,
      createGroundedPaperInput(paper)
    );

    expect(result.status.status).toBe("completed");
    expect(provider.requests).toHaveLength(2);
    expect(provider.requests[1]).toMatchObject({
      operation: "repair",
      schemaName: OVERVIEW_PROMPT_VERSION,
      settings: { ...overviewOperationSettings, transientRetryLimit: 0 }
    });
    expect(JSON.stringify(provider.requests[1])).not.toContain(privateMarker);
    expect(JSON.stringify(provider.requests[1])).toContain("SCHEMA_VALIDATION");
  });

  it("sanitizes untrusted provider schema issue paths before requesting repair", async () => {
    const privateMarker = "private-provider-schema-path";
    const provider = new CapturingProvider([
      new LLMProviderError("SCHEMA_VALIDATION", privateMarker, false, [
        { path: privateMarker, message: privateMarker }
      ]),
      validOverview()
    ]);

    const result = await new OverviewAnalyzer(provider).analyze(
      paper,
      createGroundedPaperInput(paper)
    );

    expect(result.status.status).toBe("completed");
    expect(provider.requests).toHaveLength(2);
    expect(JSON.stringify(provider.requests[1])).toContain("SCHEMA_VALIDATION");
    expect(JSON.stringify(provider.requests[1])).not.toContain(privateMarker);
  });

  it("normalizes validation.value after warning sanitation and reports a partial result", async () => {
    const raw = validOverview();
    const validBlockSource = blockSource("Grounded retrieval");
    raw.objective.provenance.sources = [
      validBlockSource,
      { ...preciseSource("Grounded retrieval"), selectedText: "mismatched optional span" }
    ];
    const provider = new CapturingProvider([raw]);

    const result = await new OverviewAnalyzer(provider).analyze(
      paper,
      createGroundedPaperInput(paper)
    );

    expect(provider.requests).toHaveLength(1);
    expect(result.status).toEqual({ stage: "overview", status: "partial" });
    expect(result.warnings).toEqual([
      expect.objectContaining({ code: "TEXT_MISMATCH", severity: "warning" })
    ]);
    expect(result.overview.objective.provenance.sourceAnchors).toEqual([
      { paperId: paper.id, ...validBlockSource }
    ]);
  });

  it("repairs a grounding error once with sanitized issues", async () => {
    const privateMarker = "private-unknown-block-marker";
    const invalid = validOverview();
    invalid.objective.provenance.sources = [
      { sectionId: paper.sections[0].id, blockId: privateMarker }
    ];
    const provider = new CapturingProvider([invalid, validOverview()]);

    const result = await new OverviewAnalyzer(provider).analyze(
      paper,
      createGroundedPaperInput(paper)
    );

    expect(result.status.status).toBe("completed");
    expect(provider.requests).toHaveLength(2);
    expect(provider.requests[1].operation).toBe("repair");
    expect(provider.requests[1].settings.transientRetryLimit).toBe(0);
    expect(JSON.stringify(provider.requests[1])).toContain("UNKNOWN_BLOCK");
    expect(JSON.stringify(provider.requests[1])).not.toContain(privateMarker);
  });

  it("repairs a grounded overview that omits named source sections", async () => {
    const provider = new CapturingProvider([sparseOverview(), validOverview()]);

    const result = await new OverviewAnalyzer(provider).analyze(
      paper,
      createGroundedPaperInput(paper)
    );

    expect(result.status.status).toBe("completed");
    expect(provider.requests).toHaveLength(2);
    expect(provider.requests[1]).toMatchObject({
      operation: "repair",
      settings: { ...overviewOperationSettings, transientRetryLimit: 0 }
    });
    const repairRequest = JSON.stringify(provider.requests[1]);
    expect(repairRequest).toContain("EMPTY_REQUIRED_FIELD");
    expect(repairRequest).toContain("methodSummary");
    expect(repairRequest).toContain("mainFindings");
    expect(repairRequest).toContain("limitations");
  });

  it("accepts a sparse overview without repair when the paper has no qualifying named sections", async () => {
    const paperWithoutQualifyingSections: PaperStructure = structuredClone(paper);
    paperWithoutQualifyingSections.sections.forEach((section, index) => {
      section.title = `Background ${index + 1}`;
      section.normalizedTitle = `background ${index + 1}`;
    });
    const provider = new CapturingProvider([sparseOverview()]);

    const result = await new OverviewAnalyzer(provider).analyze(
      paperWithoutQualifyingSections,
      createGroundedPaperInput(paperWithoutQualifyingSections)
    );

    expect(result.status).toEqual({ stage: "overview", status: "completed" });
    expect(result.overview).toMatchObject({
      methodSummary: [],
      mainFindings: [],
      limitations: []
    });
    expect(provider.requests).toHaveLength(1);
    expect(provider.requests[0].operation).toBe("overview");
  });

  it("fails safely when overview repair remains incomplete", async () => {
    const provider = new CapturingProvider([sparseOverview(), sparseOverview()]);

    const error = await new OverviewAnalyzer(provider)
      .analyze(paper, createGroundedPaperInput(paper))
      .catch((caught: unknown) => caught);

    expect(error).toMatchObject({
      code: "GROUNDING_VALIDATION",
      stage: "overview",
      retryable: false
    });
    expect((error as PaperAnalysisError).issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "EMPTY_REQUIRED_FIELD", path: "methodSummary" }),
        expect.objectContaining({ code: "EMPTY_REQUIRED_FIELD", path: "mainFindings" }),
        expect.objectContaining({ code: "EMPTY_REQUIRED_FIELD", path: "limitations" })
      ])
    );
    expect(provider.requests).toHaveLength(2);
  });

  it("fails safely after the single grounding repair is still invalid", async () => {
    const firstMarker = "private-first-unknown-block";
    const secondMarker = "private-second-unknown-block";
    const first = validOverview();
    const second = validOverview();
    first.objective.provenance.sources = [
      { sectionId: paper.sections[0].id, blockId: firstMarker }
    ];
    second.objective.provenance.sources = [
      { sectionId: paper.sections[0].id, blockId: secondMarker }
    ];
    const provider = new CapturingProvider([first, second]);

    const error = await new OverviewAnalyzer(provider)
      .analyze(paper, createGroundedPaperInput(paper))
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(PaperAnalysisError);
    expect(error).toMatchObject({
      code: "GROUNDING_VALIDATION",
      stage: "overview",
      retryable: false
    });
    expect((error as PaperAnalysisError).issues).toContainEqual(
      expect.objectContaining({ code: "UNKNOWN_BLOCK", severity: "error" })
    );
    expect(provider.requests).toHaveLength(2);
    expect(JSON.stringify(error)).not.toContain(firstMarker);
    expect(JSON.stringify(error)).not.toContain(secondMarker);
  });

  it("fails safely after one schema repair and never makes a third stage call", async () => {
    const firstMarker = "private-first-invalid-shape";
    const secondMarker = "private-second-invalid-shape";
    const provider = new CapturingProvider([
      { unexpected: firstMarker },
      { unexpected: secondMarker }
    ]);

    const error = await new OverviewAnalyzer(provider)
      .analyze(paper, createGroundedPaperInput(paper))
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(PaperAnalysisError);
    expect(error).toMatchObject({
      code: "SCHEMA_VALIDATION",
      stage: "overview",
      retryable: false
    });
    expect(provider.requests).toHaveLength(2);
    expect(JSON.stringify(error)).not.toContain(firstMarker);
    expect(JSON.stringify(error)).not.toContain(secondMarker);
  });

  it("maps provider failures to safe analysis errors without repair or secret leakage", async () => {
    const privateMarker = "private-provider-auth-marker";
    const provider = new CapturingProvider([
      new LLMProviderError("AUTHENTICATION", privateMarker, false, [
        { path: privateMarker, message: privateMarker }
      ])
    ]);

    const error = await new OverviewAnalyzer(provider)
      .analyze(paper, createGroundedPaperInput(paper))
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(PaperAnalysisError);
    expect(error).toMatchObject({
      code: "PROVIDER_AUTHENTICATION",
      stage: "overview",
      retryable: false
    });
    expect(provider.requests).toHaveLength(1);
    expect(JSON.stringify(error)).not.toContain(privateMarker);
    expect((error as Error).message).not.toContain(privateMarker);
  });
});

describe("grounded concept prompt", () => {
  it("requests paper-specific concepts with exact provenance and safe JSON-only output", () => {
    const input = createGroundedPaperInput(paper);
    const messages = buildConceptPrompt(input);
    const prompt = messages.map((message) => message.content).join("\n");

    expect(prompt).toContain(JSON.stringify(input));
    expect(prompt).toContain(paper.id);
    for (const section of paper.sections) expect(prompt).toContain(section.id);
    for (const block of paper.blocks) expect(prompt).toContain(block.id);
    expect(prompt).toContain("canonicalName");
    expect(prompt).toContain("aliases");
    expect(prompt).toContain("category");
    expect(prompt).toContain("paperSpecificDescription");
    expect(prompt).toContain("importance");
    expect(prompt).toContain("basis");
    expect(prompt).toContain("confidence");
    expect(prompt).toContain("sectionId");
    expect(prompt).toContain("blockId");
    expect(prompt).toContain("Use only the supplied paper blocks");
    expect(prompt).toContain("Never invent sectionId or blockId values");
    expect(prompt).toContain("Concepts are not user prerequisites");
    expect(prompt).toContain("Omit unsupported concepts");
    expect(prompt).toContain("Return JSON only");
    expect(prompt).toContain("Do not return chain-of-thought or reasoning fields");
    expect(CONCEPT_PROMPT_VERSION).toBe("paper-concepts-v1");
  });
});

describe("concept analyzer", () => {
  it("uses the raw concept contract and returns stable normalized paper-specific concepts", async () => {
    const raw = validConcepts();
    const provider = new CapturingProvider([raw]);
    const analyzer = new ConceptAnalyzer(provider);
    const input = createGroundedPaperInput(paper);

    const first = await analyzer.analyze(paper, input);
    const second = await new ConceptAnalyzer(new CapturingProvider([raw])).analyze(paper, input);

    expect(provider.requests).toHaveLength(1);
    expect(provider.requests[0]).toMatchObject({
      operation: "concepts",
      schemaName: CONCEPT_PROMPT_VERSION,
      settings: conceptOperationSettings
    });
    expect(provider.requests[0].settings).toEqual({
      responseFormat: "json_object",
      maxOutputTokens: 10_000,
      thinking: "disabled",
      timeoutMs: 90_000,
      transientRetryLimit: 1
    });
    expect(first.concepts).toEqual(second.concepts);
    expect(first.concepts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          canonicalName: "Grounded retrieval",
          category: "core_concept",
          importance: "high"
        }),
        expect.objectContaining({ canonicalName: "Anchor coverage" }),
        expect.objectContaining({ canonicalName: "Citation precision" })
      ])
    );
    expect(first.concepts[0].id).toMatch(/^concept_/);
    expect(first.concepts[0].provenance.sourceAnchors[0].paperId).toBe(paper.id);
    expect(first.status).toEqual({ stage: "concepts", status: "completed" });
    expect(first.warnings).toEqual([]);
    expect(first.durationMs).toBe(7);
  });

  it("normalizes validation.value after warning sanitation and reports a partial result", async () => {
    const raw = validConcepts();
    const privateMarker = "private-concept-warning-marker";
    const validBlockSource = blockSource("Grounded retrieval");
    raw.concepts[0].provenance.sources = [
      validBlockSource,
      { ...preciseSource("Grounded retrieval"), selectedText: privateMarker }
    ];
    const provider = new CapturingProvider([raw]);

    const result = await new ConceptAnalyzer(provider).analyze(
      paper,
      createGroundedPaperInput(paper)
    );

    expect(provider.requests).toHaveLength(1);
    expect(result.status).toEqual({ stage: "concepts", status: "partial" });
    expect(result.warnings).toEqual([
      expect.objectContaining({ code: "TEXT_MISMATCH", severity: "warning" })
    ]);
    expect(JSON.stringify(result.warnings)).not.toContain(privateMarker);
    expect(result.concepts[0].provenance.sourceAnchors).toEqual([
      { paperId: paper.id, ...validBlockSource }
    ]);
  });

  it("performs one sanitized grounding repair with transient retries disabled", async () => {
    const privateMarker = "private-concept-unknown-block";
    const invalid = validConcepts();
    invalid.concepts[0].provenance.sources = [
      { sectionId: paper.sections[0].id, blockId: privateMarker }
    ];
    const provider = new CapturingProvider([invalid, validConcepts()]);

    const result = await new ConceptAnalyzer(provider).analyze(
      paper,
      createGroundedPaperInput(paper)
    );

    expect(result.status.status).toBe("completed");
    expect(provider.requests).toHaveLength(2);
    expect(provider.requests[1]).toMatchObject({
      operation: "repair",
      schemaName: CONCEPT_PROMPT_VERSION,
      settings: { ...conceptOperationSettings, transientRetryLimit: 0 }
    });
    expect(JSON.stringify(provider.requests[1])).toContain("UNKNOWN_BLOCK");
    expect(JSON.stringify(provider.requests[1])).not.toContain(privateMarker);
  });

  it("rejects repeated invalid grounding instead of accepting an empty concept result", async () => {
    const firstMarker = "private-first-concept-unknown-block";
    const secondMarker = "private-second-concept-unknown-block";
    const first = validConcepts();
    const second = validConcepts();
    first.concepts[0].provenance.sources = [
      { sectionId: paper.sections[0].id, blockId: firstMarker }
    ];
    second.concepts[0].provenance.sources = [
      { sectionId: paper.sections[0].id, blockId: secondMarker }
    ];
    const provider = new CapturingProvider([first, second]);

    const error = await new ConceptAnalyzer(provider)
      .analyze(paper, createGroundedPaperInput(paper))
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(PaperAnalysisError);
    expect(error).toMatchObject({
      code: "GROUNDING_VALIDATION",
      stage: "concepts",
      retryable: false
    });
    expect((error as PaperAnalysisError).issues).toContainEqual(
      expect.objectContaining({ code: "UNKNOWN_BLOCK", severity: "error" })
    );
    expect(provider.requests).toHaveLength(2);
    expect(JSON.stringify(error)).not.toContain(firstMarker);
    expect(JSON.stringify(error)).not.toContain(secondMarker);
  });

  it("repairs an invalid raw concept shape exactly once", async () => {
    const privateMarker = "private-invalid-concept-shape";
    const provider = new CapturingProvider([{ unexpected: privateMarker }, validConcepts()]);

    const result = await new ConceptAnalyzer(provider).analyze(
      paper,
      createGroundedPaperInput(paper)
    );

    expect(result.status.status).toBe("completed");
    expect(provider.requests).toHaveLength(2);
    expect(provider.requests[1].operation).toBe("repair");
    expect(provider.requests[1].settings.transientRetryLimit).toBe(0);
    expect(JSON.stringify(provider.requests[1])).not.toContain(privateMarker);
  });

  it("inherits the full serialized-message 200,000-token preflight", async () => {
    const provider = new CapturingProvider([validConcepts()]);
    const oversizedInput = inputWithSerializedLength(800_000);

    const error = await new ConceptAnalyzer(provider)
      .analyze(paper, oversizedInput)
      .catch((caught: unknown) => caught);

    expect(error).toMatchObject({ code: "INPUT_TOO_LARGE", maximumTokens: 200_000 });
    expect(provider.requests).toHaveLength(0);
  });
});

describe("grounded argument prompt", () => {
  it("requests a sparse, fully grounded graph with exact local IDs and JSON-only output", () => {
    const input = createGroundedPaperInput(paper);
    const messages = buildArgumentPrompt(input);
    const prompt = messages.map((message) => message.content).join("\n");

    expect(prompt).toContain(JSON.stringify(input));
    expect(prompt).toContain(paper.id);
    for (const section of paper.sections) expect(prompt).toContain(section.id);
    for (const block of paper.blocks) expect(prompt).toContain(block.id);
    for (const kind of [
      "research_problem",
      "premise",
      "claim",
      "evidence",
      "inference",
      "conclusion",
      "limitation"
    ]) {
      expect(prompt).toContain(kind);
    }
    for (const relation of [
      "SUPPORTS",
      "JUSTIFIES",
      "DERIVES_FROM",
      "EVALUATES",
      "QUALIFIES",
      "CONTRADICTS"
    ]) {
      expect(prompt).toContain(relation);
    }
    expect(prompt).toContain("small supported graph");
    expect(prompt).toContain("localId");
    expect(prompt).toContain("sourceLocalId");
    expect(prompt).toContain("targetLocalId");
    expect(prompt).toContain("Relations may reference only nodes returned in the nodes array");
    expect(prompt).toContain("Use only the supplied paper blocks");
    expect(prompt).toContain("Never invent sectionId or blockId values");
    expect(prompt).toContain("Distinguish explicit_statement from model_inference");
    expect(prompt).toContain("Omit unsupported nodes and relations");
    expect(prompt).toContain("Do not use outside knowledge");
    expect(prompt).toContain("Return JSON only");
    expect(prompt).toContain("Do not return chain-of-thought or reasoning fields");
    expect(ARGUMENT_PROMPT_VERSION).toBe("paper-arguments-v1");
  });
});

describe("argument analyzer", () => {
  it("uses thinking mode, a strict raw graph, and stable normalized relation endpoints", async () => {
    const raw = validArguments();
    const provider = new CapturingProvider([raw]);
    const analyzer = new ArgumentAnalyzer(provider);
    const input = createGroundedPaperInput(paper);

    const first = await analyzer.analyze(paper, input);
    const second = await new ArgumentAnalyzer(new CapturingProvider([raw])).analyze(paper, input);

    expect(provider.requests).toHaveLength(1);
    expect(provider.requests[0]).toMatchObject({
      operation: "arguments",
      schemaName: ARGUMENT_PROMPT_VERSION,
      settings: argumentOperationSettings
    });
    expect(provider.requests[0].settings).toEqual({
      responseFormat: "json_object",
      maxOutputTokens: 16_000,
      thinking: "enabled",
      reasoningEffort: "high",
      timeoutMs: 120_000,
      transientRetryLimit: 1
    });
    for (const excludedSetting of [
      "temperature",
      "topP",
      "top_p",
      "presencePenalty",
      "presence_penalty",
      "frequencyPenalty",
      "frequency_penalty"
    ]) {
      expect(provider.requests[0].settings).not.toHaveProperty(excludedSetting);
    }
    expect(
      provider.requests[0].schema.safeParse({ ...raw, unexpectedGraphField: "rejected" }).success
    ).toBe(false);
    expect(
      provider.requests[0].schema.safeParse({
        ...raw,
        nodes: [{ ...raw.nodes[0], unexpectedNodeField: "rejected" }, raw.nodes[1]]
      }).success
    ).toBe(false);
    expect(
      provider.requests[0].schema.safeParse({
        ...raw,
        relations: [{ ...raw.relations[0], type: "supports" }]
      }).success
    ).toBe(false);

    expect(first).toEqual(second);
    expect(first.argumentNodes.every((node) => node.id.startsWith("argument_"))).toBe(true);
    const nodeIdByLocalId = new Map(
      raw.nodes.map((node, index) => [node.localId, first.argumentNodes[index].id])
    );
    expect(first.argumentRelations).toEqual([
      expect.objectContaining({
        id: expect.stringMatching(/^argument_relation_/),
        sourceNodeId: nodeIdByLocalId.get(raw.relations[0].sourceLocalId),
        targetNodeId: nodeIdByLocalId.get(raw.relations[0].targetLocalId),
        type: "SUPPORTS"
      })
    ]);
    expect(first.status).toEqual({ stage: "arguments", status: "completed" });
    expect(first.warnings).toEqual([]);
    expect(first.durationMs).toBe(7);
  });

  it("repairs a strict raw graph schema violation once without exposing raw values", async () => {
    const privateMarker = "private-argument-extra-field";
    const provider = new CapturingProvider([
      { ...validArguments(), unexpectedGraphField: privateMarker },
      validArguments()
    ]);

    const result = await new ArgumentAnalyzer(provider).analyze(
      paper,
      createGroundedPaperInput(paper)
    );

    expect(result.status.status).toBe("completed");
    expect(provider.requests).toHaveLength(2);
    expect(provider.requests[1]).toMatchObject({
      operation: "repair",
      schemaName: ARGUMENT_PROMPT_VERSION,
      settings: { ...argumentOperationSettings, transientRetryLimit: 0 }
    });
    expect(JSON.stringify(provider.requests[1])).toContain("SCHEMA_VALIDATION");
    expect(JSON.stringify(provider.requests[1])).not.toContain(privateMarker);
  });

  it("normalizes validation.value after warning sanitation and reports a partial graph", async () => {
    const raw = validArguments();
    const privateMarker = "private-argument-warning-marker";
    const validBlockSource = blockSource("Citation precision");
    raw.nodes[0].provenance.sources = [
      validBlockSource,
      { ...preciseSource("Citation precision"), selectedText: privateMarker }
    ];
    const provider = new CapturingProvider([raw]);

    const result = await new ArgumentAnalyzer(provider).analyze(
      paper,
      createGroundedPaperInput(paper)
    );

    expect(provider.requests).toHaveLength(1);
    expect(result.status).toEqual({ stage: "arguments", status: "partial" });
    expect(result.warnings).toEqual([
      expect.objectContaining({ code: "TEXT_MISMATCH", severity: "warning" })
    ]);
    expect(JSON.stringify(result.warnings)).not.toContain(privateMarker);
    expect(result.argumentNodes[0].provenance.sourceAnchors).toEqual([
      { paperId: paper.id, ...validBlockSource }
    ]);
    expect(result.argumentRelations[0]).toMatchObject({
      sourceNodeId: result.argumentNodes[0].id,
      targetNodeId: result.argumentNodes[1].id
    });
  });

  it("repairs one unknown relation endpoint with sanitized issues and retry zero", async () => {
    const privateMarker = "private-argument-unknown-endpoint";
    const invalid = validArguments();
    invalid.relations[0].sourceLocalId = privateMarker;
    const provider = new CapturingProvider([invalid, validArguments()]);

    const result = await new ArgumentAnalyzer(provider).analyze(
      paper,
      createGroundedPaperInput(paper)
    );

    expect(result.status.status).toBe("completed");
    expect(provider.requests).toHaveLength(2);
    expect(provider.requests[1]).toMatchObject({
      operation: "repair",
      schemaName: ARGUMENT_PROMPT_VERSION,
      settings: { ...argumentOperationSettings, transientRetryLimit: 0 }
    });
    expect(JSON.stringify(provider.requests[1])).toContain("UNKNOWN_ARGUMENT_NODE");
    expect(JSON.stringify(provider.requests[1])).not.toContain(privateMarker);
    expect(result.argumentRelations[0]).toMatchObject({
      sourceNodeId: result.argumentNodes[0].id,
      targetNodeId: result.argumentNodes[1].id
    });
  });

  it("fails safely when repair repeats unknown relation endpoints", async () => {
    const firstMarker = "private-first-argument-unknown-endpoint";
    const secondMarker = "private-second-argument-unknown-endpoint";
    const first = validArguments();
    const second = validArguments();
    first.relations[0].sourceLocalId = firstMarker;
    second.relations[0].targetLocalId = secondMarker;
    const provider = new CapturingProvider([first, second]);

    const error = await new ArgumentAnalyzer(provider)
      .analyze(paper, createGroundedPaperInput(paper))
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(PaperAnalysisError);
    expect(error).toMatchObject({
      code: "GROUNDING_VALIDATION",
      stage: "arguments",
      retryable: false
    });
    expect((error as PaperAnalysisError).issues).toContainEqual(
      expect.objectContaining({ code: "UNKNOWN_ARGUMENT_NODE", severity: "error" })
    );
    expect(provider.requests).toHaveLength(2);
    expect(provider.requests[1].operation).toBe("repair");
    expect(provider.requests[1].settings.transientRetryLimit).toBe(0);
    expect(JSON.stringify(error)).not.toContain(firstMarker);
    expect(JSON.stringify(error)).not.toContain(secondMarker);
  });

  it("preflights the complete serialized argument messages before provider execution", async () => {
    const provider = new CapturingProvider([validArguments()]);
    const oversizedInput = inputWithSerializedLength(800_000);

    const error = await new ArgumentAnalyzer(provider)
      .analyze(paper, oversizedInput)
      .catch((caught: unknown) => caught);

    expect(error).toMatchObject({ code: "INPUT_TOO_LARGE", maximumTokens: 200_000 });
    expect(provider.requests).toHaveLength(0);
  });
});

describe("runGroundedStage request budget", () => {
  it("rejects initial serialized messages above 200,000 tokens before calling the provider", async () => {
    const input = inputWithSerializedLength(800_000);
    const provider = new CapturingProvider([{ value: "unused" }]);

    expect(assertWithinInputBudget(JSON.stringify(input))).toBe(200_000);

    const error = await runGroundedStage(provider, paper, input, {
      stage: "overview",
      schemaName: "initial-budget-test",
      rawSchema: z.object({ value: z.string() }),
      outputSchema: z.object({ value: z.string() }),
      buildMessages: (payload) => [{ role: "user", content: JSON.stringify(payload) }],
      validate: (_paper, raw) => ({ value: raw, issues: [] }),
      normalize: (_paper, raw) => raw,
      settings: overviewOperationSettings
    }).catch((caught: unknown) => caught);

    expect(error).toMatchObject({ code: "INPUT_TOO_LARGE", maximumTokens: 200_000 });
    expect(provider.requests).toHaveLength(0);
  });

  it("does not send a repair whose serialized messages exceed 200,000 tokens", async () => {
    const originalMessages = messageWithSerializedLength(800_000);
    const provider = new CapturingProvider([{ unexpected: "invalid" }, { value: "unused" }]);

    expect(assertWithinInputBudget(JSON.stringify(originalMessages))).toBe(200_000);

    const error = await runGroundedStage(provider, paper, createGroundedPaperInput(paper), {
      stage: "overview",
      schemaName: "repair-budget-test",
      rawSchema: z.object({ value: z.string() }),
      outputSchema: z.object({ value: z.string() }),
      buildMessages: () => originalMessages,
      validate: (_paper, raw) => ({ value: raw, issues: [] }),
      normalize: (_paper, raw) => raw,
      settings: overviewOperationSettings
    }).catch((caught: unknown) => caught);

    expect(error).toMatchObject({ code: "INPUT_TOO_LARGE", maximumTokens: 200_000 });
    expect(provider.requests).toHaveLength(1);
    expect(provider.requests[0].operation).toBe("overview");
  });
});

describe("runGroundedStage final validation", () => {
  it("rejects normalized output that fails the final Zod contract", async () => {
    const provider = new CapturingProvider([{ value: "raw-valid" }]);

    const error = await runGroundedStage(provider, paper, createGroundedPaperInput(paper), {
      stage: "overview",
      schemaName: "final-schema-test",
      rawSchema: z.object({ value: z.string() }),
      outputSchema: z.object({ accepted: z.literal(true) }),
      buildMessages: () => [{ role: "user", content: "Return JSON only." }],
      validate: (_paper, raw) => ({ value: raw, issues: [] }),
      normalize: () => ({ accepted: false as boolean }),
      settings: overviewOperationSettings
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(PaperAnalysisError);
    expect(error).toMatchObject({
      code: "SCHEMA_VALIDATION",
      stage: "overview",
      retryable: false
    });
    expect(provider.requests).toHaveLength(1);
  });
});
