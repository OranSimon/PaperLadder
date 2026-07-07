import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import HomePage from "./page";

describe("HomePage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("builds a concept ladder from paper text", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url === "/api/papers") {
        return {
          json: async () => ({
            paper: {
              id: "paper_1",
              title: "Generated Paper",
              abstract: "Study abstract",
              sections: [
                {
                  id: "section_1",
                  title: "Method",
                  paragraphs: ["Embeddings and similarity."],
                  sourceSpan: {
                    sectionId: "section_1",
                    paragraphIndex: 0,
                    startOffset: 0,
                    endOffset: 10
                  }
                }
              ],
              createdAt: "2026-01-01T00:00:00.000Z"
            }
          })
        };
      }

      if (url === "/api/concepts/extract") {
        return {
          json: async () => ({
            concepts: [
              {
                concept: {
                  id: "concept_1",
                  name: "Embeddings",
                  description: "Vector representations.",
                  sourceSpans: []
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

    render(<HomePage />);

    fireEvent.click(screen.getByRole("button", { name: "Build ladder" }));

    expect(await screen.findByText("Embeddings")).toBeTruthy();
    expect(screen.getByText("Loaded: Generated Paper")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("explains concepts, updates familiarity, and refreshes review cards", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url === "/api/papers") {
        return {
          json: async () => ({
            paper: {
              id: "paper_1",
              title: "Generated Paper",
              abstract: "Study abstract",
              sections: [
                {
                  id: "section_1",
                  title: "Method",
                  paragraphs: ["Embeddings and similarity."],
                  sourceSpan: {
                    sectionId: "section_1",
                    paragraphIndex: 0,
                    startOffset: 0,
                    endOffset: 10
                  }
                }
              ],
              createdAt: "2026-01-01T00:00:00.000Z"
            }
          })
        };
      }

      if (url === "/api/concepts/extract") {
        return {
          json: async () => ({
            concepts: [
              {
                concept: {
                  id: "concept_1",
                  name: "Embeddings",
                  description: "Vector representations.",
                  sourceSpans: []
                },
                state: null
              }
            ]
          })
        };
      }

      if (url === "/api/tutor/explain") {
        return {
          json: async () => ({
            explanation: {
              conceptId: "concept_1",
              title: "Embeddings",
              explanation: "Embeddings map tokens to vectors.",
              examples: ["Word vectors"],
              formulas: ["x · y"],
              childConcepts: []
            },
            childConcepts: [
              {
                concept: {
                  id: "concept_child_1",
                  name: "Vector space",
                  description: "A space of numeric dimensions.",
                  sourceSpans: []
                },
                state: null
              }
            ]
          })
        };
      }

      if (url === "/api/concepts/state") {
        return {
          json: async () => ({
            state: {
              userId: "demo-user",
              conceptId: "concept_1",
              state: "known",
              updatedAt: "2026-01-01T00:00:00.000Z"
            }
          })
        };
      }

      if (url === "/api/review") {
        return {
          json: async () => ({
            cards: [
              {
                id: "card_1",
                conceptId: "concept_1",
                type: "definition",
                prompt: "What are embeddings?",
                answer: "Vector representations.",
                dueAt: null
              }
            ]
          })
        };
      }

      throw new Error(`Unhandled fetch: ${url}`);
    });

    vi.stubGlobal("fetch", fetchMock);

    render(<HomePage />);

    fireEvent.click(screen.getByRole("button", { name: "Build ladder" }));
    expect(await screen.findByText("Embeddings")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Explain" }));
    expect(await screen.findByText("Embeddings map tokens to vectors.")).toBeTruthy();
    expect(screen.getByText("Vector space")).toBeTruthy();

    fireEvent.change(screen.getAllByRole("combobox")[0], { target: { value: "known" } });

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/concepts/state",
        expect.objectContaining({
          method: "POST"
        })
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(await screen.findByText("What are embeddings?")).toBeTruthy();
  });

  it("clears stale tutor and review state when rebuilding the ladder", async () => {
    let buildCount = 0;

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url === "/api/papers") {
        buildCount += 1;

        return {
          json: async () => ({
            paper: {
              id: `paper_${buildCount}`,
              title: buildCount === 1 ? "First Paper" : "Second Paper",
              abstract: "Study abstract",
              sections: [
                {
                  id: `section_${buildCount}`,
                  title: "Method",
                  paragraphs: ["Embeddings and similarity."],
                  sourceSpan: {
                    sectionId: `section_${buildCount}`,
                    paragraphIndex: 0,
                    startOffset: 0,
                    endOffset: 10
                  }
                }
              ],
              createdAt: "2026-01-01T00:00:00.000Z"
            }
          })
        };
      }

      if (url === "/api/concepts/extract") {
        return {
          json: async () => ({
            concepts: [
              {
                concept: {
                  id: buildCount === 1 ? "concept_1" : "concept_2",
                  name: buildCount === 1 ? "Embeddings" : "Cross entropy",
                  description: "Vector representations.",
                  sourceSpans: []
                },
                state: null
              }
            ]
          })
        };
      }

      if (url === "/api/tutor/explain") {
        return {
          json: async () => ({
            explanation: {
              conceptId: "concept_1",
              title: "Embeddings",
              explanation: "Embeddings map tokens to vectors.",
              examples: ["Word vectors"],
              formulas: ["x · y"],
              childConcepts: []
            },
            childConcepts: [
              {
                concept: {
                  id: "concept_child_1",
                  name: "Vector space",
                  description: "A space of numeric dimensions.",
                  sourceSpans: []
                },
                state: null
              }
            ]
          })
        };
      }

      if (url === "/api/review") {
        return {
          json: async () => ({
            cards: [
              {
                id: "card_1",
                conceptId: "concept_1",
                type: "definition",
                prompt: "What are embeddings?",
                answer: "Vector representations.",
                dueAt: null
              }
            ]
          })
        };
      }

      throw new Error(`Unhandled fetch: ${url}`);
    });

    vi.stubGlobal("fetch", fetchMock);

    render(<HomePage />);

    fireEvent.click(screen.getByRole("button", { name: "Build ladder" }));
    expect(await screen.findByText("Embeddings")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Explain" }));
    expect(await screen.findByText("Embeddings map tokens to vectors.")).toBeTruthy();
    expect(screen.getByText("Vector space")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(await screen.findByText("What are embeddings?")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Build ladder" }));

    await waitFor(() => {
      expect(screen.getByText("Cross entropy")).toBeTruthy();
    });

    expect(screen.queryByText("Embeddings map tokens to vectors.")).toBeNull();
    expect(screen.queryByText("Vector space")).toBeNull();
    expect(screen.queryByText("What are embeddings?")).toBeNull();
    expect(
      screen.getByText("Select Explain on a concept to see a targeted mock explanation.")
    ).toBeTruthy();
    expect(screen.getByText("No review cards yet.")).toBeTruthy();
  });
});
