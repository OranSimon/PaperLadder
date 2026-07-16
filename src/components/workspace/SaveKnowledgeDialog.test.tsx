import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { KnowledgeCandidate, LearningInquiry } from "@/modules/inquiry/types";
import { SaveKnowledgeDialog } from "./SaveKnowledgeDialog";

const originalShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal");

const inquiry: LearningInquiry = {
  id: "inquiry_1",
  originalQuestion: "Why does attention parallelize?",
  type: "logic",
  source: {
    paperId: "paper_1",
    sectionId: "section_1",
    blockId: "block_1",
    startOffset: 0,
    endOffset: 9,
    selectedText: "Attention"
  },
  answer: {
    summary: "Attention avoids sequential recurrence.",
    reasoningChain: ["Tokens can be processed together."],
    involvedConcepts: ["Attention"],
    supportingSources: [],
    suggestedFollowUps: [],
    source: {
      paperId: "paper_1",
      sectionId: "section_1",
      blockId: "block_1",
      startOffset: 0,
      endOffset: 9,
      selectedText: "Attention"
    }
  },
  tree: {} as LearningInquiry["tree"],
  resolution: "open"
};

function Harness({
  onSave = vi.fn()
}: {
  onSave?: (value: Omit<KnowledgeCandidate, "id">) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Save to knowledge base
      </button>
      {open ? (
        <SaveKnowledgeDialog inquiry={inquiry} onSave={onSave} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}

describe("SaveKnowledgeDialog", () => {
  afterEach(() => {
    if (originalShowModal) {
      Object.defineProperty(HTMLDialogElement.prototype, "showModal", originalShowModal);
    } else {
      delete (HTMLDialogElement.prototype as { showModal?: () => void }).showModal;
    }
    vi.restoreAllMocks();
  });

  it("restores focus to its opener after native cancel, Cancel, and Save", () => {
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
      configurable: true,
      value: vi.fn(function (this: HTMLDialogElement) {
        this.open = true;
      })
    });
    const onSave = vi.fn();
    render(<Harness onSave={onSave} />);
    const opener = screen.getByRole("button", { name: "Save to knowledge base" });

    opener.focus();
    fireEvent.click(opener);
    let dialog = screen.getByRole("dialog", { name: "Save to knowledge base" });
    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    expect(opener).toHaveFocus();

    fireEvent.click(opener);
    dialog = screen.getByRole("dialog", { name: "Save to knowledge base" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(opener).toHaveFocus();

    fireEvent.click(opener);
    dialog = screen.getByRole("dialog", { name: "Save to knowledge base" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save knowledge" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(opener).toHaveFocus();
  });

  it("uses a non-modal dialog fallback and restores focus after Escape", () => {
    delete (HTMLDialogElement.prototype as { showModal?: () => void }).showModal;
    render(<Harness />);
    const opener = screen.getByRole("button", { name: "Save to knowledge base" });

    opener.focus();
    fireEvent.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Save to knowledge base" });
    expect(dialog.tagName).toBe("DIV");
    expect(dialog).not.toHaveAttribute("aria-modal");
    expect(within(dialog).getByLabelText("Knowledge title")).toHaveFocus();

    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Save to knowledge base" })).toBeNull();
    expect(opener).toHaveFocus();
  });
});
