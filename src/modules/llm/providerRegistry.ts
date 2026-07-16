export type ConfiguredLLMProviderName = "mock" | "deepseek";

export class LLMProviderConfigurationError extends Error {
  readonly code = "MISSING_PROVIDER_CONFIGURATION";
  readonly retryable = false;

  constructor() {
    super("PAPERLADDER_LLM_PROVIDER must be set to mock or deepseek in this environment.");
    this.name = "LLMProviderConfigurationError";
  }
}

export function getConfiguredLLMProviderName(env: NodeJS.ProcessEnv): ConfiguredLLMProviderName {
  const configuredName = env.PAPERLADDER_LLM_PROVIDER?.trim().toLowerCase();

  if (configuredName === "mock" || configuredName === "deepseek") {
    return configuredName;
  }

  if (!configuredName && (env.NODE_ENV === "test" || env.NODE_ENV === "development")) {
    return "mock";
  }

  throw new LLMProviderConfigurationError();
}
