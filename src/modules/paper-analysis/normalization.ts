import type { PaperStructure, SourceAnchor } from "@/modules/paper-structure/types";
import type { RawArgumentOutput, RawConceptOutput, RawOverviewOutput } from "./schemas";
import type {
  AnalysisProvenance,
  ArgumentNode,
  ArgumentRelation,
  GroundedAnalysisText,
  PaperConcept,
  PaperOverview
} from "./types";

function stableId(prefix: string, value: string): string {
  let hash = 2166136261;
  for (const character of value.normalize("NFKC")) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return `${prefix}_${(hash >>> 0).toString(36)}`;
}

function normalizeSources(
  paper: PaperStructure,
  sources: RawOverviewOutput["objective"]["provenance"]["sources"]
): SourceAnchor[] {
  return sources.map((source) => ({ paperId: paper.id, ...source }));
}

function normalizeProvenance(
  paper: PaperStructure,
  provenance: RawOverviewOutput["objective"]["provenance"]
): AnalysisProvenance {
  return {
    sourceAnchors: normalizeSources(paper, provenance.sources),
    basis: provenance.basis,
    confidence: provenance.confidence
  };
}

function normalizeOverviewItem(
  paper: PaperStructure,
  item: RawOverviewOutput["objective"],
  identity: string
): GroundedAnalysisText {
  return {
    id: stableId("analysis_text", `${paper.id}:overview:${identity}:${item.text}`),
    text: item.text,
    provenance: normalizeProvenance(paper, item.provenance)
  };
}

export function normalizeOverview(paper: PaperStructure, raw: RawOverviewOutput): PaperOverview {
  return {
    objective: normalizeOverviewItem(paper, raw.objective, "objective"),
    researchQuestion: normalizeOverviewItem(paper, raw.researchQuestion, "research-question"),
    coreContributions: raw.coreContributions.map((item, index) =>
      normalizeOverviewItem(paper, item, `core-contribution:${index}`)
    ),
    methodSummary: raw.methodSummary.map((item, index) =>
      normalizeOverviewItem(paper, item, `method-summary:${index}`)
    ),
    mainFindings: raw.mainFindings.map((item, index) =>
      normalizeOverviewItem(paper, item, `main-finding:${index}`)
    ),
    limitations: raw.limitations.map((item, index) =>
      normalizeOverviewItem(paper, item, `limitation:${index}`)
    )
  };
}

export function normalizeConcepts(paper: PaperStructure, raw: RawConceptOutput): PaperConcept[] {
  return raw.concepts.map((concept) => ({
    id: stableId("concept", `${paper.id}:concept:${concept.localId}:${concept.canonicalName}`),
    canonicalName: concept.canonicalName,
    aliases: [...concept.aliases],
    category: concept.category,
    paperSpecificDescription: concept.paperSpecificDescription,
    importance: concept.importance,
    provenance: normalizeProvenance(paper, concept.provenance)
  }));
}

export function normalizeArguments(
  paper: PaperStructure,
  raw: RawArgumentOutput
): { argumentNodes: ArgumentNode[]; argumentRelations: ArgumentRelation[] } {
  const nodeIdByLocalId = new Map(
    raw.nodes.map((node) => [
      node.localId,
      stableId("argument", `${paper.id}:argument:${node.localId}:${node.kind}:${node.statement}`)
    ])
  );
  const argumentNodes = raw.nodes.map((node) => ({
    id: nodeIdByLocalId.get(node.localId)!,
    kind: node.kind,
    statement: node.statement,
    provenance: normalizeProvenance(paper, node.provenance)
  }));
  const argumentRelations = raw.relations.map((relation) => {
    const sourceNodeId = nodeIdByLocalId.get(relation.sourceLocalId);
    const targetNodeId = nodeIdByLocalId.get(relation.targetLocalId);
    if (sourceNodeId === undefined || targetNodeId === undefined) {
      throw new Error(`Cannot normalize relation ${relation.localId} with an unknown endpoint`);
    }

    return {
      id: stableId(
        "argument_relation",
        `${paper.id}:relation:${relation.localId}:${sourceNodeId}:${targetNodeId}:${relation.type}`
      ),
      sourceNodeId,
      targetNodeId,
      type: relation.type,
      ...(relation.explanation === undefined ? {} : { explanation: relation.explanation }),
      confidence: relation.confidence
    };
  });

  return { argumentNodes, argumentRelations };
}
