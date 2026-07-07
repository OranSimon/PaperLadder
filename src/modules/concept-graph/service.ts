import type { Concept, ConceptRelation } from "./types";

export interface ConceptGraphRepository {
  addConcepts(concepts: Concept[]): Promise<void>;
  addRelations(relations: ConceptRelation[]): Promise<void>;
  listConcepts(): Promise<Concept[]>;
  listConceptsByIds(conceptIds: string[]): Promise<Concept[]>;
  listRelations(): Promise<ConceptRelation[]>;
  listChildConcepts(parentConceptId: string): Promise<Concept[]>;
}
