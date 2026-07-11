import type { UsePaperWorkspaceResult } from "@/features/paper-workspace/usePaperWorkspace";
import { AnalysisSidebar } from "./AnalysisSidebar";
import { PaperNavigation } from "./PaperNavigation";
import { PaperReader } from "./PaperReader";
import { WorkspaceHeader } from "./WorkspaceHeader";

interface ReadingWorkspaceProps {
  workspace: UsePaperWorkspaceResult;
}

export function ReadingWorkspace({ workspace }: ReadingWorkspaceProps) {
  const analysis = workspace.state.analysis;
  if (analysis === null) return null;
  const title = analysis.document.title;

  return (
    <main className="workspace-shell">
      <WorkspaceHeader title={title} status={workspace.state.status} />
      <div className="reading-workspace">
        <PaperNavigation
          paperId={analysis.paperId}
          sections={analysis.document.sections}
          activeSectionId={workspace.state.activeSectionId}
          focusSource={workspace.focusSource}
        />

        <PaperReader
          analysis={analysis}
          annotationVisibility={workspace.state.annotationVisibility}
          focusedSource={workspace.state.selectedSourceAnchor}
          toggleAnnotation={workspace.toggleAnnotation}
          selectAnalysisItem={workspace.selectAnalysisItem}
          startInquiry={workspace.startInquiry}
        />

        <AnalysisSidebar
          analysis={analysis}
          sidebarMode={workspace.state.sidebarMode}
          activeInquiry={workspace.activeInquiry}
          activeTab={workspace.state.activeTab}
          selectedItemId={workspace.state.selectedAnalysisItemId}
          interactions={workspace.state.inquiries}
          knowledgeCandidates={workspace.state.knowledgeCandidates}
          selectTab={workspace.selectTab}
          selectAnalysisItem={workspace.selectAnalysisItem}
          startInquiry={workspace.startInquiry}
          reopenInquiry={workspace.reopenInquiry}
          closeInquiry={workspace.closeInquiry}
          focusSource={workspace.focusSource}
          submitFollowUp={workspace.submitFollowUp}
          status={workspace.state.status}
          error={workspace.state.error}
          pendingInquiry={workspace.state.pendingInquiry}
          retryInquiry={workspace.retryInquiry}
          saveKnowledge={workspace.saveKnowledge}
        />
      </div>
    </main>
  );
}
