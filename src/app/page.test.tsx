import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import HomePage from "./page";

const originalShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal");

function mockAnalysisRequests() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);

    if (url === "/api/papers") {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          paper: {
            id: "paper_1",
            title: "Generated Paper",
            abstract: "Study abstract",
            sections: [
              {
                id: "section_1",
                title: "Method",
                paragraphs: [
                  "Attention removes recurrence.",
                  "Parallel training provides supporting evidence."
                ],
                sourceSpan: {
                  sectionId: "section_1",
                  paragraphIndex: 0,
                  startOffset: 0,
                  endOffset: 29
                }
              },
              {
                id: "section_2",
                title: "Results",
                paragraphs: ["Attention improves training."],
                sourceSpan: {
                  sectionId: "section_2",
                  paragraphIndex: 0,
                  startOffset: 0,
                  endOffset: 28
                }
              }
            ],
            createdAt: "2026-01-01T00:00:00.000Z"
          },
          job: {
            id: "job_1",
            kind: "paper_ingestion",
            state: "completed",
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z"
          }
        })
      };
    }

    if (url === "/api/concepts/extract") {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          concepts: [
            {
              concept: {
                id: "concept_1",
                name: "Attention",
                description: "Direct token interaction.",
                sourceSpans: [
                  {
                    sectionId: "section_2",
                    paragraphIndex: 0,
                    startOffset: 0,
                    endOffset: 9
                  }
                ]
              },
              state: null
            }
          ]
        })
      };
    }

    throw new Error(`Unhandled fetch: ${url}`);
  });

  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function renderAnalyzedPaper() {
  const fetchMock = mockAnalysisRequests();
  render(<HomePage />);
  fireEvent.click(screen.getByRole("button", { name: "Load sample paper" }));
  fireEvent.click(screen.getByRole("button", { name: "Analyze paper" }));
  await screen.findByRole("article", { name: "Paper reader" });
  return fetchMock;
}

describe("HomePage", () => {
  afterEach(() => {
    if (originalShowModal) {
      Object.defineProperty(HTMLDialogElement.prototype, "showModal", originalShowModal);
    } else {
      delete (HTMLDialogElement.prototype as { showModal?: () => void }).showModal;
    }
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("starts with paper import controls instead of the ladder dashboard", () => {
    render(<HomePage />);

    expect(screen.getByRole("button", { name: "Analyze paper" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Load sample paper" })).toBeEnabled();
    expect(screen.getByText("Understand the paper. Capture how you learned it.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "PDF support coming soon" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "arXiv support coming soon" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "DOI support coming soon" })).toBeDisabled();

    expect(screen.queryByText(/Build ladder/i)).toBeNull();
    expect(screen.queryByText(/familiarity/i)).toBeNull();
    expect(screen.queryByText(/tutor/i)).toBeNull();
    expect(screen.queryByText(/review cards/i)).toBeNull();
  });

  it("renders the three workspace landmarks after successful analysis", async () => {
    const fetchMock = await renderAnalyzedPaper();

    expect(screen.getByRole("navigation", { name: "Paper navigation" })).toBeTruthy();
    expect(screen.getByRole("article", { name: "Paper reader" })).toBeTruthy();
    expect(screen.getByRole("complementary", { name: "Paper analysis" })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("shows the automatic overview before any inquiry with accessible analysis tabs", async () => {
    await renderAnalyzedPaper();

    expect(
      screen.getByText(
        "Can attention replace recurrence while improving sequence-model quality and parallelism?"
      )
    ).toBeTruthy();
    expect(
      screen.getByText(
        "The paper presents an attention-based sequence architecture without recurrent layers."
      )
    ).toBeTruthy();
    expect(screen.getByRole("tablist", { name: "Analysis views" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "Overview" })).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: /familiarity/i })).toBeNull();
    expect(screen.queryByText(/Do you know/i)).toBeNull();
  });

  it("moves analysis tab selection and focus with arrow, Home, and End keys", async () => {
    await renderAnalyzedPaper();

    const overview = screen.getByRole("tab", { name: "Overview" });
    overview.focus();
    fireEvent.keyDown(overview, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Arguments" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Arguments" })).toHaveFocus();

    fireEvent.keyDown(screen.getByRole("tab", { name: "Arguments" }), { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Concepts" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Concepts" })).toHaveFocus();

    fireEvent.keyDown(screen.getByRole("tab", { name: "Concepts" }), { key: "End" });
    expect(screen.getByRole("tab", { name: "Interactions" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    expect(screen.getByRole("tab", { name: "Interactions" })).toHaveFocus();

    fireEvent.keyDown(screen.getByRole("tab", { name: "Interactions" }), { key: "Home" });
    expect(screen.getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Overview" })).toHaveFocus();

    fireEvent.keyDown(screen.getByRole("tab", { name: "Overview" }), { key: "ArrowLeft" });
    expect(screen.getByRole("tab", { name: "Interactions" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    expect(screen.getByRole("tab", { name: "Interactions" })).toHaveFocus();
  });

  it("expands the argument outline without inquiry and keeps source and inquiry actions explicit", async () => {
    await renderAnalyzedPaper();
    fireEvent.click(screen.getByRole("tab", { name: "Arguments" }));

    const panel = screen.getByRole("tabpanel", { name: "Arguments" });
    expect(panel.querySelectorAll("ul")).toHaveLength(1);
    fireEvent.click(within(panel).getByRole("button", { name: "Expand Central claim" }));
    expect(panel.querySelectorAll("ul")).toHaveLength(2);
    expect(within(panel).getByText("Supporting evidence")).toBeTruthy();
    expect(screen.queryByText("Inquiry")).toBeNull();

    const centralClaim = within(panel).getByText("Central claim").closest(".argument-node-card");
    expect(centralClaim).not.toBeNull();
    fireEvent.click(
      within(centralClaim as HTMLElement).getByRole("button", { name: "View in paper" })
    );
    expect(screen.queryByText("Inquiry")).toBeNull();
    fireEvent.click(
      within(centralClaim as HTMLElement).getByRole("button", { name: "Ask about this" })
    );
    expect(await screen.findByText("Inquiry")).toBeTruthy();
  });

  it("starts argument relation inquiries only from the explicit relation action", async () => {
    await renderAnalyzedPaper();
    fireEvent.click(screen.getByRole("tab", { name: "Arguments" }));
    fireEvent.click(screen.getByRole("button", { name: "Expand Central claim" }));

    fireEvent.click(screen.getByRole("button", { name: "Explain relation" }));
    expect(await screen.findByText("Inquiry")).toBeTruthy();
  });

  it("shows categorized concepts and starts exploration explicitly", async () => {
    await renderAnalyzedPaper();
    fireEvent.click(screen.getByRole("tab", { name: "Concepts" }));

    const panel = screen.getByRole("tabpanel", { name: "Concepts" });
    for (const category of ["Core", "Methods", "Mathematical", "Experiments & metrics"]) {
      expect(within(panel).getByRole("heading", { name: category })).toBeTruthy();
    }
    expect(within(panel).getByText("Direct token interaction.")).toBeTruthy();
    expect(within(panel).getByText("Results")).toBeTruthy();
    expect(within(panel).getByText("High importance")).toBeTruthy();
    fireEvent.click(within(panel).getByRole("button", { name: "Explore Attention" }));
    expect(await screen.findByText("Inquiry")).toBeTruthy();
  });

  it("opens knowledge capture modally, focuses its title, and closes on native cancel", async () => {
    const showModal = vi.fn(function (this: HTMLDialogElement) {
      this.open = true;
    });
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
      configurable: true,
      value: showModal
    });
    await renderAnalyzedPaper();
    fireEvent.click(screen.getByRole("tab", { name: "Concepts" }));
    fireEvent.click(screen.getByRole("button", { name: "Explore Attention" }));
    const inquiry = await screen.findByRole("complementary", { name: "Paper analysis" });

    const saveOpener = within(inquiry).getByRole("button", { name: "Save to knowledge base" });
    saveOpener.focus();
    fireEvent.click(saveOpener);
    const dialog = screen.getByRole("dialog", { name: "Save to knowledge base" });
    expect(showModal).toHaveBeenCalledTimes(1);
    expect(within(dialog).getByLabelText("Knowledge title")).toHaveFocus();

    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    expect(screen.queryByRole("dialog", { name: "Save to knowledge base" })).toBeNull();
    expect(saveOpener).toHaveFocus();
  });

  it("builds a recursive inquiry explicitly and captures edited knowledge in history", async () => {
    await renderAnalyzedPaper();
    fireEvent.click(screen.getByRole("tab", { name: "Concepts" }));
    fireEvent.click(screen.getByRole("button", { name: "Explore Attention" }));

    const inquiry = await screen.findByRole("complementary", { name: "Paper analysis" });
    expect(
      within(inquiry).getByText("Results", { selector: ".inquiry-source-section" })
    ).toBeTruthy();
    expect(within(inquiry).getByText("Attention", { selector: "q" })).toBeTruthy();
    expect(within(inquiry).getByText("term", { selector: ".inquiry-type" })).toBeTruthy();
    expect(
      within(inquiry).getByText("How does Attention work in this paper?", { exact: true })
    ).toBeTruthy();
    expect(
      within(inquiry).getByText(/Define the key term in the source/, {
        selector: ".inquiry-answer-summary"
      })
    ).toBeTruthy();
    expect(within(inquiry).getByRole("list", { name: "Reasoning chain" }).children).toHaveLength(3);
    expect(within(inquiry).getByText("term", { selector: ".inquiry-concept" })).toBeTruthy();
    expect(within(inquiry).getByRole("button", { name: "View source 1" })).toBeTruthy();

    const suggestion = within(inquiry).getByRole("button", {
      name: "How is this term used elsewhere in the paper?"
    });
    expect(within(inquiry).queryByRole("tree")).toBeNull();
    expect(within(inquiry).queryByRole("treeitem")).toBeNull();
    expect(
      within(inquiry).getByRole("button", { name: "Follow up on this question" })
    ).toBeEnabled();
    expect(within(inquiry).getAllByRole("listitem")).toHaveLength(5);
    fireEvent.click(suggestion);
    await screen.findByRole("heading", {
      name: "How is this term used elsewhere in the paper?"
    });

    const childHeading = within(inquiry).getByRole("heading", {
      name: "How is this term used elsewhere in the paper?"
    });
    const child = childHeading.closest(".inquiry-tree-node");
    expect(child).not.toBeNull();
    fireEvent.click(
      within(child as HTMLElement).getByRole("button", { name: "Follow up on this question" })
    );
    fireEvent.change(within(inquiry).getByLabelText("Follow-up question"), {
      target: { value: "What makes that relationship useful?" }
    });
    fireEvent.click(within(inquiry).getByRole("button", { name: "Submit follow-up" }));
    const grandchildHeading = await screen.findByRole("heading", {
      name: "What makes that relationship useful?"
    });
    expect(grandchildHeading.closest(".inquiry-tree-children")?.parentElement).toBe(child);

    const saveOpener = within(inquiry).getByRole("button", { name: "Save to knowledge base" });
    saveOpener.focus();
    fireEvent.click(saveOpener);
    const dialog = screen.getByRole("dialog", { name: "Save to knowledge base" });
    fireEvent.change(within(dialog).getByLabelText("Knowledge title"), {
      target: { value: "Why attention parallelizes" }
    });
    fireEvent.change(within(dialog).getByLabelText("Knowledge type"), {
      target: { value: "paper_specific_insight" }
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save knowledge" }));
    expect(screen.getByText("Saved to knowledge base")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Saved to knowledge base" })).toHaveFocus();

    fireEvent.click(screen.getByRole("button", { name: "Back to paper analysis" }));
    expect(screen.getByRole("article", { name: "Paper reader" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Interactions" }));
    expect(screen.getByText("Why attention parallelizes")).toBeTruthy();
    expect(screen.getByText("Saved", { selector: ".analysis-badge" })).toBeTruthy();
  });

  it("shows the specified empty interaction history before inquiry", async () => {
    await renderAnalyzedPaper();
    fireEvent.click(screen.getByRole("tab", { name: "Interactions" }));

    expect(
      screen.getByText(
        "Questions you ask while reading will be captured here with their paper context and follow-up paths."
      )
    ).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: /familiarity/i })).toBeNull();
    expect(screen.queryByText(/Do you know/i)).toBeNull();
  });

  it("navigates sections and selects an annotation in analysis without opening an inquiry", async () => {
    await renderAnalyzedPaper();

    fireEvent.click(screen.getByRole("button", { name: /Results.*1 concepts.*1 claim/i }));
    expect(screen.getByRole("button", { name: /Results/i })).toHaveAttribute(
      "aria-current",
      "location"
    );

    const annotation = screen.getByRole("button", { name: /Attention annotation/i });
    const annotatedBlock = annotation.closest("[data-block-id]");
    fireEvent.click(annotation);
    expect(screen.getByRole("tab", { name: "Concepts" })).toHaveAttribute("aria-selected", "true");
    expect(annotatedBlock).toHaveAttribute("data-focused", "true");
    expect(
      screen.getByRole("heading", { name: "Attention" }).closest(".analysis-card")
    ).toHaveAttribute("data-selected", "true");
    expect(screen.queryByText("Inquiry")).toBeNull();
  });

  it("selects the argument card targeted by a claim annotation", async () => {
    await renderAnalyzedPaper();

    fireEvent.click(screen.getByRole("button", { name: "Central claim annotation, claim" }));

    expect(screen.getByRole("tab", { name: "Arguments" })).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByRole("heading", { name: "Central claim" }).closest(".analysis-card")
    ).toHaveAttribute("data-selected", "true");
  });

  it("marks unavailable header controls as disabled", async () => {
    await renderAnalyzedPaper();

    expect(screen.getByRole("button", { name: /Back to library.*unavailable/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Search paper.*coming soon/i })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /More workspace options.*coming soon/i })
    ).toBeDisabled();
  });

  it("selects a keyboard-activated annotation without starting a passage inquiry", async () => {
    await renderAnalyzedPaper();
    const annotation = screen.getByRole("button", { name: /Attention annotation/i });

    await act(async () => {
      annotation.focus();
      fireEvent.keyDown(annotation, { key: "Enter" });
      fireEvent.click(annotation);
    });

    expect(screen.getByRole("tab", { name: "Concepts" })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByText("Inquiry")).toBeNull();
  });

  it("toggles each reader annotation category", async () => {
    await renderAnalyzedPaper();

    for (const name of ["Concepts", "Claims", "Evidence"]) {
      const toggle = screen.getByRole("button", { name });
      expect(toggle).toHaveAttribute("aria-pressed", "true");
      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute("aria-pressed", "false");
      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute("aria-pressed", "true");
    }
  });

  it("anchors a text selection to its stable source block and starts an inquiry", async () => {
    await renderAnalyzedPaper();
    const claim = screen.getByRole("button", { name: /Central claim annotation/i });
    const block = claim.closest("[data-block-id]");
    expect(block).not.toBeNull();
    const textNode = claim.firstChild;
    expect(textNode).not.toBeNull();
    const range = document.createRange();
    range.setStart(textNode!, "Attention ".length);
    range.setEnd(textNode!, "Attention removes recurrence".length);
    vi.spyOn(window, "getSelection").mockReturnValue({
      rangeCount: 1,
      isCollapsed: false,
      getRangeAt: () => range
    } as unknown as Selection);

    fireEvent.mouseUp(block!);
    fireEvent.click(screen.getByRole("button", { name: "Explain reasoning" }));

    expect(await screen.findByText("removes recurrence", { exact: true })).toBeTruthy();
    expect(screen.getByText("Method", { selector: ".inquiry-source-section" })).toBeTruthy();
  });
});
