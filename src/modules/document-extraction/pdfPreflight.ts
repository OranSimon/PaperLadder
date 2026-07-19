import { PDFDocument } from "pdf-lib";
import { DocumentExtractionError } from "./errors";
import { MAX_PDF_BYTES, MAX_PDF_PAGES } from "./types";

export { MAX_PDF_BYTES, MAX_PDF_PAGES } from "./types";

export interface PdfPreflightInput {
  fileName: string;
  mimeType: string;
  size: number;
  bytes: Uint8Array;
}

export interface PdfPreflightResult {
  pageCount: number;
}

function hasPdfSignature(bytes: Uint8Array): boolean {
  const signature = [0x25, 0x50, 0x44, 0x46, 0x2d];
  const limit = Math.min(bytes.byteLength, 1024);

  for (let offset = 0; offset <= limit - signature.length; offset += 1) {
    if (signature.every((byte, index) => bytes[offset + index] === byte)) {
      return true;
    }
  }

  return false;
}

export async function preflightPdf(input: PdfPreflightInput): Promise<PdfPreflightResult> {
  if (input.mimeType !== "application/pdf") {
    throw new DocumentExtractionError(
      "UNSUPPORTED_FILE_TYPE",
      "Only PDF files are supported.",
      false
    );
  }

  if (input.size > MAX_PDF_BYTES || input.bytes.byteLength > MAX_PDF_BYTES) {
    throw new DocumentExtractionError(
      "FILE_TOO_LARGE",
      "The PDF exceeds the maximum supported file size.",
      false
    );
  }

  if (!hasPdfSignature(input.bytes)) {
    throw new DocumentExtractionError(
      "CORRUPT_PDF",
      "The uploaded file is not a valid PDF.",
      false
    );
  }

  let document: PDFDocument;
  try {
    document = await PDFDocument.load(input.bytes, {
      ignoreEncryption: true,
      updateMetadata: false
    });
  } catch {
    throw new DocumentExtractionError(
      "CORRUPT_PDF",
      "The uploaded file is not a valid PDF.",
      false
    );
  }

  if (document.isEncrypted) {
    throw new DocumentExtractionError("ENCRYPTED_PDF", "Encrypted PDFs are not supported.", false);
  }

  let pageCount: number;
  try {
    pageCount = document.getPageCount();
  } catch {
    throw new DocumentExtractionError(
      "CORRUPT_PDF",
      "The uploaded file is not a valid PDF.",
      false
    );
  }

  if (pageCount === 0) {
    throw new DocumentExtractionError(
      "EMPTY_DOCUMENT",
      "The PDF does not contain any pages.",
      false
    );
  }

  if (pageCount > MAX_PDF_PAGES) {
    throw new DocumentExtractionError(
      "TOO_MANY_PAGES",
      "The PDF exceeds the maximum supported page count.",
      false
    );
  }

  return { pageCount };
}
