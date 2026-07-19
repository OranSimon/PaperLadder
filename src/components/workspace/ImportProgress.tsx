import type {
  CompletedImportPhase,
  ImportPhase,
  ImportSourceMode
} from "@/features/paper-import/importTypes";

export interface ImportProgressProps {
  sourceMode: ImportSourceMode;
  phase: ImportPhase;
  lastCompletedPhase: CompletedImportPhase | null;
}

type VisiblePhase = Exclude<ImportPhase, "idle" | "error">;
type SegmentState = "pending" | "active" | "complete";

const labels: Record<VisiblePhase, string> = {
  validating: "Validating",
  uploading: "Uploading PDF",
  extracting: "Extracting text with OCR",
  analyzing: "Analyzing paper",
  ready: "Ready"
};

const pdfPhases: VisiblePhase[] = ["validating", "uploading", "extracting", "analyzing", "ready"];
const textPhases: VisiblePhase[] = ["analyzing", "ready"];

function segmentState(
  segment: VisiblePhase,
  phases: VisiblePhase[],
  phase: ImportPhase,
  lastCompletedPhase: CompletedImportPhase | null
): SegmentState {
  if (phase === "ready") return "complete";
  if (phase === "error") {
    if (lastCompletedPhase === null) return "pending";
    return phases.indexOf(segment) <= phases.indexOf(lastCompletedPhase as VisiblePhase)
      ? "complete"
      : "pending";
  }
  if (phase === "idle") return "pending";

  const activeIndex = phases.indexOf(phase);
  const segmentIndex = phases.indexOf(segment);
  if (segmentIndex < activeIndex) return "complete";
  return segmentIndex === activeIndex ? "active" : "pending";
}

function statusText(phase: ImportPhase): string {
  if (phase === "idle") return "Ready to begin import.";
  if (phase === "error") return "Import stopped.";
  if (phase === "ready") return "Import ready.";
  return `${labels[phase]} is in progress.`;
}

export function ImportProgress({ sourceMode, phase, lastCompletedPhase }: ImportProgressProps) {
  const phases = sourceMode === "pdf" ? pdfPhases : textPhases;

  return (
    <div className="import-progress">
      <p className="import-progress-status" role="status" aria-live="polite" aria-atomic="true">
        {statusText(phase)}
      </p>
      <ol className="import-progress-list" aria-label="Import phases">
        {phases.map((segment) => {
          const state = segmentState(segment, phases, phase, lastCompletedPhase);
          return (
            <li key={segment} className="import-progress-segment" data-state={state}>
              <span className="import-progress-track" aria-hidden="true" />
              <span>{labels[segment]}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
