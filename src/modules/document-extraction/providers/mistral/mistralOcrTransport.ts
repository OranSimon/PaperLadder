import { DocumentExtractionError } from "../../errors";
import type { DocumentExtractionSource } from "../../types";
import type { MistralOcrConfig } from "./mistralOcrConfig";
import {
  mistralFileUploadResponseSchema,
  mistralFileUrlResponseSchema,
  mistralOcrResponseSchema
} from "./mistralOcrSchemas";

export type MistralFetch = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export interface MistralOcrTransport {
  process(source: DocumentExtractionSource): Promise<unknown>;
}

export interface MistralOcrHttpTransportDependencies {
  fetch?: MistralFetch;
}

const BEST_EFFORT_CLEANUP_TIMEOUT_MS = 5_000;

function httpError(status: number): DocumentExtractionError {
  if (status === 401 || status === 403) {
    return new DocumentExtractionError(
      "PROVIDER_AUTHENTICATION",
      "Mistral OCR authentication failed.",
      false
    );
  }
  if (status === 429) {
    return new DocumentExtractionError(
      "PROVIDER_RATE_LIMIT",
      "Mistral OCR rate limit was reached.",
      true
    );
  }
  if (status >= 500) {
    return new DocumentExtractionError(
      "PROVIDER_UPSTREAM",
      "Mistral OCR is temporarily unavailable.",
      true
    );
  }
  return new DocumentExtractionError(
    "PROVIDER_UPSTREAM",
    "Mistral OCR rejected the request.",
    false
  );
}

function malformedResponseError(): DocumentExtractionError {
  return new DocumentExtractionError(
    "MALFORMED_PROVIDER_RESPONSE",
    "Mistral OCR returned an invalid response.",
    false
  );
}

function timeoutError(): DocumentExtractionError {
  return new DocumentExtractionError("PROVIDER_TIMEOUT", "Mistral OCR request timed out.", true);
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && "name" in error && error.name === "AbortError"
  );
}

export class MistralOcrHttpTransport implements MistralOcrTransport {
  private readonly fetch: MistralFetch;

  constructor(
    private readonly config: MistralOcrConfig,
    dependencies: MistralOcrHttpTransportDependencies = {}
  ) {
    this.fetch = dependencies.fetch ?? fetch;
  }

  async process(source: DocumentExtractionSource): Promise<unknown> {
    const controller = new AbortController();
    let timedOut = false;

    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.config.timeoutMs);

    try {
      if (source.kind === "url") {
        return await this.requestOcr(source.url, controller.signal);
      }

      let uploadedFileId: string | null = null;
      try {
        uploadedFileId = await this.uploadPdf(source, controller.signal);
        const signedUrl = await this.getSignedUrl(uploadedFileId, controller.signal);
        return await this.requestOcr(signedUrl, controller.signal);
      } finally {
        if (uploadedFileId !== null) {
          if (controller.signal.aborted) {
            this.startBestEffortCleanup(uploadedFileId);
          } else {
            await this.deleteUploadedFileBeforeDeadline(uploadedFileId, controller.signal);
          }
        }
      }
    } catch (error) {
      if (error instanceof DocumentExtractionError) throw error;
      if (timedOut || isAbortError(error)) {
        throw timeoutError();
      }
      throw new DocumentExtractionError("PROVIDER_UPSTREAM", "Mistral OCR request failed.", true);
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private authorizationHeaders(): HeadersInit {
    return { Authorization: `Bearer ${this.config.apiKey}` };
  }

  private async uploadPdf(
    source: Extract<DocumentExtractionSource, { kind: "bytes" }>,
    signal: AbortSignal
  ): Promise<string> {
    const form = new FormData();
    const bytes = Uint8Array.from(source.bytes);
    form.append("file", new Blob([bytes], { type: source.mimeType }), source.fileName);
    form.append("purpose", "ocr");
    form.append("visibility", "user");
    form.append("expiry", "1");

    const response = await this.fetch(`${this.config.baseUrl}/v1/files`, {
      method: "POST",
      headers: this.authorizationHeaders(),
      body: form,
      signal
    });
    const payload = await this.readJson(response);
    const parsedPayload = mistralFileUploadResponseSchema.safeParse(payload);
    if (!parsedPayload.success) throw malformedResponseError();
    return parsedPayload.data.id;
  }

  private async getSignedUrl(fileId: string, signal: AbortSignal): Promise<string> {
    const response = await this.fetch(
      `${this.config.baseUrl}/v1/files/${encodeURIComponent(fileId)}/url?expiry=1`,
      {
        method: "GET",
        headers: this.authorizationHeaders(),
        signal
      }
    );
    const payload = await this.readJson(response);
    const parsedPayload = mistralFileUrlResponseSchema.safeParse(payload);
    if (!parsedPayload.success) throw malformedResponseError();
    return parsedPayload.data.url;
  }

  private async requestOcr(documentUrl: string, signal: AbortSignal): Promise<unknown> {
    const response = await this.fetch(`${this.config.baseUrl}/v1/ocr`, {
      method: "POST",
      headers: {
        ...this.authorizationHeaders(),
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: this.config.model,
        document: {
          type: "document_url",
          document_url: documentUrl
        },
        include_blocks: true,
        table_format: "markdown",
        extract_header: false,
        extract_footer: false,
        include_image_base64: false
      }),
      signal
    });
    const payload = await this.readJson(response);
    const parsedPayload = mistralOcrResponseSchema.safeParse(payload);
    if (!parsedPayload.success) throw malformedResponseError();
    return parsedPayload.data;
  }

  private async deleteUploadedFile(fileId: string, signal?: AbortSignal): Promise<void> {
    const response = await this.fetch(
      `${this.config.baseUrl}/v1/files/${encodeURIComponent(fileId)}`,
      {
        method: "DELETE",
        headers: this.authorizationHeaders(),
        signal
      }
    );
    if (!response.ok) throw httpError(response.status);
  }

  private async deleteUploadedFileBeforeDeadline(
    fileId: string,
    signal: AbortSignal
  ): Promise<void> {
    if (signal.aborted) throw timeoutError();

    let removeAbortListener: () => void = () => undefined;
    const deadlineReached = new Promise<void>((resolve) => {
      const onAbort = () => resolve();
      signal.addEventListener("abort", onAbort, { once: true });
      removeAbortListener = () => signal.removeEventListener("abort", onAbort);
    });

    try {
      await Promise.race([
        this.deleteUploadedFile(fileId, signal).catch(() => undefined),
        deadlineReached
      ]);
    } finally {
      removeAbortListener();
    }

    if (signal.aborted) throw timeoutError();
  }

  private startBestEffortCleanup(fileId: string): void {
    const cleanupController = new AbortController();
    const cleanupTimeoutId = setTimeout(() => {
      cleanupController.abort();
    }, BEST_EFFORT_CLEANUP_TIMEOUT_MS);
    const cleanupDeadlineReached = new Promise<void>((resolve) => {
      cleanupController.signal.addEventListener("abort", () => resolve(), { once: true });
    });

    void Promise.race([
      this.deleteUploadedFile(fileId, cleanupController.signal).catch(() => undefined),
      cleanupDeadlineReached
    ]).finally(() => {
      clearTimeout(cleanupTimeoutId);
    });
  }

  private async readJson(response: Response): Promise<unknown> {
    if (!response.ok) throw httpError(response.status);

    const responseText = await response.text();
    try {
      return JSON.parse(responseText);
    } catch {
      throw malformedResponseError();
    }
  }
}
