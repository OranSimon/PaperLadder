import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import type { AnalysisTab } from "@/features/paper-workspace/workspaceTypes";
import { createSourceAnchor } from "@/features/paper-workspace/workspaceTransitions";
import type {
  AnalyzedPaperSection,
  AnnotationType,
  PaperAnnotation,
  SourceAnchor
} from "@/modules/paper-analysis/types";

interface PaperSectionProps {
  paperId: string;
  section: AnalyzedPaperSection;
  annotations: PaperAnnotation[];
  annotationVisibility: Record<AnnotationType, boolean>;
  focusedSource: SourceAnchor | null;
  selectAnalysisItem(itemId: string, tab: AnalysisTab, source: SourceAnchor): void;
  askAboutPassage(source: SourceAnchor): void;
}

interface ResolvedAnnotation {
  annotation: PaperAnnotation;
  start: number;
  end: number;
}

interface TextSegment {
  start: number;
  end: number;
  annotation?: PaperAnnotation;
}

const annotationPriority: Record<AnnotationType, number> = {
  evidence: 3,
  claim: 2,
  concept: 1
};

function resolveAnnotation(
  annotation: PaperAnnotation,
  blockText: string
): ResolvedAnnotation | null {
  const explicitStart = annotation.source.startOffset;
  const explicitEnd = annotation.source.endOffset;
  const start =
    explicitStart === undefined ? blockText.indexOf(annotation.source.quote) : explicitStart;
  const end =
    explicitEnd === undefined && start >= 0 ? start + annotation.source.quote.length : explicitEnd;

  if (start < 0 || end === undefined || end <= start || start >= blockText.length) return null;
  return { annotation, start: Math.max(0, start), end: Math.min(blockText.length, end) };
}

function segmentText(blockText: string, annotations: PaperAnnotation[]): TextSegment[] {
  const resolved = annotations
    .map((annotation) => resolveAnnotation(annotation, blockText))
    .filter((annotation): annotation is ResolvedAnnotation => annotation !== null);
  const boundaries = Array.from(
    new Set([0, blockText.length, ...resolved.flatMap(({ start, end }) => [start, end])])
  ).sort((left, right) => left - right);
  const segments: TextSegment[] = [];

  for (let index = 0; index < boundaries.length - 1; index += 1) {
    const start = boundaries[index];
    const end = boundaries[index + 1];
    const annotation = resolved
      .filter((candidate) => candidate.start <= start && candidate.end >= end)
      .sort(
        (left, right) =>
          annotationPriority[right.annotation.type] - annotationPriority[left.annotation.type]
      )[0]?.annotation;
    const previous = segments.at(-1);

    if (previous !== undefined && previous.annotation?.id === annotation?.id) {
      previous.end = end;
    } else {
      segments.push({ start, end, annotation });
    }
  }

  return segments;
}

function analysisTabFor(kind: PaperAnnotation["target"]["kind"]): AnalysisTab {
  return kind === "concept" ? "concepts" : "arguments";
}

export function PaperSection({
  paperId,
  section,
  annotations,
  annotationVisibility,
  focusedSource,
  selectAnalysisItem,
  askAboutPassage
}: PaperSectionProps) {
  const blockRefs = useRef(new Map<string, HTMLParagraphElement>());

  useEffect(() => {
    if (focusedSource?.paperId !== paperId || focusedSource.sectionId !== section.id) {
      return;
    }
    const block = blockRefs.current.get(focusedSource.blockId);
    if (block === undefined) return;
    block.scrollIntoView?.({ block: "center" });
    block.focus({ preventScroll: true });
  }, [focusedSource, paperId, section.id]);

  return (
    <section className="paper-section" id={`paper-section-${section.id}`}>
      <h2>{section.title}</h2>
      {section.blocks.map((block) => {
        const blockAnnotations = annotations.filter(
          (annotation) =>
            annotation.source.sectionId === section.id &&
            annotation.source.blockId === block.id &&
            annotationVisibility[annotation.type]
        );
        const fullBlockAnchor = () =>
          createSourceAnchor({
            paperId,
            sectionId: section.id,
            blockId: block.id,
            blockText: block.text,
            startOffset: 0,
            endOffset: block.text.length
          });
        const handleBlockKeyDown = (event: KeyboardEvent<HTMLParagraphElement>) => {
          if (event.key !== "Enter" || event.target !== event.currentTarget) return;
          event.preventDefault();
          askAboutPassage(fullBlockAnchor());
        };
        const content: ReactNode[] = segmentText(block.text, blockAnnotations).map(
          ({ start, end, annotation }) => {
            const text = block.text.slice(start, end);
            if (annotation === undefined) return text;
            return (
              <button
                key={`${annotation.id}-${start}`}
                type="button"
                className={`paper-annotation paper-annotation-${annotation.type}`}
                aria-label={`${annotation.label} annotation, ${annotation.type}`}
                onClick={() =>
                  selectAnalysisItem(
                    annotation.target.itemId,
                    analysisTabFor(annotation.target.kind),
                    annotation.source
                  )
                }
              >
                {text}
              </button>
            );
          }
        );

        return (
          <div className="paper-block-row" key={block.id}>
            <p
              ref={(element) => {
                if (element === null) blockRefs.current.delete(block.id);
                else blockRefs.current.set(block.id, element);
              }}
              className="paper-block"
              tabIndex={0}
              aria-label={`Passage: ${block.text}. Press Enter to ask about this passage.`}
              aria-keyshortcuts="Enter"
              data-paper-id={paperId}
              data-section-id={section.id}
              data-block-id={block.id}
              data-testid={`paper-block-${block.id}`}
              data-focused={
                focusedSource?.paperId === paperId &&
                focusedSource.sectionId === section.id &&
                focusedSource.blockId === block.id
                  ? "true"
                  : undefined
              }
              onKeyDown={handleBlockKeyDown}
            >
              {content}
            </p>
            <button
              type="button"
              className="ask-passage-button"
              onClick={() => askAboutPassage(fullBlockAnchor())}
            >
              Ask about this passage
            </button>
          </div>
        );
      })}
    </section>
  );
}
