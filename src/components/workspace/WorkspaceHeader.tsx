import type { WorkspaceState } from "@/features/paper-workspace/workspaceTypes";

interface WorkspaceHeaderProps {
  title: string;
  status: WorkspaceState["status"];
}

export function WorkspaceHeader({ title, status }: WorkspaceHeaderProps) {
  return (
    <header className="workspace-header">
      <button
        type="button"
        className="back-button"
        disabled
        aria-label="Back to library unavailable"
      >
        ← Back to library
      </button>
      <p className="workspace-title" title={title}>
        {title}
      </p>
      <div className="workspace-utilities">
        <span className="workspace-status">{status}</span>
        <button type="button" disabled aria-label="Search paper coming soon">
          Search
        </button>
        <button type="button" disabled aria-label="More workspace options coming soon">
          More
        </button>
      </div>
    </header>
  );
}
