import type { LLMMessage } from "@/modules/llm/types";
import type { GroundedPaperInput } from "./overviewPrompt";

const conceptExample = {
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
        sources: [{ sectionId: "section_abstract", blockId: "block_abstract_1" }],
        basis: "explicit_statement",
        confidence: 0.9
      }
    }
  ]
};

export function buildConceptPrompt(input: GroundedPaperInput): LLMMessage[] {
  return [
    {
      role: "system",
      content: [
        "Extract a concise set of concepts as they are used in this paper.",
        "Use only the supplied paper blocks.",
        "Never invent sectionId or blockId values.",
        "Distinguish explicit_statement from model_inference.",
        "Concepts are not user prerequisites or claims about user familiarity.",
        "Omit unsupported concepts.",
        "Do not use outside knowledge or guess missing definitions.",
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
        "For each supported concept, return a request-local localId, canonicalName, aliases, category, paperSpecificDescription, importance, and provenance with basis, confidence, and exact supplied sectionId and blockId values.",
        "Return exactly this JSON shape, replacing example content and IDs only with supported values from the supplied blocks:",
        JSON.stringify(conceptExample)
      ].join("\n")
    }
  ];
}
