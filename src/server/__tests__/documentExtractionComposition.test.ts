import { describe, expect, it } from "vitest";
import { MockDocumentExtractionProvider } from "@/modules/document-extraction/mockDocumentExtractionProvider";
import { createDocumentExtractionProvider } from "../documentExtractionComposition";

function testEnv(values: Record<string, string> = {}): NodeJS.ProcessEnv {
  return { NODE_ENV: "test", ...values };
}

function expectMissingConfiguration(operation: () => unknown): void {
  let error: unknown;
  try {
    operation();
  } catch (caught) {
    error = caught;
  }
  expect(error).toMatchObject({ code: "MISSING_PROVIDER_CONFIGURATION", retryable: false });
}

describe("createDocumentExtractionProvider", () => {
  it("defaults to the deterministic mock provider when selection is unset", () => {
    const composed = createDocumentExtractionProvider({ env: testEnv() });

    expect(composed.providerName).toBe("mock");
    expect(composed.provider).toBeInstanceOf(MockDocumentExtractionProvider);
  });

  it("uses the mock provider when explicitly selected", () => {
    const composed = createDocumentExtractionProvider({
      env: testEnv({ PAPERLADDER_DOCUMENT_EXTRACTION_PROVIDER: "mock" })
    });

    expect(composed.providerName).toBe("mock");
    expect(composed.provider).toBeInstanceOf(MockDocumentExtractionProvider);
  });

  it("rejects an unknown provider selection", () => {
    expectMissingConfiguration(() =>
      createDocumentExtractionProvider({
        env: testEnv({ PAPERLADDER_DOCUMENT_EXTRACTION_PROVIDER: "unknown" })
      })
    );
  });

  it("rejects Mistral selection without required configuration", () => {
    expectMissingConfiguration(() =>
      createDocumentExtractionProvider({
        env: testEnv({ PAPERLADDER_DOCUMENT_EXTRACTION_PROVIDER: "mistral" })
      })
    );
  });
});
