import type { StartInquiryInput } from "@/features/paper-workspace/usePaperWorkspace";
import type { PaperSectionViewModel } from "@/features/paper-workspace/workspaceViewModels";
import type { PaperConcept, SourceAnchor } from "@/modules/paper-analysis/types";

interface ConceptIndexPanelProps {
  concepts: PaperConcept[];
  sections: PaperSectionViewModel[];
  selectedItemId: string | null;
  selectAnalysisItem: (itemId: string, tab: "concepts", source: SourceAnchor) => void;
  startInquiry: (input: StartInquiryInput) => Promise<boolean>;
}

const categories: Array<{ id: PaperConcept["category"]; label: string }> = [
  { id: "core_concept", label: "Core concepts" },
  { id: "method", label: "Methods" },
  { id: "mathematical_concept", label: "Mathematical concepts" },
  { id: "metric", label: "Metrics" },
  { id: "dataset", label: "Datasets" },
  { id: "experimental_concept", label: "Experimental concepts" },
  { id: "other", label: "Other" }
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
                {items.map((concept) => {
                  const source = concept.provenance.sourceAnchors[0];
                  return (
                    <li
                      key={concept.id}
                      className="analysis-card"
                      data-selected={selectedItemId === concept.id}
                    >
                      <h4>{concept.canonicalName}</h4>
                      {concept.aliases.length === 0 ? null : (
                        <p className="concept-aliases">
                          <span>Aliases</span> {concept.aliases.join(", ")}
                        </p>
                      )}
                      <p>{concept.paperSpecificDescription}</p>
                      <dl className="concept-metadata">
                        <div>
                          <dt>Source</dt>
                          <dd>{sectionTitles.get(source.sectionId) ?? source.sectionId}</dd>
                        </div>
                        <div>
                          <dt>Importance</dt>
                          <dd className="importance-label">
                            {concept.importance[0].toUpperCase() + concept.importance.slice(1)}{" "}
                            importance
                          </dd>
                        </div>
                        <div>
                          <dt>Basis</dt>
                          <dd>
                            {concept.provenance.basis === "explicit_statement"
                              ? "Explicit statement"
                              : "Model inference"}
                          </dd>
                        </div>
                      </dl>
                      <div className="analysis-actions">
                        <button
                          type="button"
                          onClick={() => selectAnalysisItem(concept.id, "concepts", source)}
                        >
                          View in paper
                        </button>
                        <button
                          type="button"
                          aria-label={`Explore ${concept.canonicalName}`}
                          onClick={() =>
                            void startInquiry({
                              question: `How does ${concept.canonicalName} work in this paper?`,
                              type: "term",
                              source
                            })
                          }
                        >
                          Explore
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
