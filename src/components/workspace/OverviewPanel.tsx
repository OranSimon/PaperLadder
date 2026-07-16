import type {
  GroundedAnalysisText,
  PaperAnalysis,
  SourceAnchor
} from "@/modules/paper-analysis/types";

interface OverviewPanelProps {
  overview: PaperAnalysis["overview"];
  selectedItemId: string | null;
  selectAnalysisItem: (itemId: string, tab: "overview", source: SourceAnchor) => void;
}

interface OverviewGroupProps {
  title: string;
  items: GroundedAnalysisText[];
  selectedItemId: string | null;
  selectAnalysisItem: OverviewPanelProps["selectAnalysisItem"];
}

function OverviewGroup({ title, items, selectedItemId, selectAnalysisItem }: OverviewGroupProps) {
  return (
    <section className="analysis-group">
      <h3>{title}</h3>
      <ul className="analysis-card-list">
        {items.map((item) => {
          const source = item.provenance.sourceAnchors[0];
          return (
            <li key={item.id} className="analysis-card" data-selected={selectedItemId === item.id}>
              <p>{item.text}</p>
              <button type="button" onClick={() => selectAnalysisItem(item.id, "overview", source)}>
                View in paper
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function OverviewPanel({
  overview,
  selectedItemId,
  selectAnalysisItem
}: OverviewPanelProps) {
  if (overview === null) {
    return <p className="placeholder-copy">Overview analysis is unavailable.</p>;
  }

  return (
    <div className="analysis-panel-content">
      <OverviewGroup
        title="Objective"
        items={[overview.objective]}
        selectedItemId={selectedItemId}
        selectAnalysisItem={selectAnalysisItem}
      />
      <OverviewGroup
        title="Research question"
        items={[overview.researchQuestion]}
        selectedItemId={selectedItemId}
        selectAnalysisItem={selectAnalysisItem}
      />
      <OverviewGroup
        title="Contributions"
        items={overview.coreContributions}
        selectedItemId={selectedItemId}
        selectAnalysisItem={selectAnalysisItem}
      />
      <OverviewGroup
        title="Method"
        items={overview.methodSummary}
        selectedItemId={selectedItemId}
        selectAnalysisItem={selectAnalysisItem}
      />
      <OverviewGroup
        title="Findings"
        items={overview.mainFindings}
        selectedItemId={selectedItemId}
        selectAnalysisItem={selectAnalysisItem}
      />
      <OverviewGroup
        title="Limitations"
        items={overview.limitations}
        selectedItemId={selectedItemId}
        selectAnalysisItem={selectAnalysisItem}
      />
    </div>
  );
}
