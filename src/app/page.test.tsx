import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExtractedDocument } from "@/modules/document-extraction/types";
import { MockPaperAnalysisProvider } from "@/modules/paper-analysis/mockPaperAnalysisProvider";
import type { PaperAnalysis } from "@/modules/paper-analysis/types";
import type { PaperStructure } from "@/modules/paper-structure/types";
import HomePage from "./page";

const originalShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal");

const paper: PaperStructure = {
  id: "paper_1",
  title: "Generated Paper",
  abstract: "Study abstract",
  sections: [
    {
      id: "section_1",
      paperId: "paper_1",
      title: "Method",
      normalizedTitle: "method",
      order: 0,
      level: 1,
      blockIds: ["block_1", "block_2"]
    },
    {
      id: "section_2",
      paperId: "paper_1",
      title: "Results",
      normalizedTitle: "results",
      order: 1,
      level: 1,
      blockIds: ["block_3"]
    }
  ],
  blocks: [
    {
      id: "block_1",
      paperId: "paper_1",
      sectionId: "section_1",
      order: 0,
      kind: "paragraph",
      text: "Attention removes recurrence."
    },
    {
      id: "block_2",
      paperId: "paper_1",
      sectionId: "section_1",
      order: 1,
      kind: "paragraph",
      text: "Parallel training provides supporting evidence."
    },
    {
      id: "block_3",
      paperId: "paper_1",
      sectionId: "section_2",
      order: 0,
      kind: "paragraph",
      text: "Attention improves training."
    }
  ],
  parseWarnings: [],
  createdAt: "2026-01-01T00:00:00.000Z"
};

const extractedDocument: ExtractedDocument = {
  fileName: "uploaded.pdf",
  mimeType: "application/pdf",
  pageCount: 1,
  pages: [
    {
      pageNumber: 1,
      blocks: [{ kind: "text", text: "Attention removes recurrence." }]
    }
  ],
  warnings: [],
  metadata: { provider: "mock", model: "mock-ocr", durationMs: 12 }
};

class PageXmlHttpRequest extends EventTarget {
  readonly upload = new EventTarget();
  method: string | null = null;
  url: string | null = null;
  body: Document | XMLHttpRequestBodyInit | null = null;
  status = 0;
  responseText = "";

  open(method: string, url: string): void {
    this.method = method;
    this.url = url;
  }

  send(body?: Document | XMLHttpRequestBodyInit | null): void {
    this.body = body ?? null;
  }

  abort(): void {
    this.dispatchEvent(new Event("abort"));
  }

  complete(document: ExtractedDocument): void {
    this.status = 200;
    this.responseText = JSON.stringify({ kind: "extracted_document", document });
    this.dispatchEvent(new Event("load"));
  }

  fail(status: number, code: string, retryable: boolean): void {
    this.status = status;
    this.responseText = JSON.stringify({
      error: { code, message: "private server marker", retryable }
    });
    this.dispatchEvent(new Event("load"));
  }
}

function mockExtractionRequests(): PageXmlHttpRequest[] {
  const requests: PageXmlHttpRequest[] = [];
  vi.stubGlobal(
    "XMLHttpRequest",
    vi.fn(function () {
      const request = new PageXmlHttpRequest();
      requests.push(request);
      return request;
    })
  );
  return requests;
}

function mockPaintFrames() {
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal(
    "requestAnimationFrame",
    vi.fn((callback: FrameRequestCallback) => {
      frames.push(callback);
      return frames.length;
    })
  );

  return {
    pending: () => frames.length,
    async crossBoundary() {
      for (let frame = 0; frame < 2; frame += 1) {
        await act(async () => {
          const callback = frames.shift();
          if (!callback) throw new Error("Expected a queued animation frame.");
          callback(frame);
          await Promise.resolve();
        });
      }
    }
  };
}

interface MockAnalysisRequestOptions {
  failedArguments?: boolean;
  reverseArgumentNodes?: boolean;
}

function enrichAnalysis(analysis: PaperAnalysis): PaperAnalysis {
  if (analysis.overview === null) return analysis;
  const source = analysis.overview.objective.provenance.sourceAnchors[0];
  return {
    ...analysis,
    overview: {
      ...analysis.overview,
      methodSummary: [
        ...analysis.overview.methodSummary,
        {
          id: "analysis_text_second_method",
          text: "A second grounded method summary.",
          provenance: {
            sourceAnchors: [source],
            basis: "explicit_statement",
            confidence: 0.8
          }
        }
      ]
    },
    concepts: analysis.concepts.map((concept) =>
      concept.canonicalName === "Attention" ? { ...concept, aliases: ["Self-attention"] } : concept
    )
  };
}

function mockAnalysisRequests(options: MockAnalysisRequestOptions = {}) {
  const provider = new MockPaperAnalysisProvider();
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);

    if (url === "/api/papers/analyze") {
      expect(init?.method).toBe("POST");
      const request = JSON.parse(String(init?.body)) as
        | {
            mode: "full";
            source:
              | { kind: "raw_text"; text: string }
              | { kind: "extracted_document"; document: ExtractedDocument };
          }
        | {
            mode: "stage";
            stage: "overview" | "concepts" | "arguments";
            source:
              | { kind: "raw_text"; text: string }
              | { kind: "extracted_document"; document: ExtractedDocument };
          };
      const originalText =
        request.source.kind === "raw_text"
          ? request.source.text
          : request.source.document.pages
              .flatMap((page) => page.blocks)
              .map((block) => block.text)
              .join("\n");
      if (request.mode === "stage") {
        const patch = await provider.analyzeStage({ paper, originalText }, request.stage);
        return {
          ok: true,
          status: 200,
          json: async () => ({ kind: "stage", patch })
        };
      }

      let analysis = enrichAnalysis(await provider.analyze({ paper, originalText }));
      if (options.reverseArgumentNodes) {
        analysis = { ...analysis, argumentNodes: [...analysis.argumentNodes].reverse() };
      }
      if (options.failedArguments) {
        analysis = {
          ...analysis,
          argumentNodes: [],
          argumentRelations: [],
          annotations: analysis.annotations.filter(
            (annotation) => annotation.target.kind !== "argument"
          ),
          stageStatuses: analysis.stageStatuses.map((status) =>
            status.stage === "arguments"
              ? {
                  stage: "arguments",
                  status: "failed",
                  message: "Argument output could not be grounded.",
                  retryable: true
                }
              : status
          )
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ kind: "full", analysis })
      };
    }

    throw new Error(`Unhandled fetch: ${url}`);
  });

  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function renderAnalyzedPaper(options: MockAnalysisRequestOptions = {}) {
  const fetchMock = mockAnalysisRequests(options);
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

    expect(screen.getByRole("tab", { name: "Paste text" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    expect(screen.getByRole("tab", { name: "Upload PDF" })).toHaveAttribute(
      "aria-selected",
      "false"
    );
    expect(screen.getByRole("button", { name: "Analyze paper" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Load sample paper" })).toBeEnabled();
    expect(screen.getByText("Understand the paper. Capture how you learned it.")).toBeTruthy();
    expect(
      screen.getByText(
        "If this PaperLadder instance uses DeepSeek, submitting sends the pasted paper text to DeepSeek for analysis. API credentials remain on the server."
      )
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "arXiv support coming soon" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "DOI support coming soon" })).toBeDisabled();

    expect(screen.queryByText(/Build ladder/i)).toBeNull();
    expect(screen.queryByText(/familiarity/i)).toBeNull();
    expect(screen.queryByText(/tutor/i)).toBeNull();
    expect(screen.queryByText(/review cards/i)).toBeNull();
  });

  it("composes the PDF controller into the import workspace", () => {
    render(<HomePage />);
    fireEvent.click(screen.getByRole("tab", { name: "Upload PDF" }));

    expect(screen.getByLabelText("PDF file")).toHaveAttribute("accept", ".pdf,application/pdf");
    expect(screen.getByRole("button", { name: "Upload and analyze PDF" })).toBeEnabled();
    expect(screen.getByLabelText("Paste paper text")).not.toBeVisible();
  });

  it("extracts a PDF, analyzes the extracted document, and opens the reader", async () => {
    const extractionRequests = mockExtractionRequests();
    const fetchMock = mockAnalysisRequests();
    const file = new File(["pdf"], "uploaded.pdf", { type: "application/pdf" });
    render(<HomePage />);

    fireEvent.click(screen.getByRole("tab", { name: "Upload PDF" }));
    fireEvent.change(screen.getByLabelText("PDF file"), { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: "Upload and analyze PDF" }));

    await waitFor(() => expect(extractionRequests).toHaveLength(1));
    expect(extractionRequests[0].method).toBe("POST");
    expect(extractionRequests[0].url).toBe("/api/papers/extract");
    expect(Array.from((extractionRequests[0].body as FormData).entries())).toEqual([
      ["file", file]
    ]);

    await act(async () => {
      extractionRequests[0].upload.dispatchEvent(new Event("load"));
      extractionRequests[0].complete(extractedDocument);
    });

    expect(await screen.findByRole("article", { name: "Paper reader" })).toBeVisible();
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      mode: "full",
      source: { kind: "extracted_document", document: extractedDocument }
    });
  });

  it("renders and announces Validating before validation and preserves upload history on OCR failure", async () => {
    const paint = mockPaintFrames();
    const extractionRequests = mockExtractionRequests();
    const file = new File(["pdf"], "failed.pdf", { type: "application/pdf" });
    const { container } = render(<HomePage />);

    fireEvent.click(screen.getByRole("tab", { name: "Upload PDF" }));
    fireEvent.change(screen.getByLabelText("PDF file"), { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: "Upload and analyze PDF" }));

    expect(screen.getByRole("status")).toHaveTextContent("Validating is in progress.");
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    expect(extractionRequests).toHaveLength(0);
    expect(paint.pending()).toBe(1);

    await paint.crossBoundary();
    expect(extractionRequests).toHaveLength(1);
    expect(screen.getByRole("status")).toHaveTextContent("Uploading PDF is in progress.");

    act(() => extractionRequests[0].upload.dispatchEvent(new Event("load")));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Extracting text with OCR is in progress."
    );
    act(() => extractionRequests[0].fail(504, "PROVIDER_TIMEOUT", true));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "PDF extraction timed out. Try again."
    );
    expect(screen.getByRole("status")).toHaveTextContent("Import stopped.");
    expect(container.querySelector('[data-state="active"]')).toBeNull();
    expect(screen.getByText("Validating").closest("li")).toHaveAttribute("data-state", "complete");
    expect(screen.getByText("Uploading PDF").closest("li")).toHaveAttribute(
      "data-state",
      "complete"
    );
    expect(screen.getByText("Extracting text with OCR").closest("li")).toHaveAttribute(
      "data-state",
      "pending"
    );
  });

  it("renders and announces Ready before navigating to the reader", async () => {
    const paint = mockPaintFrames();
    const extractionRequests = mockExtractionRequests();
    mockAnalysisRequests();
    const file = new File(["pdf"], "uploaded.pdf", { type: "application/pdf" });
    render(<HomePage />);

    fireEvent.click(screen.getByRole("tab", { name: "Upload PDF" }));
    fireEvent.change(screen.getByLabelText("PDF file"), { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: "Upload and analyze PDF" }));
    await paint.crossBoundary();

    await act(async () => {
      extractionRequests[0].upload.dispatchEvent(new Event("load"));
      extractionRequests[0].complete(extractedDocument);
      await Promise.resolve();
    });

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Import ready."));
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    expect(screen.getByText("Ready").closest("li")).toHaveAttribute("data-state", "complete");
    expect(screen.queryByRole("article", { name: "Paper reader" })).toBeNull();
    expect(paint.pending()).toBe(1);

    await paint.crossBoundary();
    expect(await screen.findByRole("article", { name: "Paper reader" })).toBeVisible();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("retains metadata and completed OCR phases after a non-retryable analysis failure", async () => {
    const paint = mockPaintFrames();
    const extractionRequests = mockExtractionRequests();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          {
            error: {
              code: "PAPER_TOO_LARGE",
              message: "private server marker",
              retryable: false
            }
          },
          { status: 413 }
        )
      )
    );
    const file = new File([new Uint8Array(1024)], "retained.pdf", {
      type: "application/pdf"
    });
    const { container } = render(<HomePage />);

    fireEvent.click(screen.getByRole("tab", { name: "Upload PDF" }));
    fireEvent.change(screen.getByLabelText("PDF file"), { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: "Upload and analyze PDF" }));
    await paint.crossBoundary();
    await act(async () => {
      extractionRequests[0].upload.dispatchEvent(new Event("load"));
      extractionRequests[0].complete(extractedDocument);
      await Promise.resolve();
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The paper exceeds the maximum analysis input size."
    );
    expect(screen.getByRole("alert")).toHaveAttribute("data-error-code", "PAPER_TOO_LARGE");
    expect(screen.getByText("retained.pdf")).toBeVisible();
    expect(screen.getByText("1 KB")).toBeVisible();
    expect(screen.getByText("1 page")).toBeVisible();
    expect(container.querySelectorAll('[data-state="complete"]')).toHaveLength(3);
    expect(container.querySelector('[data-state="active"]')).toBeNull();
    expect(screen.getByText("Analyzing paper").closest("li")).toHaveAttribute(
      "data-state",
      "pending"
    );
    expect(screen.getByRole("button", { name: "Choose a different PDF" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Choose PDF" })).toBeEnabled();
  });

  it("renders the three workspace landmarks after successful analysis", async () => {
    const fetchMock = await renderAnalyzedPaper();

    expect(screen.getByRole("navigation", { name: "Paper navigation" })).toBeTruthy();
    expect(screen.getByRole("article", { name: "Paper reader" })).toBeTruthy();
    expect(screen.getByRole("complementary", { name: "Paper analysis" })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText("mock · deterministic-fixture-v1")).toBeVisible();
  });

  it("shows the automatic overview before any inquiry with accessible analysis tabs", async () => {
    await renderAnalyzedPaper();

    expect(screen.getByText("What problem does the paper address in Method?")).toBeTruthy();
    expect(
      screen.getByText(
        "The paper's primary contribution is introduced by: Attention removes recurrence."
      )
    ).toBeTruthy();
    expect(screen.getByText("A second grounded method summary.")).toBeVisible();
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

  it("renders the flat argument outline without inquiry and keeps source and inquiry actions explicit", async () => {
    await renderAnalyzedPaper();
    fireEvent.click(screen.getByRole("tab", { name: "Arguments" }));

    const panel = screen.getByRole("tabpanel", { name: "Arguments" });
    expect(panel.querySelectorAll(".argument-node")).toHaveLength(2);
    expect(within(panel).getByRole("heading", { name: "Evidence" })).toBeTruthy();
    fireEvent.click(
      within(panel).getByRole("button", { name: /Show relations for Evidence \(argument_/ })
    );
    expect(within(panel).getByRole("button", { name: "Evidence SUPPORTS Claim" })).toBeVisible();
    expect(within(panel).getByText("The cited evidence supports the central claim.")).toBeVisible();
    expect(screen.queryByText("Inquiry")).toBeNull();

    const centralClaim = within(panel)
      .getByRole("heading", { name: "Claim" })
      .closest(".argument-node-card");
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

  it("renders reversed provider arguments in canonical document order", async () => {
    await renderAnalyzedPaper({ reverseArgumentNodes: true });
    fireEvent.click(screen.getByRole("tab", { name: "Arguments" }));

    const panel = screen.getByRole("tabpanel", { name: "Arguments" });
    expect(
      [...panel.querySelectorAll(".argument-node-card > p")].map((item) => item.textContent)
    ).toEqual(["Attention removes recurrence.", "Parallel training provides supporting evidence."]);
  });

  it("starts argument relation inquiries only from the explicit relation action", async () => {
    await renderAnalyzedPaper();
    fireEvent.click(screen.getByRole("tab", { name: "Arguments" }));

    fireEvent.click(
      screen.getByRole("button", { name: /Show relations for Evidence \(argument_/ })
    );
    expect(screen.queryByText("Inquiry")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Evidence SUPPORTS Claim" }));
    expect(await screen.findByText("Inquiry")).toBeTruthy();
  });

  it("shows categorized concepts and starts exploration explicitly", async () => {
    await renderAnalyzedPaper();
    fireEvent.click(screen.getByRole("tab", { name: "Concepts" }));

    const panel = screen.getByRole("tabpanel", { name: "Concepts" });
    for (const category of [
      "Core concepts",
      "Methods",
      "Mathematical concepts",
      "Metrics",
      "Datasets",
      "Experimental concepts",
      "Other"
    ]) {
      expect(within(panel).getByRole("heading", { name: category })).toBeTruthy();
    }
    expect(
      within(panel).getByText("A paper-specific mechanism discussed in the supplied source.")
    ).toBeTruthy();
    expect(within(panel).getByText("Results")).toBeTruthy();
    expect(within(panel).getByText("High importance")).toBeTruthy();
    expect(within(panel).getByText("Self-attention")).toBeTruthy();
    expect(within(panel).getByText("Model inference")).toBeTruthy();
    fireEvent.click(within(panel).getByRole("button", { name: "Explore Attention" }));
    expect(await screen.findByText("Inquiry")).toBeTruthy();
  });

  it("keeps successful analysis usable and retries only a failed retryable stage", async () => {
    const fetchMock = mockAnalysisRequests({ failedArguments: true });
    render(<HomePage />);
    fireEvent.click(screen.getByRole("button", { name: "Load sample paper" }));
    const paperText = (screen.getByLabelText("Paste paper text") as HTMLTextAreaElement).value;
    fireEvent.click(screen.getByRole("button", { name: "Analyze paper" }));

    expect(await screen.findByText("A second grounded method summary.")).toBeVisible();
    fireEvent.click(screen.getByRole("tab", { name: "Concepts" }));
    expect(
      screen.getByText("A paper-specific mechanism discussed in the supplied source.")
    ).toBeVisible();

    fireEvent.click(screen.getByRole("tab", { name: "Arguments" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Argument output could not be grounded.");
    fireEvent.click(screen.getByRole("button", { name: "Retry Arguments" }));

    expect(await screen.findByRole("heading", { name: "Claim" })).toBeVisible();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const requests = fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
    expect(requests).toEqual([
      { mode: "full", source: { kind: "raw_text", text: paperText } },
      {
        mode: "stage",
        source: { kind: "raw_text", text: paperText },
        stage: "arguments"
      }
    ]);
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

    fireEvent.click(screen.getByRole("button", { name: /Results.*1 concepts.*0 claims/i }));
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
      screen.getByRole("heading", { name: "Claim" }).closest(".analysis-card")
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
