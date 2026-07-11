import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { AnalyzedPaperSection, SourceAnchor } from "@/modules/paper-analysis/types";
import { PaperSection } from "./PaperSection";

function section(id: string, text: string): AnalyzedPaperSection {
  return {
    id,
    title: id,
    blocks: [{ id: "duplicate_block", kind: "paragraph", text }],
    conceptCount: 0,
    claimCount: 0
  };
}

describe("PaperSection", () => {
  it("scrolls and focuses only the block matching the complete source identity", () => {
    const scrollIntoView = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView
    });
    const focusedSource: SourceAnchor = {
      paperId: "paper_b",
      sectionId: "section_b",
      blockId: "duplicate_block",
      quote: "Second passage."
    };
    const sharedProps = {
      annotations: [],
      annotationVisibility: { concept: true, claim: true, evidence: true },
      focusedSource,
      selectAnalysisItem: vi.fn(),
      askAboutPassage: vi.fn()
    };
    const { container } = render(
      <>
        <PaperSection
          paperId="paper_a"
          section={section("section_a", "First passage.")}
          {...sharedProps}
        />
        <PaperSection
          paperId="paper_b"
          section={section("section_b", "Second passage.")}
          {...sharedProps}
        />
      </>
    );

    const firstBlock = container.querySelector(
      '[data-paper-id="paper_a"][data-section-id="section_a"][data-block-id="duplicate_block"]'
    );
    const secondBlock = container.querySelector(
      '[data-paper-id="paper_b"][data-section-id="section_b"][data-block-id="duplicate_block"]'
    );

    expect(firstBlock).not.toHaveAttribute("data-focused");
    expect(secondBlock).toHaveAttribute("data-focused", "true");
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(secondBlock).toHaveFocus();
  });

  it("selects the explicit analysis target carried by an annotation", () => {
    const selectAnalysisItem = vi.fn();
    const targetSource: SourceAnchor = {
      paperId: "paper_a",
      sectionId: "section_a",
      blockId: "duplicate_block",
      startOffset: 0,
      endOffset: 5,
      quote: "First",
      originId: "unrelated_origin"
    };

    render(
      <PaperSection
        paperId="paper_a"
        section={section("section_a", "First passage.")}
        annotations={[
          {
            id: "annotation_1",
            type: "concept",
            label: "First",
            source: targetSource,
            target: { kind: "concept", itemId: "concept_mention_1" }
          }
        ]}
        annotationVisibility={{ concept: true, claim: true, evidence: true }}
        focusedSource={null}
        selectAnalysisItem={selectAnalysisItem}
        askAboutPassage={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "First annotation, concept" }));

    expect(selectAnalysisItem).toHaveBeenCalledWith("concept_mention_1", "concepts", targetSource);
  });
});
