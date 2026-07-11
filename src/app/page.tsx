"use client";

import { ImportWorkspace } from "@/components/workspace/ImportWorkspace";
import { ReadingWorkspace } from "@/components/workspace/ReadingWorkspace";
import { usePaperWorkspace } from "@/features/paper-workspace/usePaperWorkspace";

export default function HomePage() {
  const workspace = usePaperWorkspace();

  if (workspace.state.mode === "import") {
    return (
      <ImportWorkspace
        value={workspace.state.paperText}
        status={workspace.state.status}
        error={workspace.state.error}
        onChange={workspace.setPaperText}
        onLoadSample={workspace.loadSamplePaper}
        onAnalyze={workspace.analyzePaper}
      />
    );
  }

  return <ReadingWorkspace workspace={workspace} />;
}
