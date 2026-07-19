import { describe, expect, it } from "vitest";
import { mapMistralOcrResponse } from "../mistralOcrResponseMapper";
import { mistralOcrResponseSchema } from "../mistralOcrSchemas";

const fullResponse = {
  model: "mistral-ocr-4-0",
  document_annotation: "private document annotation",
  pages: [
    {
      index: 1,
      markdown: "Second page fallback",
      images: [{ image_base64: "provider-image" }],
      tables: [{ markdown: "| hidden |" }],
      file_id: "private-file-id",
      url: "https://private.example/response",
      unknown_provider_field: { private: true },
      blocks: [
        { type: "code", content: "const answer = 42;", confidence: 0.8 },
        { type: "signature", content: "A. Author" }
      ]
    },
    {
      index: 0,
      markdown: "First page fallback",
      dimensions: { width: 100, height: 200 },
      blocks: [
        { type: "title", content: "A title", bbox: { x: 1 } },
        { type: "text", content: "A paragraph", confidence: 0.99 },
        { type: "list", content: "- first\n- second" },
        { type: "table", content: "| heading |\n| --- |\n| value |" },
        { type: "equation", content: "E = mc²" },
        { type: "caption", content: "Figure 1." },
        { type: "references", content: "[1] Reference" },
        { type: "aside_text", content: "An aside" },
        { type: "image", content: "Diagram" },
        { type: "header", content: "Running header" },
        { type: "footer", content: "Page 1" },
        { type: "future_provider_block", content: "Unrecognized" }
      ]
    }
  ]
};

describe("mapMistralOcrResponse", () => {
  it("strips unknown provider fields from OCR blocks before mapping", () => {
    const parsed = mistralOcrResponseSchema.parse({
      model: "mistral-ocr-4-0",
      pages: [
        {
          index: 0,
          markdown: "A page",
          blocks: [
            {
              type: "text",
              content: "A paragraph",
              confidence: 0.9,
              bbox: { x: 1, y: 2 },
              provider_only: "do not retain"
            }
          ]
        }
      ]
    });

    expect(parsed.pages[0]?.blocks?.[0]).toEqual({
      type: "text",
      content: "A paragraph",
      confidence: 0.9
    });
  });

  it("sorts pages, maps supported block types, and redacts provider-only fields", () => {
    const mapped = mapMistralOcrResponse(fullResponse, {
      fileName: "paper.pdf",
      mimeType: "application/pdf"
    });

    expect(mapped).toEqual({
      fileName: "paper.pdf",
      mimeType: "application/pdf",
      pageCount: 2,
      pages: [
        {
          pageNumber: 1,
          blocks: [
            { kind: "title", text: "A title" },
            { kind: "text", text: "A paragraph", confidence: 0.99 },
            { kind: "list", text: "- first\n- second" },
            { kind: "text", text: "| heading |\n| --- |\n| value |" },
            { kind: "formula", text: "E = mc²" },
            { kind: "caption", text: "Figure 1." },
            { kind: "reference", text: "[1] Reference" },
            { kind: "text", text: "An aside" }
          ]
        },
        {
          pageNumber: 2,
          blocks: [{ kind: "text", text: "const answer = 42;", confidence: 0.8 }]
        }
      ],
      warnings: [
        {
          code: "UNSUPPORTED_BLOCK_SKIPPED",
          message: "A non-text OCR block was skipped.",
          pageNumber: 1
        },
        {
          code: "UNSUPPORTED_BLOCK_SKIPPED",
          message: "A non-text OCR block was skipped.",
          pageNumber: 1
        },
        {
          code: "UNSUPPORTED_BLOCK_SKIPPED",
          message: "A non-text OCR block was skipped.",
          pageNumber: 1
        },
        {
          code: "UNSUPPORTED_BLOCK_SKIPPED",
          message: "A non-text OCR block was skipped.",
          pageNumber: 1
        },
        {
          code: "UNSUPPORTED_BLOCK_SKIPPED",
          message: "A non-text OCR block was skipped.",
          pageNumber: 2
        }
      ]
    });

    const serialized = JSON.stringify(mapped);
    for (const forbidden of [
      "file_id",
      "private-file-id",
      "private.example",
      "images",
      "tables",
      "bbox",
      "dimensions",
      "document_annotation",
      "unknown_provider_field"
    ]) {
      expect(serialized).not.toContain(forbidden);
    }
  });

  it("falls back to page markdown when structured blocks are empty or absent", () => {
    const mapped = mapMistralOcrResponse(
      {
        model: "mistral-ocr-4-0",
        pages: [
          { index: 1, markdown: "Second page", blocks: [] },
          { index: 0, markdown: "First page" },
          { index: 2, markdown: "Third page", blocks: null }
        ]
      },
      { fileName: "paper.pdf", mimeType: "application/pdf" }
    );

    expect(mapped.pages).toEqual([
      { pageNumber: 1, blocks: [{ kind: "text", text: "First page" }] },
      { pageNumber: 2, blocks: [{ kind: "text", text: "Second page" }] },
      { pageNumber: 3, blocks: [{ kind: "text", text: "Third page" }] }
    ]);
    expect(mapped.warnings).toEqual([
      {
        code: "STRUCTURE_UNCERTAIN",
        message: "OCR returned page Markdown without structured blocks.",
        pageNumber: 1
      },
      {
        code: "STRUCTURE_UNCERTAIN",
        message: "OCR returned page Markdown without structured blocks.",
        pageNumber: 2
      },
      {
        code: "STRUCTURE_UNCERTAIN",
        message: "OCR returned page Markdown without structured blocks.",
        pageNumber: 3
      }
    ]);
  });

  it("rejects an all-empty OCR document without exposing provider data", () => {
    const privateMarker = "private-empty-provider-value";
    const error = (() => {
      try {
        mapMistralOcrResponse(
          {
            model: "mistral-ocr-4-0",
            pages: [
              {
                index: 0,
                markdown: "",
                blocks: [{ type: "text", content: "" }],
                provider_detail: privateMarker
              }
            ]
          },
          { fileName: "paper.pdf", mimeType: "application/pdf" }
        );
      } catch (caught) {
        return caught;
      }
      throw new Error("Expected mapping to fail.");
    })();

    expect(error).toMatchObject({ code: "EMPTY_DOCUMENT", retryable: true });
    expect(JSON.stringify(error)).not.toContain(privateMarker);
  });
});
