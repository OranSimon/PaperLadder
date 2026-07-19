// @vitest-environment node

import { describe, expect, it, vi } from "vitest";
import { createPostHandler, readMultipartRequestWithinLimit } from "./handler";

function asciiBytes(value: string): Uint8Array {
  return Uint8Array.from(value, (character) => character.charCodeAt(0));
}

function multipartBytes(): Uint8Array {
  return asciiBytes(
    "--test-boundary\r\n" +
      'Content-Disposition: form-data; name="file"; filename="paper.pdf"\r\n' +
      "Content-Type: application/pdf\r\n\r\n" +
      "%PDF-1.7\r\n" +
      "--test-boundary--\r\n"
  );
}

function streamingMultipartRequest(
  chunks: Uint8Array[],
  contentLength?: string
): { request: Request; cancel: ReturnType<typeof vi.fn> } {
  let nextChunk = 0;
  const cancel = vi.fn();
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      const chunk = chunks[nextChunk++];
      if (chunk === undefined) controller.close();
      else controller.enqueue(chunk);
    },
    cancel
  });
  const headers = new Headers({ "Content-Type": "multipart/form-data; boundary=test-boundary" });
  if (contentLength !== undefined) headers.set("Content-Length", contentLength);
  return {
    request: {
      url: "http://localhost/api/papers/extract",
      method: "POST",
      headers,
      body
    } as unknown as Request,
    cancel
  };
}

describe("readMultipartRequestWithinLimit", () => {
  it.each([
    ["absent Content-Length", undefined],
    ["underreported Content-Length", "1"],
    ["malformed Content-Length", "not-a-number"]
  ])("rejects streamed bytes over the cap with %s", async (_label, contentLength) => {
    const { request, cancel } = streamingMultipartRequest(
      [Uint8Array.of(1, 2, 3, 4), Uint8Array.of(5, 6, 7, 8), Uint8Array.of(9, 10, 11, 12)],
      contentLength
    );

    await expect(readMultipartRequestWithinLimit(request, 10)).rejects.toMatchObject({
      code: "FILE_TOO_LARGE",
      retryable: false
    });
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("maps an underreported streamed body over the injected cap to HTTP 413", async () => {
    const { request } = streamingMultipartRequest(
      [Uint8Array.of(1, 2, 3, 4), Uint8Array.of(5, 6, 7, 8), Uint8Array.of(9, 10, 11, 12)],
      "1"
    );
    const extractPaperDocument = vi.fn();

    const response = await createPostHandler({
      extractPaperDocument,
      maxMultipartRequestBytes: 10
    })(request);

    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({ error: { code: "FILE_TOO_LARGE" } });
    expect(extractPaperDocument).not.toHaveBeenCalled();
  });

  it("preserves HTTP 413 when cancelling an oversized streamed body rejects", async () => {
    const { request, cancel } = streamingMultipartRequest(
      [Uint8Array.of(1, 2, 3, 4), Uint8Array.of(5, 6, 7, 8), Uint8Array.of(9, 10, 11, 12)],
      "1"
    );
    cancel.mockRejectedValue(new Error("stream cancellation failed"));
    const extractPaperDocument = vi.fn();

    const response = await createPostHandler({
      extractPaperDocument,
      maxMultipartRequestBytes: 10
    })(request);

    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({ error: { code: "FILE_TOO_LARGE" } });
    expect(extractPaperDocument).not.toHaveBeenCalled();
  });

  it("preserves a within-cap multipart body for form-data parsing", async () => {
    const bytes = multipartBytes();
    const { request } = streamingMultipartRequest([bytes]);

    const boundedRequest = await readMultipartRequestWithinLimit(request, bytes.byteLength);
    const file = (await boundedRequest.formData()).get("file");

    expect(file).not.toBeNull();
    expect(typeof file).not.toBe("string");
    if (file === null || typeof file === "string") throw new Error("Expected a parsed file.");
    expect(file.name).toBe("paper.pdf");
    expect(file.type).toBe("application/pdf");
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(asciiBytes("%PDF-1.7"));
  });
});
