import { z } from "zod";
import {
  documentExtractionErrorCodes,
  type DocumentExtractionErrorCode
} from "@/modules/document-extraction/errors";
import { extractedDocumentSchema } from "@/modules/document-extraction/schemas";
import type { ExtractedDocument } from "@/modules/document-extraction/types";

export interface PaperExtractionClientOptions {
  signal?: AbortSignal;
  onUploadComplete(): void;
}

export interface PaperExtractionClient {
  extract(file: File, options: PaperExtractionClientOptions): Promise<ExtractedDocument>;
}

export type XmlHttpRequestFactory = () => XMLHttpRequest;

export class PaperExtractionClientError extends Error {
  constructor(
    public readonly code: DocumentExtractionErrorCode,
    message: string,
    public readonly retryable: boolean
  ) {
    super(message);
    this.name = "PaperExtractionClientError";
  }
}

const extractionResponseSchema = z
  .object({ kind: z.literal("extracted_document"), document: extractedDocumentSchema })
  .strict();

const extractionErrorResponseSchema = z
  .object({
    error: z
      .object({
        code: z.enum(documentExtractionErrorCodes),
        message: z.string(),
        retryable: z.boolean()
      })
      .strict()
  })
  .strict();

function invalidResponse(): PaperExtractionClientError {
  return new PaperExtractionClientError(
    "SCHEMA_VALIDATION",
    "The PDF extraction service returned an invalid response.",
    false
  );
}

function publicExtractionErrorMessage(code: string): string {
  switch (code) {
    case "UNSUPPORTED_FILE_TYPE":
      return "Choose a PDF file.";
    case "FILE_TOO_LARGE":
      return "Choose a PDF up to 50 MB.";
    case "TOO_MANY_PAGES":
      return "Choose a PDF with no more than 100 pages.";
    case "ENCRYPTED_PDF":
      return "Encrypted PDFs are not supported.";
    case "CORRUPT_PDF":
      return "The selected file is not a valid PDF.";
    case "EMPTY_DOCUMENT":
      return "The PDF contains no readable content.";
    case "MISSING_PROVIDER_CONFIGURATION":
      return "PDF extraction is not configured on the server.";
    case "PROVIDER_AUTHENTICATION":
      return "The configured PDF extraction provider rejected authentication.";
    case "PROVIDER_RATE_LIMIT":
      return "The PDF extraction provider rate limit was reached. Try again later.";
    case "PROVIDER_TIMEOUT":
      return "PDF extraction timed out. Try again.";
    case "MALFORMED_PROVIDER_RESPONSE":
    case "SCHEMA_VALIDATION":
      return "The PDF extraction provider returned an invalid document.";
    default:
      return "PDF extraction is temporarily unavailable.";
  }
}

function parseJson(value: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(value) as unknown };
  } catch {
    return { ok: false };
  }
}

function abortError(): DOMException {
  return new DOMException("The PDF extraction request was aborted.", "AbortError");
}

export function createHttpPaperExtractionClient(
  createRequest: XmlHttpRequestFactory = () => new XMLHttpRequest()
): PaperExtractionClient {
  return {
    extract(file, options) {
      return new Promise<ExtractedDocument>((resolve, reject) => {
        const request = createRequest();
        let settled = false;

        const finish = (complete: () => void) => {
          if (settled) return;
          settled = true;
          options.signal?.removeEventListener("abort", handleSignalAbort);
          complete();
        };
        const handleSignalAbort = () => request.abort();

        request.upload.addEventListener("load", () => {
          if (!settled) options.onUploadComplete();
        });
        request.addEventListener("load", () => {
          const responseBody = parseJson(request.responseText);
          if (!responseBody.ok) {
            finish(() => reject(invalidResponse()));
            return;
          }

          if (request.status < 200 || request.status >= 300) {
            const parsed = extractionErrorResponseSchema.safeParse(responseBody.value);
            finish(() =>
              reject(
                parsed.success
                  ? new PaperExtractionClientError(
                      parsed.data.error.code,
                      publicExtractionErrorMessage(parsed.data.error.code),
                      parsed.data.error.retryable
                    )
                  : new PaperExtractionClientError(
                      "PROVIDER_UPSTREAM",
                      "PDF extraction is temporarily unavailable.",
                      true
                    )
              )
            );
            return;
          }

          const parsed = extractionResponseSchema.safeParse(responseBody.value);
          finish(() =>
            parsed.success ? resolve(parsed.data.document) : reject(invalidResponse())
          );
        });
        request.addEventListener("error", () => {
          finish(() =>
            reject(
              new PaperExtractionClientError("PROVIDER_UPSTREAM", "Unable to upload the PDF.", true)
            )
          );
        });
        request.addEventListener("abort", () => finish(() => reject(abortError())));

        options.signal?.addEventListener("abort", handleSignalAbort, { once: true });
        try {
          request.open("POST", "/api/papers/extract");
          const body = new FormData();
          body.append("file", file);
          request.send(body);

          if (options.signal?.aborted) handleSignalAbort();
        } catch {
          finish(() =>
            reject(
              new PaperExtractionClientError("PROVIDER_UPSTREAM", "Unable to upload the PDF.", true)
            )
          );
        }
      });
    }
  };
}
