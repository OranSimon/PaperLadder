import { describe, expect, it, vi } from "vitest";
import type { ExtractedDocument } from "@/modules/document-extraction/types";
import { createHttpPaperExtractionClient } from "../paperExtractionClient";

const document: ExtractedDocument = {
  fileName: "paper.pdf",
  mimeType: "application/pdf",
  pageCount: 1,
  pages: [{ pageNumber: 1, blocks: [{ kind: "text", text: "Extracted paper text." }] }],
  warnings: [],
  metadata: { provider: "mock", model: "mock", durationMs: 12 }
};

class FakeXmlHttpRequest extends EventTarget {
  readonly upload = new EventTarget();
  method: string | null = null;
  url: string | null = null;
  body: Document | XMLHttpRequestBodyInit | null = null;
  status = 0;
  responseText = "";
  aborted = false;
  throwDuring: "open" | "send" | null = null;

  open(method: string, url: string): void {
    if (this.throwDuring === "open") throw new Error("private open setup marker");
    this.method = method;
    this.url = url;
  }

  send(body?: Document | XMLHttpRequestBodyInit | null): void {
    if (this.throwDuring === "send") throw new Error("private send setup marker");
    this.body = body ?? null;
  }

  abort(): void {
    this.aborted = true;
    this.dispatchEvent(new Event("abort"));
  }

  complete(status: number, body: unknown): void {
    this.status = status;
    this.responseText = JSON.stringify(body);
    this.dispatchEvent(new Event("load"));
  }

  completeRaw(status: number, body: string): void {
    this.status = status;
    this.responseText = body;
    this.dispatchEvent(new Event("load"));
  }
}

function createClient(xhr: FakeXmlHttpRequest) {
  return createHttpPaperExtractionClient(() => xhr as unknown as XMLHttpRequest);
}

describe("PaperExtractionClient", () => {
  it("posts one PDF field and reports upload completion only from upload load", async () => {
    const xhr = new FakeXmlHttpRequest();
    const onUploadComplete = vi.fn();
    const file = new File(["pdf bytes"], "paper.pdf", { type: "application/pdf" });
    const request = createClient(xhr).extract(file, { onUploadComplete });

    expect(xhr.method).toBe("POST");
    expect(xhr.url).toBe("/api/papers/extract");
    expect(xhr.body).toBeInstanceOf(FormData);
    expect(Array.from((xhr.body as FormData).entries())).toEqual([["file", file]]);
    expect(onUploadComplete).not.toHaveBeenCalled();

    xhr.dispatchEvent(new Event("progress"));
    expect(onUploadComplete).not.toHaveBeenCalled();
    xhr.upload.dispatchEvent(new Event("load"));
    expect(onUploadComplete).toHaveBeenCalledOnce();

    xhr.complete(200, { kind: "extracted_document", document });
    await expect(request).resolves.toEqual(document);
    expect(onUploadComplete).toHaveBeenCalledOnce();
  });

  it("rejects unknown fields in a successful extraction response", async () => {
    const xhr = new FakeXmlHttpRequest();
    const request = createClient(xhr).extract(
      new File(["pdf"], "paper.pdf", { type: "application/pdf" }),
      { onUploadComplete: vi.fn() }
    );

    xhr.complete(200, {
      kind: "extracted_document",
      document: { ...document, provider_raw_response: "private raw marker" }
    });

    await expect(request).rejects.toThrow(
      "The PDF extraction service returned an invalid response."
    );
    await expect(request).rejects.not.toThrow(/provider_raw_response|private raw marker/);
  });

  it("rejects malformed JSON as a safe invalid response", async () => {
    const xhr = new FakeXmlHttpRequest();
    const request = createClient(xhr).extract(
      new File(["pdf"], "paper.pdf", { type: "application/pdf" }),
      { onUploadComplete: vi.fn() }
    );

    expect(() => xhr.completeRaw(200, "private non-json response marker")).not.toThrow();
    await expect(request).rejects.toThrow(
      "The PDF extraction service returned an invalid response."
    );
    await expect(request).rejects.not.toThrow(/private non-json response marker/);
  });

  it.each([
    ["UNSUPPORTED_FILE_TYPE", false, "Choose a PDF file."],
    ["FILE_TOO_LARGE", false, "Choose a PDF up to 50 MB."],
    ["TOO_MANY_PAGES", false, "Choose a PDF with no more than 100 pages."],
    ["ENCRYPTED_PDF", false, "Encrypted PDFs are not supported."],
    ["EMPTY_DOCUMENT", false, "The PDF contains no readable content."],
    ["PROVIDER_TIMEOUT", true, "PDF extraction timed out. Try again."]
  ])("maps %s to fixed actionable copy", async (code, retryable, expectedMessage) => {
    const xhr = new FakeXmlHttpRequest();
    const request = createClient(xhr).extract(
      new File(["pdf"], "paper.pdf", { type: "application/pdf" }),
      { onUploadComplete: vi.fn() }
    );

    xhr.complete(400, {
      error: {
        code,
        message: "private upstream response marker",
        retryable
      }
    });

    await expect(request).rejects.toMatchObject({
      name: "PaperExtractionClientError",
      code,
      retryable,
      message: expectedMessage
    });
    await expect(request).rejects.not.toThrow(/private upstream response marker/);
  });

  it("aborts the active XHR when its signal aborts", async () => {
    const xhr = new FakeXmlHttpRequest();
    const controller = new AbortController();
    const request = createClient(xhr).extract(
      new File(["pdf"], "paper.pdf", { type: "application/pdf" }),
      { signal: controller.signal, onUploadComplete: vi.fn() }
    );

    controller.abort();

    expect(xhr.aborted).toBe(true);
    await expect(request).rejects.toMatchObject({ name: "AbortError" });
  });

  it.each(["open", "send"] as const)(
    "safely rejects and removes the abort listener when XHR %s throws synchronously",
    async (throwDuring) => {
      const xhr = new FakeXmlHttpRequest();
      xhr.throwDuring = throwDuring;
      const controller = new AbortController();
      const removeAbortListener = vi.spyOn(controller.signal, "removeEventListener");

      const request = createClient(xhr).extract(
        new File(["pdf"], "paper.pdf", { type: "application/pdf" }),
        { signal: controller.signal, onUploadComplete: vi.fn() }
      );

      await expect(request).rejects.toMatchObject({
        name: "PaperExtractionClientError",
        message: "Unable to upload the PDF."
      });
      expect(removeAbortListener).toHaveBeenCalledOnce();
      expect(removeAbortListener).toHaveBeenCalledWith("abort", expect.any(Function));
    }
  );
});
