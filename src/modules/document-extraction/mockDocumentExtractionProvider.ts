import { PDFDocument } from "pdf-lib";
import { extractedDocumentSchema } from "./schemas";
import type {
  DocumentExtractionProvider,
  DocumentExtractionSource,
  ExtractedDocument
} from "./types";

const MOCK_MODEL = "deterministic-fixture-v1";

function blocksForPage(pageNumber: number): ExtractedDocument["pages"][number]["blocks"] {
  if (pageNumber === 1) {
    return [
      { kind: "title", text: "A Deterministic Paper Fixture" },
      {
        kind: "text",
        text: "This mock extraction provides stable paper-like content without making network requests."
      },
      { kind: "formula", text: "E = mc²" }
    ];
  }
  if (pageNumber === 2) {
    return [
      { kind: "caption", text: "Figure 1. A deterministic extraction pipeline." },
      {
        kind: "reference",
        text: "[1] PaperLadder Team. Deterministic PDF Extraction Fixtures. 2026."
      }
    ];
  }
  return [{ kind: "text", text: `Deterministic extracted text for page ${pageNumber}.` }];
}

export class MockDocumentExtractionProvider implements DocumentExtractionProvider {
  async extract(source: DocumentExtractionSource): Promise<ExtractedDocument> {
    const pageCount =
      source.kind === "bytes"
        ? (
            await PDFDocument.load(source.bytes, { ignoreEncryption: true, updateMetadata: false })
          ).getPageCount()
        : 2;
    return extractedDocumentSchema.parse({
      fileName: source.fileName,
      mimeType: source.mimeType,
      pageCount,
      pages: Array.from({ length: pageCount }, (_, index) => ({
        pageNumber: index + 1,
        blocks: blocksForPage(index + 1)
      })),
      warnings: [],
      metadata: { provider: "mock", model: MOCK_MODEL, durationMs: 0 }
    });
  }
}
