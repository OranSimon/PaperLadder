import { NextResponse } from "next/server";
import { z } from "zod";
import {
  DocumentExtractionError,
  type DocumentExtractionErrorCode
} from "@/modules/document-extraction/errors";
import { extractedDocumentSchema } from "@/modules/document-extraction/schemas";
import type { ExtractedDocument } from "@/modules/document-extraction/types";
import {
  extractPaperDocument,
  type ExtractPaperDocumentInput
} from "@/server/use-cases/extractPaperDocument";
import { MAX_PDF_BYTES } from "@/modules/document-extraction/types";

const MULTIPART_OVERHEAD_ALLOWANCE_BYTES = 64 * 1024;
export const MAX_MULTIPART_REQUEST_BYTES = MAX_PDF_BYTES + MULTIPART_OVERHEAD_ALLOWANCE_BYTES;

const extractedDocumentResponseSchema = z
  .object({ kind: z.literal("extracted_document"), document: extractedDocumentSchema })
  .strict();
const extractionErrorResponseSchema = z
  .object({
    error: z
      .object({
        code: z.string(),
        message: z.string(),
        retryable: z.boolean()
      })
      .strict()
  })
  .strict();

export interface DocumentExtractionRouteDependencies {
  extractPaperDocument(input: ExtractPaperDocumentInput): Promise<ExtractedDocument>;
  maxMultipartRequestBytes?: number;
}

function invalidRequest(): DocumentExtractionError {
  return new DocumentExtractionError(
    "UNSUPPORTED_FILE_TYPE",
    "Submit exactly one PDF file.",
    false
  );
}

function fileTooLarge(): DocumentExtractionError {
  return new DocumentExtractionError(
    "FILE_TOO_LARGE",
    "The PDF exceeds the maximum supported file size.",
    false
  );
}

function publicMessage(code: DocumentExtractionErrorCode): string {
  switch (code) {
    case "UNSUPPORTED_FILE_TYPE":
      return "Submit exactly one PDF file.";
    case "FILE_TOO_LARGE":
      return "The PDF exceeds the maximum supported file size.";
    case "TOO_MANY_PAGES":
      return "The PDF exceeds the maximum supported page count.";
    case "ENCRYPTED_PDF":
      return "Encrypted PDFs are not supported.";
    case "CORRUPT_PDF":
      return "The uploaded file is not a valid PDF.";
    case "EMPTY_DOCUMENT":
      return "The PDF contains no readable content.";
    case "MISSING_PROVIDER_CONFIGURATION":
      return "The server document extraction provider is not configured.";
    case "PROVIDER_AUTHENTICATION":
      return "The configured document extraction provider rejected authentication.";
    case "PROVIDER_RATE_LIMIT":
      return "The document extraction provider rate limit was reached.";
    case "PROVIDER_TIMEOUT":
      return "The document extraction provider timed out.";
    case "MALFORMED_PROVIDER_RESPONSE":
      return "The document extraction provider returned an invalid response.";
    case "SCHEMA_VALIDATION":
      return "The document extraction provider response failed schema validation.";
    default:
      return "The document extraction provider request failed.";
  }
}

export function statusForDocumentExtractionError(error: DocumentExtractionError): number {
  switch (error.code) {
    case "UNSUPPORTED_FILE_TYPE":
    case "ENCRYPTED_PDF":
    case "CORRUPT_PDF":
    case "EMPTY_DOCUMENT":
      return 400;
    case "FILE_TOO_LARGE":
    case "TOO_MANY_PAGES":
      return 413;
    case "MISSING_PROVIDER_CONFIGURATION":
      return 503;
    case "PROVIDER_TIMEOUT":
      return 504;
    default:
      return 502;
  }
}

function safeRouteError(error: unknown): DocumentExtractionError {
  if (error instanceof DocumentExtractionError) return error;
  return new DocumentExtractionError(
    "PROVIDER_UPSTREAM",
    "The document extraction provider request failed.",
    false
  );
}

function errorResponse(error: DocumentExtractionError): NextResponse {
  return NextResponse.json(
    extractionErrorResponseSchema.parse({
      error: {
        code: error.code,
        message: publicMessage(error.code),
        retryable: error.retryable
      }
    }),
    { status: statusForDocumentExtractionError(error) }
  );
}

function isSafeFileName(fileName: string): boolean {
  return (
    fileName.length > 0 &&
    fileName.length <= 255 &&
    fileName === fileName.trim() &&
    !/[\\/\u0000-\u001f]/.test(fileName)
  );
}

function isUploadedFile(value: FormDataEntryValue): value is File {
  return (
    typeof value !== "string" &&
    typeof value.name === "string" &&
    typeof value.type === "string" &&
    typeof value.size === "number" &&
    typeof value.arrayBuffer === "function"
  );
}

function hasOversizedContentLength(request: Request, maximumBytes: number): boolean {
  const contentLength = request.headers.get("content-length")?.trim();
  if (contentLength === undefined || !/^\d+$/.test(contentLength)) return false;

  return BigInt(contentLength) > BigInt(maximumBytes);
}

export async function readMultipartRequestWithinLimit(
  request: Request,
  maximumBytes = MAX_MULTIPART_REQUEST_BYTES
): Promise<Request> {
  if (!Number.isSafeInteger(maximumBytes) || maximumBytes < 0) {
    throw new RangeError("maximumBytes must be a non-negative safe integer.");
  }
  if (!request.body) return request;

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let byteLength = 0;
  let cancelled = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      byteLength += value.byteLength;
      if (byteLength > maximumBytes) {
        cancelled = true;
        await reader.cancel().catch(() => undefined);
        throw fileTooLarge();
      }
      chunks.push(value);
    }
  } catch (error) {
    if (!cancelled) await reader.cancel().catch(() => undefined);
    throw error;
  }

  const bytes = new Uint8Array(byteLength);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new Request(request.url, {
    method: request.method,
    headers: { "Content-Type": request.headers.get("content-type") ?? "" },
    body: bytes
  });
}

async function parseRequest(
  request: Request,
  maximumMultipartRequestBytes = MAX_MULTIPART_REQUEST_BYTES
): Promise<ExtractPaperDocumentInput> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("multipart/form-data")) {
    throw invalidRequest();
  }
  // Allows a full 50 MiB PDF plus ordinary multipart headers and boundary bytes.
  if (hasOversizedContentLength(request, maximumMultipartRequestBytes)) throw fileTooLarge();

  let formData: FormData;
  try {
    formData = await (
      await readMultipartRequestWithinLimit(request, maximumMultipartRequestBytes)
    ).formData();
  } catch (error) {
    if (error instanceof DocumentExtractionError) throw error;
    throw invalidRequest();
  }

  const entries = Array.from(formData.entries());
  if (entries.length !== 1 || entries[0]?.[0] !== "file" || !isUploadedFile(entries[0][1])) {
    throw invalidRequest();
  }
  const file = entries[0][1];
  if (!isSafeFileName(file.name)) throw invalidRequest();
  if (file.size > MAX_PDF_BYTES) throw fileTooLarge();

  return {
    fileName: file.name,
    mimeType: file.type,
    size: file.size,
    bytes: new Uint8Array(await file.arrayBuffer())
  };
}

export function createPostHandler(
  dependencies: DocumentExtractionRouteDependencies = { extractPaperDocument }
): (request: Request) => Promise<NextResponse> {
  return async function post(request: Request): Promise<NextResponse> {
    try {
      const input = await parseRequest(request, dependencies.maxMultipartRequestBytes);
      const document = await dependencies.extractPaperDocument(input);
      const response = extractedDocumentResponseSchema.safeParse({
        kind: "extracted_document",
        document
      });
      if (!response.success) {
        throw new DocumentExtractionError(
          "PROVIDER_UPSTREAM",
          "The document extraction use case returned an invalid response.",
          false
        );
      }
      return NextResponse.json(response.data);
    } catch (error) {
      return errorResponse(safeRouteError(error));
    }
  };
}
