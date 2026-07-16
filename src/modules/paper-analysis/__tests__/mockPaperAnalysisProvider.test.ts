import { describe, expect, it } from "vitest";
import type { PaperStructure } from "@/modules/paper-structure/types";
import { MockPaperAnalysisProvider } from "../mockPaperAnalysisProvider";
import {
  analysisProvenanceSchema,
  analysisStageStatusSchema,
  argumentRelationSchema,
  paperAnalysisSchema,
  rawArgumentOutputSchema,
  rawConceptOutputSchema,
  rawOverviewOutputSchema
} from "../schemas";

const paper: PaperStructure = {
  id: "paper_1",
  title: "Untitled Research Paper",
  abstract: "Attention removes recurrence.",
  sections: [
    {
      id: "section_1",
      paperId: "paper_1",
      title: "Abstract",
      normalizedTitle: "abstract",
      order: 0,
      level: 1,
      blockIds: ["block_1", "block_2"]
    }
  ],
  blocks: [
    {
      id: "block_1",
      paperId: "paper_1",
      sectionId: "section_1",
      order: 0,
      kind: "abstract",
      text: "Attention removes recurrence."
    },
    {
      id: "block_2",
      paperId: "paper_1",
      sectionId: "section_1",
      order: 1,
      kind: "abstract",
      text: "This improves parallelization."
    }
  ],
  parseWarnings: [],
  createdAt: "2026-01-01T00:00:00.000Z"
};

const source = {
  paperId: "paper_1",
  sectionId: "section_1",
  blockId: "block_1",
  startOffset: 0,
  endOffset: 9,
  selectedText: "Attention"
};

describe("paper analysis schemas", () => {
  const rawProvenance = {
    sources: [{ sectionId: "section_1", blockId: "block_1" }],
    basis: "explicit_statement" as const,
    confidence: 0.9
  };
  const rawGroundedText = {
    text: "Attention removes recurrence.",
    provenance: rawProvenance
  };
  const rawConcept = {
    localId: "concept_1",
    canonicalName: "Attention",
    aliases: [],
    category: "core_concept" as const,
    paperSpecificDescription: "Direct token interaction.",
    importance: "high" as const,
    provenance: rawProvenance
  };
  const rawNode = {
    localId: "claim_1",
    kind: "claim" as const,
    statement: "Attention removes recurrence.",
    provenance: rawProvenance
  };
  const rawRelation = {
    localId: "relation_1",
    sourceLocalId: "claim_1",
    targetLocalId: "claim_1",
    type: "QUALIFIES" as const,
    confidence: 0.5
  };

  it("rejects provenance confidence outside the accepted range", () => {
    expect(
      analysisProvenanceSchema.safeParse({
        sourceAnchors: [source],
        basis: "explicit_statement",
        confidence: 1.2
      }).success
    ).toBe(false);
  });

  it("rejects argument relation values outside the closed enum", () => {
    expect(
      argumentRelationSchema.safeParse({
        id: "relation_1",
        sourceNodeId: "node_a",
        targetNodeId: "node_b",
        type: "supports",
        confidence: 0.8
      }).success
    ).toBe(false);
  });

  it("accepts failed retryable stage statuses", () => {
    expect(
      analysisStageStatusSchema.parse({
        stage: "arguments",
        status: "failed",
        message: "Invalid grounded output",
        retryable: true
      }).status
    ).toBe("failed");
  });

  it.each([
    [
      "provenance",
      rawOverviewOutputSchema,
      {
        objective: {
          ...rawGroundedText,
          provenance: { ...rawProvenance, unexpected: true }
        },
        researchQuestion: rawGroundedText,
        coreContributions: [],
        methodSummary: [],
        mainFindings: [],
        limitations: []
      }
    ],
    [
      "grounded text",
      rawOverviewOutputSchema,
      {
        objective: { ...rawGroundedText, unexpected: true },
        researchQuestion: rawGroundedText,
        coreContributions: [],
        methodSummary: [],
        mainFindings: [],
        limitations: []
      }
    ],
    ["concept", rawConceptOutputSchema, { concepts: [{ ...rawConcept, unexpected: true }] }],
    [
      "argument node",
      rawArgumentOutputSchema,
      { nodes: [{ ...rawNode, unexpected: true }], relations: [rawRelation] }
    ],
    [
      "argument relation",
      rawArgumentOutputSchema,
      { nodes: [rawNode], relations: [{ ...rawRelation, unexpected: true }] }
    ]
  ])("rejects unknown properties at the %s nesting level", (_level, schema, value) => {
    expect(schema.safeParse(value).success).toBe(false);
  });

  it("accepts request-local IDs in raw concept and argument outputs", () => {
    expect(
      rawConceptOutputSchema.safeParse({
        concepts: [rawConcept]
      }).success
    ).toBe(true);
    expect(
      rawArgumentOutputSchema.safeParse({
        nodes: [rawNode],
        relations: [rawRelation]
      }).success
    ).toBe(true);
  });
});

describe("MockPaperAnalysisProvider", () => {
  it("returns the canonical document and deterministic final analysis", async () => {
    const provider = new MockPaperAnalysisProvider();
    const input = { paper, originalText: "Attention removes recurrence." };

    const first = await provider.analyze(input);
    const second = await provider.analyze(input);

    expect(first).toEqual(second);
    expect(first.document).toEqual(paper);
    expect(paperAnalysisSchema.safeParse(first).success).toBe(true);
    expect(first.stageStatuses).toEqual([
      { stage: "structure", status: "completed", retryable: false },
      { stage: "overview", status: "completed", retryable: true },
      { stage: "concepts", status: "completed", retryable: true },
      { stage: "arguments", status: "completed", retryable: true }
    ]);
  });

  it("returns source-linked overview, flat arguments, concepts, and annotations", async () => {
    const analysis = await new MockPaperAnalysisProvider().analyze({
      paper,
      originalText: "Attention removes recurrence."
    });

    expect(analysis.overview?.researchQuestion.provenance.sourceAnchors[0].blockId).toBe("block_1");
    expect(analysis.argumentNodes.map((node) => node.kind)).toEqual(["claim", "evidence"]);
    expect(
      analysis.argumentNodes.every(
        (node) =>
          node.provenance.basis === "explicit_statement" &&
          node.provenance.sourceAnchors[0].selectedText === node.statement
      )
    ).toBe(true);
    expect(analysis.argumentRelations).toEqual([
      expect.objectContaining({
        sourceNodeId: analysis.argumentNodes[1].id,
        targetNodeId: analysis.argumentNodes[0].id,
        type: "SUPPORTS"
      })
    ]);
    expect(analysis.concepts).toContainEqual(
      expect.objectContaining({ canonicalName: "Attention", category: "core_concept" })
    );
    expect(analysis.annotations.map((item) => item.type)).toEqual(
      expect.arrayContaining(["concept", "claim", "evidence"])
    );
  });

  it("labels synthesized overview text as inference and does not fabricate limitations", async () => {
    const analysis = await new MockPaperAnalysisProvider().analyze({
      paper,
      originalText: "Attention removes recurrence."
    });
    const overview = analysis.overview!;
    const synthesizedItems = [
      overview.objective,
      overview.researchQuestion,
      ...overview.coreContributions,
      ...overview.methodSummary,
      ...overview.mainFindings
    ];

    expect(synthesizedItems).not.toHaveLength(0);
    expect(synthesizedItems.every((item) => item.provenance.basis === "model_inference")).toBe(
      true
    );
    expect(overview.limitations).toEqual([]);
    expect(JSON.stringify(overview)).not.toContain("deterministic analysis");
  });

  it("returns an explicitly stated limitation only when the paper supplies one", async () => {
    const limitationText = "The evaluation covers synthetic papers only.";
    const paperWithLimitation: PaperStructure = {
      ...paper,
      sections: [
        paper.sections[0],
        {
          id: "section_limitations",
          paperId: paper.id,
          title: "Limitations",
          normalizedTitle: "limitations",
          order: 1,
          level: 1,
          blockIds: ["block_limitations"]
        }
      ],
      blocks: [
        ...paper.blocks,
        {
          id: "block_limitations",
          paperId: paper.id,
          sectionId: "section_limitations",
          order: 2,
          kind: "paragraph",
          text: limitationText
        }
      ]
    };

    const analysis = await new MockPaperAnalysisProvider().analyze({
      paper: paperWithLimitation,
      originalText: `Attention removes recurrence.\n\nLimitations\n${limitationText}`
    });

    expect(analysis.overview?.limitations).toEqual([
      expect.objectContaining({
        text: limitationText,
        provenance: expect.objectContaining({
          basis: "explicit_statement",
          sourceAnchors: [
            expect.objectContaining({
              sectionId: "section_limitations",
              blockId: "block_limitations",
              selectedText: limitationText
            })
          ]
        })
      })
    ]);
  });

  it("returns stage patches from the same deterministic builders as full analysis", async () => {
    const provider = new MockPaperAnalysisProvider();
    const input = { paper, originalText: "Attention removes recurrence." };
    const analysis = await provider.analyze(input);

    const [overview, concepts, argumentsPatch] = await Promise.all([
      provider.analyzeStage(input, "overview"),
      provider.analyzeStage(input, "concepts"),
      provider.analyzeStage(input, "arguments")
    ]);

    expect(overview).toMatchObject({
      stage: "overview",
      overview: analysis.overview,
      annotations: []
    });
    expect(concepts).toMatchObject({
      stage: "concepts",
      concepts: analysis.concepts,
      annotations: analysis.annotations.filter((annotation) => annotation.type === "concept")
    });
    expect(argumentsPatch).toMatchObject({
      stage: "arguments",
      argumentNodes: analysis.argumentNodes,
      argumentRelations: analysis.argumentRelations,
      annotations: analysis.annotations.filter((annotation) => annotation.type !== "concept")
    });
  });

  it("uses a substantive block as the shared overview source", async () => {
    const mixedPaper: PaperStructure = {
      ...paper,
      sections: [{ ...paper.sections[0], blockIds: ["block_heading", "block_1"] }],
      blocks: [
        {
          ...paper.blocks[0],
          id: "block_heading",
          kind: "heading",
          text: "Introduction"
        },
        paper.blocks[0]
      ]
    };

    const analysis = await new MockPaperAnalysisProvider().analyze({
      paper: mixedPaper,
      originalText: "Introduction\n\nAttention removes recurrence."
    });

    expect(analysis.overview?.coreContributions[0].text).toContain("Attention removes recurrence.");
    expect(analysis.overview?.coreContributions[0].provenance.sourceAnchors[0].blockId).toBe(
      "block_1"
    );
  });
});
