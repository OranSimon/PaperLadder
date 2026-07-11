"use client";

import { useRef, type KeyboardEvent } from "react";
import type { StartInquiryInput } from "@/features/paper-workspace/usePaperWorkspace";
import type {
  AnalysisTab,
  PendingInquiryRequest,
  SidebarMode,
  WorkspaceState
} from "@/features/paper-workspace/workspaceTypes";
import type { InquiryType, KnowledgeCandidate, LearningInquiry } from "@/modules/inquiry/types";
import type { PaperAnalysis, SourceAnchor } from "@/modules/paper-analysis/types";
import { ArgumentPanel } from "./ArgumentPanel";
import { ConceptIndexPanel } from "./ConceptIndexPanel";
import { InteractionHistoryPanel } from "./InteractionHistoryPanel";
import { InquiryPanel } from "./InquiryPanel";
import { OverviewPanel } from "./OverviewPanel";

interface AnalysisSidebarProps {
  analysis: PaperAnalysis;
  sidebarMode: SidebarMode;
  activeInquiry: LearningInquiry | null;
  activeTab: AnalysisTab;
  selectedItemId: string | null;
  interactions: LearningInquiry[];
  knowledgeCandidates: KnowledgeCandidate[];
  selectTab: (tab: AnalysisTab) => void;
  selectAnalysisItem: (itemId: string, tab: AnalysisTab, source: SourceAnchor) => void;
  startInquiry: (input: StartInquiryInput) => Promise<boolean>;
  reopenInquiry: (inquiryId: string) => void;
  closeInquiry: () => void;
  focusSource: (source: SourceAnchor) => void;
  submitFollowUp: (
    inquiryId: string,
    parentNodeId: string,
    question: string,
    type: InquiryType,
    source: SourceAnchor
  ) => Promise<boolean>;
  status: WorkspaceState["status"];
  error: string | null;
  pendingInquiry: PendingInquiryRequest | null;
  retryInquiry: () => Promise<boolean>;
  saveKnowledge: (candidate: Omit<KnowledgeCandidate, "id">) => void;
}

const tabs: Array<{ id: AnalysisTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "arguments", label: "Arguments" },
  { id: "concepts", label: "Concepts" },
  { id: "interactions", label: "Interactions" }
];

export function AnalysisSidebar({
  analysis,
  sidebarMode,
  activeInquiry,
  activeTab,
  selectedItemId,
  interactions,
  knowledgeCandidates,
  selectTab,
  selectAnalysisItem,
  startInquiry,
  reopenInquiry,
  closeInquiry,
  focusSource,
  submitFollowUp,
  saveKnowledge,
  status,
  error,
  pendingInquiry,
  retryInquiry
}: AnalysisSidebarProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeLabel = tabs.find((tab) => tab.id === activeTab)?.label ?? "Analysis";

  if (sidebarMode === "inquiry" && activeInquiry === null) {
    return (
      <aside className="analysis-sidebar" aria-label="Paper analysis">
        <button type="button" className="back-button" onClick={closeInquiry}>
          Back to paper analysis
        </button>
        <p className="region-label">Inquiry</p>
        {pendingInquiry !== null ? <p>{pendingInquiry.question}</p> : null}
        {status === "error" && error !== null ? (
          <div role="alert" className="inquiry-error">
            <p>{error}</p>
            <button type="button" onClick={() => void retryInquiry()}>
              Retry
            </button>
          </div>
        ) : (
          <p aria-live="polite">Preparing an answer…</p>
        )}
      </aside>
    );
  }

  if (sidebarMode === "inquiry" && activeInquiry !== null) {
    return (
      <aside className="analysis-sidebar" aria-label="Paper analysis">
        <InquiryPanel
          key={activeInquiry.id}
          inquiry={activeInquiry}
          sections={analysis.document.sections}
          closeInquiry={closeInquiry}
          focusSource={focusSource}
          submitFollowUp={submitFollowUp}
          saveKnowledge={saveKnowledge}
          status={status}
          error={error}
          pendingInquiry={pendingInquiry}
          retryInquiry={retryInquiry}
        />
      </aside>
    );
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
    if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = tabs.length - 1;
    if (nextIndex === null) return;

    event.preventDefault();
    selectTab(tabs[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <aside className="analysis-sidebar" aria-label="Paper analysis">
      <p className="region-label">Analysis</p>
      <div role="tablist" aria-label="Analysis views" className="analysis-tabs">
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            ref={(element) => {
              tabRefs.current[index] = element;
            }}
            id={`analysis-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-controls={`analysis-panel-${tab.id}`}
            aria-selected={activeTab === tab.id}
            tabIndex={activeTab === tab.id ? 0 : -1}
            onClick={() => selectTab(tab.id)}
            onKeyDown={(event) => handleTabKeyDown(event, index)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div
        id={`analysis-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`analysis-tab-${activeTab}`}
        aria-label={activeLabel}
        className="analysis-tabpanel"
      >
        {activeTab === "overview" ? (
          <OverviewPanel
            overview={analysis.overview}
            selectedItemId={selectedItemId}
            selectAnalysisItem={selectAnalysisItem}
          />
        ) : null}
        {activeTab === "arguments" ? (
          <ArgumentPanel
            arguments={analysis.arguments}
            selectedItemId={selectedItemId}
            selectAnalysisItem={selectAnalysisItem}
            startInquiry={startInquiry}
          />
        ) : null}
        {activeTab === "concepts" ? (
          <ConceptIndexPanel
            concepts={analysis.concepts}
            sections={analysis.document.sections}
            selectedItemId={selectedItemId}
            selectAnalysisItem={selectAnalysisItem}
            startInquiry={startInquiry}
          />
        ) : null}
        {activeTab === "interactions" ? (
          <InteractionHistoryPanel
            interactions={interactions}
            knowledgeCandidates={knowledgeCandidates}
            sections={analysis.document.sections}
            reopenInquiry={reopenInquiry}
          />
        ) : null}
      </div>
    </aside>
  );
}
