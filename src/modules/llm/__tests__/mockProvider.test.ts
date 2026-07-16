import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { LLMProviderError } from "../errors";
import { MockLLMProvider, type MockStructuredResolver } from "../mockProvider";

describe("mock structured-generation provider", () => {
  it("returns a resolver fixture through the provider-neutral boundary", async () => {
    const resolver = vi.fn((request: unknown) => {
      expect(request).not.toHaveProperty("value");
      return { answer: "grounded" };
    });
    const provider = new MockLLMProvider("mock-model", resolver);

    const result = await provider.generateStructured({
      operation: "overview",
      schemaName: "overview",
      messages: [{ role: "user", content: "Return JSON." }],
      schema: z.object({ answer: z.string() }),
      settings: {
        responseFormat: "json_object",
        maxOutputTokens: 1_000,
        thinking: "disabled"
      }
    });

    expect(result.output).toEqual({ answer: "grounded" });
    expect(result.provider).toBe("mock");
    expect(result.model).toBe("mock-model");
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
    expect(resolver).toHaveBeenCalledTimes(1);
  });

  it("maps invalid resolver fixtures to a safe schema-validation error", async () => {
    const provider = new MockLLMProvider("mock-model", () => ({ answer: 42 }));

    const promise = provider.generateStructured({
      operation: "concepts",
      schemaName: "concepts",
      messages: [{ role: "user", content: "Return JSON." }],
      schema: z.object({ answer: z.string() }),
      settings: {
        responseFormat: "json_object",
        maxOutputTokens: 1_000,
        thinking: "disabled"
      }
    });

    await expect(promise).rejects.toMatchObject({
      name: "LLMProviderError",
      code: "SCHEMA_VALIDATION",
      retryable: false,
      issues: [{ path: "*", message: "Value failed schema validation." }]
    } satisfies Partial<LLMProviderError>);
  });

  it("does not expose an invalid resolver value in safe issues", async () => {
    const rawMarker = "private-raw-response-marker";
    const provider = new MockLLMProvider("mock-model", () => ({ answer: rawMarker }));

    const promise = provider.generateStructured({
      operation: "overview",
      schemaName: "overview",
      messages: [{ role: "user", content: "Return JSON." }],
      schema: z.object({ answer: z.enum(["grounded", "cited"]) }),
      settings: {
        responseFormat: "json_object",
        maxOutputTokens: 1_000,
        thinking: "disabled"
      }
    });

    await expect(promise).rejects.not.toHaveProperty("message", expect.stringContaining(rawMarker));
    await expect(promise).rejects.not.toHaveProperty(
      "issues",
      expect.arrayContaining([
        expect.objectContaining({ message: expect.stringContaining(rawMarker) })
      ])
    );
  });

  it("does not expose input-controlled record keys in safe issue paths", async () => {
    const rawKeyMarker = "private-raw-key";
    const provider = new MockLLMProvider("mock-model", () => ({ [rawKeyMarker]: 42 }));

    const error = await provider
      .generateStructured({
        operation: "concepts",
        schemaName: "concepts",
        messages: [{ role: "user", content: "Return JSON." }],
        schema: z.record(z.string()),
        settings: {
          responseFormat: "json_object",
          maxOutputTokens: 1_000,
          thinking: "disabled"
        }
      })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(LLMProviderError);
    expect(error).toMatchObject({
      issues: [{ path: "*", message: "Value failed schema validation." }]
    });
    expect(JSON.stringify(error)).not.toContain(rawKeyMarker);
  });

  it("defaults transient retries by initial or repair operation", async () => {
    const resolver = vi.fn<MockStructuredResolver>(() => ({ answer: "grounded" }));
    const provider = new MockLLMProvider("mock-model", resolver);
    const baseRequest = {
      schemaName: "answer",
      messages: [{ role: "user" as const, content: "Return JSON." }],
      schema: z.object({ answer: z.string() }),
      settings: {
        responseFormat: "json_object" as const,
        maxOutputTokens: 1_000,
        thinking: "disabled" as const
      }
    };

    await provider.generateStructured({ operation: "overview", ...baseRequest });
    await provider.generateStructured({ operation: "repair", ...baseRequest });

    expect(resolver.mock.calls[0]?.[0].settings.transientRetryLimit).toBe(1);
    expect(resolver.mock.calls[1]?.[0].settings.transientRetryLimit).toBe(0);
  });
});
