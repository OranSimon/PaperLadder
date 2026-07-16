import { paperAnalysisSchema } from "./schemas";
import type { PaperAnalysisProvider } from "./service";
import type {
  AnalysisProvenance,
  AnalysisStagePatch,
  AnalysisStagePatchMetadata,
  AnalysisStageStatus,
  ArgumentNode,
  ArgumentRelation,
  GroundedAnalysisText,
  PaperAnalysis,
  PaperAnalysisInput,
  PaperAnnotation,
  PaperConcept,
  PaperOverview,
  RetryableAnalysisStage,
  SourceAnchor
} from "./types";
import type { PaperBlock, PaperStructure } from "@/modules/paper-structure/types";

const MOCK_PROVIDER = "mock";
const MOCK_MODEL = "deterministic-fixture-v1";
const MOCK_PIPELINE_VERSION = "paper-analysis-v1";
const MOCK_PROMPT_VERSION = "mock-v1";

function stablePart(value: string): string {
  let hash = 2166136261;
  for (const character of value) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function firstSentence(text: string): string {
  return text.match(/^.*?[.!?](?:\s|$)/)?.[0]?.trim() || text.trim();
}

function substantiveBlocks(paper: PaperStructure): PaperBlock[] {
  const substantive = paper.blocks.filter(
    (block) => block.kind !== "heading" && block.kind !== "title" && block.kind !== "author"
  );
  return substantive.length > 0 ? substantive : paper.blocks;
}

function sourceForText(paper: PaperStructure, block: PaperBlock, text: string): SourceAnchor {
  const startOffset = block.text.indexOf(text);
  if (startOffset < 0) {
    return { paperId: paper.id, sectionId: block.sectionId, blockId: block.id };
  }
  return {
    paperId: paper.id,
    sectionId: block.sectionId,
    blockId: block.id,
    startOffset,
    endOffset: startOffset + text.length,
    selectedText: text
  };
}

function provenance(
  source: SourceAnchor,
  basis: AnalysisProvenance["basis"],
  confidence = 0.9
): AnalysisProvenance {
  return { sourceAnchors: [source], basis, confidence };
}

function groundedText(
  paperId: string,
  key: string,
  text: string,
  source: SourceAnchor,
  basis: AnalysisProvenance["basis"]
): GroundedAnalysisText {
  return {
    id: `analysis_text_${stablePart(`${paperId}:${key}`)}`,
    text,
    provenance: provenance(source, basis)
  };
}

function buildLimitations(input: PaperAnalysisInput): GroundedAnalysisText[] {
  const limitationSections = input.paper.sections.filter((section) =>
    /\blimitations?\b/i.test(section.normalizedTitle ?? section.title)
  );
  const blocksById = new Map(input.paper.blocks.map((block) => [block.id, block]));

  return limitationSections.flatMap((section) =>
    section.blockIds.flatMap((blockId, blockIndex) => {
      const block = blocksById.get(blockId);
      if (
        block === undefined ||
        block.kind === "heading" ||
        block.kind === "title" ||
        block.kind === "author"
      ) {
        return [];
      }
      const limitation = firstSentence(block.text);
      if (limitation.length === 0) return [];
      return [
        groundedText(
          input.paper.id,
          `limitation:${section.id}:${blockIndex}`,
          limitation,
          sourceForText(input.paper, block, limitation),
          "explicit_statement"
        )
      ];
    })
  );
}

function buildOverview(input: PaperAnalysisInput): PaperOverview {
  const blocks = substantiveBlocks(input.paper);
  const firstBlock = blocks[0];
  const summary = firstSentence(firstBlock.text);
  const source = sourceForText(input.paper, firstBlock, summary);

  return {
    objective: groundedText(
      input.paper.id,
      "objective",
      `Explain the objective introduced in ${input.paper.sections[0]?.title ?? "the paper"}.`,
      source,
      "model_inference"
    ),
    researchQuestion: groundedText(
      input.paper.id,
      "research-question",
      `What problem does the paper address in ${input.paper.sections[0]?.title ?? "its opening section"}?`,
      source,
      "model_inference"
    ),
    coreContributions: [
      groundedText(
        input.paper.id,
        "contribution",
        `The paper's primary contribution is introduced by: ${summary}`,
        source,
        "model_inference"
      )
    ],
    methodSummary: [
      groundedText(
        input.paper.id,
        "method",
        `The method is summarized from the paper's opening: ${summary}`,
        source,
        "model_inference"
      )
    ],
    mainFindings: [
      groundedText(
        input.paper.id,
        "finding",
        `The paper reports the following central observation: ${summary}`,
        source,
        "model_inference"
      )
    ],
    limitations: buildLimitations(input)
  };
}

const conceptCandidates: Array<{
  name: string;
  category: PaperConcept["category"];
  description: string;
}> = [
  {
    name: "Grounded retrieval",
    category: "method",
    description: "A retrieval method that connects analysis items to exact source anchors."
  },
  {
    name: "Anchor coverage",
    category: "metric",
    description: "A measure of how completely analysis items retain source anchors."
  },
  {
    name: "Citation precision",
    category: "metric",
    description: "A measure of whether cited anchors support their associated statements."
  },
  {
    name: "Attention",
    category: "core_concept",
    description: "A paper-specific mechanism discussed in the supplied source."
  },
  {
    name: "Embedding",
    category: "method",
    description: "A paper-specific representation discussed in the supplied source."
  }
];

function buildConcepts(input: PaperAnalysisInput): PaperConcept[] {
  return conceptCandidates.flatMap((candidate, candidateIndex) => {
    const block = [...input.paper.blocks]
      .reverse()
      .find((entry) => entry.text.toLowerCase().includes(candidate.name.toLowerCase()));
    if (block === undefined) return [];
    const matchIndex = block.text.toLowerCase().indexOf(candidate.name.toLowerCase());
    const selectedText = block.text.slice(matchIndex, matchIndex + candidate.name.length);
    const source: SourceAnchor = {
      paperId: input.paper.id,
      sectionId: block.sectionId,
      blockId: block.id,
      startOffset: matchIndex,
      endOffset: matchIndex + selectedText.length,
      selectedText
    };
    return [
      {
        id: `concept_${stablePart(`${input.paper.id}:${candidate.name}`)}`,
        canonicalName: candidate.name,
        aliases: [],
        category: candidate.category,
        paperSpecificDescription: candidate.description,
        importance: candidateIndex === 0 || candidate.name === "Attention" ? "high" : "medium",
        provenance: provenance(source, "model_inference", 0.75)
      }
    ];
  });
}

function buildArguments(input: PaperAnalysisInput): {
  argumentNodes: ArgumentNode[];
  argumentRelations: ArgumentRelation[];
} {
  const blocks = substantiveBlocks(input.paper);
  const claimBlock = blocks[0];
  const evidenceBlock = blocks[1] ?? blocks[0];
  const claimText = firstSentence(claimBlock.text);
  const evidenceText = firstSentence(evidenceBlock.text);
  const claimId = `argument_${stablePart(`${input.paper.id}:claim`)}`;
  const evidenceId = `argument_${stablePart(`${input.paper.id}:evidence`)}`;

  return {
    argumentNodes: [
      {
        id: claimId,
        kind: "claim",
        statement: claimText,
        provenance: provenance(
          sourceForText(input.paper, claimBlock, claimText),
          "explicit_statement"
        )
      },
      {
        id: evidenceId,
        kind: "evidence",
        statement: evidenceText,
        provenance: provenance(
          sourceForText(input.paper, evidenceBlock, evidenceText),
          "explicit_statement"
        )
      }
    ],
    argumentRelations: [
      {
        id: `argument_relation_${stablePart(`${input.paper.id}:supports`)}`,
        sourceNodeId: evidenceId,
        targetNodeId: claimId,
        type: "SUPPORTS",
        explanation: "The cited evidence supports the central claim.",
        confidence: 0.9
      }
    ]
  };
}

function buildAnnotations(
  concepts: PaperConcept[],
  argumentNodes: ArgumentNode[]
): PaperAnnotation[] {
  return [
    ...concepts.map((concept) => ({
      id: `annotation_${stablePart(`${concept.id}:concept`)}`,
      type: "concept" as const,
      label: concept.canonicalName,
      source: concept.provenance.sourceAnchors[0],
      target: { kind: "concept" as const, itemId: concept.id }
    })),
    ...argumentNodes.map((node) => ({
      id: `annotation_${stablePart(`${node.id}:${node.kind}`)}`,
      type: node.kind === "evidence" ? ("evidence" as const) : ("claim" as const),
      label: node.kind === "evidence" ? "Supporting evidence" : "Central claim",
      source: node.provenance.sourceAnchors[0],
      target: { kind: "argument" as const, itemId: node.id }
    }))
  ];
}

function completedStatus(stage: AnalysisStageStatus["stage"]): AnalysisStageStatus {
  return { stage, status: "completed", retryable: stage !== "structure" };
}

function patchMetadata(input: PaperAnalysisInput): AnalysisStagePatchMetadata {
  return {
    provider: MOCK_PROVIDER,
    model: MOCK_MODEL,
    generatedAt: input.paper.createdAt,
    durationMs: 0,
    promptVersion: MOCK_PROMPT_VERSION
  };
}

function buildAnalysis(input: PaperAnalysisInput): PaperAnalysis {
  const overview = buildOverview(input);
  const concepts = buildConcepts(input);
  const { argumentNodes, argumentRelations } = buildArguments(input);

  return paperAnalysisSchema.parse({
    id: `analysis_${stablePart(input.paper.id)}`,
    paperId: input.paper.id,
    document: input.paper,
    overview,
    concepts,
    argumentNodes,
    argumentRelations,
    annotations: buildAnnotations(concepts, argumentNodes),
    metadata: {
      provider: MOCK_PROVIDER,
      model: MOCK_MODEL,
      generatedAt: input.paper.createdAt,
      pipelineVersion: MOCK_PIPELINE_VERSION,
      promptVersions: {
        overview: MOCK_PROMPT_VERSION,
        concepts: MOCK_PROMPT_VERSION,
        arguments: MOCK_PROMPT_VERSION
      },
      durationMs: 0,
      stageDurationsMs: { overview: 0, concepts: 0, arguments: 0 }
    },
    stageStatuses: [
      completedStatus("structure"),
      completedStatus("overview"),
      completedStatus("concepts"),
      completedStatus("arguments")
    ],
    validationWarnings: []
  });
}

export class MockPaperAnalysisProvider implements PaperAnalysisProvider {
  async analyze(input: PaperAnalysisInput): Promise<PaperAnalysis> {
    return buildAnalysis(input);
  }

  async analyzeStage(
    input: PaperAnalysisInput,
    stage: RetryableAnalysisStage
  ): Promise<AnalysisStagePatch> {
    const analysis = buildAnalysis(input);
    const common = {
      paperId: input.paper.id,
      status: completedStatus(stage),
      warnings: [],
      metadata: patchMetadata(input)
    };

    if (stage === "overview") {
      return { ...common, stage, overview: analysis.overview!, annotations: [] };
    }
    if (stage === "concepts") {
      return {
        ...common,
        stage,
        concepts: analysis.concepts,
        annotations: analysis.annotations.filter((annotation) => annotation.type === "concept")
      };
    }
    return {
      ...common,
      stage,
      argumentNodes: analysis.argumentNodes,
      argumentRelations: analysis.argumentRelations,
      annotations: analysis.annotations.filter((annotation) => annotation.type !== "concept")
    };
  }
}
