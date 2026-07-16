import type { z } from "zod";
import type { PaperBlock } from "@/modules/paper-structure/types";
import type {
  conceptExtractionResultSchema,
  conceptRelationSchema,
  conceptRelationTypeSchema,
  conceptSchema
} from "./schemas";

export type Concept = z.infer<typeof conceptSchema>;
export type ConceptRelationType = z.infer<typeof conceptRelationTypeSchema>;
export type ConceptRelation = z.infer<typeof conceptRelationSchema>;
export type ConceptExtractionResult = z.infer<typeof conceptExtractionResultSchema>;

export interface ConceptExtractionInput {
  paperId: string;
  sectionId: string;
  sectionTitle: string;
  blocks: PaperBlock[];
}

export interface ExplanationConceptExtractionInput {
  parentConceptId: string;
  explanation: string;
}

export interface ConceptExtractor {
  extractFromPaperSection(input: ConceptExtractionInput): Promise<ConceptExtractionResult>;
  extractFromExplanation(
    input: ExplanationConceptExtractionInput
  ): Promise<ConceptExtractionResult>;
}
