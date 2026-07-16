import type { LLMMessage } from "@/modules/llm/types";
import type { GroundedPaperInput } from "./overviewPrompt";
import { ARGUMENT_PROMPT_VERSION } from "./promptVersions";

const argumentExample = {
  nodes: [
    {
      localId: "evidence_1",
      kind: "evidence",
      statement: "Citation precision increased after anchor validation.",
      provenance: {
        sources: [{ sectionId: "section_experiments", blockId: "block_experiments_1" }],
        basis: "explicit_statement",
        confidence: 0.9
      }
    },
    {
      localId: "claim_1",
      kind: "claim",
      statement: "Explicit anchors improve traceability.",
      provenance: {
        sources: [{ sectionId: "section_experiments", blockId: "block_experiments_1" }],
        basis: "explicit_statement",
        confidence: 0.9
      }
    }
  ],
  relations: [
    {
      localId: "relation_1",
      sourceLocalId: "evidence_1",
      targetLocalId: "claim_1",
      type: "SUPPORTS",
      confidence: 0.8
    }
  ]
};

export function buildArgumentPrompt(input: GroundedPaperInput): LLMMessage[] {
  return [
    {
      role: "system",
      content: [
        `Extract a sparse argument graph using prompt version ${ARGUMENT_PROMPT_VERSION}.`,
        "Prefer a small supported graph over speculative completeness.",
        "Use only the supplied paper blocks.",
        "Never invent sectionId or blockId values.",
        "Distinguish explicit_statement from model_inference.",
        "Omit unsupported nodes and relations.",
        "Do not use outside knowledge or guess missing reasoning steps.",
        "Assign every node and relation a request-local localId.",
        "Relations may reference only nodes returned in the nodes array.",
        "Node kinds: research_problem identifies the question or gap; premise states an assumed or established basis; claim states an asserted proposition; evidence reports an observation or result; inference connects supported reasoning steps; conclusion states a derived takeaway; limitation states a constraint or boundary.",
        "Relation types: SUPPORTS supplies evidence for a claim; JUSTIFIES gives a reason for a node; DERIVES_FROM marks a conclusion or inference derived from another node; EVALUATES connects evidence to what it assesses; QUALIFIES narrows or conditions a node; CONTRADICTS records explicit conflict.",
        "Every node must include provenance with at least one exact supplied sectionId and blockId, basis, and confidence.",
        "Preserve the paper's technical language and keep statements concise.",
        "Do not return chain-of-thought or reasoning fields.",
        "Return JSON only."
      ].join(" ")
    },
    {
      role: "user",
      content: [
        "Paper blocks:",
        JSON.stringify(input),
        "Return nodes with localId, kind, statement, and provenance. Return relations with localId, sourceLocalId, targetLocalId, type, optional explanation, and confidence.",
        "Return exactly this JSON shape, replacing example content and IDs only with supported values from the supplied blocks:",
        JSON.stringify(argumentExample)
      ].join("\n")
    }
  ];
}
