import { assertWithinInputBudget } from "@/modules/llm/inputBudget";
import type { LLMMessage } from "@/modules/llm/types";
import type { PaperBlockKind, PaperStructure } from "@/modules/paper-structure/types";

export interface GroundedPaperInput {
  paperId: string;
  title: string;
  sections: Array<{
    sectionId: string;
    title: string;
    blocks: Array<{ blockId: string; kind: PaperBlockKind; text: string }>;
  }>;
}

export function createGroundedPaperInput(paper: PaperStructure): GroundedPaperInput {
  const blockById = new Map(paper.blocks.map((block) => [block.id, block]));
  const includedBlockIds = new Set<string>();
  const input: GroundedPaperInput = {
    paperId: paper.id,
    title: paper.title,
    sections: [...paper.sections]
      .sort((left, right) => left.order - right.order)
      .map((section) => ({
        sectionId: section.id,
        title: section.title,
        blocks: section.blockIds.flatMap((blockId) => {
          if (includedBlockIds.has(blockId)) return [];
          const block = blockById.get(blockId);
          if (block === undefined) return [];
          includedBlockIds.add(blockId);
          return [{ blockId: block.id, kind: block.kind, text: block.text }];
        })
      }))
  };

  assertWithinInputBudget(JSON.stringify(input));
  return input;
}

const exampleItem = (text: string, sectionId: string, blockId: string) => ({
  text,
  provenance: {
    sources: [{ sectionId, blockId }],
    basis: "explicit_statement" as const,
    confidence: 0.9
  }
});

const overviewExample = {
  objective: exampleItem(
    "The paper evaluates whether grounded retrieval improves traceability.",
    "section_abstract",
    "block_abstract_1"
  ),
  researchQuestion: exampleItem(
    "Does explicit source grounding make retrieval analysis more traceable?",
    "section_introduction",
    "block_introduction_1"
  ),
  coreContributions: [
    exampleItem(
      "The paper introduces a source-anchor validation step.",
      "section_introduction",
      "block_introduction_2"
    )
  ],
  methodSummary: [
    exampleItem(
      "Candidate statements are checked against supplied source blocks.",
      "section_methods",
      "block_methods_1"
    )
  ],
  mainFindings: [
    exampleItem(
      "Anchor validation improves citation precision.",
      "section_results",
      "block_results_1"
    )
  ],
  limitations: [
    exampleItem(
      "The evaluation covers synthetic papers only.",
      "section_limitations",
      "block_limitations_1"
    )
  ]
};

export function buildOverviewPrompt(input: GroundedPaperInput): LLMMessage[] {
  return [
    {
      role: "system",
      content: [
        "Extract a concise, source-grounded paper overview.",
        "Use only the supplied paper blocks.",
        "Never invent sectionId or blockId values.",
        "Distinguish explicit_statement from model_inference.",
        "If a named Methods or Methodology section contains source content, methodSummary must contain at least one grounded item.",
        "If a named Results, Findings, Experiments, or Evaluation section contains source content, mainFindings must contain at least one grounded item.",
        "If a named Limitations section contains source content, limitations must contain at least one grounded item.",
        "Omit a collection only when no supported corresponding source content exists.",
        "Omit unsupported content.",
        "Preserve the paper's technical language.",
        "Do not return chain-of-thought or reasoning fields.",
        "Return JSON only."
      ].join(" ")
    },
    {
      role: "user",
      content: [
        "Paper blocks:",
        JSON.stringify(input),
        "Return exactly this JSON shape, replacing example content and IDs only with supported values from the supplied blocks:",
        JSON.stringify(overviewExample)
      ].join("\n")
    }
  ];
}
