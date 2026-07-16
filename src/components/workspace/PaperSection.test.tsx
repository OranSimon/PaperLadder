import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PaperSectionViewModel } from "@/features/paper-workspace/workspaceViewModels";
import type { SourceAnchor } from "@/modules/paper-analysis/types";
import { PaperSection } from "./PaperSection";

function section(id: string, text: string): PaperSectionViewModel {
  return {
    id,
    paperId: id === "section_a" ? "paper_a" : "paper_b",
    title: id,
    order: 0,
    level: 1,
    blockIds: ["duplicate_block"],
    blocks: [
      {
        id: "duplicate_block",
        paperId: id === "section_a" ? "paper_a" : "paper_b",
        sectionId: id,
        order: 0,
        kind: "paragraph",
        text
      }
    ],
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
      selectedText: "Second passage."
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

  it("renders and selects only the exact validated annotation span", () => {
    const selectAnalysisItem = vi.fn();
    const targetSource: SourceAnchor = {
      paperId: "paper_a",
      sectionId: "section_a",
      blockId: "duplicate_block",
      startOffset: 0,
      endOffset: 5,
      selectedText: "First",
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

    const annotation = screen.getByRole("button", { name: "First annotation, concept" });
    expect(annotation).toHaveTextContent("First");
    expect(annotation).not.toHaveTextContent("passage");
    fireEvent.click(annotation);

    expect(selectAnalysisItem).toHaveBeenCalledWith("concept_mention_1", "concepts", targetSource);
  });

  it("keeps block-level source text plain and renders a separate source marker", () => {
    const selectAnalysisItem = vi.fn();
    const targetSource: SourceAnchor = {
      paperId: "paper_a",
      sectionId: "section_a",
      blockId: "duplicate_block"
    };

    render(
      <PaperSection
        paperId="paper_a"
        section={section("section_a", "First passage.")}
        annotations={[
          {
            id: "annotation_claim_1",
            type: "claim",
            label: "Block-level claim",
            source: targetSource,
            target: { kind: "argument", itemId: "claim_1" }
          }
        ]}
        annotationVisibility={{ concept: true, claim: true, evidence: true }}
        focusedSource={null}
        selectAnalysisItem={selectAnalysisItem}
        askAboutPassage={vi.fn()}
      />
    );

    expect(screen.getByText("First passage.", { selector: ".paper-block" })).toBeVisible();
    expect(screen.queryByRole("button", { name: /annotation, claim/i })).toBeNull();
    const marker = screen.getByRole("button", {
      name: "View claim source for Block-level claim (annotation_claim_1)"
    });
    fireEvent.click(marker);

    expect(selectAnalysisItem).toHaveBeenCalledWith("claim_1", "arguments", targetSource);
  });

  it("downgrades an end offset beyond the block to a labeled block marker", () => {
    const targetSource: SourceAnchor = {
      paperId: "paper_a",
      sectionId: "section_a",
      blockId: "duplicate_block",
      startOffset: 6,
      endOffset: 100,
      selectedText: "passage."
    };

    render(
      <PaperSection
        paperId="paper_a"
        section={section("section_a", "First passage.")}
        annotations={[
          {
            id: "annotation_overflow",
            type: "evidence",
            label: "Tail evidence",
            source: targetSource,
            target: { kind: "argument", itemId: "evidence_1" }
          }
        ]}
        annotationVisibility={{ concept: true, claim: true, evidence: true }}
        focusedSource={null}
        selectAnalysisItem={vi.fn()}
        askAboutPassage={vi.fn()}
      />
    );

    expect(screen.queryByRole("button", { name: /annotation, evidence/i })).toBeNull();
    expect(
      screen.getByRole("button", {
        name: "View evidence source for Tail evidence (annotation_overflow)"
      })
    ).toBeVisible();
  });

  it("downgrades non-integer offsets to a labeled block marker", () => {
    render(
      <PaperSection
        paperId="paper_a"
        section={section("section_a", "First passage.")}
        annotations={[
          {
            id: "annotation_fractional",
            type: "concept",
            label: "Fractional concept",
            source: {
              paperId: "paper_a",
              sectionId: "section_a",
              blockId: "duplicate_block",
              startOffset: 0.5,
              endOffset: 5,
              selectedText: "First"
            },
            target: { kind: "concept", itemId: "concept_1" }
          }
        ]}
        annotationVisibility={{ concept: true, claim: true, evidence: true }}
        focusedSource={null}
        selectAnalysisItem={vi.fn()}
        askAboutPassage={vi.fn()}
      />
    );

    expect(screen.queryByRole("button", { name: /annotation, concept/i })).toBeNull();
    expect(
      screen.getByRole("button", {
        name: "View concept source for Fractional concept (annotation_fractional)"
      })
    ).toBeVisible();
  });
});
