import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { MAX_PDF_BYTES, preflightPdf } from "../pdfPreflight";

async function createPdf(pageCount = 1): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  for (let page = 0; page < pageCount; page += 1) {
    document.addPage();
  }
  return document.save();
}

function toAsciiBytes(value: string): Uint8Array {
  return Uint8Array.from(value, (character) => character.charCodeAt(0));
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
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Encrypt 4 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return toAsciiBytes(pdf);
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

describe("preflightPdf", () => {
  it("accepts a valid one-page PDF", async () => {
    const bytes = await createPdf();

    await expect(preflightPdf(inputFor(bytes))).resolves.toEqual({ pageCount: 1 });
  });

  it("rejects a non-PDF MIME type", async () => {
    const bytes = await createPdf();

    await expect(preflightPdf(inputFor(bytes, { mimeType: "text/plain" }))).rejects.toMatchObject({
      code: "UNSUPPORTED_FILE_TYPE",
      retryable: false
    });
  });

  it("rejects files above the declared size limit", async () => {
    const bytes = await createPdf();

    await expect(preflightPdf(inputFor(bytes, { size: MAX_PDF_BYTES + 1 }))).rejects.toMatchObject({
      code: "FILE_TOO_LARGE",
      retryable: false
    });
  });

  it("rejects oversized bytes when the declared size is small", async () => {
    const bytes = new Uint8Array([37, 80, 68, 70, 45]);
    Object.defineProperty(bytes, "byteLength", {
      value: MAX_PDF_BYTES + 1
    });

    await expect(preflightPdf(inputFor(bytes, { size: 5 }))).rejects.toMatchObject({
      code: "FILE_TOO_LARGE",
      retryable: false
    });
  });

  it("rejects bytes without a PDF signature in the first 1024 bytes", async () => {
    const bytes = new Uint8Array(1025);

    await expect(preflightPdf(inputFor(bytes))).rejects.toMatchObject({
      code: "CORRUPT_PDF",
      retryable: false
    });
  });

  it("rejects an encrypted PDF", async () => {
    const bytes = createEncryptedPdf();
    const encryptedDocument = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false
    });

    expect(encryptedDocument.isEncrypted).toBe(true);

    await expect(preflightPdf(inputFor(bytes))).rejects.toMatchObject({
      code: "ENCRYPTED_PDF",
      retryable: false
    });
  });

  it("rejects a corrupt PDF without exposing parser text", async () => {
    const bytes = toAsciiBytes("%PDF-1.7\nnot a valid PDF");

    await expect(preflightPdf(inputFor(bytes))).rejects.toMatchObject({
      code: "CORRUPT_PDF",
      retryable: false
    });
  });

  it("rejects a PDF with more than 100 pages", async () => {
    const bytes = await createPdf(101);

    await expect(preflightPdf(inputFor(bytes))).rejects.toMatchObject({
      code: "TOO_MANY_PAGES",
      retryable: false
    });
  });
});
