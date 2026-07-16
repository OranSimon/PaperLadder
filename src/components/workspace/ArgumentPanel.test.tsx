import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ArgumentNode, ArgumentRelation, SourceAnchor } from "@/modules/paper-analysis/types";
import type { PaperStructure } from "@/modules/paper-structure/types";
import { ArgumentPanel } from "./ArgumentPanel";

const document: PaperStructure = {
  id: "paper_1",
  title: "Ordered paper",
  sections: [
    {
      id: "section_late",
      paperId: "paper_1",
      title: "Late",
      order: 1,
      level: 1,
      blockIds: ["block_late"]
    },
    {
      id: "section_early",
      paperId: "paper_1",
      title: "Early",
      order: 0,
      level: 1,
      blockIds: ["block_early", "block_second"]
    }
  ],
  blocks: [
    {
      id: "block_second",
      paperId: "paper_1",
      sectionId: "section_early",
      order: 1,
      kind: "paragraph",
      text: "Second block."
    },
    {
      id: "block_late",
      paperId: "paper_1",
      sectionId: "section_late",
      order: 0,
      kind: "paragraph",
      text: "Late block."
    },
    {
      id: "block_early",
      paperId: "paper_1",
      sectionId: "section_early",
      order: 0,
      kind: "paragraph",
      text: "0123456789abcdefghij"
    }
  ],
  parseWarnings: [],
  createdAt: "2026-01-01T00:00:00.000Z"
};

function source(
  sectionId: string,
  blockId: string,
  startOffset?: number,
  selectedText?: string
): SourceAnchor {
  return {
    paperId: "paper_1",
    sectionId,
    blockId,
    ...(startOffset === undefined || selectedText === undefined
      ? {}
      : {
          startOffset,
          endOffset: startOffset + selectedText.length,
          selectedText
        })
  };
}

function node(id: string, statement: string, sourceAnchors: SourceAnchor[]): ArgumentNode {
  return {
    id,
    kind: "claim",
    statement,
    provenance: { sourceAnchors, basis: "explicit_statement", confidence: 0.9 }
  };
}

const sharedProps = {
  argumentRelations: [] as ArgumentRelation[],
  selectedItemId: null,
  selectAnalysisItem: vi.fn(),
  startInquiry: vi.fn().mockResolvedValue(true)
};

describe("ArgumentPanel", () => {
  it("renders reversed provider nodes in canonical first-anchor document order", () => {
    const earlySource = source("section_early", "block_early", 0, "0");
    const nodes = [
      node("node_same_b", "Same source B", [earlySource]),
      node("node_late", "Late section", [source("section_late", "block_late")]),
      node("node_invalid_b", "Invalid first anchor", [
        source("section_early", "missing_block"),
        earlySource
      ]),
      node("node_offset", "Later offset", [source("section_early", "block_early", 10, "a")]),
      node("node_invalid_a", "Missing anchor", []),
      node("node_second_block", "Second block", [source("section_early", "block_second")]),
      node("node_same_a", "Same source A", [earlySource])
    ];

    const { container } = render(
      <ArgumentPanel document={document} argumentNodes={[...nodes].reverse()} {...sharedProps} />
    );

    expect(
      [...container.querySelectorAll(".argument-node-card > p")].map((item) => item.textContent)
    ).toEqual([
      "Same source A",
      "Same source B",
      "Later offset",
      "Second block",
      "Late section",
      "Missing anchor",
      "Invalid first anchor"
    ]);
  });

  it("distinguishes relation toggles by node ID and asks a grammatical relation question", () => {
    const startInquiry = vi.fn().mockResolvedValue(true);
    const claim = node("node_claim", "Claim statement", [
      source("section_early", "block_early", 0, "0")
    ]);
    const evidence: ArgumentNode = {
      ...node("node_evidence", "Evidence statement", [source("section_early", "block_second")]),
      kind: "evidence"
    };
    const relation: ArgumentRelation = {
      id: "relation_1",
      sourceNodeId: evidence.id,
      targetNodeId: claim.id,
      type: "SUPPORTS",
      confidence: 0.9
    };

    render(
      <ArgumentPanel
        document={document}
        argumentNodes={[evidence, claim]}
        argumentRelations={[relation]}
        selectedItemId={null}
        selectAnalysisItem={vi.fn()}
        startInquiry={startInquiry}
      />
    );

    const evidenceCard = screen.getByText("Evidence statement").closest(".argument-node-card");
    expect(evidenceCard).not.toBeNull();
    fireEvent.click(
      within(evidenceCard as HTMLElement).getByRole("button", {
        name: "Show relations for Evidence (node_evidence)"
      })
    );
    fireEvent.click(screen.getByRole("button", { name: "Evidence SUPPORTS Claim" }));

    expect(startInquiry).toHaveBeenCalledWith(
      expect.objectContaining({
        question:
          "What role does this relation (Evidence SUPPORTS Claim) play in the paper's argument?"
      })
    );
  });
});
