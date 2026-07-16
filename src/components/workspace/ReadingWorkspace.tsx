import type { UsePaperWorkspaceResult } from "@/features/paper-workspace/usePaperWorkspace";
import { createPaperSectionViewModels } from "@/features/paper-workspace/workspaceViewModels";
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
  const sections = createPaperSectionViewModels(analysis);

  return (
    <main className="workspace-shell">
      <WorkspaceHeader title={title} status={workspace.state.status} metadata={analysis.metadata} />
      <div className="reading-workspace">
        <PaperNavigation
          paperId={analysis.paperId}
          sections={sections}
          activeSectionId={workspace.state.activeSectionId}
          focusSource={workspace.focusSource}
        />

        <PaperReader
          analysis={analysis}
          sections={sections}
          annotationVisibility={workspace.state.annotationVisibility}
          focusedSource={workspace.state.selectedSourceAnchor}
          toggleAnnotation={workspace.toggleAnnotation}
          selectAnalysisItem={workspace.selectAnalysisItem}
          startInquiry={workspace.startInquiry}
        />

        <AnalysisSidebar
          analysis={analysis}
          sections={sections}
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
          retryingAnalysisStage={workspace.state.retryingAnalysisStage}
          retryAnalysisStage={workspace.retryAnalysisStage}
        />
      </div>
    </main>
  );
}
