import { makeId } from "@/modules/shared/ids";
import { parseOrThrow } from "@/modules/shared/validation";
import type { SourceAnchor } from "@/modules/paper-structure/types";
import { conceptExtractionResultSchema } from "./schemas";
import type {
  Concept,
  ConceptExtractionInput,
  ConceptExtractionResult,
  ConceptExtractor,
  ExplanationConceptExtractionInput
} from "./types";

const knownTerms = [
  "attention",
  "transformer",
  "embedding",
  "embeddings",
  "cosine similarity",
  "cross entropy",
  "retrieval",
  "softmax"
];

function normalizeName(term: string): string {
  return term
    .split(" ")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ")
    .replace("Embeddings", "Embedding");
}

function anchorKey(anchor: SourceAnchor) {
  return `${anchor.paperId}:${anchor.sectionId}:${anchor.blockId}:${anchor.startOffset}:${anchor.endOffset}`;
}

export class MockConceptExtractor implements ConceptExtractor {
  async extractFromPaperSection(input: ConceptExtractionInput): Promise<ConceptExtractionResult> {
    const conceptByName = new Map<string, Concept>();

    for (const block of input.blocks) {
      const blockText = block.text.toLocaleLowerCase();
      const matchedTerms = knownTerms.filter((term) => blockText.includes(term));

      for (const term of matchedTerms) {
        const name = normalizeName(term);
        const startOffset = block.text.toLocaleLowerCase().indexOf(term);
        const sourceAnchor: SourceAnchor = {
          paperId: input.paperId,
          sectionId: input.sectionId,
          blockId: block.id,
          startOffset,
          endOffset: startOffset + term.length,
          selectedText: block.text.slice(startOffset, startOffset + term.length)
        };
        const existingConcept = conceptByName.get(name);

        if (existingConcept) {
          const key = anchorKey(sourceAnchor);
          if (!existingConcept.sourceAnchors.some((anchor) => anchorKey(anchor) === key)) {
            existingConcept.sourceAnchors.push(sourceAnchor);
          }
          continue;
        }

        conceptByName.set(name, {
          id: makeId("concept"),
          name,
          description: `Mock concept extracted from the ${input.sectionTitle} section.`,
          sourceAnchors: [sourceAnchor]
        });
      }
    }

    const concepts = [...conceptByName.values()];

    return parseOrThrow(conceptExtractionResultSchema, {
      concepts,
      relations: concepts.map((concept) => ({
        id: makeId("relation"),
        fromConceptId: concept.id,
        toConceptId: input.paperId,
        type: "USED_IN_PAPER"
      }))
    });
  }

  async extractFromExplanation(
    input: ExplanationConceptExtractionInput
  ): Promise<ConceptExtractionResult> {
    const text = input.explanation.toLowerCase();
    const matchedTerms = ["softmax", "probability distribution", "vector representation"].filter(
      (term) => text.includes(term)
    );
    const concepts = [...new Set(matchedTerms)].map((term) => ({
      id: makeId("concept"),
      name: normalizeName(term),
      description: "Mock child concept extracted from an explanation.",
      sourceAnchors: []
    }));

    return parseOrThrow(conceptExtractionResultSchema, {
      concepts,
      relations: concepts.map((concept) => ({
        id: makeId("relation"),
        fromConceptId: concept.id,
        toConceptId: input.parentConceptId,
        type: "CHILD_CONCEPT_OF"
      }))
    });
  }
}
