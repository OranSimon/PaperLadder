"use client";

import { useState } from "react";
import type { StartInquiryInput } from "@/features/paper-workspace/usePaperWorkspace";
import { createSourceAnchor } from "@/features/paper-workspace/workspaceTransitions";
import type { AnalysisTab } from "@/features/paper-workspace/workspaceTypes";
import type { AnnotationType, PaperAnalysis, SourceAnchor } from "@/modules/paper-analysis/types";
import { AnnotationControls } from "./AnnotationControls";
import { PaperSection } from "./PaperSection";
import { SelectionActionMenu } from "./SelectionActionMenu";

interface PaperReaderProps {
  analysis: PaperAnalysis;
  annotationVisibility: Record<AnnotationType, boolean>;
  focusedSource: SourceAnchor | null;
  toggleAnnotation(type: AnnotationType): void;
  selectAnalysisItem(itemId: string, tab: AnalysisTab, source: SourceAnchor): void;
  startInquiry(input: StartInquiryInput): Promise<boolean>;
}

function closestSourceBlock(node: Node): HTMLElement | null {
  const element = node instanceof Element ? node : node.parentElement;
  return element?.closest<HTMLElement>("[data-paper-id][data-section-id][data-block-id]") ?? null;
}

function anchorFromSelection(): SourceAnchor | null {
  const selection = window.getSelection();
  if (selection === null || selection.rangeCount === 0 || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  const startBlock = closestSourceBlock(range.startContainer);
  const endBlock = closestSourceBlock(range.endContainer);
  if (startBlock === null || startBlock !== endBlock) return null;

  const paperId = startBlock.dataset.paperId;
  const sectionId = startBlock.dataset.sectionId;
  const blockId = startBlock.dataset.blockId;
  if (paperId === undefined || sectionId === undefined || blockId === undefined) return null;

  const prefix = range.cloneRange();
  prefix.selectNodeContents(startBlock);
  prefix.setEnd(range.startContainer, range.startOffset);
  const startOffset = prefix.toString().length;
  const selectedText = range.toString();
  const blockText = startBlock.textContent ?? "";
  if (selectedText.length === 0) return null;

  return createSourceAnchor({
    paperId,
    sectionId,
    blockId,
    blockText,
    startOffset,
    endOffset: startOffset + selectedText.length
  });
}

export function PaperReader({
  analysis,
  annotationVisibility,
  focusedSource,
  toggleAnnotation,
  selectAnalysisItem,
  startInquiry
}: PaperReaderProps) {
  const [selectionAnchor, setSelectionAnchor] = useState<SourceAnchor | null>(null);

  const askAboutPassage = (source: SourceAnchor) => {
    void startInquiry({ question: "Ask about this passage", type: "freeform", source });
  };

  return (
    <article
      className="paper-reader"
      aria-label="Paper reader"
      onMouseUp={() => setSelectionAnchor(anchorFromSelection())}
    >
      <div className="paper-reader-heading">
        <div>
          <p className="region-label">Reader</p>
          <h1>{analysis.document.title}</h1>
          <p className="paper-metadata">
            {[analysis.document.authors.join(", "), analysis.document.venue, analysis.document.year]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <AnnotationControls visibility={annotationVisibility} toggleAnnotation={toggleAnnotation} />
      </div>

      {selectionAnchor === null ? null : (
        <SelectionActionMenu
          source={selectionAnchor}
          startInquiry={startInquiry}
          onClose={() => setSelectionAnchor(null)}
        />
      )}

      {analysis.document.sections.map((section) => (
        <PaperSection
          key={section.id}
          paperId={analysis.paperId}
          section={section}
          annotations={analysis.annotations}
          annotationVisibility={annotationVisibility}
          focusedSource={focusedSource}
          selectAnalysisItem={selectAnalysisItem}
          askAboutPassage={askAboutPassage}
        />
      ))}
    </article>
  );
}
