/** @vitest-environment node */

import { describe, it } from "vitest";
import { createSyntheticScannedPdf } from "@/server/__fixtures__/createSyntheticScannedPdf";
import { extractPaperDocument } from "@/server/use-cases/extractPaperDocument";

const liveEnabled =
  process.env.RUN_LIVE_MISTRAL_OCR_TESTS === "1" &&
  process.env.PAPERLADDER_DOCUMENT_EXTRACTION_PROVIDER === "mistral" &&
  Boolean(process.env.MISTRAL_API_KEY);

function assertInvariant(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

describe.skipIf(!liveEnabled)("live Mistral OCR", () => {
  it("extracts the synthetic scanned PDF without exposing provider internals", async () => {
    const apiKey = process.env.MISTRAL_API_KEY;
    assertInvariant(apiKey, "Live Mistral OCR smoke requires MISTRAL_API_KEY.");

    const bytes = await createSyntheticScannedPdf();
    const document = await extractPaperDocument({
      fileName: "paperladder-ocr-fixture.pdf",
      mimeType: "application/pdf",
      size: bytes.byteLength,
      bytes
    });
    const expectedModel = process.env.MISTRAL_OCR_MODEL?.trim() || "mistral-ocr-4-0";

    assertInvariant(document.pageCount === 1, "Live OCR returned an unexpected page count.");
    assertInvariant(
      document.pages.some((page) => {
        const pageText = page.blocks.map((block) => block.text).join("\n");
        return /PaperLadder/i.test(pageText) && /Mistral OCR/i.test(pageText);
      }),
      "Live OCR did not return the expected fixture text on one page."
    );
    assertInvariant(
      typeof document.metadata.provider === "string" && document.metadata.provider.length > 0,
      "Live OCR provider metadata was invalid."
    );
    assertInvariant(
      document.metadata.provider === "mistral",
      "Live OCR returned an unexpected provider."
    );
    assertInvariant(
      typeof document.metadata.model === "string" && document.metadata.model.length > 0,
      "Live OCR model metadata was invalid."
    );
    assertInvariant(
      document.metadata.model === expectedModel,
      "Live OCR returned an unexpected model."
    );
    assertInvariant(document.metadata.durationMs >= 0, "Live OCR duration was invalid.");

    const serialized = JSON.stringify(document);
    assertInvariant(!serialized.includes(apiKey), "Live OCR result exposed the API key.");
    assertInvariant(
      !serialized.includes("MISTRAL_API_KEY"),
      "Live OCR result exposed the API-key environment variable."
    );
    assertInvariant(
      !/authorization/i.test(serialized),
      "Live OCR result exposed authorization data."
    );
    assertInvariant(!/https?:\/\//i.test(serialized), "Live OCR result exposed a signed URL.");
    assertInvariant(
      !/upload(?:ed)?(?:_|-)?(?:file(?:_|-)?)?id|"upload(?:ed)?"\s*:|file(?:_|-)?id|image(?:_|-)?bytes|image(?:_|-)?base64|raw(?:_|-)?provider(?:_|-)?response/i.test(
        serialized
      ),
      "Live OCR result exposed provider internals."
    );
  }, 130_000);
});
