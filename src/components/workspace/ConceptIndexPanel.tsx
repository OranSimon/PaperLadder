import type { StartInquiryInput } from "@/features/paper-workspace/usePaperWorkspace";
import type {
  AnalyzedPaperSection,
  ConceptCategory,
  PaperConceptMention,
  SourceAnchor
} from "@/modules/paper-analysis/types";

interface ConceptIndexPanelProps {
  concepts: PaperConceptMention[];
  sections: AnalyzedPaperSection[];
  selectedItemId: string | null;
  selectAnalysisItem: (itemId: string, tab: "concepts", source: SourceAnchor) => void;
  startInquiry: (input: StartInquiryInput) => Promise<boolean>;
}

const categories: Array<{ id: ConceptCategory; label: string }> = [
  { id: "core", label: "Core" },
  { id: "methods", label: "Methods" },
  { id: "mathematical", label: "Mathematical" },
  { id: "experiments_metrics", label: "Experiments & metrics" }
];

export function ConceptIndexPanel({
  concepts,
  sections,
  selectedItemId,
  selectAnalysisItem,
  startInquiry
}: ConceptIndexPanelProps) {
  const sectionTitles = new Map(sections.map((section) => [section.id, section.title]));

  return (
    <div className="analysis-panel-content">
      {categories.map((category) => {
        const items = concepts.filter((concept) => concept.category === category.id);
        return (
          <section key={category.id} className="analysis-group concept-category">
            <h3>{category.label}</h3>
            {items.length === 0 ? (
              <p className="placeholder-copy concept-category-empty">No concepts identified.</p>
            ) : (
              <ul className="analysis-card-list">
                {items.map((concept) => (
                  <li
                    key={concept.id}
                    className="analysis-card"
                    data-selected={selectedItemId === concept.id}
                  >
                    <h4>{concept.name}</h4>
                    <p>{concept.description}</p>
                    <dl className="concept-metadata">
                      <div>
                        <dt>Source</dt>
                        <dd>
                          {sectionTitles.get(concept.source.sectionId) ?? concept.source.sectionId}
                        </dd>
                      </div>
                      <div>
                        <dt>Importance</dt>
                        <dd className="importance-label">
                          {concept.importance[0].toUpperCase() + concept.importance.slice(1)}{" "}
                          importance
                        </dd>
                      </div>
                    </dl>
                    <div className="analysis-actions">
                      <button
                        type="button"
                        onClick={() => selectAnalysisItem(concept.id, "concepts", concept.source)}
                      >
                        View in paper
                      </button>
                      <button
                        type="button"
                        aria-label={`Explore ${concept.name}`}
                        onClick={() =>
                          void startInquiry({
                            question: `How does ${concept.name} work in this paper?`,
                            type: "term",
                            source: concept.source
                          })
                        }
                      >
                        Explore
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
