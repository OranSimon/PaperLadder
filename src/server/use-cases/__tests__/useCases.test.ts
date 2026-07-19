import type { PaperStructure } from "@/modules/paper-structure/types";
import { syntheticPaperText } from "@/modules/paper-analysis/__fixtures__/syntheticPaper";
import { PaperAnalysisError } from "@/modules/paper-analysis/errors";
import { MockPaperAnalysisProvider } from "@/modules/paper-analysis/mockPaperAnalysisProvider";
import type { PaperAnalysisProvider } from "@/modules/paper-analysis/service";
import type { PaperAnalysis, PaperAnalysisInput } from "@/modules/paper-analysis/types";
import { LLMProviderError } from "@/modules/llm/errors";
import { RawTextIngestionService } from "@/modules/paper-ingestion/rawTextIngestionService";
import {
  ExtractedDocumentIngestionService,
  extractedDocumentOriginalText
} from "@/modules/paper-ingestion/extractedDocumentIngestionService";
import { extractedDocumentSchema } from "@/modules/document-extraction/schemas";
import type { PaperIngestionService } from "@/modules/paper-ingestion/types";
import { ValidationError } from "@/modules/shared/errors";
import { createPaperAnalysisProvider } from "@/server/analysisComposition";
import { repositories, resetRepositories } from "@/server/repositories";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { analyzePaper } from "../analyzePaper";
import { explainUnfamiliarConcept } from "../explainUnfamiliarConcept";
import { extractConceptsForPaper } from "../extractConceptsForPaper";
import { generateReviewCards } from "../generateReviewCards";
import { ingestPaperText } from "../ingestPaperText";
import { retryPaperAnalysisStage } from "../retryPaperAnalysisStage";
import { updateUserConceptFamiliarity } from "../updateUserConceptFamiliarity";

describe("server use-cases", () => {
  beforeEach(() => {
    resetRepositories();
  });

  function makePaper(input: {
    id: string;
    title: string;
    sectionId: string;
    sectionTitle: string;
    paragraphs: string[];
  }): PaperStructure {
    const blockIds = input.paragraphs.map((_, index) => `${input.sectionId}_block_${index}`);
    return {
      id: input.id,
      title: input.title,
      abstract: `${input.title} abstract`,
      sections: [
        {
          id: input.sectionId,
          paperId: input.id,
          title: input.sectionTitle,
          normalizedTitle: input.sectionTitle.toLocaleLowerCase(),
          order: 0,
          level: 1,
          blockIds
        }
      ],
      blocks: input.paragraphs.map((text, index) => ({
        id: blockIds[index],
        paperId: input.id,
        sectionId: input.sectionId,
        order: index,
        kind: "paragraph",
        text
      })),
      parseWarnings: [],
      createdAt: new Date().toISOString()
    };
  }

  it("rejects malformed paper input for extractConceptsForPaper through validation", async () => {
    await expect(
      extractConceptsForPaper({
        userId: "user_extract_invalid",
        paper: null as never
      })
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("rejects invalid text for ingestPaperText before creating a job", async () => {
    const createSpy = vi.spyOn(repositories.processingJobs, "create");

    await expect(ingestPaperText({ text: "                    " })).rejects.toBeInstanceOf(
      ValidationError
    );

    expect(createSpy).not.toHaveBeenCalled();
    createSpy.mockRestore();
  });

  it("rejects malformed concept input for explainUnfamiliarConcept through validation", async () => {
    await expect(
      explainUnfamiliarConcept({
        userId: "user_explain_invalid",
        concept: null as never
      })
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("stores child concepts and returns child states from explainUnfamiliarConcept", async () => {
    const conceptId = `concept_parent_${Date.now()}`;
    const userId = `user_explain_${Date.now()}`;

    const result = await explainUnfamiliarConcept({
      userId,
      concept: {
        id: conceptId,
        name: "Attention",
        description: "A mechanism for weighting context.",
        sourceAnchors: []
      }
    });

    const storedChildConcepts = await repositories.conceptGraph.listChildConcepts(conceptId);

    expect(result.childConcepts).toHaveLength(2);
    expect(result.childConcepts.every((child) => child.state === null)).toBe(true);
    expect(storedChildConcepts.map((concept) => concept.id)).toEqual(
      expect.arrayContaining(result.childConcepts.map(({ concept }) => concept.id))
    );
  });

  it("returns only concepts extracted during the current paper extraction via singleton wiring", async () => {
    const suffix = `${Date.now()}`;
    const userId = `user_extract_scope_${suffix}`;

    await extractConceptsForPaper({
      userId,
      paper: makePaper({
        id: `paper_one_${suffix}`,
        title: "Paper One",
        sectionId: `section_one_${suffix}`,
        sectionTitle: `Paper One Section ${suffix}`,
        paragraphs: ["Attention and transformer methods are introduced here."]
      })
    });

    const result = await extractConceptsForPaper({
      userId,
      paper: makePaper({
        id: `paper_two_${suffix}`,
        title: "Paper Two",
        sectionId: `section_two_${suffix}`,
        sectionTitle: `Paper Two Section ${suffix}`,
        paragraphs: ["Retrieval uses embeddings with cosine similarity and cross entropy."]
      })
    });

    const extractedDescriptions = result.concepts.map(({ concept }) => concept.description);

    expect(extractedDescriptions).toEqual(
      expect.arrayContaining([
        `Mock concept extracted from the Paper Two Section ${suffix} section.`
      ])
    );
    expect(extractedDescriptions).not.toContain(
      `Mock concept extracted from the Paper One Section ${suffix} section.`
    );
  });

  it("generates review cards from the active paper ladder and active child concepts only", async () => {
    const suffix = `${Date.now()}`;
    const userId = `user_review_scope_${suffix}`;

    const firstPaper = await extractConceptsForPaper({
      userId,
      paper: makePaper({
        id: `review_paper_one_${suffix}`,
        title: "Review Paper One",
        sectionId: `review_section_one_${suffix}`,
        sectionTitle: `Review Paper One Section ${suffix}`,
        paragraphs: ["Attention and transformer methods are introduced here."]
      })
    });

    const activePaper = await extractConceptsForPaper({
      userId,
      paper: makePaper({
        id: `review_paper_two_${suffix}`,
        title: "Review Paper Two",
        sectionId: `review_section_two_${suffix}`,
        sectionTitle: `Review Paper Two Section ${suffix}`,
        paragraphs: ["Retrieval uses embeddings with cosine similarity and cross entropy."]
      })
    });

    const activeConcept = activePaper.concepts.find(
      ({ concept }) => concept.name === "Retrieval"
    )?.concept;
    const knownConcept = activePaper.concepts.find(
      ({ concept }) => concept.name === "Embedding"
    )?.concept;
    const reviewConcept = activePaper.concepts.find(
      ({ concept }) => concept.name === "Cosine Similarity"
    )?.concept;

    expect(activeConcept).toBeDefined();
    expect(knownConcept).toBeDefined();
    expect(reviewConcept).toBeDefined();

    await explainUnfamiliarConcept({ userId, concept: activeConcept! });
    await explainUnfamiliarConcept({ userId, concept: activeConcept! });

    await repositories.userKnowledge.setConceptState({
      userId,
      conceptId: knownConcept!.id,
      state: "known"
    });
    await repositories.userKnowledge.setConceptState({
      userId,
      conceptId: reviewConcept!.id,
      state: "needs_review"
    });

    const result = await generateReviewCards({ userId });
    const cardConceptIds = result.cards.map((card) => card.conceptId);
    const cardAnswers = result.cards.map((card) => card.answer);

    expect(cardAnswers).not.toContain(
      `Mock concept extracted from the Review Paper One Section ${suffix} section.`
    );
    expect(cardConceptIds).toContain(reviewConcept!.id);
    expect(cardConceptIds).not.toContain(knownConcept!.id);
    expect(result.cards.filter((card) => card.prompt.includes("Softmax"))).toHaveLength(1);
    expect(
      result.cards.filter((card) => card.prompt.includes("Vector Representation"))
    ).toHaveLength(1);
    expect(firstPaper.concepts.some(({ concept }) => cardConceptIds.includes(concept.id))).toBe(
      false
    );
  });

  it("keeps active review scope isolated for interleaved users", async () => {
    const suffix = `${Date.now()}`;
    const userA = `user_review_a_${suffix}`;
    const userB = `user_review_b_${suffix}`;

    const paperA = await extractConceptsForPaper({
      userId: userA,
      paper: makePaper({
        id: `paper_a_${suffix}`,
        title: "Paper A",
        sectionId: `section_a_${suffix}`,
        sectionTitle: `Paper A Section ${suffix}`,
        paragraphs: ["Retrieval uses embeddings with cosine similarity and cross entropy."]
      })
    });

    const paperB = await extractConceptsForPaper({
      userId: userB,
      paper: makePaper({
        id: `paper_b_${suffix}`,
        title: "Paper B",
        sectionId: `section_b_${suffix}`,
        sectionTitle: `Paper B Section ${suffix}`,
        paragraphs: ["Attention and transformer methods are introduced here."]
      })
    });

    const retrievalConceptA = paperA.concepts.find(
      ({ concept }) => concept.name === "Retrieval"
    )?.concept;
    const knownConceptA = paperA.concepts.find(
      ({ concept }) => concept.name === "Embedding"
    )?.concept;
    const reviewConceptA = paperA.concepts.find(
      ({ concept }) => concept.name === "Cosine Similarity"
    )?.concept;
    const knownConceptB = paperB.concepts.find(
      ({ concept }) => concept.name === "Transformer"
    )?.concept;

    expect(retrievalConceptA).toBeDefined();
    expect(knownConceptA).toBeDefined();
    expect(reviewConceptA).toBeDefined();
    expect(knownConceptB).toBeDefined();

    await explainUnfamiliarConcept({ userId: userA, concept: retrievalConceptA! });

    await repositories.userKnowledge.setConceptState({
      userId: userA,
      conceptId: knownConceptA!.id,
      state: "known"
    });
    await repositories.userKnowledge.setConceptState({
      userId: userA,
      conceptId: reviewConceptA!.id,
      state: "needs_review"
    });
    await repositories.userKnowledge.setConceptState({
      userId: userB,
      conceptId: knownConceptB!.id,
      state: "known"
    });

    const reviewA = await generateReviewCards({ userId: userA });
    const reviewB = await generateReviewCards({ userId: userB });
    const reviewAConceptIds = reviewA.cards.map((card) => card.conceptId);
    const reviewBConceptIds = reviewB.cards.map((card) => card.conceptId);
    const reviewAAnswers = reviewA.cards.map((card) => card.answer);
    const reviewBAnswers = reviewB.cards.map((card) => card.answer);

    expect(reviewAConceptIds).toContain(reviewConceptA!.id);
    expect(reviewAConceptIds).not.toContain(knownConceptA!.id);
    expect(reviewA.cards.filter((card) => card.prompt.includes("Softmax"))).toHaveLength(1);
    expect(
      reviewA.cards.filter((card) => card.prompt.includes("Vector Representation"))
    ).toHaveLength(1);
    expect(paperB.concepts.some(({ concept }) => reviewAConceptIds.includes(concept.id))).toBe(
      false
    );
    expect(reviewAAnswers).not.toContain(
      `Mock concept extracted from the Paper B Section ${suffix} section.`
    );

    expect(reviewBConceptIds).not.toContain(knownConceptB!.id);
    expect(reviewB.cards.some((card) => card.prompt.includes("Softmax"))).toBe(false);
    expect(reviewB.cards.some((card) => card.prompt.includes("Vector Representation"))).toBe(false);
    expect(paperA.concepts.some(({ concept }) => reviewBConceptIds.includes(concept.id))).toBe(
      false
    );
    expect(reviewBAnswers).not.toContain(
      `Mock concept extracted from the Paper A Section ${suffix} section.`
    );
  });

  it("rejects malformed input for generateReviewCards through validation", async () => {
    await expect(generateReviewCards({ userId: "" })).rejects.toBeInstanceOf(ValidationError);
  });

  it("rejects malformed input for updateUserConceptFamiliarity through validation", async () => {
    await expect(
      updateUserConceptFamiliarity({
        userId: "user_familiarity_invalid",
        conceptId: "",
        state: "seen"
      })
    ).rejects.toBeInstanceOf(ValidationError);
  });
});

async function makeAnalysisFixture(): Promise<{
  analysis: PaperAnalysis;
  input: PaperAnalysisInput;
}> {
  const paper = await new RawTextIngestionService().ingest({
    kind: "raw_text",
    text: syntheticPaperText
  });
  const input = { paper, originalText: syntheticPaperText };
  return {
    analysis: await new MockPaperAnalysisProvider().analyze(input),
    input
  };
}

function makeExtractedDocument(text = syntheticPaperText) {
  return extractedDocumentSchema.parse({
    fileName: "grounded-retrieval.pdf",
    mimeType: "application/pdf",
    pageCount: 2,
    pages: [
      {
        pageNumber: 1,
        blocks: [
          { kind: "title", text: "Grounded Retrieval" },
          { kind: "title", text: "Abstract" },
          { kind: "text", text }
        ]
      },
      {
        pageNumber: 2,
        blocks: [
          { kind: "title", text: "1 Introduction" },
          { kind: "text", text: "Retrieval systems preserve page-level evidence." }
        ]
      }
    ],
    warnings: [],
    metadata: { provider: "test", model: "test-model", durationMs: 20 }
  });
}

function analysisDependencies(
  rawTextIngestionService: PaperIngestionService,
  analysisProvider: PaperAnalysisProvider
) {
  return {
    rawTextIngestionService,
    extractedDocumentIngestionService: new ExtractedDocumentIngestionService(),
    analysisProvider
  };
}

describe("paper analysis server composition", () => {
  it.each([
    ["test default", { NODE_ENV: "test" }],
    ["explicit production mock", { NODE_ENV: "production", PAPERLADDER_LLM_PROVIDER: "mock" }]
  ] as const)("uses deterministic mock mode without network access for %s", async (_label, env) => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("network forbidden"));
    const composition = createPaperAnalysisProvider({ env });
    const { input } = await makeAnalysisFixture();

    expect(composition.providerName).toBe("mock");
    expect(composition.provider).toBeInstanceOf(MockPaperAnalysisProvider);
    await expect(composition.provider.analyze(input)).resolves.toMatchObject({
      paperId: input.paper.id,
      metadata: { provider: "mock" }
    });
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("fails closed when production selects DeepSeek without an API key", () => {
    expect(() =>
      createPaperAnalysisProvider({
        env: {
          NODE_ENV: "production",
          PAPERLADDER_LLM_PROVIDER: "deepseek"
        }
      })
    ).toThrowError(
      expect.objectContaining({
        code: "MISSING_PROVIDER_CONFIGURATION",
        retryable: false
      })
    );
  });

  it("requires an explicit supported production provider", () => {
    expect(() => createPaperAnalysisProvider({ env: { NODE_ENV: "production" } })).toThrowError(
      expect.objectContaining({ code: "MISSING_PROVIDER_CONFIGURATION" })
    );
  });

  it("never falls back to mock after a configured DeepSeek provider fails", async () => {
    const transport = vi.fn(
      async () =>
        new Response("unauthorized", { status: 401, headers: { "Content-Type": "text/plain" } })
    );
    const composition = createPaperAnalysisProvider({
      env: {
        NODE_ENV: "production",
        PAPERLADDER_LLM_PROVIDER: "deepseek",
        DEEPSEEK_API_KEY: "fake-server-key"
      },
      transport
    });
    const { input } = await makeAnalysisFixture();

    expect(composition.providerName).toBe("deepseek");
    expect(composition.provider).not.toBeInstanceOf(MockPaperAnalysisProvider);
    await expect(composition.provider.analyze(input)).rejects.toMatchObject({
      code: "ALL_STAGES_FAILED"
    });
    expect(transport).toHaveBeenCalledTimes(3);
  });
});

describe("grounded paper analysis use-cases", () => {
  it("ingests a raw-text source before full analysis and returns a useful partial result unchanged", async () => {
    const { analysis } = await makeAnalysisFixture();
    const events: string[] = [];
    const rawTextIngestionService: PaperIngestionService = {
      ingest: vi.fn(async () => {
        events.push("ingest");
        return analysis.document;
      })
    };
    const analysisProvider: PaperAnalysisProvider = {
      analyze: vi.fn(async () => {
        events.push("analyze");
        return {
          ...analysis,
          argumentNodes: [],
          argumentRelations: [],
          stageStatuses: analysis.stageStatuses.map((status) =>
            status.stage === "arguments"
              ? { stage: "arguments" as const, status: "failed" as const, retryable: true }
              : status
          )
        };
      }),
      analyzeStage: vi.fn()
    };

    const result = await analyzePaper(
      { mode: "full", source: { kind: "raw_text", text: syntheticPaperText } },
      {
        rawTextIngestionService,
        extractedDocumentIngestionService: new ExtractedDocumentIngestionService(),
        analysisProvider
      }
    );

    expect(events).toEqual(["ingest", "analyze"]);
    expect(rawTextIngestionService.ingest).toHaveBeenCalledWith({
      kind: "raw_text",
      text: syntheticPaperText
    });
    expect(analysisProvider.analyze).toHaveBeenCalledWith({
      paper: analysis.document,
      originalText: syntheticPaperText
    });
    expect(analysisProvider.analyzeStage).not.toHaveBeenCalled();
    expect(result.stageStatuses).toContainEqual(
      expect.objectContaining({ stage: "arguments", status: "failed" })
    );
  });

  it("ingests a raw-text source before invoking only the requested retry stage", async () => {
    const { analysis, input } = await makeAnalysisFixture();
    const patch = await new MockPaperAnalysisProvider().analyzeStage(input, "arguments");
    const events: string[] = [];
    const rawTextIngestionService: PaperIngestionService = {
      ingest: vi.fn(async () => {
        events.push("ingest");
        return analysis.document;
      })
    };
    const analysisProvider: PaperAnalysisProvider = {
      analyze: vi.fn(),
      analyzeStage: vi.fn(async () => {
        events.push("analyzeStage");
        return patch;
      })
    };

    const result = await retryPaperAnalysisStage(
      {
        mode: "stage",
        source: { kind: "raw_text", text: syntheticPaperText },
        stage: "arguments"
      },
      {
        rawTextIngestionService,
        extractedDocumentIngestionService: new ExtractedDocumentIngestionService(),
        analysisProvider
      }
    );

    expect(events).toEqual(["ingest", "analyzeStage"]);
    expect(analysisProvider.analyze).not.toHaveBeenCalled();
    expect(analysisProvider.analyzeStage).toHaveBeenCalledWith(
      { paper: analysis.document, originalText: syntheticPaperText },
      "arguments"
    );
    expect(result).toEqual(patch);
  });

  it("selects extracted-document ingestion for full analysis and preserves page numbers", async () => {
    const document = makeExtractedDocument();
    const rawTextIngestionService = { ingest: vi.fn() };
    const extractedDocumentIngestionService = new ExtractedDocumentIngestionService();
    const extractedIngest = vi.spyOn(extractedDocumentIngestionService, "ingest");
    const analysisProvider = new MockPaperAnalysisProvider();
    const analyze = vi.spyOn(analysisProvider, "analyze");

    const result = await analyzePaper(
      { mode: "full", source: { kind: "extracted_document", document } },
      { rawTextIngestionService, extractedDocumentIngestionService, analysisProvider }
    );

    expect(rawTextIngestionService.ingest).not.toHaveBeenCalled();
    expect(extractedIngest).toHaveBeenCalledOnce();
    expect(extractedIngest).toHaveBeenCalledWith(document);
    expect(analyze).toHaveBeenCalledWith({
      paper: result.document,
      originalText: extractedDocumentOriginalText(document)
    });
    expect(result.document.blocks.map((block) => block.pageNumber)).toEqual([1, 1, 1, 2, 2]);
  });

  it("selects extracted-document ingestion for a stage retry and preserves generated text", async () => {
    const document = makeExtractedDocument();
    const rawTextIngestionService = { ingest: vi.fn() };
    const extractedDocumentIngestionService = new ExtractedDocumentIngestionService();
    const extractedIngest = vi.spyOn(extractedDocumentIngestionService, "ingest");
    const analysisProvider = new MockPaperAnalysisProvider();
    const analyzeStage = vi.spyOn(analysisProvider, "analyzeStage");

    const result = await retryPaperAnalysisStage(
      {
        mode: "stage",
        source: { kind: "extracted_document", document },
        stage: "arguments"
      },
      { rawTextIngestionService, extractedDocumentIngestionService, analysisProvider }
    );

    expect(rawTextIngestionService.ingest).not.toHaveBeenCalled();
    expect(extractedIngest).toHaveBeenCalledOnce();
    expect(analyzeStage).toHaveBeenCalledWith(
      {
        paper: expect.objectContaining({
          blocks: expect.arrayContaining([expect.objectContaining({ pageNumber: 2 })])
        }),
        originalText: extractedDocumentOriginalText(document)
      },
      "arguments"
    );
    expect(result.stage).toBe("arguments");
  });

  it("rejects too-short input before ingestion", async () => {
    const rawTextIngestionService = { ingest: vi.fn() };
    const extractedDocumentIngestionService = new ExtractedDocumentIngestionService();
    const extractedIngest = vi.spyOn(extractedDocumentIngestionService, "ingest");
    const analysisProvider = { analyze: vi.fn(), analyzeStage: vi.fn() };

    await expect(
      analyzePaper(
        { mode: "full", source: { kind: "raw_text", text: "short" } },
        { rawTextIngestionService, extractedDocumentIngestionService, analysisProvider }
      )
    ).rejects.toMatchObject({ code: "PAPER_TOO_SHORT", retryable: false });
    expect(rawTextIngestionService.ingest).not.toHaveBeenCalled();
    expect(extractedIngest).not.toHaveBeenCalled();
    expect(analysisProvider.analyze).not.toHaveBeenCalled();
  });

  it.each(["full", "stage"] as const)(
    "applies the 200,000-token budget to generated extracted-document text for %s analysis",
    async (mode) => {
      const document = makeExtractedDocument("x".repeat(800_001));
      const rawTextIngestionService = { ingest: vi.fn() };
      const extractedDocumentIngestionService = new ExtractedDocumentIngestionService();
      const extractedIngest = vi.spyOn(extractedDocumentIngestionService, "ingest");
      const analysisProvider = { analyze: vi.fn(), analyzeStage: vi.fn() };

      const request =
        mode === "full"
          ? analyzePaper(
              { mode, source: { kind: "extracted_document", document } },
              { rawTextIngestionService, extractedDocumentIngestionService, analysisProvider }
            )
          : retryPaperAnalysisStage(
              {
                mode,
                source: { kind: "extracted_document", document },
                stage: "overview"
              },
              { rawTextIngestionService, extractedDocumentIngestionService, analysisProvider }
            );

      await expect(request).rejects.toMatchObject({ code: "PAPER_TOO_LARGE", retryable: false });
      expect(rawTextIngestionService.ingest).not.toHaveBeenCalled();
      expect(extractedIngest).toHaveBeenCalledOnce();
      expect(analysisProvider.analyze).not.toHaveBeenCalled();
      expect(analysisProvider.analyzeStage).not.toHaveBeenCalled();
    }
  );

  it("rejects oversized default-wired input before loading provider configuration", async () => {
    vi.stubEnv("PAPERLADDER_LLM_PROVIDER", "deepseek");
    vi.stubEnv("DEEPSEEK_API_KEY", "");

    try {
      await expect(
        analyzePaper({
          mode: "full",
          source: { kind: "raw_text", text: "x".repeat(800_001) }
        })
      ).rejects.toMatchObject({ code: "PAPER_TOO_LARGE", retryable: false });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("maps ingestion failures to a safe structure error", async () => {
    const ingestionService = {
      ingest: vi.fn(async () => {
        throw new Error("private paper marker");
      })
    };
    const analysisProvider = { analyze: vi.fn(), analyzeStage: vi.fn() };

    const error = await analyzePaper(
      { mode: "full", source: { kind: "raw_text", text: syntheticPaperText } },
      analysisDependencies(ingestionService, analysisProvider)
    ).catch((caught: unknown) => caught);

    expect(error).toMatchObject({
      code: "STRUCTURE_FAILURE",
      retryable: false,
      message: "The paper could not be structured for analysis."
    });
    if (!(error instanceof PaperAnalysisError)) throw new Error("Expected PaperAnalysisError");
    expect(error.message).not.toContain("private paper marker");
    expect(analysisProvider.analyze).not.toHaveBeenCalled();
  });

  it.each([
    ["AUTHENTICATION", "PROVIDER_AUTHENTICATION", false],
    ["RATE_LIMIT", "PROVIDER_RATE_LIMIT", true],
    ["TIMEOUT", "PROVIDER_TIMEOUT", true],
    ["UPSTREAM", "PROVIDER_UPSTREAM", true],
    ["EMPTY_CONTENT", "EMPTY_MODEL_RESPONSE", true],
    ["MALFORMED_JSON", "MALFORMED_JSON", false],
    ["SCHEMA_VALIDATION", "SCHEMA_VALIDATION", false]
  ] as const)("maps %s provider errors to %s", async (llmCode, analysisCode, retryable) => {
    const { analysis } = await makeAnalysisFixture();
    const ingestionService = { ingest: vi.fn(async () => analysis.document) };
    const analysisProvider = {
      analyze: vi.fn(async () => {
        throw new LLMProviderError(llmCode, "private raw provider reason", retryable);
      }),
      analyzeStage: vi.fn()
    };

    const error = await analyzePaper(
      { mode: "full", source: { kind: "raw_text", text: syntheticPaperText } },
      analysisDependencies(ingestionService, analysisProvider)
    ).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(PaperAnalysisError);
    expect(error).toMatchObject({ code: analysisCode, retryable });
    if (!(error instanceof PaperAnalysisError)) throw new Error("Expected PaperAnalysisError");
    expect(error.message).not.toContain("private raw provider reason");
  });

  it("preserves safe typed analysis errors from the provider", async () => {
    const { analysis } = await makeAnalysisFixture();
    const expected = new PaperAnalysisError(
      "GROUNDING_VALIDATION",
      "The concepts response failed grounding validation after one repair.",
      { stage: "concepts", retryable: false }
    );
    const ingestionService = { ingest: vi.fn(async () => analysis.document) };
    const analysisProvider = {
      analyze: vi.fn(async () => {
        throw expected;
      }),
      analyzeStage: vi.fn()
    };

    await expect(
      analyzePaper(
        { mode: "full", source: { kind: "raw_text", text: syntheticPaperText } },
        analysisDependencies(ingestionService, analysisProvider)
      )
    ).rejects.toBe(expected);
  });

  it("rejects full results and stage patches for a different deterministic paper", async () => {
    const { analysis, input } = await makeAnalysisFixture();
    const patch = await new MockPaperAnalysisProvider().analyzeStage(input, "concepts");
    const ingestionService = { ingest: vi.fn(async () => analysis.document) };
    const mismatchedProvider: PaperAnalysisProvider = {
      analyze: vi.fn(async () => ({ ...analysis, paperId: "paper_foreign" })),
      analyzeStage: vi.fn(async () => ({ ...patch, paperId: "paper_foreign" }))
    };

    await expect(
      analyzePaper(
        { mode: "full", source: { kind: "raw_text", text: syntheticPaperText } },
        analysisDependencies(ingestionService, mismatchedProvider)
      )
    ).rejects.toMatchObject({ code: "PROVIDER_UPSTREAM" });
    await expect(
      retryPaperAnalysisStage(
        {
          mode: "stage",
          source: { kind: "raw_text", text: syntheticPaperText },
          stage: "concepts"
        },
        analysisDependencies(ingestionService, mismatchedProvider)
      )
    ).rejects.toMatchObject({ code: "PROVIDER_UPSTREAM" });
  });

  it("rejects a stage patch whose nested status names a different stage", async () => {
    const { analysis, input } = await makeAnalysisFixture();
    const patch = await new MockPaperAnalysisProvider().analyzeStage(input, "arguments");
    const ingestionService = { ingest: vi.fn(async () => analysis.document) };
    const analysisProvider: PaperAnalysisProvider = {
      analyze: vi.fn(),
      analyzeStage: vi.fn(async () => ({
        ...patch,
        status: { ...patch.status, stage: "concepts" }
      })) as never
    };

    const error = await retryPaperAnalysisStage(
      {
        mode: "stage",
        source: { kind: "raw_text", text: syntheticPaperText },
        stage: "arguments"
      },
      analysisDependencies(ingestionService, analysisProvider)
    ).catch((caught: unknown) => caught);

    expect(error).toMatchObject({
      code: "PROVIDER_UPSTREAM",
      message: "The analysis provider returned a patch for a different paper or stage.",
      retryable: false
    });
  });
});
