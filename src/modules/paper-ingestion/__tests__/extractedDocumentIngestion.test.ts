import { describe, expect, it, vi } from "vitest";
import { extractedDocumentSchema } from "@/modules/document-extraction/schemas";
import { ExtractedDocumentIngestionService } from "../extractedDocumentIngestionService";
import { ingestPaperAnalysisSource, paperAnalysisSourceSchema } from "../analysisSource";
import { RawTextIngestionService } from "../rawTextIngestionService";

const extractedDocument = extractedDocumentSchema.parse({
  fileName: "grounded-retrieval.pdf",
  mimeType: "application/pdf",
  pageCount: 2,
  pages: [
    {
      pageNumber: 2,
      blocks: [
        { kind: "title", text: "1 Introduction" },
        { kind: "text", text: "Retrieval systems should cite their evidence." },
        { kind: "formula", text: "score(q, d) = q · d" },
        { kind: "caption", text: "Figure 1: Retrieval architecture." },
        { kind: "reference", text: "[1] A synthetic reference." }
      ]
    },
    {
      pageNumber: 1,
      blocks: [
        { kind: "title", text: "Grounded Retrieval" },
        { kind: "title", text: "Abstract" },
        { kind: "list", text: "We study grounded retrieval with explicit citations." }
      ]
    }
  ],
  warnings: [],
  metadata: { provider: "test", model: "test-model", durationMs: 20 }
});

describe("extracted document ingestion", () => {
  it("maps extracted page blocks deterministically with page provenance", async () => {
    const service = new ExtractedDocumentIngestionService();
    const firstPaper = await service.ingest(extractedDocument);
    const secondPaper = await service.ingest(extractedDocument);

    expect(secondPaper.id).toBe(firstPaper.id);
    expect(secondPaper.sections.map((section) => section.id)).toEqual(
      firstPaper.sections.map((section) => section.id)
    );
    expect(secondPaper.blocks.map((block) => block.id)).toEqual(
      firstPaper.blocks.map((block) => block.id)
    );
    expect(firstPaper.title).toBe("Grounded Retrieval");
    expect(firstPaper.sections.map((section) => section.title)).toEqual([
      "Body",
      "Abstract",
      "Introduction"
    ]);
    expect(
      firstPaper.blocks.map(({ kind, text, pageNumber }) => ({ kind, text, pageNumber }))
    ).toEqual([
      { kind: "heading", text: "Grounded Retrieval", pageNumber: 1 },
      { kind: "heading", text: "Abstract", pageNumber: 1 },
      {
        kind: "abstract",
        text: "We study grounded retrieval with explicit citations.",
        pageNumber: 1
      },
      { kind: "heading", text: "1 Introduction", pageNumber: 2 },
      {
        kind: "paragraph",
        text: "Retrieval systems should cite their evidence.",
        pageNumber: 2
      },
      { kind: "formula", text: "score(q, d) = q · d", pageNumber: 2 },
      { kind: "figure_caption", text: "Figure 1: Retrieval architecture.", pageNumber: 2 },
      { kind: "reference", text: "[1] A synthetic reference.", pageNumber: 2 }
    ]);
  });

  it("falls back to the PDF filename and a logical section when no title or heading exists", async () => {
    const paper = await new ExtractedDocumentIngestionService().ingest(
      extractedDocumentSchema.parse({
        fileName: "unstructured-paper.pdf",
        mimeType: "application/pdf",
        pageCount: 1,
        pages: [
          {
            pageNumber: 1,
            blocks: [{ kind: "text", text: "One uninterrupted research paragraph." }]
          }
        ],
        warnings: [],
        metadata: { provider: "test", model: "test-model", durationMs: 1 }
      })
    );

    expect(paper.title).toBe("unstructured-paper");
    expect(paper.sections).toHaveLength(1);
    expect(paper.parseWarnings.map((warning) => warning.code)).toContain("FALLBACK_SECTION");
  });

  it("creates analysis-ready text in page and block order without page separator content", async () => {
    const result = await ingestPaperAnalysisSource(
      paperAnalysisSourceSchema.parse({ kind: "extracted_document", document: extractedDocument }),
      {
        rawText: { ingest: async () => Promise.reject(new Error("raw text must not be selected")) },
        extractedDocument: new ExtractedDocumentIngestionService()
      }
    );

    expect(result.originalText).toBe(
      [
        "Grounded Retrieval",
        "Abstract",
        "We study grounded retrieval with explicit citations.",
        "1 Introduction",
        "Retrieval systems should cite their evidence.",
        "score(q, d) = q · d",
        "Figure 1: Retrieval architecture.",
        "[1] A synthetic reference."
      ].join("\n")
    );
    expect(result.originalText).not.toContain("Page 1");
  });

  it("delegates raw analysis sources to raw-text ingestion without changing their original text", async () => {
    const source = paperAnalysisSourceSchema.parse({
      kind: "raw_text",
      text: "  A sufficiently long raw research paper text for ingestion.  "
    });
    if (source.kind !== "raw_text") throw new Error("Expected a raw-text analysis source.");
    const rawText = new RawTextIngestionService();
    const expectedPaper = await rawText.ingest(source);
    const ingest = vi.spyOn(rawText, "ingest");

    const result = await ingestPaperAnalysisSource(source, {
      rawText,
      extractedDocument: new ExtractedDocumentIngestionService()
    });

    expect(ingest).toHaveBeenCalledOnce();
    expect(ingest).toHaveBeenCalledWith(source);
    expect(result.originalText).toBe(source.text);
    expect(result.paper).toEqual({ ...expectedPaper, createdAt: expect.any(String) });
  });
});
