import { describe, expect, it, vi } from "vitest";
import { DocumentExtractionError } from "../../../errors";
import type { DocumentExtractionSource } from "../../../types";
import type { MistralOcrConfig } from "../mistralOcrConfig";
import { MistralOcrProvider } from "../mistralOcrProvider";
import {
  MistralOcrHttpTransport,
  type MistralFetch,
  type MistralOcrTransport
} from "../mistralOcrTransport";

const config: MistralOcrConfig = {
  apiKey: "test-key",
  baseUrl: "https://api.mistral.ai",
  model: "mistral-ocr-4-0",
  timeoutMs: 120_000
};

const source: DocumentExtractionSource = {
  kind: "bytes",
  fileName: "paper.pdf",
  mimeType: "application/pdf",
  bytes: new Uint8Array([37, 80, 68, 70, 45])
};

const validResponse = {
  model: "mistral-ocr-4-0",
  pages: [{ index: 0, markdown: "A paper", blocks: [{ type: "text", content: "A paper" }] }]
};

const uploadedFileResponse = {
  id: "file_123",
  object: "file",
  bytes: 5,
  created_at: 1_700_000_000,
  filename: "paper.pdf",
  purpose: "ocr",
  sample_type: null,
  source: "upload",
  deleted: false,
  num_lines: null,
  mimetype: "application/pdf",
  signature: "provider-signature"
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

describe("MistralOcrProvider", () => {
  it("delegates to the transport, maps only neutral fields, validates them, and records duration", async () => {
    const transport = { process: vi.fn(async () => validResponse) } satisfies MistralOcrTransport;
    const provider = new MistralOcrProvider(config, {
      transport,
      now: vi.fn().mockReturnValueOnce(1_000).mockReturnValueOnce(1_250)
    });

    await expect(provider.extract(source)).resolves.toEqual({
      fileName: "paper.pdf",
      mimeType: "application/pdf",
      pageCount: 1,
      pages: [{ pageNumber: 1, blocks: [{ kind: "text", text: "A paper" }] }],
      warnings: [],
      metadata: {
        provider: "mistral",
        model: "mistral-ocr-4-0",
        durationMs: 250
      }
    });
    expect(transport.process).toHaveBeenCalledWith(source);
  });

  it("rejects a mapped document that does not satisfy the provider-neutral contract", async () => {
    const transport = {
      process: vi.fn(async () => ({
        model: "mistral-ocr-4-0",
        pages: [
          { index: 0, markdown: "One", blocks: [{ type: "text", content: "One" }] },
          { index: 0, markdown: "Two", blocks: [{ type: "text", content: "Two" }] }
        ]
      }))
    } satisfies MistralOcrTransport;
    const provider = new MistralOcrProvider(config, { transport });

    await expect(provider.extract(source)).rejects.toMatchObject({
      code: "SCHEMA_VALIDATION",
      retryable: false
    });
  });

  it("converts an unknown transport failure to a safe upstream error", async () => {
    const privateMarker = "private-transport-marker";
    const transport = {
      process: vi.fn(async () => {
        throw new Error(privateMarker);
      })
    } satisfies MistralOcrTransport;
    const provider = new MistralOcrProvider(config, { transport });

    const error = await provider.extract(source).catch((caught: unknown) => caught);

    expect(error).toMatchObject({ code: "PROVIDER_UPSTREAM", retryable: true });
    expect(JSON.stringify(error)).not.toContain(privateMarker);
  });

  it("preserves safe extraction errors returned by the transport", async () => {
    const transport = {
      process: vi.fn(async () => {
        throw new DocumentExtractionError("PROVIDER_RATE_LIMIT", "safe", true);
      })
    } satisfies MistralOcrTransport;
    const provider = new MistralOcrProvider(config, { transport });

    await expect(provider.extract(source)).rejects.toMatchObject({
      code: "PROVIDER_RATE_LIMIT",
      retryable: true
    });
  });

  it("deletes an uploaded file even when response mapping rejects the OCR output", async () => {
    const fetch = vi
      .fn<MistralFetch>()
      .mockResolvedValueOnce(jsonResponse(uploadedFileResponse))
      .mockResolvedValueOnce(jsonResponse({ url: "https://signed.example.com/paper.pdf" }))
      .mockResolvedValueOnce(
        jsonResponse({
          model: "mistral-ocr-4-0",
          pages: [{ index: 0, markdown: "", blocks: [{ type: "text", content: "" }] }]
        })
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const transport = new MistralOcrHttpTransport(config, { fetch });
    const provider = new MistralOcrProvider(config, { transport });

    await expect(provider.extract(source)).rejects.toMatchObject({ code: "EMPTY_DOCUMENT" });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      "https://api.mistral.ai/v1/files",
      "https://api.mistral.ai/v1/files/file_123/url?expiry=1",
      "https://api.mistral.ai/v1/ocr",
      "https://api.mistral.ai/v1/files/file_123"
    ]);
  });
});
