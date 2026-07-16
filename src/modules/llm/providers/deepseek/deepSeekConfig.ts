import { LLMProviderError } from "../../errors";

export interface DeepSeekConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export function loadDeepSeekConfig(env: NodeJS.ProcessEnv): DeepSeekConfig {
  const apiKey = env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) {
    throw new LLMProviderError(
      "AUTHENTICATION",
      "DeepSeek is selected but DEEPSEEK_API_KEY is missing.",
      false
    );
  }

  return {
    apiKey,
    baseUrl: (env.DEEPSEEK_BASE_URL?.trim() || "https://api.deepseek.com").replace(/\/$/, ""),
    model: env.DEEPSEEK_MODEL?.trim() || "deepseek-v4-pro"
  };
}
