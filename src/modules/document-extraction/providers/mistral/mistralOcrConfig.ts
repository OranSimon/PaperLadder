import { DocumentExtractionError } from "../../errors";

export interface MistralOcrConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
}

const DEFAULT_BASE_URL = "https://api.mistral.ai";
const DEFAULT_MODEL = "mistral-ocr-4-0";
const DEFAULT_TIMEOUT_MS = 120_000;

function configurationError(message: string): DocumentExtractionError {
  return new DocumentExtractionError("MISSING_PROVIDER_CONFIGURATION", message, false);
}

function normalizeBaseUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw configurationError("Mistral OCR base URL is invalid.");
  }

  const isLocalHttp = url.protocol === "http:" && url.hostname === "localhost";
  if (url.protocol !== "https:" && !isLocalHttp) {
    throw configurationError("Mistral OCR base URL must use HTTPS.");
  }

  return url.toString().replace(/\/$/, "");
}

function parseTimeout(value: string | undefined): number {
  if (value === undefined) return DEFAULT_TIMEOUT_MS;

  const timeoutMs = Number(value.trim());
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
    throw configurationError("Mistral OCR timeout must be a positive integer.");
  }
  return timeoutMs;
}

export function loadMistralOcrConfig(env: NodeJS.ProcessEnv): MistralOcrConfig {
  const apiKey = env.MISTRAL_API_KEY?.trim();
  if (!apiKey) {
    throw configurationError("Mistral OCR is selected but MISTRAL_API_KEY is missing.");
  }

  const configuredBaseUrl = env.MISTRAL_OCR_BASE_URL?.trim();
  if (env.MISTRAL_OCR_BASE_URL !== undefined && !configuredBaseUrl) {
    throw configurationError("Mistral OCR base URL is invalid.");
  }

  const configuredModel = env.MISTRAL_OCR_MODEL?.trim();
  if (env.MISTRAL_OCR_MODEL !== undefined && !configuredModel) {
    throw configurationError("Mistral OCR model is missing.");
  }

  return {
    apiKey,
    baseUrl: normalizeBaseUrl(configuredBaseUrl ?? DEFAULT_BASE_URL),
    model: configuredModel ?? DEFAULT_MODEL,
    timeoutMs: parseTimeout(env.MISTRAL_OCR_TIMEOUT_MS)
  };
}
