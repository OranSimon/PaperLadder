import type { AnnotationType } from "@/modules/paper-analysis/types";

interface AnnotationControlsProps {
  visibility: Record<AnnotationType, boolean>;
  toggleAnnotation(type: AnnotationType): void;
}

const controls = [
  ["concept", "Concepts"],
  ["claim", "Claims"],
  ["evidence", "Evidence"]
] as const;

export function AnnotationControls({ visibility, toggleAnnotation }: AnnotationControlsProps) {
  return (
    <div className="annotation-controls" aria-label="Reader annotations">
      {controls.map(([type, label]) => (
        <button
          key={type}
          type="button"
          aria-pressed={visibility[type]}
          onClick={() => toggleAnnotation(type)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
