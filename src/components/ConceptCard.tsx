"use client";

import type { Concept } from "@/modules/concept-extraction/types";
import type { UserConceptFamiliarity } from "@/modules/user-knowledge/types";

export interface ConceptWithState {
  concept: Concept;
  state: { state: UserConceptFamiliarity } | null;
}

export function ConceptCard({
  item,
  childItems,
  onStateChange,
  onExplain
}: {
  item: ConceptWithState;
  childItems: ConceptWithState[];
  onStateChange: (conceptId: string, state: UserConceptFamiliarity) => void;
  onExplain: (concept: Concept) => void;
}) {
  const currentState = item.state?.state ?? "seen";

  return (
    <article className="concept-card">
      <div>
        <h3>{item.concept.name}</h3>
        <p>{item.concept.description}</p>
      </div>
      <div className="concept-actions">
        <select
          value={currentState}
          onChange={(event) =>
            onStateChange(item.concept.id, event.target.value as UserConceptFamiliarity)
          }
        >
          <option value="unknown">Unknown</option>
          <option value="seen">Seen</option>
          <option value="partially_known">Partially known</option>
          <option value="known">Known</option>
          <option value="mastered">Mastered</option>
          <option value="needs_review">Needs review</option>
        </select>
        <button type="button" onClick={() => onExplain(item.concept)}>
          Explain
        </button>
      </div>
      {childItems.length > 0 ? (
        <div className="child-concepts">
          {childItems.map((child) => (
            <ConceptCard
              key={child.concept.id}
              item={child}
              childItems={[]}
              onStateChange={onStateChange}
              onExplain={onExplain}
            />
          ))}
        </div>
      ) : null}
    </article>
  );
}
