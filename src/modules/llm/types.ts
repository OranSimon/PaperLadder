import type { z } from "zod";

export type LLMMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export interface StructuredGenerationSettings {
  responseFormat: "json_object";
  maxOutputTokens: number;
  thinking: "enabled" | "disabled";
  reasoningEffort?: "high" | "max";
  timeoutMs?: number;
  transientRetryLimit?: 0 | 1;
}

export interface StructuredGenerationRequest<T> {
  operation: "overview" | "concepts" | "arguments" | "repair";
  schemaName: string;
  messages: LLMMessage[];
  schema: z.ZodType<T>;
  settings: StructuredGenerationSettings;
}

export interface StructuredGenerationResult<T> {
  output: T;
  provider: string;
  model: string;
  durationMs: number;
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
  };
}
