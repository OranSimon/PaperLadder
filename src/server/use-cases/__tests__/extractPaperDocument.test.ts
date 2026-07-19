import { PDFDocument } from "pdf-lib";
import { describe, expect, it, vi } from "vitest";
import { DocumentExtractionError } from "@/modules/document-extraction/errors";
import { MockDocumentExtractionProvider } from "@/modules/document-extraction/mockDocumentExtractionProvider";
import type {
  DocumentExtractionProvider,
  DocumentExtractionSource,
  ExtractedDocument
} from "@/modules/document-extraction/types";
import { extractPaperDocument } from "../extractPaperDocument";

async function createPdf(pageCount = 1): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  for (let page = 0; page < pageCount; page += 1) document.addPage();
  return document.save();
}

function inputFor(bytes: Uint8Array, overrides = {}) {
  return {
    fileName: "paper.pdf",
    mimeType: "application/pdf",
    size: bytes.byteLength,
    bytes,
    ...overrides
  };
}

function extractedDocument(source: DocumentExtractionSource): ExtractedDocument {
  return {
    fileName: source.fileName,
    mimeType: source.mimeType,
    pageCount: 1,
    pages: [{ pageNumber: 1, blocks: [{ kind: "text", text: "Extracted paper text." }] }],
    warnings: [],
    metadata: { provider: "test", model: "test-model", durationMs: 0 }
  };
}

function createEncryptedPdf(): Uint8Array {
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 1 1] >>\nendobj\n",
    "4 0 obj\n<< /Filter /Standard /V 1 /R 2 /Length 40 /O <0000000000000000000000000000000000000000000000000000000000000000> /U <0000000000000000000000000000000000000000000000000000000000000000> /P -4 >>\nendobj\n"
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (const object of objects) {
    offsets.push(pdf.length);
    pdf += object;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Encrypt 4 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Uint8Array.from(pdf, (character) => character.charCodeAt(0));
}

describe("extractPaperDocument", () => {
  it("preflights the PDF before passing its bytes to the provider", async () => {
    const bytes = await createPdf();
    const provider = {
      extract: vi.fn(async (source: DocumentExtractionSource) => extractedDocument(source))
    } satisfies DocumentExtractionProvider;

    await expect(extractPaperDocument(inputFor(bytes), { provider })).resolves.toMatchObject({
      fileName: "paper.pdf",
      metadata: { provider: "test" }
    });
    expect(provider.extract).toHaveBeenCalledWith({
      kind: "bytes",
      fileName: "paper.pdf",
      mimeType: "application/pdf",
      bytes
    });
  });

  it.each([
    ["unsupported", new Uint8Array([37, 80, 68, 70, 45]), { mimeType: "text/plain" }],
    ["corrupt", new Uint8Array([37, 80, 68, 70, 45]), {}],
    ["encrypted", createEncryptedPdf(), {}],
    ["oversized", new Uint8Array([37, 80, 68, 70, 45]), { size: 50 * 1024 * 1024 + 1 }]
  ])("does not invoke OCR for a %s PDF", async (_kind, bytes, overrides) => {
    const provider = { extract: vi.fn() } satisfies DocumentExtractionProvider;

    await expect(
      extractPaperDocument(inputFor(bytes, overrides), { provider })
    ).rejects.toBeInstanceOf(DocumentExtractionError);
    expect(provider.extract).not.toHaveBeenCalled();
  });

  it("does not invoke OCR for a PDF over the page limit", async () => {
    const provider = { extract: vi.fn() } satisfies DocumentExtractionProvider;

    await expect(
      extractPaperDocument(inputFor(await createPdf(101)), { provider })
    ).rejects.toMatchObject({
      code: "TOO_MANY_PAGES"
    });
    expect(provider.extract).not.toHaveBeenCalled();
  });

  it("rejects provider output that violates the extracted-document schema", async () => {
    const bytes = await createPdf();
    const provider = {
      extract: vi.fn(
        async () => ({ fileName: "paper.pdf", rawResponse: "private response" }) as never
      )
    } satisfies DocumentExtractionProvider;

    await expect(extractPaperDocument(inputFor(bytes), { provider })).rejects.toMatchObject({
      code: "SCHEMA_VALIDATION",
      retryable: false
    });
  });

  it("rejects provider output whose page count omits a preflighted PDF page", async () => {
    const bytes = await createPdf(2);
    const provider = {
      extract: vi.fn(async (source: DocumentExtractionSource) => extractedDocument(source))
    } satisfies DocumentExtractionProvider;

    await expect(extractPaperDocument(inputFor(bytes), { provider })).rejects.toMatchObject({
      code: "SCHEMA_VALIDATION",
      retryable: false,
      message: "The document extraction provider returned an invalid document."
    });
  });

  it("uses a deterministic two-page mock document with paper-like content", async () => {
    const bytes = await createPdf(2);
    const provider = new MockDocumentExtractionProvider();

    const document = await extractPaperDocument(inputFor(bytes), { provider });

    expect(document.pageCount).toBe(2);
    expect(document.pages.flatMap((page) => page.blocks.map((block) => block.kind))).toEqual(
      expect.arrayContaining(["title", "text", "formula", "caption", "reference"])
    );
    expect(document.metadata).toEqual({
      provider: "mock",
      model: "deterministic-fixture-v1",
      durationMs: 0
    });
  });
});
