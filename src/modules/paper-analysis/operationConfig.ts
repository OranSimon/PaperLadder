import type { StructuredGenerationSettings } from "@/modules/llm/types";

export const overviewOperationSettings: StructuredGenerationSettings = {
  responseFormat: "json_object",
  maxOutputTokens: 6_000,
  thinking: "disabled",
  timeoutMs: 90_000,
  transientRetryLimit: 1
};

export const conceptOperationSettings: StructuredGenerationSettings = {
  responseFormat: "json_object",
  maxOutputTokens: 10_000,
  thinking: "disabled",
  timeoutMs: 90_000,
  transientRetryLimit: 1
};

export const argumentOperationSettings: StructuredGenerationSettings = {
  responseFormat: "json_object",
  maxOutputTokens: 16_000,
  thinking: "enabled",
  reasoningEffort: "high",
  timeoutMs: 120_000,
  transientRetryLimit: 1
};
