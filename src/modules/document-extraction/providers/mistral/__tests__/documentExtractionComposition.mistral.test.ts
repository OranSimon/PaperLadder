import { describe, expect, it, vi } from "vitest";
import { createDocumentExtractionProvider } from "@/server/documentExtractionComposition";
import { MistralOcrProvider } from "../mistralOcrProvider";

describe("Mistral document extraction composition", () => {
  it("uses the injected fetch with Mistral configuration", async () => {
    const fetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            model: "mistral-test",
            pages: [
              {
                index: 0,
                markdown: "Extracted paper text.",
                blocks: [{ type: "text", content: "Extracted paper text." }]
              }
            ]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
    );
    const composed = createDocumentExtractionProvider({
      env: {
        NODE_ENV: "test",
        PAPERLADDER_DOCUMENT_EXTRACTION_PROVIDER: "mistral",
        MISTRAL_API_KEY: "test-key",
        MISTRAL_OCR_BASE_URL: "https://mistral.example.com",
        MISTRAL_OCR_MODEL: "mistral-test"
      },
      fetch
    });

    expect(composed.providerName).toBe("mistral");
    expect(composed.provider).toBeInstanceOf(MistralOcrProvider);
    await expect(
      composed.provider.extract({
        kind: "url",
        fileName: "paper.pdf",
        mimeType: "application/pdf",
        url: "https://storage.example.com/paper.pdf"
      })
    ).resolves.toMatchObject({ metadata: { provider: "mistral", model: "mistral-test" } });
    expect(fetch).toHaveBeenCalledWith(
      "https://mistral.example.com/v1/ocr",
      expect.objectContaining({ method: "POST" })
    );
  });
});
