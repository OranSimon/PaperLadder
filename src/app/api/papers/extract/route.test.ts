import { describe, expect, it, vi } from "vitest";
import { DocumentExtractionError } from "@/modules/document-extraction/errors";
import { MAX_PDF_BYTES, type ExtractedDocument } from "@/modules/document-extraction/types";
import type { ExtractPaperDocumentInput } from "@/server/use-cases/extractPaperDocument";
import { MAX_MULTIPART_REQUEST_BYTES, createPostHandler } from "./handler";

const privateMarkers = [
  "%PDF-1.7",
  "MISTRAL_API_KEY",
  "secret-api-key",
  "Bearer private-token",
  "https://signed.example.com/private.pdf",
  "upload_file_123",
  "private raw response",
  "private internal cause"
];

const document: ExtractedDocument = {
  fileName: "paper.pdf",
  mimeType: "application/pdf",
  pageCount: 1,
  pages: [{ pageNumber: 1, blocks: [{ kind: "text", text: "Extracted paper text." }] }],
  warnings: [],
  metadata: { provider: "mock", model: "deterministic-fixture-v1", durationMs: 0 }
};

interface UploadFixture {
  file: File;
  arrayBuffer: ReturnType<typeof vi.fn>;
}

function uploadedFile({
  bytes = Uint8Array.from([37, 80, 68, 70, 45]),
  fileName = "paper.pdf",
  mimeType = "application/pdf",
  size = bytes.byteLength
}: {
  bytes?: Uint8Array;
  fileName?: string;
  mimeType?: string;
  size?: number;
} = {}): UploadFixture {
  const arrayBuffer = vi.fn(async () => bytes.slice().buffer as ArrayBuffer);
  return {
    file: { name: fileName, type: mimeType, size, arrayBuffer } as unknown as File,
    arrayBuffer
  };
}

function requestWithFile(file: File, entries: Array<[string, FormDataEntryValue]> = []): Request {
  return {
    headers: new Headers({ "Content-Type": "multipart/form-data; boundary=test" }),
    formData: async () => ({
      entries: () => [["file", file] as [string, FormDataEntryValue], ...entries].values()
    })
  } as unknown as Request;
}

function assertRedacted(serialized: string): void {
  for (const marker of privateMarkers) expect(serialized).not.toContain(marker);
}

describe("POST /api/papers/extract", () => {
  it("accepts one PDF file and returns exactly the extracted-document envelope", async () => {
    const extractPaperDocument = vi.fn<
      (input: ExtractPaperDocumentInput) => Promise<ExtractedDocument>
    >(async () => document);
    const bytes = Uint8Array.from([37, 80, 68, 70, 45, 45, 102, 105, 120, 116, 117, 114, 101]);
    const upload = uploadedFile({ bytes });

    const response = await createPostHandler({ extractPaperDocument })(
      requestWithFile(upload.file)
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ kind: "extracted_document", document });
    expect(extractPaperDocument).toHaveBeenCalledWith({
      fileName: "paper.pdf",
      mimeType: "application/pdf",
      size: bytes.byteLength,
      bytes: expect.any(Uint8Array)
    });
    const input = extractPaperDocument.mock.calls[0][0];
    expect(input.bytes).toEqual(bytes);
  });

  it.each([
    [
      "non-multipart request",
      new Request("http://localhost/api/papers/extract", { method: "POST" })
    ],
    [
      "missing file",
      new Request("http://localhost/api/papers/extract", {
        method: "POST",
        body: new FormData()
      })
    ]
  ])("rejects %s without invoking extraction", async (_label, request) => {
    const extractPaperDocument = vi.fn();
    const response = await createPostHandler({ extractPaperDocument })(request);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: {
        code: "UNSUPPORTED_FILE_TYPE",
        message: "Submit exactly one PDF file.",
        retryable: false
      }
    });
    expect(extractPaperDocument).not.toHaveBeenCalled();
  });

  it("rejects multipart forms with fields other than exactly one file", async () => {
    const extractPaperDocument = vi.fn();
    const file = uploadedFile().file;
    const response = await createPostHandler({ extractPaperDocument })(
      requestWithFile(file, [["apiKey", "secret-api-key"]])
    );

    expect(response.status).toBe(400);
    expect(extractPaperDocument).not.toHaveBeenCalled();
  });

  it("rejects an oversized Content-Length before parsing multipart form data", async () => {
    const formData = vi.fn();
    const extractPaperDocument = vi.fn();
    const request = {
      headers: new Headers({
        "Content-Type": "multipart/form-data; boundary=test",
        "Content-Length": String(MAX_MULTIPART_REQUEST_BYTES + 1)
      }),
      formData
    } as unknown as Request;

    const response = await createPostHandler({ extractPaperDocument })(request);

    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({ error: { code: "FILE_TOO_LARGE" } });
    expect(formData).not.toHaveBeenCalled();
    expect(extractPaperDocument).not.toHaveBeenCalled();
  });

  it("allows a maximum-size PDF plus ordinary multipart overhead", async () => {
    const upload = uploadedFile({ size: MAX_PDF_BYTES });
    const formData = vi.fn(async () => ({
      entries: () => [["file", upload.file] as [string, FormDataEntryValue]].values()
    }));
    const extractPaperDocument = vi.fn(async () => document);
    const request = {
      headers: new Headers({
        "Content-Type": "multipart/form-data; boundary=test",
        "Content-Length": String(MAX_PDF_BYTES + 1024)
      }),
      formData
    } as unknown as Request;

    const response = await createPostHandler({ extractPaperDocument })(request);

    expect(response.status).toBe(200);
    expect(formData).toHaveBeenCalledOnce();
    expect(extractPaperDocument).toHaveBeenCalledOnce();
  });

  it("rejects an oversized uploaded file before reading its bytes", async () => {
    const upload = uploadedFile({ size: MAX_PDF_BYTES + 1 });
    const extractPaperDocument = vi.fn();

    const response = await createPostHandler({ extractPaperDocument })(
      requestWithFile(upload.file)
    );

    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({ error: { code: "FILE_TOO_LARGE" } });
    expect(upload.arrayBuffer).not.toHaveBeenCalled();
    expect(extractPaperDocument).not.toHaveBeenCalled();
  });

  it.each([
    ["path separator", "../paper.pdf"],
    ["backslash", "papers\\paper.pdf"],
    ["control character", "paper\u0000.pdf"],
    ["surrounding whitespace", " paper.pdf "],
    ["empty filename", ""],
    ["excessively long filename", "a".repeat(256)]
  ])("rejects a %s without exposing upload details", async (_label, fileName) => {
    const upload = uploadedFile({ fileName });
    const extractPaperDocument = vi.fn();

    const response = await createPostHandler({ extractPaperDocument })(
      requestWithFile(upload.file)
    );
    const serialized = await response.text();

    expect(response.status).toBe(400);
    expect(JSON.parse(serialized)).toEqual({
      error: {
        code: "UNSUPPORTED_FILE_TYPE",
        message: "Submit exactly one PDF file.",
        retryable: false
      }
    });
    expect(upload.arrayBuffer).not.toHaveBeenCalled();
    expect(extractPaperDocument).not.toHaveBeenCalled();
    assertRedacted(serialized);
  });

  it.each([
    ["UNSUPPORTED_FILE_TYPE", 400, false],
    ["CORRUPT_PDF", 400, false],
    ["ENCRYPTED_PDF", 400, false],
    ["EMPTY_DOCUMENT", 400, false],
    ["FILE_TOO_LARGE", 413, false],
    ["TOO_MANY_PAGES", 413, false],
    ["MISSING_PROVIDER_CONFIGURATION", 503, false],
    ["PROVIDER_TIMEOUT", 504, true],
    ["PROVIDER_AUTHENTICATION", 502, false],
    ["PROVIDER_RATE_LIMIT", 502, true],
    ["PROVIDER_UPSTREAM", 502, true],
    ["MALFORMED_PROVIDER_RESPONSE", 502, false],
    ["SCHEMA_VALIDATION", 502, false]
  ] as const)("maps %s to HTTP %s and redacts unsafe details", async (code, status, retryable) => {
    const unsafeError = new DocumentExtractionError(
      code,
      "MISTRAL_API_KEY=secret-api-key Bearer private-token https://signed.example.com/private.pdf upload_file_123 private raw response",
      retryable,
      new Error("private internal cause")
    );
    const extractPaperDocument = vi.fn(async () => {
      throw unsafeError;
    });
    const response = await createPostHandler({ extractPaperDocument })(
      requestWithFile(uploadedFile().file)
    );
    const serialized = await response.text();
    const body = JSON.parse(serialized);

    expect(response.status).toBe(status);
    expect(Object.keys(body.error)).toEqual(["code", "message", "retryable"]);
    expect(body.error).toMatchObject({ code, retryable });
    assertRedacted(serialized);
  });

  it("describes empty OCR output as missing readable content", async () => {
    const response = await createPostHandler({
      extractPaperDocument: async () => {
        throw new DocumentExtractionError("EMPTY_DOCUMENT", "private provider detail", false);
      }
    })(requestWithFile(uploadedFile().file));

    expect(await response.json()).toEqual({
      error: {
        code: "EMPTY_DOCUMENT",
        message: "The PDF contains no readable content.",
        retryable: false
      }
    });
  });

  it("maps malformed multipart input and unknown failures to safe errors", async () => {
    const malformed = new Request("http://localhost/api/papers/extract", {
      method: "POST",
      headers: { "Content-Type": "multipart/form-data; boundary=missing" },
      body: "not-a-valid-multipart-body"
    });
    const malformedResponse = await createPostHandler({ extractPaperDocument: vi.fn() })(malformed);
    expect(malformedResponse.status).toBe(400);

    const response = await createPostHandler({
      extractPaperDocument: async () => {
        throw new Error("private raw response private internal cause");
      }
    })(requestWithFile(uploadedFile().file));
    const serialized = await response.text();

    expect(response.status).toBe(502);
    expect(JSON.parse(serialized)).toEqual({
      error: {
        code: "PROVIDER_UPSTREAM",
        message: "The document extraction provider request failed.",
        retryable: false
      }
    });
    assertRedacted(serialized);
  });

  it("rejects malformed successful documents at the HTTP boundary", async () => {
    const response = await createPostHandler({
      extractPaperDocument: async () =>
        ({ ...document, rawResponse: "private raw response" }) as never
    })(requestWithFile(uploadedFile().file));
    const serialized = await response.text();

    expect(response.status).toBe(502);
    assertRedacted(serialized);
  });
});
