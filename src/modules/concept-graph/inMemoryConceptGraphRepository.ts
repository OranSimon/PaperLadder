import type { ConceptGraphRepository } from "./service";
import type { Concept, ConceptRelation } from "./types";

export class InMemoryConceptGraphRepository implements ConceptGraphRepository {
  private readonly concepts = new Map<string, Concept>();
  private readonly relations = new Map<string, ConceptRelation>();

  async addConcepts(concepts: Concept[]): Promise<void> {
    for (const concept of concepts) {
      this.concepts.set(concept.id, concept);
    }
  }

  async addRelations(relations: ConceptRelation[]): Promise<void> {
    for (const relation of relations) {
      this.relations.set(relation.id, relation);
    }
  }

  async listConcepts(): Promise<Concept[]> {
    return [...this.concepts.values()];
  }

  async listConceptsByIds(conceptIds: string[]): Promise<Concept[]> {
    return conceptIds
      .map((conceptId) => this.concepts.get(conceptId))
      .filter((concept): concept is Concept => Boolean(concept));
  }

  async listRelations(): Promise<ConceptRelation[]> {
    return [...this.relations.values()];
  }

  async listChildConcepts(parentConceptId: string): Promise<Concept[]> {
    const childIds = [...this.relations.values()]
      .filter(
        (relation) =>
          relation.type === "CHILD_CONCEPT_OF" && relation.toConceptId === parentConceptId
      )
      .map((relation) => relation.fromConceptId);

    return childIds
      .map((conceptId) => this.concepts.get(conceptId))
      .filter((concept): concept is Concept => Boolean(concept));
  }
}
