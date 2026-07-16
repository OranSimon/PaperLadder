import type { ArgumentNode, PaperAnnotation, PaperConcept } from "./types";

export function createAnalysisAnnotations(
  concepts: PaperConcept[],
  argumentNodes: ArgumentNode[]
): PaperAnnotation[] {
  const conceptAnnotations = concepts.flatMap((concept): PaperAnnotation[] => {
    const source = concept.provenance.sourceAnchors[0];
    if (source === undefined) return [];
    return [
      {
        id: `annotation_concept_${concept.id}`,
        type: "concept",
        label: concept.canonicalName,
        source,
        target: { kind: "concept", itemId: concept.id }
      }
    ];
  });
  const argumentAnnotations = argumentNodes.flatMap((node): PaperAnnotation[] => {
    if (node.kind !== "claim" && node.kind !== "evidence") return [];
    const source = node.provenance.sourceAnchors[0];
    if (source === undefined) return [];
    return [
      {
        id: `annotation_${node.kind}_${node.id}`,
        type: node.kind,
        label: node.statement,
        source,
        target: { kind: "argument", itemId: node.id }
      }
    ];
  });

  return [...conceptAnnotations, ...argumentAnnotations];
}
