import { afterEach, describe, expect, it, vi } from "vitest";
import type { DocumentExtractionSource } from "../../../types";
import type { MistralOcrConfig } from "../mistralOcrConfig";
import { MistralOcrHttpTransport, type MistralFetch } from "../mistralOcrTransport";

const config: MistralOcrConfig = {
  apiKey: "test-key",
  baseUrl: "https://api.mistral.ai",
  model: "mistral-ocr-4-0",
  timeoutMs: 120_000
};

const bytesSource: DocumentExtractionSource = {
  kind: "bytes",
  fileName: "paper.pdf",
  mimeType: "application/pdf",
  bytes: new Uint8Array([37, 80, 68, 70, 45])
};

const urlSource: DocumentExtractionSource = {
  kind: "url",
  fileName: "paper.pdf",
  mimeType: "application/pdf",
  url: "https://storage.example.com/papers/paper.pdf"
};

const ocrResponse = {
  model: "mistral-ocr-4-0",
  pages: [
    {
      index: 0,
      markdown: "A paper",
      blocks: [{ type: "text", content: "A paper", confidence: 0.98 }]
    }
  ]
};

const uploadedFileResponse = {
  id: "file_123",
  object: "file",
  bytes: 5,
  created_at: 1_700_000_000,
  filename: "paper.pdf",
  purpose: "ocr",
  sample_type: "ocr_input",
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

function successfulByteFetch(): ReturnType<typeof vi.fn<MistralFetch>> {
  return vi
    .fn<MistralFetch>()
    .mockResolvedValueOnce(jsonResponse(uploadedFileResponse))
    .mockResolvedValueOnce(jsonResponse({ url: "https://signed.example.com/paper.pdf" }))
    .mockResolvedValueOnce(jsonResponse(ocrResponse))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
}

function capturedJsonBody(
  fetch: ReturnType<typeof vi.fn<MistralFetch>>,
  callIndex: number
): unknown {
  const body = fetch.mock.calls[callIndex]?.[1]?.body;
  expect(typeof body).toBe("string");
  return JSON.parse(body as string);
}

afterEach(() => {
  vi.useRealTimers();
});

describe("MistralOcrHttpTransport", () => {
  it("uploads bytes, resolves a signed URL, OCRs it, and cleans up in the exact lifecycle order", async () => {
    const fetch = successfulByteFetch();
    const transport = new MistralOcrHttpTransport(config, { fetch });

    await expect(transport.process(bytesSource)).resolves.toEqual(ocrResponse);

    expect(fetch).toHaveBeenCalledTimes(4);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      "https://api.mistral.ai/v1/files",
      "https://api.mistral.ai/v1/files/file_123/url?expiry=1",
      "https://api.mistral.ai/v1/ocr",
      "https://api.mistral.ai/v1/files/file_123"
    ]);
    expect(fetch.mock.calls.map(([, init]) => init?.method)).toEqual([
      "POST",
      "GET",
      "POST",
      "DELETE"
    ]);

    const upload = fetch.mock.calls[0]?.[1];
    expect(new Headers(upload?.headers).get("Authorization")).toBe("Bearer test-key");
    expect(upload?.body).toBeInstanceOf(FormData);
    const form = upload?.body as FormData;
    expect(form.get("purpose")).toBe("ocr");
    expect(form.get("visibility")).toBe("user");
    expect(form.get("expiry")).toBe("1");
    expect((form.get("file") as File).name).toBe("paper.pdf");

    expect(capturedJsonBody(fetch, 2)).toEqual({
      model: "mistral-ocr-4-0",
      document: {
        type: "document_url",
        document_url: "https://signed.example.com/paper.pdf"
      },
      include_blocks: true,
      table_format: "markdown",
      extract_header: false,
      extract_footer: false,
      include_image_base64: false
    });
    expect(new Headers(fetch.mock.calls[2]?.[1]?.headers).get("Content-Type")).toBe(
      "application/json"
    );
    expect(fetch.mock.calls.map(([, init]) => init?.signal)).toEqual([
      upload?.signal,
      upload?.signal,
      upload?.signal,
      upload?.signal
    ]);
  });

  it.each([
    ["failed OCR", jsonResponse({ message: "private" }, 503), "PROVIDER_UPSTREAM"],
    ["malformed OCR JSON", new Response("private-invalid-json"), "MALFORMED_PROVIDER_RESPONSE"]
  ])("deletes an uploaded file after %s", async (_description, ocrResult, code) => {
    const fetch = vi
      .fn<MistralFetch>()
      .mockResolvedValueOnce(jsonResponse(uploadedFileResponse))
      .mockResolvedValueOnce(jsonResponse({ url: "https://signed.example.com/paper.pdf" }))
      .mockResolvedValueOnce(ocrResult)
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const transport = new MistralOcrHttpTransport(config, { fetch });

    await expect(transport.process(bytesSource)).rejects.toMatchObject({ code });

    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      "https://api.mistral.ai/v1/files",
      "https://api.mistral.ai/v1/files/file_123/url?expiry=1",
      "https://api.mistral.ai/v1/ocr",
      "https://api.mistral.ai/v1/files/file_123"
    ]);
  });

  it("deletes an uploaded file after the complete operation times out", async () => {
    vi.useFakeTimers();
    const fetch = vi
      .fn<MistralFetch>()
      .mockResolvedValueOnce(jsonResponse(uploadedFileResponse))
      .mockResolvedValueOnce(jsonResponse({ url: "https://signed.example.com/paper.pdf" }))
      .mockImplementationOnce(
        async (_input, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              reject(new DOMException("Aborted", "AbortError"));
            });
          })
      )
      .mockImplementationOnce(async (_input, init) => {
        if (init?.signal?.aborted) {
          throw new DOMException("Aborted", "AbortError");
        }
        return new Response(null, { status: 204 });
      });
    const transport = new MistralOcrHttpTransport({ ...config, timeoutMs: 1 }, { fetch });

    const result = expect(transport.process(bytesSource)).rejects.toMatchObject({
      code: "PROVIDER_TIMEOUT",
      retryable: true
    });
    await vi.advanceTimersByTimeAsync(1);

    await result;
    expect(fetch.mock.calls[3]?.[1]?.signal?.aborted).not.toBe(true);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      "https://api.mistral.ai/v1/files",
      "https://api.mistral.ai/v1/files/file_123/url?expiry=1",
      "https://api.mistral.ai/v1/ocr",
      "https://api.mistral.ai/v1/files/file_123"
    ]);
  });

  it("returns a timeout without waiting for cleanup after OCR has already timed out", async () => {
    vi.useFakeTimers();
    let caught: unknown;
    let cleanupSignal: AbortSignal | undefined;
    const fetch = vi
      .fn<MistralFetch>()
      .mockResolvedValueOnce(jsonResponse(uploadedFileResponse))
      .mockResolvedValueOnce(jsonResponse({ url: "https://signed.example.com/paper.pdf" }))
      .mockImplementationOnce(
        async (_input, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              reject(new DOMException("Aborted", "AbortError"));
            });
          })
      )
      .mockImplementationOnce(
        async (_input, init) =>
          new Promise<Response>((_resolve, reject) => {
            cleanupSignal = init?.signal ?? undefined;
            cleanupSignal?.addEventListener("abort", () => {
              reject(new DOMException("Aborted", "AbortError"));
            });
          })
      );
    const transport = new MistralOcrHttpTransport({ ...config, timeoutMs: 1 }, { fetch });

    void transport.process(bytesSource).catch((error: unknown) => {
      caught = error;
    });
    await vi.advanceTimersByTimeAsync(1);

    expect(caught).toMatchObject({ code: "PROVIDER_TIMEOUT", retryable: true });
    expect(cleanupSignal).toBeDefined();
    expect(cleanupSignal?.aborted).toBe(false);

    await vi.runAllTimersAsync();
    expect(cleanupSignal?.aborted).toBe(true);
  });

  it("returns a timeout when the deadline fires while awaited cleanup is running", async () => {
    vi.useFakeTimers();
    const fetch = vi
      .fn<MistralFetch>()
      .mockResolvedValueOnce(jsonResponse(uploadedFileResponse))
      .mockResolvedValueOnce(jsonResponse({ url: "https://signed.example.com/paper.pdf" }))
      .mockResolvedValueOnce(jsonResponse(ocrResponse))
      .mockImplementationOnce(
        async (_input, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              reject(new DOMException("Aborted", "AbortError"));
            });
          })
      );
    const transport = new MistralOcrHttpTransport({ ...config, timeoutMs: 1 }, { fetch });

    const result = transport.process(bytesSource).then(
      () => undefined,
      (error: unknown) => error
    );
    await vi.advanceTimersByTimeAsync(1);

    await expect(result).resolves.toMatchObject({
      code: "PROVIDER_TIMEOUT",
      retryable: true
    });
  });

  it("sends a controlled URL directly to OCR without uploading or deleting a file", async () => {
    const fetch = vi.fn<MistralFetch>().mockResolvedValue(jsonResponse(ocrResponse));
    const transport = new MistralOcrHttpTransport(config, { fetch });

    await expect(transport.process(urlSource)).resolves.toEqual(ocrResponse);

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]?.[0]).toBe("https://api.mistral.ai/v1/ocr");
    expect(capturedJsonBody(fetch, 0)).toMatchObject({
      document: {
        type: "document_url",
        document_url: "https://storage.example.com/papers/paper.pdf"
      }
    });
  });

  it.each([
    [401, "PROVIDER_AUTHENTICATION", false],
    [403, "PROVIDER_AUTHENTICATION", false],
    [429, "PROVIDER_RATE_LIMIT", true],
    [503, "PROVIDER_UPSTREAM", true]
  ])("maps HTTP %i to its safe public error", async (status, code, retryable) => {
    const privateMarker = `private-status-${status}`;
    const fetch = vi.fn<MistralFetch>().mockResolvedValue(new Response(privateMarker, { status }));
    const transport = new MistralOcrHttpTransport(config, { fetch });

    const error = await transport.process(urlSource).catch((caught: unknown) => caught);

    expect(error).toMatchObject({ code, retryable });
    expect(JSON.stringify(error)).not.toContain(privateMarker);
  });

  it("maps an aborted fetch to a timeout without exposing the fetch failure", async () => {
    const privateMarker = "private-aborted-fetch";
    const fetch = vi
      .fn<MistralFetch>()
      .mockRejectedValue(new DOMException(privateMarker, "AbortError"));
    const transport = new MistralOcrHttpTransport(config, { fetch });

    const error = await transport.process(urlSource).catch((caught: unknown) => caught);

    expect(error).toMatchObject({ code: "PROVIDER_TIMEOUT", retryable: true });
    expect(JSON.stringify(error)).not.toContain(privateMarker);
  });
});
