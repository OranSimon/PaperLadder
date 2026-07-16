import { LLMProviderError, isLLMProviderError } from "../../errors";
import type { StructuredGenerationProvider } from "../../provider";
import { structuredGenerationRequestSchema } from "../../schemas";
import type { StructuredGenerationRequest, StructuredGenerationResult } from "../../types";
import type { DeepSeekConfig } from "./deepSeekConfig";
import { mapDeepSeekResponse, toSafeDeepSeekIssues } from "./deepSeekResponseMapper";
import { defaultDeepSeekTransport, type DeepSeekTransport } from "./deepSeekTransport";

const MAX_RETRY_AFTER_MS = 2_000;
const RETRY_DELAYS_MS = [250, 750] as const;

type Sleep = (milliseconds: number) => Promise<void>;

export interface DeepSeekProviderDependencies {
  transport?: DeepSeekTransport;
  sleep?: Sleep;
  now?: () => number;
}

function defaultSleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function createHttpError(status: number): LLMProviderError {
  if (status === 401 || status === 403) {
    return new LLMProviderError("AUTHENTICATION", "DeepSeek authentication failed.", false);
  }
  if (status === 429) {
    return new LLMProviderError("RATE_LIMIT", "DeepSeek rate limit was reached.", true);
  }
  if (status >= 500) {
    return new LLMProviderError("UPSTREAM", "DeepSeek is temporarily unavailable.", true);
  }
  return new LLMProviderError("UPSTREAM", "DeepSeek rejected the request.", false);
}

function parseRetryAfter(value: string | null, now: number): number | undefined {
  if (value === null) return undefined;

  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(Math.round(seconds * 1_000), MAX_RETRY_AFTER_MS);
  }

  const retryAt = Date.parse(value);
  if (Number.isNaN(retryAt)) return undefined;
  return Math.min(Math.max(0, retryAt - now), MAX_RETRY_AFTER_MS);
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && "name" in error && error.name === "AbortError"
  );
}

function createRequestBody<T>(
  config: DeepSeekConfig,
  request: StructuredGenerationRequest<T>
): Record<string, unknown> {
  return {
    model: config.model,
    messages: request.messages,
    response_format: { type: "json_object" },
    max_tokens: request.settings.maxOutputTokens,
    thinking: { type: request.settings.thinking },
    ...(request.settings.reasoningEffort === undefined
      ? {}
      : { reasoning_effort: request.settings.reasoningEffort })
  };
}

export class DeepSeekProvider implements StructuredGenerationProvider {
  readonly name = "deepseek";
  readonly model: string;

  private readonly transport: DeepSeekTransport;
  private readonly sleep: Sleep;
  private readonly now: () => number;

  constructor(
    private readonly config: DeepSeekConfig,
    dependencies: DeepSeekProviderDependencies = {}
  ) {
    this.model = config.model;
    this.transport = dependencies.transport ?? defaultDeepSeekTransport;
    this.sleep = dependencies.sleep ?? defaultSleep;
    this.now = dependencies.now ?? Date.now;
  }

  async generateStructured<T>(
    request: StructuredGenerationRequest<T>
  ): Promise<StructuredGenerationResult<T>> {
    const startedAt = this.now();
    const parsedRequest = structuredGenerationRequestSchema.safeParse(request);
    if (!parsedRequest.success) {
      throw new LLMProviderError(
        "SCHEMA_VALIDATION",
        "Structured generation request failed validation.",
        false,
        toSafeDeepSeekIssues(parsedRequest.error.issues)
      );
    }

    const validatedRequest = parsedRequest.data as StructuredGenerationRequest<T> & {
      settings: StructuredGenerationRequest<T>["settings"] & { transientRetryLimit: 0 | 1 };
    };
    const requestBody = createRequestBody(this.config, validatedRequest);
    const retryLimit = validatedRequest.settings.transientRetryLimit;

    for (let attempt = 0; attempt <= retryLimit; attempt += 1) {
      const controller = new AbortController();
      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      let timedOut = false;
      let retryAfterMs: number | undefined;

      if (validatedRequest.settings.timeoutMs !== undefined) {
        timeoutId = setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, validatedRequest.settings.timeoutMs);
      }

      try {
        const response = await this.transport(`${this.config.baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.config.apiKey}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify(requestBody),
          signal: controller.signal
        });

        if (!response.ok) {
          retryAfterMs = parseRetryAfter(response.headers.get("Retry-After"), this.now());
          throw createHttpError(response.status);
        }

        const responseText = await response.text();
        let responseBody: unknown;
        try {
          responseBody = JSON.parse(responseText);
        } catch {
          throw new LLMProviderError(
            "MALFORMED_JSON",
            "DeepSeek returned an invalid response envelope.",
            false
          );
        }

        const mapped = mapDeepSeekResponse(responseBody, request.schema);
        return {
          output: mapped.output,
          provider: this.name,
          model: mapped.model,
          durationMs: Math.max(0, this.now() - startedAt),
          ...(mapped.usage === undefined ? {} : { usage: mapped.usage })
        };
      } catch (error) {
        const providerError = isLLMProviderError(error)
          ? error
          : timedOut || isAbortError(error)
            ? new LLMProviderError("TIMEOUT", "DeepSeek request timed out.", true)
            : new LLMProviderError("UPSTREAM", "DeepSeek request failed.", true);

        if (!providerError.retryable || attempt >= retryLimit) {
          throw providerError;
        }

        const delay =
          retryAfterMs ?? RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
        await this.sleep(delay);
      } finally {
        if (timeoutId !== undefined) clearTimeout(timeoutId);
      }
    }

    throw new LLMProviderError("UPSTREAM", "DeepSeek request failed.", true);
  }
}
