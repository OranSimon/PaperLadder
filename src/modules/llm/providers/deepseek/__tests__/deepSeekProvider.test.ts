import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { LLMProviderError } from "../../../errors";
import type { StructuredGenerationRequest } from "../../../types";
import {
  LLMProviderConfigurationError,
  getConfiguredLLMProviderName
} from "../../../providerRegistry";
import { loadDeepSeekConfig, type DeepSeekConfig } from "../deepSeekConfig";
import { DeepSeekProvider } from "../deepSeekProvider";
import { defaultDeepSeekTransport, type DeepSeekTransport } from "../deepSeekTransport";

const config: DeepSeekConfig = {
  apiKey: "test-key",
  baseUrl: "https://api.deepseek.com",
  model: "deepseek-v4-pro"
};

const validResponseBody = {
  id: "response_1",
  model: "deepseek-v4-pro",
  choices: [
    {
      message: {
        content: JSON.stringify({ answer: "grounded" }),
        reasoning_content: "private chain of thought"
      }
    }
  ],
  usage: { prompt_tokens: 12, completion_tokens: 4 }
};

function response(body: unknown, status = 200, headers?: HeadersInit): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers }
  });
}

function request(
  overrides: Partial<StructuredGenerationRequest<{ answer: string }>> = {}
): StructuredGenerationRequest<{ answer: string }> {
  return {
    operation: "overview",
    schemaName: "overview",
    messages: [
      { role: "system", content: "Use supplied evidence." },
      { role: "user", content: "Return JSON." }
    ],
    schema: z.object({ answer: z.string() }),
    settings: {
      responseFormat: "json_object",
      maxOutputTokens: 1_000,
      thinking: "disabled"
    },
    ...overrides
  };
}

function parseCapturedBody(
  transport: ReturnType<typeof vi.fn<DeepSeekTransport>>
): Record<string, unknown> {
  const body = transport.mock.calls[0]?.[1].body;
  expect(typeof body).toBe("string");
  return JSON.parse(body as string) as Record<string, unknown>;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("DeepSeek transport boundary", () => {
  it("does not call fetch from a browser runtime", async () => {
    const fakeFetch = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fakeFetch);

    await expect(
      defaultDeepSeekTransport("https://api.deepseek.com/chat/completions", { method: "POST" })
    ).rejects.toThrow("DeepSeek transport is server-only.");
    expect(fakeFetch).not.toHaveBeenCalled();
  });
});

describe("DeepSeek configuration", () => {
  it("loads server configuration with documented defaults", () => {
    expect(loadDeepSeekConfig({ NODE_ENV: "test", DEEPSEEK_API_KEY: " test-key " })).toEqual(
      config
    );
  });

  it("normalizes configured model and base URL", () => {
    expect(
      loadDeepSeekConfig({
        NODE_ENV: "test",
        DEEPSEEK_API_KEY: " test-key ",
        DEEPSEEK_BASE_URL: " https://deepseek.example/v1/ ",
        DEEPSEEK_MODEL: " custom-model "
      })
    ).toEqual({
      apiKey: "test-key",
      baseUrl: "https://deepseek.example/v1",
      model: "custom-model"
    });
  });

  it("fails safely when DeepSeek is selected without an API key", () => {
    expect(() => loadDeepSeekConfig({ NODE_ENV: "test", DEEPSEEK_API_KEY: "   " })).toThrowError(
      expect.objectContaining({
        code: "AUTHENTICATION",
        retryable: false,
        message: "DeepSeek is selected but DEEPSEEK_API_KEY is missing."
      })
    );
  });
});

describe("configured LLM provider name", () => {
  it("defaults tests and development to mock", () => {
    expect(getConfiguredLLMProviderName({ NODE_ENV: "test" })).toBe("mock");
    expect(getConfiguredLLMProviderName({ NODE_ENV: "development" })).toBe("mock");
  });

  it("accepts explicit mock and DeepSeek providers", () => {
    expect(
      getConfiguredLLMProviderName({
        NODE_ENV: "production",
        PAPERLADDER_LLM_PROVIDER: " mock "
      })
    ).toBe("mock");
    expect(
      getConfiguredLLMProviderName({
        NODE_ENV: "production",
        PAPERLADDER_LLM_PROVIDER: " deepseek "
      })
    ).toBe("deepseek");
  });

  it("requires an explicit supported provider outside tests and development", () => {
    const invalidEnvironments: NodeJS.ProcessEnv[] = [
      { NODE_ENV: "production" },
      { NODE_ENV: "production", PAPERLADDER_LLM_PROVIDER: "unsupported" }
    ];
    for (const env of invalidEnvironments) {
      expect(() => getConfiguredLLMProviderName(env)).toThrowError(
        expect.objectContaining({
          name: "LLMProviderConfigurationError",
          code: "MISSING_PROVIDER_CONFIGURATION",
          retryable: false
        } satisfies Partial<LLMProviderConfigurationError>)
      );
    }
  });
});

describe("DeepSeek request and response mapping", () => {
  it("maps OpenAI-compatible request fields and returns only validated final content", async () => {
    const transport = vi.fn<DeepSeekTransport>(async () => response(validResponseBody));
    const provider = new DeepSeekProvider(config, { transport, now: () => 1_000 });

    const result = await provider.generateStructured(request());

    expect(transport).toHaveBeenCalledTimes(1);
    expect(transport.mock.calls[0]?.[0]).toBe("https://api.deepseek.com/chat/completions");
    const init = transport.mock.calls[0]?.[1];
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer test-key");
    expect(new Headers(init?.headers).get("Content-Type")).toBe("application/json");
    expect(parseCapturedBody(transport)).toMatchObject({
      model: "deepseek-v4-pro",
      messages: request().messages,
      response_format: { type: "json_object" },
      max_tokens: 1_000,
      thinking: { type: "disabled" }
    });
    expect(result).toEqual({
      output: { answer: "grounded" },
      provider: "deepseek",
      model: "deepseek-v4-pro",
      durationMs: 0,
      usage: { inputTokens: 12, outputTokens: 4 }
    });
    expect(JSON.stringify(result)).not.toContain("reasoning_content");
    expect(JSON.stringify(result)).not.toContain("private chain of thought");
  });

  it("maps argument thinking and reasoning effort without temperature-like fields", async () => {
    const transport = vi.fn<DeepSeekTransport>(async () => response(validResponseBody));
    const provider = new DeepSeekProvider(config, { transport });

    await provider.generateStructured(
      request({
        operation: "arguments",
        settings: {
          responseFormat: "json_object",
          maxOutputTokens: 16_000,
          thinking: "enabled",
          reasoningEffort: "high"
        }
      })
    );

    const body = parseCapturedBody(transport);
    expect(body).toMatchObject({
      thinking: { type: "enabled" },
      reasoning_effort: "high"
    });
    expect(body).not.toHaveProperty("temperature");
    expect(body).not.toHaveProperty("top_p");
    expect(body).not.toHaveProperty("presence_penalty");
    expect(body).not.toHaveProperty("frequency_penalty");
  });

  it("maps overview requests to disabled thinking", async () => {
    const transport = vi.fn<DeepSeekTransport>(async () => response(validResponseBody));
    const provider = new DeepSeekProvider(config, { transport });

    await provider.generateStructured(request());

    expect(parseCapturedBody(transport)).toMatchObject({ thinking: { type: "disabled" } });
  });

  it("rejects malformed final JSON without retrying", async () => {
    const transport = vi.fn<DeepSeekTransport>(async () =>
      response({
        ...validResponseBody,
        choices: [{ message: { content: "{not-json", reasoning_content: "private" } }]
      })
    );
    const provider = new DeepSeekProvider(config, { transport });

    await expect(provider.generateStructured(request())).rejects.toMatchObject({
      code: "MALFORMED_JSON",
      retryable: false
    });
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it("rejects a non-JSON response envelope as malformed without retrying", async () => {
    const rawMarker = "private-non-json-response-marker";
    const transport = vi.fn<DeepSeekTransport>(
      async () =>
        new Response(rawMarker, {
          status: 200,
          headers: { "Content-Type": "text/plain" }
        })
    );
    const sleep = vi.fn(async () => undefined);
    const provider = new DeepSeekProvider(config, { transport, sleep });

    const error = await provider.generateStructured(request()).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(LLMProviderError);
    expect(error).toMatchObject({
      code: "MALFORMED_JSON",
      retryable: false
    });
    expect(JSON.stringify(error)).not.toContain(rawMarker);
    expect(transport).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("rejects an invalid response envelope with sanitized issues and no retry", async () => {
    const rawMarker = "private-invalid-envelope-value";
    const dynamicKey = "private-dynamic-envelope-key";
    const reasoningMarker = "private-envelope-reasoning";
    const transport = vi.fn<DeepSeekTransport>(async () =>
      response({
        model: rawMarker,
        choices: {
          [dynamicKey]: {
            message: {
              content: JSON.stringify({ answer: "grounded" }),
              reasoning_content: reasoningMarker
            }
          }
        }
      })
    );
    const sleep = vi.fn(async () => undefined);
    const provider = new DeepSeekProvider(config, { transport, sleep });

    const error = await provider.generateStructured(request()).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(LLMProviderError);
    expect(error).toMatchObject({
      code: "SCHEMA_VALIDATION",
      retryable: false,
      issues: [{ path: "*", message: "Value failed schema validation." }]
    });
    expect(JSON.stringify(error)).not.toContain(rawMarker);
    expect(JSON.stringify(error)).not.toContain(dynamicKey);
    expect(JSON.stringify(error)).not.toContain(reasoningMarker);
    expect(transport).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("rejects invalid stage output with sanitized issues and no retry", async () => {
    const rawMarker = "private-raw-response-marker";
    const transport = vi.fn<DeepSeekTransport>(async () =>
      response({
        ...validResponseBody,
        choices: [{ message: { content: JSON.stringify({ answer: rawMarker }) } }]
      })
    );
    const provider = new DeepSeekProvider(config, { transport });

    const error = await provider
      .generateStructured(request({ schema: z.object({ answer: z.enum(["grounded", "cited"]) }) }))
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(LLMProviderError);
    expect(error).toMatchObject({
      code: "SCHEMA_VALIDATION",
      retryable: false,
      issues: [{ path: "*", message: "Value failed schema validation." }]
    });
    expect(JSON.stringify(error)).not.toContain(rawMarker);
    expect(transport).toHaveBeenCalledTimes(1);
  });
});

describe("DeepSeek bounded transient retry", () => {
  it("retries one 429 and honors capped Retry-After", async () => {
    const transport = vi
      .fn<DeepSeekTransport>()
      .mockResolvedValueOnce(
        response({ error: "private upstream response" }, 429, { "Retry-After": "10" })
      )
      .mockResolvedValueOnce(response(validResponseBody));
    const sleep = vi.fn(async () => undefined);
    const provider = new DeepSeekProvider(config, { transport, sleep });

    await expect(provider.generateStructured(request())).resolves.toMatchObject({
      output: { answer: "grounded" }
    });
    expect(transport).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(2_000);
  });

  it("retries one empty final content with the short backoff", async () => {
    const transport = vi
      .fn<DeepSeekTransport>()
      .mockResolvedValueOnce(
        response({ ...validResponseBody, choices: [{ message: { content: "   " } }] })
      )
      .mockResolvedValueOnce(response(validResponseBody));
    const sleep = vi.fn(async () => undefined);
    const provider = new DeepSeekProvider(config, { transport, sleep });

    await expect(provider.generateStructured(request())).resolves.toMatchObject({
      output: { answer: "grounded" }
    });
    expect(transport).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(250);
  });

  it("aborts a timed-out attempt and retries once", async () => {
    vi.useFakeTimers();
    const transport = vi
      .fn<DeepSeekTransport>()
      .mockImplementationOnce(
        async (_url, init) =>
          await new Promise<Response>((_resolve, reject) => {
            init.signal?.addEventListener("abort", () => {
              reject(new DOMException("private timeout reason", "AbortError"));
            });
          })
      )
      .mockResolvedValueOnce(response(validResponseBody));
    const sleep = vi.fn(async () => undefined);
    const provider = new DeepSeekProvider(config, { transport, sleep });

    const resultPromise = provider.generateStructured(
      request({
        settings: {
          responseFormat: "json_object",
          maxOutputTokens: 1_000,
          thinking: "disabled",
          timeoutMs: 10
        }
      })
    );
    await vi.advanceTimersByTimeAsync(10);

    await expect(resultPromise).resolves.toMatchObject({ output: { answer: "grounded" } });
    expect(transport).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(250);
  });

  it("retries one network failure without exposing its reason", async () => {
    const transport = vi
      .fn<DeepSeekTransport>()
      .mockRejectedValueOnce(new TypeError("private network reason"))
      .mockResolvedValueOnce(response(validResponseBody));
    const sleep = vi.fn(async () => undefined);
    const provider = new DeepSeekProvider(config, { transport, sleep });

    await expect(provider.generateStructured(request())).resolves.toMatchObject({
      output: { answer: "grounded" }
    });
    expect(transport).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(250);
  });

  it("retries a response body read failure without exposing its reason", async () => {
    const reasonMarker = "private-body-read-network-reason";
    const unreadableResponse = response(validResponseBody);
    vi.spyOn(unreadableResponse, "text").mockRejectedValueOnce(new TypeError(reasonMarker));
    const transport = vi
      .fn<DeepSeekTransport>()
      .mockResolvedValueOnce(unreadableResponse)
      .mockResolvedValueOnce(response(validResponseBody));
    const sleep = vi.fn(async () => undefined);
    const provider = new DeepSeekProvider(config, { transport, sleep });

    const result = await provider.generateStructured(request());

    expect(result).toMatchObject({ output: { answer: "grounded" } });
    expect(JSON.stringify(result)).not.toContain(reasonMarker);
    expect(transport).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(250);
  });

  it("classifies an aborted response body read as a retryable timeout", async () => {
    const reasonMarker = "private-body-read-abort-reason";
    const unreadableResponse = response(validResponseBody);
    vi.spyOn(unreadableResponse, "text").mockRejectedValue(
      new DOMException(reasonMarker, "AbortError")
    );
    const transport = vi.fn<DeepSeekTransport>(async () => unreadableResponse);
    const sleep = vi.fn(async () => undefined);
    const provider = new DeepSeekProvider(config, { transport, sleep });

    const error = await provider.generateStructured(request()).catch((caught: unknown) => caught);

    expect(error).toMatchObject({ code: "TIMEOUT", retryable: true });
    expect(JSON.stringify(error)).not.toContain(reasonMarker);
    expect(transport).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(250);
  });

  it("does not retry authentication failures or expose response and API key values", async () => {
    const rawMarker = "private-upstream-response-marker";
    const transport = vi.fn<DeepSeekTransport>(async () => response({ error: rawMarker }, 401));
    const sleep = vi.fn(async () => undefined);
    const provider = new DeepSeekProvider(config, { transport, sleep });

    const error = await provider.generateStructured(request()).catch((caught: unknown) => caught);

    expect(error).toMatchObject({ code: "AUTHENTICATION", retryable: false });
    expect(JSON.stringify(error)).not.toContain(rawMarker);
    expect(JSON.stringify(error)).not.toContain(config.apiKey);
    expect(transport).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("does not retry ordinary 4xx responses", async () => {
    const transport = vi.fn<DeepSeekTransport>(async () => response({ error: "bad request" }, 400));
    const sleep = vi.fn(async () => undefined);
    const provider = new DeepSeekProvider(config, { transport, sleep });

    await expect(provider.generateStructured(request())).rejects.toMatchObject({
      code: "UPSTREAM",
      retryable: false
    });
    expect(transport).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("bounds initial 5xx retries to two total attempts", async () => {
    const transport = vi.fn<DeepSeekTransport>(async () => response({ error: "unavailable" }, 500));
    const sleep = vi.fn(async () => undefined);
    const provider = new DeepSeekProvider(config, { transport, sleep });

    await expect(provider.generateStructured(request())).rejects.toMatchObject({
      code: "UPSTREAM",
      retryable: true
    });
    expect(transport).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it("does not transiently retry repair requests", async () => {
    const transport = vi.fn<DeepSeekTransport>(async () => response({ error: "unavailable" }, 500));
    const sleep = vi.fn(async () => undefined);
    const provider = new DeepSeekProvider(config, { transport, sleep });

    await expect(
      provider.generateStructured(
        request({
          operation: "repair",
          settings: {
            responseFormat: "json_object",
            maxOutputTokens: 1_000,
            thinking: "disabled",
            transientRetryLimit: 0
          }
        })
      )
    ).rejects.toMatchObject({ code: "UPSTREAM" });
    expect(transport).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });
});
