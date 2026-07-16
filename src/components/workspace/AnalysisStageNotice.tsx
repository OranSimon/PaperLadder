import type { AnalysisStageStatus } from "@/modules/paper-analysis/types";

interface AnalysisStageNoticeProps {
  status: AnalysisStageStatus;
  retrying: boolean;
  onRetry(): void;
}

const stageLabels: Record<AnalysisStageStatus["stage"], string> = {
  structure: "Structure",
  overview: "Overview",
  concepts: "Concepts",
  arguments: "Arguments"
};

export function AnalysisStageNotice({ status, retrying, onRetry }: AnalysisStageNoticeProps) {
  if (status.status !== "failed" && status.status !== "partial" && !retrying) return null;

  const label = stageLabels[status.stage];
  const message =
    status.message ??
    (retrying
      ? `Retrying ${label.toLowerCase()} analysis.`
      : status.status === "failed"
        ? `${label} analysis could not be completed.`
        : `${label} analysis completed with partial results.`);
  const canRetry =
    status.stage !== "structure" &&
    ((status.status === "failed" && status.retryable === true) || retrying);

  return (
    <div
      className={`analysis-stage-notice analysis-stage-notice-${status.status}`}
      role={status.status === "failed" ? "alert" : "status"}
    >
      <p>{message}</p>
      {canRetry ? (
        <button type="button" disabled={retrying} onClick={onRetry}>
          {retrying ? `Retrying ${label}…` : `Retry ${label}`}
        </button>
      ) : null}
    </div>
  );
}
