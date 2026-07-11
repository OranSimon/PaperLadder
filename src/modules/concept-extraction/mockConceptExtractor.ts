import { makeId } from "@/modules/shared/ids";
import { parseOrThrow } from "@/modules/shared/validation";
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

function spanKey(span: {
  sectionId: string;
  paragraphIndex: number;
  startOffset: number;
  endOffset: number;
}) {
  return `${span.sectionId}:${span.paragraphIndex}:${span.startOffset}:${span.endOffset}`;
}

export class MockConceptExtractor implements ConceptExtractor {
  async extractFromPaperSection(input: ConceptExtractionInput): Promise<ConceptExtractionResult> {
    const text = input.text.toLowerCase();
    const matchedTerms = knownTerms.filter((term) => text.includes(term));
    const conceptByName = new Map<string, Concept>();

    for (const term of matchedTerms) {
      const name = normalizeName(term);
      const startOffset = Math.max(0, text.indexOf(term));
      const sourceSpan = {
        sectionId: input.sectionId,
        paragraphIndex: 0,
        startOffset,
        endOffset: startOffset + term.length
      };
      const existingConcept = conceptByName.get(name);

      if (existingConcept) {
        const key = spanKey(sourceSpan);
        if (!existingConcept.sourceSpans.some((span) => spanKey(span) === key)) {
          existingConcept.sourceSpans.push(sourceSpan);
        }
        continue;
      }

      conceptByName.set(name, {
        id: makeId("concept"),
        name,
        description: `Mock concept extracted from the ${input.sectionTitle} section.`,
        sourceSpans: [sourceSpan]
      });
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
      sourceSpans: []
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
