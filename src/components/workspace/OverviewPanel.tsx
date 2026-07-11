import type { AnalysisItem, PaperAnalysis } from "@/modules/paper-analysis/types";

interface OverviewPanelProps {
  overview: PaperAnalysis["overview"];
  selectedItemId: string | null;
  selectAnalysisItem: (itemId: string, tab: "overview", source: AnalysisItem["source"]) => void;
}

interface OverviewGroupProps {
  title: string;
  items: AnalysisItem[];
  selectedItemId: string | null;
  selectAnalysisItem: OverviewPanelProps["selectAnalysisItem"];
}

function OverviewGroup({ title, items, selectedItemId, selectAnalysisItem }: OverviewGroupProps) {
  return (
    <section className="analysis-group">
      <h3>{title}</h3>
      <ul className="analysis-card-list">
        {items.map((item) => (
          <li key={item.id} className="analysis-card" data-selected={selectedItemId === item.id}>
            <p className="analysis-item-label">{item.label}</p>
            <p>{item.summary}</p>
            <button
              type="button"
              onClick={() => selectAnalysisItem(item.id, "overview", item.source)}
            >
              View in paper
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function OverviewPanel({
  overview,
  selectedItemId,
  selectAnalysisItem
}: OverviewPanelProps) {
  return (
    <div className="analysis-panel-content">
      <OverviewGroup
        title="Research question"
        items={[overview.researchQuestion]}
        selectedItemId={selectedItemId}
        selectAnalysisItem={selectAnalysisItem}
      />
      <OverviewGroup
        title="Contributions"
        items={overview.contributions}
        selectedItemId={selectedItemId}
        selectAnalysisItem={selectAnalysisItem}
      />
      <OverviewGroup
        title="Method"
        items={[overview.method]}
        selectedItemId={selectedItemId}
        selectAnalysisItem={selectAnalysisItem}
      />
      <OverviewGroup
        title="Findings"
        items={overview.findings}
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
