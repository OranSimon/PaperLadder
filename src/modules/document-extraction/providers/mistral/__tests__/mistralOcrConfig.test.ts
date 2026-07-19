import { describe, expect, it } from "vitest";
import { DocumentExtractionError } from "../../../errors";
import { loadMistralOcrConfig } from "../mistralOcrConfig";

interface MistralEnvironment {
  MISTRAL_API_KEY?: string;
  MISTRAL_OCR_BASE_URL?: string;
  MISTRAL_OCR_MODEL?: string;
  MISTRAL_OCR_TIMEOUT_MS?: string;
}

function env(values: MistralEnvironment): NodeJS.ProcessEnv {
  return { ...values, NODE_ENV: "test" };
}

describe("loadMistralOcrConfig", () => {
  it("loads documented defaults and trims the API key", () => {
    expect(loadMistralOcrConfig(env({ MISTRAL_API_KEY: " test-key " }))).toEqual({
      apiKey: "test-key",
      baseUrl: "https://api.mistral.ai",
      model: "mistral-ocr-4-0",
      timeoutMs: 120_000
    });
  });

  it("normalizes explicit configuration", () => {
    expect(
      loadMistralOcrConfig(
        env({
          MISTRAL_API_KEY: "test-key",
          MISTRAL_OCR_BASE_URL: "https://mistral.example/v1/ ",
          MISTRAL_OCR_MODEL: " custom-ocr ",
          MISTRAL_OCR_TIMEOUT_MS: " 45000 "
        })
      )
    ).toEqual({
      apiKey: "test-key",
      baseUrl: "https://mistral.example/v1",
      model: "custom-ocr",
      timeoutMs: 45_000
    });
  });

  it("permits an HTTP localhost endpoint for local development", () => {
    expect(
      loadMistralOcrConfig(
        env({
          MISTRAL_API_KEY: "test-key",
          MISTRAL_OCR_BASE_URL: "http://localhost:8080/"
        })
      ).baseUrl
    ).toBe("http://localhost:8080");
  });

  const invalidEnvironments: Array<
    [description: string, values: MistralEnvironment, code: "MISSING_PROVIDER_CONFIGURATION"]
  > = [
    ["a missing API key", {}, "MISSING_PROVIDER_CONFIGURATION"],
    [
      "a non-HTTPS non-localhost base URL",
      { MISTRAL_API_KEY: "test-key", MISTRAL_OCR_BASE_URL: "http://mistral.example" },
      "MISSING_PROVIDER_CONFIGURATION"
    ],
    [
      "an empty model",
      { MISTRAL_API_KEY: "test-key", MISTRAL_OCR_MODEL: "   " },
      "MISSING_PROVIDER_CONFIGURATION"
    ],
    [
      "an invalid timeout",
      { MISTRAL_API_KEY: "test-key", MISTRAL_OCR_TIMEOUT_MS: "not-a-number" },
      "MISSING_PROVIDER_CONFIGURATION"
    ]
  ];

  it.each(invalidEnvironments)("rejects %s", (_description, values, code) => {
    expect(() => loadMistralOcrConfig(env(values))).toThrowError(
      expect.objectContaining({
        code,
        retryable: false
      } satisfies Partial<DocumentExtractionError>)
    );
  });
});
