"use client";

import type { Concept } from "@/modules/concept-extraction/types";
import type { UserConceptFamiliarity } from "@/modules/user-knowledge/types";
import { ConceptCard, type ConceptWithState } from "./ConceptCard";

export function ConceptList({
  concepts,
  childConceptsByParentId,
  onStateChange,
  onExplain
}: {
  concepts: ConceptWithState[];
  childConceptsByParentId: Record<string, ConceptWithState[]>;
  onStateChange: (conceptId: string, state: UserConceptFamiliarity) => void;
  onExplain: (concept: Concept) => void;
}) {
  return (
    <section className="panel">
      <div className="panel-heading">
        <p className="eyebrow">Concepts</p>
        <h2>Prerequisite ladder</h2>
      </div>
      <div className="concept-list">
        {concepts.map((item) => (
          <ConceptCard
            key={item.concept.id}
            item={item}
            childItems={childConceptsByParentId[item.concept.id] ?? []}
            onStateChange={onStateChange}
            onExplain={onExplain}
          />
        ))}
      </div>
    </section>
  );
}
