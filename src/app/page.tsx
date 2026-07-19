"use client";

import { ImportWorkspace } from "@/components/workspace/ImportWorkspace";
import { ReadingWorkspace } from "@/components/workspace/ReadingWorkspace";
import { usePaperImport } from "@/features/paper-import/usePaperImport";
import { usePaperWorkspace } from "@/features/paper-workspace/usePaperWorkspace";

export default function HomePage() {
  const workspace = usePaperWorkspace();
  const paperImport = usePaperImport({
    paperText: workspace.state.paperText,
    analyzeSource: workspace.analyzeSource
  });

  if (workspace.state.mode === "import") {
    return (
      <ImportWorkspace
        paperText={workspace.state.paperText}
        sourceMode={paperImport.state.sourceMode}
        selectedFileMetadata={paperImport.state.selectedFileMetadata}
        extractedPageCount={paperImport.state.extractedDocument?.pageCount ?? null}
        phase={paperImport.state.phase}
        lastCompletedPhase={paperImport.state.lastCompletedPhase}
        error={paperImport.state.error}
        errorCode={paperImport.state.errorCode}
        errorRetryable={paperImport.state.errorRetryable}
        onPaperTextChange={workspace.setPaperText}
        onLoadSample={workspace.loadSamplePaper}
        onSourceModeChange={paperImport.setSourceMode}
        onFileSelect={paperImport.selectFile}
        onSubmit={paperImport.submit}
      />
    );
  }

  return <ReadingWorkspace workspace={workspace} />;
}
