import { describe, expect, it } from "vitest";
import { MAX_PDF_PAGES } from "../types";
import { documentExtractionSourceSchema, extractedDocumentSchema } from "../schemas";

const validDocument = {
  fileName: "paper.pdf",
  mimeType: "application/pdf",
  pageCount: 1,
  pages: [
    {
      pageNumber: 1,
      blocks: [{ kind: "title", text: "A paper", confidence: 0.99 }]
    }
  ],
  warnings: [],
  metadata: {
    provider: "provider",
    model: "model",
    durationMs: 120
  }
};

describe("extractedDocumentSchema", () => {
  it("accepts a strict serializable document with one-based page numbers", () => {
    expect(extractedDocumentSchema.safeParse(validDocument).success).toBe(true);
  });

  it("rejects provider-only fields and inconsistent page metadata", () => {
    expect(
      extractedDocumentSchema.safeParse({
        ...validDocument,
        providerResponse: { id: "provider-internal" }
      }).success
    ).toBe(false);

    expect(
      extractedDocumentSchema.safeParse({
        ...validDocument,
        pageCount: 2,
        pages: [{ ...validDocument.pages[0], pageNumber: 0 }]
      }).success
    ).toBe(false);
  });

  it("rejects duplicate page numbers", () => {
    expect(
      extractedDocumentSchema.safeParse({
        ...validDocument,
        pageCount: 2,
        pages: [validDocument.pages[0], { ...validDocument.pages[0], blocks: [] }]
      }).success
    ).toBe(false);
  });

  it("rejects shifted page numbering instead of accepting any unique positive numbers", () => {
    expect(
      extractedDocumentSchema.safeParse({
        ...validDocument,
        pageCount: 2,
        pages: [
          { ...validDocument.pages[0], pageNumber: 2 },
          { ...validDocument.pages[0], pageNumber: 3 }
        ]
      }).success
    ).toBe(false);
  });

  it("rejects provider-neutral output above the PDF page limit", () => {
    expect(
      extractedDocumentSchema.safeParse({
        ...validDocument,
        pageCount: MAX_PDF_PAGES + 1,
        pages: Array.from({ length: MAX_PDF_PAGES + 1 }, (_, index) => ({
          pageNumber: index + 1,
          blocks: [{ kind: "text", text: `Readable page ${index + 1}` }]
        }))
      }).success
    ).toBe(false);
  });

  it("allows an empty page when another page contains readable content", () => {
    expect(
      extractedDocumentSchema.safeParse({
        ...validDocument,
        pageCount: 2,
        pages: [
          { pageNumber: 1, blocks: [] },
          { pageNumber: 2, blocks: [{ kind: "text", text: "Readable content" }] }
        ]
      }).success
    ).toBe(true);
  });

  it("rejects documents whose blocks are globally blank", () => {
    expect(
      extractedDocumentSchema.safeParse({
        ...validDocument,
        pageCount: 2,
        pages: [
          { pageNumber: 1, blocks: [] },
          { pageNumber: 2, blocks: [{ kind: "text", text: " \n\t " }] }
        ]
      }).success
    ).toBe(false);
  });

  it("rejects infinite block confidence", () => {
    expect(
      extractedDocumentSchema.safeParse({
        ...validDocument,
        pages: [
          {
            ...validDocument.pages[0],
            blocks: [
              {
                ...validDocument.pages[0].blocks[0],
                confidence: Number.POSITIVE_INFINITY
              }
            ]
          }
        ]
      }).success
    ).toBe(false);
  });

  it("rejects infinite metadata duration", () => {
    expect(
      extractedDocumentSchema.safeParse({
        ...validDocument,
        metadata: { ...validDocument.metadata, durationMs: Number.POSITIVE_INFINITY }
      }).success
    ).toBe(false);
  });
});

describe("documentExtractionSourceSchema", () => {
  it("validates byte-source metadata without serializing its bytes", () => {
    const bytes = new Uint8Array([37, 80, 68, 70, 45]);
    const source = {
      kind: "bytes",
      fileName: "paper.pdf",
      mimeType: "application/pdf",
      bytes
    };

    const result = documentExtractionSourceSchema.safeParse(source);

    expect(result.success).toBe(true);
    if (!result.success || result.data.kind !== "bytes") {
      throw new Error("Expected a validated byte source.");
    }
    expect(result.data.bytes).toBe(bytes);
  });

  it("validates URL-source metadata", () => {
    expect(
      documentExtractionSourceSchema.safeParse({
        kind: "url",
        fileName: "paper.pdf",
        mimeType: "application/pdf",
        url: "https://storage.example.com/papers/paper.pdf"
      }).success
    ).toBe(true);

    expect(
      documentExtractionSourceSchema.safeParse({
        kind: "url",
        fileName: "paper.pdf",
        mimeType: "application/pdf",
        url: "not a URL"
      }).success
    ).toBe(false);
  });
});
