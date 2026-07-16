import { beforeAll, describe, expect, it } from "vitest";
import { RawTextIngestionService } from "@/modules/paper-ingestion/rawTextIngestionService";
import { validateSourceAnchor } from "@/modules/paper-structure/anchors";
import type { PaperBlock, PaperStructure } from "@/modules/paper-structure/types";
import { syntheticPaperText } from "../__fixtures__/syntheticPaper";
import { createAnalysisAnnotations } from "../annotations";
import {
  hasGroundingErrors,
  validateArgumentGrounding,
  validateConceptGrounding,
  validateOverviewGrounding
} from "../grounding/validator";
import { normalizeArguments, normalizeConcepts, normalizeOverview } from "../normalization";
import type {
  RawArgumentOutput,
  RawConceptOutput,
  RawOverviewOutput,
  RawSourceReference
} from "../schemas";

let paper: PaperStructure;

beforeAll(async () => {
  paper = await new RawTextIngestionService().ingest({
    kind: "raw_text",
    text: syntheticPaperText
  });
});

describe("normalization and annotations", () => {
  it("derives identical stable IDs when the same raw stages are normalized twice", () => {
    const overview = overviewFixture();
    const concepts = conceptFixture();
    const argumentsOutput = argumentFixture();

    expect(normalizeOverview(paper, overview)).toEqual(normalizeOverview(paper, overview));
    expect(normalizeConcepts(paper, concepts)).toEqual(normalizeConcepts(paper, concepts));
    expect(normalizeArguments(paper, argumentsOutput)).toEqual(
      normalizeArguments(paper, argumentsOutput)
    );

    expect(normalizeOverview(paper, overview).objective.id).toMatch(/^analysis_text_/);
    expect(normalizeConcepts(paper, concepts)[0].id).toMatch(/^concept_/);
    expect(normalizeArguments(paper, argumentsOutput).argumentNodes[0].id).toMatch(/^argument_/);
  });

  it("maps argument relation endpoints from local IDs to normalized node IDs", () => {
    const normalized = normalizeArguments(paper, argumentFixture());
    const claim = normalized.argumentNodes.find((node) => node.kind === "claim");
    const evidence = normalized.argumentNodes.find((node) => node.kind === "evidence");

    expect(normalized.argumentRelations).toEqual([
      expect.objectContaining({
        sourceNodeId: evidence?.id,
        targetNodeId: claim?.id,
        type: "SUPPORTS"
      })
    ]);
    expect(normalized.argumentRelations[0].sourceNodeId).not.toBe("evidence_1");
    expect(normalized.argumentRelations[0].targetNodeId).not.toBe("claim_1");
  });

  it("creates stable concept, claim, and evidence annotations with valid primary anchors", () => {
    const concepts = normalizeConcepts(paper, conceptFixture());
    const { argumentNodes } = normalizeArguments(paper, argumentFixture());

    const first = createAnalysisAnnotations(concepts, argumentNodes);
    const second = createAnalysisAnnotations(concepts, argumentNodes);

    expect(second).toEqual(first);
    expect(first.map((annotation) => annotation.type)).toEqual(["concept", "claim", "evidence"]);
    expect(first.map((annotation) => annotation.target)).toEqual([
      { kind: "concept", itemId: concepts[0].id },
      { kind: "argument", itemId: argumentNodes[0].id },
      { kind: "argument", itemId: argumentNodes[1].id }
    ]);
    for (const annotation of first) {
      expect(validateSourceAnchor(paper, annotation.source)).toEqual([]);
    }
  });

  it("omits non-annotatable argument kinds and never invents offsets for block sources", () => {
    const rawConcepts = conceptFixture();
    rawConcepts.concepts[0].provenance.sources = [blockSource("Grounded retrieval")];
    const concepts = normalizeConcepts(paper, rawConcepts);
    const { argumentNodes } = normalizeArguments(paper, argumentFixture());
    const premise = {
      ...argumentNodes[0],
      id: "argument_non_annotatable",
      kind: "premise" as const
    };

    const annotations = createAnalysisAnnotations(concepts, [...argumentNodes, premise]);
    const conceptAnnotation = annotations.find((annotation) => annotation.type === "concept");

    expect(annotations).toHaveLength(3);
    expect(
      annotations.find((annotation) => annotation.target.itemId === premise.id)
    ).toBeUndefined();
    expect(conceptAnnotation?.source).not.toHaveProperty("startOffset");
    expect(conceptAnnotation?.source).not.toHaveProperty("endOffset");
    expect(conceptAnnotation?.source).not.toHaveProperty("selectedText");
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

function provenance(sources: RawSourceReference[] = [blockSource("Grounded retrieval")]) {
  return {
    sources,
    basis: "explicit_statement" as const,
    confidence: 0.9
  };
}

function groundedText(text: string, sources?: RawSourceReference[]) {
  return { text, provenance: provenance(sources) };
}

function overviewFixture(): RawOverviewOutput {
  return {
    objective: groundedText("Connect every analysis item to exact source anchors."),
    researchQuestion: groundedText(
      "Can explicit grounding make automated paper analysis easier to verify?",
      [blockSource("explicit grounding")]
    ),
    coreContributions: [groundedText("The method validates supplied references.")],
    methodSummary: [groundedText("Candidate statements are checked before acceptance.")],
    mainFindings: [groundedText("Anchor validation increased citation precision.")],
    limitations: [
      groundedText("The evaluation uses synthetic papers only.", [blockSource("synthetic papers")])
    ]
  };
}

function conceptFixture(): RawConceptOutput {
  return {
    concepts: [
      {
        localId: "grounded_retrieval",
        canonicalName: "Grounded retrieval",
        aliases: [],
        category: "core_concept",
        paperSpecificDescription: "A method that grounds analysis in source anchors.",
        importance: "high",
        provenance: provenance([preciseSource("Grounded retrieval")])
      }
    ]
  };
}

function argumentFixture(): RawArgumentOutput {
  return {
    nodes: [
      {
        localId: "claim_1",
        kind: "claim",
        statement: "Exact anchors improve analysis traceability.",
        provenance: provenance([preciseSource("Exact anchors improve analysis traceability")])
      },
      {
        localId: "evidence_1",
        kind: "evidence",
        statement: "Citation precision increased from 0.61 to 0.89.",
        provenance: provenance([preciseSource("Citation precision from 0.61 to 0.89")])
      }
    ],
    relations: [
      {
        localId: "supports_1",
        sourceLocalId: "evidence_1",
        targetLocalId: "claim_1",
        type: "SUPPORTS",
        confidence: 0.9
      }
    ]
  };
}

describe("grounding validation", () => {
  it("reports an unknown concept source block as a severe issue at a stable path", () => {
    const raw = conceptFixture();
    raw.concepts[0].provenance.sources[0].blockId = "missing_block";

    expect(validateConceptGrounding(paper, raw).issues).toContainEqual(
      expect.objectContaining({
        code: "UNKNOWN_BLOCK",
        path: "concepts.0.provenance.sources.0.blockId",
        severity: "error"
      })
    );
  });

  it("reports a relation endpoint that does not name a returned argument node", () => {
    const raw = argumentFixture();
    raw.relations[0].sourceLocalId = "missing_node";

    expect(validateArgumentGrounding(paper, raw).issues).toContainEqual(
      expect.objectContaining({
        code: "UNKNOWN_ARGUMENT_NODE",
        path: "relations.0.sourceLocalId",
        severity: "error"
      })
    );
  });

  it("reports duplicate argument node IDs", () => {
    const raw = argumentFixture();
    raw.nodes[1].localId = raw.nodes[0].localId;

    expect(validateArgumentGrounding(paper, raw).issues).toContainEqual(
      expect.objectContaining({
        code: "DUPLICATE_ID",
        path: "nodes.1.localId",
        severity: "error"
      })
    );
  });

  it("reports selected text that does not match its overview span", () => {
    const raw = overviewFixture();
    raw.objective.provenance.sources = [preciseSource("Grounded retrieval")];
    raw.objective.provenance.sources[0].selectedText = "different text";

    expect(validateOverviewGrounding(paper, raw).issues).toContainEqual(
      expect.objectContaining({
        code: "TEXT_MISMATCH",
        path: "objective.provenance.sources.0.selectedText",
        severity: "error"
      })
    );
  });

  it("removes one invalid precise source as a warning when a valid block source remains", () => {
    const raw = overviewFixture();
    const validBlockSource = blockSource("Grounded retrieval");
    const invalidPreciseSource = {
      ...preciseSource("Grounded retrieval"),
      selectedText: "different text"
    };
    raw.objective.provenance.sources = [validBlockSource, invalidPreciseSource];

    const result = validateOverviewGrounding(paper, raw);

    expect(result.issues).toContainEqual(
      expect.objectContaining({
        code: "TEXT_MISMATCH",
        path: "objective.provenance.sources.1.selectedText",
        severity: "warning"
      })
    );
    expect(result.value.objective.provenance.sources).toEqual([validBlockSource]);
    expect(raw.objective.provenance.sources).toHaveLength(2);
    expect(hasGroundingErrors(result.issues)).toBe(false);
  });

  it("keeps an invalid precise source severe when it is the item's only source", () => {
    const raw = overviewFixture();
    raw.objective.provenance.sources = [
      { ...preciseSource("Grounded retrieval"), selectedText: "different text" }
    ];

    const result = validateOverviewGrounding(paper, raw);

    expect(result.issues).toContainEqual(
      expect.objectContaining({ code: "TEXT_MISMATCH", severity: "error" })
    );
    expect(hasGroundingErrors(result.issues)).toBe(true);
  });

  it("keeps an invalid precise source severe when only another precise source remains", () => {
    const raw = overviewFixture();
    raw.objective.provenance.sources = [
      preciseSource("Grounded retrieval"),
      { ...preciseSource("Grounded retrieval"), selectedText: "different text" }
    ];

    expect(validateOverviewGrounding(paper, raw).issues).toContainEqual(
      expect.objectContaining({ code: "TEXT_MISMATCH", severity: "error" })
    );
  });

  it("requires non-empty objective and research-question text", () => {
    const raw = overviewFixture();
    raw.objective.text = "   ";
    raw.researchQuestion.text = "";

    const issues = validateOverviewGrounding(paper, raw).issues;

    expect(issues).toContainEqual(
      expect.objectContaining({
        code: "EMPTY_REQUIRED_FIELD",
        path: "objective.text",
        severity: "error"
      })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({
        code: "EMPTY_REQUIRED_FIELD",
        path: "researchQuestion.text",
        severity: "error"
      })
    );
  });

  it("requires a valid source for every overview item", () => {
    const raw = overviewFixture();
    raw.mainFindings[0].provenance.sources = [];

    expect(validateOverviewGrounding(paper, raw).issues).toContainEqual(
      expect.objectContaining({
        code: "MISSING_SOURCE",
        path: "mainFindings.0.provenance.sources",
        severity: "error"
      })
    );
  });

  it("requires unique concept IDs and a valid source for every concept", () => {
    const raw = conceptFixture();
    raw.concepts.push({
      ...structuredClone(raw.concepts[0]),
      provenance: provenance([])
    });

    const issues = validateConceptGrounding(paper, raw).issues;

    expect(issues).toContainEqual(
      expect.objectContaining({
        code: "DUPLICATE_ID",
        path: "concepts.1.localId",
        severity: "error"
      })
    );
    expect(issues).toContainEqual(
      expect.objectContaining({
        code: "MISSING_SOURCE",
        path: "concepts.1.provenance.sources",
        severity: "error"
      })
    );
  });

  it("requires a valid source for every argument node", () => {
    const raw = argumentFixture();
    raw.nodes[1].provenance.sources = [];

    expect(validateArgumentGrounding(paper, raw).issues).toContainEqual(
      expect.objectContaining({
        code: "MISSING_SOURCE",
        path: "nodes.1.provenance.sources",
        severity: "error"
      })
    );
  });
});
